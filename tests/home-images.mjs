import assert from 'node:assert/strict';
import http from 'node:http';
import { fileURLToPath, pathToFileURL } from 'node:url';

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
    process.argv.push('--home-images-only');
    import('./browser-smoke.mjs');
}

// Сервер принимает два запроса Shots и не отвечает. Афиша должна появиться сразу,
// а после тайм-аута очереди загружается следующий постер с рабочего адреса.
// weak — слабый ТВ (lite): 2 места в очереди; обычный вид — 4. Заполняем все места зависшими запросами до афиши,
// чтобы афиша шла через вытеснение плитки (preempt), а не в свободное место.
export async function checkStalledImages(page, weak) {
    const slots = weak ? 2 : 4;
    const pending = new Set(), stalledHeroes = new Set();
    const server = http.createServer((req, res) => {
        const firstHero = req.url.startsWith('/retry-hero/') && !stalledHeroes.has(req.url);
        if (req.url.startsWith('/hang/') || firstHero) {
            if (firstHero) stalledHeroes.add(req.url);
            pending.add(res);
            res.on('close', () => pending.delete(res));
        } else if (req.url === '/') {
            res.end('<!doctype html><title>Images</title>');
        } else {
            res.writeHead(200, {'Content-Type':'image/svg+xml'});
            res.end('<svg xmlns="http://www.w3.org/2000/svg" width="31" height="31"/>');
        }
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    try {
        await page.goto('http://127.0.0.1:' + server.address().port);
        await page.addScriptTag({path:fileURLToPath(new URL('../parts/bsstream/29-home-images.js', import.meta.url))});
        await page.addScriptTag({path:fileURLToPath(new URL('../parts/bsstream/20-data-services.js', import.meta.url))});
        await page.evaluate(slots => {
            Object.assign(window, { S:{on:true}, frame:requestAnimationFrame.bind(window), fn:(o,k)=>typeof o?.[k] === 'function',
                lite:() => slots === 2 });
            const pair = [new Image(), new Image()];
            artQueue(pair, () => pair.forEach((im, i) => im.src = '/hang/' + i), 0);
            for (let i = 2; i < slots; i++) { const im = new Image(); artQueue([im], () => { im.src = '/hang/' + i; }, i); }
        }, slots);
        const start = Date.now();
        while (pending.size !== slots && Date.now() - start < 2000) await new Promise(r => setTimeout(r, 20));
        assert.equal(pending.size, slots);
        assert.equal(await page.evaluate(() => artRunning.reduce((n, j) => n + j.images.length, 0)), slots, 'заняты не все места очереди');
        await page.evaluate(() => {
            window.hero = new Image();
            artImage(hero, () => { hero.src = '/hero.svg'; });
        });
        const heroReady = await page.waitForFunction(() => hero.naturalWidth === 31, null, {timeout:1500}).then(() => true, () => false);
        assert.ok(await page.evaluate(() => artRunning.concat(artPending).some(j => j.preempted)), 'афиша не вытеснила плитку при занятых местах');
        await page.waitForFunction(() => artRunning.some(job => job.images.length === 2));
        await page.evaluate(() => {
            window.poster = new Image();
            artQueue([poster], () => { poster.src = '/poster.svg'; }, 1);
        });
        const posterReady = await page.waitForFunction(() => poster.naturalWidth === 31, null, {timeout:10000}).then(() => true, () => false);
        await page.waitForFunction(() => !artRunning.length && !artPending.length, null, {timeout:10500});
        assert.deepEqual({heroReady, posterReady, hung:pending.size}, {heroReady:true, posterReady:true, hung:0});
        await page.evaluate(() => {
            window.results = [[], []];
            for (let i = 0; i < 2; i++) {
                const im = new Image(), url = '/retry-hero/' + i;
                if (!i) im.decode = undefined;
                heroLoad(im, url, ok => {
                    results[i].push(ok);
                    heroLoad(im, url, loaded => results[i].push(loaded && im.naturalWidth));
                });
            }
            window.logo = new Image();
            artImage(logo, () => { logo.src = '/logo.svg'; });
        });
        await page.waitForFunction(() => results.every(r => r.length === 2) && logo.naturalWidth === 31, null, {timeout:10500});
        assert.deepEqual(await page.evaluate(() => results), [[false, 31], [false, 31]]);
    } finally {
        server.closeAllConnections();
        await new Promise(resolve => server.close(resolve));
    }
}

export async function checkScrollPosters(page, base) {
    await page.addInitScript(() => {
        localStorage.setItem('bs_home_style', 'stream');
        localStorage.setItem('is_true_mobile', 'true');
    });
    await page.goto(base + 'index.html');
    await page.waitForSelector('.activity--active .bs-sh__panel');
    await page.route('**/_bs_scroll_poster/**', r => r.fulfill({contentType:'image/svg+xml',
        body:'<svg xmlns="http://www.w3.org/2000/svg" width="31" height="47"><rect width="31" height="47" fill="teal"/></svg>'}));
    await page.evaluate(() => {
        const main = Lampa.Api.main;
        Lampa.Api.main = function (params, ok) {
            if (!params.bsScrollTest) return main.apply(this, arguments);
            Lampa.Api.main = main;
            ok(Array.from({length:5}, (_, r) => ({title:'Scroll ' + r, results:Array.from({length:10}, (_, c) =>
                ({id:100 + 10*r+c, title:'Movie ' + c, img:location.origin + '/_bs_scroll_poster/' + r + '-' + c}))})));
            return () => {};
        };
        Lampa.Activity.push({component:'main', source:'tmdb', page:1, url:'', bsScrollTest:true});
    });
    const row = page.locator('.activity--active .items-line').filter({hasText:'Scroll 3'});
    await row.waitFor({state:'attached'});
    assert.equal(await page.evaluate(() => Lampa.Platform.screen('tv')), false);
    await row.scrollIntoViewIfNeeded();
    await page.waitForFunction(() => [...document.querySelectorAll('.activity--active .card__img')]
        .some(im => im.src.includes('/_bs_scroll_poster/3-') && im.naturalWidth === 31), null, {timeout:4000});
    assert.equal(await page.evaluate(() => Lampa.Activity.active().activity.component.active), 0);
}

// Ядро повторяет загрузку постера с запасного адреса через 2 с. Первичная ошибка ещё не освобождает место.
async function checkMirrorRetry(page) {
    let initial = 0, beforeFirstMirror = null;
    let silent;
    const route = '**/_bs_image_test/**';
    await page.route(route, req => {
        if (req.request().url().includes('/primary/')) {
            initial++;
            if (req.request().url().endsWith('/primary/0')) { silent = req; return; }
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
            // Для зависшего сервера зеркало появляется только после третьего вызова broken самим ядром.
            window.silentFailures = 0;
            const broken = Lampa.TMDB.broken;
            Lampa.TMDB.broken = function (url) {
                const result = broken.apply(this, arguments);
                if (url?.includes('/_bs_image_test/primary/')) {
                    if (!url.endsWith('/0') || ++window.silentFailures === 3) {
                        const card = [...document.querySelectorAll('.card')].find(el => el.card_data?.img === url);
                        if (card) card.card_data.img = url.replace('/primary/', '/mirror/');
                    }
                }
                return result;
            };
            Lampa.Activity.push({ url: '', component: 'main', source: 'tmdb', page: 1, bsImageTest: true });
        });
        await page.waitForFunction(() => [...document.querySelectorAll('.activity--active .card__img')].filter(i => i.naturalWidth === 31).length === 6);
        assert.equal(await page.evaluate(() => window.silentFailures), 3);
        assert.ok(beforeFirstMirror > 0 && beforeFirstMirror <= 4, 'до первого повтора уже запущено ' + beforeFirstMirror + ' постеров');
    } finally {
        if (silent) await silent.abort().catch(() => {});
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
            const blank = await page.evaluate(() => {
                const c = Lampa.Activity.active().activity.component, next = c.items[c.active + 2];
                return next?.bsSlot && Math.max(0, innerHeight - next.render(true).getBoundingClientRect().top);
            });
            assert.ok(!blank, 'На главной видна пустая полоса высотой ' + blank + ' px');
        }
        // Ряд Shots ядра (карточки card-episode) встаёт на главной в разные места: дальше нужен ряд обычных карточек.
        for (let i = 0; i < 3 && !(await page.locator('.activity--active .items-line .card.focus').count()); i++) {
            await page.keyboard.press('ArrowUp');
            await page.waitForTimeout(460);
        }
        await page.waitForTimeout(800);
        const metrics = await page.evaluate(() => {
            const root = document.querySelector('.activity--active .bs-sh');
            const wide = [...root.querySelectorAll('.card--wide .card__img')].filter(img => img.naturalWidth && /\/t\/p\/w\d+\//.test(img.src));
            const sizes = [...new Set(wide.map(img => /\/t\/p\/(w\d+)\//.exec(img.src)[1]))];
            const shots = root.querySelector('.full-episode__img');
            // Постеры (вертикальные карточки): копия TMDB не крупнее нужной — наименьшая из w92/w154/w185 не меньше
            // ширины на экране × devicePixelRatio, иначе прежняя w300 (аудит скорости 2026-12-27, пункт 4).
            const dpr = devicePixelRatio || 1, posterImgs = [...root.querySelectorAll('.card:not(.card--wide):not(.card--collection) .card__img')]
                .filter(img => img.naturalWidth && img.offsetWidth && /\/t\/p\/w\d+\//.test(img.src));
            const posters = posterImgs.map(img => {
                const need = img.offsetWidth * dpr, size = +/\/t\/p\/w(\d+)\//.exec(img.src)[1];
                return { w: img.offsetWidth, need, size, top: !!img.closest('.bs-st-card'), limit: [92, 154, 185].filter(s => s >= need)[0] || 300, px: img.naturalWidth * img.naturalHeight };
            });
            return { sizes, weak: document.body.classList.contains('bs-stream-lite'), loadedWide: wide.length,
                posterSizes: [...new Set(posters.map(p => 'w' + p.size + '@' + p.w))], loadedPosters: posters.length,
                posterWidths: [...new Set([...root.querySelectorAll('.card:not(.card--wide):not(.card--collection) .card__img')].map(img => img.offsetWidth).filter(Boolean))],
                posterOver: posters.filter(p => p.size > p.limit).map(p => 'w' + p.size + '>' + p.limit + '@' + p.w),
                // и не мельче: копия не меньше ширины × dpr (кроме прежней w300, когда нужно больше — крупнее не грузим);
                // «Топ-10» (bs-st-card, постер уже) — отдельно: ряд «Топ-10» выше обычного не должен давать обычным мыло (ревью P1)
                posterUnder: posters.filter(p => p.size < p.need && p.size !== 300).map(p => 'w' + p.size + '<' + p.need + (p.top ? ' топ' : '')),
                topPosters: [...new Set(posters.filter(p => p.top).map(p => 'w' + p.size + '@' + p.w))],
                posterDecodedKB: posters.length ? Math.round(posters.reduce((s, p) => s + p.px * 4, 0) / posters.length / 1024) : 0,
                shotsTransition: shots && getComputedStyle(shots).transitionProperty, enabled: Lampa.Controller.enabled().name };
        });
        assert.ok(metrics.loadedWide, 'после возврата ряд без загруженных кадров');
        const limit = metrics.weak || page.viewportSize().width === 1280 ? 300 : 500;
        assert.ok(metrics.sizes.every(s => +s.slice(1) <= limit), 'размер кадров ' + metrics.sizes + ', предел ' + limit);
        assert.ok(metrics.loadedPosters, 'на главной нет загруженных постеров');
        assert.ok(!metrics.posterOver.length, 'постеры крупнее нужного: ' + [...new Set(metrics.posterOver)].join(', '));
        assert.ok(!metrics.posterUnder.length, 'постеры мельче нужного (мыло): ' + [...new Set(metrics.posterUnder)].join(', '));
        assert.ok(!metrics.shotsTransition || !/(background|all)/.test(metrics.shotsTransition), 'переливается фон Shots');
        const homePeak = peak;
        // Обычный вид: 4 места очереди + 2 запроса вне её (фон Shots, готовый кадр) = 6, предел браузера на адрес.
        // Слабый ТВ: 2 места + 2 = 4, как раньше (ревью Codex perf/posters).
        const peakLimit = metrics.weak ? 4 : 6;
        assert.ok(homePeak <= peakLimit, 'одновременно запрошено картинок: ' + homePeak + ', предел ' + peakLimit);
        await shot('home-images');
        // Проверяем те же img и во время паузы, и сразу после возврата.
        const selected = page.locator('.activity--active .items-line .card.focus');
        const title = await selected.innerText();
        const posters = await selected.evaluateHandle(el => [...el.closest('.items-line').querySelectorAll('.card__img')]
            .filter(im => im.complete && im.naturalWidth).map(im => ({im, src:im.src})));
        const visible = () => posters.evaluate(list => list.length > 0 && list.every(({im,src}) => im.isConnected && im.complete && im.naturalWidth && im.src === src));
        await page.keyboard.press('Enter');
        await page.waitForFunction(() => Lampa.Activity.active().component === 'full');
        const keptWhilePaused = await visible();
        await page.keyboard.press('Escape');
        await selected.waitFor();
        assert.ok(keptWhilePaused && await visible(), 'После открытия карточки и Назад исчезли готовые постеры');
        const src = await selected.locator('.card__img').getAttribute('src');
        await page.evaluate(() => {
            Object.defineProperty(document, 'hidden', { configurable: true, value: true });
            document.dispatchEvent(new Event('visibilitychange'));
        });
        assert.equal(await selected.locator('.card__img').getAttribute('src'), src);
        await page.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); });
        await page.waitForFunction(() => document.querySelector('.activity--active .card.focus .card__img')?.naturalWidth > 0);
        assert.equal(await selected.innerText(), title);
        if (page.viewportSize().width === 1280 && !metrics.weak) await checkMirrorRetry(page);
        return { ...metrics, peak:homePeak };
    } finally {
        page.off('request', start);
        page.off('requestfinished', finish);
        page.off('requestfailed', finish);
    }
}
