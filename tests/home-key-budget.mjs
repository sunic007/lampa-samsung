import assert from 'node:assert/strict';
import fs from 'node:fs';

// Same 12 Down/Right pairs as the tester's reference run, plus Back from the rows.
export async function homeKeys(page, base) {
    await page.addInitScript(() => localStorage.setItem('bs_home_style', 'stream'));
    await page.goto(base + 'index.html', {waitUntil:'domcontentloaded'});
    await page.waitForSelector('.activity--active .bs-sh__btn--main.focus');
    await page.waitForTimeout(4000);
    const cdp = await page.context().newCDPSession(page), events = [], moves = [];
    cdp.on('Tracing.dataCollected', e => events.push(...e.value));
    await cdp.send('Emulation.setCPUThrottlingRate', {rate:6});
    if (process.env.HOME_KEY_PROFILE) {
        await page.evaluate(() => {
            window.__homeNavigationMs = [];
            for (const name of ['move','back']) {
                const original = Lampa.Controller[name];
                Lampa.Controller[name] = function (...args) {
                    const start = performance.now();
                    try { return original.apply(this,args); }
                    finally { window.__homeNavigationMs.push(performance.now() - start); }
                };
            }
        });
        await cdp.send('Profiler.enable');
        await cdp.send('Profiler.setSamplingInterval', {interval:100});
        await cdp.send('Profiler.start');
    }
    await cdp.send('Tracing.start', {categories:'devtools.timeline', transferMode:'ReportEvents'});
    const keys = [...Array.from({length:12}, () => ['ArrowDown', 'ArrowRight']).flat(), 'Escape'];
    for (const key of keys) {
        await page.keyboard.press(key);
        await page.waitForTimeout(400);
        moves.push(await page.evaluate(() => {
            const c = Lampa.Activity.active().activity.component;
            return {controller:Lampa.Controller.enabled().name, row:c.active, card:c.items[c.active]?.active};
        }));
    }
    const done = new Promise(resolve => cdp.once('Tracing.tracingComplete', resolve));
    await cdp.send('Tracing.end');
    await done;
    if (process.env.HOME_KEY_PROFILE) {
        const {profile} = await cdp.send('Profiler.stop');
        const navigationMs = await page.evaluate(() => window.__homeNavigationMs);
        fs.writeFileSync(process.env.HOME_KEY_PROFILE + '-' + page.viewportSize().width + '.json', JSON.stringify({profile, navigationMs,
            keys:events.filter(e => e.name === 'EventDispatch' && ['keydown','keyup'].includes(e.args?.data?.type))}));
    }
    await cdp.detach();
    moves.slice(0,-1).forEach((m,i) => {
        assert.equal(m.controller, 'items_line');
        if (!i) assert.equal(m.row, 0);
        else if (keys[i] === 'ArrowRight') {
            assert.equal(m.row, moves[i-1].row);
            assert.equal(m.card, moves[i-1].card + 1);
        } else assert.equal(m.row, moves[i-1].row + 1);
    });
    assert.ok(await page.locator('.bs-tn__i.focus').count(), 'Back did not reach the top menu');
    const dispatch = type => events.filter(e => e.name === 'EventDispatch' && e.ph === 'X' && e.args.data.type === type).sort((a,b) => a.ts - b.ts);
    const downs = dispatch('keydown'), ups = dispatch('keyup');
    assert.equal(downs.length, keys.length);
    assert.equal(ups.length, keys.length);
    return keys.map((key,i) => {
        const duration = (downs[i].dur + ups[i].dur) / 1000;
        const nested = events.filter(e => e.ph === 'X' &&
            [downs[i],ups[i]].some(k => k.pid === e.pid && k.tid === e.tid && e.ts >= k.ts && e.ts + e.dur <= k.ts + k.dur));
        const total = names => nested.filter(e => names.includes(e.name)).reduce((n,e) => n + e.dur, 0) / 1000;
        const handlers = nested.filter(e => e.name === 'FunctionCall')
            .sort((a,b) => b.dur - a.dur).slice(0,3).map(e => ({fn:e.args.data.functionName,
                file:e.args.data.url?.split('?')[0].split('/').pop(), ms:e.dur / 1000}));
        const threadMs = Number.isFinite(downs[i].tdur + ups[i].tdur) ? (downs[i].tdur + ups[i].tdur) / 1000 : null;
        return {key, ...moves[i], downMs:downs[i].dur / 1000, upMs:ups[i].dur / 1000, ms:duration, threadMs, handlers,
            layoutMs:total(['UpdateLayoutTree','Layout']), gcMs:total(['MinorGC','MajorGC'])};
    });
}
