import assert from 'node:assert/strict';
import path from 'node:path';

// TV mode disables pointer input. Include neighbouring cards in the hit test
// as well as the painted border, which extends outside the focused card.
export async function homeRing(card) {
    const style = await card.page().addStyleTag({content:
        '.items-line .card,.items-line .card *,.items-line .card.focus .card__view::after{pointer-events:auto!important}'});
    try {
        return await card.evaluate(el => {
            const view = el.querySelector('.card__view'), b = view.getBoundingClientRect();
            const ring = getComputedStyle(view, '::after');
            const sx = b.width / view.offsetWidth, sy = b.height / view.offsetHeight;
            const edge = side => parseFloat(ring[side]) + parseFloat(ring['border' + side[0].toUpperCase() + side.slice(1) + 'Width']) / 2;
            const x = (b.left + b.right) / 2, y = (b.top + b.bottom) / 2;
            const points = {left:[b.left + sx * edge('left'), y], right:[b.right - sx * edge('right'), y],
                top:[x, b.top + sy * edge('top')], bottom:[x, b.bottom - sy * edge('bottom')]};
            const blocked = Object.keys(points).filter(side => !el.contains(document.elementFromPoint(...points[side])));
            return {blocked, opacity:Number(ring.opacity), width:parseFloat(ring.borderRightWidth), points};
        });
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
            ring.opacity === 1 && ring.width > 0 && !ring.blocked.length, JSON.stringify({boxes,ring}));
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
