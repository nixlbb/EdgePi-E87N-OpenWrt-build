'use strict';
'require view';
'require form';
'require uci';

function addHourOptions(o) {
	for (let h = 0; h < 24; h++) {
		o.value(String(h), h + ':00');
	}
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
		return uci.load('traffic_offloading');
	},

	render: function() {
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

		// Xray 设置
		s = m.section(form.NamedSection, '@global_xray[0]', 'global_xray', 'Xray 设置');
		s.anonymous = true;
		s.addremove = false;

		o = s.option(form.Flag, 'sniffing_override_dest', '嗅探覆盖目标地址');
		o.default = o.disabled;

		// 延迟与定时
		s = m.section(form.NamedSection, '@global_delay[0]', 'global_delay', '延迟与定时任务');
		s.anonymous = true;
		s.addremove = false;

		o = s.option(form.Flag, 'start_daemon', '开启守护进程');
		o.default = o.enabled;

		o = s.option(form.Value, 'start_delay', '开机延迟启动（秒）');
		o.datatype = 'uinteger';
		o.default = '60';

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

		// 其他设置
		s = m.section(form.NamedSection, '@global_other[0]', 'global_other', '其他选项');
		s.anonymous = true;
		s.addremove = false;

		o = s.option(form.Value, 'url_test_url', '测速 URL');
		o.default = 'https://www.gstatic.com/generate_204';

		ensureToffCss();
		return m.render().then(function(el) { return E('div', { 'class': 'toff-view' }, [ el.firstElementChild ? (el.insertBefore(E('details', { 'class': 'toff-help' }, [
				E('summary', {}, '其他设置使用帮助'),
				E('div', { 'class': 'toff-help-body' }, [
					E('ul', {}, [
					E('li', {}, [ (function() { const d = E('span', {}); d.innerHTML = '<strong>转发端口</strong>：默认 TCP/UDP 均转发 <code>1:65535</code>；如只需代理常用端口可手动缩窄，或在“不转发端口”里跳过特定端口（如 <code>443</code> 跳过 QUIC）。'; return d; })() ]),
					E('li', {}, [ (function() { const d = E('span', {}); d.innerHTML = '<strong>防火墙与代理方式</strong>：OpenWrt 25.12 固定使用 <code>nftables + TPROXY</code>（已移除无用的防火墙切换选项与旧版状态轮询项）。'; return d; })() ]),
					E('li', {}, [ (function() { const d = E('span', {}); d.innerHTML = '<strong>IPv6 TProxy / ICMP</strong>：无 IPv6 代理需求时保持关闭；仅在需要代理 PING 流量时开启 ICMP 劫持。'; return d; })() ]),
					E('li', {}, [ (function() { const d = E('span', {}); d.innerHTML = '<strong>直连系统用户 / 用户组</strong>：填写入路由器本机不想走代理的系统账号或组（如 <code>nobody</code>、<code>nogroup</code>）。'; return d; })() ]),
					E('li', {}, [ (function() { const d = E('span', {}); d.innerHTML = '<strong>Xray 设置</strong>：<code>嗅探覆盖目标地址</code>用于根据 TLS SNI / HTTP Host 还原域名，已实时接通 Xray 入站 <code>sniffing.enabled</code>；透明分流一般按需开启或保持默认。'; return d; })() ]),
					E('li', {}, [ (function() { const d = E('span', {}); d.innerHTML = '<strong>守护进程与定时重启</strong>：建议保持“开启守护进程”，进程意外退出会自动拉起；开机延迟启动建议保留 30–60 秒等待网络就绪。'; return d; })() ])
					])
				])
			]), el.querySelector('.cbi-section') || null), el) : el ]); });
	}
});
