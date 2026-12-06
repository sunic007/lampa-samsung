import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { homeRing } from './home-ring.mjs';

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
    process.argv.push('--home-window-only');
    import('./browser-smoke.mjs');
}

// Штатная главная, известный порядок и длина выдачи. Порции после первого экрана приходят с задержкой.
export async function checkWindow(page, base, shots, width) {
    await page.addInitScript(oldTV => {
        localStorage.setItem('bs_home_style', 'stream');
        if (oldTV) window.ResizeObserver = undefined;
    }, width === 1280);
    await page.goto(base + 'index.html', {waitUntil:'domcontentloaded'});
    await page.waitForSelector('.activity--active .bs-sh__btn');
    await page.evaluate(() => {
        const main = Lampa.Api.main;
        Lampa.Api.main = function(params, ok, err) {
            if (!params.bsWindowFixture) return main.apply(this, arguments);
            const rows = Array.from({length:19}, (_, r) => ({title:'Ряд ' + (r+1), url:'movie/popular', type:'movie',
                total_pages:r === 7 ? 2 : 1, results:Array.from({length:24}, (_, c) =>
                ({id:r === 7 && c === 20 ? 27205 : 100000 + r * 24 + c,
                    title:'Фильм ' + (r+1) + ' / ' + (c+1), release_date:'2010-01-01', source:'tmdb',
                    params:r % 4 < 2 ? {style:{name:'wide'}} : {}}))}));
            ok(rows.splice(0,3));
            return (next, end) => setTimeout(() => rows.length ? next(rows.splice(0,3)) : end(), 80);
        };
        Lampa.Activity.push({component:'main', source:'tmdb', page:1, url:'', bsWindowFixture:true});
    });
    const a = '.activity--active ', row = '.items-line', focus = '.items-line :is(.card,.card-more).focus';
    const read = () => page.locator(a + focus).evaluate(e => ({
        more: e.classList.contains('card-more'),
        film: (e.querySelector('.card__title,.card__promo-title') || e).textContent,
        row: e.closest('.items-line').querySelector('.items-line__title').textContent
    }));
    const press = async (key, pause=320) => { await page.keyboard.press(key); await page.waitForTimeout(pause); };
    let nearestSlot = Infinity, samples = 0, visibleAhead = 0;
    const checkAhead = async () => {
        const next = await page.evaluate(() => {
            const comp = Lampa.Activity.active().activity.component;
            const row = comp.items[comp.active + 2];
            if (!row) return null;
            const el = row.render(true);
            return {top:el.getBoundingClientRect().top, slot:!!row.bsSlot, cards:el.querySelectorAll('.card').length};
        });
        if (!next) return;
        if (next.slot) {
            samples++;
            nearestSlot = Math.min(nearestSlot, next.top);
        }
        if (next.top < page.viewportSize().height) {
            assert.ok(next.cards, 'На экране пустой ряд active+2: ' + JSON.stringify(next));
            visibleAhead++;
        }
    };
    const go = async (key, wanted, max) => {
        for (let i = 0; i < max; i++) {
            if (await page.locator(a + focus).count()) {
                if (key === 'ArrowDown' || key === 'ArrowUp') await checkAhead();
                if (wanted(await read())) return;
            }
            await press(key);
        }
        throw Error('Пульт ' + key + ' не дошёл до нужной позиции: ' + JSON.stringify(await read()));
    };
    const bounds = async () => {
        const counts = await page.locator(a + row).evaluateAll(rows => rows.map(r => r.querySelectorAll('.card,.card-episode').length));
        assert.ok(counts.length && counts.length <= 6, 'Число рядов: ' + counts.length);
        assert.ok(Math.max(...counts) <= 10, 'Карточки по рядам: ' + counts);
    };
    await page.waitForFunction(() => document.querySelector('.activity--active .items-line__title')?.textContent.includes('Ряд 1'));
    await page.waitForTimeout(1000);
    // Подключённый плагин наблюдает создание отложенного ряда обычным событием Maker.
    await page.evaluate(() => {
        const comp = Lampa.Activity.active().activity.component;
        window.bsWindowLastCreates = 0;
        comp.use({onCreateAndAppend(data) { if (data.title === 'Ряд 19') window.bsWindowLastCreates++; }});
    });
    await go('ArrowDown', s => s.row === 'Ряд 1', 8);
    assert.equal(await page.locator(a + '.bs-sh__logo').getAttribute('data-title'), (await read()).film);
    await go('ArrowDown', s => s.row === 'Ряд 8', 19);
    await go('ArrowRight', s => s.film === 'Фильм 8 / 21', 28);
    await bounds();
    const saved = await read();
    await press('Enter');
    await page.waitForFunction(() => Lampa.Activity.active().component === 'full' && Number(Lampa.Activity.active().id) === 27205);
    await page.waitForSelector('.activity--active .full-start-new__buttons');
    await press('Escape', 650);
    assert.deepEqual(await read(), saved);
    await go('ArrowDown', s => s.row === 'Ряд 19', 22);
    const last = await read();
    assert.equal(await page.evaluate(() => window.bsWindowLastCreates), 1, 'Обычный обработчик плагина получил отложенный ряд');
    await press('ArrowDown'); await press('ArrowDown');
    assert.deepEqual(await read(), last);
    await bounds();
    if (shots) await page.screenshot({path:path.join(shots, 'last-row-' + width + '.png')});
    assert.equal(last.film, 'Фильм 19 / 1');
    const ring = await homeRing(page.locator(a + focus));
    assert.ok(ring.opacity === 1 && ring.width > 0 && !ring.blocked.length, JSON.stringify(ring));
    await go('ArrowUp', s => s.row === 'Ряд 8', 18);
    assert.deepEqual(await read(), saved);
    await go('ArrowRight', s => s.more, 8);
    const more = await read();
    await press('Enter');
    await page.waitForFunction(() => Lampa.Activity.active().component === 'category_full');
    await press('Escape', 650);
    assert.deepEqual(await read(), more);
    await go('ArrowDown', s => s.row === 'Ряд 12', 8);
    await go('ArrowUp', s => s.row === 'Ряд 8', 8);
    assert.deepEqual(await read(), more, 'После выгрузки ряда фокус вернулся на «Ещё»');
    await go('ArrowLeft', s => s.film === 'Фильм 8 / 1', 26);
    await bounds();
    await press('Escape');
    await page.waitForSelector('.bs-tn__i.focus');
    const firstRow = () => page.evaluate(() => {
        const first = Lampa.Activity.active().activity.component.items[0].render(true);
        return first.isConnected && !!first.querySelector('.card') && first.getBoundingClientRect().top < innerHeight;
    });
    assert.ok(await firstRow(), 'После Назад под афишей нет первого ряда');
    // Плагин убрал DOM живого ряда, затем DOM заглушки. Переходы остальных рядов продолжаются.
    await go('ArrowDown', s => s.row === 'Ряд 3', 10);
    await page.evaluate(() => Lampa.Activity.active().activity.component.items[1].render(true).remove());
    await press('ArrowDown');
    await go('ArrowDown', s => s.row === 'Ряд 6', 6);
    await page.evaluate(() => Lampa.Activity.active().activity.component.items[1].render(true).remove());
    await press('Escape');
    assert.ok(await firstRow(), 'Удалённый плагином узел прервал возврат к первому ряду');
    assert.ok(await page.evaluate(() => Lampa.Activity.active().activity.component.items[1].render(true).isConnected));
    assert.ok(samples > 0 && visibleAhead > 0);
    return { samples, nearestSlot, visibleAhead };
}
