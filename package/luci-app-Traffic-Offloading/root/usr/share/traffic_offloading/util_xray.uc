#!/usr/bin/env ucode
'use strict';

import { cursor } from 'uci';
import * as fs from 'fs';

const api = (function() {
	const appname = 'traffic_offloading';

	function trim(s) {
		if (s == null) return '';
		return replace(replace(sprintf('%s', s), /^[ \t\r\n]+/, ''), /[ \t\r\n]+$/, '');
	}

	function split(full, sep) {
		if (full == null) return [];
		let s = sprintf('%s', full);
		if (s === '') return [];
		if (sep == null || sep === '') return [s];
		let out = [];
		let rest = s;
		let slen = length(sep);
		while (true) {
			let idx = index(rest, sep);
			if (idx < 0) { push(out, rest); break; }
			push(out, substr(rest, 0, idx));
			rest = substr(rest, idx + slen);
		}
		return out;
	}

	function is_file(path) {
		if (!path) return false;
		let st = fs.stat(path);
		return st != null && st.type === 'file';
	}

	function is_ipv4(val) {
		if (!val) return false;
		let parts = split(trim(val), '.');
		if (length(parts) !== 4) return false;
		for (let i = 0; i < 4; i++) {
			let p = parts[i];
			if (!match(p, /^[0-9]+$/)) return false;
			let n = int(p);
			if (n < 0 || n > 255) return false;
			if (length(p) > 1 && substr(p, 0, 1) === '0') return false;
		}
		return true;
	}

	function is_ipv6(val) {
		if (!val) return false;
		let s = lc(trim(val));
		let m = match(s, /^\[([^\]]+)\]$/);
		if (m) s = m[1];
		if (index(s, ':') < 0) return false;
		if (match(s, /[^0-9a-f:.]/)) return false;
		if (match(s, /:::/)) return false;
		let first_dbl = index(s, '::');
		if (first_dbl >= 0 && index(substr(s, first_dbl + 2), '::') >= 0) return false;
		let halves = split(s, '::');
		let left = halves[0] !== '' ? split(halves[0], ':') : [];
		let right = (length(halves) > 1 && halves[1] !== '') ? split(halves[1], ':') : [];
		let groups = length(left) + length(right);
		if (length(halves) === 1 && groups !== 8) return false;
		if (length(halves) === 2 && groups >= 8) return false;
		return true;
	}

	function is_ip(val) {
		if (!val) return false;
		let s = lc(trim(val));
		let m = match(s, /^\[([^\]]+)\]$/);
		if (m) s = m[1];
		return is_ipv4(s) || is_ipv6(s);
	}

	function get_ipv6_full(val) {
		if (!is_ipv6(val)) return '';
		let s = trim(val);
		if (match(s, /^\[.*\]$/)) return s;
		return '[' + s + ']';
	}

	function cleanEmptyTables(t) {
		if (type(t) === 'object') {
			let ks = keys(t);
			for (let i = 0; i < length(ks); i++) {
				let k = ks[i];
				t[k] = cleanEmptyTables(t[k]);
				if (t[k] == null) delete t[k];
			}
			return (length(keys(t)) === 0) ? null : t;
		}
		if (type(t) === 'array') {
			let out = [];
			for (let i = 0; i < length(t); i++) {
				let v = cleanEmptyTables(t[i]);
				if (v != null) push(out, v);
			}
			return (length(out) === 0) ? null : out;
		}
		return t;
	}

	let _uci = cursor();
	function uci_get_c(section, option) {
		if (option == null) return _uci.get_all(appname, section);
		return _uci.get(appname, section, option);
	}
	function uci_foreach_c(stype, fn) {
		_uci.foreach(appname, stype, fn);
	}

	return {
		appname: appname,
		trim: trim,
		split: split,
		is_file: is_file,
		is_ip: is_ip,
		is_ipv6: is_ipv6,
		get_ipv6_full: get_ipv6_full,
		cleanEmptyTables: cleanEmptyTables,
		uci_get_c: uci_get_c,
		uci_foreach_c: uci_foreach_c
	};
})();

const NEW_PORT_LIST = {};

function get_log_level(s) {
	if (!s || s === '') return 'warning';
	let v = lc(api.trim(s));
	if (v === 'warn') return 'warning';
	if (v === 'debug' || v === 'info' || v === 'warning' || v === 'error' || v === 'none') return v;
	return 'warning';
}

function get_domain_excluded() {
	let path = '/usr/share/' + api.appname + '/domains_excluded';
	if (!api.is_file(path)) return [];
	let raw = fs.readfile(path) || '';
	let lines = api.split(raw, '\n');
	let out = [];
	for (let i = 0; i < length(lines); i++) {
		let line = api.trim(lines[i]);
		if (line !== '' && substr(line, 0, 1) !== '#')
			push(out, line);
	}
	return out;
}

function parse_port_int(v, def_val) {
	if (v == null || api.trim(sprintf('%s', v)) === '') return def_val;
	return int(v);
}

function split_nonempty(str, sep) {
	if (!str) return [];
	let arr = api.split(sprintf('%s', str), sep);
	let out = [];
	for (let i = 0; i < length(arr); i++) {
		let t = api.trim(arr[i]);
		if (t !== '') push(out, t);
	}
	return out;
}

function parse_dns_host_lines(str) {
	let hosts = {};
	if (!str) return hosts;
	let lines = api.split(sprintf('%s', str), '\n');
	for (let i = 0; i < length(lines); i++) {
		let line = api.trim(lines[i]);
		if (line === '' || substr(line, 0, 1) === '#') continue;
		let parts = match(line, /^([^ \t]+)[ \t]+(.+)$/);
		if (parts) {
			let domain = api.trim(parts[1]);
			let val = api.trim(parts[2]);
			if (index(val, ',') >= 0)
				hosts[domain] = split_nonempty(val, ',');
			else
				hosts[domain] = val;
		}
	}
	return hosts;
}

function build_stream_settings(node, proxy_table) {
	let transport = lc(node.transport || node.network || 'raw');
	if (transport === 'tcp') transport = 'raw';
	if (transport === 'splithttp') transport = 'xhttp';

	let security = lc(node.stream_security || '');
	if (security === '') {
		if (node.reality === '1') security = 'reality';
		else if (node.tls === '1') security = 'tls';
		else security = 'none';
	}

	let stream = {
		network: transport,
		security: security
	};

	if (security === 'tls') {
		let tls_s = {};
		let sni = node.tls_serverName || node.serverName || node.host || '';
		if (sni !== '') tls_s.serverName = sni;
		if (node.tls_allowInsecure === '1' || node.allowInsecure === '1') tls_s.allowInsecure = true;
		if (node.alpn && node.alpn !== '' && node.alpn !== 'default') tls_s.alpn = split_nonempty(node.alpn, ',');
		if (node.fingerprint && node.fingerprint !== '') tls_s.fingerprint = node.fingerprint;
		if (node.tls_disable_system_root === '1') tls_s.disableSystemRoot = true;
		if (node.utls === '1' && node.fingerprint && node.fingerprint !== '') tls_s.fingerprint = node.fingerprint;
		if (node.tls_pinSHA256 && node.tls_pinSHA256 !== '') tls_s.pinnedPeerCertificateChainSha256 = [node.tls_pinSHA256];
		if (node.tls_CertByName && node.tls_CertByName !== '') tls_s.verifyPeerCertByName = node.tls_CertByName;
		if (node.ech === '1' && node.ech_config) tls_s.echConfigList = node.ech_config;
		stream.tlsSettings = tls_s;
	} else if (security === 'reality') {
		let rs = {};
		let sni = node.tls_serverName || node.serverName || node.host || '';
		if (sni !== '') rs.serverName = sni;
		rs.fingerprint = (node.fingerprint && node.fingerprint !== '') ? node.fingerprint : 'chrome';
		if (node.reality_publicKey && node.reality_publicKey !== '') rs.publicKey = node.reality_publicKey;
		if (node.reality_shortId && node.reality_shortId !== '') rs.shortId = node.reality_shortId;
		if (node.reality_spiderX && node.reality_spiderX !== '') rs.spiderX = node.reality_spiderX;
		if (node.use_mldsa65Verify === '1' && node.reality_mldsa65Verify && node.reality_mldsa65Verify !== '')
			rs.mldsa65Verify = node.reality_mldsa65Verify;
		stream.realitySettings = rs;
	}

	if (transport === 'ws') {
		let ws = {};
		if (node.ws_path && node.ws_path !== '') ws.path = node.ws_path;
		let ws_headers = {};
		if (node.ws_host && node.ws_host !== '') { ws.host = node.ws_host; ws_headers.Host = node.ws_host; }
		if (node.user_agent && node.user_agent !== '') ws_headers['User-Agent'] = node.user_agent;
		if (length(keys(ws_headers)) > 0) ws.headers = ws_headers;
		if (node.ws_heartbeatPeriod && int(node.ws_heartbeatPeriod) > 0) ws.heartbeatPeriod = int(node.ws_heartbeatPeriod);
		if (node.ws_maxEarlyData && int(node.ws_maxEarlyData) > 0) ws.maxEarlyData = int(node.ws_maxEarlyData);
		if (node.ws_earlyDataHeaderName && node.ws_earlyDataHeaderName !== '') ws.earlyDataHeaderName = node.ws_earlyDataHeaderName;
		stream.wsSettings = ws;
	} else if (transport === 'grpc') {
		let gs = {};
		if (node.grpc_serviceName && node.grpc_serviceName !== '') gs.serviceName = node.grpc_serviceName;
		if (node.grpc_mode === 'multi') gs.multiMode = true;
		if (node.grpc_authority && node.grpc_authority !== '') gs.authority = node.grpc_authority;
		if (node.grpc_idle_timeout && int(node.grpc_idle_timeout) > 0) gs.idle_timeout = int(node.grpc_idle_timeout);
		if (node.grpc_health_check_timeout && int(node.grpc_health_check_timeout) > 0) gs.health_check_timeout = int(node.grpc_health_check_timeout);
		if (node.grpc_permit_without_stream === '1') gs.permit_without_stream = true;
		if (node.grpc_initial_windows_size && int(node.grpc_initial_windows_size) > 0) gs.initial_windows_size = int(node.grpc_initial_windows_size);
		stream.grpcSettings = gs;
	} else if (transport === 'httpupgrade') {
		let hu = {};
		if (node.httpupgrade_path && node.httpupgrade_path !== '') hu.path = node.httpupgrade_path;
		if (node.httpupgrade_host && node.httpupgrade_host !== '') hu.host = node.httpupgrade_host;
		stream.httpupgradeSettings = hu;
	} else if (transport === 'xhttp') {
		let xh = {};
		if (node.xhttp_path && node.xhttp_path !== '') xh.path = node.xhttp_path;
		if (node.xhttp_host && node.xhttp_host !== '') xh.host = node.xhttp_host;
		if (node.xhttp_mode && node.xhttp_mode !== '') xh.mode = node.xhttp_mode;
		if (node.xhttp_extra && node.xhttp_extra !== '') {
			try { xh.extra = json(node.xhttp_extra); } catch (e) {}
		}
		stream.xhttpSettings = xh;
	} else if (transport === 'kcp') {
		let mk = {};
		if (node.mkcp_guise && node.mkcp_guise !== '') mk.header = { type: node.mkcp_guise };
		if (node.mkcp_mtu) mk.mtu = int(node.mkcp_mtu);
		if (node.mkcp_tti) mk.tti = int(node.mkcp_tti);
		if (node.mkcp_uplinkCapacity) mk.uplinkCapacity = int(node.mkcp_uplinkCapacity);
		if (node.mkcp_downlinkCapacity) mk.downlinkCapacity = int(node.mkcp_downlinkCapacity);
		if (node.mkcp_congestion === '1') mk.congestion = true;
		if (node.mkcp_seed && node.mkcp_seed !== '') mk.seed = node.mkcp_seed;
		stream.kcpSettings = mk;
	} else if (transport === 'raw' && node.tcp_guise === 'http') {
		let req = {
			version: '1.1',
			method: 'GET',
			path: split_nonempty(node.tcp_guise_http_path || '/', '\n'),
			headers: {
				Host: split_nonempty(node.tcp_guise_http_host || '', '\n'),
				'User-Agent': ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36']
			}
		};
		stream.rawSettings = { header: { type: 'http', request: req } };
	}

	let sockopt = { mark: 255 };
	if (node.domain_strategy && node.domain_strategy !== '') sockopt.domainStrategy = node.domain_strategy;
	if (node.tcpMptcp === '1') sockopt.tcpMptcp = true;
	if (node.tcpNoDelay === '1') sockopt.tcpNoDelay = true;
	if (node.tcp_fast_open === '1') sockopt.tcpFastOpen = true;
	if (proxy_table && proxy_table.tag) sockopt.dialerProxy = proxy_table.tag;
	if (node.chain_proxy && node.chain_proxy !== '' && node.preproxy_node && node.preproxy_node !== '') {
		if (!sockopt.dialerProxy) sockopt.dialerProxy = 'preproxy';
	}
	if (node.to_node && node.to_node !== '' && !sockopt.dialerProxy) {
		sockopt.dialerProxy = node.to_node;
	}
	if (node.happy_eyeballs === '1') {
		sockopt.happyEyeballs = { prioritizeIPv6: false, interleave: 2 };
	}
	if (node.domain_resolver && node.domain_resolver !== '') {
		if (node.domain_resolver === 'https' && node.domain_resolver_dns_https)
			sockopt.domainStrategy = node.domain_strategy || 'UseIP';
		else if (node.domain_resolver_dns && node.domain_resolver_dns !== '')
			sockopt.domainStrategy = node.domain_strategy || 'UseIP';
	}
	stream.sockopt = sockopt;

	return stream;
}

function gen_outbound(flag, node, tag, proxy_table) {
	if (!node) return null;
	if (type(node) === 'string') {
		if (node === '_direct') {
			return {
				protocol: 'freedom',
				tag: tag || 'direct',
				streamSettings: { sockopt: { mark: 255 } }
			};
		}
		if (node === '_blackhole') {
			return {
				protocol: 'blackhole',
				tag: tag || 'blackhole'
			};
		}
		node = api.uci_get_c(node);
		if (!node) return null;
	}

	let proto = lc(node.protocol || '');
	if (proto === 'blackhole' || proto === '_blackhole') {
		return { protocol: 'blackhole', tag: tag || 'blackhole' };
	}
	if (proto === 'freedom' || proto === '_direct') {
		return {
			protocol: 'freedom',
			tag: tag || 'direct',
			streamSettings: { sockopt: { mark: 255 } }
		};
	}

	let addr = node.address || '';
	let port = parse_port_int(node.port, 443);
	let settings = {};

	if (proto === 'vless') {
		let user = {
			id: node.uuid || '',
			encryption: (node.encryption && node.encryption !== '') ? node.encryption : 'none'
		};
		if (node.flow && node.flow !== '') user.flow = node.flow;
		settings = { vnext: [{ address: addr, port: port, users: [user] }] };
	} else if (proto === 'vmess') {
		let user = {
			id: node.uuid || '',
			security: (node.security && node.security !== '') ? node.security : 'auto'
		};
		settings = { vnext: [{ address: addr, port: port, users: [user] }] };
	} else if (proto === 'trojan') {
		settings = { servers: [{ address: addr, port: port, password: node.password || '' }] };
	} else if (proto === 'shadowsocks') {
		let method = node.ss_method || node.method || 'aes-256-gcm';
		if (method === 'chacha20-ietf-poly1305') method = 'chacha20-poly1305';
		settings = { servers: [{ address: addr, port: port, method: method, password: node.password || '' }] };
	} else if (proto === 'socks' || proto === 'http') {
		let srv = { address: addr, port: port };
		if (node.username && node.username !== '') {
			srv.users = [{ user: node.username, pass: node.password || '' }];
		}
		settings = { servers: [srv] };
	} else if (proto === 'hysteria' || proto === 'hysteria2') {
		proto = 'hysteria';
		settings = { version: 2, address: addr, port: port };
	} else if (proto === 'wireguard') {
		let peer = {
			publicKey: node.wireguard_public_key || '',
			endpoint: addr + ':' + sprintf('%d', port)
		};
		if (node.wireguard_preSharedKey && node.wireguard_preSharedKey !== '')
			peer.preSharedKey = node.wireguard_preSharedKey;
		if (node.wireguard_keepAlive && int(node.wireguard_keepAlive) > 0)
			peer.keepAlive = int(node.wireguard_keepAlive);
		let wg = {
			secretKey: node.wireguard_secret_key || '',
			address: split_nonempty(node.wireguard_local_address || '', ','),
			peers: [peer]
		};
		if (node.wireguard_mtu) wg.mtu = int(node.wireguard_mtu);
		if (node.wireguard_reserved && node.wireguard_reserved !== '') {
			let parts = split_nonempty(node.wireguard_reserved, ',');
			let res = [];
			for (let i = 0; i < length(parts); i++) push(res, int(parts[i]));
			wg.reserved = res;
		}
		settings = wg;
	} else if (proto === 'masque') {
		let ms = {
			address: addr,
			port: port
		};
		if (node.masque_path && node.masque_path !== '') ms.path = node.masque_path;
		if (node.masque_mtu && int(node.masque_mtu) > 0) ms.mtu = int(node.masque_mtu);
		if (node.masque_xmux_connections && int(node.masque_xmux_connections) > 0) ms.xmuxConnections = int(node.masque_xmux_connections);
		if (node.masque_headers && node.masque_headers !== '') {
			try { ms.headers = json(node.masque_headers); } catch (e) {}
		}
		if (node.masque_warp === '1') {
			ms.warp = true;
			if (node.masque_warp_private_key && node.masque_warp_private_key !== '') ms.privateKey = node.masque_warp_private_key;
			if (node.masque_warp_public_key && node.masque_warp_public_key !== '') ms.peerPublicKey = node.masque_warp_public_key;
			if (node.masque_warp_address && node.masque_warp_address !== '') ms.localAddress = split_nonempty(node.masque_warp_address, ',');
		}
		settings = ms;
	} else {
		return null;
	}

	let out = {
		tag: tag || node['.name'] || 'proxy',
		protocol: proto,
		settings: settings
	};

	if (proto !== 'wireguard') {
		out.streamSettings = build_stream_settings(node, proxy_table);
		if (proto === 'hysteria') {
			out.streamSettings.network = 'hysteria';
			let hs = {
				version: 2,
				auth: node.hysteria2_auth_password || node.password || ''
			};
			if (node.hysteria2_up_mbps && int(node.hysteria2_up_mbps) > 0) hs.up = node.hysteria2_up_mbps + ' mbps';
			if (node.hysteria2_down_mbps && int(node.hysteria2_down_mbps) > 0) hs.down = node.hysteria2_down_mbps + ' mbps';
			if (node.hysteria2_obfs_type && node.hysteria2_obfs_type !== '' && node.hysteria2_obfs_password) {
				out.streamSettings.finalmask = {
					udp: [{
						type: node.hysteria2_obfs_type,
						settings: { password: node.hysteria2_obfs_password }
					}]
				};
			}
			out.streamSettings.hysteriaSettings = hs;
		}
	}

	if (node.mux === '1' && proto !== 'wireguard' && proto !== 'hysteria') {
		let mx = {
			enabled: true,
			concurrency: parse_port_int(node.mux_concurrency, 8)
		};
		if (node.xudp_concurrency && int(node.xudp_concurrency) > 0) mx.xudpConcurrency = int(node.xudp_concurrency);
		if (node.xudp_proxy_udp443 && node.xudp_proxy_udp443 !== '') mx.xudpProxyUDP443 = node.xudp_proxy_udp443;
		out.mux = mx;
	}

	return api.cleanEmptyTables(out);
}

function add_shunt_domain_rule(dns_domains, rule_str, tag) {
	if (!rule_str) return;
	let lines = api.split(sprintf('%s', rule_str), '\n');
	for (let i = 0; i < length(lines); i++) {
		let line = api.trim(lines[i]);
		if (line === '' || substr(line, 0, 1) === '#') continue;
		push(dns_domains, { domain: line, tag: tag });
	}
}

function build_dns_server_entry(tag, addr, port, query_strategy) {
	let srv = {
		tag: tag,
		address: addr,
		queryStrategy: (query_strategy && query_strategy !== '') ? query_strategy : 'UseIPv4'
	};
	if (port != null && int(port) > 0 && index(addr, '://') < 0)
		srv.port = int(port);
	return srv;
}

function gen_config(var_obj) {
	let v = var_obj || {};
	let flag = v.flag || 'global';
	let loglevel = get_log_level(v.loglevel || 'warning');
	let node_id = v.node;
	let redir_port = v.redir_port;
	let local_socks_address = v.local_socks_address || '0.0.0.0';
	let local_socks_port = v.local_socks_port;
	let local_socks_username = v.local_socks_username;
	let local_socks_password = v.local_socks_password;
	let local_http_address = v.local_http_address || '0.0.0.0';
	let local_http_port = v.local_http_port;
	let local_http_username = v.local_http_username;
	let local_http_password = v.local_http_password;
	let dns_listen_port = v.dns_listen_port;
	let dns_listen_addr = v.dns_listen_addr || '127.0.0.1';
	let direct_dns_udp_server = v.direct_dns_udp_server;
	let direct_dns_udp_port = v.direct_dns_udp_port;
	let direct_dns_tcp_server = v.direct_dns_tcp_server;
	let direct_dns_tcp_port = v.direct_dns_tcp_port;
	let direct_dns_udp_server_2 = v.direct_dns_udp_server_2;
	let direct_dns_udp_port_2 = v.direct_dns_udp_port_2;
	let direct_dns_tcp_server_2 = v.direct_dns_tcp_server_2;
	let direct_dns_tcp_port_2 = v.direct_dns_tcp_port_2;
	let direct_dns_query_strategy = v.direct_dns_query_strategy || 'UseIPv4';
	let remote_dns_udp_server = v.remote_dns_udp_server;
	let remote_dns_udp_port = v.remote_dns_udp_port;
	let remote_dns_tcp_server = v.remote_dns_tcp_server;
	let remote_dns_tcp_port = v.remote_dns_tcp_port;
	let remote_dns_doh_url = v.remote_dns_doh_url;
	let remote_dns_doh_host = v.remote_dns_doh_host;
	let remote_dns_doh_ip = v.remote_dns_doh_ip;
	let remote_dns_doh_port = v.remote_dns_doh_port;
	let remote_dns_udp_server_2 = v.remote_dns_udp_server_2;
	let remote_dns_udp_port_2 = v.remote_dns_udp_port_2;
	let remote_dns_tcp_server_2 = v.remote_dns_tcp_server_2;
	let remote_dns_tcp_port_2 = v.remote_dns_tcp_port_2;
	let remote_dns_doh_url_2 = v.remote_dns_doh_url_2;
	let remote_dns_doh_host_2 = v.remote_dns_doh_host_2;
	let remote_dns_doh_ip_2 = v.remote_dns_doh_ip_2;
	let remote_dns_doh_port_2 = v.remote_dns_doh_port_2;
	let remote_dns_fake = v.remote_dns_fake || v.remote_fakedns;
	let remote_dns_query_strategy = v.remote_dns_query_strategy || 'UseIPv4';
	let remote_dns_detour = v.remote_dns_detour;
	let remote_dns_client_ip = api.trim(sprintf('%s', v.remote_dns_client_ip ?? ''));
	let dns_cache = v.dns_cache;

	let inbounds = [];
	let sniffing_override_dest = api.uci_get_c('@global_xray[0]', 'sniffing_override_dest');
	let sniff_enabled = (sniffing_override_dest === '1' || sniffing_override_dest === 1);
	let outbounds = [];
	let rules = [];
	let dns_servers = [];
	let dns_hosts = {};

	let hosts_cfg = api.uci_get_c('@global_dns[0]', 'dns_hosts') || api.uci_get_c('@global[0]', 'dns_hosts') || '';
	if (hosts_cfg !== '') {
		dns_hosts = parse_dns_host_lines(hosts_cfg);
	}

	// Inbounds
	if (local_socks_port && int(local_socks_port) > 0) {
		let s_in = {
			listen: local_socks_address,
			port: int(local_socks_port),
			protocol: 'socks',
			tag: 'socks-in',
			settings: { auth: 'noauth', udp: true },
			sniffing: { enabled: true, destOverride: ['http', 'tls', 'quic'], routeOnly: !sniff_enabled }
		};
		if (local_socks_username && local_socks_password) {
			s_in.settings.auth = 'password';
			s_in.settings.accounts = [{ user: local_socks_username, pass: local_socks_password }];
		}
		push(inbounds, s_in);
	}

	if (local_http_port && int(local_http_port) > 0) {
		let h_in = {
			listen: local_http_address,
			port: int(local_http_port),
			protocol: 'http',
			tag: 'http-in',
			settings: {},
			sniffing: { enabled: true, destOverride: ['http', 'tls'], routeOnly: !sniff_enabled }
		};
		if (local_http_username && local_http_password) {
			h_in.settings.accounts = [{ user: local_http_username, pass: local_http_password }];
		}
		push(inbounds, h_in);
	}

	if (redir_port && int(redir_port) > 0) {
		push(inbounds, {
			port: int(redir_port),
			protocol: 'dokodemo-door',
			tag: 'redir_tcp',
			settings: { network: 'tcp', followRedirect: true },
			sniffing: { enabled: true, destOverride: ['http', 'tls'], routeOnly: !sniff_enabled },
			streamSettings: { sockopt: { tproxy: 'tproxy', mark: 255 } }
		});
		push(inbounds, {
			port: int(redir_port),
			protocol: 'dokodemo-door',
			tag: 'redir_udp',
			settings: { network: 'udp', followRedirect: true },
			sniffing: { enabled: true, destOverride: ['quic'], routeOnly: !sniff_enabled },
			streamSettings: { sockopt: { tproxy: 'tproxy', mark: 255 } }
		});
	}

	if (dns_listen_port && int(dns_listen_port) > 0) {
		push(inbounds, {
			listen: dns_listen_addr,
			port: int(dns_listen_port),
			protocol: 'tunnel',
			tag: 'dns-in',
			settings: { allowedNetwork: 'tcp,udp' }
		});
		push(rules, {
			type: 'field',
			inboundTag: ['dns-in'],
			outboundTag: 'dns-out'
		});
	}

	// Outbounds
	let node = node_id ? api.uci_get_c(node_id) : null;
	let added_tags = {};

	function add_node_outbound(nid, tag_name) {
		if (!nid || nid === '' || nid === '_default' || nid === '_direct' || nid === '_blackhole')
			return (nid === '_direct') ? 'direct' : ((nid === '_blackhole') ? 'blackhole' : null);
		let t = tag_name || nid;
		if (exists(added_tags, t)) return t;
		let ob = gen_outbound(flag, nid, t, null);
		if (ob) {
			added_tags[t] = true;
			push(outbounds, ob);
			return t;
		}
		return null;
	}

	if (node && node.protocol === '_shunt') {
		let default_tag = 'default';
		let def_node = node.default_node || '';
		if (def_node === '_direct') default_tag = 'direct';
		else if (def_node === '_blackhole') default_tag = 'blackhole';
		else if (def_node !== '') {
			let dt = add_node_outbound(def_node, 'default');
			if (dt) default_tag = dt;
		}

		let group_filter = null;
		let sg = api.trim(sprintf('%s', node.shunt_group ?? ''));
		if (sg !== '') {
			group_filter = {};
			let gs = split_nonempty(sg, ',');
			for (let i = 0; i < length(gs); i++) group_filter[gs[i]] = true;
		}

		let direct_domains = [];
		let remote_domains = [];

		api.uci_foreach_c('shunt_rules', function(e) {
			if (!e || !e['.name']) return;
			if (group_filter && !exists(group_filter, e.group || '')) return;
			let r_name = e['.name'];
			let target_node = node[r_name] || '';
			if (!target_node || target_node === '') return;

			let out_tag = default_tag;
			if (target_node === '_direct') out_tag = 'direct';
			else if (target_node === '_blackhole') out_tag = 'blackhole';
			else if (target_node === '_default') out_tag = default_tag;
			else {
				let ot = add_node_outbound(target_node, 'shunt_' + r_name);
				if (ot) out_tag = ot;
			}

			let domains = split_nonempty(e.domain_list || '', '\n');
			let d_clean = [];
			for (let i = 0; i < length(domains); i++) {
				if (substr(domains[i], 0, 1) !== '#') push(d_clean, domains[i]);
			}
			let ips = split_nonempty(e.ip_list || '', '\n');
			let ip_clean = [];
			for (let i = 0; i < length(ips); i++) {
				if (substr(ips[i], 0, 1) !== '#') push(ip_clean, ips[i]);
			}

			if (length(d_clean) > 0) {
				push(rules, { type: 'field', domain: d_clean, outboundTag: out_tag });
				if (out_tag === 'direct') {
					for (let i = 0; i < length(d_clean); i++) push(direct_domains, d_clean[i]);
				} else if (out_tag !== 'blackhole') {
					for (let i = 0; i < length(d_clean); i++) push(remote_domains, d_clean[i]);
				}
			}
			if (length(ip_clean) > 0) {
				push(rules, { type: 'field', ip: ip_clean, outboundTag: out_tag });
			}
		});

		// Make sure default outbound is first if not direct/blackhole
		if (default_tag === 'default' && length(outbounds) > 0) {
			let def_idx = -1;
			for (let i = 0; i < length(outbounds); i++) {
				if (outbounds[i].tag === 'default') { def_idx = i; break; }
			}
			if (def_idx > 0) {
				let d_ob = outbounds[def_idx];
				splice(outbounds, def_idx, 1);
				unshift(outbounds, d_ob);
			}
		}

		// Store domains on local vars for DNS server matching
		if (length(direct_domains) > 0) v._direct_domains = direct_domains;
		if (length(remote_domains) > 0) v._remote_domains = remote_domains;
	} else if (node) {
		add_node_outbound(node_id, 'default');
	}

	// Always include direct, blackhole, dns-out
	push(outbounds, {
		protocol: 'freedom',
		tag: 'direct',
		streamSettings: { sockopt: { mark: 255 } }
	});
	push(outbounds, {
		protocol: 'blackhole',
		tag: 'blackhole'
	});
	push(outbounds, {
		protocol: 'dns',
		tag: 'dns-out'
	});

	// DNS Servers
	let direct_tag = 'direct-dns';
	let remote_tag = 'remote-dns';

	if (direct_dns_udp_server && direct_dns_udp_server !== '') {
		let srv = build_dns_server_entry(direct_tag, direct_dns_udp_server, direct_dns_udp_port || 53, direct_dns_query_strategy);
		if (v._direct_domains) srv.domains = v._direct_domains;
		push(dns_servers, srv);
	} else if (direct_dns_tcp_server && direct_dns_tcp_server !== '') {
		let h = api.is_ipv6(direct_dns_tcp_server) ? api.get_ipv6_full(direct_dns_tcp_server) : direct_dns_tcp_server;
		let p = parse_port_int(direct_dns_tcp_port, 53);
		let srv = build_dns_server_entry(direct_tag, sprintf('tcp://%s:%d', h, p), null, direct_dns_query_strategy);
		if (v._direct_domains) srv.domains = v._direct_domains;
		push(dns_servers, srv);
	}

	if (direct_dns_udp_server_2 && direct_dns_udp_server_2 !== '') {
		let srv2 = build_dns_server_entry(direct_tag + '-2', direct_dns_udp_server_2, direct_dns_udp_port_2 || 53, direct_dns_query_strategy);
		if (v._direct_domains) srv2.domains = v._direct_domains;
		push(dns_servers, srv2);
	} else if (direct_dns_tcp_server_2 && direct_dns_tcp_server_2 !== '') {
		let h2 = api.is_ipv6(direct_dns_tcp_server_2) ? api.get_ipv6_full(direct_dns_tcp_server_2) : direct_dns_tcp_server_2;
		let p2 = parse_port_int(direct_dns_tcp_port_2, 53);
		let srv2 = build_dns_server_entry(direct_tag + '-2', sprintf('tcp://%s:%d', h2, p2), null, direct_dns_query_strategy);
		if (v._direct_domains) srv2.domains = v._direct_domains;
		push(dns_servers, srv2);
	}

	// Remote DNS (primary)
	let r1 = null;
	if (remote_dns_udp_server && remote_dns_udp_server !== '') {
		r1 = build_dns_server_entry(remote_tag, remote_dns_udp_server, remote_dns_udp_port || 53, remote_dns_query_strategy);
	} else if (remote_dns_tcp_server && remote_dns_tcp_server !== '') {
		let rh = api.is_ipv6(remote_dns_tcp_server) ? api.get_ipv6_full(remote_dns_tcp_server) : remote_dns_tcp_server;
		let rp = parse_port_int(remote_dns_tcp_port, 53);
		r1 = build_dns_server_entry(remote_tag, sprintf('tcp://%s:%d', rh, rp), null, remote_dns_query_strategy);
	} else if (remote_dns_doh_url && remote_dns_doh_url !== '') {
		if (remote_dns_doh_ip && remote_dns_doh_host && remote_dns_doh_host !== remote_dns_doh_ip && !api.is_ip(remote_dns_doh_host))
			dns_hosts[remote_dns_doh_host] = remote_dns_doh_ip;
		r1 = build_dns_server_entry(remote_tag, remote_dns_doh_url, remote_dns_doh_port || 443, remote_dns_query_strategy);
	}
	if (r1) {
		if (v._remote_domains) r1.domains = v._remote_domains;
		if (remote_dns_client_ip !== '') r1.clientIp = remote_dns_client_ip;
		push(dns_servers, r1);
	}

	// Remote DNS (backup)
	let r2 = null;
	if (remote_dns_udp_server_2 && remote_dns_udp_server_2 !== '') {
		r2 = build_dns_server_entry(remote_tag + '-2', remote_dns_udp_server_2, remote_dns_udp_port_2 || 53, remote_dns_query_strategy);
	} else if (remote_dns_tcp_server_2 && remote_dns_tcp_server_2 !== '') {
		let rh2 = api.is_ipv6(remote_dns_tcp_server_2) ? api.get_ipv6_full(remote_dns_tcp_server_2) : remote_dns_tcp_server_2;
		let rp2 = parse_port_int(remote_dns_tcp_port_2, 53);
		r2 = build_dns_server_entry(remote_tag + '-2', sprintf('tcp://%s:%d', rh2, rp2), null, remote_dns_query_strategy);
	} else if (remote_dns_doh_url_2 && remote_dns_doh_url_2 !== '') {
		if (remote_dns_doh_ip_2 && remote_dns_doh_host_2 && remote_dns_doh_host_2 !== remote_dns_doh_ip_2 && !api.is_ip(remote_dns_doh_host_2))
			dns_hosts[remote_dns_doh_host_2] = remote_dns_doh_ip_2;
		r2 = build_dns_server_entry(remote_tag + '-2', remote_dns_doh_url_2, remote_dns_doh_port_2 || 443, remote_dns_query_strategy);
	}
	if (r2) {
		if (v._remote_domains) r2.domains = v._remote_domains;
		if (remote_dns_client_ip !== '') r2.clientIp = remote_dns_client_ip;
		push(dns_servers, r2);
	}

	// Fallback DNS server if none configured
	if (length(dns_servers) === 0) {
		push(dns_servers, 'localhost');
	}

	// DNS routing outbound rules
	if (direct_tag && (direct_dns_udp_server || direct_dns_tcp_server || direct_dns_udp_server_2 || direct_dns_tcp_server_2)) {
		let dtags = [direct_tag];
		if (direct_dns_udp_server_2 || direct_dns_tcp_server_2) push(dtags, direct_tag + '-2');
		push(rules, { type: 'field', inboundTag: dtags, outboundTag: 'direct' });
	}
	if (r1) {
		let rtags = [remote_tag];
		if (r2) push(rtags, remote_tag + '-2');
		let r_out = (remote_dns_detour === 'direct') ? 'direct' : 'default';
		push(rules, { type: 'field', inboundTag: rtags, outboundTag: r_out });
	}

	let dns_cfg = {
		hosts: dns_hosts,
		servers: dns_servers,
		queryStrategy: remote_dns_query_strategy,
		disableCache: (dns_cache === '0')
	};

	let config = {
		log: { loglevel: loglevel },
		inbounds: inbounds,
		outbounds: outbounds,
		dns: dns_cfg,
		routing: {
			domainStrategy: (node && node.domainStrategy && node.domainStrategy !== '') ? node.domainStrategy : 'IPOnDemand',
			domainMatcher: (node && node.domainMatcher && node.domainMatcher !== '') ? node.domainMatcher : 'hybrid',
			rules: rules
		}
	};

	if (remote_dns_fake === '1' || remote_dns_fake === true) {
		config.fakedns = [
			{ ipPool: '198.18.0.0/15', poolSize: 65535 }
		];
	}

	return sprintf('%2J\n', config);
}

function gen_proto_config(var_obj) {
	let v = var_obj || {};
	let local_http_address = v.local_http_address || '0.0.0.0';
	let local_http_port = parse_port_int(v.local_http_port, 1081);
	let local_http_username = v.local_http_username;
	let local_http_password = v.local_http_password;
	let server_address = v.server_address || '127.0.0.1';
	let server_port = parse_port_int(v.server_port, 1080);
	let server_username = v.server_username;
	let server_password = v.server_password;

	let http_in = {
		listen: local_http_address,
		port: local_http_port,
		protocol: 'http',
		tag: 'http-in',
		settings: {}
	};
	if (local_http_username && local_http_password) {
		http_in.settings.accounts = [{ user: local_http_username, pass: local_http_password }];
	}

	let srv = { address: server_address, port: server_port };
	if (server_username && server_password) {
		srv.users = [{ user: server_username, pass: server_password }];
	}

	let config = {
		log: { loglevel: 'warning' },
		inbounds: [http_in],
		outbounds: [
			{
				protocol: 'socks',
				tag: 'proxy',
				settings: { servers: [srv] }
			},
			{
				protocol: 'freedom',
				tag: 'direct',
				streamSettings: { sockopt: { mark: 255 } }
			}
		],
		routing: {
			domainStrategy: 'AsIs',
			rules: [{ type: 'field', inboundTag: ['http-in'], outboundTag: 'proxy' }]
		}
	};

	return sprintf('%2J\n', config);
}

// CLI entry point
if (length(ARGV) > 0) {
	let fn = ARGV[0];
	let arg_obj = null;
	if (length(ARGV) > 1 && ARGV[1] !== '') {
		try {
			arg_obj = json(ARGV[1]);
		} catch (e) {
			arg_obj = null;
		}
	}
	if (fn === 'gen_config') {
		print(gen_config(arg_obj));
	} else if (fn === 'gen_proto_config') {
		print(gen_proto_config(arg_obj));
	}
}
