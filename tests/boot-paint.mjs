// BUG-005: белый экран при (пере)загрузке страницы. Файлы стилей стояли в <head> и держали первый кадр, пока не придут:
// сайт берёт их с jsDelivr, медленный ответ = белый экран на всё это время (замер: стили через 5 с — 5 с белого).
// Теперь файлы стилей стоят там же, в <head> (порядок каскада прежний), но с media="print" — кадр и скрипты не держат;
// пришли — media="all". Тёмный фон и «Загрузка…» — в самой странице; ядро Lampa ждёт стили (loader.js, bsLookGate).
//
//   node tests/boot-paint.mjs   — выход 0: всё в порядке; 1: есть провал
//   1) стили отвечают через 3 с: первый кадр — раньше 1 с, фон тёмный, «Загрузка…» на экране, скрипты уже работают, а ядро
//      Lampa не запущено; после запуска — «Загрузки…» нет, стили применены, порядок стилей на странице тот же, что у
//      прежней страницы (v2.4.68, из git) — в обоих видах;
//   2) стили не отвечают совсем: через 15 с Lampa запускается без них, зависшим файлам — событие error (по нему сайт
//      уходит с jsDelivr на свою копию);
//   3) прежняя страница из установленного пакета с новым loader.js: запуск не ждёт;
//   4) ни сервер Lampa, ни app.js не отвечают: через 6 с — «Сервер Lampa не отвечает», потом карточка «Не удалось
//      запустить Lampa» с кнопкой «Повторить»; OK перезагружает страницу один раз.
//
// Отдельный файл: в общий прогон browser-smoke.mjs не входит.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src');
const CSS_DELAY = 3000;
// прежняя страница (стили в <head> обычными ссылками) — последний выпуск, где она была такой
let OLD = '';
try { OLD = execFileSync('git', ['show', 'v2.4.68:src/index.html'], { cwd: ROOT, encoding: 'utf8' }); } catch (e) {}
const TYPES = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg' };
const server = http.createServer((req, res) => {
    const u = decodeURIComponent(req.url.split('?')[0]);
    if (u === '/index-old.html' && OLD) { res.writeHead(200, { 'Content-Type': 'text/html', 'Cache-Control': 'no-store' }); return res.end(OLD); }
    const p = path.normalize(path.join(ROOT, u));
    if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
    const send = () => { res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); fs.createReadStream(p).pipe(res); };
    if (path.extname(p) === '.css' && server.css === 'hang') return;                 // не отвечаем совсем
    // медленный — первый ответ на каждый файл (как первая загрузка с CDN); повторный запрос того же файла (loader.js, bsCssKeep) —
    // сразу, как из кеша браузера: иначе bsCssKeep не дождётся своей ссылки за 1,5 с и стили Lampa перекачает ядро
    if (path.extname(p) === '.css' && server.css === 'slow' && !server.seen[u]) { server.seen[u] = 1; setTimeout(send, CSS_DELAY); } else send();
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}/`, URL0 = BASE + 'index.html';
const browser = await chromium.launch();
let bad = 0;
const t = (name, ok, info) => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + name + (info !== undefined ? ' — ' + info : '')); };
const ctxNew = async (look) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'ru-RU' });
    await ctx.addInitScript(l => { try { localStorage.setItem('bs_gh_update', 'false'); localStorage.removeItem('bs_upd'); localStorage.setItem('bs_look_asked', '1');
        if (l === 'stream') { localStorage.setItem('bs_beta', 'true'); localStorage.setItem('bs_home_style', 'stream'); } } catch (e) {}
        window.__linkErr = []; window.addEventListener('error', e => { const el = e.target; if (el && el.tagName === 'LINK') window.__linkErr.push(String(el.getAttribute('href'))); }, true); }, look);
    return ctx;
};
// порядок стилей на странице: для каждого из четырёх файлов — какие стили стоят в документе раньше него
const order = () => {
    const css = ['jquery.scrollbar.css', 'style.css', 'app.css', 'bs.css'], before = {}, seen = [];
    [].forEach.call(document.querySelectorAll('link[rel="stylesheet"], style'), el => {
        if (el.tagName === 'STYLE' && /#bs-pre/.test(el.textContent)) return;                     // правила самой страницы (новые) — не в счёт
        const name = el.tagName === 'LINK' ? String(el.getAttribute('href')).split('?')[0].split('/').pop() : 'style#' + (el.id || el.textContent.length);
        if (css.indexOf(name) >= 0 && !before[name]) before[name] = seen.slice().sort();
        seen.push(name);
    });
    const media = [].map.call(document.querySelectorAll('link[rel="stylesheet"]'), l => l.media || 'all');
    return { before, total: seen.length, media, inHead: [].filter.call(document.head.querySelectorAll('link[rel="stylesheet"]'), l => !!l.sheet).length };
};
try {
    // 1) медленные стили
    for (const look of ['classic', 'stream']) {
        server.css = 'slow'; server.seen = {};
        let ctx = await ctxNew(look), page = await ctx.newPage();
        const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 160)));
        await page.goto(URL0, { waitUntil: 'commit' });
        await page.waitForTimeout(2000);                                  // стили ещё не пришли (3 с)
        const early = await page.evaluate(() => {
            const fp = performance.getEntriesByType('paint').filter(e => e.name === 'first-paint')[0], pre = document.getElementById('bs-pre');
            return { fp: fp ? Math.round(fp.startTime) : -1, bg: getComputedStyle(document.body).backgroundColor, html: getComputedStyle(document.documentElement).backgroundColor,
                pre: pre ? pre.textContent : '', op: pre ? +getComputedStyle(pre).opacity : 0, sheets: [].filter.call(document.querySelectorAll('link[rel=stylesheet]'), l => l.sheet).length,
                scripts: !!(window.jQuery && window.BSBoot && typeof window.bsStatus === 'function'), core: !!window.Lampa, wait: /bs-css-wait/.test(document.documentElement.className),
                boot: [].map.call(document.querySelectorAll('.bs-boot, .welcome, #app'), el => getComputedStyle(el).visibility).join() };
        });
        const L = look + ', медленные стили: ';
        t(L + 'первый кадр раньше 1 с (было — только вместе со стилями)', early.fp >= 0 && early.fp < 1000, early.fp + ' мс');
        t(L + 'фон страницы тёмный без файлов стилей; у <html> своего фона нет (фон холста, как раньше, от body)', early.bg === 'rgb(29, 31, 32)' && early.sheets === 0 && early.html === 'rgba(0, 0, 0, 0)', early.bg + ', стилей загружено: ' + early.sheets + ', html: ' + early.html);
        t(L + 'на экране «Загрузка…», остальное скрыто', early.pre === 'Загрузка…' && early.op > 0.5 && early.wait && !/visible/.test(early.boot), early.pre + ' / ' + early.op + ' / ' + early.boot);
        t(L + 'скрипты стили не ждут (модули уже загружены), а ядро Lampa — ждёт', early.scripts && !early.core, JSON.stringify({ scripts: early.scripts, core: early.core }));
        await page.waitForFunction(() => window.appready, null, { timeout: 90000 });
        await page.waitForTimeout(6000);
        const late = await page.evaluate(() => ({ pre: !!document.getElementById('bs-pre'), sheets: document.styleSheets.length, bg: getComputedStyle(document.body).backgroundColor,
            wait: /bs-css-wait/.test(document.documentElement.className), app: getComputedStyle(document.getElementById('app')).visibility, print: document.querySelectorAll('link[media="print"]').length }));
        t(L + 'после запуска Lampa «Загрузка…» убрана, стили применены', !late.pre && late.sheets >= 4 && !late.wait && late.app === 'visible' && late.print === 0, JSON.stringify(late));
        t(L + 'ошибок скриптов нет', errs.length === 0, errs.join(' | '));
        const now = await page.evaluate(order);
        await ctx.close();
        // та же проверка на прежней странице: порядок должен совпасть
        server.css = '';
        ctx = await ctxNew(look); page = await ctx.newPage();
        await page.goto(BASE + 'index-old.html', { waitUntil: 'commit' });
        await page.waitForFunction(() => window.appready, null, { timeout: 90000 });
        await page.waitForTimeout(6000);
        const was = await page.evaluate(order);
        await ctx.close();
        t(look + ': прежняя страница (старый пакет) с новым loader.js запускается, как раньше', !!OLD && was.total > 4);
        t(look + ': порядок стилей тот же, что у прежней страницы: перед каждым из четырёх файлов — те же стили (ничего дописанного скриптами)',
            JSON.stringify(now.before) === JSON.stringify(was.before) && Object.keys(now.before).length === 4 && now.media.every(m => m === 'all'),
            JSON.stringify(now.before) + ' / было ' + JSON.stringify(was.before) + ' / всего стилей ' + now.total + ' и ' + was.total);
    }

    // 2) стили не отвечают совсем: 15 с — и запуск без них; зависшим файлам — событие error
    server.css = 'hang';
    let ctx = await ctxNew(), page = await ctx.newPage();
    const t0 = Date.now();
    await page.goto(URL0, { waitUntil: 'commit' });
    await page.waitForTimeout(12000);
    const mid = await page.evaluate(() => ({ core: !!window.Lampa, err: window.__linkErr.length }));
    await page.waitForFunction(() => !/bs-css-wait/.test(document.documentElement.className), null, { timeout: 10000 }).catch(() => {});
    const sec = Math.round((Date.now() - t0) / 1000);
    const hang = await page.evaluate(() => ({ err: window.__linkErr.slice(), wait: /bs-css-wait/.test(document.documentElement.className), print: document.querySelectorAll('link[media="print"]').length }));
    t('стили молчат: 12 с ждём (ядро не запущено, ошибок нет)', !mid.core && mid.err === 0, JSON.stringify(mid));
    t('стили молчат: через 15 с ожидание снято, всем четырём файлам — событие error (сайт по нему уходит на свою копию)', !hang.wait && hang.print === 0 && hang.err.length === 4 && sec >= 14 && sec <= 18, sec + ' с, ' + hang.err.join());
    await page.waitForFunction(() => window.Lampa, null, { timeout: 30000 }).then(() => t('стили молчат: ядро Lampa всё же запускается', true), () => t('стили молчат: ядро Lampa всё же запускается', false));
    await ctx.close();

    // 4) запуск сорвался: сервер Lampa и app.js не отвечают
    server.css = '';
    ctx = await ctxNew();
    await ctx.route(/byskaz\.ru|\/app\.js(\?|$)|\/app\.min\.js/, r => r.abort('failed'));
    page = await ctx.newPage();
    await page.goto(URL0, { waitUntil: 'commit' });
    await page.waitForFunction(() => /Сервер Lampa не отвечает/.test((document.querySelector('.bs-boot') || {}).textContent || ''), null, { timeout: 12000 }).then(
        () => t('сервер молчит: через несколько секунд написано, чего ждём', true), () => t('сервер молчит: через несколько секунд написано, чего ждём', false));
    const silent = await page.evaluate(() => (document.querySelector('.bs-boot__detail') || {}).textContent || '');
    t('сервер молчит: подробность — с заглавной буквы, без «я»', silent === 'Через несколько секунд запустится встроенная версия.', silent);
    await page.waitForSelector('#bs-retry', { timeout: 40000 }).catch(() => {});
    const card = await page.evaluate(() => ({ txt: (document.querySelector('.bs-boot') || {}).textContent || '', retry: !!document.getElementById('bs-retry'), pre: !!document.getElementById('bs-pre'),
        vis: document.querySelector('.bs-boot') ? getComputedStyle(document.querySelector('.bs-boot')).visibility : '' }));
    t('сбой запуска: карточка «Не удалось запустить Lampa» с кнопкой «Повторить»', /Не удалось запустить Lampa/.test(card.txt) && card.retry && !card.pre && card.vis === 'visible', card.txt.slice(0, 110));
    t('сбой запуска: в браузере — без «(OK на пульте)»', !/OK на пульте/.test(card.txt) && /нажмите «Повторить»\./.test(card.txt));
    let loads = 0; page.on('framenavigated', f => { if (f === page.mainFrame()) loads++; });
    await page.keyboard.press('ArrowDown');
    await page.waitForTimeout(1200);                                  // первая секунда после появления кнопки OK не считается
    t('сбой запуска: другие кнопки страницу не перезагружают', loads === 0);
    await page.keyboard.press('Enter'); await page.keyboard.press('Enter');
    await page.waitForTimeout(2500);
    t('сбой запуска: OK перезагружает страницу — один раз', loads === 1, 'перезагрузок: ' + loads);
    await ctx.close();
} catch (e) { bad++; console.log('FAIL исключение', e && e.stack); }
await browser.close();
server.close();
console.log(bad ? 'boot-paint: провалов — ' + bad : 'boot-paint: всё в порядке');
process.exit(bad ? 1 : 0);
