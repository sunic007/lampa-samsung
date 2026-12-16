// Local browser proof, following browser-smoke.mjs. Run before/after with a screenshot directory.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
const [phase, out] = process.argv.slice(2);
const root = path.resolve('src');
const server = http.createServer((req, res) => {
    const p = path.join(root, decodeURIComponent(req.url.split('?')[0]));
    if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.setHeader('Content-Type', ({'.js':'application/javascript','.css':'text/css','.html':'text/html'})[path.extname(p)] || 'application/octet-stream');
    fs.createReadStream(p).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch();
try {
    fs.mkdirSync(out, { recursive: true });
    for (const [width, height] of [[360,800],...(phase === 'after' ? [[800,1280]] : []),[1280,720],[1920,1080]]) {
        const ctx = await browser.newContext({viewport:{width,height}, isMobile:width<=800, hasTouch:width<=800, locale:'ru-RU'});
        const page = await ctx.newPage();
        await page.addInitScript(mobile => {
            localStorage.setItem('bs_gh_update','false'); localStorage.setItem('bs_home_style','stream');
            localStorage.setItem('bs_look_asked','1'); localStorage.setItem('bs_beta','true');
            if (mobile) { localStorage.setItem('platform','android'); localStorage.setItem('is_true_mobile','true'); }
        }, width<=800);
        await page.goto('http://127.0.0.1:'+server.address().port+'/index.html');
        await page.waitForFunction(() => document.querySelector('.bs-sh .card'), null, {timeout:90000});
        await page.waitForTimeout(5000);
        const values = await page.evaluate(() => {
            const q = s => document.querySelector('.activity--active '+s);
            const val = (s,p) => q(s) && getComputedStyle(q(s))[p];
            const title = q('.items-line__title'), pill = q('.items-line__more');
            const bar = document.querySelector('.navigation-bar');
            return {body:document.body.className, hero:val('.bs-sh__panel','height'), button:val('.bs-sh__btn','height'), poster:val('.card__view','width'), numeral:val('.bs-st-num','fontSize'), padding:val('.bs-sh > .scroll .scroll__body','paddingBottom'),
                bar:bar ? bar.getBoundingClientRect().height : 0, header:getComputedStyle(document.querySelector('.head__title')).visibility,
                pillClear:!pill || title.getBoundingClientRect().right <= pill.getBoundingClientRect().left};
        });
        console.log(width, values);
        fs.writeFileSync(path.join(out,'stream-'+phase+'-'+width+'x'+height+'.json'),JSON.stringify(values,null,2)+'\n');
        if (phase === 'after') {
            if (width<=800) {
                assert.ok(parseFloat(values.hero)<height*.45);
                assert.ok(parseFloat(values.numeral)<=parseFloat(values.poster)*.6+.1);
                assert.ok(parseFloat(values.padding)>=values.bar-.1);
                assert.equal(values.header,'hidden');
                assert.ok(values.pillClear);
            } else {
                // Computed baseline captured before editing, from the same src/ server and core.
                const baseline = width===1280 ? ['243.312px','56.0625px','117.109px','118.617px','30.4146px'] : ['364.969px','84.1094px','175.641px','177.926px','45.622px'];
                assert.deepEqual(['hero','button','poster','numeral','padding'].map(k=>values[k]),baseline);
                assert.ok(!values.body.includes('bs-sh--touch'));
            }
        }
        await page.screenshot({path:path.join(out,'stream-'+phase+'-'+width+'x'+height+'.png')});
        if (phase === 'after' && width<=800) {
            await page.setViewportSize({width,height:height+100});
            await page.waitForTimeout(700);
            const resized = await page.locator('.bs-sh__panel').evaluate(e=>e.getBoundingClientRect().height);
            assert.ok(Math.abs(resized-(height+100)*.38)<.1, 'home follows a live viewport resize');
        }
        await ctx.close();
    }
} finally { await browser.close(); server.close(); }
