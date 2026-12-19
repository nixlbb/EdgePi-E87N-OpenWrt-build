#!/usr/bin/env ucode
'use strict';

function gh_release_url(self) {
	return 'https://api.github.com/repos/' + self.repo + '/releases/latest';
}

function gh_pre_release_url(self) {
	return 'https://api.github.com/repos/' + self.repo + '/releases?per_page=1';
}

const COM = {
	order: [
		'geoview',
		'xray'
	],
	xray: {
		name: 'Xray',
		repo: 'XTLS/Xray-core',
		get_url: gh_pre_release_url,
		cmd_version: "version | awk '{print $2}' | sed -n 1P",
		zipped: true,
		default_path: '/usr/bin/xray',
		match_fmt_str: 'linux-%s',
		file_tree: {
			x86_64: '64',
			x86: '32',
			mips: 'mips32',
			mipsel: 'mips32le',
			mips64el: 'mips64le'
		}
	},
	geoview: {
		name: 'Geoview',
		repo: 'snowie2000/geoview',
		get_url: gh_release_url,
		cmd_version: "-version 2>/dev/null | awk 'NR==1 && $1==\"Geoview\" {print $2}'",
		zipped: false,
		default_path: '/usr/bin/geoview',
		match_fmt_str: 'linux-%s',
		file_tree: {
			mipsel: 'mipsle',
			mips64el: 'mips64le'
		}
	}
};

export default COM;
