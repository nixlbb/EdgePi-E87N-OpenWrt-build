'use strict';

import { cursor } from 'uci';
import { popen } from 'fs';

function cmd_out(cmd) {
	let p = popen(cmd, 'r');
	if (!p)
		return '';
	let out = trim(p.read('all') || '');
	p.close();
	return out;
}

const methods = {
	status: {
		call: function() {
			let uci = cursor();
			uci.load('traffic_offloading');
			let enabled = uci.get('traffic_offloading', '@global[0]', 'enabled') === '1';
			let node_id = uci.get('traffic_offloading', '@global[0]', 'node') || '';
			let node_remark = node_id ? (uci.get('traffic_offloading', node_id, 'remarks') || node_id) : '';
			let xray_bin = uci.get('traffic_offloading', '@global_app[0]', 'xray_file') || '/usr/bin/xray';
			let running = cmd_out('pgrep -f "/tmp/etc/traffic_offloading.*xray" 2>/dev/null') !== '';
			let ver_line = cmd_out(xray_bin + ' version 2>/dev/null | head -n 1');
			return {
				enabled: enabled,
				running: running,
				node_id: node_id,
				node_remark: node_remark,
				xray_version: ver_line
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
	}
};

return { 'luci.traffic_offloading': methods };
