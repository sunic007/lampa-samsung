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
        res.small = res.small;
        return res;
    });
    const shot = async n => { if (SH) await page.screenshot({ path: path.join(SH, `kar-${n}-${w}.png`) }); };
    const check = async (label) => {
        const r = await measure(); out[`${w}/${label}`] = { min: r.min, sizes: process.env.KT_SIZES ? [...new Set(r.small.map(x => x.cls + '=' + x.fs))] : undefined, html: r.html, root: r.root, qBottom: r.qBottom, mainBottom: r.mainBottom, lastRowBottom: r.lastRowBottom };
        const bad = r.small.filter(x => x.fs < MIN[w]);
        if (bad.length) problems.push(`${w}×${h} ${label}: текст мельче ${MIN[w]} px: ` + [...new Set(bad.map(x => x.cls + '=' + x.fs))].join(', '));
        if (r.clip.length) problems.push(`${w}×${h} ${label}: текст вылез из рамки: ` + JSON.stringify(r.clip.slice(0, 4)));
        if (r.qBottom > h + 1 || r.mainBottom > h + 1 || r.lastRowBottom > h + 1) problems.push(`${w}×${h} ${label}: экран вылез за окно (q ${r.qBottom}, main ${r.mainBottom}, строка ${r.lastRowBottom})`);
        if (r.chipOver && r.chipOver.length) problems.push(`${w}×${h} ${label}: чипы обрезаны: ${r.chipOver.join(', ')}`);
        if (r.hintBottom > h * 0.95 + 1) problems.push(`${w}×${h} ${label}: подсказка вне безопасной зоны (низ ${r.hintBottom} из ${h})`);
        if (r.qRight > w + 1) problems.push(`${w}×${h} ${label}: очередь за правым краем (${r.qRight})`);
    };
    await check('home'); await shot('home');
    // Вправо/вниз по экрану: категории, фильтры «Исполнители», строки
    const key = async (k, n) => { for (let i = 0; i < (n || 1); i++) { await page.keyboard.press(k); await page.waitForTimeout(150); } await page.waitForTimeout(600); };
    await key('ArrowDown', 1); await key('ArrowDown', 3); await key('ArrowRight'); await check('rows'); await shot('rows');
    // окно «Добавлять с телефона»: вправо к очереди, вниз до кнопок, ОК на первой
    for (let i = 0; i < 3; i++) { await key('ArrowRight'); const f = await page.evaluate(() => (document.querySelector('.bs-kar .focus') || {}).className); if (/__q/.test(f || '')) break; }
    await key('ArrowDown', Q.length); await key('Enter'); await page.waitForTimeout(1500);
    await shot('beforeguest'); const g = await page.evaluate(() => !!document.querySelector('.bs-kar-guest'));
    if (!g) problems.push(`${w}×${h}: окно гостей не открылось`); else { await check('guest'); await shot('guest'); }
    await page.evaluate(() => { try { Lampa.Modal.close(); Lampa.Controller.toggle('content'); } catch (e) {} }); await page.waitForTimeout(500);
    await key('ArrowLeft', 2); await key('ArrowUp', 2);
    // категория «Исполнители А–Я»: буквы, строки-исполнители
    await key('ArrowLeft', 2); await key('ArrowDown', 20); await key('Enter'); await page.waitForTimeout(800); await check('artists'); await shot('artists');
    // поиск
    await page.evaluate(() => { const s = document.querySelector('.bs-kar__search'); if (s) s.textContent = 'очень длинный запрос поиска'; });
    await check('search');
    // «Дальше поёт» (плашка в углу, снаружи экрана) — тот же разметка и стили
    await page.evaluate(() => { const el = document.createElement('div'); el.className = 'bs-kar-next'; el.innerHTML = '<div class="bs-kar-next__l">Следующая песня</div><div class="bs-kar-next__t">Не отрекаются любя — Алла Пугачёва</div>'; document.body.appendChild(el); });
    await check('toast'); await shot('toast');
    await page.evaluate(() => document.querySelector('.bs-kar-next').remove());
    await page.close();
}
await browser.close(); server.close();
console.log(JSON.stringify(out, null, 1));
if (problems.length) { console.log('ПРОБЛЕМЫ:\n' + problems.join('\n')); process.exit(1); }
console.log('OK: весь текст «Караоке» ≥ 28 px (1920) / 19 px (1280), ничего не вылезает');
