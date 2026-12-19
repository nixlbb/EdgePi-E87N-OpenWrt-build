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
			let haproxy_running = cmd_out('pgrep -f "/tmp/etc/traffic_offloading.*haproxy" 2>/dev/null') !== '';
			let xray_ver = cmd_out(xray_bin + ' version 2>/dev/null | head -n 1');
			let geoview_ver = cmd_out(geoview_bin + ' -version 2>/dev/null | head -n 1');
			return {
				enabled: enabled,
				running: running,
				haproxy_running: haproxy_running,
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
			system('lua /usr/share/traffic_offloading/rule_update.lua log all >/dev/null 2>&1 &');
			return { result: true };
		}
	},
	check_app: {
		args: { app: '' },
		call: function(req) {
			let app = req?.args?.app || '';
			if (app !== 'xray' && app !== 'geoview')
				return { code: 1, error: 'Unsupported app' };
			let cmd = sprintf(
				'lua -e \'local a=require("luci.traffic_offloading.api"); print(a.jsonc.stringify(a.to_check("", "%s")))\' 2>/dev/null',
				app
			);
			let out = cmd_out(cmd);
			return { code: out !== '' ? 0 : 1, app: app, raw: out };
		}
	},
	update_app: {
		args: { app: '' },
		call: function(req) {
			let app = req?.args?.app || '';
			if (app !== 'xray' && app !== 'geoview')
				return { code: 1, error: 'Unsupported app' };
			let lua_script = sprintf(
				'local a=require("luci.traffic_offloading.api"); local app="%s"; ' +
				'a.log(0, "开始检查组件更新: " .. app); ' +
				'local c=a.to_check("", app); ' +
				'if not c or c.code ~= 0 then a.log(0, app .. " 检查失败: " .. tostring(c and c.error or "unknown")); os.exit(1) end; ' +
				'if not c.has_update then a.log(0, app .. " 已是最新版本 (" .. tostring(c.version) .. ")"); os.exit(0) end; ' +
				'a.log(0, "正在下载 " .. app .. " " .. tostring(c.version)); ' +
				'local d=a.to_download(app, c.url, c.size, "manual_" .. app); ' +
				'if not d or d.code ~= 0 then a.log(0, app .. " 下载失败: " .. tostring(d and d.error or "unknown")); os.exit(1) end; ' +
				'local target=d.file; ' +
				'if d.zip then local e=a.to_extract(app, d.file, ""); if not e or e.code ~= 0 then a.log(0, app .. " 解压失败: " .. tostring(e and e.error or "unknown")); os.exit(1) end; target=e.file end; ' +
				'local m=a.to_move(app, target); ' +
				'if not m or m.code ~= 0 then a.log(0, app .. " 安装失败: " .. tostring(m and m.error or "unknown")); os.exit(1) end; ' +
				'a.log(0, app .. " 更新完成: " .. tostring(c.version))',
				app
			);
			system(sprintf("lua -e '%s' >/dev/null 2>&1 &", replace(lua_script, /'/g, "'\\''")));
			return { code: 0, result: true, app: app };
		}
	}
};

return { 'luci.traffic_offloading': methods };
