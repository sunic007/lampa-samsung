import assert from 'node:assert/strict';

// Вызов после ↓ с вкладки «Моё» на пустую полку.
export async function checkMineAction(page, shot) {
    const cta = page.locator('.activity--active .empty__footer .selector');
    assert.equal(await cta.count(), 1);
    assert.equal(await cta.innerText(), 'Выбрать фильм');
    assert.match(await cta.getAttribute('class'), /\bfocus\b/);
    assert.match(await page.locator('.activity--active .empty__descr').innerText(), /закладк|В список/i);
    const depth = await page.evaluate(() => Lampa.Activity.all().length);
    await shot('mine-choose');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => Lampa.Activity.active().component === 'category' && Lampa.Activity.active().url === 'movie');
    assert.equal(await page.evaluate(() => Lampa.Activity.all().length), depth + 1);
    await page.waitForSelector('.activity--active .card,.activity--active .empty__footer');
    await shot('mine-catalog');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => Lampa.Activity.active().source === 'bs_stream_mine' &&
        document.querySelector('.activity--active .empty__footer .selector.focus')?.textContent === 'Выбрать фильм');
    assert.equal(await page.evaluate(() => Lampa.Activity.all().length), depth);
    await shot('mine-back');

    // Ошибка чтения начатых фильмов при пустых закладках: повтор должен заново прочитать полку.
    await page.evaluate(() => {
        const read = Storage.prototype.getItem;
        Storage.prototype.getItem = function (key) {
            if (key === 'bs_resume') throw new Error('Не удалось прочитать историю');
            return read.call(this, key);
        };
        window.restoreMineContinue = () => { Storage.prototype.getItem = read; };
        Lampa.Activity.replace();
    });
    try {
        await page.waitForFunction(() => document.querySelector('.activity--active .empty__title')?.textContent === 'Не удалось загрузить «Моё»');
        assert.equal(await cta.innerText(), 'Обновить');
        await shot('mine-continue-error');
    } finally {
        await page.evaluate(() => { window.restoreMineContinue(); delete window.restoreMineContinue; });
    }
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.querySelector('.activity--active .empty__footer .selector.focus')?.textContent === 'Выбрать фильм');
}
