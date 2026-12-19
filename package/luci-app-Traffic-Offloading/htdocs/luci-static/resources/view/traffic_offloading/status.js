'use strict';
'require view';
'require rpc';
'require poll';
'require ui';

const callStatus = rpc.declare({
	object: 'luci.traffic_offloading',
	method: 'status',
	expect: {}
});

const callRestart = rpc.declare({
	object: 'luci.traffic_offloading',
	method: 'restart',
	expect: {}
});

const callStop = rpc.declare({
	object: 'luci.traffic_offloading',
	method: 'stop',
	expect: {}
});

const HISTORY_KEY = 'toff_probe_history_v1';
const MAX_DOTS = 10;
const PROBE_TIMEOUT_MS = 3000;

const SITES = [
	{
		key: 'bytedance', name: '字节跳动', region: 'cn', label: '国内',
		url: 'https://www.bytedance.com/favicon.ico',
		icon: '<svg viewBox="0 0 24 24" width="18" height="18"><rect x="3" y="8" width="3" height="11" rx="1" fill="#325AB4"/><rect x="8.5" y="11" width="3" height="8" rx="1" fill="#3C8CE7"/><rect x="14" y="13" width="3" height="6" rx="1" fill="#00C8D2"/><rect x="19" y="5" width="3" height="14" rx="1" fill="#325AB4"/></svg>'
	},
	{
		key: 'bilibili', name: 'Bilibili', region: 'cn', label: '国内',
		url: 'https://www.bilibili.com/favicon.ico',
		icon: '<svg viewBox="0 0 24 24" width="18" height="18"><path d="M8 4l3 3M16 4l-3 3" stroke="#FB7299" stroke-width="2" stroke-linecap="round"/><rect x="3" y="7" width="18" height="13" rx="3.5" fill="none" stroke="#FB7299" stroke-width="2"/><circle cx="9" cy="13.5" r="1.4" fill="#FB7299"/><circle cx="15" cy="13.5" r="1.4" fill="#FB7299"/></svg>'
	},
	{
		key: 'wechat', name: '微信', region: 'cn', label: '国内',
		url: 'https://res.wx.qq.com/a/wx_fed/assets/res/NTI4MWU5.ico',
		icon: '<svg viewBox="0 0 24 24" width="18" height="18"><ellipse cx="9.5" cy="10" rx="6.5" ry="5.5" fill="#7BB32E"/><ellipse cx="15" cy="14.5" rx="5.5" ry="4.5" fill="#95EC69"/><circle cx="7.5" cy="9.2" r="0.9" fill="#1e293b"/><circle cx="11.5" cy="9.2" r="0.9" fill="#1e293b"/><circle cx="13.5" cy="14" r="0.8" fill="#1e293b"/><circle cx="16.8" cy="14" r="0.8" fill="#1e293b"/></svg>'
	},
	{
		key: 'taobao', name: '淘宝', region: 'cn', label: '国内',
		url: 'https://www.taobao.com/favicon.ico',
		icon: '<svg viewBox="0 0 24 24" width="18" height="18"><rect x="2" y="2" width="20" height="20" rx="5" fill="#FF6A00"/><text x="12" y="15.8" text-anchor="middle" font-size="11" font-weight="700" fill="#fff">淘</text></svg>'
	},
	{
		key: 'github', name: 'GitHub', region: 'intl', label: '国际',
		url: 'https://github.com/favicon.ico',
		icon: '<svg viewBox="0 0 24 24" width="18" height="18"><path fill="currentColor" d="M12 2C6.48 2 2 6.58 2 12.22c0 4.52 2.87 8.35 6.84 9.7.5.1.68-.22.68-.49v-1.7c-2.78.62-3.37-1.37-3.37-1.37-.45-1.18-1.11-1.5-1.11-1.5-.91-.64.07-.62.07-.62 1 .07 1.53 1.05 1.53 1.05.9 1.56 2.34 1.11 2.91.85.09-.66.35-1.11.63-1.37-2.22-.26-4.56-1.13-4.56-5.04 0-1.11.39-2.02 1.03-2.73-.1-.26-.45-1.3.1-2.7 0 0 .84-.27 2.75 1.04A9.4 9.4 0 0 1 12 6.95c.85 0 1.7.12 2.5.34 1.91-1.31 2.75-1.04 2.75-1.04.55 1.4.2 2.44.1 2.7.64.71 1.03 1.62 1.03 2.73 0 3.92-2.34 4.78-4.57 5.03.36.32.68.94.68 1.9v2.82c0 .27.18.6.69.49A10.22 10.22 0 0 0 22 12.22C22 6.58 17.52 2 12 2z"/></svg>'
	},
	{
		key: 'netflix', name: 'Netflix', region: 'intl', label: '国际',
		url: 'https://www.netflix.com/favicon.ico',
		icon: '<svg viewBox="0 0 24 24" width="18" height="18"><rect x="2" y="2" width="20" height="20" rx="4" fill="#111827"/><path d="M7.5 19V5h2.6l3.8 8.9V5h2.6v14h-2.5L10.1 10v9H7.5z" fill="#E50914"/></svg>'
	},
	{
		key: 'cloudflare', name: 'Cloudflare', region: 'intl', label: '国际',
		url: 'https://www.cloudflare.com/cdn-cgi/trace',
		icon: '<svg viewBox="0 0 24 24" width="18" height="18"><path d="M16.8 17H6.6a3.6 3.6 0 0 1-.4-7.18A5 5 0 0 1 15.9 9a3.5 3.5 0 0 1 .9 8z" fill="#F38020"/></svg>'
	},
	{
		key: 'youtube', name: 'YouTube', region: 'intl', label: '国际',
		url: 'https://www.youtube.com/generate_204',
		icon: '<svg viewBox="0 0 24 24" width="18" height="18"><rect x="2" y="5" width="20" height="14" rx="4" fill="#FF0000"/><polygon points="10,9 16,12 10,15" fill="#fff"/></svg>'
	}
];

function ensureCss() {
	if (!document.getElementById('toff-style-css')) {
		document.head.appendChild(E('link', {
			id: 'toff-style-css',
			rel: 'stylesheet',
			href: L.resource('view/traffic_offloading/style.css')
		}));
	}
}

function loadHistory() {
	try {
		const raw = window.sessionStorage.getItem(HISTORY_KEY);
		if (raw) return JSON.parse(raw);
	} catch (e) {}
	return {};
}

function saveHistory(hist) {
	try {
		window.sessionStorage.setItem(HISTORY_KEY, JSON.stringify(hist));
	} catch (e) {}
}

function latencyColor(entry) {
	if (!entry) return 'rgba(148, 163, 184, 0.25)';
	if (!entry.ok || entry.ms < 0) return '#ef4444';
	if (entry.ms < 100) return '#22c55e';
	if (entry.ms < 200) return '#84cc16';
	if (entry.ms < 400) return '#eab308';
	return '#f97316';
}

function latencyTextColor(entry) {
	if (!entry) return '#94a3b8';
	if (!entry.ok || entry.ms < 0) return '#f87171';
	if (entry.ms < 100) return '#4ade80';
	if (entry.ms < 200) return '#a3e635';
	if (entry.ms < 400) return '#facc15';
	return '#fb923c';
}

function shortVersion(ver, fallback) {
	if (!ver) return fallback || '-';
	const m = String(ver).match(/\d+\.\d+(?:\.\d+)?/);
	return m ? m[0] : String(ver).slice(0, 20);
}

function probeFromBrowser(url) {
	const sep = url.indexOf('?') >= 0 ? '&' : '?';
	const target = url + sep + '_t=' + Date.now();
	const start = performance.now();
	const controller = (typeof AbortController !== 'undefined') ? new AbortController() : null;
	const timer = controller ? window.setTimeout(function() { controller.abort(); }, PROBE_TIMEOUT_MS) : null;

	return fetch(target, {
		method: 'GET',
		mode: 'no-cors',
		cache: 'no-store',
		credentials: 'omit',
		signal: controller ? controller.signal : undefined
	}).then(function() {
		if (timer) window.clearTimeout(timer);
		return { ok: true, ms: Math.max(1, Math.round(performance.now() - start)) };
	}).catch(function() {
		if (timer) window.clearTimeout(timer);
		return { ok: false, ms: -1 };
	});
}

function renderKpis(data) {
	const running = !!(data && data.running);
	const xrayVer = (data && data.xray_version) ? data.xray_version : '';
	const geoVer = (data && data.geoview_version) ? data.geoview_version : '';

	return E('div', { 'class': 'toff-kpi-grid', 'id': 'toff-kpi-grid' }, [
		E('div', { 'class': 'toff-kpi-card' }, [
			E('div', { 'class': 'toff-kpi-label' }, '服务状态'),
			E('div', {
				'class': 'toff-kpi-value',
				'style': 'color:' + (running ? '#22c55e' : '#ef4444')
			}, [
				E('span', { 'class': 'toff-dot-live ' + (running ? 'is-on' : 'is-off') }),
				running ? '运行中' : '未运行'
			])
		]),
		E('div', { 'class': 'toff-kpi-card' }, [
			E('div', { 'class': 'toff-kpi-label' }, '当前节点'),
			E('div', { 'class': 'toff-kpi-value', 'title': (data && data.node_remark) ? data.node_remark : '' },
				(data && data.node_remark) ? data.node_remark : '-')
		]),
		E('div', { 'class': 'toff-kpi-card' }, [
			E('div', { 'class': 'toff-kpi-label' }, 'Xray 版本'),
			E('div', { 'class': 'toff-kpi-value', 'title': xrayVer }, shortVersion(xrayVer, '-'))
		]),
		E('div', { 'class': 'toff-kpi-card' }, [
			E('div', { 'class': 'toff-kpi-label' }, 'Geoview 版本'),
			E('div', { 'class': 'toff-kpi-value', 'title': geoVer }, geoVer ? shortVersion(geoVer, '已安装') : '未安装')
		])
	]);
}

function renderProbeCard(site, history) {
	const list = history[site.key] || [];
	const latest = list.length ? list[list.length - 1] : null;
	const iconSpan = E('span', { 'class': 'toff-probe-icon' });
	iconSpan.innerHTML = site.icon;

	const dots = [];
	const padCount = Math.max(0, MAX_DOTS - list.length);
	for (let i = 0; i < padCount; i++) {
		dots.push(E('span', { 'class': 'toff-spark-dot', 'title': '待检测' }));
	}
	list.forEach(function(item, idx) {
		const tip = item.ok ? ('第 ' + (idx + 1) + ' 次：' + item.ms + 'ms') : ('第 ' + (idx + 1) + ' 次：超时/失败');
		dots.push(E('span', {
			'class': 'toff-spark-dot',
			'style': 'background:' + latencyColor(item),
			'title': tip
		}));
	});

	return E('div', { 'class': 'toff-probe-card', 'data-site': site.key }, [
		E('div', { 'class': 'toff-probe-top' }, [
			iconSpan,
			E('span', { 'class': 'toff-probe-name' }, site.name),
			E('span', { 'class': 'toff-badge ' + site.region }, site.label)
		]),
		E('div', { 'class': 'toff-probe-bottom' }, [
			E('span', {
				'class': 'toff-latency',
				'style': 'color:' + latencyTextColor(latest)
			}, latest ? (latest.ok ? (latest.ms + 'ms') : '超时') : '--'),
			E('div', { 'class': 'toff-spark' }, dots)
		])
	]);
}

return view.extend({
	load: function() {
		return callStatus();
	},

	render: function(statusData) {
		ensureCss();
		const history = loadHistory();
		let probing = false;
		let autoCheck = true;

		const gridEl = E('div', { 'class': 'toff-probe-grid', 'id': 'toff-probe-grid' },
			SITES.map(function(site) { return renderProbeCard(site, history); }));

		const btnProbe = E('button', {
			'class': 'btn cbi-button cbi-button-apply',
			'type': 'button'
		}, '立即检测');

		const autoCheckbox = E('input', {
			'type': 'checkbox',
			'checked': 'checked'
		});
		autoCheckbox.addEventListener('change', function() {
			autoCheck = !!autoCheckbox.checked;
		});

		function refreshGrid() {
			while (gridEl.firstChild) gridEl.removeChild(gridEl.firstChild);
			SITES.forEach(function(site) {
				gridEl.appendChild(renderProbeCard(site, history));
			});
		}

		function runProbe() {
			if (probing) return Promise.resolve();
			probing = true;
			btnProbe.disabled = true;
			btnProbe.textContent = '检测中…';

			return Promise.all(SITES.map(function(site) {
				return probeFromBrowser(site.url).then(function(r) {
					if (!Array.isArray(history[site.key])) history[site.key] = [];
					history[site.key].push({ ok: !!r.ok, ms: Number(r.ms) });
					if (history[site.key].length > MAX_DOTS) {
						history[site.key] = history[site.key].slice(-MAX_DOTS);
					}
					saveHistory(history);
					refreshGrid();
				});
			})).finally(function() {
				probing = false;
				btnProbe.disabled = false;
				btnProbe.textContent = '立即检测';
			});
		}

		btnProbe.addEventListener('click', function() {
			runProbe();
		});

		const hero = E('div', { 'class': 'toff-hero' }, [
			E('div', {}, [
				E('h2', { 'class': 'toff-hero-title' }, '流量分流'),
				E('div', { 'class': 'toff-hero-sub' }, 'OpenWrt 25.12 · Xray-core / nftables / TProxy')
			]),
			E('div', { 'class': 'toff-hero-actions' }, [
				E('button', {
					'class': 'btn cbi-button cbi-button-apply',
					'click': ui.createHandlerFn(this, function() {
						return callRestart().then(function() {
							ui.addNotification(null, E('p', '正在重启流量分流服务…'), 'info');
						});
					})
				}, '重启'),
				E('button', {
					'class': 'btn cbi-button cbi-button-reset',
					'click': ui.createHandlerFn(this, function() {
						return callStop().then(function() {
							ui.addNotification(null, E('p', '正在停止流量分流服务…'), 'info');
						});
					})
				}, '停止')
			])
		]);

		const probePanel = E('div', { 'class': 'toff-probe-panel' }, [
			E('div', { 'class': 'toff-probe-header' }, [
				E('h3', { 'class': 'toff-probe-title' }, '连通性检测（浏览器端）'),
				E('div', { 'class': 'toff-probe-controls' }, [
					E('label', { 'class': 'toff-probe-toggle' }, [
						autoCheckbox,
						E('span', {}, '自动检测')
					]),
					btnProbe
				])
			]),
			gridEl
		]);

		const container = E('div', { 'class': 'cbi-map toff-page toff-view' }, [
			hero,
			renderKpis(statusData || {}),
			probePanel
		]);

		poll.add(function() {
			return callStatus().then(function(res) {
				const oldGrid = container.querySelector('#toff-kpi-grid');
				if (oldGrid && oldGrid.parentNode) {
					oldGrid.parentNode.replaceChild(renderKpis(res), oldGrid);
				}
			});
		}, 5);

		let tick = 0;
		poll.add(function() {
			if (!autoCheck) return;
			tick++;
			if (tick >= 12) {
				tick = 0;
				return runProbe();
			}
		}, 5);

		// Run initial check shortly after page renders
		window.setTimeout(runProbe, 200);

		return container;
	}
});
