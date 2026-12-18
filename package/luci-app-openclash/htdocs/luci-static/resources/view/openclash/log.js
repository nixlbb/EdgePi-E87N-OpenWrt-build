'use strict';
'require view';
'require fs';
'require ui';
'require poll';

var LOG_FILE = '/tmp/openclash.log';

return view.extend({
	load: function() {
		return fs.read(LOG_FILE).catch(function() { return ''; });
	},

	render: function(content) {
		var paused = false;
		var textarea = E('textarea', {
			'readonly': 'readonly',
			'wrap': 'off',
			'class': 'cbi-input-textarea',
			'style': 'width:100%; min-height:460px; font-family:monospace; font-size:12px;'
		}, content || '暂无日志');

		var toggleBtn = E('button', {
			'class': 'btn cbi-button cbi-button-action',
			'style': 'margin-right:6px;',
			'click': function() {
				paused = !paused;
				toggleBtn.textContent = paused ? '恢复刷新' : '暂停刷新';
			}
		}, '暂停刷新');

		var refresh = function() {
			if (paused) return;
			return fs.read(LOG_FILE).then(function(text) {
				var wasBottom = (textarea.scrollTop + textarea.clientHeight >= textarea.scrollHeight - 20);
				textarea.value = text || '暂无日志';
				if (wasBottom)
					textarea.scrollTop = textarea.scrollHeight;
			}).catch(function() {});
		};

		poll.add(refresh, 3);

		return E('div', { 'class': 'cbi-map' }, [
			E('h2', {}, '运行日志'),
			E('div', { 'class': 'cbi-section' }, [
				E('div', { 'style': 'margin-bottom:8px;' }, [
					toggleBtn,
					E('button', {
						'class': 'btn cbi-button cbi-button-remove',
						'style': 'margin-right:6px;',
						'click': function() {
							return fs.write(LOG_FILE, '').then(function() {
								textarea.value = '暂无日志';
								ui.addNotification(null, E('p', '日志已清空'), 'info');
							}).catch(function(e) {
								ui.addNotification(null, E('p', '清空失败：' + e.message), 'error');
							});
						}
					}, '清空日志'),
					E('button', {
						'class': 'btn cbi-button cbi-button-apply',
						'click': function() {
							var blob = new Blob([textarea.value || ''], { type: 'text/plain;charset=utf-8' });
							var url = URL.createObjectURL(blob);
							var a = E('a', { 'href': url, 'download': 'openclash.log' });
							document.body.appendChild(a);
							a.click();
							document.body.removeChild(a);
							URL.revokeObjectURL(url);
						}
					}, '下载日志')
				]),
				textarea
			])
		]);
	},

	handleSaveApply: null,
	handleSave: null,
	handleReset: null
});
