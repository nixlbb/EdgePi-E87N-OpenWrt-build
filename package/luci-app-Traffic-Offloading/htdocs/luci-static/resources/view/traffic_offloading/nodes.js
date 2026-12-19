'use strict';
'require view';
'require form';
'require uci';
'require rpc';
'require ui';

const callUrlTestNode = rpc.declare({
	object: 'luci.traffic_offloading',
	method: 'url_test_node',
	params: ['node'],
	expect: {}
});

function dependsNodeProtocol(o) {
	const protos = ['vless', 'vmess', 'trojan', 'shadowsocks', 'socks', 'http', 'hysteria2', 'wireguard', 'masque'];
	protos.forEach(function(p) {
		o.depends('protocol', p);
	});
}

function dependsStreamProtocol(o) {
	const protos = ['vless', 'vmess', 'trojan', 'shadowsocks', 'socks', 'http'];
	protos.forEach(function(p) {
		o.depends('protocol', p);
	});
}

function ensureToffCss() {
	if (!document.getElementById('toff-style-css')) {
		document.head.appendChild(E('link', {
			id: 'toff-style-css',
			rel: 'stylesheet',
			href: L.resource('view/traffic_offloading/style.css')
		}));
	}
}

return view.extend({
	load: function() {
		return uci.load('traffic_offloading');
	},

	render: function() {
		const nodes = uci.sections('traffic_offloading', 'nodes') || [];
		const shuntRules = uci.sections('traffic_offloading', 'shunt_rules') || [];
		const m = new form.Map('traffic_offloading', '节点列表',
			'管理 Xray-core 代理节点以及分流/自定义接口。');

		const s = m.section(form.GridSection, 'nodes', '节点');
		s.addremove = true;
		s.anonymous = true;
		s.sortable = true;
		s.modaltitle = '编辑节点';
		s.nodescriptions = true;

		s.tab('basic', '基础与认证');
		s.tab('transport', '传输与 TLS');
		s.tab('special', '分流 / 接口');
		s.tab('advanced', '高级选项');

		let o;

		// ================================================================
		// 基础与认证
		// ================================================================
		o = s.taboption('basic', form.Value, 'remarks', '别名');
		o.rmempty = false;

		o = s.taboption('basic', form.ListValue, 'type', '类型');
		o.default = 'Xray';
		o.value('Xray', 'Xray');

		o = s.taboption('basic', form.ListValue, 'protocol', '协议');
		o.default = 'vless';
		o.value('vless', 'VLESS');
		o.value('vmess', 'VMess');
		o.value('trojan', 'Trojan');
		o.value('shadowsocks', 'Shadowsocks');
		o.value('socks', 'Socks');
		o.value('http', 'HTTP');
		o.value('hysteria2', 'Hysteria2');
		o.value('wireguard', 'WireGuard');
		o.value('masque', 'MASQUE');
		o.value('_shunt', '分流');
		o.value('_iface', '自定义接口');
		o.textvalue = function(section_id) {
			const val = this.cfgvalue(section_id);
			const labels = {
				vless: 'VLESS',
				vmess: 'VMess',
				trojan: 'Trojan',
				shadowsocks: 'Shadowsocks',
				socks: 'Socks',
				http: 'HTTP',
				hysteria2: 'Hysteria2',
				wireguard: 'WireGuard',
				masque: 'MASQUE',
				_shunt: '分流',
				_iface: '自定义接口'
			};
			return labels[val] || val || '';
		};

		o = s.taboption('basic', form.Value, 'address', '地址（支持域名）');
		o.datatype = 'host';
		dependsNodeProtocol(o);

		o = s.taboption('basic', form.Value, 'port', '端口');
		o.datatype = 'port';
		dependsNodeProtocol(o);

		o = s.taboption('basic', form.Value, 'group', '分组');
		o.modalonly = true;

		// VLESS / VMess
		o = s.taboption('basic', form.Value, 'uuid', 'UUID');
		o.modalonly = true;
		o.depends('protocol', 'vless');
		o.depends('protocol', 'vmess');

		o = s.taboption('basic', form.Value, 'encryption', 'VLESS 加密');
		o.modalonly = true;
		o.default = 'none';
		o.value('none', 'none');
		o.depends('protocol', 'vless');

		o = s.taboption('basic', form.Value, 'flow', '流控（Flow）');
		o.modalonly = true;
		o.value('', '无');
		o.value('xtls-rprx-vision', 'xtls-rprx-vision');
		o.value('xtls-rprx-vision-udp443', 'xtls-rprx-vision-udp443');
		o.depends('protocol', 'vless');

		o = s.taboption('basic', form.ListValue, 'security', 'VMess 加密方式');
		o.modalonly = true;
		o.default = 'auto';
		o.value('auto', 'auto');
		o.value('aes-128-gcm', 'aes-128-gcm');
		o.value('chacha20-poly1305', 'chacha20-poly1305');
		o.value('none', 'none');
		o.value('zero', 'zero');
		o.depends('protocol', 'vmess');

		// Shadowsocks
		o = s.taboption('basic', form.ListValue, 'ss_method', 'Shadowsocks 加密方式');
		o.modalonly = true;
		o.default = 'aes-256-gcm';
		o.value('aes-128-gcm', 'aes-128-gcm');
		o.value('aes-256-gcm', 'aes-256-gcm');
		o.value('chacha20-ietf-poly1305', 'chacha20-ietf-poly1305');
		o.value('xchacha20-ietf-poly1305', 'xchacha20-ietf-poly1305');
		o.value('2022-blake3-aes-128-gcm', '2022-blake3-aes-128-gcm');
		o.value('2022-blake3-aes-256-gcm', '2022-blake3-aes-256-gcm');
		o.value('2022-blake3-chacha20-poly1305', '2022-blake3-chacha20-poly1305');
		o.depends('protocol', 'shadowsocks');

		// Socks / HTTP / Trojan / SS / MASQUE 通用认证
		o = s.taboption('basic', form.Value, 'username', '用户名');
		o.modalonly = true;
		o.depends('protocol', 'socks');
		o.depends('protocol', 'http');
		o.depends('protocol', 'masque');

		o = s.taboption('basic', form.Value, 'password', '密码');
		o.password = true;
		o.modalonly = true;
		o.depends('protocol', 'trojan');
		o.depends('protocol', 'shadowsocks');
		o.depends('protocol', 'socks');
		o.depends('protocol', 'http');
		o.depends('protocol', 'masque');

		// Hysteria2
		o = s.taboption('basic', form.Value, 'hysteria2_auth_password', 'Hysteria2 认证密码');
		o.password = true;
		o.modalonly = true;
		o.depends('protocol', 'hysteria2');

		o = s.taboption('basic', form.Value, 'hysteria2_hop', 'Hysteria2 端口跳跃');
		o.modalonly = true;
		o.placeholder = '例如 20000-50000';
		o.depends('protocol', 'hysteria2');

		o = s.taboption('basic', form.Value, 'hysteria2_up_mbps', '上行带宽（Mbps）');
		o.modalonly = true;
		o.datatype = 'uinteger';
		o.depends('protocol', 'hysteria2');

		o = s.taboption('basic', form.Value, 'hysteria2_down_mbps', '下行带宽（Mbps）');
		o.modalonly = true;
		o.datatype = 'uinteger';
		o.depends('protocol', 'hysteria2');

		o = s.taboption('basic', form.ListValue, 'hysteria2_obfs_type', 'Hysteria2 混淆类型');
		o.modalonly = true;
		o.default = '';
		o.value('', '无');
		o.value('salamander', 'salamander');
		o.depends('protocol', 'hysteria2');

		o = s.taboption('basic', form.Value, 'hysteria2_obfs_password', 'Hysteria2 混淆密码');
		o.password = true;
		o.modalonly = true;
		o.depends('hysteria2_obfs_type', 'salamander');

		// WireGuard
		o = s.taboption('basic', form.Value, 'wireguard_secret_key', 'WireGuard 私钥');
		o.password = true;
		o.modalonly = true;
		o.depends('protocol', 'wireguard');

		o = s.taboption('basic', form.Value, 'wireguard_public_key', 'WireGuard 对端公钥');
		o.modalonly = true;
		o.depends('protocol', 'wireguard');

		o = s.taboption('basic', form.Value, 'wireguard_local_address', 'WireGuard 本地地址');
		o.modalonly = true;
		o.placeholder = '例如 172.16.0.2/32';
		o.depends('protocol', 'wireguard');

		o = s.taboption('basic', form.Value, 'wireguard_preSharedKey', 'WireGuard 预共享密钥');
		o.password = true;
		o.modalonly = true;
		o.depends('protocol', 'wireguard');

		o = s.taboption('basic', form.Value, 'wireguard_reserved', 'WireGuard Reserved');
		o.modalonly = true;
		o.placeholder = '例如 0,0,0 或 Base64';
		o.depends('protocol', 'wireguard');

		o = s.taboption('basic', form.Value, 'wireguard_mtu', 'WireGuard MTU');
		o.modalonly = true;
		o.datatype = 'uinteger';
		o.placeholder = '1420';
		o.depends('protocol', 'wireguard');

		o = s.taboption('basic', form.Value, 'wireguard_keepAlive', 'WireGuard KeepAlive（秒）');
		o.modalonly = true;
		o.datatype = 'uinteger';
		o.depends('protocol', 'wireguard');

		// MASQUE
		o = s.taboption('basic', form.Flag, 'masque_warp', 'MASQUE WARP 模式');
		o.modalonly = true;
		o.default = o.disabled;
		o.depends('protocol', 'masque');

		o = s.taboption('basic', form.Value, 'masque_path', 'MASQUE 路径');
		o.modalonly = true;
		o.placeholder = '/.well-known/masque/ip/';
		o.depends('protocol', 'masque');

		o = s.taboption('basic', form.Value, 'masque_xmux_connections', 'MASQUE XMUX 最大连接数');
		o.modalonly = true;
		o.datatype = 'uinteger';
		o.depends('protocol', 'masque');

		o = s.taboption('basic', form.Value, 'masque_mtu', 'MASQUE MTU');
		o.modalonly = true;
		o.datatype = 'uinteger';
		o.depends('protocol', 'masque');

		o = s.taboption('basic', form.TextValue, 'masque_headers', 'MASQUE 自定义请求头');
		o.modalonly = true;
		o.rows = 3;
		o.placeholder = '每行一个 Header-Name: value';
		o.depends('protocol', 'masque');

		o = s.taboption('basic', form.TextValue, 'masque_warp_private_key', 'WARP 私钥');
		o.modalonly = true;
		o.rows = 3;
		o.depends('masque_warp', '1');

		o = s.taboption('basic', form.TextValue, 'masque_warp_public_key', 'WARP 公钥');
		o.modalonly = true;
		o.rows = 3;
		o.depends('masque_warp', '1');

		o = s.taboption('basic', form.Value, 'masque_warp_address', 'WARP 本地地址');
		o.modalonly = true;
		o.depends('masque_warp', '1');

		// ================================================================
		// 传输与 TLS
		// ================================================================
		o = s.taboption('transport', form.ListValue, 'transport', '传输协议');
		o.default = 'raw';
		o.modalonly = true;
		o.value('raw', 'RAW/TCP');
		o.value('ws', 'WebSocket');
		o.value('grpc', 'gRPC');
		o.value('httpupgrade', 'HTTPUpgrade');
		o.value('xhttp', 'XHTTP');
		dependsStreamProtocol(o);

		// RAW/TCP 伪装
		o = s.taboption('transport', form.ListValue, 'tcp_guise', 'TCP 伪装类型');
		o.modalonly = true;
		o.default = 'none';
		o.value('none', '无');
		o.value('http', 'HTTP');
		o.depends('transport', 'raw');

		o = s.taboption('transport', form.Value, 'tcp_guise_http_host', 'TCP HTTP 伪装域名');
		o.modalonly = true;
		o.depends('tcp_guise', 'http');

		o = s.taboption('transport', form.Value, 'tcp_guise_http_path', 'TCP HTTP 伪装路径');
		o.modalonly = true;
		o.depends('tcp_guise', 'http');

		// WebSocket
		o = s.taboption('transport', form.Value, 'ws_path', 'WebSocket 路径');
		o.modalonly = true;
		o.placeholder = '/';
		o.depends('transport', 'ws');

		o = s.taboption('transport', form.Value, 'ws_host', 'WebSocket Host');
		o.modalonly = true;
		o.depends('transport', 'ws');

		o = s.taboption('transport', form.Value, 'ws_maxEarlyData', 'WebSocket Max Early Data');
		o.modalonly = true;
		o.datatype = 'uinteger';
		o.depends('transport', 'ws');

		o = s.taboption('transport', form.Value, 'ws_earlyDataHeaderName', 'WebSocket Early Data Header');
		o.modalonly = true;
		o.placeholder = 'Sec-WebSocket-Protocol';
		o.depends('transport', 'ws');

		o = s.taboption('transport', form.Value, 'ws_heartbeatPeriod', 'WebSocket 心跳周期（秒）');
		o.modalonly = true;
		o.datatype = 'uinteger';
		o.depends('transport', 'ws');

		// gRPC
		o = s.taboption('transport', form.Value, 'grpc_serviceName', 'gRPC 服务名');
		o.modalonly = true;
		o.depends('transport', 'grpc');

		o = s.taboption('transport', form.ListValue, 'grpc_mode', 'gRPC 模式');
		o.modalonly = true;
		o.default = 'gun';
		o.value('gun', 'gun');
		o.value('multi', 'multi');
		o.depends('transport', 'grpc');

		o = s.taboption('transport', form.Value, 'grpc_idle_timeout', 'gRPC 空闲超时（秒）');
		o.modalonly = true;
		o.datatype = 'uinteger';
		o.depends('transport', 'grpc');

		o = s.taboption('transport', form.Value, 'grpc_health_check_timeout', 'gRPC 健康检查超时（秒）');
		o.modalonly = true;
		o.datatype = 'uinteger';
		o.depends('transport', 'grpc');

		o = s.taboption('transport', form.Flag, 'grpc_permit_without_stream', 'gRPC 允许无流时检查');
		o.modalonly = true;
		o.default = o.disabled;
		o.depends('transport', 'grpc');

		o = s.taboption('transport', form.Value, 'grpc_initial_windows_size', 'gRPC 初始窗口大小');
		o.modalonly = true;
		o.datatype = 'uinteger';
		o.depends('transport', 'grpc');

		// HTTPUpgrade
		o = s.taboption('transport', form.Value, 'httpupgrade_path', 'HTTPUpgrade 路径');
		o.modalonly = true;
		o.placeholder = '/';
		o.depends('transport', 'httpupgrade');

		o = s.taboption('transport', form.Value, 'httpupgrade_host', 'HTTPUpgrade Host');
		o.modalonly = true;
		o.depends('transport', 'httpupgrade');

		// XHTTP
		o = s.taboption('transport', form.ListValue, 'xhttp_mode', 'XHTTP 模式');
		o.modalonly = true;
		o.default = 'auto';
		o.value('auto', 'auto');
		o.value('packet-up', 'packet-up');
		o.value('stream-up', 'stream-up');
		o.value('stream-one', 'stream-one');
		o.depends('transport', 'xhttp');

		o = s.taboption('transport', form.Value, 'xhttp_path', 'XHTTP 路径');
		o.modalonly = true;
		o.placeholder = '/';
		o.depends('transport', 'xhttp');

		o = s.taboption('transport', form.Value, 'xhttp_host', 'XHTTP Host');
		o.modalonly = true;
		o.depends('transport', 'xhttp');

		o = s.taboption('transport', form.TextValue, 'xhttp_extra', 'XHTTP Extra（Base64 JSON）');
		o.modalonly = true;
		o.rows = 3;
		o.depends('transport', 'xhttp');

		// User-Agent（WS / gRPC / HTTPUpgrade / XHTTP / MASQUE）
		o = s.taboption('transport', form.Value, 'user_agent', 'User-Agent');
		o.modalonly = true;
		o.depends('transport', 'ws');
		o.depends('transport', 'grpc');
		o.depends('transport', 'httpupgrade');
		o.depends('transport', 'xhttp');
		o.depends('protocol', 'masque');

		// TLS / REALITY
		o = s.taboption('transport', form.Flag, 'tls', '启用 TLS');
		o.default = o.disabled;
		o.modalonly = true;
		dependsStreamProtocol(o);

		o = s.taboption('transport', form.Flag, 'reality', '启用 REALITY');
		o.default = o.disabled;
		o.modalonly = true;
		o.depends('tls', '1');

		o = s.taboption('transport', form.Value, 'tls_serverName', 'SNI / ServerName');
		o.modalonly = true;
		o.depends('tls', '1');
		o.depends('protocol', 'hysteria2');
		o.depends('protocol', 'masque');

		o = s.taboption('transport', form.Flag, 'utls', '启用 uTLS 指纹');
		o.default = o.disabled;
		o.modalonly = true;
		o.depends('tls', '1');

		o = s.taboption('transport', form.Value, 'fingerprint', '指纹（Fingerprint）');
		o.modalonly = true;
		o.value('', '无');
		o.value('chrome', 'chrome');
		o.value('firefox', 'firefox');
		o.value('safari', 'safari');
		o.value('edge', 'edge');
		o.value('ios', 'ios');
		o.value('android', 'android');
		o.value('random', 'random');
		o.value('randomized', 'randomized');
		o.depends('utls', '1');
		o.depends('reality', '1');

		o = s.taboption('transport', form.Value, 'tls_pinSHA256', 'TLS 证书 SHA256 指纹');
		o.modalonly = true;
		o.depends('tls', '1');
		o.depends('protocol', 'hysteria2');

		o = s.taboption('transport', form.Value, 'tls_CertByName', 'TLS 验证证书名称');
		o.modalonly = true;
		o.depends('tls', '1');
		o.depends('protocol', 'hysteria2');

		o = s.taboption('transport', form.Flag, 'ech', '启用 ECH');
		o.default = o.disabled;
		o.modalonly = true;
		o.depends('tls', '1');

		o = s.taboption('transport', form.Value, 'ech_config', 'ECH Config');
		o.modalonly = true;
		o.depends('ech', '1');

		o = s.taboption('transport', form.Value, 'reality_publicKey', 'REALITY 公钥');
		o.modalonly = true;
		o.depends('reality', '1');

		o = s.taboption('transport', form.Value, 'reality_shortId', 'REALITY ShortId');
		o.modalonly = true;
		o.depends('reality', '1');

		o = s.taboption('transport', form.Value, 'reality_spiderX', 'REALITY SpiderX');
		o.modalonly = true;
		o.placeholder = '/';
		o.depends('reality', '1');

		o = s.taboption('transport', form.Flag, 'use_mldsa65Verify', '启用 ML-DSA-65 校验');
		o.default = o.disabled;
		o.modalonly = true;
		o.depends('reality', '1');

		o = s.taboption('transport', form.Value, 'reality_mldsa65Verify', 'ML-DSA-65 Verify');
		o.modalonly = true;
		o.depends('use_mldsa65Verify', '1');

		// ================================================================
		// 分流 / 接口
		// ================================================================
		o = s.taboption('special', form.ListValue, 'default_node', '默认节点');
		o.modalonly = true;
		o.value('_direct', '直连');
		o.value('_blackhole', '阻断');
		nodes.forEach(function(n) {
			if (n.protocol === '_shunt') return;
			const id = n['.name'];
			o.value(id, n.remarks || id);
		});
		o.depends('protocol', '_shunt');

		o = s.taboption('special', form.Value, 'shunt_group', '分流规则分组');
		o.modalonly = true;
		o.placeholder = '留空匹配所有分组；多个分组用逗号分隔，如 Direct,Proxy';
		o.description = '留空默认加载“规则管理”中的所有分流规则；填写单个或多个分组（英文逗号分隔）则仅加载对应分组规则。';
		o.depends('protocol', '_shunt');

		o = s.taboption('special', form.ListValue, 'domainStrategy', '域名解析策略');
		o.modalonly = true;
		o.default = 'IPOnDemand';
		o.value('AsIs', 'AsIs');
		o.value('IPIfNonMatch', 'IPIfNonMatch');
		o.value('IPOnDemand', 'IPOnDemand');
		o.depends('protocol', '_shunt');

		o = s.taboption('special', form.ListValue, 'domainMatcher', '域名匹配算法');
		o.modalonly = true;
		o.default = 'hybrid';
		o.value('hybrid', 'hybrid');
		o.value('linear', 'linear');
		o.depends('protocol', '_shunt');

		o = s.taboption('special', form.Flag, 'write_ipset_direct', '写入直连集合（nftset）');
		o.default = o.disabled;
		o.modalonly = true;
		o.description = '开启后将直连规则匹配的 IP 写入 nftables 直连集合，减少重复经由 Xray 转发。';
		o.depends('protocol', '_shunt');

		o = s.taboption('special', form.Flag, 'enable_geoview_ip', '启用 Geoview 提取 IP');
		o.default = o.disabled;
		o.modalonly = true;
		o.description = '开启后启动时使用 Geoview 从 GeoIP 规则预加载直连 IP 段到 nftables 集合。';
		o.depends('protocol', '_shunt');

		shuntRules.forEach(function(rule) {
			const ruleId = rule['.name'];
			const ruleLabel = (rule.remarks || ruleId) + (rule.group ? ' [' + rule.group + ']' : '');
			const ro = s.taboption('special', form.ListValue, ruleId, '规则：' + ruleLabel);
			ro.modalonly = true;
			ro.default = '';
			ro.value('', '不使用');
			ro.value('_default', '默认节点');
			ro.value('_direct', '直连');
			ro.value('_blackhole', '阻断');
			nodes.forEach(function(n) {
				if (n.protocol === '_shunt') return;
				const id = n['.name'];
				ro.value(id, n.remarks || id);
			});
			ro.depends('protocol', '_shunt');
		});


		o = s.taboption('special', form.Value, 'iface', '网络接口名称');
		o.modalonly = true;
		o.placeholder = '例如 wg0 / eth1';
		o.depends('protocol', '_iface');

		// ================================================================
		// 高级选项
		// ================================================================
		o = s.taboption('advanced', form.ListValue, 'chain_proxy', '链式代理');
		o.modalonly = true;
		o.default = '';
		o.value('', '关闭');
		o.value('1', '前置代理');
		o.value('2', '落地代理');

		o = s.taboption('advanced', form.ListValue, 'preproxy_node', '前置代理节点');
		o.modalonly = true;
		o.value('', '无');
		nodes.forEach(function(n) {
			const id = n['.name'];
			o.value(id, n.remarks || id);
		});
		o.depends('chain_proxy', '1');

		o = s.taboption('advanced', form.ListValue, 'to_node', '落地代理节点');
		o.modalonly = true;
		o.value('', '无');
		nodes.forEach(function(n) {
			const id = n['.name'];
			o.value(id, n.remarks || id);
		});
		o.depends('chain_proxy', '2');

		o = s.taboption('advanced', form.ListValue, 'domain_strategy', '节点出站域名策略');
		o.modalonly = true;
		o.default = 'UseIP';
		o.value('UseIP', 'UseIP');
		o.value('UseIPv4', 'UseIPv4');
		o.value('UseIPv6', 'UseIPv6');
		o.value('AsIs', 'AsIs');

		o = s.taboption('advanced', form.ListValue, 'domain_resolver', '域名解析器');
		o.modalonly = true;
		o.default = '';
		o.value('', '默认');
		o.value('udp', 'UDP');
		o.value('tcp', 'TCP');
		o.value('https', 'DoH');

		o = s.taboption('advanced', form.Value, 'domain_resolver_dns', '解析器 DNS 地址');
		o.modalonly = true;
		o.depends('domain_resolver', 'udp');
		o.depends('domain_resolver', 'tcp');

		o = s.taboption('advanced', form.Value, 'domain_resolver_dns_https', '解析器 DoH 地址');
		o.modalonly = true;
		o.depends('domain_resolver', 'https');

		o = s.taboption('advanced', form.Flag, 'mux', '启用 Mux 多路复用');
		o.modalonly = true;
		o.default = o.disabled;

		o = s.taboption('advanced', form.Value, 'mux_concurrency', 'Mux 最大并发数');
		o.modalonly = true;
		o.datatype = 'integer';
		o.default = '8';
		o.depends('mux', '1');

		o = s.taboption('advanced', form.Value, 'xudp_concurrency', 'XUDP 并发数');
		o.modalonly = true;
		o.datatype = 'uinteger';
		o.default = '8';
		o.depends('mux', '1');

		o = s.taboption('advanced', form.ListValue, 'xudp_proxy_udp443', 'XUDP 处理 UDP 443');
		o.modalonly = true;
		o.default = 'reject';
		o.value('reject', 'reject');
		o.value('allow', 'allow');
		o.value('skip', 'skip');
		o.depends('mux', '1');

		o = s.taboption('advanced', form.Flag, 'tcp_fast_open', 'TCP Fast Open');
		o.modalonly = true;
		o.default = o.disabled;

		o = s.taboption('advanced', form.Flag, 'tcpMptcp', 'MPTCP');
		o.modalonly = true;
		o.default = o.disabled;

		o = s.taboption('advanced', form.Flag, 'happy_eyeballs', 'Happy Eyeballs');
		o.modalonly = true;
		o.default = o.disabled;

		ensureToffCss();
		// ================================================================
		// 节点列表表格：延迟测速按钮
		// ================================================================
		o = s.option(form.DummyValue, '_url_test', '延迟');
		o.modalonly = false;
		o.rawhtml = true;
		o.textvalue = function(section_id) {
			const proto = uci.get('traffic_offloading', section_id, 'protocol') || '';
			if (proto === '_shunt' || proto === '_iface') {
				return E('span', { 'style': 'color:#888;' }, '—');
			}
			const btn = E('button', {
				'class': 'btn cbi-button cbi-button-action',
				'type': 'button',
				'click': function(ev) {
					ev.preventDefault();
					ev.stopPropagation();
					btn.disabled = true;
					btn.textContent = '测速中…';
					btn.style.color = '';
					callUrlTestNode(section_id).then(function(res) {
						btn.disabled = false;
						if (res && res.code === 0 && res.ms > 0) {
							btn.textContent = res.ms + ' ms';
							btn.style.color = res.ms < 100 ? '#2e7d32' : (res.ms <= 500 ? '#eab308' : (res.ms < 1000 ? '#f97316' : '#c62828'));
						} else if (res && res.http_code > 0) {
							btn.textContent = 'HTTP ' + res.http_code;
							btn.style.color = '#c62828';
						} else {
							btn.textContent = '超时 / 失败';
							btn.style.color = '#c62828';
						}
					}).catch(function(err) {
						btn.disabled = false;
						btn.textContent = '失败';
						btn.style.color = '#c62828';
						ui.addNotification(null, E('p', '节点测速异常：' + err.message), 'error');
					});
				}
			}, '测速');
			return btn;
		};

		return m.render().then(function(el) { return E('div', { 'class': 'toff-view' }, [ el.firstElementChild ? (el.insertBefore(E('details', { 'class': 'toff-help' }, [
				E('summary', {}, '节点列表使用帮助'),
				E('div', { 'class': 'toff-help-body' }, [
					E('ul', {}, [
					E('li', {}, [ (function() { const d = E('span', {}); d.innerHTML = '<strong>添加普通节点</strong>：点击“添加”，选择协议（VLESS / VMess / Trojan / Shadowsocks / Socks / HTTP / Hysteria2 / WireGuard / MASQUE），填入别名、地址、端口和对应认证参数；传输层与 TLS / REALITY 在“传输与 TLS”标签页填写。'; return d; })() ]),
					E('li', {}, [ (function() { const d = E('span', {}); d.innerHTML = '<strong>配置分流节点（_shunt）</strong>：新建或编辑协议为“分流”的节点，切到“分流 / 接口”标签页：'; return d; })() ]),
					E('li', {}, [ (function() { const d = E('span', {}); d.innerHTML = '\u3000• <strong>默认节点</strong>：未命中任何规则的流量出口（一般选代理节点，或白名单模式选直连）。'; return d; })() ]),
					E('li', {}, [ (function() { const d = E('span', {}); d.innerHTML = '\u3000• <strong>分流规则分组</strong>：留空默认加载“规则管理”里的所有分组；填写如 <code>Direct,Proxy</code> 则仅加载对应分组。'; return d; })() ]),
					E('li', {}, [ (function() { const d = E('span', {}); d.innerHTML = '\u3000• <strong>按规则选出口</strong>：下方会列出每条分流规则，按需选“直连 / 阻断 / 默认节点 / 具体节点”。'; return d; })() ]),
					E('li', {}, [ (function() { const d = E('span', {}); d.innerHTML = '\u3000• <strong>写入直连集合 / Geoview 提取 IP</strong>：建议开启，可让国内 IP 直接由 nftables 放行，降低 Xray CPU 占用。'; return d; })() ]),
					E('li', {}, [ (function() { const d = E('span', {}); d.innerHTML = '<strong>自定义接口（_iface）</strong>：填写系统接口名（如 <code>wg0</code>、<code>eth1</code>），让匹配流量从指定接口直出。'; return d; })() ]),
					E('li', {}, [ (function() { const d = E('span', {}); d.innerHTML = '<strong>节点延迟测速</strong>：点击节点行「延迟」列的「测速」按钮，会使用「其他设置 → 测速 URL」通过路由器临时代理测量该节点真实延迟（分流与自定义接口显示 <code>—</code>）。'; return d; })() ]),
					E('li', {}, [ (function() { const d = E('span', {}); d.innerHTML = '<strong>链式代理与进阶参数</strong>：可在“高级选项”中设置前置/落地代理（避免循环指向自己）、XUDP、Happy Eyeballs、域名匹配器等；Hysteria2 混淆/带宽、MASQUE/WARP、WS EarlyData、gRPC 心跳、TLS 指纹/证书锁定及 REALITY ML-DSA-65 验签均已接入 <code>util_xray.uc</code>。'; return d; })() ])
					])
				])
			]), el.querySelector('.cbi-section') || null), el) : el ]); });
	}
});
