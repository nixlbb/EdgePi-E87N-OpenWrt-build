'use strict';
'require view';
'require form';
'require uci';
'require rpc';
'require poll';
'require ui';

const callStatus = rpc.declare({
	object: 'luci.traffic_offloading',
	method: 'status',
	expect: {}
});

const callRestart = rpc.declare({
	object: 'luci.traffic_offloading',
	method: 'restart',
	expect: {}
});

const callStop = rpc.declare({
	object: 'luci.traffic_offloading',
	method: 'stop',
	expect: {}
});

function renderStatus(data) {
	const running = data && data.running;
	const stateEl = E('span', {
		style: 'font-weight:bold;color:' + (running ? '#2e7d32' : '#c62828')
	}, running ? '运行中' : '未运行');

	return E('div', { 'class': 'cbi-section', 'id': 'toff-status-box' }, [
		E('table', { 'class': 'table' }, [
			E('tr', { 'class': 'tr' }, [
				E('td', { 'class': 'td left', 'width': '25%' }, '服务状态'),
				E('td', { 'class': 'td left' }, [ stateEl ])
			]),
			E('tr', { 'class': 'tr' }, [
				E('td', { 'class': 'td left' }, '当前节点'),
				E('td', { 'class': 'td left' }, (data && data.node_remark) ? data.node_remark : '-')
			]),
			E('tr', { 'class': 'tr' }, [
				E('td', { 'class': 'td left' }, 'Xray 版本'),
				E('td', { 'class': 'td left' }, (data && data.xray_version) ? data.xray_version : '-')
			]),
			E('tr', { 'class': 'tr' }, [
				E('td', { 'class': 'td left' }, '操作'),
				E('td', { 'class': 'td left' }, [
					E('button', {
						'class': 'btn cbi-button cbi-button-apply',
						'click': ui.createHandlerFn(this, function() {
							return callRestart().then(function() {
								ui.addNotification(null, E('p', '正在重启流量分流服务…'), 'info');
							});
						})
					}, '重启'),
					' ',
					E('button', {
						'class': 'btn cbi-button cbi-button-reset',
						'click': ui.createHandlerFn(this, function() {
							return callStop().then(function() {
								ui.addNotification(null, E('p', '正在停止流量分流服务…'), 'info');
							});
						})
					}, '停止')
				])
			])
		])
	]);
}

return view.extend({
	load: function() {
		return Promise.all([
			uci.load('traffic_offloading'),
			callStatus()
		]);
	},

	render: function(data) {
		const statusData = data[1] || {};
		const nodes = uci.sections('traffic_offloading', 'nodes') || [];

		const m = new form.Map('traffic_offloading', '流量分流',
			'OpenWrt 25.12 原生 JS 界面（Xray-core / nftables / TProxy）。');

		const s = m.section(form.NamedSection, '@global[0]', 'global', '基本设置');
		s.anonymous = true;
		s.addremove = false;

		s.tab('main', '主要');
		s.tab('dns', 'DNS');
		s.tab('socks', '主节点 Socks 与进阶');

		let o;

		// --- 主要 ---
		o = s.taboption('main', form.Flag, 'enabled', '主开关');
		o.rmempty = false;

		o = s.taboption('main', form.ListValue, 'node', '主节点');
		o.value('', '关闭（不使用）');
		nodes.forEach(function(n) {
			const id = n['.name'];
			const label = n.remarks ? (n.remarks + ' (' + id + ')') : id;
			o.value(id, label);
		});

		o = s.taboption('main', form.Flag, 'localhost_proxy', '路由器本机代理');
		o.default = o.enabled;
		o.rmempty = false;

		o = s.taboption('main', form.Flag, 'client_proxy', '局域网客户端代理');
		o.default = o.enabled;
		o.rmempty = false;

		o = s.taboption('main', form.Flag, 'acl_enable', '启用访问控制');
		o.default = o.disabled;
		o.rmempty = false;

		o = s.taboption('main', form.Flag, 'log_node', '启用日志');
		o.default = o.enabled;
		o.rmempty = false;

		o = s.taboption('main', form.ListValue, 'loglevel', '日志等级');
		o.default = 'error';
		o.value('debug', 'debug');
		o.value('info', 'info');
		o.value('warning', 'warning');
		o.value('error', 'error');
		o.value('none', 'none');
		o.depends('log_node', '1');

		// --- DNS（仅 Xray） ---
		o = s.taboption('dns', form.Flag, 'dns_redirect', 'DNS 劫持（重定向 53 端口）');
		o.default = o.enabled;
		o.rmempty = false;
		o.description = '开启后劫持局域网所有 53 端口 DNS 查询；关闭后仅劫持发往路由器本机 IP 的 DNS 查询。';

		o = s.taboption('dns', form.Value, 'dns_listen_port', '自定义 DNS 监听端口');
		o.datatype = 'port';
		o.placeholder = '留空自动分配';
		o.description = '自定义默认 Xray DNS 输入监听端口（例如 15353）；留空则启动时自动分配空闲端口。';

		o = s.taboption('dns', form.ListValue, 'direct_dns_protocol', '直连 DNS 协议');
		o.default = 'auto';
		o.value('auto', '自动');
		o.value('udp', 'UDP');
		o.value('tcp', 'TCP');

		o = s.taboption('dns', form.Value, 'direct_dns', '直连 DNS');
		o.default = '223.5.5.5';
		o.datatype = 'or(ipaddr,ipaddrport(1))';
		o.depends('direct_dns_protocol', 'udp');
		o.depends('direct_dns_protocol', 'tcp');

		o = s.taboption('dns', form.ListValue, 'direct_dns_query_strategy', '直连查询策略');
		o.default = 'UseIP';
		o.value('UseIP', 'UseIP');
		o.value('UseIPv4', 'UseIPv4');
		o.value('UseIPv6', 'UseIPv6');

		o = s.taboption('dns', form.ListValue, 'remote_dns_protocol', '远程 DNS 协议');
		o.default = 'tcp';
		o.value('tcp', 'TCP');
		o.value('doh', 'DoH');
		o.value('udp', 'UDP');

		o = s.taboption('dns', form.Value, 'remote_dns', '远程 DNS');
		o.default = '1.1.1.1';
		o.datatype = 'or(ipaddr,ipaddrport(1))';
		o.depends('remote_dns_protocol', 'tcp');
		o.depends('remote_dns_protocol', 'udp');

		o = s.taboption('dns', form.Value, 'remote_dns_doh', '远程 DNS DoH');
		o.default = 'https://1.1.1.1/dns-query';
		o.depends('remote_dns_protocol', 'doh');

		o = s.taboption('dns', form.ListValue, 'remote_dns_detour', '远程 DNS 出口');
		o.default = 'remote';
		o.value('remote', '远程代理');
		o.value('direct', '直连');

		o = s.taboption('dns', form.Value, 'remote_dns_client_ip', '远程 DNS EDNS Client IP');
		o.datatype = 'ipaddr';
		o.placeholder = '可选';

		o = s.taboption('dns', form.ListValue, 'remote_dns_query_strategy', '远程查询策略');
		o.default = 'UseIPv4';
		o.value('UseIP', 'UseIP');
		o.value('UseIPv4', 'UseIPv4');
		o.value('UseIPv6', 'UseIPv6');

		o = s.taboption('dns', form.Flag, 'remote_fakedns', '远程 FakeDNS');
		o.default = o.disabled;

		o = s.taboption('dns', form.Value, 'remote_rewrite_ttl', '远程 DNS 最小 TTL');
		o.datatype = 'uinteger';
		o.placeholder = '留空默认';

		o = s.taboption('dns', form.Flag, 'dnsmasq_dns_redirect', 'Dnsmasq 转发重定向');
		o.default = o.enabled;

		o = s.taboption('dns', form.Value, 'dnsmasq_servers', 'Dnsmasq 上游服务器');
		o.placeholder = '可选，多个用逗号分隔';

		o = s.taboption('dns', form.TextValue, 'dns_hosts', '域名覆盖（Hosts）');
		o.rows = 4;

		// --- 主节点 Socks 与进阶 ---
		o = s.taboption('socks', form.Flag, 'socks_enabled', '启用独立 Socks 列表');
		o.default = o.disabled;

		o = s.taboption('socks', form.Value, 'node_socks_port', '主节点 Socks 监听端口');
		o.datatype = 'port';
		o.default = '1070';

		o = s.taboption('socks', form.Flag, 'node_socks_bind_local', 'Socks 仅监听本地（127.0.0.1）');
		o.default = o.enabled;

		o = s.taboption('socks', form.Flag, 'flush_set', '重启时清空集合（nftset）');
		o.default = o.disabled;

		const viewNodes = [ renderStatus.call(this, statusData) ];

		return m.render().then(function(mapEl) {
			viewNodes.push(mapEl);
			const container = E('div', {}, viewNodes);

			poll.add(function() {
				return callStatus().then(function(res) {
					const oldBox = container.querySelector('#toff-status-box');
					if (oldBox && oldBox.parentNode) {
						oldBox.parentNode.replaceChild(renderStatus(res), oldBox);
					}
				});
			}, 5);

			return container;
		});
	}
});
