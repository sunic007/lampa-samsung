// Read-only visual audit. Run: node tests/design-audit.mjs
// Optional: DESIGN_ONLY=search (comma-separated screen names); DESIGN_OUT=output-directory.
// Requires the same installed Playwright/Chromium as browser-smoke.mjs.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src');
const OUT = path.resolve(process.env.DESIGN_OUT || 'C:/tztmp/design-audit-out');
const TV_UA = 'Mozilla/5.0 (SMART-TV; Linux; Tizen 6.5) AppleWebKit/537.36 (KHTML, like Gecko) 85.0.4183.93/6.5 TV Safari/537.36';
const PHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
const TYPES = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff': 'font/woff', '.woff2': 'font/woff2', '.lampa': 'application/json' };
const report = { runAt: new Date().toISOString(), items: [] };
const deadline = Date.now() + 24 * 60 * 1000;
fs.mkdirSync(OUT, { recursive: true });
const server = http.createServer((req, res) => {
    try {
        const p = path.resolve(ROOT, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname));
        const rel = path.relative(ROOT, p);
        if (rel.startsWith('..') || path.isAbsolute(rel) || !fs.existsSync(p) || !fs.statSync(p).isFile()) {
            res.writeHead(404); res.end(); return;
        }
        res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' });
        const stream = fs.createReadStream(p);
        stream.on('error', () => res.destroy()); stream.pipe(res);
    } catch { res.writeHead(400); res.end(); }
});

function save() {
    fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
    const lines = ['Lists capped at 30; counts are retained entries, not total violations.',
        'Image/gradient contrast uses screenshot median luminance; overlaps are heuristic and need visual review.'];
    for (const i of report.items) lines.push(`${i.mode} ${i.w}x${i.h} ${i.screen}: opened=${i.opened} fonts=${i.fonts.small.length} contrast=${i.contrast.length} focus=${i.focus?.issues?.length || 0} safe=${i.safeZone.length} clipping=${i.clipping.length} overlap=${i.overlap.length} taps=${i.tapTargets.length} overflowX=${i.overflowX} anims=${i.anims.length} errors=${i.errors.length}`);
    fs.writeFileSync(path.join(OUT, 'summary.txt'), lines.join('\n') + '\n');
}

async function newPage(browser, mode, w, h) {
    const context = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1,
        locale: 'ru-RU', ...(mode === 'tv' ? { userAgent: TV_UA } : {}),
        ...(mode === 'phone' ? { userAgent: PHONE_UA, isMobile: true, hasTouch: true } : {}) });
    const page = await context.newPage();
    page.setDefaultTimeout(12000); page.setDefaultNavigationTimeout(45000);
    await page.addInitScript(() => {
        localStorage.setItem('bs_gh_update', 'false');
        // Same first-launch acknowledgement as browser-smoke; keep the real Stream UI.
        localStorage.setItem('bs_look_asked', '1');
        localStorage.setItem('bs_beta', 'true');
        localStorage.setItem('bs_home_style', 'stream');
        localStorage.removeItem('bs_upd');
    });
    return page;
}

// Everything below runs in the page, without injecting styles or changing the UI.
async function measure({ mode, png }) {
    const cap = a => a.slice(0, 30), round = n => Math.round(n * 100) / 100;
    const selector = e => {
        if (e.id) return '#' + CSS.escape(e.id);
        const parts = [];
        for (let p = e; p && p.nodeType === 1 && parts.length < 5; p = p.parentElement) {
            let s = p.localName;
            const cls = [...p.classList].filter(c => c !== 'focus').slice(0, 2);
            s += cls.map(c => '.' + CSS.escape(c)).join('');
            if (p.parentElement) s += `:nth-child(${[...p.parentElement.children].indexOf(p) + 1})`;
            parts.unshift(s);
        }
        return parts.join(' > ');
    };
    const rect = r => ({ x: round(r.left), y: round(r.top), w: round(r.width), h: round(r.height) });
    const visible = e => {
        const r = e.getBoundingClientRect();
        if (!(r.width && r.height && r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight)) return false;
        for (let p = e; p; p = p.parentElement) {
            const s = getComputedStyle(p);
            if (s.display === 'none' || s.visibility !== 'visible' || +s.opacity === 0) return false;
            if (p !== e && /hidden|clip|auto|scroll/.test(s.overflowX + s.overflowY)) {
                const b = p.getBoundingClientRect();
                if (/hidden|clip|auto|scroll/.test(s.overflowX) && (r.right <= b.left || r.left >= b.right)) return false;
                if (/hidden|clip|auto|scroll/.test(s.overflowY) && (r.bottom <= b.top || r.top >= b.bottom)) return false;
            }
        }
        return true;
    };
    const rgba = c => {
        const a = c.match(/[\d.]+/g)?.map(Number);
        return a && a.length >= 3 ? [a[0], a[1], a[2], a[3] ?? 1] : [0, 0, 0, 0];
    };
    const lum = c => c.slice(0, 3).map(v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [.2126, .7152, .0722][i], 0);
    const ratio = (a, b) => (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
    const blend = (a, b) => [0, 1, 2].map(i => a[i] * a[3] + b[i] * (1 - a[3])).concat(1);
    const bitmap = await createImageBitmap(await (await fetch('data:image/png;base64,' + png)).blob());
    const canvas = document.createElement('canvas'); canvas.width = bitmap.width; canvas.height = bitmap.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true }); ctx.drawImage(bitmap, 0, 0); bitmap.close();
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    const sample = r => {
        const vals = [], sx = canvas.width / innerWidth, sy = canvas.height / innerHeight;
        for (let y = Math.max(0, r.top); y < Math.min(innerHeight, r.bottom); y += Math.max(1, r.height / 15))
            for (let x = Math.max(0, r.left); x < Math.min(innerWidth, r.right); x += Math.max(1, r.width / 20)) {
                const i = (Math.min(canvas.height - 1, Math.floor(y * sy)) * canvas.width + Math.min(canvas.width - 1, Math.floor(x * sx))) * 4;
                vals.push(lum([pixels[i], pixels[i + 1], pixels[i + 2]]));
            }
        vals.sort((a, b) => a - b); return vals.length ? vals[Math.floor(vals.length / 2)] : null;
    };
    const background = (e, r) => {
        let color = [0, 0, 0, 0], image = false;
        for (let p = e; p; p = p.parentElement) {
            const s = getComputedStyle(p), bg = rgba(s.backgroundColor);
            image ||= s.backgroundImage !== 'none' || p.tagName === 'IMG' || p.tagName === 'VIDEO';
            // A positioned image sibling is common in the Stream billboard.
            image ||= [...p.children].some(c => /IMG|VIDEO/.test(c.tagName) && visible(c) && (() => {
                const b = c.getBoundingClientRect(); return b.left <= r.left && b.right >= r.right && b.top <= r.top && b.bottom >= r.bottom;
            })());
            const alpha = color[3] + bg[3] * (1 - color[3]);
            if (alpha) color = [0, 1, 2].map(i => (color[i] * color[3] + bg[i] * bg[3] * (1 - color[3])) / alpha).concat(alpha);
            if (color[3] >= .999) break;
        }
        const solid = blend(color, [255, 255, 255, 1]);
        return { luminance: image ? sample(r) : lum(solid), solid: image ? null : solid, method: image ? 'screenshot-median (approximate, includes glyphs)' : 'composited-background-color' };
    };
    const rowOf = e => e.closest('.items-line__body, .scroll--horizontal, .bs-tabs__row');
    const firstInRow = e => {
        const row = rowOf(e); if (!row) return true;
        const first = [...row.querySelectorAll('.selector, .card')].find(visible);
        return !first || first === e || first.contains(e) || e.contains(first);
    };
    const info = (e, text, r = e.getBoundingClientRect()) => ({ text: text.trim().slice(0, 40), selector: selector(e), box: rect(r) });
    const textNodes = [], walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
        const n = walker.currentNode, e = n.parentElement;
        if (!n.textContent.trim() || !e || e.closest('script,style,noscript') || !visible(e)) continue;
        const range = document.createRange(); range.selectNodeContents(n);
        for (const r of range.getClientRects()) {
            if (!r.width || !r.height || r.right <= 0 || r.bottom <= 0 || r.left >= innerWidth || r.top >= innerHeight) continue;
            textNodes.push({ e, r, text: n.textContent, cs: getComputedStyle(e) }); break;
        }
    }
    const sizes = textNodes.map(n => parseFloat(n.cs.fontSize)).sort((a, b) => a - b);
    const threshold = mode === 'tv' ? (innerWidth >= 1920 ? 28 : 19) : 14;
    const small = [], contrast = [], clipping = [], overlap = [], safeZone = [], tapTargets = [];
    const seen = new Set();
    for (const { e, r, text, cs } of textNodes) {
        const item = info(e, text, r), px = parseFloat(cs.fontSize);
        if (px < threshold) small.push({ ...item, px, threshold, ...(mode !== 'tv' ? { below12: px < 12 } : {}) });
        const bg = background(e, r), fg = rgba(cs.color);
        const effectiveLum = fg[3] < 1 ? null : lum(fg);
        // Alpha text can be composed exactly on a solid background; luminance interpolation is approximate over images.
        const fgLum = effectiveLum ?? (bg.solid ? lum(blend(fg, bg.solid)) : lum(fg) * fg[3] + bg.luminance * (1 - fg[3]));
        const required = px >= 24 || (px >= 18.66 && parseInt(cs.fontWeight, 10) >= 700) ? 3 : 4.5;
        const cr = ratio(fgLum, bg.luminance);
        if (cr < required) contrast.push({ ...item, px, color: cs.color, backgroundLuminance: bg.luminance, ratio: round(cr), required, method: bg.method });
        const hit = document.elementFromPoint(Math.max(0, Math.min(innerWidth - 1, r.left + r.width / 2)), Math.max(0, Math.min(innerHeight - 1, r.top + r.height / 2)));
        if (hit && hit !== e && !e.contains(hit) && !hit.contains(e)) overlap.push({ ...item, covering: selector(hit) });
        if (!seen.has(e)) {
            seen.add(e);
            if (e.clientWidth > 0 && e.scrollWidth > e.clientWidth + 1 && cs.textOverflow !== 'ellipsis') clipping.push({ ...item, kind: 'text-overflow', scrollWidth: e.scrollWidth, clientWidth: e.clientWidth });
        }
    }
    const elements = [...new Set([...textNodes.map(n => n.e), ...document.querySelectorAll('.selector,button,a,input,[role="button"]')])].filter(visible);
    for (const e of elements) {
        const r = e.getBoundingClientRect(), item = info(e, e.textContent || e.getAttribute('aria-label') || '');
        if (mode === 'tv' && firstInRow(e) && (r.left < innerWidth * .05 || r.right > innerWidth * .95 || r.top < innerHeight * .05 || r.bottom > innerHeight * .95)) safeZone.push(item);
        if (!rowOf(e) && (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1)) clipping.push({ ...item, kind: 'outside-viewport' });
        if (mode === 'phone' && e.matches('.selector,button,a,[role="button"]') && (r.width < 44 || r.height < 44)) tapTargets.push(item);
    }
    let focus = { applicable: mode !== 'phone', none: true, issues: mode === 'phone' ? [] : ['no focused element'] };
    if (mode !== 'phone') {
        const f = [...document.querySelectorAll('.focus')].filter(visible).at(-1) || (visible(document.activeElement) && document.activeElement !== document.body ? document.activeElement : null);
        if (f) {
            const rings = [];
            for (const e of [f, ...f.querySelectorAll('.card__view')]) for (const pseudo of [null, '::before', '::after']) {
                const s = getComputedStyle(e, pseudo);
                if (+s.opacity === 0 || s.visibility === 'hidden' || (pseudo && ['none', 'normal'].includes(s.content))) continue;
                const add = (width, color, extent = width) => { if (width > 0 && rgba(color)[3] > 0) rings.push({ width, color, extent, e }); };
                if (s.outlineStyle !== 'none') add(parseFloat(s.outlineWidth), s.outlineColor, parseFloat(s.outlineWidth) + (parseFloat(s.outlineOffset) || 0));
                for (const side of ['Top', 'Right', 'Bottom', 'Left']) if (!['none', 'hidden'].includes(s['border' + side + 'Style'])) add(parseFloat(s['border' + side + 'Width']), s['border' + side + 'Color'], pseudo ? Math.max(0, -(parseFloat(s.left) || 0), -(parseFloat(s.top) || 0)) : 0);
                for (const shadow of s.boxShadow.match(/(?:rgba?\([^)]+\)|#[\da-f]+)[^,]*/gi) || []) {
                    if (/inset/.test(shadow)) continue;
                    const color = shadow.match(/rgba?\([^)]+\)|#[\da-f]+/i)?.[0];
                    const nums = shadow.replace(color, '').match(/-?[\d.]+px/g)?.map(parseFloat) || [];
                    add(Math.max(0, nums[3] || 0), color, Math.max(0, nums[3] || 0) + Math.max(Math.abs(nums[0] || 0), Math.abs(nums[1] || 0)));
                }
            }
            rings.sort((a, b) => b.width - a.width);
            const best = rings[0], e = best?.e || f, r = e.getBoundingClientRect(), extent = best?.extent || 0;
            const box = { left: r.left - extent, top: r.top - extent, right: r.right + extent, bottom: r.bottom + extent };
            const bg = background(e.parentElement || e, r), color = best ? rgba(best.color) : [0, 0, 0, 0];
            const cr = best ? ratio(lum(color) * color[3] + bg.luminance * (1 - color[3]), bg.luminance) : 0;
            const issues = [];
            if (!best || best.width < 4) issues.push('ring width < 4px');
            if (cr < 3) issues.push('ring contrast < 3:1');
            if (box.left < 0 || box.top < 0 || box.right > innerWidth || box.bottom > innerHeight) issues.push('ring outside viewport');
            for (let p = e.parentElement; p; p = p.parentElement) {
                const s = getComputedStyle(p), b = p.getBoundingClientRect();
                if ((/hidden|clip|auto|scroll/.test(s.overflowX) && (box.left < b.left || box.right > b.right)) || (/hidden|clip|auto|scroll/.test(s.overflowY) && (box.top < b.top || box.bottom > b.bottom))) issues.push('ring clipped by ' + selector(p));
            }
            focus = { ...info(f, f.textContent), applicable: true, none: false, ringWidth: best?.width || 0, ringColor: best?.color || null, ratio: round(cr), backgroundMethod: bg.method, ringBox: box, issues: cap(issues) };
        }
    }
    return { fonts: { min: sizes[0] ?? null, median: sizes.length ? (sizes[Math.floor((sizes.length - 1) / 2)] + sizes[Math.floor(sizes.length / 2)]) / 2 : null, threshold, small: cap(small) },
        contrast: cap(contrast), focus, safeZone: cap(safeZone), clipping: cap(clipping), overlap: cap(overlap), tapTargets: cap(tapTargets), overflowX: document.scrollingElement.scrollWidth > innerWidth };
}

async function focusMove(page, mode) {
    // Poll every animation frame across the move, including short-lived transitions.
    await page.evaluate(() => {
        window.__designAnims = [];
        window.__designAnimEnd = performance.now() + 650;
        const tick = () => {
            for (const a of document.getAnimations()) {
                if (a.playState !== 'running' || !a.effect) continue;
                const properties = [...new Set(a.effect.getKeyframes().flatMap(k => Object.keys(k)))].filter(k => !['offset', 'computedOffset', 'easing', 'composite', 'transform', 'opacity'].includes(k));
                if (properties.length) {
                    const target = a.effect.target;
                    const entry = { target: target?.id ? '#' + target.id : String(target?.className || target?.tagName || ''), properties: properties.slice(0, 30), type: a.constructor.name };
                    if (!window.__designAnims.some(x => JSON.stringify(x) === JSON.stringify(entry)) && window.__designAnims.length < 30) window.__designAnims.push(entry);
                }
            }
            if (performance.now() < window.__designAnimEnd) requestAnimationFrame(tick);
        }; requestAnimationFrame(tick);
    });
    if (mode === 'tv') await page.keyboard.press('ArrowRight');
    else if (mode === 'pc') await page.keyboard.press('Tab');
    // Phone has no keyboard focus move: observe running animations without a synthetic mouse.
    await page.waitForTimeout(700);
    return page.evaluate(() => window.__designAnims || []);
}

async function activate(page, mode, selector) {
    const target = page.locator(selector + ':visible').first();
    await target.waitFor({ state: 'visible', timeout: 12000 });
    if (mode === 'tv') {
        await target.evaluate(e => { Lampa.Controller.toggle('content'); Lampa.Controller.collectionSet(e.parentElement); Lampa.Controller.collectionFocus(e, e.parentElement); });
        await page.keyboard.press('Enter');
    } else if (mode === 'phone') await target.tap();
    else await target.click();
}

const screens = ['home', 'rows-1', 'rows-2', 'rows-3', 'movies', 'series', 'services', 'top10-all', 'movie', 'search', 'turkish', 'karaoke', 'new-year', 'mine', 'settings'];
const only = (process.env.DESIGN_ONLY || '').split(',').map(s => s.trim()).filter(Boolean);
for (const screen of only) if (!screens.includes(screen)) throw new Error('Unknown DESIGN_ONLY screen: ' + screen);
const selectedScreens = only.length ? screens.filter(s => only.includes(s)) : screens;
async function openScreen(page, mode, screen, base) {
    // Reset through the real app to isolate failed navigation and open modal screens.
    if (!screen.startsWith('rows-') || only.length) {
        await page.goto(base + 'index.html', { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => window.Lampa?.Activity && document.querySelector('.activity--active .bs-sh__panel') && document.querySelector('.activity--active .card'), null, { timeout: 60000 });
        await page.waitForTimeout(1200);
    }
    const push = o => page.evaluate(o => Lampa.Activity.push({ url: '', page: 1, ...o }), o);
    let expected = '.activity--active .bs-sh__panel';
    if (screen.startsWith('rows-')) {
        if (mode === 'tv') {
            const moves = only.length ? Number(screen.at(-1)) : 1;
            for (let n = 0; n < moves; n++) {
                await page.keyboard.press('ArrowDown');
                await page.waitForTimeout(300);
            }
        }
        else {
            const row = page.locator('.activity--active .items-line').nth(Number(screen.at(-1)) - 1);
            await row.scrollIntoViewIfNeeded();
            const card = row.locator('.selector').first();
            if (mode === 'pc') await card.hover();
        }
        expected = '.activity--active .items-line .card';
    } else if (screen === 'movies' || screen === 'series') {
        await push({ component: 'category', source: 'tmdb', url: screen === 'movies' ? 'movie' : 'tv', title: screen === 'movies' ? 'Фильмы' : 'Сериалы' });
        expected = '.activity--active .card';
    } else if (screen === 'services') {
        await activate(page, mode, '.activity--active .bs-tab[data-tab="tab:mine"]'); expected = '.bs-svp';
    } else if (screen === 'top10-all') {
        await activate(page, mode, '.activity--active .bs-top-all'); expected = '.activity--active .card';
    } else if (screen === 'movie') {
        await push({ component: 'full', id: 550, method: 'movie', source: 'tmdb', card: { id: 550, title: 'Бойцовский клуб', source: 'tmdb' } }); expected = '.activity--active .bs-sf';
    } else if (screen === 'search') {
        await page.evaluate(() => BSStream.openSearch());
        await page.locator('.activity--active .bs-ss').waitFor({ state: 'visible', timeout: 18000 });
        // The native layout hides the on-screen keys, including the first .selector.
        const input = page.locator('.activity--active .bs-ss input.bs-ss__qt');
        if (await input.isVisible()) await input.fill('матрица');
        else {
            // Same remote-control typing path as browser-smoke's search tabs check.
            for (const ch of 'матрица') {
                await page.evaluate(ch => {
                    const root = document.querySelector('.activity--active .bs-ss');
                    const key = [...root.querySelectorAll('.bs-ss__keys .bs-ss__key')].find(e => e.textContent.trim() === ch);
                    if (!key) throw new Error('Search key missing: ' + ch);
                    Lampa.Controller.collectionFocus(key, root);
                }, ch);
                await page.keyboard.press('Enter');
                await page.waitForTimeout(80);
            }
        }
        expected = '.activity--active .bs-ss__tile:visible';
    } else if (screen === 'turkish') {
        await push({ component: 'bs_turk', title: 'Турецкие сериалы' }); expected = '.activity--active .card, .activity--active .bs-tk';
    } else if (screen === 'karaoke' || screen === 'new-year') {
        await activate(page, mode, `.activity--active .bs-tab[data-tab="tab:${screen === 'karaoke' ? 'sec_karaoke' : 'ny'}"]`);
        expected = screen === 'karaoke' ? '.activity--active .bs-kar' : '.activity--active .bs-tab--on[data-tab="tab:ny"]';
    } else if (screen === 'mine') {
        await push({ component: 'main', source: 'bs_stream_mine', title: 'Моё', bs_all: true }); expected = '.activity--active .bs-mine, .activity--active .empty, .activity--active .empty__title';
    } else if (screen === 'settings') {
        await page.evaluate(() => Lampa.Settings.create('bs_apps', { onBack: () => Lampa.Controller.toggle('content') })); expected = '.settings__body .selector';
    }
    await page.locator(expected).first().waitFor({ state: 'visible', timeout: 18000 });
    await page.waitForTimeout(1500);
    // Verify navigation identity instead of accepting cards left from a previous activity.
    const identity = await page.evaluate(() => { const a = Lampa.Activity.active() || {}; return { component: a.component, source: a.source, query: a.bs_q }; });
    const components = { movies: 'category', series: 'category', 'top10-all': 'category_full', movie: 'full', search: 'bs_stream_search', turkish: 'bs_turk', karaoke: 'bs_karaoke', mine: 'main' };
    if (components[screen] && identity.component !== components[screen]) throw new Error('Unexpected activity: ' + JSON.stringify(identity));
    if (screen === 'search') await page.locator('.activity--active .bs-ss__tile').first().waitFor({ state: 'visible', timeout: 18000 });
}

let browser;
try {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const base = `http://127.0.0.1:${server.address().port}/`;
    browser = await chromium.launch();
    // All modes always run; BS_UA is intentionally not a global override.
    // DESIGN_MODES=tv:1920x1080,phone:320x568 replaces the default list (extra viewport sizes).
    const modes = (process.env.DESIGN_MODES || '').split(',').map(s => s.trim()).filter(Boolean).map(s => {
        const m = /^(tv|pc|phone):(\d+)x(\d+)$/.exec(s); if (!m) throw new Error('Bad DESIGN_MODES entry: ' + s);
        return [m[1], +m[2], +m[3]];
    });
    for (const [mode, w, h] of modes.length ? modes : [['tv', 1920, 1080], ['tv', 1280, 720], ['pc', 1920, 1080], ['pc', 1280, 720], ['phone', 390, 844]]) {
        let page, errors = [];
        try {
            page = await newPage(browser, mode, w, h);
            page.on('pageerror', e => { if (errors.length < 30) errors.push(String(e.stack || e).slice(0, 600)); });
            page.on('console', m => { if (m.type() === 'error' && errors.length < 30) errors.push(m.text().slice(0, 600)); });
            for (const screen of selectedScreens) {
                errors = [];
                const item = { mode, w, h, screen, opened: false, screenshot: null, fonts: { min: null, median: null, small: [] }, contrast: [], focus: null, safeZone: [], clipping: [], overlap: [], tapTargets: [], overflowX: null, anims: [], errors: [] };
                if (Date.now() >= deadline) {
                    item.errors.push('Run time budget exhausted; screen not attempted');
                    report.items.push(item); save(); continue;
                }
                console.log(`[audit] ${mode} ${w}x${h} ${screen}`);
                try { await openScreen(page, mode, screen, base); item.opened = true; }
                catch (e) { errors.push('open: ' + e.message); }
                try { if (item.opened) item.anims = await focusMove(page, mode); }
                catch (e) { errors.push('focus move: ' + e.message); }
                try {
                    const filename = `${mode}-${w}-${screen}.png`;
                    const png = await page.screenshot({ path: path.join(OUT, filename), fullPage: false, timeout: 12000 });
                    item.screenshot = filename;
                    Object.assign(item, await page.evaluate(measure, { mode, png: png.toString('base64') }));
                } catch (e) { errors.push('measure/screenshot: ' + e.message); }
                item.errors = errors.slice(0, 30); report.items.push(item); save();
            }
        } catch (e) {
            for (const screen of selectedScreens) if (!report.items.some(i => i.mode === mode && i.w === w && i.screen === screen)) report.items.push({ mode, w, h, screen, opened: false, screenshot: null, fonts: { min: null, median: null, small: [] }, contrast: [], focus: null, safeZone: [], clipping: [], overlap: [], tapTargets: [], overflowX: null, anims: [], errors: [String(e.stack || e)] });
            save();
        } finally { if (page) await page.context().close().catch(() => {}); }
    }
} catch (e) { process.exitCode = 1; report.errors = [String(e.stack || e)]; }
finally {
    save(); if (browser) await browser.close();
    await new Promise(resolve => server.close(resolve));
}
console.log(`Audit saved: ${path.join(OUT, 'report.json')}`);
