// Тайм-аут xhr ядра рвёт куски видео (src/bsplayer.js, hlsSegTimeout). Владелец 2026-12-27, свой ТВ, внутренний плеер
// hls.js, источник HDVB: раз в ~10 с «ошибка hls.js», куски перекачиваются, качество скачет 402↔714, остановки, 14 с до
// картинки — при сети 21 Мбит/с и фильме 3,8 Мбит/с. Причина — ядро (src/app.js createProgram): xhrSetup ставит
// xhr.timeout = hls_manifest_timeout || 10000 на КАЖДЫЙ запрос hls.js, то есть кусок 4 МБ обязан скачаться целиком за
// 10 с (у самого hls.js на кусок 120 с). Ядро не правим (его меняют обновления) — наш перехват оставляет 10 с только
// плейлистам.
//
// Проверка в настоящем Chrome (нужен H.264 в MSE — у Chromium из playwright его нет, берём channel 'chrome'):
//   core — выключатель bs_hls_seg_timeout=false (как ядро без нас): кусок, который качается 11,5 с, рвётся — fragLoadError,
//          буфер кончается, видео встаёт (waiting после первой картинки);
//   fix  — наш перехват: ни одной ошибки hls.js, ни одной остановки после первой картинки, буфер не меньше 2 с;
//   hang — плейлист, который не отвечает, по-прежнему рвётся тайм-аутом xhr ядра примерно через 10 с (у hls.js здесь
//          свой manifestLoadTimeout поднят до 30 с, чтобы сработать мог только тайм-аут xhr — он и проверяется).
// Поток — tests/fixtures/hls-slow (3 куска по 16 с, 160×90, ffmpeg testsrc, ~86 КБ); первый кусок отдаётся сразу,
// остальные — по капле 11,5 с.
//
//   node tests/hls-timeout.mjs   — выход 0: всё так; 1: нет; 3: SKIPPED — нет системного Chrome с H.264 (проверка
//   пропущена; на Chromium из playwright не откатываемся — там нет H.264, «зелёное» было бы ложным).
// В CI не подключён (нужен системный Chrome); запускать вручную перед выпуском правок плеера.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const HERE = path.dirname(fileURLToPath(import.meta.url)), SRC = path.join(HERE, '..', 'src'), FX = path.join(HERE, 'fixtures', 'hls-slow');
const SLOW_MS = 11500, TTFB = 300, RUN_MS = 27000;
const server = http.createServer((req, res) => {
    const u = req.url.split('?')[0];
    if (u === '/') { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end('<!doctype html><video id=v muted playsinline></video>'); }
    if (u === '/hls.js' || u === '/bsplayer.js') {
        res.writeHead(200, { 'Content-Type': 'application/javascript' });
        return res.end(fs.readFileSync(path.join(SRC, u === '/hls.js' ? 'vender/hls/hls.js' : 'bsplayer.js')));
    }
    if (u === '/hang.m3u8') return;                                   // плейлист, который не отвечает
    if (u === '/v/i.m3u8') { setTimeout(() => { res.writeHead(200, { 'Content-Type': 'application/vnd.apple.mpegurl' }); res.end(fs.readFileSync(path.join(FX, 'i.m3u8'))); }, 100); return; }
    const m = /^\/v\/s(\d)\.ts$/.exec(u);
    if (!m) { res.writeHead(404); return res.end(); }
    const data = fs.readFileSync(path.join(FX, 's' + m[1] + '.ts'));
    res.writeHead(200, { 'Content-Type': 'video/mp2t', 'Content-Length': data.length });
    if (m[1] === '0') return res.end(data);
    const step = 100, chunk = Math.max(1, Math.ceil(data.length / ((SLOW_MS - TTFB) / step)));
    let off = 0, iv = null;
    const go = setTimeout(() => { iv = setInterval(() => { if (res.destroyed) return clearInterval(iv); res.write(data.subarray(off, off + chunk)); off += chunk; if (off >= data.length) { clearInterval(iv); res.end(); } }, step); }, TTFB);
    req.on('close', () => { clearTimeout(go); clearInterval(iv); });
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const BASE = 'http://127.0.0.1:' + server.address().port;

let browser;
const SKIP = () => { console.log('SKIPPED: нет Chrome с H.264 (tests/hls-timeout.mjs)'); server.close(); process.exit(3); };
try { browser = await chromium.launch({ channel: 'chrome' }); } catch (e) { SKIP(); }

/** Страница как плеер Lampa: hls.js из пакета, наш bsplayer.js с перехватом, Hls с тем же config, что у ядра. */
async function run(mode) {
    const p = await browser.newPage();
    await p.goto(BASE + '/');
    await p.addScriptTag({ url: '/hls.js' });
    await p.addScriptTag({ url: '/bsplayer.js' });
    const ok = await p.evaluate(() => !!(window.Hls && Hls.isSupported() && window.MediaSource && MediaSource.isTypeSupported('video/mp4; codecs="avc1.42E01E"')));
    if (!ok) { await p.close(); return null; }
    await p.evaluate(({ mode }) => {
        if (mode === 'core') localStorage.setItem('bs_hls_seg_timeout', 'false'); else localStorage.removeItem('bs_hls_seg_timeout');
        const hooked = window.BSPlayer && BSPlayer._hlsSeg ? BSPlayer._hlsSeg.hook(window.Hls) : false;
        const t0 = performance.now(), S = window.S = { mode, hooked, err: [], first: 0, waitAfterFirst: 0, minAhead: 99, xhrTimeouts: 0, errAt: 0 };
        // как src/app.js createProgram (ядро 3.5.x): тот же config и xhrSetup
        const timeout = 10000;
        const h = window.h = new Hls({
            manifestLoadTimeout: mode === 'hang' ? 30000 : timeout,   // hang: пусть рвёт только тайм-аут xhr
            manifestLoadMaxRetryTimeout: 30000,
            renderTextTracksNatively: false,
            xhrSetup: function xhrSetup(xhr) { xhr.timeout = timeout; xhr.ontimeout = function () { S.xhrTimeouts++; }; }
        });
        h.on(Hls.Events.ERROR, (_, d) => { if (!S.errAt) S.errAt = performance.now() - t0; S.err.push(d.details + (d.fatal ? ' fatal' : '')); });
        const v = document.getElementById('v');
        if (mode === 'hang') { h.loadSource('/hang.m3u8'); return; }
        h.loadSource('/v/i.m3u8'); h.attachMedia(v);
        h.on(Hls.Events.MANIFEST_PARSED, () => { v.play().catch(() => {}); });
        v.addEventListener('waiting', () => { if (S.first) S.waitAfterFirst++; });
        v.addEventListener('timeupdate', () => { if (!S.first && v.currentTime > 0.2) S.first = performance.now() - t0; });
        setInterval(() => {
            if (!S.first) return;
            const bf = v.buffered; let a = 0;
            for (let i = 0; i < bf.length; i++) if (bf.start(i) <= v.currentTime + 0.3 && bf.end(i) >= v.currentTime) a = bf.end(i) - v.currentTime;
            if (v.currentTime < 46 && a < S.minAhead) S.minAhead = a;   // конец фильма (48 с) — не провал буфера
            S.t = v.currentTime;
        }, 250);
    }, { mode });
    await p.waitForTimeout(mode === 'hang' ? 13000 : RUN_MS);
    const S = await p.evaluate(() => window.S);
    await p.close();
    return S;
}

let fail = 0, pass = 0;
const t = (name, cond, info) => { if (cond) pass++; else { fail++; console.log('FAIL', name, info ? JSON.stringify(info) : ''); } };
try {
    const [core, fix, hang] = await Promise.all([run('core'), run('fix'), run('hang')]);
    if (!core || !fix || !hang) { console.log('SKIPPED: нет Chrome с H.264 (tests/hls-timeout.mjs)'); process.exitCode = 3; }
    else {
        t('core (bs_hls_seg_timeout=false): кусок 11,5 с рвётся тайм-аутом xhr ядра — fragLoadError', core.err.some(e => /^fragLoad/.test(e)) && core.xhrTimeouts > 0, core);
        t('core: буфер кончается, видео встаёт после первой картинки', core.first > 0 && (core.waitAfterFirst > 0 || core.minAhead < 0.5), core);
        t('fix: перехват поставлен', fix.hooked === true, fix);
        t('fix: ни одной ошибки hls.js и ни одного тайм-аута xhr на кусках', fix.err.length === 0 && fix.xhrTimeouts === 0, fix);
        t('fix: первая картинка есть, после неё ни одной остановки', fix.first > 0 && fix.first < 5000 && fix.waitAfterFirst === 0, fix);
        t('fix: буфер не опускается ниже 2 с', fix.minAhead > 2 && fix.t > 20, fix);
        t('hang: плейлист без ответа — сработал тайм-аут xhr ядра, ошибка примерно через 10 с (тайм-аут плейлистов остался)', hang.xhrTimeouts > 0 && hang.err.length > 0 && hang.errAt > 9000 && hang.errAt < 12500 && /manifestLoad/.test(hang.err[0]), hang);
        console.log('hls-timeout: core', JSON.stringify({ err: core.err.length, xhrTo: core.xhrTimeouts, wait: core.waitAfterFirst, minBuf: +core.minAhead.toFixed(2) }),
            '· fix', JSON.stringify({ err: fix.err.length, first: Math.round(fix.first), wait: fix.waitAfterFirst, minBuf: +fix.minAhead.toFixed(2) }),
            '· hang', JSON.stringify({ errAt: Math.round(hang.errAt), xhrTo: hang.xhrTimeouts, err: hang.err[0] }));
        console.log('hls-timeout: ' + pass + ' passed, ' + fail + ' failed');
        process.exitCode = fail ? 1 : 0;
    }
} finally { await browser.close(); server.close(); }
