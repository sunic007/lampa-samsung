// Замер постеров главной «Стрима» как на слабом ТВ: CPU ×6, сеть ~10 Мбит/с и 40 мс, userAgent Tizen.
// Первый запуск (пустой localStorage и кэш) и второй (тот же профиль). Пишет JSON: время от показа главной до первого и до
// всех видимых постеров, запросы картинок (адрес, размер копии TMDB, байты, ожидание в очереди браузера, из кэша ли),
// размер картинки на экране против размера копии.
//   node tests/poster-timing.mjs [--width 1920] [--cpu 6] [--mbit 10] [--rtt 40] [--out file.json] [--check]
// --check — проверка (правило 23): видимые постеры готовы не дольше бюджета при одинаковой задержке ответа картинки.
// ВНИМАНИЕ: --check меряет только ожидание сети — вместо постеров отдаются заглушки PNG 2×3 px, их декодирование ничего
// не стоит. Стоимость декодирования настоящих JPEG (w300/w500/w780) на слабом ТВ этот замер НЕ покрывает.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const arg = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };
const ROOT = process.env.BS_SRC ? path.resolve(process.env.BS_SRC) : path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src');
const WIDTH = +arg('--width', 1920), HEIGHT = Math.round(WIDTH * 9 / 16), CPU = +arg('--cpu', 6);
const MBIT = +arg('--mbit', 10), RTT = +arg('--rtt', 40), OUT = arg('--out', ''), CHECK = process.argv.includes('--check');
const LIMIT = +arg('--limit', 60000), DELAY = +arg('--delay', 700), BUDGET = +arg('--budget', 1800);
// постер 2×3 px (любой ненулевой naturalWidth — «загружен»)
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAADCAYAAAC56t6BAAAAEUlEQVR42mNk+M9QzwAEjDAGACCDAv8cI7IoAAAAAElFTkSuQmCC', 'base64');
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
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: WIDTH, height: HEIGHT }, locale: 'ru-RU',
    userAgent: 'Mozilla/5.0 (SMART-TV; Linux; Tizen 6.5) AppleWebKit/537.36 (KHTML, like Gecko) 85.0.4183.93/6.5 TV Safari/537.36' });
await ctx.addInitScript(() => { try {
    localStorage.setItem('bs_gh_update', 'false'); localStorage.setItem('bs_look_asked', '1'); localStorage.setItem('bs_home_style', 'stream');
} catch (e) {} });

// Видимые картинки главной: готовность, адрес, размер на экране и у копии.
const VISIBLE = () => {
    const act = document.querySelector('.activity--active');
    if (!act) return null;
    const out = [];
    act.querySelectorAll('img').forEach(im => {
        const r = im.getBoundingClientRect();
        if (r.width < 20 || r.height < 20 || r.bottom <= 0 || r.top >= innerHeight || r.right <= 0 || r.left >= innerWidth) return;
        if (getComputedStyle(im).visibility === 'hidden' || +getComputedStyle(im).opacity === 0 && !im.closest('.card')) return;
        const src = im.currentSrc || im.src || '';
        if (!/\/t\/p\//.test(src) && !im.closest('.card')) return;
        const kind = im.closest('.card--wide') ? 'wide' : im.closest('.card-episode, .full-episode') ? 'episode' : im.closest('.card') ? 'poster' :
            im.closest('.bs-sh__hero, .bs-hero, [class*="hero"]') ? 'hero' : (im.className || 'img').toString().slice(0, 30);
        out.push({ kind, src, done: im.complete && im.naturalWidth > 0 && /\/t\/p\//.test(src), cssW: Math.round(r.width), cssH: Math.round(r.height), natW: im.naturalWidth });
    });
    return out;
};

async function launch(label) {
    const page = await ctx.newPage();
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: RTT, downloadThroughput: MBIT * 125000, uploadThroughput: MBIT * 62500 });
    if (CPU > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU });
    // --check: картинки TMDB отвечают с одной и той же задержкой (как image.tmdb.org отсюда: первый байт 0,5–1 с),
    // чтобы замер не зависел от сети. Маршрут Playwright отключает HTTP-кэш — в этом режиме оба запуска без кэша.
    if (CHECK) await page.route(/\/t\/p\//, r => setTimeout(() => r.fulfill({ status: 200, contentType: 'image/png',
        headers: { 'Cache-Control': 'public, max-age=31919000', 'Access-Control-Allow-Origin': '*' }, body: PNG }).catch(() => {}), DELAY));
    const t0 = Date.now(), reqs = new Map();
    let inflight = 0, peak = 0;
    cdp.on('Network.requestWillBeSent', e => {
        if (e.type !== 'Image' || !/^https?:/.test(e.request.url) || /127\.0\.0\.1/.test(e.request.url)) return;
        inflight++; peak = Math.max(peak, inflight);
        reqs.set(e.requestId, { url: e.request.url, at: Date.now() - t0, prio: e.request.initialPriority });
    });
    cdp.on('Network.requestServedFromCache', e => { const r = reqs.get(e.requestId); if (r) r.memCache = true; });
    cdp.on('Network.responseReceived', e => { const r = reqs.get(e.requestId); if (!r) return;
        r.status = e.response.status; r.disk = e.response.fromDiskCache; r.cc = e.response.headers['cache-control'] || e.response.headers['Cache-Control'] || '';
        const t = e.response.timing; if (t) { r.queued = Math.round(t.dnsStart > 0 ? t.dnsStart : t.connectStart > 0 ? t.connectStart : t.sendStart); r.ttfb = Math.round(t.receiveHeadersEnd - t.sendStart); r.conn = t.connectStart >= 0 ? Math.round(t.connectEnd - t.connectStart) : 0; } });
    const end = (e, failed) => { const r = reqs.get(e.requestId); if (!r || r.end !== undefined) return; inflight--; r.end = Date.now() - t0; r.bytes = e.encodedDataLength || 0; if (failed) r.failed = e.errorText || 'failed'; };
    cdp.on('Network.loadingFinished', e => end(e));
    cdp.on('Network.loadingFailed', e => end(e, true));
    await page.goto(base + 'index.html');
    await page.waitForSelector('.activity--active .bs-sh__btn--main.focus, .activity--active .card', { timeout: LIMIT });
    const home = Date.now() - t0;
    let first = 0, all = 0, last = null;
    for (;;) {
        const v = await page.evaluate(VISIBLE);
        const ms = Date.now() - t0 - home;
        if (v && v.length) {
            const cards = v.filter(x => x.kind !== 'hero' || true);
            if (!first && cards.some(x => x.done && x.kind !== 'hero')) first = ms;
            last = cards;
            if (cards.length >= 4 && cards.every(x => x.done)) { all = ms; break; }
        }
        if (ms > LIMIT) break;
        await page.waitForTimeout(100);
    }
    await page.waitForTimeout(1500);
    const list = [...reqs.values()];
    const size = u => { const m = /\/t\/p\/(w\d+|original)\//.exec(u); return m ? m[1] : '?'; };
    const host = u => { try { return new URL(u).host; } catch (e) { return '?'; } };
    const byHost = {}, bySize = {};
    list.forEach(r => { const h = host(r.url); byHost[h] = (byHost[h] || 0) + 1; const s = size(r.url); bySize[s] = (bySize[s] || 0) + 1; });
    const fromCache = list.filter(r => r.disk || r.memCache).length;
    const visible = (last || []).map(x => ({ kind: x.kind, size: size(x.src), host: host(x.src), cssW: x.cssW, cssH: x.cssH, natW: x.natW, done: x.done }));
    const kinds = {};
    visible.forEach(x => { const k = kinds[x.kind] || (kinds[x.kind] = { n: 0, done: 0, sizes: {}, cssW: x.cssW, natW: x.natW, hosts: {} }); k.n++; if (x.done) k.done++; k.sizes[x.size] = (k.sizes[x.size] || 0) + 1; k.hosts[x.host] = (k.hosts[x.host] || 0) + 1; });
    const res = { label, width: WIDTH, homeMs: home, firstPosterMs: first, allVisibleMs: all || -1, visibleCount: visible.length,
        visibleDone: visible.filter(x => x.done).length, kinds, images: list.length, fromCache, peakInFlight: peak, byHost, bySize,
        kbTotal: Math.round(list.reduce((s, r) => s + (r.bytes || 0), 0) / 1024),
        failed: list.filter(r => r.failed || r.status >= 400).map(r => ({ url: r.url.slice(0, 90), err: r.failed || r.status, at: r.at, end: r.end })),
        timeline: list.sort((a, b) => a.at - b.at).slice(0, 40).map(r => [r.at - home, r.end - home, size(r.url), host(r.url), Math.round((r.bytes || 0) / 1024) + 'k', r.prio, r.disk || r.memCache ? 'cache' : '', (r.cc || '').slice(0, 30)]) };
    await page.close();
    return res;
}

const out = {};
try {
    out.cold = await launch('first');
    out.warm = await launch('second');
} finally { await browser.close(); server.close(); }
const json = JSON.stringify(out, null, 1);
if (OUT) fs.writeFileSync(OUT, json);
console.log(json);
if (CHECK) {
    // Каждая картинка отвечает через DELAY мс; видимые постеры (афиша, логотип и первый ряд) должны встать за BUDGET мс
    // после показа главной — и при первом запуске, и при втором (localStorage уже заполнен).
    const problems = [];
    for (const run of [out.cold, out.warm]) {
        if (run.allVisibleMs < 0) problems.push(run.label + ': видимые постеры не готовы за ' + LIMIT + ' мс');
        else if (run.allVisibleMs > BUDGET) problems.push(run.label + ': видимые постеры готовы через ' + run.allVisibleMs + ' мс после главной (бюджет ' + BUDGET + ' мс при ответе картинки ' + DELAY + ' мс)');
        if (run.peakInFlight > 6) problems.push(run.label + ': одновременно ' + run.peakInFlight + ' запросов картинок (больше 6 — браузер ставит их в свою очередь без приоритета)');
    }
    if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
}
