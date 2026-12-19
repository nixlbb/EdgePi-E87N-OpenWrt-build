'use strict';
'require view';
'require form';
'require uci';
'require rpc';
'require poll';
'require ui';

const callStatus = rpc.declare({
	object: 'luci.traffic_offloading',
	method: 'status',
	expect: {}
});

const callRestart = rpc.declare({
	object: 'luci.traffic_offloading',
	method: 'restart',
	expect: {}
});

const callStop = rpc.declare({
	object: 'luci.traffic_offloading',
	method: 'stop',
	expect: {}
});

function renderStatus(data) {
	const running = data && data.running;
	const stateEl = E('span', {
		style: 'font-weight:bold;color:' + (running ? '#2e7d32' : '#c62828')
	}, running ? _('Running') : _('Stopped'));

	return E('div', { 'class': 'cbi-section', 'id': 'toff-status-box' }, [
		E('table', { 'class': 'table' }, [
			E('tr', { 'class': 'tr' }, [
				E('td', { 'class': 'td left', 'width': '25%' }, _('Service Status')),
				E('td', { 'class': 'td left' }, [ stateEl ])
			]),
			E('tr', { 'class': 'tr' }, [
				E('td', { 'class': 'td left' }, _('Active Node')),
				E('td', { 'class': 'td left' }, (data && data.node_remark) ? data.node_remark : '-')
			]),
			E('tr', { 'class': 'tr' }, [
				E('td', { 'class': 'td left' }, _('Xray Version')),
				E('td', { 'class': 'td left' }, (data && data.xray_version) ? data.xray_version : '-')
			]),
			E('tr', { 'class': 'tr' }, [
				E('td', { 'class': 'td left' }, _('Actions')),
				E('td', { 'class': 'td left' }, [
					E('button', {
						'class': 'btn cbi-button cbi-button-apply',
						'click': ui.createHandlerFn(this, function() {
							return callRestart().then(function() {
								ui.addNotification(null, E('p', _('Restarting Traffic Offloading…')), 'info');
							});
						})
					}, _('Restart')),
					' ',
					E('button', {
						'class': 'btn cbi-button cbi-button-reset',
						'click': ui.createHandlerFn(this, function() {
							return callStop().then(function() {
								ui.addNotification(null, E('p', _('Stopping Traffic Offloading…')), 'info');
							});
						})
					}, _('Stop'))
				])
			])
		])
	]);
}

return view.extend({
	load: function() {
		return Promise.all([
			uci.load('traffic_offloading'),
			callStatus()
		]);
	},

	render: function(data) {
		const statusData = data[1] || {};
		const nodes = uci.sections('traffic_offloading', 'nodes') || [];

		const m = new form.Map('traffic_offloading', _('Traffic Offloading'),
			_('OpenWrt 25.12 native JS settings skeleton (Xray-core / nftables / TProxy).'));

		const s = m.section(form.NamedSection, '@global[0]', 'global', _('Basic Settings'));
		s.anonymous = true;
		s.addremove = false;

		s.tab('main', _('Main'));
		s.tab('dns', _('DNS'));

		let o;

		// --- Main Tab ---
		o = s.taboption('main', form.Flag, 'enabled', _('Enable'));
		o.rmempty = false;

		o = s.taboption('main', form.ListValue, 'node', _('Main Node'));
		o.value('', _('Close(Not use)'));
		nodes.forEach(function(n) {
			const id = n['.name'];
			const label = n.remarks ? (n.remarks + ' (' + id + ')') : id;
			o.value(id, label);
		});

		o = s.taboption('main', form.Flag, 'localhost_proxy', _('Localhost Proxy'));
		o.default = o.enabled;
		o.rmempty = false;

		o = s.taboption('main', form.Flag, 'client_proxy', _('Client Proxy'));
		o.default = o.enabled;
		o.rmempty = false;

		o = s.taboption('main', form.Flag, 'acl_enable', _('Enable Access Control'));
		o.default = o.disabled;
		o.rmempty = false;

		o = s.taboption('main', form.Flag, 'log_node', _('Enable Log'));
		o.default = o.enabled;
		o.rmempty = false;

		o = s.taboption('main', form.ListValue, 'loglevel', _('Log Level'));
		o.default = 'error';
		o.value('debug', 'debug');
		o.value('info', 'info');
		o.value('warning', 'warning');
		o.value('error', 'error');
		o.value('none', 'none');
		o.depends('log_node', '1');

		// --- DNS Tab (Xray DNS only) ---
		o = s.taboption('dns', form.ListValue, 'direct_dns_protocol', _('Direct DNS Protocol'));
		o.default = 'auto';
		o.value('auto', _('Auto'));
		o.value('udp', 'UDP');
		o.value('tcp', 'TCP');

		o = s.taboption('dns', form.Value, 'direct_dns', _('Direct DNS'));
		o.default = '223.5.5.5';
		o.datatype = 'or(ipaddr,ipaddrport(1))';
		o.depends('direct_dns_protocol', 'udp');
		o.depends('direct_dns_protocol', 'tcp');

		o = s.taboption('dns', form.ListValue, 'direct_dns_query_strategy', _('Direct Query Strategy'));
		o.default = 'UseIP';
		o.value('UseIP', 'UseIP');
		o.value('UseIPv4', 'UseIPv4');
		o.value('UseIPv6', 'UseIPv6');

		o = s.taboption('dns', form.ListValue, 'remote_dns_protocol', _('Remote DNS Protocol'));
		o.default = 'tcp';
		o.value('tcp', 'TCP');
		o.value('doh', 'DoH');
		o.value('udp', 'UDP');

		o = s.taboption('dns', form.Value, 'remote_dns', _('Remote DNS'));
		o.default = '1.1.1.1';
		o.datatype = 'or(ipaddr,ipaddrport(1))';
		o.depends('remote_dns_protocol', 'tcp');
		o.depends('remote_dns_protocol', 'udp');

		o = s.taboption('dns', form.Value, 'remote_dns_doh', _('Remote DNS DoH'));
		o.default = 'https://1.1.1.1/dns-query';
		o.depends('remote_dns_protocol', 'doh');

		o = s.taboption('dns', form.ListValue, 'remote_dns_query_strategy', _('Remote Query Strategy'));
		o.default = 'UseIPv4';
		o.value('UseIP', 'UseIP');
		o.value('UseIPv4', 'UseIPv4');
		o.value('UseIPv6', 'UseIPv6');

		o = s.taboption('dns', form.TextValue, 'dns_hosts', _('Domain Override (Hosts)'));
		o.rows = 4;

		const viewNodes = [ renderStatus.call(this, statusData) ];

		return m.render().then(function(mapEl) {
			viewNodes.push(mapEl);
			const container = E('div', {}, viewNodes);

			poll.add(function() {
				return callStatus().then(function(res) {
					const oldBox = container.querySelector('#toff-status-box');
					if (oldBox && oldBox.parentNode) {
						oldBox.parentNode.replaceChild(renderStatus(res), oldBox);
					}
				});
			}, 5);

			return container;
		});
	}
});
