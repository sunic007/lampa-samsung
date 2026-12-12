// «Ещё» и «Топ 10» в заголовке ряда «Стрима» (владелец 2026-12-12, Artel Android TV и Samsung):
//  1) «Ещё» ядра (.items-line__more в заголовке ряда при total_pages > 1) пультом недостижим: вверх с карточки уходит
//     сразу в ряд выше / в меню сверху. Теперь: вверх с карточки — на «Ещё» этого ряда, вверх с «Ещё» — как раньше,
//     вниз с «Ещё» — на ту же карточку; ОК — category_full; «Назад» — снова на «Ещё».
//  2) «Топ 10 … сегодня»: «Все» у названия ряда (и нажатие на само название) открывает все 10 с номерами, без запросов TMDB.
//  3) Телефон: ряд «Топ 10» как у Netflix — ~2,5 карточки на ширину, большая цифра с обводкой у левого нижнего угла
//     постера, название на постере внизу; на ТВ ряд прежний.
//
//   node tests/top-rows.mjs [--shots <папка>]   (то же: node tests/browser-smoke.mjs --top-rows-only)
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
    process.argv.push('--top-rows-only');
    import('./browser-smoke.mjs');
}

const A = '.activity--active ';
// карточка ряда: в page.evaluate функцию не передать — строкой
const CARD = "(r, c, top) => ({ id: 900000 + r * 100 + c, title: (top ? 'Топ ' : 'Фильм ' + r + ' / ') + (c + 1), release_date: '2010-01-01', source: 'tmdb', poster_path: '', vote_average: 7 })";

/** Главная «Стрима» с известными рядами: «Ряд 1», «Топ 10 фильмов сегодня» (bs_mark top), «Ряд 3» со «Ещё» ядра, ещё 3 ряда. */
async function homeFixture(page, base) {
    await page.addInitScript(() => { localStorage.setItem('bs_home_style', 'stream'); localStorage.removeItem('bs_upd'); });
    await page.goto(base + 'index.html', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector(A + '.bs-sh__btn', { timeout: 90000 });
    await page.evaluate(src => {
        const top = eval(src);
        const main = Lampa.Api.main;
        Lampa.Api.main = function (params, ok) {
            if (!params.bsTopFixture) return main.apply(this, arguments);
            const mk = top;
            const rows = [
                { title: 'Ряд 1', results: Array.from({ length: 14 }, (_, c) => mk(1, c)) },
                { title: 'Топ 10 фильмов сегодня', bs_mark: 'top', results: Array.from({ length: 10 }, (_, c) => mk(2, c, true)) },
                { title: 'Ряд 3', url: 'movie/popular', source: 'tmdb', total_pages: 3, results: Array.from({ length: 14 }, (_, c) => mk(3, c)) },
                { title: 'Ряд 4', results: Array.from({ length: 14 }, (_, c) => mk(4, c)) },
                { title: 'Ряд 5', results: Array.from({ length: 14 }, (_, c) => mk(5, c)) }
            ];
            ok(rows);
            return (next, end) => end && end();
        };
        Lampa.Activity.push({ component: 'main', source: 'tmdb', page: 1, url: '', bsTopFixture: true });
    }, CARD);
    await page.waitForFunction(() => document.querySelector('.activity--active .items-line__title')?.textContent.includes('Ряд 1'));
    await page.waitForTimeout(1200);
}

const state = page => page.evaluate(() => {
    const f = document.querySelector('.activity--active .items-line .focus');
    if (!f) return { none: true, ctrl: Lampa.Controller.enabled().name, top: !!document.querySelector('.bs-tn__i.focus') };
    const line = f.closest('.items-line');
    return {
        pill: f.classList.contains('items-line__more'), all: f.classList.contains('bs-top-all'),
        film: f.classList.contains('card') ? (f.querySelector('.card__title') || f).textContent.trim() : '',
        row: line.querySelector('.items-line__title').textContent.trim(), ctrl: Lampa.Controller.enabled().name
    };
});
const press = async (page, key, pause = 380) => { await page.keyboard.press(key); await page.waitForTimeout(pause); };
async function downTo(page, row, max = 12) {
    for (let i = 0; i < max; i++) {
        const s = await state(page);
        if (s.row === row && s.film) return s;
        await press(page, 'ArrowDown');
    }
    throw Error('Вниз не дошёл до ряда ' + row + ': ' + JSON.stringify(await state(page)));
}

/** 1 и 2 на ТВ (пульт): главная. */
export async function checkHomeKeys(page, base, shots, width) {
    await homeFixture(page, base);
    // «Ещё» ядра в ряду со страницами
    const at3 = await downTo(page, 'Ряд 3');
    await press(page, 'ArrowRight');
    const r3 = await state(page);
    assert.notEqual(r3.film, at3.film, 'Вправо в ряду с «Ещё» работает (окно карточек главной)');
    await press(page, 'ArrowUp');
    let s = await state(page);
    assert.ok(s.pill && s.row === 'Ряд 3', 'Вверх с карточки — на «Ещё» этого ряда: ' + JSON.stringify(s));
    const ring = await page.locator(A + '.items-line__more.focus').evaluate(el => {
        const st = getComputedStyle(el), sh = st.boxShadow || '', px = (sh.match(/(\d+(\.\d+)?)px/g) || []).map(parseFloat);
        return { fs: parseFloat(st.fontSize), shadow: sh, spread: Math.max(0, ...px) };
    });
    assert.ok(ring.spread >= 4, 'Рамка «Ещё» в фокусе ≥ 4 px: ' + JSON.stringify(ring));
    assert.ok(ring.fs >= (width >= 1920 ? 28 : 19), '«Ещё» не мельче 28 px при 1920 (19 при 1280): ' + JSON.stringify(ring));
    if (shots) await page.screenshot({ path: path.join(shots, 'more-pill-' + width + '.png') });
    await press(page, 'ArrowLeft');
    assert.ok((await state(page)).pill, 'Влево на «Ещё» — остаёмся на «Ещё»');
    await press(page, 'ArrowDown');
    assert.deepEqual(await state(page), r3, 'Вниз с «Ещё» — на ту же карточку');
    await press(page, 'ArrowRight');
    assert.notEqual((await state(page)).film, r3.film, 'Вправо после «Ещё» работает');
    await press(page, 'ArrowUp');
    await press(page, 'Enter', 900);
    assert.equal(await page.evaluate(() => Lampa.Activity.active().component), 'category_full', 'ОК на «Ещё» — весь список');
    await press(page, 'Escape', 1200);
    s = await state(page);
    assert.ok(s.pill && s.row === 'Ряд 3', '«Назад» — снова на «Ещё»: ' + JSON.stringify(s));
    await press(page, 'ArrowUp');
    s = await state(page);
    assert.ok(s.row === 'Топ 10 фильмов сегодня' && s.film, 'Вверх с «Ещё» — в ряд выше: ' + JSON.stringify(s));
    // «Топ 10»: «Все» у названия
    await press(page, 'ArrowUp');
    s = await state(page);
    assert.ok(s.all && s.row === 'Топ 10 фильмов сегодня', 'Вверх с карточки топа — на «Все»: ' + JSON.stringify(s));
    if (shots) await page.screenshot({ path: path.join(shots, 'top-all-pill-' + width + '.png') });
    const before = [];
    page.on('request', r => { if (/themoviedb|tmdb|trending/i.test(r.url()) && !/\/t\/p\//.test(r.url())) before.push(r.url()); });
    await press(page, 'Enter', 1200);
    const full = await page.evaluate(() => {
        const a = Lampa.Activity.active();
        const cards = [...document.querySelectorAll('.activity--active .card')];
        return { comp: a.component, source: a.source, n: cards.length,
            ranks: cards.map(c => (c.querySelector('.bs-ta-n') || {}).textContent || ''),
            titles: cards.map(c => (c.querySelector('.card__title') || {}).textContent || ''),
            focus: !!document.querySelector('.activity--active .card.focus') };
    });
    assert.equal(full.comp, 'category_full');
    assert.equal(full.n, 10, 'Ровно 10 карточек: ' + JSON.stringify(full));
    assert.deepEqual(full.ranks, ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'], 'Номера топа');
    assert.deepEqual(full.titles, Array.from({ length: 10 }, (_, c) => 'Топ ' + (c + 1)), 'Те же 10 в том же порядке');
    assert.ok(full.focus, 'Фокус на сетке');
    assert.deepEqual(before.filter(u => /trending|list|discover/.test(u)), [], 'Без запросов списка TMDB');
    if (shots) await page.screenshot({ path: path.join(shots, 'top-all-screen-' + width + '.png') });
    await press(page, 'ArrowRight');
    await press(page, 'Escape', 1200);
    s = await state(page);
    assert.ok(s.all, '«Назад» из топа — снова на «Все»: ' + JSON.stringify(s));
    await press(page, 'ArrowDown');
    s = await state(page);
    assert.ok(s.film && s.row === 'Топ 10 фильмов сегодня', 'Вниз с «Все» — на карточку топа: ' + JSON.stringify(s));
    // зажатое «вверх» «Ещё» / «Все» не ловит: доезжает до верха
    await downTo(page, 'Ряд 4');
    for (let i = 0; i < 4; i++) { await page.keyboard.down('ArrowUp'); await page.waitForTimeout(60); }
    await page.keyboard.up('ArrowUp');
    await page.waitForTimeout(700);
    s = await state(page);
    assert.ok(!s.pill, 'Зажатое «вверх» не останавливается на «Ещё»: ' + JSON.stringify(s));
    // мышь / касание: нажатие на название топа
    await page.evaluate(() => Lampa.Controller.toggle('content'));
    return { ok: true };
}

/** 1 на экране категории: первый ряд, «вверх» — «Ещё», ещё «вверх» — меню сверху. */
export async function checkCategoryKeys(page, base, shots, width) {
    await page.addInitScript(() => { localStorage.setItem('bs_home_style', 'stream'); localStorage.removeItem('bs_upd'); });
    await page.goto(base + 'index.html', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector(A + '.bs-sh__btn', { timeout: 90000 });
    await page.evaluate(src => {
        const top = eval(src);
        const cat = Lampa.Api.category;
        Lampa.Api.category = function (params, ok) {
            if (!params.bsCatFixture) return cat.apply(this, arguments);
            ok(Array.from({ length: 4 }, (_, r) => ({ title: 'Кат ' + (r + 1), url: 'movie/popular', source: 'tmdb', total_pages: 5,
                results: Array.from({ length: 14 }, (_, c) => top(r + 10, c)) })));
            return (res, rej) => rej && rej();
        };
        Lampa.Activity.push({ component: 'category', source: 'tmdb', url: 'movie', title: 'Фильмы', page: 1, bsCatFixture: true });
    }, CARD);
    await page.waitForFunction(() => Lampa.Activity.active().component === 'category' &&
        document.querySelector('.activity--active .items-line .card.focus'), null, { timeout: 15000 });
    await page.waitForTimeout(800);
    let s = await state(page);
    assert.equal(s.row, 'Кат 1');
    await press(page, 'ArrowUp');
    s = await state(page);
    assert.ok(s.pill && s.row === 'Кат 1', 'Категория: вверх с первого ряда — на «Ещё»: ' + JSON.stringify(s));
    if (shots) await page.screenshot({ path: path.join(shots, 'cat-more-' + width + '.png') });
    await press(page, 'Enter', 900);
    assert.equal(await page.evaluate(() => Lampa.Activity.active().component), 'category_full');
    await press(page, 'Escape', 1200);
    s = await state(page);
    assert.ok(s.pill && s.row === 'Кат 1', 'Категория: «Назад» — снова на «Ещё»: ' + JSON.stringify(s));
    await press(page, 'ArrowUp', 600);
    assert.ok(await page.evaluate(() => !!document.querySelector('.bs-tn__i.focus')), 'Вверх с «Ещё» — в меню сверху');
    await press(page, 'ArrowDown', 600);
    s = await state(page);
    assert.ok(s.row === 'Кат 1' && (s.film || s.pill), 'Вниз из меню — обратно в ряд: ' + JSON.stringify(s));
    return { ok: true };
}

/** 2 мышью / касанием и 3: ряд «Топ 10» на телефоне. width — CSS-ширина экрана телефона. */
export async function checkPhone(browser, base, shots, width) {
    const ctx = await browser.newContext({ viewport: { width, height: Math.round(width * 2.16) }, locale: 'ru-RU', hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    try {
        await page.addInitScript(() => { localStorage.setItem('bs_gh_update', 'false'); localStorage.setItem('bs_look_asked', '1'); localStorage.setItem('is_true_mobile', 'true'); });
        await homeFixture(page, base);
        const row = page.locator(A + '.items-line').filter({ hasText: 'Топ 10 фильмов сегодня' });
        await row.evaluate(l => l.scrollIntoView({ block: 'center' }));
        await page.waitForTimeout(800);
        const m = await row.evaluate(line => {
            const vw = innerWidth, cards = [...line.querySelectorAll('.bs-st-card')];
            const c0 = cards[0], c1 = cards[1], v0 = c0.querySelector('.card__view').getBoundingClientRect();
            const n0 = c0.querySelector('.bs-st-num').getBoundingClientRect(), r0 = c0.getBoundingClientRect(), r1 = c1.getBoundingClientRect();
            const t = c0.querySelector('.bs-st-t'), tx = t && t.querySelector('.bs-st-t__x');
            const tr = t ? t.getBoundingClientRect() : null;
            const title = line.querySelector('.items-line__title');
            return {
                vw, perScreen: vw / (r1.left - r0.left), ratio: v0.height / v0.width,
                numOverPoster: n0.right - v0.left, numBottom: Math.abs(n0.bottom - v0.bottom) / v0.height, numH: n0.height / v0.height,
                numZ: +getComputedStyle(c0.querySelector('.bs-st-num')).zIndex, viewZ: +getComputedStyle(c0.querySelector('.card__view')).zIndex,
                stroke: parseFloat(getComputedStyle(c0.querySelector('.bs-st-num')).webkitTextStrokeWidth),
                titleText: tx ? tx.textContent : '', titleShown: !!tx && tx.offsetHeight > 0 && getComputedStyle(tx).visibility !== 'hidden',
                titleFs: tx ? parseFloat(getComputedStyle(tx).fontSize) : 0,
                titleIn: tr ? tr.left >= v0.left - 1 && tr.right <= v0.right + 1 && tr.bottom <= v0.bottom + 1 && tr.top > v0.top + v0.height / 3 : false,
                rowFs: parseFloat(getComputedStyle(title).fontSize),
                swipe: getComputedStyle(line.querySelector('.scroll')).overflowX
            };
        });
        if (shots) await page.screenshot({ path: path.join(shots, 'phone-top10-' + width + '.png') });
        assert.ok(m.perScreen >= 2.3 && m.perScreen <= 2.8, 'Телефон: ~2,5 карточки на ширину: ' + JSON.stringify(m));
        assert.ok(Math.abs(m.ratio - 1.5) < 0.06, 'Постер 2:3: ' + m.ratio);
        assert.ok(m.numOverPoster > 0 && m.numZ > m.viewZ, 'Цифра заходит на левый нижний угол постера поверх него: ' + JSON.stringify(m));
        assert.ok(m.numBottom < 0.12 && m.numH > 0.4, 'Цифра крупная, у низа постера: ' + JSON.stringify(m));
        assert.ok(m.stroke >= 2, 'Обводка цифры: ' + m.stroke);
        assert.equal(m.swipe, 'auto', 'Ряд листается пальцем');
        // пролистать ряд до «10» (ядро достраивает карточки при прокрутке)
        for (let i = 0; i < 8; i++) {
            await row.evaluate(l => { const sc = l.querySelector('.scroll'); sc.scrollLeft = sc.scrollWidth; sc.dispatchEvent(new Event('scroll')); });
            await page.waitForTimeout(350);
        }
        m.ten = await row.evaluate(l => {
            const c = l.querySelectorAll('.bs-st-card')[9];
            return c ? c.querySelector('.bs-st-num').getBoundingClientRect().width / c.querySelector('.card__view').getBoundingClientRect().width : 0;
        });
        if (shots) await page.screenshot({ path: path.join(shots, 'phone-top10-end-' + width + '.png') });
        assert.ok(m.ten > 0 && m.ten < 1.2, '«10» узкая — не шире постера: ' + m.ten);
        assert.equal(m.titleText, 'Топ 1', 'Название на постере');
        assert.ok(m.titleShown && m.titleIn && m.titleFs >= 11, 'Название видно внизу постера: ' + JSON.stringify(m));
        assert.ok(m.rowFs >= 17 && m.rowFs <= 19.5, 'Название ряда ~18 px: ' + m.rowFs);
        // нажатие на название ряда — весь топ
        await row.evaluate(l => { l.querySelector('.scroll').scrollLeft = 0; });
        await page.waitForTimeout(300);
        await row.locator('.items-line__title').tap();
        await page.waitForFunction(() => Lampa.Activity.active().component === 'category_full', null, { timeout: 5000 });
        assert.equal(await page.evaluate(() => document.querySelectorAll('.activity--active .card').length), 10);
        if (shots) await page.screenshot({ path: path.join(shots, 'phone-top-all-' + width + '.png') });
        return m;
    } finally { await ctx.close(); }
}

/** На ТВ ряд «Топ 10» прежний: нет названия на постере, ширины в em как раньше. */
export async function checkTvUnchanged(page, base) {
    await homeFixture(page, base);
    const m = await page.locator(A + '.items-line').filter({ hasText: 'Топ 10 фильмов сегодня' }).evaluate(line => {
        const c = line.querySelector('.bs-st-card'), fs = parseFloat(getComputedStyle(c).fontSize);
        return { t: !!line.querySelector('.bs-st-t'), w: c.getBoundingClientRect().width / fs, pl: parseFloat(getComputedStyle(c).paddingLeft) / fs,
            numZ: getComputedStyle(c.querySelector('.bs-st-num')).zIndex };
    });
    assert.ok(!m.t, 'ТВ: без названия на постере');
    assert.ok(Math.abs(m.w - 12.9) < 0.05 && Math.abs(m.pl - 5.2) < 0.05 && m.numZ === '0', 'ТВ: ряд топа прежний: ' + JSON.stringify(m));
    return m;
}
