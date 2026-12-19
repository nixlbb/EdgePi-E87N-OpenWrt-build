'use strict';
'require view';
'require form';
'require uci';
'require rpc';
'require ui';

const callUpdateRules = rpc.declare({
	object: 'luci.traffic_offloading',
	method: 'update_rules',
	expect: {}
});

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
		const m = new form.Map('traffic_offloading', '规则管理',
			'管理 GeoIP/GeoSite 规则更新、定时任务以及 Xray 分流规则。');

		let s, o;
		s = m.section(form.NamedSection, '@global_rules[0]', 'global_rules', 'Geo 规则');
		s.anonymous = true;
		s.addremove = false;

		o = s.option(form.Value, 'v2ray_location_asset', '资源文件目录');
		o.default = '/usr/share/Xray/';

		const rulesSec = uci.sections('traffic_offloading', 'global_rules')[0] || {};
		const rawRulesProxies = rulesSec.gh_proxy_list;
		const rulesProxyList = Array.isArray(rawRulesProxies) ? rawRulesProxies
			: (typeof rawRulesProxies === 'string' && rawRulesProxies ? [rawRulesProxies] : []);

		o = s.option(form.Value, 'gh_proxy_url', 'GitHub 代理（规则更新）');
		o.default = '';
		o.value('', '关闭（不使用）');
		rulesProxyList.forEach(function(u) {
			if (u && u.trim()) o.value(u.trim(), u.trim());
		});
		o.placeholder = '选择预置地址或输入自定义代理前缀，留空关闭';

		o = s.option(form.DynamicList, 'gh_proxy_list', 'GitHub 代理预置列表');
		o.placeholder = 'https://your-gh-proxy.example.com';
		o.description = '可自行增加或删除预置代理地址，保存并应用后会同步更新上方下拉选项。';

		o = s.option(form.Flag, 'geoip_update', '自动更新 GeoIP');
		o.default = o.enabled;

		o = s.option(form.Value, 'geoip_url', 'GeoIP 下载地址');
		o.default = 'https://github.com/Loyalsoldier/v2ray-rules-dat/releases/latest/download/geoip.dat';

		o = s.option(form.Flag, 'geosite_update', '自动更新 GeoSite');
		o.default = o.enabled;

		o = s.option(form.Value, 'geosite_url', 'GeoSite 下载地址');
		o.default = 'https://github.com/Loyalsoldier/v2ray-rules-dat/releases/latest/download/geosite.dat';

		o = s.option(form.ListValue, 'update_week_mode', '规则自动更新 - 周期');
		o.value('', '关闭');
		o.value('0', '每天');
		o.value('1', '周一');
		o.value('2', '周二');
		o.value('3', '周三');
		o.value('4', '周四');
		o.value('5', '周五');
		o.value('6', '周六');
		o.value('7', '周日');
		o.value('8', '每隔数小时');

		o = s.option(form.ListValue, 'update_time_mode', '规则自动更新 - 时间');
		for (let h = 0; h < 24; h++) {
			o.value(String(h), h + ':00');
		}
		o.depends('update_week_mode', '0');
		o.depends('update_week_mode', '1');
		o.depends('update_week_mode', '2');
		o.depends('update_week_mode', '3');
		o.depends('update_week_mode', '4');
		o.depends('update_week_mode', '5');
		o.depends('update_week_mode', '6');
		o.depends('update_week_mode', '7');

		o = s.option(form.Value, 'update_interval_mode', '规则自动更新间隔（小时）');
		o.datatype = 'uinteger';
		o.default = '12';
		o.depends('update_week_mode', '8');

		o = s.option(form.Button, '_update_now', '立即更新规则');
		o.inputtitle = '更新';
		o.inputstyle = 'apply';
		o.onclick = function() {
			return callUpdateRules().then(function() {
				ui.addNotification(null, E('p', '规则更新已在后台启动，请前往运行日志查看进度。'), 'info');
			});
		};

		s = m.section(form.GridSection, 'shunt_rules', '分流规则');
		s.addremove = true;
		s.anonymous = true;
		s.modaltitle = '编辑分流规则';

		o = s.option(form.Value, 'remarks', '别名');
		o.rmempty = false;

		o = s.option(form.ListValue, 'network', '网络');
		o.default = 'tcp,udp';
		o.value('tcp,udp', 'TCP & UDP');
		o.value('tcp', 'TCP');
		o.value('udp', 'UDP');

		o = s.option(form.Value, 'group', '分组');

		o = s.option(form.TextValue, 'domain_list', '域名列表');
		o.rows = 6;
		o.modalonly = true;

		o = s.option(form.TextValue, 'ip_list', 'IP 列表');
		o.rows = 6;
		o.modalonly = true;

		ensureToffCss();
		return m.render().then(function(el) { return E('div', { 'class': 'toff-view' }, [ el.firstElementChild ? (el.insertBefore(E('details', { 'class': 'toff-help' }, [
				E('summary', {}, '规则管理使用帮助'),
				E('div', { 'class': 'toff-help-body' }, [
					E('ul', {}, [
					E('li', {}, [ (function() { const d = E('span', {}); d.innerHTML = '<strong>Geo 规则更新</strong>：默认使用 <code>/usr/share/Xray/</code> 目录下的 <code>geoip.dat</code> 与 <code>geosite.dat</code>；点击“更新”会在后台下载，请到“运行日志”查看进度。'; return d; })() ]),
					E('li', {}, [ (function() { const d = E('span', {}); d.innerHTML = '<strong>GitHub 代理</strong>：默认关闭（直连 GitHub）；可在「GitHub 代理预置列表」中自行增加或删除预置地址，保存并应用后即可在上方下拉选择（也支持直接输入自定义前缀，末尾自动补 <code>/</code>）。'; return d; })() ]),
					E('li', {}, [ (function() { const d = E('span', {}); d.innerHTML = '<strong>分流规则（shunt_rules）</strong>：支持按域名和 IP 匹配，每行一条；以 <code>#</code> 开头为注释。'; return d; })() ]),
					E('li', {}, [ (function() { const d = E('span', {}); d.innerHTML = '<strong>常用写法</strong>：<code>geosite:cn</code>（国内域名集合）、<code>geoip:cn</code>（国内 IP 集合）、<code>domain:example.com</code>（包含子域名）、<code>full:a.example.com</code>（精确域名）、<code>1.2.3.0/24</code>（IP 网段）。'; return d; })() ]),
					E('li', {}, [ (function() { const d = E('span', {}); d.innerHTML = '<strong>分组（group）</strong>：默认 <code>DirectFront</code> / <code>DirectGame</code> / <code>CN</code> 为 <code>Direct</code>，<code>ProxyFront</code> / <code>ProxyGame</code> 为 <code>Proxy</code>；新增规则后记得去“节点列表 → 分流节点 → 分流 / 接口”为其指定出站节点。'; return d; })() ])
					])
				])
			]), el.querySelector('.cbi-section') || null), el) : el ]); });
	}
});
