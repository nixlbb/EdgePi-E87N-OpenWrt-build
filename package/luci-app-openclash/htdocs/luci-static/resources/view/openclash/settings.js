'use strict';
'require view';
'require form';
'require fs';
'require ui';

return view.extend({
	render: function() {
		var m = new form.Map('openclash', 'OpenClash 设置',
			'管理运行模式、端口、DNS、控制面板与规则更新。');

		var s = m.section(form.NamedSection, 'config', 'openclash');
		s.anonymous = true;
		s.addremove = false;

		s.tab('general', '运行模式');
		s.tab('traffic', '流量与端口');
		s.tab('dns', 'DNS 设置');
		s.tab('dashboard', '控制面板');
		s.tab('update', '规则与更新');

		var o;

		// general
		o = s.taboption('general', form.Flag, 'enable', '启用 OpenClash');
		o.rmempty = false;

		o = s.taboption('general', form.ListValue, 'en_mode', '内核运行模式');
		o.value('fake-ip', 'Fake-IP（增强）');
		o.value('redir-host', 'Redir-Host（兼容）');
		o.value('fake-ip-tun', 'Fake-IP（TUN）');
		o.value('redir-host-tun', 'Redir-Host（TUN）');
		o.value('fake-ip-mix', 'Fake-IP（混合）');
		o.value('redir-host-mix', 'Redir-Host（混合）');
		o.default = 'fake-ip';

		o = s.taboption('general', form.ListValue, 'proxy_mode', '代理模式');
		o.value('rule', '规则模式 (Rule)');
		o.value('global', '全局模式 (Global)');
		o.value('direct', '直连模式 (Direct)');
		o.default = 'rule';

		o = s.taboption('general', form.Flag, 'router_self_proxy', '路由器本机代理');
		o.default = '1';

		o = s.taboption('general', form.Flag, 'bypass_gateway_compatible', '旁路由兼容模式');
		o.default = '0';

		o = s.taboption('general', form.Flag, 'small_flash_memory', '小闪存模式');
		o.default = '0';

		o = s.taboption('general', form.Value, 'delay_start', '开机延迟启动（秒）');
		o.datatype = 'uinteger';
		o.default = '0';

		o = s.taboption('general', form.ListValue, 'log_level', '日志级别');
		o.value('0', '默认');
		o.value('silent', 'silent');
		o.value('error', 'error');
		o.value('warning', 'warning');
		o.value('info', 'info');
		o.value('debug', 'debug');
		o.default = '0';

		o = s.taboption('general', form.Value, 'log_size', '日志文件上限（KB）');
		o.datatype = 'uinteger';
		o.default = '1024';

		// traffic
		o = s.taboption('traffic', form.Value, 'http_port', 'HTTP 端口');
		o.datatype = 'port';
		o.default = '7890';

		o = s.taboption('traffic', form.Value, 'socks_port', 'SOCKS5 端口');
		o.datatype = 'port';
		o.default = '7891';

		o = s.taboption('traffic', form.Value, 'proxy_port', 'Redir 端口');
		o.datatype = 'port';
		o.default = '7892';

		o = s.taboption('traffic', form.Value, 'mixed_port', 'Mixed 端口');
		o.datatype = 'port';
		o.default = '7893';

		o = s.taboption('traffic', form.Value, 'tproxy_port', 'TProxy 端口');
		o.datatype = 'port';
		o.default = '7895';

		o = s.taboption('traffic', form.Flag, 'enable_udp_proxy', '启用 UDP 代理');
		o.default = '1';

		o = s.taboption('traffic', form.Flag, 'disable_udp_quic', '禁用 QUIC (UDP 443)');
		o.default = '1';

		o = s.taboption('traffic', form.Flag, 'intranet_allowed', '仅允许内网访问');
		o.default = '1';

		o = s.taboption('traffic', form.ListValue, 'lan_ac_mode', '局域网访问控制模式');
		o.value('0', '黑名单模式');
		o.value('1', '白名单模式');
		o.default = '0';

		o = s.taboption('traffic', form.Flag, 'common_ports', '仅代理常用端口');
		o.default = '0';

		// dns
		o = s.taboption('dns', form.Value, 'dns_port', 'DNS 监听端口');
		o.datatype = 'port';
		o.default = '7874';

		o = s.taboption('dns', form.Flag, 'enable_redirect_dns', '劫持本地 DNS (53)');
		o.default = '1';

		o = s.taboption('dns', form.Flag, 'disable_masq_cache', '禁用 Dnsmasq 缓存');
		o.default = '1';

		o = s.taboption('dns', form.Flag, 'filter_aaaa_dns', '屏蔽 IPv6 (AAAA) 解析');
		o.default = '0';

		o = s.taboption('dns', form.Flag, 'append_wan_dns', '追加 WAN 口 DNS');
		o.default = '0';

		o = s.taboption('dns', form.Flag, 'store_fakeip', '持久化 Fake-IP 缓存');
		o.default = '0';

		o = s.taboption('dns', form.Flag, 'enable_custom_dns', '启用自定义上游 DNS');
		o.default = '0';

		o = s.taboption('dns', form.Flag, 'ipv6_enable', '启用 IPv6 代理');
		o.default = '0';

		o = s.taboption('dns', form.Flag, 'ipv6_dns', '启用 IPv6 DNS 解析');
		o.default = '0';

		// dashboard
		o = s.taboption('dashboard', form.ListValue, 'default_dashboard', '默认管理面板');
		o.value('yacd', 'Yacd');
		o.default = 'yacd';

		o = s.taboption('dashboard', form.Value, 'cn_port', '管理面板端口');
		o.datatype = 'port';
		o.default = '9090';

		o = s.taboption('dashboard', form.Value, 'dashboard_password', '管理面板密钥');
		o.password = true;
		o.rmempty = true;

		o = s.taboption('dashboard', form.Flag, 'dashboard_forward_ssl', '面板转发使用 HTTPS');
		o.default = '0';

		// update
		o = s.taboption('update', form.Value, 'geo_custom_url', 'GeoIP MMDB 更新地址');
		o.rmempty = true;

		o = s.taboption('update', form.Value, 'geosite_custom_url', 'GeoSite.dat 更新地址');
		o.rmempty = true;

		o = s.taboption('update', form.Value, 'geoip_custom_url', 'GeoIP.dat 更新地址');
		o.rmempty = true;

		o = s.taboption('update', form.Value, 'geoasn_custom_url', 'GeoLite2-ASN 更新地址');
		o.rmempty = true;

		o = s.taboption('update', form.Value, 'chnr_custom_url', '中国 IPv4 列表更新地址');
		o.rmempty = true;

		o = s.taboption('update', form.Value, 'chnr6_custom_url', '中国 IPv6 列表更新地址');
		o.rmempty = true;

		o = s.taboption('update', form.Button, '_update_core', '更新内核');
		o.inputtitle = '立即更新内核';
		o.inputstyle = 'apply';
		o.onclick = function() {
			ui.addNotification(null, E('p', '已在后台启动内核更新，请前往运行日志查看进度。'), 'info');
			return fs.exec('/bin/sh', ['-c', '/usr/share/openclash/openclash_core.sh >/tmp/openclash.log 2>&1 &']);
		};

		o = s.taboption('update', form.Button, '_update_geo', '更新 GEO 数据库');
		o.inputtitle = '立即更新 GEO';
		o.inputstyle = 'action';
		o.onclick = function() {
			ui.addNotification(null, E('p', '已在后台启动 GEO 更新，请前往运行日志查看进度。'), 'info');
			return fs.exec('/bin/sh', ['-c', '/usr/share/openclash/openclash_geo.sh >/tmp/openclash.log 2>&1 &']);
		};

		o = s.taboption('update', form.Button, '_update_chnr', '更新大陆白名单');
		o.inputtitle = '立即更新 Chnroute';
		o.inputstyle = 'action';
		o.onclick = function() {
			ui.addNotification(null, E('p', '已在后台启动 Chnroute 更新，请前往运行日志查看进度。'), 'info');
			return fs.exec('/bin/sh', ['-c', '/usr/share/openclash/openclash_chnroute.sh >/tmp/openclash.log 2>&1 &']);
		};

		return m.render();
	}
});
