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

/* Устройства (ревью 1, L1): играть можно только пультом (ТВ, приставка) или клавиатурой (компьютер) — экрана касанием у лото
 * нет. media({hover, pointer}) — matchMedia этого устройства: '(hover: hover) and (pointer: fine)' и подобные запросы. */
const media = f => q => q.split(',').some(alt => { const l = alt.match(/\([\w-]+:\s*[\w-]+\)/g) || []; return l.length > 0 && l.every(x => { const m = /\(([\w-]+):\s*([\w-]+)\)/.exec(x); return f[m[1]] === m[2]; }); });
const UA_WIN = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const UA_PHONE = 'Mozilla/5.0 (Linux; Android 14; SM-S921B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const UA_TAB = 'Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const UA_IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';
const MOUSE = media({ hover: 'hover', pointer: 'fine' }), FINGER = media({ hover: 'none', pointer: 'coarse' });
const DEV = {
    tv: { tizen: '2.4.100' },                                              // наш пакет на ТВ Samsung — пульт
    atv: { android: true },                                                // Android-плагин на приставке без сенсора — пульт
    pc: { ua: UA_WIN, w: 1920, h: 1080, mm: MOUSE },                       // компьютер: мышь и клавиатура
    pcSmall: { ua: UA_WIN, w: 1200, h: 800, mm: MOUSE },                   // окно компьютера 1025–1280 px (phoneLook там тоже true)
    phone: { ua: UA_PHONE, w: 390, h: 844, touch: true, mm: FINGER },      // телефон: сайт sunic.stream/lampa в браузере
    plugPhone: { android: true, ua: UA_PHONE, w: 390, h: 844, touch: true, mm: FINGER },   // Android-плагин на телефоне
    tablet: { ua: UA_TAB, w: 1280, h: 800, touch: true, mm: FINGER },      // планшет
    ipad: { ua: UA_IPAD, w: 1366, h: 1024, touch: true, mm: FINGER }       // iPad Pro в альбомной: ядро и phoneLook считают его «ТВ»
};
const dev = (d, o) => Object.assign({}, DEV[d], o || {});
/** Часы проверки: Date.now песочницы — тот же Date (ctx.Date), двигаем вручную; done() — вернуть настоящие. */
function clock() { const real = Date.now; let T = real(); Date.now = () => T; return { go: ms => { T += ms; }, done: () => { Date.now = real; } }; }
const RU = '[А-Яа-яЁё]';
const word = w => new RegExp('(^|[^А-Яа-яЁё])' + w + '(?!' + RU + ')');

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
    for (const [opt, label] of [[DEV.pc, 'компьютер (браузер, мышь и клавиатура)'], [{ tizen: '2.4.30' }, 'пакет 2.4.30'], [{ tizen: '2.4.99' }, 'пакет 2.4.99'], [{ android: true }, 'Android-плагин на приставке']]) {
        const r = seen(opt);
        t('лото: ' + label + ' — «Лото» есть: вид в капсуле «Нового года», раздел sec_loto, сохранённая вкладка' + why(r), r.sub && r.tab && r.sec && !r.errs.length);
    }
    // ревью 1, L1: телефон и планшет — экрана касанием у лото нет (все клавиши — пульт), подсказки про пульт там неправда
    // (правило 17): «Лото» видно только там, где есть пульт (BSDevice.tv()) или клавиатура с мышью (desktopHome)
    for (const [d, label] of [['tv', 'ТВ Samsung (наш пакет 2.4.100)'], ['atv', 'Android-плагин на приставке (пульт, без сенсора)'], ['pc', 'компьютер 1920 (мышь и клавиатура)'], ['pcSmall', 'окно компьютера 1200 px (мышь)']]) {
        const r = seen(DEV[d]);
        t('лото, устройство: ' + label + ' — «Лото» есть (вид в капсуле, раздел, сохранённая вкладка, L.on())' + why(r), r.sub && r.tab && r.sec && !r.errs.length && r.y.M._loto.on() === true);
    }
    for (const [d, label] of [['phone', 'телефон 390×844 (сайт в браузере)'], ['plugPhone', 'Android-плагин на телефоне'], ['tablet', 'планшет 1280×800'], ['ipad', 'iPad Pro 1366×1024 в альбомной']]) {
        const r = seen(DEV[d]);
        t('лото, устройство (ревью 1, L1): ' + label + ' — касанием играть нечем: «Лото» нет — ни вида в капсуле, ни раздела, ни сохранённой вкладки, L.on() = false' + why(r),
            !r.sub && !r.tab && !r.sec && !r.errs.length && r.y.M._loto.on() === false);
        t('лото, устройство (ревью 1, L1): ' + label + ' — остальная капсула «Нового года» на месте' + why(r), subs(r.ny.keys) === NY_SUBS);
    }
    {
        const a = seen(DEV.pc), b = seen({ tizen: '2.4.99' });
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
        const r = seen(dev('pc', { store: { bs_loto: v } }));
        t('лото, выключатель: другое значение («' + v + '») — как без него, «Лото» есть', r.sub && r.sec && r.tab);
    }
    {
        const coll = o => { const y = mk(o || {}); let err = null; try { y.M._svc.pick(); } catch (e) { err = e; } return { err, ids: y.body.querySelectorAll('.bs-svp__t--coll').map(e => e.getAttribute('data-svc')) }; };
        const a = coll(DEV.pc), b = coll(dev('pc', { store: { bs_loto: 'false' } })), c = coll(DEV.phone);
        t('лото: в окне «Мои сервисы» «Лото» — плиткой в «Подборках» (можно отметить), последней (' + a.ids.join() + (a.err ? ', ' + a.err.message : '') + ')', !a.err && a.ids[a.ids.length - 1] === 'sec_loto');
        t('лото, выключатель: в окне «Мои сервисы» плитки «Лото» нет (' + b.ids.join() + ')', !b.err && b.ids.length > 0 && b.ids.indexOf('sec_loto') < 0);
        t('лото, телефон (ревью 1, L1): в окне «Мои сервисы» плитки «Лото» нет (' + c.ids.join() + (c.err ? ', ' + c.err.message : '') + ')', !c.err && c.ids.length > 0 && c.ids.indexOf('sec_loto') < 0);
    }
    t('лото: L.on() — выключатель', (() => { const a = mk(dev('pc', { store: { bs_loto: 'false' } })), b = mk(DEV.pc); return a.M._loto.on() === false && b.M._loto.on() === true; })());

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
        const r = screen(DEV.tv);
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
    for (const d of ['phone', 'plugPhone', 'tablet']) {
        const r = screen(DEV[d]);
        t('лото, ' + d + ' (ревью 1, L1): ядро открывает «Лото» первым экраном (последнее место, ссылка) — не игра, на главную', r.reg && !r.real && !r.err && r.y.calls.replace.length === 1 && r.y.calls.replace[0].o.component === 'main');
    }
    /* ---- 10. подсказки — правда для устройства (ревью 1, L1; правило 17): ТВ — пульт, компьютер — клавиатура ---- */
    {
        const pass = d => {
            const r = screen(DEV[d]), o = { err: r.err, real: r.real };
            if (!r.real) return o;
            const s = r.c.bs, q = c => (r.html.querySelector(c) || { textContent: '' }).textContent;
            s.fast(0); s.chimes(() => false);
            o.lobby = q('.bs-lt__hint'); o.sub = q('.bs-lt__sub'); o.rules = q('.bs-lt__rules'); o.all = r.html.textContent;
            s.key('up'); o.rows = q('.bs-lt__hint'); s.key('down');
            s.cfg({ n: 2, mode: 'short' }); s.unguard(); s.key('ok');
            o.play = q('.bs-lt__hint'); o.msg = q('.bs-lt__msg'); o.nick = q('.bs-lt__nick');
            for (let i = 0; i < 150 && !s.state().over; i++) { s.unguard(); s.key('ok'); }
            s.unguard(); s.key('ok'); r.y.flush();
            o.ph = s.state().ph; o.fin = q('.bs-lt__hint');
            return o;
        };
        const tv = pass('tv'), pc = pass('pc');
        const J = o => JSON.stringify(o && { lobby: o.lobby, rows: o.rows, play: o.play, fin: o.fin, sub: o.sub, msg: o.msg, nick: o.nick, ph: o.ph, err: o.err && String(o.err.message) });
        t('лото, ТВ: подсказки пульта — «ОК — раздать карточки», «◀ ▶ — изменить · ▲ ▼ — строка», «ОК — тянуть бочонок · ▲ — «Крикнули!» · Назад — меню», «Только телевизор и пульт» (' + J(tv) + ')',
            tv.real && !tv.err && /ОК — раздать карточки/.test(tv.lobby) && /Назад — выйти/.test(tv.lobby) && /◀ ▶ — изменить · ▲ ▼ — строка/.test(tv.rows) &&
            /ОК — тянуть бочонок · ▲ — «Крикнули!» · Назад — меню/.test(tv.play) && /Только телевизор и пульт/.test(tv.sub) && /ОК — тянуть бочонок/.test(tv.rules) && /▲/.test(tv.rules) &&
            /тяните первый бочонок — ОК/.test(tv.msg) && tv.ph === 'final' && /ОК — дальше · Назад — к игрокам/.test(tv.fin));
        t('лото, компьютер (ревью 1, L1): подсказки клавиатуры — Enter, ←/→, ↑/↓, Esc; нет «ОК», «▲», «Назад», «пульт», «телевизор» (' + J(pc) + ')',
            pc.real && !pc.err && /Enter — раздать карточки/.test(pc.lobby) && /Esc — выйти/.test(pc.lobby) && /← → — изменить · ↑ ↓ — строка/.test(pc.rows) &&
            /Enter — тянуть бочонок · ↑ — «Крикнули!» · Esc — меню/.test(pc.play) && /клавиатур/.test(pc.sub) && /Enter — тянуть бочонок/.test(pc.rules) && /↑/.test(pc.rules) &&
            /тяните первый бочонок — Enter/.test(pc.msg) && pc.ph === 'final' && /Enter — дальше · Esc — к игрокам/.test(pc.fin) &&
            ![pc.lobby, pc.rows, pc.play, pc.fin, pc.msg, pc.nick, pc.sub, pc.rules].some(x => word('ОК').test(x) || /▲|▼|◀|▶|Назад|пульт|елевизор/.test(x)) &&
            // весь экран лобби: значения строк «◀ 4 ▶» — стрелки-украшения у значения (меняются ← →), их не считаем
            !(word('ОК').test(pc.all) || /▲|▼|Назад|пульт|елевизор/.test(pc.all.replace(/◀ [^◀▶]+ ▶/g, ''))));
    }
    /* ---- 11. итоги не пропускаются ритмичным ОК (ревью 1, L2) ---- */
    // ребёнок тянет бочонки, нажимая ОК раз в секунду, и не кричит: ОК после «Лото!» не должен сразу открыть итоги, а следующий —
    // начать новую партию (конфеты пропали бы, итогов никто не видел). Надпись приза — до итогов (2,6 с), на итогах ОК — не раньше 2 с.
    const toLoto = (r, c) => { const s = r.c.bs; s.fast(0); s.chimes(() => false); s.cfg({ n: 2, mode: 'normal' }); s.key('ok'); let i = 0; while (s.state().pend !== 'loto' && !s.state().over && i++ < 150) { c.go(1000); s.key('ok'); } return s.state().pend === 'loto'; };
    {
        const c = clock();
        try {
            const r = screen(DEV.tv), s = r.c && r.c.bs;
            const ready = !!s && toLoto(r, c);
            c.go(1000); s.key('ok');                              // ОК без крика: «Лото!» засчитал Дед Мороз — партия окончена, надпись приза
            const a = s.state();
            c.go(1000); s.key('ok');                              // ещё ОК через секунду — надпись приза держится
            const b = s.state();
            c.go(1600); r.y.flush();                              // 2,6 с — итоги по таймеру
            const f = s.state();
            c.go(300); s.key('ok');                               // ОК сразу после итогов
            c.go(1000); s.key('ok');                              // и через секунду
            const g = s.state();
            c.go(1000); s.key('ok');                              // на итогах больше 2 с — «Ещё партию»
            const h = s.state();
            const J = x => JSON.stringify(x && { ph: x.ph, over: x.over, msg: x.msg, s: x.pl.map(p => p.s), drawn: x.drawn });
            t('лото, итоги (ревью 1, L2): ритмичный ОК без крика после «Лото!» — надпись приза держится до итогов (2,6 с), ОК на итогах раньше 2 с не начинает новую партию, конфеты на месте (' + [a, b, f, g, h].map(J).join(' → ') + ')',
                ready && a.ph === 'play' && a.over && /^Лото!/.test(a.msg) && b.ph === 'play' && /^Лото!/.test(b.msg) && f.ph === 'final' && g.ph === 'final' && g.pl.some(p => p.loto && p.s >= 3) && h.ph === 'play' && h.drawn === 0);
        } finally { c.done(); }
    }
    {
        const c = clock();
        try {
            const r = screen(DEV.tv), s = r.c && r.c.bs;
            const ready = !!s && toLoto(r, c);
            c.go(5000); s.key('up');                              // ▲ «Крикнули!» — «Лото!» +3 и бонус, партия окончена
            const a = s.state();
            c.go(2600); r.y.flush();                              // итоги — по таймеру через 2,6 с
            const f = s.state();
            c.go(100); s.key('ok');                               // ОК в тот же миг (хотели тянуть бочонок)
            const g = s.state();
            t('лото, итоги (ревью 1, L2): «Лото!» по крику, итоги по таймеру — ОК в тот же миг новую партию не начинает (' + JSON.stringify([a.ph, a.over, f.ph, g.ph, g.pl.map(p => p.s)]) + ')',
                ready && a.ph === 'play' && a.over && f.ph === 'final' && g.ph === 'final' && g.pl.some(p => p.loto && p.s >= 4));
        } finally { c.done(); }
    }
    /* ---- 12. ревью 1, P3: «Квартира», надписи, куранты, пауза и выход ---- */
    {
        t('лото (ревью 1, L7): имена — «А», «А и Б», «А, Б и В»', L.and(['А']) === 'А' && L.and(['А', 'Б']) === 'А и Б' && L.and(['А', 'Б', 'В']) === 'А, Б и В');
        const kv = n => L.kv(['Мама', 'Папа', 'Бабушка', 'Дедушка', 'Сын', 'Дочь'].slice(0, n).map((x, i) => ({ n: x, w: [10 + i] })));
        t('лото (ревью 1, L5/L7): «Квартира!» — две строки одной карточки, трое по именам, больше — двое и «ещё у …» (столбец слева — до 6 строк) (' + [1, 3, 4, 6].map(kv).join(' | ') + ')',
            L.kv([{ n: 'Мама', w: [47] }]) === 'Квартира! Мама ждёт 47' && L.kv([{ n: 'Мама', w: [47, 12] }]) === 'Квартира! Мама ждёт 47 и 12' &&
            kv(3) === 'Квартира! Мама ждёт 10, Папа ждёт 11, Бабушка ждёт 12' && kv(4) === 'Квартира! Мама ждёт 10, Папа ждёт 11 — и ещё у двоих' &&
            kv(5) === 'Квартира! Мама ждёт 10, Папа ждёт 11 — и ещё у троих' && kv(6) === 'Квартира! Мама ждёт 10, Папа ждёт 11 — и ещё у четверых');
    }
    // партия на ТВ: 2 карточки, «Обычная», куранты выключены; one(n) — бочонок n (загадку — сразу открыть), draws(l) — по очереди
    const party = o => {
        o = o || {};
        const r = screen(DEV.tv), s = r.c.bs;
        s.fast(o.nickMs || 0); s.chimes(() => false); s.cfg({ n: 2, mode: 'normal' }); s.unguard(); s.key('ok');
        r.s = s;
        r.one = n => { s.stack([n]); s.unguard(); s.key('ok'); if (s.state().riddle) { s.unguard(); s.key('ok'); } return s.state(); };
        r.draws = l => { let st = null; l.forEach(n => { st = r.one(n); }); return st || s.state(); };
        return r;
    };
    const waits = (msg, who) => (((msg.split(who + ' ждёт ')[1] || '').split(/,|—/)[0]).match(/\d+/g) || []).map(Number);
    {
        const r = party(), C = r.s.state().pl[0].card;
        const a = r.draws(C[0].slice(0, 4)), b = r.draws(C[1].slice(0, 4));
        t('лото (ревью 1, L5): у карточки ждут две строки — «Квартира» и второй, когда она появилась позже первой (' + a.msg + ' → ' + b.msg + ')',
            waits(a.msg, 'Мама').indexOf(C[0][4]) >= 0 && waits(b.msg, 'Мама').indexOf(C[1][4]) >= 0 && b.pl[0].wait.length === 2);
    }
    {
        // ▲ во время загадки открывает число молча («Ещё рано!» на экране): «Квартира» этого бочонка — на следующем, не пропадает
        let res = null;
        for (let k = 0; k < 8 && !res; k++) {
            const r = party({ nickMs: 3000 }), row = r.s.state().pl[0].card.find(rw => rw.some(n => L.nick(n)));
            if (!row) continue;
            const nk = row.find(n => L.nick(n)), rest = row.filter(n => n !== nk);
            r.draws(rest.slice(0, 3));
            r.s.stack([nk]); r.s.unguard(); r.s.key('ok');
            const q = r.s.state();
            r.s.key('up');
            const a = r.s.state(), nx = a.left.filter(n => n !== rest[3] && !L.nick(n))[0];
            if (q.riddle !== nk || !/Ещё рано/.test(a.msg)) continue;   // Папа закрыл строку теми же числами — другой случай
            res = { a: a.msg, b: r.one(nx).msg, want: rest[3] };
        }
        t('лото (ревью 1, L5): «Квартира», открытая молча (▲ по загадке), — на следующем бочонке (' + JSON.stringify(res) + ')', !!res && waits(res.b, 'Мама').indexOf(res.want) >= 0);
    }
    {
        const r = party(), M0 = r.s.state().pl[0].card[0];
        r.draws(M0);
        r.s.key('up');
        const won = r.s.state();
        r.one(won.left.filter(n => !L.nick(n))[0]);
        r.s.key('up');
        const m = r.s.state().msg, rules = (r.html.querySelector('.bs-lt__rules') || { textContent: '' }).textContent;
        t('лото (ревью 1, L6): после «Строки» ▲ — «Строка уже разыграна — теперь до «Лото!»», не «Ничего не закрыто»; в правилах — «Первая закрытая строка в игре» (' + won.msg + ' → ' + m + ')',
            /^Строка! Мама/.test(won.msg) && /^Строка уже разыграна — теперь до «Лото!»/.test(m) && /Первая закрытая строка в игре — «Строка!»/.test(rules));
    }
    {
        const r = party();
        r.s.chimes(() => true); r.s.unguard(); r.s.key('ok');
        const st = r.s.state(), hint = r.html.querySelector('.bs-lt__hint').textContent, keg = r.html.querySelector('.bs-lt__keg').textContent;
        t('лото (ревью 1, L7): куранты — подсказка «Куранты!…», не «ОК — тянуть бочонок»; в бочонке не число «12» (' + [st.ph, hint, keg].join(' | ') + ')',
            st.ph === 'chimes' && /^Куранты!/.test(hint) && !/тянуть бочонок|Крикнули/.test(hint) && !/\d/.test(keg));
    }
    {
        // ядро убирает закрытый экран через 200 мс после старта предыдущего; за это время открыли «Лото» снова
        const y = mk(DEV.tv), Ctor = y.calls.comp.bs_loto, z = () => y.M._state.qz || {};
        const o1 = { url: '', title: 'Лото', component: 'bs_loto', page: 1 }, o2 = Object.assign({}, o1);
        const A = new Ctor(o1); A.create(); y.stack.push(o1); A.start();
        const B = new Ctor(o2); B.create(); y.stack.push(o2); B.start();
        const before = { paused: z().paused, mine: z().screen === B };
        A.destroy();
        const after = { paused: z().paused, mine: z().screen === B };
        B.destroy();
        t('лото (ревью 1, L3): старый экран, убранный ядром позже, не глушит новый — пауза звука и владелец остаются нового; свой выход — пауза, владельца нет (' + JSON.stringify([before, after, z().paused, z().screen === null]) + ')',
            before.paused === false && before.mine && after.paused === false && after.mine && z().paused === true && z().screen === null);
    }
    {
        // ревью 2, N1: класс bs-lt-on на body (под игрой спрятаны меню «Стрима» .bs-tn и неактивные экраны, у шапки — отступ
        // безопасной зоны) снимает только экран, который его поставил. Ядро при «Назад» (backward) паузу не зовёт и убирает экран
        // через 200 мс — за это время «Лото» могли открыть снова. В песочнице classList нет — даём его body этих запусков.
        const lt = y => { const b = y.body, has = c => (' ' + b.className + ' ').indexOf(' ' + c + ' ') >= 0;
            b.classList = { contains: has, add(...l) { l.forEach(c => { if (!has(c)) b.className = (b.className + ' ' + c).trim(); }); },
                remove(...l) { b.className = b.className.split(/\s+/).filter(c => c && l.indexOf(c) < 0).join(' '); } };
            return () => has('bs-lt-on'); };
        const open = (y, comp) => { const o = { url: '', title: comp, component: comp, page: 1 }, c = new y.calls.comp[comp](o); c.create(); y.stack.push(o); c.start(); return c; };
        // 1) вышли из «Лото» и в первые 200 мс открыли его снова: старый экран убран позже — класс у нового остаётся
        const y1 = mk(DEV.tv), on1 = lt(y1), A = open(y1, 'bs_loto'), B = open(y1, 'bs_loto');
        const r1 = [on1()]; A.destroy(); r1.push(on1()); B.destroy(); r1.push(on1());
        // 2) вышли из «Лото» и в первые 200 мс открыли «Викторину» (общий звук — qz().screen — теперь её): класс лото снят
        const y2 = mk(DEV.tv), on2 = lt(y2), A2 = open(y2, 'bs_loto'), Q = open(y2, 'bs_quiz');
        const r2 = [on2(), y2.M._state.qz.screen === Q]; A2.destroy(); r2.push(on2());
        try { Q.pause(); Q.destroy(); } catch (e) { r2.push(String(e.message)); }
        // 3) два «Лото» в истории: первое закрыли другим экраном, с него открыли второе; вышли из второго, вернулись к первому, вышли
        const y3 = mk(DEV.tv), on3 = lt(y3), A3 = open(y3, 'bs_loto');
        A3.pause();
        const B3 = open(y3, 'bs_loto'), r3 = [on3()]; B3.destroy(); r3.push(on3());
        A3.start(); r3.push(on3()); A3.destroy(); r3.push(on3());
        t('лото (ревью 2, N1): класс bs-lt-on — только свой: старый экран, убранный ядром позже, не снимает его у нового «Лото»; «Викторина» сразу после выхода — снят; два «Лото» в истории — у того, что на экране (' + JSON.stringify([r1, r2, r3]) + ')',
            r1.join() === 'true,true,false' && r2.join() === 'true,true,false' && r3.join() === 'true,false,true,false');
    }
    {
        // цветные кнопки пульта: ядро (ServiceRemoteFavorites) на keydown 403–406 открывает «Закладки», «Нравится», «Позже»,
        // «Историю» поверх любого экрана, кроме плеера; слушает window без capture — наш capture на window успевает раньше
        const y = mk(DEV.tv), Ctor = y.calls.comp.bs_loto, W = [];
        y.ctx.addEventListener = (tp, f, c) => { W.push({ tp, f, c: !!c }); };
        y.ctx.removeEventListener = (tp, f, c) => { for (let i = W.length - 1; i >= 0; i--) if (W[i].tp === tp && W[i].f === f && W[i].c === !!c) W.splice(i, 1); };
        const kd = () => W.filter(o => o.tp === 'keydown' && o.c);
        const press = c => { const e = { keyCode: c, which: c, p: 0, s: 0, preventDefault() { this.p++; }, stopImmediatePropagation() { this.s++; }, stopPropagation() { this.s++; } };
            kd().forEach(o => o.f(e)); return e; };
        const o = { url: '', title: 'Лото', component: 'bs_loto', page: 1 }, A = new Ctor(o);
        A.create(); y.stack.push(o); A.start(); y.flush();
        const n1 = kd().length, col = [403, 404, 405, 406].map(press), ok13 = press(13), up = press(38);
        const C = y.ctx.Lampa.Controller, en0 = C.enabled;
        C.enabled = () => ({ name: 'select' }); const sel = press(404); C.enabled = en0;
        y.ctx.Lampa.Player = { opened: () => true }; const pl = press(404); delete y.ctx.Lampa.Player;
        A.pause(); const offPause = kd().length, ps = press(404);
        A.start(); y.flush(); const back = kd().length, again = press(405);
        A.destroy(); const offEnd = kd().length;
        const R = { n1, col: col.map(e => e.s + '/' + e.p), ok13: ok13.s + ok13.p, up: up.s + up.p, sel: sel.s, pl: pl.s, offPause, ps: ps.s, back, again: again.s, offEnd };
        t('лото (ревью 1, L9): цветные кнопки (403–406) на экране лото не уходят в ядро («Закладки», «Нравится», «Позже», «История» поверх игры); ОК, стрелки, ' +
            'окно ядра поверх (Select), плеер — как были; на паузе и после выхода перехвата нет, вернулись — снова один (' + JSON.stringify(R) + ')',
            n1 === 1 && col.every(e => e.s >= 1 && e.p >= 1) && R.ok13 === 0 && R.up === 0 && R.sel === 0 && R.pl === 0 &&
            offPause === 0 && R.ps === 0 && back === 1 && R.again >= 1 && offEnd === 0);
    }
    {
        const c = clock();
        try {
            const r = screen(DEV.tv), s = r.c.bs;
            const ready = toLoto(r, c);
            c.go(1000); s.key('up');                              // «Лото!» по крику — итоги через 2,6 с
            r.c.pause(); r.y.flush();                             // поверх открыли другой экран (бот «продолжить», ссылка)
            const a = s.state();
            r.c.start(); r.y.flush();                             // вернулись
            const b = s.state();
            t('лото (ревью 1, L4): партия кончилась, экран закрыли другим — итоги (мелодия, «Игра окончена!») за чужим экраном не идут; вернулись — итоги (' + [a.ph, b.ph].join(' → ') + ')',
                ready && a.ph === 'play' && a.over && b.ph === 'final');
        } finally { c.done(); }
    }
    {
        let res = null;
        for (let k = 0; k < 8 && !res; k++) {
            const r = party({ nickMs: 3000 }), nk = r.s.state().left.filter(n => L.nick(n))[0];
            if (!nk) continue;
            r.s.stack([nk]); r.s.unguard(); r.s.key('ok');
            const a = r.s.state();
            r.c.pause();
            res = { nk, a: a.msg, ar: a.riddle, b: r.s.state().msg, br: r.s.state().riddle, keg: r.html.querySelector('.bs-lt__keg').textContent };
        }
        t('лото (ревью 1, L4): загадка на экране, экран закрыли — число открыто, надпись обычная («прозвище — число!»), не «Загадка!» (' + JSON.stringify(res) + ')',
            !!res && res.ar === res.nk && /Загадка/.test(res.a) && res.br === 0 && !/Загадка/.test(res.b) && res.keg === String(res.nk) && (res.b.indexOf(L.nick(res.nk) + ' — ' + res.nk) === 0 || /^Квартира/.test(res.b)));
    }
    {
        const r = screen(DEV.tv), st = r.y.document.getElementById('bs-lt-css'), css = st ? st.textContent : '';
        const rowRule = (/\.bs-lt__row\{[^}]*\}/.exec(css) || [''])[0];
        t('лото (ревью 1, L10): полоса цвета — только у строк игроков; у «Карточек» и «Игры» прозрачной полосы нет (кольцо фокуса — от края строки)',
            !!rowRule && !/border-left/.test(rowRule) && /\.bs-lt__row--p\{border-left:\.5em solid transparent/.test(css));
        t('лото (ревью 1, L7): надпись слева — до 6 строк (max-height 7.8em)', /\.bs-lt__msg\{[^}]*max-height:7\.8em/.test(css));
        const lob = () => r.html.querySelector('.bs-lt__lobby').textContent;
        const n1 = lob(); r.c.bs.cfg({ mode: 'short' }); const n2 = lob();
        t('лото (ревью 1, L12): строка «Игра» — коротко: «Обычная — до «Лото!»», «Короткая — до строки»', /◀ Обычная — до «Лото!» ▶/.test(n1) && /◀ Короткая — до строки ▶/.test(n2));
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
