// Плагины Skaz — после главной (src/bsfeatures.js, skazHold). Владелец 2026-12-24: «купил или авторизовался в Сказ — пусть
// через Сказ работает», остальным цепочка Skaz (privateinit.js → tv.js, onlines.js, bundle.js…) не должна держать запуск.
// Проверка в настоящем Chromium (UA телевизора, CPU ×6, серверы byskaz/Skaz настоящие):
//   defer  — без входа в Skaz: до «app ready» ни одного запроса plugins/privateinit.js и tv.js; потом цепочка приходит сама,
//            и всё на месте (пункты меню «TV Skaz», «Радио», раздел настроек Skaz, экран источника lampacskaz, кнопка ленты убрана);
//   off    — выключатель bs_skaz_defer=false: privateinit.js запрошен до «app ready», как раньше;
//   user   — пользователь Skaz (главный источник — Skaz): тоже как раньше.
// Заодно замер: когда пришёл «app ready», когда показалась главная, сколько длинных задач главного потока было до главной
// и за первые 4 с после «app ready» (в режиме defer цепочка приходит позже — это время человек уже листает главную).
//
//   node tests/skaz-defer.mjs [--look stream|lampa] [--runs N] [--rate 6]   — выход 0: всё так; 1: нет; 3: byskaz не ответил
//
// Отдельный файл: в общий прогон browser-smoke.mjs не входит (ходит на настоящие серверы Skaz, время зависит от сети).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src');
const arg = (n, d) => process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : d;
const LOOK = arg('--look', 'stream'), RUNS = +arg('--runs', 2), RATE = +arg('--rate', 6), W = 1920, H = 1080;
const UA = 'Mozilla/5.0 (SMART-TV; LINUX; Tizen 6.5) AppleWebKit/537.36 (KHTML, like Gecko) 85.0.4183.93/6.5 TV Safari/537.36';
const TYPES = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const SKAZ = /^https?:\/\/([a-z0-9-]+\.)*(byskaz\.ru|skaz\.tv|skaz\.team|skaztv\.online|skaztv\.top)\//i;
const server = http.createServer((req, res) => {
    const p = path.normalize(path.join(ROOT, decodeURIComponent(req.url.split('?')[0])));
    if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' });
    fs.createReadStream(p).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch();
const problems = [];
let noServer = false;

/** Один холодный запуск. mode: defer | off | user. */
async function run(mode) {
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, locale: 'ru-RU', userAgent: UA });
    const page = await ctx.newPage();
    const reqs = [];
    page.on('request', r => { const u = r.url(); if (SKAZ.test(u) && /\.js(\?|$)/.test(u)) reqs.push({ t: Date.now(), name: u.replace(/^https?:\/\//, '').replace(/\?.*$/, '') }); });
    await page.addInitScript(({ look, mode }) => {
        localStorage.setItem('bs_gh_update', 'false'); localStorage.setItem('bs_look_asked', '1'); localStorage.setItem('bs_home_style', look);
        if (mode === 'off') localStorage.setItem('bs_skaz_defer', 'false');
        if (mode === 'user') { localStorage.setItem('bs_src_main', 'skaz'); localStorage.setItem('bs_src_main_by', 'user'); }
        window.__sk = { ready: 0, home: 0, long: [], origin: Date.now() - performance.now() };
        try { new PerformanceObserver(l => { l.getEntries().forEach(e => window.__sk.long.push([e.startTime, e.duration])); }).observe({ entryTypes: ['longtask'] }); } catch (e) {}
        const timer = setInterval(() => {
            const s = window.__sk;
            if (!s.ready && window.appready) s.ready = performance.now();
            if (!s.home && document.querySelector('.bs-sh .bs-sh__card, .bs-sh [class*="card"], .activity--active .items-line .card')) s.home = performance.now();
            if (s.ready && s.home) clearInterval(timer);
        }, 25);
    }, { look: LOOK, mode });
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: RATE });
    await page.goto(`http://127.0.0.1:${server.address().port}/index.html`, { waitUntil: 'commit' });
    try { await page.waitForFunction(() => window.appready && window.__sk.home, null, { timeout: 120000 }); }
    catch (e) { noServer = true; await ctx.close(); return null; }
    const held = await page.evaluate(() => !!(window.BSFeatures && BSFeatures.skazHeld && BSFeatures.skazHeld()));
    // первые 4 с после «ready» — человек берёт пульт: длинные задачи в это время считаем тоже (с тем же замедлением)
    await page.waitForFunction(() => performance.now() - window.__sk.ready > 4000, null, { timeout: 60000 }).catch(() => {});
    // цепочка: после главной приходит сама (≤ 20 с после «ready» + загрузка); замер уже снят — дальше без замедления
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    await page.waitForFunction(() => !!document.querySelector('.menu .menu__item[data-action="radio"]') || performance.now() - window.__sk.ready > 60000, null, { timeout: 90000 }).catch(() => {});
    await page.waitForTimeout(4000);
    const st = await page.evaluate(() => {
        const s = window.__sk, menu = Array.prototype.map.call(document.querySelectorAll('.menu .menu__item .menu__text'), x => x.textContent.trim());
        let comp = false, set = false;
        try { comp = !!Lampa.Component.get('lampacskaz'); } catch (e) {}
        try { set = (Lampa.SettingsApi.allComponents ? Object.keys(Lampa.SettingsApi.allComponents()) : []).indexOf('tvskaz') >= 0; } catch (e) {}
        return { ready: s.ready, home: s.home, origin: s.origin, long: s.long, menu, comp, set, feed: !!document.querySelector('.open--feed'),
            online: typeof window.registerSkazSurpriseSettings === 'function' };
    });
    await ctx.close();
    const readyAt = st.origin + st.ready, homeAt = st.origin + Math.max(st.home, st.ready);
    const before = reqs.filter(r => r.t < readyAt).map(r => r.name), all = reqs.map(r => r.name);
    const longBefore = st.long.filter(l => l[0] < Math.max(st.home, st.ready)).reduce((a, l) => a + l[1], 0);
    const long4 = st.long.filter(l => l[0] < st.ready + 4000).reduce((a, l) => a + l[1], 0);
    return { mode, held, ready: Math.round(st.ready), home: Math.round(st.home), long: Math.round(longBefore), long4: Math.round(long4), before, all, st,
        pi: reqs.filter(r => /privateinit/.test(r.name)).map(r => Math.round(r.t - readyAt)), tv: reqs.filter(r => /\/tv\.js$/.test(r.name)).length, homeAt };
}

let code = 1;
try {
    const out = { defer: [], off: [], user: [] };
    for (let i = 0; i < RUNS; i++) for (const m of ['off', 'defer']) { const r = await run(m); if (r) out[m].push(r); }
    const u = await run('user'); if (u) out.user.push(u);
    const has = (r, re) => r.some(n => re.test(n));
    for (const r of out.defer) {
        if (has(r.before, /privateinit|\/tv\.js|onlines|bundle\.js/)) problems.push('defer: плагины Skaz запрошены до «app ready»: ' + r.before.join(', '));
        if (!r.held) problems.push('defer: в момент показа главной цепочка уже не придержана');
        if (r.pi.length !== 1) problems.push('defer: privateinit.js запрошен ' + r.pi.length + ' раз (нужен один)');
        if (r.tv > 1) problems.push('defer: tv.js запрошен ' + r.tv + ' раз');
        if (!has(r.all, /\/tv\.js$/) || !has(r.all, /onlines\.js$/) || !has(r.all, /bundle\.js$/)) problems.push('defer: цепочка не пришла после главной: ' + r.all.join(', '));
        if (r.st.menu.indexOf('TV Skaz') < 0) problems.push('defer: нет пункта меню «TV Skaz»: ' + r.st.menu.join(' | '));
        if (!r.st.menu.some(x => /Радио/.test(x))) problems.push('defer: нет пункта меню «Радио» (плагин ждёт «app ready») : ' + r.st.menu.join(' | '));
        if (!r.st.comp) problems.push('defer: нет экрана источника Skaz (lampacskaz)');
        if (r.st.feed) problems.push('defer: кнопка ленты в шапке не убрана (privateinit ждёт «app ready»)');
    }
    for (const r of out.off.concat(out.user)) {
        if (r.held) problems.push(r.mode + ': цепочка придержана, а должна идти сразу');
        if (r.pi.length !== 1) problems.push(r.mode + ': privateinit.js запрошен ' + r.pi.length + ' раз');
        if (r.st.menu.indexOf('TV Skaz') < 0) problems.push(r.mode + ': нет пункта меню «TV Skaz»');
    }
    const avg = (l, k) => l.length ? Math.round(l.reduce((a, r) => a + r[k], 0) / l.length) : 0;
    const line = m => ({ runs: out[m].length, ready: out[m].map(r => r.ready), home: out[m].map(r => r.home), longBeforeHome: out[m].map(r => r.long), longTo4sAfterReady: out[m].map(r => r.long4), long4Avg: avg(out[m], 'long4'),
        privateinitAfterReadyMs: out[m].map(r => r.pi), skazScriptsBeforeReady: out[m].map(r => r.before.length), readyAvg: avg(out[m], 'ready'), homeAvg: avg(out[m], 'home'), longAvg: avg(out[m], 'long') });
    console.log(JSON.stringify({ look: LOOK, rate: RATE, off: line('off'), defer: line('defer'), user: line('user'),
        deferMenu: out.defer[0] && out.defer[0].st.menu, offMenu: out.off[0] && out.off[0].st.menu, problems }, null, 1));
    code = noServer && !out.defer.length ? 3 : problems.length ? 1 : 0;
} finally { await browser.close(); server.close(); }
process.exit(code);
