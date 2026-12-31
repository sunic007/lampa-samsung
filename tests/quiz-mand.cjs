'use strict';
/* «Горячий мандарин» (78-quiz.js; владелец 2026-12-31: «Нужно больше идей для игр кроме викторины — что ещё для гостей»): второй вид
 * перерыва для гостей вместо рулетки. Строка лобби «Задания гостям»: Выкл · Рулетка · Мандарин (bs_quiz_task: 'false' / '1' или пусто /
 * 'mand'). Вступление → весёлый мотив из QZ_MEL по кругу 6–20 с наугад → «Стоп! У кого мандарин?» → задание (влево — малышу, вправо —
 * взрослому, ОК — для всех; 20 с без нажатий — для всех) → ОК — всем по +200; 90 с без ОК — дальше без очков.
 * Здесь: чистые помощники (BSStream._quiz.mand, _quiz.task.mode/next) и весь ход перерыва на своих часах — настоящий экран викторины
 * на маленьком DOM, комната через интернет (ntfy — заглушка XMLHttpRequest), звук — заглушка Web Audio. В браузере —
 * tests/browser-smoke.mjs --quiz-mand. Подключается из tests/run.cjs: require('./quiz-mand.cjs')(t). */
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

/** bsstream.js в своей песочнице: часы (Date, таймеры) — свои, DOM — маленький, Lampa — заглушки, ntfy — отвечает 200. */
function mkQuiz(store, opt) {
    opt = opt || {};
    const RD = Date, base = opt.at || new RD(2026, 11, 31, 19, 0, 0).getTime();
    let now = base, tid = 0, seed = opt.seed || 7;
    const tm = [], xhr = [], sel = [], errs = [], F = opt.audio === false ? null : fakeAC();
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
    const ls = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
    const FD = function (...a) { return a.length ? new RD(...a) : new RD(now); };
    FD.now = () => now; FD.prototype = RD.prototype; FD.UTC = RD.UTC; FD.parse = RD.parse;
    const Lampa = { Utils: { qrcode() {} }, Noty: { show() {} }, Controller: { add() {}, toggle() {} }, Select: { show: o => sel.push(o), close() {} },
        Activity: { all: () => [], backward() {}, active: () => null, push() {} }, Modal: { open() {}, close() {} },
        Storage: { field: () => null, listener: { follow() {}, remove() {} } }, Listener: { follow() {}, remove() {} } };
    const w = { localStorage: ls, appready: false, innerWidth: 1920, innerHeight: 1080, addEventListener() {}, removeEventListener() {},
        crypto: { getRandomValues: a => { for (let i = 0; i < a.length; i++) { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; a[i] = seed >>> 8; } return a; } } };
    if (F) w.AudioContext = F.AC;
    const ctx = { window: w, document, Lampa, $: x => [x], XMLHttpRequest: X, Node: function () {}, navigator: { userAgent: 'test', onLine: true }, location: { reload() {} },
        setTimeout: (f, ms) => setT(f, ms), clearTimeout: clrT, setInterval: (f, ms) => setT(f, ms, true), clearInterval: clrT,
        console: { log() {}, warn() {}, error() {} }, JSON, Math, Date: FD, Infinity, String, Array, Object, Number, Promise, parseInt, parseFloat, isNaN,
        encodeURIComponent, decodeURIComponent, unescape, escape };
    ctx.Node.prototype = { appendChild() {} };
    w.window = w;
    vm.createContext(ctx);
    vm.runInContext(fs.readFileSync(path.join(SRC, 'bsstream.js'), 'utf8') + ';this.M=BSStream;', ctx);
    return { M: ctx.M, Q: ctx.M._quiz || {}, store, run, xhr, sel, errs, F, now: () => now };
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
        // по кругу: мотив повторён целиком (мелодия и бас), не короче нужного, своё имя (журнал «mel» не путается с вопросами-мелодиями)
        const dur = m => { let b = 0; for (let i = 1; i < m.n.length; i += 2) b += m.n[i]; return b * 60 / m.bpm; };
        const lp = ML.map(m => { const o = MD.loop(m, 20), k = o.n.length / m.n.length;
            return { id: m.id, ok: Number.isInteger(k) && k >= 1 && dur(o) >= 20 && dur(o) < 20 + dur(m) + 1e-9 && o.n.join() === Array(k).fill(m.n.join()).join() &&
                (!m.b || o.b.join() === Array(k).fill(m.b.join()).join()) && o.bpm === m.bpm && o.id === 'mand-' + m.id }; });
        t('мандарин: мотив по кругу — целиком (мелодия и бас), не короче нужного, имя «mand-…»' + (lp.some(x => !x.ok) ? ' — ' + lp.filter(x => !x.ok).map(x => x.id).join() : ''), lp.every(x => x.ok));
        t('мандарин: без звука (Web Audio нет) музыка не играет — 0', MD.play(ML[0], 10) === 0);
        t('мандарин: шаги — читать вступление 3 с, голос держит не дольше 4 с, «Стоп!» без нажатий 20 с, защита пульта 1 с',
            MD.READ === 3000 && MD.INTRO === 4000 && MD.STOP === 20000 && MD.GUARD === 1000);
    }

    /* ---- 2. ход перерыва на своих часах ---- */
    const TS = 'Ого-го! Горячий мандарин! Передавайте мандарин по кругу!';
    // 2.1 перерыв целиком сам: вступление → музыка → «Стоп!» → 20 с — для всех → 90 с — дальше без очков; таблица телефонам, пульс ≤ 30 с
    {
        const Z = mkQuiz({ bs_quiz_task: 'mand', bs_quiz_n: '10' }), G = openQuiz(Z, 4), B = G.B, S = () => B.state(), T = () => S().task || {};
        const M = Z.Q.mel || {}, mst = () => (typeof M.st === 'function' ? M.st() : {});
        const q0 = S().ph;
        if (Z.Q.voice) Z.Q.voice.trace(true);
        const p0 = Z.xhr.length, ok = B.task && B.task(), t0 = Z.now();
        const in1 = { st: T().st, mand: T().mand, pt: G.text('bs-qz__pt'), tk: G.text('bs-qz__tk'), sub: G.text('bs-qz__sub'), mand2: /bs-qz--mand/.test(G.root.className), quiet: mst().quiet };
        t('мандарин, ход: «Мандарин» в лобби — перерыв «Горячий мандарин»: «Горячий мандарин!» / «Передавайте мандарин по кругу!», фон в тишину (' + JSON.stringify(in1) + ')',
            q0 === 'q' && ok === true && in1.mand === true && in1.st === 'intro' && in1.pt === 'Горячий мандарин!' && in1.tk === 'Передавайте мандарин по кругу!' && in1.sub === 'Горячий мандарин' && in1.mand2 && in1.quiet === true);
        Z.run(2900); const s29 = T().st; Z.run(200); const s31 = T().st;
        const ms = T().ms, m1 = mst(), A = M.audio ? M.audio() : null, trM = Z.Q.voice ? Z.Q.voice.trace().filter(x => x.ev === 'mel').map(x => x.x) : [];
        const mu = { pt: G.text('bs-qz__pt'), tk: G.text('bs-qz__tk'), hint: G.text('bs-qz__hint'), pass: /bs-qz--mpass/.test(G.root.className) };
        t('мандарин, ход: без голоса музыка через 3 с (' + s29 + ' → ' + s31 + '), 6–20 с наугад (' + ms + '), весёлый мотив по кругу своей шиной (' + m1.id + '), фон молчит; «Передавайте мандарин!» без отсчёта',
            s29 === 'intro' && s31 === 'music' && ms >= 6000 && ms <= 20000 && m1.on === true && /^mand-(merry|elka|oda)$/.test(m1.id || '') && trM.length === 1 && trM[0] === m1.id &&
            !!A && A.mu.gain.value === 0 && mu.tk === 'Передавайте мандарин!' && mu.pass && mu.hint === 'ОК — остановить музыку' && !/\d/.test(mu.pt + mu.tk + mu.hint));
        Z.run(ms - 150); const sB = T().st; Z.run(100); const sA = T().st, m2 = mst();
        const so = { pt: G.text('bs-qz__pt'), tk: G.text('bs-qz__tk'), hint: G.text('bs-qz__hint'), stop: /bs-qz--mstop/.test(G.root.className), melT: A && A.mel.gain.target, bedT: A && A.bed.gain.target };
        t('мандарин, ход: музыка ровно столько (' + sB + ' → ' + sA + '), резкий стоп: мотив оборван, фон молчит; «Стоп!» / «У кого мандарин?», подсказка влево / вправо / ОК (' + JSON.stringify(so) + ')',
            sB === 'music' && sA === 'stop' && m2.on === false && m2.quiet === true && so.melT === 0 && so.bedT === 0 && so.pt === 'Стоп!' && so.tk === 'У кого мандарин?' && so.stop &&
            so.hint === 'Влево — задание малышу · вправо — задание взрослому · ОК — задание для всех');
        Z.run(20000 - 150); const s1 = T().st; Z.run(300); const s2 = T();
        const ta = { pt: G.text('bs-qz__pt'), tk: G.text('bs-qz__tk'), hint: G.text('bs-qz__hint') };
        t('мандарин, ход: «Стоп!» 20 с без нажатий — задание для всех: «Дорогие гости!» и текст из списка «для всех» (' + JSON.stringify([s1, s2.kind, ta]) + ')',
            s1 === 'stop' && s2.st === 'task' && s2.kind === 'all' && L.all.indexOf(s2.text) >= 0 && ta.pt === 'Дорогие гости!' && ta.tk === s2.text &&
            ta.hint === 'ОК — молодцы, всем +200 · вправо — другое задание · влево — задание малышу');
        const sc0 = S().scores.map(x => x.s).join();
        Z.run(90000 - 150 - 1500); const s3 = S(), h3 = G.text('bs-qz__hint'); Z.run(2500); const s4 = S();
        t('мандарин, ход: задание 90 с без ОК — дальше вопрос без очков (' + sc0 + ' → ' + s4.scores.map(x => x.s).join() + '); в конце — «дальше через N с»; фон снова звучит',
            s3.ph === 'task' && s3.task && !s3.task.done && / · дальше через \d+ с$/.test(h3) && s4.ph === 'q' && s4.scores.map(x => x.s).join() === sc0 && mst().quiet === false && !!A && A.mel.gain.target > 0);
        // телефоны весь перерыв видят таблицу; ТВ публикует через интернет не реже раза в 30 с (без вестей 60 с — «Нет связи с телевизором»)
        const pubs = Z.xhr.slice(p0).filter(x => x.m === 'POST' && /-tv$/.test(x.u)).map(x => { let o = null; try { o = JSON.parse(x.b); } catch (e) {} return { at: x.at, ph: o && o.st ? o.st.ph : '?' }; });
        const iq = pubs.findIndex(x => x.ph === 'q'), br = iq < 0 ? pubs : pubs.slice(0, iq + 1), gaps = [];
        for (let i = 1; i < br.length; i++) gaps.push(br[i].at - br[i - 1].at);
        t('мандарин, ход: телефоны весь перерыв видят таблицу, ТВ публикует не реже раза в 30 с (публикаций ' + br.length + ', пауза до ' + (gaps.length ? Math.max(...gaps) : '?') + ' мс, перерыв ' + (iq > 0 ? br[iq].at - t0 : '?') + ' мс)',
            iq >= 4 && br[0].at === t0 && br.slice(0, iq).every(x => x.ph === 'board') && gaps.every(g => g <= 30000));
        t('мандарин, ход: без ошибок в коде экрана' + (Z.errs.length ? ' — ' + Z.errs[0] : ''), !Z.errs.length);
    }
    // 2.2 пульт: ОК во вступлении и в музыке, защиты, влево / вправо, стишок раз за вечер, ОК — всем +200, «Всем по +200 очков!» ≥ 3,5 с
    {
        const Z = mkQuiz({ bs_quiz_task: 'mand', bs_quiz_n: '10' }), G = openQuiz(Z, 4), B = G.B, S = () => B.state(), T = () => S().task || {}, M = Z.Q.mel || {};
        const on = () => !!(typeof M.st === 'function' && M.st().on);
        B.task(); B.enter(); const m1 = T().st;
        Z.run(100); B.enter(); const m2 = T().st;
        Z.run(1000); B.enter(); const m3 = T().st, on3 = on();
        t('мандарин, пульт: ОК во вступлении — музыка сразу; ОК в первую секунду музыки — нет (дребезг); потом ОК — стоп сразу (' + [m1, m2, m3, on3] + ')',
            m1 === 'music' && m2 === 'music' && m3 === 'stop' && on3 === false);
        B.move('left'); const k0 = T().st;
        Z.run(1100); B.move('left'); const k1 = T(), d1 = { pt: G.text('bs-qz__pt'), tk: G.text('bs-qz__tk'), hint: G.text('bs-qz__hint') };
        t('мандарин, пульт: «Стоп!» первую секунду нажатий не берёт; влево — задание малышу, первое детское за вечер — стишок: «У кого мандарин —» / «прочитай Деду Морозу стишок!» (' + JSON.stringify([k0, k1.kind, d1]) + ')',
            k0 === 'stop' && k1.st === 'task' && k1.kind === 'kid' && k1.text === 'Прочитай Деду Морозу стишок!' && d1.pt === 'У кого мандарин —' && d1.tk === 'прочитай Деду Морозу стишок!' &&
            d1.hint === 'ОК — молодцы, всем +200 · вправо — другое задание · влево — задание взрослому' && Z.store.bs_quiz_poem === '2026-12-31');
        B.move('right'); const k2 = T(); B.move('left'); const k3 = T(); B.move('left'); const k4 = T(); B.move('right'); const k5 = T();
        t('мандарин, пульт: вправо — другое задание того же вида, влево — другого (малыш ↔ взрослый); стишок второй раз за вечер не выпадает (' + [k2.kind, k3.kind, k4.kind, k5.kind] + ')',
            k2.kind === 'kid' && k2.text !== k1.text && L.kid.indexOf(k2.text) > 0 && k3.kind === 'adult' && L.adult.indexOf(k3.text) >= 0 && k4.kind === 'kid' && L.kid.indexOf(k4.text) > 0 &&
            k5.kind === 'kid' && k5.text !== k4.text && L.kid.indexOf(k5.text) > 0);
        const sc0 = S().scores.map(x => x.s);
        B.enter(); const e0 = !!T().done;
        Z.run(1600); B.enter(); const e1 = T(), sc1 = S().scores.map(x => x.s), d2 = { tk: G.text('bs-qz__tk'), hint: G.text('bs-qz__hint') };
        Z.run(80); B.enter(); const e2 = S().ph;
        t('мандарин, пульт: ОК в первые 1,5 с после смены задания — не засчитано; потом ОК — всем по +200 (' + sc0 + ' → ' + sc1 + '), «Всем по +200 очков!»; дребезг ОК итог не пропускает',
            e0 === false && e1.done === true && sc1.length === 4 && sc1.every((s, i) => s === sc0[i] + 200) && d2.tk === 'Всем по +200 очков!' && d2.hint === 'ОК — следующий вопрос' && e2 === 'task');
        Z.run(3300); const f1 = S().ph; Z.run(400); const f2 = S().ph;
        t('мандарин, пульт: «Всем по +200 очков!» — не меньше 3,5 с, потом следующий вопрос (' + f1 + ' → ' + f2 + ')', f1 === 'task' && f2 === 'q');
        // второй перерыв той же игры: ОК в «Стоп!» — для всех; ОК после итога через 1,3 с — следующий вопрос сразу
        B.task(); B.enter(); Z.run(1100); B.enter(); Z.run(1100); B.enter(); const g1 = T();
        Z.run(1600); B.enter(); Z.run(1300); B.enter(); const g2 = S().ph;
        t('мандарин, пульт: ОК в «Стоп!» — задание для всех; ОК после «Всем по +200 очков!» (1,3 с) — следующий вопрос сразу (' + [g1.kind, g2] + ')', g1.st === 'task' && g1.kind === 'all' && g2 === 'q');
        t('мандарин, пульт: без ошибок в коде экрана' + (Z.errs.length ? ' — ' + Z.errs[0] : ''), !Z.errs.length);
    }
    // 2.3 пауза («Назад»): в музыке — стоят музыка и «Стоп!», «Продолжить» — музыка заново; в «Стоп!» и в задании — как у рулетки
    {
        const Z = mkQuiz({ bs_quiz_task: 'mand', bs_quiz_n: '10' }), G = openQuiz(Z, 3), B = G.B, S = () => B.state(), T = () => S().task || {}, M = Z.Q.mel || {};
        const mst = () => (typeof M.st === 'function' ? M.st() : {});
        if (Z.Q.voice) Z.Q.voice.trace(true);
        B.task(); Z.run(3100); const ms1 = T().ms, on1 = mst().on;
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
        t('мандарин, пауза: «Закончить» посреди музыки — лобби, мотив стоп, тишина фона снята', on4 === true && L1.ph === 'lobby' && mst().on === false && mst().quiet === false);
        t('мандарин, пауза: без ошибок в коде экрана' + (Z.errs.length ? ' — ' + Z.errs[0] : ''), !Z.errs.length);
    }
    // 2.4 куранты (31 декабря, 23:55) посреди перерыва — музыка стоп, бой курантов
    {
        const Z = mkQuiz({ bs_quiz_task: 'mand', bs_quiz_n: '10' }, { at: new Date(2026, 11, 31, 23, 54, 40).getTime() }), G = openQuiz(Z, 2), B = G.B, S = () => B.state(), T = () => S().task || {}, M = Z.Q.mel || {};
        B.task(); const c0 = T().st; Z.run(3100); const c1 = T().st, on1 = !!(M.st && M.st().on);
        Z.run(20000); const c2 = S();
        t('мандарин, куранты: 23:55 посреди перерыва — музыка стоп, «Бой курантов» (' + [c0, c1, on1, c2.ph] + ')', c0 === 'intro' && c1 === 'music' && on1 && c2.ph === 'pause' && !(M.st && M.st().on));
    }
    // 2.5 экран закрыт другой активностью посреди музыки — «Стоп!» не наступает; вернулись — музыка заново
    {
        const Z = mkQuiz({ bs_quiz_task: 'mand', bs_quiz_n: '10' }), G = openQuiz(Z, 2), B = G.B, T = () => B.state().task || {}, M = Z.Q.mel || {};
        B.task(); Z.run(3100); const p0 = T().st;
        G.scr.pause(); const off = !(M.st && M.st().on);
        Z.run(25000); const p1 = T().st;
        G.scr.start(); const p2 = T(), on = !!(M.st && M.st().on);
        t('мандарин: экран закрыт другим посреди музыки — «Стоп!» не наступает; вернулись — музыка заново (' + [p0, p1, p2.st, p2.ms, on] + ')', p0 === 'music' && off && p1 === 'music' && p2.st === 'music' && p2.ms >= 6000 && on === true);
    }
    // 2.6 без звука: «Передавайте мандарин!» и «Стоп!» по часам ТВ (вспышка — классом корня)
    for (const [nm, store, audio] of [['bs_quiz_music=false', { bs_quiz_music: 'false' }, true], ['нет Web Audio', {}, false]]) {
        const Z = mkQuiz(Object.assign({ bs_quiz_task: 'mand', bs_quiz_n: '10' }, store), { audio }), G = openQuiz(Z, 2), B = G.B, T = () => B.state().task || {}, M = Z.Q.mel || {};
        B.task(); Z.run(3100); const n1 = T(), tk1 = G.text('bs-qz__tk'), pass = /bs-qz--mpass/.test(G.root.className), on = !!(M.st && M.st().on);
        Z.run(Math.max(0, (n1.ms || 0) - 150)); const n2 = T().st; Z.run(100); const n3 = T().st, stop = /bs-qz--mstop/.test(G.root.className), pt = G.text('bs-qz__pt');
        t('мандарин без звука (' + nm + '): «Передавайте мандарин!» с анимацией, «Стоп!» по часам ТВ со вспышкой (' + [n1.st, n2, n3] + ')',
            n1.st === 'music' && n1.ms >= 6000 && tk1 === 'Передавайте мандарин!' && pass && !on && n2 === 'music' && n3 === 'stop' && stop && pt === 'Стоп!' && !Z.errs.length);
    }
    // 2.7 голос: вступление и стоп — заранее; голос, который не пришёл, музыку держит не дольше 4 с; задание — одной фразой, на которой остановились
    {
        const KEY = 'AIzaUnitFakeKey0123456789abcdefghijk';
        const Z = mkQuiz({ bs_quiz_task: 'mand', bs_quiz_n: '10', bs_yt_key: KEY }), G = openQuiz(Z, 3), B = G.B, T = () => B.state().task || {}, V = t2 => (Z.Q.voiceSt ? Z.Q.voiceSt(t2).st : '');
        const pre = [V(TS), V('Стоп! У кого мандарин?'), V('Все молодцы! Дед Мороз дарит всем по двести очков!')];
        B.task(); Z.run(3900); const v1 = T().st; Z.run(200); const v2 = T().st;
        t('мандарин, голос: вступление, «Стоп!» и «Все молодцы!» — заранее, с начала игры (' + pre + '); голос не пришёл — музыка через 4 с, не позже (' + [v1, v2] + ')',
            pre.every(x => x === 'load' || x === 'ok') && v1 === 'intro' && v2 === 'music');
        B.enter(); Z.run(1100); B.enter(); Z.run(1100); B.move('right'); Z.run(100); B.move('right'); const a1 = T(); Z.run(100); B.move('left'); const a2 = T(); Z.run(700);
        const say = x => 'У кого мандарин — ' + x.charAt(0).toLowerCase() + x.slice(1);
        t('мандарин, голос: задание — «У кого мандарин — …» одной фразой, на которой остановились (через 0,6 с после нажатий); прежние не запрашиваются',
            a2.kind === 'kid' && V(say(a2.text)) !== '' && V(say(a1.text)) === '' && a1.kind === 'adult');
    }
    // 2.8 «Рулетка» и «Выкл» — как раньше
    {
        const Z = mkQuiz({ bs_quiz_task: '1', bs_quiz_n: '10' }), G = openQuiz(Z, 3), B = G.B, T = () => B.state().task || {};
        B.task(); const r0 = T(); Z.run(3500); const r1 = T();
        t('мандарин: «Рулетка» — прежнее «Задание Деда Мороза» (рулетка имён, без мандарина)', !r0.mand && r1.landed === true && !r1.mand && G.text('bs-qz__sub') === 'Задание Деда Мороза' && !/bs-qz--mand/.test(G.root.className) && !Z.errs.length);
        const Y = mkQuiz({ bs_quiz_task: 'false', bs_quiz_n: '10' }), GY = openQuiz(Y, 2);
        Y.run(60000); const y = GY.B.state();
        t('мандарин: «Выкл» — перерывов нет (вопросы идут)', y.ph !== 'task' && !y.task);
    }
    // 2.9 строка лобби «Задания гостям»: три значения по кругу, подсказки
    {
        const Z = mkQuiz({ bs_quiz_task: 'false' }, { audio: false }), G = openQuiz(Z, 0, false), B = G.B;
        for (let i = 0; i < 10 && B.state().area !== 'task'; i++) B.move(B.state().area === 'set' || B.state().area === 'num' || B.state().area === 'way' ? 'down' : 'up');
        const row = () => { const f = G.focus(); return { v: f && f.children[1] ? f.children[1].textContent : '', ls: Z.store.bs_quiz_task, hint: G.text('bs-qz__hint') }; };
        const r0 = row(); B.move('right'); const r1 = row(); B.move('right'); const r2 = row(); B.move('right'); const r3 = row(); B.move('left'); const r4 = row(); B.move('left'); const r5 = row(); B.enter(); const r6 = row();
        t('мандарин, лобби: «Задания гостям» — Выкл → Рулетка («1») → Мандарин («mand») → Выкл; влево — обратно; ОК — дальше по кругу (' + [r0, r1, r2, r3, r4, r5, r6].map(r => r.v + '=' + r.ls).join(' ') + ')',
            B.state().area === 'task' && r0.v === '‹ Выкл ›' && r1.v === '‹ Рулетка ›' && r1.ls === '1' && r2.v === '‹ Мандарин ›' && r2.ls === 'mand' && r3.v === '‹ Выкл ›' && r3.ls === 'false' &&
            r4.v === '‹ Мандарин ›' && r4.ls === 'mand' && r5.v === '‹ Рулетка ›' && r5.ls === '1' && r6.v === '‹ Мандарин ›' && r6.ls === 'mand');
        t('мандарин, лобби: подсказки строки — что за игра (' + [r0.hint, r1.hint, r2.hint].join(' | ') + ')',
            /Дед Мороз даёт задания гостям/.test(r0.hint) && /Рулетка выбирает гостя/.test(r1.hint) && /Мандарин по кругу под музыку, на «Стоп!» — задание/.test(r2.hint) && [r0, r1, r2].every(r => / · влево и вправо — выбрать$/.test(r.hint)));
    }
};
