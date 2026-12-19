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

		o = s.option(form.Value, 'gh_proxy_url', 'GitHub 代理（规则更新）');
		o.default = '';
		o.value('', '关闭（不使用）');
		o.placeholder = '输入自定义代理地址，或选择关闭';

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
		return m.render().then(function(el) { return E('div', { 'class': 'toff-view' }, [ el ]); });
	}
});
