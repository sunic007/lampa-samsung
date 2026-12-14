// Сезонный слой (src/bsseason.js) и память видеокарты ТВ. Владелец 2026-12-11: «нажимаю Назад во время видео — чёрный экран,
// ещё раз Назад — открывается карточка, медленно». Слой снега прячется на время видео (body.bs-ssn-off) и возвращается в
// момент закрытия плеера. Три его «листа» — отдельные слои композитора больше экрана (130 % × 248 %): на 1920×1080 это
// 3 × 2496×2678×4 ≈ 80 МБ текстур при ~63 МБ у всей карточки фильма. В Chrome с ограниченной памятью видеокарты
// (--force-gpu-mem-available-mb=64) экран под плеером со снегом остаётся без содержимого, без снега — рисуется весь.
// Проверка: сколько памяти слоёв добавляет сезонный слой (LayerTree из CDP, ширина × высота × 4). Предел — один экран
// с запасом (стандарт §C2: полноэкранный слой FHD ≈ 8 МБ).
//
//   node tests/season-layers.mjs [--look stream|lampa|kinozal|podborki|vitrina]   — выход 0: в пределе; 1: слой дороже предела
//   (по умолчанию «Стрим»; на главных со своим фоном снег под текстом афиши — текст держится своими слоями, проверять все виды)
//
// Отдельный файл: в общий прогон browser-smoke.mjs не входит.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src');
const LIMIT_MB = 16, W = 1920, H = 1080, LOOK = process.argv.includes('--look') ? process.argv[process.argv.indexOf('--look') + 1] : 'stream';
const TYPES = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
    const p = path.normalize(path.join(ROOT, decodeURIComponent(req.url.split('?')[0])));
    if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' });
    fs.createReadStream(p).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch();
let code = 1;
try {
    const page = await (await browser.newContext({ viewport: { width: W, height: H }, locale: 'ru-RU' })).newPage();
    await page.addInitScript(look => {
        localStorage.setItem('bs_gh_update', 'false'); localStorage.setItem('bs_look_asked', '1');
        localStorage.setItem('bs_home_style', look); localStorage.setItem('bs_season', 'winter');
    }, LOOK);
    await page.goto(`http://127.0.0.1:${server.address().port}/index.html`);
    // слой на главной «Стрима» стоит внутри экрана (.bs-sh), а не прямо в body (дизайн-аудит 2026-12-14, №01)
    await page.waitForSelector('.bs-ssn', { state: 'attached', timeout: 90000 });
    await page.waitForTimeout(3000);
    const cdp = await page.context().newCDPSession(page);
    let layers = [];
    cdp.on('LayerTree.layerTreeDidChange', e => { if (e.layers) layers = e.layers; });
    await cdp.send('DOM.getDocument');
    await cdp.send('LayerTree.enable');
    // память слоёв с содержимым; off — как во время видео (слой спрятан классом)
    const measure = async off => {
        await page.evaluate(v => { document.body.classList.toggle('bs-ssn-off', v); }, off);
        await page.waitForTimeout(1500);
        const draw = layers.filter(l => l.drawsContent);
        // слой холста хранит картинку размером самого холста (canvas.width × height), а не размером на экране
        let mb = 0;
        for (const l of draw) {
            let px = l.width * l.height;
            if (l.backendNodeId) try {
                const { object } = await cdp.send('DOM.resolveNode', { backendNodeId: l.backendNodeId });
                const { result } = await cdp.send('Runtime.callFunctionOn', { objectId: object.objectId, returnByValue: true,
                    functionDeclaration: 'function(){return this.nodeName==="CANVAS"?this.width*this.height:-1}' });
                if (result.value >= 0) px = result.value;
            } catch (e) {}
            mb += px * 4 / 1048576;
        }
        return { n: draw.length, mb,
            big: draw.filter(l => l.width * l.height > W * H * 1.05).map(l => l.width + '×' + l.height) };
    };
    const off = await measure(true), on = await measure(false);
    const add = on.mb - off.mb;
    console.log(JSON.stringify({ look: LOOK, screen: W + '×' + H, withoutSeason: { layers: off.n, mb: +off.mb.toFixed(1) },
        withSeason: { layers: on.n, mb: +on.mb.toFixed(1), biggerThanScreen: on.big }, seasonAddsMb: +add.toFixed(1), limitMb: LIMIT_MB }, null, 1));
    if (!on.n || !off.n) console.error('FAIL: слои не получены от браузера');
    else if (add > LIMIT_MB) console.error('FAIL: сезонный слой добавляет ' + add.toFixed(1) + ' МБ памяти слоёв (предел ' + LIMIT_MB + ')');
    else { console.log('OK'); code = 0; }
} catch (e) { console.error('FAIL: ' + e.message); }
await browser.close(); server.close();
process.exit(code);
