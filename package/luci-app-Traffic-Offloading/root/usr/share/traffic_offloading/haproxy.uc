#!/usr/bin/env ucode
'use strict';

import * as fs from 'fs';
import { cursor } from 'uci';

const APPNAME = 'traffic_offloading';
const C_CONFIG = 'traffic_offloading';
const LOG_FILE = '/tmp/log/' + APPNAME + '.log';
const UTILS_SH = '/usr/share/' + APPNAME + '/utils.sh';

let uci = cursor();

function sh_quote(s) {
	return "'" + replace(sprintf('%s', s ?? ''), /'/g, "'\\''") + "'";
}

function sh_exec(cmd) {
	let p = fs.popen(cmd, 'r');
	if (!p) return '';
	let out = p.read('all') ?? '';
	p.close();
	return trim(out);
}

function uci_get(section, option) {
	if (!section) return null;
	if (option != null)
		return uci.get(C_CONFIG, section, option);
	return uci.get_all(C_CONFIG, section);
}

function log_msg(level, msg) {
	let t = localtime();
	let ts = sprintf('%04d-%02d-%02d %02d:%02d:%02d: ', t.year, t.mon, t.mday, t.hour, t.min, t.sec);
	let indent = '';
	if (level >= 1) {
		for (let i = 0; i < level; i++)
			indent += '  ';
		indent += '- ';
	}
	let f = fs.open(LOG_FILE, 'a');
	if (f) {
		f.write(ts + indent + msg + '\n');
		f.close();
	}
}

function get_cache_var(k) {
	let v = sh_exec(sprintf('. %s ; get_cache_var %s', sh_quote(UTILS_SH), sh_quote(k)));
	return v != '' ? v : null;
}

function set_cache_var(k, v) {
	if (k == null || v == null) return;
	system(sprintf('. %s ; set_cache_var %s %s', sh_quote(UTILS_SH), sh_quote(k), sh_quote(v)));
}

function get_socks_port_by_cache(node_id) {
	return get_cache_var('node_' + node_id + '_socks_port');
}

function set_socks_port_to_cache(node_id, port) {
	set_cache_var('node_' + node_id + '_socks_port', port);
}

function get_new_port() {
	return sh_exec(sprintf('. %s ; get_new_port auto tcp,udp', sh_quote(UTILS_SH)));
}

function is_ipv4(s) {
	let m = match(s, /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
	if (!m) return false;
	for (let i = 1; i <= 4; i++) {
		let n = int(m[i]);
		if (n < 0 || n > 255) return false;
	}
	return true;
}

function is_ipv6(s) {
	if (index(s, ':') < 0) return false;
	let bare = replace(s, /^\[(.*)\]$/, '$1');
	return index(bare, ':') >= 0 && match(bare, /^[0-9a-fA-F:.]+$/) != null;
}

function is_ip(s) {
	if (!s) return false;
	return is_ipv4(s) || is_ipv6(s);
}

function get_ip_port_from(str) {
	let s = sprintf('%s', str ?? '');
	let m = match(s, /^(.*)[:#]([0-9]+)$/);
	if (m) return [ m[1], m[2] ];
	return [ s, '' ];
}

function get_args(argv) {
	let res = {};
	for (let i = 0; i < length(argv); i++) {
		let a = argv[i];
		if (substr(a, 0, 1) == '-' && i + 1 < length(argv)) {
			res[a] = argv[i + 1];
			i++;
		}
	}
	return res;
}

let var_args = get_args(ARGV);
let haproxy_path = var_args['-path'] ?? '';
let haproxy_conf = var_args['-conf'] ?? 'config.cfg';
let haproxy_dns = '127.0.0.1';

let cpu_thread = sh_exec('grep -c "^processor" /proc/cpuinfo 2>/dev/null');
if (!match(cpu_thread, /^\d+$/) || int(cpu_thread) < 1)
	cpu_thread = '1';

let health_check_type = uci_get('@global_haproxy[0]', 'health_check_type') ?? 'tcp';
let health_check_inter = uci_get('@global_haproxy[0]', 'health_check_inter') ?? '60';
let balancing_strategy = uci_get('@global_haproxy[0]', 'balancingStrategy') ?? 'roundrobin';
let console_port = uci_get('@global_haproxy[0]', 'console_port') ?? '';
let bind_local = uci_get('@global_haproxy[0]', 'bind_local') ?? '0';
let bind_address = bind_local == '1' ? '127.0.0.1' : '0.0.0.0';

log_msg(0, 'HAProxy: ');
log_msg(1, sprintf('Console Port: %s', console_port));
system('mkdir -p ' + sh_quote(haproxy_path));
let haproxy_file = haproxy_path + '/' + haproxy_conf;

let f_out = fs.open(haproxy_file, 'a');
if (!f_out) {
	log_msg(1, sprintf('Failed to open %s', haproxy_file));
	exit(1);
}

let dns_parts = split(haproxy_dns, ',');
let dns_lines = [];
for (let i = 0; i < length(dns_parts); i++) {
	let w = trim(dns_parts[i]);
	if (w == '') continue;
	let s = replace(w, /#/g, ':');
	if (index(s, ':') < 0) s += ':53';
	push(dns_lines, sprintf('\tnameserver dns%d %s', length(dns_lines) + 1, s));
}

let header = sprintf(
	'global\n' +
	'\tdaemon\n' +
	'\tlog 127.0.0.1 local2\n' +
	'\tmaxconn 60000\n' +
	'\tstats socket %s/haproxy.sock\n' +
	'\tnbthread %s\n' +
	'\texternal-check\n' +
	'\tinsecure-fork-wanted\n' +
	'\tspread-checks 20\n' +
	'\ttune.max-checks-per-thread 5\n\n' +
	'defaults\n' +
	'\tmode tcp\n' +
	'\tlog global\n' +
	'\toption tcplog\n' +
	'\toption dontlognull\n' +
	'\toption abortonclose\n' +
	'\t#option forwardfor except 127.0.0.0/8\n' +
	'\toption redispatch\n' +
	'\tretries 2\n' +
	'\ttimeout http-request 10s\n' +
	'\ttimeout queue 1m\n' +
	'\ttimeout connect 10s\n' +
	'\ttimeout client 1m\n' +
	'\ttimeout server 1m\n' +
	'\ttimeout http-keep-alive 10s\n' +
	'\ttimeout check 10s\n' +
	'\tmaxconn 3000\n\n' +
	'resolvers mydns\n' +
	'\tresolve_retries 1\n' +
	'\ttimeout resolve 5s\n' +
	'\thold valid 600s\n' +
	'%s\n',
	haproxy_path,
	cpu_thread,
	join('\n', dns_lines)
);

f_out.write(header);

let listens = {};

uci.foreach(C_CONFIG, 'haproxy_config', function(t) {
	if (t.enabled != '1') return;

	let server_remark = null;
	let server_address = null;
	let server_port = null;
	let lbss = t.lbss;
	let listen_port = int(t.haproxy_port ?? 0);
	let server_node = uci_get(lbss);
	let hop = (health_check_type == 'script_logic' && server_node)
		? (server_node.hysteria_hop ?? server_node.hysteria2_hop)
		: null;
	if (hop) hop = replace(sprintf('%s', hop), /:/g, '-');

	if (server_node && server_node.address && (server_node.port || hop)) {
		server_port = server_node.port ?? hop;
		server_address = server_node.address;
		server_remark = server_address + ':' + server_port;
		t.origin_address = server_address;
		t.origin_port = server_port;

		if (health_check_type == 'script_logic' && server_node.type != 'Socks') {
			let cache = get_socks_port_by_cache(server_node['.name']);
			let new_port;
			if (cache) {
				new_port = cache;
			} else {
				new_port = get_new_port();
				let config_file = sprintf('%s_%s.json', t['.name'], new_port);
				let run_args = sprintf(
					'flag=%s node=%s bind=%s socks_port=%s config_file=%s',
					new_port, server_node['.name'], '127.0.0.1', new_port, config_file
				);
				system(sprintf('/usr/share/%s/app.sh run_socks %s > /dev/null', APPNAME, sh_quote(run_args)));
				set_socks_port_to_cache(server_node['.name'], new_port);
			}
			server_address = '127.0.0.1';
			server_port = new_port;
		}
	} else {
		let pair = get_ip_port_from(lbss);
		server_address = pair[0];
		server_port = pair[1];
		server_remark = server_address + ':' + server_port;
		t.origin_address = server_address;
		t.origin_port = server_port;
	}

	if (server_address && server_port && listen_port > 0) {
		let port_key = sprintf('%d', listen_port);
		if (!listens[port_key])
			listens[port_key] = [];
		t.server_remark = server_remark;
		t.server_address = server_address;
		t.server_port = server_port;
		push(listens[port_key], t);
	} else {
		log_msg(1, 'Discard one obviously invalid node.');
	}
});

let inter_m = match(sprintf('%s', health_check_inter), /^(\d+)/);
let inter = inter_m ? int(inter_m[1]) : 60;
if (inter < 20) inter = 20;
// Bound transition checks so long normal intervals do not delay removal or recovery.
let fastinter = int(inter / 2);
if (fastinter > 15) fastinter = 15;
if (fastinter < 10) fastinter = 10;
let downinter = int((inter * 3 + 1) / 2);
let inter_arg = sprintf('inter %ds fastinter %ds downinter %ds', inter, fastinter, downinter);

let sort_ports = [];
for (let k in keys(listens))
	push(sort_ports, int(k));
sort(sort_ports, function(a, b) { return a - b; });

function server_endpoint(o) {
	let address = replace(sprintf('%s', o.server_address ?? ''), /^\[(.*)\]$/, '$1');
	if (index(address, ':') >= 0) address = '[' + address + ']';
	return address + ':' + o.server_port;
}

let check_counts = {};
if (health_check_type == 'script_logic') {
	for (let i = 0; i < length(sort_ports); i++) {
		let port_key = sprintf('%d', sort_ports[i]);
		let entries = listens[port_key];
		for (let j = 0; j < length(entries); j++) {
			let o = entries[j];
			// Domains can resolve to different IPs; share checks only for actual IP endpoints.
			if (is_ip(o.server_address)) {
				let ep = server_endpoint(o);
				check_counts[ep] = (check_counts[ep] ?? 0) + 1;
			}
		}
	}
}

let shared_checks = [];
let shared_check_names = {};

for (let i = 0; i < length(sort_ports); i++) {
	let port = sort_ports[i];
	let port_key = sprintf('%d', port);
	log_msg(1, sprintf('Entrance %s:%d', bind_address, port));

	f_out.write(sprintf(
		'\nlisten %d\n' +
		'\tbind %s:%d\n' +
		'\tmode tcp\n' +
		'\tbalance %s\n',
		port, bind_address, port, balancing_strategy
	));

	if (health_check_type == 'script_logic') {
		f_out.write(sprintf(
			'\toption external-check\n' +
			'\texternal-check command "/usr/share/%s/haproxy_check.sh"\n',
			APPNAME
		));
	}

	let count_m = 1;
	let count_b = 1;
	let entries = listens[port_key];
	for (let j = 0; j < length(entries); j++) {
		let o = entries[j];
		let remark = replace(sprintf('%s', o.server_remark ?? ''), /[\[\]]/g, '');
		if (sprintf('%s', o.backup ?? '') != '1') {
			remark = sprintf('M%d-%s', count_m, remark);
			count_m++;
		} else {
			remark = sprintf('B%d-%s', count_b, remark);
			count_b++;
		}
		let server = server_endpoint(o);
		let check_arg = 'check ' + inter_arg + ' rise 2 fall 2';
		if ((check_counts[server] ?? 0) > 1) {
			let name = shared_check_names[server];
			if (!name) {
				name = 'check_' + (length(shared_checks) + 1);
				shared_check_names[server] = name;
				push(shared_checks, { name: name, server: server });
			}
			check_arg = 'track ' + APPNAME + '_health_checks/' + name;
		}
		let resolvers = is_ip(o.server_address) ? '' : 'resolvers mydns';
		let backup = sprintf('%s', o.backup ?? '') == '1' ? 'backup' : '';
		let line_parts = [ 'server', remark, server, 'weight', sprintf('%s', o.lbweight ?? '1') ];
		if (resolvers != '') push(line_parts, resolvers);
		push(line_parts, check_arg);
		if (backup != '') push(line_parts, backup);

		f_out.write('\t' + join(' ', line_parts) + '\n');

		if (o.export != '0') {
			system(sprintf(
				'. %s ; add_ip2route %s %s',
				sh_quote(UTILS_SH),
				sh_quote(o.origin_address),
				sh_quote(o.export ?? '')
			));
		}

		log_msg(2, sprintf('Node: %s:%s, Weight: %s', o.origin_address, o.origin_port, o.lbweight ?? '1'));
	}
}

// A separate backend keeps manual maintenance on one listener from affecting others.
if (length(shared_checks) > 0) {
	f_out.write(sprintf(
		'\nbackend %s_health_checks\n' +
		'\tmode tcp\n' +
		'\toption external-check\n' +
		'\texternal-check command "/usr/share/%s/haproxy_check.sh"\n',
		APPNAME, APPNAME
	));
	for (let i = 0; i < length(shared_checks); i++) {
		let check = shared_checks[i];
		f_out.write(sprintf('\tserver %s %s check %s rise 2 fall 2\n', check.name, check.server, inter_arg));
	}
}

// Console config
let console_user = uci_get('@global_haproxy[0]', 'console_user') ?? '';
let console_password = uci_get('@global_haproxy[0]', 'console_password') ?? '';
let auth_line = (console_user != '' && console_password != '')
	? ('stats auth ' + console_user + ':' + console_password)
	: '';

f_out.write(sprintf(
	'\nlisten console\n' +
	'\tbind 0.0.0.0:%s\n' +
	'\tmode http\n' +
	'\tstats refresh 30s\n' +
	'\tstats uri /\n' +
	'\tstats admin if TRUE\n' +
	'\t%s\n',
	console_port, auth_line
));

f_out.close();

// Built-in health check URL
if (health_check_type == 'script_logic') {
	let probe_url = trim(sprintf('%s', uci_get('@global_haproxy[0]', 'health_probe_url') ?? ''));
	if (probe_url == '')
		probe_url = 'https://www.google.com/generate_204';
	set_cache_var('HAPROXY_PROBE_URL', probe_url);
}
