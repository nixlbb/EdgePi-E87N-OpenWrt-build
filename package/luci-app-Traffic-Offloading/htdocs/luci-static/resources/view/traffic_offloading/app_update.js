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
	params: ['app', 'force'],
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

function handleUpdate(app, label, force) {
	const action = force ? '强制更新' : '更新';
	return callUpdateApp(app, !!force).then(function(res) {
		if (res && res.result) {
			ui.addNotification(null, E('p', label + ' ' + action + '任务已在后台启动，请前往“运行日志”查看进度。'), 'info');
		} else {
			ui.addNotification(null, E('p', label + ' ' + action + '启动失败。'), 'error');
		}
	}).catch(function(err) {
		ui.addNotification(null, E('p', label + ' ' + action + '异常：' + err.message), 'error');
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
			return handleUpdate('xray', 'Xray', false);
		};

		o = s.option(form.Button, '_force_update_xray', '强制更新 Xray');
		o.inputtitle = '强制更新 Xray';
		o.inputstyle = 'negative';
		o.onclick = function() {
			return handleUpdate('xray', 'Xray', true);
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
			return handleUpdate('geoview', 'Geoview', false);
		};

		o = s.option(form.Button, '_force_update_geoview', '强制更新 Geoview');
		o.inputtitle = '强制更新 Geoview';
		o.inputstyle = 'negative';
		o.onclick = function() {
			return handleUpdate('geoview', 'Geoview', true);
		};

		const appSec = uci.sections('traffic_offloading', 'global_app')[0] || {};
		const rawAppProxies = appSec.gh_proxy_list;
		const appProxyList = Array.isArray(rawAppProxies) ? rawAppProxies
			: (typeof rawAppProxies === 'string' && rawAppProxies ? [rawAppProxies] : []);

		o = s.option(form.Value, 'gh_proxy_url', 'GitHub 代理');
		o.default = '';
		o.value('', '关闭（不使用）');
		appProxyList.forEach(function(u) {
			if (u && u.trim()) o.value(u.trim(), u.trim());
		});
		o.placeholder = '选择预置地址或输入自定义代理前缀，留空关闭';

		o = s.option(form.DynamicList, 'gh_proxy_list', 'GitHub 代理预置列表');
		o.placeholder = 'https://your-gh-proxy.example.com';
		o.description = '可自行增加或删除预置代理地址，保存并应用后会同步更新上方下拉选项。';

		ensureToffCss();
		return m.render().then(function(el) {
			return E('div', { 'class': 'toff-view' }, [
				el.firstElementChild ? (el.insertBefore(E('details', { 'class': 'toff-help' }, [
					E('summary', {}, '组件更新使用帮助'),
					E('div', { 'class': 'toff-help-body' }, [
						E('ul', {}, [
							E('li', {}, [ (function() { const d = E('span', {}); d.innerHTML = '<strong>支持更新的组件</strong>：仅管理 <code>Xray-core</code> 与 <code>Geoview</code> 两个核心组件，点击“检查更新”、“立即更新”或“强制更新”后请在“运行日志”中查看进度；<strong>强制更新</strong>会跳过版本对比，直接重新下载并覆盖安装当前远端最新版本（适合文件损坏或需要重装时使用）。'; return d; })() ]),
							E('li', {}, [ (function() { const d = E('span', {}); d.innerHTML = '<strong>GitHub 代理</strong>：默认关闭（直连官方 GitHub Releases）。如直连较慢或失败，可在「GitHub 代理预置列表」中自行增加或删除预置地址，保存并应用后即可在上方下拉选择，也支持直接输入自定义前缀（末尾会自动补 <code>/</code>），<strong>修改后请先点击“保存并应用”</strong>再执行检查或更新。'; return d; })() ]),
							E('li', {}, [ (function() { const d = E('span', {}); d.innerHTML = '<strong>独立配置</strong>：本页面的 GitHub 代理仅作用于组件更新；GeoIP / GeoSite 规则更新请前往“规则管理”单独配置。'; return d; })() ]),
							E('li', {}, [ (function() { const d = E('span', {}); d.innerHTML = '<strong>存储与空间提示</strong>：更新前会下载临时压缩包并校验解压，请确保路由器 <code>/tmp</code> 与 <code>/usr/bin</code> 有足够可用空间；若 Flash 空间紧张，可按需将路径改至 <code>/tmp</code>（重启后会清空）。'; return d; })() ])
						])
					])
				]), el.querySelector('.cbi-section') || null), el) : el
			]);
		});
	}
});
