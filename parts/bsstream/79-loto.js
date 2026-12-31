//!part Часть 79 файла src/bsstream.js (2026-12-31): «Лото Деда Мороза» — семейное лото за столом, только ТВ и пульт (без телефонов и QR).
//!part Правьте здесь, не в src/bsstream.js; затем соберите: python tools/join.py (сверка: --check).
//!part Звук, голос, куранты, пьедестал и выход берём из 78-quiz.js (quizSfx, QZ_MEL, quizSay, quizHush, quizChimes, quizPodium, quizLeave).
    /* ---------- «Лото Деда Мороза» ----------
     * Владелец 2026-12-31: «Ещё одна идея к викторине… рядом с викториной лото… для компании… за столом у нас телевизор
     * большой стоит… с телефоном, может без телефона… сам смотри». Проект: lotto-design.md (вариант A, только ТВ).
     *  • Лобби: 2–6 карточек, имена из готовых (←/→), цвет сам; «Игра: Обычная / Короткая»; «Раздать карточки».
     *  • Карточка: 15 чисел, 3 строки по 5, без пустых клеток, в строке не больше одного числа из десятка (1–9, 10–19 … 80–90),
     *    по возрастанию. Мешок 1–90 без повторов. ОК тянет бочонок (не чаще раза в 700 мс), «Тянет: Бабушка» идёт по кругу —
     *    подсказка, не замок. Число читает вслух тот, кто тянет; ТВ отмечает его на всех карточках сам.
     *  • У ~30 чисел — народное прозвище: 3 с видно только его (загадка), потом число. Список семейный, без грубых.
     *  • «Квартира!» — строке не хватает одного числа (после «Строки» — карточке до «Лото!»): строка светится, «ждёт 47».
     *  • Призы: «Строка!» — первая закрытая строка в игре, 1 конфетка; «Лото!» — вся карточка, 3 конфетки и конец партии; закрыли
     *    одним бочонком двое — приз обоим. ▲ «Крикнули!» проверяет все карточки: есть незасчитанный приз — фанфары и +1 конфетка
     *    «успел крикнуть»; нет — «Ещё рано!» без штрафа. Следующий бочонок вытянут без крика — приз засчитывает ТВ сам, без бонуса.
     *  • «Короткая» — до первой «Строки» (~5 минут), «Обычная» — до «Лото!» (10–12 минут). «Назад» — «Продолжить / Новая
     *    партия / Выйти». Итоги — пьедестал по конфеткам (quizPodium), «Ещё партию» с теми же именами.
     *  • Звук — quizSfx и мотивы QZ_MEL; голос Деда Мороза — только события через quizSay (не больше LT_SAY_MAX за партию; без
     *    ключа Gemini игра идёт молча со звуками). Куранты (quizChimes) ставят игру на паузу до полуночи. Заставка Lampa идущую
     *    игру не закрывает (как в «Викторине»: таймер заставки заново раз в 30 с).
     *  • Видно в «Стриме» там, где есть пульт или клавиатура: ТВ и приставки (BSDevice.tv()) — подсказки пульта, компьютер
     *    (desktopHome: мышь, окно больше 1024 px) — подсказки клавиатуры (Enter, ↑, Esc). Телефон и планшет — нет: экрана
     *    касанием у лото нет (ревью 1, L1; правило 17). Гейта «Викторины» нет (телефоны не нужны). Выключатель — bs_loto = 'false'.
     *  • Итоги не пропускаются ритмичным ОК: пока на экране приз, кончивший партию, ОК ничего не делает (итоги — сами через
     *    LT_FIN_MS), на итогах ОК — не раньше LT_FIN_GUARD (ревью 1, L2).
     *  • Цветные кнопки пульта на экране лото ничего не открывают: ядро показало бы «Закладки» поверх игры (ревью 1, L9).
     *  • Бюджет ТВ (правило 25): все узлы строятся один раз, ≤ 200 со скрытыми (6 карточек × 15 чисел — по узлу на число, без
     *    обёрток; подписи строк игроков — ::before), анимация только transform/opacity, CSS на flex (Chromium 47 без grid). */
    var C_LT = 'bs_loto', LT_OFF = 'bs_loto', LT_CFG = 'bs_loto_cfg', LT_GUARD = 700, LT_NICK_MS = 3000, LT_SAY_MAX = 15, LT_FIN_MS = 2600, LT_FIN_GUARD = 2000, LT_MIN = 2, LT_MAX = 6;
    var LT_AC_MS = 400;                                         // звук готовим после первого кадра экрана, не в первом нажатии (ревью 1, L3: 109–129 мс при CPU ×6)
    var LT_NAMES = ['Мама', 'Папа', 'Бабушка', 'Дедушка', 'Сын', 'Дочь', 'Брат', 'Сестра', 'Внук', 'Внучка', 'Тётя', 'Дядя', 'Гость', 'Друг', 'Подруга'];
    /* народные прозвища чисел — только семейные (21, 69 и подобные — нет) */
    var LT_NICKS = { 1: 'Кол', 2: 'Лебедь', 3: 'Три поросёнка', 4: 'Стульчик', 5: 'Пятёрка', 7: 'Кочерга', 8: 'Снеговик', 10: 'Пальчики', 11: 'Барабанные палочки',
        12: 'Полночь', 22: 'Гуси-лебеди', 24: 'Сутки', 25: 'Опять двадцать пять', 30: 'Месяц', 31: 'Новый год', 32: 'Зубки', 33: 'Богатыри', 40: 'Сорока-белобока',
        44: 'Стульчики', 45: 'Баба ягодка опять', 48: 'Половинку просим', 50: 'Полсотни', 55: 'Перчатки', 60: 'Час', 66: 'Валенки', 77: 'Топорики', 80: 'Бабушка',
        88: 'Бабушкины очки', 89: 'Дедушкин сосед', 90: 'Дедушка Мороз' };
    var LT_HINT = 'Совет: малыш — в паре со взрослым; гостей больше шести — играйте парами.';
    /* Клавиши в подсказках — те, что есть у устройства (правило 17): пульт ТВ или клавиатура компьютера (ядро: Enter — ОК,
     * стрелки, Esc и Backspace — «Назад»). */
    var LT_KEYS = {
        tv: { ok: 'ОК', up: '▲', ud: '▲ ▼', lr: '◀ ▶', back: 'Назад', top: 'вверх', dev: 'Только телевизор и пульт', who: 'Телевизор' },
        kb: { ok: 'Enter', up: '↑', ud: '↑ ↓', lr: '← →', back: 'Esc', top: '↑', dev: 'Только компьютер и клавиатура', who: 'Компьютер' }
    };
    var LT_MORE = { 2: 'двоих', 3: 'троих', 4: 'четверых' };
    /** Правила в лобби. «Строка!» — только первая закрытая строка в игре (ревью 1, L6: вторая закрытая строка приза не даёт). */
    function lotoRules(K) {
        return K.ok + ' — тянуть бочонок, число читает вслух тот, кто тянет. ' + K.who + ' сам отмечает числа. «Квартира!» — строке не хватает одного числа. ' +
            'Первая закрытая строка в игре — «Строка!»: кричите и жмите ' + K.up + ' — конфетка и ещё одна за крик. Вся карточка — «Лото!»: 3 конфетки. ' +
            'Не успели крикнуть — Дед Мороз засчитает сам. Короткая игра — до первой строки, обычная — до «Лото!».';
    }
    /** Пульт: ТВ или приставка (src/bsdevice.js). */
    function lotoTv() { try { return !!(window.BSDevice && fn(BSDevice, 'tv') && BSDevice.tv()); } catch (e) { return false; } }
    /** Лото видно: не выключено и есть чем играть — пульт (ТВ, приставка) или клавиатура с мышью (компьютер, desktopHome). Телефон
     *  и планшет (и iPad в альбомной, который ядро и phoneLook считают «ТВ») — нет: ни вида в капсуле, ни раздела, ни плитки,
     *  первым экраном — на главную (ревью 1, L1). */
    function lotoOn() { return lsGet(LT_OFF) !== 'false' && (lotoTv() || !!desktopHome()); }
    /** «А», «А и Б», «А, Б и В». */
    function lotoAnd(l) { return l.length < 2 ? String(l.length ? l[0] : '') : l.slice(0, -1).join(', ') + ' и ' + l[l.length - 1]; }
    /** «Квартира!»: [{n: имя, w: [числа]}] — до трёх игроков по именам, больше — двое и «ещё у троих» (на карточках «ждёт N» видно
     *  и так; столбец слева — не больше 6 строк, ревью 1, L7). */
    function lotoKv(l) {
        var o = [], i, n = l.length > 3 ? 2 : l.length;
        for (i = 0; i < n; i++) o.push(l[i].n + ' ждёт ' + lotoAnd(l[i].w));
        return 'Квартира! ' + o.join(', ') + (l.length > n ? ' — и ещё у ' + LT_MORE[l.length - n] : '');
    }
    function lotoNick(n) { return LT_NICKS.hasOwnProperty(n) ? LT_NICKS[n] : ''; }
    function lotoMix(l, rnd) { for (var i = l.length - 1; i > 0; i--) { var j = rnd(i + 1), t = l[i]; l[i] = l[j]; l[j] = t; } return l; }
    /** Карточка: [[5], [5], [5]] — в строке 5 разных десятков по возрастанию, 15 разных чисел 1–90. rnd(n) — 0..n-1 (quizRnd). */
    function lotoCard(rnd) {
        var used = {}, rows = [], r, ds, k, d, lo, hi, n, row;
        rnd = rnd || quizRnd;
        for (r = 0; r < 3; r++) {
            ds = lotoMix([0, 1, 2, 3, 4, 5, 6, 7, 8], rnd).slice(0, 5).sort(function (a, b) { return a - b; });
            row = [];
            for (k = 0; k < 5; k++) {
                d = ds[k]; lo = d ? d * 10 : 1; hi = d === 8 ? 90 : d * 10 + 9;
                do { n = lo + rnd(hi - lo + 1); } while (used[n]);
                used[n] = 1; row.push(n);
            }
            rows.push(row);
        }
        return rows;
    }
    function lotoKey(c) { return [].concat(c[0], c[1], c[2]).sort(function (a, b) { return a - b; }).join(','); }
    function lotoBag(rnd) { for (var l = [], i = 1; i <= 90; i++) l.push(i); return lotoMix(l, rnd || quizRnd); }
    /** Сколько чисел не хватает каждой строке: [a, b, c]. marks — {число: true}. */
    function lotoRows(card, marks) { var o = [], i, j, m; for (i = 0; i < 3; i++) { for (m = 0, j = 0; j < 5; j++) if (!marks[card[i][j]]) m++; o.push(m); } return o; }
    function lotoFull(card, marks) { var r = lotoRows(card, marks); return !r[0] && !r[1] && !r[2]; }
    /** «Квартира»: строки, которым не хватает одного числа [{r, n}]; line — «Строка» уже разыграна: тогда только если одного не
     *  хватает всей карточке (до «Лото!»). */
    function lotoWait(card, marks, line) {
        var out = [], miss = [], tot = 0, i, j, m;
        for (i = 0; i < 3; i++) { m = []; for (j = 0; j < 5; j++) if (!marks[card[i][j]]) m.push(card[i][j]); miss.push(m); tot += m.length; }
        if (line && tot !== 1) return out;
        for (i = 0; i < 3; i++) if (miss[i].length === 1) out.push({ r: i, n: miss[i][0] });
        return out;
    }
    /** Новая партия. o: {names, mode: 'normal'|'short', rnd, cards (проверки), bag (проверки)}. Одинаковые имена — «Гость 2». */
    function lotoGame(o) {
        var rnd = o.rnd || quizRnd, names = o.names || [], g, keys = {}, cnt = {}, i, c, t, nm;
        g = { mode: o.mode === 'short' ? 'short' : 'normal', pl: [], bag: o.bag ? o.bag.slice() : lotoBag(rnd), i: 0, drawn: [], marks: {}, line: false, pend: null, shoutAt: -1, over: false, turn: 0 };
        for (i = 0; i < names.length; i++) {
            nm = String(names[i]); cnt[nm] = (cnt[nm] || 0) + 1;
            if (cnt[nm] > 1) nm += ' ' + cnt[nm];
            c = o.cards && o.cards[i];
            if (!c) for (t = 0; t < 30; t++) { c = lotoCard(rnd); if (!keys[lotoKey(c)]) break; }
            keys[lotoKey(c)] = 1;
            g.pl.push({ n: nm, c: i, card: c, s: 0, line: false, loto: false, bonus: 0 });
        }
        return g;
    }
    /** Кто что закрыл этим бочонком: {kind: 'loto'|'line', who: [номера]} или null. «Строка» — пока её не разыграли. */
    function lotoCheck(g) {
        var lo = [], ln = [], i, r;
        for (i = 0; i < g.pl.length; i++) {
            if (lotoFull(g.pl[i].card, g.marks)) lo.push(i);
            else if (!g.line) { r = lotoRows(g.pl[i].card, g.marks); if (!r[0] || !r[1] || !r[2]) ln.push(i); }
        }
        return lo.length ? { kind: 'loto', who: lo } : ln.length ? { kind: 'line', who: ln } : null;
    }
    function lotoAward(g, p, bonus) {
        var i, x;
        for (i = 0; i < p.who.length; i++) {
            x = g.pl[p.who[i]];
            if (p.kind === 'loto') { x.s += 3; x.loto = true; } else { x.s += 1; x.line = true; }
            if (bonus) { x.s += 1; x.bonus++; }
        }
        if (p.kind === 'line') g.line = true;
        if (p.kind === 'loto' || g.mode === 'short') g.over = true;
        p.bonus = !!bonus;
        g.pend = null;
    }
    /** Бочонок. Незасчитанный приз прошлого бочонка — сперва засчитать без бонуса (auto); он кончил партию — бочонок не тянем.
     *  {n, auto, end, pend} или null (партия окончена). */
    function lotoDraw(g) {
        var res = { n: 0, auto: null, end: false, pend: null }, p = g && g.pend;
        if (!g || g.over) return null;
        if (p) { lotoAward(g, p, false); res.auto = p; if (g.over) { res.end = true; return res; } }
        if (g.i >= g.bag.length) { g.over = true; res.end = true; return res; }
        res.n = g.bag[g.i++];
        g.drawn.push(res.n); g.marks[res.n] = true;
        g.turn = (g.turn + 1) % Math.max(1, g.pl.length);
        res.pend = g.pend = lotoCheck(g);
        return res;
    }
    /** ▲ «Крикнули!»: {r: 'ok', kind, who, end} — приз и бонус; 'again' — этот бочонок уже засчитан; 'early' — рано; 'over'. */
    function lotoShout(g) {
        var p;
        if (!g || g.over) return { r: 'over' };
        if (g.pend) { p = g.pend; lotoAward(g, p, true); g.shoutAt = g.i; return { r: 'ok', kind: p.kind, who: p.who.slice(), end: g.over }; }
        return { r: g.shoutAt === g.i ? 'again' : 'early' };
    }
    /** ОК не чаще раза в 700 мс (двойное нажатие пульта; ms — другой срок); часы ТВ отвели назад — не застреваем. */
    function lotoGuard(last, now, ms) { return !last || now < last || now - last >= (ms || LT_GUARD); }
    function lotoOpen() {
        var a = null;
        try { a = Lampa.Activity.active(); } catch (e) {}
        if (a && a.component === C_LT) return;
        Lampa.Activity.push({ url: '', title: 'Лото', component: C_LT, page: 1 });
    }
    /** Экран для ядра: выключено (bs_loto = false) или нечем играть (телефон, планшет), а ядро открывает «Лото» первым экраном
     *  (последнее место, ссылка) — на главную. */
    function LotoComp(object) {
        var html, gone = false;
        if (lotoOn()) return new LotoScreen(object);
        html = div('bs-lt-away');
        this.create = function () { return this.render(); };
        this.render = function (js) { return js ? html : $(html); };
        this.start = function () { setTimeout(function () { if (gone) return; try { goHome(); } catch (e) { log('лото: на главную', e && e.message); } }, 0); };
        this.pause = function () {};
        this.stop = function () {};
        this.destroy = function () { gone = true; if (html.parentNode) html.parentNode.removeChild(html); };
    }
    var LT_CUR = null, LT_ON = null;
    /** Класс bs-lt-on на body (под игрой спрятаны меню «Стрима» и неактивные экраны, у шапки — отступ безопасной зоны) снимает
     *  только экран, который его поставил (LT_ON): ядро при «Назад» паузу не зовёт и убирает экран через 200 мс, а «Лото», открытое
     *  снова раньше, уже поставило свой (ревью 2, N1). Не qz().screen: общий звук сразу после выхода может взять «Викторина» —
     *  класс лото тогда всё равно надо снять. */
    function lotoUnder(s, on) {
        if (on) LT_ON = s; else if (LT_ON === s) LT_ON = null; else return;
        try { document.body.classList[on ? 'add' : 'remove']('bs-lt-on'); } catch (e) {}
    }
    function LotoScreen(object) {
        var self = this, html = div('bs-lt'), dead = false, E = {}, menuOpen = false, menuAct = null;
        var K = LT_KEYS[lotoTv() ? 'tv' : 'kb'];                  // подсказки: пульт ТВ или клавиатура компьютера (ревью 1, L1)
        var timers = { nick: 0, sv: 0, fin: 0, ch: 0, ac: 0 };
        var G = { ph: 'lobby', n: 4, names: [0, 1, 2, 3, 4, 5], mode: 'normal', area: 'start', fb: 0, g: null, okAt: 0, finAt: 0, riddle: 0, last: 0, vis: {}, seen: {}, sayN: 0, kvN: 0, earlyN: 0,
            chimed: false, fakeCh: null, saverOn: false, saverAt: 0, nickMs: LT_NICK_MS, kegA: false, win: {} };
        this.create = function () { try { build(); } catch (e) { log('лото:', e && e.message); } return this.render(); };
        this.render = function (js) { return js ? html : $(html); };
        function flip(el, c, on) { if (!el) return; var has = (' ' + el.className + ' ').indexOf(' ' + c + ' ') >= 0; if (has === !!on) return; el.className = on ? el.className + ' ' + c : (' ' + el.className + ' ').replace(' ' + c + ' ', ' ').replace(/^\s+|\s+$/g, ''); }
        function txt(el, t) { t = String(t); if (el && el.textContent !== t) el.textContent = t; }
        function color(i) { return QZ_COLORS[i % QZ_COLORS.length]; }
        function cfgLoad() {
            var o = null, i, l;
            try { o = JSON.parse(lsGet(LT_CFG) || 'null'); } catch (e) { o = null; }
            if (!o || typeof o !== 'object') return;
            if (o.n >= LT_MIN && o.n <= LT_MAX && o.n === Math.floor(o.n)) G.n = o.n;
            if (o.mode === 'short' || o.mode === 'normal') G.mode = o.mode;
            l = isArr(o.names) ? o.names : [];
            for (i = 0; i < LT_MAX && i < l.length; i++) if (l[i] >= 0 && l[i] < LT_NAMES.length && l[i] === Math.floor(l[i])) G.names[i] = l[i];
        }
        function cfgSave() { lsSet(LT_CFG, JSON.stringify({ n: G.n, mode: G.mode, names: G.names })); }
        function names() { var o = [], i; for (i = 0; i < G.n; i++) o.push(LT_NAMES[G.names[i]]); return o; }
        function build() {
            var lob, set, help, play, side, box, fin, pod, fb, i, j, r, c, row;
            lotoCss();
            LT_CUR = self;
            cfgLoad();
            html.style.fontSize = ytEm() + 'px';
            r = div('bs-lt__top', html);
            div('bs-lt__name', r, 'Лото Деда Мороза');
            E.sub = div('bs-lt__sub', r);
            /* лобби */
            lob = E.lobby = div('bs-lt__lobby', html);
            set = div('bs-lt__set', lob);
            E.rows = {};
            row = E.rows.n = div('bs-lt__row', set); row.bsK = div('bs-lt__rk', row, 'Карточек'); row.bsV = div('bs-lt__rv', row);
            for (i = 0; i < LT_MAX; i++) { row = E.rows['p' + i] = div('bs-lt__row bs-lt__row--p', set); row.setAttribute('data-k', 'Карточка ' + (i + 1)); row.style.borderLeftColor = color(i); row.bsV = div('bs-lt__rv', row); }
            row = E.rows.mode = div('bs-lt__row', set); row.bsK = div('bs-lt__rk', row, 'Игра'); row.bsV = div('bs-lt__rv', row);
            E.start = div('bs-lt__btn bs-lt__start', set, 'Раздать карточки');
            help = div('bs-lt__help', lob);
            div('bs-lt__kid', help, LT_HINT);
            div('bs-lt__rules', help, lotoRules(K));
            /* игра */
            play = E.play = div('bs-lt__play', html);
            side = div('bs-lt__side', play);
            E.keg = div('bs-lt__keg', side, '?');
            E.nick = div('bs-lt__nick', side);
            E.turn = div('bs-lt__turn', side);
            E.msg = div('bs-lt__msg', side);
            box = E.cards = div('bs-lt__cards', play);
            E.cd = [];
            for (i = 0; i < LT_MAX; i++) {
                c = div('bs-lt__card hide', box);
                c.bsN = div('bs-lt__cn', c); c.bsW = div('bs-lt__cw', c); c.bsS = div('bs-lt__cs', c);
                c.bsR = []; c.bsC = [];
                for (r = 0; r < 3; r++) { row = div('bs-lt__r', c); c.bsR.push(row); for (j = 0; j < 5; j++) c.bsC.push(div('bs-lt__c', row)); }
                E.cd.push(c);
            }
            /* итоги */
            fin = E.final = div('bs-lt__final', html);
            div('bs-lt__h', fin, 'Итоги');
            pod = div('bs-lt__pod', fin);
            E.pod = [];
            [1, 0, 2].forEach(function (k) { var p = div('bs-lt__pd bs-lt__pd' + k, pod); p.bsN = div('bs-lt__pn', p); p.bsS = div('bs-lt__ps', p); p.bsB = div('bs-lt__pb', p, String(k + 1)); E.pod[k] = p; });
            fb = div('bs-lt__fb', fin);
            E.fb = [div('bs-lt__btn', fb, 'Ещё партию'), div('bs-lt__btn', fb, 'Другие игроки'), div('bs-lt__btn', fb, 'Выйти')];
            E.hint = div('bs-lt__hint', html);
            setPh('lobby');
            try { var sv = saver(); if (sv && sv.listener) { sv.listener.follow('start', saverStart); sv.listener.follow('stop', saverStop); } } catch (e) {}
        }
        function saver() { try { return Lampa.Screensaver || null; } catch (e) { return null; } }
        /** Раз в 30 с, пока идёт партия: таймер заставки — заново (как в «Викторине»: за столом могут долго не нажимать пульт). */
        function saverKeep() { var sv; if (dead || qz().paused || (G.ph !== 'play' && G.ph !== 'chimes')) return; sv = saver(); try { if (sv && sv.resetTimer) sv.resetTimer(); } catch (e) {} }
        function saverStart() { G.saverOn = true; }
        function saverStop() { if (G.saverOn) G.saverAt = Date.now(); G.saverOn = false; }
        function setPh(ph) {
            G.ph = ph;
            html.className = 'bs-lt bs-lt--' + ph + ' bs-lt--n' + G.n;
            paint();
        }
        function say(t) { if (G.sayN >= LT_SAY_MAX) return; G.sayN++; quizSay(t); }
        function sfx(k) { quizSfx(k); }
        /** Звук и голос события — сразу после нажатия, не в нём: нажатие с призом укладывается в кадр (ревью 1, L3). */
        function afterKey(f) { setTimeout(function () { if (!dead) f(); }, 0); }
        /** Приз, который кончил партию, на экране LT_FIN_MS — потом итоги сами. */
        function finSoon() { clearTimeout(timers.fin); timers.fin = setTimeout(function () { timers.fin = 0; finalGo(); }, LT_FIN_MS); }
        /** Уйти с экрана: голос и музыка — сразу (экран уберут через 200 мс, а новый может начаться раньше — ревью 1, L3). */
        function leave() { quizHush(); quizMusicOff(); quizLeave(); }
        /** Цветные кнопки пульта (403–406): ядро открыло бы поверх игры «Закладки», «Нравится», «Позже», «Историю» (ревью 1, L9).
         *  Глотаем их, пока лото на экране и пульт у него — как экран «YouTube» (76-youtube.js onKey): capture на window раньше
         *  слушателя ядра (Keypad — window без capture). Окно ядра поверх (Select) и плеер — без изменений. */
        function onColor(e) {
            var c = e && e.keyCode, en = '';
            if (dead || !e || c < 403 || c > 406) return;
            try { en = Lampa.Controller.enabled().name; if (fn(Lampa.Player, 'opened') && Lampa.Player.opened()) return; } catch (x) { return; }
            if (en !== 'content') return;
            try { e.preventDefault(); e.stopImmediatePropagation(); } catch (x2) {}
        }
        function colorKeys(on) { try { window.removeEventListener('keydown', onColor, true); if (on) window.addEventListener('keydown', onColor, true); } catch (e) {} }
        /* --- лобби --- */
        function areas() { var l = ['n'], i; for (i = 0; i < G.n; i++) l.push('p' + i); l.push('mode', 'start'); return l; }
        function paintLobby() {
            var i, k, R = E.rows;
            txt(R.n.bsV, '◀ ' + G.n + ' ▶');
            // коротко: «Короткая (до первой строки)» заполняла ячейку до края — на шрифтах ТВ могла обрезаться (ревью 1, L12)
            txt(R.mode.bsV, G.mode === 'short' ? '◀ Короткая — до строки ▶' : '◀ Обычная — до «Лото!» ▶');
            for (i = 0; i < LT_MAX; i++) { txt(R['p' + i].bsV, LT_NAMES[G.names[i]]); flip(R['p' + i], 'hide', i >= G.n); }
            for (k in R) if (R.hasOwnProperty(k)) flip(R[k], 'focus', G.area === k);
            flip(E.start, 'focus', G.area === 'start');
            txt(E.sub, K.dev);
            txt(E.hint, G.area === 'start' ? K.ok + ' — раздать карточки · ' + K.top + ' — настройки · ' + K.back + ' — выйти' : K.lr + ' — изменить · ' + K.ud + ' — строка · ' + K.back + ' — выйти');
        }
        function lobbyKey(k) {
            var L = areas(), i = L.indexOf(G.area);
            if (k === 'back') return leave();
            if (k === 'up' || k === 'down') { G.area = L[Math.max(0, Math.min(L.length - 1, (i < 0 ? 0 : i) + (k === 'up' ? -1 : 1)))]; return paintLobby(); }
            if (k === 'left' || k === 'right') return change(k === 'left' ? -1 : 1);
            if (k === 'ok') return G.area === 'start' ? deal() : change(1);
        }
        function change(d) {
            var a = G.area, i;
            if (a === 'n') { i = Math.max(LT_MIN, Math.min(LT_MAX, G.n + d)); if (i === G.n) return; G.n = i; html.className = 'bs-lt bs-lt--lobby bs-lt--n' + G.n; }
            else if (a === 'mode') G.mode = G.mode === 'short' ? 'normal' : 'short';
            else if (/^p\d$/.test(a)) { i = +a.slice(1); G.names[i] = (G.names[i] + d + LT_NAMES.length) % LT_NAMES.length; }
            else return;
            sfx('tick');
            cfgSave(); paintLobby();
        }
        /* --- партия --- */
        function deal() {
            var g, i, j, c, x;
            g = G.g = lotoGame({ names: names(), mode: G.mode });
            G.vis = {}; G.seen = {}; G.win = {}; G.sayN = 0; G.kvN = 0; G.earlyN = 0; G.last = 0; G.riddle = 0; G.okAt = Date.now();
            clearTimeout(timers.nick); clearTimeout(timers.fin); timers.nick = timers.fin = 0;
            for (i = 0; i < LT_MAX; i++) {
                c = E.cd[i]; x = g.pl[i];
                flip(c, 'hide', !x);
                if (!x) continue;
                c.style.borderColor = color(x.c);
                txt(c.bsN, x.n);
                for (j = 0; j < 15; j++) txt(c.bsC[j], x.card[(j / 5) | 0][j % 5]);
            }
            cfgSave();
            txt(E.keg, '?'); txt(E.nick, '');
            msg('Карточки розданы! ' + g.pl[0].n + ', тяните первый бочонок — ' + K.ok, '');
            setPh('play');
            afterKey(function () { sfx('new'); say(quizHo('Дед Мороз раздал карточки! Тянем бочонки!')); });
        }
        function msg(t, kind) {
            txt(E.msg, t);
            E.msg.className = 'bs-lt__msg' + (kind ? ' bs-lt__msg--' + kind : '') + (kind === 'win' ? ' bs-lt__msg--a' + (G.kegA ? 1 : 0) : '');
        }
        function chimesNow() { if (G.chimed) return false; try { return G.fakeCh ? !!G.fakeCh() : quizChimes(new Date()); } catch (e) { return false; } }
        function draw() {
            var g = G.g, r, now = Date.now();
            if (!lotoGuard(G.okAt, now)) return;
            G.okAt = now;
            if (G.riddle) return reveal();                        // ОК во время загадки — сразу число
            // приз, кончивший партию, ещё на экране — ОК ничего не делает, итоги сами через LT_FIN_MS: ритмичный ОК (тянут, не
            // крича) не пропускает ни надпись приза, ни итоги (ревью 1, L2)
            if (g && g.over && timers.fin) return;
            if (!g || g.over) return finalGo();                   // (вернулись к оконченной партии — итоги сразу)
            if (chimesNow()) return chimes();
            G.win = {};
            r = lotoDraw(g);
            if (!r) return finalGo();
            if (r.auto) prize(r.auto, false);
            if (r.end) { paint(); finSoon(); return; }
            G.last = r.n;
            G.kegA = !G.kegA;
            sfx('new');
            if (lotoNick(r.n) && G.nickMs > 0) {
                G.riddle = r.n;
                if (!r.auto) msg('Загадка! Какое это число?', '');
                paint();
                timers.nick = setTimeout(reveal, G.nickMs);
                return;
            }
            reveal(false);
        }
        /** Число открыто: отметить на карточках (ТВ сам), «Квартира» у тех, у кого появилась. quietMsg — надпись не менять (крик). */
        function reveal(quietMsg) {
            var n = G.riddle || G.last, g = G.g, kv = [], i, j, w, k, nums, quiet;
            clearTimeout(timers.nick); timers.nick = 0;
            G.riddle = 0;
            if (!g || !n) return paint();
            G.vis[n] = true;
            quiet = quietMsg === true || !!G.win.on;              // приз этого ОК («засчитал сам») не закрываем другой надписью
            // «Квартира» — каждая ждущая строка (у карточки их может быть две, вторая — позже первой); отмечаем сказанной, только
            // когда сказали: молча (приз этого ОК, крик) — скажем на следующем бочонке, если строка ещё ждёт (ревью 1, L5)
            if (!quiet) for (i = 0; i < g.pl.length; i++) {
                w = lotoWait(g.pl[i].card, G.vis, g.line); nums = [];
                for (j = 0; j < w.length; j++) { k = i + ':' + w[j].r + ':' + w[j].n + ':' + (g.line ? 1 : 0); if (!G.seen[k]) { G.seen[k] = 1; nums.push(w[j].n); } }
                if (nums.length) kv.push({ n: g.pl[i].n, w: nums });
            }
            if (kv.length) {
                msg(lotoKv(kv), 'kv');
                sfx('join');
                if (G.kvN++ < 3) say('Квартира!');
            } else if (!quiet) msg(lotoNick(n) ? lotoNick(n) + ' — ' + n + '!' : 'Бочонок ' + n, '');
            paint();
        }
        function prize(p, bonus) {
            var g = G.g, who = [], i, line = p.kind === 'line', pts = line ? 1 : 3;
            for (i = 0; i < p.who.length; i++) { who.push(g.pl[p.who[i]].n); G.win[p.who[i]] = 1; }
            G.win.on = true;
            msg((line ? 'Строка! ' : 'Лото! ') + lotoAnd(who) + (bonus ? ': +' + pts + ' и +1 за крик!' : ' — засчитал Дед Мороз: +' + pts), 'win');
            afterKey(function () {
                sfx('win');
                say(bonus ? (line ? 'Строка! Молодцы, успели крикнуть!' : 'Лото! Вот это удача!') : (line ? 'Ой, прозевали строку! Дед Мороз всё видит!' : 'Лото! Дед Мороз заметил сам!'));
            });
        }
        function shout() {
            var r;
            if (!G.g) return;
            if (G.riddle) reveal(true);                           // крикнули по загадке — число открываем и проверяем
            r = lotoShout(G.g);
            if (r.r === 'ok') { G.win = {}; prize(r, true); paint(); if (r.end) finSoon(); return; }
            // после «Строки» (в обычной игре) другие строки приза не дают — «Ничего не закрыто» было бы неправдой (ревью 1, L6)
            if (r.r === 'early') { msg(G.g.line ? 'Строка уже разыграна — теперь до «Лото!»' : 'Ещё рано! Ничего не закрыто — играем дальше', 'early'); sfx('end'); if (G.earlyN++ < 2) say('Ещё рано!'); }
            else if (r.r === 'again') msg('Уже засчитали! Тяните следующий бочонок', '');
            paint();
        }
        function chimes() {
            setPh('chimes');
            // в бочонке не «12» крупным числом, как вытянутый бочонок: игроки искали бы 12 на карточках (ревью 1, L7)
            E.keg.className = 'bs-lt__keg';
            txt(E.keg, 'Бом!'); txt(E.nick, 'Бой курантов');
            msg('Загадайте желание! Игра продолжится в полночь', 'win');
            sfx('win');
            say(quizHo('Бьют куранты! Загадайте желание!'));
            chimesWatch();
        }
        /** Раз в секунду: куранты кончились — «С Новым годом!» и игра дальше. На паузе экрана стоит (pause), вернулись — заново (start). */
        function chimesWatch() {
            clearInterval(timers.ch);
            timers.ch = setInterval(function () {
                var on;
                try { on = G.fakeCh ? !!G.fakeCh() : quizChimes(new Date()); } catch (e) { on = false; }
                if (dead || on) return;
                clearInterval(timers.ch); timers.ch = 0; G.chimed = true;
                msg('С Новым годом! Тяните бочонок — ' + K.ok, 'win');
                sfx('win'); say('С Новым годом!');
                txt(E.keg, G.last || '?'); txt(E.nick, '');
                setPh('play');
            }, 1000);
        }
        /* --- итоги --- */
        function finalGo() {
            var g = G.g, list, gr, k, p, mel = null, i;
            clearTimeout(timers.fin); clearTimeout(timers.nick); timers.fin = timers.nick = 0; G.riddle = 0;
            if (!g) return toLobby();
            list = g.pl.map(function (x, i) { return { pid: i, s: x.s, n: x.n }; });
            gr = quizPodium(list);
            for (k = 0; k < 3; k++) {
                p = E.pod[k];
                flip(p, 'bs-lt__pd--empty', !gr[k]);
                if (!gr[k]) continue;
                txt(p.bsN, gr[k].ps.map(function (x) { return x.n; }).join(', '));
                txt(p.bsS, quizWord(gr[k].s, 'конфетка', 'конфетки', 'конфеток'));
                txt(p.bsB, String(gr[k].pl));
            }
            G.fb = 0;
            G.finAt = Date.now();                                 // ОК на итогах — не раньше LT_FIN_GUARD (ревью 1, L2)
            setPh('final');
            for (i = 0; i < QZ_MEL.length; i++) if (QZ_MEL[i].id === 'elka') mel = QZ_MEL[i];
            if (mel) quizMelPlay(mel);
            say(quizHo('Игра окончена! Поздравляем победителей!'));
        }
        function finalKey(k) {
            var now;
            if (k === 'left' || k === 'right') { G.fb = Math.max(0, Math.min(2, G.fb + (k === 'left' ? -1 : 1))); return paint(); }
            if (k === 'back') return toLobby();
            if (k !== 'ok') return;
            // итоги только появились (по таймеру — тогда G.okAt старый): ОК, нажатый, чтобы тянуть бочонок, новую партию не начинает
            now = Date.now();
            if (!lotoGuard(G.okAt, now) || !lotoGuard(G.finAt, now, LT_FIN_GUARD)) return;
            quizHush();
            if (G.fb === 0) return deal();
            if (G.fb === 1) return toLobby();
            leave();
        }
        function toLobby() { clearTimeout(timers.fin); clearTimeout(timers.nick); clearInterval(timers.ch); timers.fin = timers.nick = timers.ch = 0; quizHush(); G.riddle = 0; G.g = null; G.area = 'start'; setPh('lobby'); }
        function menu() {
            if (G.riddle) reveal();
            menuOpen = true;
            menuAct = function (v) {
                menuOpen = false; menuAct = null;
                try { Lampa.Controller.toggle('content'); } catch (e) {}
                if (v === 'new') return toLobby();
                if (v === 'exit') return leave();
                paint();
            };
            try {
                Lampa.Select.show({ title: 'Лото', items: [{ title: 'Продолжить', v: 'go' }, { title: 'Новая партия', v: 'new' }, { title: 'Выйти', v: 'exit' }],
                    onBack: function () { if (menuAct) menuAct('go'); },
                    onSelect: function (it) { if (menuAct) menuAct(it.v); } });
            } catch (e) { menuOpen = false; menuAct = null; }
        }
        function key(k) {
            var now = Date.now();
            if (dead || menuOpen) return;
            if (k === 'ok' && now >= G.saverAt && now - G.saverAt < QZ_SAVER_OK) return;   // этот ОК снял заставку Lampa — бочонок не тянем
            if (G.ph === 'lobby') return lobbyKey(k);
            if (G.ph === 'final') return finalKey(k);
            if (k === 'back') return menu();
            if (G.ph !== 'play') return;
            if (k === 'ok') return draw();
            if (k === 'up') return shout();
        }
        /* --- отрисовка --- */
        function paint() {
            var g = G.g, i, j, x, c, rows, w, wr, R, mark;
            if (G.ph === 'lobby') return paintLobby();
            if (G.ph === 'final') {
                for (i = 0; i < 3; i++) flip(E.fb[i], 'focus', G.fb === i);
                txt(E.sub, g ? (g.mode === 'short' ? 'Короткая' : 'Обычная') + ' · бочонков ' + g.drawn.length : '');
                txt(E.hint, K.lr + ' — выбрать · ' + K.ok + ' — дальше · ' + K.back + ' — к игрокам');
                return;
            }
            if (!g) return;
            txt(E.sub, (g.mode === 'short' ? 'Короткая' : 'Обычная') + ' · бочонков ' + g.drawn.length + ' из 90');
            txt(E.turn, 'Тянет: ' + g.pl[g.turn].n);
            if (G.ph === 'play') {
                txt(E.keg, G.riddle ? '?' : G.last || '?');
                txt(E.nick, G.riddle ? lotoNick(G.riddle) : G.last ? lotoNick(G.last) : 'Нажмите ' + K.ok);
                E.keg.className = 'bs-lt__keg' + (G.last ? ' bs-lt__keg--' + (G.kegA ? 'a' : 'b') : '') + (G.riddle ? ' bs-lt__keg--q' : '');
            }
            // куранты: ОК и ▲ не работают — подсказка об этом, не про бочонок (ревью 1, L7)
            txt(E.hint, G.ph === 'chimes' ? 'Куранты! Игра — в полночь · ' + K.back + ' — меню' : K.ok + ' — тянуть бочонок · ' + K.up + ' — «Крикнули!» · ' + K.back + ' — меню');
            for (i = 0; i < g.pl.length; i++) {
                x = g.pl[i]; c = E.cd[i];
                rows = lotoRows(x.card, G.vis);
                w = lotoWait(x.card, G.vis, g.line); wr = {};
                for (j = 0; j < w.length; j++) wr[w[j].r] = w[j].n;
                txt(c.bsS, x.s);
                txt(c.bsW, w.length ? 'ждёт ' + w.map(function (z) { return z.n; }).join(', ') : '');
                flip(c, 'bs-lt__card--win', !!G.win[i]);
                for (j = 0; j < 3; j++) { R = c.bsR[j]; flip(R, 'bs-lt__r--w', wr.hasOwnProperty(j)); flip(R, 'bs-lt__r--d', !rows[j]); }
                for (j = 0; j < 15; j++) {
                    mark = G.vis[x.card[(j / 5) | 0][j % 5]];
                    flip(c.bsC[j], 'bs-lt__c--m', !!mark);
                    flip(c.bsC[j], 'bs-lt__c--n', !!mark && x.card[(j / 5) | 0][j % 5] === G.last && !G.riddle);
                }
            }
        }
        function fit() { html.style.fontSize = ytEm() + 'px'; }
        function onResize() { if (!dead) fit(); }
        this.start = function () {
            if (dead) return;
            qz().paused = false;                                   // без этого quizAc и quizSay молчат (экран «Викторины» мог поставить паузу)
            qz().screen = self;
            var C = Lampa.Controller;
            C.add('content', {
                link: self,
                toggle: function () { paint(); },
                up: function () { key('up'); }, down: function () { key('down'); },
                left: function () { key('left'); }, right: function () { key('right'); },
                enter: function () { key('ok'); }, back: function () { key('back'); }
            });
            C.toggle('content');
            lotoUnder(self, true);
            window.removeEventListener('resize', onResize); window.addEventListener('resize', onResize);
            colorKeys(true);                                       // цветные кнопки не открывают «Закладки» поверх игры (L9)
            fit();
            clearInterval(timers.sv); timers.sv = setInterval(saverKeep, QZ_SAVER_MS);   // заставка Lampa не закрывает идущую партию
            if (menuOpen) { menuOpen = false; menuAct = null; }   // меню закрыли снаружи — пульт не должен остаться мёртвым
            if (G.ph === 'chimes' && !timers.ch) chimesWatch();    // куранты шли, когда экран закрыли, — ждём полночь дальше
            if (G.ph === 'play' && G.g && G.g.over && !timers.fin) finSoon();   // партия кончилась перед паузой — итоги, как обычно
            // звук — после первого кадра экрана: AudioContext создаётся 100+ мс при CPU ×6, раньше это платило первое нажатие
            clearTimeout(timers.ac); timers.ac = setTimeout(function () { timers.ac = 0; if (!dead && !qz().paused && qz().screen === self) quizAc(); }, LT_AC_MS);
            paint();
        };
        this.pause = function () {
            qz().paused = true;
            // за чужим экраном ни итогов (мелодия и «Игра окончена!» звучали бы там), ни курантов; вернулись — start (ревью 1, L4)
            clearTimeout(timers.fin); clearInterval(timers.ch); clearTimeout(timers.ac); timers.fin = timers.ch = timers.ac = 0;
            if (G.riddle) reveal();                                // число открыто (молча: пауза) с обычной надписью, не «Загадка!»
            quizHush(); quizMusicOff();
            clearInterval(timers.sv);
            colorKeys(false);
            lotoUnder(self, false);
        };
        this.stop = function () {};
        this.destroy = function () {
            dead = true;
            clearTimeout(timers.nick); clearTimeout(timers.fin); clearInterval(timers.ch); clearInterval(timers.sv); clearTimeout(timers.ac);
            try { var sv = saver(); if (sv && sv.listener) { sv.listener.remove('start', saverStart); sv.listener.remove('stop', saverStop); } } catch (e) {}
            window.removeEventListener('resize', onResize);
            colorKeys(false);
            // ядро убирает экран через 200 мс после того, как начался предыдущий: за это время мог открыться новый экран со звуком
            // («Лото» снова, «Викторина») — класс на body (ревью 2, N1), общий звук, голос и паузу трогаем, только если они ещё
            // наши (ревью 1, L3)
            lotoUnder(self, false);
            if (qz().screen === self) { quizHush(); quizMusicOff(); qz().screen = null; qz().paused = true; }
            if (LT_CUR === self) LT_CUR = null;
            if (html.parentNode) html.parentNode.removeChild(html);
        };
        // для проверок (tests/loto.cjs, tests/browser-smoke.mjs --loto-only)
        this.bs = { key: key, voiceDown: function () {},
            fast: function (ms) { G.nickMs = ms; }, unguard: function () { G.okAt = 0; G.finAt = 0; },
            cfg: function (o) { if (o.n >= LT_MIN && o.n <= LT_MAX) G.n = o.n; if (o.mode) G.mode = o.mode === 'short' ? 'short' : 'normal'; if (isArr(o.names)) o.names.forEach(function (v, i) { var k = LT_NAMES.indexOf(v); if (k >= 0 && i < LT_MAX) G.names[i] = k; }); G.area = 'start'; if (G.ph === 'lobby') setPh('lobby'); },
            // следующие бочонки — эти числа (снимки «Квартиры» и приза)
            stack: function (l) { var g = G.g, rest; if (!g) return false; rest = g.bag.slice(g.i).filter(function (n) { return l.indexOf(n) < 0; }); g.bag = g.bag.slice(0, g.i).concat(l.filter(function (n) { return !g.marks[n]; }), rest); return true; },
            chimes: function (f) { G.fakeCh = f || null; G.chimed = false; },
            pick: function (v) { var f = menuAct; if (!menuOpen || !f) return false; menuAct = null; try { Lampa.Select.close(); } catch (e) {} f(v); return true; },
            state: function () {
                var g = G.g;
                return { ph: G.ph, area: G.area, n: G.n, mode: G.mode, names: names(), fb: G.fb, turn: g ? g.turn : 0, drawn: g ? g.drawn.length : 0, last: G.last, riddle: G.riddle, menu: menuOpen,
                    over: !!(g && g.over), pend: g && g.pend ? g.pend.kind : '', msg: E.msg ? E.msg.textContent : '', line: !!(g && g.line), left: g ? g.bag.slice(g.i) : [],
                    pl: g ? g.pl.map(function (x) { return { n: x.n, s: x.s, bonus: x.bonus, line: x.line, loto: x.loto, card: x.card, wait: lotoWait(x.card, G.vis, g.line) }; }) : [] };
            } };
    }
    function lotoCss() {
        if (document.getElementById('bs-lt-css')) return;
        var NIGHT = '#0B1326', DUSK = 'rgba(23,33,61,.82)', EVE = '#26345A', SCR = '#F3F5FA', FOG = '#A9B3CB', SUN = '#FFD43B', INK = '#1B2238', PAPER = '#FFF4DC';
        var flex = 'display:-webkit-box;display:-webkit-flex;display:flex', mid = '-webkit-box-align:center;-webkit-align-items:center;align-items:center';
        var grow = '-webkit-box-flex:1;-webkit-flex:1;flex:1;min-width:0', ell = 'white-space:nowrap;overflow:hidden;text-overflow:ellipsis';
        var wrap = '-webkit-flex-wrap:wrap;flex-wrap:wrap', center = '-webkit-box-pack:center;-webkit-justify-content:center;justify-content:center';
        var col = flex + ';-webkit-box-orient:vertical;-webkit-flex-direction:column;flex-direction:column', fill = '-webkit-box-flex:1;-webkit-flex:1 1 auto;flex:1 1 auto;min-height:0';
        var keep = '-webkit-flex-shrink:0;flex-shrink:0', RING = 'box-shadow:inset 0 0 0 4px ' + SUN;   // кольцо фокуса 4 px, жёлтое на тёмном — контраст больше 10:1
        var kf = function (n, a, b) { return '@-webkit-keyframes ' + n + '{from{' + a.replace(/transform/g, '-webkit-transform') + '}to{' + b.replace(/transform/g, '-webkit-transform') + '}}@keyframes ' + n + '{from{' + a + '}to{' + b + '}}'; };
        var an = function (v) { return '-webkit-animation:' + v + ';animation:' + v; };
        var bulb = function (rgb, x) { var at = ' at ' + x + 'em 1.15em,'; return 'radial-gradient(.38em .52em' + at + 'rgba(' + rgb + ',1) 0,rgba(' + rgb + ',1) 75%,rgba(' + rgb + ',0) 100%),radial-gradient(1.1em 1.1em' + at + 'rgba(' + rgb + ',.45) 0,rgba(' + rgb + ',0) 100%)'; };
        var c = '.bs-lt{position:relative;height:100%;box-sizing:border-box;' + col + ';padding:-webkit-calc(5vh + .4em) -webkit-calc(5vw + .4em) -webkit-calc(5vh + 3.4em);padding:calc(5vh + .4em) calc(5vw + .4em) calc(5vh + 3.4em);color:' + SCR + ';' +
            'background:' + NIGHT + ' radial-gradient(ellipse at 88% 100%,rgba(140,24,40,.45) 0,rgba(140,24,40,0) 45%) no-repeat,radial-gradient(ellipse at 18% 0,#14513A 0,#0C2233 42%,#081020 78%) no-repeat;overflow:hidden;line-height:1.25}' +
            // гирлянда сверху — фоном ::before корня (без узлов), огоньки мигают opacity
            '.bs-lt:before{content:"";position:absolute;left:0;right:0;top:0;height:2.6em;pointer-events:none;border-top:.18em solid rgba(20,60,40,.9);background-repeat:repeat-x;background-size:16em 2.6em;background-image:' + bulb('255,77,94', 2) + ',' + bulb('77,227,138', 10) + ',' + bulb('255,210,74', 6) + ',' + bulb('90,184,255', 14) + ';' + an('ltTw 1.6s steps(2,end) infinite') + '}' +
            kf('ltTw', 'opacity:1', 'opacity:.55') +
            kf('ltKegA', 'opacity:0;transform:translateY(-1.2em) scale(.5) rotate(-30deg)', 'opacity:1;transform:none') + kf('ltKegB', 'opacity:0;transform:translateY(-1.2em) scale(.5) rotate(30deg)', 'opacity:1;transform:none') +
            kf('ltChip', 'opacity:0;transform:scale(.2)', 'opacity:1;transform:none') + kf('ltGlow', 'opacity:.2', 'opacity:.85') +
            kf('ltPopA', 'opacity:0;transform:scale(.7)', 'opacity:1;transform:none') + kf('ltPopB', 'opacity:0;transform:scale(.7)', 'opacity:1;transform:none') + kf('ltWin', 'opacity:0', 'opacity:.9') +
            'body.bs-lt-on .activity:not(.activity--active),body.bs-lt-on .bs-tn{visibility:hidden}' +
            'body.bs-stream.bs-lt-on:not(.bs-tn-web) .head__body{padding:5vh 5vw 0}body.bs-stream.bs-lt-on:not(.bs-tn-web) .head__time{margin-top:0}body.bs-lt-on .head__title{visibility:hidden}' +
            '.bs-lt .hide{display:none!important}' +
            // «бочонков N из 90» меняется на каждом ОК: справа, вне потока — иначе перекладка всего экрана (~12 мс при CPU ×6)
            '.bs-lt__top{' + flex + ';' + mid + ';' + keep + ';height:3.6em;margin-bottom:.8em;position:relative}' +
            '.bs-lt__name{font-size:2.8em;font-weight:900;margin-right:.6em;white-space:nowrap}' +
            '.bs-lt__sub{position:absolute;left:50%;right:0;top:50%;height:1.3em;margin-top:-.65em;line-height:1.3;text-align:right;contain:strict;font-size:1.9em;color:' + FOG + ';' + ell + '}' +
            '.bs-lt__lobby,.bs-lt__play,.bs-lt__final{display:none;' + fill + '}' +
            '.bs-lt--lobby .bs-lt__lobby,.bs-lt--play .bs-lt__play,.bs-lt--chimes .bs-lt__play{' + flex + '}.bs-lt--final .bs-lt__final{' + col + '}' +
            /* лобби */
            '.bs-lt__set{width:52em;max-width:60%;' + keep + ';' + col + ';' + center + ';margin-right:3em}' +
            // полоса цвета — только у строк игроков: прозрачная полоса у «Карточек» и «Игры» сдвигала кольцо фокуса от края строки (ревью 1, L10)
            '.bs-lt__row{' + flex + ';' + mid + ';' + fill + ';min-height:3em;max-height:4.6em;padding:0 1em 0 1.5em;border-radius:1em;margin-bottom:.35em;background:' + DUSK + '}' +
            '.bs-lt__row--p{border-left:.5em solid transparent;padding-left:1em}' +
            '.bs-lt__row.focus,.bs-lt__btn.focus{' + RING + '}' +
            '.bs-lt__rk,.bs-lt__row--p:before{font-size:1.9em;color:' + FOG + ';width:7.5em;white-space:nowrap;overflow:hidden;' + keep + '}' +
            '.bs-lt__row--p:before{content:attr(data-k)}' +
            '.bs-lt__rv{font-size:2.1em;font-weight:800;' + ell + '}' +
            '.bs-lt__btn{display:inline-block;height:2.2em;line-height:2.2em;padding:0 1.2em;border-radius:1.1em;font-size:2.4em;font-weight:900;background:#D83A44;color:#fff;margin-top:.4em;margin-right:.5em;' + keep + '}' +
            '.bs-lt__start{-webkit-align-self:flex-start;align-self:flex-start}' +
            '.bs-lt__help{' + grow + ';' + col + ';' + center + '}' +
            '.bs-lt__kid{font-size:2.1em;font-weight:800;color:' + SUN + ';margin-bottom:.7em;line-height:1.3}' +
            '.bs-lt__rules{font-size:1.9em;color:' + FOG + ';line-height:1.4}' +
            /* партия: слева бочонок, справа карточки */
            // бочонок, загадка, «Тянет», надпись — слой своего размера вне потока (absolute, contain): их текст меняется на каждом ОК, а
            // перекладка карточек (90 крупных чисел) стоила ~11 мс на нажатие при CPU ×6 (замер 2026-12-31); так ~1 мс
            '.bs-lt__play{position:relative}' +
            '.bs-lt__side{position:absolute;left:0;top:0;bottom:0;width:20em;overflow:hidden;contain:strict;' + col + ';' + mid + ';' + center + ';text-align:center}' +
            '.bs-lt__keg{width:5.6em;height:5.6em;line-height:5.6em;border-radius:50%;font-size:2.2em;font-weight:900;color:' + INK + ';' + keep + ';' +
            'background:#F2C14E;background:-webkit-radial-gradient(35% 30%,circle,#FFF1C7 0,#F2C14E 45%,#C4862A 100%);background:radial-gradient(circle at 35% 30%,#FFF1C7 0,#F2C14E 45%,#C4862A 100%);box-shadow:0 .3em .8em rgba(0,0,0,.45)}' +
            '.bs-lt__keg--a,.bs-lt__keg--b{font-size:5.4em;width:2.4em;height:2.4em;line-height:2.4em}' +
            '.bs-lt__keg--a{' + an('ltKegA .5s cubic-bezier(.2,.8,.2,1) backwards') + '}.bs-lt__keg--b{' + an('ltKegB .5s cubic-bezier(.2,.8,.2,1) backwards') + '}' +
            '.bs-lt__keg--q{color:#8C1D2B}' +
            '.bs-lt__nick{font-size:2.6em;font-weight:800;color:' + SUN + ';min-height:2.5em;max-height:2.5em;margin-top:.4em;overflow:hidden;line-height:1.25}' +
            '.bs-lt__turn{font-size:2em;font-weight:700;margin-top:.3em;' + ell + ';max-width:100%}' +
            // до 6 строк: «Строка!» троим с «засчитал Дед Мороз» — 5–6 строк крупным шрифтом (ревью 1, L7); столбец вмещает (≈ 44 em из 52)
            '.bs-lt__msg{font-size:2em;line-height:1.3;color:' + SCR + ';margin-top:.6em;max-height:7.8em;overflow:hidden}' +
            '.bs-lt__msg--kv{color:' + SUN + ';font-weight:800}.bs-lt__msg--early{color:' + FOG + '}' +
            '.bs-lt__msg--win{color:' + SUN + ';font-weight:900;font-size:2.4em}' +
            '.bs-lt__msg--a0{' + an('ltPopA .45s cubic-bezier(.2,.8,.2,1) backwards') + '}.bs-lt__msg--a1{' + an('ltPopB .45s cubic-bezier(.2,.8,.2,1) backwards') + '}' +
            '.bs-lt__cards{' + grow + ';margin-left:22em;' + flex + ';' + wrap + ';' + center + ';-webkit-align-content:stretch;align-content:stretch}' +
            // карточка: имя, «ждёт», конфетки — сверху (absolute, без обёртки — бюджет узлов); три строки делят высоту
            '.bs-lt__card{position:relative;box-sizing:border-box;' + col + ';background:' + PAPER + ';color:' + INK + ';border-radius:1em;border:.35em solid ' + FOG + ';padding:3.3em .5em .5em;margin:0 .5em 1em;width:-webkit-calc(33.333% - 1em);width:calc(33.333% - 1em)}' +
            '.bs-lt--n2 .bs-lt__cards{-webkit-box-orient:vertical;-webkit-flex-direction:column;flex-direction:column;-webkit-flex-wrap:nowrap;flex-wrap:nowrap;' + mid + '}' +
            '.bs-lt--n2 .bs-lt__card{width:62em;max-width:100%;' + fill + '}' +
            '.bs-lt--n3 .bs-lt__card,.bs-lt--n4 .bs-lt__card{width:-webkit-calc(50% - 1em);width:calc(50% - 1em)}' +
            '.bs-lt__card--win:after{content:"";position:absolute;left:-.35em;top:-.35em;right:-.35em;bottom:-.35em;border-radius:1em;box-shadow:0 0 0 .35em ' + SUN + ',0 0 1.4em .4em rgba(255,212,59,.8);pointer-events:none;' + an('ltWin .5s ease-in-out 6 alternate both') + '}' +
            '.bs-lt__cn{position:absolute;left:.6em;top:.35em;max-width:48%;font-size:1.9em;font-weight:900;' + ell + '}' +
            '.bs-lt__cw{position:absolute;right:3.6em;top:.4em;max-width:40%;font-size:1.8em;font-weight:800;color:#B3261E;' + ell + '}' +
            '.bs-lt__cs{position:absolute;right:.5em;top:.35em;font-size:1.9em;font-weight:900;padding-left:1.15em;min-width:.6em;' +
            'background:url("data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M2 8l4 2-4 2zM22 8l-4 2 4 2z" fill="#D83A44"/><circle cx="12" cy="10" r="6" fill="#D83A44"/><path d="M8 7c2 2 6 4 8 6" stroke="#fff" stroke-width="1.6" fill="none"/></svg>') + '") no-repeat 0 50%;background-size:1em 1em}' +
            '.bs-lt__r{position:relative;' + flex + ';' + fill + ';border-radius:.5em;margin-bottom:.2em}' +
            '.bs-lt__r:before{content:"";position:absolute;left:0;top:0;right:0;bottom:0;border-radius:.5em;opacity:0;pointer-events:none}' +
            '.bs-lt__r--d:before{opacity:1;background:rgba(30,158,99,.22)}' +
            // «Квартира»: строка светится — слой ::before, мигает opacity (правило 25)
            '.bs-lt__r--w:before{background:rgba(255,196,0,.55);box-shadow:0 0 0 .2em #E3A600;' + an('ltGlow .6s ease-in-out infinite alternate') + '}' +
            '.bs-lt__c{position:relative;z-index:0;' + grow + ';' + flex + ';' + mid + ';' + center + ';font-size:3.1em;font-weight:900;line-height:1}' +
            '.bs-lt--n2 .bs-lt__c,.bs-lt--n3 .bs-lt__c,.bs-lt--n4 .bs-lt__c{font-size:3.5em}' +
            '.bs-lt__c:before{content:"";position:absolute;z-index:-1;left:50%;top:50%;width:1.45em;height:1.45em;margin:-.725em 0 0 -.725em;border-radius:50%;background:#D83A44;opacity:0}' +
            '.bs-lt__c--m{color:#fff}.bs-lt__c--m:before{opacity:1;' + an('ltChip .35s cubic-bezier(.2,.8,.2,1) backwards') + '}' +
            '.bs-lt__c--n:before{background:#1E9E63;box-shadow:0 0 0 .08em ' + INK + '}' +
            /* итоги */
            '.bs-lt__h{font-size:2.8em;font-weight:900;text-align:center;' + keep + '}' +
            '.bs-lt__pod{' + flex + ';' + center + ';' + fill + ';margin:.5em 0 1em;-webkit-box-align:end;-webkit-align-items:flex-end;align-items:flex-end}' +
            '.bs-lt__pd{width:30em;margin:0 1.2em;text-align:center;' + col + '}' +
            '.bs-lt__pd--empty{display:none}' +
            '.bs-lt__pn{font-size:2.4em;font-weight:900;' + ell + '}.bs-lt__ps{font-size:2.2em;color:' + SUN + ';font-weight:800;margin-bottom:.3em}' +
            '.bs-lt__pb{background:' + EVE + ';background:-webkit-linear-gradient(top,#3A4C80,#26345A);background:linear-gradient(to bottom,#3A4C80,#26345A);border-radius:.4em .4em 0 0;font-size:2.8em;font-weight:900;color:' + SUN + ';padding-top:.2em;' +
            '-webkit-transform-origin:50% 100%;transform-origin:50% 100%;' + an('ltPopA .7s cubic-bezier(.2,.8,.2,1) backwards') + '}' +
            '.bs-lt__pd0 .bs-lt__pb{height:8em}.bs-lt__pd1 .bs-lt__pb{height:5.6em}.bs-lt__pd2 .bs-lt__pb{height:3.8em}' +
            '.bs-lt__fb{text-align:center;' + keep + '}' +
            '.bs-lt__hint{position:absolute;left:-webkit-calc(5vw + .22em);left:calc(5vw + .22em);right:-webkit-calc(5vw + .22em);right:calc(5vw + .22em);bottom:5vh;font-size:1.8em;color:' + FOG + ';' + ell + '}';
        var st = document.createElement('style');
        st.id = 'bs-lt-css';
        st.textContent = c;
        (document.head || document.body).appendChild(st);
    }
