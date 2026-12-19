'use strict';
'require view';
'require rpc';
'require poll';
'require ui';

const callGetLog = rpc.declare({
	object: 'luci.traffic_offloading',
	method: 'get_log',
	expect: {}
});

const callClearLog = rpc.declare({
	object: 'luci.traffic_offloading',
	method: 'clear_log',
	expect: {}
});

return view.extend({
	load: function() {
		return callGetLog();
	},

	render: function(data) {
		const ta = E('textarea', {
			'class': 'cbi-input-textarea',
			'style': 'width:100%;font-family:monospace;',
			'rows': 26,
			'readonly': 'readonly',
			'wrap': 'off'
		}, (data && data.log) ? data.log : '');

		const clearBtn = E('button', {
			'class': 'btn cbi-button cbi-button-reset',
			'click': ui.createHandlerFn(this, function() {
				return callClearLog().then(function() {
					ta.value = '';
					ui.addNotification(null, E('p', '日志已清空。'), 'info');
				});
			})
		}, '清空日志');

		poll.add(function() {
			return callGetLog().then(function(res) {
				ta.value = (res && res.log) ? res.log : '';
			});
		}, 5);

		return E('div', { 'class': 'cbi-map' }, [
			E('h2', {}, '运行日志'),
			E('div', { 'class': 'cbi-section' }, [
				E('div', { 'style': 'margin-bottom:8px;' }, [ clearBtn ]),
				ta
			])
		]);
	}
});
