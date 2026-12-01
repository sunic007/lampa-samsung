// Проверка совместимости в настоящем браузере: Lampa (ядро с сервера byskaz, как на ТВ) + плагины Skaz + наши модули
// из src/. Что сверяем — то, на чём держатся наши функции: модули загрузились, раздел «Sunic Apps» и пункты меню на месте,
// экран источников Skaz (компонент lampacskaz) открывается, наша обёртка bsfix.js на нём стоит и все функции плагина,
// которые мы вызываем, есть. Плюс — нет ошибок из наших файлов.
// Постеры при мёртвом адресе картинок ядра (2.4.8): чистый браузер, все запросы постеров к адресу ядра (imagetmdb.cubnotrip.top
// и т. п.) обрываются — (а) за 8 с карточки главной показывают постеры с запасного адреса (src/bsfeatures.js IMG_ALT);
// (б) перезапуск с тем же localStorage — постеры за 3 с и ни одного запроса к мёртвому адресу (запасной запомнен, bs_img_alt).
// (в) первый запуск быстрый (2.4.9): все постеры (а) — не позже 2 с после появления карточек (одна проверка адреса ядра, а не
// 3 ошибки карточек и их 2-секундный повтор). Опоздание только по времени — в CI предупреждение (медленный раннер), локально — поломка.
// Запасные адреса отсюда не отвечают — предупреждение, не поломка.
//
//   npm i --no-save playwright@1.48.2 && npx playwright install chromium
//   node tests/browser-smoke.mjs [--report smoke-report.json]
//
// Выход: 0 — всё в порядке; 1 — что-то сломалось (список в отчёте); 3 — серверы Skaz/byskaz не ответили (не наша поломка).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src');
const REPORT = (() => { const i = process.argv.indexOf('--report'); return i > 0 ? process.argv[i + 1] : ''; })();
const OURS = /\/(bs\w*|playerguard|skazauto|loader|update|polyfills)\.js/;
// функции плагина онлайн-источников Skaz, которые вызывают bsfix.js, bsprobe.js, bssources.js, bsrch.js
const SKAZ_API = ['setDefaultQuality', 'find', 'getFileUrl', 'nextSource', 'switchSource', 'getChoice', 'saveChoice', 'requestParams',
    'seasonMemory', 'seasonIndexByMemory', 'uiSwitch', 'uiDraw', 'uiSourceMenu', 'sourceState', 'sourceOrder', 'doesNotAnswer', 'destroy'];
const MODULES = ['BSUpdate', 'BSSkaz', 'BSGuard', 'BSFeatures', 'BSPlayer', 'BSRch', 'BSProbe', 'BSFix', 'BSSources', 'BSMenu',
    'BSContinue', 'BSStyle', 'BSWatch', 'BSHub', 'BSTelegram', 'BSVolume', 'BSReport'];
// запасные адреса постеров — из самого bsfeatures.js (IMG_ALT), чтобы проверка не расходилась с кодом
const IMG_ALT_HOSTS = (() => {
    const m = /var IMG_ALT = \[([\s\S]*?)\],/.exec(fs.readFileSync(path.join(ROOT, 'bsfeatures.js'), 'utf8'));
    return m ? [...m[1].matchAll(/h: '([^']+)'/g)].map(x => x[1]) : [];
})();
const POSTER_FIRST_MS = 8000, POSTER_WARM_MS = 3000, POSTER_COLD_MS = 2000;

const TYPES = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png',
    '.svg': 'image/svg+xml', '.woff': 'font/woff', '.woff2': 'font/woff2', '.lampa': 'application/json' };
const server = http.createServer((req, res) => {
    const p = path.normalize(path.join(ROOT, decodeURIComponent(req.url.split('?')[0])));
    if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' });
    fs.createReadStream(p).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/`;

const report = { time: new Date().toISOString(), ok: false, problems: [], warnings: [], lampa: '', skazScripts: {}, ourErrors: [], posters: {} };
const fail = t => report.problems.push(t);
const browser = await chromium.launch();

async function newPage() {
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'ru-RU' })).newPage();
    // модули — из src/, а не опубликованные с jsDelivr
    await page.addInitScript(() => { try { localStorage.setItem('bs_gh_update', 'false'); } catch (e) {} });
    page.on('pageerror', e => { const s = String(e.stack || e.message); if (OURS.test(s)) report.ourErrors.push(s.split('\n').slice(0, 3).join(' | ')); });
    page.on('console', m => { if (m.type() === 'error' && OURS.test((m.location() || {}).url || '')) report.ourErrors.push(m.text().slice(0, 300)); });
    return page;
}

// Видимые карточки главной: постер загружен (и с какого адреса) / не загрузился (битая картинка или адрес текстом) / ещё грузится
const posterState = page => page.evaluate(() => {
    const vis = [...document.querySelectorAll('.card')].filter(c => {
        const r = c.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
    });
    const o = { cards: vis.length, loaded: 0, failed: 0, pending: 0, hosts: {} };
    vis.forEach(c => {
        const img = c.querySelector('img.card__img') || c.querySelector('img');
        const src = img ? img.currentSrc || img.src || '' : '';
        const asText = /\/t\/p\//.test((c.querySelector('.card__view') || c).textContent || '');
        if (img && img.complete && img.naturalWidth > 0 && /\/t\/p\//.test(src)) {
            o.loaded++;
            const h = new URL(src).host;
            o.hosts[h] = (o.hosts[h] || 0) + 1;
        } else if (!img || asText || (img.complete && img.getAttribute('src'))) o.failed++;
        else o.pending++;
    });
    return o;
});

// Ждём карточки, потом до limit мс — пока все видимые постеры не загрузятся. Время (ms) — от появления карточек.
async function waitPosters(page, limit) {
    const up = await page.waitForFunction(() => document.querySelectorAll('.card').length > 0, null, { timeout: 60000 }).then(() => true, () => false);
    if (!up) return null;
    const t = Date.now();
    for (;;) {
        const st = await posterState(page);
        st.ms = Date.now() - t;
        if ((st.cards && st.loaded === st.cards) || st.ms >= limit) return st;
        await page.waitForTimeout(250);
    }
}

async function postersDeadMirror() {
    const P = report.posters;
    P.altHosts = IMG_ALT_HOSTS;
    if (!IMG_ALT_HOSTS.length) return fail('постеры: в src/bsfeatures.js не найден список IMG_ALT — проверка не знает запасных адресов');
    const page = await newPage(), ctx = page.context(), dead = {}, altOk = {};
    let deadHits = 0;
    // адрес картинок ядра — любой адрес постеров (/t/p/), которого нет среди наших запасных: все такие запросы обрываем
    await ctx.route(/\/t\/p\//, route => {
        const h = new URL(route.request().url()).host;
        if (IMG_ALT_HOSTS.includes(h)) return route.continue();
        dead[h] = (dead[h] || 0) + 1;
        deadHits++;
        return route.abort('connectionrefused');
    });
    page.on('response', r => { try { const h = new URL(r.url()).host; if (IMG_ALT_HOSTS.includes(h) && r.ok()) altOk[h] = (altOk[h] || 0) + 1; } catch (e) {} });
    const good = st => st.cards > 0 && st.loaded === st.cards && !P.deadHosts.some(h => st.hosts[h]);
    try {
        await page.goto(base + 'index.html');
        const cold = await waitPosters(page, POSTER_FIRST_MS);
        P.deadHosts = Object.keys(dead);
        if (!cold) return report.warnings.push('постеры: карточки главной не появились за минуту (сервер TMDB/CUB не ответил?) — сценарий не проверен');
        P.cold = cold;
        if (!P.deadHosts.length) return report.warnings.push('постеры: ядро не обращалось к своему адресу картинок (сразу ' +
            Object.keys(cold.hosts).join(', ') + '?) — сценарий мёртвого адреса не проверен');
        if (!Object.keys(altOk).length) return report.warnings.push('постеры: ни один запасной адрес (' + IMG_ALT_HOSTS.join(', ') +
            ') не ответил отсюда — сценарий не проверен');
        if (!good(cold)) fail('постеры при мёртвом адресе ядра (' + P.deadHosts.join(', ') + '): за ' + POSTER_FIRST_MS / 1000 + ' с загрузились ' +
            cold.loaded + ' из ' + cold.cards + ' карточек, не загрузились ' + cold.failed + ', ещё грузятся ' + cold.pending);
        else if (cold.ms > POSTER_COLD_MS) (process.env.CI ? (m) => report.warnings.push(m) : fail)('постеры при первом запуске (мёртвый адрес ядра ' +
            P.deadHosts.join(', ') + '): все ' + cold.cards + ' загрузились только за ' + cold.ms + ' мс после появления карточек, нужно не дольше ' + POSTER_COLD_MS + ' мс');
        P.remembered = await page.evaluate(() => localStorage.getItem('bs_img_alt'));

        // тот же браузер, тот же localStorage: рабочий запасной адрес должен быть известен с первой карточки
        deadHits = 0;
        await page.reload();
        const warm = await waitPosters(page, POSTER_WARM_MS);
        if (!warm) return report.warnings.push('постеры: после перезапуска карточки главной не появились за минуту — перезапуск не проверен');
        warm.deadRequests = deadHits;
        P.warm = warm;
        if (deadHits) fail('постеры после перезапуска: ' + deadHits + ' запросов к мёртвому адресу ' + P.deadHosts.join(', ') +
            ' — рабочий запасной адрес не запомнился (bs_img_alt = ' + P.remembered + ')');
        // «ещё грузятся» на медленном раннере — предупреждение; битые картинки и запросы к мёртвому адресу — поломка
        if (!good(warm)) (warm.failed ? fail : (m) => report.warnings.push(m))('постеры после перезапуска: за ' + POSTER_WARM_MS / 1000 + ' с загрузились ' + warm.loaded + ' из ' + warm.cards +
            ' карточек, не загрузились ' + warm.failed + ', ещё грузятся ' + warm.pending);
    } finally {
        await ctx.close();
    }
}

// «Стиль главной» (bsstyle.js): холодный старт с каждым стилем — афиша и наши ряды на месте, класс на странице; пульт
// (стрелки, как на ТВ): вверх с первого ряда — на панель. Поверх — «тема» стороннего плагина, которая увеличивает карточку
// в фокусе (так на ТВ владельца, 2.4.12). Проверяем то, что видел владелец:
//  (1) между афишей и рядом в фокусе нет пустой полосы (не больше 3em) и над рядом не торчат карточки соседнего ряда;
//  (2) Кинозал и Витрина: в афише — карточка в фокусе (наши ряды и ряды Lampa); Кинозал: вверх с карточки на кнопки —
//      афиша остаётся на ней («Смотреть» — для неё, а не для «Рекомендуем»);
//  (3) увеличенная карточка в фокусе (с рамкой) не наезжает на название своего ряда.
// По умолчанию («Как в Lampa») класса и афиши нет — это проверяет основной запуск.
const PLUGIN_SCALE = '.card.focus{-webkit-transform:scale(1.2)!important;transform:scale(1.2)!important}';
async function homeStyle(style) {
    const page = await newPage(), ctx = page.context(), name = 'стиль главной «' + style + '»';
    const look = () => page.evaluate(() => {
        const act = document.querySelector('.activity--active'), q = s => act && act.querySelector(s);
        const foc = q('.selector.focus'), hero = q('.bs-hero'), inf = q('.bs-hero__info'), sc = q('.scroll');
        const o = { ctrl: (Lampa.Controller.enabled() || {}).name, hero: ((q('.bs-hero__title') || {}).textContent || '').trim(), focused: '', row: '' };
        if (!foc) return o;
        const t = foc.querySelector('.card__title, .card__promo-title');
        o.focused = (t ? t.textContent : foc.textContent).trim();
        const line = foc.closest('.items-line');
        if (!line || !hero || !inf || !sc) return o;
        const em = parseFloat(getComputedStyle(hero).fontSize), head = line.querySelector('.items-line__head') || line, ti = line.querySelector('.items-line__title');
        const v = foc.querySelector('.card__view') || foc, vb = v.getBoundingClientRect(), sr = sc.getBoundingClientRect();
        const ring = Math.max(0, -parseFloat(getComputedStyle(v, '::after').top) || 0) * (vb.height / (v.offsetHeight || vb.height));
        o.row = ti ? ti.textContent.trim() : '';
        o.gapEm = +((head.getBoundingClientRect().top - inf.getBoundingClientRect().bottom) / em).toFixed(1);
        o.overPx = ti ? Math.round(ti.getBoundingClientRect().bottom - (vb.top - ring)) : -1;
        o.peek = 0;
        act.querySelectorAll('.items-line').forEach(r => { if (r !== line) r.querySelectorAll('.card').forEach(c => { const b = c.getBoundingClientRect();
            if (b.height && b.bottom > sr.top + 1 && b.top < line.getBoundingClientRect().top) o.peek = Math.max(o.peek, Math.round(b.bottom - sr.top)); }); });
        return o;
    });
    const key = async k => { await page.keyboard.press(k); await page.waitForTimeout(1000); return look(); };
    try {
        await page.addInitScript(st => { try { if (!sessionStorage.getItem('bs_style_init')) { sessionStorage.setItem('bs_style_init', '1'); localStorage.setItem('bs_home_style', st); } } catch (e) {} }, style);
        await page.addInitScript(css => { document.addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = css; document.head.appendChild(e); }); }, PLUGIN_SCALE);
        await page.goto(base + 'index.html');
        const up = await page.waitForFunction(() => document.querySelectorAll('.activity--active .card').length > 3, null, { timeout: 90000 }).then(() => true, () => false);
        if (!up) return report.warnings.push(name + ': карточки главной не появились за 90 с (TMDB/CUB не ответил?) — не проверено');
        await page.waitForTimeout(4000);
        const st = await page.evaluate(st => {
            const a = Lampa.Activity.active(), c = a && a.activity && a.activity.component;
            if (c && c.items && c.items[0]) c.items[0].toggle();
            return { body: document.body.className.split(/\s+/).indexOf('bs-style-' + st) >= 0, home: !!document.querySelector('.activity--active .bs-home--' + st + ' .bs-hero'),
                rows: [...document.querySelectorAll('.activity--active .items-line__title')].map(e => e.textContent.trim()).slice(0, 3) };
        }, style);
        report['homeStyle_' + style] = st;
        if (!st.body || !st.home) return fail(name + ': нет класса или афиши (' + JSON.stringify(st) + ')');
        if (st.rows[0] !== 'Рекомендуем вам') report.warnings.push(name + ': первый ряд «' + st.rows[0] + '», а не «Рекомендуем вам» (TMDB не ответил?)');
        const steps = [['ArrowRight', 'наш ряд'], ['ArrowDown', 'второй ряд'], ['ArrowDown', 'ряд Lampa'], ['ArrowRight', 'ряд Lampa']];
        const seen = [];
        for (const [k, where] of steps) {
            const o = await key(k);
            seen.push(o);
            if (!o.row) continue;
            if (!o.hero) fail(name + ': афиша пустая (' + where + ')');
            if (style !== 'podborki' && o.hero !== o.focused) fail(name + ': в афише «' + o.hero + '», а в фокусе «' + o.focused + '» (' + o.row + ')');
            if (o.gapEm > 3) fail(name + ': пустая полоса ' + o.gapEm + 'em между афишей и рядом «' + o.row + '» в фокусе');
            if (o.peek > 0) fail(name + ': над рядом «' + o.row + '» видна полоска карточек соседнего ряда (' + o.peek + ' px)');
            if (o.overPx > 0) fail(name + ': увеличенная карточка в фокусе наезжает на название ряда «' + o.row + '» (' + o.overPx + ' px)');
        }
        let o = seen[seen.length - 1];
        for (let i = 0; i < 6 && o.ctrl !== 'bs_home_panel'; i++) o = await key('ArrowUp');
        report['homeStyle_' + style].steps = seen.concat([o]);
        if (o.ctrl !== 'bs_home_panel') fail(name + ': вверх с первого ряда не попадает на панель (' + o.ctrl + ')');
        else if (style === 'kinozal' && o.hero !== seen[0].focused) fail(name + ': вверх на кнопки — в афише «' + o.hero + '», а выбрана карточка «' + seen[0].focused + '»');
    } finally {
        await ctx.close();
    }
}

try {
    const page = await newPage();
    // отпечатки сторонних скриптов (Skaz, byskaz): изменились — видно в отчёте
    page.on('response', async r => {
        const u = r.url();
        if (!/\.js(\?|$)/.test(u) || u.startsWith(base) || !/skaz|byskaz/.test(u)) return;
        try { const b = await r.body(); report.skazScripts[u.split('?')[0]] = crypto.createHash('sha256').update(b).digest('hex').slice(0, 16); } catch (e) {}
    });

    await page.goto(base + 'index.html');
    const ready = await page.waitForFunction(() => !!(window.Lampa && Lampa.Activity && Lampa.Activity.active && document.querySelector('.menu .menu__item')),
        null, { timeout: 120000 }).then(() => true, () => false);
    if (!ready) {
        const net = await page.evaluate(() => !!window.Lampa);
        report.unreachable = !net;
        fail(net ? 'Lampa загрузилась, но меню так и не появилось за 2 минуты' : 'Lampa не загрузилась (сервер byskaz не ответил?)');
        throw new Error('not ready');
    }
    await page.waitForTimeout(8000);   // плагины Skaz догружаются после меню
    const st = await page.evaluate(MODS => {
        const r = { lampa: '', missingModules: [], settings: {}, menu: {} };
        try { r.lampa = String(Lampa.Manifest.app_version || ''); } catch (e) {}
        MODS.forEach(n => { if (typeof window[n] !== 'object' || !window[n]) r.missingModules.push(n); });
        try {
            const all = Lampa.SettingsApi.allParams() || {}, names = {};
            Object.keys(all).forEach(c => (all[c] || []).forEach(p => { if (p && p.param) names[p.param.name] = c; }));
            r.settings = { check_now: !!names.bs_check_now, menu_kids: !!names.bs_menu_kids, tg: !!names.bs_tg_on, guard: !!names.bs_guard };
            r.section = !!(Lampa.SettingsApi.getComponent && Lampa.SettingsApi.getComponent('bs_apps'));
        } catch (e) { r.settingsErr = e.message; }
        r.menu = { turk: !!document.querySelector('.menu [data-action="bs_turk"]'), want: !!document.querySelector('.menu [data-action="bs_want"]') };
        try { r.skaz = !!Lampa.Component.get('lampacskaz'); } catch (e) { r.skaz = false; }
        r.kidsSource = !!(Lampa.Api && Lampa.Api.sources && Lampa.Api.sources.bskids);
        return r;
    }, MODULES);
    report.lampa = st.lampa;
    if (st.missingModules.length) fail('не загрузились модули: ' + st.missingModules.join(', '));
    if (!st.section) fail('нет раздела настроек «Sunic Apps» (bs_apps)');
    Object.keys(st.settings).forEach(k => { if (!st.settings[k]) fail('нет пункта настроек: ' + k); });
    if (st.settingsErr) fail('настройки: ' + st.settingsErr);
    if (!st.menu.turk) fail('нет пункта меню «Турецкие сериалы»');
    if (!st.kidsSource) fail('не зарегистрирован источник «Мультиков» (bskids)');

    if (!st.skaz) {
        const anySkaz = Object.keys(report.skazScripts).some(u => /skaz\.tv/.test(u));
        if (anySkaz) fail('плагин Skaz загрузился, но компонента lampacskaz нет — Skaz переименовал экран источников?');
        else { report.warnings.push('плагины Skaz не загрузились (сервер skaz.tv не ответил) — экран источников не проверен'); report.unreachable = true; }
    } else {
        const sk = await page.evaluate(async API => {
            const movie = { id: 1399, title: 'Игра престолов', name: 'Игра престолов', original_title: 'Game of Thrones', original_name: 'Game of Thrones',
                first_air_date: '2011-04-17', number_of_seasons: 8, source: 'tmdb', imdb_id: 'tt0944947' };
            Lampa.Activity.push({ url: '', title: 'Онлайн', component: 'lampacskaz', search: movie.name, search_one: movie.name,
                search_two: movie.original_name, movie: movie, page: 1 });
            await new Promise(r => setTimeout(r, 8000));
            const a = Lampa.Activity.active(), c = a && a.activity && a.activity.component;
            return { comp: a && a.component, patched: !!(c && c.__bsFix), missing: API.filter(m => !c || typeof c[m] !== 'function') };
        }, SKAZ_API);
        if (sk.comp !== 'lampacskaz') fail('экран источников Skaz не открылся (на экране: ' + sk.comp + ')');
        if (!sk.patched) fail('наша обёртка bsfix.js не встала на экран источников Skaz');
        if (sk.missing.length) fail('в плагине Skaz нет функций, которыми пользуется наш код: ' + sk.missing.join(', '));
    }
    for (const st of ['kinozal', 'podborki', 'vitrina']) { try { await homeStyle(st); } catch (e) { fail('стиль главной «' + st + '»: проверка упала: ' + e.message); } }
    try { await postersDeadMirror(); } catch (e) { fail('постеры: проверка упала: ' + e.message); }
    if (report.ourErrors.length) fail('ошибки из наших файлов: ' + report.ourErrors.length);
} catch (e) {
    if (!report.problems.length) fail('проверка упала: ' + e.message);
} finally {
    await browser.close();
    server.close();
}
report.ok = !report.problems.length;
const out = JSON.stringify(report, null, 1);
console.log(out);
if (REPORT) fs.writeFileSync(REPORT, out);
process.exit(report.ok ? 0 : report.unreachable ? 3 : 1);
