'use strict';
'require view';
'require form';
'require uci';

function addWeekOptions(o) {
	o.value('', '关闭');
	o.value('0', '每天');
	o.value('1', '周一');
	o.value('2', '周二');
	o.value('3', '周三');
	o.value('4', '周四');
	o.value('5', '周五');
	o.value('6', '周六');
	o.value('7', '周日');
}

function addHourOptions(o) {
	for (let h = 0; h < 24; h++) {
		o.value(String(h), h + ':00');
	}
}

return view.extend({
	load: function() {
		return uci.load('traffic_offloading');
	},

	render: function() {
		const nodes = uci.sections('traffic_offloading', 'nodes') || [];
		const m = new form.Map('traffic_offloading', '其他设置',
			'转发（nftables/TProxy）、延迟与定时任务、Xray 嗅探、其他选项及本地 Socks5 设置。');

		let s, o;

		// 转发
		s = m.section(form.NamedSection, '@global_forwarding[0]', 'global_forwarding', '转发设置');
		s.anonymous = true;
		s.addremove = false;

		o = s.option(form.Value, 'tcp_no_redir_ports', 'TCP 不转发端口');
		o.default = 'disable';
		o.value('disable', '不跳过');
		o.value('1:65535', '全部跳过');

		o = s.option(form.Value, 'udp_no_redir_ports', 'UDP 不转发端口');
		o.default = 'disable';
		o.value('disable', '不跳过');
		o.value('1:65535', '全部跳过');

		o = s.option(form.Value, 'tcp_redir_ports', 'TCP 转发端口');
		o.default = '1:65535';

		o = s.option(form.Value, 'udp_redir_ports', 'UDP 转发端口');
		o.default = '1:65535';

		o = s.option(form.ListValue, 'prefer_nft', '防火墙工具');
		o.default = '1';
		o.value('1', 'Nftables');

		o = s.option(form.ListValue, 'tcp_proxy_way', 'TCP 代理方式');
		o.default = 'tproxy';
		o.value('tproxy', 'TPROXY');

		o = s.option(form.Flag, 'ipv6_tproxy', 'IPv6 TProxy');
		o.default = o.disabled;
		o.rmempty = false;

		o = s.option(form.Flag, 'accept_icmp', '劫持 ICMP（PING）');
		o.default = o.disabled;

		o = s.option(form.Flag, 'accept_icmpv6', '劫持 ICMPv6（IPv6 PING）');
		o.default = o.disabled;
		o.depends('ipv6_tproxy', '1');

		o = s.option(form.DynamicList, 'direct_users', '直连系统用户（本机代理排除）');
		o.placeholder = '例如 nobody';

		o = s.option(form.DynamicList, 'direct_groups', '直连系统用户组（本机代理排除）');
		o.placeholder = '例如 nogroup';

		// 延迟与定时
		s = m.section(form.NamedSection, '@global_delay[0]', 'global_delay', '延迟与定时任务');
		s.anonymous = true;
		s.addremove = false;

		o = s.option(form.Flag, 'start_daemon', '开启守护进程');
		o.default = o.enabled;

		o = s.option(form.Value, 'start_delay', '开机延迟启动（秒）');
		o.datatype = 'uinteger';
		o.default = '60';

		o = s.option(form.ListValue, 'start_week_mode', '定时启动 - 周期');
		addWeekOptions(o);

		o = s.option(form.ListValue, 'start_time_mode', '定时启动 - 时间');
		addHourOptions(o);
		o.depends({ start_week_mode: '', '!reverse': true });

		o = s.option(form.ListValue, 'stop_week_mode', '定时停止 - 周期');
		addWeekOptions(o);

		o = s.option(form.ListValue, 'stop_time_mode', '定时停止 - 时间');
		addHourOptions(o);
		o.depends({ stop_week_mode: '', '!reverse': true });

		o = s.option(form.ListValue, 'restart_week_mode', '定时重启 - 周期');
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

		o = s.option(form.ListValue, 'restart_time_mode', '定时重启 - 时间');
		addHourOptions(o);
		o.depends('restart_week_mode', '0');
		o.depends('restart_week_mode', '1');
		o.depends('restart_week_mode', '2');
		o.depends('restart_week_mode', '3');
		o.depends('restart_week_mode', '4');
		o.depends('restart_week_mode', '5');
		o.depends('restart_week_mode', '6');
		o.depends('restart_week_mode', '7');

		o = s.option(form.Value, 'restart_interval_mode', '定时重启间隔（小时）');
		o.datatype = 'uinteger';
		o.default = '6';
		o.depends('restart_week_mode', '8');

		// Xray 设置
		s = m.section(form.NamedSection, '@global_xray[0]', 'global_xray', 'Xray 设置');
		s.anonymous = true;
		s.addremove = false;

		o = s.option(form.Flag, 'sniffing_override_dest', '嗅探覆盖目标地址');
		o.default = o.disabled;

		// 其他设置
		s = m.section(form.NamedSection, '@global_other[0]', 'global_other', '其他选项');
		s.anonymous = true;
		s.addremove = false;

		o = s.option(form.Value, 'auto_detection_time', '自动检测时间（秒）');
		o.datatype = 'uinteger';
		o.default = '0';

		o = s.option(form.Flag, 'show_node_info', '显示节点详细信息');
		o.default = o.disabled;

		o = s.option(form.Value, 'url_test_url', '测速 URL');
		o.default = 'https://www.gstatic.com/generate_204';

		// Socks 监听
		s = m.section(form.GridSection, 'socks', 'Socks 配置');
		s.addremove = true;
		s.anonymous = true;

		o = s.option(form.Flag, 'enabled', '启用');
		o.default = o.enabled;
		o.editable = true;

		o = s.option(form.Value, 'port', '监听端口');
		o.datatype = 'port';
		o.rmempty = false;

		o = s.option(form.ListValue, 'node', '节点');
		o.value('', '关闭（不使用）');
		nodes.forEach(function(n) {
			const id = n['.name'];
			o.value(id, n.remarks ? (n.remarks + ' (' + id + ')') : id);
		});

		o = s.option(form.Flag, 'enable_autoswitch', '自动切换');
		o.default = o.disabled;

		return m.render();
	}
});
