// Issue #27 (Telegram-группа, 2026-12-23): «прям на главном экране где то в углу менять тему было бы супер».
// «Стрим»: «Классический вид» в меню сверху (вправо с «Моё»); классический вид: «Стрим» в шапке Lampa справа.
// Проверка в браузере: пункт виден, текст ≥ 28 px при 1920 (19 при 1280), рамка фокуса ≥ 4 px, внутри экрана и безопасной
// зоны по высоте, не наезжает на соседей; ОК — вид сменился и сообщение; в шапке классического — то же обратно; телефон 390 px.
//
//   node tests/look-btn.mjs [--shots <папка>]   (то же: node tests/browser-smoke.mjs --look-btn-only)
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
    process.argv.push('--look-btn-only');
    import('./browser-smoke.mjs');
}

const A = '.activity--active ';
// размеры ТВ (≥ 28 / 19 px) — в прогоне как на телевизоре (BS_UA=tv); в браузере ПК меню — компактная шапка 18 px
const TV = process.env.BS_UA === 'tv';
const minFs = width => (TV ? (width >= 1920 ? 28 : 19) : 14);

async function streamHome(page, base) {
    await page.addInitScript(() => { localStorage.setItem('bs_home_style', 'stream'); localStorage.removeItem('bs_upd'); });
    await page.goto(base + 'index.html', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector(A + '.bs-sh__btn', { timeout: 90000 });
    await page.waitForTimeout(1500);
}

const box = (page, sel) => page.evaluate(sel => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const r = el.getBoundingClientRect(), cs = getComputedStyle(el), t = el.querySelector('.bs-tn__lt,.bs-look-btn__t') || el;
    return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height, shown: cs.display !== 'none' && r.width > 0,
        fs: parseFloat(getComputedStyle(t).fontSize), text: el.textContent.trim(), aria: el.getAttribute('aria-label') || '', svg: (el.querySelector('svg') || { getBoundingClientRect: () => ({ width: 0 }) }).getBoundingClientRect().width, W: innerWidth, H: innerHeight };
}, sel);
// соседние пункты строки не пересекаются с нашим
const neighbours = (page, sel, others) => page.evaluate(([sel, others]) => {
    const a = document.querySelector(sel).getBoundingClientRect();
    return [...document.querySelectorAll(others)].filter(e => e !== document.querySelector(sel) && e.getBoundingClientRect().width > 0)
        .filter(e => { const b = e.getBoundingClientRect(); return a.left < b.right - .5 && b.left < a.right - .5 && a.top < b.bottom - .5 && b.top < a.bottom - .5; })
        .map(e => e.className);
}, [sel, others]);

/** «Стрим» на ТВ: пункт в меню сверху, пульт, ОК → классический, кнопка шапки, ОК → «Стрим». */
export async function checkTv(page, base, shots, width) {
    await streamHome(page, base);
    const L = '.bs-tn__i--look';
    let b = await box(page, L);
    assert.ok(b && b.shown, '«Классический вид» в меню сверху на главной: ' + JSON.stringify(b));
    assert.equal(b.text, '', 'Только значок, без слова');
    assert.ok(/классический/.test(b.aria), 'Слово — в aria-label: ' + b.aria);
    assert.ok(b.svg >= minFs(width), 'Значок не мельче текста разделов (≥ 28 / 19 px): ' + b.svg);
    assert.ok(b.r <= b.W * .97 && b.t >= 0, 'Внутри экрана: ' + JSON.stringify(b));
    assert.deepEqual(await neighbours(page, L, '.bs-tn__i,.bs-tn__clock'), [], 'Не наезжает на соседние пункты и часы');
    if (shots) await page.screenshot({ path: path.join(shots, 'look-stream-' + (TV ? 'tv-' : 'pc-') + width + '.png') });
    // пульт: вверх в меню, вправо до «Моё», ещё вправо — наш пункт
    await page.evaluate(() => BSStream._top.focus('mine'));
    await page.waitForTimeout(300);
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(400);
    const ring = await page.evaluate(() => {
        const el = document.querySelector('.bs-tn__i--look'), st = getComputedStyle(el, ':before');
        return { focus: el.classList.contains('focus'), border: parseFloat(st.borderTopWidth), op: st.opacity, color: getComputedStyle(el).color };
    });
    assert.ok(ring.focus, 'Вправо с «Моё» — на «Классический вид»: ' + JSON.stringify(ring));
    assert.ok(ring.border >= 4, 'Рамка ≥ 4 px: ' + JSON.stringify(ring));
    b = await box(page, L);
    assert.ok(b.r <= b.W - 1, 'В фокусе (рост 1.08) не за краем: ' + JSON.stringify(b));
    assert.deepEqual(await neighbours(page, L, '.bs-tn__i,.bs-tn__clock'), [], 'В фокусе не наезжает на соседей');
    if (shots) await page.screenshot({ path: path.join(shots, 'look-stream-focus-' + (TV ? 'tv-' : 'pc-') + width + '.png') });
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(300);
    assert.ok(await page.evaluate(() => document.querySelector('.bs-tn__i--set').classList.contains('focus')), 'Ещё вправо — настройки');
    await page.keyboard.press('ArrowLeft');
    await page.waitForTimeout(300);
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => !document.body.classList.contains('bs-stream') && document.querySelector('.activity--active .items-line'), null, { timeout: 15000 });
    await page.waitForTimeout(1500);
    const after = await page.evaluate(() => ({ style: localStorage.getItem('bs_home_style'), noty: (document.querySelector('.noty__text') || {}).textContent || '' }));
    assert.equal(after.style, 'lampa', 'ОК — классический вид');
    assert.ok(/Вернуть «Стрим»/.test(after.noty), 'Сообщение, как вернуть: ' + after.noty);
    // классический: кнопка в шапке
    const H = '.head .bs-look-btn';
    b = await box(page, H);
    assert.ok(b && b.shown, 'Кнопка «Стрим» в шапке: ' + JSON.stringify(b));
    assert.equal(b.text, 'Стрим');
    assert.ok(b.fs >= minFs(width), 'Текст кнопки шапки ≥ 28 / 19 px (ТВ): ' + b.fs);
    assert.deepEqual(await neighbours(page, H, '.head .head__action,.head__time,.head__title'), [], 'Кнопка шапки не наезжает на соседей');
    if (shots) await page.screenshot({ path: path.join(shots, 'look-classic-' + (TV ? 'tv-' : 'pc-') + width + '.png') });
    // пультом: вверх с главной — в шапку, к кнопке
    await page.evaluate(() => { Lampa.Controller.toggle('head'); Lampa.Controller.collectionFocus(document.querySelector('.head .bs-look-btn'), document.querySelector('.head')); });
    await page.waitForTimeout(400);
    const hf = await page.evaluate(() => { const el = document.querySelector('.head .bs-look-btn'); return { focus: el.classList.contains('focus'), bg: getComputedStyle(el).backgroundColor, color: getComputedStyle(el).color }; });
    assert.ok(hf.focus, 'Кнопка шапки берёт фокус пульта: ' + JSON.stringify(hf));
    if (shots) await page.screenshot({ path: path.join(shots, 'look-classic-focus-' + (TV ? 'tv-' : 'pc-') + width + '.png') });
    await page.keyboard.press('Enter');
    await page.waitForSelector(A + '.bs-sh__btn', { timeout: 20000 });
    await page.waitForTimeout(800);
    const back = await page.evaluate(() => ({ style: localStorage.getItem('bs_home_style'), btn: getComputedStyle(document.querySelector('.head .bs-look-btn')).display }));
    assert.deepEqual(back, { style: 'stream', btn: 'none' }, 'ОК в шапке — снова «Стрим», кнопка шапки спрятана');
    return { look: b, ring, head: hf };
}

/** Телефон 390 px: строка меню листается пальцем, пункт в её конце, цель ≥ 44 px. */
export async function checkPhone(browser, base, shots) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ru-RU', hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    try {
        await page.addInitScript(() => { localStorage.setItem('bs_gh_update', 'false'); localStorage.setItem('bs_look_asked', '1'); localStorage.setItem('is_true_mobile', 'true'); });
        await streamHome(page, base);
        await page.evaluate(() => { const r = document.querySelector('.bs-tn__row'); r.scrollLeft = r.scrollWidth; });
        await page.waitForTimeout(400);
        const b = await box(page, '.bs-tn__i--look');
        assert.ok(b && b.shown && b.h >= 44 && b.w >= 44, 'Пункт на телефоне ≥ 44 px: ' + JSON.stringify(b));
        assert.ok(b.l >= 0 && b.r <= b.W, 'Долистали — пункт на экране: ' + JSON.stringify(b));
        if (shots) await page.screenshot({ path: path.join(shots, 'look-phone-390.png') });
        await page.tap('.bs-tn__i--look');
        await page.waitForFunction(() => localStorage.getItem('bs_home_style') === 'lampa', null, { timeout: 10000 });
        await page.waitForTimeout(1500);
        const hb = await box(page, '.head .bs-look-btn');
        assert.ok(hb && hb.shown && hb.h >= 44 && hb.w >= 44, 'Палец: классический, кнопка шапки ≥ 44 px: ' + JSON.stringify(hb));
        if (shots) await page.screenshot({ path: path.join(shots, 'look-phone-390-classic.png') });
        return { stream: b, classic: hb };
    } finally { await ctx.close(); }
}
