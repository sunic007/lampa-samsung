// «Все серии» (аудит дизайна №18): колонка слева — заголовок, сезоны, «Источник ▾», подсказка — целиком в безопасной зоне
// ТВ (низ ≤ 95% высоты) и при длинном списке сезонов; сезон в фокусе виден целиком (ни один предок с overflow его не режет),
// до последнего сезона и «Источника» доходим стрелкой вниз. 1920×1080 и 1280×720, размер интерфейса «Меньше» и «Обычный».
//   node tests/episodes-hint.mjs [--shots <папка>]
// Сезоны — в карточке (сети для списка не нужно); серии и ядро Lampa — из сети, как в browser-smoke.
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
const seasons = n => Array.from({ length: n }, (_, i) => ({ season_number: i + 1, name: 'Сезон ' + (i + 1), episode_count: 10, air_date: '2011-04-17' }));

const browser = await chromium.launch();
const problems = [], out = {};
for (const size of ['small', 'normal']) for (const [w, h] of [[1920, 1080], [1280, 720]]) {
    const page = await (await browser.newContext({ viewport: { width: w, height: h }, locale: 'ru-RU' })).newPage();
    await page.addInitScript(([size]) => { try { localStorage.setItem('interface_size', size); localStorage.setItem('bs_gh_update', 'false'); localStorage.setItem('bs_look_asked', '1');
        localStorage.setItem('bs_home_style', 'stream'); localStorage.removeItem('bs_upd'); } catch (e) {} }, [size]);
    await page.goto(base + 'index.html');
    const up = await page.waitForFunction(() => window.Lampa && Lampa.Activity && document.querySelectorAll('.activity--active .card').length > 3, null, { timeout: 90000 }).then(() => true, () => false);
    if (!up) { console.error('Lampa не поднялась (нет сети?)'); process.exit(3); }
    for (const n of [8, 30]) {
        const tag = `${size} ${w}×${h} ${n} сезонов`;
        await page.evaluate((s) => Lampa.Activity.push({ url: '', title: 'Игра престолов', component: 'bs_stream_episodes', page: 1,
            card: { id: 1399, name: 'Игра престолов', first_air_date: '2011-04-17', source: 'tmdb', seasons: s } }), seasons(n));
        await page.waitForSelector('.activity--active .bs-se__season', { timeout: 20000 });
        await page.waitForTimeout(1500);
        const geo = () => page.evaluate(() => {
            const q = s => document.querySelector('.activity--active ' + s), R = e => { if (!e) return null; const r = e.getBoundingClientRect(); return { t: Math.round(r.top), b: Math.round(r.bottom), h: Math.round(r.height) }; };
            const f = q('.bs-se__left .focus'), all = [...document.querySelectorAll('.activity--active .bs-se__seasons .bs-se__season')];
            let cut = [];
            if (f) { const fr = f.getBoundingClientRect();
                for (let a = f.parentElement; a && a !== document.documentElement; a = a.parentElement) {
                    const s = getComputedStyle(a); if (s.overflowX === 'visible' && s.overflowY === 'visible' && !/paint|strict|content/.test(s.contain || '')) continue;
                    const ar = a.getBoundingClientRect(), x = ar.left + a.clientLeft, y = ar.top + a.clientTop;
                    if (fr.left < x - 0.5 || fr.top < y - 0.5 || fr.right > x + a.clientWidth + 0.5 || fr.bottom > y + a.clientHeight + 0.5) cut.push(String(a.className).split(' ')[0]);
                }
                if (fr.top < 0 || fr.bottom > innerHeight || fr.left < 0 || fr.right > innerWidth) cut.push('окно'); }
            return { hint: R(q('.bs-se__hint')), hintText: (q('.bs-se__hint') || {}).textContent, src: R(q('.bs-se__src')), title: R(q('.bs-se__title')),
                focus: f ? f.textContent : '', last: !!f && f === all[all.length - 1], src_on: !!f && f.classList.contains('bs-se__src'), cut };
        });
        let g = await geo(); out[tag] = { hint: g.hint, src: g.src };
        const lim = h * 0.95 + 1;
        if (!g.hint || g.hint.h < 5) problems.push(`${tag}: подсказки не видно`);
        else if (g.hint.b > lim) problems.push(`${tag}: подсказка вне безопасной зоны (низ ${g.hint.b} из ${h})`);
        if (g.src && g.hint && g.hint.t < g.src.b) problems.push(`${tag}: подсказка налезает на «Источник»`);
        if (g.src && g.src.b > lim) problems.push(`${tag}: «Источник ▾» вне безопасной зоны (низ ${g.src.b} из ${h})`);
        if (SH) await page.screenshot({ path: path.join(SH, `eps-${n}-${size}-${w}.png`) });
        // вниз по сезонам до последнего и до «Источник ▾»: каждый в фокусе виден целиком
        let reached = false, bad = '';
        for (let i = 0; i < n + 2; i++) {
            await page.keyboard.press('ArrowDown'); await page.waitForTimeout(120);
            g = await geo();
            if (g.cut.length && !bad) bad = `«${g.focus}» обрезан (${g.cut.join(', ')})`;
            if (g.last && SH && n === 30) await page.screenshot({ path: path.join(SH, `eps-${n}-last-${size}-${w}.png`) });
            if (g.src_on) { reached = true; break; }
        }
        await page.waitForTimeout(400); g = await geo();
        if (!reached) problems.push(`${tag}: стрелкой вниз до «Источник ▾» не дошли (фокус «${g.focus}»)`);
        if (bad) problems.push(`${tag}: ${bad}`);
        if (g.cut.length) problems.push(`${tag}: «Источник ▾» в фокусе обрезан (${g.cut.join(', ')})`);
        if (g.hint && g.hint.b > lim) problems.push(`${tag}: подсказка вне безопасной зоны в конце списка (низ ${g.hint.b} из ${h})`);
        if (SH) await page.screenshot({ path: path.join(SH, `eps-${n}-src-${size}-${w}.png`) });
        // и обратно вверх до первого сезона — список сезонов прокручивается назад
        for (let i = 0; i < n + 2; i++) { await page.keyboard.press('ArrowUp'); await page.waitForTimeout(60); }
        await page.waitForTimeout(400); g = await geo();
        if (g.focus !== 'Сезон 1' || g.cut.length) problems.push(`${tag}: вверх до «Сезон 1» — фокус «${g.focus}»${g.cut.length ? ', обрезан' : ''}`);
        await page.evaluate(() => Lampa.Activity.backward()); await page.waitForTimeout(800);
    }
    await page.close();
}
await browser.close(); server.close();
console.log(JSON.stringify(out, null, 1));
if (problems.length) { console.log('ПРОБЛЕМЫ:\n' + problems.join('\n')); process.exit(1); }
console.log('OK: «Все серии» — подсказка и «Источник» в безопасной зоне, сезоны в фокусе видны целиком');
