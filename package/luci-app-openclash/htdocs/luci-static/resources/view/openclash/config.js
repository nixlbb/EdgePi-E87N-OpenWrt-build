'use strict';
'require view';
'require fs';
'require uci';
'require ui';

var CONFIG_DIR = '/etc/openclash/config';

return view.extend({
	load: function() {
		return Promise.all([
			fs.list(CONFIG_DIR).catch(function() { return []; }),
			uci.load('openclash')
		]);
	},

	render: function(data) {
		var files = (data[0] || []).filter(function(f) {
			return f.type === 'file' && /\.ya?ml$/i.test(f.name);
		}).sort(function(a, b) {
			return a.name.localeCompare(b.name);
		});
		var activePath = uci.get('openclash', 'config', 'config_path') || '';
		var editorPathEl = E('strong', {}, '未打开文件');
		var editorEl = E('textarea', {
			'class': 'cbi-input-textarea',
			'style': 'width:100%; min-height:360px; font-family:monospace; font-size:12px;',
			'placeholder': '在上方选择配置文件进行编辑，或点击新建配置...'
		});
		var currentFile = null;

		var loadFile = function(name) {
			var full = CONFIG_DIR + '/' + name;
			return fs.read(full).then(function(content) {
				currentFile = full;
				editorPathEl.textContent = full;
				editorEl.value = content || '';
			}).catch(function(e) {
				ui.addNotification(null, E('p', '读取失败：' + e.message), 'error');
			});
		};

		var rows = files.map(function(f) {
			var full = CONFIG_DIR + '/' + f.name;
			var isActive = (full === activePath);
			return E('tr', { 'class': 'tr' }, [
				E('td', { 'class': 'td left' }, [
					f.name,
					isActive ? E('span', { 'class': 'badge success', 'style': 'margin-left:8px;' }, '当前') : ''
				]),
				E('td', { 'class': 'td left' }, (f.size ? Math.ceil(f.size / 1024) + ' KB' : '0 KB')),
				E('td', { 'class': 'td right' }, [
					E('button', {
						'class': 'btn cbi-button cbi-button-apply',
						'style': 'margin-right:6px;',
						'disabled': isActive,
						'click': function() {
							uci.set('openclash', 'config', 'config_path', full);
							return uci.save().then(function() { return uci.apply(); }).then(function() {
								ui.addNotification(null, E('p', '已切换配置为 ' + f.name + '，重启服务后生效。'), 'info');
								window.location.reload();
							});
						}
					}, '启用'),
					E('button', {
						'class': 'btn cbi-button cbi-button-action',
						'style': 'margin-right:6px;',
						'click': function() { return loadFile(f.name); }
					}, '编辑'),
					E('button', {
						'class': 'btn cbi-button cbi-button-remove',
						'click': function() {
							if (!confirm('确定删除配置文件 ' + f.name + ' ？')) return;
							return fs.remove(full).then(function() {
								window.location.reload();
							}).catch(function(e) {
								ui.addNotification(null, E('p', '删除失败：' + e.message), 'error');
							});
						}
					}, '删除')
				])
			]);
		});

		if (rows.length === 0) {
			rows.push(E('tr', { 'class': 'tr' }, [
				E('td', { 'class': 'td center', 'colspan': '3' }, E('em', {}, '暂无 YAML 配置文件，请新建或上传到 ' + CONFIG_DIR))
			]));
		}

		var newNameEl = E('input', {
			'type': 'text',
			'class': 'cbi-input-text',
			'placeholder': '例如：config.yaml',
			'style': 'margin-right:8px;'
		});

		return E('div', { 'class': 'cbi-map' }, [
			E('h2', {}, '配置管理'),
			E('div', { 'class': 'cbi-section' }, [
				E('h3', {}, '配置文件列表'),
				E('div', { 'style': 'margin-bottom:10px;' }, [
					newNameEl,
					E('button', {
						'class': 'btn cbi-button cbi-button-add',
						'click': function() {
							var name = (newNameEl.value || '').trim();
							if (!name) return;
							if (!/\.ya?ml$/i.test(name)) name += '.yaml';
							currentFile = CONFIG_DIR + '/' + name;
							editorPathEl.textContent = currentFile;
							editorEl.value = '';
							editorEl.focus();
						}
					}, '新建配置文件')
				]),
				E('table', { 'class': 'table' }, [
					E('tr', { 'class': 'tr table-titles' }, [
						E('th', { 'class': 'th left' }, '文件名'),
						E('th', { 'class': 'th left', 'width': '15%' }, '大小'),
						E('th', { 'class': 'th right', 'width': '35%' }, '操作')
					])
				].concat(rows))
			]),
			E('div', { 'class': 'cbi-section' }, [
				E('h3', {}, ['在线编辑：', editorPathEl]),
				editorEl,
				E('div', { 'style': 'margin-top:8px;' }, [
					E('button', {
						'class': 'btn cbi-button cbi-button-save',
						'click': function() {
							if (!currentFile) {
								ui.addNotification(null, E('p', '请先选择或新建一个配置文件。'), 'warning');
								return;
							}
							return fs.write(currentFile, editorEl.value).then(function() {
								ui.addNotification(null, E('p', '已保存：' + currentFile), 'info');
							}).catch(function(e) {
								ui.addNotification(null, E('p', '保存失败：' + e.message), 'error');
							});
						}
					}, '保存配置')
				])
			])
		]);
	},

	handleSaveApply: null,
	handleSave: null,
	handleReset: null
});
