'use strict';

import { cursor } from 'uci';
import { popen, readfile, writefile } from 'fs';

function cmd_out(cmd) {
	let p = popen(cmd, 'r');
	if (!p)
		return '';
	let out = trim(p.read('all') || '');
	p.close();
	return out;
}

const LOG_FILE = '/tmp/log/traffic_offloading.log';

const methods = {
	status: {
		call: function() {
			let uci = cursor();
			uci.load('traffic_offloading');
			let enabled = uci.get('traffic_offloading', '@global[0]', 'enabled') === '1';
			let node_id = uci.get('traffic_offloading', '@global[0]', 'node') || '';
			let node_remark = node_id ? (uci.get('traffic_offloading', node_id, 'remarks') || node_id) : '';
			let xray_bin = uci.get('traffic_offloading', '@global_app[0]', 'xray_file') || '/usr/bin/xray';
			let geoview_bin = uci.get('traffic_offloading', '@global_app[0]', 'geoview_file') || '/usr/bin/geoview';
			let running = cmd_out('pgrep -f "/tmp/etc/traffic_offloading.*xray" 2>/dev/null') !== '';
			let xray_ver = cmd_out(xray_bin + ' version 2>/dev/null | head -n 1');
			let geoview_ver = cmd_out(geoview_bin + ' -version 2>/dev/null | head -n 1');
			return {
				enabled: enabled,
				running: running,
				node_id: node_id,
				node_remark: node_remark,
				xray_version: xray_ver,
				geoview_version: geoview_ver
			};
		}
	},
	restart: {
		call: function() {
			system('/etc/init.d/traffic_offloading restart >/dev/null 2>&1 &');
			return { result: true };
		}
	},
	stop: {
		call: function() {
			system('/etc/init.d/traffic_offloading stop >/dev/null 2>&1 &');
			return { result: true };
		}
	},
	get_log: {
		call: function() {
			let content = readfile(LOG_FILE) || '';
			return { log: content };
		}
	},
	clear_log: {
		call: function() {
			writefile(LOG_FILE, '');
			return { result: true };
		}
	},
	update_rules: {
		call: function() {
			system('ucode /usr/share/traffic_offloading/rule_update.uc log geoip,geosite >/dev/null 2>&1 &');
			return { result: true };
		}
	},
	check_app: {
		args: { app: '' },
		call: function(req) {
			let app = req?.args?.app || '';
			if (app !== 'xray' && app !== 'geoview')
				return { code: 1, error: 'Unsupported app' };
			system(sprintf("ucode /usr/share/traffic_offloading/api.uc check_app %s >/dev/null 2>&1 &", app));
			return { code: 0, result: true, app: app };
		}
	},
	update_app: {
		args: { app: '', force: false },
		call: function(req) {
			let app = req?.args?.app || '';
			let force = (req?.args?.force === true || req?.args?.force === 1 || req?.args?.force === '1');
			if (app !== 'xray' && app !== 'geoview')
				return { code: 1, error: 'Unsupported app' };
			system(sprintf("ucode /usr/share/traffic_offloading/api.uc update_app %s %s >/dev/null 2>&1 &", app, force ? '1' : '0'));
			return { code: 0, result: true, app: app, force: force };
		}
	},
	url_test_node: {
		args: { node: '' },
		call: function(req) {
			let node_id = req?.args?.node || '';
			if (!match(node_id, /^[a-zA-Z0-9_]+$/))
				return { code: 1, error: '无效的节点 ID' };
			let p = popen(sprintf('sh /usr/share/traffic_offloading/test.sh url_test_node %s 2>/dev/null', node_id), 'r');
			if (!p) return { code: 1, error: '执行测速脚本失败' };
			let out = trim(p.read('all') || '');
			p.close();
			let m = match(out, /^([0-9]+):([0-9.]+)$/);
			if (m) {
				let hc = int(m[1]);
				let sec = +m[2];
				let ms = int(sec * 1000 + 0.5);
				if (hc === 200 || hc === 204)
					return { code: 0, http_code: hc, ms: ms };
				return { code: 1, http_code: hc, ms: ms };
			}
			return { code: 1, http_code: 0, ms: 0, raw: out };
		}
	}
};

return { 'luci.traffic_offloading': methods };
