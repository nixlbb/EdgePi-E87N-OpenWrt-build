'use strict';
'require view';
'require form';
'require uci';
'require rpc';

const callStatus = rpc.declare({
	object: 'luci.traffic_offloading',
	method: 'status',
	expect: {}
});

return view.extend({
	load: function() {
		return Promise.all([
			uci.load('traffic_offloading'),
			callStatus()
		]);
	},

	render: function(data) {
		const status = data[1] || {};
		const nodes = uci.sections('traffic_offloading', 'nodes') || [];
		const m = new form.Map('traffic_offloading', '负载均衡',
			'HAProxy 多节点负载均衡状态：' + (status.haproxy_running ? '运行中' : '未运行'));

		let s, o;
		s = m.section(form.NamedSection, '@global_haproxy[0]', 'global_haproxy', '基本设置');
		s.anonymous = true;
		s.addremove = false;

		o = s.option(form.Flag, 'balancing_enable', '启用负载均衡');
		o.default = o.disabled;
		o.rmempty = false;

		o = s.option(form.ListValue, 'balancingStrategy', '调度策略');
		o.default = 'roundrobin';
		o.value('roundrobin', 'roundrobin（轮询）');
		o.value('leastconn', 'leastconn（最少连接）');
		o.value('source', 'source（源地址哈希）');

		o = s.option(form.Flag, 'bind_local', '仅监听本地（127.0.0.1）');
		o.default = o.disabled;

		o = s.option(form.Value, 'console_port', '控制台端口');
		o.datatype = 'port';
		o.default = '1188';

		o = s.option(form.Value, 'console_user', '控制台用户名');
		o.placeholder = '留空免认证';

		o = s.option(form.Value, 'console_password', '控制台密码');
		o.password = true;
		o.placeholder = '留空免认证';

		o = s.option(form.ListValue, 'health_check_type', '健康检查模式');
		o.default = 'tcp';
		o.value('tcp', 'TCP 端口探测');
		o.value('script_logic', '脚本真实连通探测');

		o = s.option(form.Value, 'health_check_inter', '健康检查间隔（秒）');
		o.datatype = 'uinteger';
		o.default = '60';

		o = s.option(form.Value, 'health_probe_url', '健康检查 URL');
		o.default = 'https://www.google.com/generate_204';
		o.depends('health_check_type', 'script_logic');

		s = m.section(form.GridSection, 'haproxy_config', '节点列表');
		s.addremove = true;
		s.anonymous = false;

		o = s.option(form.Flag, 'enabled', '启用');
		o.default = o.enabled;
		o.editable = true;

		o = s.option(form.ListValue, 'lbss', '节点');
		nodes.forEach(function(n) {
			const id = n['.name'];
			o.value(id, n.remarks ? (n.remarks + ' (' + id + ')') : id);
		});

		o = s.option(form.Value, 'haproxy_port', 'HAProxy 端口');
		o.datatype = 'port';
		o.default = '1181';

		o = s.option(form.Value, 'lbweight', '权重');
		o.datatype = 'uinteger';
		o.default = '5';

		o = s.option(form.Flag, 'backup', '备用节点');
		o.default = o.disabled;

		o = s.option(form.Flag, 'export', '导出路由（IP2Route）');
		o.default = o.enabled;

		return m.render();
	}
});
