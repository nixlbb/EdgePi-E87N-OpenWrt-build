#!/usr/bin/env ucode
'use strict';

if (length(ARGV) > 0) {
	let fmt = ARGV[0];
	let args = slice(ARGV, 1);
	let out = fmt;

	if (length(args) > 0) {
		try {
			out = sprintf(fmt, ...args);
		} catch (e) {
			out = fmt;
		}
	}

	print(out, '\n');
}
