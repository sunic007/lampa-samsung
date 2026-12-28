// «Назад» после нескольких фильмов из «Хронологии» (владелец, ТВ 2.4.93: «Ёлки» 1 → 2 → 3, «Назад» — главная не
// возвращается, сразу вопрос «Выйти?»). Главная → карточка → «Хронология» → фильм → (плеер) → Назад → фильм … три раза,
// потом «Назад» по одному: каждое — на шаг назад, до главной; вопрос «Выйти?» — только с главной.
//   node tests/chrono-back.mjs [--style stream|lampa] [--width 1280] [--variant film|next|again] [--card 57809 (Ёлки)]
//     [--watch — настоящая «Смотреть» с источником] [--fast <мс> — быстрые «Назад»; чаще 350 мс часть глушится] [--cpu 6] [--pages 1..5 — «Сохранение
//     страниц» ядра] [--tab ny — начать с вкладки сервиса «Новый год»] [--rowcard [--row-title Ёлки] — карточка из ряда
//     вкладки пультом] [--home-backs N — дальше «Назад» на главной до «Выйти?»] [--shot <папка>] [--verbose]  (BS_UA=tv — как на ТВ)
//     [--mode refresh|held [--gaps 500,300] [--slow-net] [--no-guard — bs_back_guard=false, обе половины | --no-hook — без обёртки backward | --no-drop — без проглатывания
//     «Назад»]] — см. backMode; ошибка владельца:
//     BS_UA=tv node tests/chrono-back.mjs --style stream --tab ny --card 57809 --mode held --cpu 6
// Варианты: film — ОК на фильме схемы; next — «Следующий»; again — с карточки фильма снова «Хронология» (стек > 5, ядро
// архивирует нижние экраны и пересоздаёт их на «Назад»). 2026-12-28: в Chromium все варианты проходят — ошибка владельца
// здесь не воспроизвелась (см. отчёт в fix/chrono-back); так же с вкладки «Новый год» и карточки из её ряда (Ёлки 57809):
// главная [ny] → «Назад» → меню сверху → «Всё» → меню Lampa → «Выйти?».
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

// --mode refresh|held (владелец 2026-12-28, ТВ: вкладка «Новый год» → карточка из ряда → «Хронология», одно «Назад» —
// сразу «Выйти?»). Стек [главная, карточка, «Хронология»], потом синхронизация истории/закладок (state:changed favorite
// read — ядро помечает все экраны waite_refresh: экран стартует с голым контроллером 'content', back = Activity.backward,
// наш «Назад» главной не работает) и «Назад» пульта Samsung (keydown/keyup 10009):
//   refresh — нажатия через --gaps мс (по умолчанию 500,0,400,400: после второго — сразу ждать окно); нажатие на главную, ждущую
//             обновления, — ровно через 360 мс после её старта (после 350 мс проглатывания, до replace ядра через 400 мс): так
//             проверяется обёртка backward; нужно: был вызов backward ядра {n:1, main, waite:true} с пультом экрана
//             (голый 'content' или ещё прошлого экрана — ядро не всегда успевает сменить имя), пульт в конце — в меню сверху, экранов − 1 + 2 нажатия;
//   held    — зажатое «Назад»: keydown, повторы repeat:true каждые 110 мс ~1 с, keyup.
// Нужно: «Выйти?» (backward ядра при одном экране) не появляется — на главной «Стрима» с меню сверху «Назад» ведёт в
// меню; одно нажатие (с его повторами) — не больше одного экрана назад. --slow-net — сеть 400 мс / 1,5 Мбит (CDP).
const MODE = arg('--mode', '');
async function backMode(page, ctx, name, st, steps, backs) {
    if (process.argv.includes('--slow-net')) {
        const cdp = await ctx.newCDPSession(page);
        await cdp.send('Network.enable');
        await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 400, downloadThroughput: 190000, uploadThroughput: 190000 });
    }
    // запись каждого вызова Lampa.Activity.backward: сколько экранов, чей пульт, верхний экран, ждёт ли обновления
    await page.evaluate(() => {
        const A = Lampa.Activity, orig = A.backward;
        window.__cb.calls = [];
        A.backward = function () {
            const all = A.all() || [], top = all[all.length - 1] || {};
            window.__cb.calls.push({ n: all.length, ctrl: (Lampa.Controller.enabled() || {}).name, top: top.component, waite: !!(top.activity && top.activity.waite_refresh) });
            return orig.apply(this, arguments);
        };
        window.__cb.startAt = 0;
        Lampa.Listener.follow('activity', e => { if (e && e.type === 'start') window.__cb.startAt = Date.now(); });
        window.__key = (type, code, rep) => {
            const e = new KeyboardEvent(type, { bubbles: true, cancelable: true, repeat: !!rep });
            Object.defineProperty(e, 'keyCode', { get: () => code });
            Object.defineProperty(e, 'which', { get: () => code });
            (document.activeElement || document.body).dispatchEvent(e);
            (window.__cb.keys = window.__cb.keys || []).push(type + ' ' + code + (rep ? ' rep' : '') + (e.defaultPrevented ? ' prevented' : '') + ' since=' + (Date.now() - window.__cb.startAt) + ' ctrl=' + (Lampa.Controller.enabled() || {}).name + ' n=' + (Lampa.Activity.all() || []).length);
        };
    });
    const s0 = await st();
    steps.push('start ' + s0.stack.join(' > ') + ' ctrl=' + s0.ctrl);
    // синхронизация после просмотра: ядро через 1 с помечает все экраны (активный обновляется сразу)
    await page.evaluate(() => Lampa.Listener.send('state:changed', { target: 'favorite', reason: 'read' }));
    await page.waitForTimeout(+arg('--settle', 2500));
    const s1 = await st();
    const marks = await page.evaluate(() => (Lampa.Activity.all() || []).map(a => a.component + ':' + !!(a.activity && a.activity.waite_refresh)));
    steps.push('after sync ' + s1.stack.join(' > ') + ' waite=' + marks.join(',') + ' ctrl=' + s1.ctrl);
    const press = async (hold) => {
        if (!hold) {
            await page.evaluate(() => { window.__key('keydown', 10009); setTimeout(() => window.__key('keyup', 10009), 80); });
            return;
        }
        await page.evaluate(() => new Promise(done => {
            window.__key('keydown', 10009);
            let i = 0;
            const t = setInterval(() => {
                if (++i > 9) { clearInterval(t); window.__key('keyup', 10009); return done(); }
                window.__key('keydown', 10009, true);
            }, 110);
        }));
    };
    let prev = s1, bad = 0;
    if (MODE === 'held') {
        await press(true);
        await page.waitForTimeout(2500);
        const o = await st();
        backs.push('held ' + prev.stack.length + ' -> ' + o.stack.length + ' ' + o.stack.join(' > ') + ' ctrl=' + o.ctrl + ' out=' + o.out);
        if (prev.stack.length - o.stack.length > 1) fail(name + ': зажатое «Назад» — ' + (prev.stack.length - o.stack.length) + ' экранов назад за одно нажатие (' + o.stack.join(' > ') + ')');
        if (o.stack.length === prev.stack.length) fail(name + ': зажатое «Назад» не сделало ничего (' + o.stack.join(' > ') + ')');
        if (o.out) fail(name + ': зажатое «Назад» — «Выйти?» (' + o.out + ')');
    } else {
        const gaps = String(arg('--gaps', '500,0,400,400')).split(',').map(Number);
        const total = s1.stack.length - 1 + 2;
        // вся очередь нажатий — в странице (вызовы page.evaluate при CPU ×6 сами по 100+ мс и проскакивали окно обновления):
        // нажатие, пока главная одна и ждёт обновления (waite_refresh), — ровно через 360 мс после её старта; иначе — сразу
        const seq = await page.evaluate(({ gaps, total }) => new Promise(done => {
            const A = Lampa.Activity, out = [];
            const fire = () => { window.__key('keydown', 10009); setTimeout(() => window.__key('keyup', 10009), 80); };
            const step = i => {
                if (i >= total) return done(out);
                const all = A.all() || [], a = all[all.length - 1];
                if (all.length === 1 && a && a.activity && a.activity.waite_refresh && Date.now() - window.__cb.startAt < 360) return setTimeout(() => step(i), 5);
                const at = Date.now() - window.__cb.startAt, waite = !!(all.length === 1 && a && a.activity && a.activity.waite_refresh);
                fire();
                setTimeout(() => {
                    const now = A.all() || [];
                    out.push({ i: i + 1, at, waite, gap: gaps[i % gaps.length], stack: now.map(x => x.component + (x.bs_svc ? '[' + x.bs_svc + ']' : '')), n: now.length, ctrl: (Lampa.Controller.enabled() || {}).name, out: window.__cb.out });
                    step(i + 1);
                }, gaps[i % gaps.length]);
            };
            step(0);
        }), { gaps, total });
        for (const o of seq) {
            backs.push('press ' + o.i + ' (через ' + o.at + ' мс после старта экрана' + (o.waite ? ', главная ждёт обновления' : '') + ') +' + o.gap + 'ms: ' + o.stack.join(' > ') + ' ctrl=' + o.ctrl + ' out=' + o.out);
            if (prev.stack.length - o.n > 1) { bad++; fail(name + ': одно «Назад» — ' + (prev.stack.length - o.n) + ' экранов назад (' + o.stack.join(' > ') + ')'); }
            prev = { stack: o.stack };
        }
        await page.waitForTimeout(2500);
    }
    const end = await st();
    const calls = await page.evaluate(() => window.__cb.calls);
    backs.push('backward calls ' + JSON.stringify(calls));
    backs.push('keys ' + JSON.stringify(await page.evaluate(() => window.__cb.keys)));
    backs.push('final ' + end.stack.join(' > ') + ' ctrl=' + end.ctrl + ' out=' + end.out);
    if (end.out) fail(name + ': «Назад» — вопрос «Выйти?» ' + end.out + ' раз (backward ядра при одном экране; главная «Стрима» с меню сверху должна вести в меню)');
    if (MODE === 'refresh') {
        // проверка именно обёртки backward: нажатие пришло в ядро на главной, ждущей обновления, с голым пультом
        if (!calls.some(c => c.n === 1 && c.top === 'main' && c.waite && c.ctrl !== 'menu' && c.ctrl !== 'bs_stream_top')) fail(name + ': «Назад» не попало на главную во время обновления (нет backward {n:1, main, waite} с пультом экрана) — обёртка не проверена, подберите --gaps');
        if (end.ctrl !== 'bs_stream_top') fail(name + ': после «Назад» на главной пульт не в меню сверху (' + end.ctrl + ')');
    }
    if (!end.stack.length) fail(name + ': экранов не осталось');
    return 'ok';
}

async function run(style, width, variant) {
    const height = width === 1920 ? 1080 : 720, name = (style || 'lampa') + ' ' + width + ' ' + variant;
    const ctx = await browser.newContext(Object.assign({ viewport: { width, height }, locale: 'ru-RU' }, process.env.BS_UA === 'tv' ? { userAgent: TV_UA } : {}));
    const page = await ctx.newPage();
    const errs = [], steps = [], backs = [];
    page.on('pageerror', e => errs.push(String(e.message)));
    try {
        await page.addInitScript(s => { try { localStorage.setItem('bs_gh_update', 'false'); localStorage.setItem('bs_look_asked', '1'); if (!sessionStorage.getItem('cb_init')) { sessionStorage.setItem('cb_init', '1'); if (s.style) localStorage.setItem('bs_home_style', s.style); else localStorage.removeItem('bs_home_style'); if (s.pages) localStorage.setItem('pages_save_total', s.pages); } if (s.guard) localStorage.setItem('bs_back_guard', s.guard); } catch (e) {} }, { style, pages: arg('--pages', ''), guard: process.argv.includes('--no-guard') ? 'false' : process.argv.includes('--no-hook') ? 'nohook' : process.argv.includes('--no-drop') ? 'nodrop' : '' });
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
            return { stack: all.map(a => a.component + (a.card && a.card.id ? ':' + a.card.id : '') + (a.bs_svc ? '[' + a.bs_svc + ']' : '') + (a.activity ? '' : '(arch)')),
                ctrl: (Lampa.Controller.enabled() || {}).name, out: window.__cb.out, player: !!(Lampa.Player.opened && Lampa.Player.opened()),
                select: !!document.querySelector('.selectbox, body.selectbox--open') && document.body.classList.contains('selectbox--open'),
                focus: (() => { const f = document.querySelector('.activity--active .selector.focus'); return f ? (f.getAttribute('data-id') || f.textContent.trim().slice(0, 30)) : ''; })() };
        });
        const key = async (k, ms) => { await page.keyboard.press(k); await page.waitForTimeout(ms || 1200); return st(); };
        if (arg('--tab', '')) {
            // вкладка сервиса («Новый год» — ny): как пультом — фокус на вкладку, ОК
            const tab = arg('--tab');
            const ok = await page.evaluate(t => {
                const el = document.querySelector('.activity--active .bs-tab[data-tab="tab:' + t + '"]');
                if (!el) return false;
                Lampa.Controller.toggle('bs_stream_tabs');
                Lampa.Controller.collectionFocus(el, el.parentNode);
                return true;
            }, tab);
            if (!ok) { fail(name + ': нет вкладки ' + tab); return 'ok'; }
            await page.waitForTimeout(500);
            await page.keyboard.press('Enter');
            const on = await page.waitForFunction(t => { const a = Lampa.Activity.active(); return a && a.component === 'main' && a.bs_svc === t && document.querySelectorAll('.activity--active .card').length > 2; }, tab, { timeout: 30000 }).then(() => true, () => false);
            if (!on) { fail(name + ': вкладка ' + tab + ' не открылась'); return 'ok'; }
            await page.waitForTimeout(2500);
        }
        const s0 = await st();
        say(name, 'home', JSON.stringify(s0));
        // карточка «Звёздных войн» с главной (как ОК на карточке)
        if (process.argv.includes('--rowcard')) {
            // карточка из ряда вкладки: ОК на карточке ряда (событие ядра hover:enter), ищем фильм с «Хронологией»
            let found = false;
            const onCard = () => page.evaluate(() => { const f = document.querySelector('.activity--active .card.focus, .activity--active .selector.focus'); return !!(f && f.classList.contains('card')); });
            for (let i = 0; i < 6 && !await onCard(); i++) await key('ArrowDown', 1500);
            // фильм ряда по названию (--row-title, по умолчанию «Ёлки»): вправо по ряду, потом ряд ниже
            const want = arg('--row-title', 'Ёлки');
            for (let r = 0; r < 8 && !found; r++) {
                let last = '';
                for (let c = 0; c < 30; c++) {
                    if (!await onCard()) break;
                    const f = (await st()).focus;
                    if (f.indexOf(want) >= 0) {
                        const o = await key('Enter', 4000);
                        found = o.stack[o.stack.length - 1].indexOf('full') === 0 && await page.waitForFunction(() => !!document.querySelector('.activity--active .bs-chrono-btn'), null, { timeout: 8000 }).then(() => true, () => false);
                        steps.push('row ' + r + ' card ' + c + ' «' + f + '» ' + o.stack.join(' > ') + (found ? ' + Хронология' : ''));
                        if (!found && o.stack.length > 1) await key('Escape', 3000);
                        break;
                    }
                    await key('ArrowRight', 350);
                    const g = (await st()).focus;
                    if (g === f || g === last) break;           // конец ряда
                    last = f;
                }
                if (!found) {
                    await key('ArrowDown', 1200);
                    for (let i = 0; i < 30; i++) {
                        const f = (await st()).focus;
                        await key('ArrowLeft', 300);
                        if (!await onCard()) { await key('ArrowRight', 600); break; }
                        if ((await st()).focus === f) break;
                    }
                }
            }
            if (!found) { fail(name + ': в рядах вкладки нет фильма с «Хронологией»'); return 'ok'; }
        } else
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
        if (MODE) return await backMode(page, ctx, name, st, steps, backs);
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
            // быстро, как пультом: каждое нажатие — не больше одного шага назад. Чаще 350 мс «Назад» сразу после «Назад»,
            // сменившего экран, глушится (дребезг пульта, bs_back_guard) — тогда нажимаем, пока не главная (до 2× экранов)
            const ms = +arg('--fast'), s1 = await st(), seen = [];
            for (let i = 0, was = s1.stack.length; i < 2 * (s1.stack.length - 1) && was > 1; i++) {
                await page.keyboard.press('Escape'); await page.waitForTimeout(ms);
                const n = (await st()).stack.length;
                seen.push(n);
                if (was - n > 1) fail(name + ': одно быстрое «Назад» — ' + (was - n) + ' экранов назад');
                was = n;
            }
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
            if (o.stack.length === 0) { fail(name + ': «Назад» — экранов не осталось'); break; }
            if (o.stack.length >= prev.stack.length && o.ctrl === prev.ctrl) { fail(name + ': «Назад» ничего не сделал (' + o.stack.join(' > ') + ', ' + o.ctrl + ')'); break; }
            prev = o;
        }
        // на главной (вкладке сервиса) — дальше «Назад»: вкладка → «Всё» / меню сверху → меню Lampa → «Выйти?»
        const hb = [];
        for (let i = 0; i < +arg('--home-backs', 0); i++) {
            const o = await key('Escape', 1800);
            const x = await page.evaluate(() => ({ top: (document.querySelector('.bs-tn .focus, .bs-tn__item.focus') || {}).textContent || '', menu: document.body.classList.contains('menu--open') || document.body.classList.contains('bs-stream-all'),
                sel: document.body.classList.contains('selectbox--open'), title: ((document.querySelector('.selectbox__title') || {}).textContent || '').trim() }));
            hb.push(o.stack.join(' > ') + ' ctrl=' + o.ctrl + ' out=' + o.out + ' focus=' + o.focus + ' ' + JSON.stringify(x));
            if (x.sel) { await key('Escape', 800); break; }
        }
        if (hb.length) backs.push('home backs:', ...hb);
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
const variants = MODE ? [MODE] : arg('--variant', '') ? [arg('--variant')] : ['film', 'next', 'again'];
// с вкладки сервиса: в конце главная — та же вкладка или «Всё» (она — тоже главная)
let net = 0;
for (const s of styles) for (const w of widths) for (const v of variants) {
    // refresh: окно обновления главной на ТВ ~400 мс, а в Chromium ядро порой пересоздаёт главную раньше 350 мс — тогда
    // нажатие на главную, ждущую обновления, не случилось (обёртка не проверена) — сцена заново, до 4 раз
    for (let k = 1; k <= (MODE === 'refresh' ? 4 : 1); k++) {
        const was = problems.length;
        try { if (await run(s, w, v) === 'net') { net++; console.error('сеть: ' + s + ' ' + w + ' ' + v + ' — не проверено'); } }
        catch (e) { fail((s || 'lampa') + ' ' + w + ' ' + v + ': проверка упала: ' + e.message); }
        const mine = problems.slice(was);
        if (!(mine.length === 1 && /не попало на главную во время обновления/.test(mine[0])) || k === 4) { if (k > 1) log.push({ attempts: k }); break; }
        problems.length = was;
        console.error('refresh: окно обновления главной не поймано, попытка ' + (k + 1));
    }
}
await browser.close(); server.close();
console.log(JSON.stringify({ ok: !problems.length, problems, log }, null, 1));
process.exit(problems.length ? 1 : net ? 3 : 0);
