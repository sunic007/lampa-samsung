/*
 * Модуль службы Lampa: то, что служба умеет сверх ядра (service.js), — «Караоке» и «Викторина» с телефонов по Wi-Fi.
 * Этот файл, в отличие от ядра, обновляется без переустановки .wgt: ядро (v8+) берёт его новую версию с GitHub, если
 * она подписана нашим ключом (Ed25519; подробно — «модуль службы» в service.js). Копия в пакете — запасная.
 *
 * Ядро выполняет файл в отдельном контексте vm как тело функции (api, exports): здесь нет require, process, fs,
 * Buffer, таймеров — только то, что даёт api (уровень api.level = 1):
 *   api.mono() — монотонные часы, мс; api.log(a, b); api.same(a, b) — сравнение строк за постоянное время;
 *   api.rand(n) — n случайных байтов (hex); api.fresh(o, k, now, win) — отметки за окно (лимиты по адресам);
 *   api.lanIp() — адрес ТВ в домашней сети; api.page(имя, что, картинки) — страница телефона {body, csp} из того же
 *   подписанного набора, что и модуль (CSP считает ядро); api.json(res, код, объект), api.readJson(req, cb) — ответы
 *   странице ТВ на 127.0.0.1; api.setTimeout / clearTimeout / setInterval / clearInterval — таймеры (ядро снимает их
 *   при замене модуля);
 *   api.lan — свой сервер для телефонов: limits(имя, умолчания) -> R(k) (ядро режет порты до 8902..8905, адрес, число
 *   соединений, размер и время тела); listen(X, R, {prefix, subs, what}, cur, handle, done) — ядро само проверяет адрес
 *   /<prefix>/<секрет>[/<sub>], Host, секрет X.secret (за постоянное время) и считает неверные (R('badMin') в минуту —
 *   дальше 429 и обрыв), и только потом зовёт handle(req, res, {sub, ip, u}); close(X); body(req, res, R, cb) — Origin
 *   и тело в пределах R('body') / R('bodyT'); send / text / json / drop — ответы телефону (nosniff, no-store, без CORS).
 * Модуль отдаёт: exports.v — уровень возможностей для страницы (/health.v: 6 — караоке, 7 — викторина, …; не меньше
 * ядра), exports.api — под какой уровень api написан, exports.route(req, res, путь, адрес) — запрос страницы ТВ с верным
 * ключом доступа (true — ответил), exports.busy() — идёт игра или караоке (ядро не меняет модуль посреди игры),
 * exports.stop() — закрыть всё своё, exports.debug() — состояние для /debug и тестов (без секретов).
 *
 * ES5 и ничего новее Node 4 — как всё в службе. Секретов бота (токен, ключи ИИ) модуль не видит: api их не даёт.
 */
'use strict';
var mono = api.mono, log = api.log, same = api.same, fresh = api.fresh, json = api.json, readJson = api.readJson, lan = api.lan;

/* ---------- песни с телефона гостей «Караоке» по Wi-Fi (v6) ----------
 * Владелец 2026-12-11: «Wi-Fi + запасной». Гости добавляют песни в очередь караоке с телефона в той же Wi-Fi: песни идут
 * прямо в ТВ, не через интернет (список песен и картинки страница гостя всё равно берёт из интернета — с CDN и YouTube).
 * Запасной путь через ntfy остаётся на странице, кнопкой «Не открывается? Другой способ»:
 *  • Страница (75-karaoke.js через BSTelegram.karSvc) просит /kar/start {secret} (16..64 знака [a-z0-9]). Служба
 *    открывает свой сервер на 0.0.0.0:8902 (занят — 8903..8905; порты подключения бота — отдельно) -> {port, ip, gen}.
 *    Тот же секрет — тот же сервер (ещё открывается — ждём его же); другой секрет («Новый код») — прежний закрывается.
 *    Страницы гостя в пакете нет — 503: ТВ покажет QR через интернет.
 *  • На этом сервере только /k/<секрет>: GET — страница гостя (копия kar.html из пакета: service/kar.html, та же, что
 *    sunic.stream/kar/ и docs/kar.html), POST /k/<секрет>/add — {"k":"kar1","id":"<11 знаков YouTube>","n":"<имя до 40>"}
 *    (тело до 512 байт и за 10 с). Остальное — 404. Host — только IP:порт (сайт с чужим именем через DNS rebinding — 404).
 *    Секрет сравниваем за постоянное время; с одного адреса больше 10 неверных за минуту — 429 и соединение рвём
 *    (сервер не закрываем: иначе любой в сети или старая страница гостя после «Новый код» выключали бы гостей).
 *    Лимит песен: 10 в минуту на всех (как на ТВ — лишние ТВ не взял бы, а телефон сказал бы «добавлено»), 20 с адреса.
 *    Соединений не больше 32, молчащее 15 с — закрываем. CORS нет, nosniff, no-store; CSP страницы: только её встроенный
 *    скрипт (по хешу), картинки i.ytimg.com, запросы — к себе и к адресам каталога.
 *  • Принятые песни — в памяти (последние 200, у каждой номер s). Страница забирает их /kar/poll?after=<s>&gen=<gen>
 *    (gen — номер этого открытия сервера: служба перезапустилась или новый код — страница читает с начала).
 *  • Страница опрашивает раз в 2 с, пока открыт «Караоке» или идёт песня, а перестав — шлёт /kar/stop. 15 минут без
 *    /kar/start и /kar/poll (Lampa закрыли) — сервер закрывается сам; вернулись — страница откроет его тем же секретом. */
var KARS = { ports: [8902, 8903, 8904, 8905], host: '0.0.0.0', ttl: 15 * 60000, badMin: 10, max: 200, ipMin: 20, allMin: 10, body: 512, bodyT: 10000, conns: 32, sockT: 15000 };
var KR = lan.limits('kar', KARS);
var karSrv = null;   // karSrv: {server, port, secret, gen, wait, bad, at, timer, socks, items, seq, rate, all}
var KAR_SONG = /^[\w-]{11}$/;
/** Открыть сервер для гостей. Тот же секрет — он же (ещё открывается — дождаться). cb(karSrv) или cb(null) — ни один порт
 *  не открылся или пока открывался, его сменил другой секрет. */
function karOpen(secret, cb) {
    var K0 = karSrv;
    if (K0 && same(secret, K0.secret)) { K0.at = mono(); if (K0.server) return cb(K0); K0.wait.push(cb); return; }
    karClose();
    var K = { server: null, port: 0, secret: secret, gen: api.rand(6), wait: [cb], bad: {}, at: mono(), timer: null,
        socks: [], items: [], seq: 0, rate: {}, all: [] };
    var fin = function (ok) { var w = K.wait; K.wait = []; for (var i = 0; i < w.length; i++) w[i](ok ? K : null); };
    karSrv = K;
    lan.listen(K, KR, { prefix: 'k', subs: ['add'], what: 'караоке по Wi-Fi' }, function () { return karSrv === K; }, function (req, res, g) { karHandle(K, req, res, g); }, function (ok, busy) {
        if (busy && karSrv === K) karSrv = null;
        if (!ok) return fin(false);
        K.timer = api.setInterval(function () { if (karSrv === K && mono() - K.at > KR('ttl')) { log('караоке по Wi-Fi: давно не спрашивали — закрываю', ''); karClose(); } }, Math.min(60000, KR('ttl')));
        log('жду песни гостей', KR('host') + ':' + K.port);
        fin(true);
    });
}
/** Закрыть сервер для гостей и все его соединения. */
function karClose() {
    var K = karSrv;
    karSrv = null;
    if (!K) return;
    api.clearInterval(K.timer);
    lan.close(K);
}
/** Лимит песен: с одного адреса и на всех за минуту. true — можно. */
function karRate(K, ip) {
    var now = mono(), l = fresh(K.rate, ip, now);
    K.all = K.all.filter(function (t) { return now - t < 60000; });
    if (l.length >= KR('ipMin') || K.all.length >= KR('allMin')) return false;
    l.push(now); K.all.push(now);
    return true;
}
/** Запрос гостя: есть только /k/<секрет> (GET — страница) и /k/<секрет>/add (POST — песня). Адрес, Host, секрет и счёт
 *  неверных секретов уже проверило ядро (lan.listen): сюда приходит только запрос с верным секретом; g = {sub, ip, u}. */
function karHandle(K, req, res, g) {
    var pg0, ip = g.ip;
    if (!g.sub) {
        if (req.method !== 'GET') return lan.text(res, 404, 'not found');
        pg0 = api.page('kar.html', 'караоке', 'https://i.ytimg.com');
        if (!pg0) return lan.text(res, 503, 'page missing');
        return lan.send(res, 200, 'text/html; charset=utf-8', pg0.body, { 'Content-Security-Policy': pg0.csp, 'X-Frame-Options': 'DENY' });
    }
    if (req.method !== 'POST') return lan.text(res, 404, 'not found');
    // запрос с чужой страницы (браузер гостя) — нет: Origin и пределы тела проверяет ядро (lan.body)
    lan.body(req, res, KR, function (err, b) {
        if (karSrv !== K) return lan.text(res, 404, 'not found');
        if (err) return lan.drop(req, res, err, { ok: false });
        var j = null;
        try { j = JSON.parse(b.toString('utf8')); } catch (e) { j = null; }
        if (!j || typeof j !== 'object' || j.k !== 'kar1' || typeof j.id !== 'string' || !KAR_SONG.test(j.id) ||
            (j.n !== undefined && (typeof j.n !== 'string' || j.n.length > 40))) return lan.json(res, 400, { ok: false, error: 'bad' });
        if (!karRate(K, ip)) return lan.json(res, 429, { ok: false, error: 'rate' });
        K.items.push({ s: ++K.seq, m: { id: j.id, n: typeof j.n === 'string' ? j.n : '' } });
        if (K.items.length > KR('max')) K.items.splice(0, K.items.length - KR('max'));
        lan.json(res, 200, { ok: true });
    });
}

/* ---------- викторина с телефонов по Wi-Fi (v7) ----------
 * Владелец 2026-12-30: «викторина типо джекбокс: все через телефон, имя на ТВ, вопрос, отвечают по телефону, кто быстро»
 * (_docs/quiz-design-2026-12-30.md, «Спецификация v1»). Игроки сканируют QR и играют с телефона в той же Wi-Fi; часы одни —
 * эта служба. Караоке шлёт только телефон → ТВ; викторине нужно и обратно (вопрос, открытие кнопок, итог), поэтому:
 *  • Страница ТВ (78-quiz.js через BSTelegram.quizSvc) просит /quiz/start {secret} (16..64 знака [a-z0-9]). Служба открывает
 *    свой сервер из того же пула портов 8902..8905, что и караоке (общий lanListen: порт занят караоке — следующий).
 *    Тот же секрет — тот же сервер; другой — прежний закрывается вместе с игроками. Страницы телефона нет — 503.
 *  • /quiz/state {secret, st, ask?, kick?} — состояние для телефонов (st — от ТВ, как есть, это наша страница); каждая смена —
 *    новая версия v. ask {n, go, T, Tk} — вопрос n: кнопки на всех телефонах открываются через go мс по часам службы
 *    (open), конец — open + T (у игрока «Ребёнок» — open + Tk); open/end/endK кладём в st, телефоны открывают кнопки по ним.
 *    st.ph не 'q' — вопрос закрыт, ответы больше не принимаются. kick — убрать игроков (их токены больше не годятся).
 *  • /quiz/poll?after=&gen= — входы и ответы с номерами (как /kar/poll); опрос продлевает жизнь сервера.
 *  • На сервере телефонов только /q/<секрет>: GET — страница (service/quiz.html из пакета, CSP по хешу, запросы — только к
 *    себе); GET /st?v=&pid= — состояние и часы службы (now): версия та же — ждём до wait (10 с) изменения; на игрока (pid,
 *    без него — на адрес) один ожидающий запрос — новый отпускает прежний; не чаще stRate (5) в секунду с адреса.
 *    POST /join {n, c, kid} -> {pid, tok, n, c, kid}: имя 1..16 знаков (без <>&"'` и управляющих), одинаковое — «2», цвет
 *    0..7 (занят — первый свободный); не больше max (8) игроков, joinIp (3) в минуту с адреса и joinAll (20) на всех.
 *    POST /ans {pid, tok, q, a, ms, x2} — токен (16 hex) сверяем за постоянное время; один ответ на вопрос — первый.
 *    Время прихода ставит служба. Честное «кто быстрее»: ms меряет телефон (от открытия кнопок до нажатия), но засчитываем
 *    не меньше (приход − open − slack 0,4 с): подделкой не выиграть больше 0,4 с, а медленная Wi-Fi одного телефона не
 *    наказывает игрока. Раньше open − 0,2 с — 400 early; позже конца + late (1 с) — 410.
 *    Тело до 256 байт за 10 с, Origin — только сам сервер, Host — только IP:порт, 10 неверных секретов с адреса в минуту — 429
 *    и обрыв; соединений до 32, молчащее 15 с — закрываем; без CORS, nosniff, no-store.
 *  • Комната — до конца игры (st.ph 'final') + ttl (15 мин) или ttl без опросов ТВ; потом сервер закрывается сам.
 *    Ничего не пишем на диск. */
var QUIZS = { ports: [8902, 8903, 8904, 8905], host: '0.0.0.0', ttl: 15 * 60000, badMin: 10, body: 256, bodyT: 10000, conns: 32, sockT: 15000,
    max: 8, joinIp: 3, joinAll: 20, stRate: 5, allRate: 20, ipConns: 6, wait: 10000, slack: 400, late: 1000, early: 200, evMax: 500, kickMs: 600000 };
/* Ревью (N6): 6 соединений с адреса — как предел самого браузера на один сервер: телефону с несколькими вкладками хватает;
 * телефоны за одним адресом (повторитель в режиме NAT) делят эти 6 — для домашней сети достаточно, иначе поднять до ~12. */
var QZ = lan.limits('quiz', QUIZS);
var quizSrv = null;
var QUIZ_PID = /^[0-9a-f]{8}$/, QUIZ_TOK = /^[0-9a-f]{16}$/;
/** Открыть сервер для игроков. Тот же секрет — он же (ещё открывается — дождаться). cb(quizSrv) или cb(null). */
function quizOpen(secret, cb) {
    var Q0 = quizSrv;
    if (Q0 && same(secret, Q0.secret)) { Q0.at = mono(); if (Q0.server) return cb(Q0); Q0.wait.push(cb); return; }
    quizClose();
    var Q = { server: null, port: 0, secret: secret, gen: api.rand(6), wait: [cb], bad: {}, at: mono(), fin: 0, timer: null, socks: [],
        items: [], seq: 0, v: 1, st: {}, cur: null, ans: {}, pl: {}, n: 0, joinIp: {}, joinAll: [], stIp: {}, allIp: {}, hold: {}, kicked: {}, tvSeq: -1 };
    var fin = function (ok) { var w = Q.wait; Q.wait = []; for (var i = 0; i < w.length; i++) w[i](ok ? Q : null); };
    quizSrv = Q;
    lan.listen(Q, QZ, { prefix: 'q', subs: ['st', 'join', 'ans'], what: 'викторина по Wi-Fi' }, function () { return quizSrv === Q; }, function (req, res, g) { quizHandle(Q, req, res, g); }, function (ok, busy) {
        if (busy && quizSrv === Q) quizSrv = null;
        if (!ok) return fin(false);
        Q.timer = api.setInterval(function () {
            if (quizSrv !== Q) return;
            if (mono() - Q.at > QZ('ttl') || (Q.fin && mono() - Q.fin > QZ('ttl'))) { log('викторина по Wi-Fi: игра кончилась или ТВ давно не спрашивал — закрываю', ''); quizClose(); }
        }, Math.min(60000, QZ('ttl')));
        log('жду игроков викторины', QZ('host') + ':' + Q.port);
        fin(true);
    });
}
function quizClose() {
    var Q = quizSrv, k;
    quizSrv = null;
    if (!Q) return;
    api.clearInterval(Q.timer);
    if (Q.cur) api.clearTimeout(Q.cur.tm);
    for (k in Q.hold) if (Q.hold.hasOwnProperty(k)) { api.clearTimeout(Q.hold[k].t); try { Q.hold[k].res.end(); } catch (e) {} }
    Q.hold = {};
    lan.close(Q);
}
function quizEv(Q, m) {
    Q.items.push({ s: ++Q.seq, m: m });
    if (Q.items.length > QZ('evMax')) Q.items.splice(0, Q.items.length - QZ('evMax'));
}
/** Ответ телефону о состоянии: версия, часы службы, состояние ТВ; me — этот игрок ещё в игре (ТВ не убрал). */
function quizStSend(Q, res, pid, dup) {
    var o = { ok: true, v: Q.v, now: mono(), st: Q.st };
    if (dup) o.dup = true;
    if (pid) o.me = Q.pl.hasOwnProperty(pid);
    if (pid && o.me && quizLate(Q.cur, Q.pl[pid])) o.next = true;   // вошёл после вопроса — отвечает со следующего: кнопок не рисовать
    lan.json(res, 200, o);
}
/** Игрок не в этом вопросе: вошёл после него, или ТВ, задавая вопрос, ещё не прочёл его вход (after — ревью P2-1). */
function quizLate(C, P) { return !!C && (P.at > C.askAt || (typeof C.after === 'number' && P.ev > C.after)); }
/** Состояние сменилось — ответить всем ожидающим. */
function quizWake(Q) {
    var h = Q.hold, k;
    Q.hold = {};
    for (k in h) if (h.hasOwnProperty(k)) { api.clearTimeout(h[k].t); quizStSend(Q, h[k].res, h[k].pid); }
}
function quizSt(Q, req, res, q, ip) {
    var v = parseInt(q.v, 10), pid = typeof q.pid === 'string' && QUIZ_PID.test(q.pid) ? q.pid : '', h, key;
    // своё место ожидания у игрока — только с его токеном (номер игрока виден всем телефонам); без токена — по адресу
    key = pid && Q.pl.hasOwnProperty(pid) && typeof q.tok === 'string' && QUIZ_TOK.test(q.tok) && same(q.tok, Q.pl[pid].tok) ? 'p' + pid : 'i' + ip;
    if (fresh(Q.stIp, ip, mono(), 1000).length >= QZ('stRate')) return lan.json(res, 429, { ok: false, error: 'rate' });
    Q.stIp[ip].push(mono());
    if (v !== Q.v) return quizStSend(Q, res, pid);
    if (Q.hold[key]) { api.clearTimeout(Q.hold[key].t); quizStSend(Q, Q.hold[key].res, Q.hold[key].pid, true); }   // один ожидающий на игрока: прежний — сразу, с dup (страница подождёт)
    h = Q.hold[key] = { res: res, pid: pid, t: 0 };
    h.t = api.setTimeout(function () { if (Q.hold[key] === h) { delete Q.hold[key]; quizStSend(Q, res, pid); } }, QZ('wait'));
    res.on('close', function () { if (Q.hold[key] === h) { api.clearTimeout(h.t); delete Q.hold[key]; } });
}
/** Имя игрока: строка, без управляющих и <>&"` (апостроф остаётся: O'tkir — вывод везде текстом), пробелы по краям убраны, 1..16 знаков; иначе ''. */
function quizName(n) {
    if (typeof n !== 'string' || n.length > 64) return '';
    n = n.replace(/[\u0000-\u001f\u007f-\u009f<>&"`\u2028\u2029\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff\u00ad]/g, '').replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '');
    return n.length >= 1 && n.length <= 16 ? n : '';
}
function quizJoin(Q, j, ip, res) {
    var n = quizName(j.n), c = j.c, used = {}, k, base, i, pid, now = mono(), lst;
    if (Q.kicked.hasOwnProperty(ip) && Q.kicked[ip] > mono()) return lan.json(res, 403, { ok: false, error: 'kicked' });   // ведущий убрал — с этого адреса 10 минут не входят (решение координатора, N4)
    if (!n || (c !== undefined && (typeof c !== 'number' || c !== Math.floor(c) || c < 0 || c > 7)) || (j.kid !== undefined && typeof j.kid !== 'boolean')) return lan.json(res, 400, { ok: false, error: 'bad' });
    lst = fresh(Q.joinIp, ip, now);
    Q.joinAll = Q.joinAll.filter(function (t) { return now - t < 60000; });
    if (lst.length >= QZ('joinIp') || Q.joinAll.length >= QZ('joinAll')) return lan.json(res, 429, { ok: false, error: 'rate' });
    if (Object.keys(Q.pl).length >= QZ('max')) return lan.json(res, 409, { ok: false, error: 'full' });
    lst.push(now); Q.joinAll.push(now);
    var names = {};
    for (k in Q.pl) if (Q.pl.hasOwnProperty(k)) { used[Q.pl[k].c] = 1; names['_' + Q.pl[k].n.toLowerCase()] = 1; }
    for (base = n.slice(0, 14).replace(/\s+$/, ''), i = 2; names.hasOwnProperty('_' + n.toLowerCase()); i++) n = base + ' ' + i;   // «2» — и всё равно не длиннее 16
    if (c === undefined || used[c]) for (c = 0; c < 8 && used[c]; c++) {}
    do { pid = api.rand(4); } while (Q.pl.hasOwnProperty(pid));
    Q.pl[pid] = { pid: pid, tok: api.rand(8), n: n, c: c, kid: j.kid === true, at: now, ip: ip };
    quizEv(Q, { e: 'join', pid: pid, n: n, c: c, kid: j.kid === true });
    Q.pl[pid].ev = Q.seq;                                         // номер события входа: ТВ, задавая вопрос, говорит, до какого прочёл
    lan.json(res, 200, { ok: true, pid: pid, tok: Q.pl[pid].tok, n: n, c: c, kid: j.kid === true });
}
function quizAns(Q, j, res, ip) {
    var now = mono(), P, C = Q.cur, end, t;
    if (typeof j.pid !== 'string' || typeof j.tok !== 'string' || typeof j.q !== 'number' || typeof j.a !== 'number' || j.a !== Math.floor(j.a) || j.a < 0 || j.a > 3 ||
        typeof j.ms !== 'number' || !(j.ms >= 0) || j.ms > 600000 || (j.x2 !== undefined && typeof j.x2 !== 'boolean')) return lan.json(res, 400, { ok: false, error: 'bad' });
    P = QUIZ_PID.test(j.pid) && Q.pl.hasOwnProperty(j.pid) ? Q.pl[j.pid] : null;
    // неверный токен — в общий счётчик неверных с неверными секретами (N5): 10 в минуту — адрес ждёт до минуты; страница после первого 403 сама не шлёт
    if (!P || !QUIZ_TOK.test(j.tok) || !same(j.tok, P.tok)) { fresh(Q.bad, ip, now).push(now); return lan.json(res, 403, { ok: false, error: 'token' }); }
    if (!C || j.q !== C.n || quizLate(C, P)) return lan.json(res, 410, { ok: false, error: 'late' });   // вошёл после вопроса — отвечает со следующего
    if (now < C.open - QZ('early')) return lan.json(res, 400, { ok: false, error: 'early' });
    end = P.kid ? C.endK : C.end;
    if (now > end + QZ('late')) return lan.json(res, 410, { ok: false, error: 'late' });
    if (Q.ans[P.pid]) return lan.json(res, 409, { ok: false, error: 'dup' });
    t = Math.round(Math.min(Math.max(j.ms, now - C.open - QZ('slack'), 0), end - C.open));
    Q.ans[P.pid] = 1;
    quizEv(Q, { e: 'ans', pid: P.pid, q: C.n, a: j.a, t: t, x2: j.x2 === true });
    lan.json(res, 200, { ok: true, t: t });
}
/** Запрос телефона: /q/<секрет> (GET — страница), /st (GET), /join и /ans (POST). Адрес, Host и секрет проверило ядро. */
function quizHandle(Q, req, res, g) {
    var ip = g.ip, u = g.u, sub = g.sub, pg0;
    if (fresh(Q.allIp, ip, mono(), 1000).length >= QZ('allRate')) return lan.json(res, 429, { ok: false, error: 'rate' });
    Q.allIp[ip].push(mono());
    if (!sub) {
        if (req.method !== 'GET') return lan.text(res, 404, 'not found');
        pg0 = api.page('quiz.html', 'викторина', '');
        if (!pg0) return lan.text(res, 503, 'page missing');
        return lan.send(res, 200, 'text/html; charset=utf-8', pg0.body, { 'Content-Security-Policy': pg0.csp, 'X-Frame-Options': 'DENY' });
    }
    if (sub === 'st') return req.method === 'GET' ? quizSt(Q, req, res, u.query || {}, ip) : lan.text(res, 404, 'not found');
    if (req.method !== 'POST') return lan.text(res, 404, 'not found');
    lan.body(req, res, QZ, function (err, b) {
        if (quizSrv !== Q) return lan.text(res, 404, 'not found');
        if (err) return lan.drop(req, res, err, { ok: false });
        var j = null;
        try { j = JSON.parse(b.toString('utf8')); } catch (e) { j = null; }
        if (!j || typeof j !== 'object' || Object.prototype.toString.call(j) === '[object Array]') return lan.json(res, 400, { ok: false, error: 'bad' });
        if (sub === 'join') return quizJoin(Q, j, ip, res);
        quizAns(Q, j, res, ip);
    });
}
/** /quiz/state от ТВ: новое состояние, вопрос (ask), убрать игроков (kick). */
function quizState(Q, j, res) {
    var a = j.ask, st = j.st, k, o, own = Object.prototype.hasOwnProperty, C;
    var reply = function () { var c = Q.cur; json(res, 200, { ok: true, v: Q.v, now: mono(), open: c ? c.open : 0, end: c ? c.end : 0, endK: c ? c.endK : 0 }); };
    if (!st || typeof st !== 'object' || Object.prototype.toString.call(st) === '[object Array]') return json(res, 400, { ok: false, error: 'st' });
    // убрать игроков — до проверки номера: ТВ уже забыл их, состояние может быть и прежним (N2)
    var kicked = false;
    if (Object.prototype.toString.call(j.kick) === '[object Array]') j.kick.forEach(function (p) {
        if (typeof p === 'string' && own.call(Q.pl, p)) { Q.kicked[Q.pl[p].ip] = mono() + QZ('kickMs'); delete Q.pl[p]; kicked = true; }
    });
    // порядок: у ТВ растущий номер; прежний (пришёл позже нового по другому соединению) — не применяем (но убранным — сказать сразу, P3-7)
    if (typeof j.seq === 'number') { if (j.seq <= Q.tvSeq) { if (kicked) { Q.v++; quizWake(Q); } return reply(); } Q.tvSeq = j.seq; }
    if (a && typeof a === 'object') {
        if (typeof a.n !== 'number' || typeof a.go !== 'number' || a.go < 0 || a.go > 10000 || typeof a.T !== 'number' || a.T < 100 || a.T > 120000 ||
            (a.Tk !== undefined && (typeof a.Tk !== 'number' || a.Tk < a.T || a.Tk > 120000)) ||
            (a.q !== undefined && typeof a.q !== 'string') || (a.a !== undefined && Object.prototype.toString.call(a.a) !== '[object Array]') || (a.after !== undefined && typeof a.after !== 'number')) return json(res, 400, { ok: false, error: 'ask' });
        if (!Q.cur || Q.cur.n !== a.n) {                        // тот же вопрос ещё раз (ТВ повторил) — ничего не сбрасываем
            if (Q.cur) api.clearTimeout(Q.cur.tm);
            k = mono() + Math.round(a.go);
            C = Q.cur = { n: a.n, askAt: mono(), open: k, end: k + Math.round(a.T), endK: k + Math.round(a.Tk || a.T), pub: { q: a.q || '', a: a.a || [] }, tm: 0, shown: false, after: a.after };
            Q.ans = {};
            // вопрос и ответы — телефонам только в момент открытия кнопок (во время «3‑2‑1» их нет: иначе читают заранее)
            C.tm = api.setTimeout(function () { if (quizSrv !== Q || Q.cur !== C) return; C.shown = true; if (Q.st.n === C.n) { Q.st.q = C.pub.q; Q.st.a = C.pub.a; } Q.v++; quizWake(Q); }, Math.max(0, k - mono()));
        }
    } else if (st.ph !== 'q') { if (Q.cur) api.clearTimeout(Q.cur.tm); Q.cur = null; }
    o = {};
    for (k in st) if (own.call(st, k) && k !== 'q' && k !== 'a') o[k] = st[k];
    if (st.ph !== 'q') { if (own.call(st, 'q')) o.q = st.q; if (own.call(st, 'a')) o.a = st.a; }
    if (Q.cur) { o.open = Q.cur.open; o.end = Q.cur.end; o.endK = Q.cur.endK; o.n = Q.cur.n; if (Q.cur.shown) { o.q = Q.cur.pub.q; o.a = Q.cur.pub.a; } }
    Q.st = o; Q.v++; Q.at = mono();
    Q.fin = st.ph === 'final' ? Q.fin || mono() : 0;
    quizWake(Q);
    reply();
}

/* ---------- запросы страницы ТВ (127.0.0.1, ключ доступа проверило ядро) ---------- */

exports.v = 8;
exports.api = 1;
exports.route = function (req, res, p, u) {
    if (req.method === 'GET') {
        // песни гостей караоке по Wi-Fi (v6): новые после after; gen не тот (служба перезапустилась, новый код) — с начала
        if (p === '/kar/poll') {
            var KQ = karSrv && karSrv.server ? karSrv : null, kq = u.query || {}, ka = parseInt(kq.after, 10) || 0;
            if (!KQ) { json(res, 200, { ok: true, open: false, items: [] }); return true; }
            KQ.at = mono();
            if (String(kq.gen || '') !== KQ.gen) ka = 0;
            json(res, 200, { ok: true, open: true, gen: KQ.gen, seq: KQ.seq, items: KQ.items.filter(function (x) { return x.s > ka; }) });
            return true;
        }
        // викторина по Wi-Fi (v7): входы и ответы после after; gen не тот — с начала
        if (p === '/quiz/poll') {
            var QQ = quizSrv && quizSrv.server ? quizSrv : null, qq = u.query || {}, qa = parseInt(qq.after, 10) || 0;
            if (!QQ) { json(res, 200, { ok: true, open: false, items: [] }); return true; }
            QQ.at = mono();
            if (String(qq.gen || '') !== QQ.gen) qa = 0;
            json(res, 200, { ok: true, open: true, gen: QQ.gen, seq: QQ.seq, now: mono(), items: QQ.items.filter(function (x) { return x.s > qa; }) });
            return true;
        }
        return false;
    }
    if (req.method !== 'POST') return false;
    if (p === '/quiz/start') {
        readJson(req, function (err, j) {
            if (err) return json(res, err, { ok: false });
            var secret = String(j.secret || '');
            if (!/^[a-z0-9]{16,64}$/.test(secret)) return json(res, 400, { ok: false, error: 'secret' });
            if (!api.page('quiz.html', 'викторина', '')) return json(res, 503, { ok: false, error: 'page' });
            quizOpen(secret, function (Q) {
                if (!Q) return json(res, 503, { ok: false, error: 'port' });
                json(res, 200, { ok: true, port: Q.port, ip: api.lanIp(), gen: Q.gen, now: mono() });
            });
        });
        return true;
    }
    if (p === '/quiz/state') {
        readJson(req, function (err, j) {
            if (err) return json(res, err, { ok: false });
            if (!quizSrv || !quizSrv.server || !same(String(j.secret || ''), quizSrv.secret)) return json(res, 403, { ok: false, error: 'secret' });
            quizState(quizSrv, j, res);
        });
        return true;
    }
    if (p === '/quiz/stop') {
        readJson(req, function (err, j) {
            if (err) return json(res, err, { ok: false });
            var match = !!quizSrv && same(String(j.secret || ''), quizSrv.secret);
            if (match) quizClose();
            json(res, 200, { ok: true, closed: match });
        });
        return true;
    }
    if (p === '/kar/start') {
        readJson(req, function (err, j) {
            if (err) return json(res, err, { ok: false });
            var secret = String(j.secret || '');
            if (!/^[a-z0-9]{16,64}$/.test(secret)) return json(res, 400, { ok: false, error: 'secret' });
            if (!api.page('kar.html', 'караоке', 'https://i.ytimg.com')) return json(res, 503, { ok: false, error: 'page' });   // страницы гостя в пакете нет — ТВ покажет QR через интернет
            karOpen(secret, function (K) {
                if (!K) return json(res, 503, { ok: false, error: 'port' });
                json(res, 200, { ok: true, port: K.port, ip: api.lanIp(), gen: K.gen });
            });
        });
        return true;
    }
    // закрыть — только с тем же секретом (старый запрос не закроет новый код)
    if (p === '/kar/stop') {
        readJson(req, function (err, j) {
            if (err) return json(res, err, { ok: false });
            var match = !!karSrv && same(String(j.secret || ''), karSrv.secret);
            if (match) karClose();
            json(res, 200, { ok: true, closed: match });
        });
        return true;
    }
    return false;
};
exports.busy = function () { return !!(karSrv || quizSrv); };
exports.stop = function () { karClose(); quizClose(); };
function badN(X) { return X ? Object.keys(X.bad).reduce(function (a, k) { return a + X.bad[k].length; }, 0) : 0; }
exports.debug = function () {
    var K = karSrv, Q = quizSrv;
    return { KARS: KARS, QUIZS: QUIZS,
        kar: { open: !!(K && K.server), port: K ? K.port : 0, bad: badN(K), n: K ? K.items.length : 0, seq: K ? K.seq : 0 },
        quiz: { open: !!(Q && Q.server), port: Q ? Q.port : 0, bad: badN(Q), players: Q ? Object.keys(Q.pl).length : 0, seq: Q ? Q.seq : 0 } };
};
