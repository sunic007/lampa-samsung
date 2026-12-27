// Шаг качества вверх по буферу (src/bsplayer.js, abrUp*). Владелец 2026-12-28, свой ТВ, внутренний плеер hls.js, «Ёлки 1914»
// через VeoVeo: качество упало до 402p и не вернулось, хотя сервер отдавал ~1,9 Мбит/с, верхнее качество фильма ~1,7 Мбит/с,
// остановок нет, буфер 37 с. hls.js идёт вверх, только если битрейт ≤ abrBandWidthUpFactor (0,7) × оценка сети, а CDN,
// который отдаёт поток почти со скоростью фильма, такую оценку не даёт никогда. dash.js в этом случае решает по буферу
// (BOLA). Наш шаг: буфер впереди ≥ 25 с, 2 мин без остановок, качество ниже верхнего разрешённого — на один уровень вверх
// (hls.loadLevel, без сброса буфера), не чаще раза в 30 с; уровень держим вручную только до первого его куска, дальше —
// авто hls.js (для уже скачанного уровня множитель 0,95, а не 0,7 — остаётся, если сеть тянет); остановка, буфер < 10 с
// или ошибка загрузки после нашего шага — назад в авто и 10 мин без шагов.
//
// Проверка в настоящем Chrome (нужен H.264 в MSE — у Chromium из playwright его нет, берём channel 'chrome'):
//   off      — выключатель bs_hls_abr_up=false (как без нас): сеть 1,5 Мбит/с (оценка hls.js ~1,2 М), уровни 300/600/1000
//              кбит/с — буфер полный, остановок нет, а hls.js сидит на 600 и до 1000 не поднимается (1000 > 0,7 × 1,2 М);
//   on       — наш шаг: поднимается до 1000, после первого куска 1000 отпускаем в авто — hls.js остаётся на 1000
//              (0,95 × 1,2 М > 1000), остановок нет;
//   stall    — после нашего шага сеть падает до 0,4 Мбит/с: буфер тает — возврат в авто со штрафом, hls.js опускается сам,
//              настоящая остановка (если есть) — уже после возврата в авто, шагов больше нет;
//   reattach — сразу после шага видео отключают и подключают снова (так ядро делает с заставкой на паузе) — авто, а не
//              «выбрано вручную» до конца фильма.
// Пороги в проверке ускорены (BSPlayer._abrUp.cfg: буфер 20/5 с, тишина 10 с, шаг раз в 8 с) — логика та же.
// Поток — куски tests/fixtures/hls-slow (16 с, ~28 КБ), повторены 10 раз через EXT-X-DISCONTINUITY; каждый уровень —
// те же куски, добитые пустыми пакетами TS (PID 0x1FFF) до размера «битрейт × 16 с», отдаются по капле со скоростью сети.
//
//   node tests/hls-abr-up.mjs   — выход 0: всё так; 1: нет; 3: SKIPPED — нет системного Chrome с H.264.
// В CI не подключён (нужен системный Chrome); запускать вручную перед выпуском правок плеера.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const HERE = path.dirname(fileURLToPath(import.meta.url)), SRC = path.join(HERE, '..', 'src'), FX = path.join(HERE, 'fixtures', 'hls-slow');
const LEVELS = [300000, 600000, 1000000], NET = 1500000, NET_SLOW = 400000, SEG = 16, LOOPS = 10, RUN_MS = 60000;
const BASE_TS = [0, 1, 2].map(n => fs.readFileSync(path.join(FX, 's' + n + '.ts')));
const NULL_PKT = Buffer.alloc(188, 0xff); NULL_PKT[0] = 0x47; NULL_PKT[1] = 0x1f; NULL_PKT[2] = 0xff; NULL_PKT[3] = 0x10;
const padded = {};
function seg(lvl, n) {
    const k = lvl + '_' + n;
    if (padded[k]) return padded[k];
    const want = Math.round(LEVELS[lvl] * SEG / 8), base = BASE_TS[n], cnt = Math.max(0, Math.ceil((want - base.length) / 188));
    const out = Buffer.alloc(base.length + cnt * 188);
    base.copy(out, 0);
    for (let i = 0; i < cnt; i++) NULL_PKT.copy(out, base.length + i * 188);
    return (padded[k] = out);
}
function master() {
    const res = ['320x180', '640x360', '1280x720'];
    return '#EXTM3U\n' + LEVELS.map((b, i) => '#EXT-X-STREAM-INF:BANDWIDTH=' + b + ',RESOLUTION=' + res[i] + '\nl' + i + '.m3u8\n').join('');
}
function levelPl(lvl) {
    let s = '#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-TARGETDURATION:' + SEG + '\n#EXT-X-MEDIA-SEQUENCE:0\n#EXT-X-PLAYLIST-TYPE:VOD\n';
    for (let l = 0; l < LOOPS; l++) {
        if (l) s += '#EXT-X-DISCONTINUITY\n';
        for (let n = 0; n < 3; n++) s += '#EXTINF:' + SEG + '.000000,\nl' + lvl + '/' + l + '_' + n + '.ts\n';
    }
    return s + '#EXT-X-ENDLIST\n';
}
const rate = {};                                                       // сеть по странице, бит/с
const server = http.createServer((req, res) => {
    const u = req.url.split('?')[0];
    if (u === '/') { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end('<!doctype html><video id=v muted playsinline></video>'); }
    if (u === '/hls.js' || u === '/bsplayer.js') {
        res.writeHead(200, { 'Content-Type': 'application/javascript' });
        return res.end(fs.readFileSync(path.join(SRC, u === '/hls.js' ? 'vender/hls/hls.js' : 'bsplayer.js')));
    }
    let m = /^\/p\/(\w+)\/rate$/.exec(u);
    if (m) { rate[m[1]] = +req.url.split('?')[1] || NET; res.writeHead(204); return res.end(); }
    m = /^\/p\/(\w+)\/(master|l(\d))\.m3u8$/.exec(u);
    if (m) {
        res.writeHead(200, { 'Content-Type': 'application/vnd.apple.mpegurl' });
        return res.end(m[2] === 'master' ? master() : levelPl(+m[3]));
    }
    m = /^\/p\/(\w+)\/l(\d)\/(\d+)_(\d)\.ts$/.exec(u);
    if (!m) { res.writeHead(404); return res.end(); }
    const page = m[1], data = seg(+m[2], +m[4]);
    res.writeHead(200, { 'Content-Type': 'video/mp2t', 'Content-Length': data.length });
    const step = 50;
    let off = 0;
    const iv = setInterval(() => {                                     // по капле со скоростью сети этой страницы
        if (res.destroyed) return clearInterval(iv);
        const chunk = Math.max(188, Math.round((rate[page] || NET) * step / 8000));
        res.write(data.subarray(off, off + chunk)); off += chunk;
        if (off >= data.length) { clearInterval(iv); res.end(); }
    }, step);
    req.on('close', () => clearInterval(iv));
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const BASE = 'http://127.0.0.1:' + server.address().port;

let browser;
const SKIP = () => { console.log('SKIPPED: нет Chrome с H.264 (tests/hls-abr-up.mjs)'); server.close(); process.exit(3); };
try { browser = await chromium.launch({ channel: 'chrome' }); } catch (e) { SKIP(); }

/** Страница как плеер Lampa: hls.js из пакета, наш bsplayer.js с перехватом trigger, Hls с config ядра. */
async function run(mode) {
    const p = await browser.newPage();
    await p.goto(BASE + '/');
    await p.addScriptTag({ url: '/hls.js' });
    await p.addScriptTag({ url: '/bsplayer.js' });
    const ok = await p.evaluate(() => !!(window.Hls && Hls.isSupported() && window.MediaSource && MediaSource.isTypeSupported('video/mp4; codecs="avc1.42E01E"')));
    if (!ok) { await p.close(); return null; }
    await p.evaluate(({ mode, NET_SLOW }) => {
        if (mode === 'off') localStorage.setItem('bs_hls_abr_up', 'false'); else localStorage.removeItem('bs_hls_abr_up');
        const A = window.BSPlayer && BSPlayer._abrUp;
        if (A && A.cfg) { A.cfg.up = 20; A.cfg.down = 5; A.cfg.quiet = 10000; A.cfg.every = 8000; }
        if (window.BSPlayer && BSPlayer._hlsSeg && BSPlayer._hlsSeg.hookHls) BSPlayer._hlsSeg.hookHls();
        const t0 = performance.now(), S = window.S = { mode, hasAbr: !!A, first: 0, waitAfterFirst: 0, frags: [], maxBuf: 0, maxLvl: -1, slowAt: 0, err: [], waits: [] };
        const timeout = 10000;
        const h = window.h = new Hls({ manifestLoadTimeout: timeout, manifestLoadMaxRetryTimeout: 30000, renderTextTracksNatively: false,
            xhrSetup: function xhrSetup(xhr) { xhr.timeout = timeout; } });
        const v = document.getElementById('v');
        h.on(Hls.Events.FRAG_LOADED, (_, d) => { if (d.frag && d.frag.type === 'main') { S.frags.push([Math.round(performance.now() - t0), d.frag.level]); if (d.frag.level > S.maxLvl) S.maxLvl = d.frag.level; } });
        h.on(Hls.Events.ERROR, (_, d) => { S.err.push(d.details + (d.fatal ? ' fatal' : '')); });
        h.loadSource('/p/' + mode + '/master.m3u8'); h.attachMedia(v);
        h.on(Hls.Events.MANIFEST_PARSED, () => { v.play().catch(() => {}); });
        v.addEventListener('waiting', () => { if (S.first && !v.seeking) { S.waitAfterFirst++; S.waits.push(Math.round(performance.now() - t0)); } });
        v.addEventListener('timeupdate', () => { if (!S.first && v.currentTime > 0.2) S.first = performance.now() - t0; });
        setInterval(() => {
            const bf = v.buffered; let a = 0;
            for (let i = 0; i < bf.length; i++) if (bf.start(i) <= v.currentTime + 0.3 && bf.end(i) >= v.currentTime) a = bf.end(i) - v.currentTime;
            S.buf = a; if (a > S.maxBuf) S.maxBuf = a; S.t = v.currentTime; S.auto = h.autoLevelEnabled; S.bw = Math.round(h.bandwidthEstimate || 0);
            const st = A && A.state ? A.state(h) : null;
            S.steps = st ? st.steps : 0; S.off = st ? st.offUntil > Date.now() : false; S.offInf = st ? st.offUntil === Infinity : false; S.ours = st ? st.ours : -1; S.lastStall = st ? st.lastStall : 0;
            if (mode === 'reattach' && S.steps > 0 && S.ours >= 0 && !S.reAt) { S.reAt = performance.now() - t0; S.manualAtRe = !h.autoLevelEnabled; h.detachMedia(); h.attachMedia(v); }
            if (mode === 'stall' && S.steps > 0 && !S.slowAt) { S.slowAt = performance.now() - t0; S.stepsAtSlow = S.steps; fetch('/p/stall/rate?' + NET_SLOW); }
            if (S.slowAt && S.off && !S.backAt) { S.backAt = performance.now() - t0; S.bufAtBack = +a.toFixed(1); }
        }, 250);
    }, { mode, NET_SLOW });
    await p.waitForTimeout(RUN_MS);
    const S = await p.evaluate(() => window.S);
    await p.close();
    return S;
}

let fail = 0, pass = 0;
const t = (name, cond, info) => { if (cond) pass++; else { fail++; console.log('FAIL', name, info ? JSON.stringify(info) : ''); } };
const brief = s => JSON.stringify({ reAt: s.reAt, waits: s.waits, maxLvl: s.maxLvl, maxBuf: +s.maxBuf.toFixed(1), wait: s.waitAfterFirst, bw: s.bw, auto: s.auto, steps: s.steps, ours: s.ours, off: s.off, slowAt: s.slowAt, backAt: s.backAt, bufAtBack: s.bufAtBack, frags: s.frags.map(f => f[1]).join('') });
try {
    const [off, on, stall, re] = await Promise.all([run('off'), run('on'), run('stall'), run('reattach')]);
    if (!off || !on || !stall || !re) { console.log('SKIPPED: нет Chrome с H.264 (tests/hls-abr-up.mjs)'); process.exitCode = 3; }
    else {
        t('off (bs_hls_abr_up=false): буфер полный (≥ 20 с), остановок нет', off.maxBuf >= 20 && off.first > 0 && off.waitAfterFirst === 0, off);
        t('off: hls.js сам до верхнего уровня не поднимается (проблема владельца)', off.maxLvl < 2, off);
        t('on: шаг вверх есть (BSPlayer._abrUp)', on.hasAbr === true && on.steps >= 1, on);
        t('on: поднялся до верхнего уровня (1000 кбит/с)', on.maxLvl === 2, on);
        const tail = (s, n) => s.frags.slice(-n).map(f => f[1]);
        t('on: после первого куска 1000 — авто hls.js, и он остаётся на 1000 (без штрафа)', on.off === false && on.auto === true && on.ours === -1 && tail(on, 2).join() === '2,2', on);
        t('on: наш loadLevel не принят за выбор человека (буфер не сбрасывается)', on.offInf === false, on);
        t('on: остановок нет', on.first > 0 && on.waitAfterFirst === 0, on);
        t('stall: после нашего шага сеть упала — назад в авто', stall.slowAt > 0 && stall.backAt > stall.slowAt && stall.auto === true && stall.ours === -1, stall);
        t('stall: шаги выключены на 10 мин — больше шагов нет', stall.off === true && stall.steps === stall.stepsAtSlow, stall);
        t('stall: hls.js в авто сам опустился ниже 1000', stall.frags.filter(f => f[0] > stall.backAt).every(f => f[1] < 2) && stall.frags.some(f => f[0] > stall.backAt), stall);
        t('stall: настоящая остановка (если была) — уже после возврата в авто, записана как остановка', stall.waits.every(w => w > stall.backAt) && (!stall.waits.length || stall.lastStall > 0), stall);
        t('reattach: шаг был, видео переподключено, пока держали уровень', re.reAt > 0 && re.manualAtRe === true, re);
        t('reattach: после переподключения — авто, не «выбрано вручную»', re.auto === true && re.offInf === false, re);
        console.log('            reattach', brief(re));
        console.log('hls-abr-up: off', brief(off), '\n            on', brief(on), '\n            stall', brief(stall));
        console.log('hls-abr-up: ' + pass + ' passed, ' + fail + ' failed');
        process.exitCode = fail ? 1 : 0;
    }
} finally { await browser.close(); server.close(); }
