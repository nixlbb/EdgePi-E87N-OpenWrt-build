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
		const m = new form.Map('traffic_offloading', 'DNS 设置',
			'配置 DNS 劫持、直连/远程 DNS（均支持主备双地址）及 FakeDNS 选项。');

		const s = m.section(form.NamedSection, '@global[0]', 'global');
		s.anonymous = true;
		s.addremove = false;

		let o;

		o = s.option(form.Flag, 'dns_redirect', 'DNS 劫持');
		o.default = o.enabled;
		o.rmempty = false;
		o.description = '开启后劫持局域网及路由器本机 53 端口 DNS 查询并重定向至副本 dnsmasq；关闭后不进行任何 DNS 劫持/重定向，由下方“自定义 DNS 监听端口”监听来自客户端的 DNS 查询。';

		o = s.option(form.Value, 'dns_listen_port', '自定义 DNS 监听端口');
		o.datatype = 'port';
		o.placeholder = '留空自动分配';
		o.depends('dns_redirect', '0');
		o.description = '仅在关闭“DNS 劫持”时生效；Xray DNS 将监听 127.0.0.1:<端口>，接受来自局域网客户端或本机服务的 DNS 查询（TCP/UDP），留空自动分配。';

		o = s.option(form.ListValue, 'direct_dns_protocol', '直连 DNS 协议');
		o.default = 'auto';
		o.value('auto', '自动');
		o.value('udp', 'UDP');
		o.value('tcp', 'TCP');
		o.description = '选择“自动”时使用系统上游 DNS；选择 UDP 或 TCP 后会显示下方“直连 DNS”地址输入框。';

		o = s.option(form.Value, 'direct_dns', '直连 DNS（主）');
		o.default = '223.5.5.5';
		o.datatype = 'or(ipaddr,ipaddrport(1))';
		o.depends('direct_dns_protocol', 'udp');
		o.depends('direct_dns_protocol', 'tcp');

		o = s.option(form.Value, 'direct_dns_2', '直连 DNS（备）');
		o.default = '119.29.29.29';
		o.datatype = 'or(ipaddr,ipaddrport(1))';
		o.placeholder = '可选';
		o.depends('direct_dns_protocol', 'udp');
		o.depends('direct_dns_protocol', 'tcp');

		o = s.option(form.ListValue, 'direct_dns_query_strategy', '直连查询策略');
		o.default = 'UseIP';
		o.value('UseIP', 'UseIP');
		o.value('UseIPv4', 'UseIPv4');
		o.value('UseIPv6', 'UseIPv6');

		o = s.option(form.ListValue, 'remote_dns_protocol', '远程 DNS 协议');
		o.default = 'tcp';
		o.value('tcp', 'TCP');
		o.value('doh', 'DoH');
		o.value('udp', 'UDP');

		o = s.option(form.Value, 'remote_dns', '远程 DNS（主）');
		o.default = '1.1.1.1';
		o.datatype = 'or(ipaddr,ipaddrport(1))';
		o.depends('remote_dns_protocol', 'tcp');
		o.depends('remote_dns_protocol', 'udp');

		o = s.option(form.Value, 'remote_dns_2', '远程 DNS（备）');
		o.default = '8.8.8.8';
		o.datatype = 'or(ipaddr,ipaddrport(1))';
		o.placeholder = '可选';
		o.depends('remote_dns_protocol', 'tcp');
		o.depends('remote_dns_protocol', 'udp');

		o = s.option(form.Value, 'remote_dns_doh', '远程 DNS DoH（主）');
		o.default = 'https://1.1.1.1/dns-query';
		o.depends('remote_dns_protocol', 'doh');

		o = s.option(form.Value, 'remote_dns_doh_2', '远程 DNS DoH（备）');
		o.default = 'https://dns.google/dns-query';
		o.placeholder = '可选';
		o.depends('remote_dns_protocol', 'doh');

		o = s.option(form.ListValue, 'remote_dns_detour', '远程 DNS 出口');
		o.default = 'remote';
		o.value('remote', '远程代理');
		o.value('direct', '直连');

		o = s.option(form.Value, 'remote_dns_client_ip', '远程 DNS EDNS Client IP');
		o.datatype = 'ipaddr';
		o.placeholder = '可选';

		o = s.option(form.ListValue, 'remote_dns_query_strategy', '远程查询策略');
		o.default = 'UseIPv4';
		o.value('UseIP', 'UseIP');
		o.value('UseIPv4', 'UseIPv4');
		o.value('UseIPv6', 'UseIPv6');

		o = s.option(form.Flag, 'remote_fakedns', '远程 FakeDNS');
		o.default = o.disabled;

		o = s.option(form.Value, 'remote_rewrite_ttl', '远程 DNS 最小 TTL');
		o.datatype = 'uinteger';
		o.placeholder = '留空默认';

		o = s.option(form.Value, 'dnsmasq_servers', 'Dnsmasq 上游服务器');
		o.placeholder = '可选，多个用逗号分隔';

		o = s.option(form.TextValue, 'dns_hosts', '域名覆盖（Hosts）');
		o.rows = 4;

		ensureToffCss();
		return m.render().then(function(el) { return E('div', { 'class': 'toff-view' }, [ el.firstElementChild ? (el.insertBefore(E('details', { 'class': 'toff-help' }, [
				E('summary', {}, 'DNS 设置使用帮助'),
				E('div', { 'class': 'toff-help-body' }, [
					E('ul', {}, [
					E('li', {}, [ (function() { const d = E('span', {}); d.innerHTML = '<strong>DNS 劫持（开启）</strong>：拦截局域网及路由器本机所有 53 端口 DNS 查询并重定向到副本 dnsmasq，Xray DNS 仅监听 <code>127.0.0.1</code>，适合零配置透明分流。'; return d; })() ]),
					E('li', {}, [ (function() { const d = E('span', {}); d.innerHTML = '<strong>DNS 劫持（关闭）</strong>：不进行任何 nftables 53 端口劫持/重定向；同时下方“自定义 DNS 监听端口”监听 <code>127.0.0.1:&lt;端口&gt;</code>，供局域网客户端或 MosDNS / SmartDNS 直接发起查询。'; return d; })() ]),
					E('li', {}, [ (function() { const d = E('span', {}); d.innerHTML = '<strong>直连 DNS（主 / 备）</strong>：选择 UDP 或 TCP 后仅把你手动填写的主备地址写入 nftables 直连规则（不会自动追加 ISP DNS 或系统上游）。'; return d; })() ]),
					E('li', {}, [ (function() { const d = E('span', {}); d.innerHTML = '<strong>远程 DNS（主 / 备）</strong>：支持 TCP / DoH / UDP，填写主备两个地址后都会写入 Xray DNS，用于解析国外/代理域名。'; return d; })() ]),
					E('li', {}, [ (function() { const d = E('span', {}); d.innerHTML = '<strong>远程 DNS 出口</strong>：一般保持“远程代理”防污染；仅当上游可直连且不惧污染时选“直连”。'; return d; })() ]),
					E('li', {}, [ (function() { const d = E('span', {}); d.innerHTML = '<strong>FakeDNS / 最小 TTL</strong>：无特殊需求保持 FakeDNS 关闭、最小 TTL 留空即可。'; return d; })() ]),
					E('li', {}, [ (function() { const d = E('span', {}); d.innerHTML = '<strong>域名覆盖（Hosts）</strong>：每行格式为 <code>域名 IP</code>，用于固定 DoH 域名解析或局域网域名。'; return d; })() ])
					])
				])
			]), el.querySelector('.cbi-section') || null), el) : el ]); });
	}
});
