// Свои паузы поиска «Смотреть» (src/bssources.js veilStep, holdOn) — на настоящей разметке и настоящем jQuery.
// Юнит-тесты (tests/run.cjs, «паузы: …») идут на поддельных часах и поддельных узлах; здесь — Chromium, jQuery из
// пакета, таймеры браузера и процессор ×6 (слабый ТВ). Плагин-источник поддельный: карточка с кнопками, экран со
// списком, меню «Источник» через Lampa.Select, смена балансера как у Online Mod (тот же экран, список чистится сразу)
// и как у Lampac (Lampa.Activity.replace — новый экран).
//
//   node tests/src-wait.mjs                — выход 0: всё так; 1: нет
//   BS_SRC_FILE=<старый bssources.js> node tests/src-wait.mjs --measure   — только замер (для «до/после»), без проверок
// Что проверяем:
//   film     — список с вариантами показан: жмём, когда простоит 0,25 с (было: 3 опроса по 0,4 с);
//   bad      — в плагине выбран нерабочий балансер: меняем и жмём пункт НОВОГО списка, не досиживая 1,2 с;
//   stale    — плагин после смены балансера ещё 0,9 с держит прежний список: его пункт не жмём;
//   twostep  — Lampac, сериал: сначала строка «вы смотрели», серии через 0,7 с: балансер не меняем.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const HERE = path.dirname(fileURLToPath(import.meta.url)), SRC = path.join(HERE, '..', 'src');
const FILE = process.env.BS_SRC_FILE || path.join(SRC, 'bssources.js'), MEASURE = process.argv.includes('--measure');
const CPU = +(process.env.BS_CPU || 6);

const PAGE = `<!doctype html><meta charset="utf-8"><body><div id="app"></div>
<script src="/jquery.js"></script>
<script>
window.__t = { clicks: [], bals: [], noty: [], t0: 0 };
var stack = [], S = { player: false, cfg: {} };
function topA() { return stack[stack.length - 1]; }
function show() { $('#app').children().detach(); if (topA()) $('#app').append(topA().el); }
function card() {
    var el = $('<div class="full"><div class="buttons--container"></div></div>');
    [['view--online view--online_mod', 'Online Mod', 'online_mod'], ['view--online smotret24--button', 'Showy', 'smotret24']].forEach(function (b) {
        var x = $('<div class="full-start__button selector ' + b[0] + '" data-subtitle="' + b[1] + '"><span>Онлайн</span></div>');
        x.on('hover:enter', function () { push(b[2]); });
        el.find('.buttons--container').append(x);
    });
    return { component: 'full', el: el };
}
/* Экран источника: cfg = {cls, full, bal, bals: {имя: [пункты]}, delay: мс до списка, replace: смена балансера новым
 * экраном, keep: мс, сколько после смены держать прежний список, watched: мс между строкой «вы смотрели» и пунктами} */
function source(comp) {
    var cfg = S.cfg[comp], el = $('<div class="src"><div class="filter--sort selector"></div><div class="list"></div></div>'), dead = false;
    var draw = function () {
        if (dead) return;
        var body = el.find('.list').empty(), items = cfg.bals[cfg.bal] || [];
        var fill = function () { if (dead) return; items.forEach(function (t) {
            var it = $('<div class="' + cfg.cls + ' ' + (cfg.full || '') + ' selector"></div>').text(t).attr('data-bal', cfg.bal);
            it.on('hover:enter', function () { window.__t.clicks.push({ t: Math.round(performance.now() - window.__t.t0), bal: $(this).attr('data-bal'), text: $(this).text(), live: document.documentElement.contains(this) }); });
            body.append(it);
        }); };
        if (cfg.watched && items.length) { body.append('<div class="' + cfg.cls + ' online-prestige-watched selector"></div>'); setTimeout(fill, cfg.watched); }
        else fill();
    };
    el.find('.filter--sort').on('hover:enter', function () {
        Lampa.Select.show({ title: 'Источник', items: Object.keys(cfg.bals).map(function (n) { return { title: n.toUpperCase(), source: n, selected: n === cfg.bal }; }), onSelect: function (a) {
            window.__t.bals.push({ t: Math.round(performance.now() - window.__t.t0), bal: a.source });
            cfg.bal = a.source;
            if (cfg.replace) { dead = true; stack.pop(); el.remove(); push(comp); return; }
            if (cfg.keep) { setTimeout(draw, cfg.keep); return; }       // прежний список остаётся на экране
            el.find('.list').empty(); setTimeout(draw, cfg.delay);
        } });
    });
    setTimeout(draw, cfg.delay);
    return { component: comp, el: el };
}
function push(comp) { stack.push(comp === 'full' ? card() : source(comp)); show(); }
window.Lampa = {
    Storage: { get: function (k, d) { return d === undefined ? '' : d; }, set: function () {}, field: function () { return ''; } },
    Utils: { putScriptAsync: function () {} }, Noty: { show: function (x) { window.__t.noty.push(String(x)); } },
    Listener: { follow: function () {} }, Plugins: { get: function () { return []; } }, Controller: { toggle: function () {} },
    Select: { show: function () {}, close: function () {} },
    Player: { opened: function () { return S.player; }, close: function () { S.player = false; }, listener: { follow: function () {} } },
    PlayerVideo: { listener: { follow: function () {} }, video: function () { return {}; } },
    Activity: { active: function () { var a = topA(); return { component: a.component, movie: { id: 5 }, card: { id: 5 }, activity: { render: function () { return a.el; } } }; },
        backward: function () { stack.pop(); show(); } }
};
window.BSFix = { stopLoading: function () {}, listed: function () { return null; } };
window.__go = function (cfg, card, store) {
    localStorage.clear();
    Object.keys(store || {}).forEach(function (k) { localStorage.setItem(k, store[k]); });
    S.cfg = cfg; S.player = false; stack = []; push('full');
    window.BSStream = card.ep ? { wantsEpisode: function () { return true; }, playFailed: function () {}, episodeDrop: function () {}, _state: { ep: { id: 5, s: card.ep[0], e: card.ep[1] } } } : undefined;
    window.__t = { clicks: [], bals: [], noty: [], t0: performance.now() };
    return BSSources.playOn(topA().el, card.card, '');
};
</script>
<script src="/bssources.js"></script>`;

const server = http.createServer((req, res) => {
    const u = req.url.split('?')[0];
    if (u === '/') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return res.end(PAGE); }
    if (u === '/jquery.js') { res.writeHead(200, { 'Content-Type': 'application/javascript' }); return res.end(fs.readFileSync(path.join(SRC, 'vender/jquery/jquery.js'))); }
    if (u === '/bssources.js') { res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' }); return res.end(fs.readFileSync(FILE)); }
    res.writeHead(404); res.end();
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = 'http://127.0.0.1:' + server.address().port + '/';
const browser = await chromium.launch();
const problems = [], report = { file: path.relative(path.join(HERE, '..'), FILE), cpu: CPU, runs: {} };
const film = { card: { id: 5, title: 'Фильм', runtime: 0 } }, show = { card: { id: 5, name: 'Сериал', original_name: 'S', first_air_date: '2020-01-01' }, ep: [1, 2] };
const OM = { bs_src_z01: 'false', bs_src_showy: 'false', bs_src_lordfilm: 'false', bs_src_lampac_akter: 'false', account_email: '' };
const SH = { bs_src_z01: 'false', bs_src_online_mod: 'false', bs_src_lordfilm: 'false', bs_src_lampac_akter: 'false', bs_src_showy: 'true', account_email: '' };
const prestige = o => Object.assign({ cls: 'online-prestige', full: 'online-prestige--full', delay: 300 }, o);
const CASES = {
    film: [{ online_mod: { cls: 'online', bal: 'collaps', bals: { collaps: ['Фильм 1080p', 'Фильм 720p'] }, delay: 300 } }, film, OM],
    bad: [{ smotret24: prestige({ bal: 'cdnvideohub', bals: { cdnvideohub: ['x'], fxapi: ['f'] }, replace: true }) }, film, SH],
    badSame: [{ smotret24: prestige({ bal: 'cdnvideohub', bals: { cdnvideohub: ['x'], fxapi: ['f'] } }) }, film, SH],
    stale: [{ smotret24: prestige({ bal: 'cdnvideohub', bals: { cdnvideohub: ['x'], fxapi: ['f'] }, keep: 900 }) }, film, SH],
    twostep: [{ smotret24: prestige({ bal: 'fxapi', bals: { fxapi: ['Серия 1', 'Серия 2'], hdvb: ['Серия 1', 'Серия 2'] }, watched: 700 }) }, show, SH]
};
for (const name of Object.keys(CASES)) {
    const page = await browser.newPage();
    const errs = [];
    page.on('pageerror', e => errs.push(String(e && e.message)));
    await page.goto(base);
    const cdp = await page.context().newCDPSession(page);
    if (CPU > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU });
    const [cfg, card, store] = CASES[name];
    const started = await page.evaluate(([c, k, s]) => window.__go(c, k, s), [cfg, card, store]);
    await page.waitForFunction(() => window.__t.clicks.length > 0, null, { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(600);                                   // второго нажатия быть не должно
    const r = await page.evaluate(() => window.__t);
    report.runs[name] = { started, click: r.clicks.map(c => c.t + ' мс: ' + c.bal + ' / ' + c.text + (c.live ? '' : ' (узел не в документе!)')), bal: r.bals.map(b => b.t + ' мс: ' + b.bal), errors: errs };
    const c0 = r.clicks[0], say = t => problems.push(name + ': ' + t);
    if (errs.length) say('ошибки страницы: ' + errs.join('; '));
    if (!MEASURE) {
        if (!c0) say('ничего не нажато');
        else if (!c0.live) say('нажат узел, которого уже нет в документе');
        if (name === 'film' && c0 && !(c0.text === 'Фильм 1080p' && c0.t >= 300 + 250 && c0.t < 300 + 1000)) say('первый вариант ждали через 0,25–0,7 с после списка (список — на 300 мс), нажат на ' + c0.t + ' мс');
        if ((name === 'bad' || name === 'badSame' || name === 'stale') && c0 && c0.bal !== 'fxapi') say('нажат пункт прежнего балансера ' + c0.bal);
        if ((name === 'bad' || name === 'badSame') && c0 && r.bals[0] && !(c0.t - r.bals[0].t < 1200)) say('после смены балансера досидели весь срок: ' + (c0.t - r.bals[0].t) + ' мс');
        if (name === 'stale' && c0 && r.bals[0] && !(c0.t - r.bals[0].t >= 1200)) say('прежний список на экране, а нажали раньше срока: ' + (c0.t - r.bals[0].t) + ' мс');
        if (name === 'twostep' && (r.bals.length || !c0 || c0.text !== 'Серия 2')) say('список в два шага: балансер сменён (' + r.bals.map(b => b.bal).join() + ') или нажата не та серия');
        if (r.clicks.length > 1) say('нажато больше одного раза: ' + r.clicks.length);
    }
    await page.close();
}
await browser.close(); server.close();
report.ok = !problems.length; report.problems = problems;
console.log(JSON.stringify(report, null, 1));
process.exit(report.ok ? 0 : 1);
