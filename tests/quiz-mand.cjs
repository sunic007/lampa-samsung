'use strict';
/* «Горячий мандарин» (78-quiz.js; владелец 2026-12-31: «Нужно больше идей для игр кроме викторины — что ещё для гостей»): второй вид
 * перерыва для гостей вместо рулетки. Строка лобби «Задания гостям»: Выкл · Рулетка · Мандарин (bs_quiz_task: 'false' / '1' или пусто /
 * 'mand'). Вступление (в первом перерыве игры — с правилом) → весёлый мотив из QZ_MEL по кругу 6–20 с наугад → «Стоп! У кого
 * мандарин?» → задание (влево — малышу, вправо — взрослому, вниз и вверх — для всех, ОК — для всех; 20 с без нажатий — для всех) →
 * ОК — всем по +200; 90 с без ОК — дальше без очков. Стишок засчитан только по ОК.
 * Ревью 1 (Fable, UX, тестер): заставка Lampa во время игры, защита ОК во вступлении, экран закрыт другим в «Стоп!» и в задании,
 * мотив по кругу без провалов и в такт, ведущий и мотив не спорят, «для всех» и стишок — впрок, подсказки, куранты.
 * Здесь: чистые помощники (BSStream._quiz.mand, _quiz.task.mode/next) и весь ход перерыва на своих часах — настоящий экран викторины
 * на маленьком DOM, комната через интернет (ntfy — заглушка XMLHttpRequest), звук — заглушка Web Audio, голос — заглушка Audio,
 * заставка — заглушка Lampa.Screensaver. В браузере — tests/browser-smoke.mjs --quiz-mand. Подключается из tests/run.cjs:
 * require('./quiz-mand.cjs')(t). */
const fs = require('fs'), vm = require('vm'), path = require('path');
const SRC = path.join(__dirname, '..', 'src');

/** Заглушка Web Audio (как в проверке мелодий run.cjs): часы звука — свои, громкость — value / target. */
function fakeAC() {
    const st = { osc: [], now: 0, state: 'running', made: 0 };
    const param = () => ({ value: 1, setValueAtTime(v) { this.value = v; }, linearRampToValueAtTime(v) { this.value = v; }, exponentialRampToValueAtTime() {}, setTargetAtTime(v) { this.target = v; }, cancelScheduledValues() {} });
    const node = () => ({ to: [], connect(d) { this.to.push(d); }, disconnect() { this.off = true; this.to = []; }, frequency: { value: 0 }, type: '', gain: param() });
    function AC() { st.made++; this.sampleRate = 48000; this.destination = { dest: true }; }
    Object.defineProperty(AC.prototype, 'currentTime', { get: () => st.now / 1000 });
    Object.defineProperty(AC.prototype, 'state', { get: () => st.state });
    Object.assign(AC.prototype, { createGain: node, createBiquadFilter: node, createBufferSource: () => Object.assign(node(), { start() {}, stop() {} }),
        createOscillator() { const o = Object.assign(node(), { start(x) { this.at = x; }, stop(x) { this.stopAt = x; } }); st.osc.push(o); return o; },
        createBuffer: (c, n) => ({ getChannelData: () => new Float32Array(n) }), close() { this.closed = true; }, resume() {} });
    return { AC, st };
}

/** bsstream.js в своей песочнице: часы (Date, таймеры) — свои, DOM — маленький, Lampa — заглушки, ntfy — отвечает 200.
 *  audios — голос ведущего (заглушка Audio: играет, пока не позовут onended); sv — заставка Lampa (сбросы таймера, «снять»). */
function mkQuiz(store, opt) {
    opt = opt || {};
    const RD = Date, base = opt.at || new RD(2026, 11, 31, 19, 0, 0).getTime();
    let now = base, tid = 0, seed = opt.seed || 7;
    const tm = [], xhr = [], sel = [], errs = [], audios = [], F = opt.audio === false ? null : fakeAC();
    const sync = () => { if (F) F.st.now = now - base; };
    const setT = (fn, ms, every) => { const id = ++tid; tm.push({ id, seq: id, at: now + (ms > 0 ? ms : 0), fn, every: every ? Math.max(1, ms || 0) : 0 }); return id; };
    const clrT = id => { for (let i = tm.length - 1; i >= 0; i--) if (tm[i].id === id) tm.splice(i, 1); };
    const run = ms => {
        const stop = now + Math.max(0, +ms || 0);           // до доработки длины нет (undefined) — часы не уходят в NaN
        for (let k = 0; k < 300000; k++) {
            tm.sort((a, b) => a.at - b.at || a.seq - b.seq);
            const x = tm[0];
            if (!x || x.at > stop) break;
            tm.shift(); now = x.at; sync();
            if (x.every) tm.push({ id: x.id, seq: ++tid, at: now + x.every, fn: x.fn, every: x.every });
            try { x.fn(); } catch (e) { errs.push(String(e && e.stack || e).split('\n').slice(0, 3).join(' | ')); }
        }
        now = stop; sync();
    };
    function El(tag) { this.tagName = String(tag).toUpperCase(); this.className = ''; this.children = []; this.style = {}; this.parentNode = null; this._t = ''; this.id = ''; }
    Object.defineProperty(El.prototype, 'textContent', { get() { return this._t + this.children.map(c => c.textContent).join(''); }, set(v) { this.children = []; this._t = String(v); } });
    Object.defineProperty(El.prototype, 'firstChild', { get() { return this.children[0] || null; } });
    El.prototype.appendChild = function (c) { if (c.parentNode) c.parentNode.removeChild(c); c.parentNode = this; this.children.push(c); return c; };
    El.prototype.removeChild = function (c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); c.parentNode = null; return c; };
    El.prototype.setAttribute = function () {}; El.prototype.removeAttribute = function () {};
    const head = new El('head'), body = new El('body');
    body.classList = { add() {}, remove() {} };
    const document = { hidden: false, head, body, createElement: tg => new El(tg), getElementById: () => null, addEventListener() {}, removeEventListener() {}, querySelectorAll: () => [] };
    function X() { this.status = 0; this.readyState = 0; this.responseText = ''; }
    X.prototype.open = function (m, u) { this.m = m; this.u = String(u); };
    X.prototype.setRequestHeader = function () {};
    X.prototype.abort = function () { this.aborted = true; };
    X.prototype.send = function (b) {
        const x = this; x.b = b; x.at = now; xhr.push(x);
        if (/ntfy/.test(x.u) && (x.m === 'POST' || /[?&]poll=1/.test(x.u))) setT(() => { if (x.aborted) return; x.status = 200; x.readyState = 4; x.responseText = x.m === 'POST' ? '{}' : ''; if (x.onload) x.onload(); }, 5);
    };
    // голос ведущего: <audio> играет, пока проверка не позовёт onended (или сторож экрана не снимет его через 30 с)
    function Au(u) { this.src = u; this.currentTime = 0; this.paused = false; this.ended = false; this.volume = 1; audios.push(this); }
    Au.prototype.play = function () { this.paused = false; };
    Au.prototype.pause = function () { this.paused = true; };
    Au.prototype.removeAttribute = function () {};
    // заставка Lampa (Lampa.Screensaver ядра): сброс таймера, показать (событие start), снять (stop; ядро шлёт его и без заставки —
    // Controller.toggle('content') → toContent → stopSlideshow)
    const sv = { worked: false, resets: [], stops: 0, l: {} }, send = ty => (sv.l[ty] || []).slice().forEach(f => f({}));
    const saver = sv.api = { listener: { follow(ty, f) { (sv.l[ty] = sv.l[ty] || []).push(f); }, remove(ty, f) { const a = sv.l[ty] || [], i = a.indexOf(f); if (i >= 0) a.splice(i, 1); } },
        resetTimer() { sv.resets.push(now); }, isWorked() { return sv.worked; }, show() { send('start'); sv.worked = true; }, stopSlideshow() { sv.worked = false; sv.stops++; send('stop'); } };
    const ls = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
    const FD = function (...a) { return a.length ? new RD(...a) : new RD(now); };
    FD.now = () => now; FD.prototype = RD.prototype; FD.UTC = RD.UTC; FD.parse = RD.parse;
    const Lampa = { Utils: { qrcode() {} }, Noty: { show() {} }, Controller: { add() {}, toggle() {} }, Select: { show: o => sel.push(o), close() {} },
        Activity: { all: () => [], backward() {}, active: () => null, push() {} }, Modal: { open() {}, close() {} },
        Storage: { field: () => null, listener: { follow() {}, remove() {} } }, Listener: { follow() {}, remove() {} }, Screensaver: saver };
    const w = { localStorage: ls, appready: false, innerWidth: 1920, innerHeight: 1080, addEventListener() {}, removeEventListener() {},
        crypto: { getRandomValues: a => { for (let i = 0; i < a.length; i++) { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; a[i] = seed >>> 8; } return a; } } };
    if (F) w.AudioContext = F.AC;
    const ctx = { window: w, document, Lampa, $: x => [x], XMLHttpRequest: X, Audio: Au, Node: function () {}, navigator: { userAgent: 'test', onLine: true }, location: { reload() {} },
        setTimeout: (f, ms) => setT(f, ms), clearTimeout: clrT, setInterval: (f, ms) => setT(f, ms, true), clearInterval: clrT,
        console: { log() {}, warn() {}, error() {} }, JSON, Math, Date: FD, Infinity, String, Array, Object, Number, Promise, parseInt, parseFloat, isNaN,
        encodeURIComponent, decodeURIComponent, unescape, escape };
    ctx.Node.prototype = { appendChild() {} };
    w.window = w;
    vm.createContext(ctx);
    vm.runInContext(fs.readFileSync(path.join(SRC, 'bsstream.js'), 'utf8') + ';this.M=BSStream;', ctx);
    return { M: ctx.M, Q: ctx.M._quiz || {}, store, run, xhr, sel, errs, F, audios, sv, now: () => now };
}
/** Экран викторины: создан и открыт; n игроков (третья — «Ребёнок»); start — «Начать игру» (комната через интернет есть сразу). */
function openQuiz(Z, n, start) {
    const scr = new Z.Q.Screen({}); scr.create(); scr.start();
    const root = scr.render(true), B = scr.bs;
    const all = e => { const o = []; const walk = x => x.children.forEach(c => { o.push(c); walk(c); }); walk(e); return o; };
    const find = c => all(root).find(e => (' ' + e.className + ' ').indexOf(' ' + c + ' ') >= 0) || null;
    const text = c => { const e = find(c); return e ? e.textContent : ''; };
    ['Мадина', 'Тимур', 'Аня', 'Бабушка'].slice(0, n).forEach((nm, i) => B.join({ pid: 'p' + i + 'abcdefg', n: nm, c: i, kid: nm === 'Аня' }));
    if (start !== false && n) { for (let i = 0; i < 14 && B.state().area !== 'start'; i++) B.move('down'); B.enter(); Z.run(300); }
    return { scr, B, root, text, find, focus: () => all(root).find(e => /(^| )focus( |$)/.test(e.className)) || null };
}
/** Публикации ТВ через интернет (тема …-tv): время и фаза, что видят телефоны. */
const tvPubs = Z => Z.xhr.filter(x => x.m === 'POST' && /-tv$/.test(x.u)).map(x => { let o = null; try { o = JSON.parse(x.b); } catch (e) {} return { at: x.at, ph: o && o.st ? o.st.ph : '?' }; });

module.exports = function (t) {
    /* ---- 1. чистые помощники ---- */
    const H = mkQuiz({}, { audio: false }), MQ = H.Q, MD = MQ.mand, TQ = MQ.task || {}, L = TQ.list || { kid: [], adult: [], all: [] };
    t('мандарин: помощники есть (BSStream._quiz.mand: ms, say, hi, tune, loop, play, quiet; task.mode, task.next)',
        !!MD && ['ms', 'say', 'hi', 'tune', 'loop', 'play', 'quiet'].every(k => typeof MD[k] === 'function') && typeof TQ.mode === 'function' && typeof TQ.next === 'function');
    if (MD && typeof TQ.mode === 'function') {
        const st = H.store, mode = v => { if (v === null) delete st.bs_quiz_task; else st.bs_quiz_task = v; return TQ.mode() + ',' + TQ.on(); };
        const md = [mode(null), mode('1'), mode('false'), mode('mand'), mode('x')]; delete st.bs_quiz_task;
        t('мандарин: bs_quiz_task — пусто и «1» — рулетка (как сегодня), «false» — выкл, «mand» — мандарин, задания при нём включены (' + md.join(' ') + ')',
            md.join(' ') === 'roul,true roul,true off,false mand,true roul,true');
        const N = TQ.next;
        t('мандарин: строка лобби по кругу Выкл → Рулетка → Мандарин → Выкл (вправо), влево — обратно; пусто — как рулетка',
            N('false', 1) === '1' && N('1', 1) === 'mand' && N('mand', 1) === 'false' && N(null, 1) === 'mand' && N('false', -1) === 'mand' && N('mand', -1) === '1' && N('1', -1) === 'false' && N(null, -1) === 'false');
        const ms = []; for (let i = 0; i < 500; i++) ms.push(MD.ms());
        t('мандарин: музыка 6–20 с наугад (rnd 0 — 6 с, последнее — 20 с; без rnd — разные, по всему промежутку)',
            MD.ms(() => 0) === 6000 && MD.ms(n => n - 1) === 20000 && ms.every(x => x >= 6000 && x <= 20000 && x === Math.floor(x)) && new Set(ms).size > 100 &&
            Math.min(...ms) < 8000 && Math.max(...ms) > 18000 && MD.MIN === 6000 && MD.MAX === 20000);
        t('мандарин: фразы — «У кого мандарин — прочитай…», для всех — «Дорогие гости! …»; вступление «Ого-го! Горячий мандарин! Передавайте мандарин по кругу!»; стоп «Стоп! У кого мандарин?»',
            MD.say('kid', 'Прочитай Деду Морозу стишок!') === 'У кого мандарин — прочитай Деду Морозу стишок!' && MD.say('adult', L.adult[0]) === 'У кого мандарин — ' + L.adult[0].charAt(0).toLowerCase() + L.adult[0].slice(1) &&
            MD.say('all', L.all[0]) === 'Дорогие гости! ' + L.all[0] && MD.hi() === 'Ого-го! Горячий мандарин! Передавайте мандарин по кругу!' && MD.STOP_SAY === 'Стоп! У кого мандарин?');
        // ревью U:gap3: правило игры гостям — в первом перерыве игры, на экране и голосом
        t('мандарин: правило — «Музыка стихнет — у кого мандарин, тому и задание!» (в первом перерыве игры)', MD.RULE === 'Музыка стихнет — у кого мандарин, тому и задание!');
        // ведущий: каждое задание малышу и взрослому читается одной фразой «У кого мандарин — …» без заглавной после тире; без указаний для озвучки
        const bad = [].concat(L.kid, L.adult).map(x => MD.say('kid', x)).filter(s => !/^У кого мандарин — [а-яё]/.test(s) || /Скажи|Say |по-русски|  /.test(s));
        t('мандарин: все задания малышу и взрослому — «У кого мандарин — …» со строчной после тире' + (bad.length ? ' — ' + bad[0] : ''), !bad.length && L.kid.length > 10);
        // мотив — весёлый из таблицы мелодий; занятый вопросом-мелодией этой игры не берём (был бы подсказкой)
        const ML = MQ.mel.list, byId = id => ML.filter(m => m.id === id)[0], gq = ids => ids.map(id => ({ id: 'mel-' + id, mel: byId(id) }));
        const tn = new Set(), t2 = new Set(), t3 = new Set();
        for (let i = 0; i < 200; i++) { tn.add(MD.tune([]).id); t2.add(MD.tune(gq(['merry', 'elka'])).id); t3.add(MD.tune(gq(['merry', 'elka', 'oda'])).id); }
        t('мандарин: мотив — весёлый (' + [...tn] + '), не из вопросов-мелодий игры (' + [...t2] + ' / все весёлые заняты: ' + [...t3] + ')',
            Array.isArray(MD.TUNES) && MD.TUNES.length >= 2 && MD.TUNES.every(id => !!byId(id)) && [...tn].every(id => MD.TUNES.indexOf(id) >= 0) && tn.size === MD.TUNES.length &&
            t2.size === 1 && t2.has('oda') && t3.size >= 2 && [...t3].every(id => MD.TUNES.indexOf(id) < 0 && !!byId(id)));
        // по кругу (ревью U2, T5): не короче нужного, своё имя «mand-…»; последний повтор — мотив целиком; повторы до него — каждый на затакт
        // короче (следующий начинается затактом — такт целый: длина повтора кратна такту), длинная последняя нота — ударами не длиннее доли
        // (колокольчик гаснет за долю: тишины «как на стоп» между повторами нет — длиннее нот, чем в самом мотиве, в круге нет); бас — той же длины
        const beats = a => { let b = 0; for (let i = 1; i < a.length; i += 2) b += a[i]; return b; }, dur = m => beats(m.n) * 60 / m.bpm;
        const longest = a => { let x = 0; for (let i = 1; i < a.length; i += 2) x = Math.max(x, a[i]); return x; };
        const lp = ML.map(m => { const o = MD.loop(m, 20), T = beats(m.n), rep = T - (m.up || 0), k = Math.round((beats(o.n) - T) / rep), tail = o.n.slice(o.n.length - m.n.length);
            return { id: m.id, k, ok: dur(o) >= 20 && dur(o) < 20 + dur(m) + 1e-9 && o.id === 'mand-' + m.id && o.bpm === m.bpm && k >= 1 &&
                Math.abs(beats(o.n) - T - k * rep) < 1e-9 && Math.abs(rep % m.bar) < 1e-9 && tail.join() === m.n.join() &&
                longest(o.n.slice(0, o.n.length - m.n.length)) <= Math.max(1, longest(m.n.slice(0, -2))) + 1e-9 &&
                (!m.b || (Math.abs(beats(o.b) - beats(o.n)) < 1e-9 && o.b.slice(o.b.length - m.b.length).join() === m.b.join())) }; });
        t('мандарин: мотив по кругу — не короче нужного, имя «mand-…», повторы в такт (короче на затакт) и без долгой тишины между ними, бас той же длины' + (lp.some(x => !x.ok) ? ' — ' + lp.filter(x => !x.ok).map(x => x.id).join() : ''),
            lp.every(x => x.ok));
        t('мандарин: без звука (Web Audio нет) музыка не играет — 0', MD.play(ML[0], 10) === 0);
        t('мандарин: шаги — читать вступление 3 с, голос держит не дольше 4 с; первый перерыв игры (с правилом) — 7 и 12 с; «Стоп!» без нажатий 20 с, защита ОК 1 с',
            MD.READ === 3000 && MD.INTRO === 4000 && MD.READ1 === 7000 && MD.INTRO1 === 12000 && MD.STOP === 20000 && MD.GUARD === 1000);
        // ревью B1: заставка Lampa — сброс раз в 30 с, пока идёт игра; ОК 0,8 с после её ухода не берём
        const SV = MQ.saver || {};
        t('мандарин: заставка Lampa — сброс раз в 30 с во время игры, ОК после её ухода 0,8 с не принимается (_quiz.saver)', SV.MS === 30000 && SV.OK === 800);
    }

    /* ---- 2. ход перерыва на своих часах ---- */
    const TS = 'Ого-го! Горячий мандарин! Передавайте мандарин по кругу!', RULE = 'Музыка стихнет — у кого мандарин, тому и задание!', STOP = 'Стоп! У кого мандарин?';
    const HINT_TASK = 'ОК — молодцы, всем +200 · влево — малышу · вправо — взрослому · вниз — для всех';
    const KEY = 'AIzaUnitFakeKey0123456789abcdefghijk';
    // 2.1 первый перерыв игры целиком сам: вступление с правилом → музыка → «Стоп!» → 20 с — для всех → 90 с — дальше без очков; таблица
    // телефонам, пульс ≤ 30 с
    {
        const Z = mkQuiz({ bs_quiz_task: 'mand', bs_quiz_n: '10' }), G = openQuiz(Z, 4), B = G.B, S = () => B.state(), T = () => S().task || {};
        const M = Z.Q.mel || {}, mst = () => (typeof M.st === 'function' ? M.st() : {});
        const q0 = S().ph;
        if (Z.Q.voice) Z.Q.voice.trace(true);
        const p0 = Z.xhr.length, ok = B.task && B.task(), t0 = Z.now();
        const in1 = { st: T().st, mand: T().mand, pt: G.text('bs-qz__pt'), tk: G.text('bs-qz__tk'), sub: G.text('bs-qz__sub'), mand2: /bs-qz--mand/.test(G.root.className), quiet: mst().quiet };
        t('мандарин, ход: «Мандарин» в лобби — перерыв «Горячий мандарин»: «Горячий мандарин!» / «Передавайте мандарин по кругу!» и правило (первый перерыв игры), фон в тишину (' + JSON.stringify(in1) + ')',
            q0 === 'q' && ok === true && in1.mand === true && in1.st === 'intro' && in1.pt === 'Горячий мандарин!' && in1.tk === 'Передавайте мандарин по кругу! ' + RULE && in1.sub === 'Горячий мандарин' && in1.mand2 && in1.quiet === true);
        Z.run(6900); const s69 = T().st; Z.run(200); const s71 = T().st;
        const ms = T().ms, m1 = mst(), A = M.audio ? M.audio() : null, trM = Z.Q.voice ? Z.Q.voice.trace().filter(x => x.ev === 'mel').map(x => x.x) : [];
        const mu = { pt: G.text('bs-qz__pt'), tk: G.text('bs-qz__tk'), hint: G.text('bs-qz__hint'), pass: /bs-qz--mpass/.test(G.root.className) };
        t('мандарин, ход: без голоса первый перерыв — музыка через 7 с (правило прочесть, мандарин взять: ' + s69 + ' → ' + s71 + '), 6–20 с наугад (' + ms + '), весёлый мотив по кругу своей шиной (' + m1.id + '), фон молчит; «Передавайте мандарин!» без отсчёта',
            s69 === 'intro' && s71 === 'music' && ms >= 6000 && ms <= 20000 && m1.on === true && /^mand-(merry|elka|oda)$/.test(m1.id || '') && trM.length === 1 && trM[0] === m1.id &&
            !!A && A.mu.gain.value === 0 && mu.tk === 'Передавайте мандарин!' && mu.pass && mu.hint === 'ОК — остановить музыку' && !/\d/.test(mu.pt + mu.tk + mu.hint));
        Z.run(ms - 150); const sB = T().st; Z.run(100); const sA = T().st, m2 = mst();
        const so = { pt: G.text('bs-qz__pt'), tk: G.text('bs-qz__tk'), hint: G.text('bs-qz__hint'), stop: /bs-qz--mstop/.test(G.root.className), melT: A && A.mel.gain.target, bedT: A && A.bed.gain.target };
        t('мандарин, ход: музыка ровно столько (' + sB + ' → ' + sA + '), резкий стоп: мотив оборван, фон молчит; «Стоп!» / «У кого мандарин?», подсказка влево / вправо / ОК (' + JSON.stringify(so) + ')',
            sB === 'music' && sA === 'stop' && m2.on === false && m2.quiet === true && so.melT === 0 && so.bedT === 0 && so.pt === 'Стоп!' && so.tk === 'У кого мандарин?' && so.stop &&
            so.hint === 'Влево — задание малышу · вправо — задание взрослому · ОК — задание для всех');
        Z.run(20000 - 150); const s1 = T().st; Z.run(300); const s2 = T();
        const ta = { pt: G.text('bs-qz__pt'), tk: G.text('bs-qz__tk'), hint: G.text('bs-qz__hint') };
        t('мандарин, ход: «Стоп!» 20 с без нажатий — задание для всех: «Дорогие гости!» и текст из списка «для всех»; подсказка — влево малышу, вправо взрослому, вниз для всех (' + JSON.stringify([s1, s2.kind, ta]) + ')',
            s1 === 'stop' && s2.st === 'task' && s2.kind === 'all' && L.all.indexOf(s2.text) >= 0 && ta.pt === 'Дорогие гости!' && ta.tk === s2.text && ta.hint === HINT_TASK);
        const sc0 = S().scores.map(x => x.s).join();
        Z.run(90000 - 150 - 1500); const s3 = S(), h3 = G.text('bs-qz__hint'); Z.run(2500); const s4 = S();
        t('мандарин, ход: задание 90 с без ОК — дальше вопрос без очков (' + sc0 + ' → ' + s4.scores.map(x => x.s).join() + '); в конце — «дальше через N с»; фон снова звучит',
            s3.ph === 'task' && s3.task && !s3.task.done && / · дальше через \d+ с$/.test(h3) && s4.ph === 'q' && s4.scores.map(x => x.s).join() === sc0 && mst().quiet === false && !!A && A.mel.gain.target > 0);
        // телефоны весь перерыв видят таблицу; ТВ публикует через интернет не реже раза в 30 с (без вестей 60 с — «Нет связи с телевизором»)
        const pubs = tvPubs(Z).filter(x => x.at >= Z.xhr[p0 > 0 ? p0 - 1 : 0].at && x.at >= t0);
        const iq = pubs.findIndex(x => x.ph === 'q'), br = iq < 0 ? pubs : pubs.slice(0, iq + 1), gaps = [];
        for (let i = 1; i < br.length; i++) gaps.push(br[i].at - br[i - 1].at);
        t('мандарин, ход: телефоны весь перерыв видят таблицу, ТВ публикует не реже раза в 30 с (публикаций ' + br.length + ', пауза до ' + (gaps.length ? Math.max(...gaps) : '?') + ' мс, перерыв ' + (iq > 0 ? br[iq].at - t0 : '?') + ' мс)',
            iq >= 4 && br[0].at === t0 && br.slice(0, iq).every(x => x.ph === 'board') && gaps.every(g => g <= 30000));
        t('мандарин, ход: без ошибок в коде экрана' + (Z.errs.length ? ' — ' + Z.errs[0] : ''), !Z.errs.length);
    }
    // 2.2 пульт: защита ОК во вступлении (ревью B3), музыка, «Стоп!» — стрелки сразу (ревью gap3); влево — всегда малышу, вправо — всегда
    // взрослому, вниз и вверх — для всех (ревью U:gap1, B:gap1, B:gap2); стишок засчитан только по ОК (ревью B2, B5); ОК — всем +200
    {
        const Z = mkQuiz({ bs_quiz_task: 'mand', bs_quiz_n: '10' }), G = openQuiz(Z, 4), B = G.B, S = () => B.state(), T = () => S().task || {}, M = Z.Q.mel || {};
        const on = () => !!(typeof M.st === 'function' && M.st().on);
        B.task(); B.enter(); const m0 = T().st;                       // двойное нажатие на экране ответа: второй ОК — во вступление
        Z.run(150); B.enter(); const m1 = T().st;                      // дребезг пульта
        Z.run(1000); B.enter(); const m2 = T().st;                     // через секунду — музыка сразу
        Z.run(100); B.enter(); const m3 = T().st;
        Z.run(1000); B.enter(); const m4 = T().st, on4 = on();
        t('мандарин, пульт: ОК в первую секунду вступления — нет (двойное нажатие и дребезг не съедают правило), потом — музыка сразу; в первую секунду музыки — нет; потом — стоп сразу (' + [m0, m1, m2, m3, m4, on4] + ')',
            m0 === 'intro' && m1 === 'intro' && m2 === 'music' && m3 === 'music' && m4 === 'stop' && on4 === false);
        B.move('left'); const k1 = T(), d1 = { pt: G.text('bs-qz__pt'), tk: G.text('bs-qz__tk'), hint: G.text('bs-qz__hint') };
        t('мандарин, пульт: «Стоп!» — влево сразу: задание малышу, первое детское за вечер — стишок «У кого мандарин —» / «прочитай Деду Морозу стишок!»; память вечера не тронута — засчитает ОК (' + JSON.stringify([k1.st, k1.kind, d1, Z.store.bs_quiz_poem]) + ')',
            k1.st === 'task' && k1.kind === 'kid' && k1.text === 'Прочитай Деду Морозу стишок!' && d1.pt === 'У кого мандарин —' && d1.tk === 'прочитай Деду Морозу стишок!' &&
            d1.hint === HINT_TASK && Z.store.bs_quiz_poem === undefined);
        // держат «влево» (автоповтор пульта): всё задания малышу, стишок второй раз в этом перерыве не выпадает и в память не пишется
        B.move('left'); const k2 = T(); B.move('left'); const k3 = T(); B.move('right'); const k4 = T(); B.move('right'); const k5 = T(); B.move('down'); const k6 = T(); B.move('up'); const k7 = T(); B.move('right'); const k8 = T();
        t('мандарин, пульт: влево — всегда малышу (ещё раз — другое детское, без стишка), вправо — всегда взрослому, вниз и вверх — для всех (' + [k2.kind, k3.kind, k4.kind, k5.kind, k6.kind, k7.kind, k8.kind] + ', стишок в памяти: ' + Z.store.bs_quiz_poem + ')',
            k2.kind === 'kid' && k2.text !== k1.text && L.kid.indexOf(k2.text) > 0 && k3.kind === 'kid' && k3.text !== k2.text && L.kid.indexOf(k3.text) > 0 &&
            k4.kind === 'adult' && L.adult.indexOf(k4.text) >= 0 && k5.kind === 'adult' && k5.text !== k4.text && L.adult.indexOf(k5.text) >= 0 &&
            k6.kind === 'all' && L.all.indexOf(k6.text) >= 0 && k7.kind === 'all' && k7.text !== k6.text && L.all.indexOf(k7.text) >= 0 && k8.kind === 'adult' && Z.store.bs_quiz_poem === undefined);
        const sc0 = S().scores.map(x => x.s);
        B.enter(); const e0 = !!T().done;
        Z.run(1600); B.enter(); const e1 = T(), sc1 = S().scores.map(x => x.s), d2 = { tk: G.text('bs-qz__tk'), hint: G.text('bs-qz__hint') };
        Z.run(80); B.enter(); const e2 = S().ph;
        t('мандарин, пульт: ОК в первые 1,5 с после смены задания — не засчитано; потом ОК — всем по +200 (' + sc0 + ' → ' + sc1 + '), «Всем по +200 очков!»; дребезг ОК итог не пропускает; стишок не засчитан (был не он)',
            e0 === false && e1.done === true && sc1.length === 4 && sc1.every((s, i) => s === sc0[i] + 200) && d2.tk === 'Всем по +200 очков!' && d2.hint === 'ОК — следующий вопрос' && e2 === 'task' && Z.store.bs_quiz_poem === undefined);
        Z.run(3300); const f1 = S().ph; Z.run(400); const f2 = S().ph;
        t('мандарин, пульт: «Всем по +200 очков!» — не меньше 3,5 с, потом следующий вопрос (' + f1 + ' → ' + f2 + ')', f1 === 'task' && f2 === 'q');
        // второй перерыв той же игры: без правила; стишок ещё в силе — влево снова стишок, ОК — засчитан (память вечера); ОК после итога через 1,3 с — вопрос
        B.task(); const tk2 = G.text('bs-qz__tk'); Z.run(1100); B.enter(); Z.run(1100); B.enter(); B.move('left'); const g1 = T();
        Z.run(1600); B.enter(); const g2 = T(), poem2 = Z.store.bs_quiz_poem;
        Z.run(1300); B.enter(); const g3 = S().ph;
        t('мандарин, пульт: второй перерыв — без правила; стишок, не сделанный в первом, — снова первому детскому заданию; ОК — засчитан за вечер (' + [JSON.stringify(tk2), g1.text, poem2, g3] + ')',
            tk2 === 'Передавайте мандарин по кругу!' && g1.kind === 'kid' && g1.text === 'Прочитай Деду Морозу стишок!' && g2.done === true && poem2 === '2026-12-31' && g3 === 'q');
        // третий перерыв: ОК в «Стоп!» — для всех; влево — детское, но уже не стишок
        B.task(); Z.run(1100); B.enter(); Z.run(1100); B.enter(); Z.run(1100); B.enter(); const h1 = T(); B.move('left'); const h2 = T();
        t('мандарин, пульт: ОК в «Стоп!» — задание для всех; стишок засчитан — влево другое детское (' + [h1.kind, h2.kind, h2.text] + ')',
            h1.st === 'task' && h1.kind === 'all' && h2.kind === 'kid' && L.kid.indexOf(h2.text) > 0);
        t('мандарин, пульт: без ошибок в коде экрана' + (Z.errs.length ? ' — ' + Z.errs[0] : ''), !Z.errs.length);
    }
    // 2.3 пауза («Назад»): в музыке — стоят музыка и «Стоп!», «Продолжить» — музыка заново; в «Стоп!» и в задании — как у рулетки
    {
        const Z = mkQuiz({ bs_quiz_task: 'mand', bs_quiz_n: '10' }), G = openQuiz(Z, 3), B = G.B, S = () => B.state(), T = () => S().task || {}, M = Z.Q.mel || {};
        const mst = () => (typeof M.st === 'function' ? M.st() : {});
        if (Z.Q.voice) Z.Q.voice.trace(true);
        B.task(); Z.run(7100); const ms1 = T().ms, on1 = mst().on;
        B.back(); const h1 = S().ph, on2 = mst().on, q2 = mst().quiet;
        Z.run(25000); const h2 = S().ph;
        const pk = B.pick('go'), r1 = T(), on3 = mst().on, q3 = mst().quiet, nMel = Z.Q.voice ? Z.Q.voice.trace().filter(x => x.ev === 'mel').length : 0;
        t('мандарин, пауза: «Назад» в музыке — пауза, мотив стоп, фон обычный, «Стоп!» не наступает (25 с); «Продолжить» — музыка заново, новые 6–20 с (' + [ms1, r1.ms, nMel] + ')',
            on1 === true && h1 === 'hold' && on2 === false && q2 === false && h2 === 'hold' && pk === true && S().ph === 'task' && r1.st === 'music' && r1.ms >= 6000 && r1.ms <= 20000 && on3 === true && q3 === true && nMel === 2);
        Z.run(r1.ms + 50); const s1 = T().st;
        B.back(); B.pick('go'); const s2 = T().st;
        Z.run(20000 - 200); const s3 = T().st; Z.run(400); const s4 = T();
        t('мандарин, пауза: в «Стоп!» — после «Продолжить» снова «Стоп!» и 20 с заново (' + [s1, s2, s3, s4.st + ':' + s4.kind] + ')', s1 === 'stop' && s2 === 'stop' && s3 === 'stop' && s4.st === 'task' && s4.kind === 'all');
        B.back(); B.pick('go'); const s5 = T();
        Z.run(90000 - 1000); const s6 = S(); Z.run(2000); const s7 = S();
        t('мандарин, пауза: в задании — то же задание, 90 с заново (' + [s5.st, s5.text === s4.text, s6.ph, s7.ph] + ')', s5.st === 'task' && s5.text === s4.text && s6.ph === 'task' && s7.ph === 'q');
        B.task(); Z.run(3100); const on4 = mst().on; B.back(); B.pick('lobby'); const L1 = S();
        t('мандарин, пауза: «Закончить» посреди музыки (второй перерыв — музыка через 3 с) — лобби, мотив стоп, тишина фона снята', on4 === true && L1.ph === 'lobby' && mst().on === false && mst().quiet === false);
        t('мандарин, пауза: без ошибок в коде экрана' + (Z.errs.length ? ' — ' + Z.errs[0] : ''), !Z.errs.length);
    }
    // 2.4 куранты (31 декабря, 23:55) посреди перерыва — музыка стоп, бой курантов; подпись наверху — набор, а не «Горячий мандарин» (тестер T3)
    {
        const Z = mkQuiz({ bs_quiz_task: 'mand', bs_quiz_n: '10' }, { at: new Date(2026, 11, 31, 23, 54, 40).getTime() }), G = openQuiz(Z, 2), B = G.B, S = () => B.state(), T = () => S().task || {}, M = Z.Q.mel || {};
        const subQ = G.text('bs-qz__sub');                       // подпись во время вопроса: набор и сколько вопросов
        B.task(); const c0 = T().st; Z.run(7100); const c1 = T().st, on1 = !!(M.st && M.st().on);
        Z.run(16000); const c2 = S(), sub = G.text('bs-qz__sub');
        t('мандарин, куранты: 23:55 посреди перерыва — музыка стоп, «Бой курантов»; подпись — набор вопросов, как во время вопроса (' + [c0, c1, on1, c2.ph, sub] + ')',
            c0 === 'intro' && c1 === 'music' && on1 && c2.ph === 'pause' && !(M.st && M.st().on) && /^Новый год и зима · \d+ вопрос/.test(subQ) && sub === subQ);
    }
    // 2.5 экран закрыт другой активностью: в музыке — «Стоп!» не наступает, вернулись — музыка заново; в «Стоп!» и в задании (ревью B4) — часы
    // стоят (без «для всех» и конца 90 с за чужим экраном, без публикаций), вернулись — тот же шаг, часы заново
    {
        const Z = mkQuiz({ bs_quiz_task: 'mand', bs_quiz_n: '10' }), G = openQuiz(Z, 2), B = G.B, S = () => B.state(), T = () => S().task || {}, M = Z.Q.mel || {};
        B.task(); Z.run(7100); const p0 = T().st;
        G.scr.pause(); const off = !(M.st && M.st().on);
        Z.run(25000); const p1 = T().st;
        G.scr.start(); const p2 = T(), on = !!(M.st && M.st().on);
        t('мандарин: экран закрыт другим посреди музыки — «Стоп!» не наступает; вернулись — музыка заново (' + [p0, p1, p2.st, p2.ms, on] + ')', p0 === 'music' && off && p1 === 'music' && p2.st === 'music' && p2.ms >= 6000 && on === true);
        Z.run(1100); B.enter(); const c0 = T().st, n0 = tvPubs(Z).length;
        G.scr.pause(); Z.run(25000); const c1 = T().st, n1 = tvPubs(Z).length;
        G.scr.start(); const c2 = T().st; Z.run(19800); const c3 = T().st; Z.run(400); const c4 = T();
        t('мандарин: экран закрыт другим в «Стоп!» — задание для всех за чужим экраном не выбирается, телефонам не публикуем; вернулись — «Стоп!» и 20 с заново (' + [c0, c1, n1 - n0, c2, c3, c4.st + ':' + c4.kind] + ')',
            c0 === 'stop' && c1 === 'stop' && n1 === n0 && c2 === 'stop' && c3 === 'stop' && c4.st === 'task' && c4.kind === 'all');
        const n2 = tvPubs(Z).length;
        G.scr.pause(); Z.run(100000); const d1 = S(), n3 = tvPubs(Z).length;
        G.scr.start(); const d2 = T(); Z.run(89000); const d3 = S().ph; Z.run(2000); const d4 = S().ph;
        t('мандарин: экран закрыт другим в задании — 90 с за чужим экраном не кончаются, публикаций нет; вернулись — то же задание, 90 с заново (' + [d1.ph, d1.task && d1.task.done, n3 - n2, d2.text === c4.text, d3, d4] + ')',
            d1.ph === 'task' && d1.task && !d1.task.done && n3 === n2 && d2.st === 'task' && d2.text === c4.text && d3 === 'task' && d4 === 'q');
        t('мандарин: экран закрыт другим — без ошибок в коде экрана' + (Z.errs.length ? ' — ' + Z.errs[0] : ''), !Z.errs.length);
    }
    // 2.6 без звука: «Передавайте мандарин!» и «Стоп!» по часам ТВ (вспышка — классом корня)
    for (const [nm, store, audio] of [['bs_quiz_music=false', { bs_quiz_music: 'false' }, true], ['нет Web Audio', {}, false]]) {
        const Z = mkQuiz(Object.assign({ bs_quiz_task: 'mand', bs_quiz_n: '10' }, store), { audio }), G = openQuiz(Z, 2), B = G.B, T = () => B.state().task || {}, M = Z.Q.mel || {};
        B.task(); Z.run(7100); const n1 = T(), tk1 = G.text('bs-qz__tk'), pass = /bs-qz--mpass/.test(G.root.className), on = !!(M.st && M.st().on), h1 = G.text('bs-qz__hint');
        Z.run(Math.max(0, (n1.ms || 0) - 150)); const n2 = T().st; Z.run(100); const n3 = T().st, stop = /bs-qz--mstop/.test(G.root.className), pt = G.text('bs-qz__pt');
        t('мандарин без звука (' + nm + '): «Передавайте мандарин!» с анимацией, «Стоп!» по часам ТВ со вспышкой (' + [n1.st, n2, n3, h1] + ')',
            n1.st === 'music' && n1.ms >= 6000 && tk1 === 'Передавайте мандарин!' && pass && !on && h1 === 'ОК — «Стоп!» сразу' && n2 === 'music' && n3 === 'stop' && stop && pt === 'Стоп!' && !Z.errs.length);
    }
    // 2.7 голос: вступление, правило и стоп — заранее; голос, который не пришёл, музыку первого перерыва держит не дольше 12 с; задание —
    // одной фразой, на которой остановились
    {
        const Z = mkQuiz({ bs_quiz_task: 'mand', bs_quiz_n: '10', bs_yt_key: KEY }), G = openQuiz(Z, 3), B = G.B, T = () => B.state().task || {}, V = t2 => (Z.Q.voiceSt ? Z.Q.voiceSt(t2).st : '');
        const pre = [V(TS), V(RULE), V(STOP), V('Все молодцы! Дед Мороз дарит всем по двести очков!')];
        B.task(); Z.run(11900); const v1 = T().st; Z.run(200); const v2 = T().st;
        t('мандарин, голос: вступление, правило, «Стоп!» и «Все молодцы!» — заранее, с начала игры (' + pre + '); голос не пришёл — музыка первого перерыва через 12 с, не позже (' + [v1, v2] + ')',
            pre.every(x => x === 'load' || x === 'ok') && v1 === 'intro' && v2 === 'music');
        Z.run(1000); B.enter(); Z.run(100); B.move('left'); Z.run(100); B.move('right'); const a1 = T(); Z.run(100); B.move('right'); const a2 = T(); Z.run(700);
        const say = x => 'У кого мандарин — ' + x.charAt(0).toLowerCase() + x.slice(1);
        t('мандарин, голос: задание — «У кого мандарин — …» одной фразой, на которой остановились (через 0,6 с после нажатий); прежние не запрашиваются',
            a1.kind === 'adult' && a2.kind === 'adult' && a2.text !== a1.text && V(say(a2.text)) !== '' && V(say(a1.text)) === '');
    }
    // 2.8 «Рулетка» и «Выкл» — как раньше; «Выкл» — вся игра до итогов без единого перерыва (ревью U3: проверка, которая может упасть)
    {
        const Z = mkQuiz({ bs_quiz_task: '1', bs_quiz_n: '10' }), G = openQuiz(Z, 3), B = G.B, T = () => B.state().task || {};
        B.task(); const r0 = T(); Z.run(3500); const r1 = T();
        t('мандарин: «Рулетка» — прежнее «Задание Деда Мороза» (рулетка имён, без мандарина)', !r0.mand && r1.landed === true && !r1.mand && G.text('bs-qz__sub') === 'Задание Деда Мороза' && !/bs-qz--mand/.test(G.root.className) && !Z.errs.length);
        const Y = mkQuiz({ bs_quiz_task: 'false', bs_quiz_n: '10' }), GY = openQuiz(Y, 2);
        let task = false, iMax = 0, y = GY.B.state();
        for (let k = 0; k < 8000 && y.ph !== 'final'; k++) { Y.run(100); y = GY.B.state(); if (y.ph === 'task' || y.task) task = true; iMax = Math.max(iMax, y.i); }
        t('мандарин: «Выкл» — вся игра до итогов без перерывов (до вопроса ' + (iMax + 1) + ', ' + y.ph + ')', !task && iMax >= 7 && y.ph === 'final' && !Y.errs.length);
    }
    // 2.9 строка лобби «Задания гостям»: три значения по кругу, подсказки (при «Выкл» — что заданий нет, тестер T4)
    {
        const Z = mkQuiz({ bs_quiz_task: 'false' }, { audio: false }), G = openQuiz(Z, 0, false), B = G.B;
        for (let i = 0; i < 10 && B.state().area !== 'task'; i++) B.move(B.state().area === 'set' || B.state().area === 'num' || B.state().area === 'way' ? 'down' : 'up');
        const row = () => { const f = G.focus(); return { v: f && f.children[1] ? f.children[1].textContent : '', ls: Z.store.bs_quiz_task, hint: G.text('bs-qz__hint') }; };
        const r0 = row(); B.move('right'); const r1 = row(); B.move('right'); const r2 = row(); B.move('right'); const r3 = row(); B.move('left'); const r4 = row(); B.move('left'); const r5 = row(); B.enter(); const r6 = row();
        t('мандарин, лобби: «Задания гостям» — Выкл → Рулетка («1») → Мандарин («mand») → Выкл; влево — обратно; ОК — дальше по кругу (' + [r0, r1, r2, r3, r4, r5, r6].map(r => r.v + '=' + r.ls).join(' ') + ')',
            B.state().area === 'task' && r0.v === '‹ Выкл ›' && r1.v === '‹ Рулетка ›' && r1.ls === '1' && r2.v === '‹ Мандарин ›' && r2.ls === 'mand' && r3.v === '‹ Выкл ›' && r3.ls === 'false' &&
            r4.v === '‹ Мандарин ›' && r4.ls === 'mand' && r5.v === '‹ Рулетка ›' && r5.ls === '1' && r6.v === '‹ Мандарин ›' && r6.ls === 'mand');
        t('мандарин, лобби: подсказки строки — что за игра, при «Выкл» — что заданий нет (' + [r0.hint, r1.hint, r2.hint].join(' | ') + ')',
            r0.hint === 'Без заданий — вопросы идут подряд · влево и вправо — выбрать' && /Рулетка выбирает гостя/.test(r1.hint) && /Мандарин по кругу под музыку, на «Стоп!» — задание/.test(r2.hint) && [r0, r1, r2].every(r => / · влево и вправо — выбрать$/.test(r.hint)));
    }
    // 2.10 заставка Lampa (ревью B1, тестер T2): в «Викторине» отвечают с телефонов, пульт молчит — заставка закрывала игру, куранты и QR, а ОК,
    // который её снимал, доходил до игры (ядро снимает её на keydown, а ОК берёт на keyup)
    {
        const Z = mkQuiz({ bs_quiz_task: 'mand', bs_quiz_n: '10' }), G = openQuiz(Z, 2, false), B = G.B, S = () => B.state(), sv = Z.sv;
        const l0 = sv.resets.length; Z.run(61000); const lob = sv.resets.length - l0;
        for (let i = 0; i < 14 && S().area !== 'start'; i++) B.move('down');
        sv.api.show(); B.join({ pid: 'p7abcdefg', n: 'Дедушка', c: 5 }); const wake = { worked: sv.worked, stops: sv.stops };
        B.enter(); const a0 = S().ph;                                 // ОК, что снял заставку (keyup), — не «Начать игру»
        Z.run(900); sv.api.stopSlideshow();                           // stop без заставки (Controller.toggle('content')) — ОК следом принимается
        const gs = Z.now(); B.enter(); Z.run(300); const a1 = S().ph;
        const r0 = sv.resets.length; B.join({ pid: 'p8abcdefg', n: 'Дядя', c: 6 }); const r1 = sv.resets.length;   // заставки нет — вход телефона сбрасывает её таймер
        Z.run(150000); const rs = sv.resets.filter(x => x >= gs), gaps = [];
        for (let i = 1; i < rs.length; i++) gaps.push(rs[i] - rs[i - 1]);
        t('мандарин, заставка: в лобби без игры таймер заставки не трогаем (' + lob + '); вход телефона будит экран (' + JSON.stringify(wake) + '), ОК, что снял заставку, — не «Начать игру», а после stop без заставки — да (' + [a0, a1] + ')',
            lob === 0 && wake.worked === false && wake.stops === 1 && a0 === 'lobby' && a1 === 'q' && r1 === r0 + 1);
        t('мандарин, заставка: пока идёт игра — её таймер сброшен с начала игры и не реже раза в 30 с (сбросов ' + rs.length + ', первый через ' + (rs.length ? rs[0] - gs : '?') + ' мс, пауза до ' + (gaps.length ? Math.max(...gaps) : '?') + ' мс)',
            rs.length >= 5 && rs[0] === gs && gaps.every(g => g <= 30000) && !Z.errs.length);
    }
    {   // задание «Горячего мандарина»: заставку сняли ОК — этот ОК не «молодцы»; следующий, через 0,9 с, — да; экран закрыт другим — таймер
        // заставки не наш; закрыли экран — подписка на заставку снята
        const Z = mkQuiz({ bs_quiz_task: 'mand', bs_quiz_n: '10' }), G = openQuiz(Z, 2), B = G.B, S = () => B.state(), T = () => S().task || {}, sv = Z.sv;
        B.task(); Z.run(1100); B.enter(); Z.run(1100); B.enter(); B.move('left'); Z.run(1600); const k_ = T();
        sv.api.show(); Z.run(2000); sv.api.stopSlideshow(); Z.run(150); B.enter(); const k0 = !!T().done;   // ядро: заставку снимает keydown ОК, сам ОК — на keyup
        Z.run(900); B.enter(); const k1 = !!T().done;
        t('мандарин, заставка: ОК, что снял заставку над заданием, — не «молодцы, всем +200»; следующий ОК — да (' + [k_.st, k0, k1] + ')', k_.st === 'task' && k0 === false && k1 === true);
        G.scr.pause(); const rp = sv.resets.length; Z.run(120000); const rp2 = sv.resets.length;
        G.scr.start(); Z.run(31000); const rp3 = sv.resets.length;
        G.scr.destroy(); const left = (sv.l.stop || []).length;
        t('мандарин, заставка: экран закрыт другим — не сбрасываем (' + (rp2 - rp) + '), вернулись — снова (' + (rp3 - rp2) + '); закрыли экран — подписка снята (' + left + ')',
            rp2 === rp && rp3 > rp2 && left === 0 && !Z.errs.length);
    }
    // 2.11 звук уснул посреди музыки (ревью B7c): мотив кончился — подсказка не обещает «остановить музыку»
    {
        const Z = mkQuiz({ bs_quiz_task: 'mand', bs_quiz_n: '10' }), G = openQuiz(Z, 2), B = G.B, T = () => B.state().task || {};
        B.task(); Z.run(7100); const h1 = G.text('bs-qz__hint'), s1 = T().st;
        Z.F.st.state = 'suspended'; Z.run(1500); const h2 = G.text('bs-qz__hint'); Z.F.st.state = 'running';
        t('мандарин: звук уснул посреди музыки — подсказка «ОК — «Стоп!» сразу», а не «остановить музыку» (' + [s1, h1, h2] + ')', s1 === 'music' && h1 === 'ОК — остановить музыку' && h2 === 'ОК — «Стоп!» сразу');
    }
    // 2.12 ведущий и мотив не спорят (ревью B:gap4, U:gap4, T:gap1): ОК во вступлении — музыка сразу, ведущий замолкает; ведущий ещё
    // говорит, а музыка началась (вступление длиннее 4 с, правило — 12 с) — мотив под ним тише и снова громко, когда он договорил
    {
        const Z = mkQuiz({ bs_quiz_task: 'mand', bs_quiz_n: '10', bs_yt_key: KEY }), G = openQuiz(Z, 2), B = G.B, T = () => B.state().task || {}, V = Z.Q.voice, M = Z.Q.mel;
        V.fake(TS); V.fake(RULE);
        B.task(); const a0 = Z.audios[Z.audios.length - 1], a0src = a0 && a0.src;
        Z.run(1100); B.enter(); const s1 = T().st, cut = !!a0 && a0.paused === true, on1 = M.st().on, n1 = Z.audios.length;
        Z.run(300); const n2 = Z.audios.length;
        t('мандарин, голос: ОК во вступлении — музыка сразу, ведущий замолкает (вступление и правило поверх мотива не звучат) (' + [s1, cut, on1, n2 - n1] + ')',
            /Горячий мандарин/.test(a0src || '') && s1 === 'music' && cut && on1 === true && n2 === n1 && !Z.errs.length);
    }
    {
        const Z = mkQuiz({ bs_quiz_task: 'mand', bs_quiz_n: '10', bs_yt_key: KEY }), G = openQuiz(Z, 2), B = G.B, T = () => B.state().task || {}, V = Z.Q.voice, M = Z.Q.mel;
        V.fake(TS); V.fake(RULE);
        B.task(); const a0 = Z.audios[Z.audios.length - 1];
        Z.run(12100); const d1 = T().st, A = M.audio(), tg = () => (A && A.tg ? A.tg.g.gain : null), g0 = tg() ? tg().value : -1, g1 = tg() ? tg().target : -1;
        if (a0 && a0.onended) a0.onended();
        Z.run(1200); const g2 = tg() ? tg().target : -1, QT = M.QT || 0.32, DK = Z.Q.mand.DUCK;
        t('мандарин, голос: ведущий ещё говорит, а музыка началась (12 с) — мотив сразу тише (' + [g0, g1].join('/') + '), договорил — снова громко (' + g2 + ')',
            d1 === 'music' && typeof DK === 'number' && DK > 0 && DK < 0.5 && Math.abs(g0 - QT * DK) < 1e-9 && Math.abs(g1 - QT * DK) < 1e-9 && Math.abs(g2 - QT) < 1e-9 && !Z.errs.length);
    }
    // 2.13 впрок (ревью T:gap6, B7a, B7b): перед первым перерывом — вступление, правило, потом «Стоп!»; с начала перерыва — задание для всех
    // (его берут ОК в «Стоп!» и 20 с без нажатий) и стишок
    {
        const Z = mkQuiz({ bs_quiz_task: 'mand', bs_quiz_n: '10', bs_yt_key: KEY }), G = openQuiz(Z, 3), B = G.B, S = () => B.state(), T = () => S().task || {}, V = Z.Q.voice;
        for (let k = 0; k < 3000; k++) { const x = S(); if (x.ph === 'rev' && x.i === 2) break; if (x.ph === 'rev') B.enter(); Z.run(100); }   // ответы — сразу дальше (ОК)
        const tq = V.tq ? V.tq() : [], iH = tq.indexOf(TS), iR = tq.indexOf(RULE), iS = tq.indexOf(STOP);
        t('мандарин, впрок: перед первым перерывом в очереди — вступление, правило, потом «Стоп!» (' + [S().ph + ':' + S().i, iH, iR, iS] + ')', S().ph === 'rev' && iH >= 0 && iR > iH && iS > iR);
        for (let k = 0; k < 600 && S().ph !== 'task'; k++) Z.run(100);
        const k0 = V.keys ? V.keys() : [], allPre = k0.filter(x => x.indexOf('Дорогие гости! ') === 0), poemPre = k0.indexOf('У кого мандарин — прочитай Деду Морозу стишок!') >= 0;
        for (let k = 0; k < 300 && T().st !== 'stop'; k++) Z.run(100);
        Z.run(1100); B.enter(); const ta = T();
        t('мандарин, впрок: с начала перерыва озвучиваются задание для всех и стишок; ОК в «Стоп!» — то самое задание для всех (' + JSON.stringify([allPre, poemPre, ta.kind, ta.text]) + ')',
            allPre.length === 1 && poemPre && ta.kind === 'all' && allPre[0] === 'Дорогие гости! ' + ta.text && !Z.errs.length);
    }
};
