'use strict';
/* «Викторина» через интернет (78-quiz.js, quiz.html): проверка сообщений телефона, честное время, лимиты, размер
 * сообщения ТВ, одна страница телефона в трёх местах. Без сети и без браузера. Подключается из tests/run.cjs. */
const fs = require('fs'), vm = require('vm'), path = require('path'), assert = require('assert');
const SRC = path.join(__dirname, '..', 'src');

function load(store) {
    const ls = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
    const w = { localStorage: ls, appready: false };
    const ctx = { window: w, XMLHttpRequest: function () {}, Node: function () {}, document: { hidden: false, addEventListener() {} },
        navigator: { userAgent: 'test', onLine: true }, location: { reload() {} }, setTimeout: () => 0, setInterval: () => 0, clearTimeout() {}, clearInterval() {},
        console: { log() {}, warn() {}, error() {} }, JSON, Math, Date, Infinity, String, Array, Object, Number, Promise, parseInt, parseFloat, isNaN, encodeURIComponent, unescape };
    ctx.XMLHttpRequest.prototype = { open() {}, send() {}, setRequestHeader() {} }; ctx.Node.prototype = { appendChild() {} };
    w.window = w; vm.createContext(ctx);
    vm.runInContext(fs.readFileSync(path.join(SRC, 'bsstream.js'), 'utf8') + ';this.M=BSStream;', ctx);
    return ctx.M;
}

const store = {}, M = load(store), N = M._quiz && M._quiz.net;
assert(N && typeof N.parse === 'function', 'викторина через интернет: помощники есть (BSStream._quiz.net)');
const J = o => JSON.stringify(o);
const join = Object.assign.bind(null, {}, { k: 'qz1', e: 'join', p: 'abcd1234ef', s: 'k'.repeat(20), n: '  Мадина  ', c: 2, kid: true });
const ans = Object.assign.bind(null, {}, { k: 'qz1', e: 'ans', p: 'abcd1234ef', s: 'k'.repeat(20), q: 3, a: 1, ms: 1800 });

// вход: имя чистится, номер и ключ строго по шаблону, цвет 0..7, «Ребёнок» — только boolean
let r = N.parse(J(join()));
assert(r && r.e === 'join' && r.pid === 'abcd1234ef' && r.tok === 'k'.repeat(20) && r.n === 'Мадина' && r.c === 2 && r.kid === true, 'вход принят, имя без пробелов по краям');
assert.strictEqual(N.parse(J(join({ c: undefined }))).c, -1, 'без цвета — любой свободный');
assert.strictEqual(N.parse(J(join({ n: '<b>Ив&ан</b>"' }))).n, 'bИван/b', 'знаки разметки из имени убраны (на экране — текстом)');
assert.strictEqual(N.parse(J(join({ n: 'я'.repeat(20) }))).n.length, 20, 'имя до 20 знаков');
for (const bad of [
    join({ n: 'я'.repeat(21) }), join({ n: '   ' }), join({ n: 5 }), join({ p: 'ABCD1234EF' }), join({ p: 'abc' }), join({ p: 'a'.repeat(17) }), join({ p: ['abcd1234ef'] }),
    join({ s: 'short' }), join({ s: 'k'.repeat(33) }), join({ c: 8 }), join({ c: 1.5 }), join({ c: '1' }), join({ kid: 'да' }), join({ k: 'kar1' }), join({ e: 'boom' })
]) assert.strictEqual(N.parse(J(bad)), null, 'неверный вход отброшен: ' + J(bad));
assert.strictEqual(N.parse('не json'), null);
assert.strictEqual(N.parse(J([1, 2])), null);
assert.strictEqual(N.parse(null), null);
assert.strictEqual(N.parse('x'.repeat(1025)), null, 'длиннее 1 КБ — мимо');

// ответ: номер вопроса — целое ≥ 1, ответ 0..3, ms 0..600000
r = N.parse(J(ans()));
assert(r && r.e === 'ans' && r.q === 3 && r.a === 1 && r.ms === 1800 && r.tok === 'k'.repeat(20), 'ответ принят');
for (const bad of [ans({ q: 0 }), ans({ q: '3' }), ans({ q: 2.5 }), ans({ a: 4 }), ans({ a: -1 }), ans({ a: '1' }), ans({ ms: -1 }), ans({ ms: 600001 }), ans({ ms: 'быстро' }), ans({ ms: null }), ans({ s: undefined })])
    assert.strictEqual(N.parse(J(bad)), null, 'неверный ответ отброшен: ' + J(bad));

// часы у ТВ: окно ответа — с открытия кнопок (−0,5 с) до конца времени игрока + 2,5 с; ms не больше времени вопроса
const open = 100000, T = 15000, Tk = 20000, C = { n: 3, openL: open, endL: open + T, endKL: open + Tk, T, Tk };
assert.strictEqual(N.time(C, false, { q: 3, ms: 1800 }, open + 2500), 1800, 'время — как измерил телефон');
assert.strictEqual(N.time(C, false, { q: 3, ms: 99999 }, open + 5000), T, 'ms больше времени вопроса — ограничено T');
assert.strictEqual(N.time(C, true, { q: 3, ms: 99999 }, open + 5000), Tk, '«Ребёнку» — его время');
assert.strictEqual(N.time(C, false, { q: 2, ms: 100 }, open + 1000), -1, 'ответ не на текущий вопрос — мимо');
assert.strictEqual(N.time(C, false, { q: 3, ms: 100 }, open - 501), -1, 'раньше открытия кнопок — мимо');
assert.strictEqual(N.time(C, false, { q: 3, ms: 100 }, open + T + N.GRACE), 100, 'в конце запаса 2,5 с — ещё берём');
assert.strictEqual(N.time(C, false, { q: 3, ms: 100 }, open + T + N.GRACE + 1), -1, 'позже конца + 2,5 с — мимо');
assert.strictEqual(N.time(C, true, { q: 3, ms: 100 }, open + T + N.GRACE + 1), 100, '«Ребёнку» конец позже');
assert.strictEqual(N.time({ n: 3, openL: 0 }, false, { q: 3, ms: 1 }, 5), -1, 'вопрос ещё не открыт — мимо');
assert.strictEqual(N.GRACE, 2500);
// очки: те же, что по Wi‑Fi — 500 + 500·(1 − t/T)
assert.strictEqual(M._quiz.points(true, N.time(C, false, { q: 3, ms: 1800 }, open + 2500), T), 940);
assert.strictEqual(M._quiz.points(true, N.time(C, false, { q: 3, ms: 99999 }, open + 5000), T), 500, 'подделанное «очень долго» — не меньше 500');

// лимит: не больше max в минуту на ключ, через минуту снова можно
const o = {};
let ok = 0;
for (let i = 0; i < 15; i++) if (N.rate(o, 'p1', 1000 + i, 12)) ok++;
assert.strictEqual(ok, 12, '12 сообщений в минуту на игрока');
assert(N.rate(o, 'p2', 2000, 12), 'у другого игрока свой счёт');
assert(N.rate(o, 'p1', 1000 + 60000, 12), 'через минуту — снова');

// сообщение ТВ: не больше 3800 байт (больше ntfy делает вложением) — длинное пояснение выбрасывается
const st = { ph: 'rev', pl: [], q: 'В'.repeat(120), a: ['а', 'б', 'в', 'г'], x: 'П'.repeat(2000) };
const m1 = N.msg(7, st), p1 = JSON.parse(m1);
assert(p1.k === 'qz1t' && p1.v === 7 && p1.st.q === st.q && p1.st.x === undefined && N.bytes(m1) <= N.MAX, 'большое сообщение — без пояснения');
const m2 = JSON.parse(N.msg(8, { ph: 'rev', x: 'коротко' }));
assert.strictEqual(m2.st.x, 'коротко', 'обычное — как есть');
const big = { ph: 'final', pl: [], res: {} };
for (let i = 0; i < 8; i++) { big.pl.push({ id: 'p' + i + 'abcdefghijkl', n: 'я'.repeat(20), c: i, s: 99999 }); big.res['p' + i + 'abcdefghijkl'] = { s: 99999, pl: i + 1 }; }
assert(N.bytes(N.msg(9, big)) <= N.MAX, '8 игроков с именами по 20 знаков — помещается');

// выключатель и адреса
assert.strictEqual(N.on(), true, 'по умолчанию через интернет можно');
store.bs_quiz_net = 'false';
assert.strictEqual(N.on(), false, 'bs_quiz_net = false — нельзя (как раньше)');
delete store.bs_quiz_net;
assert.deepStrictEqual(Array.from(N.PAGES), ['https://sunic.stream/quiz/#', 'https://sunic007.github.io/lampa-samsung/quiz.html#']);

// страница телефона — одна и та же в трёх местах; в ней обе дороги (Wi‑Fi по /q/<секрет>, интернет по #теме)
const pages = [path.join(SRC, 'service', 'quiz.html'), path.join(SRC, '..', 'docs', 'quiz.html'), path.join(SRC, '..', '.github', 'msx', 'site', 'quiz', 'index.html')].map(f => fs.readFileSync(f, 'utf8'));
assert(pages.every(x => x === pages[0]), 'quiz.html одинаковый: service/, docs/, sunic.stream/quiz/');
assert(pages[0].indexOf("var LAN_RE = /^\\/q\\/([a-z0-9]{16,64})$/;") >= 0 && pages[0].indexOf('TOPIC_RE = /^lampa-qz-[a-z2-9]{20,40}$/') >= 0, 'обе дороги на странице');
assert(!/var CATALOG = \[/.test(pages[0]), 'по Wi‑Fi страница ходит только к себе (connect-src службы без чужих адресов)');
const src78 = fs.readFileSync(path.join(__dirname, '../parts/bsstream/78-quiz.js'), 'utf8');
assert(/QZ_NET = 'bs_quiz_net'/.test(src78) && /lsGet\(QZ_NET\) !== 'false'/.test(src78), 'выключатель bs_quiz_net');
assert(/N\.t \+ '-tv'/.test(src78) && /topic \+ '-tv\/sse/.test(pages[0]), 'ТВ → телефоны — отдельная тема <тема>-tv');

// ревью P2-2: публикация — сначала серверы, что берут POST из браузера (ntfy.sh отвечает 403 «blocked» на запрос с Origin), ntfy.sh — последним;
// повтор с паузами 1,5 / 4 / 8 с; на странице телефона — тот же порядок
assert.deepStrictEqual(Array.from(N.POST), [2, 3, 1, 0], 'порядок публикации: adminforge, hostux, envs, ntfy.sh');
assert.deepStrictEqual(Array.from(N.BACKOFF), [1500, 4000, 8000]);
assert(pages[0].indexOf('var POST = [2, 3, 1, 0]') >= 0, 'страница телефона публикует в том же порядке');
assert(/code === 403 \|\| code === 429/.test(pages[0]) && /st === 403 \|\| st === 429/.test(src78), '403/429 — сервер отдыхает минуту (ТВ и телефон)');
// ревью P3-2: номер состояния, прыгнувший больше чем на 1000, — мимо
assert(/v < 0 \? o\.v > 1e9 : o\.v > v \+ 1000/.test(pages[0]), 'страница: v с прыжком > 1000 — мимо; первое — любое разумное (ре-ревью P3-4)');
// ре-ревью P3-1: снимок на момент смены фазы; go — заново при каждой попытке, goAt телефонам не уходит; снимок не меняется
{
    const snap = { ph: 'q', n: 4, goAt: 50000, T: 15000, q: 'Вопрос?', a: ['1', '2', '3', '4'] };
    const g1 = N.go(snap, 48000), g2 = N.go(snap, 49500), g3 = N.go(snap, 52000), r = N.go({ ph: 'rev', c: 1 }, 1);
    assert(g1.go === 2000 && g2.go === 500 && g3.go === 0 && g1.goAt === undefined && g1.q === 'Вопрос?' && g1.n === 4 && snap.goAt === 50000, 'go от goAt в момент попытки');
    assert(r.go === undefined && r.c === 1, 'без goAt — без go');
}
assert(/if \(!keep && \(G\.net !== N \|\| v !== G\.netV\)\) return;/.test(src78), 'ТВ: повтор старого состояния бросаем (есть новее или комнату закрыли)');
assert(/netPub\(netSt\(st0\), bad\)/.test(src78) && !/netPub\(function/.test(src78), 'ТВ: публикуем снимок, а не функцию от текущего состояния');
assert(/for \(i in N\.bt\)[^\n]*clearTimeout\(N\.bt\[i\]\)/.test(src78) && /netPub\(\{ ph: 'closed', pl: \[\] \}, null, true\)/.test(src78), 'ТВ: повторы отменяются при закрытии, кроме одной цепочки «closed» (ре-ревью P3-2)');
// ре-ревью P3-3/P3-4 (страница): во время вопроса «Нет связи с телевизором» не показываем; ответ ТВ после нашего входа — не история
assert(/if \(st && st\.ph === 'q'\) return joinLater\(\);/.test(pages[0]) && /if \(liveAt <= joinAt\) msg\(T\('netTv'\)\)/.test(pages[0]), 'страница: вход во время вопроса — без ложного «Нет связи»');
assert(/ev\.time >= joinSrv\) hist = false/.test(pages[0]), 'страница: ответ на вход — живое сообщение');
// ревью P2-1: «старый вопрос из истории» — по часам сервера из ответа на нашу публикацию, не по часам телефона
assert(/hist && time && srvOff !== null && now0 \+ srvOff - time \* 1000/.test(pages[0]) && !/now0 - time \* 1000/.test(pages[0]), 'страница: старый вопрос — без часов телефона');
// ревью P3-5: ТВ читает тему с начала (since=all), без своих часов
assert(/N\.since\[i\] \|\| 'all'/.test(src78) && !/N\.from/.test(src78), 'ТВ: since=all');
console.log('quiz-net: OK');
