// Issue #28 (Telegram-группа, 2026-12-23): «когда тема как в онлайн-кинотеатре плашка (фильм) перекрывает значок в каком
// качестве фильм». В «Стриме» и подпись типа (.card__type), и значок качества (.card__quality) стоят вверху слева; «4K» сдвигался
// вправо только у .card--tv («TV» у сериала). Плагины подписей ставят «Фильм» / «Сериал» / «Мульт» и фильмам — «4K» под ней.
// Проверка: на карточке ряда главной и на сетке раздела «Фильм» + «4K» (в обоих порядках в DOM), «TV» + «4K», длинное
// «Мультсериал» + «WEBDL» — плашки не пересекаются и обе внутри кадра; без подписи «4K» на прежнем месте.
//
//   node tests/card-labels.mjs [--shots <папка>]   (то же: node tests/browser-smoke.mjs --card-labels-only)
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
    process.argv.push('--card-labels-only');
    import('./browser-smoke.mjs');
}

const A = '.activity--active ';
const CARD = "(r, c) => ({ id: 910000 + r * 100 + c, title: 'Фильм ' + r + ' / ' + (c + 1), release_date: '2010-01-01', source: 'tmdb', poster_path: '', vote_average: 7 })";

async function homeFixture(page, base) {
    await page.addInitScript(() => { localStorage.setItem('bs_home_style', 'stream'); localStorage.removeItem('bs_upd'); });
    await page.goto(base + 'index.html', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector(A + '.bs-sh__btn', { timeout: 90000 });
    await page.evaluate(src => {
        const mk = eval(src), main = Lampa.Api.main;
        Lampa.Api.main = function (params, ok) {
            if (!params.bsLabelFixture) return main.apply(this, arguments);
            ok([1, 2, 3].map(r => ({ title: 'Ряд ' + r, results: Array.from({ length: 12 }, (_, c) => mk(r, c)) })));
            return (next, end) => end && end();
        };
        Lampa.Activity.push({ component: 'main', source: 'tmdb', page: 1, url: '', bsLabelFixture: true });
    }, CARD);
    await page.waitForFunction(() => document.querySelector('.activity--active .items-line__title')?.textContent.includes('Ряд 1'));
    await page.waitForTimeout(1000);
}

// Подписи на карточках: [класс карточки, [[класс, текст], …] в порядке DOM]
const CASES = [
    ['', [['card__type', 'Фильм'], ['card__quality', '4K']]],
    ['', [['card__quality', '4K'], ['card__type', 'Фильм']]],          // плагин дописал подпись после значка ядра
    ['card--tv', [['card__type', 'TV'], ['card__quality', '4K']]],
    ['', [['card__type', 'Мультсериал'], ['card__quality', 'WEBDL']]],
    ['', [['card__quality', '4K']]]                                    // без подписи — значок на прежнем месте
];

/** Ставит подписи на первые карточки экрана и меряет: пересечения, выход за кадр, место «4K» без подписи. */
const measure = (page, scope) => page.evaluate(([scope, cases]) => {
    const cards = [...document.querySelectorAll(scope)].filter(c => c.querySelector('.card__view') && !c.classList.contains('focus')).slice(0, cases.length);
    if (cards.length < cases.length) return { error: 'карточек мало: ' + cards.length };
    return cases.map(([cls, labels], i) => {
        const card = cards[i], view = card.querySelector('.card__view');
        view.querySelectorAll('.card__type,.card__quality').forEach(x => x.remove());
        card.classList.remove('card--tv', 'card--movie');
        if (cls) card.classList.add(cls);
        labels.forEach(([c, t]) => {
            const d = document.createElement('div'); d.className = c;
            if (c === 'card__quality') { const inner = document.createElement('div'); inner.textContent = t; d.appendChild(inner); } else d.textContent = t;
            view.appendChild(d);
        });
        const v = view.getBoundingClientRect(), r = [...view.querySelectorAll('.card__type,.card__quality')].map(x => {
            const b = x.getBoundingClientRect(); return { c: x.className, t: x.textContent, l: b.left, t0: b.top, r: b.right, b: b.bottom, fs: parseFloat(getComputedStyle(x).fontSize) };
        });
        let overlap = false;
        for (let a = 0; a < r.length; a++) for (let b = a + 1; b < r.length; b++)
            if (r[a].l < r[b].r - .5 && r[b].l < r[a].r - .5 && r[a].t0 < r[b].b - .5 && r[b].t0 < r[a].b - .5) overlap = true;
        const inside = r.every(x => x.l >= v.left - .5 && x.r <= v.right + .5 && x.t0 >= v.top - .5 && x.b <= v.bottom + .5);
        return { labels: labels.map(x => x[1]).join('+'), overlap, inside, rects: r, view: { l: v.left, t: v.top } };
    });
}, [scope, CASES]);

function verdict(res, where) {
    assert.ok(Array.isArray(res), where + ': ' + JSON.stringify(res));
    res.forEach(x => {
        assert.ok(!x.overlap, where + ': «' + x.labels + '» — плашки пересекаются: ' + JSON.stringify(x.rects));
        assert.ok(x.inside, where + ': «' + x.labels + '» — плашка за краем кадра: ' + JSON.stringify(x));
    });
    const alone = res[res.length - 1].rects[0], first = res[0].rects[0];
    assert.ok(Math.abs((alone.t0 - res[res.length - 1].view.t) - (first.t0 - res[0].view.t)) < 1, where + ': «4K» без подписи — вверху, как подпись');
    return res.map(x => x.labels + (x.overlap ? ' НАЕХАЛИ' : ' ок')).join('; ');
}

/** Ряд главной «Стрима». */
export async function checkHome(page, base, shots, width) {
    await homeFixture(page, base);
    const res = await measure(page, A + '.items-line .card');
    if (shots) await page.locator(A + '.items-line').first().screenshot({ path: path.join(shots, 'card-labels-home-' + width + '.png') });
    return verdict(res, 'главная ' + width);
}

/** Сетка раздела («Ещё» / «Все»): body.bs-stream-cat. */
export async function checkGrid(page, base, shots, width) {
    await homeFixture(page, base);
    await page.evaluate(src => {
        const mk = eval(src), list = Lampa.Api.list;
        Lampa.Api.list = function (params, ok) {
            if (!params.bsLabelFixture) return list.apply(this, arguments);
            ok({ results: Array.from({ length: 18 }, (_, c) => mk(7, c)), total_pages: 1, page: 1 });
        };
        Lampa.Activity.push({ component: 'category_full', source: 'tmdb', url: 'movie/popular', title: 'Сетка', page: 1, bsLabelFixture: true });
    }, CARD);
    await page.waitForFunction(() => document.body.classList.contains('bs-stream-cat') && document.querySelectorAll('.activity--active .card').length >= 6, null, { timeout: 15000 });
    await page.waitForTimeout(600);
    const res = await measure(page, A + '.card');
    if (shots) await page.screenshot({ path: path.join(shots, 'card-labels-grid-' + width + '.png') });
    return verdict(res, 'сетка ' + width);
}
