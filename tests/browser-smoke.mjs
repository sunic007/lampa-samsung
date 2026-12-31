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
// «Стрим» (bsstream.js) — 1280×720 и 1920×1080: афиша, ряды под ней без пустой полосы и наездов, топ 10, полоса, карточка фильма;
// и замечания тестировщика 2026-12-02 (streamQa: Назад из настроек, сезоны, поиск пультом, кадр и контраст карточки, заглушки);
// и лёгкая карточка 2.4.19 (streamLight: всё «подробно» — в окне ⓘ «Подробнее», на карточке его нет);
// прочие экраны в новом виде (streamScreens, 2.4.19: источники, торренты, закладки, история, актёр, релизы, окна — Назад и пульт)
// (node tests/browser-smoke.mjs --stream-only [--shots <папка>] — только он). Поиск → фильм → Назад и пульт на заглушке ядра
// (streamSearchBack): --search-back-only; прочие экраны — --screens-only.
// Поиск «Стрима» с вкладками «Везде · Фильмы · Сериалы · Турецкие» и всеми источниками (streamSearchTabs): --search-tabs-only.
// «Хронология» (bschrono.js) — «Как в Lampa» и «Стрим», 1280×720 и 1920×1080: кнопка на карточке, экран, пульт, Назад
// (node tests/browser-smoke.mjs --chrono-only [--shots <папка>] — только она).
// «Турецкие сериалы» (bsturk.js) — оба вида, оба размера, TMDB подменён: экран раздела, ряды, годы, сетка, фильтры, поиск,
// Назад; бюджет слабого ТВ (DOM, картинки, запросы, время на нажатие при процессоре ×6, куча)
// (node tests/browser-smoke.mjs --turk-only [--shots <папка>] — только он).
//
//   npm i --no-save playwright@1.48.2 && npx playwright install chromium
//   node tests/browser-smoke.mjs [--report smoke-report.json]
//   node tests/browser-smoke.mjs --sections homeStyle,streamStyle     — только названные разделы полного прогона
//   BS_CORE=bundled [BS_SRC=<другой src>] node tests/browser-smoke.mjs …  — Lampa из пакета, а не с сервера: сверка двух ядер
//     (новое ядро сломало проверку или она падала и на прежнем — тогда виновато не ядро)
//
// Выход: 0 — всё в порядке; 1 — что-то сломалось (список в отчёте); 3 — серверы Skaz/byskaz не ответили (не наша поломка).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';

// BS_SRC — другая папка src (замер «до» на копии прежних файлов)
const ROOT = process.env.BS_SRC ? path.resolve(process.env.BS_SRC) : path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src');
const REPORT = (() => { const i = process.argv.indexOf('--report'); return i > 0 ? process.argv[i + 1] : ''; })();
const OURS = /\/(bs\w*|playerguard|skazauto|loader|update|polyfills)\.js/;
// функции плагина онлайн-источников Skaz, которые вызывают bsfix.js, bsprobe.js, bssources.js, bsrch.js
const SKAZ_API = ['setDefaultQuality', 'find', 'getFileUrl', 'nextSource', 'switchSource', 'getChoice', 'saveChoice', 'requestParams',
    'seasonMemory', 'seasonIndexByMemory', 'uiSwitch', 'uiDraw', 'uiSourceMenu', 'sourceState', 'sourceOrder', 'doesNotAnswer', 'destroy'];
const MODULES = ['BSUpdate', 'BSSkaz', 'BSGuard', 'BSFeatures', 'BSPlayer', 'BSRch', 'BSProbe', 'BSFix', 'BSSources', 'BSMenu',
    'BSContinue', 'BSStream', 'BSStyle', 'BSChrono', 'BSTurk', 'BSTurkRu', 'BSWatch', 'BSHub', 'BSTelegram', 'BSVolume', 'BSReport'];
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
// BS_CORE=bundled — Lampa из пакета (src/app.js), а не с сервера byskaz: assembly.json отвечает сборкой пакета, и loader.js
// запускает свою копию. Так одни и те же проверки идут на двух ядрах (сервер уже отдаёт новое, на части ТВ ещё прежнее):
//   BS_CORE=bundled node tests/browser-smoke.mjs …            — ядро этой ветки;
//   BS_CORE=bundled BS_SRC=<src прежнего выпуска> node …      — прежнее ядро с прежними модулями.
const CORE_BUNDLED = process.env.BS_CORE === 'bundled';
if (CORE_BUNDLED) {
    const L = fs.readFileSync(path.join(ROOT, 'loader.js'), 'utf8');
    const ver = (/BS_BUNDLED_VERSION = '([^']+)'/.exec(L) || [])[1], hash = (/BS_BUNDLED_HASH = '([^']+)'/.exec(L) || [])[1];
    if (!ver || !hash) { console.error('BS_CORE=bundled: в loader.js не найдены BS_BUNDLED_VERSION / BS_BUNDLED_HASH'); process.exit(2); }
    const body = JSON.stringify({ app_version: ver, css_version: ver, app_digital: +ver.replace(/\D/g, ''), css_digital: +ver.replace(/\D/g, ''), time: Date.now(), hash });
    const make = browser.newContext.bind(browser);
    browser.newContext = async o => {
        const c = await make(o);
        await c.route(/\/lampa-main\/assembly\.json/, r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body }));
        return c;
    };
    process.stderr.write('[smoke] BS_CORE=bundled: Lampa ' + ver + ' из пакета (' + hash + ')\n');
}
// BS_UA=tv — прогон как на телевизоре Samsung (Tizen в userAgent): в обычном Chromium с мышью 1920/1280 включается
// режим компьютера (desktopHome), и проверки пульта меряют уже его.
if (process.env.BS_UA === 'tv') {
    const makeUa = browser.newContext.bind(browser);
    browser.newContext = o => makeUa(Object.assign({ userAgent: 'Mozilla/5.0 (SMART-TV; Linux; Tizen 6.5) AppleWebKit/537.36 (KHTML, like Gecko) 85.0.4183.93/6.5 TV Safari/537.36' }, o || {}));
    process.stderr.write('[smoke] BS_UA=tv: userAgent телевизора Tizen 6.5\n');
}
// BS_LIGHT=1 — с настройкой ядра «Облегчённая версия» (Интерфейс, Storage light_version): замер «Стрима» для слабого ТВ
// с ней и без неё (node tests/browser-smoke.mjs --budget-only при BS_LIGHT=1 и без)
if (process.env.BS_LIGHT === '1') {
    const makeLight = browser.newContext.bind(browser);
    browser.newContext = async o => { const c = await makeLight(o); await c.addInitScript(() => { try { localStorage.setItem('light_version', 'true'); } catch (e) {} }); return c; };
    process.stderr.write('[smoke] BS_LIGHT=1: «Облегчённая версия» включена\n');
}

async function newPage(vw, vh) {
    const page = await (await browser.newContext({ viewport: { width: vw || 1280, height: vh || 720 }, locale: 'ru-RU' })).newPage();
    // модули — из src/, а не опубликованные с jsDelivr
    await page.addInitScript(() => { try { localStorage.setItem('bs_gh_update', 'false'); localStorage.setItem('bs_look_asked', '1'); } catch (e) {} });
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
// (стрелки, как на ТВ). Поверх — «тема» стороннего плагина, которая увеличивает карточку в фокусе (так на ТВ владельца,
// 2.4.12). Экран 1920×1080 и 1280×720. Проверяем то, что видел владелец и независимая проверка 2026-12-02:
//  (1) между афишей и рядом в фокусе нет пустой полосы (не больше 3em) и над рядом не видно ни карточек, ни названий и
//      годов соседнего ряда;
//  (2) Кинозал и Витрина: в афише — карточка в фокусе; Кинозал: вверх с карточки на кнопки — афиша остаётся на ней;
//  (3) увеличенная карточка в фокусе (с рамкой) не наезжает ни на название своего ряда, ни на название следующего;
//  (4) ряд постеров в фокусе — карточка с названием и годом целиком на экране (снизу не обрезана);
//  (5) последняя карточка ряда в фокусе не обрезана правым краем;
//  (6) Кинозал: «Подробнее» для карточки из ряда открывает её (2.4.12: не открывал ничего), Назад — снова на «Подробнее»;
//      Подборки и Витрина: раздел «Фильмы» → Назад — снова на разделе; вниз из шапки — на панель;
//  (7) на 1920 текст панели не мельче 20 px; точки афиши — вне 5% зоны у правого края.
// По умолчанию («Как в Lampa») класса и афиши нет — это проверяет основной запуск.
const PLUGIN_SCALE = '.card.focus{-webkit-transform:scale(1.2)!important;transform:scale(1.2)!important}';
async function homeStyle(style, vw, vh) {
    const page = await newPage(vw, vh), ctx = page.context(), name = 'стиль главной «' + style + '» ' + vw + '×' + vh;
    const look = () => page.evaluate(() => {
        const act = document.querySelector('.activity--active'), q = s => act && act.querySelector(s);
        const foc = document.querySelector('.selector.focus'), hero = q('.bs-hero'), inf = q('.bs-hero__info'), sc = q('.scroll'), panel = q('.bs-home__panel');
        const o = { ctrl: (Lampa.Controller.enabled() || {}).name, comp: (Lampa.Activity.active() || {}).component,
            hero: ((q('.bs-hero__title') || {}).textContent || '').trim(), focused: '', row: '' };
        if (!foc) return o;
        const t = foc.querySelector('.card__title, .card__promo-title');
        o.focused = (t ? t.textContent : foc.textContent).trim();
        o.wide = foc.classList.contains('card--wide');
        const line = foc.closest('.items-line');
        if (!line || !hero || !inf || !sc) return o;
        const em = parseFloat(getComputedStyle(hero).fontSize), head = line.querySelector('.items-line__head') || line, ti = line.querySelector('.items-line__title');
        const v = foc.querySelector('.card__view') || foc, vb = v.getBoundingClientRect(), sr = sc.getBoundingClientRect(), fr = foc.getBoundingClientRect();
        const ring = Math.max(0, -parseFloat(getComputedStyle(v, '::after').top) || 0) * (vb.height / (v.offsetHeight || vb.height));
        o.row = ti ? ti.textContent.trim() : '';
        if (o.wide) {
            const neighbors = [foc.previousElementSibling, foc.nextElementSibling].filter(e => e && e.matches('.card'));
            o.neighborOverlap = Math.max(0, ...neighbors.map(e => {
                const b = e.querySelector('.card__view').getBoundingClientRect();
                if (b.top >= vb.bottom + ring || b.bottom <= vb.top - ring) return 0;
                return Math.min(b.right, vb.right + ring) - Math.max(b.left, vb.left - ring);
            }));
        }
        o.gapEm = +((head.getBoundingClientRect().top - inf.getBoundingClientRect().bottom) / em).toFixed(1);
        o.overPx = ti ? Math.round(ti.getBoundingClientRect().bottom - (vb.top - ring)) : -1;
        // низ карточки: рамка и текст под постером (название, год) — с увеличением темой
        let bottom = vb.bottom + ring;
        foc.querySelectorAll('.card__title, .card__age, .card__promo-title').forEach(e => { const r = e.getBoundingClientRect(); if (r.height && e.textContent.trim()) bottom = Math.max(bottom, r.bottom); });
        o.bottomOut = Math.round(bottom - innerHeight);
        o.rightOut = Math.round(Math.max(vb.right + ring, fr.right) - innerWidth);
        const lines = [...act.querySelectorAll('.items-line')], next = lines[lines.indexOf(line) + 1], nt = next && next.querySelector('.items-line__title');
        const ntr = nt && nt.getBoundingClientRect();
        o.overNext = ntr && ntr.height && ntr.top < innerHeight ? Math.round(bottom - ntr.top) : -1;
        o.peek = 0;
        const lt = line.getBoundingClientRect().top;
        lines.forEach(r => { if (r !== line) r.querySelectorAll('.card, .card__title, .card__age, .card__promo-title, .items-line__title').forEach(c => { const b = c.getBoundingClientRect();
            if (b.height && b.bottom > sr.top + 1 && b.top < lt - 1 && getComputedStyle(c).visibility !== 'hidden' && (c.classList.contains('card') || c.textContent.trim())) o.peek = Math.max(o.peek, Math.round(b.bottom - sr.top)); }); });
        return o;
    });
    const key = async (k, ms) => { await page.keyboard.press(k); await page.waitForTimeout(ms || 1000); return look(); };
    const check = (o, where) => {
        if (!o.row) return;
        if (!o.hero) fail(name + ': афиша пустая (' + where + ')');
        if (style !== 'podborki' && o.hero !== o.focused) fail(name + ': в афише «' + o.hero + '», а в фокусе «' + o.focused + '» (' + o.row + ')');
        if (o.gapEm > 3) fail(name + ': пустая полоса ' + o.gapEm + 'em между афишей и рядом «' + o.row + '» в фокусе');
        if (o.peek > 0) fail(name + ': над рядом «' + o.row + '» видна полоска соседнего ряда — карточки, названия или годы (' + o.peek + ' px)');
        if (o.overPx > 0) fail(name + ': увеличенная карточка в фокусе наезжает на название ряда «' + o.row + '» (' + o.overPx + ' px)');
        if (o.overNext > 0) fail(name + ': увеличенная карточка в фокусе закрывает название следующего ряда под «' + o.row + '» (' + o.overNext + ' px)');
        if (o.bottomOut > 0) fail(name + ': карточка в фокусе в ряду «' + o.row + '» обрезана снизу на ' + o.bottomOut + ' px (не видно названия или года)');
        if (style !== 'podborki' && o.neighborOverlap > 1) fail(name + ': рамка широкой карточки заходит на соседний кадр на ' + Math.round(o.neighborOverlap) + ' px');
    };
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
            const act = document.querySelector('.activity--active'), fonts = [];
            act.querySelectorAll('.bs-home__panel *').forEach(e => {
                if (![...e.childNodes].some(x => x.nodeType === 3 && x.textContent.trim())) return;
                const r = e.getBoundingClientRect();
                if (!r.width) return;
                fonts.push({ t: e.textContent.trim().slice(0, 20), px: +parseFloat(getComputedStyle(e).fontSize).toFixed(1) });
            });
            const d = act.querySelector('.bs-hero__dots i:last-child');
            return { body: document.body.className.split(/\s+/).indexOf('bs-style-' + st) >= 0, home: !!document.querySelector('.activity--active .bs-home--' + st + ' .bs-hero'),
                rows: [...document.querySelectorAll('.activity--active .items-line__title')].map(e => e.textContent.trim()).slice(0, 3),
                small: fonts.filter(f => f.px < 20 * innerWidth / 1920 - 0.05), dotsRight: d ? Math.round(d.getBoundingClientRect().right) : 0 };
        }, style);
        const rep = report['homeStyle_' + style + '_' + vw] = st;
        if (!st.body || !st.home) return fail(name + ': нет класса или афиши (' + JSON.stringify(st) + ')');
        if (style === 'vitrina' || style === 'kinozal') {
            const layout = await page.evaluate(style => {
                const home = document.querySelector('.activity--active .bs-home');
                const selectors = [style === 'vitrina' ? '.bs-tab' : '.bs-hero__btn', '.bs-hero__meta', '.card--wide .card__promo-title'];
                const sizes = selectors.map(s => parseFloat(getComputedStyle(home.querySelector(s)).fontSize));
                const titles = [...home.querySelectorAll('.card--wide .card__promo-title')];
                return { sizes, titles: titles.length, insideImage: titles.filter(t => {
                    const photo = t.closest('.card__view').getBoundingClientRect();
                    const label = t.getBoundingClientRect();
                    return label.height > 0 && label.top < photo.bottom - 1;
                }).length };
            }, style);
            rep.readability = layout;
            if (layout.sizes.some(px => px < (vw === 1920 ? 28 : 19))) fail(name + ': мелкие подписи афиши ' + layout.sizes.join(', ') + ' px');
            if (!layout.titles || layout.insideImage) fail(name + ': название широкой карточки должно быть под кадром с оценкой ' + JSON.stringify(layout));
        }
        if (st.rows[0] !== 'Рекомендуем вам') report.warnings.push(name + ': первый ряд «' + st.rows[0] + '», а не «Рекомендуем вам» (TMDB не ответил?)');
        if (st.small.length) fail(name + ': мелкий текст на панели (меньше 20 px на 1920): ' + st.small.map(f => '«' + f.t + '» ' + f.px + ' px').join(', '));
        if (st.dotsRight > vw * 0.95) fail(name + ': точки афиши в 5% зоне у правого края (' + st.dotsRight + ' px из ' + vw + ')');
        const steps = [['ArrowRight', 'наш ряд'], ['ArrowDown', 'второй ряд'], ['ArrowDown', 'ряд Lampa'], ['ArrowRight', 'ряд Lampa']];
        const seen = [];
        for (const [k, where] of steps) { const o = await key(k); seen.push(o); check(o, where); }
        // последняя карточка ряда — не обрезана справа
        let o = seen[seen.length - 1], prev = '';
        for (let i = 0; i < 30; i++) { o = await key('ArrowRight', 300); if (o.focused + o.rightOut === prev) break; prev = o.focused + o.rightOut; }
        await page.waitForTimeout(600);
        o = await look();
        if (o.rightOut > 0) fail(name + ': последняя карточка ряда «' + o.row + '» в фокусе обрезана правым краем на ' + o.rightOut + ' px');
        for (let i = 0; i < 30 && o.ctrl !== 'menu'; i++) o = await key('ArrowLeft', 200);
        o = await key('ArrowRight', 600);
        // вниз до ряда постеров (ряды Lampa «Огонь!», «Топ 100»): он целиком на экране
        let posters = false;
        for (let i = 0; i < 6 && !posters; i++) { o = await key('ArrowDown', 1300); check(o, 'вниз'); if (o.row && !o.wide) posters = true; }
        if (!posters) report.warnings.push(name + ': не нашёлся ряд постеров — низ карточки постера не проверен');
        for (let i = 0; i < 12 && o.ctrl !== 'bs_home_panel'; i++) o = await key('ArrowUp', 700);
        rep.steps = seen.concat([o]);
        if (o.ctrl !== 'bs_home_panel') return fail(name + ': вверх с первого ряда не попадает на панель (' + o.ctrl + ')');
        if (style === 'kinozal') {
            // с карточки вверх — на «Смотреть»; афиша — эта карточка; «Подробнее» открывает её; Назад — снова «Подробнее»
            await key('ArrowDown', 900);
            const c = await key('ArrowRight', 900);
            o = await key('ArrowUp', 900);
            if (o.hero !== c.focused) fail(name + ': вверх на кнопки — в афише «' + o.hero + '», а выбрана карточка «' + c.focused + '»');
            o = await key('ArrowRight', 500);
            o = await key('Enter', 3500);
            if (o.comp !== 'full') fail(name + ': «Подробнее» для карточки «' + c.focused + '» ничего не открыл (на экране ' + o.comp + ')');
            else {
                const t = await page.evaluate(() => ((document.querySelector('.activity--active .full-start-new__title, .activity--active .full-start__title') || {}).textContent || '').trim());
                if (t && t !== c.focused) fail(name + ': «Подробнее» открыл «' + t + '», а в афише «' + c.focused + '»');
                o = await key('Backspace', 2500);
                if (o.ctrl !== 'bs_home_panel' || o.focused !== 'Подробнее') fail(name + ': Назад из карточки — фокус на «' + o.focused + '» (' + o.ctrl + '), а не на «Подробнее»');
            }
        } else {
            // раздел «Фильмы» → Назад — снова на разделе; вверх в шапку, вниз — снова на панель
            for (let i = 0; i < 4; i++) {
                const tab = await page.evaluate(() => /bs-tab/.test((document.querySelector('.selector.focus') || {}).className || ''));
                if (tab) break;
                o = await key('ArrowUp', 600);
            }
            for (let i = 0; i < 10 && o.focused !== 'Фильмы'; i++) o = await key('ArrowRight', 300);
            if (o.focused !== 'Фильмы') fail(name + ': раздел «Фильмы» не найден на панели (' + o.focused + ')');
            else {
                o = await key('Enter', 3500);
                if (o.comp === 'main') fail(name + ': раздел «Фильмы» ничего не открыл');
                else {
                    o = await key('Backspace', 2500);
                    if (o.ctrl !== 'bs_home_panel' || o.focused !== 'Фильмы') fail(name + ': Назад из «Фильмов» — фокус на «' + o.focused + '» (' + o.ctrl + '), а не на разделе');
                }
            }
            for (let i = 0; i < 4 && o.ctrl !== 'head'; i++) o = await key('ArrowUp', 600);
            o = await key('ArrowDown', 900);
            if (o.ctrl !== 'bs_home_panel') fail(name + ': вниз из шапки — мимо панели (' + o.ctrl + ' «' + o.focused + '»)');
        }
    } finally {
        await ctx.close();
    }
}

// «Стрим (как Netflix)» (bsstream.js): холодный старт со стилем 'stream', плагин увеличивает карточку в фокусе (PLUGIN_SCALE),
// 1280×720 и 1920×1080. Афиша на старте; листаем ряды пультом — в афише карточка в фокусе, ряд в фокусе сразу под ней (без
// пустой полосы и без полоски соседнего ряда), карточка не наезжает на название ряда; топ 10 — цифры по порядку; «Продолжить»
// у нового человека нет; вверх / Назад — на афишу; влево — полоса раскрывается; карточка фильма — родная «Смотреть» на месте.
// --shots <папка> — ещё и снимки экранов.
const SHOTS = (() => { const i = process.argv.indexOf('--shots'); return i > 0 ? process.argv[i + 1] : ''; })();
// --quiz-only --quiz-net <nosvc|nobstg|kill|all>: только «Викторина» через интернет (один случай или все)
// --quiz-mand [--quiz-w 1280]: только «Горячий мандарин» (перерыв гостям; в --quiz-only он тоже есть — на 1920 и 1280)
const QUIZ_NET = (() => { const i = process.argv.indexOf('--quiz-net'); return i > 0 ? (process.argv[i + 1] === 'all' ? '' : process.argv[i + 1]) : null; })();
const QUIZ_W = (() => { const i = process.argv.indexOf('--quiz-w'); return i > 0 ? +process.argv[i + 1] || 0 : 0; })();   // --quiz-only --quiz-w 1920: одна ширина, без интернета и раскладок
// --kbd-shots <папка> — снимки экранной клавиатуры поиска «Стрима» (RU и EN, оба размера)
const SHOTS_KBD = (() => { const i = process.argv.indexOf('--kbd-shots'); return i > 0 ? process.argv[i + 1] : ''; })();
if (process.argv.includes('--collection-ring-only') || process.argv.includes('--home-keys-only')) {
    const budget = process.argv.includes('--home-keys-only');
    for (const w of [1920,1280]) {
        const page = await newPage(w,w * 9 / 16);
        try {
            if (budget) {
                const keys = report[w] = await (await import('./home-key-budget.mjs')).homeKeys(page, base);
                const max = Math.max(...keys.map(k => k.ms));
                if (max > 16) fail(w + ': MAX ' + max + ' ms > 16 ms');
            } else report[w] = await (await import('./home-ring.mjs')).checkCollection(page, base, PLUGIN_SCALE, SHOTS);
        } catch (e) { fail(w + ': ' + e.message); }
        finally { await page.context().close(); }
    }
    await browser.close(); server.close(); report.ok = !report.problems.length;
    console.log(JSON.stringify(report)); process.exit(report.ok ? 0 : 1);
}
async function streamStyle(width) {
    const height = width === 1920 ? 1080 : 720, name = 'стиль «Стрим» ' + width + '×' + height;
    const page = await (await browser.newContext({ viewport: { width, height }, locale: 'ru-RU' })).newPage(), ctx = page.context();
    page.on('pageerror', e => { const s = String(e.stack || e.message); if (OURS.test(s)) report.ourErrors.push(s.split('\n').slice(0, 3).join(' | ')); });
    const shot = async n => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, n + '-' + width + '.png') }); };
    const look = () => page.evaluate(() => {
        const act = document.querySelector('.activity--active'), q = s => act && act.querySelector(s);
        const foc = q('.selector.focus'), info = q('.bs-sh__info'), sc = q('.bs-sh > .scroll'), logo = q('.bs-sh__logo');
        const o = { ctrl: (Lampa.Controller.enabled() || {}).name, hero: logo ? logo.getAttribute('data-title') || '' : '', focused: '', row: '',
            bill: !!q('.bs-sh--bill'), open: document.body.classList.contains('menu--open') };
        if (!foc) return o;
        const t = foc.querySelector('.card__title, .card__promo-title');
        o.focused = (t ? t.textContent : foc.textContent).trim();
        const line = foc.closest('.items-line');
        if (!line || !info || !sc) return o;
        const em = parseFloat(getComputedStyle(info).fontSize), head = line.querySelector('.items-line__head') || line, ti = line.querySelector('.items-line__title');
        const v = foc.querySelector('.card__view') || foc, vb = v.getBoundingClientRect(), sr = sc.getBoundingClientRect();
        const ring = Math.max(0, -parseFloat(getComputedStyle(v, '::after').top) || 0) * (vb.height / (v.offsetHeight || vb.height));
        o.row = ti ? ti.textContent.trim() : '';
        o.gapEm = +((head.getBoundingClientRect().top - info.getBoundingClientRect().bottom) / em).toFixed(1);
        o.overPx = ti ? Math.round(ti.getBoundingClientRect().bottom - (vb.top - ring)) : -1;
        o.offscreen = vb.bottom > innerHeight + 2 || vb.top < -2;
        const lines = [...act.querySelectorAll('.bs-sh .items-line')], next = lines[lines.indexOf(line) + 1], nt = next && next.querySelector('.items-line__title');
        o.overNextPx = nt ? Math.round(vb.bottom + ring - nt.getBoundingClientRect().top) : -1;
        o.rightOut = Math.round(vb.right + ring - innerWidth);
        o.bottomOut = Math.round(vb.bottom + ring - innerHeight);
        o.peek = 0;
        act.querySelectorAll('.bs-sh .items-line').forEach(r => { if (r !== line) r.querySelectorAll('.card').forEach(c => { const b = c.getBoundingClientRect();
            if (b.height && b.bottom > sr.top + 1 && b.top < line.getBoundingClientRect().top) o.peek = Math.max(o.peek, Math.round(b.bottom - sr.top)); }); });
        return o;
    });
    const key = async (k, ms) => { await page.keyboard.press(k); await page.waitForTimeout(ms || 1000); return look(); };
    try {
        await page.addInitScript(() => { try { localStorage.setItem('bs_gh_update', 'false'); localStorage.setItem('bs_look_asked', '1'); if (!sessionStorage.getItem('bs_stream_init')) { sessionStorage.setItem('bs_stream_init', '1'); localStorage.removeItem('bs_upd'); localStorage.setItem('bs_home_style', 'stream'); } } catch (e) {} });
        await page.addInitScript(css => { document.addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = css; document.head.appendChild(e); }); }, PLUGIN_SCALE);
        await page.goto(base + 'index.html');
        const up = await page.waitForFunction(() => document.querySelectorAll('.activity--active .card').length > 3, null, { timeout: 90000 }).then(() => true, () => false);
        if (!up) return report.warnings.push(name + ': карточки главной не появились за 90 с (TMDB/CUB не ответил?) — не проверено');
        await page.waitForTimeout(5000);
        const st = await page.evaluate(() => {
            const act = document.querySelector('.activity--active');
            // карточки ряда — что бы ядро в него ни положило: .card, .card-episode (ряд CUB «Shots», ядро 3.5.1) или иной .selector в теле ряда
            const rows = [...act.querySelectorAll('.items-line')].map(l => ({ t: ((l.querySelector('.items-line__title') || {}).textContent || '').trim(), n: l.querySelectorAll('.items-line__body .selector, .card').length,
                nums: [...l.querySelectorAll('.bs-st-num')].map(x => x.textContent) }));
            return { body: document.body.classList.contains('bs-stream'), home: !!act.querySelector('.bs-sh--home .bs-sh__panel'), head: getComputedStyle(document.querySelector('.head')).display,
                rows, ctrl: (Lampa.Controller.enabled() || {}).name };
        });
        report['stream_' + width] = { start: st };
        if (!st.body || !st.home) return fail(name + ': нет класса или афиши (' + JSON.stringify(st).slice(0, 300) + ')');
        if (st.head !== 'none') fail(name + ': на главной видна шапка Lampa');
        if (st.ctrl !== 'bs_stream_bill') fail(name + ': главная открылась не на афише (' + st.ctrl + ')');
        const empty = st.rows.filter(r => !r.n);
        if (empty.length) fail(name + ': пустые ряды: ' + empty.map(r => r.t).join(', '));
        if (st.rows.some(r => r.t === 'Продолжить просмотр')) fail(name + ': у нового человека есть ряд «Продолжить просмотр»');
        const top = st.rows.find(r => r.t === 'Топ 10 фильмов сегодня');
        if (!top) report.warnings.push(name + ': нет ряда «Топ 10 фильмов сегодня» (TMDB не ответил?)');
        else if (top.nums.join() !== top.nums.map((_, i) => String(i + 1)).join() || !top.nums.length) fail(name + ': цифры топа не по порядку: ' + top.nums.join());
        const bill = await look();
        if (!bill.hero) fail(name + ': афиша пустая');
        await shot('home');
        const steps = [['ArrowDown', 'первый ряд'], ['ArrowRight', 'первый ряд'], ['ArrowDown', 'второй ряд'], ['ArrowRight', 'второй ряд'], ['ArrowDown', 'третий ряд'],
            ['ArrowDown', 'четвёртый ряд'], ['ArrowDown', 'ряд Lampa'], ['ArrowRight', 'ряд Lampa']];
        const seen = [];
        for (const [k, where] of steps) {
            const o = await key(k);
            seen.push(o);
            if (!o.row) continue;
            if (o.bill) fail(name + ': в рядах афиша не сжалась (' + where + ')');
            if (o.hero !== o.focused) fail(name + ': в афише «' + o.hero + '», а в фокусе «' + o.focused + '» (' + o.row + ')');
            if (o.gapEm > 3) fail(name + ': пустая полоса ' + o.gapEm + 'em между афишей и рядом «' + o.row + '» в фокусе');
            if (o.gapEm < -0.2) fail(name + ': ряд «' + o.row + '» в фокусе заходит под афишу (' + o.gapEm + 'em)');
            if (o.peek > 0) fail(name + ': над рядом «' + o.row + '» видна полоска карточек соседнего ряда (' + o.peek + ' px)');
            if (o.overPx > 0) fail(name + ': увеличенная карточка в фокусе наезжает на название ряда «' + o.row + '» (' + o.overPx + ' px)');
            if (o.offscreen || o.bottomOut > 0) fail(name + ': карточка в фокусе за нижним краем экрана (' + o.row + ')');
            if (o.overNextPx > 0) fail(name + ': карточка в фокусе наезжает на название следующего ряда (' + o.row + ', ' + o.overNextPx + ' px)');
        }
        // последняя карточка ряда — рамка не обрезана правым краем
        for (let i = 0; i < 25; i++) await page.keyboard.press('ArrowRight'), await page.waitForTimeout(250);
        await page.waitForTimeout(800);
        const lastCard = await look();
        seen.push(lastCard);
        if (lastCard.rightOut > 0) fail(name + ': рамка последней карточки ряда «' + lastCard.row + '» обрезана правым краем (' + lastCard.rightOut + ' px)');
        await shot('moved');
        report['stream_' + width].steps = seen;
        let o = seen[seen.length - 1];
        // меню сверху (задача 19): «Назад» с рядов — афиша и фокус в меню над ней; без него (запасной вид) — на афишу
        const topnav = await page.evaluate(() => document.body.classList.contains('bs-stream-top'));
        o = await key('Escape');
        if (topnav) {
            if (o.ctrl !== 'bs_stream_top' || !o.bill) fail(name + ': Назад с рядов — не афиша с фокусом в меню сверху (' + o.ctrl + ')');
            o = await key('ArrowDown');
            if (o.ctrl === 'bs_stream_tabs') o = await key('ArrowDown');   // вниз из меню — вкладки сервисов (владелец 2026-12-04), ещё вниз — афиша
            if (o.ctrl !== 'bs_stream_bill') fail(name + ': вниз из меню сверху — не на афишу (' + o.ctrl + ')');
        } else if (o.ctrl !== 'bs_stream_bill' || !o.bill) fail(name + ': Назад с рядов не вернул на афишу (' + o.ctrl + ')');
        o = await key('ArrowDown'); o = await key('ArrowUp');
        // с 2.4.57 (задача 24) «вверх» с ряда сначала на «Все»/«Ещё» над ним, ещё раз — на афишу
        if (o.ctrl === 'items_line' && await page.evaluate(() => !!document.querySelector('.activity--active .items-line__more.focus'))) o = await key('ArrowUp');
        if (o.ctrl !== 'bs_stream_bill') fail(name + ': вверх с первого ряда (через «Все») — не на афишу (' + o.ctrl + ')');
        // «Подробнее» → карточка → Назад: снова на афише и на «Подробнее»
        o = await key('ArrowRight');
        await page.keyboard.press('Enter'); await page.waitForTimeout(6000);
        const opened = await page.evaluate(() => (Lampa.Activity.active() || {}).component);
        o = await key('Escape', 3000);
        // «Подробнее» на афише — кнопка-значок, подпись стоит под ней (.bs-sh__ibl, 2.4.2x); у кнопки с текстом — её текст
        const back = await page.evaluate(() => { const f = document.querySelector('.activity--active .selector.focus'), l = f && f.parentNode && f.parentNode.querySelector('.bs-sh__ibl');
            return ((f && f.textContent.trim()) || (l && l.textContent) || '').trim(); });
        if (opened !== 'full') fail(name + ': «Подробнее» не открыл карточку (' + opened + ')');
        else if (o.ctrl !== 'bs_stream_bill' || back !== 'Подробнее') fail(name + ': Назад с карточки — фокус не на «Подробнее» (' + o.ctrl + ', «' + back + '»)');
        o = await key('ArrowLeft'); o = await key('ArrowLeft');
        if (topnav) {
            // полосы нет: «влево» с афиши остаётся на экране; вверх — меню сверху; вниз — снова афиша (подробно: --topnav-only)
            if (o.ctrl === 'menu' || o.open) fail(name + ': влево с афиши открыло спрятанную полосу (' + o.ctrl + ')');
            // (владелец 2026-12-04: на «Для вас» есть вкладки сервисов — вверх с афиши на них, ещё вверх — меню)
            o = await key('ArrowUp');
            if (o.ctrl !== 'bs_stream_tabs') fail(name + ': вверх с афиши — не на вкладки сервисов (' + o.ctrl + ')');
            o = await key('ArrowUp');
            if (o.ctrl !== 'bs_stream_top') fail(name + ': вверх с вкладок — не в меню сверху (' + o.ctrl + ')');
            await shot('nav');
            o = await key('ArrowDown');
            if (o.ctrl === 'bs_stream_tabs') o = await key('ArrowDown');
            if (o.ctrl !== 'bs_stream_bill') fail(name + ': вниз из меню сверху (через вкладки) — не на афишу (' + o.ctrl + ')');
        } else {
        const rail = await page.evaluate(() => { const t = [...document.querySelectorAll('.menu .menu__item')].filter(e => e.offsetParent).map(e => (e.querySelector('.menu__text') || e).textContent.trim());
            const w = document.querySelector('.wrap__left > .scroll'); return { items: t, width: w ? Math.round(w.getBoundingClientRect().width) : 0 }; });
        report['stream_' + width].rail = rail;
        if (o.ctrl !== 'menu' || !o.open) fail(name + ': влево с афиши — полоса не раскрылась (' + o.ctrl + ')');
        ['Поиск', 'Главная', 'Новое и популярное', 'Мой список', 'Продолжить просмотр', 'Ещё'].forEach(t => { if (rail.items.indexOf(t) < 0) fail(name + ': в полосе нет «' + t + '»'); });
        await shot('nav');
        o = await key('ArrowRight');
        if (o.open) fail(name + ': вправо из полосы — она не свернулась');
        }
        await page.evaluate(() => Lampa.Activity.push({ url: '', component: 'full', id: 550, method: 'movie', card: { id: 550, title: 'Бойцовский клуб', source: 'tmdb' }, source: 'tmdb' }));
        await page.waitForTimeout(9000);
        const full = await page.evaluate(() => { const a = document.querySelector('.activity--active'), b = a && a.querySelector('.full-start-new__buttons');
            return { sf: !!(a && a.querySelector('.bs-sf')), btns: b ? [...b.children].map(e => e.className) : [] }; });
        report['stream_' + width].full = full;
        if (!full.btns.length) report.warnings.push(name + ': карточка фильма не открылась (TMDB?) — не проверено');
        else {
            if (!full.sf) fail(name + ': карточка фильма не в виде «Стрима»');
            if (!full.btns.some(c => /\bbs-watch\b|\bbutton--play\b/.test(c))) fail(name + ': на карточке нет родной кнопки «Смотреть»');
            if (!full.btns.some(c => /\bbs-sf-like\b/.test(c))) fail(name + ': на карточке нет «Нравится»');
        }
        await shot('movie');
    } finally {
        await ctx.close();
    }
}

// «Стрим»: лёгкая карточка (2.4.19, владелец 2026-12-02 «убрать лишнее под значок»). На карточке — только первый экран:
// ни «Подробно», ни отзывов, ни режиссёра/актёров, ни рядов «Рекомендации»/«Похожие» ядра (их DOM и картинок нет, даже если
// листать вниз); всё это — в окне ⓘ «Подробнее», которое строится при открытии. Назад — окно закрыто, фокус на ⓘ, пульт ходит.
// До (2.4.18, «Интерстеллар», 1920): 263 узла и 18 картинок сразу, 586 узлов и 40 картинок после листания вниз.
const LIGHT_NODES = 300, LIGHT_IMGS = 24;
async function streamLight(width) {
    const height = width === 1920 ? 1080 : 720, name = '«Стрим» лёгкая карточка ' + width + '×' + height;
    const bctx = await browser.newContext({ viewport: { width, height }, locale: 'ru-RU' });
    const page = await bctx.newPage();
    page.on('pageerror', e => { const s = String(e.stack || e.message); if (OURS.test(s)) report.ourErrors.push(s.split('\n').slice(0, 3).join(' | ')); });
    const lt = report['streamLight_' + width] = {};
    const shot = async n => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'light-' + n + '-' + width + '.png') }); };
    const st = () => page.evaluate(() => { const f = document.querySelector('.selector.focus'); return { ctrl: (Lampa.Controller.enabled() || {}).name, cls: f ? String(f.className) : '' }; });
    let imgs = 0, counting = false;
    page.on('request', r => { if (counting && /\/t\/p\//.test(r.url())) imgs++; });
    try {
        await page.addInitScript(() => { try { localStorage.setItem('bs_gh_update', 'false'); localStorage.setItem('bs_look_asked', '1'); localStorage.removeItem('bs_upd'); localStorage.setItem('bs_beta', 'true'); localStorage.setItem('bs_home_style', 'stream'); } catch (e) {} });
        await page.goto(base + 'index.html');
        const up = await page.waitForFunction(() => document.querySelectorAll('.activity--active .card').length > 3, null, { timeout: 90000 }).then(() => true, () => false);
        if (!up) return report.warnings.push(name + ': карточки главной не появились за 90 с — не проверено');
        await page.waitForTimeout(4000);
        counting = true;
        await page.evaluate(() => Lampa.Activity.push({ url: '', component: 'full', id: 157336, method: 'movie', card: { id: 157336, title: 'Интерстеллар', source: 'tmdb' }, source: 'tmdb' }));
        await page.waitForTimeout(9000);
        if (!(await page.evaluate(() => !!document.querySelector('.activity--active .bs-sf')))) return report.warnings.push(name + ': карточка не открылась (TMDB?) — не проверено');
        for (let i = 0; i < 6; i++) { await page.keyboard.press('ArrowDown'); await page.waitForTimeout(500); }   // листаем: ядро достроило бы ряды
        await page.waitForTimeout(2500);
        const card = await page.evaluate(() => { const a = document.querySelector('.activity--active');
            return { nodes: a.getElementsByTagName('*').length, rows: [...a.querySelectorAll('.items-line__title')].map(t => t.textContent.trim()),
                heavy: a.querySelectorAll('.full-person, .full-review, .full-descr__text, .bs-sfm').length, about: !a.querySelector('.full-start-new__buttons .bs-sf-about') && !!a.querySelector('.full-start-new__buttons .button--options'),
                round: [...a.querySelectorAll('.full-start-new__buttons .selector')].filter(b => b.offsetWidth && /bs-sf-book|button--book|bs-sf-like|button--options|button--reaction|button--subscribe|bs-sf-about/.test(b.className)).sort((x, y) => x.getBoundingClientRect().left - y.getBoundingClientRect().left).map(b => (b.className.match(/bs-sf-book|button--book|bs-sf-like|button--options|button--reaction|button--subscribe|bs-sf-about/) || [''])[0]),
                more: a.querySelectorAll('.bs-sf__more').length, focus: (document.querySelector('.selector.focus') || {}).className || '' }; });
        card.imgs = imgs; counting = false;
        lt.card = card;
        await shot('card');
        if (card.heavy || card.rows.length) fail(name + ': на карточке лишнее до ⓘ — ' + card.heavy + ' блоков людей/отзывов/описания, ряды: ' + card.rows.join(', '));
        if (card.more) fail(name + ': на первом экране снова «В ролях» / «Жанр»');
        if (card.nodes > LIGHT_NODES) fail(name + ': на карточке ' + card.nodes + ' узлов (бюджет ' + LIGHT_NODES + ', было 586)');
        if (card.imgs > LIGHT_IMGS) fail(name + ': карточка запросила ' + card.imgs + ' картинок (бюджет ' + LIGHT_IMGS + ', было 40)');
        if (!/bs-sf__tile/.test(card.focus)) fail(name + ': вниз до конца карточки — фокус ушёл с «Похожего» (' + card.focus.slice(0, 50) + ')');
        // владелец 2026-12-03: круглые кнопки — только «Избранное», «Нравится», «⋯»; «Подробнее» / «Реакции» / «Подписаться» — в «⋯»
        // «Избранное» — своя кнопка «В список» (.bs-sf-book, 2.4.2x: закладка как на афише), кнопка ядра (.button--book) при ней спрятана
        if (!/^(bs-sf-book|button--book),bs-sf-like,button--options$/.test(card.round.join(','))) fail(name + ': круглые кнопки карточки — ' + card.round.join(', ') + ' (нужно: Избранное, Нравится, ⋯)');
        if (!card.about) return fail(name + ': на карточке нет «⋯» (или осталась ⓘ)');
        await page.evaluate(() => { const b = document.querySelector('.activity--active .button--options'); Lampa.Controller.toggle('full_start'); Lampa.Controller.collectionFocus(b, b.parentNode); });
        await page.waitForTimeout(500);
        await page.keyboard.press('Enter'); await page.waitForTimeout(1200);
        const menu = await page.evaluate(() => [...document.querySelectorAll('.selectbox-item__title')].map(e => e.textContent.trim()));
        lt.menu = menu;
        if (menu[0] !== 'Подробнее') return fail(name + ': в меню «⋯» первым не «Подробнее» (' + menu.slice(0, 4).join(' | ') + ')');
        counting = true; imgs = 0;
        await page.keyboard.press('Enter'); await page.waitForTimeout(2500);
        const sheet = await page.evaluate(() => { const m = document.querySelector('.modal.bs-sfm');
            return m ? { ctrl: (Lampa.Controller.enabled() || {}).name, cast: m.querySelectorAll('.bs-sfm__p').length, text: !!m.querySelector('.bs-sfm__text'), facts: /Режисс/.test(m.textContent),
                px: parseFloat(getComputedStyle(m.querySelector('.bs-sfm__text')).fontSize),
                // аудит дизайна 19: расстояние между полями сведений (низ текста строки → верх следующей) — в долях шрифта
                gap: (function () {
                    const fs = [...m.querySelectorAll('.bs-sfm__f')], box = e => { const r = document.createRange(); r.selectNodeContents(e); const q = [...r.getClientRects()]; return q.length ? { t: q[0].top, b: q[q.length - 1].bottom } : null; };
                    let min = 99;
                    for (let i = 1; i < fs.length; i++) { const a = box(fs[i - 1]), b = box(fs[i]); if (a && b) min = Math.min(min, (b.t - a.b) / parseFloat(getComputedStyle(fs[i]).fontSize)); }
                    return fs.length > 1 ? +min.toFixed(2) : null;
                })() } : null; });
        if (sheet) sheet.imgs = imgs;
        counting = false;
        lt.sheet = sheet;
        await shot('sheet');
        if (!sheet) return fail(name + ': «⋯» → «Подробнее» не открыл окно');
        if (sheet.ctrl !== 'modal' || !sheet.text || !sheet.cast || !sheet.facts) fail(name + ': в окне «Подробнее» нет описания, режиссёра или актёров (' + JSON.stringify(sheet) + ')');
        if (sheet.px < (width === 1920 ? 28 : 18)) fail(name + ': текст окна «Подробнее» мелкий (' + sheet.px + ' px)');
        if (sheet.gap === null) report.warnings.push(name + ': в окне «Подробнее» меньше двух строк сведений — промежутки не проверены');
        else if (sheet.gap < .8) fail(name + ': строки сведений в «Подробнее» почти слитно — промежуток ' + sheet.gap + ' em (нужно ≥ 0.8, аудит 19)');
        let o = null;
        for (let i = 0; i < 3; i++) { await page.keyboard.press('ArrowDown'); await page.waitForTimeout(400); }
        o = await st();
        if (!/bs-sfm__/.test(o.cls)) fail(name + ': вниз в окне «Подробнее» — фокус ушёл из окна (' + o.ctrl + ')');
        await page.keyboard.press('Backspace'); await page.waitForTimeout(1200);
        o = await st();
        const left = await page.evaluate(() => document.querySelectorAll('.bs-sfm, .bs-sfm__p').length);
        lt.back = Object.assign({ left }, o);
        if (left) fail(name + ': окно «Подробнее» закрыто, а его DOM остался (' + left + ')');
        if (o.ctrl !== 'full_start' || !/button--options/.test(o.cls)) fail(name + ': Назад из «Подробнее» — фокус не на «⋯» (' + o.ctrl + ', ' + o.cls.slice(0, 50) + ')');
        // «⋯» → «Реакции» → Назад: фокус снова на «⋯» (ревью и тестировщик 2026-12-03: был на «Смотреть»)
        await page.keyboard.press('Enter'); await page.waitForTimeout(1200);
        // «Реакции» ищем по названию, а не по месту: между «Подробнее» и ними — «Источник», «Трейлер», «Избранное» (есть не у всех карточек)
        const focused = () => page.evaluate(() => ((document.querySelector('.selectbox-item.focus .selectbox-item__title') || {}).textContent || '').trim());
        let r1 = '';
        const passed = [];
        for (let i = 0; i < 6 && r1 !== 'Реакции'; i++) { await page.keyboard.press('ArrowDown'); await page.waitForTimeout(300); r1 = await focused(); passed.push(r1); }
        if (r1 !== 'Реакции') fail(name + ': в меню «⋯» нет пункта «Реакции» (' + passed.join(' | ') + ')');
        else {
            await page.keyboard.press('Enter'); await page.waitForTimeout(1500);
            await page.keyboard.press('Backspace'); await page.waitForTimeout(1200);
            const o3 = await st();
            lt.reactBack = o3;
            if (o3.ctrl !== 'full_start' || !/button--options/.test(o3.cls)) fail(name + ': Назад из «Реакции» (из «⋯») — фокус не на «⋯» (' + o3.ctrl + ', ' + o3.cls.slice(0, 50) + ')');
        }
        await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(500);
        const o2 = await st();
        if (o2.ctrl !== 'full_start' || /button--options/.test(o2.cls) || !o2.cls) fail(name + ': после Назад из «Подробнее» пульт не ходит по кнопкам (' + o2.ctrl + ')');
        await shot('back');
    } finally {
        await bctx.close();
    }
}

// «Стрим»: рамка фокуса и отступы на всех экранах (владелец 2026-12-03, фото с ТВ, задача 11 f–j). Идём пультом и на
// каждом шаге меряем карточку в фокусе вместе с рамкой (box-shadow / outline) и увеличением: (1) не обрезана краем своего
// ряда / сетки; (2) не под полосой слева; (3) не налезает на соседние карточки, чипы и заголовки рядов (номера «Топ 10» —
// часть соседней карточки); (4) в конце экрана под последним рядом нет пустоты больше обычного отступа.
const FOCUS_HEADS = '.items-line__title, .bs-tk__lt, .bs-tk__gtitle, .bs-tk__gsub, .bs-tk__kick';
async function focusCheck(page) {
    return page.evaluate(sel => {
        const act = document.querySelector('.activity--active') || document.body, f = act.querySelector('.selector.focus');
        if (!f || !f.offsetWidth) return { none: true };
        const cs = getComputedStyle(f);
        let ring = 0;
        (cs.boxShadow.match(/(-?[\d.]+)px\s+(-?[\d.]+)px\s+(-?[\d.]+)px\s+(-?[\d.]+)px/g) || []).forEach(s => { const n = s.split(/px\s*/).map(parseFloat); ring = Math.max(ring, (n[3] || 0) + Math.max(Math.abs(n[0]), Math.abs(n[1]))); });
        if (cs.outlineStyle !== 'none') ring = Math.max(ring, parseFloat(cs.outlineWidth) + Math.max(0, parseFloat(cs.outlineOffset) || 0));
        // у карточек «Стрима» растёт и обводится кадр (.card__view, рамка — его ::after), а не сама карточка
        const view = f.querySelector('.card__view'), vb = view && view.offsetWidth ? view.getBoundingClientRect() : null;
        if (vb) {
            const a = getComputedStyle(view, '::after'), sc = vb.width / (view.offsetWidth || vb.width);
            // рамка рисуется внутри ::after, наружу выходит только его вынос (top/left < 0)
            if (a.content !== 'none') ring = Math.max(ring, Math.max(0, -(parseFloat(a.top) || 0), -(parseFloat(a.left) || 0)) * sc);
        }
        const b = vb || f.getBoundingClientRect(), R = { l: b.left - ring, t: b.top - ring, r: b.right + ring, b: b.bottom + ring };
        const out = { cls: String(f.className).replace(/\s*(selector|focus|layer--\w+|card--loaded)\b/g, '').trim().slice(0, 40), text: (f.textContent || '').trim().slice(0, 30), ring: Math.round(ring), box: [R.l, R.t, R.r, R.b].map(Math.round), issues: [] };
        // (1) обрезка: ближайший предок с overflow, кроме прокрутки всей страницы по вертикали (там ядро прокрутит само)
        for (let p = f.parentElement; p && p !== act && p !== document.body; p = p.parentElement) {
            const s = getComputedStyle(p), ox = s.overflowX !== 'visible', oy = s.overflowY !== 'visible';
            if (!ox && !oy) continue;
            const c = p.getBoundingClientRect();
            if (ox && (R.l < c.left - 0.5 || R.r > c.right + 0.5) && !(R.r > innerWidth)) out.issues.push('обрезана слева/справа краем ' + String(p.className).split(' ')[0] + ' (' + Math.round(Math.min(R.l - c.left, c.right - R.r)) + ' px)');
            if (oy && c.height < innerHeight * 0.9 && (R.t < c.top - 0.5 || R.b > c.bottom + 0.5)) out.issues.push('обрезана сверху/снизу краем ' + String(p.className).split(' ')[0] + ' (' + Math.round(Math.min(R.t - c.top, c.bottom - R.b)) + ' px)');
            break;
        }
        // (2) полоса слева: значки меню
        // (меню сверху, задача 19: меню Lampa невидимо — visibility:hidden, полосы нет)
        const ico = [...document.querySelectorAll('.menu .menu__ico')].filter(e => e.offsetWidth && getComputedStyle(e).visibility === 'visible').map(e => e.getBoundingClientRect().right);
        const railR = ico.length ? Math.max(...ico) : 0;
        if (railR && !f.closest('.menu') && R.l < railR + 8) out.issues.push('заходит под полосу слева (край ' + Math.round(R.l) + ', полоса до ' + Math.round(railR) + ')');
        // (3) соседи
        const hit = (e, what) => { const r = e.getBoundingClientRect(); const x = Math.min(R.r, r.right) - Math.max(R.l, r.left), y = Math.min(R.b, r.bottom) - Math.max(R.t, r.top); if (x > 1 && y > 1) out.issues.push('налезает на ' + what + ' «' + (e.textContent || '').trim().slice(0, 20) + '» (' + Math.round(Math.min(x, y)) + ' px)'); };
        act.querySelectorAll('.selector').forEach(e => { if (e !== f && e.offsetWidth && !e.contains(f) && !f.contains(e) && getComputedStyle(e).visibility !== 'hidden') hit(e.querySelector('.card__view') || e, /chip/.test(e.className) ? 'чип' : 'соседа'); });
        act.querySelectorAll(sel).forEach(e => { if (e.offsetWidth && !f.contains(e)) hit(e, 'заголовок'); });
        // номера «Топ 10»: и соседа, и свой — цифра не касается рамки (владелец 2026-12-03, 11i)
        // у цифры отрицательный letter-spacing: рисунок выходит вправо за её прямоугольник — расширяем на него (+2 px)
        act.querySelectorAll('.bs-st-num').forEach(e => { if (!e.offsetWidth) return; const ls = Math.abs(parseFloat(getComputedStyle(e).letterSpacing) || 0) + 2, b = e.getBoundingClientRect();
            hit({ getBoundingClientRect: () => ({ left: b.left, top: b.top, right: b.right + ls, bottom: b.bottom }), textContent: e.textContent }, f.contains(e) ? 'свой номер' : 'номер соседа'); });
        // соседние карточки — по их кадру (номер — отдельно выше), иначе по самой карточке
        out.issues = out.issues.filter((s, i, arr) => arr.indexOf(s) === i);
        return out;
    }, FOCUS_HEADS);
}
/** Пустота под последним рядом / сеткой в конце экрана (11j): от низа последней карточки до низа окна. */
async function endGap(page) {
    return page.evaluate(() => {
        const act = document.querySelector('.activity--active');
        const cards = [...act.querySelectorAll('.selector')].filter(e => e.offsetWidth && !e.closest('.menu')).map(e => e.getBoundingClientRect().bottom).filter(b => b > 0 && b < innerHeight * 2);
        return cards.length ? Math.round(innerHeight - Math.max(...cards)) : null;
    });
}
async function focusWalk(page, name, steps, rep) {
    for (const [label, keys] of steps) {
        for (const k of keys) { await page.keyboard.press(k); await page.waitForTimeout(k === 'Enter' ? 2500 : 450); }
        await page.waitForTimeout(500);
        const m = await focusCheck(page);
        rep.push(Object.assign({ step: label }, m));
        if (m.issues && m.issues.length) fail(name + ': ' + label + ' — фокус ' + (m.text || m.cls) + ': ' + m.issues.join('; '));
    }
}
async function streamFocus(width) {
    const height = width === 1920 ? 1080 : 720, name = '«Стрим» фокус и отступы ' + width + '×' + height;
    const bctx = await browser.newContext({ viewport: { width, height }, locale: 'ru-RU' });
    const page = await bctx.newPage();
    page.on('pageerror', e => { const s = String(e.stack || e.message); if (OURS.test(s)) report.ourErrors.push(s.split('\n').slice(0, 3).join(' | ')); });
    const rep = report['streamFocus_' + width] = [];
    const shot = async n => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'focus-' + n + '-' + width + '.png') }); };
    const R = (n, k) => Array(n).fill(k);
    try {
        await page.addInitScript(css => { try { localStorage.setItem('bs_gh_update', 'false'); localStorage.setItem('bs_look_asked', '1'); localStorage.removeItem('bs_upd'); localStorage.setItem('bs_beta', 'true'); localStorage.setItem('bs_home_style', 'stream'); } catch (e) {}
            document.addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = css; document.head.appendChild(e); }); }, PLUGIN_SCALE);
        await page.goto(base + 'index.html');
        const up = await page.waitForFunction(() => document.querySelectorAll('.activity--active .card').length > 3, null, { timeout: 90000 }).then(() => true, () => false);
        if (!up) return report.warnings.push(name + ': карточки главной не появились за 90 с — не проверено');
        await page.waitForTimeout(4000);
        const screens = [
            ['главная', null, [['ряд 1, первая', ['ArrowDown']], ['ряд 1, вторая', ['ArrowRight']], ['ряд 2', ['ArrowDown']], ['ряд 2, вторая', ['ArrowRight']], ['ряд 3', ['ArrowDown']], ['ряд 3, вторая', ['ArrowRight']],
                ['ряд 4', ['ArrowDown']], ['ряд 5', ['ArrowDown']], ['ряд 6', ['ArrowDown']]]],
            ['«Новое и популярное»', { url: '', title: 'Новое и популярное', component: 'main', source: 'bs_stream_np', page: 1 },
                [['ряд 1, первая', ['ArrowDown']], ['ряд 1, вторая', ['ArrowRight']], ['ряд 2, первая', ['ArrowDown', 'ArrowLeft']], ['ряд 2, вторая', ['ArrowRight']], ['ряд 2, третья', ['ArrowRight']],
                    ['ряд 3, первая', ['ArrowDown', 'ArrowLeft', 'ArrowLeft']], ['ряд 3, вторая', ['ArrowRight']], ['ряд 4, первая', ['ArrowDown', 'ArrowLeft', 'ArrowLeft']], ['ряд 4, вторая', ['ArrowRight']], ['ряд 4, третья', ['ArrowRight']]]],
            ['«Турецкие сериалы»', { url: '', title: 'Турецкие сериалы', component: 'bs_turk', page: 1 },
                [['кнопка афиши', []], ['«По годам», первый', ['ArrowDown']], ['«По годам», 6-й', R(5, 'ArrowRight')], ['«По годам», 12-й', R(6, 'ArrowRight')], ['ряд кадров', ['ArrowDown']], ['ряд кадров, 4-й', R(3, 'ArrowRight')],
                    ['следующий ряд', ['ArrowDown']]]],
            ['сетка «Турецких», 2026', { url: '', title: 'Турецкие сериалы', component: 'bs_turk_grid', page: 1, bs_f: { year: '2026', genre: 0, status: '', sort: 'pop' }, bs_q: '' },
                [['первая карточка', []], ['вторая', ['ArrowRight']], ['чипы', ['ArrowUp']], ['снова сетка', ['ArrowDown']], ['второй ряд', ['ArrowDown']]]]
        ];
        for (const [title, push, steps] of screens) {
            if (push) { await page.evaluate(o => Lampa.Activity.push(o), push); await page.waitForTimeout(8000); }
            const r = [];
            await focusWalk(page, name + ', ' + title, steps, r);
            rep.push({ screen: title, steps: r });
            await shot(title.replace(/[^a-zа-я0-9]+/gi, '-'));
            for (let i = 0; i < 30; i++) { await page.keyboard.press('ArrowDown'); await page.waitForTimeout(180); }
            await page.waitForTimeout(1500);
            const gap = await endGap(page), maxGap = Math.round(height * 0.12);
            // карточка в фокусе последнего ряда — целиком на экране и не под затемнением низа (10 %)
            const lastF = await page.evaluate(() => { const f = document.querySelector('.activity--active .selector.focus'); if (!f) return null; const v = f.querySelector('.card__view') || f, b = v.getBoundingClientRect(); return { t: (f.textContent || '').trim().slice(0, 20), bottom: Math.round(b.bottom), fade: !!document.querySelector('.activity--active .bs-sh') }; });
            if (lastF && lastF.bottom > height * (lastF.fade ? 0.92 : 1)) fail(name + ', ' + title + ': в конце фокус «' + lastF.t + '» уходит под низ экрана (низ ' + lastF.bottom + ' из ' + height + ')');
            rep.push({ screen: title, endGap: gap });
            await shot(title.replace(/[^a-zа-я0-9]+/gi, '-') + '-end');
            if (gap !== null && gap > maxGap) fail(name + ', ' + title + ': в конце экрана пусто ' + gap + ' px под последним рядом (можно ≤ ' + maxGap + ')');
        }
        // 11d: список «Год» — последний пункт («1990-е и раньше») целиком на экране, первый — не под заголовком
        await page.evaluate(() => Lampa.Activity.push({ url: '', title: 'Турецкие сериалы', component: 'bs_turk_grid', page: 1, bs_f: { year: '', genre: 0, status: '', sort: 'pop' }, bs_q: '' }));
        await page.waitForTimeout(6000);
        await page.keyboard.press('ArrowUp'); await page.waitForTimeout(400);
        for (let i = 0; i < 8; i++) { const t = await page.evaluate(() => (document.querySelector('.activity--active .selector.focus') || {}).textContent || ''); if (/Год/.test(t)) break; await page.keyboard.press('ArrowRight'); await page.waitForTimeout(300); }
        await page.keyboard.press('Enter'); await page.waitForTimeout(1200);
        const pick = () => page.evaluate(() => { const f = document.querySelector('.selectbox .selectbox-item.focus'), hd = document.querySelector('.selectbox__head'); if (!f) return null; const b = f.getBoundingClientRect(); return { t: f.textContent.trim(), top: Math.round(b.top), bottom: Math.round(b.bottom), head: hd ? Math.round(hd.getBoundingClientRect().bottom) : 0 }; });
        for (let i = 0; i < 40; i++) { await page.keyboard.press('ArrowDown'); await page.waitForTimeout(110); }
        await page.waitForTimeout(800);
        const last = await pick();
        await shot('year-list-end');
        for (let i = 0; i < 40; i++) { await page.keyboard.press('ArrowUp'); await page.waitForTimeout(100); }
        await page.waitForTimeout(800);
        const first = await pick();
        rep.push({ screen: 'список «Год»', last, first });
        if (!last) report.warnings.push(name + ': список «Год» не открылся — не проверено');
        else {
            if (!/1990/.test(last.t)) fail(name + ', список «Год»: внизу не «1990-е и раньше», а «' + last.t + '»');
            if (height - last.bottom < height * .05) fail(name + ', список «Год»: под «' + last.t + '» всего ' + (height - last.bottom) + ' px, нужно ≥ ' + height * .05);
            if (!first || first.head !== last.head) fail(name + ', список «Год»: заголовок сдвинулся при прокрутке');
            if (first && first.top < first.head) fail(name + ', список «Год»: «' + first.t + '» под заголовком (' + (first.head - first.top) + ' px)');
        }
    } finally {
        await bctx.close();
    }
}
// Прогресс в stderr: полный прогон идёт 40+ минут, а JSON-отчёт печатается только в конце — без этого вывод пуст и не видно, где идёт.
// Каждая проверка пишет «имя ширина: время, новых проблем» (stdout с отчётом не трогаем).
{
    const T0 = Date.now();
    const timed = (label, f) => async function () {
        const t = Date.now(), n = report.problems.length, a = Array.prototype.slice.call(arguments);
        try { return await f.apply(this, arguments); }
        finally { process.stderr.write('[smoke +' + Math.round((Date.now() - T0) / 1000) + 's] ' + label + ' ' + a.join(' ') + ': ' + Math.round((Date.now() - t) / 1000) + ' с, проблем +' + (report.problems.length - n) + '\n'); }
    };
    homeStyle = timed('homeStyle', homeStyle); streamStyle = timed('streamStyle', streamStyle); streamQa = timed('streamQa', streamQa);
    streamSearchBack = timed('streamSearchBack', streamSearchBack); streamSearchTabs = timed('streamSearchTabs', streamSearchTabs);
    streamSmooth = timed('streamSmooth', streamSmooth); streamBudget = timed('streamBudget', streamBudget); streamRail = timed('streamRail', streamRail);
    streamScreens = timed('streamScreens', streamScreens); streamLight = timed('streamLight', streamLight); streamCardGap = timed('streamCardGap', streamCardGap);
    chronoCheck = timed('chronoCheck', chronoCheck); turkCheck = timed('turkCheck', turkCheck); postersDeadMirror = timed('postersDeadMirror', postersDeadMirror);
}
// ---------------------------------------------------------------------------------------------------------------------
// Сторонние плагины Lampa поверх наших модулей (`--user-plugins-only [--only a,b] [--look stream|lampa] [--sizes 1920,1280]
// [--all-together] [--report f.json]`). Человек добавляет плагин в «Настройки → Расширения»: Lampa кладёт {url, status:1} в
// localStorage 'plugins' и на старте подключает его <script>. Так и делаем: холодный запуск (чистый localStorage, новый
// контекст браузера), в обоих видах («Стрим» / «Классический»), по одному плагину и все вместе. Список и кэш файлов:
// USER_PLUGINS_DIR (по умолчанию C:/tztmp/userplugins; list.json = [[имя, тип, url], ...]; файл <имя>.js — кэш, чтобы повторные
// запуски были одинаковыми; нет файла — качаем с настоящего адреса). Проверяем: ошибок из НАШИХ файлов нет; главная с рядами;
// стрелки двигают фокус; ОК на карточке открывает карточку; на карточке есть «Смотреть»; Назад возвращает; раздел «Sunic Apps»
// в настройках открывается и закрывается Назад. Прогон без плагинов (базовый) — чтобы отличить сбой сети от сбоя плагина.
async function userPluginsRun(look, urls, label, vw) {
    const vh = vw === 1920 ? 1080 : 720;
    const ctx = await browser.newContext({ viewport: { width: vw, height: vh }, locale: 'ru-RU' });
    const page = await ctx.newPage();
    const res = { plugin: label, look, size: vw + 'x' + vh, ok: true, issues: [], ours: [], pluginErrors: [], warnings: [], steps: {} };
    const bad = t => { res.ok = false; res.issues.push(t); };
    const cache = new Map(urls.map(u => [u.url.split('?')[0], u]));
    await ctx.route(url => cache.has(url.href.split('?')[0]), route => {
        const u = cache.get(route.request().url().split('?')[0]);
        route.fulfill({ status: 200, contentType: 'application/javascript; charset=utf-8', body: u.body });
    });
    page.on('pageerror', e => {
        const st = String(e.stack || e.message), line = st.split('\n').slice(0, 3).join(' | ');
        if (OURS.test(st)) res.ours.push(line.slice(0, 400)); else res.pluginErrors.push(line.slice(0, 200));
    });
    page.on('console', m => { if (m.type() === 'error') { const l = m.location() || {}; if (OURS.test(l.url || '')) res.ours.push(('console: ' + m.text()).slice(0, 300)); } });
    const sig = () => page.evaluate(() => { const f = document.querySelector('.selector.focus'); if (!f) return ''; const r = f.getBoundingClientRect();
        return (String(f.className) + '|' + (f.textContent || '').trim().slice(0, 25) + '|' + Math.round(r.left) + ',' + Math.round(r.top)); });
    const st = () => page.evaluate(() => ({ ctrl: (Lampa.Controller.enabled() || {}).name, comp: ((Lampa.Activity.active() || {}).component) || '',
        settings: /^settings/.test((Lampa.Controller.enabled() || {}).name || '') }));
    try {
        const list = urls.map(u => ({ url: u.url, status: 1, name: u.name, author: '@user' }));
        await page.addInitScript(([l, lk]) => { try { localStorage.setItem('bs_gh_update', 'false'); localStorage.setItem('bs_look_asked', '1');
            if (lk === 'stream') localStorage.setItem('bs_home_style', 'stream'); else localStorage.removeItem('bs_home_style');
            if (l.length) localStorage.setItem('plugins', JSON.stringify(l)); } catch (e) {} }, [list, look]);
        await page.goto(base + 'index.html');
        // 1. главная с рядами
        const up = await page.waitForFunction(() => document.querySelectorAll('.activity--active .card').length > 3, null, { timeout: 75000 }).then(() => true, () => false);
        if (!up) { bad('главная: карточек нет за 75 с'); return res; }
        await page.waitForTimeout(5000);
        const home = await page.evaluate(() => { const a = document.querySelector('.activity--active');
            return { rows: a.querySelectorAll('.items-line').length, cards: a.querySelectorAll('.card').length, stream: document.body.classList.contains('bs-stream'),
                style: (document.body.className.match(/bs-style-\w+/) || [''])[0], hero: !!a.querySelector('.bs-sh--home, .bs-hero'),
                plugins: Lampa.Plugins ? Lampa.Plugins.loaded().length : -1, failed: Lampa.Plugins ? Lampa.Plugins.errors() : [] }; });
        res.steps.home = home;
        if (home.rows < 1) bad('главная: нет рядов (rows=' + home.rows + ')');
        if (look === 'stream' && !home.stream) bad('«Стрим» не включился (body без bs-stream)');
        if (look === 'lampa' && home.stream) bad('«Классический» вид, а body bs-stream');
        // 2. фокус двигается
        const seq = [await sig()];
        for (const k of ['ArrowRight', 'ArrowDown', 'ArrowDown', 'ArrowRight']) { await page.keyboard.press(k); await page.waitForTimeout(900); seq.push(await sig()); }
        res.steps.focus = seq;
        if (!seq.some(x => x)) bad('фокус: нигде нет .selector.focus');
        else if (new Set(seq).size < 2) bad('фокус: стрелки не двигают фокус (' + seq[0] + ')');
        else if (!seq[seq.length - 1]) bad('фокус потерян после стрелок');
        // 3. ОК на карточке в фокусе (если фокус на карточке) — открывается карточка, Назад возвращает
        const cardFocus = () => page.evaluate(() => { const f = document.querySelector('.selector.focus'); return !!f && f.classList.contains('card') && !f.classList.contains('full-episode--shot'); });
        let onCard = await cardFocus();
        for (let i = 0; i < 3 && !onCard; i++) { await page.keyboard.press('ArrowUp'); await page.waitForTimeout(800); onCard = await cardFocus(); }
        if (onCard) {
            await page.keyboard.press('Enter'); await page.waitForTimeout(6000);
            let s = await st();
            if (s.comp !== 'full') bad('ОК на карточке в фокусе не открыл карточку (на экране ' + s.comp + ', ' + s.ctrl + ')');
            else { await page.keyboard.press('Backspace'); await page.waitForTimeout(2500); s = await st(); if (s.comp === 'full') bad('Назад с карточки (ОК с главной) не вернул на главную'); }
        } else res.warnings.push('фокус не на карточке — Enter на карточке не проверен');
        // 4. карточка фильма: «Смотреть»
        await page.evaluate(() => Lampa.Activity.push({ url: '', component: 'full', id: 550, method: 'movie', card: { id: 550, title: 'Бойцовский клуб', source: 'tmdb' }, source: 'tmdb' }));
        await page.waitForFunction(() => !!document.querySelector('.activity--active .full-start-new__buttons .selector, .activity--active .full-start__buttons .selector'), null, { timeout: 25000 }).catch(() => {});
        await page.waitForTimeout(4000);
        const full = await page.evaluate(() => { const a = document.querySelector('.activity--active'), b = a && a.querySelector('.full-start-new__buttons, .full-start__buttons');
            return { sf: !!(a && a.querySelector('.bs-sf')), btns: b ? [...b.children].filter(e => e.offsetWidth).map(e => (String(e.className).match(/bs-watch|button--play|view--online|bs-sf-play|button--book|bs-sf-like|button--options/g) || []).join('+') || String(e.className).slice(0, 20)) : [],
                comp: (Lampa.Activity.active() || {}).component, ctrl: (Lampa.Controller.enabled() || {}).name }; });
        res.steps.full = full;
        if (!full.btns.length) bad('карточка фильма: кнопок нет (TMDB или плагин сломал разметку; comp=' + full.comp + ')');
        else {
            if (look === 'stream' && !full.sf) bad('карточка фильма не в виде «Стрима» (нет .bs-sf)');
            if (!full.btns.some(c => /bs-watch|button--play|view--online|bs-sf-play/.test(c))) bad('на карточке нет «Смотреть»: ' + full.btns.join(', '));
        }
        await page.keyboard.press('ArrowDown'); await page.waitForTimeout(500);
        await page.keyboard.press('Backspace'); await page.waitForTimeout(3000);
        const s2 = await st();
        res.steps.afterBack = s2;
        if (s2.comp === 'full') bad('Назад с карточки не вернул на главную (comp=full, ctrl=' + s2.ctrl + ')');
        // 5. раздел «Sunic Apps» в настройках
        await page.evaluate(() => { try { Lampa.Controller.toggle('content'); } catch (e) {} Lampa.Settings.create('bs_apps', { onBack: () => Lampa.Controller.toggle('content') }); });
        await page.waitForTimeout(1500);
        const sect = await page.evaluate(() => { const b = document.querySelector('.settings__body'), sel = b ? [...b.querySelectorAll('.selector')].filter(e => !e.classList.contains('hide')) : [];
            return { names: sel.map(e => e.getAttribute('data-name') || e.getAttribute('data-component') || ''), open: !!b && (Lampa.Controller.enabled() || {}).name === 'settings_component', ctrl: (Lampa.Controller.enabled() || {}).name }; });
        res.steps.settings = { open: sect.open, ctrl: sect.ctrl, n: sect.names.length, first: sect.names.slice(0, 3) };
        if (!sect.open || sect.names.indexOf('bs_go_bs_player') < 0) bad('раздел «Sunic Apps»: не открылся или нет пунктов (' + JSON.stringify(sect).slice(0, 160) + ')');
        await page.keyboard.press('ArrowDown'); await page.waitForTimeout(400);
        await page.keyboard.press('Backspace'); await page.waitForTimeout(1500);
        const s3 = await st();
        res.steps.afterSettingsBack = s3;
        if (s3.settings) bad('Назад из «Sunic Apps» не закрыл настройки (ctrl=' + s3.ctrl + ')');
        await page.keyboard.press('ArrowRight'); await page.waitForTimeout(600);
        if (!(await sig())) bad('после настроек фокус потерян');
        if (res.ours.length) bad('ошибки из наших файлов: ' + res.ours.length + ' — ' + res.ours[0]);
    } catch (e) {
        bad('проверка упала: ' + e.message.split('\n')[0]);
    } finally {
        await ctx.close();
    }
    return res;
}
async function userPluginsMain() {
    const arg = n => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : ''; };
    const DIR = process.env.USER_PLUGINS_DIR || 'C:/tztmp/userplugins';
    const list = JSON.parse(fs.readFileSync(fs.existsSync(path.join(DIR, 'list.json')) ? path.join(DIR, 'list.json') : path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'user-plugins.json'), 'utf8'));
    const only = arg('--only') ? arg('--only').split(',') : null;
    const looks = arg('--look') ? [arg('--look')] : ['stream', 'lampa'];
    const sizes = (arg('--sizes') || '1920').split(',').map(Number);
    const items = [];
    for (const [name, kind, url] of list) {
        if (only && only.indexOf(name) < 0) continue;
        const f = path.join(DIR, name + '.js');
        if (!fs.existsSync(f)) {
            try { const r = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(30000) }); if (!r.ok) throw new Error('HTTP ' + r.status); fs.writeFileSync(f, await r.text()); }
            catch (e) { report.warnings.push('плагин ' + name + ': не скачался (' + e.message + ') — пропущен'); continue; }
        }
        items.push({ name, kind, url, body: fs.readFileSync(f, 'utf8') });
    }
    const out = report.userPlugins = [];
    const one = async (look, group, label, w) => {
        let r = await userPluginsRun(look, group, label, w);
        if (!r.ok && r.issues.some(i => /crashed|Target closed/.test(i))) r = await userPluginsRun(look, group, label, w);   // упала вкладка Chromium (память раннера), не плагин
        out.push(r);
        process.stderr.write('[user-plugins] ' + look + ' ' + w + ' ' + label + ': ' + (r.ok ? 'OK' : 'FAIL — ' + r.issues.join(' ; ')) + (r.pluginErrors.length ? ' (ошибок самих плагинов: ' + r.pluginErrors.length + ')' : '') + '\n');
        if (!r.ok) fail('плагин ' + label + ' / ' + look + ' / ' + w + ': ' + r.issues.join(' ; '));
    };
    for (const w of sizes) for (const look of looks) {
        await one(look, [], '(без плагинов)', w);
        for (const it of items) await one(look, [it], it.name, w);
        if (process.argv.includes('--all-together') || !only) await one(look, items, 'ВСЕ ВМЕСТЕ (' + items.length + ')', w);
    }
}
if (process.argv.includes('--user-plugins-only')) {
    try { await userPluginsMain(); } catch (e) { fail('сторонние плагины: проверка упала: ' + e.message); }
    await browser.close(); server.close(); report.ok = !report.problems.length;
    const o = JSON.stringify(report, null, 1);
    if (REPORT) fs.writeFileSync(REPORT, o); else console.log(o);
    process.exit(report.ok ? 0 : 1);
}

if (process.argv.includes('--focus-only')) {
    for (const w of [1920, 1280]) { try { await streamFocus(w); } catch (e) { fail('«Стрим» фокус и отступы ' + w + ': проверка упала: ' + e.message); } }
    await browser.close(); server.close(); report.ok = !report.problems.length; console.log(JSON.stringify(report, null, 1)); process.exit(report.ok ? 0 : 1);
}

// «Стрим», карточка: пустая полоса между кнопками и «Похожим» (владелец 2026-12-03, фото с ТВ, 2.4.19: «Агенты Щ.И.Т.»,
// «Разведка» — около 1/6 экрана, только кадр). «Похожее» стоит сразу под кнопками (зазор ≤ 48 px при 1920, ≤ 32 px при 1280);
// кнопки не выходят за правый край (у «Разведки» закладка была срезана). Фильм и сериал, короткое и длинное описание.
const GAP_CASES = [
    { title: 'Интерстеллар', id: 157336, method: 'movie' },
    { title: 'Агенты «Щ.И.Т.»', id: 1403, method: 'tv' },
    { title: 'Во все тяжкие', id: 1396, method: 'tv' },
    { title: 'Начало', id: 27205, method: 'movie' }];
async function streamCardGap(width) {
    const height = width === 1920 ? 1080 : 720, name = '«Стрим» карточка без пустой полосы ' + width + '×' + height;
    const maxGap = width === 1920 ? 48 : 32;
    const bctx = await browser.newContext({ viewport: { width, height }, locale: 'ru-RU' });
    const page = await bctx.newPage();
    page.on('pageerror', e => { const s = String(e.stack || e.message); if (OURS.test(s)) report.ourErrors.push(s.split('\n').slice(0, 3).join(' | ')); });
    const rep = report['streamCardGap_' + width] = [];
    try {
        await page.addInitScript(() => { try { localStorage.setItem('bs_gh_update', 'false'); localStorage.setItem('bs_look_asked', '1'); localStorage.removeItem('bs_upd'); localStorage.setItem('bs_beta', 'true'); localStorage.setItem('bs_home_style', 'stream'); } catch (e) {} });
        await page.goto(base + 'index.html');
        const up = await page.waitForFunction(() => document.querySelectorAll('.activity--active .card').length > 3, null, { timeout: 90000 }).then(() => true, () => false);
        if (!up) return report.warnings.push(name + ': карточки главной не появились за 90 с — не проверено');
        await page.waitForTimeout(3000);
        for (const c of GAP_CASES) {
            await page.evaluate(c => Lampa.Activity.push({ url: '', component: 'full', id: c.id, method: c.method, card: { id: c.id, title: c.title, name: c.title, source: 'tmdb' }, source: 'tmdb' }), c);
            const ok = await page.waitForFunction(() => !!document.querySelector('.activity--active .bs-sf .bs-sf__sim .bs-sf__tile'), null, { timeout: 20000 }).then(() => true, () => false);
            await page.waitForTimeout(3500);   // логотип ядра/плагина и наш из TMDB приходят в разное время
            if (!ok) { report.warnings.push(name + ': ' + c.title + ' — карточка или «Похожее» не появились (TMDB?) — не проверено'); await page.keyboard.press('Backspace'); await page.waitForTimeout(1500); continue; }
            const m = await page.evaluate(() => {
                // у сериала под кнопками ещё строка источника (задача 12) — полосу меряем от нижнего из них
                const a = document.querySelector('.activity--active'), btns = [...a.querySelectorAll('.full-start-new__buttons .selector, .bs-sf__play .selector')].filter(b => b.offsetWidth);
                const sim = a.querySelector('.bs-sf__sim .bs-sf__simtitle') || a.querySelector('.bs-sf__sim'), title = a.querySelector('.full-start-new__title');
                const bb = btns.map(b => b.getBoundingClientRect()), bottom = Math.max(...bb.map(r => r.bottom)), right = Math.max(...bb.map(r => r.right));
                const s = sim.getBoundingClientRect(), tile = a.querySelector('.bs-sf__tile').getBoundingClientRect(), t = title ? title.getBoundingClientRect() : null;
                return { gap: Math.round(s.top - bottom), right: Math.round(right), tileBottom: Math.round(tile.bottom), titleTop: t ? Math.round(t.top) : null, logo: !!(title && title.querySelector('img')), logos: title ? [...title.querySelectorAll('img')].filter(i => i.offsetWidth && getComputedStyle(i).display !== 'none').length : 0,
                    descr: ((a.querySelector('.bs-sf__info') || {}).textContent || '').length,
                    fDescr: parseFloat(getComputedStyle(a.querySelector('.bs-sf__descr') || a).fontSize), fTile: parseFloat(getComputedStyle(a.querySelector('.bs-sf__tilename') || a).fontSize),
                    fBox: a.querySelector('.bs-sf__box') ? parseFloat(getComputedStyle(a.querySelector('.bs-sf__box')).fontSize) : 99,
                    dx: Math.round(tile.left - Math.min(...bb.map(r => r.left))) };
            });
            m.title = c.title; rep.push(m);
            if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'gap-' + c.id + '-' + width + '.png') });
            if (m.gap > maxGap) fail(name + ': ' + c.title + ' — пустая полоса ' + m.gap + ' px между кнопками и «Похожим» (можно ≤ ' + maxGap + ')');
            // правило 25 (CLAUDE.md): текст ≥ 28 px при 1920 / ≥ 19 при 1280, мелкое ≥ 24 / ≥ 16
            const big = width === 1920 ? 28 : 19, small = width === 1920 ? 24 : 16;
            if (m.fDescr < big - 0.5) fail(name + ': ' + c.title + ' — описание ' + m.fDescr + ' px (можно ≥ ' + big + ')');
            if (m.fTile < small - 0.5 || m.fBox < small - 0.5) fail(name + ': ' + c.title + ' — мелкий текст: подписи «Похожего» ' + m.fTile + ' px, значок ' + m.fBox + ' px (можно ≥ ' + small + ')');
            if (Math.abs(m.dx) > 8) fail(name + ': ' + c.title + ' — «Похожее» не по левому краю кнопок (' + m.dx + ' px)');
            if (m.logos > 1) fail(name + ': ' + c.title + ' — в названии ' + m.logos + ' логотипа (ядро/плагин и наш из TMDB)');
            if (m.gap < 0) fail(name + ': ' + c.title + ' — «Похожее» налезает на кнопки (' + m.gap + ' px)');
            if (m.right > width * 0.95) fail(name + ': ' + c.title + ' — кнопки заходят в безопасную зону у правого края (' + m.right + ' из ' + width + ' px, можно ≤ ' + Math.round(width * 0.95) + ')');
            if (m.tileBottom > height) fail(name + ': ' + c.title + ' — «Похожее» ниже края экрана на первом экране (' + m.tileBottom + ' из ' + height + ')');
            if (m.titleTop !== null && m.titleTop < 0) fail(name + ': ' + c.title + ' — название выше края экрана (' + m.titleTop + ')');
            await page.keyboard.press('Backspace'); await page.waitForTimeout(1500);
        }
    } finally {
        await bctx.close();
    }
}
if (process.argv.includes('--light-only')) {
    for (const w of [1280, 1920]) { try { await streamLight(w); } catch (e) { fail('«Стрим» лёгкая карточка ' + w + ': проверка упала: ' + e.message); } }
    await browser.close(); server.close(); report.ok = !report.problems.length; console.log(JSON.stringify(report, null, 1)); process.exit(report.ok ? 0 : 1);
}
if (process.argv.includes('--card-gap-only')) {
    for (const w of [1280, 1920]) { try { await streamCardGap(w); } catch (e) { fail('«Стрим» карточка без пустой полосы ' + w + ': проверка упала: ' + e.message); } }
    await browser.close(); server.close(); report.ok = !report.problems.length; console.log(JSON.stringify(report, null, 1)); process.exit(report.ok ? 0 : 1);
}

// «Стрим», карточка: кнопки не налезают друг на друга в фокусе (владелец 2026-12-03, фото с ТВ: кнопка в фокусе
// увеличивалась, её рамка касалась соседней). Фильм, сериал без просмотра и начатый сериал (bs_resume): ОК-фокус по очереди
// на каждую кнопку ряда и строку источника; видимый прямоугольник фокуса — с увеличением и рамкой (box-shadow наружу) —
// до каждой соседней кнопки не меньше 8 px; ничто не обрезано (focusCheck). 1920×1080 и 1280×720.
// Вид D (владелец 2026-12-03, как в Google TV): кнопка в фокусе — белая «таблетка» (слой ::before), рост 1.1, без рамки и тени;
// выросшая кнопка (getBoundingClientRect — уже с ростом) не ближе 8 px к соседям. Подпись читается весь переход фокуса
// (_docs/review-2.4.20/3-motion.md, п. 5): переходы кнопки ставим на паузу и смотрим цвет подписи и заливку на 0…160 мс.
// Задача 12: у сериала главная кнопка «Смотреть 1 сезон, 1 серия» / «Продолжить N сезон, M серия», «Все серии», строка
// источника под кнопками. --card-buttons-only
const BTN_CASES = [
    { title: 'Начало', id: 27205, method: 'movie', kind: 'фильм, не смотрели', film: true, want: /^Смотреть$/ },
    // владелец 2026-12-04: начатый фильм — «Продолжить» с остатком и строка источника, как у сериала
    { title: 'Дюна: Часть вторая', id: 693134, method: 'movie', kind: 'фильм, начат', film: true, want: /^Продолжить\s*осталось 1 ч 40 мин$/, chip: /^Z01 · Дубляж · 1080p/ },
    { title: 'Агенты «Щ.И.Т.»', id: 1403, method: 'tv', kind: 'сериал, не смотрели', want: /^Смотреть\s*1 сезон, 1 серия$/ },
    { title: 'Во все тяжкие', id: 1396, method: 'tv', kind: 'сериал, начат', want: /^Продолжить\s*2 сезон, 3 серия$/, chip: /^Z01 · LostFilm · 1080p/, left: /^Осталось 37 мин$/ }];
const BTN_GAP = 8, BTN_SCALE = 1.1, BTN_CONTRAST = 3, BTN_CONTRAST_80 = 4.5, BTN_T_IN = [0, 6, 11, 13, 17, 33, 50, 80, 120, 160], BTN_T_OUT = [0, 17, 33, 35, 50, 80, 120, 160];
async function streamCardButtons(width) {
    const height = width === 1920 ? 1080 : 720, name = '«Стрим» кнопки карточки в фокусе ' + width + '×' + height;
    const bctx = await browser.newContext({ viewport: { width, height }, locale: 'ru-RU' });
    const page = await bctx.newPage();
    page.on('pageerror', e => { const s = String(e.stack || e.message); if (OURS.test(s)) report.ourErrors.push(s.split('\n').slice(0, 3).join(' | ')); });
    const rep = report['streamCardButtons_' + width] = [];
    try {
        await page.addInitScript(() => { try {
            localStorage.setItem('bs_gh_update', 'false'); localStorage.setItem('bs_look_asked', '1'); localStorage.removeItem('bs_upd'); localStorage.setItem('bs_beta', 'true'); localStorage.setItem('bs_home_style', 'stream');
            localStorage.setItem('bs_resume', JSON.stringify([{ card: { id: 1396, name: 'Во все тяжкие', original_name: 'Breaking Bad', first_air_date: '2008-01-20' }, mt: 'tv', s: 2, e: 3, pos: 600, dur: 2820, at: Date.now() - 60000, done: false, src: 'z01', voice: 'LostFilm', q: '1080p' },
                { card: { id: 693134, title: 'Дюна: Часть вторая', original_title: 'Dune: Part Two', release_date: '2024-02-27' }, mt: 'movie', s: 0, e: 0, pos: 3000, dur: 9000, at: Date.now() - 120000, done: false, src: 'z01', voice: 'Дубляж', q: '1080p' }]));
        } catch (e) {} });
        await page.goto(base + 'index.html');
        const up = await page.waitForFunction(() => document.querySelectorAll('.activity--active .card').length > 3, null, { timeout: 90000 }).then(() => true, () => false);
        if (!up) return report.warnings.push(name + ': карточки главной не появились за 90 с — не проверено');
        await page.waitForTimeout(3000);
        for (const c of BTN_CASES) {
            await page.evaluate(c => Lampa.Activity.push({ url: '', component: 'full', id: c.id, method: c.method, card: { id: c.id, title: c.title, name: c.title, source: 'tmdb' }, source: 'tmdb' }), c);
            const ok = await page.waitForFunction(() => !!document.querySelector('.activity--active .bs-sf .full-start-new__buttons .selector'), null, { timeout: 20000 }).then(() => true, () => false);
            await page.waitForTimeout(4000);   // кнопки плагинов и наша «Смотреть» приходят позже
            if (!ok) { report.warnings.push(name + ': ' + c.title + ' — карточка не открылась (TMDB?) — не проверено'); await page.keyboard.press('Backspace'); await page.waitForTimeout(1500); continue; }
            if (c.want) {
                const lab = await page.evaluate(() => {
                    const a = document.querySelector('.activity--active'), b = a.querySelector('.bs-sf-play'), box = a.querySelector('.bs-sf__play');
                    const t = e => e && !e.classList.contains('hide') && e.offsetWidth ? e.textContent.replace(/\s+/g, ' ').trim() : '';
                    const bar = box && box.querySelector('.bs-sf__bar'), fill = bar && bar.firstElementChild;
                    return { play: t(b), chip: t(box && box.querySelector('.bs-sf__chip')), left: t(box && box.querySelector('.bs-sf__left')),
                        bar: bar && !bar.classList.contains('hide') && bar.offsetWidth ? Math.round(fill.offsetWidth / bar.offsetWidth * 100) : -1,
                        srcBtn: [...a.querySelectorAll('.full-start-new__buttons > .selector')].filter(e => e.offsetWidth && /Источник и озвучка/.test(e.textContent)).length,
                        watch: !!a.querySelector('.full-start-new__buttons > .bs-watch.selector'), eps: t(a.querySelector('.bs-sf-eps')) };
                });
                rep.push(Object.assign({ title: c.title, labels: true }, lab));
                if (!c.want.test(lab.play)) fail(name + ': ' + c.title + ' (' + c.kind + ') — главная кнопка «' + lab.play + '»');
                if (c.film) {
                    if (lab.srcBtn) fail(name + ': ' + c.title + ' — осталась кнопка «Источник и озвучка» (теперь строка источника под кнопкой)');
                    if (/Продолжить/.test(String(c.want)) ? !(lab.bar >= 30 && lab.bar <= 36) : lab.bar !== -1) fail(name + ': ' + c.title + ' — полоса просмотра ' + lab.bar + '% (ждали ' + (/Продолжить/.test(String(c.want)) ? '33' : 'без полосы') + ')');
                } else if (lab.eps !== 'Все серии') fail(name + ': ' + c.title + ' — вторая кнопка «' + lab.eps + '», нужна «Все серии»');
                if (lab.watch) fail(name + ': ' + c.title + ' — осталась вторая «Смотреть» (bs-watch) в наборе пульта');
                if (c.chip && !c.chip.test(lab.chip)) fail(name + ': ' + c.title + ' — строка источника «' + lab.chip + '»');
                if (!c.chip && !/^Источник: автоматически/.test(lab.chip)) fail(name + ': ' + c.title + ' — строка источника «' + lab.chip + '», нужна «Источник: автоматически ▾»');
                if (c.left && !c.left.test(lab.left)) fail(name + ': ' + c.title + ' — под кнопками «' + lab.left + '»');
            }
            const n = await page.evaluate(() => [...document.querySelectorAll('.activity--active .full-start-new__buttons .selector, .activity--active .bs-sf__play .selector')].filter(e => e.offsetWidth).length);
            for (let i = 0; i < n; i++) {
                // кнопка уже в фокусе (первая при открытии карточки) — сначала уводим фокус, иначе перехода не будет
                await page.evaluate(([i, n]) => { const a = document.querySelector('.activity--active'), st = a.querySelector('.full-start-new'), all = [...a.querySelectorAll('.full-start-new__buttons .selector, .bs-sf__play .selector')].filter(e => e.offsetWidth);
                    if (all[i].classList.contains('focus')) { Lampa.Controller.collectionSet(st); Lampa.Controller.collectionFocus(all[(i + 1) % n], st); } }, [i, n]);
                await page.waitForTimeout(300);
                const tr = await page.evaluate(([i, TIN, TOUT]) => {
                    const a = document.querySelector('.activity--active'), st = a.querySelector('.full-start-new');
                    const el = [...a.querySelectorAll('.full-start-new__buttons .selector, .bs-sf__play .selector')].filter(e => e.offsetWidth)[i];
                    const prev = a.querySelector('.selector.focus');
                    Lampa.Controller.collectionSet(st); Lampa.Controller.collectionFocus(el, st);
                    // подпись во время перехода: цвет подписи против фона кнопки (вечер .8 на ночи) с белой заливкой ::before поверх
                    const rgb = c => (String(c).match(/[\d.]+/g) || []).map(Number), mix = (top, a, bot) => top.map((v, k) => v * a + bot[k] * (1 - a));
                    const lum = c => { const f = c.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; };
                    const cr = (x, y) => { const l1 = lum(x), l2 = lum(y); return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); };
                    const probe = (el, times) => {
                        if (!el) return { props: [], at: [] };
                        const cs = getComputedStyle(el), pb = getComputedStyle(el, '::before');
                        void cs.color; void pb.opacity;
                        const an = (document.getAnimations ? document.getAnimations() : []).filter(x => x.effect && x.effect.target === el);
                        const props = an.map(x => (x.transitionProperty || x.animationName || '?') + (x.effect.pseudoElement || '')).sort();
                        an.forEach(x => x.pause());
                        const base = rgb(cs.backgroundColor), under = mix(base.slice(0, 3), base.length > 3 ? base[3] : 1, [11, 19, 38]), fill = rgb(pb.backgroundColor).slice(0, 3);
                        const at = times.map(t => {
                            an.forEach(x => { x.currentTime = t; });
                            const txt = rgb(cs.color), o = parseFloat(pb.opacity), bg = mix(fill, o, under), fg = mix(txt.slice(0, 3), txt.length > 3 ? txt[3] : 1, bg);
                            return { t, o: Math.round(o * 100) / 100, c: Math.round(cr(fg, bg) * 10) / 10 };
                        });
                        an.forEach(x => { try { x.finish(); } catch (e) {} });
                        return { props, at };
                    };
                    const out = prev && prev !== el && /full-start__button|bs-sf-btn|bs-sf__chip/.test(prev.className) ? probe(prev, TOUT) : null, into = probe(el, TIN);
                    return { props: into.props, at: into.at, out };
                }, [i, BTN_T_IN, BTN_T_OUT]);
                await page.waitForTimeout(400);                                     // переход .16 с
                const m = await page.evaluate(() => {
                    const a = document.querySelector('.activity--active'), f = a.querySelector('.selector.focus');
                    if (!f) return { none: true };
                    const cs = getComputedStyle(f), pb = getComputedStyle(f, '::before');
                    let ring = 0;
                    // рамка — у самой кнопки или у её слоя фокуса ::before (видимого: opacity > 0)
                    [cs.boxShadow, pb.content !== 'none' && parseFloat(pb.opacity) > 0.5 ? pb.boxShadow : ''].forEach(bs => (String(bs).match(/(-?[\d.]+)px\s+(-?[\d.]+)px\s+(-?[\d.]+)px\s+(-?[\d.]+)px/g) || []).forEach(s => { const q = s.split(/px\s*/).map(parseFloat); ring = Math.max(ring, (q[3] || 0) + Math.max(Math.abs(q[0]), Math.abs(q[1]))); }));
                    if (cs.outlineStyle !== 'none') ring = Math.max(ring, parseFloat(cs.outlineWidth) + Math.max(0, parseFloat(cs.outlineOffset) || 0));
                    const b = f.getBoundingClientRect(), R = { l: b.left - ring, t: b.top - ring, r: b.right + ring, b: b.bottom + ring };
                    const near = [...a.querySelectorAll('.full-start-new__buttons .selector, .bs-sf__play .selector')].filter(e => e !== f && e.offsetWidth).map(e => {
                        const r = e.getBoundingClientRect(), dx = Math.max(r.left - R.r, R.l - r.right), dy = Math.max(r.top - R.b, R.t - r.bottom);
                        return { t: (e.getAttribute('data-bs-title') || e.textContent || e.className).replace(/\s+/g, ' ').trim().slice(0, 24), gap: Math.round(Math.max(dx, dy) * 10) / 10 };
                    });
                    const min = near.reduce((x, y) => (!x || y.gap < x.gap ? y : x), null);
                    return { el: (f.getAttribute('data-bs-title') || f.textContent || f.className).replace(/\s+/g, ' ').trim().slice(0, 30), ring: Math.round(ring * 10) / 10, scale: Math.round(b.width / f.offsetWidth * 1000) / 1000, min,
                        fill: pb.content !== 'none' ? pb.backgroundColor : '', fillOp: parseFloat(pb.opacity), color: cs.color, radius: parseFloat(cs.borderTopLeftRadius), h: f.offsetHeight, w: f.offsetWidth, left: Math.round(b.left * 10) / 10, textLeft: Math.round((a.querySelector('.full-start-new__title') || f).getBoundingClientRect().left * 10) / 10 };
                });
                if (!m.none) { m.transition = tr.props; m.contrast = tr.at; m.contrastOut = tr.out && tr.out.at; }
                const fc = await focusCheck(page);
                rep.push(Object.assign({ title: c.title }, m, { issues: fc.issues }));
                if (m.none) { fail(name + ': ' + c.title + ' — кнопка ' + i + ' не получила фокус'); continue; }
                if (Math.abs(m.scale - BTN_SCALE) > 0.012) fail(name + ': ' + c.title + ' — «' + m.el + '»: рост в фокусе ' + m.scale + ' (нужно ' + BTN_SCALE + ')');
                if (m.ring > 0) fail(name + ': ' + c.title + ' — «' + m.el + '»: у кнопки в фокусе рамка / тень ' + m.ring + ' px (вид D — без рамки и свечения)');
                if (m.fill !== 'rgb(243, 245, 250)' || m.fillOp < 0.99 || m.color !== 'rgb(11, 19, 38)') fail(name + ': ' + c.title + ' — «' + m.el + '»: в фокусе не белая кнопка с тёмной подписью (заливка ' + m.fill + ' × ' + m.fillOp + ', текст ' + m.color + ')');
                if (m.radius < Math.min(m.h, m.w) / 2 - 1) fail(name + ': ' + c.title + ' — «' + m.el + '»: не «таблетка» (скругление ' + m.radius + ' px при высоте ' + m.h + ')');
                if (m.left < m.textLeft - 1.5 && m.w > m.h * 1.5) fail(name + ': ' + c.title + ' — «' + m.el + '»: в фокусе выходит левее края текста (' + m.left + ' < ' + m.textLeft + ')');
                // подпись читается весь переход: заливка проявляется (opacity), рост — transform, цвет — шагом
                if (String(tr.props) !== 'color,opacity::before,transform') fail(name + ': ' + c.title + ' — «' + m.el + '»: переходы фокуса «' + tr.props + '», нужны color (шаг), opacity слоя ::before и transform');
                const worst = tr.at.reduce((x, y) => (y.c < x.c ? y : x)), mid = tr.at.filter(x => x.t === 80)[0];
                if (worst.c < BTN_CONTRAST) fail(name + ': ' + c.title + ' — «' + m.el + '»: на ' + worst.t + '-й мс перехода контраст подписи ' + worst.c + ':1 (нужно ≥ ' + BTN_CONTRAST + ')');
                if (tr.out && tr.out.at.length) { const w = tr.out.at.reduce((x, y) => (y.c < x.c ? y : x)), md = tr.out.at.filter(x => x.t === 80)[0];
                    if (w.c < BTN_CONTRAST || md.c < BTN_CONTRAST_80) fail(name + ': ' + c.title + ' — кнопка, с которой ушёл фокус на «' + m.el + '»: контраст подписи на ' + w.t + '-й мс ' + w.c + ':1, на 80-й ' + md.c + ':1 (нужно ≥ ' + BTN_CONTRAST + ' и ≥ ' + BTN_CONTRAST_80 + ')'); }
                if (mid.c < BTN_CONTRAST_80) fail(name + ': ' + c.title + ' — «' + m.el + '»: на 80-й мс перехода контраст подписи ' + mid.c + ':1 (нужно ≥ ' + BTN_CONTRAST_80 + ')');
                if (m.min && m.min.gap < BTN_GAP) fail(name + ': ' + c.title + ' — «' + m.el + '» в фокусе: до «' + m.min.t + '» ' + m.min.gap + ' px (нужно ≥ ' + BTN_GAP + ')');
                (fc.issues || []).filter(s => /обрезан/.test(s)).forEach(s => fail(name + ': ' + c.title + ' — «' + m.el + '»: ' + s));
            }
            if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'btns-' + c.id + '-' + width + '.png') });
            await page.keyboard.press('Backspace'); await page.waitForTimeout(1500);
        }
    } finally {
        await bctx.close();
    }
}
if (process.argv.includes('--card-buttons-only')) {
    for (const w of [1920, 1280]) { try { await streamCardButtons(w); } catch (e) { fail('«Стрим» кнопки карточки в фокусе ' + w + ': проверка упала: ' + e.message); } }
    await browser.close(); server.close(); report.ok = !report.problems.length; console.log(JSON.stringify(report, null, 1)); process.exit(report.ok ? 0 : 1);
}

// «Стрим», карточка: название — всегда текстом, без логотипа-картинки (владелец 2026-12-28: «логотип вообще убери, он его
// шатает туда-сюда: при открытии большое название, потом появляется логотип, и оно уменьшается»). У фильма есть логотип
// TMDB (подменён: 800×200), через 2,5 с «ядро» кладёт свой логотип рядом с текстом, через 4 с «плагин» заменяет текст
// картинкой. Каждый кадр (requestAnimationFrame) с первого показа: в названии нет видимой картинки, текст есть, высота
// и ширина блока те же (±2 px); шрифт крупный (≥ 2 × 28 / 19 px) и жирный; название не налезает на строку сведений и
// кнопки; длинное — не больше двух строк. 1920×1080, 1280×720 и телефон 412×915. --card-title-only
const CT_LOGO = '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="200"><rect width="800" height="200" fill="#e50914"/></svg>';
async function streamCardTitle(width, height, phone) {
    const name = '«Стрим» карточка: название текстом ' + width + '×' + height, minPx = phone ? 24 : (width >= 1920 ? 56 : 37);
    const bctx = await browser.newContext(Object.assign({ viewport: { width, height }, locale: 'ru-RU' }, phone ? { hasTouch: true, isMobile: true, deviceScaleFactor: 1,
        userAgent: 'Mozilla/5.0 (Linux; Android 14; SM-S928B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36' } : {}));
    const page = await bctx.newPage();
    page.on('pageerror', e => { const s = String(e.stack || e.message); if (OURS.test(s)) report.ourErrors.push(s.split('\n').slice(0, 3).join(' | ')); });
    const rep = report['streamCardTitle_' + width + 'x' + height] = {};
    try {
        await page.route(/\/(movie|tv)\/\d+\/images\?/, route => route.fulfill({ status: 200, contentType: 'application/json',
            body: JSON.stringify({ id: 693134, logos: [{ file_path: '/bscardtitle-logo.png', iso_639_1: 'ru', width: 800, height: 200, aspect_ratio: 4 }], backdrops: [], posters: [] }) }));
        await page.route(/bscardtitle-logo\.png/, route => route.fulfill({ status: 200, contentType: 'image/svg+xml', body: CT_LOGO }));
        await page.addInitScript(() => { try {
            localStorage.setItem('bs_gh_update', 'false'); localStorage.setItem('bs_look_asked', '1'); localStorage.removeItem('bs_upd'); localStorage.setItem('bs_beta', 'true'); localStorage.setItem('bs_home_style', 'stream');
        } catch (e) {}
            window.__ts = [];
            const vis = i => { const s = getComputedStyle(i); return i.offsetWidth > 0 && i.offsetHeight > 0 && s.display !== 'none' && s.visibility !== 'hidden' && +s.opacity > 0; };
            const loop = () => { try {
                const t = window.__tsOn && document.querySelector('.activity--active .bs-sf .full-start-new__title');
                if (t) { const r = t.getBoundingClientRect(); window.__ts.push({ t: Math.round(performance.now()), h: Math.round(r.height * 10) / 10, w: Math.round(r.width * 10) / 10,
                    img: [].filter.call(t.querySelectorAll('img'), vis).length, text: (t.innerText || '').replace(/\s+/g, ' ').trim(), under: document.querySelectorAll('.activity--active .bs-sf__under').length }); }
            } catch (e) {} requestAnimationFrame(loop); };
            requestAnimationFrame(loop);
        });
        await page.goto(base + 'index.html');
        const up = await page.waitForFunction(() => document.querySelectorAll('.activity--active .card').length > 3, null, { timeout: 90000 }).then(() => true, () => false);
        if (!up) return report.warnings.push(name + ': карточки главной не появились за 90 с — не проверено');
        await page.waitForTimeout(2500);
        await page.evaluate(() => { window.__ts = []; window.__tsOn = true; Lampa.Activity.push({ url: '', component: 'full', id: 693134, method: 'movie', card: { id: 693134, title: 'Дюна: Часть вторая', source: 'tmdb' }, source: 'tmdb' }); });
        const ok = await page.waitForFunction(() => !!document.querySelector('.activity--active .bs-sf .full-start-new__title'), null, { timeout: 20000 }).then(() => true, () => false);
        if (!ok) return report.warnings.push(name + ': карточка не открылась (TMDB?) — не проверено');
        const svg = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(CT_LOGO);
        await page.waitForTimeout(2500);
        await page.evaluate(svg => { const t = document.querySelector('.activity--active .full-start-new__title'), im = document.createElement('img'); im.src = svg; t.appendChild(im); }, svg);   // как ядро
        await page.waitForTimeout(1500);
        await page.evaluate(svg => { document.querySelector('.activity--active .full-start-new__title').innerHTML = '<img src="' + svg + '">'; }, svg);                             // как плагин
        await page.waitForTimeout(2500);                                    // и проверка ядра через 1,5 с
        const ts = await page.evaluate(() => { window.__tsOn = false; return window.__ts; });
        const st = await page.evaluate(() => {
            const a = document.querySelector('.activity--active'), t = a.querySelector('.full-start-new__title'), cs = getComputedStyle(t), r = t.getBoundingClientRect();
            const box = s => { const e = a.querySelector(s); if (!e || !e.offsetWidth) return null; const b = e.getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(b.bottom), left: Math.round(b.left) }; };
            return { px: parseFloat(cs.fontSize), weight: parseInt(cs.fontWeight, 10) || (cs.fontWeight === 'bold' ? 700 : 400), lh: parseFloat(cs.lineHeight), shadow: cs.textShadow, color: cs.color,
                top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), info: box('.bs-sf__info'), meta: box('.bs-sf__meta'), btns: box('.full-start-new__buttons'), tags: box('.bs-sf__tags') };
        });
        if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'cardtitle-' + width + 'x' + height + '.png') });
        // длинное название: не больше двух строк, с многоточием, не налезает на сведения
        const lg = await page.evaluate(() => {
            const a = document.querySelector('.activity--active'), t = a.querySelector('.full-start-new__title');
            const keep = t.innerHTML;
            t.textContent = 'Очень длинное название фильма для проверки двух строк заголовка карточки фильма в Стриме';
            const cs = getComputedStyle(t), r = t.getBoundingClientRect(), i = a.querySelector('.bs-sf__info'), ir = i && i.getBoundingClientRect(), b = a.querySelector('.full-start-new__buttons'), br = b && b.getBoundingClientRect();
            const out = { h: Math.round(r.height), lh: parseFloat(cs.lineHeight), clipped: t.scrollHeight > t.clientHeight + 1, display: cs.display, clamp: cs.webkitLineClamp, top: Math.round(r.top), bottom: Math.round(r.bottom), info: ir ? Math.round(ir.top) : null, btns: br ? Math.round(br.top) : null };
            return { out, keep };
        });
        if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'cardtitle-long-' + width + 'x' + height + '.png') });
        Object.assign(rep, { frames: ts.length, first: ts[0], last: ts[ts.length - 1], style: st, long: lg.out });
        if (!ts.length) { fail(name + ': название карточки не найдено ни в одном кадре'); return; }
        const withImg = ts.filter(x => x.img), noText = ts.filter(x => !x.text), under = ts.filter(x => x.under);
        if (withImg.length) fail(name + ': в названии видна картинка-логотип (' + withImg.length + ' из ' + ts.length + ' кадров, первый на ' + (withImg[0].t - ts[0].t) + ' мс)');
        if (noText.length) fail(name + ': название без текста в ' + noText.length + ' из ' + ts.length + ' кадров');
        if (under.length) fail(name + ': под названием строка «bs-sf__under» (старый вид с логотипом)');
        const hs = ts.map(x => x.h), ws = ts.map(x => x.w), dh = Math.max.apply(null, hs) - Math.min.apply(null, hs), dw = Math.max.apply(null, ws) - Math.min.apply(null, ws);
        rep.dh = dh; rep.dw = dw;
        if (dh > 2 || dw > 2) fail(name + ': блок названия меняет размер (высота ' + Math.min.apply(null, hs) + '…' + Math.max.apply(null, hs) + ', ширина ' + Math.min.apply(null, ws) + '…' + Math.max.apply(null, ws) + ' px)');
        if (st.px < minPx) fail(name + ': название ' + st.px + ' px (нужно ≥ ' + minPx + ')');
        if (st.weight < 700) fail(name + ': название не жирное (' + st.weight + ')');
        if (!st.shadow || st.shadow === 'none') fail(name + ': у названия нет тени — плохо читается на светлом кадре');
        const below = [st.info, st.meta, st.btns].filter(Boolean);
        below.forEach(b => { if (st.bottom > b.top + 1) fail(name + ': название налезает на блок ниже (низ ' + st.bottom + ' > ' + b.top + ')'); });
        if (st.tags && st.tags.bottom > st.top + 1) fail(name + ': плашки над названием налезают на него');
        if (st.top < 0 || st.right > width + 1) fail(name + ': название за краем экрана (' + st.top + ', ' + st.right + ')');
        const L = lg.out;
        if (L.h > L.lh * 2 + 2) fail(name + ': длинное название выше двух строк (' + L.h + ' px при строке ' + L.lh + ')');
        // Chrome новых версий показывает -webkit-box с line-clamp как flow-root
        if (!L.clipped || !/box|flow-root/.test(L.display) || String(L.clamp) !== '2') fail(name + ': длинное название не обрезано многоточием на 2-й строке (display ' + L.display + ', line-clamp ' + L.clamp + ')');
        if (L.info !== null && L.bottom > L.info + 1) fail(name + ': длинное название налезает на сведения (' + L.bottom + ' > ' + L.info + ')');
        if (L.btns !== null && L.bottom > L.btns + 1) fail(name + ': длинное название налезает на кнопки');
    } finally {
        await bctx.close();
    }
}
// «Стрим», кнопка «Главная» наверху карточки и «Хронологии» (владелец 2026-12-28: «поставь в каждой карточке на главный
// экран наверху, чтоб пользователь сам поднимал пультом и возвращал» — после нескольких фильмов подряд люди терялись в
// «Назад»). Как телевизор (BS_UA=tv). Главная → вкладка «Новый год» (нет — любая сервиса) → «Звёздные войны IV» →
// «Хронология» (там: вверх с переключателя — на «Главную», вниз — обратно) → фильм со схемы → фильм из «Похожего». Вверх с
// кнопок — фокус на «Главную»; ещё вверх — фокус там же; вниз — снова кнопки; ОК — история экранов — одна главная, та же
// (и та же вкладка), фокус на главной, без вопроса «Выйти?». Кнопка: в безопасной зоне, над плашками и названием, не
// налезает на них, текст ≥ 28 / 19 px, кольцо фокуса ≥ 4 px. При 1280 ОК — с «Хронологии». Телефон: касание. --card-home-only
async function streamCardHome(width, height, phone) {
    const name = '«Стрим» кнопка «Главная» ' + width + '×' + height, minPx = phone ? 13 : (width >= 1920 ? 28 : 19);
    const bctx = await browser.newContext(Object.assign({ viewport: { width, height }, locale: 'ru-RU' }, phone ? { hasTouch: true, isMobile: true, deviceScaleFactor: 1,
        userAgent: 'Mozilla/5.0 (Linux; Android 14; SM-S928B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36' } : {}));
    const page = await bctx.newPage();
    page.on('pageerror', e => { const s = String(e.stack || e.message); if (OURS.test(s)) report.ourErrors.push(s.split('\n').slice(0, 3).join(' | ')); });
    const rep = report['streamCardHome_' + width + 'x' + height] = {};
    const shot = async n => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'cardhome-' + n + '-' + width + 'x' + height + '.png') }); };
    const st = () => page.evaluate(() => {
        const a = document.querySelector('.activity--active'), f = a && a.querySelector('.selector.focus');
        return { ctrl: (Lampa.Controller.enabled() || {}).name, comp: (Lampa.Activity.active() || {}).component, n: (Lampa.Activity.all() || []).length,
            cls: f ? String(f.className) : '', text: f ? f.textContent.trim().replace(/\s+/g, ' ').slice(0, 50) : '' };
    });
    const key = async (k, ms) => { await page.keyboard.press(k); await page.waitForTimeout(ms || 500); return st(); };
    const isHome = s => /\bbs-(sf|chr)-home\b/.test(s.cls);
    // кнопка «Главная» на активном экране: место, шрифт, кольцо фокуса, наезды на плашки / название / шапку
    const look = () => page.evaluate(() => {
        const a = document.querySelector('.activity--active'), b = a && a.querySelector('.bs-sf-home,.bs-chr-home');
        if (!b || !b.offsetWidth) return null;
        const R = e => { const r = e.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom) }; };
        const t = b.querySelector('span'), bf = getComputedStyle(b, ':before'), cs = getComputedStyle(b);
        const hit = [];
        const br = b.getBoundingClientRect();
        a.querySelectorAll('.bs-sf__tags,.full-start-new__title,.bs-sf__info,.full-start-new__buttons,.bs-chr__kick,.bs-chr__title,.bs-chr__toggle .selector,.bs-chr__map .bs-chr__node').forEach(e => {
            if (!e.offsetWidth) return;
            const q = e.getBoundingClientRect();
            if (br.left < q.right - 1 && q.left < br.right - 1 && br.top < q.bottom - 1 && q.top < br.bottom - 1) hit.push(e.className.split(' ')[0]);
        });
        const tags = a.querySelector('.bs-sf__tags'), title = a.querySelector('.full-start-new__title');
        return { box: R(b), px: t ? parseFloat(getComputedStyle(t).fontSize) : 0, text: (b.textContent || '').trim(), svg: !!b.querySelector('svg'),
            ring: parseFloat(bf.borderTopWidth) || 0, ringColor: bf.borderTopColor, focus: b.classList.contains('focus'), fillOp: +bf.opacity, transition: cs.transitionProperty,
            color: cs.color, fill: bf.backgroundColor,
            hit: hit, above: tags && tags.offsetWidth ? br.bottom <= tags.getBoundingClientRect().top + 1 : (title && !a.querySelector('.bs-chr') ? br.bottom <= title.getBoundingClientRect().top + 1 : true),
            vw: innerWidth, vh: innerHeight };
    });
    const checkLook = (L, where) => {
        if (!L) return fail(name + ' (' + where + '): кнопки «Главная» нет');
        rep[where] = L;
        if (L.text !== 'Главная') fail(name + ' (' + where + '): подпись «' + L.text + '», нужна «Главная»');
        if (!L.svg) fail(name + ' (' + where + '): нет значка');
        if (L.px < minPx) fail(name + ' (' + where + '): подпись ' + L.px + ' px (нужно ≥ ' + minPx + ')');
        if (L.hit.length) fail(name + ' (' + where + '): налезает на ' + L.hit.join(', '));
        if (!L.above) fail(name + ' (' + where + '): не над плашками / названием');
        if (!phone) {
            const sx = L.vw * 0.05 - 1, sy = L.vh * 0.05 - 1;
            if (L.box.l < sx || L.box.t < sy) fail(name + ' (' + where + '): вне безопасной зоны 5 % (' + L.box.l + ', ' + L.box.t + ')');
        } else if (L.box.l < 0 || L.box.t < 0) fail(name + ' (' + where + '): за краем экрана');
        if (phone && L.box.b - L.box.t < 40) fail(name + ' (' + where + '): кнопка ниже 40 px — трудно попасть пальцем');
        // в фокусе подпись тёмная на белой заливке (контраст ≥ 4.5 : 1), без фокуса — светлая на тёмной
        const rgb = c => (String(c).match(/[\d.]+/g) || [0, 0, 0]).map(Number);
        const lum = c => { const v = rgb(c).slice(0, 3).map(x => { x /= 255; return x <= .03928 ? x / 12.92 : Math.pow((x + .055) / 1.055, 2.4); }); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
        if (L.focus && L.fillOp > 0.5) {
            const k = (Math.max(lum(L.color), lum(L.fill)) + .05) / (Math.min(lum(L.color), lum(L.fill)) + .05);
            L.contrast = +k.toFixed(2);
            if (k < 4.5) fail(name + ' (' + where + '): подпись в фокусе не читается (' + L.color + ' на ' + L.fill + ', ' + k.toFixed(2) + ' : 1)');
        }
        if (/\b(left|top|width|height|margin|padding|all)\b/.test(L.transition)) fail(name + ' (' + where + '): анимируется не transform/opacity: ' + L.transition);
    };
    try {
        await page.addInitScript(() => { try {
            localStorage.setItem('bs_gh_update', 'false'); localStorage.setItem('bs_look_asked', '1'); localStorage.removeItem('bs_upd'); localStorage.setItem('bs_beta', 'true'); localStorage.setItem('bs_home_style', 'stream');
        } catch (e) {} });
        await page.goto(base + 'index.html');
        const up = await page.waitForFunction(() => document.querySelectorAll('.activity--active .card').length > 3, null, { timeout: 90000 }).then(() => true, () => false);
        if (!up) return report.warnings.push(name + ': карточки главной не появились за 90 с — не проверено');
        await page.waitForTimeout(2500);
        // вкладка «Новый год» (есть в «Моих сервисах») — иначе первая вкладка сервиса
        const tab = await page.evaluate(() => {
            const tabs = [...document.querySelectorAll('.activity--active .bs-tab[data-tab]')].map(t => String(t.getAttribute('data-tab')).replace(/^tab:/, ''));
            const id = tabs.indexOf('ny') >= 0 ? 'ny' : tabs.filter(t => t && t !== 'all' && t !== 'mine' && !/^sec_/.test(t))[0] || '';
            if (id) BSStream._svc.go(id, '', '');
            return { id, tabs };
        });
        rep.tab = tab;
        if (tab.id) await page.waitForFunction(id => (Lampa.Activity.active() || {}).bs_svc === id, tab.id, { timeout: 20000 }).catch(() => {});
        await page.waitForTimeout(1500);
        const home0 = await page.evaluate(() => { const a = Lampa.Activity.active(); a.__bsHomeMark = 1; return { comp: a.component, svc: a.bs_svc || '', source: a.source, n: Lampa.Activity.all().length }; });
        rep.home0 = home0;
        if (tab.id && home0.svc !== tab.id) report.warnings.push(name + ': вкладка «' + tab.id + '» не включилась (' + home0.svc + ')');
        const openCard = async (id, title) => {
            await page.evaluate(o => Lampa.Activity.push({ url: '', component: 'full', id: o.id, method: 'movie', card: { id: o.id, title: o.title, source: 'tmdb' }, source: 'tmdb' }), { id, title });
            return page.waitForFunction(id => { const a = Lampa.Activity.active(); return a && a.component === 'full' && String(a.id) === String(id) && !!document.querySelector('.activity--active .bs-sf .full-start-new__buttons .selector'); }, id, { timeout: 25000 }).then(() => true, () => false);
        };
        if (!await openCard(11, 'Звёздные войны: Эпизод 4 – Новая надежда')) return report.warnings.push(name + ': карточка не открылась (TMDB?) — не проверено');
        await page.waitForTimeout(2000);
        if (width === 1280 && !phone) {
            // 1280: ОК будет с «Хронологии» — кнопку на карточке смотрим здесь (место, шрифт, кольцо), вниз — обратно
            let s0 = await st();
            for (let i = 0; i < 6 && !isHome(s0); i++) s0 = await key('ArrowUp');
            if (!isHome(s0)) fail(name + ': на карточке вверх не доходит до «Главной» (фокус: ' + s0.cls + ' / ' + s0.ctrl + ')');
            else {
                const L = await look();
                checkLook(L, 'карточка');
                if (L && L.ring < 4) fail(name + ': кольцо фокуса ' + L.ring + ' px (нужно ≥ 4)');
                await shot('card');
                const d = await key('ArrowDown');
                if (isHome(d) || !/full-start__button|bs-sf-btn/.test(d.cls)) fail(name + ': вниз с «Главной» — не на кнопки (' + d.cls + ')');
            }
        }
        // «Хронология»
        const chr = await page.evaluate(() => { const b = document.querySelector('.activity--active .bs-chrono-btn'); if (!b) return false; Lampa.Controller.collectionFocus(b, b.parentNode); return true; });
        let chronoOk = false;
        if (chr) {
            await page.waitForTimeout(400);
            if (phone) await page.evaluate(() => $(document.querySelector('.activity--active .bs-chrono-btn')).trigger('hover:enter'));
            else await page.keyboard.press('Enter');
            chronoOk = await page.waitForFunction(() => document.querySelectorAll('.activity--active .bs-chr__node').length > 1 && document.querySelectorAll('.activity--active .bs-chr__mode').length > 0, null, { timeout: 30000 }).then(() => true, () => false);
        }
        if (!chronoOk) report.warnings.push(name + ': «Хронология» не открылась — её кнопка не проверена');
        else if (!phone) {
            await page.waitForTimeout(1200);
            // вверх: узел → переключатель → «Главная»
            let s = await st();
            for (let i = 0; i < 4 && !isHome(s); i++) s = await key('ArrowUp');
            rep.chronoUp = s;
            if (!isHome(s)) fail(name + ': на «Хронологии» вверх не доходит до «Главной» (фокус: ' + s.cls + ')');
            else {
                checkLook(await look(), 'хронология');
                await shot('chrono');
                const s2 = await key('ArrowUp');
                if (!isHome(s2)) fail(name + ': на «Хронологии» вверх с «Главной» увёл фокус (' + s2.cls + ' / ' + s2.ctrl + ')');
                const s3 = await key('ArrowDown');
                if (isHome(s3) || !/bs-chr__mode|bs-chr__node/.test(s3.cls)) fail(name + ': на «Хронологии» вниз с «Главной» — не к переключателю (' + s3.cls + ')');
            }
        } else {
            await page.waitForTimeout(1200);
            checkLook(await look(), 'хронология (телефон)');
            await shot('chrono');
        }
        // при 1280: ОК — с «Хронологии»
        let homeFrom = 'card';
        if (chronoOk && width === 1280 && !phone) homeFrom = 'chrono';
        else {
            if (chronoOk) {
                // фильм со схемы (не текущий)
                const id = await page.evaluate(() => {
                    const n = [...document.querySelectorAll('.activity--active .bs-chr__node:not(.bs-chr__node--here):not(.bs-chr__node--soon)')][0];
                    if (!n) return '';
                    $(n).trigger('hover:enter');
                    return n.getAttribute('data-id');
                });
                if (id) await page.waitForFunction(id => { const a = Lampa.Activity.active(); return a && a.component === 'full' && String(a.id) === String(id) && !!document.querySelector('.activity--active .bs-sf .full-start-new__buttons .selector'); }, id, { timeout: 25000 }).catch(() => {});
                await page.waitForTimeout(1500);
            }
            // фильм из «Похожего»
            const n0 = (await st()).n;
            const sim = await page.evaluate(() => { const t = document.querySelector('.activity--active .bs-sf__tile'); if (!t) return false; $(t).trigger('hover:enter'); return true; });
            if (sim) {
                await page.waitForFunction(n => Lampa.Activity.all().length > n && !!document.querySelector('.activity--active .bs-sf .full-start-new__buttons .selector'), n0, { timeout: 25000 }).catch(() => {});
                await page.waitForTimeout(1500);
            } else if (!(await openCard(1891, 'Звёздные войны: Эпизод 5 – Империя наносит ответный удар'))) return report.warnings.push(name + ': вторая карточка не открылась — не проверено');
            await page.waitForTimeout(1500);
        }
        let s = await st();
        rep.stackBefore = s.n;
        if (s.n < 3) report.warnings.push(name + ': в истории только ' + s.n + ' экрана');
        if (homeFrom === 'card') {
            if (phone) {
                const L0 = await look();
                checkLook(L0, 'карточка (телефон)');
                await shot('card');
                // касание в середину кнопки (page.tap ждёт «стабильности» и спорит с прокруткой карточки ядра)
                if (L0) await page.touchscreen.tap((L0.box.l + L0.box.r) / 2, (L0.box.t + L0.box.b) / 2);
            } else {
                // фокус на кнопках карточки (как после открытия) и вверх, пока не «Главная»
                for (let i = 0; i < 6 && !isHome(s); i++) s = await key('ArrowUp');
                rep.cardUp = s;
                if (!isHome(s)) return fail(name + ': на карточке вверх не доходит до «Главной» (фокус: ' + s.cls + ' / ' + s.ctrl + ')');
                const L = await look();
                checkLook(L, 'карточка');
                if (L && L.ring < 4) fail(name + ': кольцо фокуса ' + L.ring + ' px (нужно ≥ 4)');
                if (L && !(L.fillOp > 0.5)) fail(name + ': «Главная» в фокусе без заливки');
                await shot('card');
                const s2 = await key('ArrowUp');
                if (!isHome(s2)) fail(name + ': вверх с «Главной» увёл фокус (' + s2.cls + ' / ' + s2.ctrl + ')');
                const s3 = await key('ArrowDown');
                rep.cardDown = s3;
                if (isHome(s3) || !/full-start__button|bs-sf-btn/.test(s3.cls)) fail(name + ': вниз с «Главной» — не на кнопки (' + s3.cls + ')');
                const s4 = await key('ArrowUp');
                if (!isHome(s4)) fail(name + ': второй раз вверх с кнопок — не «Главная» (' + s4.cls + ')');
                await page.keyboard.press('Enter');
            }
        } else {
            for (let i = 0; i < 4 && !isHome(s); i++) s = await key('ArrowUp');
            if (!isHome(s)) return fail(name + ': на «Хронологии» вверх не доходит до «Главной»');
            await page.keyboard.press('Enter');
        }
        await page.waitForTimeout(2500);
        const end = await page.evaluate(() => {
            const all = Lampa.Activity.all(), a = Lampa.Activity.active(), f = document.querySelector('.selector.focus');
            const act = document.querySelector('.activity--active');
            return { n: all.length, comp: a && a.component, mark: !!(a && a.__bsHomeMark), svc: a && a.bs_svc || '', ctrl: (Lampa.Controller.enabled() || {}).name,
                focusIn: !!(f && ((act && act.contains(f)) || f.closest('.bs-tn,.bs-sh'))), focus: f ? String(f.className).slice(0, 60) : '',
                modal: !!document.querySelector('.modal'), select: document.body.classList.contains('selectbox--open') };
        });
        rep.end = end;
        await shot('home');
        if (end.n !== 1) fail(name + ': после «Главной» в истории ' + end.n + ' экран(ов), нужен 1');
        if (end.comp !== 'main' || !end.mark) fail(name + ': после «Главной» на экране не та главная (' + end.comp + ')');
        if (tab.id && end.svc !== home0.svc) fail(name + ': вкладка главной сменилась: «' + home0.svc + '» → «' + end.svc + '»');
        if (end.modal || end.select || /select|modal/.test(end.ctrl || '')) fail(name + ': после «Главной» открыто окно (вопрос «Выйти?»?) — ' + end.ctrl);
        if (!phone && !end.focusIn) fail(name + ': после «Главной» фокус не на главной (' + end.focus + ' / ' + end.ctrl + ')');
        await page.waitForTimeout(600);
        const slides = await page.evaluate(() => [...document.querySelectorAll('.activity')].filter(e => !e.parentElement.closest('.activity')).length);
        rep.slides = slides;
        if (slides > 1) fail(name + ': после «Главной» в документе остались экраны (' + slides + ')');
    } finally {
        await bctx.close();
    }
}
// Глубокая история (ревью feat/card-home P1/P2): 8 карточек подряд — ниже 5 экранов ядро уже уничтожило (pages_save_total),
// главную тоже. ОК на «Главной» и сразу второй ОК (человек жмёт дважды): одна главная с той же вкладкой, пульт у неё
// (не у карточки — full_start, не пустой content), фокус на видимом элементе, стрелка его двигает; второй ОК не включил
// плеер и не открыл карточку. И то же при процессоре ×6 (слабый ТВ): ОК не дольше 300 мс.
async function streamCardHomeDeep(cpu) {
    const name = '«Стрим» кнопка «Главная»: 8 экранов' + (cpu ? ', процессор ×' + cpu : '');
    const bctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, locale: 'ru-RU' });
    const page = await bctx.newPage();
    page.on('pageerror', e => { const s = String(e.stack || e.message); if (OURS.test(s)) report.ourErrors.push(s.split('\n').slice(0, 3).join(' | ')); });
    const rep = report['streamCardHomeDeep' + (cpu ? '_cpu' + cpu : '')] = {};
    try {
        await page.addInitScript(() => { try {
            localStorage.setItem('bs_gh_update', 'false'); localStorage.setItem('bs_look_asked', '1'); localStorage.removeItem('bs_upd'); localStorage.setItem('bs_beta', 'true'); localStorage.setItem('bs_home_style', 'stream');
        } catch (e) {} });
        await page.goto(base + 'index.html');
        const up = await page.waitForFunction(() => document.querySelectorAll('.activity--active .card').length > 3, null, { timeout: 90000 }).then(() => true, () => false);
        if (!up) return report.warnings.push(name + ': карточки главной не появились за 90 с — не проверено');
        await page.waitForTimeout(2500);
        const tab = await page.evaluate(() => { const t = [...document.querySelectorAll('.activity--active .bs-tab[data-tab]')].map(x => String(x.getAttribute('data-tab')).replace(/^tab:/, '')); if (t.indexOf('ny') >= 0) BSStream._svc.go('ny', '', ''); return t.indexOf('ny') >= 0 ? 'ny' : ''; });
        if (tab) await page.waitForFunction(() => (Lampa.Activity.active() || {}).bs_svc === 'ny', null, { timeout: 20000 }).catch(() => {});
        await page.waitForTimeout(1500);
        const home0 = await page.evaluate(() => { const a = Lampa.Activity.active(); a.__bsHomeMark = 1; return { svc: a.bs_svc || '' }; });
        for (const id of [11, 1891, 1892, 181808, 140607, 330459, 348350]) {
            await page.evaluate(id => Lampa.Activity.push({ url: '', component: 'full', id, method: 'movie', card: { id, title: 't' + id, source: 'tmdb' }, source: 'tmdb' }), id);
            await page.waitForFunction(id => { const a = Lampa.Activity.active(); return a && String(a.id) === String(id) && !!document.querySelector('.activity--active .bs-sf .full-start-new__buttons .selector'); }, id, { timeout: 25000 }).catch(() => {});
            await page.waitForTimeout(700);
        }
        await page.waitForTimeout(1500);
        rep.before = await page.evaluate(() => ({ n: Lampa.Activity.all().length, alive: Lampa.Activity.all().map(a => !!a.activity).join('') }));
        if (rep.before.n < 7) return report.warnings.push(name + ': открылось только ' + rep.before.n + ' экранов — не проверено');
        const cdp = cpu ? await bctx.newCDPSession(page) : null;
        if (cdp) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
        let s = '';
        for (let i = 0; i < 6 && !/bs-sf-home/.test(s); i++) { await page.keyboard.press('ArrowUp'); await page.waitForTimeout(cpu ? 900 : 400); s = await page.evaluate(() => { const f = document.querySelector('.activity--active .selector.focus'); return f ? String(f.className) : ''; }); }
        if (!/bs-sf-home/.test(s)) return fail(name + ': вверх не доходит до «Главной» (' + s + ')');
        // время ОК: от нажатия до конца обработчика (долгая задача — замирание экрана)
        await page.evaluate(() => { window.__bsLong = 0; try { new PerformanceObserver(l => l.getEntries().forEach(e => { if (e.duration > window.__bsLong) window.__bsLong = e.duration; })).observe({ entryTypes: ['longtask'] }); } catch (e) {} });
        await page.keyboard.press('Enter');
        await page.waitForTimeout(120);
        await page.keyboard.press('Enter');                                   // второй ОК сразу же
        await page.waitForTimeout(cpu ? 6000 : 3500);
        const end = rep.end = await page.evaluate(() => {
            const all = Lampa.Activity.all(), a = Lampa.Activity.active(), f = document.querySelector('.selector.focus'), act = document.querySelector('.activity--active');
            return { n: all.length, comp: a && a.component, mark: !!(a && a.__bsHomeMark), svc: a && a.bs_svc || '', ctrl: (Lampa.Controller.enabled() || {}).name,
                focus: f ? String(f.className).slice(0, 60) : '', focusIn: !!(f && document.body.contains(f) && f.offsetWidth > 0 && ((act && act.contains(f)) || f.closest('.bs-tn,.bs-sh,.bs-stabs'))),
                player: !!(Lampa.Player && Lampa.Player.opened && Lampa.Player.opened()), modal: !!document.querySelector('.modal'), select: document.body.classList.contains('selectbox--open'),
                slides: [...document.querySelectorAll('.activity')].filter(e => !e.parentElement.closest('.activity')).length, long: Math.round(window.__bsLong || 0) };
        });
        await page.keyboard.press('ArrowDown');
        await page.waitForTimeout(cpu ? 1200 : 600);
        rep.moved = await page.evaluate(f0 => { const f = document.querySelector('.selector.focus'); return { ctrl: (Lampa.Controller.enabled() || {}).name, focus: f ? String(f.className).slice(0, 60) : '', changed: !!f && String(f.className).slice(0, 60) !== f0 }; }, end.focus);
        if (cdp) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
        if (end.n !== 1 || end.comp !== 'main' || !end.mark) fail(name + ': после «Главной» не одна та же главная (' + end.n + ' экр., ' + end.comp + ', метка ' + end.mark + ')');
        if (home0.svc && end.svc !== home0.svc) fail(name + ': вкладка сменилась «' + home0.svc + '» → «' + end.svc + '»');
        if (/^full_start$|^full_descr$/.test(end.ctrl || '') || !end.focusIn) fail(name + ': пульт главной мёртв — ' + end.ctrl + ', фокус «' + end.focus + '»');
        if (end.player) fail(name + ': второй ОК включил плеер');
        if (end.modal || end.select) fail(name + ': после «Главной» открыто окно');
        if (end.slides > 1) fail(name + ': в документе остались экраны (' + end.slides + ')');
        if (!rep.moved.changed) fail(name + ': стрелка вниз на главной не двигает фокус (' + rep.moved.ctrl + ', «' + rep.moved.focus + '»)');
        if (cpu && end.long > 300) fail(name + ': замирание ' + end.long + ' мс после ОК (можно ≤ 300)');
    } finally {
        await bctx.close();
    }
}
if (process.argv.includes('--card-home-only')) {
    for (const s of [[1920, 1080], [1280, 720], [412, 915, true]]) { try { await streamCardHome(s[0], s[1], s[2]); } catch (e) { fail('«Стрим» кнопка «Главная» ' + s[0] + ': проверка упала: ' + e.message); } }
    for (const c of [0, 6]) { try { await streamCardHomeDeep(c); } catch (e) { fail('«Стрим» кнопка «Главная»: 8 экранов ' + c + ': проверка упала: ' + e.message); } }
    if (report.ourErrors.length) fail('ошибки из наших файлов: ' + report.ourErrors.length);
    await browser.close(); server.close(); report.ok = !report.problems.length; console.log(JSON.stringify(report, null, 1)); process.exit(report.ok ? 0 : 1);
}
if (process.argv.includes('--card-title-only')) {
    for (const s of [[1920, 1080], [1280, 720], [412, 915, true]]) { try { await streamCardTitle(s[0], s[1], s[2]); } catch (e) { fail('«Стрим» карточка: название ' + s[0] + ': проверка упала: ' + e.message); } }
    await browser.close(); server.close(); report.ok = !report.problems.length; console.log(JSON.stringify(report, null, 1)); process.exit(report.ok ? 0 : 1);
}

// «Стрим», палитра (владелец 2026-12-03: «Фильмы» / «Сериалы» — чёрный фон при синей полосе). На каждом экране «Стрима» —
// главная, «Фильмы», «Сериалы», карточка, «Все серии», «Источник», поиск, «Мои сервисы», меню выбора, окно — фон всех больших
// слоёв (≥ 60 % экрана по ширине и высоте, видимых, от body до содержимого) — цвет палитры: ночь #0B1326, сумерки #17213D,
// вечер #26345A (в т. ч. полупрозрачные) или прозрачный; не чёрный и не серый. --palette-only
const PALETTE = [[11, 19, 38], [23, 33, 61], [38, 52, 90]];
async function paletteCheck(page, name, screen, rep) {
    await page.waitForTimeout(400);
    const bad = await page.evaluate(pal => {
        const out = [], seen = [];
        const big = e => { const r = e.getBoundingClientRect(); return r.width >= innerWidth * 0.6 && r.height >= innerHeight * 0.6 && r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight; };
        const shown = e => { for (let x = e; x && x.nodeType === 1; x = x.parentElement) { const c = getComputedStyle(x); if (c.display === 'none' || c.visibility === 'hidden' || parseFloat(c.opacity) === 0) return false; } return true; };
        [document.documentElement, document.body].concat([...document.body.querySelectorAll('*')].filter(e => e.tagName !== 'SCRIPT' && e.tagName !== 'STYLE' && e.tagName !== 'IMG' && e.tagName !== 'CANVAS' && big(e))).forEach(e => {
            if (!shown(e)) return;
            const cs = getComputedStyle(e), m = (cs.backgroundColor.match(/[\d.]+/g) || []).map(Number), al = m.length > 3 ? m[3] : 1;
            seen.push(e.className || e.tagName);
            if (al > 0.02 && !pal.some(p => Math.abs(p[0] - m[0]) <= 2 && Math.abs(p[1] - m[1]) <= 2 && Math.abs(p[2] - m[2]) <= 2))
                out.push((e.id ? '#' + e.id : '') + '.' + String(e.className || e.tagName).split(' ').slice(0, 3).join('.') + ' ' + cs.backgroundColor);
        });
        return { out, n: seen.length };
    }, PALETTE);
    rep.push({ screen, layers: bad.n, bad: bad.out });
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'palette-' + screen.replace(/[^a-zа-я0-9]+/gi, '-') + '-' + page.viewportSize().width + '.png') });
    if (bad.n < 3) fail(name + ', ' + screen + ': экран не открылся (больших слоёв ' + bad.n + ') — не проверено');
    bad.out.forEach(x => fail(name + ', ' + screen + ': фон не из палитры — ' + x));
}
async function streamPalette(width) {
    const height = width === 1920 ? 1080 : 720, name = '«Стрим» палитра ' + width + '×' + height;
    const bctx = await browser.newContext({ viewport: { width, height }, locale: 'ru-RU' });
    const page = await bctx.newPage();
    page.on('pageerror', e => { const s = String(e.stack || e.message); if (OURS.test(s)) report.ourErrors.push(s.split('\n').slice(0, 3).join(' | ')); });
    const rep = report['streamPalette_' + width] = [];
    const back = async () => { await page.keyboard.press('Backspace'); await page.waitForTimeout(1500); };
    const enter = sel => page.evaluate(sel => { const e = document.querySelector('.activity--active ' + sel) || document.querySelector(sel); if (!e) return false; $(e).trigger('hover:enter'); return true; }, sel);
    try {
        await page.addInitScript(() => { try {
            localStorage.setItem('bs_gh_update', 'false'); localStorage.setItem('bs_look_asked', '1'); localStorage.removeItem('bs_upd'); localStorage.setItem('bs_beta', 'true'); localStorage.setItem('bs_home_style', 'stream');
            localStorage.setItem('bs_resume', JSON.stringify([{ card: { id: 1396, name: 'Во все тяжкие', original_name: 'Breaking Bad', first_air_date: '2008-01-20' }, mt: 'tv', s: 2, e: 3, pos: 600, dur: 2820, at: Date.now() - 60000, done: false, src: 'z01', voice: 'LostFilm', q: '1080p' }]));
        } catch (e) {} });
        await page.goto(base + 'index.html');
        const up = await page.waitForFunction(() => document.querySelectorAll('.activity--active .card').length > 3, null, { timeout: 90000 }).then(() => true, () => false);
        if (!up) return report.warnings.push(name + ': карточки главной не появились за 90 с — не проверено');
        await page.waitForTimeout(4000);
        await paletteCheck(page, name, 'главная', rep);
        if (await enter('.bs-tab--add')) { await page.waitForTimeout(1200); await paletteCheck(page, name, '«Мои сервисы»', rep); if (!await page.evaluate(() => !!document.querySelector('.bs-svp'))) fail(name + ': окно «Мои сервисы» не открылось'); await back(); }
        else fail(name + ': нет вкладки «＋ Мои сервисы»');
        for (const [title, url] of [['Фильмы', 'movie'], ['Сериалы', 'tv']]) {
            await page.evaluate(([title, url]) => Lampa.Activity.push({ url, title, component: 'category', source: 'tmdb', page: 1 }), [title, url]);
            await page.waitForTimeout(7000);
            if (!await page.evaluate(() => document.body.classList.contains('bs-stream-cat'))) fail(name + ': «' + title + '» — экран не в виде «Стрима» (нет bs-stream-cat)');
            await paletteCheck(page, name, '«' + title + '»', rep);
            await page.keyboard.press('ArrowDown'); await paletteCheck(page, name, '«' + title + '», ряд в фокусе', rep);
            await back();
        }
        await page.evaluate(() => Lampa.Activity.push({ url: '', component: 'full', id: 1396, method: 'tv', card: { id: 1396, name: 'Во все тяжкие', source: 'tmdb' }, source: 'tmdb' }));
        const ok = await page.waitForFunction(() => !!document.querySelector('.activity--active .bs-sf .full-start-new__buttons .selector'), null, { timeout: 20000 }).then(() => true, () => false);
        await page.waitForTimeout(4000);
        if (!ok) report.warnings.push(name + ': карточка не открылась (TMDB?) — карточка, «Все серии», «Источник», меню не проверены');
        else {
            await paletteCheck(page, name, 'карточка', rep);
            if (await enter('.button--options')) { await page.waitForTimeout(900); if (!await page.evaluate(() => !!document.querySelector('body.selectbox--open, .selectbox .selectbox-item'))) fail(name + ': меню «⋯» не открылось'); await paletteCheck(page, name, 'меню «⋯»', rep);
                const sb = await page.evaluate(() => { const c = document.querySelector('.selectbox__content'); return c ? getComputedStyle(c).backgroundColor : ''; });
                if (sb !== 'rgb(23, 33, 61)') fail(name + ': меню «⋯» — фон панели ' + sb + ' (нужны сумерки #17213D)');
                await back(); }
            if (await enter('.bs-sf-eps')) { await page.waitForTimeout(5000); if (!await page.evaluate(() => !!document.querySelector('.activity--active .bs-se'))) fail(name + ': «Все серии» не открылись'); await paletteCheck(page, name, '«Все серии»', rep); await back(); }
            else fail(name + ': нет кнопки «Все серии»');
            if (await enter('.bs-sf__chip')) { await page.waitForTimeout(3000); if (!await page.evaluate(() => !!document.querySelector('.activity--active .bs-sx'))) fail(name + ': «Источник» не открылся'); await paletteCheck(page, name, '«Источник»', rep); await back(); }
            else fail(name + ': нет строки источника');
            // окно ядра (Modal) в виде «Стрима»
            await page.evaluate(() => Lampa.Modal.open({ title: 'Проверка', html: $('<div class="about">Окно</div>'), size: 'medium', buttons: [{ name: 'Хорошо', onSelect: function () { Lampa.Modal.close(); Lampa.Controller.toggle('content'); } }], onBack: function () { Lampa.Modal.close(); Lampa.Controller.toggle('content'); } }));
            await page.waitForTimeout(900);
            const md = await page.evaluate(() => { const c = document.querySelector('.modal .modal__content'), m = document.querySelector('.modal'); return c ? { c: getComputedStyle(c).backgroundColor, m: getComputedStyle(m).backgroundColor } : null; });
            if (!md) fail(name + ': окно ядра не открылось');
            else { if (md.c !== 'rgb(23, 33, 61)') fail(name + ': окно — фон ' + md.c + ' (нужны сумерки #17213D)'); if (!/^rgba\(11, 19, 38, /.test(md.m)) fail(name + ': окно — затемнение ' + md.m + ' (нужна ночь с прозрачностью)'); }
            await paletteCheck(page, name, 'окно', rep);
            await back();
        }
        await page.evaluate(() => BSStream.openSearch());
        await page.waitForTimeout(2500);
        if (!await page.evaluate(() => !!document.querySelector('.activity--active .bs-ss'))) fail(name + ': поиск не открылся');
        await paletteCheck(page, name, 'поиск', rep);
    } finally {
        await bctx.close();
    }
}
if (process.argv.includes('--palette-only')) {
    for (const w of [1920, 1280]) { try { await streamPalette(w); } catch (e) { fail('«Стрим» палитра ' + w + ': проверка упала: ' + e.message); } }
    await browser.close(); server.close(); report.ok = !report.problems.length; console.log(JSON.stringify(report, null, 1)); process.exit(report.ok ? 0 : 1);
}

// «Стрим», карточка в фокусе — вид D (как Card в Google TV): кадр растёт на 1.1, светлая рамка (≥ 4 px при 1920, ≥ 3 px при
// 1280, #F3F5FA, без свечения), не солнечное кольцо. С ростом и рамкой карточка не закрывает заголовок своего и следующего
// ряда, соседние карточки и не выходит левее края текста. Главная (ряды 16:9, постеры, «Топ 10») и «Фильмы». --card-focus-only
async function cardFocusCheck(page, name, label, rep, minBorder) {
    await page.waitForTimeout(450);
    const m = await page.evaluate(() => {
        const act = document.querySelector('.activity--active'), f = act.querySelector('.card.selector.focus,.card-episode.selector.focus');
        if (!f) return { none: true, cls: (act.querySelector('.selector.focus') || {}).className };
        const view = e => e.querySelector(e.matches('.card-episode') ? '.full-episode' : '.card__view');
        const v = view(f), a = getComputedStyle(v, '::after'), b = v.getBoundingClientRect(), sc = b.width / v.offsetWidth;
        // тёмный ободок снаружи рамки — сплошной (без размытия), ≥ 2 px: рамка читается и на светлом кадре
        const hm = /rgba\(11, 19, 38, 0\.9\) 0px 0px 0px ([\d.]+)px/.exec(a.boxShadow), halo = hm ? parseFloat(hm[1]) * sc : 0;
        const bw = parseFloat(a.borderTopWidth) * sc, off = (Math.max(0, -(parseFloat(a.top) || 0)) + (hm ? parseFloat(hm[1]) : 0)) * sc;
        const R = { l: b.left - off, t: b.top - off, r: b.right + off, b: b.bottom + off }, cover = [];
        const hit = (e, what) => { const r = e.getBoundingClientRect(); if (!r.width) return; const x = Math.min(R.r, r.right) - Math.max(R.l, r.left), y = Math.min(R.b, r.bottom) - Math.max(R.t, r.top); if (x > 0.5 && y > 0.5) cover.push(what + ' «' + (e.textContent || '').trim().slice(0, 18) + '» ' + Math.round(Math.min(x, y)) + ' px'); };
        act.querySelectorAll('.items-line__title').forEach(e => hit(e, 'заголовок ряда'));
        const line = f.closest('.items-line'), next = line && line.nextElementSibling;
        if (next) next.querySelectorAll('.card__view,.card-episode .full-episode').forEach(e => hit(e, 'карточку следующего ряда'));
        let gap = 1e9;
        if (line) line.querySelectorAll('.items-line__body .scroll__body > .selector').forEach(c => { if (c === f) return; const el = view(c) || c, r = el.getBoundingClientRect(); if (!r.width) return; hit(el, 'соседа'); gap = Math.min(gap, Math.max(r.left - R.r, R.l - r.right)); });
        const title = line && line.querySelector('.items-line__title'), tl = title ? title.getBoundingClientRect().left : 0;
        return { text: (f.textContent || '').trim().slice(0, 24), scale: Math.round(sc * 1000) / 1000, border: Math.round(bw * 10) / 10, color: a.borderTopColor, op: parseFloat(a.opacity), shadow: a.boxShadow, halo: Math.round(halo * 10) / 10, viewShadow: getComputedStyle(v).boxShadow,
            radius: parseFloat(getComputedStyle(v).borderTopLeftRadius), gap: Math.round(gap * 10) / 10, left: Math.round(R.l * 10) / 10, textLeft: Math.round(tl * 10) / 10, first: !f.previousElementSibling, cover };
    });
    rep.push(Object.assign({ step: label }, m));
    if (m.none) return fail(name + ', ' + label + ': карточка не в фокусе (' + m.cls + ')');
    const who = name + ', ' + label + ' «' + m.text + '»: ';
    if (Math.abs(m.scale - 1.1) > 0.012) fail(who + 'рост ' + m.scale + ' (нужно 1.1)');
    if (m.border < minBorder || m.color !== 'rgb(243, 245, 250)' || m.op < 0.99) fail(who + 'рамка ' + m.border + ' px ' + m.color + ' × ' + m.op + ' (нужна светлая #F3F5FA ≥ ' + minBorder + ' px)');
    if (m.halo < 2 || m.viewShadow !== 'none') fail(who + 'нет тёмного ободка ≥ 2 px вокруг рамки или есть свечение (' + m.shadow + ' / ' + m.viewShadow + ')');
    m.cover.forEach(x => fail(who + 'закрывает ' + x));
    if (m.gap < 3) fail(who + 'до соседней карточки ' + m.gap + ' px (нужно ≥ 3)');
    if (m.first && m.left < m.textLeft - 1.5 - m.border - m.halo) fail(who + 'первая карточка ряда выходит левее края текста (' + m.left + ' < ' + m.textLeft + ')');
}
async function streamCardFocus(width) {
    const height = width === 1920 ? 1080 : 720, name = '«Стрим» карточка в фокусе ' + width + '×' + height, minBorder = width === 1920 ? 4 : 3;
    const bctx = await browser.newContext({ viewport: { width, height }, locale: 'ru-RU' });
    const page = await bctx.newPage();
    page.on('pageerror', e => { const s = String(e.stack || e.message); if (OURS.test(s)) report.ourErrors.push(s.split('\n').slice(0, 3).join(' | ')); });
    const rep = report['streamCardFocus_' + width] = [];
    try {
        await page.addInitScript(css => { try { localStorage.setItem('bs_gh_update', 'false'); localStorage.setItem('bs_look_asked', '1'); localStorage.removeItem('bs_upd'); localStorage.setItem('bs_beta', 'true'); localStorage.setItem('bs_home_style', 'stream'); } catch (e) {}
            document.addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = css; document.head.appendChild(e); }); }, PLUGIN_SCALE);
        await page.goto(base + 'index.html');
        const up = await page.waitForFunction(() => document.querySelectorAll('.activity--active .card').length > 3, null, { timeout: 90000 }).then(() => true, () => false);
        if (!up) return report.warnings.push(name + ': карточки главной не появились за 90 с — не проверено');
        await page.waitForTimeout(4000);
        for (let row = 1; row <= 6; row++) {
            await page.keyboard.press('ArrowDown'); await cardFocusCheck(page, name, 'главная, ряд ' + row + ', первая', rep, minBorder);
            await page.keyboard.press('ArrowRight'); await cardFocusCheck(page, name, 'главная, ряд ' + row + ', вторая', rep, minBorder);
            await page.keyboard.press('ArrowRight'); await cardFocusCheck(page, name, 'главная, ряд ' + row + ', третья', rep, minBorder);
            if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'cardfocus-' + row + '-' + width + '.png') });
        }
        await page.evaluate(() => Lampa.Activity.push({ url: 'movie', title: 'Фильмы', component: 'category', source: 'tmdb', page: 1 }));
        await page.waitForTimeout(7000);
        for (let row = 1; row <= 3; row++) {
            await page.keyboard.press('ArrowDown'); await cardFocusCheck(page, name, '«Фильмы», ряд ' + row + ', первая', rep, minBorder);
            await page.keyboard.press('ArrowRight'); await cardFocusCheck(page, name, '«Фильмы», ряд ' + row + ', вторая', rep, minBorder);
        }
        if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'cardfocus-movies-' + width + '.png') });
    } finally {
        await bctx.close();
    }
}
if (process.argv.includes('--card-focus-only')) {
    for (const w of [1920, 1280]) { try { await streamCardFocus(w); } catch (e) { fail('«Стрим» карточка в фокусе ' + w + ': проверка упала: ' + e.message); } }
    await browser.close(); server.close(); report.ok = !report.problems.length; console.log(JSON.stringify(report, null, 1)); process.exit(report.ok ? 0 : 1);
}

// «Стрим», вкладки сервисов (владелец 2026-12-04: «при выборе Netflix или Prime Video… логотип сливается с фоном, также
// кнопки пересмотри»). На настоящих кадрах Netflix и Prime Video, «Сериалы» и «Фильмы», 1920 и 1280: плашка сервиса — в
// строке сведений, читается (≥ 4.5 : 1) и не мельче 28 / 19 px; текст афиши не наезжает на вкладки; под текстом кадр тёмный
// (белый текст ≥ 4.5 : 1 у правого края колонки); край каждой плашки без фокуса (вкладки, «Подробнее») отличим от кадра
// вокруг (кромка ≥ 3 : 1 — по пикселям снимка); выбранная вкладка без фокуса — светлее прочих и с чертой. --svc-tabs-only
// Apple TV+ — владелец 2026-12-24: «Топ-10 Apple TV сегодня» показывал «Интерстеллар» и «Титаник» (теперь — Apple Originals)
const SVC_CASES = [{ id: 'netflix', name: 'Netflix' }, { id: 'amazon', name: 'Prime Video' }, { id: 'apple', name: 'Apple TV+' }];
async function streamSvcTabs(width) {
    const height = width === 1920 ? 1080 : 720, name = '«Стрим» вкладки сервисов ' + width + '×' + height, minPx = width === 1920 ? 28 : 19;
    const bctx = await browser.newContext({ viewport: { width, height }, locale: 'ru-RU' });
    const page = await bctx.newPage();
    page.on('pageerror', e => { const s = String(e.stack || e.message); if (OURS.test(s)) report.ourErrors.push(s.split('\n').slice(0, 3).join(' | ')); });
    const rep = report['streamSvcTabs_' + width] = [];
    // топ Netflix: TOPS_DATA=<папка сборки tools/netflix_top_build.py> — отдаём её netflix.json вместо ветки tops-data
    if (process.env.TOPS_DATA) await bctx.route(/tops-data\/netflix\.json$/, route => route.fulfill({ status: 200, contentType: 'application/json',
        headers: { 'Access-Control-Allow-Origin': '*' }, body: fs.readFileSync(path.join(process.env.TOPS_DATA, 'netflix.json')) }));
    try {
        await page.addInitScript(() => { try {
            localStorage.setItem('bs_gh_update', 'false'); localStorage.setItem('bs_look_asked', '1'); localStorage.removeItem('bs_upd'); localStorage.setItem('bs_beta', 'true'); localStorage.setItem('bs_home_style', 'stream');
            localStorage.setItem('bs_svc_mig1', '1'); localStorage.setItem('bs_svc_mine', JSON.stringify(['netflix', 'amazon', 'kinopoisk', 'okko', 'apple']));
        } catch (e) {} });
        await page.goto(base + 'index.html');
        const up = await page.waitForFunction(() => document.querySelectorAll('.activity--active .card').length > 3 && !!document.querySelector('.activity--active .bs-tab'), null, { timeout: 90000 }).then(() => true, () => false);
        if (!up) return report.warnings.push(name + ': главная с вкладками не появилась за 90 с — не проверено');
        await page.waitForTimeout(2500);
        for (const c of SVC_CASES) for (const kind of ['tv', 'movie']) {
            const label = c.name + ' · ' + (kind === 'tv' ? 'Сериалы' : 'Фильмы');
            const go = key => page.evaluate(key => { const t = document.querySelector('.activity--active .bs-tab[data-tab="' + key + '"]'); if (!t) return false; if (!/(^| )bs-tab--on( |$)/.test(t.className)) $(t).trigger('hover:enter'); return true; }, key);
            const here = (tab, sub) => page.waitForFunction(([tab, sub]) => { const a = document.querySelector('.activity--active'); if (!a) return false;
                const on = [...a.querySelectorAll('.bs-tab--on')].map(e => e.getAttribute('data-tab')); const im = a.querySelector('.bs-sh__img.bs-on');
                return on.indexOf(tab) >= 0 && on.indexOf(sub) >= 0 && !!a.querySelector('.bs-sh__meta span') && !!im && /url\(/.test(im.style.backgroundImage || '') && a.querySelectorAll('.card').length > 3; }, [tab, sub], { timeout: 30000 }).then(() => true, () => false);
            if (!await go('tab:' + c.id)) { fail(name + ': нет вкладки «' + c.name + '»'); continue; }
            await page.waitForFunction(id => { const a = document.querySelector('.activity--active'); return !!a && !!a.querySelector('.bs-tab--on[data-tab="tab:' + id + '"]') && !!a.querySelector('.bs-tab--sub'); }, c.id, { timeout: 30000 }).catch(() => {});
            await page.waitForTimeout(800);
            await go('sub:' + kind);
            if (!await here('tab:' + c.id, 'sub:' + kind)) { report.warnings.push(name + ': ' + label + ' — экран сервиса не загрузился (TMDB?) — не проверено'); continue; }
            await page.waitForTimeout(2500);                        // кадр проявился, переходы закончились
            // фокус — на «Смотреть» афиши: вкладки и «Подробнее» без фокуса
            await page.evaluate(() => { const a = document.querySelector('.activity--active'), b = a.querySelector('.bs-sh__btn--main'); if (b && !b.classList.contains('focus')) { Lampa.Controller.collectionSet(a); Lampa.Controller.collectionFocus(b, a); } });
            await page.waitForTimeout(700);
            const shotBuf = await page.screenshot({ type: 'png' }), shot = shotBuf.toString('base64');
            if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); fs.writeFileSync(path.join(SHOTS, 'svc-' + c.id + '-' + kind + '-' + width + '.png'), shotBuf);
                const rows = await page.evaluate(() => [...document.querySelectorAll('.activity--active .items-line__title')].map(e => e.textContent.trim()));
                rep.push({ screen: c.name + ' · ' + kind + ' ряды', rows }); }
            const m = await page.evaluate(async ([b64, svcName]) => {
                const img = new Image();
                await new Promise((ok, no) => { img.onload = ok; img.onerror = no; img.src = 'data:image/png;base64,' + b64; });
                const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
                const g = cv.getContext('2d'); g.drawImage(img, 0, 0);
                const W = cv.width, H = cv.height, px = g.getImageData(0, 0, W, H).data;
                const lin = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
                const lumAt = (x, y) => { x = Math.max(0, Math.min(W - 1, Math.round(x))); y = Math.max(0, Math.min(H - 1, Math.round(y))); const k = (y * W + x) * 4; return 0.2126 * lin(px[k]) + 0.7152 * lin(px[k + 1]) + 0.0722 * lin(px[k + 2]); };
                const cr = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05), r1 = v => Math.round(v * 10) / 10;
                const rgb = c => (String(c).match(/[\d.]+/g) || []).map(Number), lumC = c => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
                const a = document.querySelector('.activity--active'), vis = e => !!e && e.offsetWidth > 0;
                const rect = e => { const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, cx: (b.left + b.right) / 2, cy: (b.top + b.bottom) / 2 }; };
                // край плашки: снаружи (4 px от края) против самой яркой точки кромки (0–3 px внутрь) — слева, справа, сверху, снизу
                const edgeOf = (e, noBottom) => {
                    const b = rect(e), pts = [['слева', b.l, b.cy, -1, 0], ['справа', b.r - 1, b.cy, 1, 0], ['сверху', b.cx, b.t, 0, -1]].concat(noBottom ? [] : [['снизу', b.cx, b.b - 1, 0, 1]]);
                    let min = 99, where = '';
                    pts.forEach(p => {
                        const out = lumAt(p[1] + p[3] * 4, p[2] + p[4] * 4); let edge = 0;
                        for (let d = 0; d <= 3; d++) edge = Math.max(edge, lumAt(p[1] - p[3] * d, p[2] - p[4] * d));
                        const c = cr(edge, out); if (c < min) { min = c; where = p[0]; }
                    });
                    return { c: r1(min), where };
                };
                const fillOf = e => { const b = rect(e); return lumAt(b.l + Math.min(14, (b.r - b.l) * .12), b.cy); };
                const tabs = [...a.querySelectorAll('.bs-tab')].filter(vis), btns = [...a.querySelectorAll('.bs-sh__btn')].filter(vis);
                const info = a.querySelector('.bs-sh__info'), meta = a.querySelector('.bs-sh__meta'), pill = meta && meta.querySelector('.bs-sh__svc'), bar = a.querySelector('.bs-tabs'), logo = a.querySelector('.bs-sh__logoimg');
                const out = { tabs: [], btns: [], issues: [] };
                tabs.forEach(t => {
                    const on = t.classList.contains('bs-tab--on'), f = t.classList.contains('focus');
                    if (f) return;
                    const e = edgeOf(t, on), b = rect(t);
                    const line = on ? lumAt(b.cx, b.b - (b.b - b.t) * .17) : 0, lineMax = on ? Math.max(line, lumAt(b.cx, b.b - (b.b - b.t) * .14), lumAt(b.cx, b.b - (b.b - b.t) * .2)) : 0;
                    out.tabs.push({ t: t.textContent.trim(), on, edge: e.c, where: e.where, fill: Math.round(fillOf(t) * 1000) / 1000, line: Math.round(lineMax * 100) / 100, px: Math.round(parseFloat(getComputedStyle(t).fontSize) * 10) / 10 });
                });
                // (круглые значки — без края: владелец 2026-12-04, как на макете; их узнают по белому значку и подписи под ними)
                btns.forEach(b => { if (b.classList.contains('focus') || b.classList.contains('bs-sh__btn--ic')) return; const e = edgeOf(b); out.btns.push({ t: b.textContent.trim(), edge: e.c, where: e.where }); });
                out.icons = [...a.querySelectorAll('.bs-sh__ib')].filter(vis).map(w => (w.querySelector('.bs-sh__ibl') || {}).textContent || '');
                // «сегменты» (владелец 2026-12-04): край — у капсул (сервисы; «Сериалы · Фильмы»), у вкладок внутри своей кромки нет
                out.caps = [...a.querySelectorAll('.bs-tabs__row, .bs-tabs__sub')].filter(vis).map(c => { const e = edgeOf(c); return { t: c.classList.contains('bs-tabs__sub') ? 'Сериалы · Фильмы' : 'сервисы', edge: e.c, where: e.where }; });
                const offs = out.tabs.filter(x => !x.on && !/Мои сервисы/.test(x.t)), ons = out.tabs.filter(x => x.on);
                out.onVsOff = offs.length && ons.length ? r1(Math.min.apply(null, ons.map(o => cr(o.fill, offs[0].fill)))) : 0;
                if (pill) {
                    const cs = getComputedStyle(pill), pr = rect(pill), ir = rect(info);
                    out.pill = { t: pill.textContent.trim(), px: Math.round(parseFloat(cs.fontSize) * 10) / 10, c: r1(cr(lumC(rgb(cs.color)), lumC(rgb(cs.backgroundColor)))), first: meta.firstElementChild === pill || (pill.previousElementSibling === meta.firstElementChild && meta.firstElementChild.classList.contains('bs-sh__mname')) /* после названия при логотипе */,
                        inside: pr.l >= ir.l - 1 && pr.r <= ir.r + 1 };
                }
                out.tag = !!a.querySelector('.bs-sh__tag');
                out.metaLines = Math.round(meta.offsetHeight / parseFloat(getComputedStyle(meta).fontSize) * 10) / 10;
                const ir = rect(info), br = rect(bar.querySelector('.bs-tabs__sub') || bar);
                out.gap = Math.round(ir.t - br.b);
                // кадр у правого края колонки текста (там тень слабее всего): белый текст против него
                let worst = 99;
                // строка сведений шире колонки (тестер 2.4.22, до ~55 % экрана) — на её высоте кадр меряем правее её конца
                const mr = rect(meta);
                for (let y = ir.t; y <= ir.b; y += 12) worst = Math.min(worst, cr(0.913, lumAt((y >= mr.t - 2 && y <= mr.b + 2 ? Math.max(ir.r, mr.r) : ir.r) + 6, y)));
                out.textBg = r1(worst);
                out.logo = logo && vis(logo) && parseFloat(getComputedStyle(logo).opacity) > 0 ? /drop-shadow/.test(getComputedStyle(logo).filter || getComputedStyle(logo).webkitFilter || '') : null;
                out.svc = svcName;
                return out;
            }, [shot, c.name]);
            rep.push(Object.assign({ screen: label }, m));
            if (m.tag) fail(name + ': ' + label + ' — осталась цветная строка сервиса над логотипом (.bs-sh__tag)');
            if (!m.pill) fail(name + ': ' + label + ' — нет плашки сервиса в строке сведений');
            else {
                if (m.pill.t !== c.name || !m.pill.first || !m.pill.inside) fail(name + ': ' + label + ' — плашка сервиса «' + m.pill.t + '» (первая в строке: ' + m.pill.first + ', в колонке: ' + m.pill.inside + ')');
                if (m.pill.px < minPx) fail(name + ': ' + label + ' — плашка сервиса ' + m.pill.px + ' px (мин ' + minPx + ')');
                if (m.pill.c < 4.5) fail(name + ': ' + label + ' — текст плашки сервиса ' + m.pill.c + ' : 1 (мин 4.5)');
            }
            if (m.metaLines > 1.9) fail(name + ': ' + label + ' — строка сведений перенеслась (высота ' + m.metaLines + ' строки)');
            if (m.gap < 6) fail(name + ': ' + label + ' — текст афиши наезжает на вкладки (зазор ' + m.gap + ' px)');
            if (m.textBg < 4.5) fail(name + ': ' + label + ' — под текстом афиши светлый кадр: белый текст ' + m.textBg + ' : 1 (мин 4.5)');
            if (m.logo === false) fail(name + ': ' + label + ' — у логотипа названия нет тёмного контура (drop-shadow)');
            if (!m.caps || m.caps.length < 2) fail(name + ': ' + label + ' — нет двух капсул «сегментов» (сервисы и «Сериалы · Фильмы»)');
            // (край капсул не меряем: владелец 2026-12-04 — тёмные капсулы без обводки, как на макете; край — в отчёте)
            m.tabs.forEach(x => {
                if (x.px < minPx) fail(name + ': ' + label + ' — вкладка «' + x.t + '» ' + x.px + ' px (мин ' + minPx + ')');
                if (x.on && x.line >= 0.6) fail(name + ': ' + label + ' — у выбранной вкладки «' + x.t + '» снова черта снизу (владелец 2026-12-04: убрать, яркость ' + x.line + ')');
            });
            m.btns.forEach(x => { if (x.edge < 3) fail(name + ': ' + label + ' — кнопка «' + x.t + '» без фокуса: край ' + x.edge + ' : 1 к кадру ' + x.where + ' (мин 3)'); });
            if ((m.icons || []).join('|') !== 'Подробнее|В список|Трейлер') fail(name + ': ' + label + ' — нет значков «Подробнее», «В список», «Трейлер» под афишей (' + (m.icons || []).join('|') + ')');
            if (m.tabs.filter(x => x.on).length !== 2) fail(name + ': ' + label + ' — выбранных вкладок без фокуса ' + m.tabs.filter(x => x.on).length + ' (ждали сервис и «Сериалы / Фильмы»)');
            if (m.onVsOff < 1.5) fail(name + ': ' + label + ' — выбранная вкладка не светлее прочих (' + m.onVsOff + ' : 1, мин 1.5)');
        }
        if (!rep.length) report.warnings.push(name + ': ни один экран сервиса не загрузился — не проверено');
    } finally {
        await bctx.close();
    }
}
// Экран раздела Lampa с вкладки главной (владелец 2026-12-16: «захожу в раздел "В качестве" — потом пропадают вкладки все»):
// пункт меню плагина «В качестве» (category_full; data-action без bs_ — не наш) и «Релизы» ядра (свой компонент, не из меню сверху). На экране раздела —
// меню сверху с «Для вас» и строка вкладок с выбранным разделом на месте строки главной; экран — под ней; пульт: вверх — на
// строку, влево / вправо, ОК на «Netflix» — главная на этой вкладке; «Назад» — главная, фокус на вкладке раздела.
// --sec-tabs-only [--shots <папка>]
async function streamSecTabs(width) {
    const height = width === 1920 ? 1080 : 720, name = '«Стрим» вкладки на экране раздела ' + width + '×' + height, minPx = width === 1920 ? 28 : 19;
    const bctx = await browser.newContext({ viewport: { width, height }, locale: 'ru-RU' });
    const page = await bctx.newPage();
    page.on('pageerror', e => { const s = String(e.stack || e.message); if (OURS.test(s)) report.ourErrors.push(s.split('\n').slice(0, 3).join(' | ')); });
    const R = report['streamSecTabs_' + width] = {};
    const shot = async n => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'sectabs-' + n + '-' + width + '.png') }); };
    const st = () => page.evaluate(() => {
        const a = Lampa.Activity.active() || {}, bar = document.getElementById('bs-sec-tabs'), tn = document.getElementById('bs-tn');
        const f = document.querySelector('#bs-sec-tabs .bs-tab.focus, .activity--active .bs-tab.focus, #bs-tn .bs-tn__i.focus');
        const on = bar ? [...bar.querySelectorAll('.bs-tab--on')].map(e => e.getAttribute('data-tab')) : [];
        return { comp: a.component, sec: a.bs_sec || '', depth: Lampa.Activity.all().length, ctrl: (Lampa.Controller.enabled() || {}).name,
            bar: !!bar && getComputedStyle(bar).display !== 'none', on, focus: f ? f.getAttribute('data-tab') || f.getAttribute('data-top') : '',
            tnOn: ((tn && tn.querySelector('.bs-tn__i--on')) || {}).getAttribute ? tn.querySelector('.bs-tn__i--on').getAttribute('data-top') : '',
            tnShown: document.body.classList.contains('bs-tn-on'), homeOn: [...document.querySelectorAll('.activity--active .bs-tabs .bs-tab--on')].map(e => e.getAttribute('data-tab')) };
    });
    const key = async (k, ms) => { await page.keyboard.press(k); await page.waitForTimeout(ms || 700); return st(); };
    try {
        await page.addInitScript(() => { try {
            if (sessionStorage.getItem('bs_sec_init')) return;
            sessionStorage.setItem('bs_sec_init', '1');
            localStorage.setItem('bs_gh_update', 'false'); localStorage.setItem('bs_look_asked', '1'); localStorage.removeItem('bs_upd'); localStorage.setItem('bs_beta', 'true');
            localStorage.setItem('bs_home_style', 'stream'); localStorage.removeItem('bs_stream_topnav'); localStorage.setItem('bs_svc_mig1', '1'); localStorage.setItem('bs_svc_mig2', '1');
            localStorage.setItem('bs_svc_mine', JSON.stringify(['netflix', 'amazon', 'sec_a_qtest', 'sec_relise']));
        } catch (e) {} });
        await page.goto(base + 'index.html');
        const up = await page.waitForFunction(() => document.querySelectorAll('.activity--active .card').length > 3 && !!document.querySelector('.activity--active .bs-tab'), null, { timeout: 90000 }).then(() => true, () => false);
        if (!up) return report.warnings.push(name + ': главная с вкладками не появилась за 90 с — не проверено');
        // «плагин»: пункт меню «В качестве» — свой экран category_full (как многие плагины подборок); вкладка встанет сама (secLate)
        await page.evaluate(() => {
            const li = $('<li class="menu__item selector" data-action="qtest"><div class="menu__ico"></div><div class="menu__text">В качестве</div></li>');
            li.on('hover:enter', () => Lampa.Activity.push({ url: 'movie/now_playing', title: 'В качестве', component: 'category_full', source: 'tmdb', page: 1 }));
            $('.menu .menu__list').eq(0).append(li);
            Lampa.Activity.replace({});                             // главная заново — со вкладкой нового раздела
        });
        const tabUp = await page.waitForFunction(() => !!document.querySelector('.activity--active .bs-tab[data-tab="tab:sec_a_qtest"]'), null, { timeout: 15000 }).then(() => true, () => false);
        if (!tabUp) return fail(name + ': вкладка раздела плагина «В качестве» не появилась на главной');
        await page.waitForTimeout(1500);
        const homeGeo = R.homeGeo = await page.evaluate(() => { const t = document.querySelector('.activity--active .bs-tabs__row'); const r = t.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), b: Math.round(r.bottom) }; });
        await shot('home');
        for (const c of [{ id: 'sec_a_qtest', label: 'В качестве', comp: 'category_full' }, { id: 'sec_relise', label: 'Релизы', comp: 'relise' }]) {
            const tag = name + ': «' + c.label + '»';
            const ok = await page.evaluate(id => { const t = document.querySelector('.activity--active .bs-tab[data-tab="tab:' + id + '"]'); if (!t) return false; $(t).trigger('hover:enter'); return true; }, c.id);
            if (!ok) { fail(tag + ' — нет вкладки на главной'); continue; }
            const opened = await page.waitForFunction(comp => { const a = Lampa.Activity.active(); return !!a && a.component === comp && !!document.querySelector('.activity--active .selector'); }, c.comp, { timeout: 30000 }).then(() => true, () => false);
            if (!opened) { report.warnings.push(tag + ' — экран раздела не открылся (сеть?) — не проверено'); await key('Backspace', 1500); continue; }
            await page.waitForTimeout(3000);
            let o = await st();
            const g = await page.evaluate(() => {
                const bar = document.getElementById('bs-sec-tabs'), row = bar && bar.querySelector('.bs-tabs__row'), tn = document.querySelector('#bs-tn .bs-tn__row');
                const sel = [...document.querySelectorAll('.activity--active .selector')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight; });
                const top = sel.reduce((m, e) => Math.min(m, e.getBoundingClientRect().top), 1e9);
                const head = document.querySelector('.head'), tabs = bar ? [...bar.querySelectorAll('.bs-tab')] : [];
                const r = row && row.getBoundingClientRect(), tr = tn && tn.getBoundingClientRect();
                return { l: r ? Math.round(r.left) : -1, t: r ? Math.round(r.top) : -1, b: r ? Math.round(r.bottom) : -1, right: r ? Math.round(r.right) : -1, tnB: tr ? Math.round(tr.bottom) : -1,
                    content: Math.round(top), px: tabs.length ? Math.min.apply(null, tabs.map(e => parseFloat(getComputedStyle(e).fontSize))) : 0,
                    head: !!head && getComputedStyle(head).display !== 'none', n: tabs.length };
            });
            R[c.id] = { state: o, geo: g };
            await shot(c.comp);
            if (!o.bar || o.sec !== c.id) { fail(tag + ' — на экране раздела нет строки вкладок (' + JSON.stringify(o) + ')'); await key('Backspace', 1500); continue; }
            if (o.on.join() !== 'tab:' + c.id) fail(tag + ' — выбрана не вкладка раздела (' + o.on.join() + ')');
            if (!o.tnShown || o.tnOn !== 'home') fail(tag + ' — меню сверху: видно ' + o.tnShown + ', выбрано «' + o.tnOn + '» (ждали «Для вас»)');
            if (g.head) fail(tag + ' — видна шапка Lampa');
            if (Math.abs(g.l - homeGeo.l) > 2 || Math.abs(g.t - homeGeo.t) > 2) fail(tag + ' — строка не на месте строки главной (' + g.l + ',' + g.t + ' против ' + homeGeo.l + ',' + homeGeo.t + ')');
            if (g.t < g.tnB) fail(tag + ' — строка заходит на меню сверху (' + g.t + ' < ' + g.tnB + ')');
            if (g.content < g.b + 4) fail(tag + ' — экран раздела под строкой вкладок (верх ' + g.content + ', строка до ' + g.b + ')');
            if (g.px < minPx) fail(tag + ' — текст вкладок ' + g.px + ' px (мин ' + minPx + ')');
            if (g.right > width * 0.955 + 1) fail(tag + ' — строка за безопасной зоной справа (' + g.right + ')');
            // пульт: вверх с экрана — на строку (не дальше, чем 3 нажатия: у экрана бывает свой верхний ряд)
            for (let i = 0; i < 4 && o.ctrl !== 'bs_stream_sectabs'; i++) o = await key('ArrowUp', 700);
            R[c.id].up = o;
            if (o.ctrl !== 'bs_stream_sectabs' || o.focus !== 'tab:' + c.id) fail(tag + ' — вверх с экрана не на строку вкладок (' + o.ctrl + ', ' + o.focus + ')');
            const ring = await page.evaluate(() => { const f = document.querySelector('#bs-sec-tabs .bs-tab.focus'); if (!f) return null; const b = getComputedStyle(f, '::before'), a = getComputedStyle(f, '::after');
                return { before: parseFloat(b.borderTopWidth) || 0, after: parseFloat(a.borderTopWidth) || 0, out: parseFloat(getComputedStyle(f).outlineWidth) || 0, shadow: b.boxShadow + ' ' + a.boxShadow }; });
            R[c.id].ring = ring;
            await shot(c.comp + '-up');
            o = await key('ArrowUp', 700);
            if (o.ctrl !== 'bs_stream_top' || o.focus !== 'home') fail(tag + ' — вверх со строки не в меню на «Для вас» (' + o.ctrl + ', ' + o.focus + ')');
            o = await key('ArrowDown', 700);
            if (o.ctrl !== 'bs_stream_sectabs') fail(tag + ' — вниз из меню не на строку (' + o.ctrl + ')');
            o = await key('ArrowLeft', 500);
            const leftTo = o.focus;
            o = await key('ArrowRight', 500);
            if (!leftTo || leftTo === 'tab:' + c.id || o.focus !== 'tab:' + c.id) fail(tag + ' — влево / вправо по строке (' + leftTo + ' → ' + o.focus + ')');
            o = await key('ArrowDown', 900);
            if (o.ctrl === 'bs_stream_sectabs' || o.ctrl === 'bs_stream_top') fail(tag + ' — вниз со строки не на экран (' + o.ctrl + ')');
            // «Назад» с экрана — главная, фокус на вкладке раздела
            o = await key('Backspace', 1800);
            R[c.id].back = o;
            if (o.comp !== 'main' || o.depth !== 1 || o.bar) fail(tag + ' — «Назад» не на главную (' + JSON.stringify(o) + ')');
            else if (o.focus !== 'tab:' + c.id) fail(tag + ' — «Назад»: фокус не на вкладке раздела (' + o.focus + ')');
        }
        // ОК на «Netflix» со строки экрана раздела — главная на Netflix; со строки на другой раздел — его экран вместо этого
        const go = id => page.evaluate(id => { const t = document.querySelector('.activity--active .bs-tab[data-tab="tab:' + id + '"]'); if (t) $(t).trigger('hover:enter'); return !!t; }, id);
        await go('sec_a_qtest');
        await page.waitForFunction(() => !!document.getElementById('bs-sec-tabs'), null, { timeout: 30000 }).catch(() => {});
        await page.waitForTimeout(2000);
        let o = await st();
        for (let i = 0; i < 4 && o.ctrl !== 'bs_stream_sectabs'; i++) o = await key('ArrowUp', 700);
        for (let i = 0; i < 4 && o.focus !== 'tab:sec_relise'; i++) o = await key('ArrowRight', 500);
        o = await key('Enter', 3500);
        R.swap = o;
        if (o.comp !== 'relise' || o.depth !== 2 || o.on.join() !== 'tab:sec_relise') fail(name + ': ОК на «Релизы» со строки «В качестве» — не экран «Релизов» над главной (' + JSON.stringify(o) + ')');
        for (let i = 0; i < 4 && o.ctrl !== 'bs_stream_sectabs'; i++) o = await key('ArrowUp', 700);
        for (let i = 0; i < 6 && o.focus !== 'tab:netflix'; i++) o = await key('ArrowLeft', 500);
        o = await key('Enter', 1500);
        await page.waitForFunction(() => !!document.querySelector('.activity--active .bs-tab--on[data-tab="tab:netflix"]'), null, { timeout: 30000 }).catch(() => {});
        o = await st();
        R.netflix = o;
        await shot('netflix');
        if (o.comp !== 'main' || o.depth !== 1 || o.bar || o.homeOn.indexOf('tab:netflix') < 0) fail(name + ': ОК на «Netflix» со строки экрана раздела — не главная на Netflix (' + JSON.stringify(o) + ')');
        R.leftovers = await page.evaluate(() => ({ bars: document.querySelectorAll('#bs-sec-tabs').length, cls: document.body.classList.contains('bs-sec-on') }));
        if (R.leftovers.bars || R.leftovers.cls) fail(name + ': после ухода с экрана раздела осталась строка / класс (' + JSON.stringify(R.leftovers) + ')');
    } finally {
        await bctx.close();
    }
}
if (process.argv.includes('--sec-tabs-only')) {
    for (const w of [1920, 1280]) { try { await streamSecTabs(w); } catch (e) { fail('«Стрим» вкладки на экране раздела ' + w + ': проверка упала: ' + e.message); } }
    await browser.close(); server.close(); report.ok = !report.problems.length; console.log(JSON.stringify(report, null, 1)); process.exit(report.ok ? 0 : 1);
}
if (process.argv.includes('--svc-tabs-only')) {
    for (const w of [1920, 1280]) { try { await streamSvcTabs(w); } catch (e) { fail('«Стрим» вкладки сервисов ' + w + ': проверка упала: ' + e.message); } }
    await browser.close(); server.close(); report.ok = !report.problems.length; console.log(JSON.stringify(report, null, 1)); process.exit(report.ok ? 0 : 1);
}

// «Стрим», окно «Мои сервисы», вариант A (владелец 2026-12-05): 1920×1080 и 1280×720 — три раздела («Сервисы», «Подборки»,
// «Разделы Lampa»); всё в безопасной зоне 5 % и без прокрутки; текст ≥ 28 / 19 px; до каждой плитки и «Готово» доходят
// стрелки (граф переходов пульта от первой плитки); рамка фокуса плитки ≥ 4 px при 1920 (≥ 2.7 при 1280) и ≥ 3 : 1 к фону,
// у «Готово» — кольцо; логотип сервиса загрузился или видно название; «Готово» сохраняет, «Назад» — без изменений; вкладка
// раздела на главной: фокус на ней ничего не открывает, ОК — открывает раздел (главная не перестраивается).
// Снимки — --shots <папка>. --svp-only
async function streamSvp(width) {
    const height = width === 1920 ? 1080 : 720, name = '«Стрим» «Мои сервисы» ' + width + '×' + height, minPx = width === 1920 ? 28 : 19, ring = 4;
    const SL = width * 0.05, ST = height * 0.05, SR = width * 0.95, SB = height * 0.95;
    const bctx = await browser.newContext({ viewport: { width, height }, locale: 'ru-RU' });
    const page = await bctx.newPage();
    page.on('pageerror', e => { const s = String(e.stack || e.message); if (OURS.test(s)) report.ourErrors.push(s.split('\n').slice(0, 3).join(' | ')); });
    const rep = report['streamSvp_' + width] = {};
    const shot = async n => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'svp-' + n + '-' + width + '.png') }); };
    const key = async (k, ms) => { await page.keyboard.press(k); await page.waitForTimeout(ms === undefined ? 350 : ms); };
    const MINE = ['netflix', 'kinopoisk', 'okko', 'tr', 'sec_tv', 'sec_relise'];
    try {
        await page.addInitScript(mine => { try {
            localStorage.setItem('bs_gh_update', 'false'); localStorage.setItem('bs_look_asked', '1'); localStorage.removeItem('bs_upd'); localStorage.setItem('bs_beta', 'true'); localStorage.setItem('bs_home_style', 'stream');
            if (!sessionStorage.getItem('svp_set')) { sessionStorage.setItem('svp_set', '1'); localStorage.setItem('bs_svc_mig1', '1'); localStorage.setItem('bs_svc_mine', JSON.stringify(mine)); localStorage.removeItem('bs_svc_tab'); }
        } catch (e) {} }, MINE);
        await page.goto(base + 'index.html');
        const up = await page.waitForFunction(() => document.querySelectorAll('.activity--active .card').length > 3 && !!document.querySelector('.activity--active .bs-tab'), null, { timeout: 90000 }).then(() => true, () => false);
        if (!up) return report.warnings.push(name + ': главная с вкладками не появилась за 90 с — не проверено');
        await page.waitForTimeout(2500);
        const open = async () => {
            await page.evaluate(() => BSStream._svc.pick());
            return page.waitForFunction(() => document.querySelectorAll('.bs-svp .bs-svp__t').length > 10, null, { timeout: 10000 }).then(() => true, () => false);
        };
        if (!await open()) return fail(name + ': окно не открылось');
        // логотипы: ждём, пока каждый загрузится или уберётся (не дольше 10 с)
        await page.waitForFunction(() => [...document.querySelectorAll('.bs-svp img')].every(i => i.complete), null, { timeout: 10000 }).catch(() => {});
        await page.waitForTimeout(600);
        const look = rep.look = await page.evaluate(([SL, ST, SR, SB]) => {
            const w = document.querySelector('.bs-svp'), R = e => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; };
            const out = { secs: [...w.querySelectorAll('.bs-svp__sec')].map(e => e.firstChild.textContent.trim()), outside: [], small: [], logos: { loaded: 0, text: 0, bad: [] }, overflow: [] };
            const els = [...w.querySelectorAll('.bs-svp__title,.bs-svp__sub,.bs-svp__sec,.bs-svp__t,.bs-svp__cnt,.bs-svp__done,.bs-svp__hint')];
            els.forEach(e => { const r = R(e); if (r.l < SL - 0.5 || r.t < ST - 0.5 || r.r > SR + 0.5 || r.b > SB + 0.5) out.outside.push((e.getAttribute('data-svc') || e.className.split(' ')[0]) + ' ' + [r.l, r.t, r.r, r.b].map(Math.round).join(',')); });
            out.scroll = w.scrollHeight > w.clientHeight + 1 || document.querySelector('.bs-svp__box').getBoundingClientRect().bottom > innerHeight;
            const texts = [...w.querySelectorAll('.bs-svp__title,.bs-svp__sub,.bs-svp__sec,.bs-svp__secn,.bs-svp__n,.bs-svp__cnt,.bs-svp__done,.bs-svp__hint,.bs-svp__key')]
                .filter(e => +getComputedStyle(e).opacity > 0.1 && e.offsetWidth > 0);
            texts.forEach(e => { const px = parseFloat(getComputedStyle(e).fontSize); out.minPx = Math.min(out.minPx || 99, px); if (px < 0) out.small.push(e.className); });
            out.small = texts.map(e => [e.className.split(' ')[0] + ' «' + e.textContent.trim().slice(0, 20) + '»', Math.round(parseFloat(getComputedStyle(e).fontSize) * 10) / 10]);
            [...w.querySelectorAll('.bs-svp__n')].forEach(e => { if (+getComputedStyle(e).opacity > 0.1 && e.scrollWidth > e.clientWidth + 1) out.overflow.push(e.textContent); });
            [...w.querySelectorAll('.bs-svp__t--svc')].forEach(t => {
                const im = t.querySelector('img'), n = t.querySelector('.bs-svp__n');
                const imOk = !!im && im.complete && im.naturalWidth > 0 && t.classList.contains('bs-svp__t--lg') && +getComputedStyle(im).opacity > 0.5;
                const nOk = !!n && +getComputedStyle(n).opacity > 0.9 && n.textContent.trim().length > 1;
                if (imOk) out.logos.loaded++; else if (nOk && !(im && t.classList.contains('bs-svp__t--lg'))) out.logos.text++; else out.logos.bad.push(t.getAttribute('data-svc'));
            });
            out.sections = [...w.querySelectorAll('.bs-svp__t--sec')].map(t => t.getAttribute('data-svc'));
            out.count = w.querySelector('.bs-svp__cnt').textContent;
            return out;
        }, [SL, ST, SR, SB]);
        await shot('open');
        if (look.secs.join('|') !== 'Сервисы|Подборки|Разделы Lampa') fail(name + ': разделы окна — «' + look.secs.join(' · ') + '» (ждали «Сервисы · Подборки · Разделы Lampa»)');
        if (look.sections.indexOf('sec_relise') < 0 || look.sections.indexOf('sec_tv') < 0) fail(name + ': в «Разделы Lampa» нет «Релизы» или «Телеканалы» (' + look.sections.join(',') + ')');
        if (look.outside.length) fail(name + ': за безопасной зоной 5 %: ' + look.outside.join('; '));
        if (look.scroll) fail(name + ': окно не влезает в экран (прокрутка)');
        look.small.filter(x => x[1] < minPx).forEach(x => fail(name + ': текст ' + x[0] + ' ' + x[1] + ' px (мин ' + minPx + ')'));
        if (look.overflow.length) fail(name + ': название не влезает в плитку: ' + look.overflow.join(', '));
        if (look.logos.bad.length) fail(name + ': плитки без логотипа и без названия (или пустой логотип): ' + look.logos.bad.join(', '));
        if (!look.logos.loaded) report.warnings.push(name + ': ни один логотип не загрузился (TMDB?) — видны названия');
        // граф пульта: для каждой плитки и «Готово» — куда ведёт каждая стрелка; от первой плитки достижимо всё
        const ids = await page.evaluate(() => [...document.querySelectorAll('.bs-svp .selector')].map(e => e.getAttribute('data-svc') || 'done'));
        const sel = id => id === 'done' ? '.bs-svp .bs-svp__done' : '.bs-svp [data-svc="' + id + '"]';
        const graph = {};
        for (const id of ids) {
            graph[id] = [];
            for (const k of ['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp']) {
                await page.evaluate(s => Lampa.Controller.collectionFocus(document.querySelector(s), document.querySelector('.bs-svp')), sel(id));
                await key(k, 60);
                const to = await page.evaluate(() => { const f = document.querySelector('.bs-svp .selector.focus'); return f ? f.getAttribute('data-svc') || 'done' : ''; });
                if (to && to !== id) graph[id].push(to);
            }
        }
        const seen = new Set([ids[0]]), q = [ids[0]];
        while (q.length) { const c = q.shift(); (graph[c] || []).forEach(n => { if (!seen.has(n)) { seen.add(n); q.push(n); } }); }
        const lost = ids.filter(id => !seen.has(id));
        rep.reach = { total: ids.length, reached: seen.size, lost };
        if (lost.length) fail(name + ': стрелками не дойти до: ' + lost.join(', '));
        // рамка фокуса: плитка сервиса, плитка раздела, «Готово»
        const ringOf = async id => {
            await page.evaluate(s => Lampa.Controller.collectionFocus(document.querySelector(s), document.querySelector('.bs-svp')), sel(id));
            await page.waitForTimeout(450);
            return page.evaluate(s => {
                const e = document.querySelector(s), cs = getComputedStyle(e), b = getComputedStyle(e, ':before'), r = e.getBoundingClientRect();
                const sc = r.width / (e.offsetWidth || 1), lin = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
                const L = c => { const m = (String(c).match(/[\d.]+/g) || [0, 0, 0]).map(Number); return 0.2126 * lin(m[0]) + 0.7152 * lin(m[1]) + 0.0722 * lin(m[2]); };
                const bg = L(getComputedStyle(document.querySelector('.bs-svp')).backgroundColor);
                let w = 0, col = '';
                if (e.classList.contains('bs-svp__done')) { const m = /rgb\(243, 245, 250\) 0px 0px 0px ([\d.]+)px/.exec(cs.boxShadow), m0 = /rgb\(11, 19, 38\) 0px 0px 0px ([\d.]+)px/.exec(cs.boxShadow); w = m && m0 ? (+m[1] - +m0[1]) * sc : 0; col = 'rgb(243,245,250)'; }
                else if (+b.opacity > 0.9) { w = parseFloat(b.borderTopWidth) * sc; col = b.borderTopColor; }
                const c = L(col || 'rgb(0,0,0)');
                return { w: Math.round(w * 10) / 10, cr: Math.round((Math.max(c, bg) + 0.05) / (Math.min(c, bg) + 0.05) * 10) / 10, scale: Math.round(sc * 100) / 100,
                    r: [r.left, r.top, r.right, r.bottom].map(Math.round) };
            }, sel(id));
        };
        rep.ring = {};
        for (const [id, tag] of [['netflix', 'focus-service'], ['sec_relise', 'focus-section'], ['done', 'focus-done']]) {
            if (ids.indexOf(id) < 0) continue;
            const m = rep.ring[id] = await ringOf(id);
            await shot(tag);
            if (m.w < ring - 0.05) fail(name + ': рамка фокуса «' + id + '» ' + m.w + ' px (мин ' + Math.round(ring * 10) / 10 + ')');
            if (m.cr < 3) fail(name + ': рамка фокуса «' + id + '» к фону ' + m.cr + ' : 1 (мин 3)');
            if (m.scale < 1.05) fail(name + ': «' + id + '» в фокусе не растёт (' + m.scale + ')');
            if (m.r[0] < SL - 16 || m.r[2] > SR + 16 || m.r[3] > SB + 16) fail(name + ': «' + id + '» в фокусе далеко за безопасной зоной (' + m.r.join(',') + ')');
        }
        // «Готово» сохраняет: отметить Hulu (ОК), снять Okko — «Готово» (ОК)
        const mine = () => page.evaluate(() => JSON.parse(localStorage.getItem('bs_svc_mine') || '[]').join());
        const ok = async id => { await page.evaluate(s => Lampa.Controller.collectionFocus(document.querySelector(s), document.querySelector('.bs-svp')), sel(id)); await key('Enter', 250); };
        await ok('hulu'); await ok('okko');
        const cnt = await page.evaluate(() => document.querySelector('.bs-svp__cnt').textContent);
        await ok('done');
        await page.waitForTimeout(2500);
        const saved = await mine(), closed = await page.evaluate(() => !document.querySelector('.bs-svp'));
        rep.save = { saved, closed, cnt };
        if (!closed || saved !== 'netflix,kinopoisk,tr,sec_tv,sec_relise,hulu') fail(name + ': «Готово» не сохранило (bs_svc_mine «' + saved + '», окно закрыто: ' + closed + ')');
        // «Назад» — без изменений
        if (await open()) {
            await ok('disney');
            await key('Backspace', 800);
            const after = await mine(), gone = await page.evaluate(() => !document.querySelector('.bs-svp'));
            rep.back = { after, gone };
            if (!gone || after !== saved) fail(name + ': «Назад» изменил выбор или не закрыл окно (' + after + ')');
        } else fail(name + ': окно не открылось второй раз');
        // вкладка раздела на главной
        await page.waitForFunction(() => !!document.querySelector('.activity--active .bs-tab[data-tab="tab:sec_relise"]'), null, { timeout: 20000 }).catch(() => {});
        const tabs = rep.tabs = await page.evaluate(() => [...document.querySelectorAll('.activity--active .bs-tab')].map(e => e.getAttribute('data-tab')));
        if (tabs.join() !== 'tab:all,tab:netflix,tab:kinopoisk,tab:tr,tab:hulu,tab:sec_tv,tab:sec_relise,tab:mine') fail(name + ': вкладки главной — ' + tabs.join(', ') + ' (ждали разделы после сервисов)');
        const act = () => page.evaluate(() => { const a = Lampa.Activity.active() || {}; return { comp: a.component || '', n: Lampa.Activity.all().length, src: a.source || '' }; });
        const a0 = await act();
        await page.evaluate(() => { const a = document.querySelector('.activity--active'), t = a.querySelector('.bs-tab[data-tab="tab:sec_relise"]'); Lampa.Controller.toggle('content'); Lampa.Controller.collectionSet(a); Lampa.Controller.collectionFocus(t, a); });
        await page.waitForTimeout(1800);                                   // дольше остановки фокуса (SVC_DWELL)
        await shot('home-tab-section');
        const a1 = await act();
        if (a1.comp !== 'main' || a1.n !== a0.n) fail(name + ': фокус на вкладке «Релизы» открыл экран (' + a1.comp + ') — должен только ОК');
        await key('Enter', 3000);
        const a2 = rep.sectionOpen = await act();
        if (a2.comp === 'main' || a2.n <= a0.n) fail(name + ': ОК на вкладке «Релизы» не открыл раздел (экран ' + a2.comp + ', экранов ' + a2.n + ')');
        else if (a2.comp !== 'relise') report.warnings.push(name + ': ОК на «Релизы» открыл «' + a2.comp + '»');
        await shot('section-open');
        await key('Backspace', 2500);
        const a3 = await act();
        const focusedTab = await page.evaluate(() => { const e = document.querySelector('.activity--active .bs-tab.focus'); return e && e.getAttribute('data-tab') || ''; });
        rep.sectionBack = { comp: a3.comp, focusedTab };
        if (a3.comp !== 'main' || focusedTab !== 'tab:sec_relise') fail(name + ': «Назад» из раздела не вернул фокус на вкладку «Релизы» (' + a3.comp + ', ' + focusedTab + ')');
    } finally {
        await bctx.close();
    }
}
if (process.argv.includes('--svp-only')) {
    for (const w of [1920, 1280]) { try { await streamSvp(w); } catch (e) { fail('«Стрим» «Мои сервисы» ' + w + ': проверка упала: ' + e.message); } }
    await browser.close(); server.close(); report.ok = !report.problems.length; console.log(JSON.stringify(report, null, 1)); process.exit(report.ok ? 0 : 1);
}

// «Стрим», окно «Мои сервисы» — плавность пульта (владелец 2026-12-06, 2.4.28: «во вкладке мои сервисы управление с пультом
// лагает»). Процессор ×6 (как ТВ Tizen ~Chromium 85), 1920×1080 и 1280×720: стрелки змейкой по всем рядам до «Готово», вверх
// обратно, ОК — отметка и снятие. По каждому нажатию из трассы Chromium: обработка клавиши (JS вместе с принудительной
// раскладкой внутри), из неё своё (bsstream.js, по сэмплам профиля), пересчёт стилей, раскладка, отрисовка, слои; длинные
// задачи; после серии — узлы DOM, декодированные картинки (и их размер), слои. Предел — 16 мс работы главного потока на
// нажатие при ×6 (стандарт §C2). Разбор по нажатиям — SVCLAG_DUMP=<папка>. --svc-lag-only
async function streamSvcLag(width) {
    const height = width === 1920 ? 1080 : 720, name = '«Стрим» «Мои сервисы» пульт ' + width + '×' + height, LIM = 16;
    const bctx = await browser.newContext({ viewport: { width, height }, locale: 'ru-RU' });
    const page = await bctx.newPage();
    page.on('pageerror', e => { const s = String(e.stack || e.message); if (OURS.test(s)) report.ourErrors.push(s.split('\n').slice(0, 3).join(' | ')); });
    const R = report['streamSvcLag_' + width] = {};
    const MINE = ['netflix', 'kinopoisk', 'okko', 'tr', 'sec_tv'];
    try {
        await page.addInitScript(mine => { try {
            localStorage.setItem('bs_gh_update', 'false'); localStorage.setItem('bs_look_asked', '1'); localStorage.removeItem('bs_upd'); localStorage.setItem('bs_beta', 'true'); localStorage.setItem('bs_home_style', 'stream');
            localStorage.setItem('bs_svc_mig1', '1'); localStorage.setItem('bs_svc_mine', JSON.stringify(mine)); localStorage.removeItem('bs_svc_tab');
        } catch (e) {} }, MINE);
        await page.goto(base + 'index.html');
        const up = await page.waitForFunction(() => document.querySelectorAll('.activity--active .card').length > 3 && !!document.querySelector('.activity--active .bs-tab'), null, { timeout: 90000 }).then(() => true, () => false);
        if (!up) return report.warnings.push(name + ': главная с вкладками не появилась за 90 с — не проверено');
        await page.waitForTimeout(3000);
        await page.evaluate(() => BSStream._svc.pick());
        if (!await page.waitForFunction(() => document.querySelectorAll('.bs-svp .bs-svp__t').length > 10, null, { timeout: 10000 }).then(() => true, () => false)) return fail(name + ': окно не открылось');
        await page.waitForFunction(() => [...document.querySelectorAll('.bs-svp img')].every(i => i.complete), null, { timeout: 10000 }).catch(() => {});
        await page.waitForTimeout(1500);
        if (process.env.SVCLAG_EXP) await page.evaluate(js => { (0, eval)(js); }, process.env.SVCLAG_EXP);       // опыт: свой код до замера
        await page.evaluate(() => { const w = document.querySelector('.bs-svp'); Lampa.Controller.collectionFocus(w.querySelector('.bs-svp__t'), w); });
        await page.waitForTimeout(500);
        // первое нажатие клавиатуры после загрузки страницы Chromium пересчитывает стили всего документа (:focus-visible) —
        // один раз за жизнь страницы, не про окно: делаем его до замера
        await page.keyboard.press('ArrowRight'); await page.waitForTimeout(600); await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(600);
        // ряды окна: змейка вправо / влево по каждому ряду, вниз до «Готово», затем вверх до первого ряда; два ОК во втором ряду
        const rows = await page.evaluate(() => { const ys = []; document.querySelectorAll('.bs-svp .selector').forEach(e => { const t = Math.round(e.getBoundingClientRect().top); if (ys.indexOf(t) < 0) ys.push(t); }); return ys.length; });
        const keys = [];
        for (let r = 0; r < rows - 1; r++) { for (let i = 0; i < 6; i++) keys.push(r % 2 ? 'ArrowLeft' : 'ArrowRight'); if (r === 1) keys.push('Enter', 'Enter'); keys.push('ArrowDown'); }
        for (let r = 0; r < rows; r++) keys.push('ArrowUp');
        const cdp = await bctx.newCDPSession(page);
        await cdp.send('Performance.enable');
        await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
        await page.evaluate(() => { window.__lt = []; try { new PerformanceObserver(l => l.getEntries().forEach(e => __lt.push([e.startTime, e.duration]))).observe({ entryTypes: ['longtask'] }); } catch (e) {} });
        const mv = (m, k) => (m.find(x => x.name === k) || {}).value || 0, m0 = (await cdp.send('Performance.getMetrics')).metrics;
        const events = [];
        cdp.on('Tracing.dataCollected', d => { for (const e of d.value) events.push(e); });
        const traceDone = new Promise(res => cdp.once('Tracing.tracingComplete', res));
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
        await cdp.send('Tracing.start', { categories: 'devtools.timeline,disabled-by-default-devtools.timeline' + (process.env.SVCLAG_INV ? ',disabled-by-default-devtools.timeline.invalidationTracking' : ''), transferMode: 'ReportEvents' });
        await cdp.send('Profiler.start');
        const GAP = 400, seq = [];
        const focused = () => page.evaluate(() => { const f = document.querySelector('.bs-svp .selector.focus'); return f ? f.getAttribute('data-svc') || 'done' : ''; });
        for (const k of keys) { await page.keyboard.press(k); await page.waitForTimeout(GAP); seq.push({ k, to: await focused() }); }
        const { profile } = await cdp.send('Profiler.stop');
        await cdp.send('Tracing.end'); await traceDone;
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
        const m1 = (await cdp.send('Performance.getMetrics')).metrics;
        const isKd = e => e.name === 'EventDispatch' && e.args && e.args.data && e.args.data.type === 'keydown';
        const kd0 = events.find(e => e.ph === 'X' && isKd(e));
        if (!kd0) return fail(name + ': в трассе нет нажатий — замер не удался');
        const ev = events.filter(e => e.pid === kd0.pid && e.tid === kd0.tid && e.ph === 'X');
        const kd = ev.filter(isKd).sort((a, b) => a.ts - b.ts);
        // сэмплы профиля (мкс, шкала трассы): чьё — ближайшая JS-функция не из jQuery; bsstream.js — своё
        const byId = {}, parent = {}; profile.nodes.forEach(nd => { byId[nd.id] = nd; (nd.children || []).forEach(c => { parent[c] = nd.id; }); });
        const smp = []; let t = profile.startTime;
        profile.samples.forEach((id, i) => {
            const d = profile.timeDeltas[i + 1] || 200; t += profile.timeDeltas[i] || 0;
            const nd = byId[id]; if (!nd || /^\((idle|program|garbage collector|root)\)$/.test(nd.callFrame.functionName)) return;
            let who = 'other';
            for (let x = id; x !== undefined; x = parent[x]) { const cf = byId[x] && byId[x].callFrame, u = cf ? cf.url.split('?')[0] : ''; if (!cf || cf.scriptId === '0' || /jquery/.test(u)) continue; who = /bsstream\.js$/.test(u) ? 'ours' : (u.split('/').pop() || 'anon'); break; }
            smp.push([t, d, who, nd.callFrame.functionName + '@' + (nd.callFrame.url.split('/').pop() || '') + ':' + nd.callFrame.lineNumber]);
        });
        const lt = await page.evaluate(() => window.__lt.slice());
        const r1 = v => Math.round(v * 10) / 10;
        const per = kd.map((e, i) => {
            const a = e.ts, b = i + 1 < kd.length ? kd[i + 1].ts : a + GAP * 1000, inK = x => x.ts >= a && x.ts <= a + e.dur;
            const sum = (n, f) => r1(ev.filter(x => x.name === n && x.ts >= a && x.ts < b && (!f || f(x))).reduce((s, x) => s + (x.dur || 0), 0) / 1000);
            const inS = smp.filter(s => s[0] >= a && s[0] <= a + e.dur), who = {}, fns = {};
            inS.forEach(s => { who[s[2]] = (who[s[2]] || 0) + s[1]; fns[s[3]] = (fns[s[3]] || 0) + s[1]; });
            const p = { k: seq[i] ? seq[i].k : '?', to: seq[i] ? seq[i].to : '', keyMs: r1(e.dur / 1000), oursMs: r1((who.ours || 0) / 1000),
                forcedLayoutMs: sum('Layout', inK), forcedStyleMs: sum('UpdateLayoutTree', inK),
                styleMs: sum('UpdateLayoutTree'), layoutMs: sum('Layout'), paintMs: sum('Paint') + sum('PaintImage') * 0, compMs: r1(sum('UpdateLayer') + sum('UpdateLayerTree') + sum('Layerize') + sum('CompositeLayers')),
                decodeMs: sum('Decode Image') + sum('ImageDecodeTask'),
                styleEls: ev.filter(x => x.name === 'UpdateLayoutTree' && x.ts >= a && x.ts < b).reduce((s, x) => s + ((x.args && (x.args.elementCount || (x.args.data && x.args.data.elementCount))) || 0), 0),
                who: Object.keys(who).map(k => k + ' ' + r1(who[k] / 1000)).join(', '),
                top: Object.keys(fns).sort((x, y) => fns[y] - fns[x]).slice(0, 4).map(k => k + ' ' + r1(fns[k] / 1000)).join(', ') };
            // работа главного потока на нажатие: обработка клавиши + стили / раскладка вне её + отрисовка + слои
            p.frameMs = r1(p.keyMs + p.styleMs - p.forcedStyleMs + p.layoutMs - p.forcedLayoutMs + p.paintMs + p.compMs);
            return p;
        });
        const max = f => r1(Math.max(0, ...per.map(f))), avg = f => r1(per.reduce((s, p) => s + f(p), 0) / Math.max(1, per.length));
        const F = ['keyMs', 'oursMs', 'forcedLayoutMs', 'styleMs', 'layoutMs', 'paintMs', 'compMs', 'frameMs'];
        R.keys = per.length; R.sent = keys.length; R.max = {}; R.avg = {};
        F.forEach(f => { R.max[f] = max(p => p[f]); R.avg[f] = avg(p => p[f]); });
        R.byKind = {};
        ['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp', 'Enter'].forEach(k => { const s = per.filter(p => p.k === k); if (s.length) R.byKind[k] = { n: s.length, keyAvgMs: r1(s.reduce((x, p) => x + p.keyMs, 0) / s.length), frameAvgMs: r1(s.reduce((x, p) => x + p.frameMs, 0) / s.length), frameMaxMs: Math.max(...s.map(p => p.frameMs)) }; });
        R.longTasks = { n: lt.length, maxMs: Math.round(Math.max(0, ...lt.map(x => x[1]))) };
        R.counts = { recalcStyle: mv(m1, 'RecalcStyleCount') - mv(m0, 'RecalcStyleCount'), layout: mv(m1, 'LayoutCount') - mv(m0, 'LayoutCount') };
        R.worst = per.slice().sort((a, b) => b.frameMs - a.frameMs).slice(0, 4);
        if (process.env.SVCLAG_DUMP) {
            const inv = process.env.SVCLAG_INV ? events.filter(e => /Invalidation|ScheduleStyle/.test(e.name)).slice(0, 4000).map(e => ({ n: e.name, ts: e.ts, d: e.args && e.args.data })) : [];
            const big = ev.filter(e => e.dur > 1000 && e.ts >= kd[0].ts).map(e => [e.ts, Math.round(e.dur / 100) / 10, e.name, JSON.stringify((e.args && (e.args.elementCount || e.args.beginData || (e.args.data && (e.args.data.type || e.args.data.functionName || e.args.data.url)))) || '').slice(0, 80)]);
            fs.writeFileSync(path.join(process.env.SVCLAG_DUMP, 'svclag-' + width + '.json'), JSON.stringify({ per, seq, kd: kd.map(e => e.ts), inv, big }, null, 1));
        }
        // DOM, картинки, слои
        Object.assign(R, await page.evaluate(() => {
            const w = document.querySelector('.bs-svp'), imgs = [...w.querySelectorAll('img')].filter(i => i.complete && i.naturalWidth > 0);
            return { domAll: document.getElementsByTagName('*').length, domWin: w.getElementsByTagName('*').length, selectors: w.querySelectorAll('.selector').length,
                images: imgs.length, imageMpx: Math.round(imgs.reduce((s, i) => s + i.naturalWidth * i.naturalHeight, 0) / 1e4) / 100,
                imageMaxW: Math.max(0, ...imgs.map(i => i.naturalWidth)), imageShownMaxW: Math.max(0, ...imgs.map(i => Math.round(i.getBoundingClientRect().width))) };
        }));
        await cdp.send('LayerTree.enable');
        R.layers = await new Promise(res => {
            const to = setTimeout(() => res(-1), 4000);
            cdp.on('LayerTree.layerTreeDidChange', d => { if (d.layers) { clearTimeout(to); res(d.layers.filter(l => l.drawsContent).length); } });
            page.evaluate(() => { const w = document.querySelector('.bs-svp'); w.style.outlineColor = 'transparent'; }).catch(() => {});
        });
        if (!seq.some(s => s.to === 'done')) fail(name + ': змейка не дошла до «Готово» (' + seq.map(s => s.to).join(' ') + ')');
        if (seq[seq.length - 1].to === 'done') fail(name + ': «вверх» с «Готово» не вернул к плиткам');
        if (per.length < keys.length) report.warnings.push(name + ': в трассе ' + per.length + ' нажатий из ' + keys.length);
        // пределы. Свой JS на нажатие — ≤ 16 мс при ×6 (стандарт §C2) в каждом нажатии; весь JS нажатия (с пультом ядра) — в среднем
        // (отдельное нажатие на ПК под трассой бывает дольше из-за сборки мусора — предупреждение); слоёв ≤ 20 (§C2). Работа главного
        // потока на нажатие со стилями, раскладкой и отрисовкой: до исправления 2.4.28 — 65–115 мс в среднем (переходы плиток,
        // слои главной под окном), после — 16–32; предел 45 в среднем ловит возврат прежнего.
        const det = ' (JS ' + R.max.keyMs + ', своё ' + R.max.oursMs + ', стили ' + R.max.styleMs + ', раскладка ' + R.max.layoutMs + ', отрисовка ' + R.max.paintMs + ', слои ' + R.max.compMs + ')';
        if (R.max.oursMs > LIM) fail(name + ': свой JS (bsstream.js) на нажатие до ' + R.max.oursMs + ' мс при CPU ×6 (предел ' + LIM + ')');
        if (R.avg.keyMs > LIM) fail(name + ': JS нажатия в среднем ' + R.avg.keyMs + ' мс при CPU ×6 (предел ' + LIM + ')');
        else if (R.max.keyMs > LIM) report.warnings.push(name + ': JS одного нажатия до ' + R.max.keyMs + ' мс при CPU ×6 (среднее ' + R.avg.keyMs + '; пульт ядра / сборка мусора)');
        if (R.layers > 20) fail(name + ': композитных слоёв при открытом окне ' + R.layers + ' (предел 20)');
        if (R.avg.frameMs > 45) fail(name + ': главный поток на нажатие в среднем ' + R.avg.frameMs + ' мс при CPU ×6 (предел 45)' + det);
        else if (R.max.frameMs > 50) report.warnings.push(name + ': главный поток на одно нажатие до ' + R.max.frameMs + ' мс при CPU ×6' + det);
        if (R.longTasks.n > 3) report.warnings.push(name + ': длинных задач (> 50 мс) при нажатиях: ' + R.longTasks.n + ', до ' + R.longTasks.maxMs + ' мс');
        // под окном Lampa не рисуется, «Назад» — снова видна
        const hid = await page.evaluate(() => [getComputedStyle(document.getElementById('app')).visibility, document.querySelector('.bs-svp') ? 1 : 0]);
        await page.keyboard.press('Backspace'); await page.waitForTimeout(800);
        const shown = await page.evaluate(() => [getComputedStyle(document.getElementById('app')).visibility, document.querySelector('.bs-svp') ? 1 : 0, document.body.classList.contains('bs-svp-on')]);
        R.under = { open: hid[0], closed: shown[0] };
        if (hid[0] !== 'hidden') fail(name + ': под открытым окном Lampa рисуется (#app ' + hid[0] + ')');
        if (shown[1] || shown[2] || shown[0] !== 'visible') fail(name + ': после «Назад» окно не закрылось или Lampa не видна (' + shown.join(', ') + ')');
    } finally {
        await bctx.close();
    }
}
if (process.argv.includes('--svc-lag-only')) {
    for (const w of (process.env.SVCLAG_W ? [+process.env.SVCLAG_W] : [1920, 1280])) { try { await streamSvcLag(w); } catch (e) { fail('«Стрим» «Мои сервисы» пульт ' + w + ': проверка упала: ' + e.message); } }
    await browser.close(); server.close(); report.ok = !report.problems.length; console.log(JSON.stringify(report, null, 1)); process.exit(report.ok ? 0 : 1);
}

// Не та серия (владелец 2026-12-05: «в турецких сериалах открываются другие серии», «новых сезонов нет, но ошибка»).
// Настоящие плагины и сеть. У турецкого сериала просим серию сезона, которого в источниках нет точно (число сезонов по
// TMDB + 5): до 2.4.26 плагин (Z01) оставался на своём сезоне и включал серию с тем же номером оттуда под «Включаю:
// сезон N…». Плеер не должен запуститься, человеку — «Сезона N в источниках пока нет». Источники не ответили — не
// проверено (предупреждение). --turk-src-only
const TURK_SRC = [{ id: 95603, name: 'Основание: Осман' }, { id: 74823, name: 'Чукур' }];
async function turkSrc() {
    const name = 'не та серия (турецкий сериал, настоящие источники)';
    const bctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'ru-RU' });
    const page = await bctx.newPage();
    page.on('pageerror', e => { const s = String(e.stack || e.message); if (OURS.test(s)) report.ourErrors.push(s.split('\n').slice(0, 3).join(' | ')); });
    const rep = report.turkSrc = [];
    try {
        await page.addInitScript(() => { try {
            localStorage.setItem('bs_gh_update', 'false'); localStorage.setItem('bs_look_asked', '1'); localStorage.removeItem('bs_upd'); localStorage.setItem('bs_beta', 'true'); localStorage.setItem('bs_home_style', 'stream');
            localStorage.setItem('bs_src_main', 'z01');
        } catch (e) {} });
        await page.goto(base + 'index.html');
        const up = await page.waitForFunction(() => document.querySelectorAll('.activity--active .card').length > 3 && !!Lampa.Component.get('lampac_z'), null, { timeout: 90000 }).then(() => true, () => false);
        if (!up) return report.warnings.push(name + ': главная или плагин Z01 не загрузились за 90 с — не проверено');
        await page.waitForTimeout(2000);
        for (const c of TURK_SRC) {
            await page.evaluate(() => {
                window.__ts = { play: [], noty: [], lists: 0 };
                if (window.__tsHook) return;
                window.__tsHook = 1;
                const P = Lampa.Player.play; Lampa.Player.play = function (d) { window.__ts.play.push(String(d && d.url || '').slice(-60)); return P.apply(this, arguments); };
                const N = Lampa.Noty.show; Lampa.Noty.show = function (x) {
                    const ts = window.__ts;
                    ts.noty.push(String(x));
                    if (String(x).includes('Сезона ' + ts.want + ' в источниках пока нет') && ts.messageMs == null) ts.messageMs = Math.round(performance.now() - ts.start);
                    return N.apply(this, arguments);
                };
                const D = BSContinue.onDraw; BSContinue.onDraw = function (items) { if ((items || []).some(i => i && i.episode)) window.__ts.lists++; return D.apply(this, arguments); };
            });
            await page.evaluate(id => Lampa.Activity.push({ url: '', component: 'full', id, method: 'tv', card: { id, source: 'tmdb' }, source: 'tmdb' }), c.id);
            const ok = await page.waitForFunction(() => !!document.querySelector('.activity--active .bs-sf-play'), null, { timeout: 20000 }).then(() => true, () => false);
            if (!ok) { report.warnings.push(name + ', «' + c.name + '»: карточка не открылась — не проверено'); continue; }
            await page.waitForTimeout(3000);
            const want = await page.evaluate(() => {
                const a = Lampa.Activity.active(), m = a.card || a.movie, s = (m.number_of_seasons | 0) + 5;
                Object.assign(window.__ts, { want: s, start: performance.now() });
                BSStream._seriesGo($(a.activity.render()), m, s, 2, 'z01'); return s;
            });
            const end = Date.now() + 60000;
            let st = null;
            while (Date.now() < end) {
                st = await page.evaluate(() => ({ play: window.__ts.play, noty: window.__ts.noty, lists: window.__ts.lists, messageMs: window.__ts.messageMs, veil: !!document.querySelector('.bs-veil'), opened: !!Lampa.Player.opened() }));
                if (st.play.length || (!st.veil && st.noty.some(x => /Сезона|Выберите серию|ни в одном источнике|не найден/.test(x)))) break;
                await page.waitForTimeout(250);
            }
            // После перебора streamManualOpen может заново открыть источник в момент уведомления.
            // Сверяем строки на экране и замеряем, когда они видны, включая загрузку открытого заново списка.
            const screen = st.messageMs == null ? null : await page.waitForFunction(() => {
                if (document.querySelector('.bs-veil')) return false;
                const rows = [...document.querySelectorAll('.activity--active .selector:is(.mo-tile, .online-prestige--full, .online, .lordfilm-item)')].filter(el => {
                    if (!el.querySelector('.online-prestige__episode-number') && !/(?:серия|эпизод)\s*\d+|\d+\s*(?:серия|эпизод)/i.test(el.textContent)) return false;
                    const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
                    return r.width > 0 && r.height > 0 && x >= 0 && x < innerWidth && y >= 0 && y < innerHeight && el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
                });
                return rows.length && { visibleEpisodeRows: rows.length, afterMessageMs: Math.round(performance.now() - window.__ts.start) - window.__ts.messageMs };
            }, null, { timeout: 2000 }).then(h => h.jsonValue(), () => null);
            st.play = await page.evaluate(() => window.__ts.play);
            rep.push({ title: c.name, season: want, lists: st.lists, messageMs: st.messageMs ?? null, visibleEpisodeRows: screen?.visibleEpisodeRows || 0, afterMessageMs: screen?.afterMessageMs ?? null, play: st.play, noty: st.noty.slice(-4) });
            if (st.play.length) fail(name + ', «' + c.name + '»: просили сезон ' + want + ' (его нет), а плеер запустился — включилась серия другого сезона (' + st.play[0] + ')');
            else if (!st.lists) report.warnings.push(name + ', «' + c.name + '»: Z01 не показал список серий — не проверено');
            else if (!st.noty.some(x => new RegExp('Сезона ' + want + ' в источниках пока нет').test(x))) fail(name + ', «' + c.name + '»: нет понятного сообщения «Сезона ' + want + ' в источниках пока нет» (' + st.noty.slice(-3).join(' / ') + ')');
            else if (!screen) fail(name + ', «' + c.name + '»: после сообщения на экране не видно строк серий');
            await page.evaluate(() => { try { BSSources.veilOff(); } catch (e) {} try { if (Lampa.Player.opened()) Lampa.Player.close(); } catch (e) {} });
            await page.waitForTimeout(800);
            for (let i = 0; i < 5; i++) { const cc = await page.evaluate(() => Lampa.Activity.active().component); if (cc === 'main') break; await page.keyboard.press('Escape'); await page.waitForTimeout(1200); }
        }
    } finally {
        await bctx.close();
    }
}
if (process.argv.includes('--turk-src-only')) {
    try { await turkSrc(); } catch (e) { fail('не та серия: проверка упала: ' + e.message); }
    if (report.ourErrors.length) fail('ошибки из наших файлов: ' + report.ourErrors.length);
    await browser.close(); server.close(); report.ok = !report.problems.length; console.log(JSON.stringify(report, null, 1)); process.exit(report.ok ? 0 : 1);
}

// Свой источник «Турецкие сериалы» (src/bsturkru.js): на приложении ТВ (заглушка tizen/webapis) у сериала из таблицы есть
// кнопка источника; «Смотреть» на 2 сезоне 12 серии включает 27-ю серию плеера (счёт подряд) с номером по TMDB; серию,
// которой у плеера нет (2 сезон 13), не включает — ни её, ни чужую; первый адрес плеера молчит — список со второго;
// экран списка: шрифт, фокус, пульт, «Назад». В обычном браузере источника нет (ни кнопки, ни в порядке поиска).
// Сеть подменена: таблица, страница плеера (настоящая, tests/fixtures/turkru-1610.html), ссылка, карточка TMDB. --turkru-only
const TURKRU_TV_STUB = () => {
    const nop = () => {};
    window.tizen = {
        tvinputdevice: { registerKey: nop, unregisterKey: nop, registerKeyBatch: nop, getSupportedKeys: () => [], getKey: () => null },
        application: { getCurrentApplication: () => ({ exit: nop, hide: nop, appInfo: { id: '0SG81L944p.Lampa', packageId: '0SG81L944p', version: '2.4.30' }, getRequestedAppControl: () => null }), launchAppControl: (a, b, ok, err) => { if (err) setTimeout(() => err({ name: 'NotFoundError' }), 0); }, getAppsInfo: ok => ok && ok([]), getAppInfo: () => ({ version: '2.4.30' }) },
        ApplicationControl: function () {}, ApplicationControlData: function () {},
        systeminfo: { getCapability: () => '6.5', getPropertyValue: (n, ok, err) => { if (err) setTimeout(() => err({}), 0); }, addPropertyValueChangeListener: () => 0 },
        tvaudiocontrol: { getVolume: () => 10, setVolume: nop, isMute: () => false, setMute: nop, setVolumeChangeListener: nop, unsetVolumeChangeListener: nop, playSound: nop },
        time: { getCurrentDateTime: () => new Date() },
    };
    const av = name => () => (name === 'getState' ? 'NONE' : name === 'getTotalTrackInfo' ? [] : 0);
    const avplay = {}; ['open', 'close', 'prepare', 'prepareAsync', 'play', 'pause', 'stop', 'seekTo', 'jumpForward', 'jumpBackward', 'getState', 'getDuration', 'getCurrentTime', 'setDisplayRect', 'setDisplayMethod', 'setListener', 'setStreamingProperty', 'getTotalTrackInfo', 'getCurrentStreamInfo', 'setSelectTrack', 'setSilentSubtitle', 'setSpeed', 'suspend', 'restore', 'restoreAsync', 'setTimeoutForBuffering', 'setBufferingParam', 'getAVPlay'].forEach(k => { avplay[k] = av(k); });
    window.webapis = { avplay, network: { getIp: () => '192.168.1.50', isConnectedToGateway: () => true, getActiveConnectionType: () => 1, getMac: () => '', addNetworkStateChangeListener: () => 0 }, productinfo: { getRealModel: () => 'EMU65', getModel: () => 'EMU65', getFirmware: () => 'T-EMU', getDuid: () => 'EMU', getVersion: () => '1' }, appcommon: { setScreenSaver: nop, AppCommonScreenSaverState: { SCREEN_SAVER_OFF: 0, SCREEN_SAVER_ON: 1 } }, tvinfo: { getVersion: () => '1' } };
};
const TURKRU_ID = 9900001;
// --from-2.4.30: два запуска в одном профиле Chromium. Пакет из настоящего тега, будущий CDN — из рабочей копии.
async function stageTurkruUpdate(ctx, page) {
    const old = file => execFileSync('git', ['show', 'v2.4.30:src/' + file], { cwd: ROOT, maxBuffer: 8 * 1024 * 1024 });
    const local = js => js.match(/var LOCAL = \[([^\]]*)\]/)[1].match(/'[^']+'/g).map(s => s.slice(1, -1));
    const oldUpdate = old('update.js'), before = local(oldUpdate.toString()), files = local(fs.readFileSync(path.join(ROOT, 'update.js'), 'utf8'));
    if (files.filter(f => f !== 'bsturkru.js').join() !== before.join() || files.filter(f => f === 'bsturkru.js').length !== 1 || files.at(-1) !== 'loader.js') throw Error('изменился состав или порядок модулей 2.4.30');
    const version = '9.9.99', prefix = 'https://cdn.jsdelivr.net/gh/sunic007/lampa-samsung@v' + version + '/src/';
    const headers = { 'Access-Control-Allow-Origin': '*' }, heads = new Set();
    await ctx.route(base + 'update.js', r => r.fulfill({ contentType: TYPES['.js'], body: oldUpdate }));
    for (const f of before) await ctx.route(base + f, r => r.fulfill({ contentType: TYPES['.js'], body: old(f) }));
    await ctx.route('https://raw.githubusercontent.com/sunic007/lampa-samsung/main/version.json*', r => r.fulfill({ headers, json: { version, files } }));
    await ctx.route(prefix + '*', r => {
        const f = r.request().url().slice(prefix.length);
        if (!files.includes(f) && f !== 'bs.css') return r.abort();
        if (r.request().method() === 'HEAD') heads.add(f);
        return r.fulfill({ headers, contentType: TYPES[path.extname(f)], path: path.join(ROOT, f) });
    });
    await page.goto(base + 'index.html');
    const staged = await page.evaluate(() => new Promise(resolve => BSUpdate.check(v => resolve(v))));
    if (staged !== version || heads.size !== files.length + 1) throw Error('пакет 2.4.30 не проверил все модули и CSS');
    return { prefix, files, version, heads: heads.size };
}
function turkruCard(path) {
    const season = /\/season\/(\d+)/.exec(path);
    if (season) { const n = +season[1], cnt = n === 1 ? 15 : 12; return { id: 100 + n, season_number: n, name: 'Сезон ' + n, episodes: Array.from({ length: cnt }, (x, i) => ({ id: n * 1000 + i, season_number: n, episode_number: i + 1, name: 'Серия ' + (i + 1), air_date: '2026-0' + n + '-01', runtime: 122, still_path: null })) }; }
    if (/\/tv\/\d+\/[a-z_]+/.test(path)) return { id: TURKRU_ID, results: [], cast: [], crew: [], backdrops: [], posters: [], logos: [] };
    return { id: TURKRU_ID, name: 'Проверочный турецкий сериал', original_name: 'Deneme Dizisi', original_language: 'tr', origin_country: ['TR'], first_air_date: '2026-01-10', last_air_date: '2026-12-03', status: 'Returning Series', in_production: true,
        number_of_seasons: 2, number_of_episodes: 54, episode_run_time: [122], overview: 'Проверка своего источника.', genres: [{ id: 18, name: 'драма' }], vote_average: 7, vote_count: 10, poster_path: null, backdrop_path: null,
        seasons: [{ id: 101, season_number: 1, episode_count: 15, name: 'Сезон 1', air_date: '2026-01-10' }, { id: 102, season_number: 2, episode_count: 39, name: 'Сезон 2', air_date: '2026-09-10' }],
        last_episode_to_air: { season_number: 2, episode_number: 12, air_date: '2026-12-03', runtime: 122 }, next_episode_to_air: null, networks: [], production_companies: [], production_countries: [{ iso_3166_1: 'TR', name: 'Турция' }], created_by: [], languages: ['tr'],
        external_ids: {}, content_ratings: { results: [] }, keywords: { results: [] }, alternative_titles: { results: [] }, videos: { results: [] }, credits: { cast: [], crew: [] }, recommendations: { results: [] }, similar: { results: [] } };
}
async function turkruSrc(width, opt) {
    opt = opt || {};
    const height = width === 1920 ? 1080 : 720, name = 'свой источник «Турецкие сериалы» ' + (opt.browser ? '(обычный браузер) ' : '') + width + '×' + height, minPx = width === 1920 ? 28 : 19;
    const bctx = await browser.newContext({ viewport: { width, height }, locale: 'ru-RU' });
    const page = await bctx.newPage();
    page.on('pageerror', e => { const s = String(e.stack || e.message); if (OURS.test(s)) report.ourErrors.push(s.split('\n').slice(0, 3).join(' | ')); });
    const rep = report['turkru_' + (opt.browser ? 'browser_' : '') + width] = { steps: [] }, cors = { 'Access-Control-Allow-Origin': '*' }, hits = [];
    const FIX = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'turkru-1610.html'), 'utf8');
    try {
        if (!opt.browser) await page.addInitScript(TURKRU_TV_STUB);
        await page.addInitScript(({ tv, upgrade }) => { try {
            const ls = { bs_gh_update: upgrade ? 'true' : 'false', bs_look_asked: '1', bs_beta: 'true', bs_home_style: 'stream', bs_src_z01: 'false', bs_src_online_mod: 'false', bs_src_showy: 'false', bs_src_lordfilm: 'false', bs_src_lampac_akter: 'false', bs_turkru_voice: '{"1610":"orig"}' };
            if (tv) Object.assign(ls, { player: 'inner', player_iptv: 'inner', bs_player_default: '1', bs_player_auto: 'false', player_hls_method: 'hlsjs' });
            for (const k in ls) localStorage.setItem(k, ls[k]);
        } catch (e) {} }, { tv: !opt.browser, upgrade: opt.upgrade });
        await bctx.route(/turkru-data\/map\.json/, r => { hits.push('map'); return r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ v: 1, b: 'test', h: ['militorys.net', 'tuser.online', 'faversary.top'], m: { [TURKRU_ID]: 1610 } }) }); });
        await bctx.route(new RegExp('/tv/' + TURKRU_ID + '(/|\\?|$)'), r => r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(turkruCard(new URL(r.request().url()).pathname)) }));
        // первый адрес плеера молчит (opt.firstDead) — страница со второго; ссылку отдаёт тот, с кого пришла страница
        await bctx.route(/^https:\/\/(militorys\.net|tuser\.online|faversary\.top)\//, r => {
            const u = new URL(r.request().url());
            hits.push(u.host + u.pathname + u.search);
            if (opt.firstDead && u.host === 'militorys.net') return r.abort('connectionrefused');
            if (u.pathname === '/tag/1610') return r.fulfill({ status: 200, contentType: 'text/html; charset=UTF-8', headers: cors, body: FIX.replaceAll('AlisaDirilis', 'Студия &amp; {tag}') });
            if (u.pathname === '/player/responce.php') return r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ src: 'https://s1.militorys.net/hls/stream/test_' + u.searchParams.get('video_id') + '/hls/index.m3u8', reserve: 'https://d1.kozamoza.org' }) });
            return r.fulfill({ status: 404, headers: cors, body: '' });
        });
        const staged = opt.upgrade ? await stageTurkruUpdate(bctx, page) : null;
        await page.goto(base + 'index.html');
        const up = await page.waitForFunction(() => document.querySelectorAll('.activity--active .card').length > 3 && !!window.BSTurkRu && !!window.BSSources, null, { timeout: 90000 }).then(() => true, () => false);
        if (!up) return fail(name + ': главная не загрузилась за 90 с');
        if (staged) {
            const boot = await page.evaluate(({ prefix, globals }) => ({
                version: window.BS_REMOTE_VERSION,
                files: [...document.scripts].filter(s => s.src.startsWith(prefix)).map(s => s.src.slice(prefix.length)),
                missing: globals.filter(k => !window[k])
            }), { prefix: staged.prefix, globals: MODULES.concat(['BSDevice', 'BSTv', 'BSLook']) });
            rep.steps.push({ upgrade: { version: boot.version, heads: staged.heads, scripts: boot.files.length, missing: boot.missing } });
            if (boot.version !== staged.version || boot.files.join() !== staged.files.join() || boot.missing.length) return fail(name + ': после обновления с 2.4.30 загрузился неполный набор модулей');
        }
        await page.waitForTimeout(1500);
        await page.evaluate(() => {
            window.__tr = { play: [], noty: [] };
            Lampa.Player.play = function (d) { window.__tr.play.push({ url: String(d && d.url || ''), rsv: String(d && d.url_reserve || ''), s: d && d.season, e: d && d.episode, title: d && d.title, tl: !!(d && d.timeline && d.timeline.hash) }); };   // проверяем вызов плеера
            Lampa.Player.playlist = function () {};
            const N = Lampa.Noty.show; Lampa.Noty.show = function (x) { window.__tr.noty.push(String(x)); return N.apply(this, arguments); };
        });
        const openCard = async () => {
            await page.evaluate(id => Lampa.Activity.push({ url: '', component: 'full', id, method: 'tv', card: { id, source: 'tmdb' }, source: 'tmdb' }), TURKRU_ID);
            return page.waitForFunction(() => !!document.querySelector('.activity--active .bs-sf-play'), null, { timeout: 20000 }).then(() => true, () => false);
        };
        if (!await openCard()) return fail(name + ': карточка проверочного сериала не открылась');
        await page.waitForTimeout(2500);
        const st = await page.evaluate(() => ({ btn: document.querySelectorAll('.activity--active .buttons--container .view--bs_turkru').length, order: BSSources.order(), allowed: BSTurkRu.allowed() }));
        rep.steps.push({ card: st });
        if (opt.browser) {
            if (st.allowed || st.btn || st.order.indexOf('turkru') >= 0) fail(name + ': в обычном браузере источник есть (кнопок ' + st.btn + ', в порядке поиска: ' + st.order.join() + ') — видео там не включится');
            if (hits.length) fail(name + ': в обычном браузере были запросы к карте или плееру');
            return;
        }
        if (!st.allowed || st.btn !== 1) return fail(name + ': на ТВ у сериала из таблицы нет кнопки источника (кнопок ' + st.btn + ', устройство подходит: ' + st.allowed + ')');
        if (st.order.indexOf('turkru') < 0) fail(name + ': источника нет в порядке поиска «Смотреть» (' + st.order.join() + ')');
        const go = (s, e) => page.evaluate(([s, e]) => { window.__tr.play = []; window.__tr.noty = []; const a = Lampa.Activity.active(), m = a.card || a.movie; BSStream._seriesGo($(a.activity.render()), m, s, e, 'turkru'); }, [s, e]);
        const wait = async (ms, done) => { const end = Date.now() + ms; let v = null; while (Date.now() < end) { v = await page.evaluate(() => ({ play: window.__tr.play, noty: window.__tr.noty, veil: !!document.querySelector('.bs-veil'), comp: Lampa.Activity.active().component })); if (done(v)) break; await page.waitForTimeout(200); } return v; };
        // 1. серия есть: 2 сезон 12 серия = 27-я у плеера (15 серий первого сезона + 12)
        const t0 = Date.now();
        await go(2, 12);
        let v = await wait(30000, x => x.play.length > 0);
        rep.steps.push({ s2e12: v, ms: Date.now() - t0, hits: hits.slice() });
        const p = v.play[0];
        if (!p) fail(name + ': 2 сезон 12 серия не включилась (' + v.noty.slice(-3).join(' / ') + '; экран ' + v.comp + ')');
        else {
            if (!/test_300756\//.test(p.url)) fail(name + ': 2 сезон 12 серия — включилось не 27-е видео плеера (300756), а ' + p.url);
            if (p.s !== 2 || p.e !== 12 || !p.tl) fail(name + ': плееру ушёл не счёт TMDB (сезон ' + p.s + ', серия ' + p.e + ', отметка просмотра: ' + p.tl + ')');
            if (!/2 сезон, серия 12/.test(p.title || '')) fail(name + ': в названии не «2 сезон, серия 12» (' + p.title + ')');
            if (p.rsv !== p.url.replace('s1.militorys.net', 'd1.kozamoza.org')) fail(name + ': нет запасного адреса потока (' + p.rsv + ')');
        }
        if (opt.firstDead && !hits.some(h => /^tuser\.online\/tag\/1610/.test(h))) fail(name + ': первый адрес плеера молчал, а второй не спросили (' + hits.filter(h => /tag/.test(h)).join(', ') + ')');
        if (opt.firstDead && p && !hits.some(h => /^tuser\.online\/player\/responce\.php\?video_id=300756/.test(h))) fail(name + ': ссылку спросили не у ответившего адреса (' + hits.filter(h => /responce/.test(h)).join(', ') + ')');
        await page.evaluate(() => { try { BSSources.veilOff(); } catch (e) {} });
        await page.waitForTimeout(600);
        // 2. экран списка серий: строки, шрифт, фокус, пульт, «Назад»
        v = await page.evaluate(() => {
            const a = document.querySelector('.activity--active .bs-turkru');
            if (!a) return null;
            const rows = [...a.querySelectorAll('.bs-turkru__row')], f = a.querySelector('.bs-turkru__row.focus, .bs-turkru__voice.focus'), cs = rows[0] ? getComputedStyle(rows[0]) : null, r = f ? f.getBoundingClientRect() : null;
            return { rows: rows.length, auto: a.querySelectorAll('.bs-turkru__ep').length, first: rows[0] ? rows[0].textContent : '', last: rows.length ? rows[rows.length - 1].textContent : '', note: rows.length ? rows[rows.length - 1].getAttribute('data-note') : '',
                px: cs ? parseFloat(cs.fontSize) : 0, border: cs ? parseFloat(cs.borderTopWidth) : 0, focus: f ? f.textContent : '', inView: !!r && r.top >= 0 && r.bottom <= innerHeight, left: r ? Math.round(r.left) : 0, vw: innerWidth, title: (a.querySelector('.bs-turkru__title') || {}).textContent || '' };
        });
        rep.steps.push({ screen: v });
        if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'turkru-' + width + (opt.firstDead ? '-fallback' : '') + '.png') });
        if (!v) fail(name + ': после запуска серии экран списка серий не открыт');
        else {
            if (v.rows !== 27 || v.auto !== 27) fail(name + ': в списке ' + v.rows + ' строк (включаемых ' + v.auto + '), ждали 27');
            if (v.first !== '1 сезон, серия 1' || v.last !== '2 сезон, серия 12') fail(name + ': строки не в счёте TMDB («' + v.first + '» … «' + v.last + '»)');
            if (!/Онлайн озвучка/.test(v.note || '')) fail(name + ': у новой серии не подписана озвучка (' + v.note + ')');
            if (v.px < minPx) fail(name + ': текст строки ' + v.px + ' px (нужно ≥ ' + minPx + ')');
            if (v.border < 4) fail(name + ': рамка фокуса ' + v.border + ' px (нужно ≥ 4)');
            if (v.focus !== '2 сезон, серия 12' || !v.inView) fail(name + ': фокус не на включённой серии или она не видна («' + v.focus + '», видна: ' + v.inView + ')');
            if (v.left < v.vw * 0.045) fail(name + ': строка у самого края экрана (' + v.left + ' px) — вне безопасной зоны');
            await page.keyboard.press('ArrowUp'); await page.waitForTimeout(350);
            const f2 = await page.evaluate(() => (document.querySelector('.activity--active .bs-turkru__row.focus') || {}).textContent || '');
            if (f2 !== '2 сезон, серия 11') fail(name + ': «вверх» с 12-й серии — фокус на «' + f2 + '», ждали «2 сезон, серия 11»');
            // ОК на серии руками (без заставки): 2 сезон 11 = 26-я, студийная озвучка AlisaDirilis (300463)
            await page.evaluate(() => { window.__tr.play = []; });
            await page.keyboard.press('Enter');
            const m = await wait(8000, x => x.play.length > 0);
            if (!m.play[0] || !/test_300463\//.test(m.play[0].url) || m.play[0].s !== 2 || m.play[0].e !== 11) fail(name + ': ОК на «2 сезон, серия 11» — включилось ' + JSON.stringify(m.play[0] || null) + ', ждали студийную озвучку 300463');
            await page.evaluate(() => $('.activity--active .bs-turkru__voice').trigger('hover:enter'));
            const names = await page.locator('.selectbox-item__title').allTextContents();
            if (!names.includes('Студия &amp; {tag}')) fail(name + ': название студии изменилось при вставке в меню');
            if (!names.includes('Оригинал')) {
                fail(name + ': оригинал отсутствует в меню ручного выбора');
                await page.keyboard.press('Escape');
            } else {
                await page.evaluate(() => {
                    $('.selectbox-item__title').filter(function () { return this.textContent === 'Оригинал'; }).parent().trigger('hover:enter');
                    window.__tr.play = [];
                    $('.activity--active .bs-turkru__row').last().trigger('hover:enter');
                });
                const orig = await wait(8000, x => x.play.length > 0);
                if (!/test_300755\//.test(orig.play[0]?.url || '')) fail(name + ': вручную выбрали оригинал, включилась другая озвучка');
            }
            await page.waitForTimeout(350);
            await page.keyboard.press('Escape'); await page.waitForTimeout(1200);
            const back = await page.evaluate(() => Lampa.Activity.active().component);
            if (back !== 'full') fail(name + ': «Назад» со списка серий — экран ' + back + ', ждали карточку');
        }
        // 3. серии у плеера нет (2 сезон 13): не включаем ни её, ни чужую
        const onCard = await page.evaluate(() => Lampa.Activity.active().component === 'full');
        if (!onCard && !await openCard()) return fail(name + ': карточка не открылась для проверки «серии нет»');
        await page.waitForTimeout(1500);
        await go(2, 13);
        v = await wait(25000, x => x.play.length > 0 || (!x.veil && x.noty.some(n => /Выберите серию|нет|не найден|источник/i.test(n))));
        rep.steps.push({ s2e13: v });
        if (v.play.length) fail(name + ': просили 2 сезон 13 серию (её у плеера нет), а плеер запустился: ' + JSON.stringify(v.play[0]));
        else if (v.veil) fail(name + ': серии нет, а заставка «Подбираю…» так и висит');
        await page.evaluate(() => { try { BSSources.veilOff(); } catch (e) {} });
    } finally {
        await bctx.close();
    }
}
/* Торренты как источник (владелец 2026-12-16): парсер включён (parser_use) — строка «Торренты» на экране «Источник» «Стрима»,
 * ОК на ней — список раздач ядра (компонент torrents); автоподбор: онлайн не нашлось нигде — торренты, главный источник не
 * меняется; «Назад» под заставкой — торренты не открываются; парсер выключен — строки нет. Онлайн-источник — свой
 * проверочный (кнопка «Тест» на карточке), остальные кнопки онлайн-источников с карточки убраны: исход не зависит от сети.
 * --torrents-only [--shots <папка>] */
async function torrentsSrc(width, opt) {
    opt = opt || {};
    const height = width === 1920 ? 1080 : 720, minPx = width === 1920 ? 28 : 19, name = 'торренты как источник ' + width + '×' + height + (opt.off ? ' (парсер выключен)' : '');
    const shots = (() => { const i = process.argv.indexOf('--shots'); return i > 0 ? process.argv[i + 1] : ''; })();
    const page = await newPage(width, height), rep = report['torrents_' + width + (opt.off ? '_off' : '')] = { steps: [] };
    await page.addInitScript(on => { try {
        const ls = { bs_beta: 'true', bs_home_style: 'stream', parser_use: on ? 'true' : 'false' };
        for (const k in ls) localStorage.setItem(k, ls[k]);
    } catch (e) {} }, !opt.off);
    await page.goto(base + 'index.html');
    if (!await page.waitForFunction(() => document.querySelectorAll('.activity--active .card').length > 3 && !!window.BSSources && !!window.BSStream, null, { timeout: 90000 }).then(() => true, () => false))
        return fail(name + ': главная не загрузилась за 90 с');
    await page.waitForTimeout(1500);
    // первый запуск loader.js пишет parser_use = false (умолчания byskaz) — включаем, как человек в настройках
    await page.evaluate(on => Lampa.Storage.set('parser_use', on), !opt.off);
    const openCard = async () => {
        await page.evaluate(() => Lampa.Activity.push({ url: '', component: 'full', id: 550, method: 'movie', card: { id: 550, source: 'tmdb' }, source: 'tmdb' }));
        const ok = await page.waitForFunction(() => !!document.querySelector('.activity--active .bs-sf-play'), null, { timeout: 30000 }).then(() => true, () => false);
        await page.waitForTimeout(2500);                                    // кнопки плагинов
        // онлайн-источники карточки — только свой проверочный «Тест»: его экран — «Избранное» этого фильма
        await page.evaluate(() => {
            window.__t = { noty: [] };
            const N = Lampa.Noty.show; Lampa.Noty.show = function (x) { window.__t.noty.push(String(x)); return N.apply(this, arguments); };
            const box = $('.activity--active .buttons--container');
            box.find('.full-start__button').not('.view--torrent').not('.view--trailer').remove();
            const b = $('<div class="full-start__button selector view--online" data-subtitle="Тест"><span>Онлайн</span></div>');
            b.on('hover:enter', () => { const a = Lampa.Activity.active(); Lampa.Activity.push({ url: '', title: 'Тест', component: 'favorite', type: 'book', page: 1, movie: a.card || a.movie }); });
            box.append(b);
        });
        return ok;
    };
    const state = () => page.evaluate(() => ({ comp: Lampa.Activity.active().component, veil: !!document.querySelector('.bs-veil'), noty: window.__t.noty.slice(),
        main: localStorage.getItem('bs_src_main'), by: localStorage.getItem('bs_src_main_by'), search: !!BSSources._search() }));
    const toCard = async () => { for (let i = 0; i < 6; i++) { if (await page.evaluate(() => Lampa.Activity.active().component === 'full')) return true; await page.evaluate(() => Lampa.Activity.backward()); await page.waitForTimeout(600); } return false; };
    if (!await openCard()) return fail(name + ': карточка фильма не открылась');
    const card = await page.evaluate(() => ({ btn: $('.activity--active .buttons--container .view--torrent').length, shown: $('.activity--active .buttons--container .view--torrent').not('.hide').length,
        info: BSSources.sourcesInfo($('.activity--active .buttons--container > .full-start__button').toArray().map(x => $(x))).map(x => x.key) }));
    rep.steps.push({ card });
    if (opt.off) {
        if (card.shown || card.info.indexOf('torrents') >= 0) fail(name + ': парсер выключен, а торренты есть (кнопка видна: ' + card.shown + ', строки: ' + card.info.join() + ')');
    } else if (!card.shown || card.info[card.info.length - 1] !== 'torrents') return fail(name + ': парсер включён, а строки «Торренты» нет последней (' + card.info.join() + ')');
    // 1. экран «Источник»
    await page.evaluate(() => { const a = Lampa.Activity.active(); Lampa.Activity.push({ url: '', title: 'Источник', component: 'bs_stream_source', card: a.card || a.movie, bs_s: 1, bs_e: 1, page: 1 }); });
    await page.waitForTimeout(1200);
    const scr = await page.evaluate(() => {
        const rows = [...document.querySelectorAll('.activity--active .bs-sx__src')];
        const tor = rows.filter(r => /Торренты/.test(r.textContent))[0];
        if (tor) Lampa.Controller.collectionFocus(tor, document.querySelector('.activity--active .bs-sx'));
        const px = tor ? parseFloat(getComputedStyle(tor.querySelector('.bs-sx__name')).fontSize) : 0;
        return { rows: rows.map(r => r.textContent), last: !!tor && tor === rows[rows.length - 1], px };
    });
    await page.waitForTimeout(400);
    const right = await page.evaluate(() => ({ head: ($('.activity--active .bs-sx__vh').text() || ''), note: $('.activity--active .bs-sx__voices').text(), hint: $('.activity--active .bs-se__hint').text(),
        ring: (() => { const f = document.querySelector('.activity--active .bs-sx__src.focus'); return f ? f.textContent : ''; })() }));
    rep.steps.push({ screen: scr, right });
    if (shots) await page.screenshot({ path: path.join(shots, 'torrents-source-' + width + (opt.off ? '-off' : '') + '.png') });
    if (opt.off) {
        if (scr.rows.some(r => /Торренты/.test(r))) fail(name + ': на экране «Источник» строка «Торренты» при выключенном парсере');
    } else {
        if (!scr.last) fail(name + ': на экране «Источник» строки «Торренты» нет или она не последняя (' + scr.rows.join(' | ') + ')');
        if (scr.px && scr.px < minPx) fail(name + ': текст строки «Торренты» ' + scr.px + ' px (нужно ≥ ' + minPx + ')');
        if (!/Торренты/.test(right.ring) || !/список раздач/.test(right.note) || /Озвучка/.test(right.head)) fail(name + ': справа у «Торрентов» не то: ' + JSON.stringify(right));
    }
    await toCard();
    if (opt.off) return page.context().close();
    // 2. автоподбор: «Тест» не нашёл — торренты; главный источник не меняется
    const go = () => page.evaluate(() => {
        const a = Lampa.Activity.active(), m = a.card || a.movie, b = $('.activity--active .buttons--container [data-subtitle="Тест"]');
        BSSources.startSearch(m.id, 'x:Тест'); BSSources.veilOn(m); b.trigger('hover:enter');
    });
    await go();
    await page.waitForTimeout(500);
    await page.evaluate(() => BSSources.giveUp(Lampa.Activity.active().component, 'empty'));
    let v = null;
    for (let i = 0; i < 25; i++) { await page.waitForTimeout(200); v = await state(); if (v.comp === 'torrents') break; }
    await page.waitForTimeout(800);
    rep.steps.push({ fallback: v });
    if (shots) await page.screenshot({ path: path.join(shots, 'torrents-fallback-' + width + '.png') });
    if (v.comp !== 'torrents') fail(name + ': онлайн не нашлось — торренты не открылись (экран ' + v.comp + '; ' + v.noty.slice(-2).join(' / ') + ')');
    if (!v.noty.some(x => /Онлайн не нашлось — показываем торренты/.test(x))) fail(name + ': нет уведомления «Онлайн не нашлось — показываем торренты»');
    if (v.main !== null || v.by !== null || v.veil || v.search) fail(name + ': после торрентов главный источник или поиск не те: ' + JSON.stringify(v));
    await toCard();
    // 3. «Назад» под заставкой — торренты не открываются
    await page.evaluate(() => { window.__t.noty = []; });
    await go();
    await page.waitForTimeout(500);
    await page.evaluate(() => BSSources.giveUp(Lampa.Activity.active().component, 'empty'));
    await page.keyboard.press('Escape');
    await page.waitForTimeout(2500);
    v = await state();
    rep.steps.push({ cancel: v });
    if (v.comp === 'torrents') fail(name + ': поиск отменили «Назад», а торренты открылись');
    await toCard();
    // 4. «Торренты» главным (настройки): «Смотреть» — сразу список раздач, без заставки
    await page.evaluate(() => { localStorage.setItem('bs_src_main', 'torrents'); localStorage.setItem('bs_src_main_by', 'user'); localStorage.removeItem('bs_stream_src'); });
    await page.evaluate(() => { const p = document.querySelector('.activity--active .bs-sf-play'); Lampa.Utils.trigger(p, 'hover:enter'); });
    for (let i = 0; i < 20; i++) { await page.waitForTimeout(200); v = await state(); if (v.comp === 'torrents') break; }
    rep.steps.push({ main: v });
    if (v.comp !== 'torrents' || v.veil) fail(name + ': главный «Торренты» — «Смотреть» не открыл список раздач сразу (' + JSON.stringify(v) + ')');
    await page.context().close();
}
if (process.argv.includes('--torrents-only')) {
    for (const w of [1920, 1280]) { try { await torrentsSrc(w); } catch (e) { fail('торренты как источник ' + w + ': проверка упала: ' + e.message); } }
    try { await torrentsSrc(1280, { off: true }); } catch (e) { fail('торренты (выключены): проверка упала: ' + e.message); }
    if (report.ourErrors.length) fail('ошибки из наших файлов: ' + report.ourErrors.length + ' — ' + report.ourErrors.slice(0, 3).join(' || '));
    await browser.close(); server.close(); report.ok = !report.problems.length; console.log(JSON.stringify(report, null, 1)); process.exit(report.ok ? 0 : 1);
}
/* «Озвучка» в плеере (задача №31) на настоящем ядре: свой проверочный источник в формате Lampac (экран lampac_voice_test,
 * страницы списка с кнопками .videos__button — подменены, сеть не нужна), два коротких видео (запись пустой страницы,
 * webm). Проверяем: кнопка «Озвучка» на панели и её размер текста; жёлтая кнопка пульта открывает список студий, текущая
 * отмечена; «Назад» возвращает пульт плееру; выбор студии пультом — плеер остаётся открытым, играет новая ссылка с того
 * же места (±5 с), выбор плагина сохранён; после выхода из плеера список серий запрошен в новой озвучке.
 * --voice-only [--shots <папка>] */
async function voiceClip() {
    const file = path.join(os.tmpdir(), 'bs-voice-test-30s.webm');
    if (fs.existsSync(file) && fs.statSync(file).size > 2000) return fs.readFileSync(file);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bs-voice-'));
    const ctx = await browser.newContext({ viewport: { width: 320, height: 180 }, recordVideo: { dir, size: { width: 320, height: 180 } } });
    const pg = await ctx.newPage();
    await pg.setContent('<body style="margin:0;background:#123"><h1 id="t" style="color:#fff;font:40px sans-serif"></h1><script>setInterval(function(){document.getElementById("t").textContent=(performance.now()/1000).toFixed(1)},100)</script>');
    await pg.waitForTimeout(30000);
    const video = pg.video();
    await ctx.close();
    const made = await video.path();
    fs.copyFileSync(made, file);
    return fs.readFileSync(file);
}
async function voicePlayer(width) {
    const height = width === 1920 ? 1080 : 720, name = '«Озвучка» в плеере ' + width + '×' + height, minPx = width === 1920 ? 28 : 19;
    const clip = await voiceClip();
    const bctx = await browser.newContext({ viewport: { width, height }, locale: 'ru-RU' });
    const page = await bctx.newPage();
    page.on('pageerror', e => { const s = String(e.stack || e.message); if (OURS.test(s)) report.ourErrors.push(s.split('\n').slice(0, 3).join(' | ')); });
    const rep = report['voice_' + width] = { steps: [] }, cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' }, hits = [];
    const S = 'http://voice.test/lite/b';
    const tag = (cls, d, text, attrs) => '<div class="' + cls + '" ' + (attrs || '') + " data-json='" + JSON.stringify(d) + "'>" + text + '</div>';
    const pageOf = t => [['Дубляж', 1], ['LostFilm', 2], ['Студия <b>&amp;</b> Ко', 3]].map(v => tag('videos__button selector' + (v[1] === t ? ' active' : ''), { method: 'link', url: S + '?id=5&s=2&t=' + v[1] }, v[0])).join('') +
        [1, 2, 3].map(e => tag('videos__item videos__episode selector', { method: 'call', url: S + '/video?s=2&e=' + e + '&t=' + t }, e + ' серия', 's="2" e="' + e + '"')).join('');
    try {
        await page.addInitScript(() => { try {
            const ls = { bs_gh_update: 'false', bs_look_asked: '1', player: 'inner', bs_player_default: '1', bs_player_auto: 'false', player_timecode: 'continue', bs_resume_ask: 'off', bs_noads: 'true' };
            for (const k in ls) localStorage.setItem(k, ls[k]);
        } catch (e) {} });
        await bctx.route(/^http:\/\/voice\.test\//, r => {
            const u = new URL(r.request().url());
            hits.push(u.pathname + u.search.replace(/&?(account_email|uid)=[^&]*/g, ''));
            if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors, body: '' });
            if (u.pathname === '/lite/b') return r.fulfill({ status: 200, contentType: 'text/html; charset=UTF-8', headers: cors, body: pageOf(+u.searchParams.get('t') || 1) });
            if (u.pathname === '/lite/b/video') { const who = { 2: 'lost', 3: 'std' }[u.searchParams.get('t')] || 'dub', e = u.searchParams.get('e'); return r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ method: 'play', url: 'http://voice.test/v/' + who + '-e' + e + '.webm', quality: { '720p': 'http://voice.test/v/' + who + '-e' + e + '.webm' } }) }); }
            if (/^\/v\/.+\.webm$/.test(u.pathname)) return r.fulfill({ status: 200, contentType: 'video/webm', headers: cors, body: clip });
            return r.fulfill({ status: 404, headers: cors, body: '' });
        });
        await page.goto(base + 'index.html');
        const up = await page.waitForFunction(() => !!window.Lampa && !!Lampa.Player && !!Lampa.Component && !!window.BSPlayer && !!window.BSFix && !!window.BSProbe && !!window.appready, null, { timeout: 90000 }).then(() => true, () => false);
        if (!up) return fail(name + ': Lampa не загрузилась за 90 с');
        await page.waitForTimeout(2500);
        // проверочный источник: тот же набор функций, что у online.js Lampac (их и оборачивает bsfix.js)
        await page.evaluate(S => {
            window.__vt = { noty: [], requests: [], saved: [], choice: { season: 0, voice: 0, voice_name: 'Дубляж', voice_url: S + '?id=5&s=2&t=1' } };
            const N = Lampa.Noty.show; Lampa.Noty.show = function (x) { window.__vt.noty.push(String(x)); return N.apply(this, arguments); };
            Lampa.Component.add('lampac_voice_test', function (object) {
                const html = $('<div style="padding:3em"><div class="selector vt-ep">2 серия</div></div>'), self = this;
                this.create = function () { this.request(S + '?id=5&s=2&t=1'); return this.render(); };
                this.render = function () { return html; };
                this.start = function () { Lampa.Controller.add('content', { toggle: function () { Lampa.Controller.collectionSet(html); Lampa.Controller.collectionFocus(html.find('.selector')[0], html); }, back: function () { Lampa.Activity.backward(); } }); Lampa.Controller.toggle('content'); };
                this.pause = this.stop = function () {};
                this.destroy = function () { html.remove(); };
                this.setDefaultQuality = function () {};
                this.requestParams = function (u) { return u + '?id=5'; };
                this.getChoice = function () { return window.__vt.choice; };
                this.saveChoice = function (c) { window.__vt.choice = c; window.__vt.saved.push(JSON.parse(JSON.stringify(c))); };
                this.reset = function () { window.__vt.requests.push('reset'); };
                this.request = function (u) { window.__vt.requests.push(u); };
                this.getFileUrl = function (file, call) { $.ajax({ url: file.url, dataType: 'json', success: function (j) { call(j, {}); }, error: function () { call(false, {}); } }); };
                this.playEp = function () {
                    const file = { url: S + '/video?s=2&e=2&t=1', season: 2, episode: 2, text: '2 серия', voice_name: 'Дубляж' };
                    self.getFileUrl(file, function (j) {
                        if (!j || !j.url) return;
                        const first = { url: j.url, quality: j.quality, title: 'Проверка озвучки — 2 серия', season: 2, episode: 2, card: object.movie, timeline: Lampa.Timeline.view(Lampa.Utils.hash('voice-test-2')) };
                        first.timeline.percent = 0; first.timeline.time = 0;
                        Lampa.Player.play(first);
                        Lampa.Player.playlist([first, { url: 'http://voice.test/v/dub-e3.webm', title: 'Проверка озвучки — 3 серия', season: 2, episode: 3, timeline: Lampa.Timeline.view(Lampa.Utils.hash('voice-test-3')) }]);
                    });
                };
            });
            Lampa.Activity.push({ url: '', title: 'Проверка озвучки', component: 'lampac_voice_test', movie: { id: 5, name: 'Проверка озвучки', original_name: 'Voice test', source: 'tmdb', number_of_seasons: 2 }, page: 1 });
        }, S);
        await page.waitForTimeout(1200);
        const st0 = await page.evaluate(() => { const a = Lampa.Activity.active(), c = a.activity.component; return { comp: a.component, wrapped: !!c.__bsFix, req: c.__bsReqUrl || '' }; });
        rep.steps.push({ screen: st0 });
        if (st0.comp !== 'lampac_voice_test' || !st0.wrapped || !st0.req) return fail(name + ': проверочный источник не открылся или bsfix.js его не обернул (' + JSON.stringify(st0) + ')');
        await page.evaluate(() => Lampa.Activity.active().activity.component.playEp());
        const st = () => page.evaluate(() => { const v = document.querySelector('.player video'), w = Lampa.Player.playdata() || {}; return { open: !!Lampa.Player.opened(), t: v ? v.currentTime : -1, src: v ? String(v.currentSrc || v.src) : '', dur: v ? v.duration : 0, paused: v ? v.paused : null, url: String(w.url || ''), ctrl: Lampa.Controller.enabled().name, noty: window.__vt.noty.slice(-6), select: !document.body.classList.contains('selectbox--open') ? [] : [...document.querySelectorAll('.selectbox-item')].map(e => ({ title: (e.querySelector('.selectbox-item__title') || {}).innerHTML || '', sel: /selected/.test(e.className), focus: /focus/.test(e.className) })) }; });
        const until = async (ms, ok) => { const end = Date.now() + ms; let v = null; while (Date.now() < end) { v = await st(); if (ok(v)) break; await page.waitForTimeout(250); } return v; };
        let v = await until(20000, x => x.open && x.t > 1);
        rep.steps.push({ started: v });
        if (!v.open || !(v.t > 1) || !/dub-e2\.webm/.test(v.src)) return fail(name + ': проверочное видео не пошло (' + JSON.stringify(v) + ')');
        if (!(v.dur > 20) || !isFinite(v.dur)) return fail(name + ': у проверочного видео нет длительности (' + v.dur + ') — место не проверить');
        // смотрим до 6-й секунды — с этого места должна продолжиться новая озвучка (не с начала)
        v = await until(9000, x => x.t > 6);
        if (!(v.t > 6)) return fail(name + ': проверочное видео встало на ' + v.t.toFixed(1) + ' с');
        // своей кнопки «Озвучка» нет: одна кнопка — «Аудиодорожки» самой Lampa (у проверочного видео одна дорожка — ядро её прячет, показываем мы)
        const btnOf = () => page.evaluate(() => { const b = document.querySelector('.player-panel .player-panel__tracks'); if (!b) return null; Lampa.PlayerPanel.show(true); const r = b.getBoundingClientRect();
            return { own: !!document.querySelector('.player-panel .bs-btn-voice'), hide: b.classList.contains('hide'), w: Math.round(r.width), h: Math.round(r.height), focus: b.classList.contains('focus'), inView: r.left >= 0 && r.right <= innerWidth && r.width > 0 }; });
        let btn = await btnOf();
        rep.steps.push({ button: btn });
        if (!btn || btn.own) return fail(name + ': на панели осталась своя кнопка «Озвучка» (или нет кнопки дорожек Lampa)');
        if (btn.hide || !btn.inView) return fail(name + ': кнопка дорожек Lampa у источника Lampac не показана (' + JSON.stringify(btn) + ')');
        const sizes = () => page.evaluate(() => [...document.querySelectorAll('.selectbox-item__title,.selectbox .settings-param-title > span')].map(e => parseFloat(getComputedStyle(e).fontSize)));
        const seps = () => page.evaluate(() => [...document.querySelectorAll('.selectbox .settings-param-title')].map(e => e.textContent.trim()));
        // пультом: панель → вправо до кнопки дорожек → OK
        await page.evaluate(() => { Lampa.PlayerPanel.show(true); Lampa.Controller.toggle('player_panel'); });
        await page.waitForTimeout(300);
        for (let i = 0; i < 10 && !(btn = await btnOf()).focus; i++) { await page.keyboard.press('ArrowRight'); await page.waitForTimeout(150); }
        if (!btn.focus) fail(name + ': пультом до кнопки дорожек не дойти (вправо по панели)');
        // панель сама прячется через 3 с — для снимка показываем её штатной функцией ядра
        await page.evaluate(() => Lampa.PlayerPanel.visible(true)); await page.waitForTimeout(400);
        const seen = await page.evaluate(() => { const b = document.querySelector('.player-panel .player-panel__tracks'), r = b.getBoundingClientRect(), top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); const cs = getComputedStyle(document.querySelector('.player-panel')); return { on: cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity > 0.9 && r.width > 0 && r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, tip: (b.querySelector('.tooltip') || {}).textContent || '', top: top ? top.className : '', box: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)], vw: innerWidth, vh: innerHeight }; });
        rep.steps.push({ seen });
        if (!seen.on) fail(name + ': кнопка дорожек на показанной панели не видна или вне экрана (' + JSON.stringify(seen) + ')');
        if (seen.tip !== 'Озвучка') fail(name + ': подсказка под кнопкой не «Озвучка» («' + seen.tip + '»)');
        if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'voice-button-' + width + '.png') });
        const before = hits.length;
        if (btn.focus) await page.keyboard.press('Enter'); else await page.evaluate(() => $('.player-panel .player-panel__tracks').trigger('hover:enter'));
        v = await until(8000, x => x.select.length >= 3);
        rep.steps.push({ menu: v.select, hits: hits.slice(before) });
        if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'voice-menu-' + width + '.png') });
        const head = await page.evaluate(() => (document.querySelector('.selectbox__title') || {}).textContent || '');
        if (head !== 'Выбор студии') fail(name + ': заголовок списка не «Выбор студии» («' + head + '»)');
        if (v.select.length !== 3) return fail(name + ': ОК на кнопке дорожек — списка озвучек нет (' + JSON.stringify(v.select) + '; ' + v.noty.join(' / ') + ')');
        if (hits.length - before !== 1) fail(name + ': список озвучек — не один запрос (' + hits.slice(before).join(', ') + ')');
        if (v.select.map(i => i.title + (i.sel ? '*' : '')).join() !== 'Дубляж*,LostFilm,Студия &amp; Ко') fail(name + ': в списке не «Дубляж (отмечен), LostFilm, Студия & Ко» — порядок источника, название без разметки (' + JSON.stringify(v.select) + ')');
        if (!v.select[0].focus) fail(name + ': фокус в списке не на текущей озвучке');
        if ((await seps()).length) fail(name + ': у видео одна дорожка, а в меню есть разделы (' + (await seps()).join() + ')');
        let px = await sizes();
        if (Math.min.apply(null, px) < minPx) fail(name + ': текст списка озвучек ' + Math.min.apply(null, px) + ' px (нужно ≥ ' + minPx + ')');
        await page.keyboard.press('Escape');
        v = await until(3000, x => x.select.length === 0 && /^player/.test(x.ctrl));
        if (v.select.length || !/^player/.test(v.ctrl) || !v.open) fail(name + ': «Назад» в списке озвучек — пульт не вернулся плееру (пульт у «' + v.ctrl + '», плеер открыт: ' + v.open + ')');
        // жёлтая кнопка пульта — то же меню, без нового запроса
        await page.evaluate(() => { const e = new Event('keydown', { bubbles: true, cancelable: true }); e.keyCode = 405; document.dispatchEvent(e); });
        v = await until(5000, x => x.select.length >= 3);
        if (v.select.length !== 3 || hits.length - before !== 1) fail(name + ': жёлтая кнопка — не то же меню студий или новый запрос (' + v.select.length + '; ' + hits.slice(before).join(', ') + ')');
        await page.keyboard.press('Escape');
        await until(3000, x => x.select.length === 0);
        // у видео две дорожки (даём их панели тем же путём, что ядро: PlayerPanel.setTracks) — мышью по кнопке: одно общее меню
        await page.evaluate(() => { window.__vtTracks = [{ language: 'ru', label: 'Дубляж 5.1', selected: true, enabled: true }, { language: 'en', label: 'Original' }]; Lampa.PlayerPanel.setTracks(window.__vtTracks); Lampa.PlayerPanel.show(true); });
        await page.waitForTimeout(300);
        const pt = await page.evaluate(() => { Lampa.PlayerPanel.show(true); Lampa.PlayerPanel.visible(true); const r = document.querySelector('.player-panel .player-panel__tracks').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
        await page.mouse.move(pt.x, pt.y); await page.waitForTimeout(250);
        await page.mouse.click(pt.x, pt.y);
        v = await until(5000, x => x.select.length >= 5);
        rep.steps.push({ combined: v.select, seps: await seps() });
        if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'voice-menu-tracks-' + width + '.png') });
        if (v.select.length !== 5 || (await seps()).join() !== 'Студии перевода,Дорожки в этом видео') return fail(name + ': мышью по кнопке дорожек — не общее меню «студии + дорожки» (' + JSON.stringify(v.select) + '; ' + (await seps()).join() + ')');
        if (!/Дубляж 5\.1/.test(v.select[3].title) || !v.select[3].sel || !/Original/.test(v.select[4].title) || !v.select[0].sel) fail(name + ': в общем меню дорожки ядра не на месте или не отмечены (' + JSON.stringify(v.select) + ')');
        if (!v.select[0].focus) fail(name + ': общее меню — фокус не на текущей студии (' + JSON.stringify(v.select) + ')');
        px = await sizes();
        if (Math.min.apply(null, px) < minPx) fail(name + ': текст общего меню ' + Math.min.apply(null, px) + ' px (нужно ≥ ' + minPx + ')');
        for (let i = 0; i < 4; i++) { await page.keyboard.press('ArrowDown'); await page.waitForTimeout(200); }
        v = await st();
        if (!(v.select[4] && v.select[4].focus)) fail(name + ': пультом вниз до второй дорожки не дойти (' + JSON.stringify(v.select) + ')');
        const srcWas = v.src;
        await page.keyboard.press('Enter');
        v = await until(3000, x => x.select.length === 0 && /^player/.test(x.ctrl));
        const trk = await page.evaluate(() => window.__vtTracks.map(t => !!t.selected + '/' + !!t.enabled).join());
        rep.steps.push({ track: trk });
        if (trk !== 'false/false,true/true') fail(name + ': выбор дорожки в общем меню — ядро её не отметило (' + trk + ')');
        if (v.select.length || !/^player/.test(v.ctrl) || !v.open || v.src !== srcWas) fail(name + ': после выбора дорожки пульт не у плеера или поток сменился (' + v.ctrl + ', ' + v.src + ')');
        // кнопка → пультом вниз на LostFilm → OK
        const at = (await st()).t;
        await page.evaluate(() => $('.player-panel .player-panel__tracks').trigger('hover:enter'));
        v = await until(5000, x => x.select.length >= 3);
        if (hits.length - before !== 1) fail(name + ': повторное открытие списка — снова запрос (' + hits.slice(before).join(', ') + ')');
        if (v.select.length < 3) return fail(name + ': кнопка дорожек — список не открылся');
        await page.keyboard.press('ArrowDown'); await page.waitForTimeout(300);
        v = await st();
        if (!(v.select[1] && v.select[1].focus && v.select[1].title === 'LostFilm')) fail(name + ': «вниз» в списке — фокус не на LostFilm (' + JSON.stringify(v.select) + ')');
        await page.keyboard.press('Enter');
        v = await until(15000, x => /lost-e2\.webm/.test(x.src) && x.t > at + 0.5);
        rep.steps.push({ swapped: v, from: at, hits: hits.slice(before) });
        if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'voice-swapped-' + width + '.png') });
        if (!v.open) return fail(name + ': после выбора озвучки плеер закрылся');
        if (!/lost-e2\.webm/.test(v.src) || !/lost-e2\.webm/.test(v.url)) fail(name + ': после выбора LostFilm играет не её ссылка (' + v.src + ')');
        else if (!(at > 6 && v.t > at - 5 && v.t < at + 12)) fail(name + ': новая озвучка идёт не с того же места (было ' + at.toFixed(1) + ' с, стало ' + v.t.toFixed(1) + ' с)');
        if (!v.noty.some(n => /^Озвучка: LostFilm$/.test(n))) fail(name + ': нет подсказки «Озвучка: LostFilm» (' + v.noty.join(' / ') + ')');
        if (!/^player/.test(v.ctrl)) fail(name + ': после выбора пульт не у плеера («' + v.ctrl + '»)');
        const ch = await page.evaluate(() => ({ choice: window.__vt.choice, pl: (Lampa.PlayerPlaylist.get() || []).map(i => typeof i.url) }));
        rep.steps.push({ choice: ch });
        if (ch.choice.voice_name !== 'LostFilm' || !/t=2$/.test(ch.choice.voice_url || '')) fail(name + ': выбор плагина не сохранён (' + JSON.stringify(ch.choice) + ')');
        if (ch.pl[0] !== 'string') fail(name + ': ссылка того, что играет, подменена функцией — сторож не сможет перезапустить поток');
        if (ch.pl[1] !== 'function') fail(name + ': следующая серия плейлиста осталась со ссылкой прежней озвучки');
        // новая играет дальше 16 с — прежнюю не возвращаем
        await page.waitForTimeout(16500);
        v = await st();
        if (!/lost-e2\.webm/.test(v.src) || v.noty.some(n => /вернул прежнюю/.test(n))) fail(name + ': новая озвучка шла, а её вернули на прежнюю (' + v.noty.join(' / ') + ')');
        // следующая серия из плейлиста — в новой озвучке
        await page.evaluate(() => Lampa.PlayerPlaylist.next());
        v = await until(15000, x => /-e3\.webm/.test(x.src) && x.t > 0.5);
        rep.steps.push({ next: { src: v.src, t: v.t, noty: v.noty } });
        if (!/lost-e3\.webm/.test(v.src)) fail(name + ': следующая серия включилась не в новой озвучке (' + v.src + '; ' + v.noty.join(' / ') + ')');
        const btn2 = await btnOf();
        if (!btn2 || btn2.hide || btn2.own) fail(name + ': у следующей серии кнопка дорожек не показана (' + JSON.stringify(btn2) + ')');
        // владелец 2026-12-24: сообщение («Источник не найден» и т. п.) закрывало кнопки панели плеера — теперь вверху
        {
            await page.evaluate(() => { Lampa.Noty.show('Источник не найден — проверка места сообщения'); Lampa.PlayerPanel.show(true); Lampa.PlayerPanel.visible(true); });
            await page.waitForTimeout(700);
            const nb = await page.evaluate(() => { const n = document.querySelector('.noty'), p = document.querySelector('.player-panel'); if (!n || !p) return null;
                const a = n.getBoundingClientRect(), b = p.getBoundingClientRect(), cs = getComputedStyle(n), ttl = document.querySelector('.player-info__name'), tb = ttl && ttl.getBoundingClientRect();
                return { cls: document.body.className.indexOf('bs-player-open') >= 0, vis: +cs.opacity > 0.5, noty: [Math.round(a.left), Math.round(a.top), Math.round(a.width), Math.round(a.height)], panelTop: Math.round(b.top),
                    over: a.bottom > b.top && a.top < b.bottom && a.right > b.left && a.left < b.right, overTitle: !!tb && tb.width > 0 && a.bottom > tb.top && a.top < tb.bottom && a.right > tb.left && a.left < tb.right, inside: a.top >= 0 && a.left >= 0 && a.right <= innerWidth }; });
            rep.steps.push({ notice: nb });
            if (!nb) fail(name + ': нет .noty или .player-panel для проверки места сообщения');
            else {
                if (!nb.cls) fail(name + ': у body нет класса bs-player-open при открытом плеере');
                if (nb.over) fail(name + ': сообщение перекрывает панель плеера (' + JSON.stringify(nb) + ')');
                if (nb.overTitle) fail(name + ': сообщение перекрывает название в плеере (' + JSON.stringify(nb) + ')');
                if (!nb.inside) fail(name + ': сообщение выходит за экран (' + JSON.stringify(nb) + ')');
            }
            if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'voice-notice-' + width + '.png') });
        }
        // вышли из плеера — список серий под ним запрошен в новой озвучке
        await page.evaluate(() => { window.__vt.requests = []; Lampa.Player.close(); });
        await page.waitForTimeout(2600);
        const after = await page.evaluate(() => ({ req: window.__vt.requests, comp: Lampa.Activity.active().component, open: !!Lampa.Player.opened() }));
        rep.steps.push({ after });
        if (await page.evaluate(() => document.body.className.indexOf('bs-player-open') >= 0)) fail(name + ': после выхода из плеера у body остался класс bs-player-open');
        if (after.open || after.comp !== 'lampac_voice_test') fail(name + ': после «Назад» из плеера не экран источника (' + JSON.stringify(after) + ')');
        if (after.req.join() !== 'reset,' + S + '?id=5&s=2&t=2') fail(name + ': список серий под плеером не перерисован в новой озвучке (' + after.req.join() + ')');
    } finally {
        await bctx.close();
    }
}
// «Викторина»: бюджет экрана и заполнение поля — общие для quizSmoke и quizLayout
async function quizBudget(page, rep, name, what, minPx, sel) {   // sel — корень экрана (по умолчанию «Викторина»; «Лото» — '.bs-lt')
    const b = await page.evaluate(([minPx, sel]) => {
        const root = document.querySelector(sel), W = innerWidth, H = innerHeight, small = [], out = [];
        const nodes = root ? root.querySelectorAll('*').length : -1;
        root.querySelectorAll('*').forEach(e => {
            const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
            if (!r.width || !r.height || cs.visibility === 'hidden' || +cs.opacity === 0) return;
            const own = [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
            if (!own) return;
            if (parseFloat(cs.fontSize) < minPx - 0.01) small.push(e.className + ' ' + cs.fontSize + ' «' + e.textContent.trim().slice(0, 20) + '»');
            if (r.left < W * 0.045 || r.right > W * 0.955 || r.bottom > H * 0.955 || r.top < H * 0.04) out.push(e.className + ' ' + Math.round(r.left) + ',' + Math.round(r.top) + '–' + Math.round(r.right) + ',' + Math.round(r.bottom));
        });
        const f = root.querySelector('.focus'), ring = f ? getComputedStyle(f).boxShadow : '';
        return { nodes, small: small.slice(0, 6), out: out.slice(0, 6), ring };
    }, [minPx, sel || '.bs-qz']);
    rep.steps.push({ budget: what, b });
    if (b.nodes > 200) fail(name + ': ' + what + ' — узлов ' + b.nodes + ' (> 200)');
    if (b.small.length) fail(name + ': ' + what + ' — текст меньше ' + minPx + ' px: ' + b.small.join('; '));
    if (b.out.length) fail(name + ': ' + what + ' — вне безопасной зоны 5 %: ' + b.out.join('; '));
    return b;
}
// заполнение экрана (владелец 2026-12-30: «размеры должны быть динамичные исходя от экрана»): поле — безопасная зона
// между шапкой «Викторина» и подсказкой внизу; у каждой колонки содержимое занимает ≥ h высоты поля и самая большая
// пустая полоса (сверху, между блоками, снизу) ≤ gap; на итогах пьедестал ≥ 50 % высоты и ≥ 60 % ширины поля
async function quizFit(page, rep, name, what, cols, need) {
    const f = await page.evaluate(([cols]) => {
        const root = document.querySelector('.bs-qz'), W = innerWidth;
        const tb = root.querySelector('.bs-qz__top').getBoundingClientRect(), hb = root.querySelector('.bs-qz__hint').getBoundingClientRect();
        const box = { t: tb.bottom, b: hb.top, l: W * 0.05, r: W * 0.95 }, BH = box.b - box.t, BW = box.r - box.l;
        const vis = e => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' ? r : null; };
        const shown = e => { const cs = getComputedStyle(e); return [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) || e.tagName.toLowerCase() === 'svg' ||
            cs.backgroundImage !== 'none' || !/^(transparent|rgba\(0, 0, 0, 0\))$/.test(cs.backgroundColor); };
        const one = sel => {
            const el = root.querySelector(sel), rs = [], over = [];
            if (!el) return null;
            el.querySelectorAll('*').forEach(e => { if (e.closest('svg') && e.tagName.toLowerCase() !== 'svg') return; const r = vis(e); if (!r || !shown(e)) return; if (r.bottom > box.b + 1 || r.top < box.t - 1 || r.left < box.l - 1 || r.right > box.r + 1) over.push(String(e.className).slice(0, 30) + ' ' + Math.round(r.left) + ',' + Math.round(r.top) + '–' + Math.round(r.right) + ',' + Math.round(r.bottom)); rs.push([Math.max(box.t, r.top), Math.min(box.b, r.bottom), r.left, r.right]); });
            if (!rs.length) return { h: 0, gap: 1, w: 0, over };
            rs.sort((a, b) => a[0] - b[0]);
            let end = rs[0][1], gap = rs[0][0] - box.t, l = rs[0][2], r = rs[0][3];
            for (const x of rs) { if (x[0] > end) gap = Math.max(gap, x[0] - end); end = Math.max(end, x[1]); l = Math.min(l, x[2]); r = Math.max(r, x[3]); }
            gap = Math.max(gap, box.b - end);
            return { h: +((end - rs[0][0]) / BH).toFixed(3), gap: +(gap / BH).toFixed(3), w: +((r - l) / BW).toFixed(3), over: over.slice(0, 4) };
        };
        const o = { box: [Math.round(box.t), Math.round(box.b)], cols: {} };
        cols.forEach(c => { o.cols[c] = one(c); });
        const pd = [...root.querySelectorAll('.bs-qz__final .bs-qz__pd')];
        if (pd.length && getComputedStyle(root.querySelector('.bs-qz__final')).display !== 'none') {
            let t = 1e9, b = 0, l = 1e9, r = 0;
            pd.forEach(e => { const x = e.getBoundingClientRect(); if (!x.width || getComputedStyle(e).visibility === 'hidden') return; l = Math.min(l, x.left); r = Math.max(r, x.right); [...e.children].forEach(c => { const y = c.getBoundingClientRect(); if (y.height) { t = Math.min(t, y.top); b = Math.max(b, y.bottom); } }); });   // видимое: кружок, имя, очки, тумба
            o.pod = { n: pd.filter(e => e.getBoundingClientRect().width > 0 && getComputedStyle(e).visibility !== 'hidden').length, h: +((b - t) / BH).toFixed(3), w: +((r - l) / BW).toFixed(3), off: +(((l + r) / 2 - W / 2) / W).toFixed(3) };
        }
        return o;
    }, [cols]);
    rep.steps.push({ fit: what, f });
    for (const c of cols) {
        const x = f.cols[c];
        if (!x) { fail(name + ': ' + what + ' — нет блока ' + c); continue; }
        if (x.h < need.h) fail(name + ': ' + what + ' — ' + c + ' занимает ' + Math.round(x.h * 100) + ' % высоты поля (нужно ≥ ' + Math.round(need.h * 100) + ' %)');
        if (x.gap > need.gap) fail(name + ': ' + what + ' — ' + c + ': пустая полоса ' + Math.round(x.gap * 100) + ' % высоты поля (нужно ≤ ' + Math.round(need.gap * 100) + ' %)');
        if (x.over && x.over.length) fail(name + ': ' + what + ' — ' + c + ' выходит из поля (под подсказку или за край): ' + x.over.join('; '));
        if (need.w && x.w < need.w) fail(name + ': ' + what + ' — ' + c + ' занимает ' + Math.round(x.w * 100) + ' % ширины поля (нужно ≥ ' + Math.round(need.w * 100) + ' %)');
    }
    if (need.pod) {
        const pw = need.podW !== undefined ? need.podW : f.pod && f.pod.n >= 2 ? 0.6 : 0.25;   // один игрок — одна колонка; не 16:9 — только центр и высота
        if (!f.pod || f.pod.h < 0.5 || f.pod.w < pw) fail(name + ': ' + what + ' — пьедестал мал (' + JSON.stringify(f.pod) + ', нужно ≥ 50 % высоты и ≥ ' + Math.round(pw * 100) + ' % ширины поля)');
        if (f.pod && Math.abs(f.pod.off) > 0.03) fail(name + ': ' + what + ' — пьедестал не по центру: сдвиг ' + Math.round(f.pod.off * 1000) / 10 + ' % ширины (нужно ≤ 3 %)');
    }
    return f;
}

/* «Викторина» (78-quiz.js + служба v7, владелец 2026-12-30): целая игра с 3 имитированными телефонами. Служба — настоящая
 * (src/service/service.js в этом же процессе Node, свои порты на 127.0.0.1), телефоны — запросы Node к её серверу игроков,
 * как у страницы quiz.html. ТВ-страница ходит к службе через BSTelegram.quizSvc (на ПК службы Tizen нет — подменяем адрес
 * на наш, с ключом). quiz.json и Gemini подменены (ключ — ненастоящий): реальной сети у игры нет, кроме ядра Lampa.
 * Проверки: вход трёх игроков (и четвёртый с того же адреса — 429), вопрос «3‑2‑1» → кнопки по часам службы, честное время,
 * повторный ответ — 409, чужой токен — 403, поздний — 410; очки по формуле; «Быстрее всех»; таблица после 5-го; пьедестал;
 * «Назад»; голос ведущего (озвучка и падежи заказаны, ключа нет в журнале); бюджет: ≤ 200 узлов, текст ≥ 28/19 px,
 * безопасная зона 5 %, кольцо фокуса 4 px. --quiz-only [--shots <папка>] */
async function quizSmoke(width) {
    const height = Math.round(width * 9 / 16), name = '«Викторина» ' + width + '×' + height, minPx = width >= 1920 ? Math.round(28 * width / 1920) : 19;
    const { createRequire } = await import('node:module');
    const req = createRequire(import.meta.url);
    globalThis.tizen = globalThis.tizen || { application: { getCurrentApplication: () => ({ appInfo: { packageId: 'SmokeQuiz0', id: 'SmokeQuiz0.Lampa' } }) } };
    const SV = req(path.join(ROOT, 'service', 'service.js'));
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lampa-quiz-smoke-'));
    const SVP = 21000 + Math.floor(Math.random() * 3000), QP = SVP + 7;
    // все четыре телефона — с одного адреса (127.0.0.1): опрос /st до 50 в секунду, вход — 4 в минуту с адреса (пятый — 429)
    SV._test.config({ port: SVP, dir, log: false, lanIp: '127.0.0.1', quiz: { ports: [QP, QP + 1], host: '127.0.0.1', stRate: 50, allRate: 500, ipConns: 50, joinIp: 4 } });
    await new Promise(r => SV._test.start(r));
    const KEY = SV._test.key(), FAKE = 'AIzaSmokeFakeKey0123456789abcdefghijk';
    const rep = report['quiz_' + width] = { steps: [] }, cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' };
    const mk = (id, set, q, a) => ({ id, l: 'ru', set, d: 1, q, a, c: 0, x: 'Пояснение к вопросу ' + id + '.' });
    const CAT = { b: 'smoke', sets: { ny: 'Новый год и зима', kids: 'Детская', all: 'Обо всём' }, q: [] };
    // вопросы по 120 знаков — предел каталога: на ТВ (2 строки) должны помещаться целиком (ревью пакета 3, P3-4)
    const q120 = i => { let q = 'Проверочный вопрос номер ' + i + ' про зиму и праздник: какое самое длинное название у традиционного новогоднего угощения в семье'; return q.slice(0, 119).replace(/\s+$/, '') + '?'; };
    for (let i = 1; i <= 12; i++) CAT.q.push(mk('sm-ny-' + i, 'ny', q120(i), ['Верный ' + i, 'Второй ' + i, 'Третий ' + i, 'Четвёртый ' + i]));
    const gem = { models: 0, tts: [], text: [], int: 0, intBad: [], int503: 0, old: 0, text400: 0, textPlain: 0, rej: {}, k401: 0, n401: 0, k400: 0, q429: false };
    const pcm = Buffer.alloc(4800).toString('base64');            // 0,1 с тишины, PCM 24 кГц
    // ответ Interactions — WAV с заголовком (документация Gemini TTS: unary — audio/wav, 24 кГц, моно, 16 бит)
    const wav = (() => { const d = Buffer.from(pcm, 'base64'), h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + d.length, 4); h.write('WAVE', 8); h.write('fmt ', 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(24000, 24); h.writeUInt32LE(48000, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(d.length, 40); return Buffer.concat([h, d]).toString('base64'); })();
    // на 1920 фразы ведущего длинные, как на ТВ (вопрос 4,5 с, прочие 1,2 с): видно, обрывает ли он себя и есть ли пауза (владелец 2026-12-30)
    const mkWav = sec => { const d = Buffer.alloc(Math.round(48000 * sec)), h = Buffer.from(wav, 'base64').subarray(0, 44); const hh = Buffer.from(h); hh.writeUInt32LE(36 + d.length, 4); hh.writeUInt32LE(d.length, 40); return Buffer.concat([hh, d]).toString('base64'); };
    // «Слушайте мелодию!» на 1920 — 6 с: случай владельца «На 8.8 нет мелодии» — мотив ждёт ведущего (до 1,5 с), телефоны отвечают раньше, чем он начнётся
    const wavQ = width === 1920 ? mkWav(4.5) : wav, wavP = width === 1920 ? mkWav(1.2) : wav, wavM = width === 1920 ? mkWav(6) : wav;
    const bctx = await browser.newContext({ viewport: { width, height }, locale: 'ru-RU' });
    const page = await bctx.newPage();
    const logs = [];
    page.on('console', m => logs.push(m.text()));
    page.on('pageerror', e => { const s = String(e.stack || e.message); if (OURS.test(s)) report.ourErrors.push(s.split('\n').slice(0, 3).join(' | ')); });
    const http2 = req('http');
    const lanReq = (method, p, body) => new Promise(res => {
        const b = body === undefined ? null : Buffer.from(JSON.stringify(body));
        const r = http2.request({ host: '127.0.0.1', port: QP, agent: false, method, path: p, headers: b ? { 'Content-Type': 'application/json', 'Content-Length': b.length } : {} }, x => {
            const parts = []; x.on('data', d => parts.push(d)); x.on('end', () => { let j = null; try { j = JSON.parse(Buffer.concat(parts).toString()); } catch (e) {} res({ st: x.statusCode, j }); });
        });
        r.on('error', () => res({ st: 0, j: null })); r.end(b || undefined);
    });
    const phones = [];
    let stop = false, pctx = null;
    try {
        await page.addInitScript(([fake]) => { try {
            // задания гостям (bs_quiz_task) — выключены: точные очки и пьедестал ниже; включает их строка лобби в проверке заданий
            const ls = { bs_gh_update: 'false', bs_look_asked: '1', bs_home_style: 'stream', bs_yt_key: fake, bs_quiz_set: 'ny', bs_quiz_n: '10', bs_quiz_task: 'false' };
            for (const k in ls) localStorage.setItem(k, ls[k]);
        } catch (e) {} }, [FAKE]);
        await bctx.route(/\/quiz\.json(\?|$)/, r => r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(CAT) }));
        await bctx.route(/^https:\/\/generativelanguage\.googleapis\.com\//, r => {
            const u = r.request().url(), b = r.request().postData() || '';
            if (/\/models\?/.test(u)) { gem.models++; return r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ models: [{ name: 'models/gemini-3.8-smoke-lite-tts', supportedGenerationMethods: ['generateContent'] }, { name: 'models/gemini-smoke-flash-tts', supportedGenerationMethods: ['generateContent'] }, { name: 'models/gemini-smoke-flash', supportedGenerationMethods: ['generateContent'] }] }) }); }
            if (gem.q429 && (/\/v1beta\/interactions(\?|$)/.test(u) || /tts:generateContent/.test(u))) {   // дневная квота ключа кончилась: Interactions — строкой, generateContent — quotaId
                const ib = /interactions/.test(u);
                return r.fulfill({ status: 429, contentType: 'application/json', headers: cors, body: JSON.stringify(ib ? [{ error: { code: 'quota_exceeded', message: 'You have exceeded your daily quota.' } }] : { error: { code: 429, status: 'RESOURCE_EXHAUSTED', details: [{ '@type': 'type.googleapis.com/google.rpc.QuotaFailure', violations: [{ quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier' }] }] } }) });
            }
            if (gem.k400 > 0 && /\/v1beta\/interactions(\?|$)/.test(u)) {   // ключ неверный: Interactions отвечает 400 API_KEY_INVALID (массивом)
                gem.k400--;
                return r.fulfill({ status: 400, contentType: 'application/json', headers: cors, body: JSON.stringify([{ error: { code: 400, message: 'API key not valid. Please pass a valid API key.', status: 'INVALID_ARGUMENT', details: [{ reason: 'API_KEY_INVALID' }] } }]) });
            }
            if (gem.k401 > 0 && (/\/v1beta\/interactions(\?|$)/.test(u) || /tts:generateContent/.test(u))) {   // ключ ещё не включился: новый ключ — до минуты 401 (документация «API keys»)
                gem.k401--; gem.n401++;
                const eb = { error: { code: 401, message: 'Request had invalid authentication credentials.', status: 'UNAUTHENTICATED' } };
                return r.fulfill({ status: 401, contentType: 'application/json', headers: cors, body: JSON.stringify(/interactions/.test(u) ? [eb] : eb) });
            }
            if (/\/v1beta\/interactions(\?|$)/.test(u)) {           // TTS 3.8+: запрос как в документации Gemini — иначе 400
                let q = null; try { q = JSON.parse(b); } catch (e) {}
                const it = q && q.input && q.input[0], tx = it && it.content && it.content[0], an = tx && tx.annotations && tx.annotations[0], sc = q && q.generation_config && q.generation_config.speech_config;
                const rq = r.request(), ct = (rq.headers()['content-type'] || '');
                const ok = q && rq.method() === 'POST' && /^text\/plain/.test(ct) && /[?&]key=/.test(u) && q.model === 'gemini-3.8-smoke-lite-tts' && it && it.type === 'user_input' && tx && tx.type === 'text' && typeof tx.text === 'string' && an && an.type === 'speech_metadata' && typeof an.style === 'string' && an.style.length > 0 && an.style.length < 80
                    && Array.isArray(sc) && sc[0] && sc[0].voice === 'Algenib' && q.response_format && q.response_format.type === 'audio' && q.store === false;
                if (!ok) { gem.intBad.push(b.slice(0, 300)); return r.fulfill({ status: 400, contentType: 'application/json', headers: cors, body: JSON.stringify([{ error: { code: 400, message: 'Invalid JSON payload received. Unknown name', status: 'INVALID_ARGUMENT' } }]) }); }
                if (!gem.int503) { gem.int503 = 1; return r.fulfill({ status: 503, contentType: 'application/json', headers: cors, body: JSON.stringify([{ error: { code: 503, message: 'The model is overloaded', status: 'UNAVAILABLE' } }]) }); }   // разовый сбой (ошибки Interactions приходят массивом, как у живого API) — прежний путь, потом снова новый
                gem.int++; gem.tts.push(tx.text);
                const okBody = { steps: [{ type: 'user_input' }, { type: 'model_output', content: [{ type: 'audio', data: /Проверочный вопрос/.test(tx.text) ? wavQ : /Слушайте мелодию!/.test(tx.text) ? wavM : wavP }] }] };
                return r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(gem.int % 2 ? [okBody] : okBody) });   // и объектом, и массивом
            }
            if (/3\.8-smoke-lite-tts:generateContent/.test(u)) {        // 3.8 прежним запросом — форма со страницы «(generateContent)»: voiceConfig.voice, стиль в части
                let q = null; try { q = JSON.parse(b); } catch (e) {}
                const pt = q && q.contents && q.contents[0] && q.contents[0].parts && q.contents[0].parts[0], vc = q && q.generationConfig && q.generationConfig.speechConfig && q.generationConfig.speechConfig.voiceConfig;
                if (!(pt && typeof pt.text === 'string' && pt.speechMetadata && pt.speechMetadata.style && vc && vc.voice === 'Algenib' && !vc.prebuiltVoiceConfig)) { gem.intBad.push('gc38 ' + b.slice(0, 200)); return r.fulfill({ status: 400, contentType: 'application/json', headers: cors, body: JSON.stringify({ error: { code: 400, message: 'Unknown name', status: 'INVALID_ARGUMENT' } }) }); }
            }
            if (/tts:generateContent/.test(u)) { gem.old++; gem.tts.push(((/"text":"([^"]*)"/.exec(b) || [])[1]) || ''); return r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ candidates: [{ content: { parts: [{ inlineData: { mimeType: 'audio/L16;codec=pcm;rate=24000', data: pcm } }] } }] }) }); }
            if (/:generateContent/.test(u)) {
                if (/thinkingConfig/.test(b)) { gem.text400++; const rn = (/Имя игрока: «([^»]+)»/.exec(b) || [])[1] || '?'; gem.rej[rn] = (gem.rej[rn] || 0) + 1; return r.fulfill({ status: 400, contentType: 'application/json', headers: cors, body: JSON.stringify({ error: { code: 400, message: 'Invalid JSON payload received. Unknown name "thinkingConfig"', status: 'INVALID_ARGUMENT' } }) }); }   // модель не принимает поле — тот же запрос без него (имена входят разом: отказов — не больше, чем имён)
                gem.textPlain++;
                gem.text.push(u.replace(/key=[^&]+/, 'key=…'));
                const nm = (/Имя игрока: «([^»]+)»/.exec(b) || [])[1] || '';
                const cs = nm === 'Мадина' ? { им: 'Мадина', род: 'Мадины', дат: 'Мадине', вин: 'Мадину', тв: 'Мадиной', пол: 'ж' } : nm === 'Тимур' ? { им: 'Тимур', род: 'Тимура', дат: 'Тимуру', вин: 'Тимура', тв: 'Тимуром', пол: 'м' } : { пол: '?' };
                return r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Склоняю имя…', thought: true }, { text: JSON.stringify(cs) }] } }] }) });   // мысли модели — не ответ
            }
            r.fulfill({ status: 404, headers: cors, body: '{}' });
        });
        await page.goto(base + 'index.html');
        const up = await page.waitForFunction(() => !!window.Lampa && !!window.BSStream && !!window.BSStream._quiz && !!window.BSTelegram && !!window.appready, null, { timeout: 90000 }).then(() => true, () => false);
        if (!up) return fail(name + ': Lampa не загрузилась за 90 с');
        await page.waitForTimeout(1500);
        // служба Tizen на ПК — наша, в этом процессе: тот же договор quizReady/quizSvc, что в bstg.js
        await page.evaluate(([port, key]) => {
            const B = window.BSTelegram;
            B.quizReady = cb => cb(true);
            B.quizSvc = (method, p, body, cb) => {
                if (typeof method !== 'string' || typeof p !== 'string' || !/^\/quiz\/(start|state|stop|poll)(\?[\w=&.%-]{0,200})?$/.test(p)) return cb(0, null);
                const x = new XMLHttpRequest();
                x.open(method, 'http://127.0.0.1:' + port + p, true); x.setRequestHeader('X-Lampa-Key', key); x.timeout = 5000;
                x.onload = () => { let j = null; try { j = JSON.parse(x.responseText); } catch (e) {} cb(x.status, j); };
                x.onerror = x.ontimeout = () => cb(0, null);
                x.send(body === undefined ? null : JSON.stringify(body));
            };
        }, [SVP, KEY]);
        // правило 17: не приложение Samsung (здесь браузер) и игра через интернет выключена (bs_quiz_net=false) — честная надпись,
        // комнаты нет (без выключателя здесь была бы комната через интернет — её проверяет quizNetSmoke)
        await page.evaluate(() => { localStorage.setItem('bs_quiz_net', 'false'); window.BSStream._quiz.open(); });
        let plat = '';
        for (let i = 0; i < 20 && !/только в приложении/.test(plat); i++) { await page.waitForTimeout(150); plat = await page.evaluate(() => { const e = document.querySelector('.bs-qz__how'); return e ? e.textContent : ''; }); }
        if (plat !== 'Викторина пока работает только в приложении Sunic Apps для телевизора Samsung.') fail(name + ': не ТВ Samsung — нет надписи «только в приложении для телевизора Samsung» («' + plat + '»)');
        if (SV._test.quiz().open) fail(name + ': не ТВ Samsung — комната всё равно открыта');
        await page.evaluate(() => Lampa.Activity.backward()); await page.waitForTimeout(600);
        await page.evaluate(() => { localStorage.removeItem('bs_quiz_net'); window.BSStream._quiz.force(true); if (window.BSStream._quiz.voice) window.BSStream._quiz.voice.trace(true); window.BSStream._quiz.open(); });
        const scr = () => page.evaluate(() => { const s = window.BSStream._quiz.cur(); return s && s.bs ? s.bs.state() : null; });
        const key = k => page.evaluate(k => { const s = window.BSStream._quiz.cur(); if (s && s.bs) { if (k === 'ok') s.bs.enter(); else if (k === 'back') s.bs.back(); else s.bs.move(k); } }, k);
        let S0 = null;
        for (let i = 0; i < 40 && !(S0 && S0.lan); i++) { await page.waitForTimeout(250); S0 = await scr(); }
        rep.steps.push({ lobby: S0 });
        if (!S0 || !S0.lan) return fail(name + ': экран «Викторина» не открыл комнату по Wi-Fi (' + JSON.stringify(S0) + ')');
        const secret = /\/q\/([a-z0-9]+)$/.exec(S0.url)[1], Q = '/q/' + secret;
        const qrOk = await page.evaluate(() => !!document.querySelector('.bs-qz__qr svg') && /\/q\/[a-z0-9]{24}$/.test(document.querySelector('.bs-qz__url').textContent));
        if (!qrOk) fail(name + ': в лобби нет QR-кода с адресом комнаты');
        const pg = await lanReq('GET', Q);
        if (pg.st !== 200) fail(name + ': страница телефона по QR не открылась (' + pg.st + ')');
        // три телефона входят запросами; четвёртый — настоящая страница quiz.html в браузере, у которой ответ на замер часов
        // приходит на 300 мс позже (часы телефона отстают — ревью N1: кнопки не появлялись вовсе); пятый вход — 429
        const who = [{ n: 'Мадина', c: 0 }, { n: 'Тимур', c: 4 }, { n: 'Аня', c: 6, kid: true }];
        for (const w of who) { const r = await lanReq('POST', Q + '/join', w); if (r.st !== 200) fail(name + ': вход ' + w.n + ' — ' + r.st); else phones.push(Object.assign({ v: -1, st: null, answered: {} }, w, r.j)); }
        pctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'ru-RU' });
        const pp = await pctx.newPage();
        pp.on('pageerror', e => report.ourErrors.push('quiz.html: ' + String(e.message).slice(0, 200)));
        await pp.route(/\/st\?v=-1/, async r => { const resp = await r.fetch(); await new Promise(z => setTimeout(z, 300)); r.fulfill({ response: resp }); });
        await pp.goto('http://127.0.0.1:' + QP + Q);
        await pp.fill('#name', 'Ёлка'); await pp.click('#joinBtn');
        const j5 = await lanReq('POST', Q + '/join', { n: 'Лишний' });
        if (j5.st !== 429) fail(name + ': пятый вход с того же адреса за минуту — не 429 (' + j5.st + ')');
        let S1 = null;
        for (let i = 0; i < 20 && !(S1 && S1.pl === 4); i++) { await page.waitForTimeout(250); S1 = await scr(); }
        if (!S1 || S1.pl !== 4) return fail(name + ': ТВ не увидел четырёх игроков за 5 с (' + (S1 && S1.pl) + ')');
        // бюджет лобби: узлы, текст, безопасная зона, кольцо фокуса
        const budget = what => quizBudget(page, rep, name, what, minPx);
        const fit = (what, cols, need) => quizFit(page, rep, name, what, cols, need);
        await key('down'); await key('up');
        const bl = await budget('лобби');
        await fit('лобби', ['.bs-qz__left', '.bs-qz__right'], { h: 0.85, gap: 0.12 });
        await fit('лобби (целиком)', ['.bs-qz__lobby'], { h: 0.85, gap: 0.12, w: 0.9 });
        // пульт: одно нажатие (перерисовка + стиль + раскладка) ≤ 16 мс при процессоре ×6 (стандарт ТВ §C2)
        {
            const cdp = await bctx.newCDPSession(page);
            await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
            const tm = await page.evaluate(() => { const s = window.BSStream._quiz.cur().bs, l = []; for (let i = 0; i < 24; i++) { const a = performance.now(); s.move(i % 8 < 4 ? 'down' : 'up'); void document.body.offsetHeight; getComputedStyle(document.querySelector('.bs-qz .focus') || document.body).boxShadow; l.push(performance.now() - a); } l.sort((x, y) => x - y); return { med: +l[12].toFixed(2), max: +l[23].toFixed(2) }; });
            await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
            await cdp.detach();
            rep.keyX6 = tm;
            if (tm.med > 16) fail(name + ': лобби — нажатие пульта ' + tm.med + ' мс при CPU ×6 (нужно ≤ 16)');
        }
        if (!/4px/.test(bl.ring)) fail(name + ': лобби — кольцо фокуса не 4 px (' + bl.ring + ')');
        if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'quiz-lobby-' + width + '.png') });
        // телефоны: длинный опрос /st (как quiz.html), отвечают сами
        const pollPhone = async ph => { while (!stop) { const r = await lanReq('GET', Q + '/st?v=' + ph.v + '&pid=' + ph.pid + '&tok=' + ph.tok); if (r.st === 200 && r.j) { ph.v = r.j.v; ph.st = r.j.st; ph.now = r.j.now; ph.at = Date.now(); ph.me = r.j.me; } else await new Promise(z => setTimeout(z, 300)); } };
        phones.forEach(ph => pollPhone(ph));
        // ОК на «Начать игру»
        for (let i = 0; i < 10 && (await scr()).area !== 'start'; i++) await key('down');
        await key('ok');
        let pauseTried = false, qDone = 0, revN = -1, checks = { early: false, dup: false, token: false, late: false, clamp: false, hidden: false, pause: false, slowClock: 0 }, bud = false;
        // «Что это за мелодия?» (владелец 2026-12-30): номер вопроса → мотив; названия мотивов — из самой таблицы
        const melQ = {}, melChk = {}, melRev = {}, melPause = [], melEarly = [], melTitles = await page.evaluate(() => window.BSStream._quiz.mel ? window.BSStream._quiz.mel.list.map(m => m.t) : []);
        let melBud = false;
        if (!melTitles.length) fail(name + ': нет таблицы мелодий (BSStream._quiz.mel)');
        const t0 = Date.now();
        while (Date.now() - t0 < 240000) {
            const s = await scr();
            if (!s) { fail(name + ': экран пропал во время игры'); break; }
            if (s.ph === 'final') break;
            if (s.ph === 'board') { if (!checks.boardFit) { checks.boardFit = true; await fit('таблица', ['.bs-qz__board'], { h: 0.8, gap: 0.12 }); } const bh = await page.evaluate(() => document.querySelector('.bs-qz__hint').textContent); if (!checks.boardHint && (checks.boardHint = true) && !/следующий вопрос через \d+ с/.test(bh)) fail(name + ': таблица без подсказки «через N с» (' + bh + ')'); rep.steps.push({ board: s.i }); if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'quiz-board-' + width + '.png') }); await page.waitForTimeout(400); continue; }
            if (s.ph === 'rev') {
                if (s.cur && s.cur.n !== revN) {
                    revN = s.cur.n;
                    const r0 = s.cur.res[phones[0].pid], r1 = s.cur.res[phones[1].pid];
                    const mul = s.cur.x2 ? 2 : 1;                      // последний вопрос — очки ×2 (владелец 2026-12-30: «сделай интереснее»)
                    if (s.cur.x2 !== (qDone === 9)) fail(name + ': вопрос ' + s.cur.n + ' — «очки ×2» не на последнем вопросе (' + qDone + ')');
                    if (!r0 || !r0.ok || r0.p < 500 * mul || r0.p > 1000 * mul) fail(name + ': вопрос ' + s.cur.n + ' — быстрый верный ответ без очков ' + 500 * mul + '..' + 1000 * mul + ' (' + JSON.stringify(r0) + ')');
                    if (!r1 || r1.ok || r1.p !== 0) fail(name + ': вопрос ' + s.cur.n + ' — неверный ответ с очками (' + JSON.stringify(r1) + ')');
                    if (s.cur.fast !== phones[0].pid) fail(name + ': вопрос ' + s.cur.n + ' — «Быстрее всех» не первый телефон');
                    // P1 «На 8.8 нет мелодии»: все ответили сразу — ответ показан только после конца мотива, мотив до конца не оборван (melStop)
                    if (s.cur.mel && melPause.indexOf(s.cur.n) < 0) {
                        const mc = await page.evaluate(id => { const Q = window.BSStream._quiz, tr = Q.voice.trace(), m = Q.mel.list.filter(x => x.id === id)[0], d = Math.round(Q.mel.dur(m) * 1000);
                            let mi = -1, ai = -1; for (let i = tr.length - 1; i >= 0; i--) if (tr[i].ev === 'mel' && tr[i].x === id) { mi = i; break; }
                            for (let i = tr.length - 1; i >= 0; i--) if (tr[i].ev === 'all' && tr[i].x === id) { ai = i; break; }
                            const ri = tr.findIndex((x, i) => i > mi && x.ev === 'rev'), t0 = mi >= 0 ? tr[mi].t : 0;
                            return { d, mel: t0, rev: ri >= 0 ? tr[ri].t - t0 : -1, cut: tr.filter((x, i) => i > mi && x.ev === 'melStop' && x.t - t0 < d - 50).map(x => x.t - t0),
                                early: ai >= 0 && mi >= 0 && ai < mi, all: ai >= 0 && mi >= 0 ? tr[ai].t - t0 : null }; }, s.cur.mel);
                        rep.steps.push({ melRev: s.cur.mel, mc });
                        melRev[s.cur.n] = true;
                        if (mc.early) melEarly.push(s.cur.mel);
                        // ответ — после конца мотива (не раньше, не оборван) и без долгой тишины после него (не позже мотива + 1,5 с)
                        if (!mc.mel || mc.rev < mc.d - 50 || mc.rev > mc.d + 1500 || mc.cut.length) fail(name + ': вопрос-мелодия «' + s.cur.mel + '» — ответ показан до конца мотива, мотив оборван или ответ ждёт тишину (' + JSON.stringify(mc) + ')');
                    }
                    if (!checks.late) { for (let w = 0; w < 30 && !(phones[1].st && phones[1].st.ph === 'rev'); w++) await page.waitForTimeout(100);   // служба уже знает об ответе (ТВ шлёт ему «rev» сам) — иначе гонка: 409 «уже отвечал»
                        const lt = await lanReq('POST', Q + '/ans', { pid: phones[1].pid, tok: phones[1].tok, q: s.cur.n, a: 0, ms: 100 }); checks.late = lt.st === 410; if (lt.st !== 410) fail(name + ': ответ после показа ответа — не 410 (' + lt.st + ')'); }
                    if (!bud) { bud = true; await budget('ответ'); await fit('ответ', ['.bs-qz__play'], { h: 0.9, gap: 0.1, w: 0.9 }); if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'quiz-reveal-' + width + '.png') }); }
                    qDone++;
                    if (width !== 1920 || qDone < 2 || qDone > 4) await key('ok');   // ОК — следующий вопрос, не ждать 8 с; на 1920 вопросы 2–4 — сам (ведущий договаривает, пауза)
                }
                await page.waitForTimeout(200);
                continue;
            }
            if (s.ph === 'q' && s.cur && !pauseTried) {
                pauseTried = true;                                // один раз: не вышло — ошибка, но игра идёт дальше
                // настоящая пауза: «Назад» — таймеры стоят, телефоны видят «Пауза»; «Продолжить» — тот же вопрос заново, новые «3‑2‑1»
                const n0 = s.cur.n, q0 = s.cur.q;
                await key('back'); await page.waitForTimeout(300);
                const h = await scr();
                let phH = false; for (let i = 0; i < 20 && !phH; i++) { await page.waitForTimeout(100); phH = !!(phones[0].st && phones[0].st.ph === 'hold'); }
                const shown = await pp.evaluate(() => document.body.textContent.indexOf('Пауза') >= 0);
                const picked = await page.evaluate(() => { const x = window.BSStream._quiz.cur(); return !!(x && x.bs && x.bs.pick('go')); });
                await page.waitForTimeout(400);
                const r2 = await scr();
                checks.pause = !!h && h.ph === 'hold' && phH && shown && picked && !!r2 && r2.ph === 'q' && r2.cur && r2.cur.n !== n0 && r2.cur.q === q0;
                if (!checks.pause) fail(name + ': пауза — ' + JSON.stringify({ ph: h && h.ph, phones: phH, page: shown, picked, after: r2 && r2.ph, n: [n0, r2 && r2.cur && r2.cur.n] }));
                continue;
            }
            if (s.ph === 'q' && s.cur) {
                const n = s.cur.n, c = s.cur.c;
                if (!checks.qfit) { const qf = await page.evaluate(() => { const e = document.querySelector('.bs-qz__q'); return { len: e.textContent.length, over: e.scrollHeight - e.clientHeight, lines: Math.round(e.scrollHeight / parseFloat(getComputedStyle(e).lineHeight)) }; }); checks.qfit = qf; if (qf.over > 2 * Math.max(1, width / 1920)) fail(name + ': вопрос ' + qf.len + ' знаков не помещается в 2 строки (' + JSON.stringify(qf) + ')'); }
                if (s.cur.mel && !melQ[n]) melQ[n] = s.cur.mel;      // вопрос-мелодия: телефоны отвечают сразу, как откроются ответы (P1 «На 8.8 нет мелодии»)
                const ph0 = phones[0];
                if (!ph0.st || ph0.st.n !== n || !ph0.st.open) { await page.waitForTimeout(100); continue; }
                if (!checks.early && !s.cur.opened) { const e = await lanReq('POST', Q + '/ans', { pid: ph0.pid, tok: ph0.tok, q: n, a: c, ms: 10 }); checks.early = e.st === 400 && e.j && e.j.error === 'early'; if (!checks.early) fail(name + ': ответ до открытия кнопок — не 400 early (' + e.st + ')'); }
                if (ph0.answered[n]) {
                    // вопрос-мелодия, все уже ответили: мотив всё равно звучит (ответ ждёт его конца) — на ТВ «Что это за мелодия?» и эквалайзер,
                    // звук «running», фоновая музыка 0, узлов ≤ 200; на 1280 — пауза активности: эквалайзер стоит, мотива нет (повтора не нужно)
                    if (s.cur.mel && !melChk[n]) {
                        melChk[n] = true;
                        let m = null;
                        for (let k = 0; k < 80 && !(m && m.on); k++) {
                            m = await page.evaluate(() => { const st = window.BSStream._quiz.mel.st(), e = document.querySelector('.bs-qz__count'), q = document.querySelector('.bs-qz__q'), r = e.getBoundingClientRect();
                                return { on: st.on, mu: st.mu, ac: st.ac, q: q.textContent, eqOn: /bs-qz__eq--on/.test(e.className), shown: getComputedStyle(e).display !== 'none', anim: getComputedStyle(e, '::before').animationName, w: Math.round(r.width), h: Math.round(r.height), text: e.textContent }; });
                            if (!m.on) await page.waitForTimeout(100);
                        }
                        // громкость фона — AudioParam.value: в первые мс мотива он может ещё показывать прежнее (часы звука в headless идут рывками) — до 0,5 с на это
                        for (let k = 0; k < 10 && m && m.on && m.mu !== 0; k++) { await page.waitForTimeout(50); const st2 = await page.evaluate(() => window.BSStream._quiz.mel.st()); m.on = st2.on; m.mu = st2.mu; m.muWait = (k + 1) * 50; }
                        const sNow = await scr();
                        rep.steps.push({ mel: s.cur.mel, m, ph: sNow && sNow.ph });
                        if (!m || !m.on) fail(name + ': вопрос-мелодия «' + s.cur.mel + '» — все ответили, а мотив не звучит (' + JSON.stringify(m) + ', фаза ' + (sNow && sNow.ph) + ')');
                        else {
                            if (m.ac !== 'running') fail(name + ': вопрос-мелодия — звук не «running», пока звучит мотив (' + m.ac + ')');
                            if (m.q !== 'Что это за мелодия?') fail(name + ': вопрос-мелодия — на ТВ не «Что это за мелодия?» («' + m.q + '»)');
                            if (!m.eqOn || !m.shown || m.anim !== 'qzEq' || m.w < 20 || m.h < 20 || m.text) fail(name + ': вопрос-мелодия — нет эквалайзера, пока звучит мотив (' + JSON.stringify(m) + ')');
                            if (m.mu !== 0) fail(name + ': пока звучит мотив, фоновая музыка не молчит (громкость ' + m.mu + ', звук ' + m.ac + ')');
                        }
                        if (!melBud) { melBud = true; await budget('мелодия'); if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'quiz-melody-' + width + '.png') }); }
                        else if (width === 1280 && !melPause.length) {
                            melPause.push(n);
                            const pz = await page.evaluate(() => { const x = window.BSStream._quiz.cur(); x.pause(); const e = document.querySelector('.bs-qz__count'), st = window.BSStream._quiz.mel.st();
                                const o = { on: st.on, eqOn: /bs-qz__eq--on/.test(e.className), anim: getComputedStyle(e, '::before').animationName }; x.start(); return o; });
                            rep.steps.push({ melPause: pz });
                            if (pz.on || pz.eqOn || pz.anim !== 'none') fail(name + ': пауза активности на вопросе-мелодии — мотив или эквалайзер не стоят (' + JSON.stringify(pz) + ')');
                            // вернулись — мотив не повторяется: до показа ответа он не звучит, второго «mel» нет; ответ показан (тишину не ждёт)
                            let again = false, ph2 = 'q';
                            for (const tEnd = Date.now() + 25000; Date.now() < tEnd;) { const s2 = await scr(); ph2 = s2 && s2.ph; if (ph2 !== 'q') break; if (await page.evaluate(() => window.BSStream._quiz.mel.st().on)) { again = true; break; } await page.waitForTimeout(100); }
                            const nMelId = await page.evaluate(id => window.BSStream._quiz.voice.trace().filter(x => x.ev === 'mel' && x.x === id).length, s.cur.mel);
                            rep.steps.push({ melPauseAfter: { again, ph: ph2, nMel: nMelId } });
                            if (again || nMelId !== 1 || ph2 !== 'rev') fail(name + ': после паузы активности на вопросе-мелодии мотив заиграл снова или ответ не показан (' + JSON.stringify({ again, ph: ph2, nMel: nMelId }) + ')');
                        }
                    }
                    await page.waitForTimeout(100); continue;
                }
                const wait = (ph0.st.open - ph0.now) - (Date.now() - ph0.at) - 250;   // кнопки открываются по часам службы
                if (wait > 0) { if (!checks.hidden) { checks.hidden = ph0.st.a === undefined && ph0.st.q === undefined; if (!checks.hidden) fail(name + ': вопрос и ответы у телефона раньше открытия кнопок'); } await new Promise(z => setTimeout(z, wait)); }
                for (let k = 0; k < 30 && !(ph0.st && ph0.st.n === n && ph0.st.a); k++) await new Promise(z => setTimeout(z, 50));   // приходят в момент открытия
                if (!ph0.st || !ph0.st.a) { fail(name + ': вопрос ' + n + ' — ответы не пришли телефону к открытию'); ph0.answered[n] = 1; continue; }
                await new Promise(z => setTimeout(z, 150));
                if (ph0.st.a[c] !== s.cur.a[c] || ph0.st.q !== s.cur.q) fail(name + ': у телефона другие ответы, чем на ТВ');
                if (s.cur.mel && (ph0.st.q !== 'Что это за мелодия?' || ph0.st.a.length !== 4 || new Set(ph0.st.a).size !== 4 || !ph0.st.a.every(x => melTitles.indexOf(x) >= 0)))
                    fail(name + ': вопрос-мелодия — у телефона не «Что это за мелодия?» и 4 названия мелодий (' + JSON.stringify({ q: ph0.st.q, a: ph0.st.a }) + ')');
                if (qDone === 0) { await page.waitForTimeout(500); await fit('вопрос', ['.bs-qz__play'], { h: 0.9, gap: 0.1, w: 0.9 }); if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'quiz-question-' + width + '.png') }); }
                const a0 = await lanReq('POST', Q + '/ans', { pid: ph0.pid, tok: ph0.tok, q: n, a: c, ms: 200 });
                ph0.answered[n] = 1;
                if (a0.st !== 200) fail(name + ': ответ первого телефона — ' + a0.st);
                if (!checks.dup) { const d = await lanReq('POST', Q + '/ans', { pid: ph0.pid, tok: ph0.tok, q: n, a: (c + 1) % 4, ms: 950 }); checks.dup = d.st === 409; if (!checks.dup) fail(name + ': повторный ответ — не 409 (' + d.st + ')'); }
                if (!checks.token) { const tk = await lanReq('POST', Q + '/ans', { pid: phones[1].pid, tok: ph0.tok, q: n, a: c, ms: 100 }); checks.token = tk.st === 403; if (!checks.token) fail(name + ': ответ с чужим токеном — не 403 (' + tk.st + ')'); }
                const fastM = !!s.cur.mel && width === 1920;            // случай владельца: на мелодии все отвечают сразу — до начала мотива (он ждёт «Слушайте мелодию!» 6 с)
                await new Promise(z => setTimeout(z, fastM ? 50 : 300));
                const a1 = await lanReq('POST', Q + '/ans', { pid: phones[1].pid, tok: phones[1].tok, q: n, a: (c + 1) % 4, ms: 1300 });
                if (a1.st !== 200) fail(name + ': ответ второго телефона — ' + a1.st);
                // третий («Ребёнок») говорит, что ответил за 5 мс, а пришёл позже — засчитано не меньше прихода − 0,4 с
                await new Promise(z => setTimeout(z, fastM ? 50 : 400));
                const a2 = await lanReq('POST', Q + '/ans', { pid: phones[2].pid, tok: phones[2].tok, q: n, a: c, ms: fastM ? 600 : 5 });   // сразу за первым: «за 5 мс» дало бы ей «Быстрее всех» (проверка обрезки — на 1-м вопросе)
                if (!checks.clamp) { checks.clamp = a2.st === 200 && a2.j.t >= 400; if (!checks.clamp) fail(name + ': подделанное время телефона не ограничено (' + JSON.stringify(a2.j) + ')'); }
                // браузерный телефон с отстающими часами: кнопки есть (ответы пришли — рисует, по своим часам не ждёт), отвечает неверно
                // телефон 360×640 и 430×932: кнопки ответа заполняют место под вопросом (без большой пустой полосы), каждая ≥ 44 px
                if (qDone === 0 && !checks.phoneFit) {
                    checks.phoneFit = [];
                    for (const vp of [{ width: 360, height: 640 }, { width: 430, height: 932 }]) {
                        await pp.setViewportSize(vp); await pp.waitForTimeout(450);
                        const m = await pp.evaluate(() => {
                            const q = document.querySelector('.q'), bs = [...document.querySelectorAll('.a')], H = innerHeight;
                            if (!q || bs.length !== 4) return null;
                            const qb = q.getBoundingClientRect().bottom, rs = bs.map(b => b.getBoundingClientRect()), top = Math.min(...rs.map(r => r.top)), bot = Math.max(...rs.map(r => r.bottom));
                            return { below: Math.round(H - qb), fill: +((bot - top) / (H - qb)).toFixed(3), band: Math.round(H - bot), minH: Math.round(Math.min(...rs.map(r => r.height))), over: bot > H + 1,
                                lines: Math.round(q.getBoundingClientRect().height / parseFloat(getComputedStyle(q).lineHeight)), scroll: Math.round(document.scrollingElement.scrollHeight - H) };
                        });
                        checks.phoneFit.push(Object.assign({ vp: vp.width + '×' + vp.height }, m));
                        if (!m) { fail(name + ': телефон ' + vp.width + '×' + vp.height + ' — нет вопроса и 4 кнопок'); continue; }
                        if (m.fill < 0.8 || m.band > 0.08 * vp.height) fail(name + ': телефон ' + vp.width + '×' + vp.height + ' — кнопки занимают ' + Math.round(m.fill * 100) + ' % места под вопросом, снизу пусто ' + m.band + ' px (нужно ≥ 80 % и ≤ ' + Math.round(0.08 * vp.height) + ' px)');
                        if (m.minH < 44) fail(name + ': телефон ' + vp.width + '×' + vp.height + ' — кнопка ответа ' + m.minH + ' px (нужно ≥ 44)');
                        if (m.over) fail(name + ': телефон ' + vp.width + '×' + vp.height + ' — кнопки уходят за экран');
                        if (m.scroll > 1) fail(name + ': телефон ' + vp.width + '×' + vp.height + ' — страница вопроса прокручивается на ' + m.scroll + ' px (вопрос ' + m.lines + ' строк)');
                        if (SHOTS && width === 1920) await pp.screenshot({ path: path.join(SHOTS, 'quiz-phone-' + vp.width + 'x' + vp.height + '.png') });
                    }
                    await pp.setViewportSize({ width: 390, height: 844 });
                }
                const pb = await pp.evaluate(() => [...document.querySelectorAll('.a')].filter(b => !b.disabled).length);
                if (pb === 4) { checks.slowClock++; await pp.click('.a' + ((c + 2) % 4)); }
                else if (qDone === 0) fail(name + ': телефон с отстающими часами — кнопок ответа нет (' + pb + ')');
                if (!bud && qDone === 0) { const g = await page.evaluate(() => document.querySelector('.bs-qz__got').textContent); if (!/Ответили [0-4] из 4/.test(g)) fail(name + ': на ТВ нет «Ответили N из 4» (' + g + ')'); }
                continue;
            }
            await page.waitForTimeout(150);
        }
        const SF = await scr();
        rep.steps.push({ final: SF, qDone, checks, gem: { models: gem.models, tts: gem.tts.length, text: gem.text.length } });
        if (!SF || SF.ph !== 'final') return fail(name + ': игра не дошла до итогов за 4 минуты (' + JSON.stringify(SF && { ph: SF.ph, i: SF.i }) + ')');
        if (qDone !== 10) fail(name + ': вопросов сыграно ' + qDone + ' из 10');
        if (checks.slowClock < 10) fail(name + ': телефон с отстающими часами ответил на ' + checks.slowClock + ' вопросов из 10');
        // мелодий в игре из 10 вопросов — 2, разные; каждый мотив заказан (журнал: «mel», номер мотива)
        const nMel = Object.keys(melQ).length, melIds = Object.keys(melQ).map(k => melQ[k]);
        const trMel = await page.evaluate(() => window.BSStream._quiz.voice ? window.BSStream._quiz.voice.trace().filter(x => x.ev === 'mel').map(x => x.x) : []);
        rep.steps.push({ melody: { n: nMel, ids: melIds, played: trMel } });
        if (nMel !== 2 || new Set(melIds).size !== 2) fail(name + ': вопросов-мелодий в игре из 10 — ' + nMel + ' (ждём 2 разных: ' + melIds.join() + ')');
        if (!melIds.every(id => trMel.indexOf(id) >= 0)) fail(name + ': мотив вопроса-мелодии не сыгран (журнал: ' + trMel.join() + ', вопросы: ' + melIds.join() + ')');
        // каждый вопрос-мелодия проверен: мотив звучал после ответов всех (melChk) и ответ показан после его конца (melRev; кроме вопроса с паузой активности)
        const melMiss = Object.keys(melQ).filter(k => !melChk[k] || (!melRev[k] && melPause.indexOf(+k) < 0));
        if (melMiss.length) fail(name + ': вопрос-мелодия не проверен — ' + melMiss.map(k => k + ' (' + melQ[k] + (melChk[k] ? '' : ', мотив') + (melRev[k] ? '' : ', ответ') + ')').join('; '));
        if (width === 1280 && nMel > 1 && !melPause.length) fail(name + ': пауза активности на вопросе-мелодии не проверена');
        // случай владельца «На 8.8 нет мелодии» воспроизведён: на 1920 все ответили раньше, чем начался мотив (журнал: «all» до «mel»), и он всё равно доиграл
        rep.steps.push({ melEarly });
        if (width === 1920 && nMel && !melEarly.length) fail(name + ': случай владельца не воспроизведён — ни на одном вопросе-мелодии все не ответили до начала мотива');
        const pod = await page.evaluate(() => [...document.querySelectorAll('.bs-qz__pd .bs-qz__pn')].map(e => e.textContent));
        if (pod.indexOf('Мадина') < 0 || pod.indexOf('Аня') < 0 || pod.join().indexOf('Тимур') >= 0 || pod.join().indexOf('Ёлка') >= 0) fail(name + ': на пьедестале не те — с очками Мадина и Аня, без нулевых (' + pod.join() + ')');
        const top = SF.scores.slice().sort((a, b) => b.s - a.s);
        if (top[0].n !== 'Мадина' || SF.scores.find(x => x.n === 'Тимур').s !== 0) fail(name + ': итоги не те (' + JSON.stringify(SF.scores) + ')');
        const fph = phones[0].st || {};
        if (fph.ph !== 'final' || !fph.res || fph.res[phones[0].pid].pl !== 1) fail(name + ': телефон победителя не видит «1 место» в итогах (' + JSON.stringify(fph.res) + ')');
        await budget('итоги');
        await page.waitForTimeout(1900);                          // пьедестал растёт ~1,8 с
        await fit('итоги', ['.bs-qz__final'], { h: 0.85, gap: 0.12, pod: true });
        if (SHOTS) { await page.screenshot({ path: path.join(SHOTS, 'quiz-final-' + width + '.png') }); }   // пьедестал растёт ~1,8 с
        // голос: озвучка вопроса и ответа заказаны, падежи имён спрошены; ключа нет в журнале страницы
        if (!gem.tts.some(t => /Проверочный вопрос номер/.test(t))) fail(name + ': вопрос не озвучен (запросов озвучки ' + gem.tts.length + ')');
        if (gem.int < gem.tts.length - 2 || gem.intBad.length) fail(name + ': озвучка не через Interactions (новые модели TTS): удачных ' + gem.int + ' из ' + gem.tts.length + ', отказов ' + gem.intBad.length + (gem.intBad[0] ? ' — ' + gem.intBad[0] : ''));
        if (gem.int503 !== 1 || gem.old !== 1) fail(name + ': разовый сбой Interactions: прежним путём фраз ' + gem.old + ' (ждём 1), дальше — снова новым');
        if (gem.text400 < 1 || Object.keys(gem.rej).some(k => gem.rej[k] > 1) || gem.textPlain < 1) fail(name + ': склонение: отказы на thinkingConfig ' + JSON.stringify(gem.rej) + ' (ждём не больше одного на имя — без петель), запросов без него ' + gem.textPlain);
        if (gem.tts.some(t => /Скажи|Say |по-русски|Деда Мороза:/i.test(t))) fail(name + ': в тексте озвучки — указание для модели (оно звучит вслух)');
        if (!gem.tts.some(t => /Быстрее всех ответила Мадина/.test(t))) fail(name + ': фраза «Быстрее всех ответила Мадина» не озвучена (падежи не взяты)');
        if (logs.some(l => l.indexOf(FAKE) >= 0)) fail(name + ': ключ Gemini попал в журнал страницы');
        // ведущий (владелец 2026-12-30: «сразу, не заканчивая, перебивает — нужна пауза 1–2 секунды»): на 1920 фразы длинные, как на ТВ
        if (width === 1920) {
            const tr = await page.evaluate(() => window.BSStream._quiz.voice ? window.BSStream._quiz.voice.trace() : []);
            // обрыв законен только сразу после «замолчать» (пауза «Назад», ОК «дальше»); сам себя ведущий не перебивает
            const plays = tr.filter(x => x.ev === 'play'), cuts = tr.filter((x, i) => x.ev === 'cut' && !(i > 0 && tr[i - 1].ev === 'hush')), stuck = tr.filter(x => x.ev === 'stuck');
            const qP = plays.filter(x => /Проверочный вопрос/.test(x.x)).length, melSay = plays.filter(x => /^Слушайте мелодию!/.test(x.x)).length, nText = 10 - nMel, short = [];
            const revEnd = tr.filter(x => x.ev === 'end' && /^Правильный ответ/.test(x.x)).length, fastEnd = tr.filter(x => x.ev === 'end' && /^(Быстрее всех|Теперь впереди|Ой, никто)/.test(x.x)).length;
            for (let i = 1; i < tr.length; i++) if (tr[i].ev === 'play') { let k = i - 1; while (k >= 0 && tr[k].ev !== 'end' && tr[k].ev !== 'stuck' && tr[k].ev !== 'hush') k--; if (k >= 0 && tr[k].ev !== 'hush' && tr[i].t - tr[k].t < 900) short.push(Math.round(tr[i].t - tr[k].t) + ' мс перед «' + tr[i].x.slice(0, 24) + '»'); }
            rep.steps.push({ voice: { plays: plays.length, cuts: cuts.length, stuck: stuck.length, qP, melSay, revEnd, fastEnd, short: short.length } });
            if (plays.length < 14) fail(name + ': ведущий почти не звучал в проверке (фраз ' + plays.length + ', остановок без конца ' + stuck.length + ') — проверять нечего');
            if (cuts.length) fail(name + ': ведущий оборван на полуслове ' + cuts.length + ' раз: ' + cuts.slice(0, 3).map(x => '«' + x.x.slice(0, 30) + '»').join(', '));
            if (stuck.length) fail(name + ': фраза ведущего не дошла до конца (зависла или не дали играть) ' + stuck.length + ' раз');
            if (short.length) fail(name + ': между фразами ведущего нет паузы: ' + short.slice(0, 4).join('; '));
            if (revEnd < 3 || fastEnd < 3) fail(name + ': без ОК (вопросы 2–4) ведущий не договорил ответ и «быстрее всех»: ' + revEnd + ' / ' + fastEnd);
            // вопрос-мелодию ведущий не читает — «Слушайте мелодию!»: из 10 начато (текст + мелодия) не меньше 9, как раньше, и каждого вида — не больше одного пропуска
            if (qP + melSay < 9 || qP < nText - 1 || melSay < Math.max(1, nMel - 1)) fail(name + ': вопросы не прозвучали: начато ' + qP + ' из ' + nText + ' текстом и «Слушайте мелодию!» ' + melSay + ' из ' + nMel);
        }
        // новый ключ (документация «API keys»: включается до минуты, сперва 401): 2 минуты после QR голос не выключается, фраза — повтором;
        // давний ключ с отказом — голос выключается, как прежде
        if (width === 1920) {
            const QT = 'Проверка нового ключа', QO = 'Проверка давнего ключа';
            gem.k401 = 2; gem.n401 = 0;
            await page.evaluate(t => { const Q = window.BSStream._quiz; Q.keyNew(); Q.ttsPre(t); }, QT);
            await page.waitForTimeout(1500);
            const v1 = await page.evaluate(t => window.BSStream._quiz.voiceSt(t), QT);
            if (gem.n401 !== 2 || v1.off || v1.st !== 'bad') fail(name + ': новый ключ с 401 — голос выключен или прежний путь не спрошен (' + JSON.stringify({ n401: gem.n401, v1 }) + ')');
            let v2 = v1, early = 0;
            for (let w = 0; w < 26 && v2.st !== 'ok'; w++) {          // фразу просят снова каждую секунду (как следующая реплика); до 15 с — без запроса
                const n0 = gem.int; await page.evaluate(t => window.BSStream._quiz.ttsPre(t), QT); await page.waitForTimeout(1000);
                v2 = await page.evaluate(t => window.BSStream._quiz.voiceSt(t), QT);
                if (w < 10 && gem.int > n0) early++;
            }
            if (early) fail(name + ': после отказа нового ключа фразу спросили раньше 15 с (' + early + ')');
            if (v2.st !== 'ok' || v2.off) fail(name + ': новый ключ включился, а фраза повтором не озвучена (' + JSON.stringify(v2) + ')');
            gem.k401 = 2;
            await page.evaluate(t => { const Q = window.BSStream._quiz; Q.keyOld(); Q.ttsPre(t); }, QO);
            await page.waitForTimeout(1500);
            const v3 = await page.evaluate(t => window.BSStream._quiz.voiceSt(t), QO);
            if (!v3.off) fail(name + ': отказ давнего ключа не выключил голос (' + JSON.stringify(v3) + ')');
            gem.k401 = 0;
            // 400 API_KEY_INVALID у Interactions, ключ давний — голос выключен сразу (без прежнего пути)
            await page.evaluate(() => window.BSStream._quiz.keyNew()); gem.k400 = 1;
            await page.evaluate(() => { const Q = window.BSStream._quiz; Q.keyOld(); Q.ttsPre('Проверка неверного ключа'); });
            await page.waitForTimeout(1500);
            const v4 = await page.evaluate(() => window.BSStream._quiz.voiceSt('Проверка неверного ключа'));
            if (!v4.off || gem.k400 !== 0) fail(name + ': 400 API_KEY_INVALID у Interactions (давний ключ) не выключил голос (' + JSON.stringify({ v4, k400: gem.k400 }) + ')');
            // дневная квота кончилась у обеих моделей — голос выключен с «ОК: новый ключ», а не молча раз в минуту
            await page.evaluate(() => window.BSStream._quiz.keyNew()); gem.q429 = true;
            await page.evaluate(() => { const Q = window.BSStream._quiz; Q.keyOld(); Q.ttsPre('Проверка квоты раз'); });
            await page.waitForTimeout(1500);
            await page.evaluate(() => window.BSStream._quiz.ttsPre('Проверка квоты два'));
            await page.waitForTimeout(800);
            const v5 = await page.evaluate(() => window.BSStream._quiz.voiceSt('Проверка квоты два'));
            gem.q429 = false;
            if (!v5.off) fail(name + ': дневная квота ключа кончилась, а голос не выключен (будет молчать без подсказки) (' + JSON.stringify(v5) + ')');
            await page.evaluate(() => window.BSStream._quiz.keyNew());   // голос обратно — дальше «Назад» в лобби
        }
        // «Назад» с итогов — к игрокам (лобби), ещё «Назад» — экран закрыт, комната закрыта
        await key('back'); await page.waitForTimeout(300);
        const SL = await scr();
        if (!SL || SL.ph !== 'lobby' || SL.pl !== 4) fail(name + ': «Назад» с итогов — не лобби с теми же игроками (' + JSON.stringify(SL && { ph: SL.ph, pl: SL.pl }) + ')');
        // «Задание Деда Мороза» (владелец 2026-12-31: «Надо еще в викторину добавить идеи для гостей»): строка лобби «Задания гостям»,
        // рулетка имён → задание ребёнку (стишок) голосом, вправо — другое задание, влево — другой гость, пауза, ОК с защитой от двойного
        // нажатия → +500; второе задание при 4 игроках — для всех (+200 каждому); телефоны всё это время видят таблицу (board)
        if (width === 1920 || width === 1280) {
            const until = async (f, ms) => { const end = Date.now() + ms; for (;;) { const v = await f(); if (v || Date.now() >= end) return v; await page.waitForTimeout(100); } };
            const tk = async () => { const x = await scr(); return x && x.task; };
            let plEnd = 4;                                             // игроков в лобби после заданий (+ «Гость», вошедший во время рулетки)
            // ОК и сторож в странице одним вызовом: сколько мс прошло до следующего вопроса (точно, без ожиданий проверки между ними)
            const okHold = () => page.evaluate(() => { const s = window.BSStream._quiz.cur(), t0 = Date.now(); window.__qzHold = 0; s.bs.enter();
                const iv = setInterval(() => { const x = window.BSStream._quiz.cur(); if (!x || x.bs.state().ph === 'q') { window.__qzHold = Date.now() - t0; clearInterval(iv); } }, 40); });
            const dom = () => page.evaluate(() => { const g = s => { const e = document.querySelector(s); return e ? e.textContent : ''; }; return { pt: g('.bs-qz__pt'), tk: g('.bs-qz__tk'), hint: g('.bs-qz__hint'), sub: g('.bs-qz__sub') }; });
            const row = () => page.evaluate(() => { const r = document.querySelector('.bs-qz__row.focus'), k = r && r.querySelector('.bs-qz__rk'), v = r && r.querySelector('.bs-qz__rv'), h = document.querySelector('.bs-qz__hint');
                return { k: k ? k.textContent : '', v: v ? v.textContent : '', cut: !k || k.scrollWidth > k.clientWidth + 1, vcut: !v || v.scrollWidth > v.clientWidth + 1, ls: localStorage.getItem('bs_quiz_task'), hint: h.textContent, hcut: h.scrollWidth > h.clientWidth + 1 }; });
            for (let i = 0; i < 12 && (await scr()).area !== 'task'; i++) await key('up');
            // «Горячий мандарин» (владелец 2026-12-31): три значения по кругу — Выкл → Рулетка → Мандарин → Выкл; дальше — рулетка («1»)
            const r0 = await row(); await key('right'); const r1 = await row(); await key('right'); const r2 = await row(); await key('right'); const r3 = await row(); await key('right'); const r4 = await row(), ra = (await scr()).area;
            rep.steps.push({ taskRow: [r0, r1, r2, r3, r4] });
            if (ra !== 'task' || r0.k !== 'Задания гостям' || r0.cut || r0.v !== '‹ Выкл ›' || r1.v !== '‹ Рулетка ›' || r1.ls !== '1' || r2.v !== '‹ Мандарин ›' || r2.ls !== 'mand' || r3.v !== '‹ Выкл ›' || r3.ls !== 'false' ||
                r4.v !== '‹ Рулетка ›' || r4.ls !== '1' || [r0, r1, r2].some(r => r.vcut || r.hcut || !/ · влево и вправо — выбрать$/.test(r.hint)) ||
                !/^Без заданий — вопросы идут подряд/.test(r0.hint) || !/Рулетка выбирает гостя/.test(r1.hint) || !/Мандарин по кругу/.test(r2.hint))
                fail(name + ': строка лобби «Задания гостям» — ' + JSON.stringify({ area: ra, r0, r1, r2, r3, r4 }));
            await budget('лобби со строкой «Задания гостям»');
            for (let i = 0; i < 12 && (await scr()).area !== 'start'; i++) await key('down');
            await page.evaluate(() => window.BSStream._quiz.voice.trace(true));   // журнал ведущего — с начала этой игры (400 записей)
            const nT0 = gem.tts.length;
            await key('ok');
            const sq = await until(async () => { const x = await scr(); return x && x.ph === 'q' && x.cur ? x : null; }, 15000);
            if (!sq) fail(name + ': задания — игра не началась (' + JSON.stringify(await scr()) + ')');
            else {
                const i0 = sq.i, kid = phones[2], ok1 = await page.evaluate(() => window.BSStream._quiz.cur().bs.task()), tA = Date.now(), s1 = await scr(), spin = new Set();
                let landed = 0, spinShot = false;
                for (let k = 0; k < 60 && Date.now() - tA < 5000; k++) {
                    const x = await page.evaluate(() => ({ t: window.BSStream._quiz.cur().bs.state().task, pt: document.querySelector('.bs-qz__pt').textContent }));
                    if (x.t && x.t.landed) { landed = Date.now() - tA; break; }
                    if (x.pt) spin.add(x.pt);
                    if (SHOTS && !spinShot && Date.now() - tA > 700) { spinShot = true; await page.screenshot({ path: path.join(SHOTS, 'quiz-task-spin-' + width + '.png') }); }
                    await page.waitForTimeout(60);
                }
                const T1 = await tk(), d1 = await dom();
                rep.steps.push({ task1: { ok1, ph: s1 && s1.ph, landed, spin: [...spin], t: T1, dom: d1 } });
                if (!ok1 || !s1 || s1.ph !== 'task') fail(name + ': задание не началось (bs.task: ' + ok1 + ', фаза ' + (s1 && s1.ph) + ')');
                if (!landed || landed > 3500) fail(name + ': рулетка не остановилась за 3,5 с (' + landed + ' мс)');
                if (spin.size < 2) fail(name + ': рулетка не крутила имена (' + [...spin].join() + ')');
                if (!T1 || T1.pid !== kid.pid || T1.kind !== 'kid' || T1.text !== 'Прочитай Деду Морозу стишок!') fail(name + ': первое задание игры — не ребёнку (Аня) или не стишок (' + JSON.stringify(T1) + ')');
                if (d1.pt !== 'Аня' || d1.tk !== 'Прочитай Деду Морозу стишок!' || d1.sub !== 'Задание Деда Мороза') fail(name + ': на экране задания не имя и текст (' + JSON.stringify(d1) + ')');
                if (!/^ОК — молодец, \+500 · влево — другой игрок · вправо — другое задание/.test(d1.hint)) fail(name + ': подсказка задания — «' + d1.hint + '»');
                // телефоны: таблица с местами (Node) и «Таблица» на странице телефона — quiz.html и служба не меняются
                const phB = await until(() => phones.every(p => p.st && p.st.ph === 'board' && p.st.res && p.st.res[p.pid]), 3000);
                let ppB = false; for (let k = 0; k < 30 && !ppB; k++) { ppB = await pp.evaluate(() => /Таблица/.test(document.body.textContent)); if (!ppB) await pp.waitForTimeout(100); }
                if (!phB || !ppB) fail(name + ': во время задания телефоны не видят таблицу (Node: ' + phones.map(p => p.st && p.st.ph).join() + ', страница: ' + ppB + ')');
                // голос: «Ого-го! Задание от Деда Мороза!» и «Фиолетовый игрок, прочитай…» (падежей у «Ани» нет — по цвету; имя с телефона в речь не идёт)
                const sayOk = await until(() => gem.tts.slice(nT0).indexOf('Фиолетовый игрок, прочитай Деду Морозу стишок!') >= 0 && gem.tts.slice(nT0).indexOf('Ого-го! Задание от Деда Мороза!') >= 0, 3000);
                if (!sayOk) fail(name + ': голос задания не заказан (' + gem.tts.slice(nT0).join(' | ').slice(0, 300) + ')');
                await page.waitForTimeout(500);                        // появление карточки (0,45 с)
                await budget('задание');
                await fit('задание', ['.bs-qz__pause'], { h: 0.15, gap: 0.5 });
                rep.steps.push({ taskFont: await page.evaluate(() => ['.bs-qz__pt', '.bs-qz__tk', '.bs-qz__hint'].map(s => parseFloat(getComputedStyle(document.querySelector(s)).fontSize))) });
                if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'quiz-task-' + width + '.png') });
                // стишок показан — память вечера (localStorage bs_quiz_poem): вторая игра того же вечера его не повторит (ревью spec-1)
                const poemMem = await page.evaluate(() => { const T = window.BSStream._quiz.task; return [localStorage.getItem('bs_quiz_poem'), typeof T.evening === 'function' ? T.evening(Date.now()) : '?']; });
                if (!poemMem[0] || poemMem[0] !== poemMem[1]) fail(name + ': стишок показан, а память вечера не записана (' + JSON.stringify(poemMem) + ')');
                // вправо ×4 подряд — новое задание на экране сразу, голос — одно задание, на котором остановились (ревью logic-1, P2:
                // бесплатный ключ Gemini даёт мало запросов в минуту — лишние оборачиваются тишиной в нужной фразе)
                const TL = await page.evaluate(() => { const L = window.BSStream._quiz.task.list; return [].concat(L.kid, L.adult, L.all); });
                const lc = s => s.charAt(0).toLowerCase() + s.slice(1), isSay = x => TL.some(s => x.endsWith(lc(s)) || x.endsWith(s));
                const nR = gem.tts.length, seenR = [];
                for (let k = 0; k < 4; k++) { await key('right'); seenR.push(await page.evaluate(() => document.querySelector('.bs-qz__tk').textContent)); }
                const T2 = await tk(), d2 = await dom();
                await page.waitForTimeout(1400);                       // голос — через 0,6 с после последнего нажатия
                const sayR = gem.tts.slice(nR).filter(isSay), wantR = T2 ? 'Фиолетовый игрок, ' + lc(T2.text) : '';
                rep.steps.push({ taskRight: { seen: seenR.map(x => x.slice(0, 30)), say: sayR } });
                if (!T2 || T2.pid !== T1.pid || T2.text === T1.text || d2.tk !== T2.text || !T2.landed || T2.done || new Set(seenR).size < 4 || seenR.indexOf(T1.text) >= 0)
                    fail(name + ': вправо — не новое задание тому же игроку сразу на экране (' + JSON.stringify([T1, T2, seenR]) + ')');
                if (sayR.length !== 1 || sayR[0] !== wantR) fail(name + ': вправо ×4 — голос заказан не один раз или не последнему заданию (' + JSON.stringify(sayR) + ', ждём «' + wantR + '»)');
                // влево ×2 подряд — другой игрок; голос и аплодисменты заранее — только последнему; пропущенным — пропуск (sk): в следующий
                // раз их не зовут первыми (ревью spec-2)
                const nL = gem.tts.length;
                await key('left'); const Tm = await tk();
                await key('left');
                const T3 = await tk(), d3 = await dom(), s3 = await scr(), n3 = (s3.scores.find(x => x.pid === (T3 && T3.pid)) || {}).n;
                await page.waitForTimeout(1400);
                const sayL = gem.tts.slice(nL).filter(isSay), appL = gem.tts.slice(nL).filter(x => /^Аплодисменты/.test(x));
                const skOf = pid => (s3.scores.find(x => x.pid === pid) || {}).sk, skA = skOf(T1.pid), skM = skOf(Tm && Tm.pid);
                rep.steps.push({ taskLeft: { mid: Tm && Tm.pid, to: T3 && T3.pid, say: sayL, app: appL, sk: [skA, skM] } });
                if (!T3 || !Tm || Tm.pid === T1.pid || T3.pid === Tm.pid || T3.pid === T1.pid || T3.pid === '*' || !n3 || d3.pt !== n3 || d3.tk !== T3.text) fail(name + ': влево — не другой игрок (' + JSON.stringify([T2, Tm, T3, d3]) + ')');
                if (sayL.length !== 1 || !T3 || !sayL[0].endsWith(lc(T3.text)) || appL.length > 1) fail(name + ': влево ×2 — голос не только последнему игроку (' + JSON.stringify(sayL.concat(appL)).slice(0, 300) + ')');
                if (skA !== 1 || skM !== 1) fail(name + ': пропущенные «влево» без пропуска (sk: ' + skA + ', ' + skM + ')');
                // «Назад» — пауза (телефоны: «Пауза»), «Продолжить» — тот же игрок и текст, без рулетки
                await key('back'); await page.waitForTimeout(300);
                const h = await scr(), phH = await until(() => phones[0].st && phones[0].st.ph === 'hold', 3000);
                const picked = await page.evaluate(() => { const x = window.BSStream._quiz.cur(); return !!(x && x.bs && x.bs.pick('go')); });
                await page.waitForTimeout(200);
                const T4 = await tk(), s4 = await scr(), d4 = await dom(), phB2 = await until(() => phones[0].st && phones[0].st.ph === 'board', 3000);
                if (!h || h.ph !== 'hold' || !phH || !picked || !s4 || s4.ph !== 'task' || !T4 || !T3 || T4.pid !== T3.pid || T4.text !== T3.text || !T4.landed || d4.tk !== T3.text || !phB2)
                    fail(name + ': пауза в задании — ' + JSON.stringify({ ph: h && h.ph, phH, picked, after: s4 && s4.ph, T3, T4, phB2 }));
                // ОК сразу — не засчитан (двойное нажатие); через 1,6 с — +500 выполнившему, на экране «+500 очков за смелость!», у телефонов — его очки и 1 место
                await key('ok'); await page.waitForTimeout(100);
                const T5 = await tk();
                if (!T5 || T5.done) fail(name + ': ОК сразу после показа задания засчитал его (защита от двойного нажатия)');
                await page.waitForTimeout(1600);
                await okHold(); await page.waitForTimeout(80);
                await key('ok'); await page.waitForTimeout(120);       // дребезг пульта: второе ОК через 80 мс не пропускает аплодисменты (ревью ui-1)
                const who3 = T3 ? T3.pid : '', T6 = await tk(), s6 = await scr(), d6 = await dom(), me6 = s6.scores.find(x => x.pid === who3);
                if (s6.ph !== 'task') fail(name + ': дребезг ОК (80 мс) пропустил «+500 очков за смелость!» — фаза ' + s6.ph);
                if (!T6 || !T6.done || !me6 || me6.s !== 500 || s6.scores.some(x => x.pid !== who3 && x.s !== 0)) fail(name + ': ОК — не +500 тому, кто выполнил (' + JSON.stringify({ T6, scores: s6.scores }) + ')');
                if (d6.tk !== '+500 очков за смелость!' || !/^ОК — следующий вопрос/.test(d6.hint)) fail(name + ': после ОК на экране не «+500 очков за смелость!» (' + JSON.stringify(d6) + ')');
                const phS = await until(() => phones.every(p => p.st && p.st.ph === 'board' && p.st.res && p.st.res[who3] && p.st.res[who3].s === 500 && p.st.res[who3].pl === 1), 3000);
                if (!phS) fail(name + ': телефоны не видят +500 и 1 место у выполнившего (' + JSON.stringify(phones[0].st && phones[0].st.res) + ')');
                const sayDone = await until(() => gem.tts.slice(nT0).some(x => /^Аплодисменты(!| [^!]+!) Дед Мороз дарит пятьсот очков!$/.test(x)), 3000);
                if (!sayDone) fail(name + ': аплодисменты не заказаны голосу');
                // дальше — следующий вопрос (тот, перед которым было задание): «+500 очков за смелость!» видно не меньше 3,5 с (ревью logic-2),
                // но не позже 13 с
                const sQ = await until(async () => { const x = await scr(); return x && x.ph === 'q' && x.cur ? x : null; }, 13000), holdDone = await until(() => page.evaluate(() => window.__qzHold), 1000);
                rep.steps.push({ taskHold: holdDone });
                if (sQ && holdDone < 3400) fail(name + ': «+500 очков за смелость!» на экране меньше 3,5 с (' + holdDone + ' мс)');
                if (!sQ || sQ.i !== i0 + 1) fail(name + ': после задания не тот вопрос через 13 с (' + JSON.stringify(sQ && { ph: sQ.ph, i: sQ.i }) + ', ждём ' + (i0 + 1) + ')');
                else {
                    // второе задание игры при 4 игроках — для всех: без рулетки, «Дорогие гости!» (голос — то же обращение, без второго
                    // «Задание» — ревью spec-3), ОК — каждому +200
                    const okG = await page.evaluate(() => window.BSStream._quiz.cur().bs.task());
                    await page.waitForTimeout(250);
                    const G1 = await tk(), dG = await dom();
                    if (!okG || !G1 || G1.pid !== '*' || G1.kind !== 'all' || !G1.landed || dG.pt !== 'Дорогие гости!' || dG.tk !== G1.text || !/^ОК — молодцы, всем \+200 · вправо — другое задание/.test(dG.hint))
                        fail(name + ': второе задание при 4 игроках — не «для всех» или с рулеткой (' + JSON.stringify({ okG, G1, dG }) + ')');
                    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'quiz-task-all-' + width + '.png') });
                    await page.waitForTimeout(1500);
                    const before = (await scr()).scores;
                    await key('ok'); const tG = Date.now(); await page.waitForTimeout(80);
                    await key('ok'); await page.waitForTimeout(120);   // дребезг — не пропускает «Всем по +200 очков!»
                    const G2 = await tk(), sG2 = await scr(), after = sG2.scores, plus = after.length === 4 && after.every(x => { const b = before.find(y => y.pid === x.pid); return !!b && x.s === b.s + 200; });
                    if (!G2 || !G2.done || !plus || sG2.ph !== 'task') fail(name + ': задание для всех — не по +200 каждому или дребезг ОК пропустил итог (' + JSON.stringify({ G2, ph: sG2.ph, before, after }) + ')');
                    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'quiz-task-done-' + width + '.png') });
                    // ОК после 1,2 с — следующий вопрос сразу (ведущего не ждём)
                    await page.waitForTimeout(Math.max(0, 1350 - (Date.now() - tG)));
                    await key('ok'); const tOk = Date.now();
                    const sQ2 = await until(async () => { const x = await scr(); return x && x.ph === 'q' && x.cur ? x : null; }, 1500), dOk = Date.now() - tOk;
                    if (!sQ2 || dOk > 1000) fail(name + ': ОК после «Всем по +200 очков!» (1,35 с) — не следующий вопрос сразу (' + dOk + ' мс)');
                    const sayAll = await until(() => !!G1 && gem.tts.slice(nT0).indexOf('Дорогие гости! ' + G1.text) >= 0 && gem.tts.indexOf('Все молодцы! Дед Мороз дарит всем по двести очков!') >= 0, 3000);
                    if (!sayAll) fail(name + ': голос задания для всех не «Дорогие гости! …» (' + gem.tts.slice(nT0).filter(isSay).join(' | ').slice(0, 300) + ')');
                    // третье задание: голос выключен (у большинства нет ключа) — «+500 очков за смелость!» видно не меньше 3,5 с (ревью logic-2,
                    // spec-4); во время рулетки вошёл ещё один телефон — рулетка всё равно встаёт на выбранном (ревью logic-4, ui-2)
                    if (sQ2) {
                        await page.evaluate(() => localStorage.setItem('bs_quiz_voice', '0'));
                        const ok3 = await page.evaluate(() => { const b = window.BSStream._quiz.cur().bs; return !!(b.task() && typeof b.join === 'function' && b.join({ pid: 'late0001', n: 'Гость', c: 5 })); });
                        const t3A = Date.now(); let last3 = '', land3 = 0;
                        for (let k = 0; k < 100 && Date.now() - t3A < 5000; k++) {
                            const x = await page.evaluate(() => ({ t: window.BSStream._quiz.cur().bs.state().task, pt: document.querySelector('.bs-qz__pt').textContent }));
                            if (x.t && x.t.landed) { land3 = Date.now() - t3A; break; }
                            if (x.pt) last3 = x.pt;
                            await page.waitForTimeout(40);
                        }
                        const T7 = await tk(), s7 = await scr(), n7 = (s7.scores.find(x => x.pid === (T7 && T7.pid)) || {}).n;
                        rep.steps.push({ task3: { ok3, land3, last: last3, chosen: n7, pl: s7.pl } });
                        if (ok3) plEnd = 5;
                        if (!ok3 || !land3 || !T7 || s7.pl !== 5 || !n7 || last3 !== n7) fail(name + ': вход во время рулетки — последнее имя рулетки не выбранный игрок (' + JSON.stringify({ ok3, land3, last: last3, chosen: n7, pl: s7.pl }) + ')');
                        await page.waitForTimeout(1600);
                        await okHold();
                        const T8 = await tk(), sQ3 = await until(async () => { const x = await scr(); return x && x.ph === 'q' && x.cur ? x : null; }, 8000), hold7 = await until(() => page.evaluate(() => window.__qzHold), 1000);
                        rep.steps.push({ task3Hold: hold7 });
                        if (!T8 || !T8.done || !sQ3 || hold7 < 3400) fail(name + ': без голоса «+500 очков за смелость!» на экране меньше 3,5 с (' + hold7 + ' мс, ' + JSON.stringify(T8) + ')');
                        await page.evaluate(() => localStorage.setItem('bs_quiz_voice', '1'));
                    }
                }
                const tr = await page.evaluate(() => window.BSStream._quiz.voice.trace()), badCut = tr.filter((x, i) => x.ev === 'cut' && !(i > 0 && tr[i - 1].ev === 'hush'));
                rep.steps.push({ taskVoice: { plays: tr.filter(x => x.ev === 'play').map(x => x.x.slice(0, 40)), cuts: tr.filter(x => x.ev === 'cut').length, badCut: badCut.length } });
                if (badCut.length) fail(name + ': в задании ведущий оборван не по «замолчать»: ' + badCut.map(x => '«' + x.x + '»').join(', '));
                if (gem.tts.some(x => /Скажи|Say |по-русски|Деда Мороза:/i.test(x))) fail(name + ': в тексте озвучки задания — указание для модели (оно звучит вслух)');
            }
            // «Назад» → «Закончить и вернуться к игрокам» — лобби с теми же игроками (4 и «Гость», вошедший во время рулетки)
            const sB = await scr();
            if (sB && sB.ph !== 'lobby') {
                await key('back'); await page.waitForTimeout(300);
                const pk = await page.evaluate(() => { const x = window.BSStream._quiz.cur(); return !!(x && x.bs && x.bs.pick('lobby')); });
                await page.waitForTimeout(400);
                const SL2 = await scr();
                if (!pk || !SL2 || SL2.ph !== 'lobby' || SL2.pl !== plEnd) fail(name + ': из задания «Закончить» — не лобби с ' + plEnd + ' игроками (' + JSON.stringify({ pk, ph: SL2 && SL2.ph, pl: SL2 && SL2.pl }) + ')');
            }
        }
        await key('back'); await page.waitForTimeout(800);
        const comp = await page.evaluate(() => Lampa.Activity.active().component);
        if (comp === 'bs_quiz') fail(name + ': «Назад» из лобби не закрыл экран');
        if (SV._test.quiz().open) fail(name + ': экран закрыт, а комната службы ещё открыта');
        stop = true;
    } finally {
        stop = true;
        if (pctx) await pctx.close();
        await bctx.close();
        await new Promise(r => SV._test.stop(r));
        try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {}
    }
}
/* «Викторина» — раскладка на крайних случаях (ревью 2026-12-30): служба подменена в странице, 8 игроков с именами по 16 знаков
 * (у троих «+5 с») и голос ведущего включён (4 строки настроек) — «Начать игру» целиком над подсказкой и в поле, «Громкость голоса»
 * в одну строку; вопрос; пьедестал из 1, 2 и 3 игроков — по центру экрана (±3 % ширины). Плюс не 16:9 (2560×1080, 1024×768):
 * ничего не выходит из поля и из безопасной зоны. Текст — не меньше 1,78 em экрана (28 px при 1920, 19 px при 1280). */
async function quizLayout(width, height) {
    const name = '«Викторина» раскладка ' + width + '×' + height, wide = Math.abs(width / height - 16 / 9) < 0.01;
    const em = Math.min(width / 120, height / 67.5), minPx = Math.round(1.78 * em * 10) / 10;
    const rep = report['quizLayout_' + width + 'x' + height] = { steps: [], minPx };
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' };
    const CAT = { b: 'smoke', sets: { ny: 'Новый год и зима' }, q: [] };
    for (let i = 1; i <= 12; i++) CAT.q.push({ id: 'lay-' + i, l: 'ru', set: 'ny', d: 1, q: ('Проверочный вопрос номер ' + i + ' про зиму и праздник: какое самое длинное название у традиционного новогоднего угощения в семье').slice(0, 119) + '?',
        a: ['Ответ на двадцать восемь зн' + (i % 10), 'Второй ' + i, 'Третий ' + i, 'Четвёртый ' + i], c: 0, x: 'Пояснение к вопросу.' });
    const names = ['Александра Ивано', 'Константин Петро', 'Шахзода Рахимова', 'Дед Мороз и внук', 'Снегурочка Зимня', 'Тимур Абдуллаевы', 'Мадина Каримовна', 'Ёлочка Пушистая'];
    const ctx = await browser.newContext({ viewport: { width, height }, locale: 'ru-RU' }), page = await ctx.newPage();
    page.on('pageerror', e => { const st = String(e.stack || e.message); if (OURS.test(st)) report.ourErrors.push(st.split('\n').slice(0, 3).join(' | ')); });
    try {
        await page.addInitScript(() => { try { const ls = { bs_gh_update: 'false', bs_look_asked: '1', bs_home_style: 'stream', bs_yt_key: 'AIzaSmokeFakeKey0123456789abcdefghijk', bs_quiz_set: 'ny', bs_quiz_n: '10', bs_quiz_voice: '1' }; for (const k in ls) localStorage.setItem(k, ls[k]); } catch (e) {} });
        await ctx.route(/\/quiz\.json(\?|$)/, r => r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(CAT) }));
        await ctx.route(/^https:\/\/generativelanguage\.googleapis\.com\//, r => r.fulfill({ status: 404, headers: cors, body: '{}' }));
        await page.goto(base + 'index.html');
        const up = await page.waitForFunction(() => !!window.Lampa && !!window.BSStream && !!window.BSStream._quiz && !!window.BSTelegram && !!window.appready, null, { timeout: 90000 }).then(() => true, () => false);
        if (!up) return fail(name + ': Lampa не загрузилась за 90 с');
        await page.waitForTimeout(1500);
        await page.evaluate(names => {
            const B = window.BSTelegram; let sent = false;
            B.quizReady = cb => cb(true);
            B.quizSvc = (m, p, body, cb) => setTimeout(() => {
                if (/^\/quiz\/start/.test(p)) return cb(200, { ok: true, port: 8902, ip: '192.168.100.123', now: Date.now(), gen: 'abcdefabcdef' });
                if (/^\/quiz\/poll/.test(p)) { const items = sent ? [] : names.map((n, i) => ({ s: i + 1, m: { e: 'join', pid: 'p' + i, n, c: i, kid: i % 3 === 0 } })); sent = true; return cb(200, { ok: true, open: true, gen: 'abcdefabcdef', seq: names.length, now: Date.now(), items }); }
                cb(200, { ok: true, now: Date.now() });
            }, 20);
            window.BSStream._quiz.force(true); window.BSStream._quiz.open();
        }, names);
        const scr = () => page.evaluate(() => { const s = window.BSStream._quiz.cur(); return s && s.bs ? s.bs.state() : null; });
        let S = null;
        for (let i = 0; i < 30 && !(S && S.pl === 8); i++) { await page.waitForTimeout(200); S = await scr(); }
        if (!S || S.pl !== 8) return fail(name + ': в лобби не 8 игроков (' + (S && S.pl) + ')');
        await page.evaluate(() => { const s = window.BSStream._quiz.cur().bs; s.move('down'); s.move('up'); });
        await page.waitForTimeout(300);
        const L = await page.evaluate(() => {
            const root = document.querySelector('.bs-qz'), W = innerWidth, hb = root.querySelector('.bs-qz__hint').getBoundingClientRect(), b = root.querySelector('.bs-qz__start').getBoundingClientRect();
            const rk = [...root.querySelectorAll('.bs-qz__row:not(.hide) .bs-qz__rk')].map(e => ({ t: e.textContent, lines: Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight)), cut: e.scrollWidth > e.clientWidth + 1 }));
            // группы правой колонки сверху вниз не наезжают друг на друга: заголовок, игроки, строки настроек, кнопка
            const ext = sel => { const rs = [...root.querySelectorAll(sel)].map(e => e.getBoundingClientRect()).filter(r => r.width && r.height); return rs.length ? [Math.min(...rs.map(r => r.top)), Math.max(...rs.map(r => r.bottom))] : null; };
            const g = ['.bs-qz__right .bs-qz__h', '.bs-qz__pls .bs-qz__pc', '.bs-qz__row', '.bs-qz__start'].map(ext), lap = [];
            for (let i = 1; i < g.length; i++) if (g[i - 1] && g[i] && g[i][0] < g[i - 1][1] - 1) lap.push(i + ': ' + Math.round(g[i - 1][1] - g[i][0]) + ' px');
            return { start: [Math.round(b.left), Math.round(b.top), Math.round(b.right), Math.round(b.bottom)], hintTop: Math.round(hb.top), W, rk, rows: rk.length, lap };
        });
        rep.steps.push({ lobby8: L });
        if (L.start[3] > L.hintTop + 1 || L.start[2] > L.W * 0.955 || L.start[3] - L.start[1] < 10) fail(name + ': «Начать игру» не целиком над подсказкой и в поле (' + JSON.stringify(L.start) + ', подсказка с ' + L.hintTop + ')');
        if (L.lap.length) fail(name + ': лобби — блоки правой колонки наезжают друг на друга (заголовок/игроки/настройки/кнопка): ' + L.lap.join(', '));
        if (L.rows < 4) fail(name + ': в лобби не 4 строки настроек (' + L.rows + ') — голос ведущего не включился');
        L.rk.forEach(x => { if (x.lines > 1 || x.cut) fail(name + ': подпись «' + x.t + '» не в одну строку (' + JSON.stringify(x) + ')'); });
        await quizBudget(page, rep, name, 'лобби, 8 игроков', minPx);
        await quizFit(page, rep, name, 'лобби, 8 игроков', ['.bs-qz__left', '.bs-qz__right'], wide ? { h: 0.85, gap: 0.12 } : { h: 0, gap: 1 });
        if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'quiz-l8-lobby-' + width + 'x' + height + '.png') });
        // вопрос
        await page.evaluate(() => { const s = window.BSStream._quiz.cur().bs; for (let i = 0; i < 9; i++) s.move('down'); s.enter(); });
        for (let i = 0; i < 40 && !(S && S.ph === 'q' && S.cur && S.cur.opened); i++) { await page.waitForTimeout(200); S = await scr(); }
        if (!S || S.ph !== 'q') return fail(name + ': вопрос не начался (' + (S && S.ph) + ')');
        await page.waitForTimeout(800);
        await quizBudget(page, rep, name, 'вопрос, 8 игроков', minPx);
        await quizFit(page, rep, name, 'вопрос, 8 игроков', ['.bs-qz__play'], wide ? { h: 0.9, gap: 0.1, w: 0.9 } : { h: 0, gap: 1 });
        if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'quiz-l8-question-' + width + 'x' + height + '.png') });
        // «Задание Деда Мороза» при 8 игроках с именами в 16 знаков: рулетка → имя целиком; самый длинный текст из списков (на место
        // выпавшего — только раскладка) — не больше 3 строк, всё в поле и в безопасной зоне, текст не меньше минимума
        {
            const okT = await page.evaluate(() => window.BSStream._quiz.cur().bs.task());
            let T = null;
            for (let i = 0; i < 40 && !(T && T.landed); i++) { await page.waitForTimeout(100); T = ((await scr()) || {}).task; }
            const longest = await page.evaluate(() => { const L = window.BSStream._quiz.task.list; return [].concat(L.kid, L.adult, L.all).reduce((a, b) => b.length > a.length ? b : a, ''); });
            await page.evaluate(t => { document.querySelector('.bs-qz__tk').textContent = t; }, longest);
            await page.waitForTimeout(500);
            const tl = await page.evaluate(() => { const e = document.querySelector('.bs-qz__tk'), p = document.querySelector('.bs-qz__pt');
                return { lines: Math.round(e.scrollHeight / parseFloat(getComputedStyle(e).lineHeight)), clip: e.scrollHeight - e.clientHeight, nameCut: p.scrollWidth > p.clientWidth + 1, name: p.textContent }; });
            rep.steps.push({ task: { okT, T, longest: longest.length, tl } });
            if (!okT || !T || !T.landed) fail(name + ': задание не показано (' + JSON.stringify({ okT, T }) + ')');
            if (tl.clip > 2 || tl.lines > 3) fail(name + ': самый длинный текст задания не помещается в 3 строки (' + JSON.stringify(tl) + ')');
            if (tl.nameCut) fail(name + ': имя игрока в 16 знаков обрезано на карточке задания (' + tl.name + ')');
            await quizBudget(page, rep, name, 'задание, 8 игроков', minPx);
            await quizFit(page, rep, name, 'задание, 8 игроков', ['.bs-qz__pause'], wide ? { h: 0.15, gap: 0.5 } : { h: 0, gap: 1 });
            if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'quiz-l8-task-' + width + 'x' + height + '.png') });
        }
        // пьедестал из 1, 2, 3 игроков — по центру
        for (const sc of [{ p0: 900 }, { p0: 900, p1: 700 }, { p0: 900, p1: 700, p2: 400 }]) {
            const n = Object.keys(sc).length;
            await page.evaluate(sc => window.BSStream._quiz.cur().bs.final(sc), sc);
            await page.waitForTimeout(1900);                      // пьедестал растёт ~1,8 с
            const f = await quizFit(page, rep, name, 'итоги, ' + n + ' на пьедестале', ['.bs-qz__final'], wide ? { h: 0.85, gap: 0.12, pod: true } : { h: 0, gap: 1, pod: true, podW: 0 });
            if (!f.pod || f.pod.n !== n) fail(name + ': на пьедестале не ' + n + ' (' + JSON.stringify(f.pod) + ')');
            if (n === 3) await quizBudget(page, rep, name, 'итоги, 3 на пьедестале', minPx);
            if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'quiz-pod' + n + '-' + width + 'x' + height + '.png') });
        }
    } finally {
        await ctx.close();
    }
}
/* «Горячий мандарин» (владелец 2026-12-31: «Нужно больше идей для игр кроме викторины — что ещё для гостей»): перерыв гостям в режиме
 * «Мандарин» (строка лобби «Задания гостям», bs_quiz_task = 'mand'). Служба подменена в странице (4 игрока, «Аня» — «Ребёнок»), Gemini —
 * заглушка: вступление ведущего на 1920 звучит 6 с. Перерыв 1 (первый в игре — с правилом «Музыка стихнет — у кого мандарин, тому и
 * задание!» на экране и голосом): музыка не раньше 7 с и не позже 12 с → весёлый мотив по кругу (звук «running», мотив «mand-…» своей
 * шиной, фон молчит, без отсчёта) → ОК — «Стоп! У кого мандарин?» (вспышка, мотив оборван) → влево — задание малышу (стишок, озвучен
 * впрок; память вечера не пишется — засчитает ОК), влево, вправо, вправо — малышу, потом взрослому (голос — одному последнему) → ОК сразу
 * после смены — не засчитан, через 1,6 с — всем по +200, «Всем по +200 очков!» не меньше 3,5 с → следующий вопрос; телефоны (состояния
 * службе) весь перерыв видят таблицу. Перерыв 2: на 1920 голос вступления дольше 4 с — мотив под ним тише; «Назад» в музыке — пауза
 * (мотив стоп, фон обычный), «Продолжить» — музыка заново, ОК — «Стоп!», ОК — задание для всех, «Закончить» — лобби. Каждый шаг — бюджет
 * экрана (≤ 200 узлов, текст ≥ 28/19 px, безопасная зона 5 %), подсказка не обрезана, анимации — только transform/opacity; снимки
 * mand-*-<ширина>.png. mute — без звука и без голоса (bs_quiz_music = false, bs_quiz_voice = 0), заставка Lampa — через 1 минуту
 * (своя, без сети): музыка через 7 с, «Стоп!» сам по часам ТВ со вспышкой, 20 с без нажатий — задание для всех; заставка над заданием —
 * настоящий ОК (Enter) снимает её и в игру не идёт; сама заставка за игру не приходит (ревью B1, T2).
 *   node tests/browser-smoke.mjs --quiz-mand [--quiz-w 1280] [--shots <папка>] (и в --quiz-only на 1920 и 1280) */
async function quizMandSmoke(width, mute) {
    const height = Math.round(width * 9 / 16), name = '«Горячий мандарин» ' + width + '×' + height + (mute ? ' без звука' : ''), minPx = width >= 1920 ? Math.round(28 * width / 1920) : 19;
    const rep = report['quizMand_' + width + (mute ? '_mute' : '')] = { steps: [], dom: [] };
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' };
    const CAT = { b: 'smoke', sets: { ny: 'Новый год и зима' }, q: [] };
    for (let i = 1; i <= 12; i++) CAT.q.push({ id: 'mand-' + i, l: 'ru', set: 'ny', d: 1, q: 'Проверочный вопрос номер ' + i + ' про зиму и праздник?', a: ['Верный ' + i, 'Второй ' + i, 'Третий ' + i, 'Четвёртый ' + i], c: 0, x: 'Пояснение к вопросу.' });
    const FAKE = 'AIzaSmokeFakeKey0123456789abcdefghijk', HI = 'Ого-го! Горячий мандарин! Передавайте мандарин по кругу!', STOP = 'Стоп! У кого мандарин?', RULE = 'Музыка стихнет — у кого мандарин, тому и задание!';
    const HINT_TASK = /^ОК — молодцы, всем \+200 · влево — малышу · вправо — взрослому · вниз — для всех/;
    const tts = [], lc = s => s.charAt(0).toLowerCase() + s.slice(1);
    const pcm = sec => Buffer.alloc(Math.round(48000 * sec)).toString('base64');   // тишина нужной длины: PCM 24 кГц, 16 бит
    const ctx = await browser.newContext({ viewport: { width, height }, locale: 'ru-RU' }), page = await ctx.newPage();
    page.on('pageerror', e => { const st = String(e.stack || e.message); if (OURS.test(st)) report.ourErrors.push(st.split('\n').slice(0, 3).join(' | ')); });
    try {
        await page.addInitScript(([fake, mute]) => { try {
            const ls = { bs_gh_update: 'false', bs_look_asked: '1', bs_home_style: 'stream', bs_yt_key: fake, bs_quiz_set: 'ny', bs_quiz_n: '10', bs_quiz_task: 'mand', bs_quiz_voice: mute ? '0' : '1' };
            if (mute) { ls.bs_quiz_music = 'false'; ls.screensaver_time = '1'; ls.screensaver_type = 'bs_test'; }   // заставка Lampa через минуту, своя (без сети)
            for (const k in ls) localStorage.setItem(k, ls[k]);
        } catch (e) {} }, [FAKE, !!mute]);
        await ctx.route(/\/quiz\.json(\?|$)/, r => r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(CAT) }));
        await ctx.route(/^https:\/\/generativelanguage\.googleapis\.com\//, r => {
            const u = r.request().url(), b = r.request().postData() || '';
            if (/\/models\?/.test(u)) return r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ models: [{ name: 'models/gemini-smoke-flash-tts', supportedGenerationMethods: ['generateContent'] }] }) });
            if (/tts:generateContent/.test(u)) {
                let q = null; try { q = JSON.parse(b); } catch (e) {}
                const text = (q && q.contents && q.contents[0] && q.contents[0].parts && q.contents[0].parts[0] && q.contents[0].parts[0].text) || '';
                tts.push({ t: Date.now(), text });
                return r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ candidates: [{ content: { parts: [{ inlineData: { mimeType: 'audio/L16;codec=pcm;rate=24000', data: pcm(text === HI && width >= 1920 ? 6 : 1.2) } }] } }] }) });
            }
            r.fulfill({ status: 404, headers: cors, body: '{}' });
        });
        await page.goto(base + 'index.html');
        const up = await page.waitForFunction(() => !!window.Lampa && !!window.BSStream && !!window.BSStream._quiz && !!window.BSTelegram && !!window.appready, null, { timeout: 90000 }).then(() => true, () => false);
        if (!up) return fail(name + ': Lampa не загрузилась за 90 с');
        // заставка Lampa: своя (чёрный слой, без сети) и журнал её появлений (man — показали сами)
        await page.evaluate(() => {
            window.__svStart = []; window.__svMan = false;
            const S = window.Lampa && window.Lampa.Screensaver;
            if (!S || !S.class_list || !S.listener) return;
            S.class_list.bs_test = function () { let el = null; this.create = () => { el = document.createElement('div'); el.className = 'bs-test-saver'; el.style.cssText = 'position:absolute;left:0;top:0;right:0;bottom:0;background:#000'; };
                this.render = () => el; this.destroy = () => { if (el && el.parentNode) el.parentNode.removeChild(el); el = null; }; };
            S.listener.follow('start', () => window.__svStart.push({ t: Date.now(), man: window.__svMan }));
        });
        await page.waitForTimeout(1500);
        const who = [{ n: 'Мадина', c: 0 }, { n: 'Тимур', c: 4 }, { n: 'Аня', c: 6, kid: true }, { n: 'Бабушка', c: 2 }];
        await page.evaluate(who => {
            const B = window.BSTelegram; let sent = false;
            window.__qzSt = [];
            B.quizReady = cb => cb(true);
            B.quizSvc = (m, p, body, cb) => setTimeout(() => {
                if (/^\/quiz\/start/.test(p)) return cb(200, { ok: true, port: 8902, ip: '192.168.100.123', now: Date.now(), gen: 'abcdefabcdef' });
                if (/^\/quiz\/poll/.test(p)) { const items = sent ? [] : who.map((w, i) => ({ s: i + 1, m: { e: 'join', pid: 'p' + i + 'mandsmoke', n: w.n, c: w.c, kid: !!w.kid } })); sent = true; return cb(200, { ok: true, open: true, gen: 'abcdefabcdef', seq: who.length, now: Date.now(), items }); }
                if (/^\/quiz\/state/.test(p) && body && body.st) window.__qzSt.push({ t: Date.now(), ph: body.st.ph });   // что видят телефоны
                cb(200, { ok: true, now: Date.now() });
            }, 20);
            window.BSStream._quiz.force(true); window.BSStream._quiz.voice.trace(true); window.BSStream._quiz.open();
        }, who);
        const scr = () => page.evaluate(() => { const s = window.BSStream._quiz.cur(); return s && s.bs ? s.bs.state() : null; });
        const key = k => page.evaluate(k => { const s = window.BSStream._quiz.cur(); if (s && s.bs) { if (k === 'ok') s.bs.enter(); else if (k === 'back') s.bs.back(); else s.bs.move(k); } }, k);
        const until = async (f, ms) => { const end = Date.now() + ms; for (;;) { const v = await f(); if (v || Date.now() >= end) return v; await page.waitForTimeout(80); } };
        // экран одним снимком: шаг перерыва, тексты, классы корня, анимации (текст, мандарин ::before, вспышка ::after), звук
        const view = () => page.evaluate(() => {
            const q = s => document.querySelector(s), root = q('.bs-qz'), h = q('.bs-qz__hint'), x = window.BSStream._quiz.cur().bs.state(), M = window.BSStream._quiz.mel;
            const an = (s, pe) => { const e = q(s); return e ? getComputedStyle(e, pe || null).animationName : ''; };
            return { ph: x.ph, st: x.task ? x.task.st : '', task: x.task, pt: q('.bs-qz__pt').textContent, tk: q('.bs-qz__tk').textContent, sub: q('.bs-qz__sub').textContent, hint: h.textContent,
                cut: h.scrollWidth > h.clientWidth + 1, cls: root.className, mel: M && typeof M.st === 'function' ? M.st() : {}, aTk: an('.bs-qz__tk'), aPt: an('.bs-qz__pt'), aIcon: an('.bs-qz__pause', '::before'),
                aFlash: an('.bs-qz', '::after'), icon: getComputedStyle(q('.bs-qz__pause'), '::before').content, scores: x.scores.map(s => s.s) };
        });
        const budget = async what => { const b = await quizBudget(page, rep, name, what, minPx); rep.dom.push(b.nodes); return b; };
        const shot = async n => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'mand-' + n + '-' + width + (mute ? '-mute' : '') + '.png') }); };
        const trace = () => page.evaluate(() => window.BSStream._quiz.voice.trace());
        let S = null;
        for (let i = 0; i < 40 && !(S && S.pl === 4); i++) { await page.waitForTimeout(200); S = await scr(); }
        if (!S || S.pl !== 4) return fail(name + ': в лобби не 4 игрока (' + (S && S.pl) + ')');
        await page.evaluate(() => { const s = window.BSStream._quiz.cur().bs; for (let i = 0; i < 9; i++) s.move('down'); s.enter(); });
        S = await until(async () => { const x = await scr(); return x && x.ph === 'q' && x.cur ? x : null; }, 15000);
        if (!S) return fail(name + ': игра не началась (' + JSON.stringify(await scr()) + ')');
        // анимации «Горячего мандарина» — только transform/opacity (правило 25)
        const kf = await page.evaluate(() => { const o = {}; for (const sh of document.styleSheets) { let rs; try { rs = sh.cssRules; } catch (e) { continue; }
            for (const r of rs) if (r.type === 7 && /^qz(MandGo|Pass|Stop|Flash)$/.test(r.name)) { const pr = new Set(); for (const k of r.cssRules) for (let i = 0; i < k.style.length; i++) pr.add(k.style[i]); o[r.name] = [...pr]; } } return o; });
        rep.steps.push({ keyframes: kf });
        const badKf = Object.keys(kf).filter(n => kf[n].some(p => !/^(-webkit-)?(transform|opacity|animation-timing-function)$/.test(p)));
        if (Object.keys(kf).length < 4 || badKf.length) fail(name + ': анимации мандарина не только transform/opacity или их нет (' + JSON.stringify(kf) + ')');
        await page.waitForTimeout(600);
        // ---- перерыв 1 ----
        await page.evaluate(() => { window.__qzSt = []; window.BSStream._quiz.voice.trace(true); });
        const okT = await page.evaluate(() => { window.__mT0 = Date.now(); return window.BSStream._quiz.cur().bs.task(); });
        const v0 = await view();
        rep.steps.push({ intro: v0 });
        if (!okT || v0.ph !== 'task' || v0.st !== 'intro') return fail(name + ': перерыв «Горячий мандарин» не начался (' + JSON.stringify({ okT, ph: v0.ph, task: v0.task, pt: v0.pt, sub: v0.sub }) + ')');
        if (v0.pt !== 'Горячий мандарин!' || v0.tk !== 'Передавайте мандарин по кругу! ' + RULE || v0.sub !== 'Горячий мандарин' || !/bs-qz--mand/.test(v0.cls) || v0.icon === 'none' || v0.cut)
            fail(name + ': вступление — ' + JSON.stringify(v0));
        await page.waitForTimeout(500);                           // появление (0,45 с)
        await budget('вступление'); await shot('intro');
        // музыка (первый перерыв — с правилом): без голоса — через 7 с; ведущий дольше (вступление 6 с и правило на 1920) — когда
        // договорит, но не позже ~12 с
        const tMus = await page.evaluate(() => new Promise(res => { const t0 = window.__mT0, iv = setInterval(() => { const x = window.BSStream._quiz.cur().bs.state(); if (x.task && x.task.st !== 'intro') { clearInterval(iv); res(Date.now() - t0); } else if (Date.now() - t0 > 15000) { clearInterval(iv); res(-1); } }, 20); }));
        rep.steps.push({ musicAt: tMus });
        if (tMus < 6900 || tMus > 12600) fail(name + ': музыка через ' + tMus + ' мс от начала перерыва (нужно 7–12,6 с)');
        let v1 = await view();
        for (let k = 0; k < 10 && !mute && v1.mel && v1.mel.on && v1.mel.mu !== 0; k++) { await page.waitForTimeout(50); v1 = await view(); }
        rep.steps.push({ music: v1 });
        if (v1.st !== 'music' || v1.tk !== 'Передавайте мандарин!' || !/bs-qz--mpass/.test(v1.cls) || v1.aTk !== 'qzPass' || v1.aIcon !== 'qzMandGo' || /\d/.test(v1.pt + v1.tk + v1.hint) || v1.cut)
            fail(name + ': музыка — экран (' + JSON.stringify({ st: v1.st, pt: v1.pt, tk: v1.tk, hint: v1.hint, cls: v1.cls, aTk: v1.aTk, aIcon: v1.aIcon }) + ')');
        if (!mute && (!v1.mel.on || !/^mand-(merry|elka|oda|shchedryk|tannenbaum|bereza)$/.test(v1.mel.id || '') || v1.mel.ac !== 'running' || v1.mel.quiet !== true || v1.mel.mu !== 0))
            fail(name + ': музыка — мотив не звучит своей шиной или фон не молчит (' + JSON.stringify(v1.mel) + ')');
        if (mute && v1.mel.on) fail(name + ': без звука мотив всё равно играет');
        if (!mute) {
            const tr0 = await trace(), played = tr0.some(x => x.ev === 'play' && x.x === HI), mel = tr0.filter(x => x.ev === 'mel').map(x => x.x);
            if (!played || mel.length !== 1 || !/^mand-/.test(mel[0])) fail(name + ': вступление ведущего не прозвучало или мотив не один (' + JSON.stringify({ played, mel, tts: tts.map(x => x.text).slice(-6) }) + ')');
        }
        await budget('музыка'); await shot('music');
        let v2;
        if (!mute) {
            // ОК — «Стоп!» сразу (защита пульта 1 с от начала музыки)
            await page.waitForTimeout(Math.max(0, 1300 - (await page.evaluate(() => Date.now() - window.__mT0)) + tMus));
            await key('ok'); v2 = await view();
        } else {
            // без звука — «Стоп!» сам, по часам ТВ (6–20 с)
            const ms = v1.task && v1.task.ms;
            const tS = await page.evaluate(() => new Promise(res => { const t0 = Date.now(), iv = setInterval(() => { const x = window.BSStream._quiz.cur().bs.state(); if (x.task && x.task.st === 'stop') { clearInterval(iv); res(Date.now() - t0); } else if (Date.now() - t0 > 23000) { clearInterval(iv); res(-1); } }, 20); }));
            rep.steps.push({ stopAfter: tS, ms });
            if (tS < 0 || !(ms >= 6000 && ms <= 20000)) fail(name + ': без звука «Стоп!» не наступил сам (' + tS + ' мс, музыка ' + ms + ' мс)');
            v2 = await view();
        }
        rep.steps.push({ stop: v2 });
        if (v2.st !== 'stop' || v2.pt !== 'Стоп!' || v2.tk !== 'У кого мандарин?' || !/bs-qz--mstop/.test(v2.cls) || v2.aFlash !== 'qzFlash' || v2.aPt !== 'qzStop' || v2.cut ||
            v2.hint !== 'Влево — задание малышу · вправо — задание взрослому · ОК — задание для всех' || v2.mel.on) fail(name + ': «Стоп!» — ' + JSON.stringify(v2));
        await page.waitForTimeout(200);
        await budget('«Стоп!» (вспышка)');
        await page.waitForTimeout(800);
        if (!mute) {
            const m3 = (await view()).mel, tr1 = await trace();
            if (!(m3.quiet === true && m3.mel >= 0 && m3.mel < 0.01 && m3.bed >= 0 && m3.bed < 0.01)) fail(name + ': после «Стоп!» фоновая музыка не молчит (' + JSON.stringify(m3) + ')');
            if (!tr1.some(x => x.ev === 'play' && x.x === STOP)) fail(name + ': «Стоп! У кого мандарин?» голосом не прозвучало');
        }
        await shot('stop');
        let done1 = false, svAt = 0;
        if (!mute) {
            await key('left'); const v3 = await view();
            rep.steps.push({ kid: v3 });
            if (v3.st !== 'task' || !v3.task || v3.task.kind !== 'kid' || v3.task.text !== 'Прочитай Деду Морозу стишок!' || v3.pt !== 'У кого мандарин —' || v3.tk !== 'прочитай Деду Морозу стишок!' || v3.cut ||
                !HINT_TASK.test(v3.hint)) fail(name + ': влево — не задание малышу (стишок) — ' + JSON.stringify(v3));
            const sayK = await until(() => tts.some(x => x.text === 'У кого мандарин — прочитай Деду Морозу стишок!'), 3000);
            if (!sayK) fail(name + ': голос задания малышу не «У кого мандарин — прочитай Деду Морозу стишок!» (' + tts.map(x => x.text).slice(-4).join(' | ') + ')');
            // стишок засчитывает ОК (ревью B2, B5): показан — память вечера не тронута
            const poem = await page.evaluate(() => localStorage.getItem('bs_quiz_poem'));
            if (poem !== null) fail(name + ': стишок только показан, а память вечера уже записана (' + poem + ')');
            await page.waitForTimeout(500);
            await budget('задание малышу'); await quizFit(page, rep, name, 'задание малышу', ['.bs-qz__pause'], { h: 0.15, gap: 0.5 }); await shot('task-kid');
            // влево, вправо, вправо — экран сразу: влево ещё раз — другое детское (не стишок), вправо — взрослому, ещё раз — другое
            // взрослое; голос — одному последнему заданию (через 0,6 с после нажатий)
            const nR = tts.length;
            await key('left'); const k1 = (await scr()).task; await key('right'); const k2 = (await scr()).task; await key('right'); const k3 = (await scr()).task;
            await page.waitForTimeout(1400);
            const sayR = tts.slice(nR).map(x => x.text).filter(x => /^У кого мандарин — /.test(x)), v4 = await view();
            rep.steps.push({ keys: { k1, k2, k3, say: sayR } });
            if (!k1 || k1.kind !== 'kid' || k1.text === v3.task.text || !k2 || k2.kind !== 'adult' || !k3 || k3.kind !== 'adult' || k3.text === k2.text || v4.tk !== lc(k3.text) || !HINT_TASK.test(v4.hint))
                fail(name + ': влево/вправо — не те задания (' + JSON.stringify({ k1, k2, k3, tk: v4.tk, hint: v4.hint }) + ')');
            if (sayR.length !== 1 || !k3 || sayR[0] !== 'У кого мандарин — ' + lc(k3.text)) fail(name + ': влево, вправо, вправо — голос не один раз или не последнему заданию (' + JSON.stringify(sayR) + ')');
            await budget('задание взрослому'); await shot('task-adult');
            // ОК сразу после смены задания — не засчитан (1,5 с); потом ОК — всем по +200; дребезг ОК итог не пропускает
            await key('right'); await key('ok');
            const g0 = (await scr()).task;
            if (!g0 || g0.done) fail(name + ': ОК сразу после смены задания засчитал его');
            await page.waitForTimeout(1600);
            const before = (await scr()).scores.map(x => x.s);
            await page.evaluate(() => { const s = window.BSStream._quiz.cur(), t0 = Date.now(); window.__qzHold = 0; s.bs.enter();
                const iv = setInterval(() => { const x = window.BSStream._quiz.cur(); if (!x || x.bs.state().ph === 'q') { window.__qzHold = Date.now() - t0; clearInterval(iv); } }, 40); });
            await page.waitForTimeout(80); await key('ok'); await page.waitForTimeout(150);
            const v5 = await view();
            rep.steps.push({ done: { before, v5 } });
            if (v5.ph !== 'task' || !v5.task || !v5.task.done || v5.scores.length !== 4 || v5.scores.some((s, i) => s !== before[i] + 200) || v5.pt !== 'Молодцы!' || v5.tk !== 'Всем по +200 очков!' || !/^ОК — следующий вопрос/.test(v5.hint))
                fail(name + ': ОК — не «всем по +200» или дребезг пропустил итог (' + JSON.stringify({ before, v5 }) + ')');
            await budget('всем по +200'); await shot('done');
            done1 = true;
        } else {
            // без нажатий 20 с — задание для всех; ОК — всем по +200
            const tA = await page.evaluate(() => new Promise(res => { const t0 = Date.now(), iv = setInterval(() => { const x = window.BSStream._quiz.cur().bs.state(); if (x.task && x.task.st === 'task') { clearInterval(iv); res(Date.now() - t0); } else if (Date.now() - t0 > 23000) { clearInterval(iv); res(-1); } }, 50); }));
            const v3 = await view();
            rep.steps.push({ all: { after: tA, v3 } });
            if (tA < 0 || v3.task.kind !== 'all' || v3.pt !== 'Дорогие гости!' || !v3.tk || v3.tk !== v3.task.text || v3.cut) fail(name + ': без нажатий «Стоп!» не перешёл в задание для всех за 20 с (' + JSON.stringify({ tA, v3 }) + ')');
            await page.waitForTimeout(500);
            await budget('задание для всех'); await quizFit(page, rep, name, 'задание для всех', ['.bs-qz__pause'], { h: 0.15, gap: 0.5 }); await shot('task-all');
            await page.waitForTimeout(1100);
            // заставка Lampa над заданием (ревью B1, T2): настоящий ОК (Enter) её снимает — ядро на keydown, а ОК берёт на keyup, — и в игру
            // этот ОК не идёт («молодцы, всем +200» — нет); следующий ОК, через 0,8 с, — да
            const sv0 = await page.evaluate(() => { const S = window.Lampa.Screensaver; window.__svMan = true; try { S.show('bs_test'); } finally { window.__svMan = false; } return S.isWorked(); });
            await page.waitForTimeout(400);
            await shot('saver');
            await page.keyboard.press('Enter');
            await page.waitForTimeout(250);
            const sv1 = await page.evaluate(() => ({ worked: window.Lampa.Screensaver.isWorked(), done: !!(window.BSStream._quiz.cur().bs.state().task || {}).done, at: Date.now() }));
            rep.steps.push({ saver: { sv0, sv1 } });
            if (!sv0 || sv1.worked || sv1.done) fail(name + ': заставка над заданием — не снялась или ОК, что её снял, дошёл до игры (' + JSON.stringify({ sv0, sv1 }) + ')');
            svAt = sv1.at;
            await page.waitForTimeout(700);
            const before = (await scr()).scores.map(x => x.s);
            await page.evaluate(() => { const s = window.BSStream._quiz.cur(), t0 = Date.now(); window.__qzHold = 0; s.bs.enter();
                const iv = setInterval(() => { const x = window.BSStream._quiz.cur(); if (!x || x.bs.state().ph === 'q') { window.__qzHold = Date.now() - t0; clearInterval(iv); } }, 40); });
            await page.waitForTimeout(150);
            const v5 = await view();
            if (!v5.task || !v5.task.done || v5.scores.some((s, i) => s !== before[i] + 200) || v5.tk !== 'Всем по +200 очков!') fail(name + ': ОК — не «всем по +200» (' + JSON.stringify({ before, v5 }) + ')');
            await budget('всем по +200'); await shot('done');
            done1 = true;
        }
        if (done1) {
            const sQ = await until(async () => { const x = await scr(); return x && x.ph === 'q' && x.cur ? x : null; }, 13000), hold = await until(() => page.evaluate(() => window.__qzHold), 1000);
            rep.steps.push({ hold });
            if (!sQ || hold < 3400) fail(name + ': «Всем по +200 очков!» меньше 3,5 с или вопрос не продолжился (' + hold + ' мс)');
            const phs = await page.evaluate(() => window.__qzSt.slice()), iq = phs.findIndex(x => x.ph === 'q');
            rep.steps.push({ phones: phs.map(x => x.ph).join() });
            if (iq < 1 || phs.slice(0, iq).some(x => x.ph !== 'board')) fail(name + ': телефонам во время перерыва — не таблица (' + phs.map(x => x.ph).join() + ')');
            if (!mute && (await view()).mel.quiet) fail(name + ': после перерыва фоновая музыка осталась в тишине');
        }
        if (mute) {
            // заставка Lampa (1 минута) сама за игру не пришла: пульт молчит, а таймер заставки игра сбрасывает раз в 30 с (ревью B1, T2);
            // ждём 65 с после последнего сброса ядром (снятие заставки Enter)
            const rest = (svAt || Date.now()) + 65000 - Date.now();
            if (rest > 0) await page.waitForTimeout(rest);
            const auto = await page.evaluate(() => ({ auto: window.__svStart.filter(x => !x.man).length, ph: window.BSStream._quiz.cur().bs.state().ph }));
            rep.steps.push({ saverAuto: auto });
            if (auto.auto) fail(name + ': заставка Lampa закрыла идущую игру сама (' + JSON.stringify(auto) + ')');
            await shot('saver-65s');
        }
        // ---- перерыв 2 (со звуком): пауза в музыке, «Продолжить» — музыка заново; ОК — «Стоп!», ОК — для всех; «Закончить» — лобби ----
        if (!mute && done1) {
            await page.waitForTimeout(400);
            await page.evaluate(() => { window.__qzSt = []; window.BSStream._quiz.voice.trace(true); window.BSStream._quiz.cur().bs.task(); });
            const m0 = await until(async () => { const x = await scr(); return x && x.task && x.task.st === 'music' ? x.task : null; }, 6000);
            // ведущий ещё говорит (вступление 6 с на 1920), а музыка началась (4 с) — мотив тише (ревью B:gap4, U:gap4, T:gap1); голос
            // короткий (1280) — мотив обычной громкости
            const tgs = [];
            for (let k = 0; k < 10; k++) { const m = (await view()).mel; tgs.push(Math.round(m.tg * 1000) / 1000); if (width >= 1920 ? m.tg >= 0 && m.tg <= 0.15 : m.tg >= 0.3) break; await page.waitForTimeout(60); }
            rep.steps.push({ duck: tgs });
            if (!m0 || (width >= 1920 ? !tgs.some(x => x >= 0 && x <= 0.15) : !(tgs[tgs.length - 1] >= 0.3))) fail(name + ': мотив под голосом ведущего ' + (width >= 1920 ? 'не тише' : 'тише без голоса') + ' (' + JSON.stringify(tgs) + ')');
            await page.waitForTimeout(200);
            await key('back'); await page.waitForTimeout(300);
            const h1 = await view();
            rep.steps.push({ hold: h1 });
            if (!m0 || h1.ph !== 'hold' || h1.mel.on || h1.mel.quiet) fail(name + ': «Назад» в музыке — не пауза с остановленным мотивом и обычным фоном (' + JSON.stringify({ m0, ph: h1.ph, mel: h1.mel }) + ')');
            await budget('пауза в музыке');
            await page.waitForTimeout(1500);
            const h2 = await scr();
            const pk = await page.evaluate(() => { const x = window.BSStream._quiz.cur(); return !!(x && x.bs && x.bs.pick('go')); });
            await page.waitForTimeout(400);
            const r1 = await view(), mels = (await trace()).filter(x => x.ev === 'mel').length;
            rep.steps.push({ resume: { r1st: r1.st, ms: r1.task && r1.task.ms, mels } });
            if (h2.ph !== 'hold' || !pk || r1.st !== 'music' || !r1.mel.on || !r1.mel.quiet || mels !== 2 || !(r1.task.ms >= 6000 && r1.task.ms <= 20000)) fail(name + ': «Продолжить» в музыке — музыка не заново (' + JSON.stringify({ h2: h2.ph, pk, st: r1.st, mel: r1.mel, mels, ms: r1.task && r1.task.ms }) + ')');
            await page.waitForTimeout(800);
            await key('ok'); const s2 = await view();
            await page.waitForTimeout(1100);
            await key('ok'); const a2 = await view();
            rep.steps.push({ all: { s2: s2.st, a2 } });
            if (s2.st !== 'stop' || a2.st !== 'task' || !a2.task || a2.task.kind !== 'all' || a2.pt !== 'Дорогие гости!' || a2.tk !== a2.task.text || !HINT_TASK.test(a2.hint))
                fail(name + ': ОК в «Стоп!» — не задание для всех (' + JSON.stringify({ s2: s2.st, a2 }) + ')');
            const sayA = await until(() => tts.some(x => x.text === 'Дорогие гости! ' + (a2.task && a2.task.text)), 3000);
            if (!sayA) fail(name + ': голос задания для всех не «Дорогие гости! …»');
            await page.waitForTimeout(500);
            await budget('задание для всех'); await shot('task-all');
            await key('back'); await page.waitForTimeout(300);
            const pk2 = await page.evaluate(() => { const x = window.BSStream._quiz.cur(); return !!(x && x.bs && x.bs.pick('lobby')); });
            await page.waitForTimeout(400);
            const L = await view();
            if (!pk2 || L.ph !== 'lobby' || L.mel.on || L.mel.quiet || /bs-qz--m(and|pass|stop)/.test(L.cls)) fail(name + ': «Закончить» из задания — не чистое лобби (' + JSON.stringify({ pk2, ph: L.ph, mel: L.mel, cls: L.cls }) + ')');
            const tr = await trace(), badCut = tr.filter((x, i) => x.ev === 'cut' && !(i > 0 && tr[i - 1].ev === 'hush'));
            if (badCut.length) fail(name + ': ведущий оборван не по «замолчать»: ' + badCut.map(x => '«' + x.x + '»').join(', '));
        }
        rep.domMax = rep.dom.length ? Math.max(...rep.dom) : -1;
    } finally {
        await ctx.close();
    }
}
/* «Викторина» через интернет (координатор 2026-12-30: «должно работать на всех ТВ после обычного обновления»): службы нет
 * (quizSvc отвечает ошибкой — старый пакет) или нет даже BSTelegram (MSX, Android, браузер) — комната через ntfy.
 * Серверы ntfy подменены своим в памяти (маршруты Playwright: публикация, поток SSE с retry, опрос) — настоящей сети нет.
 * Телефоны: настоящая страница quiz.html (как с sunic.stream/quiz/#тема) и три «телефона» Node, публикующих прямо в подменный
 * сервер. Проверки: QR → sunic.stream/quiz/#lampa-qz-…, «Не открывается?» → GitHub Pages и обратно, подсказки без Wi‑Fi,
 * вход, честное время (ms телефона, не больше T), чужой ключ / повтор / поздний — мимо, очки, таблица, пьедестал, «closed»
 * телефонам, число публикаций ТВ за игру (≤ 45). Плюс выключатель bs_quiz_net=false — как раньше «некуда подключиться». */
const NTFY = /^https:\/\/(ntfy\.sh|ntfy\.envs\.net|ntfy\.adminforge\.de|ntfy\.hostux\.net)\//;
function fakeNtfy(opt) {
    const st = { box: {}, n: 0, req: 0, pubs: {}, rejected: 0, blocked: 0 }, H = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Cache-Control': 'no-store' };
    const list = (host, topic) => (st.box[host + topic] = st.box[host + topic] || []);
    const after = (l, since) => {
        if (!since || since === 'all') return l.slice();
        if (/^\d+$/.test(since)) return l.filter(e => e.time >= +since);
        const i = l.findIndex(e => e.id === since);
        return i < 0 ? l.slice() : l.slice(i + 1);
    };
    st.pub = (host, topic, message) => { const ev = { id: 'm' + (++st.n) + 'x', time: Math.floor(Date.now() / 1000), event: 'message', topic, message }; list(host, topic).push(ev); st.pubs[topic] = (st.pubs[topic] || 0) + 1; return ev; };
    st.all = topic => { let o = []; for (const k in st.box) if (k.endsWith('/' + topic)) o = o.concat(st.box[k]); return o; };
    st.route = async route => {
        const rq = route.request(), u = new URL(rq.url()), host = u.origin + '/', segs = u.pathname.split('/').filter(Boolean), topic = segs[0] || '';
        st.req++;
        if (rq.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: H });
        if (rq.method() === 'POST' && segs.length === 1) {
            // настоящий ntfy.sh: публикация с Origin (браузер шлёт всегда) — 403 «blocked» (замер ревью 2026-12-30)
            if (host === 'https://ntfy.sh/' && rq.headers()['origin']) { st.blocked++; return route.fulfill({ status: 403, headers: H, contentType: 'application/json', body: '{"code":40301,"http":403,"error":"blocked"}' }); }
            if (opt.reject && opt.reject(host, topic)) { st.rejected++; return route.fulfill({ status: 429, headers: H, contentType: 'application/json', body: '{"code":42901,"error":"limit reached: too many topics"}' }); }
            const ev = st.pub(host, topic, rq.postData() || '');
            return route.fulfill({ status: 200, headers: H, contentType: 'application/json', body: JSON.stringify(ev) });
        }
        const since = (rq.headers()['last-event-id']) || u.searchParams.get('since') || 'all';
        let l = after(list(host, topic), since);
        if (segs[1] === 'sse') {
            for (let k = 0; k < 30 && !l.length; k++) { await new Promise(z => setTimeout(z, 50)); l = after(list(host, topic), since); }   // ~1,5 с ждём новое, как поток
            const body = 'retry: 200\n\n' + l.map(e => 'id: ' + e.id + '\ndata: ' + JSON.stringify(e) + '\n\n').join('');
            return route.fulfill({ status: 200, headers: H, contentType: 'text/event-stream', body }).catch(() => {});
        }
        if (segs[1] === 'json') return route.fulfill({ status: 200, headers: H, contentType: 'application/x-ndjson', body: l.map(e => JSON.stringify(e)).join('\n') + (l.length ? '\n' : '') });
        return route.fulfill({ status: 404, headers: H, body: '{}' });
    };
    return st;
}
async function quizNetSmoke(variant, width) {
    const height = Math.round(width * 9 / 16), name = '«Викторина» через интернет (' + variant + ') ' + width + '×' + height;
    const rep = report['quizNet_' + variant] = { steps: [] }, cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' };
    const CAT = { b: 'smoke', sets: { ny: 'Новый год и зима' }, q: [] };
    for (let i = 1; i <= 22; i++) CAT.q.push({ id: 'net-ny-' + i, l: 'ru', set: 'ny', d: 1, q: 'Вопрос через интернет номер ' + i + '?', a: ['Верный ' + i, 'Второй ' + i, 'Третий ' + i, 'Четвёртый ' + i], c: 0, x: 'Пояснение ' + i + '.' });
    // ntfy.sh не берёт публикацию из браузера (403) — всегда; nosvc ещё: envs — 429 через раз, adminforge после 4 публикаций ТВ —
    // 429 (лимит) — ТВ и телефон переходят на следующий сервер, остальные его слышат
    // (envs — 429 всегда, adminforge — после 4 публикаций ТВ, hostux — 2-я и 3-я публикации ТВ: одна публикация обходит все
    // серверы, получает 403 от ntfy.sh и уходит после паузы 1,5 / 4 с)
    let tvPub = 0, hxN = 0;
    const F = fakeNtfy({ reject: variant === 'nosvc' ? (host, topic) => host === 'https://ntfy.envs.net/' || (/-tv$/.test(topic) && ((host === 'https://ntfy.adminforge.de/' && ++tvPub > 4) || (host === 'https://ntfy.hostux.net/' && (++hxN === 2 || hxN === 3)))) : null });
    const NQ = variant === 'nobstg' ? 20 : 10;            // 20 вопросов — бюджет публикаций большой игры (≤ 60)
    const pageSrc = fs.readFileSync(path.join(ROOT, 'service', 'quiz.html'), 'utf8');
    const bctx = await browser.newContext({ viewport: { width, height }, locale: 'ru-RU' });
    const page = await bctx.newPage();
    page.on('pageerror', e => { const s = String(e.stack || e.message); if (OURS.test(s)) report.ourErrors.push(s.split('\n').slice(0, 3).join(' | ')); });
    let pctx = null, stop = false;
    try {
        await page.addInitScript(([kill, nq]) => { try {
            const ls = { bs_gh_update: 'false', bs_look_asked: '1', bs_home_style: 'stream', bs_quiz_set: 'ny', bs_quiz_n: String(nq), bs_quiz_task: 'false' };   // без заданий гостям: точные очки
            if (kill) ls.bs_quiz_net = 'false';
            for (const k in ls) localStorage.setItem(k, ls[k]);
        } catch (e) {} }, [variant === 'kill', NQ]);
        await bctx.route(/\/quiz\.json(\?|$)/, r => r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(CAT) }));
        await bctx.route(/^https:\/\/generativelanguage\.googleapis\.com\//, r => r.fulfill({ status: 404, headers: cors, body: '{}' }));
        await bctx.route(NTFY, F.route);
        await page.goto(base + 'index.html');
        const up = await page.waitForFunction(() => !!window.Lampa && !!window.BSStream && !!window.BSStream._quiz && !!window.appready, null, { timeout: 90000 }).then(() => true, () => false);
        if (!up) return fail(name + ': Lampa не загрузилась за 90 с');
        await page.waitForTimeout(1500);
        await page.evaluate(v => {
            const B = window.BSTelegram;
            if (v === 'nobstg') { try { delete window.BSTelegram; } catch (e) {} window.BSTelegram = undefined; window.BSStream._quiz.force(false); return; }   // MSX / Android / браузер: службы нет вовсе
            window.BSStream._quiz.force(true);                       // ТВ Samsung со старым пакетом
            B.quizReady = cb => cb(true);
            B.quizSvc = (m, p, body, cb) => setTimeout(() => {
                if (v === 'kill' && /^\/quiz\/start/.test(p)) return cb(200, { ok: true, port: 0 });   // адреса в сети нет — «некуда подключиться»
                if (v === 'kill') return cb(200, { ok: true });
                cb(0, null);                                         // служба не отвечает
            }, 30);
        }, variant);
        const req0 = F.req;
        await page.evaluate(() => window.BSStream._quiz.open());
        const scr = () => page.evaluate(() => { const s = window.BSStream._quiz.cur(); return s && s.bs ? s.bs.state() : null; });
        const key = k => page.evaluate(k => { const s = window.BSStream._quiz.cur(); if (s && s.bs) { if (k === 'ok') s.bs.enter(); else if (k === 'back') s.bs.back(); else s.bs.move(k); } }, k);
        const txtOf = sel => page.evaluate(sel => { const e = document.querySelector(sel); return e ? e.textContent : ''; }, sel);
        if (variant === 'kill') {
            let how = '';
            for (let i = 0; i < 30 && !/некуда подключиться/.test(how); i++) { await page.waitForTimeout(150); how = await txtOf('.bs-qz__how'); }
            const S = await scr(), qr = await page.evaluate(() => !!document.querySelector('.bs-qz__qr svg'));
            for (let i = 0; i < 8; i++) await key('down');
            const hint = await txtOf('.bs-qz__hint');
            rep.steps.push({ how, hint, S, relayReq: F.req - req0 });
            if (how !== 'Телевизор не подключён к домашней сети: телефонам некуда подключиться.') fail(name + ': выключатель — нет прежней надписи «некуда подключиться» («' + how + '»)');
            if (!/Телефонам некуда подключиться/.test(hint)) fail(name + ': выключатель — подсказка у «Начать игру» не «некуда подключиться» («' + hint + '»)');
            if (!S || S.net || S.mode === 'net' || qr) fail(name + ': выключатель — всё равно комната через интернет (' + JSON.stringify(S && { net: S.net, mode: S.mode, qr }) + ')');
            if (S && S.area === 'way') fail(name + ': выключатель — строка «Не открывается?» есть');
            if (F.req - req0) fail(name + ': выключатель — запросы к ntfy (' + (F.req - req0) + ')');
            return;
        }
        let S0 = null;
        const t0w = Date.now();
        for (let i = 0; i < 40 && !(S0 && S0.net && S0.url); i++) { await page.waitForTimeout(100); S0 = await scr(); }
        rep.steps.push({ lobby: S0, ms: Date.now() - t0w });
        if (!S0 || !S0.net || !/^https:\/\/sunic\.stream\/quiz\/#lampa-qz-[a-z2-9]{24}$/.test(S0.url)) return fail(name + ': не открылась комната через интернет с QR на sunic.stream/quiz/#… (' + JSON.stringify(S0) + ')');
        if (variant === 'nobstg' && Date.now() - t0w > 2500) fail(name + ': без службы комната через интернет открылась не сразу (' + (Date.now() - t0w) + ' мс)');
        const topic = S0.url.split('#')[1];
        const shown = await txtOf('.bs-qz__url'), how = await txtOf('.bs-qz__how'), qrOk = await page.evaluate(() => !!document.querySelector('.bs-qz__qr svg'));
        if (!qrOk || shown !== 'sunic.stream/quiz/') fail(name + ': под QR не «sunic.stream/quiz/» или QR нет («' + shown + '»)');
        if (/Wi.?Fi/i.test(how)) fail(name + ': Wi‑Fi нет, а подсказка про Wi‑Fi (правило 17): «' + how + '»');
        // «Не открывается?» → другая ссылка (GitHub Pages) → снова sunic.stream; про Wi‑Fi ни слова
        await key('up');
        let S1 = await scr();
        const wayV = await txtOf('.bs-qz__row.focus .bs-qz__rv'), wayH = await txtOf('.bs-qz__hint');
        if (!S1 || S1.area !== 'way' || wayV !== 'Другая ссылка' || /Wi.?Fi/i.test(wayH)) fail(name + ': строка «Не открывается?» — ' + JSON.stringify({ area: S1 && S1.area, wayV, wayH }));
        await key('ok'); S1 = await scr();
        if (S1.url !== 'https://sunic007.github.io/lampa-samsung/quiz.html#' + topic) fail(name + ': «Другая ссылка» — не GitHub Pages (' + S1.url + ')');
        await key('ok'); S1 = await scr();
        if (S1.url !== S0.url) fail(name + ': второе «Другая ссылка» — не обратно на sunic.stream (' + S1.url + ')');
        await key('down');
        // три «телефона» Node: публикуют в подменный ntfy.sh, читают состояние ТВ из темы <тема>-tv (любого сервера)
        const tvSt = () => { let b = null; for (const e of F.all(topic + '-tv')) { try { const o = JSON.parse(e.message); if (o.k === 'qz1t' && o.v < 1e6 && (!b || o.v > b.v)) b = o; } catch (x) {} } return b; };
        const send = o => F.pub('https://ntfy.hostux.net/', topic, JSON.stringify(Object.assign({ k: 'qz1' }, o)));
        const P = [{ p: 'nodeaaaa01', s: 'a'.repeat(20), n: 'Мадина', c: 0, ok: true, ms: 1800 }, { p: 'nodebbbb02', s: 'b'.repeat(20), n: 'Тимур', c: 4, ok: false, ms: 500 }, { p: 'nodecccc03', s: 'c'.repeat(20), n: 'Аня', c: 6, kid: true, ok: true, ms: 99999 }];
        for (const x of P) send({ e: 'join', p: x.p, s: x.s, n: x.n, c: x.c, kid: !!x.kid });
        send({ e: 'join', p: 'BAD!', s: 'x', n: 'Плохой' });   // неверный — мимо
        // настоящая страница телефона по QR (sunic.stream/quiz/ подменён файлом из пакета)
        pctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'ru-RU' });
        await pctx.route(/^https:\/\/sunic\.stream\/quiz\//, r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: pageSrc }));
        await pctx.route(NTFY, F.route);
        const pp = await pctx.newPage();
        pp.on('pageerror', e => report.ourErrors.push('quiz.html (интернет): ' + String(e.message).slice(0, 200)));
        await pp.goto(S0.url);
        await pp.fill('#name', 'Ёлка'); await pp.click('#joinBtn');
        let SJ = null;
        for (let i = 0; i < 40 && !(SJ && SJ.pl === 4); i++) { await page.waitForTimeout(250); SJ = await scr(); }
        if (!SJ || SJ.pl !== 4) return fail(name + ': ТВ не увидел 4 игроков через интернет (' + (SJ && SJ.pl) + ')');
        let pageIn = false;
        for (let i = 0; i < 30 && !pageIn; i++) { await pp.waitForTimeout(200); pageIn = await pp.evaluate(() => /Игроков в игре: 4/.test(document.body.textContent)); }
        if (!pageIn) fail(name + ': страница телефона не видит «Игроков в игре: 4»');
        // правило 24: лобби через интернет — бюджет, текст, безопасная зона, заполнение поля
        {
            const minPx = width >= 1920 ? Math.round(28 * width / 1920) : 19;
            await quizBudget(page, rep, name, 'лобби через интернет', minPx);
            await quizFit(page, rep, name, 'лобби через интернет', ['.bs-qz__left', '.bs-qz__right'], { h: 0.85, gap: 0.12 });
            if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'quiz-net-lobby-' + width + '.png') });
        }
        // поддельное состояние с огромным номером (ревью P3-2) — телефон его не берёт и играет дальше
        F.pub('https://ntfy.hostux.net/', topic + '-tv', JSON.stringify({ k: 'qz1t', v: 1e300, st: { ph: 'closed', pl: [] } })); F.pubs[topic + '-tv']--;
        // ответы «телефонов» Node: по приходу вопроса ждут go, отвечают; чужой ключ, повтор и поздний — мимо
        // KEY — верный ответ по ТВ (номер вопроса → индекс): у вопроса-мелодии ответы — названия, «Верный …» среди них нет
        const seen = {}, forged = { tried: 0 }, KEY = {}, melN = {};
        const nodePhones = (async () => {
            while (!stop) {
                const o = tvSt();
                if (o && o.st.ph === 'q' && typeof o.st.n === 'number' && !seen[o.st.n]) {
                    const n = o.st.n, go = o.st.go || 0;
                    let okA = (o.st.a || []).findIndex(a => /^Верный/.test(a));
                    seen[n] = 1;
                    await new Promise(z => setTimeout(z, go + 150));
                    for (let k = 0; k < 40 && okA < 0; k++) { if (KEY[n] !== undefined) okA = KEY[n]; else await new Promise(z => setTimeout(z, 50)); }
                    send({ e: 'ans', p: P[0].p, s: 'z'.repeat(20), q: n, a: (okA + 1) % 4, ms: 10 }); forged.tried++;   // чужой ключ — мимо
                    for (const x of P) send({ e: 'ans', p: x.p, s: x.s, q: n, a: x.ok ? okA : (okA + 1) % 4, ms: x.ms });
                    send({ e: 'ans', p: P[0].p, s: P[0].s, q: n, a: (okA + 2) % 4, ms: 5 });   // повтор — мимо
                    continue;
                }
                if (o && o.st.ph === 'rev' && typeof o.st.c === 'number' && !seen['late' + o.v]) { seen['late' + o.v] = 1; const lastN = Math.max(0, ...Object.keys(seen).filter(k => /^\d+$/.test(k)).map(Number)); send({ e: 'ans', p: P[1].p, s: P[1].s, q: lastN, a: o.st.c, ms: 100 }); }   // после ответа — поздно
                await new Promise(z => setTimeout(z, 60));
            }
        })();
        for (let i = 0; i < 12 && (await scr()).area !== 'start'; i++) await key('down');
        await key('ok');
        let qDone = 0, revN = -1, pageAns = 0, boards = 0;
        const t0 = Date.now();
        while (Date.now() - t0 < 200000) {
            const s = await scr();
            if (!s) { fail(name + ': экран пропал во время игры'); break; }
            if (s.ph === 'final') break;
            if (s.ph === 'q' && s.cur) { KEY[s.cur.n] = s.cur.c; if (s.cur.mel) melN[s.cur.n] = s.cur.mel; }
            if (s.ph === 'board') { boards++; await key('ok'); await page.waitForTimeout(200); continue; }
            if (s.ph === 'rev' && s.cur && s.cur.n !== revN) {
                revN = s.cur.n; qDone++;
                const r0 = s.cur.res[P[0].p], r1 = s.cur.res[P[1].p], r2 = s.cur.res[P[2].p];
                const mul = s.cur.x2 ? 2 : 1;                          // последний вопрос — очки ×2
                if (s.cur.x2 !== (qDone === NQ)) fail(name + ': вопрос ' + revN + ' — «очки ×2» не на последнем вопросе (' + qDone + ' из ' + NQ + ')');
                if (!r0 || !r0.ok || r0.p !== 940 * mul) fail(name + ': вопрос ' + revN + ' — ms 1800 из 15 с должно дать ' + 940 * mul + ' (' + JSON.stringify(r0) + ')');
                if (!r1 || r1.ok || r1.p !== 0) fail(name + ': вопрос ' + revN + ' — неверный ответ с очками (' + JSON.stringify(r1) + ')');
                if (!r2 || !r2.ok || r2.p !== 500 * mul) fail(name + ': вопрос ' + revN + ' — ms больше времени не ограничено (' + JSON.stringify(r2) + ')');
                await page.waitForTimeout(700);                      // поздний ответ «телефона» успевает прийти — и не засчитан
                await key('ok');
                continue;
            }
            if (s.ph === 'q' && s.cur && s.cur.opened) {
                const c = s.cur.c;
                const can = await pp.evaluate(() => [...document.querySelectorAll('.a')].filter(b => !b.disabled).length);
                if (can === 4 && pageAns < revN + 2) { pageAns = revN + 2; await pp.click('.a' + c); }
            }
            await page.waitForTimeout(120);
        }
        const SF = await scr();
        rep.steps.push({ final: SF && { ph: SF.ph, scores: SF.scores, pubN: SF.pubN }, qDone, boards, pubs: F.pubs[topic + '-tv'] || 0, rejected: F.rejected, forged: forged.tried, relayReq: F.req });
        if (!SF || SF.ph !== 'final') return fail(name + ': игра не дошла до итогов (' + JSON.stringify(SF && { ph: SF.ph, i: SF.i }) + ')');
        if (qDone !== NQ) fail(name + ': вопросов сыграно ' + qDone + ' из ' + NQ);
        // «Что это за мелодия?» и через интернет: 10 вопросов — 2 мелодии, 20 — 3 (обычный вопрос для телефонов)
        const melIds = Object.keys(melN).map(k => melN[k]);
        rep.melody = melIds;
        if (melIds.length !== (NQ >= 15 ? 3 : 2) || new Set(melIds).size !== melIds.length) fail(name + ': вопросов-мелодий ' + melIds.length + ' из ' + NQ + ' (ждём ' + (NQ >= 15 ? 3 : 2) + ' разных: ' + melIds.join() + ')');
        const sc = {}; SF.scores.forEach(x => { sc[x.n] = x.s; });
        const NQ2 = NQ + 1;                                          // последний вопрос — за два
        if (sc['Мадина'] !== 940 * NQ2 || sc['Тимур'] !== 0 || sc['Аня'] !== 500 * NQ2) fail(name + ': итоги не те (' + JSON.stringify(sc) + ')');
        if (!(sc['Ёлка'] >= 500 * NQ2 && sc['Ёлка'] <= 1000 * NQ2)) fail(name + ': страница телефона: очки за ' + NQ + ' верных ответов (последний ×2) не ' + 500 * NQ2 + '..' + 1000 * NQ2 + ' (' + sc['Ёлка'] + ')');
        const pod = await page.evaluate(() => [...document.querySelectorAll('.bs-qz__pd .bs-qz__pn')].map(e => e.textContent).join(','));
        if (!/Мадина/.test(pod) || !/Аня/.test(pod) || !/Ёлка/.test(pod) || /Тимур/.test(pod)) fail(name + ': пьедестал не тот (' + pod + ')');
        const pubs = F.pubs[topic + '-tv'] || 0;
        rep.pubsPerGame = pubs; rep.questions = NQ; rep.blocked = F.blocked; rep.rejected = F.rejected;
        const lim = NQ > 10 ? 60 : 45;
        if (pubs > lim) fail(name + ': ТВ опубликовал ' + pubs + ' сообщений за игру из ' + NQ + ' вопросов (нужно ≤ ' + lim + ')');
        if (variant === 'nosvc' && (!F.rejected || !F.blocked)) fail(name + ': проверка перехода на другой сервер не сработала (429: ' + F.rejected + ', 403 ntfy.sh: ' + F.blocked + ')');
        let pFin = false;
        for (let i = 0; i < 30 && !pFin; i++) { await pp.waitForTimeout(200); pFin = await pp.evaluate(() => /Игра окончена/.test(document.body.textContent)); }
        if (!pFin) fail(name + ': страница телефона не показала «Игра окончена» (сервер ntfy.sh отказывал — слушает ли она остальные?)');
        // закрыли экран — телефонам «игра закончилась», поток ТВ закрыт
        await key('back'); await page.waitForTimeout(300); await key('back'); await page.waitForTimeout(800);
        let pGone = false;
        for (let i = 0; i < 30 && !pGone; i++) { await pp.waitForTimeout(200); pGone = await pp.evaluate(() => /Игра закончилась/.test(document.body.textContent)); }
        if (!pGone) fail(name + ': после закрытия экрана телефон не увидел «Игра закончилась»');
        const reqA = F.req; await page.waitForTimeout(2500);
        rep.afterClose = F.req - reqA;
        // ревью P2-3: старый QR (комнаты нет, ТВ молчит) — после двух повторов входа телефон честно говорит «Нет связи с телевизором»
        if (variant === 'nobstg') {
            const dp = await pctx.newPage();
            await dp.goto('https://sunic.stream/quiz/#lampa-qz-' + 'deadroom'.repeat(3));
            await dp.fill('#name', 'Опоздал'); await dp.click('#joinBtn');
            let dead = false;
            for (let i = 0; i < 70 && !dead; i++) { await dp.waitForTimeout(500); dead = await dp.evaluate(() => /Нет связи с телевизором/.test(document.body.textContent)); }
            rep.deadRoom = dead;
            if (!dead) fail(name + ': старый QR — телефон не сказал «Нет связи с телевизором» за 35 с');
            await dp.close();
        }
        stop = true; await nodePhones;
    } finally {
        stop = true;
        if (pctx) await pctx.close().catch(() => {});
        await bctx.close().catch(() => {});
    }
}
/* «Лото Деда Мороза» (79-loto.js, владелец 2026-12-31): только ТВ и пульт. Открываем пультом с главной «Стрима» (вкладка «Новый
 * год» → вверх на капсулу → вправо до «Лото» → ОК), в лобби — настройки стрелками; партии «Короткая» и «Обычная» с 2, 4 и 6
 * карточками. Проверки: ошибок наших файлов 0; узлов ≤ 200 со скрытыми (корень .bs-lt); текст ≥ 28/19 px; безопасная зона 5 %;
 * кольцо фокуса 4 px; ≤ 16 мс на нажатие при CPU ×6 (лобби и бочонок с 6 карточками); анимации — только transform/opacity;
 * загадка-прозвище 3 с, двойной ОК, ▲ «Ещё рано!», «Квартира» (строка светится, «ждёт N»), «Строка!» по крику (+1 и бонус),
 * «Лото!» — итоги (пьедестал), «Ещё партию» с теми же именами; «Назад» — меню «Продолжить / Новая партия / Выйти».
 * Ревью 1: ОК во время надписи «Лото!» и сразу на итогах — итоги не пропускаются (L2); ▲ с призом и первое ←/→ после открытия —
 * тоже ≤ 16 мс при CPU ×6, раздача — замер с предупреждением (переход экрана раз в партию) (L3); «Лото» снова сразу после
 * выхода — звук не на паузе (L3); самые длинные надписи слева без обрезки (L7); цветные кнопки пульта (403–406) не открывают
 * «Закладки» ядра поверх игры (L9); без --loto-w — ещё телефон («Лото» нет) и компьютер (подсказки клавиатуры) — lotoDevices (L1).
 * Снимки (--shots <папка>): лобби, игра с 6 карточками, «Квартира», приз, пьедестал — на каждой ширине.
 *   node tests/browser-smoke.mjs --loto-only [--loto-w 1920|1280] [--shots <папка>] */
async function lotoSmoke(width) {
    const height = Math.round(width * 9 / 16), name = '«Лото» ' + width + '×' + height, minPx = width >= 1920 ? Math.round(28 * width / 1920) : 19;
    const rep = report['loto_' + width] = { steps: [], dom: [] };
    const ctx = await browser.newContext({ viewport: { width, height }, locale: 'ru-RU' }), page = await ctx.newPage();
    page.on('pageerror', e => { const st = String(e.stack || e.message); if (OURS.test(st)) report.ourErrors.push(st.split('\n').slice(0, 3).join(' | ')); });
    page.on('console', m => { if (m.type() === 'error' && OURS.test((m.location() || {}).url || '')) report.ourErrors.push(m.text().slice(0, 300)); });
    const shot = async n => { if (SHOTS) { await page.waitForTimeout(700); await page.screenshot({ path: path.join(SHOTS, 'loto-' + n + '-' + width + '.png') }); } };   // анимации отметок (0,35 с) доиграли
    const budget = async what => { const b = await quizBudget(page, rep, name, what, minPx, '.bs-lt'); rep.dom.push(b.nodes); return b; };
    const scr = () => page.evaluate(() => { const s = window.BSStream._loto.cur(); return s && s.bs ? s.bs.state() : null; });
    const k = (x, n) => page.evaluate(([x, n]) => { const s = window.BSStream._loto.cur().bs; for (let i = 0; i < (n || 1); i++) { s.unguard(); s.key(x); } }, [x, n || 1]);
    const until = async (f, ms) => { const end = Date.now() + ms; for (;;) { const v = await f(); if (v || Date.now() >= end) return v; await page.waitForTimeout(80); } };
    const x6 = async (what, code) => {
        const cdp = await ctx.newCDPSession(page);
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
        const tm = await page.evaluate(code);
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
        await cdp.detach();
        rep['x6 ' + what] = tm;
        if (tm.med > 16) fail(name + ': ' + what + ' — нажатие пульта ' + tm.med + ' мс при CPU ×6 (нужно ≤ 16; макс ' + tm.max + ')');
        return tm;
    };
    try {
        await page.addInitScript(() => { try {
            if (sessionStorage.getItem('bs_loto_smoke')) return;
            sessionStorage.setItem('bs_loto_smoke', '1');
            const ls = { bs_gh_update: 'false', bs_look_asked: '1', bs_home_style: 'stream', bs_svc_mig1: '1', bs_svc_mig2: '1', bs_svc_tab: 'ny', bs_svc_mine: JSON.stringify(['netflix', 'ny', 'sec_loto']) };
            for (const k in ls) localStorage.setItem(k, ls[k]);
            localStorage.removeItem('bs_loto_cfg');
        } catch (e) {} });
        await page.goto(base + 'index.html');
        const up = await page.waitForFunction(() => !!window.Lampa && !!window.BSStream && !!window.BSStream._loto && !!window.appready, null, { timeout: 90000 }).then(() => true, () => false);
        if (!up) return fail(name + ': Lampa не загрузилась за 90 с');
        // анимации лото — только transform/opacity (правило 25)
        // ---- открыть пультом: главная «Новый год» → вверх на капсулу → вправо до «Лото» → ОК ----
        const home = await page.waitForFunction(() => { const a = document.querySelector('.activity--active'); return !!a && !!a.querySelector('.bs-tab--on[data-tab="tab:ny"]') && !!a.querySelector('.bs-tab[data-tab="sub:loto"]'); }, null, { timeout: 60000 }).then(() => true, () => false);
        const foc = () => page.evaluate(() => { const f = document.querySelector('.activity--active .bs-tab.focus'); return f ? f.getAttribute('data-tab') : ''; });
        let opened = false, path0 = [];
        if (!home) fail(name + ': главная «Новый год» с вкладкой «Лото» в капсуле не появилась за 60 с');
        else {
            await page.waitForTimeout(2500);
            for (let i = 0; i < 6 && !/^sub:/.test(await foc()); i++) { await page.keyboard.press('ArrowUp'); await page.waitForTimeout(700); path0.push('up:' + await foc()); }
            for (let i = 0; i < 8 && (await foc()) !== 'sub:loto'; i++) { await page.keyboard.press('ArrowRight'); await page.waitForTimeout(250); path0.push('right:' + await foc()); }
            await page.waitForTimeout(1600);                      // фокус простоял — экран не меняется (только по ОК)
            const still = await page.evaluate(() => !document.querySelector('.bs-lt') && !!document.querySelector('.bs-tab--on[data-tab="tab:ny"]'));
            if (!still) fail(name + ': фокус на «Лото» без ОК уже открыл экран');
            if ((await foc()) === 'sub:loto') { await page.keyboard.press('Enter'); opened = !!(await until(async () => { const s = await scr(); return s && s.ph === 'lobby'; }, 8000)); }
            rep.steps.push({ open: path0, opened });
            if (!opened) fail(name + ': «Лото» не открылось пультом (' + path0.join(' ') + ')');
        }
        if (!opened) { await page.evaluate(() => window.BSStream._loto.open()); if (!await until(async () => { const s = await scr(); return s && s.ph === 'lobby'; }, 8000)) return fail(name + ': экран «Лото» не открылся'); }
        await page.evaluate(() => window.BSStream._loto.cur().bs.chimes(() => false));   // 31.12 после 23:55 — куранты (пауза игры); их проверка отдельно
        const kf = await page.evaluate(() => { const o = {}; for (const sh of document.styleSheets) { let rs; try { rs = sh.cssRules; } catch (e) { continue; }
            for (const r of rs) if (r.type === 7 && /^lt[A-Z]/.test(r.name)) { const pr = new Set(); for (const q of r.cssRules) for (let i = 0; i < q.style.length; i++) pr.add(q.style[i]); o[r.name] = [...pr]; } } return o; });
        const badKf = Object.keys(kf).filter(n => kf[n].some(p => !/^(-webkit-)?(transform|opacity|animation-timing-function)$/.test(p)));
        rep.keyframes = kf;
        if (Object.keys(kf).length < 5 || badKf.length) fail(name + ': анимации лото не только transform/opacity (' + JSON.stringify(kf) + ')');
        // ---- лобби: пультом 6 карточек, имя, режим ----
        let S = await scr();
        if (!S || S.n !== 4 || S.area !== 'start' || S.names.join() !== 'Мама,Папа,Бабушка,Дедушка') fail(name + ': лобби по умолчанию не 4 карточки Мама…Дедушка с фокусом на «Раздать» (' + JSON.stringify(S) + ')');
        const press = async (key, n, ms) => { for (let i = 0; i < (n || 1); i++) { await page.keyboard.press(key); await page.waitForTimeout(ms || 120); } };
        await press('ArrowUp', 12);                              // на «Карточек»
        await press('ArrowRight', 3);                             // 4 → 6 (больше 6 — нет)
        S = await scr();
        if (S.n !== 6 || S.area !== 'n') fail(name + ': стрелками не стало 6 карточек (' + JSON.stringify({ n: S.n, area: S.area }) + ')');
        await press('ArrowDown', 6); await press('ArrowRight');   // имя 6-й карточки: Дочь → Брат
        S = await scr();
        if (S.names[5] !== 'Брат') fail(name + ': ←/→ не меняет имя (' + S.names.join() + ')');
        await press('ArrowLeft');
        await press('ArrowDown'); await press('Enter');           // «Игра»: Обычная → Короткая
        S = await scr();
        if (S.mode !== 'short') fail(name + ': ОК на «Игра» не переключил на «Короткая»');
        await press('ArrowLeft');
        await press('ArrowDown');
        S = await scr();
        const bl = await budget('лобби, 6 карточек');
        if (!/4px/.test(bl.ring)) fail(name + ': лобби — кольцо фокуса не 4 px (' + bl.ring + ')');
        const ringC = await page.evaluate(() => { const f = document.querySelector('.bs-lt .focus'); const m = f ? /rgb\((\d+), (\d+), (\d+)\)/.exec(getComputedStyle(f).boxShadow) : null; return m ? [+m[1], +m[2], +m[3]] : null; });
        const lum = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
        const cr = ringC ? (lum(ringC) + 0.05) / (lum([23, 33, 61]) + 0.05) : 0;
        rep.ringContrast = +cr.toFixed(2);
        if (cr < 3) fail(name + ': кольцо фокуса — контраст ' + cr.toFixed(2) + ' (нужно ≥ 3:1)');
        await x6('лобби', () => { const s = window.BSStream._loto.cur().bs, l = []; for (let i = 0; i < 24; i++) { const a = performance.now(); s.key(i % 8 < 4 ? 'up' : 'down'); void document.body.offsetHeight; getComputedStyle(document.querySelector('.bs-lt .focus') || document.body).boxShadow; l.push(performance.now() - a); } l.sort((x, y) => x - y); return { med: +l[12].toFixed(2), max: +l[23].toFixed(2) }; });
        await page.evaluate(() => window.BSStream._loto.cur().bs.cfg({ n: 6, mode: 'normal' }));
        // ---- цветные кнопки пульта (403–406): ядро открыло бы «Закладки», «Нравится», «Позже», «Историю» поверх игры (ревью 1, L9) ----
        const colr = await page.evaluate(async () => {
            const out = [], wait = ms => new Promise(r => setTimeout(r, ms));
            for (const c of [403, 404, 405, 406]) {
                const e = new KeyboardEvent('keydown', { bubbles: true, cancelable: true });
                Object.defineProperty(e, 'keyCode', { get: () => c }); Object.defineProperty(e, 'which', { get: () => c });
                (document.activeElement || document.body).dispatchEvent(e);
                await wait(400);
                const comp = (Lampa.Activity.active() || {}).component;
                out.push(c + ':' + comp);
                if (comp !== 'bs_loto') { Lampa.Activity.backward(); await wait(900); }   // открылось чужое — назад, к лобби
            }
            return out;
        });
        rep.steps.push({ colorKeys: colr });
        if (colr.some(x => !/:bs_loto$/.test(x))) fail(name + ': цветная кнопка пульта открыла экран ядра поверх «Лото» (' + colr.join(' ') + ')');
        S = await scr();
        if (!S || S.ph !== 'lobby' || S.n !== 6) fail(name + ': после цветных кнопок лобби не то (' + JSON.stringify(S && { ph: S.ph, n: S.n }) + ')');
        await shot('1-lobby');
        // ---- партия с 6 карточками пультом: раздать, загадка, двойной ОК, ▲ рано, «Квартира», «Строка!» с криком ----
        await page.keyboard.press('Enter');                      // «Раздать карточки»
        S = await until(async () => { const s = await scr(); return s && s.ph === 'play' ? s : null; }, 3000);
        if (!S || S.pl.length !== 6) return fail(name + ': карточки не розданы (' + JSON.stringify(S && { ph: S.ph, pl: S.pl.length }) + ')');
        await page.waitForTimeout(750);
        // загадка-прозвище: 8 — «Снеговик» 3 с, потом число
        await page.evaluate(() => window.BSStream._loto.cur().bs.stack([8]));
        await page.keyboard.press('Enter');
        await page.waitForTimeout(150);
        const rd = await page.evaluate(() => ({ s: window.BSStream._loto.cur().bs.state(), keg: document.querySelector('.bs-lt__keg').textContent, nick: document.querySelector('.bs-lt__nick').textContent, m: document.querySelectorAll('.bs-lt__c--m').length }));
        if (rd.s.riddle !== 8 || rd.keg !== '?' || rd.nick !== 'Снеговик' || rd.m !== 0) fail(name + ': загадка 8 — не «?» и «Снеговик» без отметок (' + JSON.stringify({ riddle: rd.s.riddle, keg: rd.keg, nick: rd.nick, m: rd.m }) + ')');
        await page.keyboard.press('Enter');                      // двойное нажатие (быстрее 700 мс) — ничего
        await page.waitForTimeout(80);
        if ((await scr()).riddle !== 8) fail(name + ': второй ОК быстрее 700 мс открыл загадку раньше');
        await page.waitForTimeout(3200);
        const rv = await page.evaluate(() => ({ s: window.BSStream._loto.cur().bs.state(), keg: document.querySelector('.bs-lt__keg').textContent }));
        if (rv.s.riddle !== 0 || rv.keg !== '8' || rv.s.drawn !== 1) fail(name + ': через 3 с загадка не открылась числом 8 (' + JSON.stringify({ riddle: rv.s.riddle, keg: rv.keg, drawn: rv.s.drawn }) + ')');
        await page.keyboard.press('Enter'); await page.waitForTimeout(80); await page.keyboard.press('Enter'); await page.waitForTimeout(300);
        S = await scr();
        rep.steps.push({ doubleOk: S.drawn });
        if (S.drawn !== 2 && !(S.drawn === 2 || S.riddle)) fail(name + ': двойной ОК вытянул два бочонка (' + S.drawn + ')');
        await page.waitForTimeout(800);
        await page.evaluate(() => window.BSStream._loto.cur().bs.fast(0));
        if (S.riddle) await k('ok');
        await page.keyboard.press('ArrowUp'); await page.waitForTimeout(200);
        S = await scr();
        if (!/Ещё рано/.test(S.msg) || S.pl.some(p => p.s)) fail(name + ': ▲ без закрытой строки — не «Ещё рано!» или штраф (' + S.msg + ')');
        // ещё бочонков — для снимка игры
        await k('ok', 14);
        S = await scr();
        await budget('игра, 6 карточек');
        await shot('2-game6');
        // ревью 1, L7: самые длинные надписи столбца слева (приз троим, «Квартира» у троих и у шестерых — самые длинные имена) — без обрезки
        const fit = await page.evaluate(() => {
            const side = document.querySelector('.bs-lt__side'), L = window.BSStream._loto, out = [];
            if (!side || !L.kv || !L.and) return null;
            const T = [['win', 'Строка! ' + L.and(['Подруга 2', 'Бабушка', 'Дедушка']) + ' — засчитал Дед Мороз: +1'], ['win', 'Лото! ' + L.and(['Подруга 2', 'Бабушка']) + ': +3 и +1 за крик!'],
                ['kv', L.kv([{ n: 'Подруга 2', w: [47, 12] }, { n: 'Бабушка', w: [52] }, { n: 'Дедушка', w: [90] }])],
                ['kv', L.kv(['Подруга 2', 'Бабушка', 'Дедушка', 'Внучка', 'Сестра', 'Гость 2'].map((n, i) => ({ n, w: [40 + i, 81 + i] })))]];
            for (const [k, t] of T) { const e = document.createElement('div'); e.className = 'bs-lt__msg bs-lt__msg--' + k; e.textContent = t; side.appendChild(e); out.push({ t, h: e.scrollHeight, c: e.clientHeight }); side.removeChild(e); }
            return out;
        });
        rep.msgFit = fit;
        if (!fit || fit.some(x => x.h > x.c + 1)) fail(name + ': надпись слева обрезана (' + JSON.stringify(fit) + ')');
        await x6('бочонок, 6 карточек', () => { const s = window.BSStream._loto.cur().bs, l = []; for (let i = 0; i < 12; i++) { s.unguard(); const a = performance.now(); s.key('ok'); void document.body.offsetHeight; getComputedStyle(document.querySelector('.bs-lt__keg')).transform; l.push(performance.now() - a); } l.sort((x, y) => x - y); return { med: +l[6].toFixed(2), max: +l[11].toFixed(2) }; });
        // «Квартира»: у карточки без закрытых строк — строка, где не хватает двух и больше: тянем все, кроме последнего
        S = await scr();
        // — в новой партии: к 28-му бочонку с 6 карточками строка бывает уже закрыта, а числа «Квартиры» закрывали чужую строку
        // («Строка! Дедушка — засчитал Дед Мороз» посреди проверки — прогоны ревью 1); в новой партии чужих отметок нет
        await page.evaluate(() => { const s = window.BSStream._loto.cur().bs; s.key('back'); s.pick('new'); s.cfg({ n: 6, mode: 'normal' }); s.unguard(); s.key('ok'); });
        await page.waitForTimeout(800);
        S = await scr();
        rep.steps.push({ kvNewGame: { ph: S.ph, line: S.line, drawn: S.drawn } });
        let who = -1, row = -1;
        for (let i = 0; i < S.pl.length && who < 0; i++) for (let r = 0; r < 3; r++) { const miss = S.pl[i].card[r].filter(n => S.left.indexOf(n) >= 0); if (miss.length >= 2) { who = i; row = r; break; } }
        if (S.line || who < 0) fail(name + ': нет строки для «Квартиры» (' + JSON.stringify({ line: S.line, who }) + ')');
        else {
            const miss = S.pl[who].card[row].filter(n => S.left.indexOf(n) >= 0), last = miss[miss.length - 1];
            await page.evaluate(l => window.BSStream._loto.cur().bs.stack(l), miss);
            await k('ok', miss.length - 1);
            const kv = await page.evaluate(([who, row]) => { const c = document.querySelectorAll('.bs-lt__card')[who], r = c.querySelectorAll('.bs-lt__r')[row], s = window.BSStream._loto.cur().bs.state();
                return { glow: /bs-lt__r--w/.test(r.className), anim: getComputedStyle(r, '::before').animationName, cw: c.querySelector('.bs-lt__cw').textContent, msg: s.msg, pend: s.pend }; }, [who, row]);
            rep.steps.push({ kv });
            // другие могли закрыть строку раньше — тогда «Квартиры» может не быть: это не ошибка лото
            if (!kv.pend && (!kv.glow || kv.anim !== 'ltGlow' || kv.cw.indexOf('ждёт ' + last) < 0)) fail(name + ': «Квартира» — строка не светится или нет «ждёт ' + last + '» (' + JSON.stringify(kv) + ')');
            await budget('«Квартира»');
            await shot('3-kvartira');
            await k('ok');
            S = await scr();
            if (S.pend !== 'line') fail(name + ': последний бочонок строки — приз не ждёт крика (' + JSON.stringify({ pend: S.pend, line: S.line }) + ')');
            const s0 = S.pl[who].s;
            await page.keyboard.press('ArrowUp'); await page.waitForTimeout(500);
            S = await scr();
            const winCls = await page.evaluate(w => /bs-lt__card--win/.test(document.querySelectorAll('.bs-lt__card')[w].className), who);
            if (!/^Строка!/.test(S.msg) || S.pl[who].s < s0 + 2 || !winCls) fail(name + ': ▲ после закрытой строки — нет «Строка!» +1 и бонуса (' + JSON.stringify({ msg: S.msg, s: S.pl.map(p => p.s), winCls }) + ')');
            await budget('приз «Строка!»');
            await shot('4-prize');
        }
        // «Назад» — меню; «Продолжить»
        await page.keyboard.press('Backspace'); await page.waitForTimeout(400);
        S = await scr();
        const menuOk = S.menu && await page.evaluate(() => window.BSStream._loto.cur().bs.pick('go'));
        await page.waitForTimeout(300);
        if (!menuOk || (await scr()).ph !== 'play') fail(name + ': «Назад» — нет меню или «Продолжить» не вернуло в игру');
        // доиграть до «Лото!»
        for (let i = 0; i < 100 && !(await scr()).over; i++) await k('ok');
        await k('ok');                                            // ОК, пока на экране приз «Лото!», — ничего (ревью 1, L2): итоги сами через 2,6 с
        const keep = await scr();
        if (keep.ph !== 'play') fail(name + ': ОК во время надписи «Лото!» сразу открыл итоги (' + keep.ph + ')');
        S = await until(async () => { const s = await scr(); return s && s.ph === 'final' ? s : null; }, 4000);
        if (!S || !S.pl.some(p => p.loto && p.s >= 3)) fail(name + ': «Лото!» — нет итогов или победителя (' + JSON.stringify(S && { ph: S.ph, s: S.pl.map(p => p.s) }) + ')');
        if (S) {                                                  // ОК сразу на итогах (тянули бочонок в ритме) — итоги остаются
            await page.keyboard.press('Enter'); await page.waitForTimeout(120);
            const fin = await scr();
            rep.steps.push({ finalOk: fin.ph });
            if (fin.ph !== 'final' || !fin.pl.some(p => p.loto)) fail(name + ': ОК сразу на итогах начал новую партию (' + fin.ph + ')');
        }
        await page.waitForTimeout(900);
        await budget('итоги, 6 карточек');
        const pod = await page.evaluate(() => [...document.querySelectorAll('.bs-lt__pd')].filter(e => getComputedStyle(e).display !== 'none').map(e => e.querySelector('.bs-lt__pn').textContent + ':' + e.querySelector('.bs-lt__ps').textContent));
        rep.steps.push({ podium: pod });
        if (!pod.length || !pod.some(t => /конфет/.test(t))) fail(name + ': пьедестал пустой (' + pod.join() + ')');
        await shot('5-podium');
        // ---- партии: 2, 4, 6 карточек × «Короткая», «Обычная» ----
        for (const n of [2, 4, 6]) for (const mode of ['short', 'normal']) {
            const what = n + (n === 6 ? ' карточек, ' : ' карточки, ') + (mode === 'short' ? 'короткая' : 'обычная');
            await page.evaluate(() => { const s = window.BSStream._loto.cur().bs; const st = s.state(); if (st.ph === 'final') s.key('back'); else if (st.ph === 'play') { s.key('back'); s.pick('new'); } });
            await page.evaluate(([n, mode]) => { const s = window.BSStream._loto.cur().bs; s.cfg({ n, mode }); s.fast(0); s.unguard(); s.key('ok'); }, [n, mode]);
            S = await scr();
            if (S.ph !== 'play' || S.pl.length !== n || S.mode !== mode) { fail(name + ': ' + what + ' — партия не началась (' + JSON.stringify({ ph: S.ph, n: S.pl.length, mode: S.mode }) + ')'); continue; }
            const r = await page.evaluate(() => { const s = window.BSStream._loto.cur().bs; let i = 0, mid = 0; while (!s.state().over && i < 120) { s.unguard(); s.key('ok'); i++; if (i === 20) mid = document.querySelectorAll('.bs-lt *').length; } const st = s.state(); return { i, mid, over: st.over, s: st.pl.map(p => p.s), line: st.pl.filter(p => p.line).length, loto: st.pl.filter(p => p.loto).length, drawn: st.drawn }; });
            rep.steps.push({ game: what, r });
            if (!r.over) { fail(name + ': ' + what + ' — партия не кончилась за 120 ОК (' + JSON.stringify(r) + ')'); continue; }
            if (mode === 'short' && (r.loto || !r.line)) fail(name + ': ' + what + ' — не до первой «Строки» (' + JSON.stringify(r) + ')');
            if (mode === 'normal' && !r.loto) fail(name + ': ' + what + ' — не до «Лото!» (' + JSON.stringify(r) + ')');
            if (n === 2 || n === 4) { const b = await budget('игра, ' + what); if (b.nodes > 200) continue; }
            await k('ok');
            S = await until(async () => { const s = await scr(); return s && s.ph === 'final' ? s : null; }, 4000);
            if (!S) { fail(name + ': ' + what + ' — нет итогов'); continue; }
            if (n !== 6 || mode !== 'short') continue;
            // «Ещё партию» — те же имена, новые карточки
            const names0 = S.pl.map(p => p.n).join();
            await page.waitForTimeout(2300);                      // на итогах ОК — не раньше 2 с (ревью 1, L2: итоги не пропускаются ритмичным ОК)
            await page.keyboard.press('Enter'); await page.waitForTimeout(300);
            const S2 = await scr();
            if (S2.ph !== 'play' || S2.pl.map(p => p.n).join() !== names0 || S2.drawn !== 0) fail(name + ': «Ещё партию» — не те же имена или не новая партия');
        }
        if (width === 1280) await page.evaluate(() => { const s = window.BSStream._loto.cur().bs; s.key('back'); s.pick('new'); });
        // ---- ревью 1, L3: раздача и ▲ с призом — тоже при CPU ×6 (раньше мерили только лобби и бочонок); звук готовится после
        // первого кадра экрана, не в первом нажатии; L3 (выход): «Лото» снова сразу после выхода — звук не на паузе ----
        const x6n = async (what, code, soft) => {   // soft — не провал, а предупреждение (переход экрана раз в партию)
            const cdp = await ctx.newCDPSession(page);
            await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
            const tm = await page.evaluate(code);
            await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
            await cdp.detach();
            rep['x6 ' + what] = tm;
            if (!tm || !tm.n) fail(name + ': ' + what + ' — замер не вышел (' + JSON.stringify(tm) + ')');
            else if (tm.med > 16) (soft ? t => report.warnings.push(t) : fail)(name + ': ' + what + ' — ' + tm.med + ' мс при CPU ×6 (нужно ≤ 16; макс ' + tm.max + ')');
            return tm;
        };
        const toLobbyNow = () => page.evaluate(() => { const s = window.BSStream._loto.cur().bs, st = s.state(); if (st.ph === 'final') s.key('back'); else if (st.ph === 'play') { s.key('back'); s.pick('new'); } });
        await toLobbyNow();
        await x6n('раздача («Раздать карточки», 6 карточек)', () => { const s = window.BSStream._loto.cur().bs, l = [];
            for (let i = 0; i < 6; i++) { const st = s.state(); if (st.ph === 'final') s.key('back'); else if (st.ph === 'play') { s.key('back'); s.pick('new'); }
                s.cfg({ n: 6, mode: 'normal' }); s.unguard(); void document.body.offsetHeight;
                const a = performance.now(); s.key('ok'); void document.body.offsetHeight; l.push(performance.now() - a); }
            l.sort((x, y) => x - y); return { med: +l[l.length >> 1].toFixed(2), max: +l[l.length - 1].toFixed(2), n: l.length }; }, true);   // переход экрана раз в партию: первая раскладка 6 карточек (90 крупных чисел) — предупреждение, не провал (ревью 1, L3)
        await x6n('▲ «Крикнули!» с призом «Строка!», 6 карточек', () => { const s = window.BSStream._loto.cur().bs, l = [];
            for (let i = 0; i < 8; i++) { const st = s.state(); if (st.ph === 'final') s.key('back'); else if (st.ph === 'play') { s.key('back'); s.pick('new'); }
                s.cfg({ n: 6, mode: 'normal' }); s.unguard(); s.key('ok');
                const row = s.state().pl[i % 6].card[i % 3]; s.stack(row);
                for (let j = 0; j < row.length; j++) { s.unguard(); s.key('ok'); if (s.state().riddle) { s.unguard(); s.key('ok'); } }
                if (s.state().pend !== 'line') continue;
                void document.body.offsetHeight;
                const a = performance.now(); s.key('up'); void document.body.offsetHeight; l.push(performance.now() - a); }
            l.sort((x, y) => x - y); return { med: +(l[l.length >> 1] || 0).toFixed(2), max: +(l[l.length - 1] || 0).toFixed(2), n: l.length }; });
        await page.waitForTimeout(300);
        await toLobbyNow();
        await page.evaluate(() => window.BSStream._loto.cur().bs.key('back'));   // «Назад» из лобби — выход
        await page.waitForTimeout(60);                            // меньше 200 мс: ядро уберёт старый экран уже после старта нового
        await page.evaluate(() => window.BSStream._loto.open());
        const reo = !!(await until(async () => { const s = await scr(); return s && s.ph === 'lobby'; }, 8000));
        await page.waitForTimeout(700);                           // первый кадр и звук (LT_AC_MS)
        // ревью 2, N1: и класс bs-lt-on нового экрана на месте — старый, убранный ядром через 200 мс, его не снял: меню «Стрима»
        // (.bs-tn) под игрой спрятано
        const snd = await page.evaluate(() => { const z = window.BSStream._state && window.BSStream._state.qz, c = window.BSStream._loto.cur(), tn = document.querySelector('.bs-tn'); if (c) c.bs.chimes(() => false);
            return { paused: z ? z.paused : null, mine: !!z && !!c && z.screen === c, on: document.body.classList.contains('bs-lt-on'), tn: tn ? getComputedStyle(tn).visibility : '' }; });
        rep.steps.push({ reopen: snd });
        if (!reo || snd.paused !== false || !snd.mine) fail(name + ': «Лото» снова сразу после выхода — звук на паузе или экран не свой (' + JSON.stringify({ reo, snd }) + ')');
        if (reo && (!snd.on || (snd.tn && snd.tn !== 'hidden'))) fail(name + ': «Лото» снова сразу после выхода — старый экран снял класс bs-lt-on нового: меню «Стрима» видно под игрой (' + JSON.stringify(snd) + ')');
        await x6n('первое ←/→ в лобби после открытия (звук готов заранее)', () => { const s = window.BSStream._loto.cur().bs; for (let i = 0; i < 10; i++) s.key('up');
            void document.body.offsetHeight; const a = performance.now(); s.key(s.state().n > 2 ? 'left' : 'right'); void document.body.offsetHeight; const d = +(performance.now() - a).toFixed(2); return { med: d, max: d, n: 1 }; });
        // «Назад» из лобби — выход, экран убран
        await page.evaluate(() => { const s = window.BSStream._loto.cur().bs, st = s.state(); if (st.ph === 'final') s.key('back'); else if (st.ph === 'play') { s.key('back'); s.pick('new'); } });
        await page.keyboard.press('Backspace'); await page.waitForTimeout(800);
        const gone = await page.evaluate(() => !document.querySelector('.bs-lt') && !window.BSStream._loto.cur() && document.body.className.indexOf('bs-lt-on') < 0);
        if (!gone) fail(name + ': «Назад» из лобби — экран «Лото» не убран');
    } finally {
        await ctx.close().catch(() => {});
    }
}
/* «Лото» по устройствам (ревью 1, L1): играть можно только пультом или клавиатурой. Телефон (касание, 390×844) — «Лото» нет: ни
 * вида в капсуле «Нового года», ни раздела; ядро открывает его первым экраном — на главную. Компьютер (мышь, 1920) — есть,
 * подсказки клавиатуры (Enter, ↑, Esc — не «ОК», «▲», «Назад», «пульт»). userAgent и касание — свои у контекста (BS_UA=tv их
 * не меняет). В --loto-only без --loto-w. */
async function lotoDevices() {
    const D = [
        { id: 'phone', name: '«Лото», телефон 390×844', want: false, o: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
            userAgent: 'Mozilla/5.0 (Linux; Android 14; SM-S921B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36' } },
        { id: 'pc', name: '«Лото», компьютер 1920×1080', want: true, o: { viewport: { width: 1920, height: 1080 },
            userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36' } }
    ];
    for (const d of D) {
        const rep = report['loto_dev_' + d.id] = {}, name = d.name;
        const ctx = await browser.newContext(Object.assign({ locale: 'ru-RU' }, d.o)), page = await ctx.newPage();
        page.on('pageerror', e => { const st = String(e.stack || e.message); if (OURS.test(st)) report.ourErrors.push(st.split('\n').slice(0, 3).join(' | ')); });
        page.on('console', m => { if (m.type() === 'error' && OURS.test((m.location() || {}).url || '')) report.ourErrors.push(m.text().slice(0, 300)); });
        try {
            await page.addInitScript(() => { try {
                if (sessionStorage.getItem('bs_loto_dev')) return;
                sessionStorage.setItem('bs_loto_dev', '1');
                const ls = { bs_gh_update: 'false', bs_look_asked: '1', bs_home_style: 'stream', bs_svc_mig1: '1', bs_svc_mig2: '1', bs_svc_tab: 'ny', bs_svc_mine: JSON.stringify(['netflix', 'ny', 'sec_loto']) };
                for (const k in ls) localStorage.setItem(k, ls[k]);
            } catch (e) {} });
            await page.goto(base + 'index.html');
            const up = await page.waitForFunction(() => !!window.Lampa && !!window.BSStream && !!window.BSStream._loto && !!window.appready, null, { timeout: 90000 }).then(() => true, () => false);
            if (!up) { fail(name + ': Lampa не загрузилась за 90 с'); continue; }
            const home = await page.waitForFunction(() => { const a = document.querySelector('.activity--active'); return !!a && !!a.querySelector('.bs-tab[data-tab="sub:clip"]'); }, null, { timeout: 60000 }).then(() => true, () => false);
            const st = await page.evaluate(() => ({ on: window.BSStream._loto.on(), tab: !!document.querySelector('.activity--active .bs-tab[data-tab="sub:loto"]'),
                sec: window.BSStream._svc.secList().map(c => c.id).indexOf('sec_loto') >= 0, tv: !!(window.BSDevice && BSDevice.tv()) }));
            rep.home = home; rep.st = st;
            if (!home) fail(name + ': главная «Новый год» с капсулой видов не появилась за 60 с');
            if (st.on !== d.want || (home && st.tab !== d.want) || st.sec !== d.want) fail(name + ': «Лото» ' + (d.want ? 'нет, а должно быть' : 'есть, а играть нечем') + ' (' + JSON.stringify(st) + ')');
            // ядро открывает «Лото» первым экраном (последнее место, ссылка ?component=bs_loto)
            await page.evaluate(() => Lampa.Activity.push({ url: '', title: 'Лото', component: 'bs_loto', page: 1 }));
            await page.waitForTimeout(1500);
            const r = await page.evaluate(() => { const q = c => (document.querySelector('.activity--active .bs-lt ' + c) || {}).textContent || '';
                return { lt: !!document.querySelector('.activity--active .bs-lt'), comp: (Lampa.Activity.active() || {}).component, hint: q('.bs-lt__hint'), sub: q('.bs-lt__sub'), rules: q('.bs-lt__rules') }; });
            rep.open = r;
            if (!d.want && (r.lt || r.comp === 'bs_loto')) fail(name + ': первым экраном открылось «Лото» — должно уйти на главную (' + JSON.stringify(r) + ')');
            if (d.want) {
                const all = [r.hint, r.sub, r.rules].join(' | ');
                const ok = r.lt && /Enter — раздать карточки/.test(r.hint) && /Esc — выйти/.test(r.hint) && /клавиатур/.test(r.sub) && /Enter — тянуть бочонок/.test(r.rules) &&
                    !/(^|[^А-Яа-яЁё])ОК(?![А-Яа-яЁё])|▲|Назад|пульт|елевизор/.test(all);
                if (!ok) fail(name + ': подсказки не клавиатуры (' + JSON.stringify(r) + ')');
            }
        } finally {
            await ctx.close().catch(() => {});
        }
    }
}
const LOTO_W = (() => { const i = process.argv.indexOf('--loto-w'); return i > 0 ? +process.argv[i + 1] || 0 : 0; })();   // --loto-only --loto-w 1280: одна ширина
if (process.argv.includes('--loto-only')) {
    for (const w of [1920, 1280]) { if (LOTO_W && w !== LOTO_W) continue; try { await lotoSmoke(w); } catch (e) { fail('«Лото» ' + w + ': проверка упала: ' + e.message); } }
    if (!LOTO_W) { try { await lotoDevices(); } catch (e) { fail('«Лото» по устройствам: проверка упала: ' + e.message); } }
    if (report.ourErrors.length) fail('ошибки из наших файлов: ' + report.ourErrors.length + ' — ' + report.ourErrors.slice(0, 3).join(' || '));
    await browser.close(); server.close(); report.ok = !report.problems.length; console.log(JSON.stringify(report, null, 1)); process.exit(report.ok ? 0 : 1);
}
// «Горячий мандарин» на 1920 и 1280 со звуком и голосом, на 1280 — без звука и голоса (--quiz-w — одна ширина)
const QUIZ_MAND = [[1920, false], [1280, false], [1280, true]];
async function quizMandAll() { for (const [w, mute] of QUIZ_MAND) { if (QUIZ_W && w !== QUIZ_W) continue; try { await quizMandSmoke(w, mute); } catch (e) { fail('«Горячий мандарин» ' + w + (mute ? ' без звука' : '') + ': проверка упала: ' + e.message); } } }
if (process.argv.includes('--quiz-mand')) {
    await quizMandAll();
    if (report.ourErrors.length) fail('ошибки из наших файлов: ' + report.ourErrors.length + ' — ' + report.ourErrors.slice(0, 3).join(' || '));
    await browser.close(); server.close(); report.ok = !report.problems.length; console.log(JSON.stringify(report, null, 1)); process.exit(report.ok ? 0 : 1);
}
if (process.argv.includes('--quiz-only')) {
    if (!process.argv.includes('--layout') && QUIZ_NET === null) for (const w of [1920, 1280, 3840]) { if (QUIZ_W && w !== QUIZ_W) continue; try { await quizSmoke(w); } catch (e) { fail('«Викторина» ' + w + ': проверка упала: ' + e.message); } }   // --layout: только раскладка
    if (!process.argv.includes('--layout') && QUIZ_NET === null) await quizMandAll();
    if (!process.argv.includes('--layout') && !QUIZ_W) for (const [v, w] of [['nosvc', 1920], ['nobstg', 1280], ['kill', 1920]]) { if (QUIZ_NET && QUIZ_NET !== v) continue; try { await quizNetSmoke(v, w); } catch (e) { fail('«Викторина» через интернет (' + v + '): проверка упала: ' + e.message); } }
    if (QUIZ_NET === null && !QUIZ_W) for (const [w, h] of [[1920, 1080], [1280, 720], [2560, 1080], [1024, 768]]) { try { await quizLayout(w, h); } catch (e) { fail('«Викторина» раскладка ' + w + '×' + h + ': проверка упала: ' + e.message); } }
    if (report.ourErrors.length) fail('ошибки из наших файлов: ' + report.ourErrors.length + ' — ' + report.ourErrors.slice(0, 3).join(' || '));
    await browser.close(); server.close(); report.ok = !report.problems.length; console.log(JSON.stringify(report, null, 1)); process.exit(report.ok ? 0 : 1);
}

/* «Караоке»: поиск и песни с YouTube (владелец 2026-12-30: «искал «Любэ» — ни одна песня не вышла, «О море, море» тоже не ищет»).
 * Каталог — свой, размером с настоящий (3600 песен), из localStorage; YouTube подменён целиком: страница youtube.com/tv,
 * youtubei/v1/search, картинки i.ytimg.com и мост ядра youtube.html — в настоящий YouTube ни одного запроса. Сверяем: не ТВ
 * Samsung — «С YouTube» нет и запросов нет (правило 17); на «ТВ Samsung» (BSDevice.samsungApp) «любэ» — «С YouTube» после
 * паузы набора, ровно один запрос «любэ караоке», эфиры и сборники отброшены, текст не мельче 28/19 px; в очередь — как
 * песни каталога; песню, которую нельзя показать (мост: error 150), пропускаем — играет следующая, последняя — плеер закрыт;
 * в каталоге ≥ 5 песен — запроса нет; поиск закрыли до паузы — запроса нет; поиск по каталогу ≤ 16 мс при CPU ×6 (медиана);
 * «Назад» закрывает экран чисто; ни одной ошибки наших файлов. Ревью 2026-12-31: на ТВ буквы набирают стрелками (буква за 1,2 с) —
 * запрос один, после паузы пульта; шапка сходится со списком («ничего не нашли» над «С YouTube» — нет); ответ YouTube задержался,
 * а запрос сменили или нажали «Назад» — старые песни не появляются; bs_yt = 'false' — ни одного запроса.
 *   node tests/browser-smoke.mjs --kar-only */
async function karSmoke(width) {
    const height = width === 1920 ? 1080 : 720, name = '«Караоке» ' + width + '×' + height, minPx = width === 1920 ? 28 : 19;
    const rep = report['kar_' + width] = { steps: [] }, cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' };
    const kid = n => ('k' + String(n).padStart(10, '0')).slice(0, 11);
    const words = ['Туман', 'Рассвет', 'Дорога', 'Ветер', 'Город', 'Звезда', 'Rain', 'Night', 'Summer', 'Yo\'llar', 'Bahor', 'Sevgi'];
    const s = [], c = { ny: [], kids: [], pop: [], ru: [], world: [], uz: [] };
    for (let i = 0; i < 3600; i++) { s.push([kid(i), words[i % words.length] + ' ' + (i + 1), 'Исполнитель ' + (i % 90), 150 + i % 200]); c[['ru', 'world', 'uz', 'kids'][i % 4]].push(i); if (i < 100) c.pop.push(i); if (i < 12) c.ny.push(i); }
    [['Море', 'Кукутики'], ['За четыре моря', 'Блестящие'], ['Ой мороз', 'Хабиб']].concat([1, 2, 3, 4, 5, 6, 7, 8].map(n => ['Песня Алсу ' + n, 'Алсу']))
        .forEach((x, i) => { s.push(['real' + String(i).padStart(7, '0'), x[0], x[1], 200]); c.ru.push(s.length - 1); });
    const CAT = { b: 'smoke', s, c };
    const BAD = ['badvideo001', 'badvideo002'];
    const lock = (id, title, ch, len, live) => ({ lockupViewModel: { contentId: id, contentType: 'LOCKUP_CONTENT_TYPE_VIDEO',
        contentImage: { thumbnailViewModel: { image: { sources: [{ url: 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg', width: 480 }] },
            overlays: [{ thumbnailOverlayBadgeViewModel: { thumbnailBadges: [{ thumbnailBadgeViewModel: live ? { text: 'LIVE', badgeStyle: 'THUMBNAIL_OVERLAY_BADGE_STYLE_LIVE' } : { text: len, badgeStyle: 'THUMBNAIL_OVERLAY_BADGE_STYLE_DEFAULT' } }] } }] } },
        metadata: { lockupMetadataViewModel: { title: { content: title }, metadata: { contentMetadataViewModel: { metadataRows: [{ metadataParts: [{ text: { content: ch } }] }, { metadataParts: [{ text: { content: '1 млн просмотров' } }] }] } } } } } });
    const answer = q => /любэ/i.test(q) ? [lock('goodvideo01', 'Любэ — Конь (караоке)', 'Караоке Тест', '4:05'), lock('badvideo001', 'Любэ — Комбат (караоке)', 'Караоке Тест', '5:00'),
        lock('livevideo01', 'Любэ — эфир', 'Канал', '', true), lock('longvideo01', 'Любэ — все песни (сборник)', 'Канал', '1:05:00'), lock('goodvideo02', 'Любэ — Позови меня тихо по имени', 'Минусовки', '4:30'),
        lock('badvideo002', 'Любэ — Атас (караоке)', 'Караоке Тест', '3:30')] : /море/i.test(q) ? [lock('antonovmore', 'Юрий Антонов — Море (караоке)', 'Караоке Ру', '3:50')] :
        /медлен/i.test(q) ? [lock(q === 'медленно караоке' ? 'slowvideo01' : q === 'медленная караоке' ? 'slowvideo02' : 'slowvideo03', 'Медленная песня — ' + q, 'Караоке Тест', '3:10')] : /дискотека/i.test(q) ? [lock('discovideo1', 'Дискотека Авария — Новогодняя', 'Караоке Тест', '3:40')] : [];
    const yt = { tv: 0, search: [], other: [], bridge: [] };
    const SLOW = 3500;                                                 // «медлен…»: YouTube отвечает дольше паузы пульта (1,8 с) и нового запроса
    const bctx = await browser.newContext({ viewport: { width, height }, locale: 'ru-RU' });
    const page = await bctx.newPage();
    page.on('pageerror', e => { const st = String(e.stack || e.message); if (OURS.test(st)) report.ourErrors.push(st.split('\n').slice(0, 3).join(' | ')); });
    try {
        await page.addInitScript(([cat]) => { try {
            const ls = { bs_gh_update: 'false', bs_look_asked: '1', bs_home_style: 'stream', bs_kar_q: '[]', bs_kar_recent: '[]', bs_kar_fav: '[]', bs_kar_qs: '[]', bs_stream_kb: 'ru' };
            for (const k in ls) localStorage.setItem(k, ls[k]);
            localStorage.setItem('bs_kar_data', JSON.stringify({ t: Date.now(), d: cat }));
            ['bs_kar_yt', 'bs_yt_ctx', 'bs_yt'].forEach(k => localStorage.removeItem(k));
        } catch (e) {} }, [CAT]);
        // шаг 0: ответ karaoke.json держим, пока проверка его не отпустит (hold → release), а не «через 1,5 с» против своих же пауз
        let catHold = null;
        const hold = () => { let rel = null; const p = new Promise(r => { rel = r; }); catHold = { p, n: 0, release() { catHold = null; rel(); } }; return catHold; };
        await bctx.route(/\/karaoke\.json(\?|$)/, r => {
            const h = catHold, go = () => r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(CAT) }).catch(() => {});
            if (h) { h.n++; return h.p.then(go); }
            return go();
        });
        // весь YouTube — подменён; неизвестный адрес — 404 и в отчёт (в настоящий YouTube не ходим)
        await bctx.route(/^https?:\/\/([\w-]+\.)*(youtube\.com|ytimg\.com|googlevideo\.com|youtube-nocookie\.com)\//, r => {
            const u = r.request().url(), m = r.request().method();
            if (m === 'OPTIONS') return r.fulfill({ status: 204, headers: cors, body: '' });
            if (/^https:\/\/(i\.ytimg\.com|img\.youtube\.com)\//.test(u)) return r.fulfill({ status: 200, contentType: 'image/png', headers: cors, body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64') });
            if (/^https:\/\/www\.youtube\.com\/tv(\?|$)/.test(u)) { yt.tv++; return r.fulfill({ status: 200, contentType: 'text/html', headers: cors, body: '<html><script>var ytcfg={"INNERTUBE_CONTEXT":{"client":{"clientName":"TVHTML5","clientVersion":"7.20261230.00.00","hl":"ru"}},"INNERTUBE_CONTEXT_CLIENT_NAME":7};</script></html>' }); }
            if (/^https:\/\/www\.youtube\.com\/youtubei\/v1\/search/.test(u) && m === 'POST') {
                let q = ''; try { q = JSON.parse(r.request().postData() || '{}').query || ''; } catch (e) {}
                yt.search.push({ q, at: Date.now() });
                const body = JSON.stringify({ contents: { sectionListRenderer: { contents: [{ itemSectionRenderer: { contents: answer(q) } }] } } });
                // «медлен…» — YouTube отвечает через SLOW: за это время меняют запрос (новый уходит раньше ответа на старый) или нажимают «Назад»
                if (/медлен/i.test(q)) return new Promise(res => setTimeout(res, SLOW)).then(() => r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body })).catch(() => {});
                return r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body });
            }
            yt.other.push(m + ' ' + u.slice(0, 120));
            return r.fulfill({ status: 404, headers: cors, body: '' });
        });
        // мост ядра youtube.html (тот же договор postMessage, что у настоящего): хорошее видео — ready и «играет», плохое — error 150
        await bctx.route(/\/youtube\.html\?/, r => {
            const u = new URL(r.request().url());
            yt.bridge.push({ id: u.searchParams.get('videoId'), b: u.searchParams.get('bridgeId'), at: Date.now() });
            r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><html><body><script>' +
                'var q={};location.search.slice(1).split("&").forEach(function(p){var a=p.split("=");q[a[0]]=decodeURIComponent(a[1]||"")});' +
                'var bid=q.bridgeId||"",vid=q.videoId||"",bad=' + JSON.stringify(BAD) + '.indexOf(vid)>=0,t=0;' +
                'function send(type,data){parent.postMessage({bridgeId:bid,type:type,data:data||{}},"*")}' +
                'setTimeout(function(){if(q.autoplay==="0")return;if(bad)return send("error",{error:150});send("ready");send("stateChange",{state:1});' +
                'setInterval(function(){t+=0.25;send("time",{currentTime:t,duration:240,playerState:1,playbackQuality:"hd720"})},250)},400);' +
                'send("bridgeReady");</script></body></html>' });
        });
        await page.goto(base + 'index.html');
        const up = await page.waitForFunction(() => !!window.Lampa && !!Lampa.Activity && !!window.BSStream && !!BSStream._svc && !!BSStream._svc.kar && !!window.BSDevice && !!window.appready, null, { timeout: 90000 }).then(() => true, () => false);
        if (!up) return fail(name + ': Lampa не загрузилась за 90 с');
        await page.waitForTimeout(1500);
        await page.evaluate(() => { window.__kn = []; const N = Lampa.Noty.show; Lampa.Noty.show = function (x) { window.__kn.push(String(x)); return N.apply(this, arguments); }; });
        const st = () => page.evaluate(() => { const a = Lampa.Activity.active(), cmp = a && a.activity && a.activity.component; return cmp && cmp.bs && a.component === 'bs_karaoke' ? cmp.bs.state() : null; });
        const open = async () => {
            await page.evaluate(() => Lampa.Activity.push({ url: '', title: 'Караоке', component: 'bs_karaoke', page: 1 }));
            await page.waitForSelector('.activity--active .bs-kar__row:not(.hide)', { timeout: 20000 });
            await page.waitForTimeout(600);
        };
        const search = async () => {   // нажатие на поле поиска (касание: tap → ОК), как пальцем; Playwright click ждал конца анимации экрана
            await page.evaluate(() => { const e = document.querySelector('.activity--active .bs-kar__search'); if (e) e.click(); });
            await page.waitForTimeout(400); const x = await st(); if (!x || !x.srch) fail(name + ': поиск не открылся (' + JSON.stringify(x) + ')');
        };
        const type = async (txt, gap) => {
            for (const ch of txt) {
                const okk = await page.evaluate(ch => { const k = [...document.querySelectorAll('.activity--active .bs-kar .bs-ss__key')].find(e => e.textContent === ch); if (k) k.click(); return !!k; }, ch === ' ' ? 'Пробел' : ch);
                if (!okk) fail(name + ': нет клавиши «' + ch + '»');
                await page.waitForTimeout(gap || 150);
            }
        };
        const clear = () => page.evaluate(() => { const k = document.querySelector('.activity--active .bs-kar .bs-ss__key[data-act="clear"]'); if (k) k.click(); });
        const rows = () => page.evaluate(() => [...document.querySelectorAll('.activity--active .bs-kar__row:not(.hide)')].map(r => ({ h: /bs-kar__row--h/.test(r.className),
            s: r.querySelector('.bs-kar__s').textContent, a: r.querySelector('.bs-kar__a').textContent, d: r.querySelector('.bs-kar__d').textContent, n: r.querySelector('.bs-kar__n').textContent,
            fs: Math.min(...['.bs-kar__s', '.bs-kar__a'].map(q => parseFloat(getComputedStyle(r.querySelector(q)).fontSize))), f: /(^| )focus( |$)/.test(r.className) })));
        const K = () => page.evaluate(() => { const k = BSStream._svc.kar.st(); return { now: k.now, playing: !!k.playing, screen: !!k.screen, q: JSON.parse(localStorage.getItem('bs_kar_q') || '[]'), rec: JSON.parse(localStorage.getItem('bs_kar_recent') || '[]'),
            yt: JSON.parse(localStorage.getItem('bs_kar_yt') || '[]').map(x => x[0]), opened: !!(Lampa.Player.opened && Lampa.Player.opened()), comp: Lampa.Activity.active().component }; });
        const key = async (k, n) => { for (let i = 0; i < (n || 1); i++) { await page.keyboard.press(k); await page.waitForTimeout(120); } await page.waitForTimeout(200); };
        const head = () => page.evaluate(() => (document.querySelector('.activity--active .bs-kar__hh') || {}).textContent || '');
        // поиск по каталогу прошёл (в шапке — запрос): от этой точки и меряем, а не через N мс после буквы
        const waitFind = async q => { for (let i = 0; i < 60; i++) { if (await page.evaluate(() => (document.querySelector('.activity--active .bs-kar__ht') || {}).textContent || '') === '«' + q + '»') return true; await page.waitForTimeout(50); } return false; };

        // 0. каталог в памяти ТВ и свежий (ревью каталога 2026-12-31 и повторное): на экране сразу каталог из памяти, свежий приходит в фоне
        //    и встаёт на открытый экран — раздел и песня в фокусе те же, хоть номер у неё другой; пульт в списке — под ним не меняем,
        //    свежий (и очередь по нему) — при следующей смене раздела; тот же каталог — экран не пересобираем; «Назад» из поиска и от
        //    исполнителя после смены каталога — на ту же песню или на последнюю живую строку (не за концом списка)
        const until = async (f, ms) => { const t0 = Date.now(); for (;;) { const v = await f(); if (v || Date.now() - t0 > (ms || 6000)) return v; await page.waitForTimeout(60); } };
        const mkOld = (b, ks) => ({ b, s: ks.map((k, i) => [kid(k), 'Старая песня ' + (i + 1), 'Старый ' + (k % 3), 200]), c: { ny: ks.map((k, i) => i), pop: ks.map((k, i) => i), ru: ks.map((k, i) => i) } });
        const setCache = (cat, mark) => page.evaluate(([c, m]) => { localStorage.setItem('bs_kar_data', JSON.stringify({ t: Date.now(), d: c })); if (m) localStorage.setItem('bs_kar_v', '2'); else localStorage.removeItem('bs_kar_v'); BSStream._svc.kar.st().d = null; }, [cat, !!mark]);
        const saved = () => page.evaluate(() => { let b = null; try { b = JSON.parse(localStorage.getItem('bs_kar_data')).d.b; } catch (e) { b = null; } return { v: localStorage.getItem('bs_kar_v'), b }; });
        const fetched = async (w) => { const ok = await until(async () => (await saved()).v === '2'); if (!ok) fail(name + ': ' + w + ' — свежий каталог не пришёл (нет метки bs_kar_v за 6 с)'); return !!ok; };   // метка — в том же шаге, что и смена каталога на экране
        const qTitles = () => page.evaluate(() => [...document.querySelectorAll('.activity--active .bs-kar__qi:not(.hide):not(.bs-kar__qi--now) .bs-kar__qs')].map(e => e.textContent));
        const close0 = async () => { await page.evaluate(() => Lampa.Activity.backward()); await page.waitForTimeout(700); };
        const NY = CAT.c.ny.length;
        // 0а. свежий встаёт на открытый экран
        let h0 = hold();
        await setCache(mkOld('old', [0, 1, 2])); await open();
        const s0a = await st(), n0a = h0.n;
        h0.release();
        const s0b = await until(async () => { const x = await st(); return x && x.n === NY ? x : null; });
        const m0 = await saved();
        rep.steps.push({ swap: { held: n0a, before: s0a && [s0a.cat, s0a.n], after: s0b && [s0b.cat, s0b.n, s0b.sw], saved: m0 } });
        if (!s0a || s0a.n !== 3 || n0a < 1) fail(name + ': каталог из памяти ТВ не показан сразу, пока свежий в пути (' + JSON.stringify({ s0a, held: n0a }) + ')');
        if (!s0a || !s0b || s0b.cat !== s0a.cat || s0b.sw !== 1) fail(name + ': свежий каталог не встал на открытый экран (было ' + JSON.stringify(s0a && [s0a.cat, s0a.n]) + ', стало ' + JSON.stringify(await st()) + ')');
        if (m0.v !== '2' || m0.b !== 'smoke') fail(name + ': свежий каталог не сохранён или нет метки bs_kar_v (' + JSON.stringify(m0) + ')');
        await close0();
        // 0б. пришёл тот же каталог (та же сборка и число песен) — экран не пересобираем, фокус на месте
        h0 = hold();
        await setCache(CAT); await open();
        await key('ArrowRight'); await key('ArrowDown', 2); await key('ArrowLeft');
        const s0c = await st();
        h0.release(); await fetched('0б'); await page.waitForTimeout(150);
        const s0d = await st();
        rep.steps.push({ same: { before: s0c && [s0c.n, s0c.at, s0c.sw], after: s0d && [s0d.n, s0d.at, s0d.sw] } });
        if (!s0c || !s0d || s0c.at !== 2 || s0d.sw !== 0 || s0d.at !== 2 || s0d.n !== s0c.n) fail(name + ': пришёл тот же каталог — экран всё равно пересобран или фокус сдвинулся (' + JSON.stringify({ s0c, s0d }) + ')');
        await close0();
        // 0в. песня в фокусе — та же, хоть в свежем каталоге у неё другой номер (была 2-й, стала 4-й)
        h0 = hold();
        await setCache(mkOld('old2', [5, 3, 7])); await open();
        await key('ArrowRight'); await key('ArrowDown'); await key('ArrowLeft');
        const s0e = await st();
        h0.release();
        const s0f = await until(async () => { const x = await st(); return x && x.sw === 1 ? x : null; });
        rep.steps.push({ keep: { before: s0e && [s0e.area, s0e.at, s0e.key], after: s0f && [s0f.area, s0f.at, s0f.key, s0f.n] } });
        if (!s0e || s0e.area !== 'cats' || s0e.key !== 's' + kid(3)) fail(name + ': не встали на 2-ю песню раздела (' + JSON.stringify(s0e) + ')');
        else if (!s0f || s0f.at !== 3 || s0f.key !== 's' + kid(3) || s0f.n !== NY) fail(name + ': свежий каталог — фокус ушёл с песни (' + JSON.stringify(s0f || (await st())) + ')');
        await close0();
        // 0г. пульт в списке — список под ним не меняем, а очередь — уже по свежему (повторное ревью new-1): песня, которой нет в прежнем
        //     каталоге (в очереди с прошлого раза и от гостя только что), видна, её меню открывается, «▶ Петь сейчас» включает её; свежий
        //     список — при следующей смене раздела (повторное ревью logic-4)
        await page.evaluate(id => { localStorage.setItem('bs_kar_q', JSON.stringify([id])); localStorage.setItem('bs_kar_who', '{}'); }, kid(20));
        h0 = hold();
        await setCache(mkOld('old', [0, 1, 2])); await open();
        await key('ArrowRight');
        const s0g = await st(), q0a = await qTitles();
        h0.release(); await fetched('0г'); await page.waitForTimeout(150);
        const s0h = await st(), q0b = await qTitles();
        const gm = await page.evaluate(id => { const k = BSStream._svc.kar, ok = k.guestMsg(JSON.stringify({ k: 'kar1', id, n: 'Гость' })), S = k.st().screen; if (S) S.paintQueue(); return ok; }, kid(21));
        const q0c = await qTitles();
        await key('ArrowRight');                                      // к очереди, на первую песню
        const s0q = await st();
        // ОК — меню песни очереди; «▶ Петь сейчас» — плеер получает её (play перехвачен и бросает: плеер не включаем, очередь не трогаем)
        const pm = await page.evaluate(() => new Promise(res => {
            const S = Lampa.Select.show, P = Lampa.Player.play, out = { title: '', play: '' };
            const done = () => { Lampa.Select.show = S; Lampa.Player.play = P; res(out); };
            Lampa.Select.show = function (o) { out.title = o.title; const it = (o.items || []).filter(x => x.v === 'now')[0]; if (it) o.onSelect(it); };
            Lampa.Player.play = function (o) { out.play = o && o.bs_kar; setTimeout(done, 0); throw new Error('smoke: плеер не включаем'); };
            Lampa.Activity.active().activity.component.bs.enter();
            setTimeout(done, 1500);
        }));
        await page.waitForTimeout(200);
        await key('ArrowLeft'); await key('ArrowLeft'); await key('ArrowDown'); await page.waitForTimeout(400); await key('ArrowUp');
        const s0i = await until(async () => { const x = await st(); return x && s0g && x.cat === s0g.cat && x.n === NY ? x : null; }, 3000);
        rep.steps.push({ swapLater: { inList: s0g && [s0g.area, s0g.cat, s0g.n], after: s0h && [s0h.area, s0h.n, s0h.sw], next: s0i && [s0i.cat, s0i.n, s0i.sw], queue: [q0a, q0b, q0c], guest: gm, q: s0q && s0q.area, menu: pm } });
        if (!s0g || s0g.area !== 'rows' || !s0h || s0h.n !== 3 || s0h.sw !== 0) fail(name + ': свежий каталог сменил список под пультом (' + JSON.stringify({ s0g, s0h }) + ')');
        if (q0a.length || q0b.join() !== 'Summer 21') fail(name + ': пока свежий каталог ждёт ухода пульта из списка, очередь не по нему (до: ' + JSON.stringify(q0a) + ', после: ' + JSON.stringify(q0b) + ')');
        if (gm !== true || q0c.join('|') !== "Summer 21|Yo'llar 22") fail(name + ': песня гостя из свежего каталога — не в очереди или не видна (' + JSON.stringify({ gm, q0c }) + ')');
        if (!s0q || s0q.area !== 'q' || pm.title !== 'Summer 21 — Исполнитель 20' || pm.play !== kid(20)) fail(name + ': песня из свежего каталога в очереди — меню не открылось или не играет (' + JSON.stringify({ area: s0q && s0q.area, pm }) + ')');
        if (!s0i) fail(name + ': после смены раздела свежий каталог не встал (' + JSON.stringify(await st()) + ')');
        await page.evaluate(() => { localStorage.setItem('bs_kar_q', '[]'); localStorage.setItem('bs_kar_who', '{}'); });
        await close0();
        // 0д. «Назад» из поиска после смены каталога (повторное ревью logic-1): фокус — на той же песне (в свежем у неё другой номер), а не на
        //     16-й строке списка из 12, где ОК ничего не делал, а «вверх» застревал
        h0 = hold();
        await setCache(mkOld('old3', Array.from({ length: 20 }, (_, i) => i === 15 ? 4 : 100 + i))); await open();
        await key('ArrowRight'); await key('ArrowDown', 15);
        const s0j = await st();
        await search();
        h0.release(); await fetched('0д'); await page.waitForTimeout(150);
        await key('Escape');
        const s0k = await st();
        await key('ArrowDown'); await key('ArrowUp');
        const s0l = await st();
        rep.steps.push({ backSearch: { before: s0j && [s0j.at, s0j.key], after: s0k && [s0k.srch, s0k.cat, s0k.n, s0k.at, s0k.key], move: s0l && [s0l.area, s0l.at] } });
        if (!s0j || s0j.at !== 15 || s0j.key !== 's' + kid(4)) fail(name + ': не встали на 16-ю песню раздела (' + JSON.stringify(s0j) + ')');
        else if (!s0k || s0k.srch || s0k.n !== NY || s0k.at !== 4 || s0k.key !== 's' + kid(4)) fail(name + ': «Назад» из поиска после смены каталога — фокус не на той же песне (' + JSON.stringify(s0k) + ')');
        else if (!s0l || s0l.area !== 'rows' || s0l.at !== 3) fail(name + ': после «Назад» из поиска «вниз» и «вверх» не двигают фокус (' + JSON.stringify(s0l) + ')');
        await close0();
        // 0е. «Назад» от исполнителя после смены каталога: прежнего места (16-я строка) в свежем разделе нет — фокус на последней живой строке
        h0 = hold();
        await setCache(mkOld('old4', Array.from({ length: 20 }, (_, i) => 100 + i))); await open();
        await key('ArrowRight'); await key('ArrowDown', 15);
        await page.evaluate(() => { const S = Lampa.Select.show; Lampa.Select.show = function (o) { Lampa.Select.show = S; const it = (o.items || []).filter(x => x.v === 'art')[0]; if (it) o.onSelect(it); else S.call(this, o); }; Lampa.Activity.active().activity.component.bs.long(); });
        await page.waitForTimeout(300);
        const s0m = await st();
        h0.release(); await fetched('0е'); await page.waitForTimeout(150);
        const s0n = await st();
        await key('Escape');
        const s0o = await st();
        await key('ArrowUp');
        const s0p = await st();
        rep.steps.push({ backArtist: { artist: s0m && [s0m.artist, s0m.n], held: s0n && [s0n.artist, s0n.sw], back: s0o && [s0o.artist, s0o.cat, s0o.n, s0o.at, s0o.area], up: s0p && s0p.at } });
        if (!s0m || s0m.artist !== 'Старый 1') fail(name + ': песни исполнителя не открылись (' + JSON.stringify(s0m) + ')');
        else if (!s0n || s0n.artist !== 'Старый 1' || s0n.sw !== 0) fail(name + ': свежий каталог сменил песни исполнителя под пультом (' + JSON.stringify(s0n) + ')');
        else if (!s0o || s0o.artist || s0o.n !== NY || s0o.at !== NY - 1 || s0o.area !== 'rows') fail(name + ': «Назад» от исполнителя после смены каталога — фокус не на последней строке свежего списка (' + JSON.stringify(s0o) + ')');
        else if (!s0p || s0p.at !== NY - 2) fail(name + ': после «Назад» от исполнителя «вверх» не двигает фокус (' + JSON.stringify(s0p) + ')');
        await close0();
        await setCache(CAT, true);                                    // дальше — обычный каталог с меткой, что бы ни случилось выше (повторное ревью tests-4)

        // 1. не ТВ Samsung (браузер): «С YouTube» нет, в YouTube ни одного запроса (правило 17)
        const avail0 = await page.evaluate(() => BSStream._yt && BSStream._yt.avail ? BSStream._yt.avail() : null);
        await open(); await search(); await type('любэ'); await page.waitForTimeout(2500);
        const r0 = await rows();
        rep.steps.push({ browser: { avail: avail0, rows: r0.length, yt: yt.search.length, tv: yt.tv } });
        if (avail0 !== false) fail(name + ': в браузере раздел YouTube считается доступным (' + avail0 + ')');
        if (yt.search.length || yt.tv) fail(name + ': не ТВ Samsung — запрос в YouTube всё равно ушёл (' + yt.search.length + ' поиск, ' + yt.tv + ' /tv)');
        if (r0.some(x => x.h && /YouTube/.test(x.s))) fail(name + ': не ТВ Samsung — на экране «С YouTube»');
        await key('Escape'); await page.evaluate(() => Lampa.Activity.backward()); await page.waitForTimeout(700);

        // 2. «ТВ Samsung»: «любэ» — в каталоге нет; после паузы набора — один запрос и «С YouTube». Набор — как пультом на ТВ: буква
        //    за 1,2 с, между буквами стрелки (ревью tv-1: таймер YouTube ждал 0,8 с после буквы — запрос уходил почти на каждую)
        await page.evaluate(() => { window.BSDevice.samsungApp = function () { return true; }; });
        await open(); await search();
        let lastKey = 0;
        for (const ch of 'любэ') {
            await type(ch, 1);
            for (const k of ['ArrowLeft', 'ArrowRight']) { await page.waitForTimeout(400); await page.keyboard.press(k); }
            lastKey = Date.now();
            await page.waitForTimeout(400);
        }
        const early = yt.search.length, hWait = await head();       // YouTube ждёт паузы пульта: в шапке — «поищем на YouTube…»
        let r1 = [];
        for (let i = 0; i < 40 && !(r1.some(x => x.h) && r1.filter(x => !x.h).length >= 3); i++) { await page.waitForTimeout(150); r1 = await rows(); }
        await page.waitForTimeout(1200);
        r1 = await rows();
        const h1 = await head(), gap1 = yt.search.length ? yt.search[0].at - lastKey : -1;
        rep.steps.push({ lube: { early, wait: hWait, search: yt.search.map(x => x.q), gap: gap1, tv: yt.tv, head: h1, rows: r1 } });
        if (early) fail(name + ': запрос в YouTube ушёл раньше паузы пульта (через 0,4 с после последней клавиши)');
        if (!/поищем на YouTube/.test(hWait) || /ничего не нашли/.test(hWait)) fail(name + ': пока YouTube ждёт паузы пульта, в шапке «' + hWait + '» (ждали «поищем на YouTube…», а не «ничего не нашли»)');
        if (yt.search.length !== 1 || yt.search[0].q !== 'любэ караоке') fail(name + ': «любэ» пультом (буква за 1,2 с, между ними стрелки) — ждали ровно один запрос «любэ караоке», а было: ' + JSON.stringify(yt.search.map(x => x.q)));
        if (gap1 >= 0 && gap1 < 1500) fail(name + ': запрос в YouTube ушёл через ' + gap1 + ' мс после последней клавиши пульта (ждали паузу ~1,8 с)');
        if (/ничего не нашли/.test(h1) || !/с YouTube: 4 песни/.test(h1)) fail(name + ': шапка «любэ» не сходится со списком (4 песни с YouTube): «' + h1 + '»');
        const hd = r1.find(x => x.h), songs = r1.filter(x => !x.h);
        if (!hd || hd.s !== 'С YouTube') fail(name + ': нет строки «С YouTube» (' + JSON.stringify(r1) + ')');
        // видно 4–5 строк (размер интерфейса): песни по порядку ответа без эфира и сборника; всего — заголовок и 4 песни
        const want = ['Любэ — Конь (караоке)', 'Любэ — Комбат (караоке)', 'Любэ — Позови меня тихо по имени', 'Любэ — Атас (караоке)'], n1 = ((await st()) || {}).n;
        if (songs.length < 3 || songs.map(x => x.s).join('|') !== want.slice(0, songs.length).join('|') || n1 !== 5)
            fail(name + ': песни с YouTube не те (эфир и сборник должны быть отброшены): ' + JSON.stringify(songs.map(x => x.s)) + ', всего строк ' + n1);
        if (songs[0] && (songs[0].a !== 'Караоке Тест' || songs[0].d !== '4:05')) fail(name + ': у песни с YouTube нет канала или длины (' + JSON.stringify(songs[0]) + ')');
        const small = r1.filter(x => x.fs < minPx - 0.05);
        if (small.length) fail(name + ': текст строк «С YouTube» мельче ' + minPx + ' px: ' + JSON.stringify(small.map(x => x.s + '=' + x.fs)));
        if (yt.other.length) fail(name + ': запросы к YouTube мимо подмены: ' + yt.other.slice(0, 3).join(' | '));

        // 3. в очередь — как песни каталога: ОК на «Комбат» (нельзя показать) и «Позови меня»
        await key('ArrowRight', 12);
        let s3 = await st();
        for (let i = 0; i < 8 && s3 && s3.area === 'rows' && s3.at < 2; i++) { await key('ArrowDown'); s3 = await st(); }
        await key('Enter');
        await key('ArrowDown'); await key('Enter');
        const k3 = await K();
        rep.steps.push({ queued: k3, at: s3 });
        if (k3.q.join() !== 'badvideo001,goodvideo02') fail(name + ': ОК на песнях с YouTube — очередь не та: ' + JSON.stringify(k3.q));
        if (k3.yt.indexOf('badvideo001') < 0 || k3.yt.indexOf('goodvideo02') < 0) fail(name + ': песни с YouTube из очереди не запомнены (bs_kar_yt: ' + JSON.stringify(k3.yt) + ')');

        // 4. «Назад» — к разделам; «▶ Петь»: первая не показывается — сообщение и следующая песня
        await key('Escape');
        await page.evaluate(() => { const c = Lampa.Activity.active().activity.component; c.bs.move('right'); });
        await page.waitForTimeout(200);
        for (let i = 0; i < 6; i++) { const x = await st(); if (x && x.area === 'btns' && x.btn === 1) break; await key('ArrowDown'); }
        const s4 = await st();
        if (!s4 || s4.area !== 'btns' || s4.btn !== 1) fail(name + ': не дошли до «▶ Петь» (' + JSON.stringify(s4) + ')');
        await page.evaluate(() => { window.__kn = []; });
        await key('Enter');
        let k4 = await K();
        for (let i = 0; i < 40 && k4.now !== 'goodvideo02'; i++) { await page.waitForTimeout(200); k4 = await K(); }
        const kn4 = await page.evaluate(() => window.__kn.slice());
        rep.steps.push({ skip: { k: k4, noty: kn4, bridge: yt.bridge.map(x => x.id + '/' + x.b) } });
        if (!kn4.some(x => x === 'Это видео нельзя показать — следующее')) fail(name + ': песня, которую нельзя показать, — нет сообщения «Это видео нельзя показать — следующее» (' + JSON.stringify(kn4) + ')');
        if (k4.now !== 'goodvideo02' || !k4.opened) fail(name + ': после «нельзя показать» не заиграла следующая песня (' + JSON.stringify(k4) + ')');
        if (k4.rec.indexOf('badvideo001') >= 0) fail(name + ': песня, которую нельзя показать, — в «Пели недавно»');
        await key('Escape'); await page.waitForTimeout(800);
        const k4b = await K();
        if (k4b.opened || k4b.comp !== 'bs_karaoke' || k4b.playing) fail(name + ': «Назад» из песни — не к экрану «Караоке» (' + JSON.stringify(k4b) + ')');

        // 5. тот же запрос ещё раз — из памяти (запроса нет), «Комбат» (уже не показался) — не предлагаем; последняя песня в
        //    очереди не показывается — плеер закрыт сам, снова «Караоке» (не застревать)
        const n5 = yt.search.length;
        await search(); await type('любэ'); await page.waitForTimeout(3000);
        const r5 = await rows();
        if (yt.search.length !== n5) fail(name + ': «любэ» второй раз — снова запрос в YouTube (ждали ответ из памяти)');
        if (!r5.some(x => x.s === 'Любэ — Атас (караоке)') || r5.some(x => x.s === 'Любэ — Комбат (караоке)')) fail(name + ': «любэ» второй раз — песни не те (Комбат уже не показался): ' + JSON.stringify(r5.map(x => x.s)));
        await key('ArrowRight', 12);
        for (let i = 0; i < 8; i++) { const f = (await rows()).find(x => x.f); if (f && f.s === 'Любэ — Атас (караоке)') break; await key('ArrowDown'); }
        await key('Enter');
        await key('Escape');
        await page.evaluate(() => { const c = Lampa.Activity.active().activity.component; c.bs.move('right'); });
        await page.waitForTimeout(200);
        for (let i = 0; i < 6; i++) { const x = await st(); if (x && x.area === 'btns' && x.btn === 1) break; await key('ArrowDown'); }
        const s5 = await st(), q5 = (await K()).q;
        if (!s5 || s5.area !== 'btns' || s5.btn !== 1 || q5.join() !== 'badvideo002') fail(name + ': вторая очередь не та или не дошли до «▶ Петь» (' + JSON.stringify({ s5, q5 }) + ')');
        await page.evaluate(() => { window.__kn = []; });
        await key('Enter');
        let k5 = await K();
        for (let i = 0; i < 40 && (k5.opened || !yt.bridge.some(x => x.id === 'badvideo002')); i++) { await page.waitForTimeout(200); k5 = await K(); }
        await page.waitForTimeout(400); k5 = await K();
        const kn5 = await page.evaluate(() => window.__kn.slice());
        rep.steps.push({ last: { k: k5, noty: kn5 } });
        if (!yt.bridge.some(x => x.id === 'badvideo002')) fail(name + ': «▶ Петь» с одной песней — плеер не открылся');
        if (k5.opened || k5.comp !== 'bs_karaoke' || !kn5.some(x => x === 'Это видео нельзя показать')) fail(name + ': последняя песня не показывается — плеер не закрылся сам или нет сообщения (' + JSON.stringify({ k5, kn5 }) + ')');

        // 6. в каталоге ≥ 5 песен («алсу» — 8) — в YouTube не ищем; поиск закрыли до паузы — тоже не ищем
        const n6 = yt.search.length;
        await search(); await type('алсу'); await page.waitForTimeout(2500);
        const r6 = await rows();
        if (yt.search.length !== n6) fail(name + ': «алсу» (в каталоге 8 песен) — всё равно запрос в YouTube: ' + JSON.stringify(yt.search.slice(n6).map(x => x.q)));
        if (r6.some(x => x.h)) fail(name + ': «алсу» — строка «С YouTube» при 8 песнях каталога');
        const n6s = ((await st()) || {}).n, h6 = await head();
        if (r6.length < 3 || !r6.every(x => x.a === 'Алсу') || n6s !== 8) fail(name + ': «алсу» — не 8 песен Алсу: ' + JSON.stringify(r6.map(x => x.s + '/' + x.a)) + ', всего ' + n6s);
        if (h6 !== '· найдено: 8 песен') fail(name + ': шапка «алсу» — «' + h6 + '» (ждали «· найдено: 8 песен»)');
        // «о море моря»: в каталоге — только по основе слова («Море», «За четыре моря»), как набрано — ни одной: сначала «С YouTube»
        // (там «Море» Антонова), потом «Похожие» — песни каталога (владелец: «О море, море» не находилось)
        await clear(); await page.waitForTimeout(300);
        await type('о море моря'); await page.waitForTimeout(3000);
        const r6b = await rows(), q6b = yt.search.slice(n6).map(x => x.q), h6b = await head();
        rep.steps.push({ sea: { q: q6b, head: h6b, rows: r6b.map(x => (x.h ? '# ' : '') + x.s + ' / ' + x.a) } });
        // шапка — по списку: как набрано — ни одной, с YouTube — одна, похожих — 2 (ревью tv-2: было «найдено: 2» над одной песней)
        if (h6b !== '· с YouTube: 1 песня · похожих: 2') fail(name + ': шапка «о море моря» не сходится со списком: «' + h6b + '»');
        if (q6b.join() !== 'о море моря караоке') fail(name + ': «о море моря» — ждали один запрос «о море моря караоке»: ' + JSON.stringify(q6b));
        if (!(r6b[0] && r6b[0].h && r6b[0].s === 'С YouTube' && r6b[1] && r6b[1].s === 'Юрий Антонов — Море (караоке)' && r6b[2] && r6b[2].h && r6b[2].s === 'Похожие' && r6b[3] && r6b[3].s === 'Море'))
            fail(name + ': «о море моря» — ждали «С YouTube» (Антонов), потом «Похожие» («Море»…): ' + JSON.stringify(r6b.map(x => x.s)));
        const n6b = yt.search.length;
        await clear(); await page.waitForTimeout(300);
        await type('кино');                                          // поиск по каталогу прошёл, YouTube ещё ждёт паузы пульта
        if (!(await waitFind('кино'))) fail(name + ': «кино» — поиск по каталогу не прошёл');
        await key('Escape'); await page.waitForTimeout(2600);
        if (yt.search.length !== n6b) fail(name + ': поиск закрыли до паузы — запрос в YouTube всё равно ушёл: ' + JSON.stringify(yt.search.slice(n6b).map(x => x.q)));
        await search(); await type('кино');
        if (!(await waitFind('кино'))) fail(name + ': «кино» (второй раз) — поиск по каталогу не прошёл');
        await page.evaluate(() => Lampa.Activity.backward()); await page.waitForTimeout(2600);
        if (yt.search.length !== n6b) fail(name + ': экран закрыли до паузы — запрос в YouTube всё равно ушёл: ' + JSON.stringify(yt.search.slice(n6b).map(x => x.q)));

        // 6c. ответ YouTube задержался (SLOW): «Назад» или другой запрос, пока ждём, — песни старого запроса не появляются, у нового запроса —
        //     только его песни; новый запрос уходит раньше ответа на старый (ревью tests-4, повторное tests-2)
        await open(); await search();
        const n6c = yt.search.length;
        await type('медленно');
        for (let i = 0; i < 60 && yt.search.length === n6c; i++) await page.waitForTimeout(100);   // запрос ушёл, ответа ещё нет
        if (yt.search.length === n6c) fail(name + ': «медленно» — запрос в YouTube не ушёл');
        await key('Escape'); await page.waitForTimeout(SLOW + 500);
        const r6c = await rows(), s6c = await st();
        rep.steps.push({ slowBack: { rows: r6c.map(x => x.s), yt: s6c && s6c.yt } });
        if (r6c.some(x => /Медленная песня/.test(x.s)) || (s6c && s6c.yt)) fail(name + ': «Назад», пока YouTube отвечал, — песни старого запроса всё равно появились (' + JSON.stringify({ rows: r6c.map(x => x.s), yt: s6c && s6c.yt }) + ')');
        await search();
        const n6d = yt.search.length;
        await type('медленная');
        for (let i = 0; i < 60 && yt.search.length === n6d; i++) await page.waitForTimeout(100);
        if (yt.search.length === n6d) fail(name + ': «медленная» — запрос в YouTube не ушёл');
        await page.evaluate(() => { const k = document.querySelector('.activity--active .bs-kar .bs-ss__key[data-act="del"]'); if (k) k.click(); });   // запрос сменился, пока ждём
        let r6d = [], stale6d = false;                                 // песни старого запроса — хоть в одном замере (повторное ревью fix-4)
        for (let i = 0; i < 100 && !r6d.some(x => /медленна караоке/.test(x.s)); i++) { await page.waitForTimeout(100); r6d = await rows(); if (r6d.some(x => /медленная караоке/.test(x.s))) stale6d = true; }
        const q6d = yt.search.slice(n6d), dt6d = q6d.length > 1 ? q6d[1].at - q6d[0].at : -1;
        rep.steps.push({ slowChange: { q: q6d.map(x => x.q), dt: dt6d, stale: stale6d, rows: r6d.map(x => x.s) } });
        if (q6d.map(x => x.q).join() !== 'медленная караоке,медленна караоке') fail(name + ': запрос сменился, пока YouTube отвечал, — ждали запросы «медленная караоке», потом «медленна караоке»: ' + JSON.stringify(q6d.map(x => x.q)));
        else if (!(dt6d >= 0 && dt6d < SLOW)) fail(name + ': новый запрос ушёл через ' + dt6d + ' мс — после ответа на старый (проверка не застала гонку)');
        if (stale6d || !r6d.some(x => /медленна караоке/.test(x.s))) fail(name + ': запрос сменился, пока YouTube отвечал, — ждали песни только нового запроса: ' + JSON.stringify(r6d.map(x => x.s)));
        await key('Escape'); await page.evaluate(() => Lampa.Activity.backward()); await page.waitForTimeout(800);

        // 6d. ТВ Samsung, YouTube выключен (bs_yt = 'false'): ни запросов, ни «С YouTube»
        await page.evaluate(() => localStorage.setItem('bs_yt', 'false'));
        await open(); await search();
        const n6e = yt.search.length;
        await type('дискотека'); await page.waitForTimeout(3000);
        const r6e = await rows();
        if (yt.search.length !== n6e || r6e.some(x => x.h)) fail(name + ': bs_yt = false — всё равно YouTube (' + (yt.search.length - n6e) + ' запросов, строки: ' + JSON.stringify(r6e.map(x => x.s)) + ')');
        await page.evaluate(() => localStorage.removeItem('bs_yt'));
        await key('Escape'); await page.evaluate(() => Lampa.Activity.backward()); await page.waitForTimeout(800);

        // 6e. YouTube сразу, без паузы пульта (повторное ревью tests-5): (а) с клавиатуры ушли вправо к песням; (б) сказали голосом
        await open(); await search();
        const n6f = yt.search.length;
        await type('дискотека', 120);
        let tRight = 0;
        for (let i = 0; i < 20; i++) { const x = await st(); if (!x || x.area !== 'kb') break; tRight = Date.now(); await page.keyboard.press('ArrowRight'); await page.waitForTimeout(100); }
        const s6f = await st();
        for (let i = 0; i < 40 && yt.search.length === n6f; i++) await page.waitForTimeout(50);
        const q6f = yt.search.slice(n6f), gap6f = q6f.length ? q6f[0].at - tRight : -1;
        rep.steps.push({ right: { area: s6f && s6f.area, q: q6f.map(x => x.q), gap: gap6f } });
        if (!s6f || s6f.area === 'kb') fail(name + ': вправо с клавиатуры — к песням не ушли (' + JSON.stringify(s6f) + ')');
        else if (q6f.map(x => x.q).join() !== 'дискотека караоке' || gap6f < 0 || gap6f > 700) fail(name + ': ушли к песням — ждали сразу один запрос «дискотека караоке», а было: ' + JSON.stringify(q6f.map(x => x.q)) + ' через ' + gap6f + ' мс');
        await key('Escape'); await page.evaluate(() => Lampa.Activity.backward()); await page.waitForTimeout(800);
        await open(); await search();
        await key('ArrowDown');                                       // на ТВ микрофон нажимают ОК на клавиатуре: клавиша пульта перед голосом (повторное ревью fix-5)
        const n6g = yt.search.length, tVoice = Date.now();
        const hv = await page.evaluate(() => { const b = Lampa.Activity.active().activity.component.bs; if (!b.heard) return false; b.heard('снежинка'); return true; });
        for (let i = 0; i < 40 && yt.search.length === n6g; i++) await page.waitForTimeout(50);
        const q6g = yt.search.slice(n6g), gap6g = q6g.length ? q6g[0].at - tVoice : -1;
        rep.steps.push({ voice: { hook: hv, q: q6g.map(x => x.q), gap: gap6g } });
        if (q6g.map(x => x.q).join() !== 'снежинка караоке' || gap6g < 0 || gap6g > 1000) fail(name + ': сказали голосом — ждали сразу (после поиска по каталогу, без паузы 1,8 с) один запрос «снежинка караоке», а было: ' + JSON.stringify(q6g.map(x => x.q)) + ' через ' + gap6g + ' мс' + (hv ? '' : ' (у экрана нет bs.heard)'));
        await key('Escape'); await page.evaluate(() => Lampa.Activity.backward()); await page.waitForTimeout(800);

        // 7. поиск по каталогу (3600 песен) при CPU ×6 — медиана ≤ 16 мс (правило 25)
        await open(); await search();
        const cdp = await page.context().newCDPSession(page);
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
        const fms = [];
        for (const q of ['ту', 'море моря', 'любэ', 'песня алсу', 'ветер']) { await clear(); await page.waitForTimeout(350); await type(q, 60); await page.waitForTimeout(900); fms.push((await st()).findMs); }
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
        const med = fms.slice().sort((a, b) => a - b)[Math.floor(fms.length / 2)];
        rep.steps.push({ findMsCpu6: fms });
        if (!(med <= 16)) fail(name + ': поиск по каталогу из 3600 песен при CPU ×6 — ' + med + ' мс (медиана, > 16): ' + fms.join(', '));

        // 8. «Назад» до конца — экран закрыт чисто (класс снят, экран ушёл, ни таймеров, ни запросов)
        const n8 = yt.search.length;
        await key('Escape'); await key('Escape'); await key('Escape'); await page.waitForTimeout(1500);
        const k8 = await K(), cls8 = await page.evaluate(() => ({ on: document.body.classList.contains('bs-kar-on'), kar: !!document.querySelector('.activity--active .bs-kar') }));
        rep.steps.push({ closed: { k: k8, cls: cls8, yt: yt.search.length - n8 } });
        if (k8.comp === 'bs_karaoke' || k8.screen || cls8.on || cls8.kar) fail(name + ': «Назад» не закрыл «Караоке» чисто (' + JSON.stringify({ k8, cls8 }) + ')');
        if (yt.search.length !== n8) fail(name + ': после закрытия — запросы в YouTube (' + (yt.search.length - n8) + ')');
        if (yt.other.length) fail(name + ': запросы к YouTube мимо подмены: ' + yt.other.slice(0, 3).join(' | '));
    } finally {
        await bctx.close();
    }
}
if (process.argv.includes('--kar-only')) {
    for (const w of [1920, 1280]) { try { await karSmoke(w); } catch (e) { fail('«Караоке» ' + w + ': проверка упала: ' + e.message); } }
    if (report.ourErrors.length) fail('ошибки из наших файлов: ' + report.ourErrors.length + ' — ' + report.ourErrors.slice(0, 3).join(' || '));
    await browser.close(); server.close(); report.ok = !report.problems.length; console.log(JSON.stringify(report, null, 1)); process.exit(report.ok ? 0 : 1);
}

if (process.argv.includes('--voice-only')) {
    for (const w of [1280, 1920]) { try { await voicePlayer(w); } catch (e) { fail('«Озвучка» в плеере ' + w + ': проверка упала: ' + e.message); } }
    if (report.ourErrors.length) fail('ошибки из наших файлов: ' + report.ourErrors.length + ' — ' + report.ourErrors.slice(0, 3).join(' || '));
    await browser.close(); server.close(); report.ok = !report.problems.length; console.log(JSON.stringify(report, null, 1)); process.exit(report.ok ? 0 : 1);
}

/* «Статистика для сисадмина» (bsplayer.js, владелец 2026-12-24): включается в шестерёнке плеера, окно поверх видео слева —
 * не перекрывает кнопки панели плеера и сообщения справа под часами, текст ≥28 px при 1920 (≥19 при 1280), в безопасной
 * зоне; адреса потока целиком в окне нет (только сервер); после выхода из плеера окна и таймера нет.
 * --pstats-only [--shots <папка>] */
async function pstatsPlayer(width) {
    const height = width === 1920 ? 1080 : 720, name = '«Статистика для сисадмина» ' + width + '×' + height, minPx = width === 1920 ? 28 : 19;
    const clip = await voiceClip();
    const bctx = await browser.newContext({ viewport: { width, height }, locale: 'ru-RU' });
    const page = await bctx.newPage();
    page.on('pageerror', e => { const s = String(e.stack || e.message); if (OURS.test(s)) report.ourErrors.push(s.split('\n').slice(0, 3).join(' | ')); });
    const rep = report['pstats_' + width] = { steps: [] }, cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' };
    try {
        await page.addInitScript(() => { try {
            const ls = { bs_gh_update: 'false', bs_look_asked: '1', player: 'inner', bs_player_default: '1', bs_player_auto: 'false', player_timecode: 'continue', bs_resume_ask: 'off', bs_noads: 'true' };
            for (const k in ls) localStorage.setItem(k, ls[k]);
        } catch (e) {} });
        await bctx.route(/^http:\/\/pstats\.test\//, r => r.fulfill({ status: 200, contentType: 'video/webm', headers: cors, body: clip }));
        await page.goto(base + 'index.html');
        const up = await page.waitForFunction(() => !!window.Lampa && !!Lampa.Player && !!window.BSPlayer && !!window.appready, null, { timeout: 90000 }).then(() => true, () => false);
        if (!up) return fail(name + ': Lampa не загрузилась за 90 с');
        await page.waitForTimeout(2500);
        await page.evaluate(() => Lampa.Player.play({ url: 'http://pstats.test/v/film.webm?token=SECRET123', title: 'Проверка статистики', timeline: Lampa.Timeline.view(Lampa.Utils.hash('pstats-test')) }));
        const t = () => page.evaluate(() => { const v = document.querySelector('.player video'); return v ? v.currentTime : -1; });
        for (let i = 0; i < 60 && (await t()) < 2; i++) await page.waitForTimeout(250);
        if ((await t()) < 2) return fail(name + ': проверочное видео не пошло');
        const off = await page.evaluate(() => ({ box: !!document.querySelector('.bs-pstats'), ls: localStorage.getItem('bs_pstats') }));
        if (off.box) fail(name + ': окно статистики видно без включения (по умолчанию должно быть выключено)');
        // шестерёнка плеера → «Статистика для сисадмина»
        await page.evaluate(() => { Lampa.PlayerPanel.show(true); $('.player-panel .player-panel__settings').trigger('hover:enter'); });
        await page.waitForTimeout(600);
        const items = await page.evaluate(() => [...document.querySelectorAll('.selectbox-item__title')].map(e => e.textContent.trim()));
        rep.steps.push({ gear: items });
        if (items.indexOf('Статистика для сисадмина') < 0) return fail(name + ': в шестерёнке плеера нет «Статистика для сисадмина» (' + items.join(' | ') + ')');
        await page.evaluate(() => { const el = [...document.querySelectorAll('.selectbox-item')].filter(e => (e.querySelector('.selectbox-item__title') || {}).textContent.trim() === 'Статистика для сисадмина')[0]; $(el).trigger('hover:enter'); });
        await page.waitForTimeout(700);
        await page.keyboard.press('Escape'); await page.waitForTimeout(400);
        await page.waitForTimeout(2300);                     // два-три тика окна
        await page.evaluate(() => { Lampa.Noty.show('Проверка места сообщения'); Lampa.PlayerPanel.show(true); Lampa.PlayerPanel.visible(true); });
        await page.waitForTimeout(700);
        const g = await page.evaluate(() => {
            const b = document.querySelector('.bs-pstats');
            if (!b) return null;
            const r = b.getBoundingClientRect(), cs = getComputedStyle(b), over = (a, c) => !!c && c.width > 0 && a.bottom > c.top && a.top < c.bottom && a.right > c.left && a.left < c.right;
            const btns = [...document.querySelectorAll('.player-panel .button, .player-panel .player-panel__timeline, .player-panel__left > *, .player-panel__center > *, .player-panel__right > *')].map(e => e.getBoundingClientRect()).filter(x => x.width > 0);
            const noty = document.querySelector('.noty'), nr = noty && getComputedStyle(noty).opacity > 0.5 ? noty.getBoundingClientRect() : null;
            // название, плашки качества и времени ядра (.player-info) — листья с текстом
            const info = [...document.querySelectorAll('.player-info *')].filter(e => !e.children.length && e.textContent.trim()).map(e => e.getBoundingClientRect()).filter(x => x.width > 0);
            const px = [...b.querySelectorAll('.bs-pstats__head,.bs-pstats__k,.bs-pstats__v')].map(e => parseFloat(getComputedStyle(e).fontSize));
            const top = document.elementFromPoint(r.left + 10, r.top + 10);
            return { ls: localStorage.getItem('bs_pstats'), box: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)], vw: innerWidth, vh: innerHeight,
                pe: cs.pointerEvents, minPx: Math.min.apply(null, px), overPanel: btns.some(x => over(r, x)), overNoty: over(r, nr), overInfo: info.some(x => over(r, x)),
                safe: r.left >= innerWidth * 0.045 && r.top >= innerHeight * 0.045 && r.right <= innerWidth * 0.955 && r.bottom <= innerHeight * 0.955,
                onTop: !!top && !!top.closest && !!top.closest('.bs-pstats'), text: b.textContent, ctrl: Lampa.Controller.enabled().name };
        });
        rep.steps.push({ on: g && Object.assign({}, g, { text: undefined }) });
        if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'pstats-' + width + '.png') });
        if (!g) return fail(name + ': после пункта в шестерёнке окна статистики нет');
        if (g.ls !== 'true') fail(name + ': выбор не запомнен (bs_pstats=' + g.ls + ')');
        if (g.pe !== 'none') fail(name + ': окно ловит нажатия (pointer-events ' + g.pe + ')');
        if (g.minPx < minPx) fail(name + ': текст окна ' + g.minPx + ' px (нужно ≥ ' + minPx + ')');
        if (g.overPanel) fail(name + ': окно перекрывает панель плеера (' + JSON.stringify(g.box) + ')');
        if (g.overNoty) fail(name + ': окно перекрывает сообщение справа (' + JSON.stringify(g.box) + ')');
        if (g.overInfo) fail(name + ': окно перекрывает название или плашки ядра вверху (' + JSON.stringify(g.box) + ')');
        if (!g.safe) fail(name + ': окно выходит из безопасной зоны 5% (' + JSON.stringify(g.box) + ')');
        if (!/^player/.test(g.ctrl)) fail(name + ': пульт не у плеера («' + g.ctrl + '»)');
        if (/SECRET123|\/v\/film/.test(g.text)) fail(name + ': в окне адрес потока целиком (путь или токен)');
        if (!/pstats\.test \(http\)/.test(g.text) || !/встроенный/.test(g.text) || !/до кадра \d/.test(g.text)) fail(name + ': в окне нет сервера, плеера или времени до кадра (' + g.text.slice(0, 300) + ')');
        rep.text = g.text;
        // бюджет: одно обновление окна ≤ 2 мс при процессоре ×6 (стандарт ТВ §C2)
        {
            const cdp = await bctx.newCDPSession(page);
            await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
            const tm = await page.evaluate(() => { const T = window.BSPlayer._ps.tick, l = []; for (let i = 0; i < 40; i++) { const a = performance.now(); T(); l.push(performance.now() - a); } l.sort((x, y) => x - y); return { med: +l[20].toFixed(2), max: +l[39].toFixed(2) }; });
            await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
            rep.tickX6 = tm;
            if (tm.med > 2) fail(name + ': обновление окна ' + tm.med + ' мс при CPU ×6 (нужно ≤ 2)');
        }
        // страницы 2 и 3 — пунктом шестерёнки «Статистика: страница …»; события — как от поиска и сторожа
        await page.evaluate(() => { const P = window.BSPlayer; P.note('src', 'В «Z01» не открылось — пробую другой вариант'); P.note('guard', 'сторож: ссылка мёртвая 404 https://bad.example/x.m3u8?token=SECRET123');
            P.note('src', 'Включаю из «Online Mod» в озвучке «LostFilm» — очень длинное сообщение, чтобы проверить обрезку строки журнала многоточием'); });
        const gearPick = async (re) => {
            await page.evaluate(() => { Lampa.PlayerPanel.show(true); $('.player-panel .player-panel__settings').trigger('hover:enter'); });
            await page.waitForTimeout(600);
            const hit = await page.evaluate(src => { const re = new RegExp(src); const el = [...document.querySelectorAll('.selectbox-item')].filter(e => re.test((e.querySelector('.selectbox-item__title') || {}).textContent || ''))[0]; if (!el) return false; $(el).trigger('hover:enter'); return true; }, re.source);
            await page.waitForTimeout(700);
            return hit;
        };
        const geo = () => page.evaluate(() => {
            const b = document.querySelector('.bs-pstats');
            if (!b) return null;
            const r = b.getBoundingClientRect(), over = (a, c) => !!c && c.width > 0 && a.bottom > c.top && a.top < c.bottom && a.right > c.left && a.left < c.right;
            const btns = [...document.querySelectorAll('.player-panel .button, .player-panel .player-panel__timeline, .player-panel__left > *, .player-panel__center > *, .player-panel__right > *')].map(e => e.getBoundingClientRect()).filter(x => x.width > 0);
            const noty = document.querySelector('.noty'), nr = noty && getComputedStyle(noty).opacity > 0.5 ? noty.getBoundingClientRect() : null;
            const px = [...b.querySelectorAll('.bs-pstats__head,.bs-pstats__k,.bs-pstats__v')].filter(e => e.offsetWidth > 0).map(e => parseFloat(getComputedStyle(e).fontSize));
            return { head: b.querySelector('.bs-pstats__head').textContent, box: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)], minPx: Math.min.apply(null, px),
                overPanel: btns.some(x => over(r, x)), overNoty: over(r, nr), safe: r.left >= innerWidth * 0.045 && r.top >= innerHeight * 0.045 && r.right <= innerWidth * 0.955 && r.bottom <= innerHeight * 0.955, text: b.innerText };
        });
        for (const pg of [2, 3]) {
            if (!(await gearPick(/^Статистика: страница/))) { fail(name + ': в шестерёнке нет «Статистика: страница …»'); break; }
            await page.keyboard.press('Escape'); await page.waitForTimeout(1500);
            await page.evaluate(() => { Lampa.Noty.show('Проверка места сообщения'); Lampa.PlayerPanel.show(true); Lampa.PlayerPanel.visible(true); });
            await page.waitForTimeout(700);
            const q = await geo();
            rep.steps.push({ ['page' + pg]: q && Object.assign({}, q, { text: q.text.slice(0, 400) }) });
            if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'pstats-p' + pg + '-' + width + '.png') });
            if (!q || q.head.indexOf(pg + '/3') < 0) { fail(name + ': страница ' + pg + ' не открылась (' + (q && q.head) + ')'); continue; }
            if (q.minPx < minPx) fail(name + ': страница ' + pg + ': текст ' + q.minPx + ' px');
            if (q.overPanel || q.overNoty || !q.safe) fail(name + ': страница ' + pg + ' перекрывает панель/сообщение или вне безопасной зоны (' + JSON.stringify(q.box) + ')');
            if (/SECRET123|token=|\/x\.m3u8/.test(q.text)) fail(name + ': страница ' + pg + ': в окне адрес целиком');
            if (pg === 2 && !/ссылка мёртвая 404 bad\.example/.test(q.text)) fail(name + ': в журнале нет события сторожа с сервером (' + q.text.slice(0, 300) + ')');
            if (pg === 2 && !/HTTP 404×1/.test(q.text)) fail(name + ': счётчик HTTP 404 не вырос');
            if (pg === 3 && !/Sunic Apps .* · ядро Lampa \d/.test(q.text)) fail(name + ': на странице 3 нет версий');
        }
        // отчёт QR-кодом
        if (!(await gearPick(/^Статистика: отчёт QR-кодом/))) fail(name + ': в шестерёнке нет «Статистика: отчёт QR-кодом»');
        else {
            await page.waitForTimeout(800);
            const qr = await page.evaluate(() => { const m = document.querySelector('.modal'), code = document.querySelector('.bs-pstats-qr__code'), tx = document.querySelector('.bs-pstats-qr__text'), b = document.querySelector('.bs-pstats');
                if (!code || !tx) return null; const r = code.getBoundingClientRect(), top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
                return { svg: !!code.querySelector('svg'), size: [Math.round(r.width), Math.round(r.height)], visible: r.width > 150 && r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth && getComputedStyle(code).visibility === 'visible' && getComputedStyle(m || code).display !== 'none', px: parseFloat(getComputedStyle(tx).fontSize), text: tx.textContent, bytes: unescape(encodeURIComponent(tx.textContent)).length, overlay: b ? getComputedStyle(b).display : 'none', ctrl: Lampa.Controller.enabled().name }; });
            rep.steps.push({ qr: qr && Object.assign({}, qr, { text: undefined }) });
            rep.qrText = qr && qr.text;
            if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'pstats-qr-' + width + '.png') });
            if (!qr) fail(name + ': окно отчёта QR не открылось');
            else {
                if (!qr.svg || !qr.visible) fail(name + ': QR-код не нарисован или закрыт (' + JSON.stringify(qr.size) + ')');
                if (qr.px < minPx) fail(name + ': текст отчёта ' + qr.px + ' px (нужно ≥ ' + minPx + ')');
                if (/SECRET123|token|https?:\/\//.test(qr.text)) fail(name + ': в отчёте адрес или токен');
                if (qr.bytes > 700) fail(name + ': отчёт длиннее 700 байт (' + qr.bytes + ')');
                if (qr.overlay !== 'none') fail(name + ': окно статистики поверх отчёта');
            }
            await page.keyboard.press('Escape'); await page.waitForTimeout(700);
            const back = await page.evaluate(() => ({ modal: !!document.querySelector('.bs-pstats-qr'), overlay: (document.querySelector('.bs-pstats') || {}).style ? document.querySelector('.bs-pstats').style.display : 'gone', ctrl: Lampa.Controller.enabled().name, open: !!Lampa.Player.opened() }));
            rep.steps.push({ qrBack: back });
            if (back.modal || back.overlay !== '' || !/^player/.test(back.ctrl) || !back.open) fail(name + ': «Назад» из отчёта — не вернулись в плеер со статистикой (' + JSON.stringify(back) + ')');
        }
        await page.evaluate(() => Lampa.Player.close());
        await page.waitForTimeout(1500);
        const after = await page.evaluate(() => ({ box: !!document.querySelector('.bs-pstats'), timer: window.BSPlayer._ps.timer(), open: !!Lampa.Player.opened() }));
        rep.steps.push({ after });
        if (after.box || after.timer) fail(name + ': после выхода из плеера окно или таймер остались (' + JSON.stringify(after) + ')');
    } finally {
        await bctx.close();
    }
}
if (process.argv.includes('--pstats-only')) {
    for (const w of [1280, 1920]) { try { await pstatsPlayer(w); } catch (e) { fail('«Статистика для сисадмина» ' + w + ': проверка упала: ' + e.message); } }
    if (report.ourErrors.length) fail('ошибки из наших файлов: ' + report.ourErrors.length + ' — ' + report.ourErrors.slice(0, 3).join(' || '));
    await browser.close(); server.close(); report.ok = !report.problems.length; console.log(JSON.stringify(report, null, 1)); process.exit(report.ok ? 0 : 1);
}

if (process.argv.includes('--turkru-only')) {
    try { await turkruSrc(1280); await turkruSrc(1920, { firstDead: true, upgrade: process.argv.includes('--from-2.4.30') }); await turkruSrc(1280, { browser: true }); } catch (e) { fail('свой источник «Турецкие сериалы»: проверка упала: ' + e.message); }
    if (report.ourErrors.length) fail('ошибки из наших файлов: ' + report.ourErrors.length + ' — ' + report.ourErrors.slice(0, 3).join(' || '));
    await browser.close(); server.close(); report.ok = !report.problems.length; console.log(JSON.stringify(report, null, 1)); process.exit(report.ok ? 0 : 1);
}

// «Стрим», афиша главной: у фильма с логотипом-картинкой под логотипом есть и название текстом (владелец 2026-12-04:
// «название как логотип — нужно ещё отдельно письменное название»). Текст виден, равен названию карточки, не мельче
// 28 px при 1920 (19 px при 1280), не наезжает на логотип; высота блока названия та же, что без логотипа (ничего не прыгает). --hero-title-only
async function streamHeroTitle(width) {
    const height = width === 1920 ? 1080 : 720, name = '«Стрим» афиша: название под логотипом ' + width + '×' + height, minPx = width === 1920 ? 28 : 19;
    const bctx = await browser.newContext({ viewport: { width, height }, locale: 'ru-RU' });
    const page = await bctx.newPage();
    page.on('pageerror', e => { const s = String(e.stack || e.message); if (OURS.test(s)) report.ourErrors.push(s.split('\n').slice(0, 3).join(' | ')); });
    const rep = report['streamHeroTitle_' + width] = [];
    try {
        await page.addInitScript(css => { try { localStorage.setItem('bs_gh_update', 'false'); localStorage.setItem('bs_look_asked', '1'); localStorage.removeItem('bs_upd'); localStorage.setItem('bs_beta', 'true'); localStorage.setItem('bs_home_style', 'stream'); } catch (e) {}
            document.addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = css; document.head.appendChild(e); }); }, PLUGIN_SCALE);
        await page.goto(base + 'index.html');
        const up = await page.waitForFunction(() => document.querySelectorAll('.activity--active .card').length > 3, null, { timeout: 90000 }).then(() => true, () => false);
        if (!up) return report.warnings.push(name + ': карточки главной не появились за 90 с — не проверено');
        await page.waitForTimeout(4000);
        const look = () => page.evaluate(() => {
            const a = document.querySelector('.activity--active'), lg = a && a.querySelector('.bs-sh__logo');
            if (!lg) return null;
            // владелец 2026-12-04 (вариант 1): при логотипе-картинке название — первым в строке сведений под ним, всегда с одного места
            const mt = a.querySelector('.bs-sh__meta'), nm = mt && mt.querySelector('.bs-sh__mname'), im = lg.querySelector('.bs-sh__logoimg');
            if (!nm) return null;
            const cs = getComputedStyle(nm), r = nm.getBoundingClientRect();
            const ir = im && im.parentNode ? im.getBoundingClientRect() : null, lr = lg.getBoundingClientRect();
            const sc = lr.height / (lg.offsetHeight || 1);
            return { title: lg.getAttribute('data-title') || '', img: lg.classList.contains('bs-sh__logo--img') && !!ir && +getComputedStyle(im).opacity > 0.9,
                text: (nm.textContent || '').trim(), op: +cs.opacity, vis: cs.visibility, px: Math.round(parseFloat(cs.fontSize) * 10) / 10 /* строка сведений не уменьшается */,
                h: lg.offsetHeight /* высота в раскладке: блок с логотипом в рядах уменьшен меньше (scale .8 против .66), место под ним — то же */, vh: Math.round(lr.height), below: ir ? Math.round(r.top - ir.bottom) : 0, first: mt.firstChild === nm, x: Math.round(r.left), w: Math.round(r.width) };
        });
        let withImg = 0, noImg = [], imgH = [], xs = [];
        for (let row = 0; row <= 4 && withImg < 4; row++) {
            if (row) await page.keyboard.press('ArrowDown');
            for (let i = 0; i < (row ? 5 : 1) && withImg < 4; i++) {
                if (i) await page.keyboard.press('ArrowRight');
                await page.waitForTimeout(1600);
                const m = await look();
                if (!m) continue;
                rep.push(m);
                if (!m.img) { if (row) noImg.push(m.h); continue; }
                withImg++; if (row) imgH.push(m.h);                         // высоту сравниваем в рядах (на афише сверху блок крупнее — так задумано)
                const who = name + ' «' + m.title + '»: ';
                if (m.text !== m.title || !m.first) fail(who + 'название текстом не первое в строке сведений («' + m.text + '»)');
                if (m.op < 0.99 || m.vis !== 'visible' || m.w < 20) fail(who + 'название текстом скрыто (opacity ' + m.op + ', ' + m.vis + ', ширина ' + m.w + ')');
                if (m.px < minPx) fail(who + 'название текстом ' + m.px + ' px (нужно ≥ ' + minPx + ')');
                if (m.below < -1) fail(who + 'название текстом не под логотипом (наезжает на ' + (-m.below) + ' px)');
                xs.push(m.x);
                if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'herotitle-' + width + '-' + row + '-' + i + '.png') });
            }
        }
        if (!withImg) report.warnings.push(name + ': ни у одной карточки логотип не загрузился — не проверено');
        if (xs.length > 1 && Math.max.apply(null, xs) - Math.min.apply(null, xs) > 2) fail(name + ': название в строке сведений начинается с разных мест (' + xs.join(', ') + ' px)');
        const hs = noImg.concat(imgH).filter((v, i, a) => a.indexOf(v) === i);
        if (hs.length > 1 && Math.max.apply(null, hs) - Math.min.apply(null, hs) > 2) fail(name + ': высота блока названия прыгает (' + hs.join(', ') + ' px)');
    } finally {
        await bctx.close();
    }
}
if (process.argv.includes('--hero-title-only')) {
    for (const w of [1920, 1280]) { try { await streamHeroTitle(w); } catch (e) { fail('«Стрим» афиша: название ' + w + ': проверка упала: ' + e.message); } }
    await browser.close(); server.close(); report.ok = !report.problems.length; console.log(JSON.stringify(report, null, 1)); process.exit(report.ok ? 0 : 1);
}

// «Стрим»: замечания тестировщика 2.4.22 (C:/tztmp/tester-2422/report.md, пункты 1–9 и 13 отчёта; № ниже — как в задаче):
// 2 — 10 сервисов: строка вкладок одна, вкладка в фокусе целиком в безопасной зоне (лента едет за фокусом); 4 — «Назад» с
// вкладки сервиса до меню, «вниз» из меню — на вкладки (видимую); 5 — «вправо» ×3 с паузой 450 мс (смена вкладки идёт
// в это время) — ни одно нажатие не теряется, и сразу после смены «вправо» двигает фокус; 6 — строка сведений шире колонки
// описания (до ~55 % экрана), рамка названия — до ~18em; 7 — рамка названия и плашка сервиса одной высоты, по одной оси;
// 9 — сообщения Lampa справа сверху: шрифт ≥ 28 / 19 px, правый край в безопасной зоне, без «зелёной» точки успеха у
// «нет трейлера»; 10 — цифры «Топ 10» и постеры в безопасной зоне снизу, карточка в фокусе не касается следующей цифры;
// 1, 3 — «Моё» (один ряд «История», фильм № 1 топа с длинным описанием): текст афиши не уходит под меню и за верх экрана,
// «вверх» с ряда — в меню; 8 — сетка «Еще» (category_full) с темой ×1.2: карточка в фокусе не наезжает на соседей, сетка
// в безопасной зоне. Тема ×1.2 (PLUGIN_SCALE) — как на ТВ владельца. --qa2422-only
async function streamQa2422(width) {
    const height = width === 1920 ? 1080 : 720, name = '«Стрим» тестер 2.4.22 ' + width + '×' + height, minPx = width === 1920 ? 28 : 19;
    const SR = width * 0.95, SB = height * 0.95, SL = width * 0.05;
    const bctx = await browser.newContext({ viewport: { width, height }, locale: 'ru-RU' });
    const page = await bctx.newPage();
    page.on('pageerror', e => { const s = String(e.stack || e.message); if (OURS.test(s)) report.ourErrors.push(s.split('\n').slice(0, 3).join(' | ')); });
    const rep = report['streamQa2422_' + width] = {};
    const shot = async n => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'qa2422-' + n + '-' + width + '.png') }); };
    const ctrl = () => page.evaluate(() => (Lampa.Controller.enabled() || {}).name || '');
    const key = async (k, ms) => { await page.keyboard.press(k); await page.waitForTimeout(ms === undefined ? 700 : ms); };
    const tabsNow = () => page.evaluate(() => {
        const a = document.querySelector('.activity--active'), R = e => { const r = e.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom) }; };
        const bar = a && a.querySelector('.bs-tabs'), f = a && a.querySelector('.bs-tab.focus');
        return { bar: bar ? R(bar) : null, focus: f ? Object.assign(R(f), { key: f.getAttribute('data-tab') }) : null, on: a ? [...a.querySelectorAll('.bs-tab--on')].map(e => e.getAttribute('data-tab')) : [],
            caps: a ? [...a.querySelectorAll('.bs-tabs__row,.bs-tabs__sub')].map(R) : [], keys: a ? [...a.querySelectorAll('.bs-tab')].map(e => e.getAttribute('data-tab')) : [] };
    });
    // вкладка в фокусе должна быть видна целиком: в безопасной зоне и в самой строке (строка обрезает ленту)
    const tabOk = (s, why) => {
        if (!s.focus) return fail(name + ' №2: ' + why + ' — нет вкладки в фокусе');
        if (s.focus.l < SL - 2 || s.focus.r > SR + 1 || (s.bar && (s.focus.l < s.bar.l - 1 || s.focus.r > s.bar.r + 1))) fail(name + ' №2: ' + why + ' — вкладка «' + s.focus.key + '» в фокусе не целиком в безопасной зоне (' + s.focus.l + '…' + s.focus.r + ', строка ' + (s.bar ? s.bar.l + '…' + s.bar.r : '?') + ', зона ' + Math.round(SL) + '…' + Math.round(SR) + ')');
        if (s.bar && s.bar.r > SR + 1) fail(name + ' №2: ' + why + ' — строка вкладок за безопасной зоной справа (' + s.bar.r + ' > ' + Math.round(SR) + ')');
        // (2.4.24, владелец 2026-12-05: «Сериалы · Фильмы» — своей строкой под вкладками, вся в безопасной зоне — --tabs2424-only)
        if (s.caps.length > 1 && (s.caps[1].t < s.caps[0].b || s.caps[1].r > SR + 1)) fail(name + ' №2: ' + why + ' — капсула «Сериалы · Фильмы» не строкой под вкладками или за безопасной зоной (' + s.caps.map(c => c.t + '…' + c.r).join(' / ') + ')');
    };
    try {
        await page.addInitScript(() => { try {
            if (sessionStorage.getItem('bs_qa2422')) return;
            sessionStorage.setItem('bs_qa2422', '1');
            localStorage.setItem('bs_gh_update', 'false'); localStorage.setItem('bs_look_asked', '1'); localStorage.removeItem('bs_upd'); localStorage.setItem('bs_beta', 'true'); localStorage.setItem('bs_home_style', 'stream');
            localStorage.setItem('bs_svc_mig1', '1'); localStorage.setItem('bs_svc_tab', 'all');
            localStorage.setItem('bs_svc_mine', JSON.stringify(['netflix', 'kinopoisk', 'okko', 'apple', 'hbo', 'amazon', 'disney', 'premier', 'wink', 'ivi']));
        } catch (e) {} });
        await page.addInitScript(css => { document.addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = css; document.head.appendChild(e); }); }, PLUGIN_SCALE);
        await page.goto(base + 'index.html');
        const up = await page.waitForFunction(() => document.querySelectorAll('.activity--active .card').length > 3 && !!document.querySelector('.activity--active .bs-tab'), null, { timeout: 90000 }).then(() => true, () => false);
        if (!up) return report.warnings.push(name + ': главная с вкладками не появилась за 90 с — не проверено');
        await page.waitForTimeout(4000);
        if (await ctrl() !== 'bs_stream_bill') report.warnings.push(name + ': на старте фокус не на афише (' + await ctrl() + ')');

        // №9: сообщение Lampa «нет трейлера»
        await page.evaluate(() => { document.querySelectorAll('.noty').forEach(n => n.classList.remove('noty--visible')); Lampa.Noty.show('У этого фильма нет трейлера'); });
        await page.waitForTimeout(700);
        const noty = rep.noty = await page.evaluate(() => {
            const n = [...document.querySelectorAll('.noty')].find(e => e.classList.contains('noty--visible') && /трейлера/.test(e.textContent));
            if (!n) return null;
            const t = n.querySelector('.noty__text') || n, r = n.getBoundingClientRect(), dot = getComputedStyle(t, ':before');
            return { px: Math.round(parseFloat(getComputedStyle(t).fontSize) * 10) / 10, r: Math.round(r.right), t: Math.round(r.top), dot: dot.content !== 'none' && dot.display !== 'none' ? dot.backgroundColor : '' };
        });
        await shot('09-noty');
        if (!noty) fail(name + ' №9: сообщение Lampa не показалось');
        else {
            if (noty.px < minPx) fail(name + ' №9: шрифт сообщения ' + noty.px + ' px (нужно ≥ ' + minPx + ')');
            if (noty.r > SR + 1) fail(name + ' №9: сообщение за безопасной зоной справа (' + noty.r + ' > ' + Math.round(SR) + ')');
            const g = (noty.dot.match(/\d+/g) || []).map(Number);
            if (g.length >= 3 && g[1] > 150 && g[1] > g[0] + 60 && g[1] > g[2] + 30) fail(name + ' №9: у «нет трейлера» зелёная точка «успеха» (' + noty.dot + ')');
        }
        await page.evaluate(() => document.querySelectorAll('.noty').forEach(n => n.classList.remove('noty--visible')));

        // №10 (афиша): цифры и постеры «Топ 10» — в безопасной зоне снизу; №6 — строка сведений шире
        const low = () => page.evaluate(() => {
            const a = document.querySelector('.activity--active'), vis = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth; };
            const nums = [...a.querySelectorAll('.bs-st-num')].filter(vis), views = [...a.querySelectorAll('.bs-st-card .card__view')].filter(vis);
            const mt = a.querySelector('.bs-sh__meta'), mn = mt && mt.querySelector('.bs-sh__mname'), fs = mn ? parseFloat(getComputedStyle(mn).fontSize) : 0;
            return { num: Math.round(Math.max.apply(null, nums.map(e => e.getBoundingClientRect().bottom).concat([0]))), view: Math.round(Math.max.apply(null, views.map(e => e.getBoundingClientRect().bottom).concat([0]))),
                metaR: mt ? Math.round(mt.getBoundingClientRect().right) : 0, mnMax: mn && fs ? Math.round(parseFloat(getComputedStyle(mn).maxWidth) / fs * 10) / 10 : 0 };
        });
        const l0 = rep.bill = await low();
        await shot('10-bill');
        if (l0.num > SB + 1) fail(name + ' №10: цифры «Топ 10» под афишей ниже безопасной зоны (' + l0.num + ' > ' + Math.round(SB) + ')');
        if (l0.view > SB + 1) fail(name + ' №10: постеры «Топ 10» под афишей ниже безопасной зоны (' + l0.view + ' > ' + Math.round(SB) + ')');
        if (l0.metaR < width * 0.5 || l0.metaR > width * 0.6) fail(name + ' №6: строка сведений кончается у ' + l0.metaR + ' px (нужно ~55 % ширины: ' + Math.round(width * 0.5) + '…' + Math.round(width * 0.6) + ')');
        if (l0.mnMax < 17.5) fail(name + ' №6: рамка названия — не шире ' + l0.mnMax + 'em (нужно ~18em до многоточия)');

        // №10 (ряд): фокус на № 1 — постер в фокусе не касается цифры 2, всё в безопасной зоне; текст афиши не за верхом экрана
        await key('ArrowDown', 1200);
        const row = rep.row = await page.evaluate(() => {
            const a = document.querySelector('.activity--active'), f = a.querySelector('.bs-st-card.focus');
            if (!f) return null;
            const v = f.querySelector('.card__view').getBoundingClientRect(), ring = parseFloat(getComputedStyle(document.body).fontSize) * 0.22;
            const nx = f.nextElementSibling && f.nextElementSibling.querySelector('.bs-st-num');
            const info = a.querySelector('.bs-sh__info'), tops = [...info.querySelectorAll('.bs-sh__logo,.bs-sh__badge:not(.hide),.bs-sh__meta')].map(e => e.getBoundingClientRect().top);
            return { gap: nx ? Math.round(nx.getBoundingClientRect().left - (v.right + ring)) : null, bottom: Math.round(v.bottom + ring), infoTop: Math.round(Math.min.apply(null, tops)) };
        });
        await shot('10-row');
        if (!row) report.warnings.push(name + ' №10: фокус не на «Топ 10» — ряд не проверен');
        else {
            if (row.gap !== null && row.gap < (width === 1920 ? 14 : 9)) fail(name + ' №10: постер в фокусе почти касается следующей цифры (' + row.gap + ' px)');
            if (row.bottom > SB + 1) fail(name + ' №10: постер в фокусе ниже безопасной зоны (' + row.bottom + ')');
            if (row.infoTop < 0) fail(name + ' №1: «Для вас», ряды — текст афиши выше экрана (' + row.infoTop + ' px)');
        }
        await key('ArrowUp', 1000);

        // №5: на вкладках «вправо», ОК (смена вкладки пошла) и ещё «вправо» ×2 с паузой 450 мс — пока идёт смена; ни одно нажатие
        // не теряется: фокус — на третьей вкладке, выбрана первая (2.4.25: экран меняет только ОК); ОК — смена на третью
        await key('ArrowUp', 900);
        let s = await tabsNow();
        const onTab = k => page.waitForFunction(k => { const a = document.querySelector('.activity--active'); return !!a && !!a.querySelector('.bs-tab--on[data-tab="' + k + '"]') && a.querySelectorAll('.card').length > 3 && !document.getElementById('bs-tab-ghost'); }, k, { timeout: 30000 }).catch(() => {});
        if (await ctrl() !== 'bs_stream_tabs' || !s.focus) { fail(name + ': «вверх» с афиши — не на вкладки (' + await ctrl() + ')'); }
        else {
            const i0 = s.keys.indexOf(s.focus.key), first = s.keys[i0 + 1], want = s.keys[i0 + 3];
            await key('ArrowRight', 100); await key('Enter', 450);
            for (let i = 0; i < 2; i++) await key('ArrowRight', 450);
            await onTab(first);
            await page.waitForTimeout(1500);
            s = rep.walk3 = await tabsNow();
            if (!s.focus || s.focus.key !== want || s.on.indexOf(first) < 0) fail(name + ' №5: «вправо», ОК, «вправо» ×2 по 450 мс — фокус на «' + (s.focus && s.focus.key) + '», выбрана «' + s.on.join(',') + '» (ждали фокус «' + want + '», выбрана «' + first + '»): нажатие потерялось или экран сменился без ОК');
            await key('Enter', 300);
            await onTab(want);
            await page.waitForTimeout(1500);
            s = await tabsNow();
            if (!s.focus || s.focus.key !== want || s.on.indexOf(want) < 0) fail(name + ' №5: ОК на «' + want + '» — фокус на «' + (s.focus && s.focus.key) + '», выбрана «' + s.on.join(',') + '»');
            const k1 = s.keys[s.keys.indexOf(want) + 1];
            await key('ArrowRight', 250);
            s = await tabsNow();
            if (!s.focus || s.focus.key !== k1) fail(name + ' №5: сразу после смены вкладки «вправо» не сдвинул фокус (' + (s.focus && s.focus.key) + ', ждали «' + k1 + '»)');
            // №2: вся строка вправо — вкладка в фокусе всегда видна целиком, строка одна
            for (let i = 0; i < 16; i++) {
                await key('ArrowRight', 280);
                const z = await tabsNow();
                tabOk(z, 'шаг ' + (i + 1) + ' вправо');
                if (z.focus && s.focus && z.focus.key === s.focus.key) break;
                s = z;
            }
            await shot('02-tabs-end');
            for (let i = 0; i < 16; i++) { await key('ArrowLeft', 200); const z = await tabsNow(); tabOk(z, 'шаг ' + (i + 1) + ' влево'); if (z.focus && z.focus.key === 'tab:all') break; }
            // на вкладку сервиса с «Сериалы · Фильмы» (Prime Video — правее середины строки) и дождаться её
            for (let i = 0; i < 16; i++) { const z = await tabsNow(); if (z.focus && z.focus.key === 'tab:amazon') break; await key('ArrowRight', 200); }
            await key('Enter', 300);                                                // 2.4.25: экран меняет ОК
            await page.waitForFunction(() => { const a = document.querySelector('.activity--active'); return !!a && !!a.querySelector('.bs-tab--on[data-tab="tab:amazon"]') && !!a.querySelector('.bs-sh__svc') && !document.getElementById('bs-tab-ghost'); }, null, { timeout: 30000 }).catch(() => {});
            await page.waitForTimeout(2500);
            s = rep.amazon = await tabsNow();
            tabOk(s, 'Prime Video');
            await shot('02-amazon');
            // №7: рамка названия и плашка сервиса — одной высоты и по одной оси
            const pill = rep.pill = await page.evaluate(() => {
                const a = document.querySelector('.activity--active'), mn = a.querySelector('.bs-sh__meta .bs-sh__mname'), sv = a.querySelector('.bs-sh__meta .bs-sh__svc');
                if (!mn || !sv) return null;
                const was = mn.style.display; if (!mn.offsetHeight) mn.style.display = 'inline-block';      // без логотипа-картинки рамки нет — меряем её вид
                const R = e => e.getBoundingClientRect(), m = R(mn), v = R(sv);
                const out = { mh: Math.round(m.height * 10) / 10, sh: Math.round(v.height * 10) / 10, dc: Math.round(Math.abs((m.top + m.bottom) / 2 - (v.top + v.bottom) / 2) * 10) / 10 };
                mn.style.display = was;
                return out;
            });
            if (!pill) report.warnings.push(name + ' №7: нет рамки названия или плашки сервиса — не проверено');
            else {
                if (Math.abs(pill.mh - pill.sh) > 1.5) fail(name + ' №7: рамка названия ' + pill.mh + ' px и плашка сервиса ' + pill.sh + ' px — разной высоты');
                if (pill.dc > 1.5) fail(name + ' №7: рамка названия и плашка сервиса не на одной оси (' + pill.dc + ' px)');
            }
            // №2: «Сериалы · Фильмы» — строкой под вкладками (2.4.24): «вниз» с вкладки — на них, видны целиком
            { await key('ArrowDown', 400); const z = await tabsNow(); tabOk(z, 'к «Сериалы · Фильмы» «вниз»'); if (!z.focus || !/^sub:/.test(z.focus.key)) fail(name + ' №2: «вниз» со вкладки сервиса — не на «Сериалы · Фильмы» (' + (z.focus && z.focus.key) + ')'); }
            await shot('02-sub');
            // №4: «Назад» с вкладки сервиса — до меню, там «Назад» — на «Всё»; «вниз» из меню — на видимую вкладку
            await key('Backspace', 1200); await key('Backspace', 1200);
            if (await ctrl() !== 'bs_stream_top') await key('Backspace', 1200);
            if (await ctrl() === 'bs_stream_top') await key('Backspace', 1200);
            await page.waitForFunction(() => { const a = document.querySelector('.activity--active'); return !!a && !!a.querySelector('.bs-tab--on[data-tab="tab:all"]') && !document.getElementById('bs-tab-ghost') && a.querySelectorAll('.card').length > 3; }, null, { timeout: 30000 }).catch(() => {});
            await page.waitForTimeout(1500);
            const c4 = await ctrl();
            if (c4 !== 'bs_stream_top') report.warnings.push(name + ' №4: после «Назад» пульт не в меню (' + c4 + ')');
            await key('ArrowDown', 900);
            const d4 = rep.menuDown = { ctrl: await ctrl(), tabs: await tabsNow() };
            await shot('04-menu-down');
            if (d4.ctrl !== 'bs_stream_tabs' || !d4.tabs.focus) fail(name + ' №4: «вниз» из меню (после «Назад» с вкладки сервиса) — не на вкладки, а на ' + d4.ctrl);
            else tabOk(d4.tabs, '«вниз» из меню');
        }

        // №1, №3: «Моё» с одним рядом «История» — фильм № 1 топа с длинным описанием (значок «ТОП 10» и 2 строки)
        const added = await page.evaluate(() => new Promise(ok => {
            BSStream._top10('movie', r => {
                const c = r && r[0];
                if (!c) return ok(false);
                const d = Object.assign({}, c, { overview: 'Длинное описание для проверки: ' + new Array(12).join('история о героях, которые идут к своей цели через все испытания, ') });
                try { Lampa.Favorite.add('history', d); } catch (e) { return ok(false); }
                ok(true);
            });
        }));
        if (!added) report.warnings.push(name + ' №1: не удалось добавить фильм в историю — «Моё» не проверено');
        else {
            await page.evaluate(() => BSStream._top.go('mine'));
            await page.waitForFunction(() => { const a = document.querySelector('.activity--active .bs-sh--np'); return !!a && !!a.querySelector('.card') && !!a.querySelector('.bs-sh__meta span'); }, null, { timeout: 30000 }).catch(() => {});
            await page.waitForTimeout(2500);
            if (await ctrl() === 'bs_stream_top') await key('ArrowDown', 900);
            const top = () => page.evaluate(() => {
                const a = document.querySelector('.activity--active'), info = a.querySelector('.bs-sh__info');
                const tops = [...info.querySelectorAll('.bs-sh__logo,.bs-sh__badge:not(.hide),.bs-sh__meta')].filter(e => e.offsetHeight).map(e => e.getBoundingClientRect().top);
                const tn = [...document.querySelectorAll('.bs-tn__i')].map(e => e.getBoundingClientRect().bottom);
                return { top: Math.round(Math.min.apply(null, tops)), menu: Math.round(Math.max.apply(null, tn.concat([0]))), badge: !!a.querySelector('.bs-sh__badge:not(.hide)'), rows: a.querySelectorAll('.items-line').length,
                    hidden: document.body.classList.contains('bs-tn-hide') };
            });
            const m1 = rep.mineRow = await top();
            await shot('01-mine-row');
            if (!m1.badge) report.warnings.push(name + ' №1: у фильма в «Моём» нет значка «ТОП 10» — худший случай не проверен');
            if (m1.top < 0) fail(name + ' №1: «Моё» — текст афиши выше экрана (' + m1.top + ' px)');
            if (!m1.hidden && m1.top < m1.menu + 4) fail(name + ' №1: «Моё» — текст афиши под меню (' + m1.top + ' < ' + m1.menu + ')');
            await key('ArrowUp', 900);
            const c3 = await ctrl(), m2 = rep.mineMenu = await top();
            await shot('01-mine-menu');
            if (c3 !== 'bs_stream_top') fail(name + ' №3: «Моё» с одним рядом — «вверх» не в меню (' + c3 + ')');
            if (m2.top < m2.menu + 4) fail(name + ' №1: «Моё», фокус в меню — текст афиши под меню (верх ' + m2.top + ' px, низ меню ' + m2.menu + ' px)');
        }

        // №8: сетка «Еще» (category_full), тема ×1.2
        await page.evaluate(() => Lampa.Activity.push({ url: 'movie/now_playing', title: 'Сейчас смотрят', component: 'category_full', source: 'tmdb', page: 1 }));
        const grid = await page.waitForFunction(() => document.querySelectorAll('.activity--active .card').length > 8, null, { timeout: 30000 }).then(() => true, () => false);
        if (!grid) report.warnings.push(name + ' №8: сетка «Еще» не загрузилась — не проверено');
        else {
            await page.waitForTimeout(1500);
            if (await ctrl() === 'bs_stream_top') await key('ArrowDown', 900);
            const gm = () => page.evaluate(() => {
                const a = document.querySelector('.activity--active'), f = a.querySelector('.card.focus');
                if (!f) return null;
                const R = e => e.getBoundingClientRect(), fv = f.querySelector('.card__view'), v = R(fv);
                // рамка фокуса — слой ::after постера (у ядра — на .5em снаружи), с ростом постера
                const ring = Math.max(0, -parseFloat(getComputedStyle(fv, '::after').left) || 0) * (v.width / (fv.offsetWidth || v.width));
                const fr = { l: v.left - ring, t: v.top - ring, r: v.right + ring, b: v.bottom + ring };
                const vs = [...a.querySelectorAll('.card')].filter(c => c !== f).map(c => R(c.querySelector('.card__view'))).filter(r => r.bottom > 0 && r.top < innerHeight);
                const hit = vs.filter(r => r.left < fr.r && r.right > fr.l && r.top < fr.b && r.bottom > fr.t).length;
                const row = vs.filter(r => Math.abs(r.top - v.top) < v.height / 2 || Math.abs(r.bottom - v.bottom) < v.height / 2);
                const tt = f.querySelector('.card__title');
                return { hit, l: Math.round(Math.min.apply(null, row.map(r => r.left).concat([fr.l]))), r: Math.round(Math.max.apply(null, row.map(r => r.right).concat([fr.r]))),
                    title: tt && tt.offsetHeight ? Math.round(R(tt).top - v.bottom) : null };
            });
            await key('ArrowRight', 900);
            const g1 = rep.grid = await gm();
            await shot('08-grid');
            const cols = await page.evaluate(() => { const g = document.querySelector('.activity--active .mapping--grid, .activity--active .category-full'), m = g && /cols--(\d+)/.exec(g.className); return m ? +m[1] : 6; });
            for (let i = 0; i < cols - 2; i++) await key('ArrowRight', 300);    // до последней карточки первого ряда
            await page.waitForTimeout(600);
            const g2 = rep.gridEnd = await gm();
            await shot('08-grid-end');
            [g1, g2].forEach((g, i) => {
                const w = i ? 'в конце ряда' : 'вторая карточка';
                if (!g) return fail(name + ' №8: сетка «Еще» — нет карточки в фокусе (' + w + ')');
                if (g.hit) fail(name + ' №8: сетка «Еще», ' + w + ' — карточка в фокусе наезжает на ' + g.hit + ' соседних');
                if (g.r > SR + 1 || g.l < SL - 2) fail(name + ' №8: сетка «Еще», ' + w + ' — ряд вне безопасной зоны (' + g.l + '…' + g.r + ', зона ' + Math.round(SL) + '…' + Math.round(SR) + ')');
                if (g.title !== null && g.title < 0) fail(name + ' №8: сетка «Еще», ' + w + ' — постер в фокусе закрывает своё название (' + g.title + ' px)');
            });
        }
    } finally {
        await bctx.close();
    }
}
// Замечания тестера 2.4.22, вторая часть (2.4.23), 1920×1080 и 1280×720, номера — из его отчёта: №14 — «Смотреть» с афиши,
// на заставке поиска «Назад» — сразу главная и фокус на «Смотреть»; №17 — закладка на афише и в карточке ставится сразу, с
// сообщением; №15 — «Трейлер» сразу включает лучший трейлер, без списка YouTube; №18 — у «Все серии» и «Источника» нет полосы
// другого фона у левого края; №22 — «Мои сервисы»: текст не отмеченных плиток ≥ 4.5 : 1; №23 — «Турецкие» → год: нет пустой
// полосы под заголовком; №21 — широкий логотип на афише не мельче ~1.8em. №11, №16, №19 — в tests/run.cjs.
// Части — флаг --part <№>[,<№>] (по умолчанию все). --qa2423-only
const QA_PART = (() => { const i = process.argv.indexOf('--part'); return i > 0 ? process.argv[i + 1].split(',') : null; })();
const qaPart = n => !QA_PART || QA_PART.includes(String(n));
async function streamQa2423(width) {
    const height = width === 1920 ? 1080 : 720, name = '«Стрим» тестер 2.4.23 ' + width + '×' + height, minPx = width === 1920 ? 28 : 19;
    const bctx = await browser.newContext({ viewport: { width, height }, locale: 'ru-RU' });
    const page = await bctx.newPage();
    page.on('pageerror', e => { const s = String(e.stack || e.message); if (OURS.test(s)) report.ourErrors.push(s.split('\n').slice(0, 3).join(' | ')); });
    const rep = report['streamQa2423_' + width] = {};
    const shot = async n => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'qa2423-' + n + '-' + width + '.png') }); };
    const ctrl = () => page.evaluate(() => (Lampa.Controller.enabled() || {}).name || '');
    const key = async (k, ms) => { await page.keyboard.press(k); await page.waitForTimeout(ms === undefined ? 700 : ms); };
    const stack = () => page.evaluate(() => Lampa.Activity.all().map(a => a.component).join(','));
    const focusTxt = () => page.evaluate(() => { const f = [...document.querySelectorAll('.activity--active .focus, .bs-tn .focus')].pop(); return f ? { cls: String(f.className), t: f.textContent.replace(/\s+/g, ' ').trim().slice(0, 40) } : null; });
    // цвет точек снимка экрана: снимок — в картинку на странице, оттуда getImageData
    const pixels = async pts => { const b64 = (await page.screenshot()).toString('base64'); return page.evaluate(([src, pts]) => new Promise(ok => { const im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0); ok(pts.map(p => [...g.getImageData(p[0], p[1], 1, 1).data].slice(0, 3))); }; im.src = 'data:image/png;base64,' + src; }), [b64, pts]); };
    // контраст текста плитки: самые светлые точки (буквы) к фону у края плитки — по снимку (с наложенными слоями, как видит человек)
    const tileContrast = async sel => { const b64 = (await page.screenshot()).toString('base64'); return page.evaluate(([src, sel]) => new Promise(ok => { const im = new Image(); im.onload = () => {
        const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0);
        const lin = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }, L = p => 0.2126 * lin(p[0]) + 0.7152 * lin(p[1]) + 0.0722 * lin(p[2]);
        ok([...document.querySelectorAll(sel)].map(t => {
            // вариант A (2026-12-05): у сервиса — логотип (загрузился) или название; у подборки и раздела — название
            const mk = (t.classList.contains('bs-svp__t--lg') && t.querySelector('img')) || t.querySelector('.bs-svp__n');
            const r = t.getBoundingClientRect(), n = mk.getBoundingClientRect(), d = g.getImageData(Math.round(n.left), Math.round(n.top), Math.max(1, Math.round(n.width)), Math.max(1, Math.round(n.height))).data;
            let hi = 0; for (let i = 0; i < d.length; i += 4) hi = Math.max(hi, L([d[i], d[i + 1], d[i + 2]]));
            const bg = L([...g.getImageData(Math.round(r.left + 8), Math.round(r.top + r.height / 2), 1, 1).data]);
            return { svc: t.getAttribute('data-svc'), on: t.classList.contains('bs-svp__t--on'), bg: Math.round(bg * 1000) / 1000, cr: Math.round((Math.max(hi, bg) + 0.05) / (Math.min(hi, bg) + 0.05) * 100) / 100 };
        }));
    }; im.src = 'data:image/png;base64,' + src; }), [b64, sel]); };
    const home = async () => {
        for (let i = 0; i < 6 && (await stack()).indexOf(',') > 0; i++) await key('Backspace', 1200);
        await page.waitForFunction(() => document.querySelectorAll('.activity--active .card').length > 3, null, { timeout: 30000 }).catch(() => {});
    };
    try {
        await page.addInitScript(() => { try {
            if (sessionStorage.getItem('bs_qa2423')) return;
            sessionStorage.setItem('bs_qa2423', '1');
            localStorage.setItem('bs_gh_update', 'false'); localStorage.setItem('bs_look_asked', '1'); localStorage.removeItem('bs_upd'); localStorage.setItem('bs_beta', 'true'); localStorage.setItem('bs_home_style', 'stream');
            localStorage.setItem('bs_svc_mig1', '1'); localStorage.setItem('bs_svc_tab', 'all');
        } catch (e) {} });
        await page.addInitScript(css => { document.addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = css; document.head.appendChild(e); }); }, PLUGIN_SCALE);
        await page.goto(base + 'index.html');
        const up = await page.waitForFunction(() => document.querySelectorAll('.activity--active .card').length > 3 && !!document.querySelector('.activity--active .bs-sh__btn--main'), null, { timeout: 90000 }).then(() => true, () => false);
        if (!up) return report.warnings.push(name + ': главная не появилась за 90 с — не проверено');
        await page.waitForTimeout(4000);

        // №14: «Смотреть» на афише → заставка поиска источника → «Назад»: главная (одна активность), фокус на «Смотреть»
        if (qaPart(14)) {
            if (await ctrl() !== 'bs_stream_bill') report.warnings.push(name + ' №14: на старте фокус не на афише (' + await ctrl() + ')');
            const f0 = await focusTxt();
            if (!f0 || !/bs-sh__btn--main/.test(f0.cls)) report.warnings.push(name + ' №14: на старте фокус не на «Смотреть» (' + (f0 && f0.t) + ')');
            await key('Enter', 300);
            const veil = await page.waitForFunction(() => !!document.querySelector('.bs-veil'), null, { timeout: 20000 }).then(() => true, () => false);
            if (!veil) report.warnings.push(name + ' №14: заставка поиска источника не появилась — «Назад» с неё не проверен');
            else {
                await page.waitForTimeout(1200);
                await key('Backspace', 2500);
                const r14 = rep.watchCancel = { stack: await stack(), ctrl: await ctrl(), focus: await focusTxt() };
                await shot('14-watch-cancel');
                if (r14.stack !== 'main') fail(name + ' №14: «Смотреть» с афиши, «Назад» на заставке — не главная, а ' + r14.stack + ' (нужен второй «Назад»)');
                else if (r14.ctrl !== 'bs_stream_bill' || !r14.focus || !/bs-sh__btn--main/.test(r14.focus.cls)) fail(name + ' №14: после отмены на главной фокус не на «Смотреть» (' + r14.ctrl + ', ' + (r14.focus && r14.focus.t) + ')');
            }
            await home();
        }
        // №17: закладка — и на афише, и в карточке «В список» ставится сразу, с коротким сообщением (не меню «Избранное» ядра)
        if (qaPart(17)) {
            const c17 = await page.evaluate(() => new Promise(ok => BSStream._top10('movie', r => ok(r && r[0] ? { id: r[0].id, title: r[0].title } : null))));
            const noty = () => page.evaluate(() => [...document.querySelectorAll('.noty.noty--visible')].map(n => n.textContent.trim()).join(' | '));
            const clear = () => page.evaluate(() => document.querySelectorAll('.noty').forEach(n => n.classList.remove('noty--visible')));
            const booked = id => page.evaluate(i => { try { return !!Lampa.Favorite.check({ id: i }).book; } catch (e) { return null; } }, id);
            // афиша
            await clear();
            const hb = await page.evaluate(() => { const b = [...document.querySelectorAll('.activity--active .bs-sh__btn--ic')].find(e => /В спис/.test((e.parentNode.textContent || ''))); if (!b) return false; Lampa.Controller.collectionFocus(b, document.querySelector('.activity--active .bs-sh__btns') || document.querySelector('.activity--active')); return b.classList.contains('focus'); });
            if (!hb) report.warnings.push(name + ' №17: на афише нет «В список» в фокусе — афиша не проверена');
            else {
                const was = c17 && await booked(c17.id);
                await key('Enter', 600);
                const n1 = rep.heroBookNoty = await noty(), now = c17 && await booked(c17.id);
                if (c17 && now === was) fail(name + ' №17: «В список» на афише не поменял закладку');
                if (!/спис(ок|ка)/i.test(n1)) fail(name + ' №17: «В список» на афише — нет короткого сообщения (' + n1 + ')');
                await key('Enter', 600);                                     // вернуть как было
            }
            // карточка
            if (!c17) report.warnings.push(name + ' №17: нет фильма топа — карточка не проверена');
            else {
                await page.evaluate(c => Lampa.Activity.push({ url: '', component: 'full', id: c.id, method: 'movie', card: c, source: 'tmdb' }), c17);
                const ok = await page.waitForFunction(() => !!document.querySelector('.activity--active .bs-sf .full-start-new__buttons'), null, { timeout: 30000 }).then(() => true, () => false);
                if (!ok) report.warnings.push(name + ' №17: карточка не открылась — не проверено');
                else {
                    await page.waitForTimeout(1500); await clear();
                    const before = await booked(c17.id);
                    const fb = await page.evaluate(() => {
                        const vis = e => e.offsetWidth > 0 && e.offsetHeight > 0;
                        const b = [...document.querySelectorAll('.activity--active .full-start-new__buttons .bs-sf-book, .activity--active .full-start-new__buttons .button--book')].filter(vis)[0];
                        if (!b) return null;
                        Lampa.Controller.collectionFocus(b, document.querySelector('.activity--active .full-start-new'));
                        return { cls: String(b.className), n: [...document.querySelectorAll('.activity--active .full-start-new__buttons .bs-sf-book, .activity--active .full-start-new__buttons .button--book')].filter(vis).length };
                    });
                    if (!fb) fail(name + ' №17: на карточке нет видимой кнопки закладки');
                    else {
                        if (fb.n !== 1) fail(name + ' №17: на карточке видимых кнопок закладки ' + fb.n + ' (нужна одна)');
                        await key('Enter', 800);
                        const r17 = rep.cardBook = { btn: fb.cls, menu: await page.evaluate(() => document.body.classList.contains('selectbox--open')), booked: await booked(c17.id), noty: await noty() };
                        await shot('17-card-book');
                        if (r17.menu) { fail(name + ' №17: закладка в карточке открыла меню «Избранное» ядра, а не поставила «В список» сразу'); await key('Backspace', 800); }
                        else {
                            if (r17.booked === before) fail(name + ' №17: закладка в карточке не поменяла «В список»');
                            if (!/спис(ок|ка)/i.test(r17.noty)) fail(name + ' №17: закладка в карточке — нет короткого сообщения (' + r17.noty + ')');
                            await key('Enter', 800);
                            if (await booked(c17.id) !== before) fail(name + ' №17: второе нажатие закладки в карточке не убрало «В список»');
                        }
                    }
                }
                await home();
            }
        }
        // №15: «Трейлер» у фильма с несколькими трейлерами — сразу лучший (русский, официальный «Трейлер», новый), без списка YouTube
        if (qaPart(15)) {
            const film = { id: 693134, title: 'Дюна: Часть вторая', release_date: '2024-02-27' };   // у неё много трейлеров
            await page.evaluate(c => Lampa.Activity.push({ url: '', component: 'full', id: c.id, method: 'movie', card: c, source: 'tmdb' }), film);
            const ok = await page.waitForFunction(() => { const b = document.querySelector('.activity--active .bs-sf .full-start-new__buttons'); return !!b && typeof b.bsTrailer === 'function'; }, null, { timeout: 30000 }).then(() => true, () => false);
            if (!ok) report.warnings.push(name + ' №15: карточка с трейлерами не открылась — не проверено');
            else {
                await page.waitForTimeout(1000);
                const r15 = rep.trailer = await page.evaluate(() => {
                    const cont = document.querySelector('.activity--active .bs-sf .full-start-new__buttons'), P = Lampa.Player, was = P.play, wl = P.playlist, got = [];
                    P.play = a => got.push({ url: a && a.url, title: a && a.title, code: a && a.code }); P.playlist = () => {};
                    try { cont.bsTrailer(); } finally { P.play = was; P.playlist = wl; }
                    const open = document.body.classList.contains('selectbox--open');
                    if (open) { try { Lampa.Select.close(); } catch (e) {} }
                    return { list: open, played: got };
                });
                if (r15.list) fail(name + ' №15: «Трейлер» открыл список YouTube вместо лучшего трейлера');
                else if (r15.played.length !== 1) fail(name + ' №15: «Трейлер» не включил трейлер (' + JSON.stringify(r15.played) + ')');
                else if (r15.played[0].code && r15.played[0].code !== 'ru') report.warnings.push(name + ' №15: включён не русский трейлер (' + r15.played[0].code + ')');
                await page.evaluate(() => Lampa.Controller.toggle('content'));
            }
            await home();
        }
        // №18: «Все серии» и «Источник» — у левого края нет полосы другого фона (поле невидимого меню Lampa ~40 px)
        if (qaPart(18)) {
            const tv = { id: 1396, name: 'Во все тяжкие', original_name: 'Breaking Bad', first_air_date: '2008-01-20', number_of_seasons: 5 };
            for (const [comp, title, sel] of [['bs_stream_episodes', 'Все серии', '.bs-se__season:not(.bs-se__src)'], ['bs_stream_source', 'Источник', '.bs-se__title']]) {
                await page.evaluate(([c, t, card]) => Lampa.Activity.push({ url: '', title: t, component: c, card, bs_s: 2, bs_e: 1, page: 1 }), [comp, title, tv]);
                const ok = await page.waitForFunction(s => !!document.querySelector('.activity--active ' + s), sel, { timeout: 20000 }).then(() => true, () => false);
                if (!ok) { report.warnings.push(name + ' №18: «' + title + '» не открылся — не проверен'); await home(); continue; }
                await page.waitForTimeout(1200);
                const g = await page.evaluate(() => { const l = document.querySelector('.activity--active .bs-se__left').getBoundingClientRect(); return { l: Math.round(l.left), r: Math.round(l.right) }; });
                const y = Math.round(height / 2), px = await pixels([[1, y], [Math.max(2, g.l - 2), y], [g.l + 20, y], [1, 10]]);
                const r18 = rep['edge_' + comp] = { panel: g, px };
                await shot('18-' + comp);
                const d = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));
                if (g.l > 1 && (d(px[0], px[2]) > 6 || d(px[1], px[2]) > 6)) fail(name + ' №18: «' + title + '» — у левого края полоса другого фона (0…' + g.l + ' px: rgb(' + px[0] + '), панель rgb(' + px[2] + '))');
                await home();
            }
        }
        // №22: окно «Мои сервисы» — текст не отмеченных плиток читается (контраст ≥ 4.5 : 1), отмеченные заметно ярче
        if (qaPart(22)) {
            await page.evaluate(() => BSStream._svc.pick());
            const ok = await page.waitForFunction(() => document.querySelectorAll('.bs-svp .bs-svp__t').length > 5, null, { timeout: 10000 }).then(() => true, () => false);
            if (!ok) report.warnings.push(name + ' №22: окно «Мои сервисы» не открылось — не проверено');
            else {
                await page.evaluate(() => { const f = document.querySelector('.bs-svp .bs-svp__done'); Lampa.Controller.collectionFocus(f, document.querySelector('.bs-svp')); });
                await page.waitForTimeout(500);
                const t22 = rep.picker = await tileContrast('.bs-svp .bs-svp__t:not(.focus)');
                await shot('22-picker');
                const off = t22.filter(x => !x.on), on = t22.filter(x => x.on);
                off.filter(x => x.cr < 4.5).forEach(x => fail(name + ' №22: «Мои сервисы» — у не отмеченной плитки «' + x.svc + '» контраст текста ' + x.cr + ' : 1 (нужно ≥ 4.5)'));
                // отмеченные и не отмеченные различимы: фон отмеченной того же сервиса ярче (сравниваем тот же сервис, отметив его)
                const id0 = off[0] && off[0].svc;
                if (id0) {
                    await page.evaluate(id => document.querySelector('.bs-svp [data-svc="' + id + '"]').classList.add('bs-svp__t--on'), id0);
                    await page.waitForTimeout(400);
                    const a = (await tileContrast('.bs-svp [data-svc="' + id0 + '"]'))[0];
                    await page.evaluate(id => document.querySelector('.bs-svp [data-svc="' + id + '"]').classList.remove('bs-svp__t--on'), id0);
                    if (!(a.bg > off[0].bg * 1.5)) fail(name + ' №22: «Мои сервисы» — отмеченная плитка «' + id0 + '» не заметно ярче не отмеченной (фон ' + a.bg + ' / ' + off[0].bg + ')');
                }
                if (!on.length) report.warnings.push(name + ' №22: нет отмеченных плиток без фокуса');
                await key('Backspace', 600);
            }
        }
        // №23: «Турецкие» → год (меню сверху): под заголовком «2026» нет пустой полосы до фильтров; фильтры и сетка не наезжают
        if (qaPart(23)) {
            await page.evaluate(() => Lampa.Activity.push({ url: '', title: 'Турецкие сериалы', component: 'bs_turk_grid', bs_f: { year: String(new Date().getFullYear()), sort: 'pop' }, page: 1 }));
            const ok = await page.waitForFunction(() => !!document.querySelector('.activity--active .bs-tk--grid .bs-tk__fchip') && !!document.querySelector('.activity--active .bs-tk__pcard'), null, { timeout: 30000 }).then(() => true, () => false);
            if (!ok) report.warnings.push(name + ' №23: сетка «Турецких» с годом не открылась — не проверено');
            else {
                await page.waitForTimeout(1500);
                const g23 = rep.turkYear = await page.evaluate(() => {
                    const a = document.querySelector('.activity--active'), R = s => { const e = a.querySelector(s); return e ? e.getBoundingClientRect() : null; };
                    const t = R('.bs-tk__gtitle'), c = R('.bs-tk__fchip'), p = R('.bs-tk__pcard .bs-tk__pth'), tn = [...document.querySelectorAll('.bs-tn__i')].map(e => e.getBoundingClientRect().bottom);
                    return { title: a.querySelector('.bs-tk__gtitle').textContent, tTop: Math.round(t.top), tBot: Math.round(t.bottom), cTop: Math.round(c.top), cBot: Math.round(c.bottom), pTop: p ? Math.round(p.top) : null, menu: Math.round(Math.max.apply(null, tn.concat([0]))), tn: document.body.classList.contains('bs-tn-on') };
                });
                await shot('23-turk-year');
                // 2.4.23 H: названия под постерами — длинное слово не режется сбоку без многоточия («Сердцебиени»)
                // (text-overflow в -webkit-box с line-clamp многоточия сбоку не рисует — проверено снимком; считаем любую ширину сверх подписи)
                // плюс одно заведомо длинное слово в первой плитке — как «Сердцебиение» при 1280
                const cut = rep.turkTitles = await page.evaluate(() => { const p = [...document.querySelectorAll('.activity--active .bs-tk__pt')]; if (p[0]) p[0].textContent = 'Сердцебиениесердцебиение'; return p.filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent + ' +' + (e.scrollWidth - e.clientWidth) + 'px'); });
                if (cut.length) fail(name + ' H (2.4.23): «Турецкие» — названия обрезаны сбоку без многоточия: ' + cut.slice(0, 5).join(', '));
                const maxGap = Math.round(width / 48);
                if (!g23.tn) report.warnings.push(name + ' №23: меню сверху выключено — полоса не проверена');
                else {
                    if (g23.cTop - g23.tBot > maxGap) fail(name + ' №23: «Турецкие» → год: пустая полоса ' + (g23.cTop - g23.tBot) + ' px между «' + g23.title + '» и фильтрами (нужно ≤ ' + maxGap + ')');
                    if (g23.cTop - g23.tBot < 4) fail(name + ' №23: фильтры наезжают на заголовок (' + (g23.cTop - g23.tBot) + ' px)');
                    if (g23.tTop < g23.menu) fail(name + ' №23: заголовок под меню (' + g23.tTop + ' < ' + g23.menu + ')');
                    // 2.4.23 I: год-заголовок не вплотную к меню — воздух ≥ ~0.8em подписи (≥ width/96: 20 px при 1920, 13 при 1280)
                    else if (g23.tTop - g23.menu < Math.round(width / 96)) fail(name + ' I (2.4.23): заголовок «' + g23.title + '» в ' + (g23.tTop - g23.menu) + ' px от меню (нужно ≥ ' + Math.round(width / 96) + ')');
                    if (g23.pTop !== null && g23.pTop < g23.cBot + 8) fail(name + ' №23: постеры наезжают на фильтры (' + g23.pTop + ' < ' + (g23.cBot + 8) + ')');
                }
            }
            await home();
        }
        // №21: широкий тонкий логотип (как «ЧЕЛОВЕК ИЗ СТАЛИ», 16 : 1) на афише — не мельче ~1.8em (≥ 40 px при 1920, ≥ 27 при 1280)
        // и не шире колонки текста афиши. Логотип-картинка — через ту же память логотипов (BSStream._logoImg), в блок как у афиши
        if (qaPart(21)) {
            const m21 = rep.wideLogo = await page.evaluate(async () => {
                if (typeof BSStream._logoImg !== 'function') return { err: 'нет BSStream._logoImg' };
                const c = document.createElement('canvas'); c.width = 1600; c.height = 100;
                const g = c.getContext('2d'); g.fillStyle = '#fff'; g.font = 'bold 84px sans-serif'; g.fillText('ЧЕЛОВЕК ИЗ СТАЛИ', 8, 86);
                const im = BSStream._logoImg(c.toDataURL('image/png'));
                await new Promise(ok => { if (im.bsReady) ok(); else im.bsWait.push(ok); });
                const info = document.querySelector('.activity--active .bs-sh__info'), real = info && info.querySelector('.bs-sh__logo');
                if (!real) return { err: 'нет блока логотипа афиши' };
                const lg = real.cloneNode(false); lg.className = real.className.replace(/bs-sh__logo--now/, '') + ' bs-sh__logo--img'; lg.style.position = 'absolute'; lg.style.visibility = 'hidden';
                real.parentNode.insertBefore(lg, real); lg.appendChild(im);
                const r = im.getBoundingClientRect(), ir = info.getBoundingClientRect();
                const out = { h: Math.round(r.height), w: Math.round(r.width), right: Math.round(r.right), infoR: Math.round(ir.right), box: Math.round(lg.getBoundingClientRect().height) };
                lg.parentNode.removeChild(lg);
                return out;
            });
            const min = Math.round(width / 48);
            if (m21.err) fail(name + ' №21: ' + m21.err);
            else {
                if (m21.h < min) fail(name + ' №21: широкий логотип 16 : 1 на афише — ' + m21.h + ' px в высоту (нужно ≥ ' + min + ')');
                if (m21.right > m21.infoR + 1 || m21.right > width * 0.6) fail(name + ' №21: широкий логотип шире колонки афиши (до ' + m21.right + ' px, колонка до ' + m21.infoR + ')');
                if (m21.h > m21.box + 1) fail(name + ' №21: логотип выше своего блока (' + m21.h + ' > ' + m21.box + ')');
            }
        }
        // тестер 2.4.23 №3: «Во все тяжкие» → «Все серии» → вниз на «Сезон 2», ОК → вниз до «Источник ▾» (через сезоны 3, 4, 5), ОК —
        // «Источник» про 2 сезон, а не про 5
        if (qaPart(3)) {
            const tv = { id: 1396, name: 'Во все тяжкие', original_name: 'Breaking Bad', first_air_date: '2008-01-20', number_of_seasons: 5 };
            // как человек: карточка сериала (сезоны в данных карточки) → «Все серии»
            await page.evaluate(c => Lampa.Activity.push({ url: '', component: 'full', id: c.id, method: 'tv', card: c, source: 'tmdb' }), tv);
            const eps = await page.waitForFunction(() => !!document.querySelector('.activity--active .bs-sf-eps'), null, { timeout: 30000 }).then(() => true, () => false);
            if (eps) { await page.waitForTimeout(800); await page.evaluate(() => Lampa.Utils.trigger(document.querySelector('.activity--active .bs-sf-eps'), 'hover:enter')); }
            const ok = eps && await page.waitForFunction(() => document.querySelectorAll('.activity--active .bs-se__seasons .bs-se__season').length >= 5 && !!document.querySelector('.activity--active .bs-se__ep'), null, { timeout: 20000 }).then(() => true, () => false);
            if (!ok) report.warnings.push(name + ' №3 (2.4.23): «Все серии» с 5 сезонами не открылись — не проверено');
            else {
                await page.waitForTimeout(1000);
                const f0 = await focusTxt();
                if (!f0 || !/Сезон 1/.test(f0.t)) report.warnings.push(name + ' №3 (2.4.23): фокус на старте не на «Сезон 1» (' + (f0 && f0.t) + ')');
                await key('ArrowDown', 600); await key('Enter', 800);
                for (let i = 0; i < 4; i++) await key('ArrowDown', 400);
                await page.waitForTimeout(1500);
                const f1 = await focusTxt();
                if (!f1 || !/Источник/.test(f1.t)) report.warnings.push(name + ' №3 (2.4.23): не дошли до «Источник ▾» (' + (f1 && f1.t) + ')');
                await key('Enter', 1500);
                const sub = rep.srcS2 = await page.evaluate(() => { const a = document.querySelector('.activity--active .bs-sx .bs-se__sub'); return a ? a.textContent : ''; });
                await shot('3-src-s2');
                if (!sub) fail(name + ' №3 (2.4.23): «Источник» не открылся');
                else if (!/2 сезон, 1 серия/.test(sub)) fail(name + ' №3 (2.4.23): ОК на «Сезон 2», «Источник» — «' + sub + '» (нужно «2 сезон, 1 серия»)');
            }
            await home();
        }
        // 2.4.23 D: подпись плитки поиска — год не обрезан на полуслове («201») и не вылезает за плитку; длинное — с многоточием
        if (qaPart(24)) {
            await page.evaluate(() => Lampa.Activity.push({ url: '', title: 'Поиск', component: 'bs_stream_search', bs_q: 'дюна', page: 1 }));
            const got = await page.waitForFunction(() => document.querySelectorAll('.activity--active .bs-ss__tile').length >= 9, null, { timeout: 30000 }).then(() => true, () => false);
            if (!got) report.warnings.push(name + ' D (2.4.23): поиск «дюна» не дал 9 плиток — не проверено');
            else {
                await page.waitForTimeout(6000);
                const bad = rep.ssMeta = await page.evaluate(() => [...document.querySelectorAll('.activity--active .bs-ss__tile')].map(t => {
                    const n = t.querySelector('.bs-ss__name'), y = t.querySelector('.bs-ss__yr'), r = t.getBoundingClientRect(), nr = n.getBoundingClientRect(), yr = y && y.getBoundingClientRect();
                    const yIn = !yr || yr.bottom <= nr.bottom + 1;            // год в видимых строках (иначе он за многоточием)
                    const out = [];
                    if (n.scrollWidth > n.clientWidth + 1) out.push('строка шире подписи на ' + (n.scrollWidth - n.clientWidth) + ' px (обрезана без многоточия)');
                    if (yr && yIn && yr.right > r.right - 2) out.push('год за краем плитки на ' + Math.round(yr.right - r.right + 2) + ' px');
                    if (yr && yIn && yr.right > nr.right + 1) out.push('год шире подписи на ' + Math.round(yr.right - nr.right) + ' px');
                    if (yr && yIn && yr.height > 0 && y.getClientRects().length > 1) out.push('год разорван на две строки');
                    return out.length ? n.textContent + ': ' + out.join(', ') : '';
                }).filter(Boolean));
                await shot('24-ss-meta');
                if (bad.length) fail(name + ' D (2.4.23): подпись плиток поиска — ' + bad.join('; '));
            }
            await home();
        }
        // 2.4.23 G: «Турецкие» → поиск — сетка не прыгает, когда приходит «Найдено: N» (класс bs-tk--sub — пока есть запрос)
        if (qaPart(25)) {
            await page.evaluate(() => {
                window.__tkTops = [];
                const tick = () => { const w = document.querySelector('.activity--active .bs-tk__gwrap'); if (w) { const t = w.offsetTop;   /* место в разметке: выезд экрана (transform) не считается */ if (window.__tkTops[window.__tkTops.length - 1] !== t) window.__tkTops.push(t); } if (window.__tkTops.length < 50) window.__tkRaf = requestAnimationFrame(tick); };
                window.__tkRaf = requestAnimationFrame(tick);
                Lampa.Activity.push({ url: '', title: 'Турецкие сериалы', component: 'bs_turk_grid', bs_q: 'aşk', page: 1 });
            });
            const ok = await page.waitForFunction(() => !!document.querySelector('.activity--active .bs-tk__pcard') && /Найдено/.test((document.querySelector('.activity--active .bs-tk__gsub') || {}).textContent || ''), null, { timeout: 30000 }).then(() => true, () => false);
            if (!ok) report.warnings.push(name + ' G (2.4.23): поиск в «Турецких» не дал результатов — не проверено');
            else {
                await page.waitForTimeout(1000);
                const tops = rep.turkSearchTops = await page.evaluate(() => { cancelAnimationFrame(window.__tkRaf); return window.__tkTops; });
                await shot('25-turk-search');
                if (tops.length > 1) fail(name + ' G (2.4.23): «Турецкие» → поиск: сетка сдвинулась при ответе (offsetTop ' + tops.join(' → ') + ' px)');
            }
            await home();
        }
        // 2.4.23 J: полоса слева (bs_stream_topnav=false) — тень панели «Все серии» (.bs-se__left box-shadow) её фон не закрашивает
        if (qaPart(26)) {
            await page.evaluate(() => { localStorage.setItem('bs_stream_topnav', 'false'); });
            await page.reload();
            const up = await page.waitForFunction(() => document.querySelectorAll('.activity--active .card').length > 3 && document.body.classList.contains('bs-stream-rail'), null, { timeout: 60000 }).then(() => true, () => false);
            if (!up) report.warnings.push(name + ' J (2.4.23): полоса слева не включилась — не проверено');
            else {
                await page.waitForTimeout(3000);
                const rw = await page.evaluate(() => { const m = document.querySelector('.menu'); return m ? Math.round(m.getBoundingClientRect().right) : 0; });
                const pts = [[Math.max(2, Math.round(rw / 2)), Math.round(height * 0.9)], [Math.max(2, rw - 4), Math.round(height * 0.5)]];
                const before = await pixels(pts);
                const tv = { id: 1396, name: 'Во все тяжкие', original_name: 'Breaking Bad', first_air_date: '2008-01-20', number_of_seasons: 5 };
                await page.evaluate(card => Lampa.Activity.push({ url: '', title: 'Все серии', component: 'bs_stream_episodes', card, bs_s: 1, bs_e: 1, page: 1 }), tv);
                const ok = await page.waitForFunction(() => !!document.querySelector('.activity--active .bs-se__left'), null, { timeout: 20000 }).then(() => true, () => false);
                if (!ok) report.warnings.push(name + ' J (2.4.23): «Все серии» не открылись — не проверено');
                else {
                    await page.waitForTimeout(1500);
                    const after = rep.railEdge = await pixels(pts), d = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));
                    await shot('26-rail-eps');
                    const bad = pts.filter((p, i) => d(before[i], after[i]) > 6);
                    if (rw < 20) report.warnings.push(name + ' J (2.4.23): полоса слева узкая (' + rw + ' px) — не проверено');
                    else if (bad.length) fail(name + ' J (2.4.23): «Все серии» закрашивают полосу слева (точка ' + bad[0] + ': было rgb(' + before[pts.indexOf(bad[0])] + '), стало rgb(' + after[pts.indexOf(bad[0])] + '))');
                }
            }
            await page.evaluate(() => { localStorage.removeItem('bs_stream_topnav'); });
            await page.reload();
            await page.waitForFunction(() => document.querySelectorAll('.activity--active .card').length > 3, null, { timeout: 60000 }).catch(() => {});
            await page.waitForTimeout(2000);
        }
    } finally {
        await bctx.close();
    }
}
// Владелец 2026-12-05 (фото ТВ, 2.4.23): много сервисов — строка вкладок уходила за правый край, капсула «Сериалы · Фильмы» в конце
// ленты обрезана («Сери…») даже с фокусом на «＋ Мои сервисы». Нужно: строка вкладок — до границы безопасной зоны (5 %), капсула —
// отдельной строкой под вкладками (слева по строке), целиком в зоне; афиша (логотип, сведения, описание, кнопки) и ряд «Топ 10»
// не налезают на эту строку и не уходят под меню; пульт: вкладки → «вниз» → капсула → «вниз» → афиша, «вверх» — обратно.
// Второй круг (ревью и тестер 2.4.24): со строкой «ТОП 10» логотип не заходит под капсулу (меню сверху и полоса слева); на
// вкладке без капсулы («Турецкие») — нет пустой полосы под вкладками; тени у краёв ленты (нет — когда всё влезает; справа —
// на старте; с двух сторон — в середине; слева — у последней) и обрезанных вкладок не видно; смена вида в капсуле; влево /
// вправо — только по своей строке; «Назад» с капсулы — как со строки вкладок.
// 1920×1080 и 1280×720. --tabs2424-only (части: --case many,two,rail,badge,badge-rail,tr,tr-rail)
const TABS_MANY = ['netflix', 'tr', 'apple', 'hbo', 'amazon', 'paramount', 'premier', 'kinopoisk', 'okko', 'disney', 'ivi', 'start'];
async function streamTabs2424(width, o) {
    const height = width === 1920 ? 1080 : 720, name = '«Стрим» вкладки 2.4.24 (' + o.tag + ') ' + width + '×' + height, minPx = width === 1920 ? 28 : 19;
    const SR = width * 0.95, SL = width * 0.05, SB = height * 0.95, start = o.start || 'netflix', mine = o.mine || TABS_MANY;
    const bctx = await browser.newContext({ viewport: { width, height }, locale: 'ru-RU' });
    const page = await bctx.newPage();
    page.on('pageerror', e => { const s = String(e.stack || e.message); if (OURS.test(s)) report.ourErrors.push(s.split('\n').slice(0, 3).join(' | ')); });
    const rep = report['streamTabs2424_' + o.tag + '_' + width] = {};
    const shot = async n => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'tabs2424-' + o.tag + '-' + n + '-' + width + '.png') }); };
    const ctrl = () => page.evaluate(() => (Lampa.Controller.enabled() || {}).name || '');
    const key = async (k, ms) => { await page.keyboard.press(k); await page.waitForTimeout(ms === undefined ? 700 : ms); };
    // раскладка: окно ленты вкладок, капсула, вкладка в фокусе, меню сверху, верх видимого текста афиши и места логотипа, низ
    // кнопок, верх ряда; тени у краёв окна; вкладки, которые край окна режет, и видны ли они
    const lay = () => page.evaluate(() => {
        const a = document.querySelector('.activity--active'), R = e => { const r = e.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom) }; };
        const vis = e => { if (!e) return false; const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05; };
        const bar = a && a.querySelector('.bs-tabs'), win = bar && (bar.querySelector('.bs-tabs__vp') || bar), sub = a && a.querySelector('.bs-tabs__sub'), f = a && a.querySelector('.bs-tab.focus');
        const tn = document.querySelector('.bs-tn__row'), info = a && a.querySelector('.bs-sh__info');
        let infoTop = null, btnB = null, logoBox = null;
        if (info) {
            const logo = info.querySelector('.bs-sh__logo--img .bs-sh__logoimg') || info.querySelector('.bs-sh__name');
            const parts = [logo].concat([...info.querySelectorAll('.bs-sh__badge:not(.hide),.bs-sh__meta,.bs-sh__descr,.bs-sh__btns')]).filter(vis);
            if (parts.length) infoTop = Math.round(Math.min.apply(null, parts.map(e => e.getBoundingClientRect().top)));
            const bt = info.querySelector('.bs-sh__btns');
            if (vis(bt)) btnB = Math.round(bt.getBoundingClientRect().bottom);
            const lb = info.querySelector('.bs-sh__logo');
            if (lb) logoBox = Math.round(lb.getBoundingClientRect().top);
        }
        const w = win ? win.getBoundingClientRect() : null;
        const rowTabs = bar ? [...bar.querySelectorAll('.bs-tabs__row .bs-tab')] : [];
        // видимая вкладка (opacity > 0), которую край окна режет: так быть не должно
        const cutShown = w ? rowTabs.filter(e => { const r = e.getBoundingClientRect(); return +getComputedStyle(e).opacity > 0.05 && r.right > w.left + 1 && r.left < w.right - 1 && (r.left < w.left - 1 || r.right > w.right + 1); }).map(e => e.getAttribute('data-tab')) : [];
        const tabsR = w ? Math.round(Math.max.apply(null, rowTabs.map(e => Math.min(e.getBoundingClientRect().right, w.right)).concat([0]))) : 0;
        const st = sub && sub.querySelector('.bs-tab'), fs = st ? parseFloat(getComputedStyle(st).fontSize) : 0;
        const rowTitle = a && [...a.querySelectorAll('.items-line__title')].filter(vis)[0];
        const fade = s => win ? +getComputedStyle(win, s).opacity : 0;
        return { bar: bar ? R(bar) : null, win: w ? R(win) : null, tabsR, sub: sub ? R(sub) : null, subFs: fs, row: a && a.querySelector('.bs-tabs__row') ? R(a.querySelector('.bs-tabs__row')) : null,
            focus: f ? Object.assign(R(f), { key: f.getAttribute('data-tab') }) : null, tn: tn ? R(tn) : null, infoTop, btnB, logoBox, rowTop: rowTitle ? Math.round(rowTitle.getBoundingClientRect().top) : null,
            fadeL: fade(':before') > 0.5, fadeR: fade(':after') > 0.5, cutShown, rank: !!(info && info.querySelector('.bs-sh__badge:not(.hide)')),
            em: parseFloat(getComputedStyle(document.body).fontSize), on: a ? [...a.querySelectorAll('.bs-tab--on')].map(e => e.getAttribute('data-tab')) : [] };
    });
    const check = (s, why, wantSub) => {
        if (!s.bar) return fail(name + ': ' + why + ' — нет строки вкладок');
        if (s.tabsR > SR + 1 || (s.win && s.win.r > SR + 1)) fail(name + ': ' + why + ' — строка вкладок за безопасной зоной справа (' + Math.max(s.tabsR, s.win ? s.win.r : 0) + ' > ' + Math.round(SR) + ')');
        if (s.win && s.win.l < SL - 2) fail(name + ': ' + why + ' — строка вкладок левее безопасной зоны (' + s.win.l + ')');
        if (s.tn && s.row && s.row.t < s.tn.b - 1) fail(name + ': ' + why + ' — вкладки под меню сверху (' + s.row.t + ' < ' + s.tn.b + ')');
        if (s.focus && (s.focus.r > SR + 1 || s.focus.l < SL - 2 || (s.win && /^tab:/.test(s.focus.key) && (s.focus.r > s.win.r + 1 || s.focus.l < s.win.l - 1)))) fail(name + ': ' + why + ' — «' + s.focus.key + '» в фокусе не целиком видна (' + s.focus.l + '…' + s.focus.r + ')');
        if (s.cutShown.length) fail(name + ': ' + why + ' — край ленты режет видимую вкладку (' + s.cutShown.join(', ') + ')');
        if (wantSub && !s.sub) return fail(name + ': ' + why + ' — нет капсулы «Сериалы · Фильмы»');
        if (!wantSub && s.sub) fail(name + ': ' + why + ' — капсула «Сериалы · Фильмы» там, где её быть не должно');
        if (s.sub) {
            if (s.sub.r > SR + 1 || s.sub.l < SL - 2) fail(name + ': ' + why + ' — капсула «Сериалы · Фильмы» не в безопасной зоне (' + s.sub.l + '…' + s.sub.r + ', зона ' + Math.round(SL) + '…' + Math.round(SR) + ')');
            if (s.win && s.sub.r > s.win.r + 1 && s.sub.t < s.win.b) fail(name + ': ' + why + ' — капсула «Сериалы · Фильмы» обрезана строкой вкладок (' + s.sub.r + ' > ' + s.win.r + ')');
            if (s.row && s.sub.t < s.row.b) fail(name + ': ' + why + ' — капсула «Сериалы · Фильмы» не отдельной строкой под вкладками (' + s.sub.t + ' < ' + s.row.b + ')');
            if (s.win && Math.abs(s.sub.l - s.win.l) > 2) fail(name + ': ' + why + ' — капсула не по левому краю строки вкладок (' + s.sub.l + ' / ' + s.win.l + ')');
            if (s.subFs && s.subFs < minPx) fail(name + ': ' + why + ' — шрифт капсулы ' + s.subFs + ' px (нужно ≥ ' + minPx + ')');
        }
        const low = s.sub || s.row, what = s.sub ? 'капсулу' : 'вкладки';
        if (low && s.logoBox !== null && s.logoBox < low.b + 4) fail(name + ': ' + why + ' — место логотипа афиши заходит под ' + what + (s.rank ? ' (со строкой «ТОП 10»)' : '') + ' (' + s.logoBox + ' < ' + low.b + ' + 4)');
        if (low && s.infoTop !== null && s.infoTop < low.b + 4) fail(name + ': ' + why + ' — афиша налезает на ' + what + ' (верх текста ' + s.infoTop + ' < ' + low.b + ')');
        // пустая полоса под вкладками (тестер 2.4.24 №4): место логотипа начинается не дальше 1.3em от нижней строки
        if (low && s.logoBox !== null && s.logoBox - low.b > s.em * 1.3) fail(name + ': ' + why + ' — пустая полоса под ' + (s.sub ? 'капсулой' : 'вкладками') + ' ' + (s.logoBox - low.b) + ' px (нужно ≤ ' + Math.round(s.em * 1.3) + ')');
        if (s.btnB !== null && s.rowTop !== null && s.btnB > s.rowTop) fail(name + ': ' + why + ' — кнопки афиши налезают на ряд под ней (' + s.btnB + ' > ' + s.rowTop + ')');
        if (s.btnB !== null && s.btnB > SB + 1) fail(name + ': ' + why + ' — кнопки афиши ниже безопасной зоны (' + s.btnB + ')');
    };
    const fades = (s, why, l, r) => { if (s.fadeL !== l || s.fadeR !== r) fail(name + ': ' + why + ' — тени у краёв ленты: слева ' + s.fadeL + ', справа ' + s.fadeR + ' (нужно ' + l + ' / ' + r + ')'); };
    const ready = (tab, kind) => page.waitForFunction(([tab, kind]) => { const a = document.querySelector('.activity--active'); return !!a && !!a.querySelector('.bs-tab--on[data-tab="tab:' + tab + '"]') && (!kind || !!a.querySelector('.bs-tab--on[data-tab="sub:' + kind + '"]')) &&
        !!a.querySelector('.bs-sh__btn--main') && a.querySelectorAll('.card').length > 3 && !document.getElementById('bs-tab-ghost') && !a.querySelector('.bs-sh__info--empty'); }, [tab, kind || ''], { timeout: 60000 }).then(() => true, () => false);
    // 2.4.25 (владелец 2026-12-05): экран меняет только ОК. Фокус простоял 1,5 с на невыбранной вкладке / виде — выбранные те же,
    // заготовки смены нет, вкладка в фокусе выглядит не так, как выбранная (заливка / цвет текста), выбранная видна
    const stay = async (why, tab, kind) => {
        await page.waitForTimeout(1500);
        const z = await page.evaluate(() => {
            const a = document.querySelector('.activity--active'), f = a && a.querySelector('.bs-tab.focus'), on = a ? [...a.querySelectorAll('.bs-tab--on')] : [];
            const st = e => { const c = getComputedStyle(e); return { bg: c.backgroundColor, c: c.color, o: +c.opacity }; };
            const onRow = on.filter(e => e !== f && (!f || e.parentNode === f.parentNode))[0];
            return { on: on.map(e => e.getAttribute('data-tab')), ghost: !!document.getElementById('bs-tab-ghost'), f: f ? Object.assign(st(f), { key: f.getAttribute('data-tab') }) : null, sel: onRow ? st(onRow) : null };
        });
        rep.stay = rep.stay || []; rep.stay.push(Object.assign({ why }, z));
        if (z.ghost || z.on.indexOf('tab:' + tab) < 0 || (kind && z.on.indexOf('sub:' + kind) < 0)) return fail(name + ': ' + why + ' — фокус простоял 1,5 с, а экран сменился (выбраны ' + z.on.join(', ') + (z.ghost ? ', идёт смена' : '') + ')');
        if (z.f && z.sel && (z.f.bg === z.sel.bg && z.f.c === z.sel.c)) fail(name + ': ' + why + ' — вкладка в фокусе и выбранная выглядят одинаково (' + z.f.bg + ' / ' + z.f.c + ')');
        if (z.sel && (z.sel.o < 0.5 || /rgba\(0, 0, 0, 0\)|transparent/.test(z.sel.bg))) fail(name + ': ' + why + ' — выбранная вкладка без отметки, пока фокус на другой (' + z.sel.bg + ', opacity ' + z.sel.o + ')');
    };
    try {
        await page.addInitScript(([list, tab, rail]) => { try {
            if (sessionStorage.getItem('bs_tabs2424')) return;
            sessionStorage.setItem('bs_tabs2424', '1');
            localStorage.setItem('bs_gh_update', 'false'); localStorage.setItem('bs_look_asked', '1'); localStorage.removeItem('bs_upd'); localStorage.setItem('bs_beta', 'true'); localStorage.setItem('bs_home_style', 'stream');
            localStorage.setItem('bs_svc_mig1', '1'); localStorage.setItem('bs_svc_tab', tab);
            localStorage.setItem('bs_svc_mine', JSON.stringify(list));
            if (rail) localStorage.setItem('bs_stream_topnav', 'false');
        } catch (e) {} }, [mine, start, !!o.rail]);
        await page.addInitScript(css => { document.addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = css; document.head.appendChild(e); }); }, PLUGIN_SCALE);
        await page.goto(base + 'index.html');
        if (!await ready(start)) return fail(name + ': главная на вкладке «' + start + '» не появилась за 60 с — не проверено');
        await page.waitForTimeout(3000);
        const hasSub = start !== 'tr' && start !== 'all';
        if (o.badge) {
            // строка «ТОП 10» у карточки афиши: номер в топе у любой карточки (S.ranks) — главную строим заново
            await page.evaluate(() => { const S = BSStream._state, real = S.ranks; S.ranks = new Proxy(real, { get: (t, k) => typeof k === 'string' && /^[tm]\d+$/.test(k) ? (t[k] || { n: 1, tv: k.charAt(0) === 't' }) : t[k] }); Lampa.Activity.replace({}); });
            await page.waitForTimeout(1500);
            if (!await ready(start)) return fail(name + ': главная после перестройки не появилась — не проверено');
            await page.waitForTimeout(2500);
        }
        let s = rep.start = await lay();
        if (o.badge && !s.rank) fail(name + ': строки «ТОП 10» на афише нет — проверка не про то');
        check(s, 'старт на афише' + (o.badge ? ' со строкой «ТОП 10»' : ''), hasSub);
        await shot('1-bill');
        if (o.layoutOnly) return;
        // 1а) тени на старте: всё влезает — нет; много сервисов — справа
        const many = mine.length > 6;
        fades(s, 'старт', false, many);
        // 2) «вверх» с афиши — на капсулу (ближайшая сверху), ещё «вверх» — на выбранную вкладку
        await key('ArrowUp', 900);
        s = await lay();
        if (await ctrl() !== 'bs_stream_tabs' || !s.focus || !/^sub:/.test(s.focus.key)) fail(name + ': «вверх» с афиши — не на капсулу (' + await ctrl() + ', ' + (s.focus && s.focus.key) + ')');
        // 2а) «вправо» / «влево» на капсуле — только по ней; со второго вида «вправо» никуда не ведёт
        await key('ArrowRight', 150);
        s = await lay();
        if (!s.focus || s.focus.key !== 'sub:movie') fail(name + ': «вправо» на капсуле — не на «Фильмы» (' + (s.focus && s.focus.key) + ')');
        await key('ArrowRight', 150);
        s = await lay();
        if (!s.focus || s.focus.key !== 'sub:movie') fail(name + ': «вправо» с последнего вида капсулы ушло со строки (' + (s.focus && s.focus.key) + ')');
        await stay('фокус на «Фильмы» в капсуле', start, 'tv');      // 2.4.25: без ОК вид не меняется
        await key('ArrowLeft', 150);
        s = await lay();
        if (!s.focus || s.focus.key !== 'sub:tv') fail(name + ': «влево» на капсуле — не на «Сериалы» (' + (s.focus && s.focus.key) + ')');
        // 2б) «Назад» с капсулы — туда же, куда «Назад» со строки вкладок (поведение «Назад» не меняли)
        await key('Backspace', 900);
        const backSub = await ctrl();
        // вернуть фокус на строку вкладок (из меню — «вниз»; с афиши — «вверх» ×2) и сравнить «Назад» с неё
        for (let i = 0; i < 4; i++) { const c = await ctrl(), z = await lay(); if (c === 'bs_stream_tabs' && z.focus && /^tab:/.test(z.focus.key)) break; await key(c === 'bs_stream_top' ? 'ArrowDown' : 'ArrowUp', 700); }
        await key('Backspace', 900);
        const backRow = await ctrl();
        rep.back = { sub: backSub, row: backRow };
        if (backSub !== backRow) fail(name + ': «Назад» с капсулы ведёт на ' + backSub + ', со строки вкладок — на ' + backRow + ' (должно быть одинаково)');
        // обратно на выбранную вкладку
        for (let i = 0; i < 5; i++) { const c = await ctrl(), z = await lay(); if (c === 'bs_stream_tabs' && z.focus && /^tab:/.test(z.focus.key)) break; await key(c === 'bs_stream_top' ? 'ArrowDown' : 'ArrowUp', 700); }
        s = await lay();
        if (!s.focus || !/^tab:/.test(s.focus.key)) return fail(name + ': не вернулись на строку вкладок (' + await ctrl() + ') — дальше не проверено');
        // 3) вправо до конца («＋ Мои сервисы»; вкладку без ОК не меняем); посередине — тени с двух сторон; на первой невыбранной
        //    вкладке фокус стоит 1,5 с — экран тот же, выбранная отмечена (снимок 2a)
        let mid = null, stayed = false;
        for (let i = 0; i < mine.length + 3; i++) {
            const a = await lay();
            if (a.focus && a.focus.key === 'tab:mine') break;
            if (!stayed && a.focus && a.focus.key !== 'tab:' + start) { stayed = true; await stay('фокус на «' + a.focus.key + '»', start); await shot('2a-focus-other'); }
            check(a, 'шаг вправо ' + (i + 1), true);
            if (a.focus && a.focus.key === 'tab:' + mine[mine.length - 2]) mid = a;
            await key('ArrowRight', 300);
        }
        await page.waitForTimeout(400);
        if (many) { if (!mid) fail(name + ': середина ленты не пройдена'); else fades(mid, 'фокус в середине ленты', true, true); }
        s = rep.last = await lay();
        if (!s.focus || s.focus.key !== 'tab:mine') fail(name + ': вправо до конца — фокус не на «＋ Мои сервисы» (' + (s.focus && s.focus.key) + ')');
        check(s, 'фокус на «＋ Мои сервисы»', true);
        fades(s, 'фокус на последней вкладке', many, false);
        await shot('2-last-tab');
        // 4) «вниз» — на капсулу (выбранный вид), «вниз» — на афишу; «вверх» — на капсулу, «вверх» — на вкладку, где был фокус
        await key('ArrowDown', 700);
        s = rep.cap = await lay();
        const c3 = await ctrl();
        if (c3 !== 'bs_stream_tabs' || !s.focus || s.focus.key !== 'sub:tv') fail(name + ': «вниз» с вкладок — не на выбранный вид капсулы (' + c3 + ', ' + (s.focus && s.focus.key) + ')');
        else { check(s, 'фокус на капсуле', true); await shot('3-capsule'); }
        await key('ArrowDown', 900);
        const c4 = await ctrl();
        if (c4 !== 'bs_stream_bill') fail(name + ': «вниз» с капсулы — не на афишу (' + c4 + ')');
        else check(await lay(), 'афиша после капсулы', true);
        await key('ArrowUp', 700);
        s = await lay();
        if (!s.focus || !/^sub:/.test(s.focus.key)) fail(name + ': «вверх» с афиши (после капсулы) — не на капсулу (' + (s.focus && s.focus.key) + ')');
        await key('ArrowUp', 700);
        s = await lay();
        if (!s.focus || s.focus.key !== 'tab:mine') fail(name + ': «вверх» с капсулы — не на вкладку, где был фокус («＋ Мои сервисы»): ' + (s.focus && s.focus.key));
        // 5) «вверх» со строки вкладок — в меню сверху (с полосой слева меню нет — фокус остаётся), «вниз» из меню — на строку
        await key('ArrowUp', 700);
        const c5 = await ctrl();
        if (!o.rail) {
            if (c5 !== 'bs_stream_top') fail(name + ': «вверх» со вкладок — не в меню сверху (' + c5 + ')');
            else {
                await key('ArrowDown', 700);
                s = await lay();
                if (!s.focus || !/^tab:/.test(s.focus.key)) fail(name + ': «вниз» из меню сверху — не на строку вкладок (' + (s.focus && s.focus.key) + ')');
            }
        } else if (c5 !== 'bs_stream_tabs') fail(name + ': полоса слева: «вверх» со вкладок ушло на ' + c5);
        // 6) смена вида в капсуле: «вниз» на капсулу, «вправо» на «Фильмы» (1,5 с — вид тот же), ОК — главная «Фильмы», фокус на капсуле
        for (let i = 0; i < 3; i++) { const z = await lay(); if (z.focus && /^sub:/.test(z.focus.key)) break; await key('ArrowDown', 600); }
        await key('ArrowRight', 300);
        await stay('фокус на «Фильмы» (шаг 6)', start, 'tv');
        await key('Enter', 300);
        if (!await ready(start, 'movie')) fail(name + ': «Фильмы» в капсуле — главная не перестроилась на фильмы');
        else {
            await page.waitForTimeout(1500);
            s = rep.movie = await lay();
            if (await ctrl() !== 'bs_stream_tabs' || !s.focus || s.focus.key !== 'sub:movie') fail(name + ': после смены вида фокус не на «Фильмы» в капсуле (' + await ctrl() + ', ' + (s.focus && s.focus.key) + ')');
            check(s, 'вид «Фильмы»', true);
        }
        // 7) вкладка «Всё»: капсулы нет, афиша под вкладками; «вниз» — на афишу
        await key('ArrowUp', 600);
        for (let i = 0; i < mine.length + 3; i++) { const a = await lay(); if (a.focus && a.focus.key === 'tab:all') break; await key('ArrowLeft', 120); }
        await stay('фокус на «Всё»', start, 'movie');
        await key('Enter', 300);
        if (!await ready('all')) fail(name + ': вкладка «Всё» не открылась');
        await page.waitForTimeout(2000);
        if (await ctrl() === 'bs_stream_tabs') await key('ArrowDown', 900);
        s = rep.all = await lay();
        if (await ctrl() !== 'bs_stream_bill') fail(name + ': «Всё» — «вниз» с вкладок не на афишу (' + await ctrl() + ')');
        check(s, '«Всё», афиша', false);
        fades(s, '«Всё»', false, many);
        await shot('4-all');
    } finally {
        await bctx.close();
    }
}
if (process.argv.includes('--tabs2424-only')) {
    const ci = process.argv.indexOf('--case'), only = ci > 0 ? process.argv[ci + 1].split(',') : null;
    const cases = [
        { tag: 'many' },
        { tag: 'two', mine: ['netflix', 'amazon'] },
        { tag: 'rail', rail: true },
        { tag: 'badge', badge: true, layoutOnly: true },
        { tag: 'badge-rail', badge: true, rail: true, layoutOnly: true },
        { tag: 'tr', start: 'tr', layoutOnly: true },
        { tag: 'tr-rail', start: 'tr', rail: true, layoutOnly: true },
        { tag: 'tr-badge', start: 'tr', badge: true, layoutOnly: true },
        { tag: 'tr-rail-badge', start: 'tr', rail: true, badge: true, layoutOnly: true },
        { tag: 'all-two', start: 'all', mine: ['netflix', 'amazon'], layoutOnly: true },
        { tag: 'all-rail', start: 'all', rail: true, layoutOnly: true }
    ].filter(c => !only || only.includes(c.tag));
    for (const w of [1920, 1280]) for (const c of cases) {
        try { await streamTabs2424(w, c); } catch (e) { fail('«Стрим» вкладки 2.4.24 (' + c.tag + ') ' + w + ': проверка упала: ' + e.message); }
    }
    if (report.ourErrors.length) fail('ошибки из наших файлов: ' + report.ourErrors.length);
    await browser.close(); server.close(); report.ok = !report.problems.length; console.log(JSON.stringify(report, null, 1)); process.exit(report.ok ? 0 : 1);
}
if (process.argv.includes('--qa2423-only')) {
    for (const w of [1920, 1280]) { try { await streamQa2423(w); } catch (e) { fail('«Стрим» тестер 2.4.23 ' + w + ': проверка упала: ' + e.message); } }
    if (report.ourErrors.length) fail('ошибки из наших файлов: ' + report.ourErrors.length);
    await browser.close(); server.close(); report.ok = !report.problems.length; console.log(JSON.stringify(report, null, 1)); process.exit(report.ok ? 0 : 1);
}
if (process.argv.includes('--qa2422-only')) {
    for (const w of [1920, 1280]) { try { await streamQa2422(w); } catch (e) { fail('«Стрим» тестер 2.4.22 ' + w + ': проверка упала: ' + e.message); } }
    if (report.ourErrors.length) fail('ошибки из наших файлов: ' + report.ourErrors.length);
    await browser.close(); server.close(); report.ok = !report.problems.length; console.log(JSON.stringify(report, null, 1)); process.exit(report.ok ? 0 : 1);
}

// «Стрим»: проверка тестировщика 2026-12-02 (21 замечание) — то, что видит человек с пультом. Новый человек, тема
// увеличивает карточку (PLUGIN_SCALE), «Стрим» виден по bs_beta. Контраст текста — по снимку экрана (фон без текста).
function decodePng(buf) {
    let p = 8, w = 0, h = 0, ct = 0;
    const idat = [];
    while (p < buf.length) {
        const len = buf.readUInt32BE(p), type = buf.toString('ascii', p + 4, p + 8), d = buf.subarray(p + 8, p + 8 + len);
        if (type === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); ct = d[9]; } else if (type === 'IDAT') idat.push(d); else if (type === 'IEND') break;
        p += 12 + len;
    }
    const bpp = ct === 6 ? 4 : 3, st = w * bpp, raw = zlib.inflateSync(Buffer.concat(idat)), out = Buffer.alloc(st * h);
    for (let y = 0; y < h; y++) {
        const f = raw[y * (st + 1)], o = y * (st + 1) + 1;
        for (let x = 0; x < st; x++) {
            const a = x >= bpp ? out[y * st + x - bpp] : 0, b = y ? out[(y - 1) * st + x] : 0, c = x >= bpp && y ? out[(y - 1) * st + x - bpp] : 0;
            let v = raw[o + x];
            if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
            else if (f === 4) { const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
            out[y * st + x] = v & 255;
        }
    }
    const pixels = [];
    for (let i = 0; i < w * h; i++) pixels.push([out[i * bpp], out[i * bpp + 1], out[i * bpp + 2]]);
    return { w, h, pixels };
}
const luminance = ([r, g, b]) => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
async function streamQa(width) {
    const height = width === 1920 ? 1080 : 720, name = '«Стрим» (проверка тестировщика) ' + width + '×' + height;
    const bctx = await browser.newContext({ viewport: { width, height }, locale: 'ru-RU' });
    const page = await bctx.newPage();
    page.on('pageerror', e => { const s = String(e.stack || e.message); if (OURS.test(s)) report.ourErrors.push(s.split('\n').slice(0, 3).join(' | ')); });
    const qa = report['streamQa_' + width] = {};
    const shot = async n => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'qa-' + n + '-' + width + '.png') }); };
    const st = () => page.evaluate(() => {
        const f = document.querySelector('.selector.focus');
        return { ctrl: (Lampa.Controller.enabled() || {}).name, comp: (Lampa.Activity.active() || {}).component, settings: document.body.classList.contains('settings--open'),
            cls: f ? String(f.className) : '', text: f ? f.textContent.trim().replace(/\s+/g, ' ').slice(0, 60) : '' };
    });
    const key = async (k, ms) => { await page.keyboard.press(k); await page.waitForTimeout(ms || 700); return st(); };
    const focusOn = sel => page.evaluate(s => { const el = document.querySelector('.activity--active ' + s); if (el) Lampa.Controller.collectionFocus(el, el.parentNode); return !!el; }, sel);
    // контраст текста: снимок области без текста (цвет прозрачный, без тени) — 95-й процентиль яркости фона
    const contrast = async sel => {
        const box = await page.evaluate(s => {
            const el = document.querySelector('.activity--active ' + s);
            if (!el || !el.offsetParent) return null;
            const r = el.getBoundingClientRect(), c = getComputedStyle(el).color.match(/\d+/g).map(Number);
            [el].concat([...el.querySelectorAll('*')]).forEach(x => { x.style.color = 'transparent'; x.style.textShadow = 'none'; x.style.borderColor = 'transparent'; });
            return { x: Math.max(0, r.left), y: Math.max(0, r.top), w: Math.min(innerWidth - Math.max(0, r.left), r.width), h: Math.min(innerHeight - Math.max(0, r.top), r.height), c };
        }, sel);
        if (!box || box.w < 2 || box.h < 2) return null;
        await page.waitForTimeout(150);
        const img = decodePng(await page.screenshot({ clip: { x: box.x, y: box.y, width: box.w, height: box.h } }));
        await page.evaluate(s => { const el = document.querySelector('.activity--active ' + s); [el].concat([...el.querySelectorAll('*')]).forEach(x => { x.style.color = ''; x.style.textShadow = ''; x.style.borderColor = ''; }); }, sel);
        const l = img.pixels.map(luminance).sort((a, b) => a - b), bg = l[Math.floor(l.length * 0.95)];
        return +((luminance(box.c) + 0.05) / (bg + 0.05)).toFixed(2);
    };
    // полоса слева: столбик у самого края экрана (значков там нет) — чёрный, фон Lampa не просвечивает
    // сколько точек полосы слева не из палитры «Стрима» (ночь #0B1326, сумерки #17213D; допуск на сглаживание)
    const railOff = async () => {
        const img = decodePng(await page.screenshot({ clip: { x: 2, y: Math.round(height * 0.1), width: 10, height: Math.round(height * 0.8) } }));
        const near = (p, c) => Math.abs(p[0] - c[0]) <= 6 && Math.abs(p[1] - c[1]) <= 6 && Math.abs(p[2] - c[2]) <= 6;
        const bad = img.pixels.filter(p => !near(p, [11, 19, 38]) && !near(p, [23, 33, 61]));
        return { off: bad.length, sample: bad.length ? bad[0].slice(0, 3).join(', ') : '' };
    };
    const railDark = async () => {
        const img = decodePng(await page.screenshot({ clip: { x: 2, y: Math.round(height * 0.1), width: 10, height: Math.round(height * 0.8) } }));
        return Math.max(...img.pixels.map(p => Math.max(p[0], p[1], p[2])));
    };
    try {
        await page.addInitScript(() => { try { localStorage.setItem('bs_gh_update', 'false'); localStorage.setItem('bs_look_asked', '1'); if (!sessionStorage.getItem('bs_qa_init')) { sessionStorage.setItem('bs_qa_init', '1'); localStorage.removeItem('bs_upd'); localStorage.setItem('bs_beta', 'true'); localStorage.setItem('bs_home_style', 'stream'); } } catch (e) {} });
        await page.addInitScript(css => { document.addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = css; document.head.appendChild(e); }); }, PLUGIN_SCALE);
        await page.goto(base + 'index.html');
        const up = await page.waitForFunction(() => document.querySelectorAll('.activity--active .card').length > 3, null, { timeout: 90000 }).then(() => true, () => false);
        if (!up) return report.warnings.push(name + ': карточки главной не появились за 90 с — не проверено');
        await page.waitForTimeout(5000);

        // ревью #1: окно поверх главной без шапки (как выбор профиля ядра с полосы: его «Назад» уходит в шапку) — Назад
        // закрывает окно и пульт на экране, а не снова в закрытом окне
        await page.evaluate(() => Lampa.Select.show({ title: 'QA', items: [{ title: 'A' }, { title: 'B' }], onSelect() {}, onBack() { Lampa.Controller.toggle('head'); } }));
        await page.waitForTimeout(800);
        const selBack = await key('Backspace', 1200);
        qa.selectBack = selBack;
        if (['items_line', 'content', 'bs_stream_bill', 'menu'].indexOf(selBack.ctrl) < 0) fail(name + ' ревью #1: окно (как выбор профиля) → Назад — пульт не на экране (' + selBack.ctrl + ')');

        // #21 ряд обрезан по краю содержимого: у левого края — не карточки
        await key('ArrowDown', 900);
        for (let i = 0; i < 12; i++) await key('ArrowRight', 250);
        await page.waitForTimeout(800);
        // (ряд 1 — «Топ 10 фильмов» — долистан до конца) #9 «10» видно; #10 название широкой карточки не под рейтингом
        const cards = await page.evaluate(() => {
            const o = { ten: null, under: [] };
            const n = [...document.querySelectorAll('.activity--active .bs-st-num')].find(x => x.textContent === '10');
            if (n) { const v = n.parentNode.querySelector('.card__view').getBoundingClientRect(), r = n.getBoundingClientRect(); o.ten = +((r.right - v.left) / r.width).toFixed(2); }
            document.querySelectorAll('.activity--active .bs-sh .card--wide').forEach(c => {
                const t = c.querySelector('.card__promo-title'), v = c.querySelector('.card__vote');
                if (!(t && v && t.offsetParent && v.offsetParent && t.textContent.trim())) return;
                // «под рейтингом» — видимый текст названия пересекает значок рейтинга по обеим осям. С вида D (2.4.2x) название стоит
                // под кадром, а рейтинг — на кадре: по горизонтали они совпадают всегда, это не наезд (прежняя проверка сравнивала только x);
                // текст, обрезанный многоточием, дальше своей строки не виден — правый край не шире блока названия.
                const vr = v.getBoundingClientRect(), tb = t.getBoundingClientRect(), rg = document.createRange(); rg.selectNodeContents(t);
                if ([...rg.getClientRects()].some(x => Math.min(x.right, tb.right) > vr.left + 1 && x.left < vr.right - 1 && x.bottom > vr.top + 1 && x.top < vr.bottom - 1)) o.under.push(t.textContent.trim().slice(0, 30));
            });
            return o;
        });
        qa.cards = cards;
        if (cards.ten === null) report.warnings.push(name + ': нет карточки «10» в топе — #9 не проверено');
        else if (cards.ten > 0.15) fail(name + ' #9: постер закрывает «10» (' + Math.round(cards.ten * 100) + '% цифр под постером)');
        if (cards.under.length) fail(name + ' #10: название широкой карточки заходит под рейтинг: ' + cards.under.slice(0, 3).join(', '));

        const edge = await page.evaluate(() => {
            const f = document.querySelector('.activity--active .card.focus .card__view'), wc = document.querySelector('.wrap__content');
            if (!f || !wc) return null;
            const y = f.getBoundingClientRect().top + f.getBoundingClientRect().height / 2, x = wc.getBoundingClientRect().left + 6;
            const el = document.elementFromPoint(x, y);
            return { card: !!(el && el.closest('.card')), x: Math.round(x), y: Math.round(y) };
        });
        qa.edge = edge;
        await shot('row-end');
        if (edge && edge.card) fail(name + ' #21: карточки ряда уходят под полосу слева (у края содержимого видна карточка)');

        // #17 ряды Lampa («Огонь!», «Топ 100») — тоже кадры 16:9
        // N2, N3: подписи на карточках («Через 4 дн.» Skaz, «4K», «TV») — внутри карточки, не на рейтинге и не на названии.
        // Подписи Skaz приходят не всегда — ставим такие же сами (тот же класс и стиль, что у Skaz), если их нет.
        const badges = () => page.evaluate(() => {
            if (!document.getElementById('qa-skaz-badge')) { const st = document.createElement('style'); st.id = 'qa-skaz-badge';
                st.textContent = '.card__badge--next-episode{position:absolute;z-index:15;bottom:.3em;left:50%;transform:translateX(-50%);padding:.2em .5em;font-size:.72em;font-weight:bold;color:#fff;background:rgba(0,0,0,.75);border-radius:.3em;text-align:center}';
                document.head.appendChild(st); }
            const bad = [], hit = (a, b) => a && b && a.width > 0 && b.width > 0 && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
            const textRects = el => { if (!el || !el.offsetParent || !el.textContent.trim()) return []; const r = document.createRange(); r.selectNodeContents(el); return [...r.getClientRects()]; };
            document.querySelectorAll('.activity--active .bs-sh .card').forEach(c => {
                const v = c.querySelector('.card__view'); if (!v) return;
                const vb = v.getBoundingClientRect(); if (vb.bottom < 0 || vb.top > innerHeight || vb.right < 0 || vb.left > innerWidth) return;
                if (!v.querySelector('.card__badge--next-episode')) { const b = document.createElement('div'); b.className = 'card__badge card__badge--next-episode'; b.textContent = 'Через 4 дн.'; v.appendChild(b); }
                if (c.classList.contains('card--wide') && !v.querySelector('.card__quality')) { const q = document.createElement('div'); q.className = 'card__quality'; q.innerHTML = '<div>4K</div>'; v.appendChild(q); }
                const name = ((c.querySelector('.card__promo-title') || c.querySelector('.card__title') || {}).textContent || '').trim().slice(0, 24);
                const badge = v.querySelector('.card__badge--next-episode').getBoundingClientRect(), vote = (v.querySelector('.card__vote') || { getBoundingClientRect: () => null }).getBoundingClientRect();
                const q = v.querySelector('.card__quality'), qb = q && q.offsetParent ? q.getBoundingClientRect() : null, ty = v.querySelector('.card__type'), tb = ty && ty.offsetParent ? ty.getBoundingClientRect() : null;
                const title = textRects(c.querySelector('.card--wide .card__promo-title') || (c.classList.contains('card--wide') ? c.querySelector('.card__promo-title') : null));
                if (hit(badge, vote)) bad.push('N2 «Через…» на рейтинге: ' + name);
                if (title.some(r => hit(badge, r))) bad.push('N2 «Через…» на названии: ' + name);
                if (badge.left < vb.left - 1 || badge.right > vb.right + 1) bad.push('N2 «Через…» за краем карточки: ' + name);
                if (qb && qb.left < vb.left - 1) bad.push('N3 «4K» за левым краем карточки: ' + name);
                if (qb && title.some(r => hit(qb, r))) bad.push('N3 «4K» на названии: ' + name);
                if (qb && hit(qb, tb)) bad.push('N3 «4K» на «TV»: ' + name);
                if (qb && hit(qb, badge)) bad.push('N3 «4K» на «Через…»: ' + name);
                if (tb && tb.left < vb.left - 1) bad.push('N3 «TV» за левым краем карточки: ' + name);
            });
            return bad;
        });
        const badgeBad = new Set();
        (await badges()).forEach(x => badgeBad.add(x));
        await key('Escape', 1200);
        const deep = {};
        await key('ArrowDown', 900);
        for (let i = 0; i < 14; i++) {
            await key('ArrowDown', 900);
            (await badges()).forEach(x => badgeBad.add(x));
            Object.assign(deep, await page.evaluate(() => { const o = {}; document.querySelectorAll('.activity--active .bs-sh .items-line').forEach(l => {
                const t = ((l.querySelector('.items-line__title') || {}).textContent || '').trim(), cs = l.querySelectorAll('.card');
                if (/^(Огонь|Топ 100)/.test(t) && cs.length) o[t] = [...cs].filter(c => !c.classList.contains('card--wide')).length; }); return o; }));
        }
        qa.deep = deep;
        qa.badges = [...badgeBad];
        await shot('deep');
        if (badgeBad.size) fail(name + ' подписи на карточках: ' + [...badgeBad].slice(0, 6).join('; '));
        if (!Object.keys(deep).length) report.warnings.push(name + ': рядов «Огонь!» / «Топ 100» нет (CUB?) — #17 не проверено');
        Object.keys(deep).forEach(t => { if (deep[t]) fail(name + ' #17: в ряду «' + t + '» постеры, а не кадры 16:9 (' + deep[t] + ')'); });

        // #5, #6 карточка фильма с афиши («Подробнее»): кадр на весь экран, текст читается (контраст >= 4.5)
        let o = await key('Escape', 1500);
        if (o.ctrl !== 'bs_stream_bill') await key('Escape', 1500);
        await focusOn('.bs-sh__btn:not(.bs-sh__btn--main)');
        await key('Enter', 7000);
        const bg = await page.evaluate(() => { const b = document.querySelector('.activity--active .full-start__background'); if (!b) return null; const r = b.getBoundingClientRect();
            return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom) }; });
        qa.backdrop = bg;
        if (!bg) report.warnings.push(name + ': у карточки нет кадра — #5 не проверено');
        else if (bg.l > 1 || bg.t > 1 || bg.r < width - 1 || bg.b < height - 1) fail(name + ' #5: кадр карточки не на весь экран (' + JSON.stringify(bg) + ')');
        await shot('movie');
        qa.contrast = { more: await contrast('.bs-sf__more'), descr: await contrast('.bs-sf__descr'), meta: await contrast('.bs-sf__meta') };
        Object.keys(qa.contrast).forEach(k => { if (qa.contrast[k] !== null && qa.contrast[k] < 4.5) fail(name + ' #6: текст карточки (' + k + ') плохо читается: контраст ' + qa.contrast[k] + ':1'); });
        // карточка по макету (владелец 2026-12-02): «Смотреть» с подписью и без фокуса (было: один значок Z), кнопки 52 px при
        // 1280×720, «Подробно» Lampa не на первом экране, внизу «Похожее» — пультом вниз, ОК открывает, Назад — обратно
        const card1 = await page.evaluate(() => {
            const a = document.querySelector('.activity--active'), w = a.querySelector('.full-start-new__buttons .bs-watch, .full-start-new__buttons .button--priority');
            const sim = a.querySelector('.bs-sf__sim'), d = a.querySelector('.full-descr'), t = a.querySelector('.bs-sf__tile');
            const r = w ? w.getBoundingClientRect() : null, tr = t ? t.getBoundingClientRect() : null;
            return { id: (Lampa.Activity.active().card || {}).id || Lampa.Activity.active().id, watch: w ? (getComputedStyle(w, '::after').content || '') + '|' + [...w.querySelectorAll('span')].filter(x => x.offsetParent).length : null,
                h: r ? Math.round(r.height) : 0, sim: sim ? sim.querySelectorAll('.bs-sf__tile').length : 0, simBottom: sim ? Math.round(sim.getBoundingClientRect().bottom) : 0,
                tile: tr ? { w: Math.round(tr.width), h: Math.round(tr.height) } : null, descrTop: d ? Math.round(d.getBoundingClientRect().top) : null, foc: (a.querySelector('.selector.focus') || {}).className || '' };
        });
        qa.card = card1;
        if (card1.watch === null) report.warnings.push(name + ': на карточке нет «Смотреть» Sunic Apps (источники не ответили?) — подпись не проверена');
        else {
            if (!/Смотреть/.test(card1.watch)) fail(name + ': главная кнопка карточки без подписи «Смотреть» (' + card1.watch + ')');
            if (/bs-watch|button--priority/.test(card1.foc)) { await key('ArrowRight', 500); }
            const unf = await page.evaluate(() => { const w = document.querySelector('.activity--active .full-start-new__buttons .bs-watch, .activity--active .full-start-new__buttons .button--priority');
                return w && !w.classList.contains('focus') ? getComputedStyle(w, '::after').content : 'focus'; });
            if (unf !== 'focus' && !/Смотреть/.test(unf)) fail(name + ': «Смотреть» без фокуса — без подписи (только значок)');
        }
        const want = 52 * width / 1280;
        if (card1.h && Math.abs(card1.h - want) > want * 0.12) fail(name + ': высота кнопок карточки ' + card1.h + ' px (макет: ' + Math.round(want) + ')');
        if (card1.descrTop !== null && card1.descrTop < height - 4) fail(name + ': «Подробно» Lampa на первом экране карточки (верх ' + card1.descrTop + ' px)');
        if (!card1.sim) report.warnings.push(name + ': у карточки нет «Похожего» (TMDB?) — не проверено');
        else {
            if (card1.simBottom > height || card1.simBottom < height * 0.85) fail(name + ': «Похожее» не внизу первого экрана (низ ' + card1.simBottom + ' px)');
            if (!card1.tile || Math.abs(card1.tile.w / card1.tile.h - 16 / 9) > 0.08) fail(name + ': «Похожее» — не кадры 16:9 (' + JSON.stringify(card1.tile) + ')');
            for (let i = 0; i < 3 && !/bs-sf__tile/.test(o.cls); i++) o = await key('ArrowDown', 700);
            await shot('movie-similar');
            if (!/bs-sf__tile/.test(o.cls)) fail(name + ': вниз с кнопок карточки — не на «Похожее» (' + o.ctrl + ', ' + o.cls.slice(0, 40) + ')');
            else {
                o = await key('ArrowRight', 600);
                const vis = await page.evaluate(() => { const f = document.querySelector('.activity--active .bs-sf__tile.focus'); if (!f) return null; const r = f.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; });
                if (vis === false) fail(name + ': плитка «Похожего» в фокусе за краем экрана');
                await key('Enter', 6000);
                const other = await page.evaluate(() => ({ comp: (Lampa.Activity.active() || {}).component, id: (Lampa.Activity.active().card || {}).id || Lampa.Activity.active().id, sf: !!document.querySelector('.activity--active .bs-sf') }));
                qa.similarOpen = other;
                if (other.comp !== 'full' || other.id === card1.id) fail(name + ': ОК на «Похожем» не открыл другую карточку (' + JSON.stringify(other) + ')');
                else if (!other.sf) fail(name + ': карточка из «Похожего» — не в виде «Стрима»');
                o = await key('Escape', 2500);
                const backId = await page.evaluate(() => (Lampa.Activity.active().card || {}).id || Lampa.Activity.active().id);
                if (backId !== card1.id || o.comp !== 'full') fail(name + ': Назад с карточки из «Похожего» — не на прежнюю карточку (' + o.comp + ')');
                else if (!/bs-sf__tile/.test(o.cls)) fail(name + ': Назад с карточки из «Похожего» — фокус не на той плитке («' + o.text + '»)');
                // ревью #2: высокий первый экран — длинное название в две строки, много кнопок плагинов (два ряда) и
                // закреплённая человеком кнопка ядра («Торренты», button--priority без bs-watch, ревью #1)
                await page.evaluate(() => {
                    const a = document.querySelector('.activity--active'), t = a.querySelector('.full-start-new__title'), b = a.querySelector('.full-start-new__buttons');
                    t.classList.remove('bs-sf__logo'); t.textContent = 'Очень длинное название фильма для проверки двух строк заголовка';
                    for (let i = 0; i < 6; i++) { const x = document.createElement('div'); x.className = 'full-start__button selector qa-plugin'; x.innerHTML = '<svg viewBox="0 0 24 24"></svg><span>Плагин ' + i + '</span>'; b.appendChild(x); }
                    const p = document.createElement('div'); p.className = 'full-start__button selector button--priority qa-prio'; p.innerHTML = '<svg viewBox="0 0 24 24"></svg><span>Торренты</span>'; b.appendChild(p);
                    Lampa.Controller.toggle('full_start');
                    const f = b.querySelector('.selector'); Lampa.Controller.collectionFocus(f, a.querySelector('.full-start-new'));
                });
                await page.waitForTimeout(800);
                o = await st();
                const prio = await page.evaluate(() => { const p = document.querySelector('.activity--active .qa-prio'), sp = p && p.querySelector('span');
                    return { span: !!(sp && sp.offsetParent), after: p ? getComputedStyle(p, '::after').content : '' }; });
                qa.foreignPriority = prio;
                if (!prio.span || /Смотреть/.test(prio.after)) fail(name + ' ревью #1: закреплённая кнопка ядра («Торренты») подписана «Смотреть» или без подписи (' + JSON.stringify(prio) + ')');
                for (let i = 0; i < 4 && !/bs-sf__tile/.test(o.cls); i++) o = await key('ArrowDown', 700);
                const tall = await page.evaluate(() => { const f = document.querySelector('.activity--active .bs-sf__tile.focus'), b = document.querySelector('.activity--active .full-start-new__buttons');
                    const rows = new Set([...b.children].filter(x => x.offsetParent).map(x => Math.round(x.getBoundingClientRect().top))).size;
                    return { tile: f ? Math.round(f.getBoundingClientRect().bottom) : null, rows }; });
                await shot('movie-tall');
                o = await key('ArrowUp', 900);
                const top = await page.evaluate(() => { const f = document.querySelector('.activity--active .full-start-new__buttons .focus'); return f ? Math.round(f.getBoundingClientRect().top) : null; });
                qa.tall = Object.assign(tall, { btnTop: top });
                if (tall.tile === null) fail(name + ' ревью #2: высокий первый экран — вниз с кнопок не на «Похожее»');
                else if (tall.tile > height) fail(name + ' ревью #2: высокий первый экран — плитка «Похожего» в фокусе за нижним краем (' + tall.tile + ' px)');
                if (top === null || top < 0) fail(name + ' ревью #2: с «Похожего» вверх — кнопки за верхним краем (' + top + ')');
                // QA7 #2: вниз с «Похожего» и обратно — фокус всегда виден (спрятанное «Подробно» пульт не ловит);
                // QA7 #1: ряды Lampa ниже — постеры, не огромные кадры 16:9
                const focVis = () => page.evaluate(() => { const f = document.querySelector(".activity--active .selector.focus"); if (!f) return 'нет фокуса';
                    const r = f.getBoundingClientRect(); return r.width > 2 && r.height > 2 && r.bottom > 0 && r.top < innerHeight ? '' : (f.className.slice(0, 40) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height)); });
                const lost = [];
                for (let i = 0; i < 3 && !/bs-sf__tile/.test(o.cls); i++) o = await key('ArrowDown', 700);
                for (let i = 0; i < 4; i++) { o = await key('ArrowDown', 1200); const v = await focVis(); if (v) lost.push('↓' + (i + 1) + ' ' + o.ctrl + ': ' + v); }
                const wide = await page.evaluate(() => document.querySelectorAll('.activity--active .bs-sf .items-line .card--wide').length);
                await shot('movie-lower');
                for (let i = 0; i < 6 && o.ctrl !== 'full_start'; i++) { o = await key('ArrowUp', 1200); const v = await focVis(); if (v) lost.push('↑' + (i + 1) + ' ' + o.ctrl + ': ' + v); }
                qa.lower = { lost, wide };
                if (lost.length) fail(name + ' QA7 #2: на карточке пультом — невидимый фокус: ' + lost.slice(0, 3).join('; '));
                if (wide) fail(name + ' QA7 #1: ряды Lampa ниже первого экрана карточки — огромные кадры 16:9 (' + wide + ')');
            }
        }
        await key('Escape', 2500);

        // #8 полоса: подписи целиком; #1 «Настройки» → Назад закрывает
        o = await key('ArrowLeft', 900);
        if (o.ctrl !== 'menu') o = await key('ArrowLeft', 900);
        for (let i = 0; i < 12 && !/Продолжить просмотр/.test(o.text); i++) o = await key('ArrowDown', 300);
        await page.waitForTimeout(600);
        const clipped = await page.evaluate(() => { const box = document.querySelector('.wrap__left > .scroll'), br = box && box.getBoundingClientRect(); const out = [];
            document.querySelectorAll('.menu .menu__item').forEach(m => { const t = m.querySelector('.menu__text'); if (!m.offsetParent || !t) return;
                if (t.scrollWidth > t.clientWidth + 1 || (br && t.getBoundingClientRect().right > br.right + 1)) out.push(t.textContent.trim()); }); return out; });
        qa.railClipped = clipped;
        await shot('rail');
        if (clipped.length) fail(name + ' #8: подписи полосы обрезаны: ' + clipped.join(', '));
        for (let i = 0; i < 12 && !/Настройки/.test(o.text); i++) o = await key('ArrowDown', 300);
        o = await key('Enter', 1500);
        if (!o.settings) report.warnings.push(name + ': настройки не открылись с полосы — #1 не проверено');
        else {
            o = await key('Backspace', 1500);
            qa.settingsBack = o;
            if (o.settings || o.ctrl === 'settings') fail(name + ' #1: Назад не закрыл настройки, открытые с полосы (' + o.ctrl + ')');
        }

        // Поиск: #19 полоса чёрная, #4 без результатов вправо — не тупик (с задачи 10 — на вкладку; чипа старого поиска нет), #16 клавиатура, #15 длинный запрос
        await page.evaluate(() => BSStream.openSearch());
        await page.waitForTimeout(3500);
        qa.railSearch = await railDark();
        if (qa.railSearch > 40) fail(name + ' #19: в поиске фон Lampa просвечивает в полосе слева (яркость ' + qa.railSearch + ')');
        const typeQ = s => page.evaluate(q => Lampa.Activity.active().activity.component._type(q), s);
        const clearQ = () => page.evaluate(() => { const c = Lampa.Activity.active().activity.component, b = [...document.querySelectorAll('.activity--active .bs-ss__row .bs-ss__key')].find(x => x.getAttribute('data-act') === 'del');
            for (let i = 0; i < 80 && c._query(); i++) Lampa.Utils.trigger(b, 'hover:enter'); });
        const keyAt = i => page.evaluate(n => { const k = document.querySelectorAll('.activity--active .bs-ss__keys .bs-ss__key')[n]; if (k) Lampa.Controller.collectionFocus(k, k.parentNode); return k ? k.textContent : ''; }, i);
        // концы рядов клавиатуры (ЙЦУКЕН: 12, 11, 11 клавиш) — оттуда вправо в результаты
        const ends = await page.evaluate(() => { let n = 0; return [...document.querySelectorAll('.activity--active .bs-ss__krow')].map(r => (n += r.querySelectorAll('.bs-ss__key').length) - 1); });
        await typeQ('щщщъъъ'); await page.waitForTimeout(3000);
        const dead = [];
        const resEl = c => /bs-ss__tab|bs-ss__tile|bs-ss__ai/.test(c);         // без результатов — и «Спросить AI-ассистента»
        for (const i of ends) { await keyAt(i); o = await key('ArrowRight', 400); if (!resEl(o.cls)) dead.push(i); }
        await keyAt(13); for (let i = 0; i < 12 && !resEl(o.cls); i++) o = await key('ArrowRight', 300);
        if (!resEl(o.cls)) dead.push('13→');
        await shot('search-none');
        if (dead.length) fail(name + ' #4: без результатов вправо с клавиш не попасть на вкладки результатов ' + dead.join(','));
        if (await page.evaluate(() => !!document.querySelector('.activity--active .bs-ss__chip'))) fail(name + ' #4: остался чип «Во всех источниках Lampa» (старый поиск)');
        await clearQ(); await typeQ('аркейн'); await page.waitForTimeout(3500);
        const deadR = [];
        for (const i of ends) { await keyAt(i); o = await key('ArrowRight', 400); if (!/bs-ss__tile|bs-ss__chip/.test(o.cls)) deadR.push(i); }
        if (await focusOn('.bs-ss__voice')) {
            o = await key('ArrowRight', 400); if (!/bs-ss__tile|bs-ss__chip/.test(o.cls)) deadR.push('голос→');
            await focusOn('.bs-ss__voice'); o = await key('ArrowUp', 400); if (!/bs-ss__key--wide/.test(o.cls)) deadR.push('голос↑');
        }
        const yi = await page.evaluate(() => [...document.querySelectorAll('.activity--active .bs-ss__keys .bs-ss__key')].findIndex(k => k.textContent === 'ы'));
        // вверх/вниз — ближайший столбец сдвинутого ряда: «ы» ↓ «я»/«ч», ↑ «й»/«ц»; с нижнего ряда ↓ — крупные клавиши
        await keyAt(yi); o = await key('ArrowDown', 400);
        if (['я', 'ч'].indexOf(o.text) < 0) deadR.push('ы↓ (' + o.text + ')');
        await keyAt(yi); o = await key('ArrowUp', 400);
        if (['й', 'ц'].indexOf(o.text) < 0) deadR.push('ы↑ (' + o.text + ')');
        await keyAt(ends[2]); o = await key('ArrowDown', 400);
        if (!/bs-ss__key--wide/.test(o.cls)) deadR.push('нижний ряд↓ (' + o.text + ')');
        if (deadR.length) fail(name + ' #16: мёртвые места клавиатуры: ' + deadR.join(', '));
        // N4 ушли в плитки до результатов — после результатов фокус там же, а не на клавише «а»
        await clearQ(); await page.waitForTimeout(1500); await typeQ('дюн');
        await focusOn('.bs-ss__tile:nth-child(2)');
        await page.waitForTimeout(4000);
        o = await st();
        qa.tileFocus = o;
        if (!/bs-ss__tile|bs-ss__chip/.test(o.cls)) fail(name + ' N4: перешли в результаты до ответа поиска — фокус ушёл на «' + o.text + '»');
        // N6 цифры: на клавише раскладки — путь обратно
        const lay = await page.evaluate(() => { const w = [...document.querySelectorAll('.activity--active .bs-ss__row .bs-ss__key')], n = w.find(x => x.textContent === '123');
            if (!n) return null; Lampa.Utils.trigger(n, 'hover:enter'); const o = { num: n.textContent, first: document.querySelector('.activity--active .bs-ss__keys .bs-ss__key').textContent };
            Lampa.Utils.trigger(n, 'hover:enter'); o.back = document.querySelector('.activity--active .bs-ss__keys .bs-ss__key').textContent; return o; });
        qa.layout = lay;
        if (!lay || lay.first !== '1' || lay.num === '123' || lay.back !== 'й') fail(name + ' N6: в цифрах клавиша раскладки не ведёт обратно к буквам (' + JSON.stringify(lay) + ')');
        await clearQ(); await typeQ('очень длинный запрос для проверки поля ввода с прокруткой текст');
        await page.waitForTimeout(500);
        const fld = await page.evaluate(() => { const box = document.querySelector('.activity--active .bs-ss__q'), q = box.querySelector('.bs-ss__qt') || box;
            const r = document.createRange(); r.selectNodeContents(q); const vis = [...r.getClientRects()].map(x => Math.max(x.left, q.getBoundingClientRect().left));
            return { sl: q.scrollLeft, cw: q.clientWidth, sw: q.scrollWidth, pad: Math.round(Math.min(...vis) - box.getBoundingClientRect().left) }; });
        qa.field = fld;
        await shot('search');
        if (fld.sl + fld.cw < fld.sw - 2) fail(name + ' #15: длинный запрос — конец текста не виден (' + JSON.stringify(fld) + ')');
        if (fld.pad < 8) fail(name + ' N7: длинный запрос прижат к левому краю поля (' + fld.pad + ' px)');
        const lim = await page.evaluate(() => { const c = Lampa.Activity.active().activity.component; c._type('я'.repeat(120)); return c._query().length; });
        qa.limit = lim;
        if (lim < 100) fail(name + ' N7: запрос обрезан на ' + lim + ' буквах');
        await key('Escape', 1500);

        // Сериал: #18 кнопки в один ряд и описание один раз; #11 «Трейлер» → Назад; «Эпизоды»: #19, #2, #3, #13, #12
        await page.evaluate(() => Lampa.Activity.push({ url: '', component: 'full', id: 1399, method: 'tv', card: { id: 1399, name: 'Игра престолов', source: 'tmdb' }, source: 'tmdb' }));
        await page.waitForTimeout(8000);
        const row = await page.evaluate(() => { const b = [...document.querySelectorAll('.activity--active .full-start-new__buttons > *')].filter(x => x.offsetParent);
            const tops = b.map(x => Math.round(x.getBoundingClientRect().top)), d = document.querySelector('.activity--active .full-descr__text');
            return { n: b.length, spread: tops.length ? Math.max(...tops) - Math.min(...tops) : 0, descr: !!(d && d.offsetParent && d.textContent.trim()) }; });
        qa.seriesButtons = row;
        if (!row.n) report.warnings.push(name + ': карточка сериала не открылась — #2 #3 #11 #12 #13 #18 не проверено');
        else {
            await shot('series');
            if (row.spread > 6) fail(name + ' #18: кнопки сериала в два ряда');
            if (row.descr) fail(name + ' #18: описание показано дважды (наше и «Подробно» Lampa)');
            if (await focusOn('.bs-sf-trailer')) {
                o = await key('Enter', 4000);
                if (o.ctrl === 'full_start') report.warnings.push(name + ': «Трейлер» ничего не открыл (нет сети?) — #11 не проверено');
                else { o = await key('Escape', 1500); if (!/bs-sf-trailer/.test(o.cls)) fail(name + ' #11: «Трейлер» → Назад — фокус не на «Трейлер» («' + o.text + '»)'); }
            }
            await focusOn('.bs-sf-eps');
            o = await key('Enter', 5000);
            if (o.comp !== 'bs_stream_episodes') fail(name + ': «Эпизоды» не открылись (' + o.comp + ')');
            else {
                // слева в «Эпизодах» — колонка сезонов цвета «сумерки» (#17213D, с меню сверху она идёт от края экрана): не чёрная
                // полоса, а наш цвет. Фон Lampa просвечивает — значит, в полосе есть точки не из палитры «Стрима» (ночь / сумерки).
                qa.railEps = await railOff();
                if (qa.railEps.off > 0) fail(name + ' #19: в «Эпизодах» фон Lampa просвечивает в полосе слева (точек не из палитры: ' + qa.railEps.off + ', например rgb(' + qa.railEps.sample + '))');
                await key('ArrowDown', 3000);
                o = await key('ArrowRight', 700);
                const s2 = await page.evaluate(() => ({ on: ((document.querySelector('.activity--active .bs-se__season--on') || {}).textContent || ''),
                    first: ((document.querySelector('.activity--active .bs-se__ep .bs-se__name') || {}).textContent || '') }));
                if (!/bs-se__ep/.test(o.cls) || s2.on !== 'Сезон 2' || o.text.indexOf(s2.first) < 0) fail(name + ' #2: сезон 2 → вправо — не на его первой серии («' + o.text + '», отмечен ' + s2.on + ')');
                for (let i = 0; i < 14; i++) o = await key('ArrowDown', 350);
                await page.waitForTimeout(600);
                const lastEp = await page.evaluate(() => { const f = document.querySelector('.activity--active .bs-se__ep.focus'), all = document.querySelectorAll('.activity--active .bs-se__ep');
                    if (!f) return null; const r = f.getBoundingClientRect(); return { last: f === all[all.length - 1], top: Math.round(r.top), bottom: Math.round(r.bottom) }; });
                qa.lastEp = lastEp;
                await shot('eps-last');
                if (!lastEp || !lastEp.last) fail(name + ' #3: до последней серии не дошли (' + JSON.stringify(lastEp) + ')');
                else if (lastEp.bottom > height || lastEp.top < 0) fail(name + ' #3: последняя серия обрезана краем экрана (' + lastEp.top + '–' + lastEp.bottom + ')');
                await key('ArrowLeft', 700);
                await key('ArrowDown', 3000);
                const firstS3 = await page.evaluate(() => (document.querySelector('.activity--active .bs-se__ep .bs-se__name') || {}).textContent || '');
                // меню сверху (задача 19): полосы нет — «влево» с сезона остаётся на экране, на том же сезоне
                const tn = await page.evaluate(() => document.body.classList.contains('bs-stream-top'));
                o = await key('ArrowLeft', 900);
                if (tn) {
                    const s3 = await page.evaluate(() => ({ on: ((document.querySelector('.activity--active .bs-se__season--on') || {}).textContent || ''), open: document.body.classList.contains('menu--open') }));
                    if (o.ctrl === 'menu' || s3.open || s3.on !== 'Сезон 3') fail(name + ': «Эпизоды» — влево с сезона ушло с экрана (' + o.ctrl + ', отмечен ' + s3.on + ')');
                } else {
                if (o.ctrl !== 'menu') fail(name + ': «Эпизоды» — влево с сезона не в полосу (' + o.ctrl + ')');
                o = await key('ArrowRight', 1500);
                const s3 = await page.evaluate(() => ({ on: ((document.querySelector('.activity--active .bs-se__season--on') || {}).textContent || ''),
                    first: ((document.querySelector('.activity--active .bs-se__ep .bs-se__name') || {}).textContent || '') }));
                if (o.text !== 'Сезон 3' || s3.on !== 'Сезон 3' || s3.first !== firstS3) fail(name + ' #13: полоса → вправо — не на «Сезон 3» («' + o.text + '», отмечен ' + s3.on + ')');
                }
                o = await key('Escape', 3000);
                if (o.comp !== 'full' || !/bs-sf-eps/.test(o.cls)) fail(name + ' #12: «Эпизоды» → Назад — фокус не на «Эпизоды» (' + o.comp + ', «' + o.text + '»)');
            }
        }

        // #20 «Мой список»: вид «Стрима» — без шапки Lampa, увеличенная темой карточка не налезает на соседнюю и на верх
        await page.evaluate(() => {
            Lampa.Favorite.add('book', { id: 157336, title: 'Интерстеллар', original_title: 'Interstellar', poster_path: '/gEU2QniE6E77NI6lCU6MxlNBvIx.jpg', release_date: '2014-11-05', vote_average: 8.4, source: 'tmdb' });
            Lampa.Favorite.add('book', { id: 94605, name: 'Аркейн', original_name: 'Arcane', poster_path: '/fqldf2t8ztc9aiwn3k6mlX3tvRT.jpg', first_air_date: '2021-11-06', vote_average: 8.7, source: 'tmdb' });
            BSStream.openList();
        });
        await page.waitForTimeout(3500);
        const list = await page.evaluate(() => { const cs = [...document.querySelectorAll('.activity--active .card')], f = document.querySelector('.activity--active .card.focus');
            const v = c => c.querySelector('.card__view').getBoundingClientRect();
            const o = { head: getComputedStyle(document.querySelector('.head')).display, n: cs.length, focusTop: f ? Math.round(v(f).top) : null, overlap: 0, ringOverTitle: null };
            if (f) { const i = cs.indexOf(f), nx = cs[i + 1]; if (nx && Math.abs(v(nx).top - v(f).top) < 40) o.overlap = Math.round(v(f).right - v(nx).left); }
            if (f) { const vw = f.querySelector('.card__view'), a = getComputedStyle(vw, '::after'), k = v(f).height / (vw.offsetHeight || v(f).height), t = f.querySelector('.card__title');
                const ring = (a.content && a.content !== 'none' ? Math.max(0, -parseFloat(a.bottom) || 0) : 0) * k;
                if (t) o.ringOverTitle = Math.round(v(f).bottom + ring - t.getBoundingClientRect().top); }
            return o; });
        qa.list = list;
        await shot('list');
        if (list.head !== 'none') fail(name + ' #20: «Мой список» — с шапкой Lampa');
        if (list.focusTop !== null && list.focusTop < 0) fail(name + ' #20: карточка в фокусе уходит за верх экрана');
        if (list.overlap > 0) fail(name + ' #20: карточка в фокусе налезает на соседнюю (' + list.overlap + ' px)');
        if (list.ringOverTitle !== null && list.ringOverTitle > 0) fail(name + ' N8: рамка фокуса в «Моём списке» закрывает название (' + list.ringOverTitle + ' px)');

        // N1 «Продолжить просмотр» с полосы — вид «Стрима»: без шапки, тёмная полоса, свой заголовок, заглушка вместо битого постера
        await page.evaluate(() => { const now = Date.now(), old = JSON.parse(localStorage.getItem('bs_resume') || '[]');
            localStorage.setItem('bs_resume', JSON.stringify(old.concat([
                { card: { id: 157336, title: 'Интерстеллар', original_title: 'Interstellar', poster_path: '/gEU2QniE6E77NI6lCU6MxlNBvIx.jpg', backdrop_path: '/xJHokMbljvjADYdit5fK5VQsXEG.jpg', release_date: '2014-11-05', source: 'tmdb' }, mt: 'movie', s: 0, e: 0, pos: 3000, dur: 10140, at: now - 7200e3, done: false },
                { card: { id: 999999901, title: 'Очень длинное название фильма для проверки', original_title: 'Long', poster_path: '/nonexistent.jpg', release_date: '2023-01-01', source: 'tmdb' }, mt: 'movie', s: 0, e: 0, pos: 600, dur: 6000, at: now - 9000e3, done: false }])));
            const m = document.querySelector('.menu [data-action="bs_stream_cont"]'); if (m) Lampa.Utils.trigger(m, 'hover:enter'); });
        await page.waitForTimeout(5000);
        const cont = await page.evaluate(() => { const a = document.querySelector('.activity--active'), cs = [...a.querySelectorAll('.card')], f = a.querySelector('.card.focus');
            const broken = cs.filter(c => { const i = c.querySelector('.card__img'); return i && i.complete && !i.naturalWidth && getComputedStyle(i).visibility !== 'hidden'; }).length;
            const ph = cs.filter(c => { const p = c.querySelector('.bs-ph'); return p && p.offsetParent; }).length;
            return { comp: Lampa.Activity.active().component, head: getComputedStyle(document.querySelector('.head')).display, n: cs.length, broken, ph,
                title: getComputedStyle(a.querySelector('.activity__body'), '::before').content, focusTop: f ? Math.round(f.querySelector('.card__view').getBoundingClientRect().top) : null }; });
        qa.cont = cont;
        qa.railCont = await railDark();
        await shot('continue');
        if (cont.comp !== 'bs_continue') report.warnings.push(name + ': «Продолжить просмотр» не открылся с полосы (' + cont.comp + ') — N1 не проверено');
        else {
            if (cont.head !== 'none') fail(name + ' N1: «Продолжить просмотр» — с шапкой Lampa');
            if (qa.railCont > 40) fail(name + ' N1: «Продолжить просмотр» — светлый фон Lampa (полоса слева, яркость ' + qa.railCont + ')');
            if (!/Продолжить просмотр/.test(cont.title)) fail(name + ' N1: «Продолжить просмотр» — нет своего заголовка');
            if (cont.broken) fail(name + ' N1: «Продолжить просмотр» — значок битой картинки вместо заглушки (' + cont.broken + ')');
            if (!cont.ph) fail(name + ' N1: «Продолжить просмотр» — у карточки без постера нет заглушки');
            if (cont.focusTop !== null && cont.focusTop < 0) fail(name + ' N1: карточка в фокусе уходит за верх экрана');
        }

        // Владелец 2026-12-02 (Tizen 6.5): главная — «Стрим», а карточка и другие экраны — как в Lampa. Ошибка одного шага
        // обработчика экранов выключала «Стрим» целиком. Ломаем шаги: «Новое и популярное» не оформляется, Layer.update ядра
        // бросает — карточка, полоса, «Фильмы» и поиск всё равно в виде «Стрима», в журнале — «BS stream <шаг>: …».
        const logs = [];
        const onLog = m => { const t = m.text(); if (/BS stream/.test(t)) logs.push(t); };
        page.on('console', onLog);
        await page.evaluate(() => {
            window.__qaLayer = Lampa.Layer.update;
            // бросает только нашему модулю: сама Lampa зовёт Layer.update на каждом переходе
            Lampa.Layer.update = function () { if (/bsstream\.js/.test(String(new Error().stack))) throw new Error('qa layer'); return window.__qaLayer.apply(this, arguments); };
            BSStream._onActivity({ type: 'init', component: 'main', object: { source: 'bs_stream_np', activity: { component: { html: document.createElement('div'), scroll: { minus() {} }, use() { throw new Error('qa np'); } } } } });
        });
        await page.evaluate(() => Lampa.Activity.push({ url: '', component: 'full', id: 157336, method: 'movie', card: { id: 157336, title: 'Интерстеллар', source: 'tmdb' }, source: 'tmdb' }));
        await page.waitForTimeout(8000);
        const res = await page.evaluate(() => ({ on: BSStream.on(), sf: !!document.querySelector('.activity--active .bs-sf'), rail: document.body.classList.contains('bs-stream-rail'),
            head: getComputedStyle(document.querySelector('.head')).display, full: !!document.querySelector('.activity--active .full-start-new') }));
        qa.resilience = res;
        await shot('resilience-card');
        if (!res.on || !res.rail) fail(name + ': ошибка шага (Layer.update, «Новое и популярное») выключила «Стрим» целиком (' + JSON.stringify(res) + ')');
        else if (!res.full) report.warnings.push(name + ': устойчивость — карточка не открылась (TMDB?) — не проверено');
        else if (!res.sf || res.head !== 'none') fail(name + ': после ошибки шага карточка как в Lampa (' + JSON.stringify(res) + ')');
        if (!logs.some(l => /BS stream\]? главная:/.test(l)) || !logs.some(l => /BS stream\]? слой:.*qa layer/.test(l))) fail(name + ': упавший шаг не в журнале «BS stream <шаг>: …» (' + logs.slice(0, 4).join(' / ') + ')');
        // «Фильмы» с полосы — вид «Стрима»: без шапки, кадры 16:9, свой заголовок
        await page.evaluate(() => { const m = document.querySelector('.menu [data-action="movie"]'); if (m) Lampa.Utils.trigger(m, 'hover:enter'); });
        await page.waitForTimeout(6000);
        const cat = await page.evaluate(() => { const a = document.querySelector('.activity--active'), b = a && a.querySelector('.activity__body');
            return { comp: (Lampa.Activity.active() || {}).component, cls: document.body.classList.contains('bs-stream-cat'), head: getComputedStyle(document.querySelector('.head')).display,
                wide: a ? a.querySelectorAll('.card--wide').length : 0, cards: a ? a.querySelectorAll('.card').length : 0, title: b ? getComputedStyle(b, '::before').content : '',
                tn: ((document.querySelector('body.bs-tn-on #bs-tn .bs-tn__i--on') || {}).textContent || '') }; });
        qa.category = cat;
        qa.railCat = await railDark();
        await shot('category');
        if (cat.comp !== 'category') report.warnings.push(name + ': «Фильмы» с полосы не открылись (' + cat.comp + ') — не проверено');
        else {
            if (!cat.cls || cat.head !== 'none') fail(name + ': «Фильмы» с полосы — с шапкой Lampa (' + JSON.stringify(cat) + ')');
            // (меню сверху: название раздела — выбранный пункт меню, своего заголовка нет)
            if (!/Фильмы/.test(cat.title) && cat.tn !== 'Фильмы') fail(name + ': «Фильмы» — нет своего заголовка (' + cat.title + ')');
            if (cat.cards && cat.wide < cat.cards * 0.5) fail(name + ': «Фильмы» — постеры, а не кадры 16:9 (' + cat.wide + ' из ' + cat.cards + ')');
            if (qa.railCat > 40) fail(name + ': «Фильмы» — светлый фон Lampa в полосе (яркость ' + qa.railCat + ')');
            // QA7 #4: «Еще» (сетка category_full) — увеличенная темой карточка в фокусе и её «4K» не за левым краем
            await page.evaluate(() => { const m = document.querySelector('.activity--active .items-line__more'); if (m) Lampa.Utils.trigger(m, 'hover:enter'); });
            await page.waitForTimeout(5000);
            const cf = await page.evaluate(() => { const a = document.querySelector('.activity--active'), f = a && a.querySelector('.card.focus'), sc = a && a.querySelector('.scroll');
                if (!f || !sc) return { comp: (Lampa.Activity.active() || {}).component, none: true };
                const q = f.querySelector('.card__quality'), v = f.querySelector('.card__view') || f, lim = sc.getBoundingClientRect().left;
                return { comp: (Lampa.Activity.active() || {}).component, view: Math.round(v.getBoundingClientRect().left - lim), badge: q && q.offsetParent ? Math.round(q.getBoundingClientRect().left - lim) : null }; });
            qa.catFull = cf;
            await shot('catfull');
            if (cf.none) report.warnings.push(name + ': «Еще» в «Фильмах» не открылось (' + cf.comp + ') — QA7 #4 не проверено');
            else if (cf.view < 0 || (cf.badge !== null && cf.badge < 0)) fail(name + ' QA7 #4: «Еще» — карточка в фокусе или её «4K» за левым краем (' + JSON.stringify(cf) + ')');
            await key('Escape', 1500);
        }
        // поиск Lampa из меню («Ещё» → «Поиск», если он там есть) или значком шапки — экран поиска «Стрима», а не поиск Lampa
        const how = await page.evaluate(() => { const m = document.querySelector('.menu [data-action="search"]') || document.querySelector('.head .open--search');
            if (!m) return ''; Lampa.Utils.trigger(m, 'hover:enter'); return m.className; });
        await page.waitForTimeout(3000);
        const ms = await page.evaluate(() => ({ comp: (Lampa.Activity.active() || {}).component, lampa: document.body.classList.contains('search--open') }));
        ms.item = how;
        qa.menuSearch = ms;
        if (!ms.item) report.warnings.push(name + ': ни «Поиска» в меню Lampa, ни значка поиска в шапке — не проверено');
        else if (ms.comp !== 'bs_stream_search' || ms.lampa) fail(name + ': «Поиск» из меню Lampa открыл поиск Lampa, а не «Стрима» (' + JSON.stringify(ms) + ')');
        await page.evaluate(() => { Lampa.Layer.update = window.__qaLayer; });
        page.off('console', onLog);
        await key('Escape', 1500);

        // QA8: «Тринити» — у плагина мелкий тёмный логотип (300×28): название текстом (с 2026-12-28 — всегда текстом),
        // левый край — по колонке текста
        await page.evaluate(() => Lampa.Activity.push({ url: '', component: 'full', id: 294607, method: 'tv', card: { id: 294607, name: 'Тринити', source: 'tmdb' }, source: 'tmdb' }));
        await page.waitForTimeout(9000);
        const lg = await page.evaluate(() => { const a = document.querySelector('.activity--active'), t = a && a.querySelector('.full-start-new__title'), d = a && a.querySelector('.bs-sf__descr');
            if (!t || !d) return null;
            const im = [...t.querySelectorAll('img')].find(x => x.offsetParent), tn = t.querySelector('.bs-sf__tname'), dl = d.getBoundingClientRect().left;
            if (im) { const r = im.getBoundingClientRect(); return { img: true, nw: im.naturalWidth, nh: im.naturalHeight, w: Math.round(r.width), dx: Math.round(r.left - dl) }; }
            const r = (tn || t).getBoundingClientRect();
            return { img: false, text: (tn || t).textContent.trim().slice(0, 30), dx: Math.round(r.left - dl) }; });
        qa.logoQa8 = lg;
        await shot('logo-small');
        if (!lg) report.warnings.push(name + ': QA8 — карточка «Тринити» не открылась — не проверено');
        else {
            if (lg.img) fail(name + ' QA8: в названии карточки картинка-логотип (' + lg.nw + '×' + lg.nh + ') — с 2026-12-28 только текст');
            if (!lg.img && !/Тринити/i.test(lg.text)) fail(name + ' QA8: вместо логотипа нет названия текстом (' + lg.text + ')');
            if (Math.abs(lg.dx) > 6) fail(name + ' QA8: название не по колонке текста (сдвиг ' + lg.dx + ' px)');
        }
        await key('Escape', 2000);

        // ревью #2: «Эпизоды» → ОК на 2-й серии 2-го сезона — источник открывается на сезоне 2 и сам включает серию 2
        // (последним: дальше может пойти видео)
        await page.evaluate(() => Lampa.Activity.push({ url: '', component: 'full', id: 1399, method: 'tv', card: { id: 1399, name: 'Игра престолов', source: 'tmdb' }, source: 'tmdb' }));
        await page.waitForTimeout(8000);
        if (!(await focusOn('.bs-sf-eps'))) report.warnings.push(name + ': ревью #2 — у карточки сериала нет «Эпизодов» — не проверено');
        else {
            o = await key('Enter', 5000);
            // как пульт: фокус на «Сезон 2», потом ОК
            await page.evaluate(() => { const s = document.querySelectorAll('.activity--active .bs-se__season')[1]; if (s) { Lampa.Controller.collectionFocus(s, s.parentNode); Lampa.Utils.trigger(s, 'hover:enter'); } });
            await page.waitForTimeout(3000);
            const picked = await page.evaluate(() => {
                const e = document.querySelectorAll('.activity--active .bs-se__ep')[1];
                if (!e) return false;
                window.__qaSrc = null;
                Lampa.Listener.follow('activity', ev => {
                    const ob = ev && ev.object;
                    if (ev.type !== 'init' || !ob || !ob.movie || ob.movie.id != 1399 || window.__qaSrc) return;
                    const c = ob.activity && ob.activity.component;
                    window.__qaSrc = { comp: ev.component, ep: ob.lampac_continue_episode, mem: !!(c && typeof c.seasonMemory === 'function') };
                });
                Lampa.Controller.collectionFocus(e, e.parentNode);
                Lampa.Utils.trigger(e, 'hover:enter');
                return true;
            });
            if (!picked) report.warnings.push(name + ': ревью #2 — серии сезона 2 не загрузились — не проверено');
            else {
                await page.waitForFunction(() => !!window.__qaSrc, null, { timeout: 25000 }).catch(() => {});
                const src = await page.evaluate(() => ({ s: window.__qaSrc, season: (Lampa.Storage.cache('z01_season_last', 3000, {}) || {})[1399] }));
                qa.episodePlay = src;
                if (!src.s) report.warnings.push(name + ': ревью #2 — экран источника не открылся (нет сети?) — не проверено');
                else if (!src.s.mem) report.warnings.push(name + ': ревью #2 — источник «' + src.s.comp + '» не умеет выбирать сезон — серия выбирается вручную');
                else if (src.s.ep !== 2 || src.season !== 2) fail(name + ' ревью #2: ОК на серии 2 сезона 2 — источник открылся на ' + JSON.stringify(src));
            }
            try { await page.evaluate(() => { try { if (Lampa.Player.opened()) Lampa.Player.close(); } catch (e) {} }); } catch (e) {}
        }
    } finally {
        await bctx.close();
    }
    // K1 афиша приходит позже, чем главная поставила фокус (стиль сменили в настройках, медленный TMDB): фокус — на афише
    const c3 = await browser.newContext({ viewport: { width, height }, locale: 'ru-RU' });
    try {
        await c3.route(/trending\/movie\/day/, async r => { await new Promise(x => setTimeout(x, 7000)); try { await r.continue(); } catch (e) {} });
        const p3 = await c3.newPage();
        await p3.addInitScript(() => { try { localStorage.setItem('bs_gh_update', 'false'); localStorage.setItem('bs_look_asked', '1'); localStorage.removeItem('bs_upd'); localStorage.setItem('bs_beta', 'true'); localStorage.setItem('bs_home_style', 'stream'); } catch (e) {} });
        await p3.goto(base + 'index.html');
        const up = await p3.waitForFunction(() => document.querySelectorAll('.activity--active .card').length > 3, null, { timeout: 90000 }).then(() => true, () => false);
        if (!up) report.warnings.push(name + ': K1 — карточки главной не появились — не проверено');
        else {
            const early = await p3.evaluate(() => (Lampa.Controller.enabled() || {}).name);
            await p3.waitForFunction(() => !!document.querySelector('.activity--active .bs-sh__info:not(.bs-sh__info--empty)') && (Lampa.Controller.enabled() || {}).name === 'bs_stream_bill', null, { timeout: 20000 }).catch(() => {});
            const k1 = await p3.evaluate(() => ({ ctrl: (Lampa.Controller.enabled() || {}).name, text: ((document.querySelector('.selector.focus') || {}).textContent || '').trim().slice(0, 30) }));
            qa.k1 = Object.assign({ early }, k1);
            if (SHOTS) await p3.screenshot({ path: path.join(SHOTS, 'qa-k1-' + width + '.png') });
            if (early === 'bs_stream_bill') report.warnings.push(name + ': K1 — афиша успела раньше главной (задержка не сработала) — не проверено');
            else if (k1.ctrl !== 'bs_stream_bill' || k1.text !== 'Смотреть') fail(name + ' K1: афиша пришла позже главной — фокус не на «Смотреть» (' + k1.ctrl + ', «' + k1.text + '»)');
        }
    } finally {
        await c3.close();
    }
    // #7 постеры не грузятся: заглушка с названием, а не адрес картинки
    const c2 = await browser.newContext({ viewport: { width, height }, locale: 'ru-RU' });
    try {
        await c2.route(/\/t\/p\//, r => r.abort('connectionrefused'));
        const p2 = await c2.newPage();
        await p2.addInitScript(() => { try { localStorage.setItem('bs_gh_update', 'false'); localStorage.setItem('bs_look_asked', '1'); localStorage.removeItem('bs_upd'); localStorage.setItem('bs_beta', 'true'); localStorage.setItem('bs_home_style', 'stream'); } catch (e) {} });
        await p2.goto(base + 'index.html');
        const up = await p2.waitForFunction(() => document.querySelectorAll('.activity--active .bs-st-card').length > 3, null, { timeout: 90000 }).then(() => true, () => false);
        if (!up) return report.warnings.push(name + ': без картинок — топ 10 не появился — #7 не проверено');
        await p2.keyboard.press('ArrowDown'); await p2.waitForTimeout(9000);
        const ph = await p2.evaluate(() => [...document.querySelectorAll('.activity--active .bs-st-card')].filter(c => { const r = c.getBoundingClientRect(); return r.right > 0 && r.left < innerWidth && r.bottom > 0 && r.top < innerHeight; })
            .map(c => { const p = c.querySelector('.bs-ph'), b = c.querySelector('.card__img-broken');
                return { url: !!(b && b.offsetParent && /https?:/.test(b.textContent)), title: !!(p && p.offsetParent && p.textContent.trim()) }; }));
        qa.noimg = ph;
        if (SHOTS) await p2.screenshot({ path: path.join(SHOTS, 'qa-noimg-' + width + '.png') });
        if (!ph.length) report.warnings.push(name + ': без картинок — карточки топа не видны — #7 не проверено');
        if (ph.some(x => x.url)) fail(name + ' #7: без картинок на карточке виден адрес картинки');
        if (ph.some(x => !x.title)) fail(name + ' #7: без картинок у карточки топа нет названия (заглушки)');
    } finally {
        await c2.close();
    }
}

// «Стрим» плавно (жалоба владельца 2026-12-02, Samsung QE55Q60B: «карточки и постеры дёргаются, название фильма отстаёт»).
// Что видит человек — и что можно измерить в браузере:
//  (1) название в афише — то же, что у карточки в фокусе, уже в следующем кадре после нажатия (requestAnimationFrame);
//  (2) кадр афиши — два слоя, смена через переход opacity, и ни одного кадра без картинки (виден хотя бы один слой целиком);
//  (3) ряд вбок и ряды вниз едут переходом transform (в кадрах есть промежуточные положения), а не прыжком;
//  (4) цена нажатия на «слабом ТВ» (CPU ×6): кадры дольше 50 мс, длинные задачи, пересчёты стилей и раскладки, отрисовки —
//      числа в отчёте (streamSmooth_<ширина>.perf), без порога: раннеры CI разные.
// weak — «слабый ТВ»: браузер LG webOS на Chrome 53 (так Lampa открывает и Media Station X) — у «Стрима» класс bs-stream-lite.
const WEAK_UA = 'Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/53.0.2785.34 Safari/537.36 WebAppManager';
async function streamSmooth(width, weak) {
    const height = width === 1920 ? 1080 : 720, name = '«Стрим» плавно ' + width + '×' + height + (weak ? ' (слабый ТВ, webOS)' : '');
    const bctx = await browser.newContext(Object.assign({ viewport: { width, height }, locale: 'ru-RU' }, weak ? { userAgent: WEAK_UA } : {}));
    const page = await bctx.newPage();
    page.on('pageerror', e => { const s = String(e.stack || e.message); if (OURS.test(s)) report.ourErrors.push(s.split('\n').slice(0, 3).join(' | ')); });
    const sm = report['streamSmooth_' + width + (weak ? '_weak' : '')] = {};
    try {
        await page.addInitScript(() => { try { localStorage.setItem('bs_gh_update', 'false'); localStorage.setItem('bs_look_asked', '1'); if (!sessionStorage.getItem('bs_sm_init')) { sessionStorage.setItem('bs_sm_init', '1'); localStorage.removeItem('bs_upd'); localStorage.setItem('bs_beta', 'true'); localStorage.setItem('bs_home_style', 'stream'); } } catch (e) {} });
        await page.addInitScript(css => { document.addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = css; document.head.appendChild(e); }); }, PLUGIN_SCALE);
        // до Lampa: свой keydown на погружении (раньше пульта Lampa) — проверка в ближайшем кадре после обработки нажатия
        await page.addInitScript(() => {
            const sm = window.__sm = { frames: [], lt: [], sync: [], hero: [], rows: [], track: null, on: false, check: false, look: false };
            try { new PerformanceObserver(l => { if (sm.on) l.getEntries().forEach(e => sm.lt.push(Math.round(e.duration))); }).observe({ entryTypes: ['longtask'] }); } catch (e) {}
            const act = () => document.querySelector('.activity--active');
            sm.heroNow = () => {
                const a = act(), f = a && a.querySelector('.card.focus'), t = f && f.querySelector('.card__promo-title, .card__title'), lg = a && a.querySelector('.bs-sh__logo');
                if (!f || !lg) return null;
                const nm = lg.querySelector('.bs-sh__name'), im = lg.querySelector('img');
                return { want: t ? t.textContent.trim() : '', data: lg.getAttribute('data-title') || '', name: nm ? nm.textContent.trim() : '', img: !!im };
            };
            const loop = ts => {
                if (sm.on) sm.frames.push(ts);
                if (sm.look) {
                    const a = act();
                    if (a) {
                        let mx = -1;
                        a.querySelectorAll('.bs-sh__img').forEach(l => { const cs = getComputedStyle(l); if (cs.backgroundImage && cs.backgroundImage !== 'none') mx = Math.max(mx, +cs.opacity); });
                        sm.hero.push(+mx.toFixed(2));            // -1 — ни одного слоя с картинкой (карточка без кадра)
                        if (sm.track) { const el = a.querySelector(sm.track); if (el) sm.rows.push(getComputedStyle(el).transform); }
                    }
                }
                requestAnimationFrame(loop);
            };
            requestAnimationFrame(loop);
            window.addEventListener('keydown', () => { if (sm.check) requestAnimationFrame(() => { const h = sm.heroNow(); if (h) sm.sync.push(h); }); }, true);
        });
        await page.goto(base + 'index.html');
        const up = await page.waitForFunction(() => document.querySelectorAll('.activity--active .card').length > 3, null, { timeout: 90000 }).then(() => true, () => false);
        if (!up) return report.warnings.push(name + ': карточки главной не появились за 90 с — не проверено');
        await page.waitForTimeout(5000);
        const ctrl = () => page.evaluate(() => (Lampa.Controller.enabled() || {}).name);
        sm.lite = await page.evaluate(() => document.body.classList.contains('bs-stream-lite'));
        if (!!weak !== sm.lite) fail(name + ': класс слабого устройства bs-stream-lite ' + (sm.lite ? 'есть на обычном' : 'не стоит на слабом') + ' устройстве');

        // стили: два слоя кадра с переходом opacity; ряды — переход transform
        sm.css = await page.evaluate(() => {
            const a = document.querySelector('.activity--active'), L = [...a.querySelectorAll('.bs-sh__img')],
                // переход opacity — у показанного слоя (.bs-on; задача 21: спрятанный слой перехода не держит, .bs-now — кадр новой
                // вкладки без перехода). Сверяем само правило на пробном слое рядом с настоящими: какой слой показан в этот миг
                // (кадр ещё грузится, афиша листается) — от случая, а прежде сверяли первый слой, каким бы он ни был
                probe = L[0] ? L[0].parentNode.appendChild(Object.assign(document.createElement('div'), { className: 'bs-sh__img bs-on' })) : null, pc = probe && getComputedStyle(probe),
                cs = pc ? { transitionProperty: pc.transitionProperty, transitionDuration: pc.transitionDuration } : null;
            if (probe) probe.remove();
            const rb = a.querySelector('.bs-sh .items-line .scroll__body'), mb = a.querySelector('.bs-sh > .scroll > .scroll__content > .scroll__body');
            const tr = el => { if (!el) return ''; const c = getComputedStyle(el); return c.transitionProperty + ' ' + c.transitionDuration; };
            const main = a.querySelector('.bs-sh > .scroll'), line = a.querySelector('.bs-sh .items-line__body > .scroll');
            return { layers: L.length, heroTr: cs ? cs.transitionProperty + ' ' + cs.transitionDuration : '', rowTr: tr(rb), mainTr: tr(mb),
                mainMask: main ? getComputedStyle(main).webkitMaskImage || getComputedStyle(main).maskImage || '' : '', rowClip: line ? getComputedStyle(line).clipPath : '' };
        });
        if (sm.css.layers !== 2) fail(name + ': у кадра афиши не два слоя (' + sm.css.layers + ') — смена картинки без плавного перехода');
        if (!/opacity/.test(sm.css.heroTr) || /(^|\s)0s/.test(sm.css.heroTr.replace(/^[^ ]+ /, ''))) fail(name + ': кадр афиши меняется без перехода opacity (' + sm.css.heroTr + ')');
        if (!/transform|all/.test(sm.css.rowTr)) fail(name + ': ряд сдвигается без перехода transform (' + sm.css.rowTr + ')');

        // (1)–(3): вниз в первый ряд, вправо по карточкам, вниз по рядам — без замедления процессора
        await page.evaluate(() => { __sm.check = true; __sm.look = true; __sm.track = '.bs-sh > .scroll > .scroll__content > .scroll__body'; __sm.rows = []; });
        await page.keyboard.press('ArrowDown'); await page.waitForTimeout(1200);
        const rightMoves = [];
        await page.evaluate(() => { __sm.track = '.card.focus'; });
        for (let i = 0; i < 6; i++) {
            // ряд, в котором фокус, — его scroll__body
            await page.evaluate(() => { const f = document.querySelector('.activity--active .card.focus'), b = f && f.closest('.scroll__body'); if (b) b.setAttribute('data-sm', '1'); __sm.track = '[data-sm="1"]'; __sm.rows = []; });
            await page.keyboard.press('ArrowRight'); await page.waitForTimeout(700);
            rightMoves.push(await page.evaluate(() => { const r = __sm.rows; document.querySelectorAll('[data-sm]').forEach(e => e.removeAttribute('data-sm')); return [...new Set(r)].length; }));
        }
        const downMoves = [];
        for (let i = 0; i < 3; i++) {
            await page.evaluate(() => { __sm.track = '.bs-sh > .scroll > .scroll__content > .scroll__body'; __sm.rows = []; });
            await page.keyboard.press('ArrowDown'); await page.waitForTimeout(900);
            downMoves.push(await page.evaluate(() => [...new Set(__sm.rows)].length));
        }
        // быстрые нажатия (как при удержании пульта): название всё равно в том же кадре
        for (let i = 0; i < 6; i++) { await page.keyboard.press('ArrowRight'); await page.waitForTimeout(160); }
        await page.waitForTimeout(1200);
        const res = await page.evaluate(() => { const o = { sync: __sm.sync.slice(), hero: __sm.hero.slice() }; __sm.check = false; __sm.look = false; return o; });
        const late = res.sync.filter(s => s.want && (s.data !== s.want || (!s.img && s.name !== s.want)));
        // провал: кадр был виден целиком — и в следующем кадре уже нет (переход «из чёрного» после карточки без кадра — не провал)
        const seenImg = res.hero.filter(v => v >= 0).length;
        const dark = res.hero.map((v, i) => v >= 0 && v < 0.99 && i > 0 && res.hero[i - 1] >= 0.99 ? i : -1).filter(i => i >= 0);
        sm.moves = { right: rightMoves, down: downMoves };
        sm.title = { presses: res.sync.length, late: late.length, sample: late.slice(0, 3) };
        const lows = res.hero.filter(v => v >= 0);
        sm.heroFrames = { frames: seenImg, dips: dark.length, min: lows.length ? Math.min(...lows) : null, noImage: res.hero.filter(v => v < 0).length,
            around: dark.length ? res.hero.slice(Math.max(0, dark[0] - 3), dark[0] + 12) : [] };
        if (!res.sync.length) fail(name + ': проверка названия в кадре не сработала (нет нажатий в рядах)');
        if (late.length) fail(name + ': название в афише отстаёт от карточки в фокусе (' + late.length + ' из ' + res.sync.length + ' нажатий, напр. «' + late[0].data + '» вместо «' + late[0].want + '»)');
        if (dark.length) fail(name + ': при смене кадра афиши картинка проваливается в чёрное ' + dark.length + ' раз (кадры: ' + sm.heroFrames.around.join(' ') + ')');
        if (!rightMoves.some(n => n >= 3)) fail(name + ': ряд вбок прыгает без перехода (положений за нажатие: ' + rightMoves.join(',') + ')');
        if (!downMoves.some(n => n >= 3)) fail(name + ': ряды вниз прыгают без перехода (положений за нажатие: ' + downMoves.join(',') + ')');

        // мышь (браузер, MSX с указкой): навели на другую карточку — афиша за ней, как и с пульта
        const hov = await page.evaluate(() => {
            const f = document.querySelector('.activity--active .card.focus'), line = f && f.closest('.items-line');
            const c = line && [...line.querySelectorAll('.card')].find(x => x !== f && x.getBoundingClientRect().left > 200 && x.getBoundingClientRect().right < innerWidth - 50);
            if (!c) return null;
            const r = c.getBoundingClientRect(), t = c.querySelector('.card__promo-title, .card__title');
            return { x: r.left + r.width / 2, y: r.top + r.height / 2, want: t ? t.textContent.trim() : '' };
        });
        if (hov) {
            await page.mouse.move(hov.x, hov.y, { steps: 4 }); await page.waitForTimeout(900);
            sm.mouse = await page.evaluate(w => { const lg = document.querySelector('.activity--active .bs-sh__logo'); return { want: w, hero: lg ? lg.getAttribute('data-title') : '' }; }, hov.want);
            if (sm.mouse.hero !== sm.mouse.want) report.warnings.push(name + ': мышь над карточкой «' + hov.want + '» — афиша «' + sm.mouse.hero + '» (Lampa не ставит фокус наведением?)');
            await page.mouse.move(2, 2);
        }

        // (4) «слабый ТВ»: процессор ×6, одинаковая серия нажатий — числа до / после
        await page.keyboard.press('Escape'); await page.waitForTimeout(1500);
        if (await ctrl() !== 'bs_stream_bill') report.warnings.push(name + ': перед замером не на афише (' + await ctrl() + ')');
        const cdp = await bctx.newCDPSession(page);
        await cdp.send('Performance.enable');
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
        await page.waitForTimeout(1000);
        const m0 = (await cdp.send('Performance.getMetrics')).metrics;
        await browser.startTracing(page, { categories: ['devtools.timeline', 'disabled-by-default-devtools.timeline'] });
        await page.evaluate(() => { __sm.frames = []; __sm.lt = []; __sm.on = true; });
        const seq = [['ArrowDown', 500]];
        for (let i = 0; i < 8; i++) seq.push(['ArrowRight', 180]);
        seq.push(['ArrowDown', 600], ['ArrowDown', 600], ['ArrowRight', 400], ['ArrowRight', 400], ['ArrowRight', 400]);
        for (const [k, ms] of seq) { await page.keyboard.press(k); await page.waitForTimeout(ms); }
        await page.waitForTimeout(1500);
        const fr = await page.evaluate(() => { __sm.on = false; return { f: __sm.frames, lt: __sm.lt }; });
        const traceBuf = await browser.stopTracing(), trace = JSON.parse(traceBuf.toString('utf8'));
        if (process.env.SMOOTH_TRACE) fs.writeFileSync(path.join(process.env.SMOOTH_TRACE, 'trace-' + width + '.json'), traceBuf);
        const m1 = (await cdp.send('Performance.getMetrics')).metrics;
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
        const mv = (ms, k) => { const x = ms.find(m => m.name === k); return x ? x.value : 0; };
        const d = k => +(mv(m1, k) - mv(m0, k)).toFixed(3);
        const iv = []; for (let i = 1; i < fr.f.length; i++) iv.push(fr.f[i] - fr.f[i - 1]);
        iv.sort((a, b) => a - b);
        const ev = {}; (trace.traceEvents || []).forEach(e => { if (/^(Paint|Layout|UpdateLayoutTree|Decode Image|ImageDecodeTask|RasterTask|UpdateLayer|CompositeLayers|PaintImage)$/.test(e.name) && e.ph !== 'E') ev[e.name] = (ev[e.name] || 0) + 1; });
        // время главного потока: отрисовка (Paint) и задачи по таймеру/кадру из ядра Lampa вне наших файлов (фон и т. п.)
        const evs = trace.traceEvents || [], fc = {}; evs.forEach(e => { if (e.name === 'FunctionCall') fc[e.tid] = (fc[e.tid] || 0) + 1; });
        const mt = +Object.keys(fc).sort((a, b) => fc[b] - fc[a])[0];
        const sum = f => Math.round(evs.filter(e => e.tid === mt && e.ph === 'X' && e.dur && f(e)).reduce((a, e) => a + e.dur, 0) / 1000);
        ev.paintMs = sum(e => e.name === 'Paint');
        ev.rafMs = sum(e => e.name === 'FireAnimationFrame');
        ev.timerMs = sum(e => e.name === 'TimerFire');
        sm.perf = { presses: seq.length, cpu: 'x6', frames: fr.f.length, avgMs: iv.length ? +(iv.reduce((a, b) => a + b, 0) / iv.length).toFixed(1) : null,
            p95Ms: iv.length ? Math.round(iv[Math.floor(iv.length * 0.95)]) : null, maxMs: iv.length ? Math.round(iv[iv.length - 1]) : null,
            over50: iv.filter(v => v > 50).length, over100: iv.filter(v => v > 100).length, longTasks: fr.lt.length, longMs: fr.lt.reduce((a, b) => a + b, 0),
            layouts: d('LayoutCount'), styles: d('RecalcStyleCount'), layoutMs: Math.round(d('LayoutDuration') * 1000), styleMs: Math.round(d('RecalcStyleDuration') * 1000),
            scriptMs: Math.round(d('ScriptDuration') * 1000), taskMs: Math.round(d('TaskDuration') * 1000), trace: ev };
    } finally {
        await bctx.close();
    }
}

// Бюджет «Стрима» для слабого ТВ (_docs/standards-agents-tv-ui-2026-12-02.md, «Часть C2»): DOM, ряды и карточки в DOM,
// декодированные картинки и размер кадра афиши, одновременно идущие анимации, параллельные запросы, JS на нажатие
// (CPU ×6 и ×20, по профилю: своё — bsstream.js, отдельно — всё), JS-куча после 30 нажатий. То, что держим мы, — поломка
// при превышении; то, что задаёт ядро Lampa (ряды и карточки в DOM, его обработка пульта), — предупреждение с числом.
const BUDGET = { dom: 1500, domTarget: 1200, rows: 6, cardsRow: 10, posters: 45, backdrops: 2, backdropW: 1280, anim: 3, img: 4, api: 2,
    ourKeyMs6: 16, keyMs20: 100, heapMb: 80 };
async function streamBudget(width) {
    const height = width === 1920 ? 1080 : 720, name = '«Стрим» бюджет ' + width + '×' + height;
    const bctx = await browser.newContext({ viewport: { width, height }, locale: 'ru-RU' });
    const page = await bctx.newPage();
    page.on('pageerror', e => { const s = String(e.stack || e.message); if (OURS.test(s)) report.ourErrors.push(s.split('\n').slice(0, 3).join(' | ')); });
    const B = report['streamBudget_' + width] = {};
    const over = (what, v, max, core) => { if (v > max) (core ? report.warnings : report.problems).push(name + ': ' + what + ' ' + v + ' > ' + max + (core ? ' (так делает ядро Lampa — без переписывания ядра не уложиться)' : '')); };
    try {
        await page.addInitScript(() => { try { localStorage.setItem('bs_gh_update', 'false'); localStorage.setItem('bs_look_asked', '1'); if (!sessionStorage.getItem('bs_bd_init')) { sessionStorage.setItem('bs_bd_init', '1'); localStorage.removeItem('bs_upd'); localStorage.setItem('bs_beta', 'true'); localStorage.setItem('bs_home_style', 'stream'); } } catch (e) {} });
        await page.goto(base + 'index.html');
        const up = await page.waitForFunction(() => document.querySelectorAll('.activity--active .card').length > 3, null, { timeout: 90000 }).then(() => true, () => false);
        if (!up) return report.warnings.push(name + ': карточки главной не появились за 90 с — не проверено');
        await page.waitForTimeout(5000);
        // запросы: одновременно в полёте (картинки / API) — во время серии нажатий
        const fly = { img: 0, api: 0, maxImg: 0, maxApi: 0, on: false };
        const kind = r => { const t = r.resourceType(); return t === 'image' ? 'img' : (t === 'xhr' || t === 'fetch') ? 'api' : ''; };
        page.on('request', r => { const k = kind(r); if (!k || !fly.on) return; r.__bs = 1; fly[k]++; fly['max' + (k === 'img' ? 'Img' : 'Api')] = Math.max(fly['max' + (k === 'img' ? 'Img' : 'Api')], fly[k]); });
        const done = r => { const k = kind(r); if (k && r.__bs) { fly[k] = Math.max(0, fly[k] - 1); r.__bs = 0; } };
        page.on('requestfinished', done); page.on('requestfailed', done);
        const cdp = await bctx.newCDPSession(page);
        await cdp.send('Performance.enable');
        await cdp.send('Profiler.enable');
        await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
        const series = async (n, gap) => {
            const keys = ['ArrowDown'];
            for (let i = 0; i < n - 1; i++) keys.push(i % 7 === 6 ? 'ArrowDown' : 'ArrowRight');
            let first = true;
            for (const k of keys) {
                await page.keyboard.press(k); await page.waitForTimeout(gap);
                if (first) { first = false; if (await onTab()) fail(name + ': серия нажатий началась на вкладках сервисов — «вправо» там меняет вкладку, замер не о нажатиях по афише и рядам'); }
            }
            return keys.length;
        };
        // «Назад» — в меню сверху. С 2.4.22 «вниз» из меню встаёт на строку вкладок сервисов (topDown → bsTabs), а «вправо» на
        // ней — смена вкладки: перестройка всей главной (задача 21), не нажатие по афише и рядам, о которых этот бюджет. Поэтому
        // на вкладки встаём до замера: серия начинается с них («вниз» → афиша, «вправо» по её кнопкам, «вниз» → ряды) — тот же
        // путь, что до 2.4.22 начинался из меню. Вкладок нет или «вниз» прошёл мимо них — серия идёт из меню, как раньше.
        const onTab = () => page.evaluate(() => { const f = document.querySelector('.activity--active .focus'); return !!(f && f.closest && f.closest('.bs-tabs')); });
        const toStart = async () => {
            await page.keyboard.press('Escape'); await page.waitForTimeout(1500);
            if (!await page.evaluate(() => !!document.querySelector('body.bs-tn-on .activity--active .bs-tabs .bs-tab'))) return;
            await page.keyboard.press('ArrowDown'); await page.waitForTimeout(700);
            if (!await onTab()) { await page.keyboard.press('Escape'); await page.waitForTimeout(1500); }
        };
        // профиль JS: время своего кода (bsstream.js) и всего JS на нажатие
        // deep — вниз по рядам до конца главной (замер «плавно» 2.4.25: чем глубже, тем дольше своё на нажатие — поиск по всему
        // экрану на каждом нажатии)
        const deepSeries = async (n, gap) => { for (let i = 0; i < n; i++) { await page.keyboard.press('ArrowDown'); await page.waitForTimeout(gap); } return n; };
        const prof = async (rate, n, deep) => {
            await toStart();
            await cdp.send('Emulation.setCPUThrottlingRate', { rate });
            const pm0 = (await cdp.send('Performance.getMetrics')).metrics;
            await cdp.send('Profiler.start');
            const presses = deep ? await deepSeries(n, 450) : await series(n, 450);
            await page.waitForTimeout(800);
            const { profile } = await cdp.send('Profiler.stop');
            // главный поток целиком на нажатие (задачи, раскладка, стили) — сюда входит и отрисовка кадров афиши, не только JS
            const pm1 = (await cdp.send('Performance.getMetrics')).metrics, pmv = (ms, k) => { const x = ms.find(m => m.name === k); return x ? x.value : 0; };
            const per = k => +((pmv(pm1, k) - pmv(pm0, k)) * 1000 / n).toFixed(1);
            if (process.env.BUDGET_PROF) fs.writeFileSync(path.join(process.env.BUDGET_PROF, 'budget-' + width + '-x' + rate + (deep ? '-deep' : '') + '.cpuprofile'), JSON.stringify(profile));
            await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
            // по каждому сэмплу: файл верхней функции; наше — ближайшая JS-функция (минуя встроенные и jQuery) из bsstream.js
            // (код ядра Lampa, который мы вызываем, — не наше: у него свой скрипт, хоть и без адреса)
            const self = {}, byId = {}, parent = {}; let ours = 0, js = 0;
            profile.nodes.forEach(nd => { byId[nd.id] = nd; (nd.children || []).forEach(c => { parent[c] = nd.id; }); });
            const file = nd => nd.callFrame.url ? nd.callFrame.url.split('?')[0].split('/').pop() : /^\(/.test(nd.callFrame.functionName) ? nd.callFrame.functionName : '(' + (nd.callFrame.functionName || 'native') + ')';
            profile.samples.forEach((id, i) => {
                const nd = byId[id], d = profile.timeDeltas[i] || 0, f = nd ? file(nd) : '?';
                self[f] = (self[f] || 0) + d;
                if (/^\((idle|program|garbage collector|root)\)$/.test(f)) return;
                js += d;
                for (let x = id; x !== undefined; x = parent[x]) {
                    const cf = byId[x] && byId[x].callFrame, u = cf ? cf.url.split('?')[0] : '';
                    if (!cf || cf.scriptId === '0' || /jquery\.js$/.test(u)) continue;        // DOM / встроенные и jQuery — к тому, кто вызвал
                    if (/bsstream\.js$/.test(u)) ours += d;
                    break;
                }
            });
            const top = Object.keys(self).filter(k => !/^\((idle|program|root)\)$/.test(k)).sort((a, b) => self[b] - self[a]).slice(0, 5).map(k => k + ' ' + Math.round(self[k] / 1000));
            return { presses, ourMs: +(ours / 1000 / presses).toFixed(1), allJsMs: Math.round(js / 1000 / presses), taskMs: per('TaskDuration'), layoutMs: per('LayoutDuration'), styleMs: per('RecalcStyleDuration'), top };
        };
        fly.on = true;
        B.x6 = await prof(6, 15);
        fly.on = false;
        B.x20 = await prof(20, 8);
        B.deep6 = await prof(6, 15, true);
        // 30 нажатий подряд — потом DOM, картинки, куча
        await toStart();
        // анимации: самое большое число одновременно идущих (CSS-переходы) — в каждом кадре этой серии
        await page.evaluate(() => { window.__bd = { max: 0, on: true }; window.__bdT = new Set(); const loop = () => { if (!__bd.on) return; document.querySelectorAll('.activity--active .items-line__title').forEach(t => __bdT.add(t.textContent.trim())); try { const n = document.getAnimations().filter(a => a.playState === 'running').length; if (n > __bd.max) __bd.max = n; } catch (e) {} requestAnimationFrame(loop); }; requestAnimationFrame(loop); });
        fly.on = true;
        await series(30, 250);
        fly.on = false;
        await page.waitForTimeout(2500);
        B.anim = await page.evaluate(() => { __bd.on = false; return __bd.max; });
        await cdp.send('HeapProfiler.enable'); await cdp.send('HeapProfiler.collectGarbage');
        const heap = (await cdp.send('Performance.getMetrics')).metrics.find(m => m.name === 'JSHeapUsedSize');
        B.heapMb = heap ? Math.round(heap.value / 1048576) : null;
        Object.assign(B, await page.evaluate(() => {
            const act = document.querySelector('.activity--active'), lines = [...act.querySelectorAll('.bs-sh .items-line')];
            const imgs = [...act.querySelectorAll('img')].filter(i => i.complete && i.naturalWidth > 0);
            const bd = [...act.querySelectorAll('.bs-sh__img')].filter(l => (l.style.backgroundImage || 'none') !== 'none');
            const bdUrl = bd.map(l => (/url\("?([^")]+)/.exec(l.style.backgroundImage) || [])[1] || '');
            const T = k => Lampa.Lang.translate(k), dup = [T('title_fire'), T('title_in_high_quality'), T('title_top_100') + ' - ' + T('menu_movies'), T('title_top_100') + ' - ' + T('menu_tv'), T('title_trailers') + ' - ' + T('title_new')];
            const seen = [...(window.__bdT || [])];
            return { dupRows: seen.filter(x => dup.indexOf(x) >= 0), seenRows: seen.length,
                dom: document.getElementsByTagName('*').length, domHome: act.getElementsByTagName('*').length, rows: lines.length,
                cardsRow: Math.max(0, ...lines.map(l => l.querySelectorAll('.card').length)), posters: imgs.length,
                posterPx: Math.max(0, ...imgs.map(i => i.naturalWidth)), imgMpx: +(imgs.reduce((a, i) => a + i.naturalWidth * i.naturalHeight, 0) / 1e6).toFixed(2),
                // фильтры и тени на экране (дороги в отрисовке на слабом ТВ) — только для сравнения, без предела
                fx: (() => { let f = 0, sh = 0; [...document.body.getElementsByTagName('*')].forEach(e => { const c = getComputedStyle(e); if ((c.filter && c.filter !== 'none') || (c.backdropFilter && c.backdropFilter !== 'none') || (c.webkitBackdropFilter && c.webkitBackdropFilter !== 'none')) f++; if (c.boxShadow && c.boxShadow !== 'none') sh++; }); return { filters: f, shadows: sh }; })(),
                backdrops: bd.length, backdropSize: bdUrl.map(u => (/\/t\/p\/(\w+)\//.exec(u) || [])[1] || u.slice(-20)) };
        }));
        B.maxImg = fly.maxImg; B.maxApi = fly.maxApi;
        // слои видеокарты на главной (с содержимым) и их память (ширина × высота × 4) — для сравнения, без предела
        try {
            await cdp.send('LayerTree.enable');
            const L = await new Promise(res => {
                const to = setTimeout(() => res(null), 4000);
                cdp.on('LayerTree.layerTreeDidChange', d => { if (d.layers) { clearTimeout(to); res(d.layers.filter(l => l.drawsContent)); } });
                page.evaluate(() => { document.body.style.outlineColor = document.body.style.outlineColor ? '' : 'transparent'; }).catch(() => {});
            });
            if (L) { B.layers = L.length; B.layerMb = Math.round(L.reduce((a, l) => a + l.width * l.height * 4, 0) / 1048576); }
            await cdp.send('LayerTree.disable');
        } catch (e) {}
        // свои пределы — поломка; пределы ядра Lampa — предупреждение с числом
        // владелец 2026-12-02: на главной «Стрима» нет рядов ядра, которые повторяют наши («Огонь!», «Топ 100», «В высоком качестве», «Трейлеры — Новинки»)
        if (B.dupRows.length) fail(name + ': на главной ряды ядра-повторы: ' + B.dupRows.join(', '));
        over('узлов DOM', B.dom, BUDGET.dom, true);
        over('рядов в DOM', B.rows, BUDGET.rows, true);
        over('карточек в ряду в DOM', B.cardsRow, BUDGET.cardsRow, true);
        over('декодированных постеров', B.posters, BUDGET.posters, true);
        over('слоёв кадра афиши с картинкой', B.backdrops, BUDGET.backdrops);
        if (B.backdropSize.some(s => /^(original|w1920|w2560|w3840)$/.test(s))) fail(name + ': кадр афиши больше 1280 px (' + B.backdropSize.join(',') + ')');
        over('одновременно идущих анимаций', B.anim, BUDGET.anim, true);
        over('картинок в полёте одновременно', B.maxImg, BUDGET.img, true);
        over('запросов API в полёте одновременно', B.maxApi, BUDGET.api, true);
        over('мс своего JS (bsstream.js) на нажатие при CPU ×6', B.x6.ourMs, BUDGET.ourKeyMs6);
        over('мс своего JS (bsstream.js) на нажатие «вниз» по рядам до конца главной при CPU ×6', B.deep6.ourMs, BUDGET.ourKeyMs6);
        over('мс всего JS на нажатие при CPU ×20', B.x20.allJsMs, BUDGET.keyMs20, true);
        over('МБ JS-кучи после 30 нажатий', B.heapMb, BUDGET.heapMb);
    } finally {
        await bctx.close();
    }
}

// «Стрим»: полоса и первая карточка (владелец 2026-12-02). (а) первая карточка ряда в фокусе (увеличенная, с рамкой) видна
// целиком: не под значками полосы и не обрезана краем ряда; (б) первый пункт полосы — «Sunic Apps»: ОК — настройки Lampa
// сразу на разделе «Sunic Apps», в нём первым «Профиль» (делает то же, что значок профиля Lampa), Назад — снова на этом пункте.
async function streamRail(width) {
    const height = width === 1920 ? 1080 : 720, name = '«Стрим» полоса ' + width + '×' + height;
    const bctx = await browser.newContext({ viewport: { width, height }, locale: 'ru-RU' });
    const page = await bctx.newPage();
    page.on('pageerror', e => { const s = String(e.stack || e.message); if (OURS.test(s)) report.ourErrors.push(s.split('\n').slice(0, 3).join(' | ')); });
    const R = report['streamRail_' + width] = {};
    const shot = async n => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, n + '-' + width + '.png') }); };
    const st = () => page.evaluate(() => {
        const f = document.querySelector('.selector.focus');
        return { ctrl: (Lampa.Controller.enabled() || {}).name, settings: document.body.classList.contains('settings--open'), open: document.body.classList.contains('menu--open'),
            act: f ? f.getAttribute('data-action') || '' : '', name: f ? f.getAttribute('data-name') || '' : '', text: f ? f.textContent.trim().replace(/\s+/g, ' ').slice(0, 40) : '' };
    });
    const key = async (k, ms) => { await page.keyboard.press(k); await page.waitForTimeout(ms || 700); return st(); };
    // первая карточка в фокусе: рамка (::after) и рост — внутри обрезки ряда и правее значков полосы
    const first = () => page.evaluate(() => {
        const f = document.querySelector('.activity--active .card.focus'), v = f && f.querySelector('.card__view');
        if (!v) return null;
        const b = v.getBoundingClientRect(), a = getComputedStyle(v, '::after'), k = b.width / (v.offsetWidth || b.width);
        const px = s => (parseFloat(s) || 0) * k, bw = px(a.borderLeftWidth);
        const ring = { l: b.left + Math.min(0, px(a.left)), t: b.top + Math.min(0, px(a.top)), r: b.right - Math.min(0, px(a.right)), b: b.bottom - Math.min(0, px(a.bottom)) };
        let clip = null; for (let e = v.parentElement; e && e !== document.body; e = e.parentElement) { const cs = getComputedStyle(e); if (cs.overflowX !== 'visible' || cs.clipPath !== 'none') { clip = e.getBoundingClientRect(); break; } }
        const icons = [...document.querySelectorAll('.menu .menu__item .menu__ico')].filter(i => i.offsetParent).map(i => i.getBoundingClientRect().right);
        const railR = icons.length ? Math.max(...icons) : 0, line = f.closest('.items-line'), ti = line && line.querySelector('.items-line__title');
        return { row: ti ? ti.textContent.trim() : '', first: !f.previousElementSibling || !f.previousElementSibling.classList.contains('card'), bw: Math.round(bw),
            ring: [Math.round(ring.l), Math.round(ring.t), Math.round(ring.r), Math.round(ring.b)], clip: clip && [Math.round(clip.left), Math.round(clip.top), Math.round(clip.right), Math.round(clip.bottom)], railR: Math.round(railR) };
    });
    try {
        await page.addInitScript(() => { try { localStorage.setItem('bs_gh_update', 'false'); localStorage.setItem('bs_look_asked', '1'); if (!sessionStorage.getItem('bs_rl_init')) { sessionStorage.setItem('bs_rl_init', '1'); localStorage.removeItem('bs_upd'); localStorage.setItem('bs_beta', 'true'); localStorage.setItem('bs_home_style', 'stream'); localStorage.setItem('bs_stream_topnav', 'false'); } } catch (e) {} });
        await page.addInitScript(css => { document.addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = css; document.head.appendChild(e); }); }, PLUGIN_SCALE);
        await page.goto(base + 'index.html');
        const up = await page.waitForFunction(() => document.querySelectorAll('.activity--active .card').length > 3, null, { timeout: 90000 }).then(() => true, () => false);
        if (!up) return report.warnings.push(name + ': карточки главной не появились за 90 с — не проверено');
        await page.waitForTimeout(5000);

        // (а) первая карточка первых двух рядов (топ 10 и кадры 16:9)
        R.first = [];
        for (let i = 0; i < 2; i++) {
            await key('ArrowDown', 1100);
            const g = await first();
            R.first.push(g);
            if (!g || !g.first) { report.warnings.push(name + ': фокус не на первой карточке ряда — не проверено'); continue; }
            if (g.ring[0] <= g.railR) fail(name + ': первая карточка ряда «' + g.row + '» в фокусе заходит под значки полосы (рамка ' + g.ring[0] + ' px, значки до ' + g.railR + ' px)');
            if (g.clip && (g.ring[0] < g.clip[0] || g.ring[1] < g.clip[1] || g.ring[3] > g.clip[3])) fail(name + ': первая карточка ряда «' + g.row + '» в фокусе обрезана краем ряда (рамка ' + g.ring.join(',') + ', обрезка ' + g.clip.join(',') + ')');
            await shot('firstcard-row' + (i + 1));
        }
        await key('Escape', 1200);

        // (б) полоса: первый пункт — «Sunic Apps»
        let o = await key('ArrowLeft', 900);
        for (let i = 0; i < 12 && o.ctrl === 'menu' && o.act !== 'bs_stream_apps'; i++) o = await key('ArrowUp', 250);
        // порядок на экране (полоса упорядочена CSS order, не порядком в DOM)
        const items = await page.evaluate(() => [...document.querySelectorAll('.menu .menu__item')].filter(e => e.offsetParent)
            .sort((x, y) => x.getBoundingClientRect().top - y.getBoundingClientRect().top).map(e => (e.querySelector('.menu__text') || e).textContent.trim()));
        R.rail = items;
        if (items[0] !== 'Sunic Apps') fail(name + ': первый пункт полосы не «Sunic Apps» (' + items.slice(0, 3).join(', ') + ')');
        if (items.indexOf('Профиль') >= 0) fail(name + ': на полосе остался «Профиль»');
        // «Турецких сериалов» на полосе нет (владелец 2026-12-03: подборка в «Мои сервисы», в меню сверху — свой пункт); все подписи
        // открытой полосы помещаются целиком
        if (items.indexOf('Турецкие сериалы') >= 0) fail(name + ': на полосе снова «Турецкие сериалы» (' + items.join(', ') + ')');
        R.cut = await page.evaluate(() => [...document.querySelectorAll('.menu .menu__item')].filter(e => e.offsetParent).map(e => {
            const t = e.querySelector('.menu__text'); if (!t) return null;
            const r = t.getBoundingClientRect(), m = (e.closest('.menu') || e).getBoundingClientRect();
            return { t: t.textContent.trim(), cut: t.scrollWidth > t.clientWidth + 1 || r.right > m.right + 1 || r.right > innerWidth };
        }).filter(x => x && x.cut).map(x => x.t));
        if (R.cut.length) fail(name + ': подписи полосы не помещаются: ' + R.cut.join(', '));
        await shot('rail');
        if (o.act !== 'bs_stream_apps') { fail(name + ': пультом не дойти до «Sunic Apps» на полосе (' + JSON.stringify(o) + ')'); return; }
        o = await key('Enter', 1200);
        const sect = await page.evaluate(() => { const b = document.querySelector('.settings__body'), sel = b ? [...b.querySelectorAll('.selector')].filter(e => !e.classList.contains('hide')) : [];
            return { names: sel.map(e => e.getAttribute('data-name') || e.getAttribute('data-component') || ''), profile: !!(b && b.querySelector('[data-name="bs_stream_profile"]')), head: !!document.querySelector('.head .open--profile') }; });
        R.section = sect; R.opened = o;
        await shot('rail-settings');
        // аудит дизайна 20: пояснения настроек в «Стриме» — не прозрачные, крупные (≥ 28 px при 1920, ≥ 19 px при 1280), контраст ≥ 4.5:1
        R.descr = await page.evaluate(() => {
            const rgb = c => (String(c).match(/[\d.]+/g) || [0, 0, 0]).map(Number);
            const lum = c => { const v = rgb(c).slice(0, 3).map(x => { x /= 255; return x <= .03928 ? x / 12.92 : Math.pow((x + .055) / 1.055, 2.4); }); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
            const bg = getComputedStyle(document.querySelector('.settings__content')).backgroundColor;
            const op = e => { let v = 1; for (; e && e.nodeType === 1; e = e.parentNode) v *= +getComputedStyle(e).opacity; return v; };
            return [...document.querySelectorAll('.settings__body .settings-param__descr')].filter(e => e.offsetParent && e.textContent.trim() && !e.closest('.focus')).map(e => {
                const x = lum(getComputedStyle(e).color), y = lum(bg);
                return { t: e.textContent.trim().slice(0, 30), px: parseFloat(getComputedStyle(e).fontSize), op: +op(e).toFixed(2), cr: +((Math.max(x, y) + .05) / (Math.min(x, y) + .05)).toFixed(2) };
            });
        });
        { const lim = width === 1920 ? 28 : 19, bad = R.descr.filter(d => d.px < lim - .5 || d.op < .99 || d.cr < 4.5);
          if (!R.descr.length) report.warnings.push(name + ': в разделе «Sunic Apps» нет пояснений — читаемость не проверена');
          if (bad.length) fail(name + ': пояснения настроек бледные или мелкие (аудит 20): ' + bad.slice(0, 3).map(d => d.t + ' ' + d.px + 'px op ' + d.op + ' ' + d.cr + ':1').join(' | ')); }
        if (!o.settings || o.ctrl !== 'settings_component' || sect.names.indexOf('bs_go_bs_player') < 0) fail(name + ': ОК на «Sunic Apps» не открыл раздел «Sunic Apps» (' + JSON.stringify(o) + ' ' + sect.names.slice(0, 4).join(',') + ')');
        if (sect.head && sect.names[0] !== 'bs_stream_profile') fail(name + ': в разделе «Sunic Apps» первым не «Профиль» (' + sect.names.slice(0, 3).join(',') + ')');
        if (!sect.head) report.warnings.push(name + ': у Lampa нет значка профиля — «Профиль» скрыт, не проверен');
        o = await key('Escape', 1000);
        R.back = o;
        if (o.settings || o.ctrl !== 'menu' || o.act !== 'bs_stream_apps') fail(name + ': Назад из «Sunic Apps» — не на пункте полосы «Sunic Apps» (' + JSON.stringify(o) + ')');
        // подраздел → Назад → «Sunic Apps» → Назад — снова на полосе
        o = await key('Enter', 1200);
        const sub = await page.evaluate(() => { const b = document.querySelector('.settings__body [data-name="bs_go_bs_iface"]'); if (b) Lampa.Controller.collectionFocus(b, b.parentNode); return !!b; });
        if (sub) {
            o = await key('Enter', 1000); o = await key('Escape', 1000); o = await key('Escape', 1000);
            R.subBack = o;
            if (o.settings || o.ctrl !== 'menu' || o.act !== 'bs_stream_apps') fail(name + ': подраздел → Назад → Назад — не на пункте полосы «Sunic Apps» (' + JSON.stringify(o) + ')');
        }
        // «Профиль» — то же, что значок профиля Lampa: окно выбора профиля
        if (sect.head) {
            o = await key('Enter', 1200);
            o = await st();
            if (o.name !== 'bs_stream_profile') await page.evaluate(() => { const b = document.querySelector('.settings__body [data-name="bs_stream_profile"]'); if (b) Lampa.Controller.collectionFocus(b, b.parentNode); });
            o = await key('Enter', 1500);
            R.profile = o;
            if (o.settings) fail(name + ': «Профиль» в «Sunic Apps» не закрыл настройки (' + JSON.stringify(o) + ')');
            else if (o.ctrl === 'items_line' || o.ctrl === 'content' || o.ctrl === 'bs_stream_bill') report.warnings.push(name + ': «Профиль» — окно выбора профиля не открылось (нет профилей CUB?) (' + o.ctrl + ')');
            await shot('rail-profile');
            await key('Escape', 900);
        }
        // тестировщик 2.4.19 B: каждый пункт полосы — ОК → Назад — фокус снова на этом пункте (не на «Смотреть» афиши); стрелки работают
        R.railBack = [];
        const acts = ['bs_stream_search', 'tv', 'bs_turk', 'movie', 'bs_stream_np', 'bs_stream_list', 'bs_stream_cont', 'settings'];
        for (const a of acts) {
            await page.evaluate(() => { if (document.body.classList.contains('settings--open')) Lampa.Controller.toggle('content'); });
            const at = await page.evaluate(a => { const el = document.querySelector('.menu .menu__item[data-action="' + a + '"]'); if (!el || !el.offsetParent) return false; Lampa.Controller.toggle('menu'); Lampa.Controller.collectionFocus(el, document.querySelector('.menu')); return true; }, a);
            if (!at) { R.railBack.push(a + ': нет на полосе'); continue; }
            await page.waitForTimeout(400);
            let s0 = await st();
            if (s0.act !== a) { R.railBack.push(a + ': фокус не встал'); continue; }
            await key('Enter', 3000);
            let s1 = await key('Escape', 2000);
            if (s1.ctrl !== 'menu' && s1.act !== a) s1 = await key('Escape', 2000);       // окно поверх экрана (если было) — второй Назад
            R.railBack.push(a + ' → ' + s1.ctrl + '/' + s1.act + '/' + s1.text);
            if (s1.ctrl !== 'menu' || s1.act !== a) { fail(name + ': ОК на пункте полосы «' + a + '» → Назад — фокус не на этом пункте (' + JSON.stringify(s1) + ')'); continue; }
            const s2 = await key('ArrowRight', 900);
            if (s2.ctrl === 'menu') fail(name + ': после Назад на пункт «' + a + '» стрелка вправо не уводит из полосы (' + JSON.stringify(s2) + ')');
        }
    } finally {
        await bctx.close();
    }
}

// «Хронология» (bschrono.js) — «Как в Lampa» и «Стрим», 1280×720 и 1920×1080: карточка «Звёздных войн IV» — кнопка «Хронология»
// сразу за «Смотреть»; ОК — экран: «Вы здесь», линия, «По сюжету / По выходу», легенда; узлы на экране и не наезжают друг на
// друга; ←→ по линии (фокус всегда виден, и на длинной франшизе — MCU, 20+ фильмов), ↑↓ на ответвления; ОК на фильме — его
// карточка, Назад — снова экран на том же фильме, ещё Назад — карточка с фокусом на «Хронологии». --chrono-only — только она.
// Поиск «Стрима» → фильм → Назад (жалоба владельца 2026-12-02 с ТВ: после возврата окно поиска обрезано, пульт не работает,
// Назад не нажимается): экран поиска виден целиком, как до карточки; стрелки двигают фокус, Enter печатает, Назад — на главную.
async function streamSearchBack(width) {
    const height = width === 1920 ? 1080 : 720, name = '«Стрим»: поиск → фильм → Назад ' + width + '×' + height;
    const bctx = await browser.newContext({ viewport: { width, height }, locale: 'ru-RU' });
    const page = await bctx.newPage();
    page.on('pageerror', e => { const s = String(e.stack || e.message); if (OURS.test(s)) report.ourErrors.push(s.split('\n').slice(0, 3).join(' | ')); });
    const rep = report['streamSearchBack_' + width] = {};
    const shot = async n => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'ssb-' + n + '-' + width + '.png') }); };
    const st = () => page.evaluate(() => {
        const f = document.querySelector('.selector.focus'), a = Lampa.Activity.active() || {}, c = a.activity && a.activity.component;
        return { ctrl: (Lampa.Controller.enabled() || {}).name, comp: a.component, cls: f ? String(f.className) : '',
            text: f ? f.textContent.trim().replace(/\s+/g, ' ').slice(0, 60) : '', q: c && c._query ? c._query() : null };
    });
    const key = async (k, ms) => { await page.keyboard.press(k); await page.waitForTimeout(ms || 600); return st(); };
    // части экрана поиска: где они и какая доля видна (край окна и предки с overflow ≠ visible обрезают)
    const geo = () => page.evaluate(() => {
        const vis = el => {
            if (!el || !el.offsetParent) return null;
            const r = el.getBoundingClientRect();
            let x0 = Math.max(0, r.left), y0 = Math.max(0, r.top), x1 = Math.min(innerWidth, r.right), y1 = Math.min(innerHeight, r.bottom);
            for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
                const cs = getComputedStyle(p);
                if (cs.overflowX === 'visible' && cs.overflowY === 'visible') continue;
                const pr = p.getBoundingClientRect();
                x0 = Math.max(x0, pr.left); y0 = Math.max(y0, pr.top); x1 = Math.min(x1, pr.right); y1 = Math.min(y1, pr.bottom);
            }
            const area = Math.max(0, x1 - x0) * Math.max(0, y1 - y0), full = r.width * r.height;
            return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), shown: full ? +(area / full).toFixed(2) : 0 };
        };
        const A = '.activity--active ';
        return { ss: vis(document.querySelector(A + '.bs-ss')), kb: vis(document.querySelector(A + '.bs-ss__kb')), keys: vis(document.querySelector(A + '.bs-ss__keys')),
            row: vis(document.querySelector(A + '.bs-ss__row')), res: vis(document.querySelector(A + '.bs-ss__res')),
            tiles: [...document.querySelectorAll(A + '.bs-ss__tile')].slice(0, 8).map(vis), n: document.querySelectorAll(A + '.bs-ss__tile').length };
    });
    // клавиша экранной клавиатуры: фокус на неё пультом и Enter (как человек)
    const press = async label => {
        const ok = await page.evaluate(t => {
            const k = [...document.querySelectorAll('.activity--active .bs-ss__key')].find(x => x.textContent.trim().toLowerCase() === t);
            if (k) Lampa.Controller.collectionFocus(k, document.querySelector('.activity--active .bs-ss'));
            return !!k;
        }, label.toLowerCase());
        if (ok) await key('Enter', 60);
        return ok;
    };
    try {
        await page.addInitScript(() => { try { localStorage.setItem('bs_gh_update', 'false'); localStorage.setItem('bs_look_asked', '1'); if (!sessionStorage.getItem('bs_ssb_init')) { sessionStorage.setItem('bs_ssb_init', '1'); localStorage.removeItem('bs_upd'); localStorage.setItem('bs_beta', 'true'); localStorage.setItem('bs_home_style', 'stream'); } } catch (e) {} });
        await page.addInitScript(css => { document.addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = css; document.head.appendChild(e); }); }, PLUGIN_SCALE);
        await page.goto(base + 'index.html');
        const up = await page.waitForFunction(() => document.querySelectorAll('.activity--active .card').length > 3, null, { timeout: 90000 }).then(() => true, () => false);
        if (!up) return report.warnings.push(name + ': карточки главной не появились за 90 с — не проверено');
        await page.waitForTimeout(4000);
        await page.evaluate(() => BSStream.openSearch());
        await page.waitForTimeout(2500);
        let o = await st();
        if (o.comp !== 'bs_stream_search') return fail(name + ': поиск «Стрима» не открылся (' + o.comp + ')');
        // клавиатура — ЙЦУКЕН (как обычная), «EN» — QWERTY и печатает латиницу, раскладка запоминается; обычная клавиатура
        // (браузер, MSX на ПК) печатает в запрос; «Очистить» стирает всё
        const rowsTxt = () => page.evaluate(() => [...document.querySelectorAll('.activity--active .bs-ss__krow')].map(r => r.textContent));
        const kbd = rep.layout = await rowsTxt();
        if (kbd[0] !== 'йцукенгшщзхъ' || kbd[1] !== 'фывапролджэ' || kbd[2] !== 'ячсмитьбюё-') fail(name + ': клавиатура не ЙЦУКЕН (' + kbd.join(' / ') + ')');
        await shot('kbd-ru');
        if (SHOTS_KBD) await page.screenshot({ path: path.join(SHOTS_KBD, 'kbd-ru-' + width + '.png') });
        await press('EN');
        const kbdEn = rep.layoutEn = await rowsTxt();
        for (const ch of 'film') await press(ch);
        o = await st();
        const remEn = await page.evaluate(() => localStorage.getItem('bs_stream_kb'));
        if (SHOTS_KBD) await page.screenshot({ path: path.join(SHOTS_KBD, 'kbd-en-' + width + '.png') });
        if (kbdEn[0] !== 'qwertyuiop' || o.q !== 'film' || remEn !== 'en') fail(name + ': «EN» — не QWERTY или не печатает латиницу / не запомнилась (' + kbdEn.join(' / ') + ', «' + o.q + '», ' + remEn + ')');
        await press('Очистить');
        await page.keyboard.type('xy'); await page.waitForTimeout(200);
        o = await st();
        if (o.q !== 'xy') fail(name + ': обычная клавиатура не печатает в запрос («' + o.q + '»)');
        await press('Очистить'); await press('RU');
        o = await st();
        if (o.q !== '' || (await rowsTxt())[0] !== 'йцукенгшщзхъ') fail(name + ': «Очистить» / «RU» не сработали («' + o.q + '»)');
        for (const ch of 'гарри поттер') if (!await press(ch === ' ' ? 'Пробел' : ch)) return fail(name + ': на клавиатуре нет «' + ch + '»');
        o = await st();
        if (o.q !== 'гарри поттер') fail(name + ': набрали с клавиатуры «' + o.q + '», а не «гарри поттер»');
        await page.waitForFunction(() => /Лучшие|Ничего/.test((document.querySelector('.activity--active .bs-ss__title') || {}).textContent || ''), null, { timeout: 20000 }).catch(() => {});
        await page.waitForTimeout(1500);
        const before = rep.before = await geo();
        if (!before.n) return report.warnings.push(name + ': поиск «гарри поттер» ничего не вернул (нет сети?) — не проверено');
        await shot('before');
        // в результаты пультом: Пробел → вправо до конца ряда → на плитку; Enter — карточка фильма
        await press('Пробел');
        o = await st();
        for (let i = 0; i < 6 && !/bs-ss__tile/.test(o.cls); i++) o = await key('ArrowRight', 300);
        if (!/bs-ss__tile/.test(o.cls)) return fail(name + ': вправо с клавиатуры — не на результат («' + o.text + '»)');
        rep.tile = o.text;
        o = await key('Enter', 6000);
        if (o.comp !== 'full') return fail(name + ': Enter на результате не открыл карточку (' + o.comp + ')');
        await shot('full');
        o = rep.back = await key('Backspace', 4000);
        const after = rep.after = await geo();
        await shot('after');
        if (o.comp !== 'bs_stream_search') return fail(name + ': Назад с карточки — не в поиск (' + o.comp + ')');
        // (a) экран поиска виден целиком и на том же месте, что до карточки
        const cut = [];
        ['ss', 'kb', 'keys', 'row', 'res'].forEach(k => {
            const b = before[k], a = after[k];
            if (!a) cut.push(k + ': пропал');
            else if (a.shown < 0.98) cut.push(k + ': виден на ' + Math.round(a.shown * 100) + '%');
            else if (b && (Math.abs(a.x - b.x) > 2 || Math.abs(a.y - b.y) > 2 || Math.abs(a.w - b.w) > 2 || Math.abs(a.h - b.h) > 2)) cut.push(k + ': ' + JSON.stringify(b) + ' → ' + JSON.stringify(a));
        });
        before.tiles.forEach((b, i) => { const a = after.tiles[i]; if (b && b.shown > 0.98 && (!a || a.shown < 0.98)) cut.push('плитка ' + (i + 1) + ': видна на ' + (a ? Math.round(a.shown * 100) : 0) + '%'); });
        if (cut.length) fail(name + ' (a): после возврата экран поиска обрезан/сдвинут — ' + cut.join('; '));
        // (b) пульт на поиске: стрелки двигают фокус, Enter на клавише печатает
        if (o.ctrl !== 'content' || !o.cls) fail(name + ' (b): после возврата пульт не на поиске (контроллер ' + o.ctrl + ', фокус «' + o.text + '»)');
        const p1 = o.text + o.cls;
        for (let i = 0; i < 4 && /bs-ss__tile|bs-ss__chip/.test(o.cls); i++) o = await key('ArrowLeft', 400);     // из результатов — на клавиатуру
        for (let i = 0; i < 3 && /wide|voice/.test(o.cls); i++) o = await key('ArrowUp', 400);                     // с «Пробела» — на буквы
        if (o.text + o.cls === p1) fail(name + ' (b): после возврата стрелки не двигают фокус («' + o.text + '»)');
        else if (/bs-ss__key/.test(o.cls) && !/wide|voice/.test(o.cls)) {
            const was = o.q, ch = o.text;
            o = await key('Enter', 500);
            if (o.q !== was + ch) fail(name + ' (b): после возврата Enter на клавише «' + ch + '» не печатает (запрос «' + o.q + '»)');
        } else fail(name + ' (b): после возврата влево — не на клавишу («' + o.text + '», ' + o.ctrl + ')');
        // «Недавние запросы»: открыли результат «гарри поттер» — после «Очистить» он первым в недавних; с клавиатуры вправо — на
        // него; ОК — запрос в поле и поиск
        await press('Очистить'); await page.waitForTimeout(1200);
        const recent = rep.recent = await page.evaluate(() => [...document.querySelectorAll('.activity--active .bs-ss__rq')].map(b => b.textContent.trim()));
        if (SHOTS_KBD) await page.screenshot({ path: path.join(SHOTS_KBD, 'recent-' + width + '.png') });
        if (recent[0] !== 'гарри поттер' || recent[recent.length - 1] !== 'Очистить историю') fail(name + ': «Недавние запросы» — нет «гарри поттер» первым или «Очистить историю» (' + recent.join(' | ') + ')');
        else {
            await page.evaluate(() => { const k = document.querySelector('.activity--active .bs-ss__krow .bs-ss__key:last-child'); Lampa.Controller.collectionFocus(k, document.querySelector('.activity--active .bs-ss')); });
            o = await key('ArrowRight', 400);
            if (o.text !== 'гарри поттер') fail(name + ': вправо с клавиатуры — не на недавний запрос («' + o.text + '»)');
            o = await key('Enter', 3500);
            const rt = await page.evaluate(() => (document.querySelector('.activity--active .bs-ss__title:not(.bs-ss__recent .bs-ss__title)') || {}).textContent);
            if (o.q !== 'гарри поттер' || !/Лучшие|Ищем/.test(rt || '')) fail(name + ': ОК на недавнем запросе — не ищет («' + o.q + '», ' + rt + ')');
        }
        // (d) пульт остался на заглушке ядра (ActivitySlide.start: невидимый 'content' без кнопок, работает только «влево»;
        // так бывает, когда окно — загрузка, реклама перед видео — закрывается уже после «Назад» и возвращает пульт
        // в 'content'): экран сам снова берёт пульт
        const stuck = async () => {
            await page.evaluate(() => {
                Lampa.Controller.add('content', { invisible: true, toggle() { Lampa.Controller.clear(); }, left() { Lampa.Controller.toggle('menu'); },
                    up() { Lampa.Controller.toggle('head'); }, back() { Lampa.Activity.backward(); } });
                Lampa.Controller.toggle('content');
            });
            await page.waitForTimeout(1500);
            const s0 = await st(), s1 = await key('ArrowDown', 500);
            return { ctrl: s1.ctrl, moved: s1.text + s1.cls !== s0.text + s0.cls && s1.ctrl !== 'menu', text: s1.text };
        };
        o = rep.stuckSearch = await stuck();
        if (!o.moved) fail(name + ' (d): поиск — пульт остался на заглушке ядра, стрелки не работают (' + o.ctrl + ')');
        // (c) Назад — из поиска на главную
        o = rep.exit = await key('Backspace', 2500);
        if (o.comp !== 'main') fail(name + ' (c): Назад из поиска (после карточки) — не на главную (' + o.comp + ', ' + o.ctrl + ')');
        // то же на главной и на карточке фильма (жалоба владельца: на карточке после «Назад» работает только «влево»)
        await page.waitForTimeout(1500);
        o = rep.stuckHome = await stuck();
        if (!o.moved) fail(name + ' (d): главная — пульт остался на заглушке ядра (' + o.ctrl + ')');
        await page.evaluate(() => Lampa.Activity.push({ url: '', component: 'full', id: 671, method: 'movie', card: { id: 671, title: 'Гарри Поттер и философский камень', source: 'tmdb' }, source: 'tmdb' }));
        await page.waitForTimeout(7000);
        o = await st();
        if (o.comp !== 'full' || o.ctrl !== 'full_start') report.warnings.push(name + ': карточка фильма не открылась (' + o.comp + ', ' + o.ctrl + ') — (d) на карточке не проверено');
        else {
            o = rep.stuckFull = await stuck();
            if (!o.moved) fail(name + ' (d): карточка фильма — пульт остался на заглушке ядра, работает только «влево» (' + o.ctrl + ')');
            // (e) «Смотреть» → «Назад» на заставке, плеер ещё не начал: ссылка, запрошенная до отмены, приходит позже — плеер
            // (и реклама ядра перед ним, где «Назад» не работает) не открывается поверх карточки; пульт на кнопках карточки
            const veil = await page.evaluate(() => { const b = document.querySelector('.activity--active .bs-watch'); if (b) Lampa.Controller.collectionFocus(b, b.parentNode); return !!b; });
            if (!veil) report.warnings.push(name + ': на карточке нет «Смотреть» Sunic Apps — (e) не проверено');
            else {
                o = await key('Enter', 1500);
                const on = await page.evaluate(() => !!document.querySelector('.bs-veil'));
                o = await key('Backspace', 1500);
                // запоздалый ответ источника — как его зовёт плагин
                rep.lateBefore = await page.evaluate(() => ({ stale: !!(window.BSSources && BSSources.stalePlay && BSSources.stalePlay()), player: !!Lampa.Player.opened(), comp: Lampa.Activity.active().component, ctrl: Lampa.Controller.enabled().name }));
                await page.evaluate(() => { try { Lampa.Player.play({ url: 'http://127.0.0.1:9/late.mp4', title: 'late' }); } catch (e) {} });
                await page.waitForTimeout(6000);
                o = rep.lateVeil = Object.assign(await st(), { veil: on, player: await page.evaluate(() => !!(Lampa.Player.opened && Lampa.Player.opened())), ad: await page.evaluate(() => !!document.querySelector('.ad-preroll')) });
                if (!on) report.warnings.push(name + ': заставка «Смотреть» не появилась — (e) проверено без неё');
                else if (o.player || o.ad || o.comp !== 'full' || o.ctrl !== 'full_start') fail(name + ' (e): «Назад» на заставке — потом всё равно открылись реклама/плеер или пульт не на карточке (' + JSON.stringify(o) + ')');
                if (o.player) await key('Backspace', 1500);
            }
        }
    } finally {
        await bctx.close();
    }
}

async function chronoCheck(style, width) {
    const height = width === 1920 ? 1080 : 720, name = '«Хронология» (' + (style || 'как в Lampa') + ') ' + width + '×' + height;
    const bctx = await browser.newContext({ viewport: { width, height }, locale: 'ru-RU' });
    const page = await bctx.newPage();
    page.on('pageerror', e => { const s = String(e.stack || e.message); if (OURS.test(s)) report.ourErrors.push(s.split('\n').slice(0, 3).join(' | ')); });
    const rep = report['chrono_' + (style || 'lampa') + '_' + width] = {};
    // индекс франшиз: CHRONO_DATA=<папка сборки tools/chrono_build.py> — отдаём его вместо ветки chrono-data
    if (process.env.CHRONO_DATA) await bctx.route(/chrono-data\/(index|f\d+)\.json$/, route => {
        const f = path.join(process.env.CHRONO_DATA, route.request().url().split('/').pop());
        return fs.existsSync(f) ? route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: fs.readFileSync(f) }) : route.abort();
    });
    const wdReq = [], idxOk = [];
    page.on('request', r => { if (/wikidata\.org|qlever\./.test(r.url())) wdReq.push(r.url()); });
    page.on('response', r => { if (/chrono-data\/index\.json$/.test(r.url()) && r.ok()) idxOk.push(r.url()); });
    const shot = async n => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'chrono-' + (style || 'lampa') + '-' + n + '-' + width + '.png') }); };
    const st = () => page.evaluate(() => {
        const a = document.querySelector('.activity--active'), f = a && a.querySelector('.selector.focus'), r = f ? f.getBoundingClientRect() : null;
        return { ctrl: (Lampa.Controller.enabled() || {}).name, comp: (Lampa.Activity.active() || {}).component, cls: f ? String(f.className) : '',
            id: f ? f.getAttribute('data-id') : null, text: f ? f.textContent.trim().replace(/\s+/g, ' ').slice(0, 80) : '',
            vis: r ? r.left >= -1 && r.right <= innerWidth + 1 && r.top >= -1 && r.bottom <= innerHeight + 1 : false,
            // обзор 2026-12-24 B7: узел в фокусе — в безопасной зоне 5 % по ширине (был в 38–50 px от края при 1920)
            safe: r ? r.left >= innerWidth * .05 - 1 && r.right <= innerWidth * .95 + 1 : false, left: r ? Math.round(r.left) : null,
            card: ((Lampa.Activity.active() || {}).card || {}).id,
            // скриншот 1920: строка «КАК СВЯЗАНЫ ФИЛЬМЫ · ПОСМОТРЕНО …» заходила под «Следующий: …» — шапка не наезжает на кнопки
            headOver: (() => { const hd = a && a.querySelector('.bs-chr__head'), tg = a && a.querySelector('.bs-chr__toggle'); if (!hd || !tg) return false;
                return [].some.call(hd.children, e => { const x = e.getBoundingClientRect(); return [].some.call(tg.children, b => { const y = b.getBoundingClientRect();
                    return y.width > 0 && x.right > y.left + 1 && x.left < y.right - 1 && x.bottom > y.top + 1 && x.top < y.bottom - 1; }); }); })() };
    });
    const key = async (k, ms) => { await page.keyboard.press(k); await page.waitForTimeout(ms || 600); return st(); };
    const openCard = async (id, title) => {
        await page.evaluate(o => Lampa.Activity.push({ url: '', component: 'full', id: o.id, method: 'movie', card: { id: o.id, title: o.title, source: 'tmdb' }, source: 'tmdb' }), { id, title });
        return page.waitForFunction(() => !!document.querySelector('.activity--active .bs-chrono-btn'), null, { timeout: 25000 }).then(() => true, () => false);
    };
    const pressChrono = async () => {
        await page.evaluate(() => { const b = document.querySelector('.activity--active .bs-chrono-btn'); Lampa.Controller.collectionFocus(b, b.parentNode); });
        await page.waitForTimeout(400);
        await page.keyboard.press('Enter');
        return page.waitForFunction(() => document.querySelectorAll('.activity--active .bs-chr__node').length > 1, null, { timeout: 30000 }).then(() => true, () => false);
    };
    // разметка экрана: узлы на экране по вертикали и не наезжают друг на друга, шапка и легенда не наезжают на узлы
    const geom = () => page.evaluate(() => {
        const a = document.querySelector('.activity--active'), nodes = [...a.querySelectorAll('.bs-chr__node')], R = e => e.getBoundingClientRect();
        const o = { n: nodes.length, here: a.querySelectorAll('.bs-chr__node--here').length, modes: a.querySelectorAll('.bs-chr__mode:not(.bs-chr__mode--next)').length,
            title: (a.querySelector('.bs-chr__title') || {}).textContent || '', legend: (a.querySelector('.bs-chr__legend') || {}).textContent || '',
            pre: a.querySelectorAll('.bs-chr__node--pre').length, spin: a.querySelectorAll('.bs-chr__node--spin').length, outV: [], overlap: [], headHit: 0, legHit: 0,
            // самый мелкий текст и названия фильмов (px) — читаемость с дивана (QA9: подписи 9–15 px)
            minText: Math.min.apply(null, [...a.querySelectorAll('.bs-chr__tag, .bs-chr__sub, .bs-chr__legend, .bs-chr__kick, .bs-chr__info, .bs-chr__mode')]
                .filter(e => e.offsetParent).map(e => parseFloat(getComputedStyle(e).fontSize))),
            minName: Math.min.apply(null, [...a.querySelectorAll('.bs-chr__name')].map(e => parseFloat(getComputedStyle(e).fontSize))),
            head: getComputedStyle(document.querySelector('.head')).display };
        // аудит дизайна 15–17: подписи ответвлений не обрезаны (название — до двух строк, метка — целиком); будущие фильмы —
        // текст не затемнён (тусклый только кадр); «Вы здесь» — контраст к фону узла не ниже 4.5:1
        const rgb = c => (String(c).match(/[\d.]+/g) || [0, 0, 0]).map(Number);
        const lum = c => { const v = rgb(c).slice(0, 3).map(x => { x /= 255; return x <= .03928 ? x / 12.92 : Math.pow((x + .055) / 1.055, 2.4); }); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
        const ratio = (f, b) => { const x = lum(f), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
        o.brCut = [];
        nodes.filter(e => e.classList.contains('bs-chr__node--br')).forEach(e => {
            const nm = e.querySelector('.bs-chr__name'), tg = e.querySelector('.bs-chr__tag');
            // строк в тексте больше, чем помещается (scrollHeight у -webkit-line-clamp бывает выше на пару пикселей — считаем строки)
            const lh = nm ? parseFloat(getComputedStyle(nm).lineHeight) || 1 : 1;
            if (nm && (Math.round(nm.scrollHeight / lh) > Math.round(nm.clientHeight / lh) || nm.scrollWidth > nm.clientWidth + 1)) o.brCut.push(nm.textContent + ' (' + nm.scrollHeight + '/' + nm.clientHeight + ')');
            if (tg && tg.scrollWidth > tg.clientWidth + 1) o.brCut.push('метка: ' + tg.textContent);
        });
        o.brNames = nodes.filter(e => e.classList.contains('bs-chr__node--br')).map(e => (e.querySelector('.bs-chr__name') || {}).textContent);
        o.soon = nodes.filter(e => e.classList.contains('bs-chr__node--soon')).map(e => {
            const tx = e.querySelector('.bs-chr__text');
            return { id: e.getAttribute('data-id'), op: +getComputedStyle(e).opacity, txt: tx ? +getComputedStyle(tx).opacity : 1 };
        });
        o.soonDim = o.soon.filter(x => x.op < .99 || x.txt < .99).map(x => x.id + ':' + x.op + '/' + x.txt);
        const hn = a.querySelector('.bs-chr__node--here'), ht = hn && hn.querySelector('.bs-chr__tag');
        o.hereTag = ht ? ht.textContent : '';
        o.hereContrast = ht ? +ratio(getComputedStyle(ht).color, getComputedStyle(hn).backgroundColor).toFixed(2) : 0;
        o.hereCut = !!ht && ht.scrollWidth > ht.clientWidth + 1;
        const head = R(a.querySelector('.bs-chr__head')), leg = R(a.querySelector('.bs-chr__legend')), map = R(a.querySelector('.bs-chr__map'));
        o.fullColumns = nodes.filter(e => !e.classList.contains('bs-chr__node--br') && R(e).left >= map.left && R(e).right <= map.right).length;
        o.legendTop = leg.top;
        o.bottomMargin = innerHeight - leg.bottom;
        const info = a.querySelector('.bs-chr__info');
        o.fullTitleFits = info.scrollHeight <= info.clientHeight + 1 && info.scrollWidth <= info.clientWidth + 1;
        nodes.forEach((e, i) => {
            const r = R(e);
            if (r.top < 0 || r.bottom > innerHeight) o.outV.push(e.getAttribute('data-id'));
            // схема режется краем своей области (overflow:hidden) — узел виден не целиком (аудит 15: ответвления выросли)
            if (r.top < map.top - 1 || r.bottom > map.bottom + 1) o.outV.push(e.getAttribute('data-id') + ' (за краем схемы)');
            // ревью 2.4.64: рамка фокуса (4 px + отступ) у ответвлений тоже внутри схемы — в «Стриме» верх срезался
            if (e.classList.contains('bs-chr__node--br') && (r.top - 5 < map.top || r.bottom + 5 > map.bottom)) o.outV.push(e.getAttribute('data-id') + ' (рамка фокуса за краем схемы)');
            if (r.top < head.bottom - 2 && r.right > 0 && r.left < innerWidth) o.headHit++;
            if (r.bottom > leg.top + 2 && r.right > 0 && r.left < innerWidth) o.legHit++;
            for (let j = i + 1; j < nodes.length; j++) {
                const q = R(nodes[j]);
                if (r.left < q.right - 1 && q.left < r.right - 1 && r.top < q.bottom - 1 && q.top < r.bottom - 1) o.overlap.push(e.getAttribute('data-id') + '/' + nodes[j].getAttribute('data-id'));
            }
        });
        return o;
    });
    // положение схемы: track.style.top, «Вы здесь» и шрифт экрана (ревью 2.4.17 #1: из кеша схема рисовалась до показа экрана —
    // прижималась к верху); слово «Хронология» над названием (QA 2.4.17 D: в шапке Lampa оно уже есть)
    const place = () => page.evaluate(() => {
        const a = document.querySelector('.activity--active'), tr = a.querySelector('.bs-chr__track'), h = a.querySelector('.bs-chr__node--here');
        const r = h ? h.getBoundingClientRect() : { top: -1, left: -1 }, k = a.querySelector('.bs-chr__kick');
        return { top: tr.style.top, hereTop: Math.round(r.top), font: a.querySelector('.bs-chr').style.fontSize, kick: k ? k.innerText.trim() : '' };
    });
    try {
        await page.addInitScript(s => { try { localStorage.setItem('bs_gh_update', 'false'); localStorage.setItem('bs_look_asked', '1'); if (!sessionStorage.getItem('bs_chr_init')) { sessionStorage.setItem('bs_chr_init', '1'); localStorage.removeItem('bs_upd'); if (s) localStorage.setItem('bs_home_style', s); } } catch (e) {} }, style);
        await page.goto(base + 'index.html');
        const up = await page.waitForFunction(() => window.Lampa && Lampa.Activity && Lampa.Activity.active && window.BSChrono && document.querySelectorAll('.activity--active .card').length > 3, null, { timeout: 90000 }).then(() => true, () => false);
        if (!up) return report.warnings.push(name + ': главная не загрузилась за 90 с (TMDB/CUB не ответил?) — не проверено');
        await page.waitForTimeout(3000);
        if (!await openCard(11, 'Звёздные войны')) {
            const net = await page.evaluate(() => !!document.querySelector('.activity--active .full-start-new__buttons'));
            return net ? fail(name + ': на карточке «Звёздных войн» нет кнопки «Хронология»') : report.warnings.push(name + ': карточка не открылась (TMDB?) — не проверено');
        }
        await page.waitForTimeout(3000);             // «Смотреть» Sunic Apps (bsmenu.js) встаёт позже — кнопка переезжает за неё
        const pos = await page.evaluate(() => {
            // «Смотреть» — та кнопка, что видна: в «Стриме» своя (.bs-sf-play), кнопка bsmenu.js (.bs-watch) там спрятана
            const a = document.querySelector('.activity--active'), b = a.querySelector('.bs-chrono-btn'),
                w = [...a.querySelectorAll('.full-start-new__buttons .bs-sf-play, .full-start-new__buttons .bs-watch, .full-start-new__buttons .button--priority')].find(e => e.offsetParent && getComputedStyle(e).display !== 'none') || null;
            const vis = [...a.querySelectorAll('.full-start-new__buttons > .selector')].filter(e => e.offsetParent && getComputedStyle(e).display !== 'none')
                .map(e => ({ e, r: e.getBoundingClientRect() })).sort((x, y) => (Math.abs(x.r.top - y.r.top) > 5 ? x.r.top - y.r.top : x.r.left - y.r.left)).map(x => x.e);
            const br = b.getBoundingClientRect();
            return { watch: !!w, next: w ? vis[vis.indexOf(w) + 1] === b : vis[0] === b || vis[1] === b, text: b.textContent.trim(), on: br.width > 0 && br.bottom <= innerHeight && br.right <= innerWidth,
                order: vis.map(e => e.textContent.trim().slice(0, 20) || e.className.split(' ').pop()) };
        });
        rep.button = pos;
        rep.index = idxOk.length;
        if (idxOk.length && wdReq.length) fail(name + ': при открытии карточки из индекса был запрос к Wikidata (' + wdReq.length + ')');
        if (!pos.on || pos.text !== 'Хронология') fail(name + ': кнопка «Хронология» не видна или без надписи');
        if (!pos.next) fail(name + ': «Хронология» не сразу за «Смотреть» (' + pos.order.join(' | ') + ')');
        await shot('card');
        if (!await pressChrono()) return fail(name + ': ОК на «Хронологии» — экран не открылся или пустой (Wikidata/TMDB?)');
        await page.waitForTimeout(1500);
        let o = await st();
        const g = await geom();
        rep.screen = { g, focus: o };
        if (o.comp !== 'bs_chrono') fail(name + ': открылся не экран «Хронологии» (' + o.comp + ')');
        if (g.here !== 1 || !/Вы здесь/i.test(o.text)) fail(name + ': фокус не на «Вы здесь» (' + o.text + ')');
        if (g.n < 9) fail(name + ': на линии «Звёздных войн» меньше 9 фильмов (' + g.n + ')');
        if (g.modes !== 2) fail(name + ': нет переключателя «По сюжету / По выходу» у «Звёздных войн»');
        if (!/основная линия/.test(g.legend) || !/посмотрено/.test(g.legend)) fail(name + ': нет легенды');
        if (!/Звёздн/i.test(g.title)) fail(name + ': заголовок экрана не «Звёздные войны» (' + g.title + ')');
        if (g.outV.length) fail(name + ': узлы за краем экрана по вертикали: ' + g.outV.join(', '));
        if (o.headOver) fail(name + ': шапка («Как связаны фильмы», название) наезжает на кнопки «Следующий / По сюжету / По выходу»');
        if (g.overlap.length) fail(name + ': узлы наезжают друг на друга: ' + g.overlap.slice(0, 5).join(', '));
        if (g.headHit || g.legHit) fail(name + ': узлы под шапкой (' + g.headHit + ') или легендой (' + g.legHit + ')');
        if (!o.vis) fail(name + ': «Вы здесь» не виден целиком');
        if (style === 'stream' && !o.safe) fail(name + ': «Вы здесь» вне безопасной зоны 5 % (левый край ' + o.left + ' px)');
        const k = height / 1080;
        if (g.minText < 28.5 * k || g.minName < 28.5 * k) fail(name + ': мелкий текст на схеме ' + g.minText.toFixed(1) + ' / ' + g.minName.toFixed(1) + ' px');
        if (style !== 'stream' && (g.fullColumns !== 5 || g.bottomMargin < height * .05 - 1 || !g.fullTitleFits)) fail(name + ': не поместились пять фильмов, полное название или легенда: ' + JSON.stringify(g));
        if (style === 'stream' && g.head !== 'none') fail(name + ': в «Стриме» на экране «Хронологии» видна шапка Lampa');
        if (g.brCut.length) fail(name + ': подписи ответвлений обрезаны (аудит 15): ' + g.brCut.join(' | '));
        if (!g.brNames.some(t => /Изгой-один/.test(t))) report.warnings.push(name + ': на схеме нет «Изгоя-один» — длинная подпись ответвления не проверена');
        if (g.soonDim.length) fail(name + ': будущие фильмы затемнены целиком, текст тусклый (аудит 17): ' + g.soonDim.join(', '));
        if (g.hereContrast < 4.5 || g.hereCut) fail(name + ': метка «Вы здесь» — контраст ' + g.hereContrast + ':1 (нужно ≥ 4.5) или обрезана («' + g.hereTag + '», аудит 16)');
        // вид «Стрима» — только в «Стриме»; «Как в Лампе» — прежний (без класса bs-chr--s)
        const sty = async where => {
            const s = await page.evaluate(() => !!document.querySelector('.activity--active .bs-chr--s'));
            if (style !== 'stream') { if (s) fail(name + ' (' + where + '): в виде «Как в Lampa» — вид «Стрима»'); return; }
            if (!s) return fail(name + ' (' + where + '): в «Стриме» экран не в виде «Стрима» (нет bs-chr--s)');
            const bad = await streamLookCheck(page, '.bs-chr', width, height, ['.bs-chr__head', '.bs-chr__toggle', '.bs-chr__info', '.bs-chr__legend']);
            (rep.look = rep.look || {})[where] = bad;
            if (bad.length) fail(name + ' (' + where + '): ' + bad.join('; '));
        };
        await sty('«Вы здесь»');
        const place1 = await place();
        rep.place1 = place1;
        if (style !== 'stream' && /ХРОНОЛОГИЯ/i.test(place1.kick)) fail(name + ': над названием повторяется «Хронология» (она уже в шапке Lampa): «' + place1.kick + '»');
        if (style === 'stream' && !/ХРОНОЛОГИЯ/i.test(place1.kick)) fail(name + ': в «Стриме» (без шапки) над названием нет «Хронология»: «' + place1.kick + '»');
        await shot('screen');
        const here = o.id;
        o = await key('ArrowRight');
        if (o.id === here || !o.id) fail(name + ': вправо — фокус не сдвинулся по линии');
        for (let i = 0; i < 12; i++) { o = await key('ArrowRight', 350); if (!o.vis) { fail(name + ': вправо по линии — фокус ушёл за край (' + o.text + ')'); break; } if (style === 'stream' && !o.safe) { fail(name + ': вправо по линии — фокус вне безопасной зоны 5 % (' + o.left + ' px, ' + o.text + ')'); break; } }
        for (let i = 0; i < 12; i++) { o = await key('ArrowLeft', 350); if (style === 'stream' && /bs-chr__node/.test(o.cls) && !o.safe) { fail(name + ': влево по линии — фокус вне безопасной зоны 5 % (' + o.left + ' px, ' + o.text + ')'); break; } }
        for (let i = 0; i < 12; i++) o = await key('ArrowRight', 250);
        o = await key('ArrowLeft');
        const onLine = o.id;
        if (g.pre + g.spin) {
            const d = await key('ArrowDown'), u0 = await key('ArrowUp'), u = await key('ArrowUp');
            rep.branches = { d, u0, u };
            if (!/bs-chr__node--(spin|pre)/.test(d.cls) && !/bs-chr__node--(spin|pre)/.test(u.cls)) fail(name + ': ↑↓ не переходят на ответвления (с ' + onLine + ')');
            if (!d.vis || !u.vis) fail(name + ': ответвление в фокусе не видно целиком');
            if (style === 'stream' && [d, u0, u].some(x => /bs-chr__node/.test(x.cls) && !x.safe)) fail(name + ': ↑↓ — фокус вне безопасной зоны 5 % (' + [d, u0, u].map(x => x.left).join('/') + ' px)');
            await sty('ответвление');
            await shot('branch');
            o = await key('ArrowDown');
            if (!/bs-chr__node/.test(o.cls)) o = await key('ArrowDown');
        }
        // «По выходу»: ↑ до переключателя, вправо, ОК — линия перестроилась
        for (let i = 0; i < 3 && !/bs-chr__mode/.test(o.cls); i++) o = await key('ArrowUp');
        if (!/bs-chr__mode/.test(o.cls)) fail(name + ': ↑ не доходит до «По сюжету / По выходу»');
        else {
            const order = () => page.evaluate(() => [...document.querySelectorAll('.activity--active .bs-chr__node')].map(e => e.getAttribute('data-id') + ':' + Math.round(e.getBoundingClientRect().left)).join());
            const order0 = await order();
            o = await key('ArrowRight'); o = await key('Enter', 900);
            if (order0 === await order()) fail(name + ': «По выходу» не перестроил линию');
            await sty('«По выходу»');
            await shot('release');
            o = await key('ArrowDown');
            if (!/bs-chr__node/.test(o.cls)) fail(name + ': ↓ с переключателя — не на линию (' + o.cls + ')');
            if (style === 'stream') { const sb = await streamSelCheck(page, '.bs-chr__mode--on'); if (sb.length) fail(name + ' («По выходу» без фокуса): ' + sb.join('; ')); }
            o = await key('ArrowUp'); o = await key('ArrowLeft'); o = await key('Enter', 900); o = await key('ArrowDown');
        }
        // ОК на фильме — его карточка; Назад — снова экран на том же фильме
        if (/bs-chr__node--here/.test(o.cls)) o = await key('ArrowRight');
        const want = o.id;
        o = await key('Enter', 6000);
        if (o.comp !== 'full' || String(o.card) !== String(want)) fail(name + ': ОК на фильме — не его карточка (' + o.comp + ' ' + o.card + ' ≠ ' + want + ')');
        await shot('film');
        o = await key('Escape', 2500);
        if (o.comp !== 'bs_chrono' || o.id !== want) fail(name + ': Назад с карточки фильма — не на тот же фильм в «Хронологии» (' + o.comp + ' ' + o.id + ')');
        o = await key('Escape', 2500);
        if (o.comp !== 'full' || !/bs-chrono-btn/.test(o.cls)) fail(name + ': Назад с «Хронологии» — фокус не на кнопке (' + o.comp + ' «' + o.text + '»)');
        // второй раз та же франшиза — схема из кеша (отвечает сразу, до показа экрана): там же и того же размера
        if (await pressChrono()) {
            await page.waitForTimeout(1500);
            const place2 = await place();
            rep.place2 = place2;
            if (place2.top !== place1.top || Math.abs(place2.hereTop - place1.hereTop) > 2 || place2.font !== place1.font)
                fail(name + ': повторное открытие (схема из кеша) — схема не на месте: top ' + place1.top + ' → ' + place2.top + ', «Вы здесь» ' + place1.hereTop + ' → ' + place2.hereTop + ', шрифт ' + place1.font + ' → ' + place2.font);
            await shot('again');
            o = await key('Escape', 2500);
        } else fail(name + ': второй раз «Хронология» не открылась');
        // длинная франшиза — MCU: вправо до конца, фокус всё время виден
        if (await openCard(1726, 'Железный человек') && await pressChrono()) {
            await page.waitForTimeout(1200);
            const gm = await geom();
            rep.mcu = { n: gm.n };
            if (gm.n < 20) report.warnings.push(name + ': у MCU меньше 20 фильмов на экране (' + gm.n + ') — длинная линия проверена не полностью');
            if (gm.outV.length || gm.overlap.length) fail(name + ': MCU — узлы за краем или наезжают (' + gm.outV.length + '/' + gm.overlap.length + ')');
            rep.mcu.soon = gm.soon.length; rep.mcu.brCut = gm.brCut;
            if (!gm.soon.length) report.warnings.push(name + ': у MCU нет будущих фильмов — затемнение не проверено');
            if (gm.soonDim.length) fail(name + ': MCU — будущие фильмы затемнены целиком, текст тусклый (аудит 17): ' + gm.soonDim.join(', '));
            if (gm.brCut.length) report.warnings.push(name + ': MCU — подписи ответвлений длиннее двух строк: ' + gm.brCut.join(' | '));
            // QA 2.4.17 B: кадры — у всех фильмов на экране (было: только ±4 колонки от фокуса — слева серые рамки)
            const pic = await page.evaluate(() => {
                const ns = [...document.querySelectorAll('.activity--active .bs-chr__node')].filter(e => { const r = e.getBoundingClientRect(); return r.right > 0 && r.left < innerWidth; });
                return { vis: ns.length, noImg: ns.filter(e => !e.querySelector('.bs-chr__img')).map(e => e.getAttribute('data-id')) };
            });
            rep.mcuPics = pic;
            if (pic.noImg.length > 1) fail(name + ': MCU — у фильмов на экране нет кадра: ' + pic.noImg.join(', ') + ' (из ' + pic.vis + ')');
            let lost = 0;
            for (let i = 0; i < Math.min(60, gm.n + 5); i++) { o = await key('ArrowRight', 220); if (!o.vis) lost++; }
            await page.waitForTimeout(500);
            o = await st();
            if (lost || !o.vis) fail(name + ': MCU — при листании вправо фокус уходил за край (' + lost + ' раз)');
            await shot('long');
        } else report.warnings.push(name + ': MCU не открылся — длинная линия не проверена');
        rep.wikidata = wdReq.length;
        if (idxOk.length && wdReq.length) fail(name + ': «Звёздные войны» и MCU есть в индексе, а запросы к Wikidata были (' + wdReq.length + ')');
        if (!idxOk.length) report.warnings.push(name + ': индекс франшиз не загрузился (ветка chrono-data ещё не опубликована? CHRONO_DATA не задан) — проверен запасной путь');
    } finally {
        await bctx.close();
    }
}

// Вид «Стрима» на своих экранах (bsturk.js, bschrono.js; правило 25, вид D): root — корень экрана (.bs-tk / .bs-chr).
// Проверяет: фон — ночь #0B1326, нигде нет чёрного (#000 и rgba(0,0,0,…) в фоне и градиентах); весь видимый текст ≥ 28 px при
// 1920 и ≥ 19 px при 1280; фокус виден — «таблетка» белая (слой ::before, opacity 1) с тёмным текстом, карточка — светлая рамка
// (::after, opacity 1, ≥ 4 px при 1920 / ≥ 3 px при 1280) и рост; выросший элемент с рамкой и ободком не ближе 3 px к соседним;
// заголовки (head) — в безопасной зоне 5 % сверху и снизу. Возвращает список проблем (пустой — всё хорошо).
async function streamLookCheck(page, root, width, height, head) {
    return page.evaluate(o => {
        const a = document.querySelector('.activity--active ' + o.root), bad = [];
        if (!a) return ['нет экрана ' + o.root];
        const cs = (e, p) => getComputedStyle(e, p || null), R = e => e.getBoundingClientRect();
        const dark = s => /rgba?\(0, 0, 0(\)|, (?!0\)))/.test(s);
        if (cs(a).backgroundColor !== 'rgb(11, 19, 38)') bad.push('фон экрана ' + cs(a).backgroundColor + ', а не ночь #0B1326');
        const all = [a].concat([...a.querySelectorAll('*')]);
        const black = all.filter(e => !(e instanceof SVGElement) && [cs(e), cs(e, '::before'), cs(e, '::after')].some(c => dark(c.backgroundColor) || dark(c.backgroundImage)));
        if (black.length) bad.push('чёрный фон: ' + black.slice(0, 4).map(e => e.className).join(' | '));
        const min = o.width >= 1920 ? 28 : 19, vw = innerWidth, vh = innerHeight;
        const small = all.filter(e => {
            if (!e.offsetParent || e instanceof SVGElement) return false;
            const t = [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
            if (!t || parseFloat(cs(e).opacity) === 0) return false;
            const r = R(e);
            return r.width > 0 && r.bottom > 0 && r.top < vh && r.right > 0 && r.left < vw && parseFloat(cs(e).fontSize) < min - 0.3;
        });
        if (small.length) bad.push('мелкий текст (< ' + min + ' px): ' + small.slice(0, 4).map(e => '«' + e.textContent.trim().slice(0, 20) + '» ' + cs(e).fontSize).join(', '));
        const f = a.querySelector('.selector.focus');
        if (!f) bad.push('нет фокуса');
        else {
            const bf = cs(f, '::before'), af = cs(f, '::after');
            const frameEl = f.classList.contains('bs-tk__pcard') ? f.querySelector('.bs-tk__pth') : f, fa = cs(frameEl, '::after');
            const isFill = bf.content !== 'none' && bf.backgroundColor === 'rgb(243, 245, 250)';
            const isFrame = fa.content !== 'none' && fa.borderTopColor === 'rgb(243, 245, 250)';
            let ext = 0;
            if (isFill) {
                if (parseFloat(bf.opacity) < 0.99) bad.push('фокус «' + f.textContent.trim().slice(0, 20) + '»: белая заливка не видна (opacity ' + bf.opacity + ')');
                if (cs(f).color !== 'rgb(11, 19, 38)') bad.push('фокус «' + f.textContent.trim().slice(0, 20) + '»: текст не тёмный (' + cs(f).color + ')');
            } else if (isFrame) {
                const bw = parseFloat(fa.borderTopWidth), halo = parseFloat(String(fa.boxShadow).split(' ').pop()) || 0;
                if (parseFloat(fa.opacity) < 0.99) bad.push('фокус: светлая рамка не видна (opacity ' + fa.opacity + ')');
                if (bw < (o.width >= 1920 ? 4 : 3)) bad.push('фокус: рамка ' + bw.toFixed(1) + ' px — тонкая');
                const m = /matrix\(([\d.]+)/.exec(cs(frameEl).transform);
                const k = m ? +m[1] : 1;
                if (k < 1.03) bad.push('фокус: карточка не растёт (' + cs(frameEl).transform + ')');
                ext = (bw + (halo || 0)) * k;
            } else bad.push('фокус «' + (f.textContent.trim().slice(0, 20) || f.className) + '» — ни белой заливки, ни светлой рамки');
            if (cs(f).boxShadow !== 'none' && isFill) bad.push('фокус: у «таблетки» осталось кольцо (' + cs(f).boxShadow + ')');
            // зазор до соседей: выросший элемент (с рамкой и ободком) не ближе 3 px
            const r0 = R(frameEl), F = { l: r0.left - ext, r: r0.right + ext, t: r0.top - ext, b: r0.bottom + ext };
            const near = [...a.querySelectorAll('.selector')].filter(q => q !== f && q.offsetParent).map(q => {
                const qe = q.classList.contains('bs-tk__pcard') ? q.querySelector('.bs-tk__pth') : q, r = R(qe);
                if (r.width < 1 || r.right < 0 || r.left > vw || r.bottom < 0 || r.top > vh) return null;
                const dx = Math.max(r.left - F.r, F.l - r.right), dy = Math.max(r.top - F.b, F.t - r.bottom);
                return { q, d: Math.max(dx, dy) };
            }).filter(Boolean);
            const close = near.filter(x => x.d < 3);
            if (close.length) bad.push('фокус касается соседей (< 3 px): ' + close.slice(0, 3).map(x => '«' + x.q.textContent.trim().slice(0, 16) + '» ' + x.d.toFixed(1) + ' px').join(', '));
            const fr = R(f);
            if (fr.left < -1 || fr.right > vw + 1 || fr.top < -1 || fr.bottom > vh + 1) bad.push('фокус за краем экрана');
        }
        // безопасная зона: заголовки и строки внизу — не ближе 5 % к краю по высоте
        (o.head || []).forEach(sel => {
            const e = a.querySelector(sel);
            if (!e || !e.offsetParent) return;
            const r = R(e);
            if (r.top < vh * 0.05 - 1 || r.bottom > vh * 0.95 + 1) bad.push(sel + ' вне безопасной зоны (' + Math.round(r.top) + '–' + Math.round(r.bottom) + ' из ' + vh + ')');
        });
        return bad;
    }, { root, width, height, head });
}
// Выбранная полоска без фокуса — не белая (вечер и жирный текст), выбранная в фокусе — белая: их видно разными
async function streamSelCheck(page, sel) {
    return page.evaluate(s => {
        const a = document.querySelector('.activity--active'), bad = [], cs = (e, p) => getComputedStyle(e, p || null);
        const on = [...a.querySelectorAll(s)].filter(e => !e.classList.contains('focus'));
        if (!on.length) return ['нет выбранной полоски без фокуса (' + s + ')'];
        on.forEach(e => {
            if (parseFloat(cs(e, '::before').opacity) > 0.01) bad.push('выбранная «' + e.textContent.trim() + '» без фокуса — с белой заливкой');
            if (cs(e).backgroundColor !== 'rgb(38, 52, 90)' || +cs(e).fontWeight < 700) bad.push('выбранная «' + e.textContent.trim() + '» не выделена (фон ' + cs(e).backgroundColor + ', ' + cs(e).fontWeight + ')');
        });
        return bad;
    }, sel);
}
// «Турецкие сериалы» (bsturk.js) — «Как в Lampa» и «Стрим», 1280×720 и 1920×1080, холодный старт. TMDB подменён (свои
// сериалы, кадры — однотонные PNG): пункт меню открывает экран сразу; афиша с кадром, «Смотреть» в фокусе; вниз — «По годам»,
// ряд, вправо; сведения сверху — о сериале в фокусе; Назад — на афишу; год → сетка этого года; вверх — сортировка, «Новые»
// (новый запрос, фильтр запомнен), «Жанр» — окно выбора; Назад — снова тот же год; Назад, Назад — вон из раздела.
// Нет ошибок из наших файлов. --turk-only — только он.
const TK_CRC = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function tkPng(w, h, rgb) {
    const crc = b => { let c = 0xFFFFFFFF; for (const x of b) c = TK_CRC[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
    const chunk = (type, data) => { const l = Buffer.alloc(4); l.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
    const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
    const row = Buffer.alloc(1 + w * 3); for (let x = 0; x < w; x++) { row[1 + x * 3] = rgb[0]; row[2 + x * 3] = rgb[1]; row[3 + x * 3] = rgb[2]; }
    const raw = Buffer.concat(Array.from({ length: h }, () => row));
    return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
const TK_NAMES = ['Постучись в мою дверь', 'Зимородок', 'Великолепный век', 'Чёрная любовь', 'Ветреный', 'Клюквенный щербет', 'Основание: Осман',
    'Невеста из Стамбула', 'Любовь напрокат', 'Запретный плод', 'Ранняя пташка', 'Песни ветра', 'Дочь посла', 'Маленькие тайны', 'Дорога домой',
    'Голубка', 'Жестокий Стамбул', 'Сила любви', 'Тысяча и одна ночь', 'Тайна старого дома', 'Лист жизни', 'Сердце города'];
/** Ответ TMDB-заглушки: discover — 20 сериалов на страницу (годы — из запроса), search — 5. */
function tkFake(url) {
    const u = new URL(url), p = u.searchParams, page = +(p.get('page') || 1), search = /search\/tv/.test(u.pathname);
    const from = p.get('first_air_date.gte'), to = p.get('first_air_date.lte');
    // годы премьер карточек: в границах first_air_date; только даты серий (air_date) — сериал мог начаться раньше (5 лет до них)
    const aTo = p.get('air_date.lte'), hi = to || aTo;
    const y1 = hi ? +hi.slice(0, 4) : from ? +from.slice(0, 4) + 6 : 2024, y0 = from ? +from.slice(0, 4) : hi ? y1 - 5 : 2018;
    // премьер одного года мало (как у TMDB с жанром): 8 сериалов, одна страница — сетка года сразу листает дальше
    const fewOf = from && to && from.slice(0, 4) === to.slice(0, 4) && /-01-01$/.test(from);
    const seed = [...(u.pathname + u.search)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % 900;
    const n = search ? 5 : fewOf ? 8 : 20, results = [];
    for (let i = 0; i < n; i++) {
        const id = 70000 + seed * 40 + (page - 1) * 20 + i, y = y0 + (i % Math.max(1, y1 - y0 + 1)), future = from && from > '2026-12-02';
        results.push({ id, name: TK_NAMES[(seed + i) % TK_NAMES.length] + (i > 10 ? ' ' + (i - 9) : ''), original_name: 'Dizi ' + id, original_language: 'tr', origin_country: ['TR'],
            overview: 'Тестовое описание турецкого сериала: семья, любовь и тайны большого города. Сезон за сезоном история становится сложнее.',
            first_air_date: future ? from.slice(0, 8) + String(10 + i % 18) : y + '-0' + (1 + i % 9) + '-15', genre_ids: [18, i % 2 ? 10766 : 35],
            vote_average: 6 + (i % 30) / 10, vote_count: 40 + i * 7, popularity: 300 - i, poster_path: '/tkp' + id + '.jpg', backdrop_path: i % 7 === 6 ? null : '/tkb' + id + '.jpg' });
    }
    if (search) results.push({ id: 1399, name: 'Не турецкий', original_language: 'en', origin_country: ['US'], poster_path: '/tkp1.jpg', genre_ids: [18] });
    return { page, results, total_pages: search || fewOf ? 1 : 3, total_results: search ? 6 : fewOf ? 8 : 60 };
}
async function turkCheck(style, width) {
    const height = width === 1920 ? 1080 : 720, name = '«Турецкие сериалы» (' + (style || 'как в Lampa') + ') ' + width + '×' + height;
    const bctx = await browser.newContext({ viewport: { width, height }, locale: 'ru-RU' });
    const page = await bctx.newPage();
    const rep = report['turk_' + (style || 'lampa') + '_' + width] = { steps: [] }, errs = [], reqs = [];
    page.on('pageerror', e => { const s = String(e.stack || e.message); if (OURS.test(s)) { errs.push(s.split('\n').slice(0, 3).join(' | ')); report.ourErrors.push(s.split('\n').slice(0, 3).join(' | ')); } });
    page.on('console', m => { if (m.type() === 'error' && OURS.test((m.location() || {}).url || '')) { errs.push(m.text().slice(0, 300)); report.ourErrors.push(m.text().slice(0, 300)); } });
    const cors = { 'Access-Control-Allow-Origin': '*' };
    // заглушки отвечают с задержкой — так видно, сколько запросов идёт одновременно
    const fly = { api: 0, img: 0, maxApi: 0, maxImg: 0 };
    const held = async (kind, ms, f) => {
        const mk = kind === 'api' ? 'maxApi' : 'maxImg';
        fly[kind]++; fly[mk] = Math.max(fly[mk], fly[kind]);
        await new Promise(r => setTimeout(r, ms));
        fly[kind]--;
        return f();
    };
    await bctx.route(/\/(discover\/tv\?[^#]*with_original_language=tr|search\/tv\?)/, route => {
        reqs.push(route.request().url());
        return held('api', 150, () => route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(tkFake(route.request().url())) }).catch(() => {}));
    });
    const tile = {};
    await bctx.route(/\/t\/p\/w\d+\/+tk[pb]\d+\.jpg/, route => {
        const u = route.request().url(), id = +(/tk[pb](\d+)/.exec(u) || [0, 0])[1], b = /tkb/.test(u);
        const k = (b ? 'b' : 'p') + (id % 6);
        if (!tile[k]) tile[k] = tkPng(b ? 64 : 40, b ? 36 : 60, [[120, 40, 50], [40, 80, 120], [90, 110, 60], [130, 90, 40], [70, 50, 110], [40, 110, 100]][id % 6]);
        return held('img', 120, () => route.fulfill({ status: 200, contentType: 'image/png', headers: cors, body: tile[k] }).catch(() => {}));
    });
    // бюджет слабого ТВ (_docs/standards-agents-tv-ui-2026-12-02.md, часть C)
    const budget = () => page.evaluate(() => {
        const a = document.querySelector('.activity--active .bs-tk');
        const ims = [...document.querySelectorAll('img')].filter(i => /\/tk[pb]\d+/.test(i.src || '') && i.complete && i.naturalWidth > 0);
        const bgs = ims.filter(i => i.classList.contains('bs-tk__bgimg'));
        const sz = u => +((/\/w(\d+)\//.exec(u) || [0, 9999])[1]);
        return { nodes: a ? a.getElementsByTagName('*').length : 0, docNodes: document.getElementsByTagName('*').length,
            rows: a ? [...a.querySelectorAll('.bs-tk__line')].filter(l => l.querySelector('.bs-tk__card.selector')).length : 0,
            perRow: a ? Math.max(0, ...[...a.querySelectorAll('.bs-tk__track')].map(t => t.querySelectorAll('.bs-tk__card.selector').length)) : 0,
            grid: a ? a.querySelectorAll('.bs-tk__pcard').length : 0,
            posters: ims.length - bgs.length, backdrops: bgs.length, bigImg: Math.max(0, ...ims.map(i => sz(i.src))),
            heapMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : -1 };
    });
    const worst = { nodes: 0, rows: 0, perRow: 0, grid: 0, posters: 0, backdrops: 0, bigImg: 0, heapMB: 0 };
    const look = async where => { const b = await budget(); Object.keys(worst).forEach(k => { if (b[k] > worst[k]) worst[k] = b[k]; }); (rep.budget = rep.budget || {})[where] = b; return b; };
    const shot = async n => { if (SHOTS) { const f = path.join(SHOTS, 'turk-' + (style || 'lampa') + '-' + n + '-' + width + '.png'); await page.screenshot({ path: f }); rep.shots = (rep.shots || []).concat(f); } };
    const st = () => page.evaluate(() => {
        const a = document.querySelector('.activity--active'), f = a && a.querySelector('.selector.focus'), r = f ? f.getBoundingClientRect() : null;
        const tk = a && a.querySelector('.bs-tk'), pn = a && a.querySelector('.bs-tk__panel'), ls = a && a.querySelector('.bs-tk__list');
        return { ctrl: (Lampa.Controller.enabled() || {}).name, comp: (Lampa.Activity.active() || {}).component, cls: f ? String(f.className) : '',
            text: f ? f.textContent.trim().replace(/\s+/g, ' ').slice(0, 60) : '', vis: r ? r.left >= -1 && r.right <= innerWidth + 1 && r.top >= -1 && r.bottom <= innerHeight + 1 : false,
            name: (a && a.querySelector('.bs-tk__name') || {}).textContent || '', gtitle: (a && a.querySelector('.bs-tk__gtitle') || {}).textContent || '',
            rows: tk ? tk.classList.contains('bs-tk--rows') : false, under: r && pn && ls && !tk.classList.contains('bs-tk--grid') && f.closest('.bs-tk__list') ? r.top >= pn.getBoundingClientRect().bottom - 2 : true,
            head: getComputedStyle(document.querySelector('.head')).display, select: !!document.querySelector('.selectbox .selector.focus, .selectbox__body .selector.focus') };
    });
    const key = async (k, ms) => { await page.keyboard.press(k); await page.waitForTimeout(ms || 500); const o = await st(); rep.steps.push(k + ' → ' + o.comp + ' / ' + o.text); return o; };
    try {
        await page.addInitScript(s => { try { localStorage.setItem('bs_gh_update', 'false'); localStorage.setItem('bs_look_asked', '1'); if (!sessionStorage.getItem('bs_tk_init')) { sessionStorage.setItem('bs_tk_init', '1'); localStorage.removeItem('bs_upd'); if (s) { localStorage.setItem('bs_beta', 'true'); localStorage.setItem('bs_home_style', s); } } } catch (e) {} }, style);
        await page.goto(base + 'index.html');
        const up = await page.waitForFunction(() => window.Lampa && Lampa.Activity && Lampa.Activity.active && window.BSTurk && BSTurk.ready() && document.querySelector('.menu [data-action="bs_turk"]') &&
            document.querySelectorAll('.activity--active .card, .activity--active .bs-sh').length > 0, null, { timeout: 90000 }).then(() => true, () => false);
        if (!up) return report.warnings.push(name + ': Lampa или раздел не загрузились за 90 с (сервер byskaz?) — не проверено');
        await page.waitForTimeout(2500);
        rep.heapBeforeMB = (await budget()).heapMB;
        // время JS на нажатие: от начала keydown (захват на window) до конца обработчика Lampa (наш слушатель — после него)
        await page.evaluate(() => {
            window.__tkKeys = [];
            let t0 = 0;
            window.addEventListener('keydown', () => { t0 = performance.now(); }, true);
            window.addEventListener('keydown', () => { window.__tkKeys.push(performance.now() - t0); }, false);
        });
        // пункт меню — как пультом (ОК на пункте; в «Стриме» он во «Всём меню»)
        await page.evaluate(() => Lampa.Utils.trigger(document.querySelector('.menu [data-action="bs_turk"]'), 'hover:enter'));
        const shown = await page.waitForFunction(() => {
            const a = document.querySelector('.activity--active');
            return a && a.querySelectorAll('.bs-tk__card.selector').length > 6 && /bs-tk__btn/.test((a.querySelector('.selector.focus') || {}).className || '') &&
                !!a.querySelector('.bs-tk__bgimg.bs-tk--on');
        }, null, { timeout: 25000 }).then(() => true, () => false);
        let o = await st();
        rep.start = o;
        if (!shown) {
            const why = await page.evaluate(() => { const a = document.querySelector('.activity--active'); return { cards: a.querySelectorAll('.bs-tk__card.selector').length, bg: a.querySelectorAll('.bs-tk__bgimg').length, bgOn: a.querySelectorAll('.bs-tk__bgimg.bs-tk--on').length, name: (a.querySelector('.bs-tk__name') || {}).textContent }; });
            return fail(name + ': раздел не открылся сразу экраном с афишей и рядами (' + o.comp + ', фокус «' + o.text + '», ' + JSON.stringify(why) + ')');
        }
        if (o.comp !== 'bs_turk' || o.ctrl !== 'content') fail(name + ': пункт меню открыл не экран раздела (' + o.comp + ', ' + o.ctrl + ')');
        if (!/Смотреть/.test(o.text)) fail(name + ': на афише фокус не на «Смотреть» (' + o.text + ')');
        if (!o.name || /Загрузка/.test(o.name)) fail(name + ': на афише нет названия сериала');
        if (style === 'stream' && o.head !== 'none') fail(name + ': в «Стриме» на экране раздела видна шапка Lampa');
        const geo = await page.evaluate(() => {
            const a = document.querySelector('.activity--active'), R = e => e.getBoundingClientRect(), pn = R(a.querySelector('.bs-tk__panel')), ls = R(a.querySelector('.bs-tk__list'));
            const txt = [...a.querySelectorAll('.bs-tk__meta, .bs-tk__descr, .bs-tk__lt, .bs-tk__ct, .bs-tk__chip, .bs-tk__btn')].filter(e => e.offsetParent).map(e => parseFloat(getComputedStyle(e).fontSize));
            const card = a.querySelector('.bs-tk__card.selector'), cr = card ? R(card) : null;
            return { panelBottom: Math.round(pn.bottom), listTop: Math.round(ls.top), panelTop: Math.round(pn.top), minText: Math.min.apply(null, txt), name: parseFloat(getComputedStyle(a.querySelector('.bs-tk__name')).fontSize),
                card: cr ? [Math.round(cr.width), Math.round(cr.height)] : null, cardVis: cr ? cr.bottom <= innerHeight : false };
        });
        rep.geo = geo;
        if (geo.panelBottom > geo.listTop + 2) fail(name + ': сведения афиши наезжают на ряды (' + geo.panelBottom + ' > ' + geo.listTop + ')');
        if (geo.panelTop < 0) fail(name + ': афиша уходит за верх экрана (' + geo.panelTop + ')');
        if (geo.minText < (height === 1080 ? 28 : 19)) fail(name + ': мелкий текст ' + geo.minText + ' px — с дивана не прочесть');
        if (!geo.cardVis) fail(name + ': первый ряд под афишей не виден');
        // вид «Стрима» — только в «Стриме»; «Как в Lampa» — прежний вид (без класса bs-tk--s)
        const sty = async (where, head) => {
            const s = await page.evaluate(() => !!document.querySelector('.activity--active .bs-tk--s'));
            if (style !== 'stream') { if (s) fail(name + ' (' + where + '): в виде «Как в Lampa» — вид «Стрима»'); return; }
            if (!s) return fail(name + ' (' + where + '): в «Стриме» экран не в виде «Стрима» (нет bs-tk--s)');
            const bad = await streamLookCheck(page, '.bs-tk', width, height, head);
            (rep.look = rep.look || {})[where] = bad;
            if (bad.length) fail(name + ' (' + where + '): ' + bad.join('; '));
        };
        await sty('афиша', ['.bs-tk__panel']);
        await shot('hero');
        await look('hero');
        // слабый ТВ: процессор ×6 (CDP), листаем — время JS на нажатие ≤ 16 мс
        const cdp = await bctx.newCDPSession(page);
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
        // первое нажатие после простоя дорогое и на главной самой Lampa (её обработчики, 170–380 мс при ×6) — разминка не в счёт
        for (const k of ['ArrowRight', 'ArrowLeft']) { await page.keyboard.press(k); await page.waitForTimeout(700); }
        await page.evaluate(() => { window.__tkKeys = []; });
        for (const k of ['ArrowDown', 'ArrowDown', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowUp', 'Escape']) {
            await page.keyboard.press(k);
            await page.waitForTimeout(700);
        }
        const keys = await page.evaluate(() => window.__tkKeys.slice());
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
        await page.waitForTimeout(800);
        rep.keyMs = { n: keys.length, max: Math.round(Math.max(0, ...keys) * 10) / 10, avg: Math.round(keys.reduce((a, b) => a + b, 0) / Math.max(1, keys.length) * 10) / 10, all: keys.map(x => Math.round(x * 10) / 10) };
        if (keys.length < 10) report.warnings.push(name + ': время на нажатие — мало замеров (' + keys.length + ')');
        else {
            // одно редкое нажатие дольше (сборка мусора, обработчики Lampa и других модулей на keydown) — предупреждение; 90 % нажатий — ≤ 16 мс
            const sorted = keys.slice().sort((x, y) => x - y), p90 = sorted[Math.floor(sorted.length * 0.9) - 1];
            rep.keyMs.p90 = Math.round(p90 * 10) / 10;
            if (p90 > 16) fail(name + ': JS на нажатие при процессоре ×6 — 90 % нажатий до ' + rep.keyMs.p90 + ' мс, нужно ≤ 16 (макс. ' + rep.keyMs.max + ')');
            else if (rep.keyMs.max > 16) report.warnings.push(name + ': одно нажатие при процессоре ×6 — ' + rep.keyMs.max + ' мс (90 % — до ' + rep.keyMs.p90 + ' мс)');
        }
        o = await st();
        if (o.comp !== 'bs_turk' || !/Смотреть/.test(o.text)) return fail(name + ': после листания при ×6 и Назад — не на афише (' + o.comp + ', «' + o.text + '»)');
        // вниз: «По годам» (холодный старт — «Продолжить просмотр» нет), ещё вниз — ряд
        o = await key('ArrowDown');
        if (!/bs-tk__chip/.test(o.cls)) fail(name + ': вниз с афиши — не на полосу «По годам» (' + o.cls + ')');
        if (!o.rows) fail(name + ': на рядах афиша не сжалась (нет bs-tk--rows)');
        await sty('«По годам»');
        o = await key('ArrowDown', 700);
        if (!/bs-tk__card/.test(o.cls) || !o.vis || !o.under) fail(name + ': вниз — фокус не на карточке ряда, не виден или под сведениями (' + JSON.stringify(o) + ')');
        const n1 = o.name;
        for (let i = 0; i < 4; i++) { o = await key('ArrowRight', 350); if (!o.vis) { fail(name + ': вправо по ряду — фокус ушёл за край (' + o.text + ')'); break; } }
        await page.waitForTimeout(600);
        o = await st();
        if (o.name === n1 || o.text.indexOf(o.name) < 0) fail(name + ': сведения сверху не про сериал в фокусе («' + o.name + '» / «' + o.text + '»)');
        await sty('ряд');
        await shot('rows');
        await look('rows');
        for (let i = 0; i < 3; i++) { o = await key('ArrowDown', 500); if (!o.vis || !o.under) { fail(name + ': вниз по рядам — фокус не виден или под сведениями (' + o.text + ')'); break; } }
        await look('rows-deep');
        o = await key('ArrowLeft', 400);
        o = await key('Escape', 700);
        if (o.comp !== 'bs_turk' || !/Смотреть/.test(o.text) || o.rows) fail(name + ': Назад с рядов — не на афишу «Смотреть» (' + o.comp + ', ' + o.text + ')');
        // год → сетка
        o = await key('ArrowDown');
        o = await key('ArrowRight'); o = await key('ArrowRight');
        const yearChip = o.text;
        if (!/^20\d\d$/.test(yearChip)) fail(name + ': вправо по «По годам» — не на год (' + yearChip + ')');
        const before = reqs.length;
        o = await key('Enter', 400);
        const grid = await page.waitForFunction(() => document.querySelectorAll('.activity--active .bs-tk__pcard').length > 6, null, { timeout: 15000 }).then(() => true, () => false);
        await page.waitForTimeout(800);
        o = await st();
        rep.grid = o;
        if (!grid || o.comp !== 'bs_turk_grid') return fail(name + ': год «' + yearChip + '» — сетка не открылась (' + o.comp + ')');
        if (o.gtitle !== yearChip) fail(name + ': заголовок сетки «' + o.gtitle + '», ждали «' + yearChip + '»');
        // год — как в каталогах: сначала премьеры года, потом начатые раньше, но шедшие в этом году
        const yr = reqs.slice(before);
        if (!yr.some(u => u.indexOf('first_air_date.gte=' + yearChip + '-01-01') > 0 && u.indexOf('first_air_date.lte=' + yearChip + '-12-31') > 0 && !/[?&]air_date\./.test(u) && /sort_by=popularity\.desc/.test(u))) fail(name + ': сетка года — нет запроса премьер года');
        if (!yr.some(u => u.indexOf('air_date.gte=' + yearChip + '-01-01') > 0 && u.indexOf('air_date.lte=' + yearChip + '-12-31') > 0 && u.indexOf('first_air_date.lte=' + (yearChip - 1) + '-12-31') > 0 && !/first_air_date\.gte=/.test(u))) fail(name + ': сетка года — нет запроса шедших в этом году (после премьер)');
        if (!/bs-tk__pcard/.test(o.cls) || !o.vis) fail(name + ': в сетке фокус не на первом постере (' + o.cls + ')');
        if (style === 'stream' && o.head !== 'none') fail(name + ': в «Стриме» на сетке видна шапка Lampa');
        const gg = await page.evaluate(() => {
            const a = document.querySelector('.activity--active'), c = [...a.querySelectorAll('.bs-tk__pcard')], top = c[0].offsetTop, R = e => e.getBoundingClientRect();
            const bar = R(a.querySelector('.bs-tk__fbar')), head = R(a.querySelector('.bs-tk__ghead')), first = R(c[0]);
            return { cols: c.filter(e => e.offsetTop === top).length, overlapBar: bar.top < head.bottom - 2, gridUnderBar: first.top >= bar.bottom - 4, pics: a.querySelectorAll('.bs-tk__pcard img.bs-tk--on').length };
        });
        rep.gridGeo = gg;
        if (gg.cols < 4) fail(name + ': в сетке мало столбцов (' + gg.cols + ')');
        if (gg.overlapBar || !gg.gridUnderBar) fail(name + ': фильтры наезжают на заголовок или сетку (' + JSON.stringify(gg) + ')');
        if (!gg.pics) fail(name + ': в сетке не загрузились постеры');
        if (style === 'stream') {
            const edge = await page.evaluate(() => {
                const tile = document.querySelector('.activity--active .bs-tk__pcard.focus .bs-tk__pth');
                if (!tile) return null;
                const r = tile.getBoundingClientRect(), ring = getComputedStyle(tile, '::after'), scale = r.width / tile.offsetWidth;
                return { left: r.left + parseFloat(ring.left) * scale, width: parseFloat(ring.borderLeftWidth) * scale };
            });
            rep.gridGeo.focusRing = edge;
            if (!edge || edge.left < width * .05 || edge.width < 4) fail(name + ': кромка первого постера вне безопасного поля или тоньше 4 px (' + JSON.stringify(edge) + ')');
            await shot('first-poster');
        }
        await sty('сетка', ['.bs-tk__ghead']);
        for (let i = 0; i < 3; i++) o = await key('ArrowDown', 400);
        if (!o.vis) fail(name + ': вниз по сетке — фокус не виден (' + o.text + ')');
        await shot('grid');
        await look('grid');
        for (let i = 0; i < 4; i++) o = await key('ArrowUp', 400);
        if (!/bs-tk__fchip/.test(o.cls) || o.text !== 'Популярные') fail(name + ': вверх из сетки — не на «Популярные» (' + o.text + ')');
        o = await key('ArrowRight');
        const b2 = reqs.length;
        o = await key('Enter', 1200);
        if (!reqs.slice(b2).some(u => /sort_by=first_air_date\.desc/.test(u) && u.indexOf('first_air_date.gte=' + yearChip + '-01-01') > 0)) fail(name + ': «Новые» — нет нового запроса премьер года');
        const saved = await page.evaluate(() => localStorage.getItem('bs_turk_filter'));
        if (!/"sort":"new"/.test(saved || '') || saved.indexOf('"year":"' + yearChip + '"') < 0) fail(name + ': фильтр не запомнился (' + saved + ')');
        o = await st();
        if (!/bs-tk__chip--on/.test(o.cls) || o.text !== 'Новые') fail(name + ': после «Новые» фокус не на нём или не отмечен (' + o.cls + ')');
        // «Жанр» — окно выбора Lampa: вниз на «Драму», ОК
        o = await key('ArrowRight'); o = await key('ArrowRight'); o = await key('ArrowRight');
        if (!/^Жанр/.test(o.text)) fail(name + ': в фильтрах нет «Жанр» (' + o.text + ')');
        else {
            await sty('фильтры', ['.bs-tk__ghead']);
            if (style === 'stream') { const sb = await streamSelCheck(page, '.bs-tk__fchip.bs-tk__chip--on'); if (sb.length) fail(name + ' (фильтры): ' + sb.join('; ')); }
            o = await key('Enter', 800);
            if (!o.select && o.ctrl !== 'select') fail(name + ': «Жанр» — окно выбора не открылось (' + o.ctrl + ')');
            await shot('filters');
            o = await key('ArrowDown', 300); o = await key('Enter', 1200);
            o = await st();
            if (o.comp !== 'bs_turk_grid' || !/Драма/.test(o.gtitle) || o.ctrl !== 'content' || !/^Жанр: драма/.test(o.text)) fail(name + ': после выбора жанра — не та сетка или фокус (' + o.gtitle + ', ' + o.ctrl + ', ' + o.text + ')');
        }
        // Назад — тот же год на экране раздела
        o = await key('Escape', 1200);
        if (o.comp !== 'bs_turk' || o.text !== yearChip) fail(name + ': Назад из сетки — не на тот же год (' + o.comp + ', «' + o.text + '»)');
        // поиск: только турецкие
        o = await key('Escape', 600);
        o = await page.evaluate(() => { BSTurk.openGrid(null, 'Любовь'); return 1; });
        const found = await page.waitForFunction(() => document.querySelectorAll('.activity--active .bs-tk__pcard').length > 0, null, { timeout: 10000 }).then(() => true, () => false);
        await page.waitForTimeout(600);
        const sr = await page.evaluate(() => { const a = document.querySelector('.activity--active'); return { n: a.querySelectorAll('.bs-tk__pcard').length, t: a.querySelector('.bs-tk__gtitle').textContent, other: /Не турецкий/.test(a.textContent) }; });
        rep.search = sr;
        if (!found || sr.n !== 10 || sr.other || !/Поиск: Любовь/.test(sr.t)) fail(name + ': поиск — не только турецкие или пусто (' + JSON.stringify(sr) + ')');
        await shot('search');
        o = await key('Escape', 1000);
        if (o.comp !== 'bs_turk') fail(name + ': Назад из поиска — не на экран раздела (' + o.comp + ')');
        o = await key('Escape', 1000);
        if (o.comp === 'bs_turk') fail(name + ': Назад с афиши — экран не закрылся');
        // «Год: 2026» (и + «Исторические»): сначала премьеры 2026-го — «2026», потом начатые раньше — «2021–2026»; год на плитке совпадает с фильтром
        for (const [gk, gf] of [['year2026', { year: '2026', genre: 0, status: '', sort: 'pop' }], ['year2026-hist', { year: '2026', genre: 10768, status: '', sort: 'pop' }]]) {
            await page.evaluate(f => BSTurk.openGrid(f), gf);
            await page.waitForFunction(() => document.querySelectorAll('.activity--active .bs-tk__pcard').length > 8, null, { timeout: 10000 }).catch(() => {});
            await page.waitForTimeout(1200);
            const ys = await page.evaluate(() => [...document.querySelectorAll('.activity--active .bs-tk__pcard')].sort((a, b) => a.getAttribute('data-i') - b.getAttribute('data-i'))
                .map(c => ((c.querySelector('.bs-tk__ps') || {}).textContent || '').split(' · ')[0]));
            (rep.yearTiles = rep.yearTiles || {})[gk] = ys.slice(0, 14);
            const firstRange = ys.findIndex(y => /–/.test(y));
            if (ys.length < 9 || !ys.every(y => y === '2026' || /^\d{4}–2026$/.test(y)) || firstRange < 1 || ys.slice(firstRange).some(y => y === '2026'))
                fail(name + ': сетка ' + gk + ' — годы плиток не совпадают с фильтром или не по порядку (' + ys.slice(0, 14).join(', ') + ')');
            await shot(gk);
            // вниз — ряд начатых раньше: диапазон на плитке целиком (не обрезан многоточием)
            await key('ArrowDown', 900);
            const cut = await page.evaluate(() => [...document.querySelectorAll('.activity--active .bs-tk__pcard .bs-tk__ps')].filter(e => /–/.test(e.textContent))
                .map(e => { const r = document.createRange(); r.selectNodeContents(e); const w = r.getBoundingClientRect().width; return { t: e.textContent, w: Math.round(w), box: e.clientWidth }; }));
            rep.yearTiles[gk + '-fit'] = cut.slice(0, 3);
            if (!cut.length) fail(name + ': сетка ' + gk + ' — вниз: плиток с диапазоном лет не видно');
            else if (cut.some(c => c.w > c.box + 1)) fail(name + ': сетка ' + gk + ' — диапазон лет на плитке обрезан (' + JSON.stringify(cut[0]) + ')');
            await shot(gk + '-down');
            await key('Escape', 900);
        }
        if (errs.length) fail(name + ': ошибки из наших файлов: ' + errs.slice(0, 3).join(' / '));
        // открыть / закрыть раздел 5 раз — куча не растёт заметно
        const heaps = [];
        for (let i = 0; i < 5; i++) {
            await page.evaluate(() => BSTurk.open());
            await page.waitForFunction(() => document.querySelectorAll('.activity--active .bs-tk__card.selector').length > 6, null, { timeout: 10000 }).catch(() => {});
            await page.waitForTimeout(700);
            await page.keyboard.press('Escape');
            await page.waitForTimeout(700);
            await cdp.send('HeapProfiler.collectGarbage').catch(() => {});
            heaps.push((await budget()).heapMB);
        }
        rep.heapOpenClose = heaps;
        rep.worst = worst;
        // картинки: сколько грузилось сразу по счёту самого модуля (заглушка считает и отменённые браузером) + кадр афиши
        const imgMax = await page.evaluate(() => BSTurk._imgMax());
        rep.parallel = { api: fly.maxApi, img: imgMax + 1, imgStub: fly.maxImg };
        if (worst.nodes > 1500) fail(name + ': узлов DOM на экране раздела ' + worst.nodes + ' (> 1500)');
        if (worst.rows > 6) fail(name + ': рядов с карточками в DOM ' + worst.rows + ' (> 6)');
        if (worst.perRow > 10) fail(name + ': карточек в ряду в DOM ' + worst.perRow + ' (> 10)');
        if (worst.posters > 45 || worst.backdrops > 2) fail(name + ': картинок сразу ' + worst.posters + ' кадров/постеров и ' + worst.backdrops + ' афиш (> 45 / 2)');
        if (worst.bigImg > 1280) fail(name + ': картинка больше w1280 (w' + worst.bigImg + ')');
        if (fly.maxApi > 2) fail(name + ': одновременно запросов TMDB ' + fly.maxApi + ' (> 2)');
        if (imgMax + 1 > 4) fail(name + ': одновременно картинок ' + (imgMax + 1) + ' (> 4)');
        if (worst.heapMB > 80) report.warnings.push(name + ': куча JS ' + worst.heapMB + ' МБ (> 80; до раздела было ' + rep.heapBeforeMB + ' МБ — это вся Lampa)');
        if (heaps[4] - heaps[0] > 3) fail(name + ': открыть/закрыть раздел 5 раз — куча растёт (' + heaps.join(' → ') + ' МБ)');
    } finally {
        await bctx.close();
    }
}

// Поиск «Стрима» с вкладками (задача 10, владелец 2026-12-03): «Везде · Фильмы · Сериалы · Турецкие» над результатами;
// все источники поиска ядра (TMDB, CUB, источники плагинов из Lampa.Api.sources и Lampa.Search.addSource) — без повторов,
// медленный источник не держит остальных, пришедшие позже — в конец (фокус не прыгает); больше 12 результатов с прокруткой,
// фокус всегда виден целиком; чипа «Во всех источниках Lampa» (старый поиск) нет; вкладка запоминается (bs_ss_tab и у
// недавнего запроса); Назад с карточки — та же вкладка, запрос и плитка; «Поиск» в «Турецких сериалах» — этот поиск на
// «Турецких». Сеть подменена (TMDB, CUB, свои источники). --search-tabs-only — только она.
const SST_TR = ['Постучись в мою дверь', 'Зимородок', 'Великолепный век', 'Чёрная любовь', 'Ветреный', 'Клюквенный щербет', 'Запретный плод', 'Голубка', 'Сила любви', 'Лист жизни', 'Дочь посла', 'Песни ветра'];
function sstFake(url) {
    const u = new URL(url), p = u.searchParams, cub = /^tmdb\./.test(u.hostname), m = /search\/(movie|tv|person|anime)/.exec(u.pathname), kind = m ? m[1] : '';
    const page = +(p.get('page') || 1), out = [];
    const card = (id, o) => Object.assign({ id, poster_path: '/sstp' + id + '.jpg', backdrop_path: '/sstb' + id + '.jpg', vote_average: 7, genre_ids: [18], popularity: 500 - (id % 100) }, o);
    if (kind === 'movie') {
        for (let i = 0; i < 14; i++) if (!cub || i < 5) out.push(card(9100 + i, { title: 'Фильм ' + (i + 1), original_title: 'Film ' + (i + 1), release_date: (2000 + i) + '-05-01', original_language: 'en' }));
        if (cub) for (let i = 0; i < 3; i++) out.push(card(9150 + i, { title: 'Фильм CUB ' + (i + 1), release_date: '2019-01-01', original_language: 'en' }));
    } else if (kind === 'tv') {
        const base = page > 1 ? 9220 : 9200;
        for (let i = 0; i < 12; i++) if (!cub || i < 2) {
            const tr = i < 6;
            out.push(card(base + i, { name: tr ? SST_TR[(page > 1 ? 6 : 0) + i] : 'Сериал ' + (i + 1), original_name: tr ? 'Dizi ' + (base + i) : 'Show ' + (i + 1),
                first_air_date: (2010 + i) + '-03-01', original_language: tr ? 'tr' : 'en', origin_country: tr ? ['TR'] : ['US'] }));
        }
    } else if (kind === 'anime' && cub) out.push(card(9300, { name: 'Аниме 1', original_name: 'Anime 1', first_air_date: '2015-01-01', original_language: 'ja' }));
    else if (kind === 'person' && !cub) out.push({ id: 9400, name: 'Актёр Тестов', profile_path: '/sstp9400.jpg', known_for_department: 'Acting', gender: 2 }, { id: 9401, name: 'Актриса Тестова', known_for_department: 'Acting', gender: 1 });
    return { page, results: out, total_pages: kind === 'tv' ? 2 : 1, total_results: out.length };
}
async function streamSearchTabs(width) {
    const height = width === 1920 ? 1080 : 720, name = '«Стрим»: поиск с вкладками ' + width + '×' + height;
    const bctx = await browser.newContext({ viewport: { width, height }, locale: 'ru-RU' });
    const page = await bctx.newPage();
    const errs = [];
    page.on('pageerror', e => { const s = String(e.stack || e.message); if (OURS.test(s)) { errs.push(s.split('\n').slice(0, 3).join(' | ')); report.ourErrors.push(s.split('\n').slice(0, 3).join(' | ')); } });
    const rep = report['streamSearchTabs_' + width] = { steps: [] };
    const shot = async n => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'sst-' + n + '-' + width + '.png') }); };
    const cors = { 'Access-Control-Allow-Origin': '*' };
    await bctx.route(/\/search\/(movie|tv|person|anime)\?/, route => setTimeout(() => route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(sstFake(route.request().url())) }).catch(() => {}), 150));
    const pics = {};
    await bctx.route(/\/t\/p\/w\d+\/+sst[pb]\d+\.jpg/, route => {
        const id = +(/sst[pb](\d+)/.exec(route.request().url()) || [0, 0])[1], k = id % 5;
        if (!pics[k]) pics[k] = tkPng(64, 36, [[120, 40, 50], [40, 80, 120], [90, 110, 60], [130, 90, 40], [70, 50, 110]][k]);
        return route.fulfill({ status: 200, contentType: 'image/png', headers: cors, body: pics[k] }).catch(() => {});
    });
    const st = () => page.evaluate(() => {
        const a = document.querySelector('.activity--active'), f = a && a.querySelector('.selector.focus'), c = (Lampa.Activity.active() || {}).activity;
        const tab = a && a.querySelector('.bs-ss__tab--on'), src = a && a.querySelector('.bs-ss__src');
        const tiles = a ? [...a.querySelectorAll('.bs-ss__tile')] : [];
        return { ctrl: (Lampa.Controller.enabled() || {}).name, comp: (Lampa.Activity.active() || {}).component, cls: f ? String(f.className) : '',
            text: f ? (f.classList.contains('bs-ss__tab') ? [...f.children].map(x => x.textContent.trim()).filter(Boolean).join(' ') : f.textContent.trim().replace(/\s+/g, ' ')).slice(0, 60) : '', q: c && c.component && c.component._query ? c.component._query() : null,
            tab: tab ? tab.getAttribute('data-tab') : '', src: src ? src.textContent : '', n: tiles.length, yrs: tiles.filter(t => t.querySelector('.bs-ss__yr')).length, names: tiles.map(t => { const c = t.cloneNode(true); [...c.querySelectorAll('.bs-ss__yr')].forEach(y => y.remove()); return c.textContent.trim(); }),
            kinds: tiles.map(t => t.getAttribute('data-kind')), idx: tiles.indexOf(f) };
    });
    const key = async (k, ms) => { await page.keyboard.press(k); await page.waitForTimeout(ms || 450); const o = await st(); rep.steps.push(k + ' → ' + o.comp + ' / ' + o.tab + ' / ' + o.text); return o; };
    // фокус виден целиком: в окне, в области результатов (с рамкой и увеличением) и не обрезан (focusCheck)
    const seen = async label => {
        const g = await page.evaluate(() => {
            const a = document.querySelector('.activity--active'), f = a && a.querySelector('.selector.focus'), v = a && a.querySelector('.bs-ss__view');
            if (!f || !v) return null;
            const r = f.getBoundingClientRect(), w = v.getBoundingClientRect();
            let ring = 0, fill = false;
            // рамка — у самого элемента или у его слоя фокуса ::before / ::after (design2: слой проявляется прозрачностью)
            [getComputedStyle(f), getComputedStyle(f, '::before'), getComputedStyle(f, '::after')].forEach((cs, i) => {
                if (i && (cs.content === 'none' || !(parseFloat(cs.opacity) > 0))) return;
                (cs.boxShadow.match(/(-?[\d.]+)px\s+(-?[\d.]+)px\s+(-?[\d.]+)px\s+(-?[\d.]+)px/g) || []).forEach(s => { const n = s.split(/px\s*/).map(parseFloat); ring = Math.max(ring, n[3] || 0); });
                // светлая рамка — бордюр слоя фокуса (cardBorder), а не тёмный ореол вокруг него; считаем и её
                if (i && cs.borderTopStyle !== 'none') ring = Math.max(ring, parseFloat(cs.borderTopWidth) || 0);
                // фокус заливкой (focusFill: светлый слой под текстом) — рамка не нужна, выделение сильнее
                if (i && /rgb\(243, 245, 250\)/.test(cs.backgroundColor)) fill = true;
            });
            return { fill, top: r.top - ring, bottom: r.bottom + ring, left: r.left - ring, right: r.right + ring, vt: w.top, vb: w.bottom, vl: w.left, vr: w.right, ring, tile: /bs-ss__(tile|ai)/.test(f.className) };
        });
        const fc = await focusCheck(page);
        rep.steps.push(label + ' — ' + JSON.stringify(g && { t: Math.round(g.top), b: Math.round(g.bottom), vt: Math.round(g.vt), vb: Math.round(g.vb), ring: g.ring }));
        if (!g) return fail(name + ', ' + label + ': нет фокуса или области результатов');
        if (g.tile && (g.top < g.vt - 0.5 || g.bottom > g.vb + 0.5 || g.left < g.vl - 0.5 || g.right > g.vr + 0.5)) fail(name + ', ' + label + ': плитка в фокусе (с рамкой) не целиком в области результатов (' + [g.top, g.bottom, g.vt, g.vb, g.left, g.right, g.vl, g.vr].map(x => Math.round(x * 10) / 10).join(', ') + ')');
        if (g.top < 0 || g.bottom > height) fail(name + ', ' + label + ': фокус за краем экрана');
        if (!g.fill && g.ring < 4) fail(name + ', ' + label + ': рамка фокуса ' + g.ring + ' px (нужно ≥ 4)');
        // безопасная зона ТВ (правило 25): рамка фокуса не ближе 5% к правому и нижнему краю экрана
        if (g.right > width * 0.95 + 0.5) fail(name + ', ' + label + ': рамка фокуса у правого края — ' + Math.round(width - g.right) + ' px (нужно ≥ ' + Math.round(width * 0.05) + ')');
        if (g.tile && g.bottom > height * 0.95 + 0.5) fail(name + ', ' + label + ': рамка фокуса у нижнего края — ' + Math.round(height - g.bottom) + ' px (нужно ≥ ' + Math.round(height * 0.05) + ')');
        if (fc.issues && fc.issues.length) fail(name + ', ' + label + ': ' + fc.issues.join('; '));
    };
    // список «Показать» (Lampa.Select): что в нём, шрифт, рамка; выбрать пункт по названию стрелками и ОК
    const dropInfo = () => page.evaluate(() => {
        const open = document.body.classList.contains('selectbox--open'), sb = document.querySelector('.selectbox__content') || document.querySelector('.selectbox');
        const rows = [...document.querySelectorAll('.selectbox .selectbox-item, .selectbox .settings-param-title')];
        const items = rows.map(e => e.classList.contains('selectbox-item') ? (e.querySelector('.selectbox-item__title') || e).textContent.trim() : '#' + e.textContent.trim());
        const f = document.querySelector('.selectbox .selectbox-item.focus'), px = e => e ? parseFloat(getComputedStyle(e).fontSize) : 0;
        const fsMin = Math.min.apply(null, [...document.querySelectorAll('.selectbox .selectbox-item__title')].map(px).concat([999]));
        let ring = 0, fill = false;
        // рамка и заливка — у пункта или у его слоя фокуса ::before (design2: слой проявляется прозрачностью)
        if (f) [getComputedStyle(f), getComputedStyle(f, '::before')].forEach((cs, i) => {
            if (i && (cs.content === 'none' || !(parseFloat(cs.opacity) > 0))) return;
            (cs.boxShadow.match(/(-?[\d.]+)px\s+(-?[\d.]+)px\s+(-?[\d.]+)px\s+(-?[\d.]+)px/g) || []).forEach(s => { const n = s.split(/px\s*/).map(parseFloat); ring = Math.max(ring, n[3] || 0); });
            if (!i) ring = Math.max(ring, parseFloat(cs.outlineWidth) || 0);
            if (!/rgba\(0, 0, 0, 0\)|transparent/.test(cs.backgroundColor)) fill = true;
        });
        const r = sb ? sb.getBoundingClientRect() : { bottom: 0, right: 0 };
        return { open, title: ((document.querySelector('.selectbox__title') || {}).textContent || '').trim(), items, focus: f ? (f.querySelector('.selectbox-item__title') || f).textContent.trim() : '', fsMin, ring, fill, bottom: r.bottom, right: r.right, ctrl: (Lampa.Controller.enabled() || {}).name };
    });
    const openDrop = async () => { await page.keyboard.press('Enter'); await page.waitForTimeout(700); return dropInfo(); };
    const pickDrop = async title => {
        const d = await dropInfo(), rows = d.items.filter(t => t[0] !== '#'), from = rows.indexOf(d.focus), to = rows.findIndex(t => t.indexOf(title) === 0);
        if (to < 0 || from < 0) { fail(name + ': в списке нет пункта «' + title + '» (фокус «' + d.focus + '»; ' + d.items.join(' | ') + ')'); await page.keyboard.press('Backspace'); await page.waitForTimeout(400); return st(); }
        for (let i = 0; i < Math.abs(to - from); i++) { await page.keyboard.press(to > from ? 'ArrowDown' : 'ArrowUp'); await page.waitForTimeout(150); }
        await page.keyboard.press('Enter'); await page.waitForTimeout(400);
        return st();
    };
    try {
        await page.addInitScript(() => { try { localStorage.setItem('bs_gh_update', 'false'); localStorage.setItem('bs_look_asked', '1'); if (!sessionStorage.getItem('bs_sst_init')) { sessionStorage.setItem('bs_sst_init', '1'); localStorage.removeItem('bs_upd'); localStorage.removeItem('bs_ss_tab'); localStorage.removeItem('bs_ss_tabs'); localStorage.setItem('bs_beta', 'true'); localStorage.setItem('bs_home_style', 'stream'); } } catch (e) {} });
        await page.addInitScript(css => { document.addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = css; document.head.appendChild(e); }); }, PLUGIN_SCALE);
        await page.goto(base + 'index.html');
        const up = await page.waitForFunction(() => document.querySelectorAll('.activity--active .card').length > 3 && window.BSTurk && BSTurk.ready(), null, { timeout: 90000 }).then(() => true, () => false);
        if (!up) return report.warnings.push(name + ': карточки главной не появились за 90 с — не проверено');
        await page.waitForTimeout(3000);
        // источник плагина (как Кинопоиск): в Lampa.Api.sources с discovery, отвечает через 2,5 с; два его фильма — те же, что
        // у TMDB (название + год), два — свои, ОК — его onSelect. Ещё один — через Lampa.Search.addSource и молчит.
        rep.sources = await page.evaluate(() => {
            window.__kpSel = [];
            const kc = (id, title, y) => ({ id, title, original_title: title, release_date: y + '-01-01', poster_path: '/sstp' + id + '.jpg', source: 'bs_test_kp', kinopoisk_id: id });
            Lampa.Api.sources.bs_test_kp = { discovery: () => ({ title: 'Тест-КП', params: { save: true },
                search: (p, done) => setTimeout(() => done([{ title: 'Фильмы', type: 'movie', results: [kc(5001, 'Фильм 1', 2000), kc(5002, 'Фильм 2', 2001), kc(5003, 'КП эксклюзив 1', 2021), kc(5004, 'КП эксклюзив 2', 2022)] }]), 2500),
                onSelect: (pr, close) => { window.__kpSel.push(pr.element.id); close(); } }) };
            Lampa.Search.addSource({ title: 'Молчун', params: {}, search: () => {} });
            // «ленивый» источник (как AI-ассистент ядра): сам не зовётся, только по действию человека
            window.__aiCalls = [];
            Lampa.Search.addSource({ title: 'Тест-AI', params: { lazy: true }, search: (p, done) => { window.__aiCalls.push(decodeURIComponent(p.query)); done([{ type: 'movie', results: [{ id: 7001, title: 'AI находка', release_date: '1999-01-01', poster_path: '/sstp7001.jpg', source: 'bs_test_ai' }] }]); } });
            return window.BSStream && BSStream._searchSources ? BSStream._searchSources().map(s => s.title) : null;
        });
        if (!rep.sources) fail(name + ': нет BSStream._searchSources — источники поиска ядра не собираются');
        else {
            if (rep.sources.indexOf('Молчун') < 0) fail(name + ': источник, добавленный через Lampa.Search.addSource, не попал в поиск «Стрима» (' + rep.sources.join(', ') + ')');
            if (!rep.sources.some(t => /AI|ИИ|ассистент/i.test(t))) report.warnings.push(name + ': источника «AI-ассистент» ядра нет среди источников (' + rep.sources.join(', ') + ') — нет входа CUB?');
        }
        await page.evaluate(() => BSStream.openSearch());
        await page.waitForTimeout(2000);
        let o = await st();
        if (o.comp !== 'bs_stream_search') return fail(name + ': поиск «Стрима» не открылся (' + o.comp + ')');
        const tabs = rep.tabs = await page.evaluate(() => [...document.querySelectorAll('.activity--active .bs-ss__tab')].map(t => t.getAttribute('data-tab') + ':' + [...t.children].map(x => x.textContent.trim()).filter(Boolean).join(' ')));
        if (tabs.length !== 1 || !/^all:Везде( · \d+)? ▾$/.test(tabs[0])) return fail(name + ': над результатами нет одной кнопки «Везде · N ▾» (' + tabs.join(', ') + ')');
        if (o.tab !== 'all') fail(name + ': первый поиск открылся не на «Везде» (' + o.tab + ')');
        // пустой запрос: пустая строка источников не держит место (тестировщик T4)
        const srcBox = rep.srcEmpty = await page.evaluate(() => { const s = document.querySelector('.activity--active .bs-ss__src'); return s ? { txt: s.textContent, h: s.getBoundingClientRect().height } : null; });
        if (srcBox && !srcBox.txt && srcBox.h > 0.5) fail(name + ': пустая строка источников занимает ' + Math.round(srcBox.h) + ' px между заголовком и плитками');
        // влево с первой клавиши — на пункт полосы «Поиск» (тестировщик T5), вправо — обратно
        await page.evaluate(() => { const k = document.querySelector('.activity--active .bs-ss__keys .bs-ss__key'); Lampa.Controller.collectionFocus(k, document.querySelector('.activity--active .bs-ss')); });
        await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(500);
        const rail = rep.railLeft = await page.evaluate(() => { const f = document.querySelector('.menu .selector.focus'); return { ctrl: (Lampa.Controller.enabled() || {}).name, act: f ? f.getAttribute('data-action') : null }; });
        // меню сверху (задача 19): полосы нет — «влево» с клавиатуры остаётся на экране поиска
        const tnS = await page.evaluate(() => ({ on: document.body.classList.contains('bs-stream-top'), open: document.body.classList.contains('menu--open') }));
        if (tnS.on) { if (rail.ctrl === 'menu' || tnS.open) fail(name + ': влево с клавиатуры — открылась спрятанная полоса (' + rail.ctrl + ')'); }
        else if (rail.ctrl !== 'menu' || rail.act !== 'bs_stream_search') fail(name + ': влево с клавиатуры — не на пункт полосы «Поиск» (' + rail.ctrl + ', ' + rail.act + ')');
        await page.keyboard.press('ArrowRight'); await page.waitForTimeout(500);
        // набор пультом: фокус на клавишу экранной клавиатуры и ОК (как человек)
        for (const ch of 'тест') {
            await page.evaluate(t => { const k = [...document.querySelectorAll('.activity--active .bs-ss__keys .bs-ss__key')].find(x => x.textContent.trim() === t); if (k) Lampa.Controller.collectionFocus(k, document.querySelector('.activity--active .bs-ss')); }, ch);
            await page.keyboard.press('Enter'); await page.waitForTimeout(80);
        }
        await page.waitForTimeout(2600);
        o = await st();
        rep.first = { n: o.n, src: o.src };
        // «ленивый» источник сам не зовётся (2,6 с на результатах); в конце — «Спросить AI-ассистента»
        const ai0 = rep.ai0 = await page.evaluate(() => ({ calls: window.__aiCalls.slice(), item: !!document.querySelector('.activity--active .bs-ss__grid > .bs-ss__ai:last-child') }));
        if (ai0.calls.length) fail(name + ': «ленивый» источник (AI) спрошен сам, без действия человека (' + ai0.calls.join() + ')');
        if (!ai0.item) fail(name + ': нет пункта «Спросить AI-ассистента» в конце результатов');
        // крупность текста (правило 25): ≥ 28 px при 1920, ≥ 19 px при 1280; названия плиток не вылезают за плитку
        const fs = rep.fonts = await page.evaluate(() => {
            const a = document.querySelector('.activity--active'), px = el => el ? parseFloat(getComputedStyle(el).fontSize) : 0;
            const n = [...a.querySelectorAll('.bs-ss__tab .bs-ss__n')].find(x => x.textContent);
            const names = [...a.querySelectorAll('.bs-ss__tile .bs-ss__name')].slice(0, 12), over = names.filter(x => { const r = x.getBoundingClientRect(), t = x.parentNode.getBoundingClientRect(); return r.left < t.left - 0.5 || r.right > t.right + 0.5 || r.top < t.top - 0.5 || r.bottom > t.bottom + 0.5 || x.scrollHeight > x.clientHeight + 2; }).map(x => x.textContent);
            const g = a.querySelector('.bs-ss__grid').getBoundingClientRect(), ti = a.querySelector('.bs-ss__body .bs-ss__title').getBoundingClientRect(), tb = a.querySelector('.bs-ss__tabs').getBoundingClientRect();
            return { name: px(names[0]), label: px(a.querySelector('.bs-ss__label')), n: px(n), src: px(a.querySelector('.bs-ss__src')), ai: px(a.querySelector('.bs-ss__ai span')), over, right: Math.max(g.right, ti.right) };
        });
        const minPx = (width === 1920 ? 28 : 19) - 0.5;
        ['name', 'label', 'n', 'src', 'ai'].forEach(k => { if (fs[k] < minPx) fail(name + ': текст мелко (правило 25) — ' + k + ' ' + fs[k] + ' px'); });
        if (fs.over.length) fail(name + ': название плитки вылезает за плитку: ' + fs.over.slice(0, 3).join(', '));
        if (fs.right > width * 0.95 + 0.5) fail(name + ': сетка / заголовок у правого края — ' + Math.round(width - fs.right) + ' px (нужно ≥ ' + Math.round(width * 0.05) + ')');
        if (o.q !== 'тест') fail(name + ': набрали «тест», в запросе «' + o.q + '»');
        if (o.n < 20) fail(name + ': «Везде» — меньше 20 результатов (' + o.n + '): только 12 лучших, как раньше?');
        if (!/TMDB/.test(o.src) || !/CUB/.test(o.src)) fail(name + ': под заголовком нет источников «TMDB · CUB» («' + o.src + '»)');
        if (o.names.some(t => /Актёр|Актриса/.test(t))) fail(name + ': в результатах актёры (ряд «person»)');
        // повторы — среди карточек подменённых TMDB/CUB (настоящие источники плагинов Skaz, например KP, ходят в сеть: у них
        // бывают разные фильмы с одним названием)
        const ours = o.names.filter(t => /^(Фильм|Сериал|Аниме) /.test(t) || SST_TR.indexOf(t) >= 0);
        const dup = ours.filter((t, i) => ours.indexOf(t) !== i);
        if (dup.length) fail(name + ': повторы в результатах (TMDB и CUB): ' + dup.slice(0, 4).join(', '));
        if (await page.evaluate(() => !!document.querySelector('.activity--active .bs-ss__chip'))) fail(name + ': чип «Во всех источниках Lampa» (старый поиск) остался');
        // фокус на 3-й плитке — пришёл медленный источник: плитки дописаны в конец, фокус там же
        await page.evaluate(() => { const t = document.querySelectorAll('.activity--active .bs-ss__tile')[2]; Lampa.Controller.collectionFocus(t, document.querySelector('.activity--active .bs-ss')); });
        const before = await st();
        await page.waitForFunction(() => /Тест-КП/.test((document.querySelector('.activity--active .bs-ss__src') || {}).textContent || ''), null, { timeout: 8000 }).catch(() => {});
        await page.waitForTimeout(300);
        o = await st();
        rep.afterKp = { n: o.n, src: o.src };
        if (!/Тест-КП/.test(o.src)) fail(name + ': источник плагина (Lampa.Api.sources → discovery) не ответил в поиске («' + o.src + '»)');
        if (o.names.slice(0, before.n).join('|') !== before.names.join('|')) fail(name + ': пришёл ещё источник — прежние плитки сдвинулись или заменились');
        if (o.idx !== 2 || o.text !== before.text) fail(name + ': пришёл ещё источник — фокус ушёл с 3-й плитки («' + before.text + '» → «' + o.text + '», #' + o.idx + ')');
        if (o.names.filter(t => t === 'Фильм 1').length !== 1) fail(name + ': «Фильм 1» из TMDB и плагина (то же название и год) — дважды');
        if (!o.names.some(t => /КП эксклюзив 1/.test(t))) fail(name + ': свой фильм плагина не показан');
        if (/Молчун/.test(o.src)) fail(name + ': молчащий источник в строке ответивших');
        await shot('all');
        // вверх с первого ряда — на кнопку «Везде · N ▾»
        o = await key('ArrowUp');
        if (!/bs-ss__tab/.test(o.cls) || o.tab !== 'all') fail(name + ': вверх с первого ряда — не на кнопку «Везде» (' + o.cls + ', ' + o.text + ')');
        await seen('кнопка «Везде»');
        const btn = rep.btn = await page.evaluate(() => { const b = document.querySelector('.activity--active .bs-ss__tab'), px = e => e ? parseFloat(getComputedStyle(e).fontSize) : 0; return { n: document.querySelectorAll('.activity--active .bs-ss__tab').length, text: [...b.children].map(x => x.textContent.trim()).filter(Boolean).join(' '), fs: px(b), fsn: px(b.querySelector('.bs-ss__n')), fsa: px(b.querySelector('.bs-ss__arr')), src: px(document.querySelector('.activity--active .bs-ss__src')) }; });
        const nAll = o.n, kinds0 = o.kinds;
        if (btn.n !== 1 || !/^Везде · \d+ ▾$/.test(btn.text)) fail(name + ': кнопка не «Везде · N ▾» (' + btn.n + ' шт., «' + btn.text + '»)');
        else if (+(/\d+/.exec(btn.text) || [-1])[0] !== nAll) fail(name + ': число на кнопке (' + btn.text + ') не равно плиткам (' + nAll + ')');
        if (btn.fs < minPx || btn.fsn < minPx) fail(name + ': кнопка мелко — ' + btn.fs + '/' + btn.fsn + ' px (нужно ≥ ' + Math.round(minPx + 0.5) + ')');
        if (btn.src < (width === 1920 ? 24 : 16) - 0.5) fail(name + ': строка источников мелко — ' + btn.src + ' px');
        // вправо — никуда; влево — на клавиатуру; вниз — на первую плитку
        o = await key('ArrowRight', 400);
        if (!/bs-ss__tab/.test(o.cls) || o.tab !== 'all') fail(name + ': вправо с кнопки — фокус ушёл (' + o.cls + ', ' + o.text + ')');
        o = await key('ArrowLeft', 500);
        if (!/bs-ss__key/.test(o.cls)) fail(name + ': влево с кнопки — не на клавиатуру (' + o.cls + ', ' + o.text + ')');
        await page.evaluate(() => Lampa.Controller.collectionFocus(document.querySelector('.activity--active .bs-ss__tab'), document.querySelector('.activity--active .bs-ss')));
        o = await key('ArrowDown');
        if (o.idx !== 0) fail(name + ': вниз с кнопки — не на первую плитку (' + o.text + ')');
        o = await key('ArrowUp');
        if (!/bs-ss__tab/.test(o.cls)) fail(name + ': вверх с первой плитки — не на кнопку (' + o.text + ')');
        // ОК — список «Показать»: разделы со счётом, «Источники», источники, «AI-ассистент — спросить»
        let dd = await openDrop();
        rep.drop = dd;
        await shot('drop');
        if (!dd.open || dd.title !== 'Показать') fail(name + ': ОК на кнопке — не список «Показать» (' + dd.open + ', «' + dd.title + '»)');
        const cats = ['Везде', 'Фильмы', 'Сериалы', 'Мультфильмы', 'Аниме', 'Дорамы', 'Турецкие'];
        // пустые разделы («· 0») в списке не предлагаем (тестер 2.4.22): разделы — по порядку, первый «Везде», все с числом больше нуля
        const nCat = dd.items.indexOf('#Источники'), headI = dd.items.slice(0, Math.max(0, nCat)), head = headI.map(t => t.replace(/ · \d+$/, ''));
        if (nCat < 2 || head[0] !== 'Везде' || head.some(t => cats.indexOf(t) < 0) || head.map(t => cats.indexOf(t)).some((v, i, a) => i && v <= a[i - 1]) || headI.some(t => !/ · [1-9]\d*$/.test(t))) fail(name + ': разделы списка не те («' + dd.items.slice(0, 8).join(' | ') + '»)');
        if (dd.items.some(t => / · 0$/.test(t))) fail(name + ': в списке пустой пункт «· 0» («' + dd.items.join(' | ') + '»)');
        const srcI = dd.items.slice(nCat + 1);
        ['TMDB', 'CUB', 'Тест-КП'].forEach(s => { if (!srcI.some(t => t.indexOf(s + ' · ') === 0 && /· \d+$/.test(t))) fail(name + ': в списке нет источника «' + s + ' · N» («' + srcI.join(' | ') + '»)'); });
        if (!srcI.some(t => /^Тест-AI — спросить$/i.test(t))) fail(name + ': в списке нет «Тест-AI — спросить» («' + srcI.join(' | ') + '»)');
        if (srcI.some(t => /Молчун/.test(t))) fail(name + ': молчащий источник в списке');
        const cnt = t => { const x = dd.items.find(i => i.indexOf(t + ' · ') === 0); return x ? +/(\d+)$/.exec(x)[1] : -1; };
        if (cnt('Везде') !== nAll) fail(name + ': «Везде · ' + cnt('Везде') + '» в списке, плиток ' + nAll);
        if (cnt('Фильмы') !== kinds0.filter(k => k === 'movie').length && cnt('Фильмы') < 19) fail(name + ': «Фильмы» в списке — ' + cnt('Фильмы'));
        if (cnt('Турецкие') < 1) fail(name + ': «Турецкие» в списке — 0');
        if (dd.focus !== 'Везде · ' + nAll) fail(name + ': в списке фокус не на выбранном («' + dd.focus + '»)');
        if (dd.fsMin < minPx) fail(name + ': пункты списка мелко — ' + dd.fsMin + ' px (нужно ≥ ' + Math.round(minPx + 0.5) + ')');
        if (dd.ring < 4 && !dd.fill) fail(name + ': у пункта списка в фокусе нет заметной рамки/заливки (рамка ' + dd.ring + ' px)');
        if (dd.bottom > height + 0.5 || dd.right > width + 0.5) fail(name + ': список вылезает за экран (' + Math.round(dd.bottom) + ', ' + Math.round(dd.right) + ')');
        // Назад — закрыть список, фокус на кнопке
        o = await key('Backspace', 600);
        dd = await dropInfo();
        if (dd.open) fail(name + ': Назад не закрыл список');
        if (o.comp !== 'bs_stream_search' || !/bs-ss__tab/.test(o.cls) || o.tab !== 'all') fail(name + ': после Назад из списка фокус не на кнопке (' + o.comp + ', ' + o.cls + ', ' + o.text + ')');
        await seen('кнопка после Назад из списка');
        // «Фильмы»
        await openDrop();
        o = await pickDrop('Фильмы'); await page.waitForTimeout(800); o = await st();
        rep.movie = { n: o.n, tab: o.tab, text: o.text };
        if (o.tab !== 'movie' || !/bs-ss__tab/.test(o.cls)) fail(name + ': «Фильмы» — вкладка ' + o.tab + ', фокус ' + o.cls);
        if (!o.n || o.kinds.some(k => k !== 'movie') || o.n < 19) fail(name + ': «Фильмы» — не только фильмы или не все (' + o.n + ', ' + o.kinds.join() + ')');
        if (!/^Фильмы · \d+ ▾$/.test(o.text)) fail(name + ': кнопка после выбора — «' + o.text + '»');
        if (o.q !== 'тест') fail(name + ': смена раздела сбросила запрос');
        if (await page.evaluate(() => localStorage.getItem('bs_ss_tab')) !== 'movie') fail(name + ': выбор «Фильмы» не в bs_ss_tab');
        // источник «Тест-КП»
        await openDrop();
        o = await pickDrop('Тест-КП'); await page.waitForTimeout(800); o = await st();
        rep.kp = { n: o.n, tab: o.tab, names: o.names };
        if (!o.yrs) fail(name + ': на плитках результатов нет года (одинаковые названия не различить — тестер 2.4.22)');
        if (o.tab !== 'src:Тест-КП') fail(name + ': выбор источника — вкладка ' + o.tab);
        if (o.n < 2 || o.n !== (dd.items.map(t => /^Тест-КП · (\d+)$/.exec(t)).filter(Boolean)[0] || [0, -1])[1] * 1 || !o.names.some(t => /КП эксклюзив 1/.test(t)) || o.names.some(t => /^Сериал /.test(t) || SST_TR.indexOf(t) >= 0)) fail(name + ': только источник «Тест-КП» (в списке и на кнопке одно число; общие с TMDB фильмы — у TMDB): ' + o.n + ' — ' + o.names.join(', '));
        if (!/^Тест-КП · \d+ ▾$/.test(o.text)) fail(name + ': кнопка источника — «' + o.text + '»');
        if (await page.evaluate(() => localStorage.getItem('bs_ss_tab')) !== 'src:Тест-КП') fail(name + ': выбор источника не в bs_ss_tab');
        // «Турецкие»
        await openDrop();
        o = await pickDrop('Турецкие');
        await page.waitForFunction(() => document.querySelectorAll('.activity--active .bs-ss__tile').length >= 12, null, { timeout: 6000 }).catch(() => {});
        o = await st();
        rep.tr = { n: o.n, names: o.names };
        if (o.tab !== 'tr') fail(name + ': выбор «Турецкие» — вкладка ' + o.tab);
        if (o.n < 12 || o.names.some(t => SST_TR.indexOf(t) < 0)) fail(name + ': «Турецкие» — не только турецкие сериалы или мало (2 страницы поиска TMDB): ' + o.n + ' — ' + o.names.slice(0, 14).join(', '));
        await shot('tr');
        o = await key('ArrowDown');
        if (o.idx !== 0) fail(name + ': вниз с кнопки на «Турецких» — не на первую плитку (' + o.text + ')');
        o = await key('ArrowUp');
        if (o.tab !== 'tr' || !/bs-ss__tab/.test(o.cls)) fail(name + ': вверх — не на кнопку «Турецкие» (' + o.text + ')');
        // снова «Везде»
        await openDrop();
        o = await pickDrop('Везде'); await page.waitForTimeout(800); o = await st();
        if (o.tab !== 'all' || o.n < 20) fail(name + ': вернулись на «Везде» — вкладка ' + o.tab + ', плиток ' + o.n);
        if (await page.evaluate(() => localStorage.getItem('bs_ss_tab')) !== 'all') fail(name + ': «Везде» не в bs_ss_tab');
        // прокрутка: вниз по рядам до 20-х результатов — фокус всегда виден целиком
        o = await key('ArrowDown');
        let deepest = o.idx;
        for (let r = 1; r < 30 && o.idx + 3 < o.n + 1; r++) { o = await key('ArrowDown', 500); await seen('ряд ' + (r + 1)); deepest = Math.max(deepest, o.idx); }
        // последний ряд и пункт «Спросить AI-ассистента» под ним — с рамкой выше безопасной зоны
        for (let r = 0; r < 3 && /bs-ss__tile/.test(o.cls); r++) { o = await key('ArrowDown', 500); await seen('конец, ' + (r + 1)); }
        if (!/bs-ss__ai/.test(o.cls)) fail(name + ': вниз до конца — не дошли до «Спросить AI-ассистента» (' + o.cls + ')');
        rep.deep = deepest;
        if (deepest < 18) fail(name + ': вниз по результатам — дошли только до #' + (deepest + 1));
        const tr0 = await page.evaluate(() => getComputedStyle(document.querySelector('.activity--active .bs-ss__body')).transform);
        if (!/matrix/.test(tr0)) fail(name + ': результаты не прокручены сдвигом (transform) — ' + tr0);
        await shot('deep');
        for (let i = 0; i < 30 && /bs-ss__(tile|ai)/.test(o.cls); i++) o = await key('ArrowUp', 300);
        await seen('снова вкладки');
        if (!/bs-ss__tab/.test(o.cls)) fail(name + ': вверх из глубины — не дошли до вкладок (' + o.text + ')');
        // ОК на плитке плагина — его onSelect
        await page.evaluate(() => { const t = [...document.querySelectorAll('.activity--active .bs-ss__tile')].find(x => /КП эксклюзив 1/.test(x.textContent)); if (t) Lampa.Controller.collectionFocus(t, document.querySelector('.activity--active .bs-ss')); });
        o = await key('Enter', 800);
        const kpSel = await page.evaluate(() => window.__kpSel.slice());
        if (kpSel.join() !== '5003') fail(name + ': ОК на фильме плагина — не через его onSelect (' + kpSel.join() + ', ' + o.comp + ')');
        if (o.comp !== 'bs_stream_search') fail(name + ': onSelect плагина с пустым close увёл с поиска (' + o.comp + ')');
        // «Фильмы», 3-й ряд, 2-я плитка → карточка → Назад: та же вкладка, запрос, плитка
        for (let i = 0; i < 30 && !/bs-ss__tab/.test(o.cls); i++) o = await key('ArrowUp', 250);
        await openDrop(); o = await pickDrop('Фильмы'); await page.waitForTimeout(700); o = await st();
        if (o.tab !== 'movie') fail(name + ': выбор «Фильмы» в списке — вкладка ' + o.tab);
        o = await key('ArrowDown'); o = await key('ArrowDown'); o = await key('ArrowDown'); o = await key('ArrowRight');
        const pick = o;
        rep.pick = pick.text;
        if (pick.tab !== 'movie' || pick.idx !== 7) fail(name + ': «Фильмы» → 3-й ряд, 2-я плитка — не там (' + pick.tab + ', #' + pick.idx + ')');
        o = await key('Enter', 4000);
        if (o.comp !== 'full') fail(name + ': ОК на фильме — не карточка (' + o.comp + ')');
        o = await key('Backspace', 2500);
        rep.back = o;
        if (o.comp !== 'bs_stream_search' || o.tab !== 'movie' || o.q !== 'тест' || o.text !== pick.text || o.idx !== pick.idx) fail(name + ': Назад с карточки — не та вкладка / запрос / плитка (' + [o.comp, o.tab, o.q, o.text, o.idx].join(', ') + ')');
        await seen('после Назад');
        await shot('back');
        // запоминание: последняя вкладка и вкладка недавнего запроса
        const mem = rep.mem = await page.evaluate(() => ({ tab: localStorage.getItem('bs_ss_tab'), tabs: localStorage.getItem('bs_ss_tabs') }));
        if (mem.tab !== 'movie') fail(name + ': последняя вкладка не запомнилась (bs_ss_tab = ' + mem.tab + ')');
        if (!/\["тест","movie"\]/.test(mem.tabs || '')) fail(name + ': вкладка не запомнилась у запроса (bs_ss_tabs = ' + mem.tabs + ')');
        // «Очистить» → «Везде» → недавний «тест» — снова «Фильмы»
        await page.evaluate(() => { const k = [...document.querySelectorAll('.activity--active .bs-ss__key')].find(x => x.getAttribute('data-act') === 'clear'); Lampa.Controller.collectionFocus(k, document.querySelector('.activity--active .bs-ss')); });
        o = await key('Enter', 800);
        await page.evaluate(() => { const t = document.querySelector('.activity--active .bs-ss__tab'); Lampa.Controller.collectionFocus(t, document.querySelector('.activity--active .bs-ss')); });
        await page.waitForTimeout(300);
        await openDrop();
        o = await pickDrop('Везде'); await page.waitForTimeout(500);
        o = await st();
        if (o.tab !== 'all' || o.q !== '') fail(name + ': «Очистить» и «Везде» — не сработали (' + o.tab + ', «' + o.q + '»)');
        await page.evaluate(() => { const r = [...document.querySelectorAll('.activity--active .bs-ss__rq')].find(x => x.textContent.trim() === 'тест'); if (r) Lampa.Controller.collectionFocus(r, document.querySelector('.activity--active .bs-ss')); });
        o = await key('Enter', 1500);
        if (o.q !== 'тест' || o.tab !== 'movie') fail(name + ': недавний «тест» — не с его вкладкой «Фильмы» (' + o.tab + ', «' + o.q + '»)');
        if (o.idx !== 0) fail(name + ': недавний запрос — фокус не на первой плитке (тестировщик T6): «' + o.text + '»');
        // «Турецкие сериалы» → «Поиск» — этот поиск на вкладке «Турецкие»
        o = await key('Backspace', 1500);
        await page.evaluate(() => BSTurk.open());
        await page.waitForFunction(() => /bs-tk__btn/.test((document.querySelector('.activity--active .selector.focus') || {}).className || ''), null, { timeout: 15000 }).catch(() => {});
        await page.waitForTimeout(800);
        o = await st();
        for (let i = 0; i < 4 && o.text !== 'Поиск'; i++) o = await key('ArrowRight', 400);
        if (o.text !== 'Поиск') fail(name + ': на афише «Турецких сериалов» нет кнопки «Поиск» (' + o.text + ')');
        else {
            o = await key('Enter', 2000);
            rep.turk = o;
            if (o.comp !== 'bs_stream_search' || o.tab !== 'tr') fail(name + ': «Поиск» в «Турецких сериалах» — не поиск «Стрима» на «Турецких» (' + o.comp + ', ' + o.tab + ', ' + o.ctrl + ')');
            if (await page.evaluate(() => !!document.querySelector('.settings-input, .simple-keyboard'))) fail(name + ': «Поиск» в «Турецких сериалах» открыл клавиатуру ТВ');
            await shot('turk');
            o = await key('Backspace', 1500);
            if (o.comp !== 'bs_turk') fail(name + ': Назад из поиска — не в «Турецкие сериалы» (' + o.comp + ')');
        }
        if (errs.length) fail(name + ': ошибки из наших файлов: ' + errs.slice(0, 3).join(' / '));
    } finally {
        await bctx.close();
    }
}

// «Хронология» на телефоне (владелец 2026-12-25: «на телефоне хронология открывается не корректно и не двигается по экрану
// при сенсорном управлении»): Android UA, касания (hasTouch, isMobile), 412×892 и 892×412; LOTR и MCU — экран открывается
// касанием кнопки, схема в окне (шапка не наезжает на схему, текст не мельче ядра 10.6 px), линия листается пальцем (свайп
// влево — видны дальние фильмы и у них подгружаются кадры), касание фильма — его карточка, «Назад» нижней панели ядра —
// снова схема. --chrono-phone-only — только она.
async function chronoPhone(style, width, height) {
    const name = '«Хронология» на телефоне (' + (style || 'как в Lampa') + ') ' + width + '×' + height;
    const bctx = await browser.newContext({ viewport: { width, height }, locale: 'ru-RU', hasTouch: true, isMobile: true, deviceScaleFactor: 1,
        userAgent: 'Mozilla/5.0 (Linux; Android 14; SM-S928B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36' });
    const page = await bctx.newPage(), cdp = await bctx.newCDPSession(page);
    page.on('pageerror', e => { const s = String(e.stack || e.message); if (OURS.test(s)) report.ourErrors.push(s.split('\n').slice(0, 3).join(' | ')); });
    const rep = report['chronoPhone_' + (style || 'lampa') + '_' + width + 'x' + height] = {};
    const tag = (style || 'lampa') + '-' + width + 'x' + height;
    const shot = async n => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'phone-' + tag + '-' + n + '.png') }); };
    const comp = () => page.evaluate(() => ({ comp: (Lampa.Activity.active() || {}).component, card: ((Lampa.Activity.active() || {}).card || {}).id }));
    const tapEl = async sel => {
        const r = await page.evaluate(s => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + Math.min(b.height / 2, 30) }; }, sel);
        if (!r) return false;
        await page.touchscreen.tap(r.x, r.y);
        return true;
    };
    const swipe = async (x0, y, dx) => {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y }] });
        for (let i = 1; i <= 12; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + dx * i / 12, y }] }); await page.waitForTimeout(16); }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await page.waitForTimeout(700);
    };
    const geo = () => page.evaluate(() => {
        const a = document.querySelector('.activity--active'), R = e => e.getBoundingClientRect(), nodes = [...a.querySelectorAll('.bs-chr__node')];
        const vis = nodes.filter(e => { const r = R(e); return r.right > 4 && r.left < innerWidth - 4 && r.bottom > 0 && r.top < innerHeight; });
        const map = a.querySelector('.bs-chr__map'), mr = map ? R(map) : null, head = a.querySelector('.bs-chr__head'), hr = head ? R(head) : null;
        const txt = [...a.querySelectorAll('.bs-chr__name, .bs-chr__tag, .bs-chr__title')].filter(e => e.offsetParent).map(e => parseFloat(getComputedStyle(e).fontSize));
        return { n: nodes.length, vis: vis.map(e => e.getAttribute('data-id')), visImg: vis.filter(e => e.querySelector('.bs-chr__img')).length,
            minText: txt.length ? Math.min.apply(null, txt) : 0, map: mr && { l: Math.round(mr.left), r: Math.round(mr.right), t: Math.round(mr.top), b: Math.round(mr.bottom) },
            headOverMap: !!(hr && mr && hr.bottom > mr.top + 2), first: nodes[0] ? Math.round(R(nodes[0]).left) : null,
            nodeH: nodes[0] ? Math.round(R(nodes[0]).height) : 0, nodeW: nodes[0] ? Math.round(R(nodes[0]).width) : 0 };
    });
    try {
        await page.addInitScript(s => { try { localStorage.setItem('bs_gh_update', 'false'); localStorage.setItem('bs_look_asked', '1'); if (!sessionStorage.getItem('bs_chr_init')) { sessionStorage.setItem('bs_chr_init', '1'); if (s) localStorage.setItem('bs_home_style', s); } } catch (e) {} }, style);
        await page.goto(base + 'index.html');
        const up = await page.waitForFunction(() => window.Lampa && Lampa.Activity && Lampa.Activity.active && window.BSChrono && document.querySelectorAll('.activity--active .card').length > 3, null, { timeout: 90000 }).then(() => true, () => false);
        if (!up) return report.warnings.push(name + ': главная не загрузилась за 90 с — не проверено');
        await page.waitForTimeout(2500);
        for (const [id, title, key] of [[120, 'Властелин колец: Братство Кольца', 'lotr'], [1726, 'Железный человек', 'mcu']]) {
            await page.evaluate(o => Lampa.Activity.push({ url: '', component: 'full', id: o.id, method: 'movie', card: { id: o.id, title: o.title, source: 'tmdb' }, source: 'tmdb' }), { id, title });
            if (!await page.waitForFunction(() => !!document.querySelector('.activity--active .bs-chrono-btn'), null, { timeout: 25000 }).then(() => true, () => false)) { report.warnings.push(name + ' ' + key + ': нет кнопки «Хронология» (карточка не открылась?)'); continue; }
            await page.waitForTimeout(1500);
            await page.evaluate(() => { const b = document.querySelector('.activity--active .bs-chrono-btn'); b.scrollIntoView({ block: 'center', inline: 'center' }); });
            await page.waitForTimeout(400);
            await tapEl('.activity--active .bs-chrono-btn');
            const opened = await page.waitForFunction(() => document.querySelectorAll('.activity--active .bs-chr__node').length > 1, null, { timeout: 30000 }).then(() => true, () => false);
            if (!opened) { fail(name + ' ' + key + ': касание «Хронологии» — экран не открылся (' + JSON.stringify(await comp()) + ')'); continue; }
            await page.waitForTimeout(1500);
            const g0 = await geo();
            await shot(key + '-open');
            const r = rep[key] = { g0 };
            if (g0.minText < 10.5) fail(name + ' ' + key + ': текст мельче, чем у ядра на телефоне (' + g0.minText.toFixed(1) + ' px < 10.6)');
            if (g0.headOverMap) fail(name + ' ' + key + ': шапка экрана наезжает на схему');
            if (!g0.map || g0.map.b <= g0.map.t + 40) fail(name + ' ' + key + ': схема не видна (' + JSON.stringify(g0.map) + ')');
            // свайп влево по линии — дальние фильмы видны, кадры у них подгружаются
            const mid = await page.evaluate(() => { const n = document.querySelector('.activity--active .bs-chr__node:not(.bs-chr__node--br)'); const b = n.getBoundingClientRect(); return Math.round(b.top + b.height / 2); });
            for (let i = 0; i < 3; i++) await swipe(Math.round(width * 0.8), mid, -Math.round(width * 0.6));
            // палец отпустили — линия ещё катится по инерции (касание во время прокрутки браузер считает остановкой, а не нажатием)
            for (let i = 0, last = -1; i < 20; i++) { const sx = await page.evaluate(() => (document.querySelector('.activity--active .bs-chr__map') || {}).scrollLeft); if (sx === last) break; last = sx; await page.waitForTimeout(250); }
            const g1 = await geo();
            r.g1 = g1;
            await shot(key + '-swiped');
            if (g1.first === g0.first || (key === 'mcu' && !g1.vis.some(id2 => g0.vis.indexOf(id2) < 0))) fail(name + ' ' + key + ': свайп по линии ничего не сдвинул (было ' + g0.vis.join(',') + ', стало ' + g1.vis.join(',') + ')');
            if (key === 'mcu' && g1.vis.length && g1.visImg < Math.min(g1.vis.length, 2)) fail(name + ' ' + key + ': после свайпа у видимых фильмов нет кадров (' + g1.visImg + ' из ' + g1.vis.length + ')');
            // касание фильма на экране — его карточка
            const target = await page.evaluate(() => {
                const ns = [...document.querySelectorAll('.activity--active .bs-chr__node:not(.bs-chr__node--br):not(.bs-chr__node--here)')].filter(e => { const b = e.getBoundingClientRect(); return b.left > 10 && b.right < innerWidth - 10 && b.top > 0 && b.bottom < innerHeight - (innerWidth > innerHeight ? 4 : 60); });
                const e = ns[0]; if (!e) return null; const b = e.getBoundingClientRect(); return { id: e.getAttribute('data-id'), x: b.left + b.width / 2, y: b.top + b.height / 3 };
            });
            if (!target) { fail(name + ' ' + key + ': после свайпа нет фильма целиком на экране для касания'); continue; }
            await page.touchscreen.tap(target.x, target.y);
            await page.waitForTimeout(3500);
            const c1 = await comp();
            r.tap = { want: target.id, got: c1 };
            if (c1.comp !== 'full' || String(c1.card) !== String(target.id)) fail(name + ' ' + key + ': касание фильма — не его карточка (' + JSON.stringify(c1) + ' ≠ ' + target.id + ')');
            await shot(key + '-film');
            // «Назад» — нижняя панель ядра (на телефоне её видно), иначе системная кнопка
            const hasBar = await page.evaluate(() => { const b = document.querySelector('.navigation-bar__item[data-action="back"]'); return !!(b && b.offsetParent); });
            if (hasBar) await tapEl('.navigation-bar__item[data-action="back"]'); else await page.evaluate(() => Lampa.Controller.back());
            await page.waitForTimeout(2000);
            const c2 = await comp();
            r.back = { bar: hasBar, got: c2 };
            if (c2.comp !== 'bs_chrono') fail(name + ' ' + key + ': «Назад» с карточки — не на «Хронологию» (' + c2.comp + ')');
            await shot(key + '-back');
            if (hasBar) await tapEl('.navigation-bar__item[data-action="back"]'); else await page.evaluate(() => Lampa.Controller.back());
            await page.waitForTimeout(1500);
        }
    } finally {
        await bctx.close();
    }
}
if (process.argv.includes('--chrono-phone-only')) {
    for (const sty of ['', 'stream']) for (const [w, h] of [[412, 892], [892, 412]]) { try { await chronoPhone(sty, w, h); } catch (e) { fail('«Хронология» на телефоне ' + (sty || 'lampa') + ' ' + w + '×' + h + ': проверка упала: ' + e.message); } }
    if (report.ourErrors.length) fail('ошибки из наших файлов: ' + report.ourErrors.length);
    await browser.close(); server.close();
    report.ok = !report.problems.length;
    console.log(JSON.stringify(report, null, 1));
    process.exit(report.ok ? 0 : 1);
}

// --chrono-only — только «Хронология» (оба вида, оба размера)
if (process.argv.includes('--chrono-only')) {
    for (const sty of ['', 'stream']) for (const w of [1280, 1920]) { try { await chronoCheck(sty, w); } catch (e) { fail('«Хронология» ' + (sty || 'lampa') + ' ' + w + ': проверка упала: ' + e.message); } }
    if (report.ourErrors.length) fail('ошибки из наших файлов: ' + report.ourErrors.length);
    await browser.close(); server.close();
    report.ok = !report.problems.length;
    console.log(JSON.stringify(report, null, 1));
    process.exit(report.ok ? 0 : 1);
}

// Кнопки карточки «Стрима» (2026-12-02, владелец: «Избранное» тёмное, значка не видно): каждая кнопка в фокусе и без,
// фильм в закладках / с лайком и без — значок и подпись читаются (контраст >= 4.5:1 к фону кнопки), включённое видно.
// Цвет значка — из вычисленных fill/stroke нарисованных фигур SVG; фон — снимок кнопки без значка и подписи.
async function streamButtons(width) {
    const height = width === 1920 ? 1080 : 720, name = 'кнопки карточки «Стрима» ' + width + '×' + height;
    const page = await (await browser.newContext({ viewport: { width, height }, locale: 'ru-RU' })).newPage();
    page.on('pageerror', e => { const s = String(e.stack || e.message); if (OURS.test(s)) report.ourErrors.push(s.split('\n').slice(0, 3).join(' | ')); });
    const rep = report['streamButtons_' + width] = { shots: [], states: {} };
    const KEEP = process.argv.indexOf('--btn-shots') > 0 ? process.argv[process.argv.indexOf('--btn-shots') + 1] : '';
    const SEL = '.activity--active .full-start-new__buttons .selector';
    try {
        await page.addInitScript(() => { try { localStorage.setItem('bs_gh_update', 'false'); localStorage.setItem('bs_look_asked', '1'); if (!sessionStorage.getItem('bs_btn_init')) { sessionStorage.setItem('bs_btn_init', '1'); localStorage.removeItem('bs_upd'); localStorage.setItem('bs_beta', 'true'); localStorage.setItem('bs_home_style', 'stream'); } } catch (e) {} });
        await page.goto(base + 'index.html');
        const up = await page.waitForFunction(() => document.querySelectorAll('.activity--active .card').length > 3, null, { timeout: 90000 }).then(() => true, () => false);
        if (!up) return report.warnings.push(name + ': карточки главной не появились за 90 с — не проверено');
        await page.waitForTimeout(4000);
        await page.evaluate(() => { const el = document.querySelector('.activity--active .bs-sh__btn:not(.bs-sh__btn--main)'); if (el) Lampa.Controller.collectionFocus(el, el.parentNode); });
        await page.keyboard.press('Enter');
        const open = await page.waitForFunction(() => document.querySelectorAll('.activity--active .bs-sf .full-start-new__buttons .selector').length > 2, null, { timeout: 30000 }).then(() => true, () => false);
        if (!open) return report.warnings.push(name + ': карточка фильма не открылась — кнопки не проверены');
        await page.waitForTimeout(5000);
        // чужая кнопка плагина: значок с жёстко заданными fill/stroke (как у сторонних плагинов)
        await page.evaluate(() => {
            const b = document.querySelector('.activity--active .full-start-new__buttons'); if (!b) return;
            const x = document.createElement('div'); x.className = 'full-start__button selector view--qaplugin';
            x.innerHTML = '<svg viewBox="0 0 24 24"><path d="M4 4h16v16H4z" fill="#000" stroke="#111"/><circle cx="12" cy="12" r="4" fill="#222"/></svg><span>Плагин</span>';
            b.appendChild(x);
        });
        const fav = on => page.evaluate(async on => {
            const a = Lampa.Activity.active() || {}, m = a.card || a.movie;
            if (!m) return false;
            ['book', 'like'].forEach(t => { try { const has = !!Lampa.Favorite.check(m)[t]; if (has !== on) { if (t === 'book') (on ? Lampa.Favorite.add('book', m) : Lampa.Favorite.remove('book', m)); else { const b = document.querySelector('.activity--active .bs-sf-like'); if (b) $(b).trigger('hover:enter'); else Lampa.Favorite.toggle('like', m); } } } catch (e) {} });
            await new Promise(r => setTimeout(r, 600));
            return true;
        }, on);
        // Контраст по снимкам (так видит человек; работает и для значков из <use>, и для жёстко заданных fill/stroke):
        // снимок кнопки целиком и снимок без части (значок / подпись) — пиксели, что изменились, это и есть эта часть;
        // контраст = цвет её пикселя к цвету фона под ней (WCAG 2.1 1.4.3 / 1.4.11, не меньше 4.5:1 — запас для 3 м).
        // Часть не изменила ни одного пикселя — её не видно (контраст 1:1).
        const part = async (idx, kind) => {
            const hide = kind === 'icon' ? SEL + '>svg,' + SEL + '>img{visibility:hidden!important}' : SEL + '>span{visibility:hidden!important}' + SEL + ':after{color:transparent!important;text-shadow:none!important}';
            const r = await page.evaluate(([i, SEL]) => { const el = [...document.querySelectorAll(SEL)].filter(x => x.offsetParent)[i]; const q = el.getBoundingClientRect();
                const has = { svg: !!el.querySelector(':scope>svg,:scope>img'), span: [...el.querySelectorAll(':scope>span')].some(s => s.offsetParent && s.textContent.trim()), after: ['none', 'normal', '""', ''].indexOf(getComputedStyle(el, '::after').content) < 0 };
                return { x: Math.max(0, q.left), y: Math.max(0, q.top), w: Math.min(innerWidth - Math.max(0, q.left), q.width), h: Math.min(innerHeight - Math.max(0, q.top), q.height), has,
                    cls: String(el.className).replace(/selector|full-start__button|bs-sf-btn(?!--)|focus/g, '').replace(/\s+/g, ' ').trim().slice(0, 60), text: (el.textContent || '').trim().slice(0, 20) }; }, [idx, SEL]);
            if (kind === 'icon' ? !r.has.svg : !(r.has.span || r.has.after)) return { r, c: null };
            const clip = { x: r.x, y: r.y, width: r.w, height: r.h };
            await page.waitForTimeout(220);
            const A = decodePng(await page.screenshot({ clip }));
            await page.evaluate(h => { const st = document.createElement('style'); st.id = 'qa-hide'; st.textContent = h; document.head.appendChild(st); }, hide);
            await page.waitForTimeout(60);
            const B = decodePng(await page.screenshot({ clip }));
            await page.evaluate(() => { const s = document.getElementById('qa-hide'); if (s) s.remove(); });
            const d = A.pixels.map((p, k) => Math.max(Math.abs(p[0] - B.pixels[k][0]), Math.abs(p[1] - B.pixels[k][1]), Math.abs(p[2] - B.pixels[k][2])));
            const mx = Math.max.apply(null, d);
            if (mx < 12) return { r, c: 1 };
            const cs = []; d.forEach((v, k) => { if (v >= mx * 0.6) { const la = luminance(A.pixels[k]), lb = luminance(B.pixels[k]); cs.push((Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)); } });
            cs.sort((x, y) => x - y);
            return { r, c: cs[Math.floor(cs.length * 0.25)] };
        };
        const count = await page.evaluate(SEL => [...document.querySelectorAll(SEL)].filter(x => x.offsetParent).length, SEL);
        rep.buttons = count;
        const sig = {};
        for (const [sname, on] of [['обычное', false], ['в закладках и с лайком', true]]) {
            if (!await fav(on)) { report.warnings.push(name + ': нет фильма для закладок — состояние «' + sname + '» не проверено'); continue; }
            for (let i = 0; i < count; i++) {
                for (const focused of [false, true]) {
                    await page.evaluate(([i, f, SEL]) => {
                        const bs = [...document.querySelectorAll(SEL)].filter(x => x.offsetParent), el = bs[f ? i : (i === 0 ? bs.length - 1 : 0)];
                        Lampa.Controller.toggle('full_start'); Lampa.Controller.collectionFocus(el, document.querySelector('.activity--active .full-start-new'));
                    }, [i, focused, SEL]);
                    await page.waitForTimeout(450);
                    const ic = await part(i, 'icon'), tx = await part(i, 'text');
                    const m = ic.r, key = sname + ' / ' + (m.cls || m.text) + ' / ' + (focused ? 'в фокусе' : 'без фокуса');
                    // значок главной кнопки — цветной логотип источника (Skaz «Z»): у него свои цвета на белом, не проверяем
                    const brand = /bs-watch|button--priority/.test(m.cls);
                    rep.states[key] = { icon: ic.c === null ? null : +ic.c.toFixed(2), text: tx.c === null ? null : +tx.c.toFixed(2) };
                    if (!brand && ic.c !== null && ic.c < 4.5) fail(name + ' [' + key + ']: значок плохо виден, контраст ' + ic.c.toFixed(2) + ':1');
                    if (tx.c !== null && tx.c < 4.5) fail(name + ' [' + key + ']: подпись плохо видна, контраст ' + tx.c.toFixed(2) + ':1');
                    // отметка «включено»: вид кнопки в закладках / с лайком отличается от выключенной
                    if (focused) {
                        const k2 = (m.cls || m.text);
                        const html = await page.evaluate(([i, SEL]) => { const el = [...document.querySelectorAll(SEL)].filter(x => x.offsetParent)[i]; const cs = getComputedStyle(el);
                            return el.innerHTML + '|' + cs.borderColor + '|' + [...el.querySelectorAll('svg *')].map(s => getComputedStyle(s).fill + getComputedStyle(s).stroke).join(',') + '|' + getComputedStyle(el, '::before').content + getComputedStyle(el, '::after').backgroundColor + getComputedStyle(el, '::after').width; }, [i, SEL]);
                        (sig[k2] = sig[k2] || {})[on] = html;
                    }
                    if (KEEP && focused) {
                        const f = path.join(KEEP, 'btn-' + (on ? 'on' : 'off') + '-' + String(i).padStart(2, '0') + '-' + width + '.png');
                        const row = await page.evaluate(() => { const r = document.querySelector('.activity--active .full-start-new__buttons').getBoundingClientRect(); return { y: Math.max(0, r.top - 24), h: Math.min(innerHeight - Math.max(0, r.top - 24), r.height + 56) }; });
                        await page.screenshot({ path: f, clip: { x: 0, y: row.y, width, height: row.h } }); rep.shots.push(f);
                    }
                }
            }
        }
        // кнопки «Избранное» и «Нравится» (переключатели): включённое должно выглядеть иначе
        ['button--book', 'bs-sf-like'].forEach(k => {
            const s = Object.keys(sig).find(x => x.indexOf(k) >= 0);
            if (!s) return report.warnings.push(name + ': кнопки ' + k + ' нет — отметка «включено» не проверена');
            if (sig[s][true] !== undefined && sig[s][false] !== undefined && sig[s][true] === sig[s][false]) fail(name + ': ' + k + ' — включённое состояние ничем не отличается от выключенного');
        });
        await fav(false);
    } finally { await page.context().close(); }
}

async function classicMenuFocus(width) {
    const page = await newPage(width, width * 9 / 16);
    try {
        await page.addInitScript(() => localStorage.setItem('bs_home_style', 'lampa'));
        await page.goto(base + 'index.html', { waitUntil: 'domcontentloaded' });
        await page.waitForSelector('.activity--active .card', { timeout: 90000 });
        await page.evaluate(() => Lampa.Activity.push({url:'', component:'full', id:27205, method:'movie',
            card:{id:27205, title:'Начало', source:'tmdb'}, source:'tmdb'}));
        const more = page.locator('.activity--active .button--options');
        await more.waitFor();
        await page.waitForTimeout(1500);
        await more.evaluate(e => { Lampa.Controller.toggle('full_start'); Lampa.Controller.collectionFocus(e, e.parentNode); });
        await page.keyboard.press('Enter');
        const focused = page.locator('.selectbox-item.focus');
        let prev = '';
        const steps = report['classicMenu_' + width] = [];
        for (const key of ['open', 'ArrowDown']) {
            if (key !== 'open') {
                await page.keyboard.press(key);
                await page.waitForFunction(prev => document.querySelector('.selectbox-item.focus')?.textContent.trim() !== prev, prev);
            }
            await focused.waitFor();
            const state = await focused.evaluate(e => {
                const s = getComputedStyle(e), panel = getComputedStyle(e.closest('.selectbox__content'));
                const luminance = rgb => rgb.match(/\d+/g).slice(0, 3).map(n => {
                    const v = n / 255;
                    return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
                }).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
                const ratio = bg => {
                    const a = luminance(s.outlineColor), b = luminance(bg);
                    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
                };
                return { text: e.textContent.trim(), width: parseFloat(s.outlineWidth), offset: parseFloat(s.outlineOffset),
                    style: s.outlineStyle, contrast: Math.min(ratio(panel.backgroundColor), ratio(s.backgroundColor)) };
            });
            steps.push(state);
            if (state.text === prev || state.width < 4 || state.offset > -state.width || state.style !== 'solid' || state.contrast < 3)
                fail('Классическое меню ' + width + ', ' + key + ': ' + JSON.stringify(state));
            prev = state.text;
            if (SHOTS) await page.screenshot({path:path.join(SHOTS, 'classic-menu-' + key + '-' + width + '.png')});
            await page.waitForTimeout(250);
        }
        await page.keyboard.press('Escape');
        await focused.waitFor({state:'hidden'});
        await page.locator('.activity--active .button--options.focus').waitFor();
    } finally { await page.context().close(); }
}
if (process.argv.includes('--classic-menu-only')) {
    for (const w of [1920,1280]) { try { await classicMenuFocus(w); } catch(e) { fail(String(e)); } }
    await browser.close(); server.close(); report.ok = !report.problems.length; console.log(JSON.stringify(report)); process.exit(report.ok ? 0 : 1);
}

// Меню выбора Lampa (Lampa.Select) в «Стриме» — в новом виде; в «Настройках» — вид Lampa (владелец 2026-12-02: старое оформление
// допустимо только в настройках). Открываем «⋯» на карточке: тёмная скруглённая панель, строка в фокусе — белая плашка и чёрный
// текст (контраст >= 4.5), пульт: вниз двигает фокус, ОК выбирает (и чекбокс переключается), Назад закрывает и возвращает
// фокус на «⋯». Затем меню поверх «Настроек» — прежний вид ядра (#262829, углы прямые).
async function streamMenu(width) {
    const height = width === 1920 ? 1080 : 720, name = 'меню выбора «Стрима» ' + width + '×' + height;
    const page = await (await browser.newContext({ viewport: { width, height }, locale: 'ru-RU' })).newPage();
    page.on('pageerror', e => { const s = String(e.stack || e.message); if (OURS.test(s)) report.ourErrors.push(s.split('\n').slice(0, 3).join(' | ')); });
    const KEEP = process.argv.indexOf('--btn-shots') > 0 ? process.argv[process.argv.indexOf('--btn-shots') + 1] : '';
    const rep = report['streamMenu_' + width] = {};
    const shot = async n => { if (KEEP) await page.screenshot({ path: path.join(KEEP, 'menu-' + n + '-' + width + '.png') }); };
    const key = async (k, ms) => { await page.keyboard.press(k); await page.waitForTimeout(ms || 600); };
    const look = () => page.evaluate(() => {
        const c = document.querySelector('.selectbox__content'), f = document.querySelector('.selectbox .selectbox-item.focus'), cs = c && getComputedStyle(c), fs = f && getComputedStyle(f);
        const t = f && f.querySelector('.selectbox-item__title'), fill = f && getComputedStyle(f, '::before');
        return { open: document.body.classList.contains('selectbox--open'), bg: cs ? cs.backgroundColor : '', radius: cs ? cs.borderTopLeftRadius : '', radiusB: cs ? cs.borderTopRightRadius : '',
            fbg: fill && fill.content !== 'none' && +fill.opacity > .99 ? fill.backgroundColor : fs ? fs.backgroundColor : '', fcolor: fs ? fs.color : '', ftitle: f && t ? t.textContent.trim() : '', fsize: t ? parseFloat(getComputedStyle(t).fontSize) : 0,
            items: document.querySelectorAll('.selectbox .selectbox-item').length, foc: (document.querySelector('.selector.focus') || {}).className || '', ctrl: (Lampa.Controller.enabled() || {}).name };
    });
    const lum = c => { const m = String(c).match(/[\d.]+/g).map(Number); return luminance([m[0], m[1], m[2]]); };
    const rgbOk = (c, want) => { const m = String(c).match(/[\d.]+/g); return !!m && want.every((v, i) => Math.abs(+m[i] - v) <= 2); };
    try {
        await page.addInitScript(() => { try { localStorage.setItem('bs_gh_update', 'false'); localStorage.setItem('bs_look_asked', '1'); if (!sessionStorage.getItem('bs_menu_init')) { sessionStorage.setItem('bs_menu_init', '1'); localStorage.removeItem('bs_upd'); localStorage.setItem('bs_beta', 'true'); localStorage.setItem('bs_home_style', 'stream'); } } catch (e) {} });
        await page.goto(base + 'index.html');
        const up = await page.waitForFunction(() => document.querySelectorAll('.activity--active .card').length > 3, null, { timeout: 90000 }).then(() => true, () => false);
        if (!up) return report.warnings.push(name + ': карточки главной не появились за 90 с — не проверено');
        await page.waitForTimeout(4000);
        await page.evaluate(() => { const el = document.querySelector('.activity--active .bs-sh__btn:not(.bs-sh__btn--main)'); if (el) Lampa.Controller.collectionFocus(el, el.parentNode); });
        await page.keyboard.press('Enter');
        const open = await page.waitForFunction(() => document.querySelector('.activity--active .bs-sf .full-start-new__buttons .button--options'), null, { timeout: 30000 }).then(() => true, () => false);
        if (!open) return report.warnings.push(name + ': на карточке нет «⋯» — меню не проверено');
        await page.waitForTimeout(4000);
        // 1) «⋯» → меню ядра в новом виде
        await page.evaluate(() => { const el = document.querySelector('.activity--active .button--options'); Lampa.Controller.toggle('full_start'); Lampa.Controller.collectionFocus(el, document.querySelector('.activity--active .full-start-new')); });
        await page.waitForTimeout(400);
        await key('Enter', 900);
        let o = await look(); rep.options = o;
        if (!o.open || !o.items) return fail(name + ': «⋯» не открыло меню');
        await shot('options');
        const isNew = x => x.radius !== '0px' && !rgbOk(x.bg, [38, 40, 41]);
        if (!isNew(o)) fail(name + ': меню «⋯» в старом виде Lampa (фон ' + o.bg + ', угол ' + o.radius + ')');
        if (!rgbOk(o.fbg, [243, 245, 250]) || !rgbOk(o.fcolor, [11, 19, 38])) fail(name + ': строка меню в фокусе — не светлая плашка с тёмным текстом (' + o.fbg + ' / ' + o.fcolor + ')');
        if (o.fsize < 16 * width / 1280) fail(name + ': строки меню мелкие для 3 м (' + o.fsize + ' px)');
        const first = o.ftitle;
        await key('ArrowDown', 500);
        o = await look();
        if (o.items > 1 && o.ftitle === first) fail(name + ': вниз по меню — фокус не сдвинулся');
        await key('Escape', 900);
        o = await look(); rep.afterBack = o;
        if (o.open) fail(name + ': Назад не закрыл меню «⋯»');
        else if (!/button--options/.test(o.foc)) fail(name + ': после Назад фокус не вернулся на «⋯» (' + o.foc.slice(0, 50) + ')');
        // 2) меню с разделом, отметкой выбранного, подписью и чекбоксом: ОК выбирает, чекбокс переключается
        await page.evaluate(() => {
            window.__qaSel = { picked: '', checked: null };
            Lampa.Select.show({ title: 'QA меню', items: [{ title: 'Раздел', separator: true }, { title: 'Первая', selected: true }, { title: 'Вторая', subtitle: 'подпись' },
                { title: 'Флажок', checkbox: true, checked: true, onCheck: function (e) { window.__qaSel.checked = e.checked; } }],
                onSelect: function (e) { window.__qaSel.picked = e.title; }, onBack: function () { Lampa.Controller.toggle('full_start'); } });
        });
        await page.waitForTimeout(800);
        await shot('synthetic');
        const mk = await page.evaluate(() => { const s = document.querySelector('.selectbox-item.selected'), after = s && getComputedStyle(s, '::after'), ck = document.querySelector('.selectbox-item--checked .selectbox-item__checkbox'), sep = document.querySelector('.selectbox .settings-param-title > span');
            return { markColor: after ? after.borderRightColor : '', markW: after ? after.width : '', ck: ck ? getComputedStyle(ck).borderColor : '', sep: sep ? getComputedStyle(sep).textTransform : '' }; });
        rep.marks = mk;
        if (!mk.markColor) fail(name + ': у выбранной строки нет галочки');
        await key('ArrowDown', 400); await key('ArrowDown', 400);
        o = await look();
        if (o.ftitle !== 'Флажок') report.warnings.push(name + ': фокус не на «Флажок» (' + o.ftitle + ')');
        await key('Enter', 500);
        let q = await page.evaluate(() => window.__qaSel);
        if (q.checked !== false) fail(name + ': ОК на чекбоксе не переключил его (' + JSON.stringify(q) + ')');
        await key('ArrowUp', 400);
        await key('Enter', 700);
        q = await page.evaluate(() => window.__qaSel); o = await look();
        if (q.picked !== 'Вторая') fail(name + ': ОК на строке меню не выбрал её (' + JSON.stringify(q) + ')');
        if (o.open) fail(name + ': после выбора меню не закрылось');
        // 3) меню поверх «Настроек» — вид Lampa
        await page.evaluate(() => { Lampa.Controller.toggle('settings'); });
        await page.waitForTimeout(1500);
        const inSet = await page.evaluate(() => document.body.classList.contains('settings--open'));
        if (!inSet) return report.warnings.push(name + ': «Настройки» не открылись — старый вид в них не проверен');
        await key('Enter', 1200);   // первый раздел «Настроек» — как в жизни, выбор открывается из раздела (пульт settings_component)
        const inComp = await page.evaluate(() => (Lampa.Controller.enabled() || {}).name === 'settings_component' && document.body.classList.contains('settings--open'));
        if (!inComp) return report.warnings.push(name + ': раздел «Настроек» не открылся пультом — старый вид в нём не проверен');
        await page.evaluate(() => Lampa.Select.show({ title: 'QA настройки', items: [{ title: 'Один', selected: true }, { title: 'Два' }], onSelect: function () {}, onBack: function () { Lampa.Controller.toggle('settings_component'); } }));
        await page.waitForTimeout(800);
        o = await look(); rep.settings = o;
        await shot('settings');
        if (!o.open) fail(name + ': меню в «Настройках» не открылось');
        else if (isNew(o)) fail(name + ': меню в «Настройках» в новом виде «Стрима» (фон ' + o.bg + ', угол ' + o.radius + ') — там должен остаться вид Lampa');
    } finally { await page.context().close(); }
}

// --topnav-only — меню сверху «Стрима» (задача 19): видно, шрифт, «таблетка», вверх / вниз / «Назад», прячется на рядах,
// каждый пункт открывает свой экран и фокус остаётся в меню, полосы слева нет, поле слева ~5 %
async function streamTopnav(width) {
    const height = width === 1920 ? 1080 : 720, name = '«Стрим» меню сверху ' + width + '×' + height;
    const bctx = await browser.newContext({ viewport: { width, height }, locale: 'ru-RU' });
    const page = await bctx.newPage();
    page.on('pageerror', e => { const s = String(e.stack || e.message); if (OURS.test(s)) report.ourErrors.push(s.split('\n').slice(0, 3).join(' | ')); });
    const R = report['streamTopnav_' + width] = {};
    const shot = async n => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'topnav-' + n + '-' + width + '.png') }); };
    const st = () => page.evaluate(() => {
        const bar = document.getElementById('bs-tn'), f = bar && bar.querySelector('.bs-tn__i.focus'), on = bar && bar.querySelector('.bs-tn__i--on');
        const a = Lampa.Activity.active() || {}, cs = bar ? getComputedStyle(bar) : null, b = document.body.classList;
        return { ctrl: (Lampa.Controller.enabled() || {}).name, comp: a.component, url: a.url || '', source: a.source || '', genres: a.genres || '', depth: Lampa.Activity.all().length,
            focus: f ? f.getAttribute('data-top') : '', on: on ? on.getAttribute('data-top') : '', shown: !!cs && cs.display !== 'none' && b.contains('bs-tn-on'),
            hide: b.contains('bs-tn-hide'), opacity: cs ? +cs.opacity : 0, menuOpen: b.contains('menu--open') };
    });
    const key = async (k, ms) => { await page.keyboard.press(k); await page.waitForTimeout(ms || 600); return st(); };
    const ORDER = ['apps', 'search', 'home', 'movie', 'tv', 'kids', 'turk', 'mine', 'set'];
    // пультом по меню до пункта k (фокус уже в меню)
    const walk = async k => {
        let o = await st();
        for (let i = 0; i < 10 && o.focus !== k; i++) o = await key(ORDER.indexOf(o.focus) < ORDER.indexOf(k) ? 'ArrowRight' : 'ArrowLeft', 250);
        return o;
    };
    try {
        await page.addInitScript(() => { try { localStorage.setItem('bs_gh_update', 'false'); localStorage.setItem('bs_look_asked', '1'); if (!sessionStorage.getItem('bs_tn_init')) { sessionStorage.setItem('bs_tn_init', '1'); localStorage.removeItem('bs_upd'); localStorage.setItem('bs_beta', 'true'); localStorage.setItem('bs_home_style', 'stream'); localStorage.removeItem('bs_stream_topnav'); } } catch (e) {} });
        await page.addInitScript(css => { document.addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = css; document.head.appendChild(e); }); }, PLUGIN_SCALE);
        await page.goto(base + 'index.html');
        const up = await page.waitForFunction(() => document.querySelectorAll('.activity--active .card').length > 3, null, { timeout: 90000 }).then(() => true, () => false);
        if (!up) return report.warnings.push(name + ': карточки главной не появились за 90 с — не проверено');
        await page.waitForTimeout(4000);
        // вид: строка видна, шрифт, S у поля ~5 %, полосы слева нет, контент от поля
        const g = R.geo = await page.evaluate(() => {
            const bar = document.getElementById('bs-tn'), it = bar && bar.querySelector('.bs-tn__i--home'), s = bar && bar.querySelector('.bs-tn__i--apps');
            const rail = [...document.querySelectorAll('.menu .menu__item')].filter(e => { const r = e.getBoundingClientRect(); return e.offsetParent && r.width > 0 && getComputedStyle(e).visibility === 'visible' && r.right > 0 && r.left < innerWidth; }).length;
            const card = document.querySelector('.activity--active .card'), sr = s && s.getBoundingClientRect();
            return { font: it ? parseFloat(getComputedStyle(it).fontSize) : 0, s: sr ? [Math.round(sr.left), Math.round(sr.top)] : null, rail,
                top: document.body.classList.contains('bs-stream-top'), head: (() => { const h = document.querySelector('.head'); return !!h && getComputedStyle(h).display !== 'none'; })(),
                card: card ? Math.round(card.getBoundingClientRect().left) : -1 };
        });
        let o = await st();
        R.start = o;
        await shot('home');
        if (!g.top || !o.shown || o.opacity < 0.99) return fail(name + ': меню сверху не видно на главной (' + JSON.stringify(o) + ')');
        if (o.on !== 'home') fail(name + ': на главной не выбрано «Для вас» (' + o.on + ')');
        if (g.font < (width === 1920 ? 30 : 19)) fail(name + ': шрифт меню ' + g.font + ' px (нужно ≥ ' + (width === 1920 ? 30 : 19) + ')');
        if (!g.s || Math.abs(g.s[0] - width * 0.05) > width * 0.012) fail(name + ': S не у поля 5 % (' + JSON.stringify(g.s) + ')');
        if (g.rail) fail(name + ': видны пункты полосы слева (' + g.rail + ')');
        if (g.head) fail(name + ': шапка Lampa видна');
        if (g.card >= 0 && g.card < width * 0.04) fail(name + ': карточки начинаются у самого края (' + g.card + ' px)');
        // вверх с афиши — в меню, на «Для вас», белая «таблетка»
        const live0 = o.ctrl;
        // (владелец 2026-12-04: на «Для вас» снова вкладки сервисов — вверх с афиши сначала на них)
        o = await key('ArrowUp', 800);
        if (o.ctrl !== 'bs_stream_tabs') fail(name + ': вверх с афиши — не на вкладки сервисов «Всё · Netflix…» (' + o.ctrl + ')');
        o = await key('ArrowUp', 800);
        if (o.ctrl !== 'bs_stream_top' || o.focus !== 'home') { fail(name + ': вверх с афиши — не в меню на «Для вас» (' + o.ctrl + ', ' + o.focus + ')'); }
        const pill = R.pill = await page.evaluate(() => {
            const f = document.querySelector('#bs-tn .bs-tn__i.focus');
            if (!f) return null;
            const b = getComputedStyle(f, '::before'), m = new DOMMatrix(getComputedStyle(f).transform);
            return { bg: b.backgroundColor, op: +b.opacity, scale: +m.a.toFixed(2), color: getComputedStyle(f).color,
                top: f.getBoundingClientRect().top, edge: parseFloat(b.borderTopWidth) * m.a };
        });
        await shot('menu');
        if (!pill || pill.op < 0.99 || pill.scale < 1.05 || !/243, 245, 250/.test(pill.bg)) fail(name + ': пункт в фокусе — не белая «таблетка» (' + JSON.stringify(pill) + ')');
        if (pill && (pill.top < height * .05 || pill.edge < 4)) fail(name + ': кромка фокуса у края экрана или тоньше 4 px (' + JSON.stringify(pill) + ')');
        o = await key('ArrowRight', 400);
        if (o.focus !== 'movie') fail(name + ': вправо в меню — не «Фильмы» (' + o.focus + ')');
        o = await key('ArrowLeft', 400);
        // вниз — обратно на экран; ниже — ряды, меню уезжает
        o = await key('ArrowDown', 800);
        if (o.ctrl === 'bs_stream_tabs') o = await key('ArrowDown', 800);   // вниз из меню — вкладки, ещё вниз — афиша
        if (o.ctrl === 'bs_stream_top' || o.ctrl !== live0) fail(name + ': вниз из меню — не на афишу (' + o.ctrl + ', было ' + live0 + ')');
        o = await key('ArrowDown', 1000);
        R.rows = o;
        await shot('rows');
        if (!o.hide || o.opacity > 0.01) fail(name + ': на рядах меню не уехало (' + JSON.stringify(o) + ')');
        // «Влево» с края ряда — не в спрятанную полосу
        for (let i = 0; i < 6; i++) o = await key('ArrowLeft', 250);
        if (o.ctrl === 'menu' || o.menuOpen) fail(name + ': «влево» с края ряда открыло полосу (' + o.ctrl + ')');
        // «Назад» с рядов — наверх, затем в меню
        for (let i = 0; i < 3 && o.ctrl !== 'bs_stream_top'; i++) o = await key('Escape', 900);
        if (o.ctrl !== 'bs_stream_top' || o.hide) fail(name + ': «Назад» с рядов не привёл в меню (' + o.ctrl + ', hide ' + o.hide + ')');
        // каждый пункт: свой экран, выбран, фокус остаётся в меню; разделы заменяют друг друга
        const want = { movie: a => a.comp === 'category' && a.url === 'movie' && !a.genres, tv: a => a.comp === 'category' && a.url === 'tv',
            kids: a => a.comp === 'category' && String(a.genres) === '16', turk: a => a.comp === 'bs_turk', mine: a => a.comp === 'main' && a.source === 'bs_stream_mine' };
        R.items = {};
        for (const k of ['movie', 'tv', 'kids', 'turk', 'mine']) {
            o = await walk(k);
            if (o.focus !== k) { fail(name + ': в меню не дойти до «' + k + '» (' + o.focus + ')'); continue; }
            o = await key('Enter', 3500);
            R.items[k] = o;
            if (!want[k](o)) fail(name + ': «' + k + '» открыл не тот экран (' + JSON.stringify(o) + ')');
            if (o.on !== k || !o.shown) fail(name + ': на экране «' + k + '» меню не видно или выбран не он (' + o.on + ')');
            if (o.ctrl !== 'bs_stream_top') fail(name + ': после ОК на «' + k + '» фокус ушёл из меню (' + o.ctrl + ')');
            if (o.depth > 2) fail(name + ': разделы копятся в истории (' + o.depth + ' экранов после «' + k + '»)');
            if (k === 'movie') {
                await shot('movie');
                // вниз — на экран, вверх с верхнего ряда — снова в меню; «Назад» с экрана — в меню
                let d = await key('ArrowDown', 800);
                if (d.ctrl === 'bs_stream_top') fail(name + ': «Фильмы»: вниз из меню не на экран');
                d = await key('ArrowUp', 800);
                // у верхнего ряда со страницами «вверх» сначала на «Ещё» в его заголовке (владелец 2026-12-12), второй — в меню
                if (d.ctrl === 'items_line' && await page.evaluate(() => !!document.querySelector('.activity--active .items-line__more.focus'))) d = await key('ArrowUp', 800);
                if (d.ctrl !== 'bs_stream_top' || d.focus !== 'movie') fail(name + ': «Фильмы»: вверх с верхнего ряда — не в меню на «Фильмы» (' + d.ctrl + ', ' + d.focus + ')');
                await key('ArrowDown', 600);
                d = await key('Escape', 800);
                if (d.ctrl !== 'bs_stream_top' || d.comp !== 'category') fail(name + ': «Фильмы»: «Назад» с экрана — не в меню (' + d.ctrl + ', ' + d.comp + ')');
            }
            if (k === 'turk') {
                // фон «Турецких» чёрный — и поле слева (невидимое меню Lampa) тоже, без полоски у края
                const tk = R.turkEdge = await page.evaluate(() => { const t = document.querySelector('.activity--active .bs-tk'); return { body: getComputedStyle(document.body).backgroundColor, bg: t ? getComputedStyle(t).backgroundColor : '', left: t ? Math.round(t.getBoundingClientRect().left) : -1 }; });
                if (tk.left > 0 && tk.bg && tk.body !== tk.bg) fail(name + ': «Турецкие»: полоска у левого края (фон экрана ' + tk.bg + ' с ' + tk.left + ' px, слева ' + tk.body + ')');
            }
            if (k === 'mine') {
                // новый человек: «Моё» пустое — надпись по центру под меню, в безопасной зоне, на чистом фоне, пояснение ≥ 28 px
                await shot('mine-empty');
                const me = R.mineEmpty = await page.evaluate(() => {
                    const A = '.activity--active ', box = s => { const e = document.querySelector(A + s); if (!e || !e.offsetParent) return null; const r = e.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), w: Math.round(r.width), font: parseFloat(getComputedStyle(e).fontSize) }; };
                    const bar = [...document.querySelectorAll('#bs-tn .bs-tn__i')].reduce((m, e) => Math.max(m, e.getBoundingClientRect().bottom), 0);
                    const em = document.querySelector(A + '.empty');
                    return { bar: Math.round(bar), empty: box('.empty'), img: box('.empty__img'), title: box('.empty__title'), descr: box('.empty__descr'), btn: box('.empty__footer'),
                        bg: em ? getComputedStyle(em).backgroundColor : '', hero: !!document.querySelector(A + '.bs-sh__panel') && !!document.querySelector(A + '.bs-sh__panel').offsetParent,
                        text: (document.querySelector(A + '.empty__descr') || {}).textContent || '' };
                });
                const H = height, W = width, safeB = H * 0.95, parts = [me.img, me.title, me.descr, me.btn];
                if (!me.empty || !me.title || !me.descr) fail(name + ': пустое «Моё»: нет надписи (' + JSON.stringify(me) + ')');
                else {
                    if (parts.some(b => b && (b.t < me.bar || b.b > safeB || b.l < W * 0.05 || b.r > W * 0.95))) fail(name + ': пустое «Моё»: надпись не под меню или вне безопасной зоны (' + JSON.stringify(me) + ')');
                    const mid = (me.title.t + me.descr.b) / 2;
                    if (Math.abs(mid - (me.bar + H) / 2) > H * 0.12) fail(name + ': пустое «Моё»: надпись не по центру места под меню (' + Math.round(mid) + ')');
                    if (me.descr.font < (W === 1920 ? 28 : 19) || !/начали смотреть/.test(me.text)) fail(name + ': пустое «Моё»: пояснение мелкое или не то (' + me.descr.font + ' px, «' + me.text + '»)');
                    if (!/^rgb\(11, 19, 38\)/.test(me.bg) || me.empty.l > W * 0.03 || me.empty.r < W - 2 || me.empty.t > 0 || me.empty.b < H || me.hero) fail(name + ': пустое «Моё»: фон не чистый (' + me.bg + ', ' + JSON.stringify(me.empty) + ', афиша ' + me.hero + ')');
                    if (me.img && me.img.w < 50) fail(name + ': пустое «Моё»: картинка нулевой ширины');
                }
                const dn = await key('ArrowDown', 700);
                if (dn.hide || !dn.shown) fail(name + ': пустое «Моё»: на «Выбрать фильм» меню уехало');
                await (await import('./mine-empty.mjs')).checkMineAction(page, shot);
                await key('ArrowUp', 700);
            }
        }
        // «Для вас» — снова главная
        o = await walk('home');
        o = await key('Enter', 3000);
        R.home = o;
        if (o.comp !== 'main' || o.source === 'bs_stream_mine' || o.on !== 'home') fail(name + ': «Для вас» не вернул на главную (' + JSON.stringify(o) + ')');
        if (o.depth !== 1) fail(name + ': после «Для вас» в истории ' + o.depth + ' экранов (нужно 1)');
        // S — всё меню Lampa; «Назад» — снова в меню сверху
        o = await walk('apps');
        o = await key('Enter', 900);
        if (o.ctrl !== 'menu' || !o.menuOpen) fail(name + ': S не открыл всё меню Lampa (' + o.ctrl + ')');
        o = await key('Escape', 900);
        if (o.ctrl !== 'bs_stream_top' || o.focus !== 'apps') fail(name + ': «Назад» из всего меню — не на S (' + o.ctrl + ', ' + o.focus + ')');
        // «Моё» с историей: ряды «Мой список» и «История»
        await page.evaluate(() => {
            const m = { id: 157336, title: 'Интерстеллар', original_title: 'Interstellar', poster_path: '/gEU2QniE6E77NI6lCU6MxlNBvIx.jpg', release_date: '2014-11-05', vote_average: 8.4, source: 'tmdb' };
            const tv = { id: 94605, name: 'Аркейн', original_name: 'Arcane', poster_path: '/fqldf2t8ztc9aiwn3k6mlX3tvRT.jpg', first_air_date: '2021-11-06', vote_average: 8.7, source: 'tmdb' };
            ['book', 'history'].forEach(t => Lampa.Favorite.add(t, m)); Lampa.Favorite.add('history', tv);
        });
        o = await walk('mine');
        o = await key('Enter', 4000);
        const rows = R.mineRows = await page.evaluate(() => [...document.querySelectorAll('.activity--active .items-line__title')].map(e => e.textContent.trim()));
        await shot('mine-data');
        if (rows.join('|') !== 'Мой список|История' || o.on !== 'mine') fail(name + ': «Моё» с историей — не те ряды (' + rows.join('|') + ', ' + o.on + ')');
    } finally { await bctx.close(); }
}

// --turk-only — только «Турецкие сериалы» (оба вида, оба размера)
if (process.argv.includes('--turk-only')) {
    for (const sty of ['', 'stream']) for (const w of [1280, 1920]) { try { await turkCheck(sty, w); } catch (e) { fail('«Турецкие сериалы» ' + (sty || 'lampa') + ' ' + w + ': проверка упала: ' + e.message); } }
    if (report.ourErrors.length) fail('ошибки из наших файлов: ' + report.ourErrors.length);
    await browser.close(); server.close();
    report.ok = !report.problems.length;
    const out = JSON.stringify(report, null, 1);
    console.log(out);
    if (REPORT) fs.writeFileSync(REPORT, out);
    process.exit(report.ok ? 0 : 1);
}

// --tab-swap-only — плавная смена вкладок сервисов «Стрима» (задача 21, владелец 2026-12-04). Сеть сервисов подменена
// (ответ TMDB discover — через TS_API_MS, картинки — через TS_IMG_MS), процессор ×6, 1920 и 1280. Меряем по кадрам
// (requestAnimationFrame): время от ОК до новой афиши целиком на экране; нет ли кадров, где афиши почти не видно; не
// остаётся ли прежнее содержимое (название, карточки) под уже новой вкладкой; сколько длится обработка нажатия (Event
// Timing); не больше одного снимка-слоя в DOM; куча и число узлов не растут после 20 переключений туда-обратно (сборка
// мусора через CDP); «вниз» проходит все ряды вкладки, «вверх» возвращает на афишу. --lite — «Плавный режим» (слабый ТВ).
const TS_API_MS = 300, TS_IMG_MS = 200;
const TS_SVC = { netflix: /swb(213|p8)x/, amazon: /swb(1024|p9)x/ };
function tsFake(url) {
    const u = new URL(url), p = u.searchParams, tv = /discover\/tv/.test(u.pathname), code = tv ? (p.get('with_networks') || '0').split('|')[0] : 'p' + p.get('with_watch_providers');
    const seed = [...u.search.replace(/api_key=[^&]*/, '')].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % 9000, results = [];
    for (let i = 0; i < 20; i++) {
        const id = 500000 + seed * 20 + i, n = code + 'x' + seed + 'x' + i, o = { id, original_language: 'en', overview: 'Тестовое описание ' + code + ': герои, тайны и долгий путь домой. ' + 'Сезон за сезоном история становится сложнее. '.repeat(3),
            genre_ids: [18, 35], vote_average: 6 + (i % 30) / 10, vote_count: 400 + i, popularity: 300 - i, poster_path: '/swp' + n + '.jpg', backdrop_path: '/swb' + n + '.jpg' };
        if (tv) { o.name = 'Сериал ' + code + ' №' + (seed % 50) + '-' + i; o.original_name = 'Show ' + id; o.first_air_date = '2026-0' + (1 + i % 9) + '-15'; }
        else { o.title = 'Фильм ' + code + ' №' + (seed % 50) + '-' + i; o.original_title = 'Movie ' + id; o.release_date = '2026-0' + (1 + i % 9) + '-15'; }
        results.push(o);
    }
    return { page: 1, results, total_pages: 1, total_results: 20 };
}
async function streamTabSwap(width, lite) {
    const height = width === 1920 ? 1080 : 720, name = '«Стрим» смена вкладок ' + width + '×' + height + (lite ? ' (плавный режим)' : '');
    const bctx = await browser.newContext({ viewport: { width, height }, locale: 'ru-RU' });
    const page = await bctx.newPage();
    page.on('pageerror', e => { const s = String(e.stack || e.message); if (OURS.test(s)) report.ourErrors.push(s.split('\n').slice(0, 3).join(' | ')); });
    page.on('console', m => { if (m.type() === 'error' && OURS.test((m.location() || {}).url || '')) report.ourErrors.push(m.text().slice(0, 300)); });
    const R = report['streamTabSwap_' + width + (lite ? '_lite' : '')] = { swaps: [] };
    const cors = { 'Access-Control-Allow-Origin': '*' }, net = { api: [], img: [], imgAborted: 0 };
    const tag = 'tabswap-' + (process.env.TS_LABEL || 'x') + '-' + width + (lite ? '-lite' : '') + '-';
    try {
        await bctx.route(/\/discover\/(tv|movie)\?[^#]*(with_networks|with_watch_providers)=/, async route => {
            net.api.push(route.request().url());
            await new Promise(r => setTimeout(r, TS_API_MS));
            return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(tsFake(route.request().url())) }).catch(() => {});
        });
        const pngs = {};
        await bctx.route(/\/t\/p\/\w+\/+sw[pb][\wx]+\.jpg/, async route => {
            const u = route.request().url(), b = /swb/.test(u), k = (b ? 'b' : 'p') + ([...u].reduce((a, c) => a + c.charCodeAt(0), 0) % 6);
            if (b) net.img.push(u);
            if (!pngs[k]) pngs[k] = tkPng(b ? 1280 : 100, b ? 720 : 150, [[120, 40, 50], [40, 80, 120], [90, 110, 60], [130, 90, 40], [70, 50, 110], [40, 110, 100]][+k.slice(1)]);
            await new Promise(r => setTimeout(r, b ? net.imgMs || TS_IMG_MS : 60));
            return route.fulfill({ status: 200, contentType: 'image/png', headers: cors, body: pngs[k] }).catch(() => {});
        });
        page.on('requestfailed', r => { if (/swb/.test(r.url())) net.imgAborted++; });
        await page.addInitScript(lite => { try {
            localStorage.setItem('bs_gh_update', 'false'); localStorage.setItem('bs_look_asked', '1');
            if (!sessionStorage.getItem('bs_ts_init')) {
                sessionStorage.setItem('bs_ts_init', '1'); localStorage.removeItem('bs_upd'); localStorage.setItem('bs_beta', 'true'); localStorage.setItem('bs_home_style', 'stream');
                localStorage.setItem('bs_svc_mig1', '1'); localStorage.setItem('bs_svc_mine', JSON.stringify(['netflix', 'amazon'])); localStorage.removeItem('bs_svc_tab');
                if (lite) localStorage.setItem('bs_smooth', 'true');
            }
        } catch (e) {} }, !!lite);
        // по кадрам: что на экране (вкладка, снимок, афиша, текст)
        await page.addInitScript(() => {
            const ts = window.__ts = { f: [], on: false, ev: [], lt: [], maxGhost: 0, keys: [] };
            const kl = e => ts.keys.push({ n: e.type, k: e.key, at: Math.round(e.timeStamp), ctrl: (() => { try { return (Lampa.Controller.enabled() || {}).name; } catch (x) { return ''; } })() });
            window.addEventListener('keydown', kl, true); window.addEventListener('keyup', kl, true);
            // размеры строки вкладок (offsetLeft / offsetWidth / clientWidth у .bs-tabs*), прочитанные прямо в нажатии пульта, —
            // пересчёт раскладки всей главной в нажатии (замер 2.4.25: первая стрелка по вкладкам 128–221 мс при ×6)
            ts.lay = []; let inKey = '';
            // конец нажатия: следующая задача или ближайший кадр — что раньше (ядро ловит нажатие и после нас, на всплытии)
            const kOn = e => { inKey = e.key; const off = () => { inKey = ''; }; setTimeout(off, 0); requestAnimationFrame(off); };
            window.addEventListener('keydown', kOn, true); window.addEventListener('keyup', kOn, true);
            ['offsetLeft', 'offsetWidth', 'clientWidth'].forEach(p => {
                const own = Object.getOwnPropertyDescriptor(HTMLElement.prototype, p), proto = own ? HTMLElement.prototype : Element.prototype, pr = own || Object.getOwnPropertyDescriptor(Element.prototype, p);
                if (!pr || !pr.get) return;
                Object.defineProperty(proto, p, { configurable: true, enumerable: pr.enumerable, get() {
                    if (inKey && /(^| )bs-tab/.test(typeof this.className === 'string' ? this.className : '') && !(this.closest && this.closest('#bs-tab-ghost'))) ts.lay.push(inKey + ' ' + p + ' ' + this.className.split(' ')[0]);
                    return pr.get.call(this);
                } });
            });
            try { new PerformanceObserver(l => l.getEntries().forEach(e => { if (/^key/.test(e.name)) ts.ev.push({ n: e.name, ms: Math.round((e.processingEnd - e.processingStart) * 10) / 10, at: Math.round(e.startTime) }); })).observe({ type: 'event', durationThreshold: 16 }); } catch (e) { ts.noEv = true; }
            try { new PerformanceObserver(l => { if (ts.on) l.getEntries().forEach(e => ts.lt.push(Math.round(e.duration))); }).observe({ entryTypes: ['longtask'] }); } catch (e) {}
            const op = e => { const cs = getComputedStyle(e); return cs.display === 'none' || cs.visibility === 'hidden' ? 0 : parseFloat(cs.opacity); };
            const url = e => (/url\("?([^")]+)/.exec((e && e.style.backgroundImage) || '') || [])[1] || '';
            // видимость с учётом предков и верх элемента на экране — для проверки «два слоя текста сразу»
            const eff = e => { let o = 1; for (let n = e; n && n.nodeType === 1 && o > 0; n = n.parentNode) { const cs = getComputedStyle(n); if (cs.display === 'none' || cs.visibility === 'hidden') return 0; o *= parseFloat(cs.opacity); } return Math.round(o * 100) / 100; };
            const box = e => { if (!e || !(e.textContent || '').trim()) return null; const r = e.getBoundingClientRect(); return r.width ? { y: Math.round(r.top * 10) / 10, x: Math.round(r.left * 10) / 10, o: eff(e) } : null; };
            // переход кадра афиши в заготовке идёт у видеокарты и не ждёт страницу: когда он закончится (мс страницы) — из самой анимации
            const animEnd = e => { try { const a = e.getAnimations()[0]; if (!a) return null; const d = +a.effect.getTiming().duration || 0; return a.startTime === null ? null : Math.round(a.startTime + d); } catch (x) { return null; } };
            // шаги смены вкладки (TS_MARKS=1): когда что случилось, мс от нажатия
            ts.marks = []; let last = '';
            setInterval(() => { if (!ts.on || !window.BSStream || !BSStream._svc.preState) return; const P = BSStream._svc.preState, G = BSStream._svc.ghost, k = [G.go ? 'step' + G.go.step : 'nogo', G.el ? 'ghost' : '', G.live ? 'live' : '', P.key, P.done ? 'data' : '', P.img ? 'img' : '', P.ready ? 'ready' : '', document.querySelector('#bs-tab-ghost .bs-gh__new') ? 'art' : ''].join(' '); if (k !== last) { last = k; ts.marks.push(Math.round(performance.now()) + ' ' + k); } }, 4);
            const loop = () => {
                if (ts.on && window.Lampa && document.body) {
                    const a = document.querySelector('.activity--active'), gs = document.querySelectorAll('#bs-tab-ghost'), g = gs[0] || null;
                    let obj = null; try { obj = Lampa.Activity.active(); } catch (e) {}
                    if (gs.length > ts.maxGhost) ts.maxGhost = gs.length;
                    const top = a && (a.querySelector('.bs-sh__img.bs-top') || a.querySelector('.bs-sh__img.bs-on'));
                    const gOld = g ? [...g.querySelectorAll('.bs-sh__img:not(.bs-gh__new)')].filter(url) : [], gNew = g ? g.querySelector('.bs-gh__new') : null, gName = g ? g.querySelector('.bs-sh__name') : null;
                    ts.f.push({ t: Math.round(performance.now()), tab: obj && obj.component === 'main' ? (obj.source === 'bs_stream_svc' ? obj.bs_svc : 'all') : '?', ghosts: gs.length, gOp: g ? op(g) : 0,
                        gImg: gOld.length ? Math.max(...gOld.map(op)) : 0, gNew: gNew ? url(gNew) : '', gNewOp: gNew ? op(gNew) : 0, gNewEnd: gNew ? animEnd(gNew) : null,
                        gTitle: gName && op(gName) > 0.05 ? (gName.textContent || '').trim() : '', gCards: !!g && !!g.querySelector('.card__img[src], .card .card__title'),
                        two: a && (g ? (ts.tw = 6) : ts.tw-- > 0) ? { gn: g ? box(g.querySelector('.bs-sh__name')) : null, n: box(a.querySelector('.bs-sh__name')), gt: g ? box(g.querySelector('.bs-tab')) : null, t: box(a.querySelector('.bs-tab')) } : null,
                        hero: top ? url(top) : '', hOp: top && url(top) ? eff(top) : 0, hCov: a ? 1 - [...a.querySelectorAll('.bs-sh__ground .bs-sh__img')].filter(url).reduce((q, l) => q * (1 - eff(l)), 1) : 0, title: a ? ((a.querySelector('.bs-sh__name') || {}).textContent || '') : '', cards: a ? a.querySelectorAll('.bs-sh .card').length : 0 });
                }
                requestAnimationFrame(loop);
            };
            requestAnimationFrame(loop);
        });
        await page.goto(base + 'index.html');
        const up = await page.waitForFunction(() => document.querySelectorAll('.activity--active .card').length > 3 && !!document.querySelector('.activity--active .bs-tab'), null, { timeout: 90000 }).then(() => true, () => false);
        if (!up) return report.warnings.push(name + ': главная с вкладками не появилась за 90 с — не проверено');
        await page.waitForTimeout(4000);
        const cdp = await bctx.newCDPSession(page);
        await cdp.send('Performance.enable'); await cdp.send('HeapProfiler.enable');
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 }); await page.evaluate(() => { (__ts.x6 = __ts.x6 || []).push([performance.now(), 1e12]); });
        const ctrl = () => page.evaluate(() => (Lampa.Controller.enabled() || {}).name);
        const focusTab = () => page.evaluate(() => { const f = document.querySelector('.activity--active .bs-tab.focus'); return f ? f.getAttribute('data-tab') : ''; });
        const heroRe = id => id === 'all' ? null : TS_SVC[id];
        // ждём: вкладка id, её афиша целиком видна, снимка нет; ms — от t0 (performance.now() страницы)
        const settle = async (id, t0, limit, oldTitle) => {
            const ok = await page.waitForFunction(([id, re]) => {
                const f = __ts.f[__ts.f.length - 1]; if (!f || f.tab !== id) return false;
                const good = re ? new RegExp(re).test(f.hero) : (!!f.hero && !/swb/.test(f.hero));
                return good && f.hOp >= 0.99 && (!f.ghosts || f.gOp <= 0.01) && f.cards > 3;
            }, [id, heroRe(id) ? heroRe(id).source : ''], { timeout: limit || 15000, polling: 50 }).then(() => true, () => false);
            await page.waitForTimeout(250);
            const fr = await page.evaluate(t0 => __ts.f.filter(f => f.t >= t0), t0);
            const re = heroRe(id), mine = u => re ? re.test(u) : (!!u && !/swb/.test(u));
            // новая афиша целиком на экране: в заготовке (кадр новой вкладки проявился) или у новой главной без заготовки
            const inGhost = f => f.ghosts && f.gOp >= 0.99 && mine(f.gNew) && f.gNewOp >= 0.99, inHome = f => f.tab === id && mine(f.hero) && f.hOp >= 0.99 && (!f.ghosts || f.gOp <= 0.01);
            const hero = fr.find(f => inGhost(f) || inHome(f)), full = fr.find(f => inHome(f) && f.cards > 3);
            // пока ядро строит главную, страница кадров не считает, а переход в заготовке идёт (у видеокарты): конец перехода — время афиши на экране
            const comp = fr.find(f => f.ghosts && mine(f.gNew) && f.gNewEnd !== null && f.gNewEnd >= t0), rafMs = hero ? hero.t - t0 : null;
            const heroMs = comp && (rafMs === null || comp.gNewEnd - t0 < rafMs) ? comp.gNewEnd - t0 : rafMs;
            const first = fr.find(f => (f.ghosts && mine(f.gNew) && f.gNewOp > 0.05) || (f.tab === id && mine(f.hero) && f.hOp > 0.05 && (!f.ghosts || f.gOp < 0.95)));
            // «видно афишу»: в заготовке — прежний или новый кадр (их доля), под ней — афиша главной
            // у главной — все слои кадра вместе (новый проявляется поверх прежнего или поверх кадра, оставленного заготовкой)
            const cover = fr.map(f => f.ghosts ? f.gOp * Math.max(f.gImg, f.gNewOp) + (1 - f.gOp) * f.hCov : f.hCov);
            const upTo = full ? fr.indexOf(full) : fr.length - 1, covMin = fr.length ? Math.min(...cover.slice(0, upTo + 1)) : 0;
            let oldMs = 0, darkMs = 0, frozenMs = 0, maxGap = 0;
            for (let i = 1; i <= upTo; i++) {
                const d = fr[i].t - fr[i - 1].t, f = fr[i - 1];
                if (f.ghosts && f.gOp > 0.3 && (f.gCards || (!!oldTitle && f.gTitle === oldTitle))) oldMs += d;   // прежние название / карточки под новой вкладкой
                if (cover[i - 1] < 0.3) darkMs += d;
                if (f.ghosts && f.gOp > 0.95 && f.gImg > 0.9 && f.gNewOp < 0.5) frozenMs += d;                     // прежний кадр афиши в полную яркость
                maxGap = Math.max(maxGap, d);
            }
            // два слоя текста сразу: название афиши или строка вкладок видны и в заготовке, и на главной под ней со сдвигом > 1 px.
            // Прежняя главная (до перестройки) под заготовкой закрыта её сплошным фоном — считаем, только если заготовка просвечивает;
            // новая главная — строго: сдвига с заготовкой быть не должно, даже пока она закрыта.
            const off = (p, q) => p && q && p.o > 0.05 && q.o > 0.05 ? Math.max(Math.abs(p.y - q.y), Math.abs(p.x - q.x)) : 0;
            let twoMs = 0, twoMax = 0, twoWhat = '';
            for (let i = 1; i <= upTo; i++) {
                const f = fr[i - 1], w = f.two; if (!w || !f.ghosts) continue;
                if (f.tab !== id && !(f.gOp < 0.95)) continue;
                const dn = off(w.gn, w.n), dt = off(w.gt, w.t), d = Math.max(dn, dt);
                if (d > 1) { twoMs += fr[i].t - f.t; if (d > twoMax) { twoMax = d; twoWhat = dn >= dt ? 'название' : 'вкладки'; } }
            }
            // снятие заготовки: название и вкладки главной стоят там же, где были в заготовке (нет скачка)
            let jump = 0, jumpWhat = '';
            for (let i = 1; i < fr.length; i++) {
                const p = fr[i - 1], q = fr[i]; if (!(p.ghosts && p.two && !q.ghosts && q.two && q.tab === id)) continue;
                const jn = p.two.gn && q.two.n ? Math.abs(p.two.gn.y - q.two.n.y) : 0, jt = p.two.gt && q.two.t ? Math.abs(p.two.gt.y - q.two.t.y) : 0;
                if (Math.max(jn, jt) > jump) { jump = Math.max(jn, jt); jumpWhat = jn >= jt ? 'название' : 'вкладки'; }
            }
            if (process.env.TS_DUMP) console.error(id, JSON.stringify(fr.filter(f => f.two).map(f => [f.t - t0, f.tab, f.gOp, f.two])));
            const gText = (fr.find(f => f.ghosts && f.gTitle) || {}).gTitle || '';   // текста афиши в заготовке быть не должно
            return { ok, to: id, ghostText: gText, twoLayersMs: twoMs, twoLayersPx: Math.round(twoMax * 10) / 10, twoLayersWhat: twoWhat, dropJumpPx: Math.round(jump * 10) / 10, dropJumpWhat: jumpWhat, heroMs, heroRafMs: rafMs, firstMs: first ? first.t - t0 : null, doneMs: full ? full.t - t0 : null, coverMin: Math.round(covMin * 100) / 100, oldContentMs: oldMs, darkMs, oldHeroFullMs: frozenMs, maxFrameGapMs: maxGap, frames: upTo + 1 };
        };
        const swap = async (label, id, act, limit) => {
            const oldTitle = await page.evaluate(() => { __ts.f = []; __ts.lt = []; __ts.on = true; return ((document.querySelector('.activity--active .bs-sh__name') || {}).textContent || '').trim(); });
            const t0 = await act();
            const r = await settle(id, Math.floor(t0), limit, oldTitle);
            r.step = label; r.longTasks = await page.evaluate(() => __ts.lt.slice());
            if (process.env.TS_MARKS) r.marks = await page.evaluate(t0 => { const m = __ts.marks.map(x => { const i = x.indexOf(' '); return (+x.slice(0, i) - t0) + x.slice(i); }); __ts.marks = []; return m; }, Math.floor(t0));
            R.swaps.push(r);
            if (!r.ok) fail(name + ': ' + label + ' — новая афиша не встала целиком за ' + ((limit || 15000) / 1000) + ' с');
            return r;
        };
        const shot = async n => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, tag + n + '.png') }); } };
        // ОК программой на вкладке (то же действие, что ОК пультом на вкладке)
        const okTab = key => () => page.evaluate(key => { const t = document.querySelector('.activity--active .bs-tab[data-tab="' + key + '"]'); const t0 = performance.now(); $(t).trigger('hover:enter'); return t0; }, key);
        const keyOk = () => async () => { const t0 = await page.evaluate(() => performance.now()); await page.keyboard.press('Enter'); return t0; };
        const toTabs = async () => { for (let i = 0; i < 8 && await ctrl() !== 'bs_stream_tabs'; i++) { await page.keyboard.press(await ctrl() === 'bs_stream_top' ? 'ArrowDown' : 'ArrowUp'); await page.waitForTimeout(450); } return await ctrl() === 'bs_stream_tabs'; };
        const stepTo = async key => {
            for (let i = 0; i < 6 && await focusTab() !== key; i++) {
                const all = await page.evaluate(() => [...document.querySelectorAll('.activity--active .bs-tabs__row .bs-tab')].map(t => t.getAttribute('data-tab'))), f = await focusTab();
                await page.keyboard.press(all.indexOf(key) > all.indexOf(f) ? 'ArrowRight' : 'ArrowLeft'); await page.waitForTimeout(30);
            }
            return await focusTab() === key;
        };

        await shot('0-all');
        // 1) холодная: «Всё» → Netflix (ничего не загружено заранее)
        // кадр афиши новой вкладки из сети дольше, чем держится заготовка (TAB_GHOST_ART 1,5 с): после её снятия до прихода
        // кадра на экране не должно быть чёрного (замер 2.4.25 при 1280: «Prime Video → Всё» — 1,9 с чёрного)
        net.imgMs = 2600;
        await swap('холодная: Всё → Netflix (ОК), кадр из сети 2,6 с', 'netflix', okTab('tab:netflix'));
        net.imgMs = 0;
        await page.waitForTimeout(1200); await shot('1-netflix');
        // 2) фокус на Prime Video, 250 мс, ОК (загрузка заранее успевает начаться)
        if (!await toTabs()) fail(name + ': не попали на вкладки с афиши Netflix (' + await ctrl() + ')');
        await stepTo('tab:amazon'); await page.waitForTimeout(250);
        const pre = await swap('фокус 250 мс → ОК: Netflix → Prime Video', 'amazon', keyOk());
        await page.waitForTimeout(1200); await shot('2-prime');
        // 3) обратно на Netflix (ряды в памяти запуска): сразу ОК
        await toTabs(); await stepTo('tab:netflix');
        // TS_PROFILE=<файл> — профиль процессора этой смены (куда уходит время перестройки главной)
        if (process.env.TS_PROFILE) await browser.startTracing(page, { categories: ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'blink.user_timing'] });
        const warm = await swap('повторно: Prime Video → Netflix (ОК сразу)', 'netflix', keyOk());
        if (process.env.TS_PROFILE) {
            const tr = JSON.parse((await browser.stopTracing()).toString('utf8')).traceEvents || [], fc = {}; tr.forEach(e => { if (e.name === 'FunctionCall' || e.name === 'UpdateLayoutTree') fc[e.tid] = (fc[e.tid] || 0) + 1; });
            const mt = +Object.keys(fc).sort((x, y) => fc[y] - fc[x])[0], sum = {}, cnt = {}, big = [];
            tr.forEach(e => { if (e.tid !== mt || e.ph !== 'X' || !e.dur) return; sum[e.name] = (sum[e.name] || 0) + e.dur / 1000; cnt[e.name] = (cnt[e.name] || 0) + 1; if (e.dur > 40000 && /UpdateLayoutTree|Layout|Paint|ParseHTML|FunctionCall|TimerFire|FireAnimationFrame|EventDispatch|Layerize|PrePaint|Commit|RunTask|EvaluateScript|XHR|DecodedImage|Decode/.test(e.name)) big.push(Math.round(e.dur / 1000) + ' ' + e.name + ' ' + JSON.stringify(e.args && (e.args.elementCount || (e.args.beginData && e.args.beginData.dirtyObjects) || (e.args.data && (e.args.data.functionName || e.args.data.type || e.args.data.url || '')) || '')).slice(0, 90)); });
            R.profile = process.env.TS_PROFILE;
            fs.writeFileSync(process.env.TS_PROFILE, Object.keys(sum).sort((x, y) => sum[y] - sum[x]).slice(0, 30).map(k => Math.round(sum[k]) + ' ms  ' + cnt[k] + '×  ' + k).concat(['', 'BIG'], big).join(String.fromCharCode(10)));
            return;
        }
        await page.waitForTimeout(1000);
        // 4) 2.4.25 (владелец 2026-12-05): фокус простоял на Prime Video 1,5 с — экран не сменился (только загрузка заранее); ОК — смена
        await toTabs(); await stepTo('tab:amazon');
        await page.waitForTimeout(1500);
        const kept = await page.evaluate(() => { const a = document.querySelector('.activity--active'); return { on: !!a && !!a.querySelector('.bs-tab--on[data-tab="tab:netflix"]'), ghost: !!document.getElementById('bs-tab-ghost') }; });
        R.dwell = kept;
        if (!kept.on || kept.ghost) fail(name + ': фокус простоял на Prime Video 1,5 с — экран сменился без ОК');
        await swap('фокус 1,5 с → ОК: Netflix → Prime Video', 'amazon', keyOk());
        await page.waitForTimeout(1000);
        // 5) кадры смены (снимки через ~60 мс) — Prime Video → Netflix
        if (SHOTS) {
            await toTabs(); await stepTo('tab:netflix');
            const frames = [], onF = e => { frames.push(e); cdp.send('Page.screencastFrameAck', { sessionId: e.sessionId }).catch(() => {}); };
            cdp.on('Page.screencastFrame', onF);
            await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 70, everyNthFrame: 1 });
            await page.waitForTimeout(300);
            const tk = Date.now() / 1000; await page.keyboard.press('Enter');
            await page.waitForTimeout(2500);
            await cdp.send('Page.stopScreencast'); cdp.off('Page.screencastFrame', onF);
            const pick = []; let last = -99;
            for (const f of frames) { const ms = Math.round((f.metadata.timestamp - tk) * 1000); if (ms >= -40 && ms - last >= 55 && pick.length < 12) { pick.push([ms, f]); last = ms; } }
            pick.forEach(([ms, f], i) => fs.writeFileSync(path.join(SHOTS, tag + 'seq' + String(i).padStart(2, '0') + '-' + ms + 'ms.jpg'), Buffer.from(f.data, 'base64')));
            R.seq = pick.map(p => p[0]);
            await page.waitForTimeout(800);
        }
        // 6) «вниз» проходит все ряды вкладки, «вверх» — обратно на афишу
        await page.keyboard.press('Escape'); await page.waitForTimeout(900);
        const rowAt = () => page.evaluate(() => {
            const a = document.querySelector('.activity--active'), f = a.querySelector('.items-line .selector.focus'), ls = [...a.querySelectorAll('.bs-sh .items-line')]; let l = f;
            while (l && !/(^| )items-line( |$)/.test(l.className)) l = l.parentNode;
            const r = f ? f.getBoundingClientRect() : null;
            return { row: l ? ls.indexOf(l) : -1, rows: ls.length, title: l ? (l.querySelector('.items-line__title') || {}).textContent : '', vis: !!r && r.top >= -2 && r.bottom <= innerHeight + 2 && r.width > 0 };
        });
        const walk = []; let prev = -1, stuck = 0;
        for (let i = 0; i < 14 && stuck < 2; i++) { await page.keyboard.press('ArrowDown'); await page.waitForTimeout(650); const s = await rowAt(); walk.push(s); if (s.row === prev) stuck++; else stuck = 0; prev = s.row; }
        const uniq = a => a.filter((r, i) => a.indexOf(r) === i), seen = uniq(walk.map(s => s.row)), lastRow = walk[walk.length - 1];
        R.walk = { rows: lastRow.rows, seen, titles: uniq(walk.map(s => s.title)), allVisible: walk.every(s => s.vis) };
        if (lastRow.rows < 3) report.warnings.push(name + ': у вкладки меньше 3 рядов (' + lastRow.rows + ') — «вниз» проверен не полностью');
        if (seen.join() !== Array.from({ length: lastRow.rows }, (_, i) => i).join()) fail(name + ': «вниз» прошёл ряды ' + seen.join(',') + ' из ' + lastRow.rows + ' (ждали все по порядку)');
        if (!R.walk.allVisible) fail(name + ': «вниз» — карточка в фокусе не на экране');
        await shot('4-rows-end');
        for (let ups = 0; ups < 16 && !/bill|tabs/.test(await ctrl()); ups++) { await page.keyboard.press('ArrowUp'); await page.waitForTimeout(450); }
        R.walk.upTo = await ctrl();
        if (!/bill|tabs/.test(R.walk.upTo)) fail(name + ': «вверх» с последнего ряда не вернул на афишу (' + R.walk.upTo + ')');
        // 7) память: 20 переключений туда-обратно
        const mem = async () => {
            await cdp.send('HeapProfiler.collectGarbage'); await page.waitForTimeout(300); await cdp.send('HeapProfiler.collectGarbage');
            const m = (await cdp.send('Performance.getMetrics')).metrics, v = k => (m.find(x => x.name === k) || {}).value || 0;
            return { heapMb: Math.round(v('JSHeapUsedSize') / 10485.76) / 100, nodes: v('Nodes'), listeners: v('JSEventListeners'), dom: await page.evaluate(() => document.getElementsByTagName('*').length) };
        };
        await page.evaluate(() => { __ts.x6[__ts.x6.length - 1][1] = performance.now(); }); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 2 });
        const hop = async id => {
            await toTabs(); await stepTo('tab:' + id); await page.evaluate(() => { __ts.f = []; __ts.on = true; });
            const t0 = await page.evaluate(() => performance.now()); await page.keyboard.press('Enter');
            return (await settle(id, Math.floor(t0), 12000)).ok;
        };
        for (let i = 0; i < 2; i++) { await hop('netflix'); await hop('amazon'); }
        const m0 = await mem(); let bad = 0;
        for (let i = 0; i < 10; i++) { if (!await hop('netflix')) bad++; if (!await hop('amazon')) bad++; }
        await page.waitForTimeout(1500);
        const m1 = await mem();
        R.mem = { before: m0, after: m1, heapGrowMb: Math.round((m1.heapMb - m0.heapMb) * 100) / 100, nodesGrow: m1.nodes - m0.nodes, failedSwitches: bad };
        R.maxGhosts = await page.evaluate(() => __ts.maxGhost);
        R.ghostLeft = await page.evaluate(() => document.querySelectorAll('#bs-tab-ghost').length);
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 }); await page.evaluate(() => { (__ts.x6 = __ts.x6 || []).push([performance.now(), 1e12]); });
        // 8) на «Всё»
        await toTabs(); await stepTo('tab:all');
        await swap('Prime Video → Всё (ОК)', 'all', keyOk(), 25000);
        await page.waitForTimeout(800); await shot('3-all');
        await page.evaluate(() => { const p = __ts.x6[__ts.x6.length - 1]; if (p[1] > 1e11) p[1] = performance.now(); }); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
        const ev = await page.evaluate(() => ({ ev: __ts.ev.map(e => { const k = __ts.keys.find(k => k.n === e.n && Math.abs(k.at - e.at) <= 2) || {}; return Object.assign({ k: k.k || '?', ctrl: k.ctrl || '' }, e); }), no: !!__ts.noEv, x6: __ts.x6 || [] }));
        // при процессоре ×6 (участки замера): ОК на вкладке — наша работа (svcGo); стрелки по вкладкам — в основном пульт ядра (Navigator)
        const in6 = e => ev.x6.some(p => e.at >= p[0] && e.at <= p[1]), e6 = ev.ev.filter(in6), okEv = e6.filter(e => e.k === 'Enter'), arEv = e6.filter(e => /^Arrow/.test(e.k) && e.ctrl === 'bs_stream_tabs');
        R.okKeyMaxMs = okEv.length ? Math.max(...okEv.map(e => e.ms)) : 0; R.okKeys = okEv.map(e => e.n + ' ' + e.ms);
        R.arrowKeyMaxMs = arEv.length ? Math.max(...arEv.map(e => e.ms)) : 0; R.arrowKeys = arEv.map(e => e.n + ' ' + e.ms); R.keyTimingOff = ev.no;
        const lay = await page.evaluate(() => __ts.lay.slice());
        R.layoutInKey = lay.length;
        if (lay.length) fail(name + ': размеры строки вкладок читаются прямо в нажатии пульта ' + lay.length + ' раз (пересчёт раскладки главной в нажатии; ' + [...new Set(lay)].slice(0, 4).join(', ') + ')');
        R.net = { api: net.api.length, heroImgs: net.img.length, imgAborted: net.imgAborted };
        R.store = await page.evaluate(() => { const v = localStorage.getItem('bs_svc_rows'); return v ? v.length : 0; });
        // пределы
        // «Плавный режим»: кадр афиши заранее не грузим (только данные) — он приходит уже после ОК, предел мягче
        const lim = lite ? { pre: 1500, warm: 1200 } : { pre: 1000, warm: 900 };
        if (pre.heroMs === null || pre.heroMs > lim.pre) fail(name + ': после остановки фокуса и ОК новая афиша через ' + pre.heroMs + ' мс (предел ' + lim.pre + ')');
        if (warm.heroMs === null || warm.heroMs > lim.warm) fail(name + ': повторная вкладка — афиша через ' + warm.heroMs + ' мс (предел ' + lim.warm + ')');
        R.swaps.forEach(s => {
            if (s.oldContentMs > 0) fail(name + ': ' + s.step + ' — прежнее содержимое (название / карточки) под новой вкладкой ' + s.oldContentMs + ' мс');
            if (s.twoLayersMs > 0) fail(name + ': ' + s.step + ' — два слоя сразу: ' + s.twoLayersWhat + ' в заготовке и на главной со сдвигом ' + s.twoLayersPx + ' px, ' + s.twoLayersMs + ' мс');
            if (s.ghostText) fail(name + ': ' + s.step + ' — в заготовке текст афиши «' + s.ghostText.slice(0, 40) + '» (его потом повторяет главная)');
            if (s.dropJumpPx > 1) fail(name + ': ' + s.step + ' — при снятии заготовки ' + s.dropJumpWhat + ' прыгает на ' + s.dropJumpPx + ' px');
            if (s.coverMin < 0.3) fail(name + ': ' + s.step + ' — провал афиши в чёрное (видно ' + s.coverMin + ' от полной, ' + s.darkMs + ' мс)');
        });
        if (R.okKeyMaxMs > 16) fail(name + ': обработка ОК на вкладке ' + R.okKeyMaxMs + ' мс при процессоре ×6 (предел 16; ' + R.okKeys.join(', ') + ')');
        if (R.arrowKeyMaxMs > 16) report.warnings.push(name + ': стрелка по вкладкам ' + R.arrowKeyMaxMs + ' мс при процессоре ×6 (предел 16; ' + R.arrowKeys.join(', ') + ')');
        if (R.maxGhosts > 1 || R.ghostLeft) fail(name + ': снимков прежней главной в DOM одновременно ' + R.maxGhosts + ', осталось после смены ' + R.ghostLeft);
        if (R.mem.heapGrowMb > 2) fail(name + ': куча выросла на ' + R.mem.heapGrowMb + ' МБ после 20 переключений (предел 2)');
        if (R.mem.nodesGrow > 300) fail(name + ': узлов DOM (с отсоединёнными) стало больше на ' + R.mem.nodesGrow + ' после 20 переключений (предел 300)');
        if (R.mem.after.heapMb > BUDGET.heapMb) fail(name + ': куча ' + R.mem.after.heapMb + ' МБ (предел ' + BUDGET.heapMb + ')');
        if (bad) fail(name + ': ' + bad + ' из 20 переключений не довели до новой афиши');
        // 9) память рядов между запусками: перезагрузка — первая смена без запроса рядов
        if (!lite) {
            const apiBefore = net.api.length;
            await page.reload();
            const up2 = await page.waitForFunction(() => document.querySelectorAll('.activity--active .card').length > 3 && !!document.querySelector('.activity--active .bs-tab'), null, { timeout: 90000 }).then(() => true, () => false);
            if (up2) {
                await page.waitForTimeout(3000);
                await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 }); await page.evaluate(() => { (__ts.x6 = __ts.x6 || []).push([performance.now(), 1e12]); });
                const again = await swap('после перезапуска: Всё → Netflix (ОК)', 'netflix', okTab('tab:netflix'));
                const apiAtHero = net.api.length - apiBefore;
                await page.evaluate(() => { const p = __ts.x6[__ts.x6.length - 1]; if (p[1] > 1e11) p[1] = performance.now(); }); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
                await page.waitForTimeout(1500);
                R.reload = { heroMs: again.heroMs, apiRequests: apiAtHero };
                if (again.heroMs !== null && again.heroMs > 1100) fail(name + ': после перезапуска первая смена — афиша через ' + again.heroMs + ' мс (предел 1100: ряды должны быть в памяти)');
            } else report.warnings.push(name + ': после перезагрузки главная не появилась — память рядов не проверена');
        }
    } finally {
        await bctx.close();
    }
}
if (process.argv.includes('--tab-swap-only')) {
    const lite = process.argv.includes('--lite');
    for (const w of (process.env.TS_W ? [+process.env.TS_W] : [1920, 1280])) { try { await streamTabSwap(w, lite); } catch (e) { fail('«Стрим» смена вкладок ' + w + ': проверка упала: ' + e.message); } }
    await browser.close(); server.close(); report.ok = !report.problems.length; console.log(JSON.stringify(report, null, 1)); process.exit(report.ok ? 0 : 1);
}

// --search-tabs-only — только поиск «Стрима» с вкладками и всеми источниками
if (process.argv.includes('--search-tabs-only')) { for (const w of [1280, 1920]) { try { await streamSearchTabs(w); } catch (e) { fail('«Стрим»: поиск с вкладками ' + w + ': проверка упала: ' + e.message); } } await browser.close(); server.close(); report.ok = !report.problems.length; console.log(JSON.stringify(report, null, 1)); process.exit(report.ok ? 0 : 1); }
// --search-back-only — только «поиск → фильм → Назад» и пульт на заглушке ядра
if (process.argv.includes('--search-back-only')) { for (const w of [1280, 1920]) { try { await streamSearchBack(w); } catch (e) { fail('«Стрим»: поиск → фильм → Назад ' + w + ': проверка упала: ' + e.message); } } await browser.close(); server.close(); report.ok = !report.problems.length; console.log(JSON.stringify(report, null, 1)); process.exit(report.ok ? 0 : 1); }
// --home-images-only — настоящие размеры, запросы при навигации и возврат из фона.
if (process.argv.includes('--home-images-only')) {
    const { checkHomeImages, checkStalledImages, checkScrollPosters } = await import('./home-images.mjs');
    for (const weak of [false, true]) {
        const stalled = await newPage();
        try { await checkStalledImages(stalled, weak); } catch (e) { fail('Зависшие картинки' + (weak ? ' (слабый ТВ)' : '') + ': ' + e.message); }
        finally { await stalled.context().close(); }
    }
    const mobile = await newPage(390, 844);
    try { await checkScrollPosters(mobile, base); } catch (e) { fail('Прокрутка без пульта: ' + e.message); }
    finally { await mobile.context().close(); }
    for (const width of [1920, 1280]) for (const weak of [false, true]) {
        const page = await newPage(width, width * 9 / 16);
        const name = 'homeImages_' + width + (weak ? '_lite' : '');
        try {
            await page.addInitScript(lite => {
                localStorage.setItem('bs_home_style', 'stream');
                localStorage.setItem('bs_smooth', String(lite));
            }, weak);
            await page.goto(base + 'index.html');
            await page.waitForSelector('.activity--active .bs-sh__btn--main.focus', { timeout: 90000 });
            await page.waitForTimeout(1500);
            report[name] = await checkHomeImages(page, async () => {
                if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name + '.png') });
            });
        } catch (e) { fail(name + ': ' + e.message); }
        finally { await page.context().close(); }
    }
    await browser.close(); server.close();
    report.ok = !report.problems.length;
    console.log(JSON.stringify(report, null, 1));
    process.exit(report.ok ? 0 : 1);
}

// --topnav-only — только меню сверху «Стрима» (задача 19)
if (process.argv.includes('--topnav-only')) {
    for (const w of [1920, 1280]) { try { await streamTopnav(w); } catch (e) { fail('«Стрим» меню сверху ' + w + ': проверка упала: ' + e.message); } }
    if (report.ourErrors.length) fail('ошибки из наших файлов: ' + report.ourErrors.length);
    await browser.close(); server.close();
    report.ok = !report.problems.length;
    const out = JSON.stringify(report, null, 1);
    console.log(out);
    if (REPORT) fs.writeFileSync(REPORT, out);
    process.exit(report.ok ? 0 : 1);
}
// --rail-only — только полоса «Стрима» и первая карточка ряда (полоса — запасной вид с задачи 19: bs_stream_topnav = 'false';
// меню сверху — --topnav-only)
if (process.argv.includes('--rail-only')) {
    for (const w of [1280, 1920]) { try { await streamRail(w); } catch (e) { fail('«Стрим» полоса ' + w + ': проверка упала: ' + e.message); } }
    await browser.close(); server.close();
    report.ok = !report.problems.length;
    console.log(JSON.stringify(report, null, 1));
    process.exit(report.ok ? 0 : 1);
}

// --budget-only — только бюджет «Стрима» для слабого ТВ
if (process.argv.includes('--home-window-only')) {
    for (const width of [1920,1280]) {
        const page = await newPage(width,width * 9 / 16);
        try {
            report['homeWindow_' + width] = await (await import('./home-window.mjs')).checkWindow(page, base, SHOTS, width);
        } catch (e) { fail('Окно рядов ' + width + ': ' + e.message); }
        finally { await page.context().close(); }
    }
    await browser.close(); server.close(); report.ok = !report.problems.length;
    console.log(JSON.stringify(report)); process.exit(report.ok ? 0 : 1);
}
// --top-rows-only — «Ещё» и «Все» в заголовке ряда пультом, весь «Топ 10», ряд топа на телефоне (tests/top-rows.mjs)
if (process.argv.includes('--top-rows-only')) {
    const T = await import('./top-rows.mjs');
    for (const width of process.argv.includes('--phone') ? [] : [1920, 1280]) {   // --phone — только телефоны
        for (const [name, f] of [['home', T.checkHomeKeys], ['category', T.checkCategoryKeys], ['tv', T.checkTvUnchanged]]) {
            const page = await newPage(width, width * 9 / 16);
            try { report['topRows_' + name + '_' + width] = await f(page, base, SHOTS, width); }
            catch (e) { fail('Топ и «Ещё» ' + name + ' ' + width + ': ' + e.message); }
            finally { await page.context().close(); }
        }
    }
    for (const width of [360, 375, 430]) {
        try { report['topRows_phone_' + width] = await T.checkPhone(browser, base, SHOTS, width); }
        catch (e) { fail('Топ на телефоне ' + width + ': ' + e.message); }
    }
    if (report.ourErrors.length) fail('ошибки из наших файлов: ' + report.ourErrors.length);
    await browser.close(); server.close(); report.ok = !report.problems.length;
    console.log(JSON.stringify(report, null, 1)); process.exit(report.ok ? 0 : 1);
}
// --look-btn-only — кнопка смены вида: «Классический вид» в меню «Стрима», «Стрим» в шапке классического (issue #27, tests/look-btn.mjs)
if (process.argv.includes('--look-btn-only')) {
    const T = await import('./look-btn.mjs');
    for (const width of process.argv.includes('--phone') ? [] : [1920, 1280]) {
        const page = await newPage(width, width * 9 / 16);
        try { report['lookBtn_tv_' + width] = await T.checkTv(page, base, SHOTS, width); }
        catch (e) { fail('Кнопка вида ' + width + ': ' + e.message); }
        finally { await page.context().close(); }
    }
    // телефон — в обычном прогоне (с BS_UA=tv userAgent телевизора: телефонного вида нет)
    if (process.env.BS_UA !== 'tv') { try { report.lookBtn_phone = await T.checkPhone(browser, base, SHOTS); } catch (e) { fail('Кнопка вида телефон: ' + e.message); } }
    if (report.ourErrors.length) fail('ошибки из наших файлов: ' + report.ourErrors.length);
    await browser.close(); server.close(); report.ok = !report.problems.length;
    console.log(JSON.stringify(report, null, 1)); process.exit(report.ok ? 0 : 1);
}
// --card-labels-only — подпись типа («Фильм», «TV») и значок качества («4K») не наезжают друг на друга (issue #28, tests/card-labels.mjs)
if (process.argv.includes('--card-labels-only')) {
    const T = await import('./card-labels.mjs');
    for (const width of [1920, 1280]) {
        for (const [name, f] of [['home', T.checkHome], ['grid', T.checkGrid]]) {
            const page = await newPage(width, width * 9 / 16);
            try { report['cardLabels_' + name + '_' + width] = await f(page, base, SHOTS, width); }
            catch (e) { fail('Подписи карточки ' + name + ' ' + width + ': ' + e.message); }
            finally { await page.context().close(); }
        }
    }
    if (report.ourErrors.length) fail('ошибки из наших файлов: ' + report.ourErrors.length);
    await browser.close(); server.close(); report.ok = !report.problems.length;
    console.log(JSON.stringify(report, null, 1)); process.exit(report.ok ? 0 : 1);
}
if (process.argv.includes('--budget-only')) {
    for (const w of [1280, 1920]) { try { await streamBudget(w); } catch (e) { fail('«Стрим» бюджет ' + w + ': проверка упала: ' + e.message); } }
    await browser.close(); server.close();
    report.ok = !report.problems.length;
    console.log(JSON.stringify(report, null, 1));
    process.exit(report.ok ? 0 : 1);
}

// --smooth-only — только плавность «Стрима» (замер до / после)
if (process.argv.includes('--smooth-only')) {
    for (const w of [1280, 1920]) { try { await streamSmooth(w); } catch (e) { fail('«Стрим» плавно ' + w + ': проверка упала: ' + e.message); } }
    try { await streamSmooth(1280, true); } catch (e) { fail('«Стрим» плавно 1280 (слабый ТВ): проверка упала: ' + e.message); }
    await browser.close(); server.close();
    report.ok = !report.problems.length;
    console.log(JSON.stringify(report, null, 1));
    process.exit(report.ok ? 0 : 1);
}

// «Стрим» 2.4.19: прочие экраны в новом виде (правило владельца: в «Стриме» весь интерфейс новый, вид Lampa — только в
// настройках). Каждый экран открываем с главной: нет шапки Lampa, её фон не виден, есть заголовок «Стрима» (кроме окна),
// надписи жирные; Назад — снова главная, и пульт работает (стрелка двигает фокус). Сторонние плагины не загрузились —
// предупреждение, не поломка. Снимки (--shots) — с именами аудита (52-online-mod-list-1920.png и т. д.).
async function streamScreens(width) {
    const height = width === 1920 ? 1080 : 720, name = '«Стрим» экраны ' + width + '×' + height;
    const bctx = await browser.newContext({ viewport: { width, height }, locale: 'ru-RU' });
    const page = await bctx.newPage();
    page.on('pageerror', e => { const s = String(e.stack || e.message); if (OURS.test(s)) report.ourErrors.push(s.split('\n').slice(0, 3).join(' | ')); });
    const out = report['streamScreens_' + width] = {};
    const shot = async n => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, n + '-' + width + '.png') }); };
    const movie = { id: 550, title: 'Бойцовский клуб', original_title: 'Fight Club', release_date: '1999-10-15', source: 'tmdb', imdb_id: 'tt0137523',
        poster_path: '/pB8BM7pdSp6B6Ih7QZ4DrQ3PmJK.jpg', backdrop_path: '/hZkgoQYus5vegHoetLkCJzb17zJ.jpg', vote_average: 8.4 };
    const serial = { id: 1399, title: 'Игра престолов', name: 'Игра престолов', original_title: 'Game of Thrones', original_name: 'Game of Thrones',
        first_air_date: '2011-04-17', number_of_seasons: 8, source: 'tmdb', imdb_id: 'tt0944947' };
    const src = (c, m) => ({ url: '', title: c === 'torrents' ? 'Торренты' : 'Онлайн', component: c, search: m.title, search_one: m.title, search_two: m.original_title, movie: m, page: 1 });
    // [снимок, что открыть, ждать мс, заголовок обязателен, нужен компонент плагина]
    const SCREENS = [
        ['07-mylist', { url: '', title: 'Мой список', component: 'favorite', type: 'book', page: 1, bs_stream: 1 }, 5000, true, '', true],
        ['52-online-mod-list', src('online_mod', movie), 12000, true, 'online_mod'],
        ['53-lordfilm-list', src('lordfilm', serial), 12000, true, 'lordfilm'],
        ['64-torrents', src('torrents', movie), 9000, true, 'torrents'],
        ['71-bookmarks-data', { url: '', title: 'Избранное', component: 'bookmarks', page: 1 }, 6000, true],
        ['72-history-data', { url: '', title: 'История', component: 'favorite', type: 'history', page: 1 }, 5000, true],
        ['21-want', { url: '', title: 'Позже', component: 'favorite', type: 'wath', page: 1 }, 5000, true],
        ['54-person', { url: '', title: 'Персона', component: 'actor', id: 287, source: 'tmdb' }, 8000, true],
        ['22-hd', { url: 'movie/popular', title: 'Популярные фильмы', component: 'category_full', source: 'tmdb', card_type: true, page: 1 }, 8000, true],
        ['16-releases', { url: '', title: 'Цифровые релизы', component: 'relise', page: 1 }, 8000, true],
        ['17-timetable', { url: '', title: 'Расписание', component: 'timetable', page: 1 }, 5000, true],            // тестировщик 2.4.19 A
        ['18-mytorrents', { url: '', title: 'Торренты', component: 'mytorrents', page: 1 }, 5000, true],
        ['30-tv-channels', { url: '', title: 'ТВ-каналы', component: 'bstv_shop', page: 1 }, 8000, true, 'bstv_shop']
    ];
    const state = () => page.evaluate(() => {
        const a = Lampa.Activity.active() || {}, act = document.querySelector('.activity--active'), head = document.querySelector('.head'), bg = document.querySelector('.background');
        const titleOf = el => { if (!el) return ''; const c = getComputedStyle(el, '::before').content; return c && c !== 'none' && c !== 'normal' ? c.replace(/^"|"$/g, '') : ''; };
        const f = document.querySelector('.selector.focus'), body = act && act.querySelector('.activity__body'), left = act && act.querySelector('.explorer__left[data-bs-title]');
        const empty = act && act.querySelector('.empty__title');
        return { comp: a.component, ctrl: (Lampa.Controller.enabled() || {}).name, head: head ? getComputedStyle(head).display : 'none',
            bg: bg ? +getComputedStyle(bg).opacity : 0, title: titleOf(left) || titleOf(body), empty: empty && empty.offsetParent ? +getComputedStyle(empty).fontWeight : 0, emptyText: empty ? empty.textContent.trim() : '',
            focus: f ? (f.className + '|' + f.textContent.trim().slice(0, 40)) : '', fy: f ? Math.round(f.getBoundingClientRect().top) + ':' + Math.round(f.getBoundingClientRect().left) : '' };
    });
    try {
        await page.addInitScript(() => { try { localStorage.setItem('bs_gh_update', 'false'); localStorage.setItem('bs_look_asked', '1'); if (!sessionStorage.getItem('bs_sc_init')) { sessionStorage.setItem('bs_sc_init', '1'); localStorage.removeItem('bs_upd'); localStorage.setItem('bs_beta', 'true'); localStorage.setItem('bs_home_style', 'stream'); } } catch (e) {} });
        await page.goto(base + 'index.html');
        const up = await page.waitForFunction(() => document.querySelectorAll('.activity--active .card').length > 3, null, { timeout: 90000 }).then(() => true, () => false);
        if (!up) return report.warnings.push(name + ': карточки главной не появились за 90 с — не проверено');
        await page.waitForTimeout(5000);
        out.sourceHints = await (await import('./source-hints.mjs')).checkSourceHints(page, shot);
        for (const [shotName, obj, ms, needTitle, plugin, empty] of SCREENS) {
            if (shotName === '71-bookmarks-data') await page.evaluate(m => { ['book', 'like', 'wath', 'history'].forEach(t => { try { Lampa.Favorite.add(t, m); } catch (e) {} }); }, movie);
            if (plugin && !(await page.evaluate(c => { try { return !!Lampa.Component.get(c); } catch (e) { return false; } }, plugin))) {
                report.warnings.push(name + ': нет компонента ' + plugin + ' (плагин не загрузился) — экран «' + shotName + '» не проверен');
                continue;
            }
            await page.evaluate(o => Lampa.Activity.push(o), obj);
            await page.waitForTimeout(ms);
            const s = out[shotName] = await state();
            await shot(shotName);
            const where = name + ' «' + shotName + '» (' + obj.component + ')';
            if (s.comp !== obj.component) { fail(where + ': экран не открылся (' + s.comp + ')'); continue; }
            if (s.head !== 'none') fail(where + ': видна шапка Lampa');
            if (s.bg > 0.01) fail(where + ': виден фон Lampa (.background, opacity ' + s.bg + ')');
            if (needTitle && !s.title) fail(where + ': нет заголовка «Стрима»');
            if (empty && s.empty && s.empty < 700) fail(where + ': пустой экран — тонкий заголовок (' + s.empty + ')');
            if (shotName === '07-mylist' && s.emptyText && s.emptyText !== 'Мой список пуст') fail(where + ': пустой «Мой список» — текст ядра «' + s.emptyText + '» (тестировщик 2.4.19 D)');
            // Назад — главная, пульт работает
            await page.keyboard.press('Escape'); await page.waitForTimeout(1500);
            const b = await state();
            if (b.comp !== 'main') { fail(where + ': Назад — не на главную (' + b.comp + ', ' + b.ctrl + ')'); continue; }
            let moved = false;
            for (const k of ['ArrowDown', 'ArrowRight', 'ArrowUp']) {
                await page.keyboard.press(k); await page.waitForTimeout(900);
                const n = await state();
                if (n.focus !== b.focus || n.fy !== b.fy || n.ctrl !== b.ctrl) { moved = true; break; }
            }
            if (!moved) fail(where + ': после Назад стрелки не двигают фокус (' + b.ctrl + ')');
            await page.keyboard.press('ArrowUp'); await page.waitForTimeout(600);
        }
        // окно ядра (как «Еще нет аккаунта?» в профиле): тёмное, жирный заголовок, Назад закрывает, пульт на главной
        await page.evaluate(() => Lampa.Modal.open({ title: 'Еще нет аккаунта?', html: $('<div class="about">Откройте больше возможностей с аккаунтом CUB.</div>'),
            buttons: [{ name: 'Выполнить вход', onSelect() {} }], onBack() { Lampa.Modal.close(); Lampa.Controller.toggle('content'); } }));
        await page.waitForTimeout(1000);
        const m = out.modal = await page.evaluate(() => { const c = document.querySelector('.modal__content'), t = document.querySelector('.modal__title');
            return c ? { bg: getComputedStyle(c).backgroundColor, w: +getComputedStyle(t).fontWeight } : null; });
        await shot('09-profile');
        if (!m) fail(name + ': окно (Lampa.Modal) не открылось');
        else {
            // палитра «Стрима» с 2.4.2x — «сумерки» #17213D (её же сверяет --palette-only); прежний серый rgb(24, 24, 24) устарел
            if (m.bg !== 'rgb(23, 33, 61)') fail(name + ': окно в старом виде (фон ' + m.bg + ')');
            if (m.w < 700) fail(name + ': заголовок окна тонкий (' + m.w + ')');
            await page.keyboard.press('Escape'); await page.waitForTimeout(1000);
            const a = await state();
            if (await page.evaluate(() => !!document.querySelector('.modal'))) fail(name + ': Назад не закрыл окно');
            await page.keyboard.press('ArrowDown'); await page.waitForTimeout(900);
            const z = await state();
            if (z.focus === a.focus && z.fy === a.fy && z.ctrl === a.ctrl) fail(name + ': после закрытия окна стрелки не двигают фокус (' + a.ctrl + ')');
        }
        // в настройках окна — в виде Lampa (правило владельца)
        const inSettings = await page.evaluate(() => { document.body.classList.add('settings--open'); Lampa.Modal.open({ title: 'T', html: $('<div>x</div>'), onBack() { Lampa.Modal.close(); } });
            const bg = getComputedStyle(document.querySelector('.modal__content')).backgroundColor; Lampa.Modal.close(); document.body.classList.remove('settings--open'); return bg; });
        if (inSettings === 'rgb(23, 33, 61)') fail(name + ': окно в настройках тоже перекрашено (там должен остаться вид Lampa)');
    } finally {
        await bctx.close();
    }
}

// --screens-only — только прочие экраны «Стрима» (streamScreens)
if (process.argv.includes('--screens-only')) {
    for (const w of [1280, 1920]) { try { await streamScreens(w); } catch (e) { fail('«Стрим» экраны ' + w + ': проверка упала: ' + e.message); } }
    await browser.close(); server.close();
    if (report.ourErrors.length) fail('ошибки из наших файлов: ' + report.ourErrors.length);
    report.ok = !report.problems.length;
    console.log(JSON.stringify({ ok: report.ok, problems: report.problems, warnings: report.warnings, ourErrors: report.ourErrors }, null, 1));
    process.exit(report.ok ? 0 : 1);
}
async function streamRings(width) {
    const {checkStreamRings} = await import('./home-ring.mjs');
    const ctx = await browser.newContext({viewport:{width, height:width * 9 / 16}, locale:'ru-RU'});
    const json = fn => route => route.fulfill({json:fn(route.request().url()), headers:{'Access-Control-Allow-Origin':'*'}});
    try {
        await ctx.route(/\/(discover\/(tv|movie)|movie\/(popular|now_playing))\?/, json(tsFake));
        await ctx.route(/\/discover\/tv\?[^#]*with_original_language=tr/, json(tkFake));
        await ctx.route(/\/search\/(movie|tv|person|anime)\?/, json(sstFake));
        const poster = tkPng(40, 60, [145,160,175]);
        await ctx.route(/\/t\/p\/\w+\/+(sw|tk|sst)[pb][\wx]+\.jpg/, r => r.fulfill({contentType:'image/png', body:poster}));
        const results = report['streamRings_' + width] = {};
        await checkStreamRings(await ctx.newPage(), base, results, decodePng, luminance);
        for (const [screen, r] of Object.entries(results)) {
            if (!(r.width >= 4 && r.contrast >= 3 && r.opacity === 1) || r.blocked.length) fail(width + ' ' + screen + ': ' + JSON.stringify(r));
        }
    } catch (e) { fail(width + ': ' + e.message); }
    finally { await ctx.close(); }
}

if (process.argv.includes('--stream-ring-only')) {
    for (const width of [1280, 1920]) await streamRings(width);
    await browser.close(); server.close(); report.ok = !report.problems.length;
    console.log(JSON.stringify(report)); process.exit(report.ok ? 0 : 1);
}

// --stream-only — только «Стрим» (быстрая проверка вида)
/* Экран «Как показывать Lampa?» (bslook.js) не теряет пульт (2.4.21; на 2.4.20 у тех, у кого «Стрим» уже включён, главная
 * через ~100 мс забирала пульт, и экран нельзя было закрыть). 1280×720, настоящие клавиши. Случаи:
 *   a) «Стрим» уже включён, экран до запуска Lampa (loader.js держит запуск);  b) новый человек;
 *   c) поздний путь (как на Android/MSX: Lampa уже запущена, hold() не работает) при «Стриме» — та самая гонка с афишей;
 *   d) сразу после показа экрана пульт берёт меню Lampa (Select) — поздний путь.
 * В каждом: → и ОК — экран закрыт, выбран «Классический»; → и «Назад» — экран закрыт, вид прежний; потом главная слушается стрелок.
 * node tests/browser-smoke.mjs --look-only [--shots <папка>] */
async function lookScreen(id, opt, act) {
    const name = 'выбор вида ' + id + '/' + (act === 'ok' ? 'ОК' : 'Назад');
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'ru-RU' })).newPage();
    page.on('pageerror', e => { const s = String(e.stack || e.message); if (OURS.test(s)) report.ourErrors.push(s.split('\n').slice(0, 3).join(' | ')); });
    const rep = (report.look = report.look || {})[id + '-' + act] = {};
    const shot = async n => { if (SHOTS) { try { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, 'look-' + id + '-' + act + '-' + n + '.png') }); } catch (e) {} } };
    const key = async (k, ms) => { await page.keyboard.press(k); await page.waitForTimeout(ms === undefined ? 400 : ms); };
    const st = () => page.evaluate(() => {
        const vis = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
        const f = [...document.querySelectorAll('.activity--active .focus, .bs-stream-rail .focus, .selectbox .focus')].filter(vis).pop();
        const r = f ? f.getBoundingClientRect() : null, lk = document.querySelector('#bs-look .bs-look__card.focus .bs-look__name');
        let ctrl = '', comp = '';
        try { ctrl = (Lampa.Controller.enabled() || {}).name || ''; comp = (Lampa.Activity.active() || {}).component || ''; } catch (e) {}
        return { look: !!document.getElementById('bs-look'), card: lk ? lk.textContent.trim().slice(0, 12) : '', ctrl, comp, select: document.body.classList.contains('selectbox--open'),
            stream: /(^|\s)bs-stream/.test(document.body.className), style: localStorage.getItem('bs_home_style'), asked: localStorage.getItem('bs_look_asked'),
            focus: f ? [Math.round(r.left), Math.round(r.top), Math.round(r.width), (f.className || '').slice(0, 40), (f.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 30)].join('|') : '' };
    });
    try {
        await page.addInitScript(o => { try {
            if (!sessionStorage.getItem('bs_lk_init')) {
                sessionStorage.setItem('bs_lk_init', '1'); localStorage.setItem('bs_gh_update', 'false'); localStorage.removeItem('bs_upd'); localStorage.removeItem('bs_look_asked');
                if (o.stream) { localStorage.setItem('bs_beta', 'true'); localStorage.setItem('bs_home_style', 'stream'); localStorage.setItem('bs_version', '2.4.19'); }
            }
            // журнал: кому Lampa отдаёт пульт и что из клавиш дошло до Lampa (её слушатель — после нашего capture)
            window.__lk = { toggles: [], leaked: [] };
            window.addEventListener('keydown', e => { if (document.getElementById('bs-look')) window.__lk.leaked.push(e.keyCode); });
        } catch (e) {} }, opt);
        // поздний путь: экран до запуска Lampa не показываем — как там, где Lampa уже запущена, когда приходят модули
        if (opt.late) await page.route(/\/bslook\.js(\?|$)/, route => {
            const src = fs.readFileSync(path.join(ROOT, 'bslook.js'), 'utf8'), cut = src.replace('if (earlyNeed()) showEarly();', 'if (false) showEarly();');
            if (cut === src) fail(name + ': в bslook.js не найдено место раннего показа — поздний путь не проверен');
            return route.fulfill({ status: 200, contentType: 'application/javascript', body: cut });
        });
        await page.goto(base + 'index.html');
        const shown = await page.waitForFunction(() => !!document.getElementById('bs-look'), null, { timeout: 90000 }).then(() => true, () => false);
        if (!shown) return fail(name + ': экран выбора вида не появился за 90 с');
        rep.early = await page.evaluate(() => !window.Lampa || !window.appready);
        if (opt.late && rep.early) fail(name + ': ждали поздний путь, а экран показан до запуска Lampa');
        if (!opt.late && !rep.early) fail(name + ': экран показан не первым — Lampa уже запущена');
        if (opt.late) await page.evaluate(() => { try { Lampa.Controller.listener.follow('toggle', e => window.__lk.toggles.push(e.name)); } catch (e) {} });
        if (opt.select) {       // меню Lampa открылось сразу после экрана и забрало пульт
            await page.evaluate(() => Lampa.Select.show({ title: 'QA', items: [{ title: 'Один' }, { title: 'Два' }, { title: 'Три' }], onSelect: function () { window.__lk.picked = 1; Lampa.Controller.toggle('content'); }, onBack: function () { Lampa.Controller.toggle('content'); } }));
        }
        await page.waitForTimeout(opt.late ? 3000 : 800);      // гонка 2.4.20: главная забирала пульт через ~100 мс после показа
        let s = await st(); rep.shown = s; rep.toggles = await page.evaluate(() => window.__lk.toggles.slice());
        await shot('0');
        const first = s.card;
        if (opt.stream && !/^Стрим/.test(first)) fail(name + ': при «Стриме» рамка не на «Стриме» (' + first + ')');
        await key('ArrowRight');
        s = await st(); rep.right = s;
        if (!s.look || !/^Классический/.test(s.card)) fail(name + ': → не перевёл рамку на «Классический» (экран ' + s.look + ', рамка «' + s.card + '», пульт Lampa у ' + s.ctrl + ')');
        await key('ArrowLeft'); await key('ArrowDown'); await key('ArrowUp'); await key('ArrowRight');
        s = await st();
        if (!/^Классический/.test(s.card)) fail(name + ': ← ↓ ↑ → — рамка не на «Классическом» («' + s.card + '»)');
        await key(act === 'ok' ? 'Enter' : 'Backspace', 1500);
        s = await st(); rep.after = s;
        await shot('1');
        if (s.look) return fail(name + ': ' + (act === 'ok' ? 'ОК' : '«Назад»') + ' не закрыл экран — человек заперт (пульт Lampa у ' + s.ctrl + ', экран Lampa ' + s.comp + ')');
        if (!s.asked) fail(name + ': bs_look_asked не записан — спросим ещё раз');
        const leaked = await page.evaluate(() => window.__lk.leaked.slice()); rep.leaked = leaked;
        if (leaked.length) fail(name + ': клавиши при открытом экране дошли до Lampa под ним (' + leaked.join() + ')');
        // главная: построилась в нужном виде и слушается стрелок
        const up = await page.waitForFunction(() => document.querySelectorAll('.activity--active .card').length > 3, null, { timeout: 90000 }).then(() => true, () => false);
        if (!up) return fail(name + ': после закрытия экрана главная не построилась за 90 с');
        await page.waitForTimeout(5000);
        s = await st(); rep.home = s;
        const wantStream = act === 'ok' ? false : !!opt.stream;
        if (act === 'ok' && opt.stream && s.style !== 'lampa') fail(name + ': выбрали «Классический», а bs_home_style = ' + s.style);
        if (act === 'back' && (opt.stream ? s.style !== 'stream' : (s.style || 'lampa') !== 'lampa')) fail(name + ': «Назад» поменял вид (bs_home_style = ' + s.style + ')');
        if (s.stream !== wantStream) fail(name + ': главная не в выбранном виде (ждали ' + (wantStream ? '«Стрим»' : '«Классический»') + ', body ' + (s.stream ? 'bs-stream' : 'без bs-stream') + ')');
        if (s.comp !== 'main') fail(name + ': клавиши ушли под экран — открыт экран Lampa «' + s.comp + '», а не главная');
        if (opt.select) {
            if (!s.select) fail(name + ': меню Lampa, открытое под экраном, пропало (или его выбрали клавишами экрана)');
            else {
                const f0 = s.focus; await key('ArrowDown', 500); s = await st();
                if (s.focus === f0) fail(name + ': меню Lampa под экраном после закрытия не слушается пульта (пульт у ' + s.ctrl + ')');
                await key('Backspace', 1200); s = await st();
                if (s.select) fail(name + ': «Назад» не закрыл меню Lampa (пульт у ' + s.ctrl + ')');
            }
        }
        const seen = [s.focus];
        for (const k of ['ArrowDown', 'ArrowDown', 'ArrowRight', 'ArrowUp']) { await key(k, 700); seen.push((await st()).focus); }
        rep.moves = seen;
        await shot('2');
        if (!seen[0]) fail(name + ': на главной после экрана нет фокуса');
        if (seen.filter((x, i) => i && x && x !== seen[i - 1]).length < 2) fail(name + ': главная после экрана не слушается стрелок (' + seen.join(' → ') + ')');
        // второй запуск: больше не спрашиваем
        await page.reload();
        await page.waitForFunction(() => document.querySelectorAll('.activity--active .card').length > 3, null, { timeout: 90000 }).catch(() => {});
        await page.waitForTimeout(4000);
        if ((await st()).look) fail(name + ': второй запуск — экран выбора показан снова');
    } finally { await page.context().close(); }
}

if (process.argv.includes('--look-only')) {
    const CASES = [['a (уже «Стрим», до запуска Lampa)', { stream: true }], ['b (новый человек)', {}],
        ['c (поздний путь, «Стрим»)', { stream: true, late: true }], ['d (поздний путь, меню Lampa берёт пульт)', { late: true, select: true }]];
    for (const c of CASES) for (const act of ['ok', 'back']) { try { await lookScreen(c[0], c[1], act); } catch (e) { fail('выбор вида ' + c[0] + '/' + act + ': проверка упала: ' + e.message); } }
    await browser.close(); server.close();
    if (report.ourErrors.length) fail('ошибки из наших файлов: ' + report.ourErrors.slice(0, 3).join(' ;; '));
    report.ok = !report.problems.length;
    console.log(JSON.stringify(report, null, 1));
    process.exit(report.ok ? 0 : 1);
}

if (process.argv.includes('--stream-only')) {
    for (const w of [1280, 1920]) { try { await streamButtons(w); } catch (e) { fail('кнопки карточки «Стрима» ' + w + ': проверка упала: ' + e.message); } }
    for (const w of [1280, 1920]) { try { await streamMenu(w); } catch (e) { fail('меню выбора «Стрима» ' + w + ': проверка упала: ' + e.message); } }
    if (process.argv.includes('--buttons-only')) { await browser.close(); server.close(); report.ok = !report.problems.length; console.log(JSON.stringify(report, null, 1)); process.exit(report.ok ? 0 : 1); }
    try { for (const w of [1280, 1920]) await streamStyle(w); } catch (e) { fail('стиль «Стрим»: проверка упала: ' + e.message); }
    for (const w of [1280, 1920]) { try { await streamQa(w); } catch (e) { fail('«Стрим» (проверка тестировщика) ' + w + ': проверка упала: ' + e.message); } }
    for (const w of [1280, 1920]) { try { await streamSearchBack(w); } catch (e) { fail('«Стрим»: поиск → фильм → Назад ' + w + ': проверка упала: ' + e.message); } }
    for (const w of [1280, 1920]) { try { await streamSearchTabs(w); } catch (e) { fail('«Стрим»: поиск с вкладками ' + w + ': проверка упала: ' + e.message); } }
    for (const w of [1280, 1920]) { try { await streamSmooth(w); } catch (e) { fail('«Стрим» плавно ' + w + ': проверка упала: ' + e.message); } }
    try { await streamSmooth(1280, true); } catch (e) { fail('«Стрим» плавно 1280 (слабый ТВ): проверка упала: ' + e.message); }
    for (const w of [1280, 1920]) { try { await streamBudget(w); } catch (e) { fail('«Стрим» бюджет ' + w + ': проверка упала: ' + e.message); } }
    for (const w of [1280, 1920]) { try { await streamRail(w); } catch (e) { fail('«Стрим» полоса ' + w + ': проверка упала: ' + e.message); } }
    for (const w of [1920, 1280]) { try { await streamTopnav(w); } catch (e) { fail('«Стрим» меню сверху ' + w + ': проверка упала: ' + e.message); } }
    for (const w of [1280, 1920]) { try { await streamScreens(w); } catch (e) { fail('«Стрим» экраны ' + w + ': проверка упала: ' + e.message); } }
    for (const w of [1280, 1920]) { try { await streamLight(w); } catch (e) { fail('«Стрим» лёгкая карточка ' + w + ': проверка упала: ' + e.message); } }
    for (const w of [1280, 1920]) { try { await streamCardGap(w); } catch (e) { fail('«Стрим» карточка без пустой полосы ' + w + ': проверка упала: ' + e.message); } }
    await browser.close(); server.close();
    report.ok = !report.problems.length;
    console.log(JSON.stringify(report, null, 1));
    process.exit(report.ok ? 0 : 1);
}

// --shard k/n — полный прогон по частям (2026-12-05): по очереди он идёт 35+ минут и с 2026-12-02 не укладывался в лимит
// compat-watch, поэтому CI запускает n частей параллельными заданиями и складывает отчёты (compat-watch.yml, задание report). Запуск Lampa +
// Skaz — всегда в части 1; остальные разделы раскладываются по примерному времени: самый долгий — в самую лёгкую часть (раскладка
// зависит только от списка разделов, поэтому одинакова во всех заданиях). Без --shard — всё подряд, как раньше.
const SHARD = (() => {
    const i = process.argv.indexOf('--shard');
    if (i < 0) return null;
    const m = /^(\d+)\/(\d+)$/.exec(process.argv[i + 1] || '');
    if (!m || +m[1] < 1 || +m[1] > +m[2]) { console.error('--shard k/n: k от 1 до n, например --shard 2/3'); process.exit(2); }
    return { k: +m[1], n: +m[2] };
})();
// --sections a,b — только названные разделы полного прогона (имена — в SECTIONS ниже: homeStyle, streamStyle, streamQa, …),
// без запуска Lampa + Skaz из части 1: быстрый повтор упавшего раздела, у которого нет своего флага --…-only.
const ONLY = (() => { const i = process.argv.indexOf('--sections'); return i > 0 ? String(process.argv[i + 1] || '').split(',').filter(Boolean) : null; })();
function shardPick(sections, shard) {
    if (!shard) return sections;
    const load = Array.from({ length: shard.n }, (_, i) => i ? 0 : 20), at = new Array(sections.length);   // 20 с — запуск Lampa + Skaz в части 1
    sections.map((x, i) => i).sort((a, b) => sections[b][1] - sections[a][1] || a - b).forEach(i => {
        const k = load.indexOf(Math.min(...load));
        load[k] += sections[i][1]; at[i] = k + 1;
    });
    return sections.filter((x, i) => at[i] === shard.k);
}
try {
    // запуск Lampa, наши модули и экран источников Skaz — в полном прогоне и в части 1
    core: {
    if ((SHARD && SHARD.k !== 1) || ONLY) break core;
    const page = await newPage();
    // отпечатки сторонних скриптов (Skaz, byskaz): изменились — видно в отчёте
    page.on('response', async r => {
        const u = r.url();
        if (!/\.js(\?|$)/.test(u) || u.startsWith(base) || !/skaz|byskaz/.test(u)) return;
        try { const b = await r.body(); report.skazScripts[u.split('?')[0]] = crypto.createHash('sha256').update(b).digest('hex').slice(0, 16); } catch (e) {}
    });

    process.stderr.write('[smoke] полный прогон: ожидание меню Lampa (до 2 минут), затем проверки по очереди\n');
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
    } // core
    // Разделы полного прогона: [имя, примерное время в секундах (замер 2026-12-05 — только для раскладки по частям), запуск].
    const SECTIONS = [];
    for (const st of ['kinozal', 'podborki', 'vitrina']) for (const [vw, vh] of [[1920, 1080], [1280, 720]]) SECTIONS.push(['homeStyle', 38, async () => {
        try { await homeStyle(st, vw, vh); } catch (e) { fail('стиль главной «' + st + '» ' + vw + '×' + vh + ': проверка упала: ' + e.message); }
    }]);
    for (const w of [1280, 1920]) SECTIONS.push(['streamRings', 57, () => streamRings(w)]);
    for (const w of [1280, 1920]) SECTIONS.push(['streamStyle', 54, async () => { try { await streamStyle(w); } catch (e) { fail('стиль «Стрим» ' + w + ': проверка упала: ' + e.message); } }]);
    for (const w of [1280, 1920]) SECTIONS.push(['streamQa', 191, async () => { try { await streamQa(w); } catch (e) { fail('«Стрим» (проверка тестировщика) ' + w + ': проверка упала: ' + e.message); } }]);
    for (const w of [1280, 1920]) SECTIONS.push(['streamSearchBack', 61, async () => { try { await streamSearchBack(w); } catch (e) { fail('«Стрим»: поиск → фильм → Назад ' + w + ': проверка упала: ' + e.message); } }]);
    for (const w of [1280, 1920]) SECTIONS.push(['streamSmooth', 30, async () => { try { await streamSmooth(w); } catch (e) { fail('«Стрим» плавно ' + w + ': проверка упала: ' + e.message); } }]);
    SECTIONS.push(['streamSmooth', 30, async () => { try { await streamSmooth(1280, true); } catch (e) { fail('«Стрим» плавно 1280 (слабый ТВ): проверка упала: ' + e.message); } }]);
    for (const w of [1280, 1920]) SECTIONS.push(['streamBudget', 41, async () => { try { await streamBudget(w); } catch (e) { fail('«Стрим» бюджет ' + w + ': проверка упала: ' + e.message); } }]);
    for (const w of [1280, 1920]) SECTIONS.push(['streamRail', 68, async () => { try { await streamRail(w); } catch (e) { fail('«Стрим» полоса ' + w + ': проверка упала: ' + e.message); } }]);
    for (const w of [1920, 1280]) SECTIONS.push(['streamTopnav', 52, async () => { try { await streamTopnav(w); } catch (e) { fail('«Стрим» меню сверху ' + w + ': проверка упала: ' + e.message); } }]);
    for (const w of [1280, 1920]) SECTIONS.push(['streamScreens', 138, async () => { try { await streamScreens(w); } catch (e) { fail('«Стрим» экраны ' + w + ': проверка упала: ' + e.message); } }]);
    for (const w of [1280, 1920]) SECTIONS.push(['streamLight', 31, async () => { try { await streamLight(w); } catch (e) { fail('«Стрим» лёгкая карточка ' + w + ': проверка упала: ' + e.message); } }]);
    for (const w of [1280, 1920]) SECTIONS.push(['streamCardGap', 28, async () => { try { await streamCardGap(w); } catch (e) { fail('«Стрим» карточка без пустой полосы ' + w + ': проверка упала: ' + e.message); } }]);
    for (const sty of ['', 'stream']) for (const w of [1280, 1920]) SECTIONS.push(['chronoCheck', 55, async () => { try { await chronoCheck(sty, w); } catch (e) { fail('«Хронология» ' + (sty || 'lampa') + ' ' + w + ': проверка упала: ' + e.message); } }]);
    for (const sty of ['', 'stream']) for (const w of [1280, 1920]) SECTIONS.push(['turkCheck', 56, async () => { try { await turkCheck(sty, w); } catch (e) { fail('«Турецкие сериалы» ' + (sty || 'lampa') + ' ' + w + ': проверка упала: ' + e.message); } }]);
    SECTIONS.push(['postersDeadMirror', 7, async () => { try { await postersDeadMirror(); } catch (e) { fail('постеры: проверка упала: ' + e.message); } }]);
    const mine = ONLY ? SECTIONS.filter(x => ONLY.includes(x[0])) : shardPick(SECTIONS, SHARD);
    if (ONLY && !mine.length) { console.error('--sections: нет таких разделов; есть: ' + SECTIONS.map(x => x[0]).filter((x, i, a) => a.indexOf(x) === i).join(', ')); process.exit(2); }
    if (SHARD) process.stderr.write('[smoke] часть ' + SHARD.k + '/' + SHARD.n + ': ' + (SHARD.k === 1 ? 'запуск Lampa + Skaz, ' : '') + mine.map(x => x[0]).filter((x, i, a) => a.indexOf(x) === i).join(', ') + '\n');
    for (const x of mine) await x[2]();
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
