// «Назад» после нескольких фильмов из «Хронологии» (владелец, ТВ 2.4.93: «Ёлки» 1 → 2 → 3, «Назад» — главная не
// возвращается, сразу вопрос «Выйти?»). Главная → карточка → «Хронология» → фильм → (плеер) → Назад → фильм … три раза,
// потом «Назад» по одному: каждое — на шаг назад, до главной; вопрос «Выйти?» — только с главной.
//   node tests/chrono-back.mjs [--style stream|lampa] [--width 1280] [--variant film|next|again] [--card 57809 (Ёлки)]
//     [--watch — настоящая «Смотреть» с источником] [--fast <мс> — быстрые «Назад»] [--cpu 6] [--pages 1..5 — «Сохранение
//     страниц» ядра] [--shot <папка>] [--verbose]     (BS_UA=tv — как на ТВ)
// Варианты: film — ОК на фильме схемы; next — «Следующий»; again — с карточки фильма снова «Хронология» (стек > 5, ядро
// архивирует нижние экраны и пересоздаёт их на «Назад»). 2026-12-28: в Chromium все варианты проходят — ошибка владельца
// здесь не воспроизвелась (см. отчёт в fix/chrono-back).
// Выход 0 — всё хорошо, 1 — поломка, 3 — сеть (TMDB/CUB) не ответила.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src');
const arg = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };
const CARD = +arg('--card', 11);
const VERBOSE = process.argv.includes('--verbose'), WATCH = process.argv.includes('--watch');
const TYPES = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
    const p = path.normalize(path.join(ROOT, decodeURIComponent(req.url.split('?')[0])));
    if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' });
    fs.createReadStream(p).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch();
const TV_UA = 'Mozilla/5.0 (SMART-TV; Linux; Tizen 6.5) AppleWebKit/537.36 (KHTML, like Gecko) 85.0.4183.93/6.5 TV Safari/537.36';
const problems = [], log = [];
const fail = t => problems.push(t);
const say = (...a) => { if (VERBOSE) console.error(...a); };

async function run(style, width, variant) {
    const height = width === 1920 ? 1080 : 720, name = (style || 'lampa') + ' ' + width + ' ' + variant;
    const ctx = await browser.newContext(Object.assign({ viewport: { width, height }, locale: 'ru-RU' }, process.env.BS_UA === 'tv' ? { userAgent: TV_UA } : {}));
    const page = await ctx.newPage();
    const errs = [], steps = [], backs = [];
    page.on('pageerror', e => errs.push(String(e.message)));
    try {
        await page.addInitScript(s => { try { localStorage.setItem('bs_gh_update', 'false'); localStorage.setItem('bs_look_asked', '1'); if (!sessionStorage.getItem('cb_init')) { sessionStorage.setItem('cb_init', '1'); if (s.style) localStorage.setItem('bs_home_style', s.style); else localStorage.removeItem('bs_home_style'); if (s.pages) localStorage.setItem('pages_save_total', s.pages); } } catch (e) {} }, { style, pages: arg('--pages', '') });
        await page.goto(base + 'index.html');
        const up = await page.waitForFunction(() => window.Lampa && Lampa.Activity && Lampa.Activity.active && window.BSChrono && document.querySelectorAll('.activity--active .card').length > 3, null, { timeout: 90000 }).then(() => true, () => false);
        if (!up) return 'net';
        await page.waitForTimeout(3000);
        if (arg('--cpu', '')) { const cdp = await ctx.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: +arg('--cpu') }); }
        // счётчик вопроса «Выйти?» (ядро: backward при одном экране) и стек экранов
        await page.evaluate(() => {
            window.__cb = { out: 0 };
            Lampa.Activity.listener.follow('backward', e => { if (e.count == 1) window.__cb.out++; });
        });
        const st = () => page.evaluate(() => {
            const all = Lampa.Activity.all() || [];
            return { stack: all.map(a => a.component + (a.card && a.card.id ? ':' + a.card.id : '') + (a.activity ? '' : '(arch)')),
                ctrl: (Lampa.Controller.enabled() || {}).name, out: window.__cb.out, player: !!(Lampa.Player.opened && Lampa.Player.opened()),
                select: !!document.querySelector('.selectbox, body.selectbox--open') && document.body.classList.contains('selectbox--open'),
                focus: (() => { const f = document.querySelector('.activity--active .selector.focus'); return f ? (f.getAttribute('data-id') || f.textContent.trim().slice(0, 30)) : ''; })() };
        });
        const key = async (k, ms) => { await page.keyboard.press(k); await page.waitForTimeout(ms || 1200); return st(); };
        const s0 = await st();
        say(name, 'home', JSON.stringify(s0));
        // карточка «Звёздных войн» с главной (как ОК на карточке)
        await page.evaluate(CARD => Lampa.Activity.push({ url: '', component: 'full', id: CARD, method: 'movie', card: { id: CARD, title: 'x', source: 'tmdb' }, source: 'tmdb' }), CARD);
        const card = await page.waitForFunction(() => !!document.querySelector('.activity--active .bs-chrono-btn'), null, { timeout: 25000 }).then(() => true, () => false);
        if (!card) return 'net';
        await page.waitForTimeout(2500);
        const pressChrono = async () => {
            if (!await page.waitForFunction(() => !!document.querySelector('.activity--active .bs-chrono-btn'), null, { timeout: 25000 }).then(() => true, () => false)) return false;
            await page.waitForTimeout(1500);
            await page.evaluate(() => { const b = document.querySelector('.activity--active .bs-chrono-btn'); Lampa.Controller.collectionFocus(b, b.parentNode); });
            await page.waitForTimeout(400);
            await page.keyboard.press('Enter');
            return page.waitForFunction(() => document.querySelectorAll('.activity--active .bs-chr__node').length > 1, null, { timeout: 30000 }).then(() => true, () => false);
        };
        if (!await pressChrono()) return 'net';
        await page.waitForTimeout(1500);
        const ids = await page.evaluate(() => [...document.querySelectorAll('.activity--active .bs-chr__node:not(.bs-chr__node--soon):not(.bs-chr__node--here)')].map(e => e.getAttribute('data-id')).slice(0, 3));
        say(name, 'films', ids.join(','));
        for (let i = 0; i < 3; i++) {
            // ОК на фильме i (или «Следующий»)
            if (variant === 'next') {
                const has = await page.evaluate(() => { const b = document.querySelector('.activity--active .bs-chr__mode--next'); if (!b) return false; Lampa.Controller.collectionFocus(b, document.querySelector('.activity--active .bs-chr')); return true; });
                if (!has) { fail(name + ': нет кнопки «Следующий»'); break; }
            } else await page.evaluate(id => { const n = document.querySelector('.activity--active .bs-chr__node[data-id="' + id + '"]'); Lampa.Controller.collectionFocus(n, document.querySelector('.activity--active .bs-chr')); }, ids[i]);
            await page.waitForTimeout(400);
            let o = await key('Enter', 5000);
            steps.push('film' + (i + 1) + ' ' + o.stack.join(' > '));
            if (WATCH) {
                // настоящая «Смотреть»: источник, заставка, плеер
                await page.evaluate(() => { const a = document.querySelector('.activity--active'), w = [...a.querySelectorAll('.full-start-new__buttons .bs-sf-play, .full-start-new__buttons .bs-watch, .full-start-new__buttons .button--play')].find(e => e.offsetParent); if (w) Lampa.Controller.collectionFocus(w, w.parentNode); });
                await page.waitForTimeout(400);
                await page.keyboard.press('Enter');
                const pl = await page.waitForFunction(() => Lampa.Player.opened && Lampa.Player.opened(), null, { timeout: 60000 }).then(() => true, () => false);
                o = await st();
                steps.push('watch player=' + pl + ' ' + o.stack.join(' > ') + ' ctrl=' + o.ctrl);
                await page.waitForTimeout(4000);
            } else
            // «посмотрел»: плеер открыли и закрыли, фильм — досмотрен (метка Lampa 100 %)
            await page.evaluate(() => {
                const a = Lampa.Activity.active(), c = a.card || {};
                try { const h = Lampa.Utils.hash([c.original_title || c.title].join('')); Lampa.Timeline.update({ hash: h, percent: 100, time: 6000, duration: 6000 }); } catch (e) {}
                try { Lampa.Player.play({ title: c.title || 'x', url: 'data:video/mp4;base64,AAAA' }); } catch (e) {}
            });
            await page.waitForTimeout(1500);
            o = await key('Escape', 1500);
            if (o.player) o = await key('Escape', 1500);
            if (o.player) o = await key('Escape', 1500);
            steps.push('after player ' + o.stack.join(' > ') + ' ctrl=' + o.ctrl);
            if (variant === 'again') { if (!await pressChrono()) { fail(name + ': «Хронология» с карточки фильма не открылась (' + (await st()).stack.join(' > ') + ')'); break; } await page.waitForTimeout(1500); o = await st(); }
            else o = await key('Escape', 2000);           // назад на «Хронологию»
            steps.push('back ' + o.stack.join(' > ') + ' ctrl=' + o.ctrl);
            if (o.stack[o.stack.length - 1].indexOf('bs_chrono') !== 0) fail(name + ': после фильма ' + (i + 1) + ' «Назад» — не «Хронология» (' + o.stack.join(' > ') + ')');
        }
        // теперь «Назад» по одному
        if (arg('--fast', '')) {
            // быстро, как пультом: каждое нажатие — ровно один шаг назад
            const ms = +arg('--fast'), s1 = await st(), seen = [];
            for (let i = 0; i < s1.stack.length - 1; i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(ms); seen.push((await st()).stack.length); }
            await page.waitForTimeout(2500);
            const s2 = await st();
            backs.push('fast ' + s1.stack.length + ' -> ' + seen.join(',') + ' final ' + s2.stack.join(' > ') + ' ctrl=' + s2.ctrl + ' out=' + s2.out);
            if (s2.stack.length !== 1 || s2.out) fail(name + ': ' + (s1.stack.length - 1) + ' быстрых «Назад» — не главная (' + s2.stack.join(' > ') + ', «Выйти?» ' + s2.out + ')');
            return 'ok';
        }
        let prev = await st();
        for (let i = 0; i < 14; i++) {
            const o = await key('Escape', 1500);
            backs.push(o.stack.join(' > ') + ' ctrl=' + o.ctrl + ' out=' + o.out + (o.select ? ' SELECT' : ''));
            if (o.out > 0 || o.select) {
                if (prev.stack.length > 1) fail(name + ': «Назад» — вопрос «Выйти?»/окно, хотя экранов ещё ' + prev.stack.length + ' (' + prev.stack.join(' > ') + ')');
                break;
            }
            if (o.stack.length === 1 && /^main/.test(o.stack[0])) { backs.push('HOME'); break; }
            if (o.stack.length >= prev.stack.length && o.ctrl === prev.ctrl) { fail(name + ': «Назад» ничего не сделал (' + o.stack.join(' > ') + ', ' + o.ctrl + ')'); break; }
            prev = o;
        }
        const last = await st();
        if (arg('--shot', '')) await page.screenshot({ path: arg('--shot') + '/' + name.replace(/ /g, '_') + '.png' });
        last.home = await page.evaluate(() => { const a = document.querySelector('.activity--active'); return a ? { cls: a.className, bill: !!a.querySelector('.bs-bill, .bs-sh, [class*="bs-home"]'), vis: a.getBoundingClientRect().width, menu: document.body.classList.contains('menu--open') } : null; });
        backs.push('final ' + JSON.stringify(last));
        if (!(last.stack.length === 1 && /^main/.test(last.stack[0]))) fail(name + ': «Назад» не дошёл до главной (' + last.stack.join(' > ') + ')');
        return 'ok';
    } finally { log.push({ name, steps, backs, errs: errs.slice(0, 5) }); await ctx.close(); }
}

const styles = arg('--style', '') ? [arg('--style') === 'lampa' ? '' : arg('--style')] : ['stream', ''];
const widths = [+arg('--width', 1280)];
const variants = arg('--variant', '') ? [arg('--variant')] : ['film', 'next', 'again'];
let net = 0;
for (const s of styles) for (const w of widths) for (const v of variants) {
    try { if (await run(s, w, v) === 'net') { net++; console.error('сеть: ' + s + ' ' + w + ' ' + v + ' — не проверено'); } }
    catch (e) { fail((s || 'lampa') + ' ' + w + ' ' + v + ': проверка упала: ' + e.message); }
}
await browser.close(); server.close();
console.log(JSON.stringify({ ok: !problems.length, problems, log }, null, 1));
process.exit(problems.length ? 1 : net ? 3 : 0);
