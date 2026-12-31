// «Викторина» видна только там, где телефоны правда могут войти в игру (владелец 2026-12-31: «не хочу, чтобы кто не
// установил через твой инсталлер, а ты обновил, а там есть викторина, но они не могут подключиться»).
// Игроки входят через службу ТВ (service/service.js v7+ со страницей service/quiz.html), а она приходит только с пакетом
// .wgt: обновление модулей с GitHub (update.js) меняет JS, но не службу. Классы:
//   (a) пакет старее 2.4.99, модули пришли по воздуху (служба v6, игры нет)  — не видна;
//   (b) публичный пакет 2.4.99 (служба v7 и её страница; совместимость — tests/browser-smoke.mjs --quiz-only на v7) — видна;
//   (c) пакеты владельца из test/tv-v8 (2.4.99 сегодня, дальше 2.4.100; служба v8) — видна всегда, с первого запуска после
//       обновления модулей, без позднего появления;
//   (d) публичный пакет 2.4.100 (служба v8) — видна;
//   (b)–(d) и тогда, когда TV Installer поставил наш пакет под другим id (отказ ТВ [118, -22]: id приложения <новый>.Lampa,
//       служба <новый>.LampaService — ревью 2, R1-1);
//   (e) Android-плагин (в том числе в чужой Lampa на ТВ), MSX, браузер и сайт (нет tizen.application; сайт — и внутри
//       чужого приложения Tizen: BS_SITE_VERSION), любое чужое приложение Tizen (id приложения не <packageId>.Lampa) — не видна.
// Разовый сбой вызова Tizen не прячет её до перезапуска (ревью 1, B5). Не видна: нет вида «Викторина» в капсуле «Нового года», нет вкладки раздела sec_quiz (и когда он сохранён в «Моих
// сервисах»), ядро не открывает её первым экраном запуска («последнее место», ссылка ?component=bs_quiz) — уводим на
// главную, без запросов викторины. Выключатель — localStorage bs_quiz_gate = 'show' | 'hide'.
// node tests/quiz-gate.cjs — выход 0, если всё прошло; иначе 1. Из tests/run.cjs (как quiz-mand.cjs): require('./quiz-gate.cjs')(t).
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path');
const SRC = path.join(__dirname, '..', 'src');

/* ---- маленький DOM и jQuery (как в tests/run.cjs): классы, потомки, атрибуты, события; селекторы — «.a.b», «tag»,
 * «[attr="v"]», «[attr^="v"]» через пробел ---- */
function El(tag) { this.tagName = String(tag || 'div').toUpperCase(); this.className = ''; this.children = []; this.style = {}; this.attrs = {}; this.parentNode = null; this._t = ''; this.h = {}; }
Object.defineProperty(El.prototype, 'firstChild', { get() { return this.children[0] || null; } });
Object.defineProperty(El.prototype, 'lastChild', { get() { return this.children[this.children.length - 1] || null; } });
Object.defineProperty(El.prototype, 'nextSibling', { get() { const p = this.parentNode; return p ? p.children[p.children.indexOf(this) + 1] || null : null; } });
Object.defineProperty(El.prototype, 'textContent', { get() { return this._t + this.children.map(c => c.textContent).join(''); }, set(v) { this.children = []; this._t = String(v); } });
Object.defineProperty(El.prototype, 'innerHTML', { get() { return this._html || ''; }, set(v) { this.children = []; this._t = ''; this._html = String(v); } });
El.prototype.appendChild = function (c) { if (c.parentNode) c.parentNode.removeChild(c); c.parentNode = this; this.children.push(c); return c; };
El.prototype.insertBefore = function (c, ref) { if (c.parentNode) c.parentNode.removeChild(c); c.parentNode = this; const i = ref ? this.children.indexOf(ref) : -1; if (i < 0) this.children.push(c); else this.children.splice(i, 0, c); return c; };
El.prototype.removeChild = function (c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); c.parentNode = null; return c; };
El.prototype.setAttribute = function (k, v) { this.attrs[k] = String(v); };
El.prototype.getAttribute = function (k) { return k in this.attrs ? this.attrs[k] : null; };
Object.defineProperty(El.prototype, 'childNodes', { get() { return this.children; } });
El.prototype.cloneNode = function (deep) { const c = new El(this.tagName); c.className = this.className; c.attrs = Object.assign({}, this.attrs); c._t = this._t; c._html = this._html;
    if (deep) this.children.forEach(x => { if (x instanceof El) c.appendChild(x.cloneNode(true)); }); return c; };
El.prototype.all = function () { const out = []; const walk = e => e.children.forEach(c => { if (c instanceof El) { out.push(c); walk(c); } }); walk(this); return out; };
El.prototype.contains = function (x) { for (let p = x; p; p = p.parentNode) if (p === this) return true; return false; };
// раскладка телефона и компьютера (tests/loto.cjs: opt.w/opt.mm) меряет узлы и вешает обработчики — в песочнице размеров нет
El.prototype.getBoundingClientRect = function () { return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }; };
El.prototype.addEventListener = function () {}; El.prototype.removeEventListener = function () {};
const cls = e => (e.className || '').split(/\s+/).filter(Boolean);
const one = (e, part) => {
    const nt = part.match(/^(.*):not\(\.([\w-]+)\)$/);
    if (nt) return one(e, nt[1]) && cls(e).indexOf(nt[2]) < 0;
    const m = part.match(/^([a-z]+)?((?:\.[\w-]+)*)((?:\[[\w-]+\^?="[^"]*"\])*)$/i);
    if (!m) return false;
    if (m[1] && e.tagName !== m[1].toUpperCase()) return false;
    if (m[2] && m[2].split('.').filter(Boolean).some(c => cls(e).indexOf(c) < 0)) return false;
    const at = [...m[3].matchAll(/\[([\w-]+)(\^?)="([^"]*)"\]/g)];
    return at.every(a => { const v = e.getAttribute(a[1]); return v !== null && (a[2] ? v.indexOf(a[3]) === 0 : v === a[3]); });
};
const matches = (e, sel) => sel.split(',').some(s => {
    const parts = s.trim().split(/\s+/);
    if (!one(e, parts[parts.length - 1])) return false;
    let p = e.parentNode, i = parts.length - 2;
    while (i >= 0 && p) { if (p instanceof El && one(p, parts[i])) i--; p = p.parentNode; }
    return i < 0;
});
El.prototype.querySelectorAll = function (sel) { return this.all().filter(e => matches(e, sel)); };
El.prototype.querySelector = function (sel) { return this.querySelectorAll(sel)[0] || null; };
const mkJq = (document) => {
    const wrap = (els) => {
        els = els.filter(Boolean);
        const w = { length: els.length, els };
        els.forEach((e, i) => { w[i] = e; });
        w.addClass = c => { els.forEach(e => { const l = cls(e); c.split(/\s+/).forEach(x => { if (x && l.indexOf(x) < 0) l.push(x); }); e.className = l.join(' '); }); return w; };
        w.removeClass = c => { els.forEach(e => { const rm = c.split(/\s+/); e.className = cls(e).filter(x => rm.indexOf(x) < 0).join(' '); }); return w; };
        w.hasClass = c => els.some(e => cls(e).indexOf(c) >= 0);
        w.toggleClass = (c, on) => (on === undefined ? (w.hasClass(c) ? w.removeClass(c) : w.addClass(c)) : on ? w.addClass(c) : w.removeClass(c));
        w.on = (n, f) => { els.forEach(e => { n.split(/\s+/).forEach(k => { (e.h[k] = e.h[k] || []).push(f); }); }); return w; };
        w.trigger = n => { els.forEach(e => (e.h[n] || []).forEach(f => f.call(e))); return w; };
        w.find = s => wrap([].concat(...els.map(e => e.querySelectorAll(s))));
        w.children = s => wrap([].concat(...els.map(e => e.children.filter(c => !s || matches(c, s)))));
        w.first = () => wrap(els.slice(0, 1)); w.eq = i => wrap(els.slice(i, i + 1));
        w.remove = () => { els.forEach(e => e.parentNode && e.parentNode.removeChild(e)); return w; };
        w.attr = (k, v) => { if (v === undefined) return els[0] ? els[0].getAttribute(k) : undefined; els.forEach(e => e.setAttribute(k, v)); return w; };
        w.text = v => { if (v === undefined) return els.map(e => e.textContent).join(''); els.forEach(e => { e.textContent = String(v); }); return w; };
        w.each = f => { els.forEach((e, i) => f.call(e, i, e)); return w; };
        w.not = () => w; w.filter = f => wrap(els.filter((e, i) => (typeof f === 'function' ? f.call(e, i, e) : true)));
        return w;
    };
    const $ = s => (typeof s === 'string' ? (s === 'body' ? wrap([document.body]) : wrap(document.documentElement.querySelectorAll(s))) :
        Array.isArray(s) ? wrap(s) : s && s.els ? s : wrap(s ? [s] : []));
    $.trim = s => String(s).trim(); $.contains = (a, b) => { for (let p = b && b.parentNode; p; p = p.parentNode) if (p === a) return true; return false; };
    return $;
};

/* ---- один запуск Lampa в «Стриме»: bsdevice.js + bsstream.js + bsstyle.js в своей песочнице (каждый вызов — новый запуск).
 * opt.tizen: версия нашего пакета ('2.4.99'; packageId 0SG81L944p и id 0SG81L944p.Lampa, как в config.xml), 'throw'
 *            (getCurrentApplication бросает всегда), 'throw-once' (бросает только первый вызов, потом — наш пакет 2.4.99),
 *            'getter' (сам tizen бросает при чтении), объект appInfo ({ version: '3.0.0', packageId: 'XYZ', id: 'XYZ.Other' });
 *            нет — браузер / MSX / Android без tizen.
 * opt.android — Android-плагин (BS_ANDROID); opt.site — страница сайта sunic.stream/lampa (BS_SITE_VERSION, её ставит
 * .github/msx/site/lampa/index.php); opt.ua — userAgent; opt.store — localStorage; opt.stack — история экранов ядра;
 * opt.w, opt.h, opt.touch, opt.mm — окно, сенсор и matchMedia (телефон, планшет, компьютер — tests/loto.cjs). ---- */
function mk(opt) {
    opt = opt || {};
    const store = Object.assign({ bs_home_style: 'stream', bs_stream_topnav: 'false', bs_look_asked: '1', bs_svc_mig1: '1', bs_svc_mig2: '1' }, opt.store || {});
    const calls = { comp: {}, replace: [], push: [], back: 0, xhr: [], reqs: [], tizen: 0, noty: [] };
    const timers = [], gone = new Set();
    let tid = 0;
    const ls = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
    const root = new El('html'), body = new El('body'), head = new El('head');
    root.appendChild(head); root.appendChild(body);
    body.className = 'platform--browser';
    const menu = new El('div'); menu.className = 'menu'; body.appendChild(menu);
    const list = new El('ul'); list.className = 'menu__list'; menu.appendChild(list);
    ['main', 'movie', 'tv', 'favorite', 'settings'].forEach(a => { const li = new El('li'); li.className = 'menu__item selector'; li.setAttribute('data-action', a); list.appendChild(li); });
    const hd = new El('div'); hd.className = 'head'; body.appendChild(hd);
    const document = { hidden: false, body, head, documentElement: root,
        getElementById: id => root.all().find(e => e.id === id) || null, getElementsByTagName: () => [head],
        createElement: tg => new El(tg), createTextNode: x => { const e = new El('#text'); e._t = String(x); return e; },
        querySelector: sel => root.querySelector(sel), querySelectorAll: sel => root.querySelectorAll(sel),
        addEventListener() {}, removeEventListener() {} };
    const $ = mkJq(document);
    const stack = (opt.stack || []).slice();
    function Reguest() { this.timeout = () => {}; this.clear = () => {}; this.silent = (u, ok, err) => { calls.reqs.push(String(u)); if (err) err(); }; this.native = this.silent; }
    function XMLHttpRequest() { this.open = (m, u) => calls.xhr.push(String(u)); this.send = () => {}; this.setRequestHeader = () => {}; this.abort = () => {}; this.addEventListener = () => {}; }
    const Lampa = {
        Listener: { follow() {}, remove() {}, send() {} },
        Controller: { add() {}, toggle() {}, collectionSet() {}, collectionFocus() {}, collectionAppend() {}, clear() {},
            listener: { follow() {}, remove() {} }, enabled: () => ({ name: 'content' }) },
        Activity: { active: () => stack[stack.length - 1] || { component: 'main' }, all: () => stack, push: o => calls.push.push(o),
            replace: (o, clear) => calls.replace.push({ o, clear }), backward: () => calls.back++ },
        ContentRows: { add() {}, remove() {} },
        Maker: { map: () => ({}), make: () => ({ use() {} }) },
        Component: { add: (n, f) => { calls.comp[n] = f; }, get: n => calls.comp[n] },
        Menu: { addButton: () => $(new El('li')) },
        SettingsApi: { addParam() {} },
        Storage: { listener: { follow() {}, remove() {} }, field: () => null, get: (k, d) => d },
        Platform: { screen: () => true, is: () => false },
        Layer: { update() {} },
        TMDB: { api: p => 'https://tmdb/' + p, key: () => 'K' }, Reguest,
        Favorite: { get: () => [], toggle() {}, check: () => ({}) },
        Api: { img: (p, sz) => 'https://img/' + sz + p, sources: {} },
        Noty: { show: x => calls.noty.push(String(x)) }, Select: { show() {} }
    };
    const ctx = { console: process.env.DBG ? console : { log() {} }, Date, Math, JSON, String, Object, Array, Number, RegExp, Error, parseInt, parseFloat, isNaN,
        Image: function () { this.src = ''; }, XMLHttpRequest,
        // clearTimeout — настоящий: отменённый таймер flush не запускает (tests/loto.cjs: итоги не идут за чужим экраном)
        setTimeout: (f) => { const id = ++tid, w = () => f(); w.id = id; timers.push(w); return id; }, clearTimeout: id => { if (id) gone.add(id); }, setInterval: () => 0, clearInterval() {},
        addEventListener() {}, removeEventListener() {},
        navigator: { userAgent: opt.ua || 'test' }, localStorage: ls, document, $, Navigator: { canmove: () => false, move() {} }, Lampa };
    ctx.window = ctx; ctx.appready = true; ctx.innerWidth = 1920; ctx.innerHeight = 1080;
    // устройство (tests/loto.cjs): opt.w/opt.h — окно; opt.touch — сенсор ('ontouchstart', maxTouchPoints); opt.mm(запрос) —
    // matchMedia (нет — как раньше: matchMedia в песочнице нет)
    if (opt.w) { ctx.innerWidth = opt.w; ctx.innerHeight = opt.h || Math.round(opt.w * 9 / 16); }
    if (opt.touch) { ctx.ontouchstart = null; ctx.navigator.maxTouchPoints = 5; }
    if (opt.mm) ctx.matchMedia = q => ({ matches: !!opt.mm(String(q)), media: String(q), addListener() {}, removeListener() {} });
    if (opt.android) ctx.BS_ANDROID = true;
    if (opt.site) ctx.BS_SITE_VERSION = opt.site;
    const tz = opt.tizen;
    if (tz === 'getter') Object.defineProperty(ctx, 'tizen', { get() { calls.tizen++; throw new Error('tizen недоступен'); }, configurable: true });
    else if (tz !== undefined) {
        ctx.tizen = { application: { getCurrentApplication() {
            calls.tizen++;
            if (tz === 'throw' || (tz === 'throw-once' && calls.tizen === 1)) throw new Error('нет приложения');
            return { appInfo: typeof tz === 'object' ? tz : { version: tz === 'throw-once' ? '2.4.99' : tz, packageId: '0SG81L944p', id: '0SG81L944p.Lampa' } };
        } } };
    }
    vm.createContext(ctx);
    vm.runInContext(['bsdevice.js', 'bsstream.js', 'bsstyle.js'].map(f => fs.readFileSync(path.join(SRC, f), 'utf8')).join(';\n') + ';this.M=BSStream;this.Y=BSStyle;', ctx);
    const flush = () => { for (let i = 0; i < 20 && timers.length; i++) timers.splice(0).forEach(f => { if (gone.has(f.id)) return; try { f(); } catch (e) { calls.timerErr = (calls.timerErr || 0) + 1; } }); };
    const x = { M: ctx.M, Y: ctx.Y, ctx, store, calls, stack, document, body, flush, timers };
    let err = null;
    try { x.Y.start(); x.M.start(); } catch (e) { err = e; }
    x.startErr = err;
    return x;
}
/** Главная «Стрима» (svc — вкладка сервиса или подборки: 'ny'; нет — «Всё»): строим так же, как ядро (init → модуль →
 *  onCreate), и отдаём вкладки сразу после onCreate — без таймеров: решение должно быть синхронным. */
function home(x, svc, kind) {
    const html = x.document.createElement('div'), sc = x.document.createElement('div'); sc.className = 'scroll'; html.appendChild(sc);
    const obj = svc ? { component: 'main', source: 'bs_stream_svc', bs_svc: svc, bs_svc_kind: kind || '' } : { component: 'main', source: 'tmdb' };
    const cp = { html, object: obj, scroll: { minus() {}, render: () => sc }, mods: [], use(m) { this.mods.push(m); }, items: [], active: 0, emit() {} };
    obj.activity = { component: cp };
    x.stack.push(obj);
    let err = null, keys = null, names = null;
    try {
        x.M._onActivity({ type: 'init', component: 'main', object: obj });
        const md = cp.mods[0];
        if (md && md.onCreate) md.onCreate.call(cp);
        const tabs = html.querySelectorAll('.bs-tab');
        keys = tabs.map(e => e.getAttribute('data-tab'));
        names = tabs.map(e => e.textContent);
        x.flush();
        if (md && md.onBuild) md.onBuild.call(cp, [{ title: 'Топ', results: [{ id: 1, title: 'Фильм 1', backdrop_path: '/b1.jpg', poster_path: '/p1.jpg', release_date: '2026-01-01', vote_average: 7 }] }]);
        x.flush();
    } catch (e) { err = e; }
    const after = html.querySelectorAll('.bs-tab').map(e => e.getAttribute('data-tab'));
    return { keys: keys || [], names: names || [], after, err, html };
}
const secQuiz = x => (x.M._svc.secs || []).filter(c => c.id === 'sec_quiz')[0];
const secIds = x => x.M._svc.secList().map(c => c.id);
const NY_SUBS = 'sub:movie,sub:tv,sub:music,sub:clip';
// «Лото» (tests/loto.cjs) — своя вкладка в капсуле «Нового года» рядом, без гейта: здесь сверяем только «Викторину»
const subs = k => k.filter(s => /^sub:/.test(s) && s !== 'sub:loto').join();
const QUIZ_NET = /quiz|ntfy|:89\d\d\//i;

/** Видна ли «Викторина» на этом запуске — по всем местам сразу: капсула «Нового года», список разделов, раздел из
 *  «Моих сервисов» (сохранён sec_quiz) — и ни одно место не бросает. */
function seen(opt, label) {
    const store = Object.assign({ bs_svc_mine: '["netflix","ny","sec_quiz"]' }, (opt && opt.store) || {});
    const x = mk(Object.assign({}, opt, { store }));
    const ny = home(x, 'ny', 'movie');
    const sq = secQuiz(x);
    let has = null, hasErr = null;
    try { has = sq ? !!sq.has() : null; } catch (e) { hasErr = e; }
    let ids = [], idsErr = null;
    try { ids = secIds(x); } catch (e) { idsErr = e; }
    const r = { x, ny, has, ids, quizSub: ny.keys.indexOf('sub:quiz') >= 0, quizTab: ny.keys.indexOf('tab:sec_quiz') >= 0, quizSec: ids.indexOf('sec_quiz') >= 0,
        lateSub: ny.after.indexOf('sub:quiz') >= 0, lateTab: ny.after.indexOf('tab:sec_quiz') >= 0,
        errs: [x.startErr, ny.err, hasErr, idsErr].filter(Boolean).map(e => String(e && e.message)) };
    r.shown = r.quizSub && r.quizTab && r.quizSec && r.has === true;
    r.hidden = !r.quizSub && !r.quizTab && !r.quizSec && r.has === false && !r.lateSub && !r.lateTab;
    r.label = label;
    return r;
}
const why = r => ' (' + r.label + ': sub ' + r.quizSub + ', tab ' + r.quizTab + ', sec ' + r.quizSec + ', has ' + r.has + ', ошибки ' + JSON.stringify(r.errs) + ', вкладки ' + r.ny.keys.join(',') + ')';

/** Все проверки; t(название, условие) — как в tests/run.cjs. */
function run(t) {
    /* ---- 1. классы устройств ---- */
    {
        const r = seen({}, 'браузер');
        t('проверка: главная «Стрима» с «Новым годом» строится в песочнице (есть капсула видов «Нового года»)' + why(r), subs(r.ny.keys).indexOf(NY_SUBS) === 0 && !r.errs.length);
        t('(e) браузер / сайт sunic.stream/lampa (нет tizen): «Викторины» нет — ни вида в «Новом годе», ни раздела, ни сохранённой вкладки' + why(r), r.hidden);
        t('(e) браузер: остальные виды «Нового года» и вкладки на месте (Фильмы · Сериалы · Музыка · Клипы; «Новый год», «Netflix»)' + why(r),
            subs(r.ny.keys) === NY_SUBS && r.ny.keys.indexOf('tab:ny') >= 0 && r.ny.keys.indexOf('tab:netflix') >= 0 && r.ny.keys.indexOf('tab:mine') >= 0);
    }
    {
        const r = seen({ ua: 'Mozilla/5.0 (SMART-TV; Linux; Tizen 6.5) AppleWebKit/537.36 (KHTML, like Gecko) 85.0.4183.93/6.5 TV Safari/537.36' }, 'MSX / браузер ТВ');
        t('(e) MSX и браузер ТВ (Tizen в userAgent, но нет tizen.application): «Викторины» нет' + why(r), r.hidden);
    }
    {
        const r = seen({ android: true }, 'Android-плагин');
        t('(e) Android-плагин (BS_ANDROID): «Викторины» нет' + why(r), r.hidden);
        const r2 = seen({ android: true, tizen: '2.4.100' }, 'плагин в чужой Lampa на ТВ');
        t('(e) Android-плагин в чужой Lampa на ТВ Samsung (BS_ANDROID и tizen с версией чужого приложения ≥ 2.4.99): «Викторины» нет' + why(r2), r2.hidden);
    }
    for (const v of ['2.4.98', '2.4.57', '2.3.16', '1.0.0']) {
        const r = seen({ tizen: v }, 'пакет ' + v);
        t('(a) пакет ' + v + ' (служба без игры), модули пришли по воздуху: «Викторины» нет' + why(r), r.hidden);
    }
    {
        const r = seen({ tizen: '2.4.99' }, 'пакет 2.4.99');
        t('(b)/(c) пакет 2.4.99 (публичный со службой v7 или пакет владельца со службой v8): «Викторина» есть — вид в «Новом годе», раздел, сохранённая вкладка' + why(r), r.shown);
        t('(c) пакет 2.4.99: «Викторина» — уже в первой постройке вкладок (сразу после onCreate, без таймеров и запросов): без позднего появления' + why(r),
            r.quizSub && r.quizTab && r.x.calls.xhr.filter(u => QUIZ_NET.test(u)).length === 0);
        t('(c) пакет 2.4.99: «Викторина» — последней в капсуле «Нового года», остальные виды те же' + why(r), subs(r.ny.keys) === NY_SUBS + ',sub:quiz');
    }
    for (const v of ['2.4.100', '2.4.101', '2.5.0', '3.0.0']) {
        const r = seen({ tizen: v }, 'пакет ' + v);
        t('(c)/(d) пакет ' + v + ' (служба v8): «Викторина» есть' + why(r), r.shown);
    }

    /* ---- 2. выключатель bs_quiz_gate ---- */
    {
        const r = seen({ store: { bs_quiz_gate: 'show' } }, 'браузер + show');
        t('выключатель: bs_quiz_gate = show — «Викторина» есть и без ТВ (проверки, поддержка)' + why(r), r.shown);
        const r2 = seen({ tizen: '2.4.100', store: { bs_quiz_gate: 'hide' } }, 'пакет 2.4.100 + hide');
        t('выключатель: bs_quiz_gate = hide — «Викторины» нет и на пакете 2.4.100' + why(r2), r2.hidden);
        const r3 = seen({ tizen: '2.4.99', store: { bs_quiz_gate: 'hide' } }, 'пакет 2.4.99 + hide');
        t('выключатель: bs_quiz_gate = hide — «Викторины» нет и на пакете 2.4.99' + why(r3), r3.hidden);
        for (const v of ['true', 'false', '1', '', 'SHOW']) {
            const a = seen({ store: { bs_quiz_gate: v } }, 'браузер + «' + v + '»'), b = seen({ tizen: '2.4.99', store: { bs_quiz_gate: v } }, 'пакет 2.4.99 + «' + v + '»');
            t('выключатель: другое значение («' + v + '») — как без него: браузер — нет, пакет 2.4.99 — есть' + why(a) + why(b), a.hidden && b.shown);
        }
    }

    /* ---- 3. сбои: постройка вкладок никогда не бросает, при сомнении — не видна (пакет наш — 0SG81L944p.Lampa: проверяется разбор версии) ---- */
    const OUR = '0SG81L944p', OURID = OUR + '.Lampa';
    for (const [tz, label] of [['throw', 'getCurrentApplication бросает'], ['getter', 'сам tizen бросает при чтении'], [{ version: null, packageId: OUR, id: OURID }, 'версии нет'],
        [{ version: 'abc', packageId: OUR, id: OURID }, 'версия — мусор'], [{ packageId: OUR, id: OURID }, 'appInfo без version'], [{}, 'пустой appInfo'],
        [{ version: { toString() { throw new Error('x'); } }, packageId: OUR, id: OURID }, 'версия бросает в toString']]) {
        const r = seen({ tizen: tz }, label);
        t('сбой (' + label + '): вкладки строятся без исключений, «Викторины» нет' + why(r), r.hidden && !r.errs.length);
    }
    {
        const x = mk({ tizen: '2.4.99', store: { bs_svc_mine: '["netflix","ny","sec_quiz"]' } });
        home(x, 'ny', 'movie'); home(x, 'ny', 'tv'); home(x, '', '');
        for (let i = 0; i < 5; i++) { secQuiz(x).has(); secIds(x); }
        t('один вызов Tizen за запуск: версию пакета читаем раз (вкладки строятся при каждой смене вкладки) (вызовов ' + x.calls.tizen + ')', x.calls.tizen === 1);
    }

    /* ---- 4. «Новый год» без «Викторины»: остальное как было ---- */
    {
        const a = seen({}, 'браузер'), b = seen({ tizen: '2.4.99' }, 'пакет 2.4.99');
        const row = k => k.filter(s => /^tab:/.test(s)).join();
        t('строка вкладок — та же с «Викториной» и без неё (меняется только её вкладка раздела)' + why(a) + why(b),
            row(a.ny.keys) === row(b.ny.keys).split(',').filter(s => s !== 'tab:sec_quiz').join() && row(b.ny.keys).indexOf('tab:sec_quiz') > 0);
        const c = home(mk({}), 'ny', 'clip');
        t('«Клипы» — последний вид «Нового года» без «Викторины» (выбран — фокус и «Назад» обычные, капсула не пустая)', subs(c.keys) === NY_SUBS && !c.err);
        const d = home(mk({ store: { bs_svc_mine: '["sec_quiz","ny"]' } }), '', '');
        t('«Всё» с сохранённым sec_quiz первым — вкладка «Всё» и «Новый год» на месте, «Викторины» нет', d.keys.indexOf('tab:all') === 0 && d.keys.indexOf('tab:ny') > 0 && d.keys.indexOf('tab:sec_quiz') < 0 && !d.err);
    }

    /* ---- 5. экран: ядро не открывает «Викторину» первым экраном там, где её не видно ---- */
    function screen(opt) {
        const x = mk(opt);
        const Ctor = x.calls.comp.bs_quiz, Q = x.M._quiz && x.M._quiz.Screen;
        const r = { x, reg: typeof Ctor === 'function', real: false, err: null, html: null };
        if (!r.reg) return r;
        const xhr0 = x.calls.xhr.length, req0 = x.calls.reqs.length;
        const obj = { url: '', title: 'Викторина', component: 'bs_quiz', page: 1 };
        let c = null;
        // как ядро (push$3): экран создают (create$4) до того, как он попадёт в историю; потом activities.push и start
        try { c = new Ctor(obj); } catch (e) { r.err = e; }
        r.real = !!c && !!Q && c instanceof Q;
        r.c = c;
        if (c && !r.real) {
            try {
                const body = x.document.createElement('div');
                c.create(body); r.html = c.render(true);
                x.stack.push(obj);
                c.start(); x.flush();
                if (typeof c.pause === 'function') c.pause();
                if (typeof c.stop === 'function') c.stop();
                c.destroy();
                r.gone = !r.html || !r.html.parentNode;
            } catch (e) { r.err = e; }
        }
        r.net = x.calls.xhr.slice(xhr0).concat(x.calls.reqs.slice(req0));
        return r;
    }
    {
        const r = screen({});
        t('экран: «Викторина» зарегистрирована у ядра в «Стриме» (bs_quiz)', r.reg);
        const home0 = r.x.calls.replace[0];
        t('(e) браузер, ядро открывает «Викторину» первым экраном (последнее место / ссылка ?component=bs_quiz): не игра', r.reg && !r.real && !r.err);
        t('(e) браузер, первый экран «Викторина»: сразу на главную «Стрима» (замена на «Главную»), без ошибок (' + JSON.stringify(r.x.calls.replace.map(z => z.o && z.o.component)) + ')',
            !!home0 && !!home0.o && home0.o.component === 'main' && home0.clear === true && !r.err && !r.x.calls.timerErr);
        t('(e) браузер, первый экран «Викторина»: ни запросов викторины (quiz.json, ntfy, служба), ни текстов о ней, экран убран (' + JSON.stringify(r.net) + ')',
            r.reg && !r.real && !!r.html && r.net.filter(u => QUIZ_NET.test(u)).length === 0 && !/Викторин/.test(r.html.textContent) && !r.x.calls.noty.some(s => /Викторин/.test(s)) && r.gone === true);
    }
    {
        const r = screen({ tizen: '2.4.98' });
        t('(a) пакет 2.4.98, ядро восстанавливает «Викторину» первым экраном: не игра — на главную', r.reg && !r.real && !r.err && r.x.calls.replace.length === 1 && r.x.calls.replace[0].o.component === 'main');
    }
    {
        const r = screen({ stack: [{ component: 'main', source: 'tmdb' }] });
        t('экран: открыта с экрана (quizOpen; проверки BSStream._quiz.open() в браузере) — настоящая игра, как раньше', r.reg && r.real && !r.err);
    }
    for (const v of ['2.4.99', '2.4.100']) {
        const r = screen({ tizen: v });
        t('(b)/(c)/(d) пакет ' + v + ': «Викторина» первым экраном (восстановили после перезапуска) — настоящая игра', r.reg && r.real && !r.err);
    }
    {
        const r = screen({ store: { bs_quiz_gate: 'show' } });
        t('выключатель show: первым экраном — настоящая игра и в браузере', r.reg && r.real && !r.err);
        const r2 = screen({ tizen: '2.4.100', store: { bs_quiz_gate: 'hide' } });
        t('выключатель hide: первым экраном на пакете 2.4.100 — не игра, на главную', r2.reg && !r2.real && !r2.err && r2.x.calls.replace.length === 1);
    }
    {
        const r = screen({ tizen: 'throw' });
        t('сбой Tizen: первый экран «Викторина» — без исключений, на главную', r.reg && !r.real && !r.err && r.x.calls.replace.length === 1);
    }

    /* ---- 6. ревью 1 ---- */
    // B3: сайт sunic.stream/lampa, открытый внутри чужого приложения Tizen (модуль TizenBrew, чужой .wgt Lampa с адресом
    // сайта): версия — у того приложения, нашей службы там нет. Страницу сайта метит BS_SITE_VERSION (index.php), в .wgt её нет.
    {
        const r = seen({ tizen: { version: '2.5.0', packageId: 'xvvl3S1bvH' }, site: '2.4.100' }, 'сайт в TizenBrew 2.5.0');
        t('ревью 1, B3: сайт sunic.stream/lampa в чужом приложении Tizen 2.5.0 (BS_SITE_VERSION): «Викторины» нет' + why(r), r.hidden && !r.errs.length);
        // одна метка сайта, без проверки пакета (и с id нашего пакета) — тоже не видна
        const r2 = seen({ tizen: { version: '3.0.0', packageId: OUR, id: OURID }, site: '2.4.100' }, 'метка сайта при версии 3.0.0');
        t('ревью 1, B3: страница сайта (BS_SITE_VERSION) при версии приложения 3.0.0 — «Викторины» нет и без проверки пакета' + why(r2), r2.hidden && !r2.errs.length);
        const s = screen({ tizen: { version: '3.0.0', packageId: OUR, id: OURID }, site: '2.4.100' });
        t('ревью 1, B3: сайт, ядро открывает «Викторину» первым экраном (ссылка ?component=bs_quiz) — не игра, на главную', s.reg && !s.real && !s.err && s.x.calls.replace.length === 1);
    }
    // T2: решает версия только НАШЕГО пакета — id приложения <packageId>.Lampa (config.xml: 0SG81L944p.Lampa; пакеты владельца
    // собраны с тем же config.xml; под другим id от TV Installer — группа 7): в чужом приложении Tizen с версией ≥ 2.4.99
    // нашей службы <packageId>.LampaService нет
    {
        const r = seen({ tizen: { version: '3.0.0', packageId: 'XYZ' } }, 'чужое приложение Tizen 3.0.0');
        t('ревью 1, T2: чужое приложение Tizen (packageId XYZ, версия 3.0.0) с нашими модулями без BS_ANDROID: «Викторины» нет' + why(r), r.hidden && !r.errs.length);
        const r2 = seen({ tizen: { version: '2.4.100' } }, 'appInfo без packageId');
        t('ревью 1, T2: appInfo без packageId (пакет не опознан) — «Викторины» нет' + why(r2), r2.hidden && !r2.errs.length);
        const r3 = seen({ tizen: { version: '2.4.99', packageId: OUR, id: OURID } }, 'наш пакет 2.4.99');
        t('ревью 1, T2: наш пакет 0SG81L944p 2.4.99 — «Викторина» есть' + why(r3), r3.shown);
        const s = screen({ tizen: { version: '3.0.0', packageId: 'XYZ' } });
        t('ревью 1, T2: чужое приложение Tizen, «Викторина» первым экраном — не игра, на главную', s.reg && !s.real && !s.err && s.x.calls.replace.length === 1);
    }
    // B5: разовый сбой первого вызова Tizen не прячет «Викторину» до перезапуска Lampa (и на ТВ владельца): сбой не запоминаем,
    // следующая постройка вкладок спросит снова; удачное чтение — одно за запуск; постоянный сбой — не больше 5 попыток
    {
        const x = mk({ tizen: 'throw-once', store: { bs_svc_mine: '["netflix","ny","sec_quiz"]' } });
        const a = home(x, 'ny', 'movie'), b = home(x, 'ny', 'tv');
        for (let i = 0; i < 5; i++) { secQuiz(x).has(); secIds(x); }
        t('ревью 1, B5: первый вызов Tizen бросил один раз — со следующей постройки вкладок «Викторина» есть (вид «Нового года», вкладка раздела), версию дальше не читаем (вызовов ' + x.calls.tizen + ')' + why({ label: 'вторая постройка', quizSub: b.keys.indexOf('sub:quiz') >= 0, quizTab: b.keys.indexOf('tab:sec_quiz') >= 0, quizSec: secIds(x).indexOf('sec_quiz') >= 0, has: secQuiz(x).has(), errs: [a.err, b.err].filter(Boolean).map(String), ny: b }),
            !a.err && !b.err && b.keys.indexOf('sub:quiz') >= 0 && b.keys.indexOf('tab:sec_quiz') >= 0 && secQuiz(x).has() === true && secIds(x).indexOf('sec_quiz') >= 0 && x.calls.tizen === 2);
        const y = mk({ tizen: 'throw', store: { bs_svc_mine: '["netflix","ny","sec_quiz"]' } });
        let e = null;
        try { for (let i = 0; i < 6; i++) { home(y, 'ny', 'movie'); secQuiz(y).has(); secIds(y); } } catch (er) { e = er; }
        t('ревью 1, B5: Tizen бросает всегда — «Викторины» нет, без исключений, попыток за запуск не больше 5 (вызовов ' + y.calls.tizen + ')',
            !e && y.calls.tizen >= 2 && y.calls.tizen <= 5 && secQuiz(y).has() === false && secIds(y).indexOf('sec_quiz') < 0);
    }

    /* ---- 7. ревью 2 ---- */
    // R1-1: TV Installer (с 2.3.14: sdb/WidgetInstaller.kt retryWithNewId, signing/PackageIdRenamer.kt) при отказе ТВ [118, -22]
    // и без приложения с прежним id ставит наш пакет под случайным id из 10 знаков: 0SG81L944p заменён в config.xml везде —
    // id приложения <новый>.Lampa, пакет <новый>, служба <новый>.LampaService (её id bstg.js svcId и service.js берут из appInfo).
    // Служба там есть и запущена — телефоны входят, «Викторина» должна быть. Наш пакет — id приложения = packageId + '.Lampa'.
    {
        const REN = 'AbCdEfGh12';
        for (const v of ['2.4.99', '2.4.100']) {
            const ai = { packageId: REN, id: REN + '.Lampa', version: v };
            const r = seen({ tizen: ai }, 'наш пакет ' + v + ' под другим id');
            t('ревью 2, R1-1: наш пакет ' + v + ' под другим id (TV Installer после [118, -22]) — «Викторина» есть: вид в «Новом годе», раздел, сохранённая вкладка' + why(r), r.shown && !r.errs.length);
            t('ревью 2, R1-1: наш пакет ' + v + ' под другим id — «Викторина» уже в первой постройке вкладок, последней в капсуле «Нового года»' + why(r), subs(r.ny.keys) === NY_SUBS + ',sub:quiz');
            const s = screen({ tizen: ai });
            t('ревью 2, R1-1: наш пакет ' + v + ' под другим id — «Викторина» первым экраном (восстановили после перезапуска) — настоящая игра', s.reg && s.real && !s.err);
        }
        const old = seen({ tizen: { packageId: REN, id: REN + '.Lampa', version: '2.4.98' } }, 'пакет 2.4.98 под другим id');
        t('ревью 2, R1-1: пакет 2.4.98 под другим id (служба без игры) — «Викторины» нет' + why(old), old.hidden && !old.errs.length);
        const other = seen({ tizen: { packageId: 'XYZ', id: 'XYZ.Other', version: '3.0.0' } }, 'чужое приложение XYZ.Other 3.0.0');
        t('ревью 2, R1-1: чужое приложение Tizen (XYZ.Other, версия 3.0.0) — «Викторины» нет' + why(other), other.hidden && !other.errs.length);
        const so = screen({ tizen: { packageId: 'XYZ', id: 'XYZ.Other', version: '3.0.0' } });
        t('ревью 2, R1-1: чужое приложение Tizen (XYZ.Other), «Викторина» первым экраном — не игра, на главную', so.reg && !so.real && !so.err && so.x.calls.replace.length === 1);
        const mix = seen({ tizen: { packageId: REN, id: 'Other12345.Lampa', version: '2.4.100' } }, 'id приложения из другого пакета');
        t('ревью 2, R1-1: id приложения не из этого пакета (Other12345.Lampa при packageId AbCdEfGh12) — «Викторины» нет' + why(mix), mix.hidden && !mix.errs.length);
        const empty = seen({ tizen: { packageId: '', id: '.Lampa', version: '2.4.100' } }, 'пустой packageId');
        t('ревью 2, R1-1: пустой packageId (id «.Lampa») — «Викторины» нет' + why(empty), empty.hidden && !empty.errs.length);
        const noId = seen({ tizen: { packageId: OUR, version: '2.4.100' } }, 'наш packageId без id приложения');
        t('ревью 2, R1-1: appInfo без id приложения (пакет не опознан) — «Викторины» нет' + why(noId), noId.hidden && !noId.errs.length);
    }
}
module.exports = run;
run.mk = mk; run.home = home;   // песочница «Стрима» — и для tests/loto.cjs

if (require.main === module) {
    let pass = 0, fail = 0;
    run((name, cond) => { if (cond) pass++; else { fail++; console.log('FAIL', name); } });
    console.log(pass + ' passed, ' + fail + ' failed');
    process.exit(fail ? 1 : 0);
}
