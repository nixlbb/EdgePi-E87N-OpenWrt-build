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

		const m = new form.Map('traffic_offloading', '主要设置',
			'管理主开关、主节点、日志以及主节点 Socks 与进阶选项。');

		const s = m.section(form.NamedSection, '@global[0]', 'global');
		s.anonymous = true;
		s.addremove = false;

		let o;

		// --- 主要（已合并主节点 Socks 与进阶，取消内部标签页） ---
		o = s.option(form.Flag, 'enabled', '主开关');
		o.rmempty = false;

		o = s.option(form.ListValue, 'node', '主节点');
		o.value('', '关闭（不使用）');
		nodes.forEach(function(n) {
			const id = n['.name'];
			const label = n.remarks || id;
			o.value(id, label);
		});

		o = s.option(form.Flag, 'localhost_proxy', '路由器本机代理');
		o.default = o.enabled;
		o.rmempty = false;

		o = s.option(form.Flag, 'client_proxy', '局域网客户端代理');
		o.default = o.enabled;
		o.rmempty = false;

		o = s.option(form.Flag, 'acl_enable', '启用访问控制');
		o.default = o.disabled;
		o.rmempty = false;

		o = s.option(form.Flag, 'log_node', '启用日志');
		o.default = o.enabled;
		o.rmempty = false;

		o = s.option(form.ListValue, 'loglevel', '日志等级');
		o.default = 'error';
		o.value('debug', 'debug');
		o.value('info', 'info');
		o.value('warning', 'warning');
		o.value('error', 'error');
		o.value('none', 'none');
		o.depends('log_node', '1');

		o = s.option(form.Flag, 'socks_enabled', '启用独立 Socks 列表');
		o.default = o.disabled;

		o = s.option(form.Value, 'node_socks_port', '主节点 Socks 监听端口');
		o.datatype = 'port';
		o.default = '1070';

		o = s.option(form.Flag, 'node_socks_bind_local', 'Socks 仅监听本地（127.0.0.1）');
		o.default = o.enabled;

		o = s.option(form.Flag, 'flush_set', '重启时清空集合（nftset）');
		o.default = o.disabled;

		// 独立 Socks 列表（开启 socks_enabled 后直接显示在下方）
		const ss = m.section(form.GridSection, 'socks', '独立 Socks 列表');
		ss.addremove = true;
		ss.anonymous = true;
		ss.modaltitle = '编辑 Socks 实例';

		o = ss.option(form.Flag, 'enabled', '启用');
		o.default = o.enabled;
		o.editable = true;

		o = ss.option(form.Value, 'port', '监听端口');
		o.datatype = 'port';
		o.rmempty = false;

		o = ss.option(form.ListValue, 'node', '节点');
		o.value('', '关闭（不使用）');
		nodes.forEach(function(n) {
			const id = n['.name'];
			o.value(id, n.remarks || id);
		});

		o = ss.option(form.Flag, 'enable_autoswitch', '自动切换');
		o.default = o.disabled;

		ensureToffCss();
		return m.render().then(function(mapEl) {
			const socksSection = mapEl.querySelector('#cbi-traffic_offloading-socks');
			const socksToggle = mapEl.querySelector('input[name$=".socks_enabled"]');
			const syncSocksVisibility = function() {
				if (!socksSection) return;
				const on = socksToggle ? socksToggle.checked : (uci.get('traffic_offloading', '@global[0]', 'socks_enabled') === '1');
				socksSection.style.display = on ? '' : 'none';
			};
			syncSocksVisibility();
			if (socksToggle) {
				socksToggle.addEventListener('change', syncSocksVisibility);
			}
			mapEl.insertBefore(E('details', { 'class': 'toff-help' }, [
				E('summary', {}, '主要设置使用帮助'),
				E('div', { 'class': 'toff-help-body' }, [
					E('ul', {}, [
					E('li', {}, [ (function() { const d = E('span', {}); d.innerHTML = '<strong>快速启用</strong>：先在“节点列表”添加可用节点，再回到本页选择“主节点”并打开“主开关”，保存并应用。'; return d; })() ]),
					E('li', {}, [ (function() { const d = E('span', {}); d.innerHTML = '<strong>路由器本机代理</strong>：控制路由器自身进程（如 curl、组件更新、规则更新）是否经过代理。'; return d; })() ]),
					E('li', {}, [ (function() { const d = E('span', {}); d.innerHTML = '<strong>局域网客户端代理</strong>：控制局域网设备流量是否进入 TProxy 透明代理。'; return d; })() ]),
					E('li', {}, [ (function() { const d = E('span', {}); d.innerHTML = '<strong>启用访问控制</strong>：开启后按“访问控制”页面的规则为指定设备或网段单独指定走代理、直连或某个节点。'; return d; })() ]),
					E('li', {}, [ (function() { const d = E('span', {}); d.innerHTML = '<strong>日志与等级</strong>：排查故障时可打开“启用日志”并设为 info 或 debug，日常使用建议保持 error。'; return d; })() ]),
					E('li', {}, [ (function() { const d = E('span', {}); d.innerHTML = '<strong>独立 Socks 列表</strong>：开启后下方会出现列表，可为不同端口绑定不同节点（如供局域网软件单独填 Socks5 代理）。'; return d; })() ]),
					E('li', {}, [ (function() { const d = E('span', {}); d.innerHTML = '<strong>重启时清空集合</strong>：仅在分流/IP 集合异常时打开，日常无需开启，避免重启重新加载 GeoIP 耗时。'; return d; })() ])
					])
				])
			]), mapEl.querySelector('.cbi-section') || null);
			return E('div', { 'class': 'toff-view' }, [ mapEl ]);
		});
	}
});
