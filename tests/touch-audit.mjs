// Проверка сенсорных экранов и мелочей аудита 2026-12-19: экран «Источник» (последняя строка над нижней панелью телефона,
// подсказка без кнопок пульта), сообщение ядра на «Караоке» (не на кнопках «Петь»/«Очистить»), цели касания ≥ 44 px на
// планшете и у нижней панели ядра. Запуск: node tests/touch-audit.mjs   (TOUCH_OUT=папка, TOUCH_MODES=phone:390x844,…)
// Режимы: tv, pc (мышь), phone (касание, UA телефона), tablet (касание, UA планшета), pctouch (ПК с сенсорным экраном).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src');
const OUT = path.resolve(process.env.TOUCH_OUT || 'C:/tztmp/touch-audit-out');
const TV_UA = 'Mozilla/5.0 (SMART-TV; Linux; Tizen 6.5) AppleWebKit/537.36 (KHTML, like Gecko) 85.0.4183.93/6.5 TV Safari/537.36';
const PHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
const TABLET_UA = 'Mozilla/5.0 (Linux; Android 13; SM-X200) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
const TYPES = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff': 'font/woff', '.woff2': 'font/woff2', '.lampa': 'application/json' };
fs.mkdirSync(OUT, { recursive: true });
const server = http.createServer((req, res) => {
    try {
        const p = path.resolve(ROOT, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname));
        const rel = path.relative(ROOT, p);
        if (rel.startsWith('..') || path.isAbsolute(rel) || !fs.existsSync(p) || !fs.statSync(p).isFile()) { res.writeHead(404); res.end(); return; }
        res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' });
        fs.createReadStream(p).pipe(res);
    } catch { res.writeHead(400); res.end(); }
});
const DEFAULT = 'tv:1920x1080,tv:1280x720,pc:1920x1080,pc:1024x768,phone:390x844,phone:320x568,tablet:1024x768,tablet:768x1024,pctouch:1024x768';
const modes = (process.env.TOUCH_MODES || DEFAULT).split(',').map(s => { const m = /^(tv|pc|phone|tablet|pctouch):(\d+)x(\d+)$/.exec(s.trim()); if (!m) throw new Error('Bad mode ' + s); return [m[1], +m[2], +m[3]]; });
const only = (process.env.TOUCH_ONLY || '').split(',').map(s => s.trim()).filter(Boolean);
const want = s => !only.length || only.includes(s);
const report = [], problems = [], innerW = w => w;
const say = (ok, mode, text, extra) => { const line = (ok ? 'ok   ' : 'FAIL ') + mode + ' ' + text + (extra ? ' ' + JSON.stringify(extra) : ''); console.log(line); report.push(line); if (!ok) problems.push(line); };

/** Цели касания меньше 44 px среди видимых на экране (в окне просмотра, не перекрытые прокруткой). */
const smallTaps = sel => {
    const out = [];
    for (const e of document.querySelectorAll(sel || '.selector,button,a,[role="button"],.navigation-bar__item')) {
        const r = e.getBoundingClientRect();
        if (!(r.width && r.height) || r.bottom <= 0 || r.top >= innerHeight || r.right <= 0 || r.left >= innerWidth) continue;
        let hidden = false;
        for (let p = e; p; p = p.parentElement) { const s = getComputedStyle(p); if (s.display === 'none' || s.visibility !== 'visible' || +s.opacity === 0) { hidden = true; break; } }
        if (hidden) continue;
        const top = document.elementFromPoint(Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2)), Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2)));
        if (!top || !(e === top || e.contains(top) || top.contains(e))) continue;
        if (r.width < 43.99 || r.height < 43.99) out.push({ c: (e.className || '').toString().replace(/\s+/g, '.').slice(0, 60), t: (e.textContent || '').trim().slice(0, 16), w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10 });
    }
    return out;
};

let browser;
try {
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    const base = `http://127.0.0.1:${server.address().port}/`;
    browser = await chromium.launch();
    for (const [mode, w, h] of modes) {
        const tag = `${mode}-${w}x${h}`, touch = mode === 'phone' || mode === 'tablet' || mode === 'pctouch';
        const context = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, locale: 'ru-RU',
            ...(mode === 'tv' ? { userAgent: TV_UA } : {}),
            ...(mode === 'phone' ? { userAgent: PHONE_UA, isMobile: true, hasTouch: true } : {}),
            ...(mode === 'tablet' ? { userAgent: TABLET_UA, isMobile: true, hasTouch: true } : {}),
            ...(mode === 'pctouch' ? { hasTouch: true } : {}) });
        const page = await context.newPage();
        page.setDefaultTimeout(15000);
        await page.addInitScript(() => {
            localStorage.setItem('bs_gh_update', 'false'); localStorage.setItem('bs_look_asked', '1'); localStorage.setItem('bs_beta', 'true');
            localStorage.setItem('bs_home_style', 'stream'); localStorage.removeItem('bs_upd');
        });
        const shot = name => page.screenshot({ path: path.join(OUT, `${tag}-${name}.png`) }).catch(() => {});
        const home = async () => {
            await page.goto(base + 'index.html', { waitUntil: 'domcontentloaded' });
            await page.waitForFunction(() => window.Lampa?.Activity && document.querySelector('.activity--active .bs-sh__panel') && document.querySelector('.activity--active .card'), null, { timeout: 60000 });
            await page.waitForTimeout(1500);
        };
        const step = async (name, f) => { if (!want(name)) return; try { await f(); } catch (e) { say(false, tag, name + ': ' + String(e.message).split('\n')[0]); await shot(name + '-error'); } };
        try {
            await step('home', async () => {
                await home();
                const cls = await page.evaluate(() => ({ body: document.body.className.split(/\s+/).filter(c => /^bs-tn|touch|mobile/.test(c)).join(' '), coarse: matchMedia('(pointer:coarse)').matches, hover: matchMedia('(hover:hover)').matches }));
                console.log('     ' + tag + ' классы: ' + JSON.stringify(cls));
                await shot('home');
                if (touch) { const t = await page.evaluate(smallTaps); say(!t.length, tag, 'главная: цели касания ≥ 44 px', t.slice(0, 12)); }
                const nav = await page.evaluate(() => [...document.querySelectorAll('.navigation-bar__item')].map(e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width && s.display !== 'none' ? { w: Math.round(r.width), h: Math.round(r.height), t: e.textContent.trim().slice(0, 10) } : null; }).filter(Boolean));
                if (nav.length) say(nav.every(n => n.w >= 44 && n.h >= 44), tag, 'нижняя панель ядра: пункты ≥ 44 px', nav);
            });
            await step('movie', async () => {
                await home();
                await page.evaluate(() => Lampa.Activity.push({ url: '', page: 1, component: 'full', id: 550, method: 'movie', source: 'tmdb', card: { id: 550, title: 'Бойцовский клуб', source: 'tmdb' } }));
                await page.locator('.activity--active .bs-sf').first().waitFor({ state: 'visible', timeout: 20000 });
                await page.waitForTimeout(2500);
                await shot('movie');
                if (touch) { const t = await page.evaluate(smallTaps); say(!t.length, tag, 'экран фильма: цели касания ≥ 44 px', t.slice(0, 12)); }
            });
            await step('source', async () => {
                await home();
                await page.evaluate(() => Lampa.Activity.push({ url: '', page: 1, title: 'Источник', component: 'bs_stream_source', card: { id: 550, title: 'Бойцовский клуб', source: 'tmdb' } }));
                await page.locator('.activity--active .bs-sx').first().waitFor({ state: 'visible', timeout: 20000 });
                await page.waitForTimeout(1200);
                await shot('source');
                // до конца: колесом / пальцем — как человек (прокрутка самого экрана)
                await page.evaluate(() => { const e = document.querySelector('.activity--active .bs-sx'); e.scrollTop = e.scrollHeight; for (const s of e.querySelectorAll('*')) if (s.scrollHeight > s.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(s).overflowY)) s.scrollTop = s.scrollHeight; });
                await page.waitForTimeout(400);
                await shot('source-end');
                const m = await page.evaluate(() => {
                    const box = document.querySelector('.activity--active .bs-sx'), nav = document.querySelector('.navigation-bar');
                    const rows = box.querySelectorAll('.bs-sx__src'), last = rows[rows.length - 1], hint = box.querySelector('.bs-se__hint'), note = box.querySelector('.bs-sx__note');
                    const nr = nav && getComputedStyle(nav).display !== 'none' ? nav.getBoundingClientRect() : null, vis = e => { if (!e) return null; const r = e.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), h: Math.round(r.height), w: Math.round(r.width) }; };
                    const navTop = nr && nr.height && nr.width > innerWidth / 2 && nr.top < innerHeight ? Math.round(nr.top) : innerHeight;
                    return { rows: rows.length, last: vis(last), hint: hint ? hint.textContent : '', hintBox: vis(hint), note: vis(note), navTop, H: innerHeight };
                });
                say(m.rows > 0, tag, 'источник: строки есть', { rows: m.rows });
                if (m.last) say(m.last.bottom <= m.navTop && m.last.top >= 0, tag, 'источник: последняя строка целиком над нижней панелью после прокрутки до конца', { last: m.last, navTop: m.navTop });
                if (m.note) say(m.note.bottom <= m.navTop, tag, 'источник: текст под озвучкой (последний на экране) целиком над нижней панелью', { note: m.note, navTop: m.navTop });
                if (m.note) say(m.note.w >= Math.min(300, innerW(w) * .6), tag, 'источник: правая часть не сжата (текст шире 300 px или 60 % окна)', { note: m.note });
                if (touch && mode !== 'pctouch') say(!/ОК|↑↓|вправо|Назад —/.test(m.hint), tag, 'источник: подсказка без кнопок пульта', { hint: m.hint });
                if (mode === 'tv') say(/ОК|Назад/.test(m.hint), tag, 'источник: на ТВ подсказка про пульт — как была', { hint: m.hint });
                if (touch) { const t = await page.evaluate(smallTaps); say(!t.length, tag, 'источник: цели касания ≥ 44 px', t.slice(0, 12)); }
            });
            await step('source-ready', async () => {
                // источники «готовы» (подмена сведений, как в tests/source-hints.mjs): подсказка про включение
                await home();
                await page.evaluate(() => {
                    BSSources.sourcesInfo = () => [{ key: 'z01', name: 'Z01', on: true, loaded: true }, { key: 'online_mod', name: 'Online Mod', on: true, loaded: true }, { key: 'skaz', name: 'Skaz', on: true, loaded: true, skazLogin: true }];
                    Lampa.Activity.push({ url: '', page: 1, title: 'Источник', component: 'bs_stream_source', card: { id: 550, title: 'Бойцовский клуб', source: 'tmdb' } });
                });
                await page.locator('.activity--active .bs-sx .bs-sx__src').first().waitFor({ state: 'visible', timeout: 20000 });
                await page.waitForTimeout(1200);
                await shot('source-ready');
                const hint = await page.evaluate(() => (document.querySelector('.activity--active .bs-sx .bs-se__hint') || {}).textContent || '');
                if (mode === 'tv' || mode === 'pc') say(/ОК — смотреть из этого источника.*Назад — обратно/.test(hint), tag, 'источник готов: с пультом / клавиатурой подсказка прежняя', { hint });
                else say(hint === 'Нажмите на источник, чтобы смотреть из него', tag, 'источник готов: с касанием подсказка про нажатие', { hint });
            });
            await step('karaoke', async () => {
                await home();
                const tab = page.locator('.activity--active .bs-tab[data-tab="tab:sec_karaoke"]:visible').first();
                await tab.waitFor({ state: 'visible' });
                if (mode === 'tv') { await tab.evaluate(e => { Lampa.Controller.toggle('content'); Lampa.Controller.collectionSet(e.parentElement); Lampa.Controller.collectionFocus(e, e.parentElement); }); await page.keyboard.press('Enter'); }
                else if (touch) await tab.tap(); else await tab.click();
                await page.locator('.activity--active .bs-kar').first().waitFor({ state: 'visible', timeout: 20000 });
                await page.waitForTimeout(2500);
                await page.evaluate(() => Lampa.Noty.show('Lampa запущена'));
                await page.waitForTimeout(700);
                await shot('karaoke-toast');
                const k = await page.evaluate(() => {
                    const n = document.querySelector('.noty'), nr = n.getBoundingClientRect(), hit = [];
                    const on = /noty--visible/.test(n.className);
                    for (const e of document.querySelectorAll('.activity--active .bs-kar .selector,.activity--active .bs-kar__b,.activity--active .bs-kar button')) {
                        const r = e.getBoundingClientRect();
                        if (!(r.width && r.height) || r.bottom <= 0 || r.top >= innerHeight) continue;
                        if (r.left < nr.right && r.right > nr.left && r.top < nr.bottom && r.bottom > nr.top) hit.push({ c: (e.className || '').toString().slice(0, 50), t: (e.textContent || '').trim().slice(0, 14), x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) });
                    }
                    return { on, noty: { x: Math.round(nr.left), y: Math.round(nr.top), w: Math.round(nr.width), h: Math.round(nr.height) }, hit, W: innerWidth, H: innerHeight };
                });
                say(k.on, tag, 'караоке: сообщение ядра показано', k.noty);
                say(!k.hit.length, tag, 'караоке: сообщение ядра не закрывает кнопки и строки «Караоке»', { noty: k.noty, hit: k.hit.slice(0, 6) });
                say(k.noty.x >= 0 && k.noty.y >= 0 && k.noty.x + k.noty.w <= k.W && k.noty.y + k.noty.h <= k.H, tag, 'караоке: сообщение целиком на экране', k.noty);
                if (touch) { const t = await page.evaluate(smallTaps); say(!t.length, tag, 'караоке: цели касания ≥ 44 px', t.slice(0, 12)); }
            });
            await step('movies', async () => {
                if (!touch && mode !== 'pc') return;
                await home();
                await page.evaluate(() => Lampa.Activity.push({ url: 'movie', page: 1, component: 'category', source: 'tmdb', title: 'Фильмы' }));
                await page.locator('.activity--active .card').first().waitFor({ state: 'visible', timeout: 20000 });
                await page.waitForTimeout(2000);
                await shot('movies');
                if (touch) { const t = await page.evaluate(smallTaps); say(!t.length, tag, '«Фильмы»: цели касания ≥ 44 px', t.slice(0, 12)); }
            });
        } finally { await context.close().catch(() => {}); }
    }
} catch (e) { console.log('ERROR ' + (e.stack || e)); process.exitCode = 1; }
finally {
    fs.writeFileSync(path.join(OUT, 'touch-audit.txt'), report.join('\n') + '\n');
    console.log(problems.length ? '\n' + problems.length + ' проблем(ы)' : '\nвсё в порядке');
    if (problems.length) process.exitCode = 1;
    if (browser) await browser.close();
    await new Promise(r => server.close(r));
}
