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
			system('lua /usr/share/traffic_offloading/rule_update.lua log geoip,geosite >/dev/null 2>&1 &');
			return { result: true };
		}
	},
	check_app: {
		args: { app: '' },
		call: function(req) {
			let app = req?.args?.app || '';
			if (app !== 'xray' && app !== 'geoview')
				return { code: 1, error: 'Unsupported app' };
			let lua_script = sprintf(
				'local a=require("luci.traffic_offloading.api"); local app="%s"; ' +
				'a.log(0, "开始检查组件版本: " .. app); ' +
				'local c=a.to_check("", app); ' +
				'if not c or c.code ~= 0 then a.log(0, app .. " 检查失败: " .. tostring(c and c.error or "unknown")); os.exit(1) end; ' +
				'local lv = tostring(c.local_version or "未安装"); ' +
				'local rv = tostring(c.remote_version or "未知"); ' +
				'if c.has_update then a.log(0, app .. " 发现新版本: " .. lv .. " -> " .. rv) ' +
				'else a.log(0, app .. " 已是最新版本: " .. lv .. " (远程: " .. rv .. ")") end',
				app
			);
			system(sprintf("lua -e '%s' >/dev/null 2>&1 &", replace(lua_script, /'/g, "'\\''")));
			return { code: 0, result: true, app: app };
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
				'local rv = tostring(c.remote_version or "未知"); ' +
				'local url = c.data and c.data.browser_download_url or ""; ' +
				'local size = c.data and c.data.size and math.ceil(c.data.size / 1024) or 0; ' +
				'if not c.has_update then a.log(0, app .. " 已是最新版本 (" .. rv .. ")"); os.exit(0) end; ' +
				'if url == "" then a.log(0, app .. " 获取下载地址失败 (" .. rv .. ")"); os.exit(1) end; ' +
				'a.log(0, "正在下载 " .. app .. " " .. rv); ' +
				'local d=a.to_download(app, url, size, "manual_" .. app); ' +
				'if not d or d.code ~= 0 then a.log(0, app .. " 下载失败: " .. tostring(d and d.error or "unknown")); os.exit(1) end; ' +
				'local target=d.file; ' +
				'if d.zip then local e=a.to_extract(app, d.file, ""); if not e or e.code ~= 0 then a.log(0, app .. " 解压失败: " .. tostring(e and e.error or "unknown")); os.exit(1) end; target=e.file end; ' +
				'local m=a.to_move(app, target); ' +
				'if not m or m.code ~= 0 then a.log(0, app .. " 安装失败: " .. tostring(m and m.error or "unknown")); os.exit(1) end; ' +
				'a.log(0, app .. " 更新完成: " .. rv)',
				app
			);
			system(sprintf("lua -e '%s' >/dev/null 2>&1 &", replace(lua_script, /'/g, "'\\''")));
			return { code: 0, result: true, app: app };
		}
	}
};

return { 'luci.traffic_offloading': methods };
