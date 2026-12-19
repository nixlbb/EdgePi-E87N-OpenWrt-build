#!/usr/bin/env ucode
'use strict';

import { cursor } from 'uci';
import * as fs from 'fs';

const C_CONFIG = 'traffic_offloading';
const LOG_FILE = '/tmp/log/' + C_CONFIG + '.log';
const LOCK_DIR = '/tmp/lock/' + C_CONFIG + '_rule.lockdir';
const BACKUP_PATH = '/tmp/bak_v2ray/';

function sq(s) {
	return "'" + replace(sprintf('%s', s ?? ''), /'/g, "'\\''") + "'";
}

function cmd_out(cmd) {
	let p = fs.popen(cmd, 'r');
	if (!p) return '';
	let out = trim(p.read('all') || '');
	p.close();
	return out;
}

function write_log(msg) {
	let ts = cmd_out('date "+%Y-%m-%d %H:%M:%S"');
	fs.mkdir('/tmp/log');
	let f = fs.open(LOG_FILE, 'a');
	if (f) {
		f.write(sprintf('%s: %s\n', ts, msg));
		f.close();
	}
}

function acquire_lock() {
	fs.mkdir('/tmp/lock');
	if (system('mkdir ' + sq(LOCK_DIR) + ' 2>/dev/null') === 0)
		return true;
	// Clean stale lock older than 10 minutes
	let age = cmd_out(sprintf('find %s -maxdepth 0 -mmin +10 2>/dev/null', sq(LOCK_DIR)));
	if (age !== '') {
		system('rm -rf ' + sq(LOCK_DIR));
		return system('mkdir ' + sq(LOCK_DIR) + ' 2>/dev/null') === 0;
	}
	return false;
}

function release_lock() {
	system('rm -rf ' + sq(LOCK_DIR));
}

function uci_get_opt(u, sec, opt, def) {
	let v = u.get(C_CONFIG, sec, opt);
	return (v == null || v === '') ? def : v;
}

function normalize_dir(d) {
	if (!d || d === '') return '/usr/share/Xray/';
	return substr(d, -1) == '/' ? d : (d + '/');
}

function curl_download(url, out_file, gh_proxy_url) {
	let host_m = match(url, /^https?:\/\/([^\/:?#]+)/i);
	let host = host_m ? lc(host_m[1]) : '';
	let use_proxy = (gh_proxy_url !== '' && (host === 'github.com' || host === 'raw.githubusercontent.com'));
	let final_url = use_proxy ? (gh_proxy_url + url) : url;

	let cmd = sprintf(
		"curl -skL --retry 3 --connect-timeout 5 --max-time 300 --speed-limit 51200 --speed-time 15 " +
		"-H 'Accept: */*' -A 'Mozilla/5.0' --dump-header - -w '\\n%%{http_code}' -o %s %s 2>/dev/null",
		sq(out_file), sq(final_url)
	);
	let res = cmd_out(cmd);
	let code = 0;
	let headers = '';
	if (res !== '') {
		let cleaned = replace(res, /\r/g, '');
		let lines = split(cleaned, '\n');
		if (length(lines) > 0) {
			let last = trim(lines[length(lines) - 1]);
			if (match(last, /^[0-9]{3}$/)) {
				code = int(last);
				pop(lines);
			}
			headers = join('\n', lines);
		}
	}
	return { code, headers };
}

function check_file_size(file_path, headers) {
	let st = fs.stat(file_path);
	let local_size = st ? st.size : 0;
	if (local_size <= 0) {
		write_log('下载文件为空或读取失败。');
		return false;
	}
	let remote_size = 0;
	if (headers && headers !== '') {
		for (let line in split(headers, '\n')) {
			let m = match(line, /^[Cc]ontent-[Ll]ength:[ \t]*([0-9]+)/);
			if (m) remote_size = int(m[1]);
		}
	}
	if (remote_size > 0 && remote_size != local_size) {
		write_log(sprintf('下载文件大小校验失败：远端 %dB，本地 %dB。', remote_size, local_size));
		return false;
	}
	return true;
}

function sha256_of(path) {
	let out = cmd_out('sha256sum ' + sq(path) + ' 2>/dev/null');
	let m = match(out, /^([0-9a-fA-F]{64})/);
	return m ? lc(m[1]) : '';
}

function fetch_geofile(geo_name, geo_type, url, asset_location, gh_proxy_url) {
	let tmp_path = '/tmp/' + geo_name;
	let asset_path = asset_location + geo_name;
	let sha_path = tmp_path + '.sha256sum';
	let sha_url = url + '.sha256sum';

	let sha_res = curl_download(sha_url, sha_path, gh_proxy_url);
	let expected_sha = '';
	if (sha_res.code == 200 && fs.access(sha_path)) {
		let content = fs.readfile(sha_path) || '';
		let m = match(trim(content), /^([0-9a-fA-F]{64})/);
		if (m) expected_sha = lc(m[1]);
		if (expected_sha === '') {
			write_log(sprintf('%s SHA256 校验信息无效，更新失败。', geo_type));
			return 0;
		}
		if (fs.access(asset_path) && sha256_of(asset_path) === expected_sha) {
			write_log(sprintf('%s 已是最新版本，无需更新。', geo_type));
			return 0;
		}
	}

	let dl = curl_download(url, tmp_path, gh_proxy_url);
	if (dl.code == 200 && !check_file_size(tmp_path, dl.headers)) {
		write_log(sprintf('%s 下载异常，正在重试…', geo_type));
		system('rm -f ' + sq(tmp_path));
		dl = curl_download(url, tmp_path, gh_proxy_url);
	}

	if (dl.code != 200 || !check_file_size(tmp_path, dl.headers)) {
		write_log(sprintf('%s 更新失败（HTTP %d），请检查网络或代理设置。URL: %s', geo_type, dl.code, url));
		return 0;
	}

	if (expected_sha !== '') {
		if (sha256_of(tmp_path) !== expected_sha) {
			write_log(sprintf('%s SHA256 校验不匹配，更新失败。', geo_type));
			return 0;
		}
	} else {
		if (fs.access(asset_path) && system(sprintf('cmp -s %s %s', sq(tmp_path), sq(asset_path))) === 0) {
			write_log(sprintf('%s 已是最新版本，无需更新。', geo_type));
			return 0;
		}
	}

	system(sprintf('mkdir -p %s && [ -f %s ] && mv -f %s %s || true', sq(BACKUP_PATH), sq(asset_path), sq(asset_path), sq(BACKUP_PATH)));
	if (system(sprintf('mkdir -p %s && mv -f %s %s', sq(asset_location), sq(tmp_path), sq(asset_path))) === 0) {
		write_log(sprintf('%s 更新成功。', geo_type));
		return 1;
	}
	write_log(sprintf('%s 移动文件失败，请检查权限或磁盘空间。', geo_type));
	return 0;
}

function remove_tmp(name) {
	system(sprintf('rm -f /tmp/%s.dat /tmp/%s.dat.sha256sum', name, name));
}

if (!acquire_lock()) {
	write_log('已有规则更新任务正在运行，跳过本次请求。');
	exit(0);
}

let u = cursor();
u.load(C_CONFIG);

let arg2 = ARGV[1] || '';
let arg3 = ARGV[2] || '';
if (arg3 == 'cron') arg2 = '';

let geoip_url = uci_get_opt(u, '@global_rules[0]', 'geoip_url', 'https://github.com/Loyalsoldier/v2ray-rules-dat/releases/latest/download/geoip.dat');
let geosite_url = uci_get_opt(u, '@global_rules[0]', 'geosite_url', 'https://github.com/Loyalsoldier/v2ray-rules-dat/releases/latest/download/geosite.dat');
let gh_proxy_url = uci_get_opt(u, '@global_rules[0]', 'gh_proxy_url', '');
if (gh_proxy_url !== '' && substr(gh_proxy_url, -1) !== '/')
	gh_proxy_url += '/';
let asset_location = normalize_dir(uci_get_opt(u, '@global_rules[0]', 'v2ray_location_asset', '/usr/share/Xray/'));

let geoip_update = '0';
let geosite_update = '0';
if (arg2 !== '') {
	for (let w in split(arg2, ',')) {
		if (w === 'geoip') geoip_update = '1';
		if (w === 'geosite') geosite_update = '1';
	}
} else {
	geoip_update = uci_get_opt(u, '@global_rules[0]', 'geoip_update', '1');
	geosite_update = uci_get_opt(u, '@global_rules[0]', 'geosite_update', '1');
}

if (geoip_update == '0' && geosite_update == '0') {
	release_lock();
	exit(0);
}

write_log('开始更新 Geo 规则...');
let need_restart = 0;

if (geoip_update == '1') {
	write_log('geoip 开始更新...');
	need_restart += fetch_geofile('geoip.dat', 'geoip', geoip_url, asset_location, gh_proxy_url);
	remove_tmp('geoip');
}

if (geosite_update == '1') {
	write_log('geosite 开始更新...');
	need_restart += fetch_geofile('geosite.dat', 'geosite', geosite_url, asset_location, gh_proxy_url);
	remove_tmp('geosite');
}

if (need_restart > 0) {
	write_log('规则已更新，准备重启服务应用新规则。');
	u.set(C_CONFIG, '@global[0]', 'flush_set', '1');
	u.commit(C_CONFIG);
}

write_log('Geo 规则更新流程结束。');
release_lock();

if (need_restart > 0) {
	let action = (arg3 == 'cron') ? ' cron' : '';
	system('/etc/init.d/traffic_offloading restart' + action + ' >/dev/null 2>&1 &');
}
