'use strict';
'require view';
'require form';
'require uci';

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
		const m = new form.Map('traffic_offloading', '访问控制',
			'为指定设备（IP/MAC）或接口分配专用 Xray 节点与独立 DNS 策略。');

		let s, o;
		s = m.section(form.NamedSection, '@global[0]', 'global', '全局开关');
		s.anonymous = true;
		s.addremove = false;

		o = s.option(form.Flag, 'acl_enable', '启用访问控制');
		o.default = o.disabled;
		o.rmempty = false;

		s = m.section(form.GridSection, 'acl_rule', '访问控制规则');
		s.addremove = true;
		s.anonymous = true;
		s.modaltitle = '编辑访问控制规则';
		s.tab('basic', '基本设置');
		s.tab('dns', '独立 DNS 与日志');

		// --- 基本设置 ---
		o = s.taboption('basic', form.Flag, 'enabled', '启用');
		o.default = o.enabled;
		o.editable = true;

		o = s.taboption('basic', form.Value, 'remarks', '别名');
		o.rmempty = false;

		o = s.taboption('basic', form.ListValue, 'mode', '代理模式');
		o.default = '1';
		o.value('0', '不代理（直连）');
		o.value('1', '指定节点');
		o.value('2', '使用默认节点');
		o.textvalue = function(section_id) {
			const val = this.cfgvalue(section_id);
			const labels = { '0': '直连', '1': '指定节点', '2': '默认节点' };
			return labels[val] || val || '';
		};

		o = s.taboption('basic', form.Value, 'interface', '指定接口');
		o.modalonly = true;
		o.placeholder = '例如 lan / br-lan';

		o = s.taboption('basic', form.DynamicList, 'sources', '来源 IP / MAC');
		o.modalonly = true;

		o = s.taboption('basic', form.ListValue, 'node', '节点');
		o.value('', '无');
		nodes.forEach(function(n) {
			const id = n['.name'];
			o.value(id, n.remarks || id);
		});
		o.depends('mode', '1');

		o = s.taboption('basic', form.Value, 'tcp_no_redir_ports', 'TCP 不转发端口');
		o.default = 'disable';
		o.modalonly = true;
		o.depends('mode', '1');
		o.depends('mode', '2');

		o = s.taboption('basic', form.Value, 'udp_no_redir_ports', 'UDP 不转发端口');
		o.default = 'disable';
		o.modalonly = true;
		o.depends('mode', '1');
		o.depends('mode', '2');

		o = s.taboption('basic', form.Value, 'tcp_redir_ports', 'TCP 转发端口');
		o.default = '1:65535';
		o.modalonly = true;
		o.depends('mode', '1');
		o.depends('mode', '2');

		o = s.taboption('basic', form.Value, 'udp_redir_ports', 'UDP 转发端口');
		o.default = '1:65535';
		o.modalonly = true;
		o.depends('mode', '1');
		o.depends('mode', '2');

		// --- 独立 DNS 与日志 ---
		o = s.taboption('dns', form.Flag, 'log', '启用独立日志');
		o.default = o.disabled;
		o.modalonly = true;
		o.depends('mode', '1');

		o = s.taboption('dns', form.ListValue, 'loglevel', '日志等级');
		o.default = 'warn';
		o.value('debug', 'debug');
		o.value('info', 'info');
		o.value('warn', 'warn');
		o.value('error', 'error');
		o.value('none', 'none');
		o.modalonly = true;
		o.depends('log', '1');

		o = s.taboption('dns', form.ListValue, 'direct_dns_query_strategy', '直连查询策略');
		o.default = 'UseIP';
		o.value('UseIP', 'UseIP');
		o.value('UseIPv4', 'UseIPv4');
		o.value('UseIPv6', 'UseIPv6');
		o.modalonly = true;
		o.depends('mode', '1');

		o = s.taboption('dns', form.ListValue, 'remote_dns_protocol', '远程 DNS 协议');
		o.default = 'tcp';
		o.value('tcp', 'TCP');
		o.value('doh', 'DoH');
		o.value('udp', 'UDP');
		o.modalonly = true;
		o.depends('mode', '1');

		o = s.taboption('dns', form.ListValue, 'remote_dns_detour', '远程 DNS 出口');
		o.default = 'remote';
		o.value('remote', '远程代理');
		o.value('direct', '直连');
		o.modalonly = true;
		o.depends('mode', '1');

		o = s.taboption('dns', form.Value, 'remote_dns', '远程 DNS');
		o.default = '1.1.1.1:53';
		o.datatype = 'or(ipaddr,ipaddrport(1))';
		o.modalonly = true;
		o.depends('remote_dns_protocol', 'tcp');
		o.depends('remote_dns_protocol', 'udp');

		o = s.taboption('dns', form.Value, 'remote_dns_doh', '远程 DNS DoH');
		o.default = 'https://1.1.1.1/dns-query';
		o.modalonly = true;
		o.depends('remote_dns_protocol', 'doh');

		o = s.taboption('dns', form.Value, 'remote_dns_client_ip', '远程 DNS EDNS Client IP');
		o.datatype = 'ipaddr';
		o.modalonly = true;
		o.depends('mode', '1');

		o = s.taboption('dns', form.ListValue, 'remote_dns_query_strategy', '远程查询策略');
		o.default = 'UseIPv4';
		o.value('UseIP', 'UseIP');
		o.value('UseIPv4', 'UseIPv4');
		o.value('UseIPv6', 'UseIPv6');
		o.modalonly = true;
		o.depends('mode', '1');

		o = s.taboption('dns', form.Flag, 'remote_fakedns', '远程 FakeDNS');
		o.default = o.disabled;
		o.modalonly = true;
		o.depends('mode', '1');

		o = s.taboption('dns', form.Value, 'remote_rewrite_ttl', '远程 DNS 最小 TTL');
		o.datatype = 'uinteger';
		o.modalonly = true;
		o.depends('mode', '1');

		ensureToffCss();
		return m.render().then(function(el) { return E('div', { 'class': 'toff-view' }, [ el.firstElementChild ? (el.insertBefore(E('details', { 'class': 'toff-help' }, [
				E('summary', {}, '访问控制使用帮助'),
				E('div', { 'class': 'toff-help-body' }, [
					E('ul', {}, [
					E('li', {}, [ (function() { const d = E('span', {}); d.innerHTML = '<strong>生效前提</strong>：必须先在“主要”页面开启“启用访问控制”，本页规则才会生效。'; return d; })() ]),
					E('li', {}, [ (function() { const d = E('span', {}); d.innerHTML = '<strong>来源（sources）</strong>：填写要单独控制的设备 IP、网段（CIDR）或 MAC 地址，留空匹配所有未命中前面规则的设备。'; return d; })() ]),
					E('li', {}, [ (function() { const d = E('span', {}); d.innerHTML = '<strong>接口（interface）</strong>：可选指定 LAN / VLAN 接口名（如 <code>br-lan</code>），仅对该接口生效。'; return d; })() ]),
					E('li', {}, [ (function() { const d = E('span', {}); d.innerHTML = '<strong>模式说明</strong>：可为指定设备设置“不代理（直连）”、“使用默认节点”或“指定单独节点”。'; return d; })() ]),
					E('li', {}, [ (function() { const d = E('span', {}); d.innerHTML = '<strong>独立端口与远程 DNS</strong>：可为特定设备单独指定转发/不转发端口及远程 DNS 协议与地址，互不干扰。'; return d; })() ]),
					E('li', {}, [ (function() { const d = E('span', {}); d.innerHTML = '<strong>匹配优先级</strong>：规则按列表从上到下顺序匹配，建议把针对单个设备的精确规则放在前面。'; return d; })() ])
					])
				])
			]), el.querySelector('.cbi-section') || null), el) : el ]); });
	}
});
