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
	ui.addNotification(null, E('p', '正在检查 ' + label + ' 最新版本…'), 'info');
	return callCheckApp(app).then(function(res) {
		if (!res || res.code !== 0 || !res.raw) {
			ui.addNotification(null, E('p', label + ' 检查失败，请确认网络或 GitHub 代理设置。'), 'error');
			return;
		}
		try {
			const info = JSON.parse(res.raw);
			if (info.code !== 0) {
				ui.addNotification(null, E('p', label + ' 检查失败：' + (info.error || '未知错误')), 'error');
			} else if (info.has_update) {
				ui.addNotification(null, E('p', label + ' 发现新版本：' + (info.version || '-') + '，可点击“更新 ' + label + '”进行升级。'), 'info');
			} else {
				ui.addNotification(null, E('p', label + ' 已是最新版本（' + (info.version || '-') + '）。'), 'info');
			}
		} catch (e) {
			ui.addNotification(null, E('p', label + ' 返回数据解析失败。'), 'error');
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
		o.value('https://gh-proxy.org', 'https://gh-proxy.org');
		o.value('https://ghfast.top', 'https://ghfast.top');

		return m.render();
	}
});
