'use strict';
'require view';
'require fs';
'require uci';
'require ui';
'require poll';

function getStatus() {
	return Promise.all([
		fs.exec_direct('/bin/sh', ['-c', 'pidof clash || pidof mihomo || true']).then(function(r) {
			return (r || '').trim();
		}).catch(function() { return ''; }),
		fs.exec_direct('/bin/sh', ['-c',
			'if [ -x /etc/openclash/core/clash_meta ]; then /etc/openclash/core/clash_meta -v 2>/dev/null | head -n1; ' +
			'elif [ -x /etc/openclash/core/clash ]; then /etc/openclash/core/clash -v 2>/dev/null | head -n1; ' +
			'else echo ""; fi'
		]).then(function(r) {
			return (r || '').trim();
		}).catch(function() { return ''; }),
		uci.load('openclash')
	]).then(function(res) {
		var pid = res[0];
		var ver = res[1];
		var enabled = uci.get('openclash', 'config', 'enable') === '1';
		var mode = uci.get('openclash', 'config', 'en_mode') || 'fake-ip';
		var proxyMode = uci.get('openclash', 'config', 'proxy_mode') || 'rule';
		var cfgPath = uci.get('openclash', 'config', 'config_path') || '';
		var cnPort = uci.get('openclash', 'config', 'cn_port') || '9090';
		var dashboard = uci.get('openclash', 'config', 'default_dashboard') || 'yacd';
		return {
			running: pid.length > 0,
			pid: pid,
			version: ver || '未检测到内核',
			enabled: enabled,
			mode: mode,
			proxyMode: proxyMode,
			configName: cfgPath ? cfgPath.split('/').pop() : '未选择',
			cnPort: cnPort,
			dashboard: dashboard
		};
	});
}

function serviceAction(action, label) {
	ui.showModal(label, [
		E('p', { 'class': 'spinning' }, '正在执行：' + label + ' ...')
	]);
	return fs.exec('/etc/init.d/openclash', [action]).then(function() {
		ui.hideModal();
		ui.addNotification(null, E('p', label + ' 已完成'), 'info');
	}).catch(function(e) {
		ui.hideModal();
		ui.addNotification(null, E('p', label + ' 失败：' + e.message), 'error');
	});
}

return view.extend({
	load: function() {
		return getStatus();
	},

	render: function(info) {
		var badgeEl = E('span', {
			'class': info.running ? 'badge success' : 'badge'
		}, info.running ? ('运行中 (PID ' + info.pid + ')') : '未运行');
		var verEl = E('span', {}, info.version);
		var cfgEl = E('span', {}, info.configName);
		var modeEl = E('span', {}, info.mode + ' / ' + info.proxyMode);

		var updateStatus = function(st) {
			badgeEl.className = st.running ? 'badge success' : 'badge';
			badgeEl.textContent = st.running ? ('运行中 (PID ' + st.pid + ')') : '未运行';
			verEl.textContent = st.version;
			cfgEl.textContent = st.configName;
			modeEl.textContent = st.mode + ' / ' + st.proxyMode;
		};

		poll.add(function() {
			return getStatus().then(updateStatus);
		}, 5);

		var dashUrl = 'http://' + window.location.hostname + ':' + info.cnPort + '/ui/' + info.dashboard + '/';

		return E('div', { 'class': 'cbi-map' }, [
			E('h2', {}, 'OpenClash'),
			E('div', { 'class': 'cbi-map-descr' }, '适用于 OpenWrt 25.12 的原生 JS LuCI 管理界面（Mihomo 内核）。'),
			E('div', { 'class': 'cbi-section' }, [
				E('table', { 'class': 'table' }, [
					E('tr', { 'class': 'tr' }, [
						E('td', { 'class': 'td left', 'width': '30%' }, E('strong', {}, '运行状态')),
						E('td', { 'class': 'td left' }, badgeEl)
					]),
					E('tr', { 'class': 'tr' }, [
						E('td', { 'class': 'td left' }, E('strong', {}, '内核版本')),
						E('td', { 'class': 'td left' }, verEl)
					]),
					E('tr', { 'class': 'tr' }, [
						E('td', { 'class': 'td left' }, E('strong', {}, '当前配置')),
						E('td', { 'class': 'td left' }, cfgEl)
					]),
					E('tr', { 'class': 'tr' }, [
						E('td', { 'class': 'td left' }, E('strong', {}, '运行模式')),
						E('td', { 'class': 'td left' }, modeEl)
					]),
					E('tr', { 'class': 'tr' }, [
						E('td', { 'class': 'td left' }, E('strong', {}, '服务控制')),
						E('td', { 'class': 'td left' }, [
							E('button', {
								'class': 'btn cbi-button cbi-button-apply',
								'style': 'margin-right: 6px;',
								'click': function() {
									uci.set('openclash', 'config', 'enable', '1');
									return uci.save().then(function() { return uci.apply(); })
										.then(function() { return serviceAction('start', '启动 OpenClash'); });
								}
							}, '启动'),
							E('button', {
								'class': 'btn cbi-button cbi-button-reset',
								'style': 'margin-right: 6px;',
								'click': function() { return serviceAction('restart', '重启 OpenClash'); }
							}, '重启'),
							E('button', {
								'class': 'btn cbi-button cbi-button-remove',
								'style': 'margin-right: 6px;',
								'click': function() {
									uci.set('openclash', 'config', 'enable', '0');
									return uci.save().then(function() { return uci.apply(); })
										.then(function() { return serviceAction('stop', '停止 OpenClash'); });
								}
							}, '停止'),
							E('a', {
								'class': 'btn cbi-button cbi-button-action',
								'href': dashUrl,
								'target': '_blank',
								'rel': 'noopener'
							}, '打开面板 (' + info.dashboard + ')')
						])
					])
				])
			])
		]);
	},

	handleSaveApply: null,
	handleSave: null,
	handleReset: null
});
