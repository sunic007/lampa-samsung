// «Караоке»: весь видимый текст — не мельче 28 px при 1920×1080 и 19 px при 1280×720 (правило 25, _docs/standards-agents-tv-ui-2026-12-02.md C2),
// и ничего не вылезает: строки очереди/списка внутри своих рамок, экран целиком в окне.
//   node tests/karaoke-text.mjs [--shots <папка>]
// Каталог — из памяти (bs_kar_data, фикстура), сети не нужно, кроме самой Lampa (ядро с сервера byskaz, как в browser-smoke).
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src');
const SH = (() => { const i = process.argv.indexOf('--shots'); return i > 0 ? process.argv[i + 1] : ''; })();
if (SH) fs.mkdirSync(SH, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
    const p = path.normalize(path.join(ROOT, decodeURIComponent(req.url.split('?')[0])));
    if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/`;
// размер интерфейса Lampa: small (0.9, по умолчанию на ТВ) — самый мелкий; normal — 1.0
const SIZE = process.env.KT_SIZE || 'small';
const MIN = { 1920: 28, 1280: 19 };
// сколько строк песен видно сразу (аудит дизайна №06/10): крупнее интерфейс — меньше строк, текст не сжимаем
const ROWS = { small: 6, normal: 5, bigger: 5 };

// фикстура каталога: 60 песен с длинными названиями, 4 языка
const ids = i => ('SONG' + i + 'xxxxxxx').slice(0, 11).replace(/[^\w-]/g, 'x');
const names = ['Не отрекаются любя', 'Группа крови', 'Кукушка', 'Birthday Party Long Long Title Of A Song', 'Yulduzlar sayri', 'Антошка'];
const arts = ['Алла Пугачёва', 'Кино', 'Фаррух Зокиров', 'Queen', 'Шаинский', 'Очень длинное имя исполнителя Караоке'];
const s = [], c = { ny: [], kids: [], pop: [], ru: [], world: [], uz: [] };
for (let i = 0; i < 60; i++) { s.push([ids(i), names[i % 6] + ' ' + i, arts[i % 6], 180 + i]); c[['ru', 'world', 'uz', 'kids'][i % 4]].push(i); c.pop.push(i); if (i < 5) c.ny.push(i); }
const CAT = { s, c };
const Q = [0, 1, 2, 3, 4, 5, 6, 7].map(ids), FAV = [0, 1, 2].map(ids);

const browser = await chromium.launch();
const problems = [], out = {};
for (const [w, h] of [[1920, 1080], [1280, 720]]) {
    const page = await (await browser.newContext({ viewport: { width: w, height: h }, locale: 'ru-RU' })).newPage();
    await page.addInitScript(([cat, q, fav, size]) => { try { localStorage.setItem('interface_size', size);
        localStorage.setItem('bs_gh_update', 'false'); localStorage.setItem('bs_look_asked', '1');
        if (!sessionStorage.getItem('k_init')) { sessionStorage.setItem('k_init', '1'); localStorage.removeItem('bs_upd'); localStorage.setItem('bs_home_style', 'stream');
            localStorage.setItem('bs_kar_data', JSON.stringify({ t: Date.now(), d: cat })); localStorage.setItem('bs_kar_q', JSON.stringify(q)); localStorage.setItem('bs_kar_fav', JSON.stringify(fav)); }
    } catch (e) {} }, [CAT, Q, FAV, SIZE]);
    await page.goto(base + 'index.html');
    const up = await page.waitForFunction(() => window.Lampa && Lampa.Activity && document.querySelectorAll('.activity--active .card').length > 3, null, { timeout: 90000 }).then(() => true, () => false);
    if (!up) { console.error('Lampa не поднялась (нет сети?)'); process.exit(3); }
    await page.evaluate(() => Lampa.Activity.push({ url: '', title: 'Караоке', component: 'bs_karaoke', page: 1 }));
    await page.waitForSelector('.bs-kar__row', { timeout: 20000 });
    await page.waitForTimeout(1500);
    const measure = () => page.evaluate(() => {
        const root = document.body, res = { small: [], clip: [], min: 999 };
        const vis = e => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
        const scope = [...document.querySelectorAll('.bs-kar,.bs-kar-next,.bs-kar-guest')]; const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, { acceptNode: n => scope.some(x => x.contains(n)) ? 1 : 2 });
        let n;
        while ((n = walker.nextNode())) {
            if (!n.nodeValue.trim()) continue;
            const e = n.parentElement; if (!vis(e) || e.closest('.hide') || e.closest('.bs-kar-warm')) continue;
            const fs = parseFloat(getComputedStyle(e).fontSize), r = e.getBoundingClientRect();
            if (r.bottom < 0 || r.top > innerHeight) continue;
            res.min = Math.min(res.min, fs);
            res.small.push({ cls: e.className || e.tagName, fs: +fs.toFixed(1), t: n.nodeValue.trim().slice(0, 24) });
            // текст в своей рамке (строки с contain:strict режут лишнее): высота текста ≤ высота строки
            const box = e.closest('.bs-kar__row,.bs-kar__qi,.bs-kar__cat,.bs-kar__f,.bs-kar__b,.bs-kar__search,.bs-kar__head');
            if (box) { const b = box.getBoundingClientRect(); if (r.top < b.top - 1 || r.bottom > b.bottom + 1) res.clip.push({ cls: e.className, t: n.nodeValue.trim().slice(0, 24), box: box.className.slice(0, 30) }); }
        }
        res.html = getComputedStyle(document.documentElement).fontSize + '/' + getComputedStyle(document.body).fontSize; const kr = document.querySelector('.bs-kar').getBoundingClientRect(); res.root = [Math.round(kr.width), Math.round(kr.height)]; res.vp = [innerWidth, innerHeight];
        const q = root.querySelector('.bs-kar__q'); if (q) { const b = q.getBoundingClientRect(); res.qBottom = Math.round(b.bottom); res.qRight = Math.round(b.right); }
        const m = root.querySelector('.bs-kar__main'); if (m) res.mainBottom = Math.round(m.getBoundingClientRect().bottom);
        const rows = [...root.querySelectorAll('.bs-kar__row')].filter(vis); if (rows.length) res.lastRowBottom = Math.round(rows[rows.length - 1].getBoundingClientRect().bottom);
        // чипы целиком в своей строке, подсказка внизу — в безопасной зоне (5% снизу); ревью 2.4.63: при «Обычный»/«Больше» уезжали
        const flt = root.querySelector('.bs-kar__flt');
        if (flt && vis(flt)) { const fr = flt.getBoundingClientRect(); res.chipOver = [...flt.querySelectorAll('.bs-kar__f')].filter(e => e.getBoundingClientRect().right > fr.right + 1).map(e => e.textContent); }
        const hn = root.querySelector('.bs-kar__hint'); if (hn && vis(hn)) res.hintBottom = Math.round(hn.getBoundingClientRect().bottom);
        // аудит дизайна №06/07/10: воздух в строках и очереди (в em экрана), сколько строк видно, учтён ли размер интерфейса
        const kr2 = document.querySelector('.activity--active .bs-kar') || document.querySelector('.bs-kar'), em = parseFloat(getComputedStyle(kr2).fontSize);
        res.scale = +(em / parseFloat(getComputedStyle(document.body).fontSize)).toFixed(3);
        const vrows = [...kr2.querySelectorAll('.bs-kar__row')].filter(vis);
        res.rowsN = vrows.length;
        const air = (box, a, b) => { const r = box.getBoundingClientRect(); return (r.height - (b.getBoundingClientRect().bottom - a.getBoundingClientRect().top)) / em; };
        if (vrows.length) res.rowAir = +Math.min(...vrows.map(r => air(r, r.querySelector('.bs-kar__s'), r.querySelector('.bs-kar__a')))).toFixed(2);
        if (vrows.length > 1) res.rowGap = +Math.min(...vrows.slice(1).map((r, i) => (r.getBoundingClientRect().top - vrows[i].getBoundingClientRect().bottom) / em)).toFixed(2);
        const qis = [...kr2.querySelectorAll('.bs-kar__qi')].filter(vis);
        if (qis.length) {
            res.qAir = +Math.min(...qis.map(q => air(q, q.querySelector('.bs-kar__qs'), q.querySelector('.bs-kar__qa')))).toFixed(2);
            res.qGap = +Math.min(...qis.map(q => (q.querySelector('.bs-kar__qa').getBoundingClientRect().top - q.querySelector('.bs-kar__qs').getBoundingClientRect().bottom) / em)).toFixed(2);
        }
        const lc = [...kr2.querySelectorAll('.bs-kar__cats,.bs-kar__kb,.bs-kar__logo')].filter(vis); if (lc.length) res.left = Math.round(Math.min(...lc.map(e => e.getBoundingClientRect().left)));
        const ql = kr2.querySelector('.bs-kar__ql'), gb = kr2.querySelector('.bs-kar__b--guest');
        if (ql && gb && vis(gb)) { const kids = [...ql.children].filter(vis); if (kids.length) res.qFree = +((gb.getBoundingClientRect().top - Math.max(...kids.map(e => e.getBoundingClientRect().bottom))) / em).toFixed(2);
            const qb = kr2.querySelector('.bs-kar__q').getBoundingClientRect(); res.qBtnOver = [...kr2.querySelectorAll('.bs-kar__q .bs-kar__b')].filter(e => e.scrollWidth > e.clientWidth + 1 || e.getBoundingClientRect().right > qb.right + 1).map(e => e.textContent); }
        res.small = res.small;
        return res;
    });
    // кольцо фокуса (аудит дизайна №05): ≥4 px, контраст с заливкой ≥3:1 (внутреннее), целиком видно — ни один предок с
    // overflow или paint containment (contain:strict) его не режет; экран целиком в окне. Проверяем после каждого нажатия.
    const seen = new Set(), ringBad = new Map();
    const ring = async (label) => {
        const r = await page.evaluate(() => {
            const f = document.querySelector('.activity--active .bs-kar .focus'); if (!f || !f.getBoundingClientRect().width) return null;
            const lum = c => { const m = (c || '').match(/[\d.]+/g); if (!m) return null; const v = m.slice(0, 3).map(x => { x = x / 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); });
                return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
            const con = (a, b) => { const x = lum(a), y = lum(b); return x === null || y === null ? 99 : (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
            const cs = getComputedStyle(f), bc = cs.backgroundColor; let w = 0, out = 0, c = 99;
            (cs.boxShadow === 'none' ? [] : cs.boxShadow.split(/,(?![^(]*\))/)).forEach(s => {
                const col = (s.match(/rgba?\([^)]*\)/) || [''])[0], px = (s.replace(col, '').match(/-?[\d.]+px/g) || []).map(parseFloat);
                if (px.length < 4 || px[0] || px[1] || px[2] || px[3] <= 0) return;
                if (/inset/.test(s)) { if (px[3] > w) { w = px[3]; c = con(col, bc); } } else { out = Math.max(out, px[3]); if (px[3] > w) { w = px[3]; c = 99; } }
            });
            const b = getComputedStyle(f, ':before');
            if (b.content !== 'none' && +b.opacity > 0 && parseFloat(b.borderTopWidth) > w) { w = parseFloat(b.borderTopWidth); c = con(b.borderTopColor, b.backgroundColor); }
            const fr = f.getBoundingClientRect(), box = { l: fr.left - out, t: fr.top - out, r: fr.right + out, b: fr.bottom + out }, cut = [];
            for (let a = f.parentElement; a && a !== document.documentElement; a = a.parentElement) {
                const s = getComputedStyle(a);
                if (s.overflowX === 'visible' && s.overflowY === 'visible' && !/paint|strict|content/.test(s.contain || '')) continue;
                const ar = a.getBoundingClientRect(), x = ar.left + a.clientLeft, y = ar.top + a.clientTop, cx = x + a.clientWidth, cy = y + a.clientHeight;
                if (box.l < x - 0.5 || box.t < y - 0.5 || box.r > cx + 0.5 || box.b > cy + 0.5) cut.push(String(a.className).split(' ')[0] + ' ' + [box.l - x, box.t - y, cx - box.r, cy - box.b].map(v => Math.round(v)).join('/'));
            }
            if (box.l < 0 || box.t < 0 || box.r > innerWidth || box.b > innerHeight) cut.push('окно');
            const cls = (String(f.className).match(/bs-(kar__\w+|ss__\w+)/) || [''])[0];
            return { cls, w: +w.toFixed(1), c: +c.toFixed(2), cut };
        });
        if (!r) return;
        seen.add(r.cls);
        const why = [];
        if (r.w < 3.95) why.push(`кольцо ${r.w} px (<4)`);
        if (r.c < 3) why.push(`контраст кольца ${r.c} (<3)`);
        if (r.cut.length) why.push('обрезано: ' + r.cut.join(', '));
        if (why.length && !ringBad.has(r.cls)) ringBad.set(r.cls, `${w}×${h} ${label} фокус ${r.cls}: ` + why.join('; '));
    };
    const shot = async n => { if (SH) await page.screenshot({ path: path.join(SH, `kar-${n}-${w}.png`) }); };
    const check = async (label) => {
        const r = await measure(); out[`${w}/${label}`] = { min: r.min, sizes: process.env.KT_SIZES ? [...new Set(r.small.map(x => x.cls + '=' + x.fs))] : undefined, html: r.html, root: r.root, qBottom: r.qBottom, mainBottom: r.mainBottom, lastRowBottom: r.lastRowBottom,
            hintBottom: r.hintBottom, scale: r.scale, rowsN: r.rowsN, rowAir: r.rowAir, rowGap: r.rowGap, qAir: r.qAir, qGap: r.qGap, qFree: r.qFree };
        // №10: размер интерфейса виден и в «Караоке» (раньше «Обычный»/«Больше» сжимали обратно до пикселей «Меньше»)
        if (r.scale < 1.08) problems.push(`${w}×${h} ${label}: размер интерфейса «${SIZE}» не учтён (шрифт экрана ×${r.scale} к Lampa, ждали 1.09)`);
        // №06: строк не больше, чем помещается с воздухом (Меньше 6 · Обычный 5 · Больше 5), воздух в строке и между строками
        if (r.rowsN > ROWS[SIZE]) problems.push(`${w}×${h} ${label}: видно ${r.rowsN} строк (при «${SIZE}» — не больше ${ROWS[SIZE]})`);
        if (r.rowAir < 0.6) problems.push(`${w}×${h} ${label}: в строке песни мало воздуха (${r.rowAir}em сверху+снизу, нужно ≥ 0.6)`);
        if (r.rowGap < 0.5) problems.push(`${w}×${h} ${label}: строки почти слиплись (промежуток ${r.rowGap}em, нужно ≥ 0.5)`);
        if (r.lastRowBottom > h * 0.95 + 1) problems.push(`${w}×${h} ${label}: последняя строка вне безопасной зоны (низ ${r.lastRowBottom} из ${h})`);
        // №07: в очереди название и исполнитель раздельно, воздух в строке, до «Добавлять с телефона» — зазор
        if (r.qGap < 0.12) problems.push(`${w}×${h} ${label}: в очереди название и исполнитель слиплись (${r.qGap}em, нужно ≥ 0.12)`);
        if (r.qAir < 0.5) problems.push(`${w}×${h} ${label}: в строке очереди мало воздуха (${r.qAir}em, нужно ≥ 0.5)`);
        if (r.qFree < 0.4) problems.push(`${w}×${h} ${label}: очередь упирается в «Добавлять с телефона» (зазор ${r.qFree}em, нужно ≥ 0.4)`);
        if (r.qBtnOver && r.qBtnOver.length) problems.push(`${w}×${h} ${label}: кнопки очереди не помещаются: ${r.qBtnOver.join(', ')}`);
        const bad = r.small.filter(x => x.fs < MIN[w]);
        if (bad.length) problems.push(`${w}×${h} ${label}: текст мельче ${MIN[w]} px: ` + [...new Set(bad.map(x => x.cls + '=' + x.fs))].join(', '));
        if (r.clip.length) problems.push(`${w}×${h} ${label}: текст вылез из рамки: ` + JSON.stringify(r.clip.slice(0, 4)));
        if (r.qBottom > h + 1 || r.mainBottom > h + 1 || r.lastRowBottom > h + 1) problems.push(`${w}×${h} ${label}: экран вылез за окно (q ${r.qBottom}, main ${r.mainBottom}, строка ${r.lastRowBottom})`);
        if (r.chipOver && r.chipOver.length) problems.push(`${w}×${h} ${label}: чипы обрезаны: ${r.chipOver.join(', ')}`);
        if (r.hintBottom > h * 0.95 + 1) problems.push(`${w}×${h} ${label}: подсказка вне безопасной зоны (низ ${r.hintBottom} из ${h})`);
        if (r.left < w * 0.05 - 1) problems.push(`${w}×${h} ${label}: левый край экрана вне безопасной зоны (${r.left} из ${w})`);
        if (r.qRight > w * 0.95 + 1) problems.push(`${w}×${h} ${label}: очередь за безопасной зоной справа (${r.qRight} из ${w})`);
    };
    await check('home'); await shot('home');
    // Вправо/вниз по экрану: категории, фильтры «Исполнители», строки
    const key = async (k, n) => { for (let i = 0; i < (n || 1); i++) { await page.keyboard.press(k); await page.waitForTimeout(150); await ring(k); } await page.waitForTimeout(600); await ring(k); };
    await key('ArrowDown', 1); await key('ArrowDown', 3); await key('ArrowRight'); await check('rows'); await shot('rows');
    // окно «Добавлять с телефона»: вправо к очереди, вниз до кнопок, ОК на первой
    for (let i = 0; i < 3; i++) { await key('ArrowRight'); const f = await page.evaluate(() => (document.querySelector('.bs-kar .focus') || {}).className); if (/__q/.test(f || '')) break; }
    await key('ArrowDown', Q.length); await key('Enter'); await page.waitForTimeout(1500);
    await shot('beforeguest'); const g = await page.evaluate(() => !!document.querySelector('.bs-kar-guest'));
    if (!g) problems.push(`${w}×${h}: окно гостей не открылось`); else { await check('guest'); await shot('guest');
        // окно QR (аудит №09): по центру по высоте, не у верхней кромки — сверху и снизу ≥5% (безопасная зона)
        const mr = await page.evaluate(() => { const c = document.querySelector('.bs-kar-guest').closest('.modal__content'), r = c.getBoundingClientRect(); return { t: Math.round(r.top), b: Math.round(r.bottom) }; });
        out[`${w}/guest-modal`] = mr;
        if (mr.t < h * 0.05 || mr.b > h * 0.95 || Math.abs(mr.t - (h - mr.b)) > h * 0.06) problems.push(`${w}×${h}: окно QR не по центру или вне безопасной зоны (верх ${mr.t}, низ ${mr.b} из ${h})`); }
    await page.evaluate(() => { try { Lampa.Modal.close(); Lampa.Controller.toggle('content'); } catch (e) {} }); await page.waitForTimeout(500);
    await key('ArrowLeft', 2); await key('ArrowUp', 2);
    // категория «Исполнители А–Я»: буквы, строки-исполнители
    await key('ArrowLeft', 2); await key('ArrowDown', 20); await key('Enter'); await page.waitForTimeout(800); await check('artists'); await shot('artists');
    // чипы «Все · Русские · …» над буквами: вверх до них, вправо по всем и обратно (кольцо фокуса — после каждого нажатия)
    const ka = () => page.evaluate(() => { const c = Lampa.Activity.active().activity.component; return c && c.bs ? c.bs.state().area : ''; });
    await key('ArrowRight'); for (let i = 0; i < 4 && (await ka()) !== 'flt'; i++) await key('ArrowUp');
    if ((await ka()) === 'flt') { await key('ArrowRight', 4); await shot('chips'); await key('ArrowLeft', 4); }
    // поиск — как поиск «Стрима» (владелец 2026-12-14: «нужно сделать как стрим поиск одинаковым»): экранная клавиатура
    // .bs-ss__kb слева, найденные песни справа сразу по мере набора; набираем пультом (стрелки + ОК по клавишам)
    await page.evaluate(() => { Lampa.Activity.backward(); }); await page.waitForTimeout(600);
    await page.evaluate(() => Lampa.Activity.push({ url: '', title: 'Караоке', component: 'bs_karaoke', page: 1 }));
    await page.waitForSelector('.activity--active .bs-kar__row', { timeout: 20000 }); await page.waitForTimeout(800);
    const kst = () => page.evaluate(() => { const c = Lampa.Activity.active().activity.component; return c && c.bs ? c.bs.state() : {}; });
    for (let i = 0; i < 14 && (await kst()).area !== 'search'; i++) await key('ArrowUp');
    await key('Enter');
    const kbOn = await page.evaluate(() => { const k = document.querySelector('.activity--active .bs-kar .bs-ss__kb'); const f = document.querySelector('.activity--active .bs-kar .focus');
        return { kb: !!k && k.getBoundingClientRect().width > 0 && getComputedStyle(k).display !== 'none', keys: k ? k.querySelectorAll('.bs-ss__key').length : 0, focus: f ? f.className + '|' + f.textContent : '' }; });
    if (!kbOn.kb || kbOn.keys < 30) problems.push(`${w}×${h} поиск: нет экранной клавиатуры «Стрима» (.bs-ss__kb) — ${JSON.stringify(kbOn)}`);
    if (!/bs-ss__key/.test(kbOn.focus)) problems.push(`${w}×${h} поиск: фокус не на клавише (${kbOn.focus})`);
    // клавиша по тексту — стрелками: сначала ряд, потом столбец
    const focusKey = () => page.evaluate(() => { const f = document.querySelector('.activity--active .bs-kar .bs-ss__key.focus'); if (!f) return null;
        const rows = [...document.querySelectorAll('.activity--active .bs-kar .bs-ss__krow, .activity--active .bs-kar .bs-ss__row')]; const v = document.querySelector('.activity--active .bs-kar .bs-ss__voice');
        const ri = f === v ? rows.length : rows.findIndex(r => r.contains(f)); return { t: f.textContent, act: f.getAttribute('data-act') || '', ri, ci: ri < rows.length ? [...rows[ri].children].indexOf(f) : 0 }; });
    const target = (t) => page.evaluate((t) => { const rows = [...document.querySelectorAll('.activity--active .bs-kar .bs-ss__krow, .activity--active .bs-kar .bs-ss__row')];
        for (let ri = 0; ri < rows.length; ri++) { const ks = [...rows[ri].children]; const ci = ks.findIndex(k => k.textContent === t || k.getAttribute('data-act') === t); if (ci >= 0) return { ri, ci }; } return null; }, t);
    const press = async (t) => {
        const to = await target(t); if (!to) { problems.push(`${w}×${h} поиск: нет клавиши «${t}»`); return; }
        for (let n = 0; n < 40; n++) { const f = await focusKey(); if (!f) { problems.push(`${w}×${h} поиск: фокус ушёл с клавиатуры`); return; }
            if (f.ri === to.ri && f.ci === to.ci) { await page.waitForTimeout(200); await ring('клавиша ' + t); await page.keyboard.press('Enter'); await page.waitForTimeout(120); return; }
            await page.keyboard.press(f.ri > to.ri ? 'ArrowUp' : f.ri < to.ri ? 'ArrowDown' : f.ci > to.ci ? 'ArrowLeft' : 'ArrowRight'); await page.waitForTimeout(60); }
        problems.push(`${w}×${h} поиск: не дошли до клавиши «${t}»`);
    };
    const found = () => page.evaluate(() => ({ q: (document.querySelector('.activity--active .bs-kar .bs-ss__qt') || {}).textContent, head: (document.querySelector('.activity--active .bs-kar__head') || {}).textContent,
        rows: [...document.querySelectorAll('.activity--active .bs-kar__row:not(.hide)')].map(r => r.querySelector('.bs-kar__a').textContent) }));
    for (const ch of 'кино') await press(ch);
    await page.waitForTimeout(700);
    let fr = await found();
    if (fr.q !== 'кино' || !fr.rows.length || fr.rows.some(a => a !== 'Кино')) problems.push(`${w}×${h} поиск: набрали «кино» клавишами — не те строки: ${JSON.stringify(fr)}`);
    await check('search'); await shot('search');
    // время нашего JS на клавишу при CPU ×6 (правило 25: ≤16 мс): стрелки и ОК по клавишам (Controller.move / enter), поиск после
    // паузы набора (findMs экрана)
    if (w === 1920) {
        const cdp = await page.context().newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
        await page.evaluate(() => { window.__km = []; for (const n of ['move', 'enter']) { const o = Lampa.Controller[n]; Lampa.Controller['__' + n] = o;
            Lampa.Controller[n] = function (...a) { const t = performance.now(); try { return o.apply(this, a); } finally { window.__km.push(performance.now() - t); } }; } });
        const fms = [];
        for (const k of ['ArrowUp', 'ArrowRight', 'ArrowRight', 'ArrowDown', 'ArrowLeft', 'Enter', 'ArrowDown', 'ArrowDown', 'Enter', 'ArrowUp', 'Enter']) {
            await page.keyboard.press(k); await page.waitForTimeout(k === 'Enter' ? 1200 : 250); if (k === 'Enter') fms.push((await kst()).findMs); }
        const km = await page.evaluate(() => { for (const n of ['move', 'enter']) Lampa.Controller[n] = Lampa.Controller['__' + n]; return window.__km; });
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
        // одиночные всплески при CPU ×6 — компиляция JIT при первом вызове (замер 2026-12-14: 12–33 мс по разу в разных местах,
        // от прогона к прогону); проверяем медиану, максимум — в отчёт
        const med = a => { const x = a.slice().sort((p, q) => p - q); return x[Math.floor(x.length / 2)]; };
        const mx = Math.max(...km), fx = Math.max(...fms), km50 = med(km), f50 = med(fms);
        out['1920/search-keys-cpu6'] = { keyMsMed: +km50.toFixed(1), keyMsMax: +mx.toFixed(1), findMsMed: f50, findMsMax: fx, n: km.length };
        if (km50 > 16) problems.push(`1920 поиск: клавиша ${km50.toFixed(1)} мс (медиана) при CPU ×6 (> 16)`);
        if (f50 > 16) problems.push(`1920 поиск: поиск после набора ${f50} мс (медиана) при CPU ×6 (> 16)`);
        await press('clear'); for (const ch of 'кино') await press(ch); await page.waitForTimeout(700);
    }
    // вправо — к песням, ОК — в очередь; влево — снова на клавиатуру
    const qn0 = await page.evaluate(() => JSON.parse(localStorage.getItem('bs_kar_q') || '[]').length);
    for (let i = 0; i < 12 && !/bs-kar__row/.test((await page.evaluate(() => (document.querySelector('.activity--active .bs-kar .focus') || {}).className)) || ''); i++) await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(200); await shot('search-res');
    await key('Enter');
    const qn1 = await page.evaluate(() => JSON.parse(localStorage.getItem('bs_kar_q') || '[]').length);
    if (qn1 === qn0) problems.push(`${w}×${h} поиск: ОК на найденной песне не поставил её в очередь (${qn0} → ${qn1})`);
    await key('ArrowLeft');
    if (!(await focusKey())) problems.push(`${w}×${h} поиск: влево с песни — не на клавиатуру`);
    await press('del'); await page.waitForTimeout(500); fr = await found();
    if (fr.q !== 'кин') problems.push(`${w}×${h} поиск: «⌫ Стереть» — запрос «${fr.q}»`);
    await press('lang'); if ((await target('q')) === null) problems.push(`${w}×${h} поиск: «EN» не переключил на QWERTY`);
    await press('num'); if ((await target('1')) === null) problems.push(`${w}×${h} поиск: «123» не показал цифры`);
    await press('num'); await press('lang'); if ((await target('й')) === null) problems.push(`${w}×${h} поиск: не вернулись к ЙЦУКЕН`);
    await press('clear'); await page.waitForTimeout(500); fr = await found();
    if (fr.q !== '' || !fr.rows.length) problems.push(`${w}×${h} поиск: «Очистить» — запрос «${fr.q}», строк ${fr.rows.length} (ждали недавние/популярное)`);
    await check('search-empty'); await shot('search-empty');
    await key('Escape');
    const after = await page.evaluate(() => ({ kb: !!document.querySelector('.activity--active .bs-kar--find'), comp: Lampa.Activity.active().component }));
    if (after.kb || after.comp !== 'bs_karaoke') problems.push(`${w}×${h} поиск: «Назад» — не к разделам «Караоке» (${JSON.stringify(after)})`);
    // поиск «Стрима» рядом — для сравнения на снимках
    if (SH) { await page.evaluate(() => BSStream.openSearch()); await page.waitForSelector('.activity--active .bs-ss__kb', { timeout: 15000 }).catch(() => {}); await page.waitForTimeout(1500); await shot('stream-search');
        await page.evaluate(() => Lampa.Activity.backward()); await page.waitForTimeout(800); }
    // «Дальше через 0:19» (аудит №08): только поверх видео — без открытого плеера не показывается (иначе закрывает поиск и
    // «Песни с YouTube»); во время песни — в безопасной зоне справа сверху, не на «◀ Назад», название до 2 строк без обрезки
    const nx = await page.evaluate(() => { const c = Lampa.Activity.active().activity.component; if (!c || !c.bs || !c.bs.next) return 'нет вызова bs.next';
        c.bs.next('Не отрекаются любя — Алла Пугачёва', 19); const e = document.querySelector('.bs-kar-next'), v = !!e && e.getBoundingClientRect().width > 0; if (e) e.remove(); return v ? 'видна поверх экрана' : ''; });
    if (nx) problems.push(`${w}×${h}: «Дальше через» без плеера: ${nx}`);
    const toastAt = async (title) => {
        await page.evaluate((t) => { for (const [c, a, b] of [['bs-kar-next', 'Дальше через 0:19', t], ['bs-kar-back', '◀ Назад', 'к списку песен']]) { const el = document.createElement('div'); el.className = c;
            el.innerHTML = `<div class="${c}__${c === 'bs-kar-next' ? 'l' : 'k'}"></div><div class="${c}__t"></div>`; el.firstChild.textContent = a; el.lastChild.textContent = b; document.body.appendChild(el); } }, title);
        return page.evaluate(() => { const n = document.querySelector('.bs-kar-next'), b = document.querySelector('.bs-kar-back'), t = n.lastChild, nr = n.getBoundingClientRect(), br = b.getBoundingClientRect();
            const lh = parseFloat(getComputedStyle(t).lineHeight) || parseFloat(getComputedStyle(t).fontSize) * 1.2;
            return { n: [nr.left, nr.top, nr.right, nr.bottom].map(Math.round), b: [br.left, br.top, br.right, br.bottom].map(Math.round), lines: Math.round(t.clientHeight / lh),
                cut: t.scrollWidth > t.clientWidth + 1 || t.scrollHeight > t.clientHeight + 1 }; });
    };
    const tt = await toastAt('Не отрекаются любя — Алла Пугачёва');
    out[`${w}/toast-box`] = tt;
    if (tt.n[2] > w * 0.95 + 1 || tt.n[1] < h * 0.05 - 1 || tt.b[0] < w * 0.05 - 1 || tt.b[1] < h * 0.05 - 1) problems.push(`${w}×${h}: «Дальше через»/«Назад» вне безопасной зоны 5% (${JSON.stringify(tt)})`);
    if (tt.n[0] < tt.b[2] && tt.b[0] < tt.n[2] && tt.n[1] < tt.b[3] && tt.b[1] < tt.n[3]) problems.push(`${w}×${h}: «Дальше через» наезжает на «◀ Назад» (${JSON.stringify(tt)})`);
    if (tt.cut || tt.lines > 2) problems.push(`${w}×${h}: название в «Дальше через» обрезано или длиннее 2 строк (${JSON.stringify(tt)})`);
    await check('toast'); await shot('toast');
    await page.evaluate(() => { document.querySelectorAll('.bs-kar-next,.bs-kar-back').forEach(e => e.remove()); });
    const tl = await toastAt('Birthday Party Long Long Title Of A Song — Очень длинное имя исполнителя Караоке');
    if (tl.lines > 2 || tl.n[2] > w * 0.95 + 1 || (tl.n[0] < tl.b[2] && tl.n[1] < tl.b[3])) problems.push(`${w}×${h}: длинное название в «Дальше через» — больше 2 строк или вылезло (${JSON.stringify(tl)})`);
    await shot('toast-long');
    await page.evaluate(() => { document.querySelectorAll('.bs-kar-next,.bs-kar-back').forEach(e => e.remove()); });
    out[`${w}/focus-seen`] = [...seen].sort().join(' ');
    for (const need of ['kar__cat', 'kar__row', 'kar__f', 'kar__l', 'kar__qi', 'kar__b', 'kar__search', 'ss__key']) if (!seen.has('bs-' + need)) problems.push(`${w}×${h}: фокус на bs-${need} не проверен (не дошли)`);
    problems.push(...ringBad.values());
    await page.close();
}
await browser.close(); server.close();
console.log(JSON.stringify(out, null, 1));
if (problems.length) { console.log('ПРОБЛЕМЫ:\n' + problems.join('\n')); process.exit(1); }
console.log('OK: весь текст «Караоке» ≥ 28 px (1920) / 19 px (1280), ничего не вылезает');
