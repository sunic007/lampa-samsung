import assert from 'node:assert/strict';

// Ядро повторяет загрузку постера с запасного адреса через 2 с. Первичная ошибка ещё не освобождает место.
async function checkMirrorRetry(page) {
    let initial = 0, beforeFirstMirror = null;
    const route = '**/_bs_image_test/**';
    await page.route(route, req => {
        if (req.request().url().includes('/primary/')) {
            initial++;
            return req.fulfill({ status: 503, body: '' });
        }
        if (beforeFirstMirror === null) beforeFirstMirror = initial;
        return req.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="31" height="31"><rect width="31" height="31" fill="red"/></svg>' });
    });
    try {
        await page.evaluate(() => {
            const main = Lampa.Api.main;
            Lampa.Api.main = function(params, ok) {
                if (!params.bsImageTest) return main.apply(this, arguments);
                Lampa.Api.main = main;
                ok([{ title: 'Проверка зеркала', results: Array.from({ length: 6 }, (_, id) => ({
                    id: id + 1, title: 'Фильм ' + id, img: location.origin + '/_bs_image_test/primary/' + id
                })) }]);
                return () => {};
            };
            // После отказа исходного сервера известен новый адрес (как при переключении зеркала).
            let switched = 0;
            document.addEventListener('error', function retry(e) {
                const card = e.target.closest?.('.card')?.card_data;
                if (card?.img?.includes('/_bs_image_test/primary/')) {
                    card.img = card.img.replace('/primary/', '/mirror/');
                    if (++switched === 6) document.removeEventListener('error', retry, true);
                }
            }, true);
            Lampa.Activity.push({ url: '', component: 'main', source: 'tmdb', page: 1, bsImageTest: true });
        });
        await page.waitForFunction(() => [...document.querySelectorAll('.activity--active .card__img')].filter(i => i.naturalWidth === 31).length === 6);
        assert.ok(beforeFirstMirror > 0 && beforeFirstMirror <= 4, 'до первого повтора уже запущено ' + beforeFirstMirror + ' постеров');
    } finally {
        await page.unroute(route);
    }
}

// Старт на афише «Для вас». Проверяем картинки после навигации, включая Shots и возврат к ранее видимому ряду.
export async function checkHomeImages(page, shot) {
    const flight = new Set();
    let peak = 0;
    const start = r => {
        if (r.resourceType() === 'image' && /^https?:/.test(r.url())) {
            flight.add(r);
            peak = Math.max(peak, flight.size);
        }
    };
    const finish = r => flight.delete(r);
    page.on('request', start);
    page.on('requestfinished', finish);
    page.on('requestfailed', finish);
    try {
        for (const key of ['ArrowDown','ArrowDown','ArrowDown','ArrowDown','ArrowDown','ArrowUp','ArrowUp','ArrowUp']) {
            await page.keyboard.press(key);
            await page.waitForTimeout(460);
        }
        await page.waitForTimeout(800);
        const metrics = await page.evaluate(() => {
            const root = document.querySelector('.activity--active .bs-sh');
            const wide = [...root.querySelectorAll('.card--wide .card__img')].filter(img => img.naturalWidth && /\/t\/p\/w\d+\//.test(img.src));
            const sizes = [...new Set(wide.map(img => /\/t\/p\/(w\d+)\//.exec(img.src)[1]))];
            const shots = root.querySelector('.full-episode__img');
            return { sizes, weak: document.body.classList.contains('bs-stream-lite'), loadedWide: wide.length,
                shotsTransition: shots && getComputedStyle(shots).transitionProperty, enabled: Lampa.Controller.enabled().name };
        });
        assert.ok(metrics.loadedWide, 'после возврата ряд без загруженных кадров');
        const limit = metrics.weak || page.viewportSize().width === 1280 ? 300 : 500;
        assert.ok(metrics.sizes.every(s => +s.slice(1) <= limit), 'размер кадров ' + metrics.sizes + ', предел ' + limit);
        assert.ok(!metrics.shotsTransition || !/(background|all)/.test(metrics.shotsTransition), 'переливается фон Shots');
        assert.ok(peak <= 4, 'одновременно запрошено картинок: ' + peak);
        await shot('home-images');
        // Свернули приложение и вернули; у пульта прежний фильм, его кадр загрузился снова.
        const selected = page.locator('.activity--active .items-line .card.focus');
        const title = await selected.innerText();
        await page.evaluate(() => {
            Object.defineProperty(document, 'hidden', { configurable: true, value: true });
            document.dispatchEvent(new Event('visibilitychange'));
        });
        assert.equal(await selected.locator('.card__img').getAttribute('src'), null);
        await page.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); });
        await page.waitForFunction(() => document.querySelector('.activity--active .card.focus .card__img')?.naturalWidth > 0);
        assert.equal(await selected.innerText(), title);
        if (page.viewportSize().width === 1280 && !metrics.weak) await checkMirrorRetry(page);
        return { ...metrics, peak };
    } finally {
        page.off('request', start);
        page.off('requestfinished', finish);
        page.off('requestfailed', finish);
    }
}
