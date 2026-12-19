'use strict';
'require view';
'require form';
'require uci';
'require rpc';
'require ui';

const callStatus = rpc.declare({
	object: 'luci.traffic_offloading',
	method: 'status',
	expect: {}
});

const callCheckApp = rpc.declare({
	object: 'luci.traffic_offloading',
	method: 'check_app',
	params: ['app'],
	expect: {}
});

const callUpdateApp = rpc.declare({
	object: 'luci.traffic_offloading',
	method: 'update_app',
	params: ['app'],
	expect: {}
});

function handleCheck(app, label) {
	return callCheckApp(app).then(function(res) {
		if (res && res.result) {
			ui.addNotification(null, E('p', label + ' 版本检查已在后台启动，请前往“运行日志”查看结果。'), 'info');
		} else {
			ui.addNotification(null, E('p', label + ' 检查启动失败。'), 'error');
		}
	}).catch(function(err) {
		ui.addNotification(null, E('p', label + ' 检查异常：' + err.message), 'error');
	});
}

function handleUpdate(app, label) {
	return callUpdateApp(app).then(function(res) {
		if (res && res.result) {
			ui.addNotification(null, E('p', label + ' 更新任务已在后台启动，请前往“运行日志”查看进度。'), 'info');
		} else {
			ui.addNotification(null, E('p', label + ' 更新启动失败。'), 'error');
		}
	}).catch(function(err) {
		ui.addNotification(null, E('p', label + ' 更新异常：' + err.message), 'error');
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
		return Promise.all([
			uci.load('traffic_offloading'),
			callStatus()
		]);
	},

	render: function(data) {
		const status = data[1] || {};
		const m = new form.Map('traffic_offloading', '组件更新',
			'配置 Xray-core 与 Geoview 程序路径、GitHub 代理，并支持手动检查与触发更新。');

		let s, o;
		s = m.section(form.NamedSection, '@global_app[0]', 'global_app', '组件');
		s.anonymous = true;
		s.addremove = false;

		o = s.option(form.DummyValue, '_xray_ver', 'Xray 版本');
		o.cfgvalue = function() {
			return status.xray_version || '未知';
		};

		o = s.option(form.Value, 'xray_file', 'Xray 程序路径');
		o.default = '/usr/bin/xray';

		o = s.option(form.Button, '_check_xray', '检查 Xray 更新');
		o.inputtitle = '检查更新';
		o.inputstyle = 'neutral';
		o.onclick = function() {
			return handleCheck('xray', 'Xray');
		};

		o = s.option(form.Button, '_update_xray', '更新 Xray');
		o.inputtitle = '立即更新 Xray';
		o.inputstyle = 'apply';
		o.onclick = function() {
			return handleUpdate('xray', 'Xray');
		};

		o = s.option(form.DummyValue, '_geoview_ver', 'Geoview 版本');
		o.cfgvalue = function() {
			return status.geoview_version || '未安装';
		};

		o = s.option(form.Value, 'geoview_file', 'Geoview 程序路径');
		o.default = '/usr/bin/geoview';

		o = s.option(form.Button, '_check_geoview', '检查 Geoview 更新');
		o.inputtitle = '检查更新';
		o.inputstyle = 'neutral';
		o.onclick = function() {
			return handleCheck('geoview', 'Geoview');
		};

		o = s.option(form.Button, '_update_geoview', '更新 Geoview');
		o.inputtitle = '立即更新 Geoview';
		o.inputstyle = 'apply';
		o.onclick = function() {
			return handleUpdate('geoview', 'Geoview');
		};

		o = s.option(form.Value, 'gh_proxy_url', 'GitHub 代理');
		o.default = '';
		o.value('', '关闭（不使用）');
		o.placeholder = '输入自定义代理地址，或选择关闭';

		ensureToffCss();
		return m.render().then(function(el) { return E('div', { 'class': 'toff-view' }, [ el ]); });
	}
});
