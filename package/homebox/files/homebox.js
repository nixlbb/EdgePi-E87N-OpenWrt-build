'use strict';
'require view';
'require uci';

return view.extend({
	load: function() {
		return uci.load('homebox').catch(function() {});
	},

	render: function() {
		var port = uci.get('homebox', 'main', 'port') || '3300';
		var url = 'http://' + window.location.hostname + ':' + port;

		return E('div', { 'class': 'cbi-map' }, [
			E('h2', {}, 'HomeBox 内网测速'),
			E('div', { 'class': 'cbi-section', 'style': 'padding: 12px;' }, [
				E('p', { 'style': 'margin: 0 0 10px 0;' }, [
					'当前服务地址：',
					E('a', {
						'href': url,
						'target': '_blank',
						'rel': 'noopener noreferrer',
						'class': 'cbi-button cbi-button-action'
					}, '在新标签页打开 (' + url + ')')
				]),
				E('iframe', {
					'src': url,
					'style': 'width: 100%; height: 75vh; border: 1px solid #ccc; border-radius: 4px; background: #fff;'
				})
			])
		]);
	},

	handleSaveApply: null,
	handleSave: null,
	handleReset: null
});