import assert from 'node:assert/strict';
import path from 'node:path';

// TV mode disables pointer input. Include neighbouring cards in the hit test
// as well as the painted border, which extends outside the focused card.
export async function homeRing(card, host = '.card__view', pseudo = '::after') {
    const peer = await card.evaluate(el => '.' + el.classList[0]);
    const style = await card.page().addStyleTag({content:
        [peer, peer + ' *', peer + '.focus' + (host ? ' ' + host : '') + pseudo].join(',') + '{pointer-events:auto!important}'});
    try {
        return await card.evaluate((el, {host, pseudo}) => {
            const view = host ? el.querySelector(host) : el, b = view.getBoundingClientRect();
            const ring = getComputedStyle(view, pseudo);
            const sx = b.width / view.offsetWidth, sy = b.height / view.offsetHeight;
            const edge = side => parseFloat(getComputedStyle(view).getPropertyValue('border-' + side + '-width')) +
                parseFloat(ring[side]) + parseFloat(ring.getPropertyValue('border-' + side + '-width')) / 2;
            const x = (b.left + b.right) / 2, y = (b.top + b.bottom) / 2;
            const points = {left:[b.left + sx * edge('left'), y], right:[b.right - sx * edge('right'), y],
                top:[x, b.top + sy * edge('top')], bottom:[x, b.bottom - sy * edge('bottom')]};
            const blocked = Object.keys(points).filter(side => !el.contains(document.elementFromPoint(...points[side])));
            const width = Math.min(...Object.keys(points).map(side => parseFloat(ring.getPropertyValue('border-' + side + '-width'))));
            return {blocked, opacity:Number(ring.opacity), width, points, sx, sy};
        }, {host, pseudo});
    } finally {
        await style.evaluate(el => el.remove());
    }
}

export async function checkCollection(page, base, theme, shots) {
    const titles = ['Голодные игры: Рассвет жатвы', 'Голодные игры: Баллада о змеях и певчих птицах'];
    await page.addInitScript(names => {
        localStorage.setItem('bs_home_style', 'podborki');
        const films = Array.from({length:12}, (_, i) => ({id:i + 1, title:names[i - 1] || 'Фильм ' + i,
            release_date:'2026-01-01', source:'tmdb'}));
        localStorage.setItem('bs_style_cache', JSON.stringify({popular:{t:Date.now(), r:films}}));
    }, titles);
    await page.goto(base + 'index.html');
    await page.addStyleTag({content:theme});
    const row = page.locator('.activity--active .items-line').filter({hasText:'Рекомендуем вам'}).first();
    await row.locator('.card').nth(1).waitFor();
    await page.evaluate(() => Lampa.Activity.active().activity.component.items[0].toggle());
    await row.locator('.card.focus').first().waitFor();
    const results = [];
    for (const title of titles) {
        await page.keyboard.press('ArrowRight');
        const card = row.locator('.card.focus').filter({hasText:title});
        await card.waitFor();
        await page.waitForTimeout(700);
        if (shots) await page.screenshot({path:path.join(shots, 'podborki-' + page.viewportSize().width + '-' + (results.length + 1) + '.png')});
        const boxes = await card.evaluate(el => {
            const labels = ['.card__title', '.card__age'].map(s => el.querySelector(s));
            return {text:labels.map(e => e.textContent.trim()), bottoms:labels.map(e => e.getBoundingClientRect().bottom),
                scale:el.getBoundingClientRect().width / el.offsetWidth, cardBottom:el.getBoundingClientRect().bottom, height:innerHeight};
        });
        const ring = await homeRing(card);
        assert.deepEqual(boxes.text, [title, '2026']);
        assert.ok(Math.abs(boxes.scale - 1.2) < 0.01 && Math.max(boxes.cardBottom, ...boxes.bottoms) <= boxes.height &&
            ring.opacity === 1 && ring.width >= 4 && !ring.blocked.length, JSON.stringify({boxes,ring}));
        results.push({boxes,ring});
    }
    // A settings change installs a fresh home stylesheet in the running app.
    await page.evaluate(() => {
        localStorage.setItem('bs_home_style', 'lampa');
        BSStyle.apply('lampa');
        localStorage.setItem('bs_home_style', 'podborki');
        BSStyle.apply('podborki');
    });
    await page.waitForFunction(() => {
        const hero = document.querySelector('.activity--active .bs-home--podborki .bs-hero');
        return hero && getComputedStyle(hero).maxHeight !== 'none';
    });
    return results;
}

export async function checkStreamRings(page, base, results, decodePng, luminance) {
    const active = '.activity--active ';
    page.setDefaultTimeout(15000);
    const push = async (component, params) => {
        const request = {url:'', page:1, component, ...params};
        await page.evaluate(o => Lampa.Activity.push(o), request);
        await page.waitForFunction(o => {
            const a = Lampa.Activity.active();
            return a && a.component === o.component && (!o.bs_svc || (a.bs_svc === o.bs_svc && a.bs_svc_kind === o.bs_svc_kind)) &&
                a.activity.render().hasClass('activity--active');
        }, request);
    };
    const measure = async (name, selector, host, pseudo) => {
        const card = page.locator(selector + '.focus').first();
        await card.waitFor();
        await page.waitForTimeout(500); // Wait for the focus and scroll transitions.
        const {width, blocked, opacity, points, sx, sy} = await homeRing(card, host, pseudo);
        // Sample the middle of the painted edge and the adjacent outer halo/background.
        const x = Math.max(0, Math.floor(points.left[0]) - 12), y = Math.max(0, Math.floor(points.top[1]) - 12);
        const size = page.viewportSize(), clip = {x, y, width:Math.min(size.width, Math.ceil(points.right[0]) + 12) - x,
            height:Math.min(size.height, Math.ceil(points.bottom[1]) + 12) - y};
        const img = decodePng(await page.screenshot({clip}));
        const pixel = (a, b) => luminance(img.pixels[(Math.floor(b) - y) * img.w + Math.floor(a) - x]);
        const contrast = Math.min(...Object.entries(points).map(([side, [a,b]]) => {
            const dx = side === 'left' ? -1 : Number(side === 'right'), dy = side === 'top' ? -1 : Number(side === 'bottom');
            const edge = pixel(a, b), radius = width * (dx ? sx : sy) / 2;
            // After scaling, the first outer pixel can be a blend of white and the halo.
            const outside = Math.min(...[1,2].map(n => pixel(a + dx * (radius + n), b + dy * (radius + n))));
            return (edge + .05) / (outside + .05);
        }));
        results[name] = {width, blocked, opacity, contrast:Math.floor(contrast * 100) / 100};
    };
    const row = async (name, root, title) => {
        const rows = page.locator(active + root + ' .items-line');
        const line = title ? rows.filter({hasText:title}).first() : rows.first();
        await line.locator('.card').nth(1).waitFor();
        await line.evaluate(el => {
            const comp = Lampa.Activity.active().activity.component;
            comp.items.find(item => item.render(true) === el).toggle();
        });
        await measure(name, active + root + ' .items-line .card');
        if (title) assert.equal(await line.locator('.card').first().evaluate(el => el.classList.contains('focus')), true);
    };
    const focusFirst = async (name, selector, host, pseudo) => {
        const cards = page.locator(active + selector);
        await cards.nth(1).waitFor();
        await cards.first().evaluate(el => Lampa.Controller.collectionFocus(el, el.closest('.activity--active')));
        await measure(name, active + selector, host, pseudo);
    };
    await page.addInitScript(() => localStorage.setItem('bs_gh_update', 'false'));
    await page.goto(base + 'index.html', {waitUntil:'domcontentloaded'});
    await measure('Выбор вида', '.bs-look__card', '');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('Enter');
    await page.waitForSelector(active + '.bs-sh--home .card');
    await page.evaluate(() => {
        for (const [id, title] of [[550, 'Бойцовский клуб'], [27205, 'Начало'], [157336, 'Интерстеллар']]) {
            const card = {id, title, original_title:title, source:'tmdb', release_date:'2010-01-01'};
            for (const type of ['book','history']) Lampa.Favorite.add(type, card, 100);
            Lampa.Timeline.update({...Lampa.Timeline.link(card, 0, 0), hash:Lampa.Utils.hash(title), percent:35, time:2100, duration:6000});
            BSContinue._record(card, 0, 0, 2100, 6000, Date.now(), {src:'lampac_akter'});
        }
    });
    await page.reload({waitUntil:'domcontentloaded'});
    await page.waitForSelector(active + '.bs-sh--home .items-line .card');
    for (let i = 0; i < 5 && !await page.locator(active + '.bs-sh--home .card.focus').count(); i++) {
        await page.keyboard.press('ArrowDown');
        await page.waitForTimeout(450);
    }
    await measure('Главная', active + '.bs-sh--home .card');
    await page.evaluate(() => BSStream._top.go('mine'));
    await row('Моё', '.bs-sh--np', 'Продолжить просмотр');
    for (const title of ['Мой список', 'История']) {
        await page.keyboard.press('ArrowDown');
        const line = page.locator(active + '.bs-sh--np .items-line').filter({hasText:title});
        await line.locator('.card.focus').waitFor();
        await measure('Моё / ' + title, active + '.bs-sh--np .card');
    }
    await page.evaluate(() => BSStream._svc.pick());
    await measure('Мои сервисы', '.bs-svp__t', '', '::before');
    await page.keyboard.press('Escape');
    await page.locator('.bs-svp').waitFor({state:'detached'});
    const services = await page.evaluate(() => {
        const svc = BSStream._svc;
        return svc.list.concat(svc.colls).flatMap(s => [...new Set(['tv','movie'].map(k => svc.kindOf(s, k)))]
            .map(kind => ({id:s.id, name:s.name, kind})));
    });
    for (const {id, name, kind} of services) {
        await push('main', {source:'bs_stream_svc', bs_svc:id, bs_svc_kind:kind, bs_all:false});
        await row(name + ' ' + kind, '.bs-sh--svc');
    }
    await push('main', {source:'bs_stream_np'});
    await row('Новое и популярное', '.bs-sh--np');
    await push('category', {url:'movie', source:'tmdb', title:'Фильмы'});
    await row('Каталог', '.bs-sh--cat');
    await push('category_full', {url:'movie/now_playing', source:'tmdb', title:'Ещё'});
    await focusFirst('Ещё', '.card');
    await push('favorite', {type:'book', bs_stream:1});
    await focusFirst('Мой список', '.card');
    await page.evaluate(() => BSStyle.openContinue());
    await focusFirst('Продолжить просмотр', '.card');
    await push('bs_stream_search', {bs_q:'тест'});
    await focusFirst('Поиск', '.bs-ss__tile', '', '::before');
    await push('bs_turk');
    await page.locator(active + '.bs-tk__btn.focus').first().waitFor();
    await page.keyboard.press('ArrowDown');
    await page.locator(active + '.bs-tk__chip.focus').first().waitFor();
    await page.keyboard.press('ArrowDown');
    await measure('Турецкие, ряды', active + '.bs-tk__card', '');
    await push('bs_turk_grid', {bs_f:{year:'2026', genre:0, sort:'pop'}});
    await focusFirst('Турецкие, сетка', '.bs-tk__pcard', '.bs-tk__pth');
    await page.evaluate(() => {
        const nodes = {};
        for (const id of [101,102,103]) nodes[id] = {id, t:'Фильм ' + id, kind:'main', d:'2010-01-01'};
        BSChrono._cachePut('m101', {title:'Фильмы', main:[101,102,103], nodes});
    });
    await push('bs_chrono', {card:{id:101, title:'Фильм 101', source:'tmdb'}});
    await measure('Хронология', active + '.bs-chr__node', '');
    await page.evaluate(() => {
        Lampa.Api.seasons = (card, seasons, done) => done({1:{episodes:[1,2].map(n => ({episode_number:n, name:'Серия ' + n}))}});
        Lampa.Api.full = (params, done) => setTimeout(() => done({
            movie:{...params.card, original_title:'Inception', genres:[], production_countries:[], vote_average:7, overview:'Описание', release_date:'2010-01-01'},
            simular:{results:[1,2,3].map(id => ({id, title:'Фильм ' + id, poster_path:'/sstp' + id + '.jpg'}))}
        }), 0);
    });
    const tv = {id:1396, name:'Во все тяжкие', source:'tmdb', seasons:[{season_number:1, episode_count:2}]};
    await push('bs_stream_episodes', {card:tv, bs_s:1, bs_e:1});
    await focusFirst('Все серии', '.bs-se__ep', '', '::before');
    await push('full', {id:27205, method:'movie', source:'tmdb', card:{id:27205, title:'Начало', source:'tmdb'}});
    await focusFirst('Похожее', '.bs-sf__tile', '', '::before');
    for (const style of ['lampa','vitrina','kinozal']) {
        await page.evaluate(s => {
            localStorage.clear();
            localStorage.setItem('bs_look_asked', '1');
            if (s !== 'lampa') localStorage.setItem('bs_home_style', s);
        }, style);
        await page.goto(base + 'index.html', {waitUntil:'domcontentloaded'});
        await page.waitForSelector(active + (style === 'lampa' ? '.items-line .card' : '.bs-home--' + style + ' .card'));
        assert.equal(await page.evaluate(() => !!document.querySelector('body.bs-stream, #bs-stream-css')), false, style);
    }
}
