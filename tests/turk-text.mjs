// «Турецкие сериалы» (src/bsturk.js) — подписи постеров и полки (аудит дизайна 2026-12-14, №11–14 и «Разнобой»):
//   — название и год под постером сетки не мельче 28 px при 1920×1080 и 19 px при 1280×720 (правило 25) в обоих видах;
//   — слова названий не рвутся посреди слова («Клюквенны / й щербет»), что не влезло в две строки — «…»;
//   — год не прилипает к названию: зазор между последней строкой названия и годом ≥ .3em (шрифта года);
//   — заголовок полки не касается рамки карточки в фокусе (сверху — свой заголовок, снизу — заголовок следующей полки);
//   — рамка фокуса (постер и карточка ряда) целиком видна: не режется окном сетки / ряда и краем экрана; постеры не обрезаны.
//   node tests/turk-text.mjs [--shots <папка>]
// TMDB подменён (свои названия, однотонные постеры); сети нужно только для самой Lampa (ядро с сервера byskaz, как в browser-smoke).
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import zlib from 'node:zlib'; import { fileURLToPath } from 'node:url';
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

// однотонный PNG
const CRC = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function png(w, h, rgb) {
    const crc = b => { let c = 0xFFFFFFFF; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
    const chunk = (type, data) => { const l = Buffer.alloc(4); l.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
    const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
    const row = Buffer.alloc(1 + w * 3); for (let x = 0; x < w; x++) { row[1 + x * 3] = rgb[0]; row[2 + x * 3] = rgb[1]; row[3 + x * 3] = rgb[2]; }
    return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(Buffer.concat(Array.from({ length: h }, () => row)))), chunk('IEND', Buffer.alloc(0))]);
}
// типичные названия: первые — из аудита (рвались посреди слова), дальше — двухстрочные и одно очень длинное
const NAMES = ['Клюквенный щербет', 'Великолепный век', 'Постучись в мою дверь', 'Основание: Осман', 'Маленькие тайны', 'Дорога домой',
    'Жестокий Стамбул', 'Невеста из Стамбула', 'Зимородок', 'Тысяча и одна ночь', 'Чёрная любовь', 'Запретный плод', 'Ранняя пташка',
    'Песни ветра', 'Дочь посла', 'Сердцебиение', 'Ветреный', 'Любовь напрокат', 'Тайна старого дома', 'Очень длинное название сериала про любовь и предательство'];
function fake(url) {
    const u = new URL(url), p = u.searchParams, page = +(p.get('page') || 1), search = /search\/tv/.test(u.pathname), results = [];
    for (let i = 0; i < (search ? 5 : 20); i++) {
        const id = 80000 + page * 40 + i;
        results.push({ id, name: NAMES[i % NAMES.length], original_name: 'Dizi ' + id, original_language: 'tr', origin_country: ['TR'], overview: 'Тестовое описание.',
            first_air_date: (2020 + i % 7) + '-03-15', genre_ids: [18], vote_average: 7.4, vote_count: 90, popularity: 300 - i, poster_path: '/tkp' + id + '.jpg', backdrop_path: '/tkb' + id + '.jpg' });
    }
    return { page, results, total_pages: search ? 1 : 3, total_results: search ? 5 : 60 };
}
const COL = [[120, 40, 50], [40, 80, 120], [90, 110, 60], [130, 90, 40], [70, 50, 110], [40, 110, 100]];

const browser = await chromium.launch();
const problems = [], out = {};
for (const style of ['', 'stream']) for (const [w, h] of [[1920, 1080], [1280, 720]]) {
    const tag = (style || 'lampa') + ' ' + w + '×' + h, min = w >= 1920 ? 28 : 19, o = out[tag] = {};
    if (process.env.TT_ONLY && tag.indexOf(process.env.TT_ONLY) !== 0) continue;   // TT_ONLY="stream 1280" — один вид и размер
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, locale: 'ru-RU' });
    const cors = { 'Access-Control-Allow-Origin': '*' };
    await ctx.route(/\/(discover\/tv\?[^#]*with_original_language=tr|search\/tv\?)/, r => r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(fake(r.request().url())) }).catch(() => {}));
    await ctx.route(/\/t\/p\/w\d+\/tk[pb]\d+\.jpg/, r => { const id = +(/tk[pb](\d+)/.exec(r.request().url()) || [0, 0])[1]; return r.fulfill({ status: 200, contentType: 'image/png', headers: cors, body: png(40, 60, COL[id % 6]) }).catch(() => {}); });
    const page = await ctx.newPage();
    await page.addInitScript(s => { try { localStorage.setItem('bs_gh_update', 'false'); localStorage.setItem('bs_look_asked', '1');
        if (!sessionStorage.getItem('tt_init')) { sessionStorage.setItem('tt_init', '1'); localStorage.removeItem('bs_upd'); localStorage.removeItem('bs_turk_filter'); if (s) { localStorage.setItem('bs_beta', 'true'); localStorage.setItem('bs_home_style', s); } } } catch (e) {} }, style);
    await page.goto(base + 'index.html');
    const up = await page.waitForFunction(() => window.Lampa && Lampa.Activity && window.BSTurk && BSTurk.ready() && document.querySelectorAll('.activity--active .card, .activity--active .bs-sh').length > 0, null, { timeout: 90000 }).then(() => true, () => false);
    if (!up) { console.error('Lampa не поднялась (нет сети?)'); process.exit(3); }
    await page.waitForTimeout(1500);
    const shot = async n => { if (SH) await page.screenshot({ path: path.join(SH, 'tt-' + (style || 'lampa') + '-' + n + '-' + w + '.png') }); };
    const key = async (k, ms) => { await page.keyboard.press(k); await page.waitForTimeout(ms || 500); };

    // ---- сетка ----
    await page.evaluate(() => BSTurk.openGrid({ year: '', genre: 0, status: '', sort: 'pop' }));
    await page.waitForFunction(() => document.querySelectorAll('.activity--active .bs-tk__pcard img.bs-tk--on').length > 3, null, { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(900);
    // рамка фокуса (кольцо box-shadow или слой ::after) — прямоугольник на экране
    const RING = `(e => { const r = e.getBoundingClientRect(), k = e.offsetWidth ? r.width / e.offsetWidth : 1, cs = getComputedStyle(e), af = getComputedStyle(e, '::after');
        const spread = s => Math.max(0, ...String(s).split(/,(?![^(]*\\))/).map(x => { const n = x.replace(/rgba?\\([^)]*\\)|#\\w+/g, '').trim().split(/\\s+/).map(parseFloat); return n[3] || 0; }));
        let ext = cs.boxShadow !== 'none' ? spread(cs.boxShadow) * k : 0;
        if (af.content !== 'none' && parseFloat(af.opacity) > 0.5) ext = Math.max(ext, (-parseFloat(af.top) + (af.boxShadow !== 'none' ? spread(af.boxShadow) : 0)) * k);
        return { top: r.top - ext, bottom: r.bottom + ext, left: r.left - ext, right: r.right + ext }; })`;
    const grid = async label => {
        const g = await page.evaluate(RING => {
            const ring = eval(RING), a = document.querySelector('.activity--active .bs-tk'), res = { small: [], broken: [], glued: [], cut: [], words: 0 };
            const cards = [...a.querySelectorAll('.bs-tk__pcard')], wrap = a.querySelector('.bs-tk__gwrap').getBoundingClientRect();
            const vis = cards.filter(c => { const r = c.getBoundingClientRect(); return r.bottom > wrap.top && r.top < wrap.bottom; });
            res.cols = cards.filter(c => c.offsetTop === cards[0].offsetTop).length;
            const rects = (node, s, e) => { const g = document.createRange(); g.setStart(node, s); g.setEnd(node, e); return [...g.getClientRects()].filter(x => x.width > 0); };
            vis.forEach(c => {
                const pt = c.querySelector('.bs-tk__pt'), ps = c.querySelector('.bs-tk__ps'), cr = c.getBoundingClientRect();
                if (cr.right > innerWidth + 1 && cr.left < innerWidth) res.cut.push('постер «' + pt.textContent + '» за правым краем');
                // слова: в пределах двух видимых строк каждое — одним куском
                const tn = pt.firstChild, box = pt.getBoundingClientRect();
                if (tn && tn.nodeType === 3) {
                    const s = tn.nodeValue, re = /\S+/g; let m;
                    while ((m = re.exec(s))) {
                        const rs = rects(tn, m.index, m.index + m[0].length), lines = new Set(rs.filter(x => x.top < box.bottom - 2).map(x => Math.round(x.top)));
                        res.words++;
                        if (lines.size > 1) res.broken.push(m[0]);
                    }
                    // зазор от последней видимой строки названия до года (текст к тексту)
                    const all = rects(tn, 0, s.length).filter(x => x.top < box.bottom - 2), yr = ps.firstChild;
                    if (all.length && yr) {
                        const tb = Math.max(...all.map(x => x.bottom)), yt = Math.min(...rects(yr, 0, yr.nodeValue.length).map(x => x.top)), em = parseFloat(getComputedStyle(ps).fontSize);
                        const gap = (yt - tb) / em;
                        res.minGap = Math.min(res.minGap === undefined ? 9 : res.minGap, +gap.toFixed(2));
                        if (gap < 0.3) res.glued.push('«' + s + '» ' + gap.toFixed(2) + 'em');
                    }
                }
            });
            const f = a.querySelector('.bs-tk__pcard.focus');
            if (f) {
                const th = f.querySelector('.bs-tk__pth'), r = ring(th);
                res.ring = { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), wrap: [Math.round(wrap.top), Math.round(wrap.bottom)] };
                if (r.right > innerWidth * 0.95 + 1 || r.left < innerWidth * 0.05 - 1) res.cut.push('рамка фокуса вне безопасного поля 5% ' + JSON.stringify(res.ring));
                if (r.top < wrap.top - 0.5 || r.left < wrap.left - 0.5 || r.right > Math.min(wrap.right, innerWidth) + 0.5) res.cut.push('рамка фокуса «' + f.querySelector('.bs-tk__pt').textContent + '» режется окном сетки ' + JSON.stringify(res.ring));
                // название под постером в фокусе не закрыто рамкой
                const t = f.querySelector('.bs-tk__pt').getBoundingClientRect();
                res.ringToTitle = Math.round(t.top - r.bottom);
                if (t.top < r.bottom) res.cut.push('рамка фокуса наезжает на название (' + Math.round(r.bottom - t.top) + ' px)');
            }
            res.fs = [parseFloat(getComputedStyle(cards[0].querySelector('.bs-tk__pt')).fontSize), parseFloat(getComputedStyle(cards[0].querySelector('.bs-tk__ps')).fontSize)];
            return res;
        }, RING);
        o[label] = { cols: g.cols, fs: g.fs, words: g.words, minGap: g.minGap, ring: g.ring, ringToTitle: g.ringToTitle };
        if (g.fs[0] < min - 0.3 || g.fs[1] < min - 0.3) problems.push(tag + ' ' + label + ': подписи постеров мелкие (название ' + g.fs[0] + ' px, год ' + g.fs[1] + ' px; нужно ≥ ' + min + ')');
        if (!g.words) problems.push(tag + ' ' + label + ': нет названий под постерами');
        if (g.broken.length) problems.push(tag + ' ' + label + ': слова рвутся посреди слова: ' + [...new Set(g.broken)].join(', '));
        if (g.glued.length) problems.push(tag + ' ' + label + ': год прилип к названию (< .3em): ' + g.glued.slice(0, 3).join(', '));
        if (g.cut.length) problems.push(tag + ' ' + label + ': ' + [...new Set(g.cut)].join('; '));
        if (g.cols < 4) problems.push(tag + ' ' + label + ': в сетке мало столбцов (' + g.cols + ')');
    };
    await grid('grid');
    await shot('grid');
    // последний столбец первого ряда — рамка у правого края; потом ряд вниз
    for (let i = 0; i < 9; i++) await key('ArrowRight', 250);
    await page.waitForTimeout(300);
    await grid('grid-right');
    await key('ArrowDown', 700);
    await grid('grid-down');
    await shot('grid-down');
    await key('ArrowDown', 700);
    await grid('grid-down2');
    await key('Escape', 900);

    // ---- полки экрана раздела ----
    await page.evaluate(() => BSTurk.open());
    await page.waitForFunction(() => document.querySelectorAll('.activity--active .bs-tk__card.selector').length > 6, null, { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(1200);
    await key('ArrowDown', 600);                         // «По годам»
    for (let step = 0; step < 3; step++) {
        await key('ArrowDown', 800);
        const s = await page.evaluate(RING => {
            const ring = eval(RING), a = document.querySelector('.activity--active .bs-tk'), f = a.querySelector('.bs-tk__card.focus');
            if (!f) return null;
            const line = f.closest('.bs-tk__line'), rv = f.closest('.bs-tk__rv').getBoundingClientRect(), r = ring(f), em = parseFloat(a.style.fontSize) || 22;
            const txt = e => { const g = document.createRange(); g.selectNodeContents(e); return g.getBoundingClientRect(); };
            const own = txt(line.querySelector('.bs-tk__lt'));
            let next = line.nextElementSibling; while (next && next.style.display === 'none') next = next.nextElementSibling;
            const nx = next && next.querySelector('.bs-tk__lt') ? txt(next.querySelector('.bs-tk__lt')) : null;
            return { title: line.querySelector('.bs-tk__lt').textContent, above: +((r.top - own.bottom) / em).toFixed(2), below: nx ? +((nx.top - r.bottom) / em).toFixed(2) : null,
                clipped: r.top < rv.top - 0.5 || r.bottom > rv.bottom + 0.5 || r.left < rv.left - 0.5, ring: [Math.round(r.top), Math.round(r.bottom)], rv: [Math.round(rv.top), Math.round(rv.bottom)], vh: innerHeight, bottom: r.bottom };
        }, RING);
        (o.rows = o.rows || []).push(s);
        if (!s) { problems.push(tag + ' полки: нет карточки в фокусе'); break; }
        if (s.above < 0.4) problems.push(tag + ' полка «' + s.title + '»: заголовок касается рамки карточки в фокусе (зазор ' + s.above + 'em, нужно ≥ .4em)');
        if (s.below !== null && s.below < 0.4) problems.push(tag + ' полка «' + s.title + '»: заголовок следующей полки касается рамки (зазор ' + s.below + 'em)');
        if (s.clipped) problems.push(tag + ' полка «' + s.title + '»: рамка фокуса режется окном ряда ' + JSON.stringify(s));
        if (s.bottom > s.vh + 0.5) problems.push(tag + ' полка «' + s.title + '»: рамка фокуса ниже экрана');
        if (step === 0) await shot('rows');
    }
    await ctx.close();
}
await browser.close(); server.close();
console.log(JSON.stringify(out, null, 1));
if (problems.length) { console.log('\nПРОБЛЕМЫ:\n' + problems.join('\n')); process.exit(1); }
console.log('OK');
