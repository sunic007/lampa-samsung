// «Лото Деда Мороза» (владелец 2026-12-31: «рядом с викториной лото… для компании… за столом у нас телевизор большой стоит…»).
// Проект: lotto-design.md (вариант A, только ТВ, без телефонов и QR). Часть parts/bsstream/79-loto.js, экспорт BSStream._loto.
//  • Карточка: 15 чисел, 3 строки по 5, без пустых клеток, в строке не больше одного числа из десятка (1–9, 10–19 … 80–90),
//    по возрастанию; мешок 1–90 без повторов.
//  • «Квартира!» — строке не хватает одного числа (после «Строки» — карточке до «Лото!»): подпись «ждёт 47».
//  • Призы: «Строка!» — первая закрытая строка в игре, 1 конфетка; «Лото!» — вся карточка, 3 конфетки и конец партии; закрыли
//    одним бочонком двое — приз обоим. ▲ «Крикнули!»: есть незасчитанный приз — +1 конфетка «успел крикнуть»; нет — «Ещё рано!»
//    без штрафа; следующий бочонок вытянут без крика — приз засчитывает ТВ сам, без бонуса.
//  • «Короткая» — до первой «Строки», «Обычная» — до «Лото!». ОК — не чаще раза в 700 мс.
//  • Видно везде, где «Стрим» (без гейта «Викторины»): вкладка «Лото» в капсуле «Нового года» после «Викторины», раздел sec_loto
//    в «Моих сервисах». Выключатель — localStorage bs_loto = 'false' (нет ни вкладки, ни раздела, первым экраном не открывается).
// node tests/loto.cjs — выход 0, если всё прошло; иначе 1. Из tests/run.cjs: require('./loto.cjs')(t).
'use strict';
const fs = require('fs'), path = require('path');
const gate = require('./quiz-gate.cjs'), mk = gate.mk, home = gate.home;
const SRC = path.join(__dirname, '..', 'src');

/** Повторяемый случай (mulberry32): rnd(n) — целое 0..n-1, как quizRnd. */
function seeded(seed) {
    let a = seed >>> 0;
    return n => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n); };
}
const dec = n => (n === 90 ? 8 : Math.floor(n / 10));
const NY_SUBS = 'sub:movie,sub:tv,sub:music,sub:clip';
const subs = k => k.filter(s => /^sub:/.test(s)).join();

function run(t) {
    const x = mk({});
    const L = x.M && x.M._loto;
    t('лото: модуль есть (BSStream._loto) и «Стрим» стартует без ошибок', !!L && !x.startErr);
    if (!L) return;
    const fnOk = ['card', 'bag', 'rows', 'full', 'wait', 'game', 'draw', 'shout', 'guard', 'nick', 'on', 'open'].every(k => typeof L[k] === 'function');
    t('лото: помощники игры экспортированы (card, bag, rows, full, wait, game, draw, shout, guard, nick, on, open)', fnOk);
    if (!fnOk) return;

    /* ---- 1. раздача ---- */
    {
        let bad = [];
        const rnd = seeded(7);
        for (let k = 0; k < 300 && bad.length < 3; k++) {
            const c = L.card(rnd), all = [].concat.apply([], c || []);
            const why = !Array.isArray(c) || c.length !== 3 ? '3 строки' : c.some(r => !Array.isArray(r) || r.length !== 5) ? 'по 5 в строке' :
                all.some(n => !(Number.isInteger(n) && n >= 1 && n <= 90)) ? 'числа 1–90, без пустых клеток' : new Set(all).size !== 15 ? '15 разных чисел' :
                c.some(r => r.some((n, i) => i && r[i - 1] >= n)) ? 'по возрастанию' : c.some(r => new Set(r.map(dec)).size !== 5) ? 'один десяток — одно число в строке' : '';
            if (why) bad.push(why + ': ' + JSON.stringify(c));
        }
        t('лото, раздача: 300 карточек — 3 строки по 5, 15 разных чисел 1–90, без пустых клеток, по возрастанию, в строке не больше одного числа из десятка' + (bad.length ? ' (' + bad.join(' | ') + ')' : ''), !bad.length);
        const seen = {};
        const r2 = seeded(11);
        for (let k = 0; k < 300; k++) L.card(r2).forEach(r => r.forEach(n => { seen[dec(n)] = (seen[dec(n)] || 0) + 1; }));
        t('лото, раздача: числа из всех девяти десятков (и 90 — в последнем)', Object.keys(seen).length === 9);
        const g = L.game({ names: ['Мама', 'Папа', 'Бабушка', 'Дедушка', 'Сын', 'Дочь'], mode: 'normal', rnd: seeded(3) });
        const keys = g.pl.map(p => [].concat.apply([], p.card).sort((a, b) => a - b).join());
        t('лото, раздача: 6 игроков — 6 разных карточек', g.pl.length === 6 && new Set(keys).size === 6);
        const g2 = L.game({ names: ['Гость', 'Гость', 'Мама', 'Гость'], mode: 'normal', rnd: seeded(4) });
        t('лото, раздача: одинаковые имена различимы («Гость», «Гость 2», «Гость 3»)', g2.pl.map(p => p.n).join() === 'Гость,Гость 2,Мама,Гость 3');
        t('лото, раздача: у всех 0 конфет, игра не окончена, ничего не вытянуто', g.pl.every(p => p.s === 0) && !g.over && g.drawn.length === 0);
    }
    /* ---- 2. мешок ---- */
    {
        const a = L.bag(seeded(1)), b = L.bag(seeded(2));
        t('лото, мешок: 90 бочонков 1–90 без повторов', Array.isArray(a) && a.length === 90 && new Set(a).size === 90 && a.every(n => n >= 1 && n <= 90));
        t('лото, мешок: перемешан (разные партии — разный порядок)', a.join() !== b.join() && a.join() !== Array.from({ length: 90 }, (_, i) => i + 1).join());
        const g = L.game({ names: ['А', 'Б'], mode: 'normal', rnd: seeded(5) });
        const got = [];
        for (let i = 0; i < 200 && !g.over; i++) { const r = L.draw(g); if (r && r.n) got.push(r.n); }
        t('лото, мешок: вся партия — бочонки без повторов, партия кончилась «Лото!» раньше, чем мешок опустел (' + got.length + ')', g.over && new Set(got).size === got.length && got.length <= 90 && got.length >= 15);
    }
    /* ---- 3. строки, карточка, «ждёт одно» ---- */
    const C1 = [[1, 12, 23, 34, 45], [5, 16, 27, 38, 49], [8, 19, 60, 71, 90]];
    const C2 = [[2, 13, 24, 35, 46], [6, 17, 28, 39, 50], [9, 20, 61, 72, 89]];
    const M = l => { const o = {}; l.forEach(n => { o[n] = true; }); return o; };
    {
        t('лото: строка — сколько чисел не хватает (ничего не отмечено — 5, 5, 5)', L.rows(C1, {}).join() === '5,5,5');
        t('лото: строка закрыта — 0', L.rows(C1, M([1, 12, 23, 34, 45, 16])).join() === '0,4,5');
        t('лото: вся карточка — full только когда отмечены все 15', !L.full(C1, M([1, 12, 23, 34, 45, 5, 16, 27, 38, 49, 8, 19, 60, 71])) && L.full(C1, M([1, 12, 23, 34, 45, 5, 16, 27, 38, 49, 8, 19, 60, 71, 90])));
        const w = L.wait(C1, M([1, 12, 23, 34, 5, 16, 27]), false);
        t('лото: «Квартира» — строке не хватает одного числа: строка 0 ждёт 45 (' + JSON.stringify(w) + ')', w.length === 1 && w[0].r === 0 && w[0].n === 45);
        const w2 = L.wait(C1, M([1, 12, 23, 34, 5, 16, 27, 38, 8, 19, 60]), false);
        t('лото: «Квартира» в двух строках сразу — обе (ждут 45 и 49; третьей не хватает двух)', w2.length === 2 && w2.map(z => z.n).join() === '45,49');
        const w3 = L.wait(C1, M([1, 12, 23, 34, 45, 5, 16, 27, 38, 8, 19, 60, 71]), true);
        t('лото: после «Строки» «Квартира» — только когда всей карточке не хватает одного (не хватает двух — нет)', w3.length === 0);
        const w4 = L.wait(C1, M([1, 12, 23, 34, 45, 5, 16, 27, 38, 49, 8, 19, 60, 71]), true);
        t('лото: после «Строки» карточка ждёт одно — 90 в третьей строке', w4.length === 1 && w4[0].r === 2 && w4[0].n === 90);
        t('лото: закрытая строка — не «Квартира»', L.wait(C1, M([1, 12, 23, 34, 45]), false).length === 0);
    }
    /* ---- 4. призы, крик, ничья ---- */
    const play = (o, nums) => { const g = L.game(Object.assign({ names: ['Мама', 'Папа'], mode: 'normal', cards: [C1, C2], bag: nums.concat(L.bag(seeded(9)).filter(n => nums.indexOf(n) < 0)) }, o)); return g; };
    {
        // Мама закрывает первую строку пятым бочонком
        const g = play({}, [1, 12, 23, 34, 45, 2, 3]);
        for (let i = 0; i < 4; i++) L.draw(g);
        const early = L.shout(g);
        t('лото, ложный крик: строка не закрыта — «Ещё рано!», без штрафа (конфеты 0, 0)', early && early.r === 'early' && g.pl[0].s === 0 && g.pl[1].s === 0);
        const r5 = L.draw(g);
        t('лото: пятый бочонок закрыл строку — приз ждёт крика (ещё не засчитан)', r5 && r5.n === 45 && g.pl[0].s === 0 && !!g.pend && g.pend.kind === 'line' && g.pend.who.join() === '0');
        const sh = L.shout(g);
        t('лото, крик успели: «Строка!» +1 и бонус +1 «успел крикнуть» — 2 конфеты (' + JSON.stringify(sh) + ')', sh && sh.r === 'ok' && sh.kind === 'line' && sh.who.join() === '0' && g.pl[0].s === 2 && g.pl[0].bonus === 1 && g.pl[1].s === 0);
        const again = L.shout(g);
        t('лото: второй крик на тот же бочонок — «уже засчитали», без второго бонуса', again && again.r === 'again' && g.pl[0].s === 2);
        t('лото, «Обычная»: после «Строки» игра идёт', !g.over);
        const r6 = L.draw(g);
        t('лото: следующий бочонок после засчитанного крика — приз второй раз не дают', r6 && !r6.auto && g.pl[0].s === 2);
        t('лото: «Строка» разыграна — другим строкам приза нет (вторая закрытая строка без конфет)', (() => { const h = play({}, [1, 12, 23, 34, 45, 5, 16, 27, 38, 49, 3]); for (let i = 0; i < 5; i++) L.draw(h); L.shout(h); for (let i = 0; i < 6; i++) L.draw(h); return h.pl[0].s === 2 && !h.pend && L.shout(h).r === 'early'; })());
    }
    {
        const g = play({}, [1, 12, 23, 34, 45, 2, 3]);
        for (let i = 0; i < 5; i++) L.draw(g);
        const r = L.draw(g);
        t('лото, не крикнули: следующий бочонок вытянут — «Строку» засчитал ТВ сам, без бонуса (1 конфета) (' + JSON.stringify(r && r.auto) + ')',
            r && r.auto && r.auto.kind === 'line' && r.auto.who.join() === '0' && r.n === 2 && g.pl[0].s === 1 && g.pl[0].bonus === 0 && !g.over);
        t('лото: после того как ТВ засчитал сам, крик — «Ещё рано!» (приза больше нет)', L.shout(g).r === 'early' && g.pl[0].s === 1);
    }
    {
        // ничья: оба закрывают строку одним бочонком (у обоих не хватает только 50: в C2 есть 50, в C1 — нет; общий — сделаем карточку с 50)
        const A = [[1, 12, 23, 34, 50], [5, 16, 27, 38, 49], [8, 19, 60, 71, 90]];
        const g = L.game({ names: ['Мама', 'Папа', 'Сын'], mode: 'normal', cards: [A, C2, [[3, 14, 25, 36, 47], [7, 18, 29, 40, 51], [4, 22, 62, 73, 88]]], bag: [1, 12, 23, 34, 6, 17, 28, 39, 50, 10, 11] });
        for (let i = 0; i < 9; i++) L.draw(g);
        t('лото, ничья: один бочонок (50) закрыл строки двоим — приз ждёт обоих', !!g.pend && g.pend.who.join() === '0,1');
        const sh = L.shout(g);
        t('лото, ничья: крик — обоим «Строка» и бонус (по 2), третьему ничего', sh.r === 'ok' && sh.who.join() === '0,1' && g.pl[0].s === 2 && g.pl[1].s === 2 && g.pl[2].s === 0);
        const h = L.game({ names: ['Мама', 'Папа', 'Сын'], mode: 'normal', cards: g.pl.map(p => p.card), bag: [1, 12, 23, 34, 6, 17, 28, 39, 50, 10, 11] });
        for (let i = 0; i < 10; i++) L.draw(h);
        t('лото, ничья без крика: ТВ засчитал обоим по 1', h.pl[0].s === 1 && h.pl[1].s === 1 && h.pl[2].s === 0);
    }
    /* ---- 5. «Лото!», короткая и обычная ---- */
    {
        const all1 = [].concat.apply([], C1);
        const g = play({}, [1, 12, 23, 34, 45].concat(all1.slice(5)).concat([2]));
        for (let i = 0; i < 5; i++) L.draw(g);
        L.shout(g);                                           // «Строка» +2
        for (let i = 0; i < 9; i++) L.draw(g);
        t('лото, «Обычная»: карточке не хватает одного — игра идёт, «Квартира» 90', !g.over && L.wait(C1, g.marks, true).map(z => z.n).join() === '90');
        L.draw(g);
        t('лото: последний бочонок закрыл карточку — «Лото!» ждёт крика', !!g.pend && g.pend.kind === 'loto' && !g.over);
        const sh = L.shout(g);
        t('лото, «Лото!» с криком: +3 и бонус +1 (всего 2 + 4 = 6), партия окончена', sh.r === 'ok' && sh.kind === 'loto' && sh.end === true && g.over && g.pl[0].s === 6 && g.pl[0].loto === true);
        t('лото: после конца партии бочонки не тянутся', L.draw(g) === null && L.shout(g).r === 'over');
        const h = play({}, [1, 12, 23, 34, 45].concat(all1.slice(5)).concat([2]));
        for (let i = 0; i < 15; i++) L.draw(h);
        const n0 = h.drawn.length, r = L.draw(h);
        t('лото, «Лото!» без крика: следующий ОК — ТВ засчитал сам (1 + 3 = 4, без бонусов), конец, новый бочонок не вытянут', r && r.auto && r.auto.kind === 'loto' && r.end === true && !r.n && h.over && h.pl[0].s === 4 && h.drawn.length === n0);
    }
    {
        const g = play({ mode: 'short' }, [1, 12, 23, 34, 45, 2]);
        for (let i = 0; i < 5; i++) L.draw(g);
        const sh = L.shout(g);
        t('лото, «Короткая»: первая «Строка» — конец партии (крик: 2 конфеты)', sh.r === 'ok' && sh.end === true && g.over && g.pl[0].s === 2);
        const h = play({ mode: 'short' }, [1, 12, 23, 34, 45, 2]);
        for (let i = 0; i < 5; i++) L.draw(h);
        const r = L.draw(h);
        t('лото, «Короткая» без крика: следующий ОК — «Строка» засчитана, конец, новый бочонок не вытянут', r && r.auto && r.end && h.over && h.pl[0].s === 1 && h.drawn.length === 5);
        t('лото: неизвестный режим — «Обычная»', L.game({ names: ['А', 'Б'], mode: 'xxx', rnd: seeded(1) }).mode === 'normal');
    }
    /* ---- 6. ОК не чаще раза в 700 мс ---- */
    t('лото: двойной ОК — второе нажатие через 699 мс не тянет, через 700 — тянет', L.guard(10000, 10699) === false && L.guard(10000, 10700) === true && L.guard(0, 5) === true);
    t('лото: часы ТВ отвели назад — ОК не застревает', L.guard(50000, 1000) === true);
    /* ---- 7. прозвища ---- */
    {
        const N = L.NICKS || {}, keys = Object.keys(N).map(Number);
        const BAD = /очко|туда.?сюда|чёрт|черт|водк|пив|вин[оа]|бутыл|рюмк|задниц|попа|жоп|секс|голы|пьян|курит|дурак|тюрьм|зон[аы]/i;
        t('лото: прозвища — около 30, у чисел 1–90, без грубых и взрослых (' + keys.length + ')', keys.length >= 28 && keys.length <= 40 && keys.every(n => n >= 1 && n <= 90) && keys.every(n => typeof N[n] === 'string' && N[n].length >= 2 && N[n].length <= 26 && !BAD.test(N[n])));
        t('лото: у 21 и 69 прозвищ нет (их народные — не для детей); у 8 и 90 — есть', L.nick(21) === '' && L.nick(69) === '' && !!L.nick(8) && !!L.nick(90));
    }
    /* ---- 8. где видно: вкладка «Лото» и раздел sec_loto (без гейта «Викторины»), выключатель ---- */
    const seen = (opt) => {
        const store = Object.assign({ bs_svc_mine: '["netflix","ny","sec_loto"]' }, (opt && opt.store) || {});
        const y = mk(Object.assign({}, opt, { store }));
        const ny = home(y, 'ny', 'movie');
        let ids = [], err = null;
        try { ids = y.M._svc.secList().map(c => c.id); } catch (e) { err = e; }
        return { y, ny, ids, sub: ny.keys.indexOf('sub:loto') >= 0, tab: ny.keys.indexOf('tab:sec_loto') >= 0, sec: ids.indexOf('sec_loto') >= 0, errs: [y.startErr, ny.err, err].filter(Boolean).map(e => String(e.message)) };
    };
    const why = r => ' (вкладки ' + r.ny.keys.join(',') + ', разделы ' + r.ids.join(',') + ', ошибки ' + JSON.stringify(r.errs) + ')';
    for (const [opt, label] of [[{}, 'браузер (нет tizen)'], [{ tizen: '2.4.30' }, 'пакет 2.4.30'], [{ tizen: '2.4.99' }, 'пакет 2.4.99'], [{ android: true }, 'Android-плагин']]) {
        const r = seen(opt);
        t('лото: ' + label + ' — «Лото» есть: вид в капсуле «Нового года», раздел sec_loto, сохранённая вкладка' + why(r), r.sub && r.tab && r.sec && !r.errs.length);
    }
    {
        const a = seen({}), b = seen({ tizen: '2.4.99' });
        t('лото: в капсуле «Нового года» «Лото» — последним; без «Викторины» сразу после «Клипов»' + why(a), subs(a.ny.keys) === NY_SUBS + ',sub:loto');
        t('лото: с «Викториной» (пакет 2.4.99) — сразу после неё' + why(b), subs(b.ny.keys) === NY_SUBS + ',sub:quiz,sub:loto');
        const ids = a.ids;
        t('лото: раздел sec_loto — в списке разделов (рядом с «Викториной», где она есть)', (() => { const q = b.ids.indexOf('sec_quiz'), l = b.ids.indexOf('sec_loto'); return ids.indexOf('sec_loto') >= 0 && q >= 0 && l === q + 1; })());
        const sl = (a.y.M._svc.secs || []).filter(c => c.id === 'sec_loto')[0];
        t('лото: раздел sec_loto — «Лото», свой экран (own), значок есть', !!sl && sl.name === 'Лото' && sl.own === true && typeof sl.go === 'function' && !!sl.ico);
        t('лото: «Лото» без запросов в сеть при постройке вкладок', a.y.calls.xhr.length === 0 && a.y.calls.reqs.filter(u => /loto/i.test(u)).length === 0);
    }
    for (const v of ['false']) {
        const r = seen({ store: { bs_loto: v } }), r2 = seen({ tizen: '2.4.99', store: { bs_loto: v } });
        t('лото, выключатель bs_loto = false: ни вида в капсуле, ни раздела, ни сохранённой вкладки' + why(r) + why(r2), !r.sub && !r.tab && !r.sec && !r2.sub && !r2.tab && !r2.sec && !r.errs.length);
        t('лото, выключатель: остальная капсула как была (браузер — без «Викторины», 2.4.99 — с ней)', subs(r.ny.keys) === NY_SUBS && subs(r2.ny.keys) === NY_SUBS + ',sub:quiz');
    }
    for (const v of ['true', '1', '', 'FALSE']) {
        const r = seen({ store: { bs_loto: v } });
        t('лото, выключатель: другое значение («' + v + '») — как без него, «Лото» есть', r.sub && r.sec && r.tab);
    }
    {
        const coll = o => { const y = mk(o || {}); let err = null; try { y.M._svc.pick(); } catch (e) { err = e; } return { err, ids: y.body.querySelectorAll('.bs-svp__t--coll').map(e => e.getAttribute('data-svc')) }; };
        const a = coll(), b = coll({ store: { bs_loto: 'false' } });
        t('лото: в окне «Мои сервисы» «Лото» — плиткой в «Подборках» (можно отметить), последней (' + a.ids.join() + (a.err ? ', ' + a.err.message : '') + ')', !a.err && a.ids[a.ids.length - 1] === 'sec_loto');
        t('лото, выключатель: в окне «Мои сервисы» плитки «Лото» нет (' + b.ids.join() + ')', !b.err && b.ids.length > 0 && b.ids.indexOf('sec_loto') < 0);
    }
    t('лото: L.on() — выключатель', (() => { const a = mk({ store: { bs_loto: 'false' } }), b = mk({}); return a.M._loto.on() === false && b.M._loto.on() === true; })());

    /* ---- 9. экран ---- */
    function screen(opt, stack) {
        const y = mk(Object.assign({ stack: stack || [] }, opt || {}));
        const Ctor = y.calls.comp.bs_loto, Sc = y.M._loto && y.M._loto.Screen;
        const r = { y, reg: typeof Ctor === 'function', real: false, err: null };
        if (!r.reg) return r;
        const obj = { url: '', title: 'Лото', component: 'bs_loto', page: 1 };
        try {
            const c = r.c = new Ctor(obj);
            r.real = !!Sc && c instanceof Sc;
            c.create();
            r.html = c.render(true);
            y.stack.push(obj);
            c.start(); y.flush();
        } catch (e) { r.err = e; }
        return r;
    }
    {
        const r = screen({});
        t('лото, экран: зарегистрирован у ядра (bs_loto)', r.reg);
        t('лото, экран: ядро открыло «Лото» первым экраном запуска (последнее место) — свежее лобби, без ошибок', r.real && !r.err && !!r.c.bs && r.c.bs.state().ph === 'lobby' && r.y.calls.replace.length === 0);
        t('лото, экран: без запросов в сеть (ни quiz.json, ни служба, ни ntfy)', r.y.calls.xhr.length === 0 && r.y.calls.reqs.length === 0);
        const st0 = r.c && r.c.bs.state();
        t('лото, лобби: по умолчанию 4 карточки с готовыми именами, «Обычная», фокус на «Раздать карточки» (' + JSON.stringify(st0 && { n: st0.n, names: st0.names, mode: st0.mode, area: st0.area }) + ')',
            !!st0 && st0.n === 4 && st0.names.join() === 'Мама,Папа,Бабушка,Дедушка' && st0.mode === 'normal' && st0.area === 'start');
        const text = r.html ? r.html.textContent : '';
        t('лото, лобби: подсказка про малыша и гостей, строка «Игра», кнопка «Раздать карточки»', /малыш — в паре со взрослым/.test(text) && /гостей больше шести — играйте парами/.test(text) && /Игра/.test(text) && /Обычная/.test(text) && /Раздать карточки/.test(text));
        const nodesLobby = r.html ? r.html.all().length : 999;
        // 6 карточек, короткая: раздать, тянуть до конца
        r.c.bs.fast(0);
        r.c.bs.cfg({ n: 6, mode: 'normal' });
        const st1 = r.c.bs.state();
        r.c.bs.key('ok');
        const st2 = r.c.bs.state();
        const nodesPlay = r.html.all().length;
        t('лото, экран: 6 карточек — раздали, игра (' + JSON.stringify({ ph: st2.ph, pl: st2.pl.length, names: st2.pl.map(p => p.n) }) + ')', st1.n === 6 && st2.ph === 'play' && st2.pl.length === 6 && st2.pl.map(p => p.n).join() === 'Мама,Папа,Бабушка,Дедушка,Сын,Дочь');
        t('лото, экран: узлов ≤ 200 со скрытыми (лобби ' + nodesLobby + ', игра 6 карточек ' + nodesPlay + ')', nodesLobby <= 200 && nodesPlay <= 200);
        const cells = r.html.querySelectorAll('.bs-lt__c');
        t('лото, экран: 6 × 15 чисел — по узлу на число, без обёрток (' + cells.length + ' клеток)', cells.length === 90 && cells.every(e => e.children.length === 0));
        const turn0 = st2.turn;
        r.c.bs.key('ok');
        t('лото, экран: ОК сразу после «Раздать карточки» (быстрее 700 мс) — бочонок не тянется (двойное нажатие)', r.c.bs.state().drawn === 0);
        r.c.bs.unguard();
        const now0 = Date.now();
        r.c.bs.key('ok');
        const st3 = r.c.bs.state();
        t('лото, экран: ОК — бочонок, «Тянет» переходит к следующему (' + turn0 + ' → ' + st3.turn + ')', st3.drawn === 1 && st3.turn !== turn0 && /^Тянет: /.test(r.html.querySelector('.bs-lt__turn').textContent));
        r.c.bs.key('ok');
        t('лото, экран: второй ОК сразу же (быстрее 700 мс) — бочонок не тянется', r.c.bs.state().drawn === 1 || Date.now() - now0 >= 700);
        const sh = r.c.bs.key('up'), st4 = r.c.bs.state();
        t('лото, экран: ▲ «Крикнули!» без закрытой строки — «Ещё рано!», без штрафа', /Ещё рано/.test(st4.msg) && st4.pl.every(p => p.s === 0));
        // доиграть: часы ОК подвинем
        let guardN = 0;
        while (!r.c.bs.state().over && guardN++ < 200) { r.c.bs.unguard(); r.c.bs.key('ok'); }
        const st5 = r.c.bs.state();
        r.y.flush();
        t('лото, экран: партия доиграна до «Лото!» — итоги, у кого-то конфеты (' + JSON.stringify(st5.pl.map(p => p.s)) + ')', st5.over && r.c.bs.state().ph === 'final' && st5.pl.some(p => p.s >= 3));
        t('лото, экран: итоги — узлов ≤ 200 (' + r.html.all().length + ')', r.html.all().length <= 200);
        // «Ещё партию» — те же имена
        r.c.bs.unguard(); r.c.bs.key('ok');
        const st6 = r.c.bs.state();
        t('лото, итоги: «Ещё партию» — новая игра с теми же именами и пустыми карточками', st6.ph === 'play' && st6.pl.map(p => p.n).join() === st2.pl.map(p => p.n).join() && st6.drawn === 0 && st6.pl.every(p => p.s === 0));
        let destroyErr = null;
        try { r.c.pause(); r.c.destroy(); } catch (e) { destroyErr = e; }
        t('лото, экран: пауза и выход без ошибок, экран убран', !destroyErr && !r.html.parentNode);
    }
    {
        const r = screen({ store: { bs_loto: 'false' } });
        t('лото, выключатель: ядро открывает «Лото» первым экраном — не игра, на главную', r.reg && !r.real && !r.err && r.y.calls.replace.length === 1 && r.y.calls.replace[0].o.component === 'main');
    }
    {
        const s = fs.readFileSync(path.join(SRC, 'bsstream.js'), 'utf8');
        t('лото: вкладка «Лото» открывается только по ОК (как «Викторина»): фокус не меняет экран, ОК — lotoOpen',
            /key === 'sub:quiz' \|\| key === 'sub:loto'\) return;/.test(s) && /if \(key === 'sub:loto'\) return lotoOpen\(\);/.test(s));
        t('лото: экран зарегистрирован рядом с «Викториной» (C_LT, LotoComp)', /L\.Component\.add\(C_QZ, QuizComp\);[^\n]*\n\s*L\.Component\.add\(C_LT, LotoComp\);/.test(s));
    }
}
module.exports = run;

if (require.main === module) {
    let pass = 0, fail = 0;
    run((name, cond) => { if (cond) pass++; else { fail++; console.log('FAIL', name); } });
    console.log(pass + ' passed, ' + fail + ' failed');
    process.exit(fail ? 1 : 0);
}
