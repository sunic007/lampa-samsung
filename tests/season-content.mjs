// Сезонный слой (src/bsseason.js) не лежит на тексте (дизайн-аудит 2026-12-14, находка 01: снег поверх букв, клавиатуры и фокуса).
// Главная «Стрима»: снег есть, но под содержимым — над фоном и кадром афиши, под текстом афиши, рядами и меню сверху
// (elementFromPoint по названию, кнопкам и подписям карточек не попадает в .bs-ssn; на время проверки слою включаем
// pointer-events, иначе браузер его пропускает). Рабочие экраны — поиск, «Караоке» (с поиском), «Хронология», «Источник»,
// «Все серии», «Турецкие сериалы» (оба вида), карточка фильма «Стрима», настройки и видео (bs-ssn-off) — без снега совсем. Назад на главную — снег снова есть
// и снова под содержимым. Главные «Кинозал», «Подборки», «Витрина» (свой сплошной фон .bs-home__ground) — снег над фоном, под
// текстом (а не под фоном: там он невидим, но анимируется зря), два листа снега; классическая Lampa — три. Смена вида на ходу
// (BSStyle.apply) — в «Стриме» два листа.
//
//   node tests/season-content.mjs [--shots <папка>]   — выход 0: всё так; 1: есть нарушения; 3: главная не загрузилась (сеть)
//
// Отдельный файл: в общий прогон browser-smoke.mjs не входит. Сеть нужна (TMDB / CUB для главной).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src');
const SHOTS = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : '';
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
    const p = path.normalize(path.join(ROOT, decodeURIComponent(req.url.split('?')[0])));
    if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' });
    fs.createReadStream(p).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch();
const problems = [], out = {};
const fail = s => { problems.push(s); console.error('FAIL: ' + s); };

// снег виден? (есть, отрисован, не display:none / visibility:hidden у него или предков)
const snowShown = page => page.evaluate(() => {
    const el = document.querySelector('.bs-ssn');
    if (!el || !el.isConnected || !el.getClientRects().length) return false;
    const cs = getComputedStyle(el);
    return cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity > 0;
});
// снег над сплошным фоном экрана (виден), а не под ним: содержимое экрана для проверки «прозрачно» для мыши, кроме фона
const snowAboveGround = page => page.evaluate(() => {
    const A = '.activity--active ', g = document.querySelector(A + '.bs-sh>.bs-sh__ground,' + A + '.bs-home>.bs-home__ground');
    if (!g) return { ground: false, hits: 0 };
    const st = document.createElement('style');
    st.textContent = '.activity--active *{pointer-events:none!important}.activity--active .bs-sh__ground,.activity--active .bs-home__ground{pointer-events:auto!important}' +
        '.bs-ssn,.bs-ssn *{pointer-events:auto!important}';
    document.head.appendChild(st);
    let hits = 0;
    for (const [fx, fy] of [[.5, .5], [.3, .7], [.7, .35]]) { const t = document.elementFromPoint(innerWidth * fx, innerHeight * fy); if (t && t.closest('.bs-ssn')) hits++; }
    st.remove();
    return { ground: true, hits };
});
const sheets = page => page.evaluate(() => document.querySelectorAll('.bs-ssn .bs-ssn__s').length);
// точки над текстом, где снег не должен быть сверху
const snowOverText = page => page.evaluate(() => {
    const st = document.createElement('style');
    st.textContent = '.bs-ssn,.bs-ssn *{pointer-events:auto!important}';
    document.head.appendChild(st);
    const A = '.activity--active ';
    const sel = [A + '.bs-sh__info', A + '.bs-sh__btn', A + '.bs-home__panel .bs-hero__title', A + '.bs-home__panel .selector', A + '.items-line__title', A + '.card__title', A + '.card .card__view', '#bs-tn .bs-tn__i', A + '.bs-tabs__row'];
    const hits = [], seen = [];
    for (const s of sel) {
        for (const e of [...document.querySelectorAll(s)].slice(0, 6)) {
            const r = e.getBoundingClientRect();
            if (r.width < 4 || r.height < 4 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) continue;
            seen.push(s);
            for (const [fx, fy] of [[.5, .5], [.2, .5], [.8, .5], [.5, .25], [.5, .75]]) {
                const x = Math.min(innerWidth - 1, Math.max(0, r.left + r.width * fx)), y = Math.min(innerHeight - 1, Math.max(0, r.top + r.height * fy));
                const t = document.elementFromPoint(x, y);
                if (t && t.closest('.bs-ssn')) { hits.push(s + ' @' + Math.round(x) + ',' + Math.round(y)); break; }
            }
        }
    }
    st.remove();
    return { hits, checked: [...new Set(seen)] };
});

async function scenario(W, H, look) {
    const R = out[look + W] = {};
    const page = await (await browser.newContext({ viewport: { width: W, height: H }, locale: 'ru-RU' })).newPage();
    const shot = async n => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'season-' + (look === 'stream' ? '' : look + '-') + n + '-' + W + '.png') }); };
    await page.addInitScript(look => {
        if (sessionStorage.getItem('ssn_init')) return;
        sessionStorage.setItem('ssn_init', '1');
        localStorage.setItem('bs_gh_update', 'false'); localStorage.setItem('bs_look_asked', '1'); localStorage.setItem('bs_beta', 'true');
        localStorage.setItem('bs_home_style', look === 'switch' ? 'lampa' : look); localStorage.removeItem('bs_stream_topnav'); localStorage.setItem('bs_season', 'winter');
    }, look);
    await page.goto(`http://127.0.0.1:${server.address().port}/index.html`);
    const up = await page.waitForFunction(() => document.querySelectorAll('.activity--active .card').length > 3, null, { timeout: 90000 }).then(() => true, () => false);
    if (!up) { console.error('главная не загрузилась за 90 с (сеть?)'); process.exit(3); }
    await page.waitForTimeout(3000);

    const name = look + ' ' + W;
    const home = async tag => {
        const shown = await snowShown(page), o = await snowOverText(page), g = await snowAboveGround(page), n = await sheets(page);
        R[tag] = { shown, ...o, ground: g, sheets: n };
        await shot(tag);
        if (!shown) fail(name + ' ' + tag + ': на главной снега нет (сезонное оформление пропало)');
        if (o.checked.length < 2) fail(name + ' ' + tag + ': на главной не нашлось текста для проверки (' + o.checked.join(', ') + ')');
        if (o.hits.length) fail(name + ' ' + tag + ': снег поверх текста: ' + o.hits.slice(0, 5).join('; '));
        if (look !== 'lampa' && !g.ground) fail(name + ' ' + tag + ': у главной нет своего фона (.bs-sh__ground / .bs-home__ground) — не проверено');
        if (g.ground && g.hits < 2) fail(name + ' ' + tag + ': снег под сплошным фоном экрана — не виден, но анимируется (' + g.hits + ' из 3 точек)');
        if (look !== 'lampa' && n !== 2) fail(name + ' ' + tag + ': на главной со своим фоном листов снега ' + n + ' (нужно 2: память слоёв)');
        if (look === 'lampa' && n !== 3) fail(name + ' ' + tag + ': в классической Lampa листов снега ' + n + ' (нужно 3)');
    };
    if (look === 'switch') {
        // вид меняют на ходу (настройки / первый выбор вида): «Стрим» строится без перезагрузки — листов снега должно стать 2
        // как пункт «Стиль главной» / первый выбор вида (bslook.js): записать, применить; главная перестраивается при возврате к ней
        await page.evaluate(() => { localStorage.setItem('bs_home_style', 'stream'); BSStyle.apply('stream'); });
        await page.waitForTimeout(1500);
        await page.evaluate(() => { if (!document.querySelector('.activity--active .bs-sh')) Lampa.Activity.replace(); });
        const st = await page.waitForFunction(() => !!document.querySelector('.activity--active .bs-sh>.bs-sh__ground') && document.querySelectorAll('.activity--active .card').length > 3, null, { timeout: 30000 }).then(() => true, () => false);
        if (!st) { fail(name + ': «Стрим» не включился на ходу — не проверено'); await page.context().close(); return; }
        await page.waitForTimeout(2500);
        look = 'stream';
        await home('switched');
        await page.context().close();
        return;
    }
    await home('home');
    if (look !== 'stream' && look !== 'lampa') { await page.context().close(); return; }

    const SCREENS = [
        ['search', { url: '', title: 'Поиск', component: 'bs_stream_search', bs_q: 'дюна', page: 1 }],
        ['karaoke', { url: '', title: 'Караоке', component: 'bs_karaoke', page: 1 }],
        ['chrono', { url: '', title: 'Хронология', component: 'bs_chrono', card: { id: 11, title: 'Звёздные войны', original_title: 'Star Wars', release_date: '1977-05-25' }, page: 1 }],
        ['source', { url: '', title: 'Источник', component: 'bs_stream_source', card: { id: 1396, name: 'Во все тяжкие', first_air_date: '2008-01-20' }, bs_s: 1, bs_e: 1, page: 1 }],
        ['episodes', { url: '', title: 'Все серии', component: 'bs_stream_episodes', card: { id: 1396, name: 'Во все тяжкие', original_name: 'Breaking Bad', first_air_date: '2008-01-20', number_of_seasons: 5 }, bs_s: 1, bs_e: 1, page: 1 }],
        // карточка «Стрима» — сплошной свой фон: снег за ней невидим, но анимировался бы
        ['card', { url: '', component: 'full', id: 693134, method: 'movie', source: 'tmdb', card: { id: 693134, title: 'Дюна: Часть вторая', release_date: '2024-02-27' } }]
    ];
    // «Турецкие сериалы» (src/bsturk.js) — сплошной чёрный фон .bs-tk в обоих видах: снег за ним невидим, но анимировался бы
    const TURK = [['turk', { url: '', title: 'Турецкие сериалы', component: 'bs_turk', page: 1 }],
        ['turk-grid', { url: '', title: 'Турецкие сериалы', component: 'bs_turk_grid', page: 1, bs_f: { year: '2026' } }]];
    for (const [tag, obj] of (look === 'lampa' ? TURK : SCREENS.concat(TURK))) {
        await page.evaluate(o => Lampa.Activity.push(o), obj);
        const ok = await page.waitForFunction(c => (Lampa.Activity.active() || {}).component === c, obj.component, { timeout: 15000 }).then(() => true, () => false);
        if (!ok) { fail(name + ' ' + tag + ': экран не открылся'); continue; }
        await page.waitForTimeout(1500);
        const shown = R[tag] = await snowShown(page);
        await shot(tag);
        if (shown) fail(name + ' ' + tag + ': на рабочем экране идёт снег');
        await page.evaluate(() => Lampa.Activity.backward());
        await page.waitForFunction(c => (Lampa.Activity.active() || {}).component !== c, obj.component, { timeout: 15000 }).catch(() => {});
        await page.waitForTimeout(1200);
    }
    await home('home-back');

    // настройки и видео: снег спрятан и там, где слой стоит внутри главной (селектор не только «body > .bs-ssn»)
    for (const cls of ['settings--open', 'bs-ssn-off', 'search--open']) {
        await page.evaluate(c => document.body.classList.add(c), cls);
        await page.waitForTimeout(100);
        const shown = R['body.' + cls] = await snowShown(page);
        await page.evaluate(c => document.body.classList.remove(c), cls);
        if (shown) fail(name + ' body.' + cls + ': снег не спрятан');
    }
    await page.context().close();
}
for (const [W, H] of [[1920, 1080], [1280, 720]]) for (const look of ['stream', 'kinozal', 'podborki', 'vitrina', 'lampa']) await scenario(W, H, look);
await scenario(1920, 1080, 'switch');
await browser.close(); server.close();
console.log(JSON.stringify(out, null, 1));
console.log(problems.length ? 'FAIL: ' + problems.length : 'OK');
process.exit(problems.length ? 1 : 0);
