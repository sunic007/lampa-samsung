//!part Часть 75 файла src/bsstream.js (2026-12-11): экран «Караоке» — вкладка рядом с «Новым годом» (владелец: «как в системах караоке»).
//!part Правьте здесь, не в src/bsstream.js; затем соберите: python tools/join.py (сверка: --check).
//!part Общие имена (S, помощники, константы) — в 00-core.js. Строки //!part в склейку не попадают.
    /* ---------- «Караоке» ----------
     * Владелец 2026-12-11: «раздел караоке как в системах караоке», макет 2 одобрен («Вкладка рядом с «Новым годом»»).
     * Каталог — karaoke.json ветки ny-data (tools/karaoke_build.py: песни с проверенных караоке-каналов YouTube, только те,
     * что можно показывать в приложении; каждый день). Слева разделы, посередине песни (8 строк, строки одни и те же —
     * меняется только их текст: слабым ТВ не строить сотни элементов), справа очередь. ОК — в очередь, удержать ОК — меню.
     * Песни играет встроенный плеер YouTube Lampa (как клипы «Нового года»), очередь — его плейлистом; за 20 с до конца
     * песни в углу — «Дальше через 0:19». Цветные и цифровые кнопки не нужны: на пульте Samsung Smart Remote их нет. */
    var C_KAR = 'bs_karaoke', KAR_KEY = 'bs_kar_data', KAR_Q = 'bs_kar_q', KAR_FAV = 'bs_kar_fav', KAR_REC = 'bs_kar_recent', KAR_QS = 'bs_kar_qs', KAR_N = 6, KAR_NEXT_S = 20;
    var KAR_CATS = [{ id: 'fav', name: '★ Мои песни' }, { id: 'rec', name: 'Пели недавно' }, { sep: 1 }, { id: 'ny', name: 'Новогодние' }, { id: 'kids', name: 'Детские' },
        { id: 'pop', name: 'Популярное' }, { id: 'ru', name: 'Русские хиты' }, { id: 'world', name: 'Зарубежные' }, { id: 'uz', name: 'Узбекские' }, { sep: 1 }, { id: 'art', name: 'Исполнители А–Я' }];
    var KAR_ID = /^[\w-]{11}$/;
    function kar() { return S.kar || (S.kar = { d: null, wait: [], playing: null, now: '', hooked: false }); }
    function karUrls() { var o = []; for (var i = 0; i < NY_URLS.length; i++) o.push(NY_URLS[i].replace(/ny\.json$/, 'karaoke.json')); return o; }
    function karOk(d) { return !!d && isArr(d.s) && !!d.c && typeof d.c === 'object'; }
    /* Каталог в памяти ТВ и свежий (ревью каталога 2026-12-31 и повторные). С этой версии каталог больше и другой («Калинка»
     * целиком): метки bs_kar_v нет — каталог из памяти ТВ, даже несегодняшний, считаем вчерашним: сразу на экран, свежий — в фоне;
     * пришёл и записан — метка. Свежий не пришёл — работаем с тем, что есть, и просим снова не раньше чем через 10 мин (каталога в
     * памяти ТВ нет — при следующем открытии сразу). Гость добавил песню, которой у ТВ нет (страница телефона берёт karaoke.json
     * сама, а утром каталог собирают заново), — каталог заново сразу, не чаще раза в минуту; песня ждёт его (karGuestPend). */
    var KAR_VER_KEY = 'bs_kar_v', KAR_VER = '2', KAR_RETRY = 600000, KAR_RF_MS = 60000, KAR_PEND = 10;
    /** Каталог из localStorage ({t, d}) или null. */
    function karCached() { var c = null; try { c = JSON.parse(lsGet(KAR_KEY) || 'null'); } catch (e) { c = null; } return c && karOk(c.d) ? c : null; }
    /** Каталог: из памяти (сутки) или по адресам по очереди; cb(каталог или null) — ровно один раз. Сеть не ответила —
     *  вчерашний каталог лучше пустого. Свежий пришёл в фоне, а экран открыт со вчерашним, — экран берёт свежий (swap). */
    function karData(cb) {
        var K = kar(), c, ver;
        if (K.d && Date.now() - K.d.t < NY_TTL) return cb(K.d.d);
        c = karCached(); ver = lsGet(KAR_VER_KEY) === KAR_VER;
        if (c && ver && Date.now() - (+c.t || 0) < NY_TTL && Date.now() >= (+c.t || 0)) { K.d = { t: +c.t, d: karPrep(c.d) }; return cb(K.d.d); }
        if (c) {                                               // вчерашний каталог — сразу на экран, свежий — тихо в фоне (ревью 2.4.47:
            K.d = { t: Date.now() - NY_TTL + KAR_RETRY, d: karPrep(c.d) };   // без этого при плохой сети 4 адреса × 12 с пустого экрана)
            cb(K.d.d); cb = null;
        }
        if (cb) K.wait.push(cb);
        karFetch(c, false);
    }
    /** Свежий каталог по адресам по очереди. c — каталог из памяти ТВ (свежий не пришёл — остаётся он, снова — через 10 мин);
     *  quiet — по просьбе гостя (karRefresh): каталог в памяти страницы и так свежий — не пришёл, его не трогаем; пришёл тот же
     *  (сборка и число песен) — не записываем и не разбираем заново, а гостям каталог заново — не раньше чем через 10 мин (повторное
     *  ревью r4-1: телефон берёт каталог с jsDelivr, ТВ — с GitHub; у телефона старее — его песни у ТВ не найдутся никогда). */
    function karFetch(c, quiet) {
        var K = kar(), urls = karUrls(), fin, go;
        if (K.load) return;
        K.load = true;
        fin = function (d) {
            var l = K.wait, i, same = !!d && quiet && !!(K.d && K.d.d) && typeof d.b === 'string' && d.b.slice(0, 20) === K.d.d.b && d.s.length === K.d.d.n;
            K.wait = []; K.load = false;
            if (same) K.rfNo = Date.now() + KAR_RETRY;
            else if (d) {
                if (quiet && !c) c = karCached();                 // прежний каталог читаем, только когда записываем свежий
                if (karStore(d, c)) lsSet(KAR_VER_KEY, KAR_VER);   // метка: свежий в памяти ТВ — разовое обновление сделано
                else karDel(KAR_VER_KEY);                          // не поместился: прежний остался вчерашним — при запуске сразу он, свежий — в фоне
                K.d = { t: Date.now(), d: karPrep(d) };
            } else if (c && !quiet) {                              // снова — не раньше чем через 10 мин (повторное ревью new-2: не «до перезапуска»)
                if (K.d) K.d.t = Date.now() - NY_TTL + KAR_RETRY; else K.d = { t: Date.now() - NY_TTL + KAR_RETRY, d: karPrep(c.d) };
            }
            for (i = 0; i < l.length; i++) { try { l[i](K.d ? K.d.d : null); } catch (e) { log('караоке', e && e.message); } }
            if (d && !same && K.screen && K.screen.swap) { try { K.screen.swap(K.d.d); } catch (e) { log('караоке', e && e.message); } }
            karGuestPend(!!d);
        };
        go = function (i) {
            if (i >= urls.length) return fin(null);
            var x = null, t = 0, done = false, end = function (d) { if (done) return; done = true; clearTimeout(t); if (d) fin(d); else go(i + 1); };
            try { x = new XMLHttpRequest(); } catch (e) { return end(null); }
            t = setTimeout(function () { try { x.abort(); } catch (e) {} end(null); }, NET_MS * 2);
            try {
                x.open('GET', urls[i], true);
                x.onreadystatechange = function () {
                    if (x.readyState !== 4) return;
                    var d = null;
                    try { d = x.status === 200 ? JSON.parse(x.responseText) : null; } catch (e) { d = null; }
                    end(karOk(d) ? d : null);
                };
                x.send();
            } catch (e) { end(null); }
        };
        go(0);
    }
    /** Каталог заново по просьбе гостя (его песни у ТВ нет): сразу, но не чаще раза в минуту (и не раньше K.rfNo) — тогда по
     *  таймеру; каталог уже в пути — его и дождёмся (fin разберёт ждущие песни). Таймер — только пока кто-то ждёт. */
    function karRefresh() {
        var K = kar(), w = Math.max((K.rfAt || 0) + KAR_RF_MS, K.rfNo || 0) - Date.now();
        if (K.load) return;
        if (w > 0) {
            if (!K.rfT) K.rfT = setTimeout(function () { K.rfT = 0; if (K.gp && K.gp.length && !K.load) { K.rfAt = Date.now(); karFetch(null, true); } }, w);
            return;
        }
        K.rfAt = Date.now();
        karFetch(null, true);
    }
    function karDel(k) { try { window.localStorage.removeItem(k); } catch (e) {} }
    /** Каталог в localStorage; true — записан. Не поместился (≈0,7 МБ в UTF-16; ревью каталога tv-4, повторное logic-2) — прежний
     *  каталог c остаётся, но вчерашним (t = 0): при следующем запуске он сразу на экране, а свежий — снова в фоне (раньше копию
     *  убирали, и каждый запуск ждал сеть); прежнего нет или не записался и он — убираем, чтобы не остался обрывок. */
    function karStore(d, c) {
        var v = JSON.stringify({ t: Date.now(), d: d }), ok = false;
        try { window.localStorage.setItem(KAR_KEY, v); ok = lsGet(KAR_KEY) === v; } catch (e) { ok = false; }
        if (ok) return true;
        log('караоке: каталог не поместился в память ТВ', String(v.length));
        if (c && c.d) { try { v = JSON.stringify({ t: 0, d: c.d }); window.localStorage.setItem(KAR_KEY, v); ok = lsGet(KAR_KEY) === v; } catch (e) { ok = false; } }
        if (!ok) karDel(KAR_KEY);
        return false;
    }
    /** Каталог для экрана: только верные песни; номер песни по id; исполнители по алфавиту. */
    function karPrep(d) {
        var s = [], by = {}, arts = {}, has = Object.prototype.hasOwnProperty, i, x, a, c, k, list, out = { s: s, by: by, c: {}, arts: [] };
        for (i = 0; i < d.s.length; i++) {
            x = d.s[i];
            if (!isArr(x) || !KAR_ID.test(x[0] || '') || !x[1]) { s.push(null); continue; }
            s.push({ id: x[0], s: String(x[1]).slice(0, 90), a: String(x[2] || '').slice(0, 70), d: +x[3] || 0 });
            by[x[0]] = i;
            a = String(x[2] || '').slice(0, 70);                 // исполнитель «constructor», «toString» — тоже просто имя
            if (a && a.charAt(0) !== '@' && !/караоке|karaoke/i.test(a)) { if (!has.call(arts, a)) arts[a] = []; arts[a].push(i); }
        }
        out.n = s.length;                                      // песен каталога (поиск — только по ним)
        out.b = typeof d.b === 'string' ? d.b.slice(0, 20) : '';   // дата сборки: тот же каталог или свежий (swap)
        for (k in d.c) {
            if (!has.call(d.c, k) || !isArr(d.c[k])) continue;
            list = [];
            for (i = 0; i < d.c[k].length; i++) { c = d.c[k][i]; if (typeof c === 'number' && s[c]) list.push(c); }
            out.c[k] = list;
        }
        // язык песни — по разделу каталога (Русские, Зарубежные, Узбекские, Детские); песня без них — только во «Всех»
        out.lg = [];
        for (k = 0; k < KAR_LANGS.length; k++) for (i = 0; out.c[KAR_LANGS[k]] && i < out.c[KAR_LANGS[k]].length; i++) if (!out.lg[out.c[KAR_LANGS[k]][i]]) out.lg[out.c[KAR_LANGS[k]][i]] = KAR_LANGS[k];
        for (a in arts) if (has.call(arts, a)) { k = karLetter(a); out.arts.push({ a: a, n: arts[a], g: karLangs(arts[a], out.lg), l: k, o: (/[А-Я]/.test(k) ? '1' : /[A-Z]/.test(k) ? '2' : '3') + k + karLow(a) }); }
        // по алфавиту: сначала А–Я, потом A–Z, потом цифры и знаки — буква в строке букв одна (Ё = Е)
        out.arts.sort(function (p, q) { return p.o < q.o ? -1 : p.o > q.o ? 1 : 0; });
        karYtMerge(out);                                       // песни с YouTube из очереди и списков — за песнями каталога
        return out;
    }
    var KAR_LANGS = ['ru', 'world', 'uz', 'kids'];
    var KAR_FLT = [{ id: 'all', name: 'Все' }, { id: 'ru', name: 'Русские' }, { id: 'world', name: 'Зарубежные' }, { id: 'uz', name: 'Узбекские' }, { id: 'kids', name: 'Детские' }];
    function karLangs(n, lg) { var g = {}, i; for (i = 0; i < n.length; i++) if (lg[n[i]]) g[lg[n[i]]] = (g[lg[n[i]]] || 0) + 1; return g; }
    function karLetter(a) { var ch = String(a || '').charAt(0).toUpperCase(); return /[А-ЯЁ]/.test(ch) ? (ch === 'Ё' ? 'Е' : ch) : /[A-Z]/.test(ch) ? ch : '#'; }
    /** Подписи меню Lampa.Select идут в разметку как HTML (шаблон {title}) — экранируем. */
    function karEsc(t) { return String(t || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
    function karLow(t) { return String(t || '').toLowerCase().replace(/ё/g, 'е'); }
    /* Поиск: кириллица и латиница — одно и то же («Фаррух Зокиров» = «Farrux Zokirov» = «Farruh»), узбекские буквы
     * (o', g', ў, қ, ғ, ҳ) — без значков, двойные буквы — одной (Фаррух/Farux). Владелец 2026-12-11: «Фаррух Зокиров» не находился. */
    var KAR_TR = { 'а': 'a', 'б': 'b', 'в': 'v', 'г': 'g', 'д': 'd', 'е': 'e', 'ж': 'j', 'з': 'z', 'и': 'i', 'й': 'y', 'к': 'k', 'л': 'l', 'м': 'm',
        'н': 'n', 'о': 'o', 'п': 'p', 'р': 'r', 'с': 's', 'т': 't', 'у': 'u', 'ф': 'f', 'х': 'h', 'ц': 'ts', 'ч': 'ch', 'ш': 'sh', 'щ': 'sh',
        'ъ': '', 'ы': 'i', 'ь': '', 'э': 'e', 'ю': 'yu', 'я': 'ya', 'ў': 'o', 'қ': 'k', 'ғ': 'g', 'ҳ': 'h' };
    // кто под каким именем ещё известен (имя исполнителя в каталоге → что ещё ищут)
    var KAR_AKA = { 'yala': 'faruh zokirov' };
    /* «ю» после согласной — «u», как пишут латиницей (владелец 2026-12-30: «Любэ» = «Любе» = «Lube»; «Lyube» — тоже). */
    function karFold(t) {
        t = karLow(t).replace(/[а-яўқғҳ]/g, function (c) { return KAR_TR[c]; });
        return t.replace(/['`\u2018\u2019\u02bb\u02bc]/g, '').replace(/kh|x/g, 'h').replace(/q/g, 'k').replace(/dj/g, 'j')
            .replace(/([bcdfghjklmnprstvwz])yu/g, '$1u').replace(/([a-z])\1+/g, '$1');
    }
    function karFindText(x) { var a = karFold(x.a); return karFold(x.s) + ' ' + a + (KAR_AKA.hasOwnProperty(a) ? ' ' + KAR_AKA[a] : ''); }
    /* Поиск по каталогу (владелец 2026-12-30: «искал «Любэ» — ни одна песня не вышла, «О море, море» тоже не ищет»). Раньше
     * каждое слово запроса, даже «о», должно было стоять в песне как набрано, иначе песни не было вовсе. Теперь: слово из одной
     * буквы не ищем; у слов от 4 букв русские окончания не мешают — основа без гласных и «й» на конце («моря» = «море» = «mor»,
     * «белый» = «белая»), сравнивается со словами песни целиком («мороз» — не «море»); песни, где совпали не все слова, — ниже. */
    var KAR_SEP = /[^0-9a-z\u00c0-\u024f\u0400-\u04ff]+/, KAR_LET = /[0-9a-z\u00c0-\u024f\u0400-\u04ff]/g, KAR_FIND_MAX = 300;
    function karStem(w) { var s = w.length >= 4 ? w.replace(/[aeiouy]+$/, '') : w; return s.length >= 3 ? s : w; }
    /** Тексты поиска — один раз на каталог: d.f — название, исполнитель и другое имя (свёрнутые); d.g — их слова через пробел
     *  « za chetire morya » (слово запроса «как набрано» — с начала слова песни); d.w — основы слов « za chetir mor ». Только
     *  песни каталога (d.n), без добавленных с YouTube. */
    function karIdx(d) {
        if (!d || d.f) return;
        var f = [], g = [], w = [], n = d.n >= 0 ? d.n : d.s.length, i, j, p, o, r;
        for (i = 0; i < n; i++) {
            if (!d.s[i]) { f.push(''); g.push(' '); w.push(' '); continue; }
            f.push(karFindText(d.s[i]));
            p = f[i].split(KAR_SEP); o = []; r = [];
            for (j = 0; j < p.length; j++) if (p[j]) { r.push(p[j]); o.push(karStem(p[j])); }
            g.push(' ' + r.join(' ') + ' ');
            w.push(' ' + o.join(' ') + ' ');
        }
        d.f = f; d.g = g; d.w = w;
    }
    /** Слова запроса (ревью 2026-12-31): [{x: ' слово'; e — как его искать «как набрано»: слово — с начала слова песни, слово со
     *  знаками — целиком и до конца слова (« a ha », а не « a hammer»; « na na », а не « na nashey» — повторное ревью tests-1);
     *  p, s — его части от 2 букв (цифра — тоже) и их основы: «похоже», если «как набрано» нет; one — слово из одной части}].
     *  Без повторов, не больше 8. Слово из одной буквы («о», «в», «я») не ищем, цифру — ищем («би 2»); запрос только из таких — как есть. */
    function karWords(q) {
        var t = karLow(q).split(/\s+/), l = [], sh = [], o = [], seen = {}, i, j, p, fr, to, x, k, P, S;
        for (i = 0; i < t.length; i++) {
            if (!t[i]) continue;
            p = karFold(t[i]).split(KAR_SEP); fr = [];
            for (j = 0; j < p.length; j++) if (p[j]) fr.push(p[j]);
            if (!fr.length) continue;
            ((t[i].match(KAR_LET) || []).length < 2 && !/^[0-9]$/.test(fr[0]) ? sh : l).push(fr);
        }
        to = l.length ? l : sh;
        for (i = 0; i < to.length && o.length < 8; i++) {
            x = ' ' + to[i].join(' ');
            if (seen.hasOwnProperty(x)) continue;
            seen[x] = 1; P = []; S = [];
            for (j = 0; j < to[i].length; j++) {
                fr = to[i][j];
                if (fr.length < 2 && !/^[0-9]+$/.test(fr) && to[i].length > 1) continue;    // «a» в «a-ha» — только целым словом
                k = karStem(fr);
                P.push(' ' + fr); S.push(k !== fr ? ' ' + k + ' ' : '');
            }
            o.push({ x: x, e: to[i].length === 1 ? x : x + ' ', p: P, s: S, one: to[i].length === 1 });
        }
        return o;
    }
    /** Песни каталога d по запросу q (flt — язык или 'all'). Слово «как набрано» — с начала слова песни («любэ» — не «Голубев»;
     *  слово со знаками — и до его конца, а с начала — похожее: «a-h» на пути к «a-ha»),
     *  «похоже» — по основе слова («моря» = «море») или, у слова со знаками, по частям. Порядок: больше слов совпало, потом —
     *  больше как набраны; внутри — как в каталоге (популярные выше). {l: номера песен (до KAR_FIND_MAX), all: со всеми словами,
     *  ex: со всеми словами как набраны (они в l первыми), part: с частью слов}. */
    function karFind(d, q, flt) {
        var W = karWords(q), n = W.length, b = [], o = { l: [], all: 0, ex: 0, part: 0 }, i, j, k, g, w, m, e, T, ok;
        if (!n || !d) return o;
        karIdx(d);
        for (i = 0; i < d.g.length; i++) {
            if (!d.s[i] || (flt && flt !== 'all' && d.lg[i] !== flt)) continue;
            g = d.g[i]; w = d.w[i]; m = 0; e = 0;
            for (j = 0; j < n; j++) {
                T = W[j];
                if (g.indexOf(T.e) >= 0) { m++; e++; continue; }
                if (T.one) { if (T.s[0] && w.indexOf(T.s[0]) >= 0) m++; continue; }
                if (g.indexOf(T.x) >= 0) { m++; continue; }      // слово со знаками ещё набирают («a-h», «кар-мэ») — похожее (повторное ревью new-4)
                ok = T.p.length > 0;
                for (k = 0; ok && k < T.p.length; k++) ok = g.indexOf(T.p[k]) >= 0 || (!!T.s[k] && w.indexOf(T.s[k]) >= 0);
                if (ok) m++;
            }
            if (!m) continue;
            if (m === n) { o.all++; if (e === n) o.ex++; } else o.part++;
            k = m * (n + 1) + e;                                   // ключ места: больше слов, потом — больше как набраны
            (b[k] || (b[k] = [])).push(i);
        }
        for (k = b.length - 1; k > 0 && o.l.length < KAR_FIND_MAX; k--) if (b[k]) for (j = 0; j < b[k].length && o.l.length < KAR_FIND_MAX; j++) o.l.push(b[k][j]);
        return o;
    }
    /* --- песни с YouTube (владелец 2026-12-30: песни нет в каталоге — найти на YouTube). Только где есть раздел «YouTube» (ytAvail,
     * 76-youtube.js: ТВ Samsung и Lampa на Android; правило 17). Песня с YouTube играет тем же мостом YouTube ядра и встаёт в
     * очередь, в «Мои песни», в «Пели недавно» — как песня каталога: на время она в каталоге экрана (d.s, d.by; поиск по
     * каталогу её не видит — d.n), а те, что в очереди, «Моих песнях» и «Пели недавно», — в localStorage bs_kar_yt
     * ([id, название, канал, секунды]): после перезапуска ТВ очередь на месте. --- */
    var KAR_YT = 'bs_kar_yt', KAR_YT_N = 12, KAR_YT_MAX = 250, KAR_YT_FEW = 5, KAR_YT_IDLE = 1800, KAR_SKIP_MS = 1500;
    /** Текст от YouTube — без тегов, угловых скобок и управляющих символов (в плейлисте плеера ядро может вставить его как HTML). */
    function karYtClean(t, n) { return String(t || '').replace(/<[^>]*>/g, ' ').replace(/[<>\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').replace(/^\s|\s$/g, '').slice(0, n); }
    /** Карточки поиска YouTube (ytCards) → песни: ролики от 50 с до 15 мин (не эфиры, не сборники, не короткие), верный id, без
     *  повторов и без тех, что в этот запуск уже не показались (мост прислал error), не больше KAR_YT_N. */
    function karYtSongs(cards) {
        var K = kar(), o = [], seen = {}, i, c;
        for (i = 0; isArr(cards) && i < cards.length && o.length < KAR_YT_N; i++) {
            c = cards[i];
            if (!c || typeof c.id !== 'string' || !KAR_ID.test(c.id) || c.l || !(c.d >= 50 && c.d <= 900) || seen.hasOwnProperty(c.id) || (K.ybad && K.ybad.hasOwnProperty(c.id))) continue;
            seen[c.id] = 1;
            o.push({ id: c.id, s: karYtClean(c.t, 90) || c.id, a: karYtClean(c.c, 70), d: Math.round(c.d), yt: 1 });
        }
        return o;
    }
    /** Песня с YouTube — в каталог экрана d (и в каталог в памяти, если он уже другой); есть такой id — та запись. */
    function karYtAdd(d, x) {
        var K = kar(), y, D = K.d && K.d.d;
        if (!d || !x || typeof x.id !== 'string' || !KAR_ID.test(x.id)) return null;
        if (!K.yx) K.yx = {};
        if (d.by.hasOwnProperty(x.id)) {                             // уже в каталоге экрана (после перезапуска — из памяти ТВ)
            y = d.s[d.by[x.id]];
            if (y && y.yt) K.yx[x.id] = y;                           // ревью races-1: иначе karYtKeep её не видит и не запоминает
            return y;
        }
        y = { id: x.id, s: String(x.s || x.id).slice(0, 90), a: String(x.a || '').slice(0, 70), d: +x.d || 0, yt: 1 };
        d.by[x.id] = d.s.length; d.s.push(y);
        if (D && D !== d && !D.by.hasOwnProperty(x.id)) { D.by[x.id] = D.s.length; D.s.push(y); }
        K.yx[x.id] = y;
        return y;
    }
    /** Песни с YouTube из localStorage: {id: песня}. */
    function karYtStored() {
        var v = null, o = {}, i, x;
        try { v = JSON.parse(lsGet(KAR_YT) || '[]'); } catch (e) { v = null; }
        for (i = 0; isArr(v) && i < v.length && i < KAR_YT_MAX; i++) {
            x = v[i];
            if (isArr(x) && typeof x[0] === 'string' && KAR_ID.test(x[0]) && x[1]) o[x[0]] = { id: x[0], s: karYtClean(x[1], 90), a: karYtClean(x[2], 70), d: +x[3] || 0, yt: 1 };
        }
        return o;
    }
    function karYtAll() { var K = kar(), o = karYtStored(), k; if (K.yx) for (k in K.yx) if (K.yx.hasOwnProperty(k)) o[k] = K.yx[k]; return o; }
    /** Каталог только что разобран (karPrep): песни с YouTube из очереди и прочих списков — следом за песнями каталога. */
    function karYtMerge(d) {
        var K = kar(), o = karYtAll(), k, y;
        if (!K.yx) K.yx = {};
        for (k in o) if (o.hasOwnProperty(k)) {
            if (!d.by.hasOwnProperty(k)) { d.by[k] = d.s.length; d.s.push(o[k]); }
            y = d.s[d.by[k]];
            if (y && y.yt) K.yx[k] = y;                              // в памяти страницы: убрали и вернули в очередь — снова запомнится
        }
    }
    /** В localStorage — только песни с YouTube из очереди, «Моих песен», «Пели недавно» и та, что поётся (после каждой их смены,
     *  karSave). Больше KAR_YT_MAX — по важности (ревью races-2): поётся, очередь, «Мои песни», «Пели недавно»; уходят самые старые. */
    function karYtKeep() {
        var K = kar(), o = karYtAll(), put = {}, out = [], n = 0, k, l, i, j, id;
        for (k in o) if (o.hasOwnProperty(k)) n++;
        if (!n) return;
        l = [K.now ? [K.now] : [], karIds(KAR_Q), karIds(KAR_FAV), karIds(KAR_REC)];
        for (i = 0; i < l.length; i++) for (j = 0; j < l[i].length && out.length < KAR_YT_MAX; j++) {
            id = l[i][j];
            if (o.hasOwnProperty(id) && !put.hasOwnProperty(id)) { put[id] = 1; out.push([id, o[id].s, o[id].a, o[id].d]); }
        }
        k = JSON.stringify(out);
        if (lsGet(KAR_YT) !== k) lsSet(KAR_YT, k);
    }
    /** Мост YouTube ядра прислал error (101/150/153 — владелец ролика запретил показ в приложениях, 100 — удалён, 2/5 — не играет):
     *  ядро только пишет «не воспроизводится» и стоит. Пока поётся караоке — короткое сообщение и через KAR_SKIP_MS (успеть
     *  прочитать) следующая песня; последняя — плеер закрываем, снова список песен. Песня не спета — из «Пели недавно» её
     *  убираем, с YouTube в этот запуск больше не предлагаем. Прогрев (bs_warm) и сообщения чужих рамок — не наши. */
    function karYtErr(e) {
        var K = kar(), m = e && e.data, f = null, id, i, nx, r;
        if (!m || typeof m !== 'object' || m.type !== 'error' || typeof m.bridgeId !== 'string' || m.bridgeId.indexOf('yt_') !== 0 || !K.playing || !K.now) return;
        try { if (!Lampa.Player.opened()) return; } catch (x) { return; }
        try { f = document.querySelector ? document.querySelector('.player-video__youtube-bridge-frame') : null; } catch (x) { f = null; }
        if (!f || !e.source || f.contentWindow !== e.source) return;   // ревью security-1: только рамка моста плеера ядра
        id = K.now;
        if (K.skipId === id) return;                               // эта песня уже пропускается
        K.skipId = id;
        if (!K.ybad) K.ybad = {};
        K.ybad[id] = 1;
        r = karIds(KAR_REC); if (r.indexOf(id) >= 0) { r.splice(r.indexOf(id), 1); karSave(KAR_REC, r); }
        for (i = 0; i < K.playing.length; i++) if (K.playing[i].bs_kar === id) break;
        nx = K.playing[i + 1];
        log('караоке: видео нельзя показать', id + ' ' + String(m.data && m.data.error).slice(0, 8));
        try { Lampa.Noty.show(nx ? 'Это видео нельзя показать — следующее' : 'Это видео нельзя показать'); } catch (x) {}
        clearTimeout(K.skipT);
        K.skipT = setTimeout(function () {
            var P = Lampa.PlayerPlaylist, j, more;
            K.skipT = 0;
            if (!K.playing || K.now !== id) return;               // песню уже сменили или плеер закрыли
            // следующая — по плейлисту сейчас (ревью races-3: гость мог добавить песню за эти 1,5 с — karSync)
            for (j = 0; j < K.playing.length; j++) if (K.playing[j].bs_kar === id) break;
            more = j < K.playing.length - 1;
            try { if (more && P && fn(P, 'canNext') && fn(P, 'next') && P.canNext()) P.next(); else Lampa.Player.close(); }
            catch (x) { try { Lampa.Player.close(); } catch (y) {} }
        }, KAR_SKIP_MS);
    }
    function karIds(k) { var v = null; try { v = JSON.parse(lsGet(k) || '[]'); } catch (e) { v = null; } if (!isArr(v)) return []; var o = []; for (var i = 0; i < v.length; i++) if (typeof v[i] === 'string' && KAR_ID.test(v[i]) && o.indexOf(v[i]) < 0) o.push(v[i]); return o; }
    function karSave(k, v) { lsSet(k, JSON.stringify(v.slice(0, 200))); karYtKeep(); }
    function karDur(sec) { sec = Math.round(+sec || 0); var m = Math.floor(sec / 60), s = sec % 60; return sec ? m + ':' + (s < 10 ? '0' : '') + s : ''; }
    /* Размер интерфейса Lampa: 0 «Меньше» (по умолчанию на ТВ), 1 «Обычный», 2 «Больше». Текст экрана растёт вместе с ним, а
     * строк видно меньше (аудит дизайна №06/10: раньше «Обычный»/«Больше» сжимали обратно до пикселей «Меньше», а 8 строк
     * стояли впритык): песен 6 · 5 · 5, в очереди песен 4 · 4 · 3 (и 3 · 2 · 2 под «Сейчас поёт») — высоты в karCss. */
    function karSz() { var c = ' ' + document.body.className + ' '; return c.indexOf(' size--bigger ') >= 0 ? 2 : c.indexOf(' size--normal ') >= 0 ? 1 : 0; }
    var KAR_ROWS = [6, 5, 5], KAR_QN = [4, 4, 3], KAR_QNOW = [3, 2, 2];
    function karSongs(n) { var m = n % 10, h = n % 100; return n + (m === 1 && h !== 11 ? ' песня' : m >= 2 && m <= 4 && (h < 12 || h > 14) ? ' песни' : ' песен'); }
    function karOpen() {
        var a = null;
        try { a = Lampa.Activity.active(); } catch (e) {}
        if (a && a.component === C_KAR) return;
        Lampa.Activity.push({ url: '', title: 'Караоке', component: C_KAR, page: 1 });
    }

    /* Прогрев плеера YouTube (владелец 2026-12-13: «запуск песен очень долгий» → «сделай как правильно, чтобы не ломать логику»).
     * Первая песня после запуска ждала ~9–10 с, следующие ~6–7: TV один раз загружает и разбирает скрипты YouTube (iframe_api,
     * embed, base.js). Открыли «Караоке» — через KAR_WARM_AT мс тот же мост Lampa (youtube.html), что и у плеера ядра, только
     * невидимый, без автозапуска и без звука: скрипты YouTube уже готовы, когда человек выберет песню («Офис тв», 6 запусков: 8,7 → 8,1 с в среднем, от 0,2 до 2 с).
     * Видео не качается (autoplay=0). Один раз за запуск; через KAR_WARM_MS или при «Петь» рамка убирается — память ТВ
     * не держим и два плеера YouTube разом не бывают. Плеер и логика ядра не меняются: мост чужой, сообщения от него с
     * bridgeId bs_warm ядро не слушает. */
    var KAR_WARM_AT = 1500, KAR_WARM_MS = 20000;
    function karWarm(id) {
        var K = kar(), base = '', f;
        if (K.warmed || K.playing || !KAR_ID.test(id || '') || lite()) return;   // слабый ТВ — без второго документа YouTube
        try { if (Lampa.Player && fn(Lampa.Player, 'opened') && Lampa.Player.opened()) return; } catch (e) {}
        try { base = String(Lampa.Manifest.github_lampa || ''); } catch (e) { base = ''; }
        if (!/^https?:\/\/[^\s"'<>]+\/$/.test(base)) return;
        K.warmed = true;
        try {
            f = document.createElement('iframe');
            f.className = 'bs-kar-warm';
            f.setAttribute('tabindex', '-1');
            f.setAttribute('aria-hidden', 'true');
            f.style.cssText = 'position:absolute;left:-10px;top:-10px;width:2px;height:2px;border:0;opacity:0;pointer-events:none';
            f.src = base + 'youtube.html?bridgeId=bs_warm&videoId=' + id + '&autoplay=0&controls=0&mute=1&start=0';
            document.body.appendChild(f);
            K.warmF = f;
            K.warmT = setTimeout(karWarmOff, KAR_WARM_MS);
        } catch (e) { log('караоке: прогрев', e && e.message); }
    }
    function karWarmOff() {
        var K = kar(), f = K.warmF;
        K.warmed = true;                                             // песню уже включили — прогрев больше не нужен (и не позже)
        clearTimeout(K.warmT); K.warmT = 0; K.warmF = null;
        try { if (f) { f.src = 'about:blank'; if (f.parentNode) f.parentNode.removeChild(f); } } catch (e) {}
    }

    /* --- играть: плейлист Lampa из песен по id; песня началась — из очереди её убираем, в «Пели недавно» кладём --- */
    function karItem(d, id) { var x = d.s[d.by[id]]; return x ? { title: x.s + (x.a ? ' — ' + x.a : ''), url: nyYt(id), youtube: true, bs_kar: id } : null; }
    /** alt — ещё каталог, где искать песню (экран со вчерашним каталогом, а очередь — уже по свежему: повторное ревью new-1). */
    function karPlay(d, ids, alt) {
        var K = kar(), list = [], i, it;
        if (!d) return;
        for (i = 0; i < ids.length; i++) { it = karItem(d, ids[i]) || (alt ? karItem(alt, ids[i]) : null); if (it) list.push(it); }
        if (!list.length) return;
        karWarmOff();
        karHook();
        K.playing = list;
        karGuestResume();
        var on = false;
        try {
            Lampa.Player.play(list[0]);
            on = true;
            if (list.length > 1 && fn(Lampa.Player, 'playlist')) Lampa.Player.playlist(list);
        } catch (e) {
            log('караоке', e && e.message); try { Lampa.Noty.show('Не удалось включить'); } catch (x) {}
            // плеер не включился — песня не «началась»: очередь и «Пели недавно» не трогаем, опрос гостей не держим (аудит B6)
            if (!on) { K.warmed = false; karEnd(); return; }   // прогрев снова можно — песня так и не включилась
        }
        karStarted(list[0].bs_kar);
    }
    function karIdOf(url) { var m = /[?&]v=([\w-]{11})/.exec(String(url || '')); return m ? m[1] : ''; }
    /** Песня началась (первая — сразу, следующие — по start плеера): «сейчас поёт», из очереди вон, в «Пели недавно». */
    function karStarted(id) {
        var K = kar(), q, r;
        if (!id || K.now === id) return;
        K.now = id; K.skipId = '';
        q = karIds(KAR_Q); if (q.indexOf(id) >= 0) { q.splice(q.indexOf(id), 1); karSave(KAR_Q, q); }
        r = karIds(KAR_REC); if (r.indexOf(id) >= 0) r.splice(r.indexOf(id), 1); r.unshift(id); karSave(KAR_REC, r.slice(0, 50));
        karNextHide();
        karBackShow();
        if (K.screen) K.screen.paintQueue();
    }
    function karHook() {
        var K = kar();
        if (K.hooked) return;
        K.hooked = true;
        try {
            // Переход к следующей песне плейлиста ядро делает так: destroy, затем start (app.js, PlayerPlaylist 'select') —
            // на destroy список не забываем сразу, а держим секунду: пришёл start песни из него — поём дальше (ревью 2.4.47).
            Lampa.Player.listener.follow('start', function (data) {
                var id = data && (data.bs_kar || karIdOf(data.url));
                if (!K.playing && K.prev && id && karInList(K.prev, id)) { K.playing = K.prev; }
                K.prev = null; clearTimeout(K.prevT);
                if (K.playing && id && karInList(K.playing, id)) karStarted(id); else if (K.playing && data && !data.bs_kar) karEnd();
            });
            Lampa.Player.listener.follow('destroy', function () {
                var l = K.playing;
                karEnd();
                K.prev = l; clearTimeout(K.prevT);
                if (l) K.prevT = setTimeout(function () { K.prev = null; }, 1500);
            });
            if (Lampa.PlayerVideo && Lampa.PlayerVideo.listener) Lampa.PlayerVideo.listener.follow('timeupdate', karTime);
            // любая кнопка пульта во время песни — снова показать «Назад» (сама «Назад» закроет плеер, karEnd плашку уберёт)
            document.addEventListener('keydown', function () { try { if (K.playing && Lampa.Player.opened()) karBackShow(); } catch (e) {} }, true);
            // видео нельзя показать (мост YouTube ядра: error) — следующая песня, а не стоять (karYtErr)
            if (window.addEventListener) window.addEventListener('message', karYtErr, false);
        } catch (e) { log('караоке', e && e.message); }
    }
    function karInList(l, id) { for (var i = 0; i < l.length; i++) if (l[i].bs_kar === id) return true; return false; }
    function karEnd() { var K = kar(); K.playing = null; K.now = ''; K.skipId = ''; clearTimeout(K.skipT); K.skipT = 0; karYtKeep(); karNextHide(); karBackHide(); if (K.screen) K.screen.paintQueue(); }
    /** «Дальше через 0:19»: за KAR_NEXT_S секунд до конца песни, если в плейлисте есть следующая. */
    function karTime(e) {
        var K = kar(), v = null, cur, dur, i, nx;
        if (!K.playing || !K.now) return;
        try { v = Lampa.PlayerVideo.video(); } catch (x) { v = null; }
        cur = e && typeof e.current === 'number' ? e.current : v ? +v.currentTime : NaN;
        dur = e && typeof e.duration === 'number' ? e.duration : v ? +v.duration : NaN;
        if (isNaN(cur) || isNaN(dur) || dur < 30) return karNextHide();
        for (i = 0; i < K.playing.length; i++) if (K.playing[i].bs_kar === K.now) break;
        nx = K.playing[i + 1];
        if (!nx || dur - cur > KAR_NEXT_S || dur - cur < 0) return karNextHide();
        karNextShow(nx.title, Math.ceil(dur - cur));
    }
    /** Только поверх видео: на экране «Караоке» плашка закрывала поиск и «Песни с YouTube» (аудит дизайна №08). */
    function karNextShow(title, left) {
        var K = kar(), el = K.nextEl, on = false;
        try { on = !!Lampa.Player.opened(); } catch (e) { on = false; }
        if (!on) return karNextHide();
        if (!el) {
            el = K.nextEl = div('bs-kar-next');
            div('bs-kar-next__l', el);
            div('bs-kar-next__t', el);
        }
        if (!el.parentNode) document.body.appendChild(el);
        var l = 'Дальше через ' + karDur(left);                // timeupdate — 10 раз в секунду: пишем, только когда сменилась секунда
        if (el.firstChild.textContent !== l) el.firstChild.textContent = l;
        if (el.lastChild.textContent !== title) el.lastChild.textContent = title;
    }
    function karNextHide() { var el = kar().nextEl; if (el && el.parentNode) el.parentNode.removeChild(el); }
    /* Во время песни на экране только видео — не видно, как вернуться (владелец 2026-12-14: «нет кнопки назад, пользователь
     * не поймёт»). Плашка «◀ Назад — к списку песен»: при старте каждой песни и на любую кнопку пульта, 5 с; мышью/пальцем — нажать. */
    function karBackShow() {
        var K = kar(), el = K.backEl;
        if (!K.playing) return;
        if (!el) {
            el = K.backEl = div('bs-kar-back');
            div('bs-kar-back__k', el, '◀ Назад');
            div('bs-kar-back__t', el, 'к списку песен');
            el.onclick = function () { try { Lampa.Player.close(); } catch (e) {} };
        }
        if (!el.parentNode) document.body.appendChild(el);
        clearTimeout(K.backT);
        K.backT = setTimeout(karBackHide, 5000);
    }
    function karBackHide() { var K = kar(), el = K.backEl; clearTimeout(K.backT); K.backT = 0; if (el && el.parentNode) el.parentNode.removeChild(el); }


    /* --- песни с телефона гостей (владелец 2026-12-11: «очередь с телефона», пункт 2 анализа) ---
     * ТВ показывает QR со страницей sunic.stream/kar/#<комната> (не открывается — та же страница на GitHub Pages). Гость ищет
     * песню на телефоне (там и голосовой ввод клавиатуры телефона) и жмёт «＋»: страница публикует в тему ntfy
     * {"k":"kar1","id":"<id YouTube>","n":"<имя>"}. ТВ слушает тему, пока открыт «Караоке» или идёт песня: ntfy.sh — потоком
     * (EventSource), запасные серверы — опросом по очереди. Берём только id из нашего каталога, имя — текстом до 20 знаков.
     * Владелец 2026-12-11 «Wi-Fi + запасной»: сначала — по домашней Wi-Fi (песни идут прямо в ТВ, не через интернет; список песен и
     * картинки телефон всё равно берёт из интернета): служба Lampa v6 сама
     * отдаёт телефону страницу http://<ТВ>:<порт>/k/<секрет> и копит песни, ТВ забирает их /kar/poll раз в 2 с (karLan*).
     * Службы нет, она старая или в сети нет адреса — как раньше, через ntfy; через ntfy и по кнопке «Не открывается? Другой
     * способ». ntfy слушаем, только если QR через интернет показывали в этой комнате (room.net) — иначе в сеть ни слова. */
    var KAR_ROOM = 'bs_kar_room', KAR_WHO = 'bs_kar_who', KAR_ROOM_RE = /^lampa-kar-[a-z2-9]{24}$/, KAR_LAN_RE = /^[a-z2-9]{24}$/, KAR_LAN = 'bs_kar_lan';
    var KAR_RELAYS = ['https://ntfy.sh/', 'https://ntfy.envs.net/', 'https://ntfy.adminforge.de/', 'https://ntfy.hostux.net/'];   // как RELAYS в bstg.js
    var KAR_PAGES = ['https://sunic.stream/kar/#', 'https://sunic007.github.io/lampa-samsung/kar.html#'];
    function karWho() { var w = null; try { w = JSON.parse(lsGet(KAR_WHO) || '{}'); } catch (e) { w = null; } return w && typeof w === 'object' && !isArr(w) ? w : {}; }
    /** Комната: одна на ТВ на 12 часов (вечеринка), потом новая — старый QR больше не добавляет. */
    function karRoomAlive() { var r = null; try { r = JSON.parse(lsGet(KAR_ROOM) || 'null'); } catch (e) { r = null; } return !!r && KAR_ROOM_RE.test(r.t || '') && Date.now() - (+r.at || 0) < 43200000 && Date.now() >= (+r.at || 0); }
    /** Запись комнаты {t: тема ntfy, at, s: секрет Wi-Fi, net: QR через интернет показывали, lan: Wi-Fi открывался} — живая или null. */
    function karRoomRec() { var r = null; try { r = JSON.parse(lsGet(KAR_ROOM) || 'null'); } catch (e) { r = null; } return r && typeof r === 'object' && karRoomAlive() ? r : null; }
    function karRoomSet(k, v) { var r = karRoomRec(); if (r && r[k] !== v) { r[k] = v; lsSet(KAR_ROOM, JSON.stringify(r)); } }
    function karRnd(n) {
        var a = 'abcdefghijkmnpqrstuvwxyz23456789', t = '', b = null, i;
        try { b = new Uint8Array(n); window.crypto.getRandomValues(b); } catch (e) { b = null; }
        for (i = 0; i < n; i++) t += a.charAt((b ? b[i] : Math.floor(Math.random() * 256)) % a.length);
        return t;
    }
    function karRoom(fresh) {
        if (fresh) lsSet(KAR_ROOM, '');
        var r = karRoomRec();
        if (r) {
            // комната прежней версии (без секрета Wi-Fi) — её QR вёл в интернет: слушать ntfy, как раньше
            if (!KAR_LAN_RE.test(r.s || '')) { r.s = karRnd(24); r.net = true; lsSet(KAR_ROOM, JSON.stringify(r)); }
            return r.t;
        }
        r = { t: 'lampa-kar-' + karRnd(24), at: Date.now(), s: karRnd(24) };
        lsSet(KAR_ROOM, JSON.stringify(r));
        return r.t;
    }
    /** Плейлист плеера = песня, что поётся, + очередь (гость добавил или переставили — следующей споётся она). */
    function karSync() {
        var K = kar(), d = K.d && K.d.d, q, l, i, it;
        if (!K.playing || !d) return;
        l = []; it = K.now ? karItem(d, K.now) : null; if (it) l.push(it);
        q = karIds(KAR_Q); for (i = 0; i < q.length; i++) { it = karItem(d, q[i]); if (it && q[i] !== K.now) l.push(it); }
        if (!l.length) return;
        K.playing = l;
        try { if (fn(Lampa.Player, 'playlist')) Lampa.Player.playlist(l); } catch (e) { log('караоке', e && e.message); }
    }
    /** Сообщение гостя (текст тела ntfy): песня в конец очереди. true — встала. Перерисовка — одна на пачку (karGuestDone).
     *  Ревью 2.4.50: id — только строка (массив ["id"] проходил проверки приведением типа); на ТВ свой лимит — 10 песен
     *  в минуту на комнату (лимит страницы обходится curl); текст уведомления экранируем (Noty вставляет HTML). */
    function karGuestMsg(text) {
        var K = kar(), d = K.d && K.d.d, m = null, q, n, now = Date.now(), gs = karGs(), p, i, has;
        gs.why = '';                                           // 'full' / 'rate' — не взяли сейчас, но можно позже (опрос службы повторит)
        try { m = JSON.parse(String(text || '')); } catch (e) { return false; }
        if (!m || m.k !== 'kar1' || typeof m.id !== 'string' || !KAR_ID.test(m.id) || !d) return false;
        q = karIds(KAR_Q);
        if (q.indexOf(m.id) >= 0 || m.id === K.now) return false;
        if (q.length >= 100) { gs.why = 'full'; return false; }
        has = d.by.hasOwnProperty(m.id);
        p = K.gp || (K.gp = []);
        if (!has) {                                            // песни у ТВ нет (повторное ревью new-2): ждёт свежего каталога, без повторов, до 10
            for (i = 0; i < p.length; i++) if (p[i].id === m.id) return false;
            if (p.length >= KAR_PEND) return false;            // ждут уже 10 — забываем молча (r4-2: с why опрос службы встал бы и на чужих песнях)
        }
        gs.rate = (gs.rate || []).filter(function (t) { return now - t < 60000; });
        if (gs.rate.length >= 10) { gs.why = 'rate'; return false; }
        gs.rate.push(now);                                     // и ждущая — в счёт 10 песен в минуту
        n = typeof m.n === 'string' ? m.n.replace(/[\u0000-\u001f\u007f<>&"]/g, '').replace(/^\s+|\s+$/g, '').slice(0, 20) : '';
        if (!has) { p.push({ id: m.id, n: n }); karRefresh(); return false; }
        return karGuestPut(m.id, n);
    }
    /** Песня гостя — в конец очереди, с его именем и сообщением; true — встала. Перерисовка — одна на пачку (karGuestDone). */
    function karGuestPut(id, n) {
        var K = kar(), d = K.d && K.d.d, q = karIds(KAR_Q), x = d && d.by.hasOwnProperty(id) ? d.s[d.by[id]] : null;
        if (!x || q.indexOf(id) >= 0 || id === K.now || q.length >= 100) return false;
        q.push(id); karSave(KAR_Q, q);
        karWhoSet(id, n);
        try { Lampa.Noty.show(karEsc('📱 ' + (n || 'Гость') + ': ' + x.s + ' — в очереди')); } catch (e) {}
        karGs().dirty = true;
        return true;
    }
    /** Свежий каталог пришёл (ok) или нет: ждавшие песни гостей, которые теперь есть, — в очередь; остальные забываем. Не пришёл
     *  в первый раз — ждут ещё одну попытку через минуту (r4-3), во второй — забываем: вечно не ждёт никто. */
    function karGuestPend(ok) {
        var K = kar(), p = K.gp || [], i, n = 0;
        if (!p.length) { K.gpFail = 0; return; }
        if (!ok && !K.gpFail) { K.gpFail = 1; K.rfAt = Date.now(); karRefresh(); return; }
        K.gp = []; K.gpFail = 0;
        for (i = 0; ok && i < p.length; i++) if (karGuestPut(p[i].id, p[i].n)) n++;
        if (n) karGuestDone();
    }
    /** Кто добавил: имя гостя у песни; '' — убрать (хозяин сам поставил или убрал). Храним только для песен в очереди и «сейчас». */
    function karWhoSet(id, n) {
        var K = kar(), w = karWho(), q = karIds(KAR_Q), keep = {}, k;
        if (n) w[id] = n; else delete w[id];
        for (k in w) if (w.hasOwnProperty(k) && typeof w[k] === 'string' && (q.indexOf(k) >= 0 || k === K.now)) keep[k] = w[k];
        lsSet(KAR_WHO, JSON.stringify(keep));
    }
    function karGuestDone() {
        var K = kar(), gs = karGs();
        if (!gs.dirty) return;
        gs.dirty = false;
        if (K.screen) K.screen.paintQueue();
        karSync();
    }
    /** Что уже прочитано из комнаты — в K, по теме: повторное открытие окна не возвращает спетые и убранные песни. */
    function karGs() {
        var K = kar(), t = K.g ? K.g.topic : '', o = null;
        if (K.gs && K.gs.topic === t) return K.gs;
        try { o = JSON.parse(lsGet('bs_kar_since') || 'null'); } catch (e) { o = null; }   // после перезапуска ТВ — с того же места
        K.gs = { topic: t, since: o && o.t === t && o.s && typeof o.s === 'object' ? o.s : {}, seen: {}, rate: [] };
        return K.gs;
    }
    /** Строка ntfy. Каталог ещё не загружен — не отмечаем прочитанной: опрос вернёт её позже. */
    function karGuestEv(srv, line) {
        var K = kar(), g = K.g, gs, ev = null;
        try { ev = JSON.parse(line); } catch (e) { return; }
        if (!g || !ev || ev.event !== 'message' || !ev.id || !(K.d && K.d.d)) return;
        gs = karGs();
        if (gs.since[srv] !== ev.id) { gs.since[srv] = ev.id; if (gs.topic) lsSet('bs_kar_since', JSON.stringify({ t: gs.topic, s: gs.since })); }
        if (gs.seen[srv + ev.id]) return;
        gs.seen[srv + ev.id] = 1;
        karGuestMsg(ev.message);
    }
    function karPoll(i) {
        var K = kar(), g = K.g, x;
        if (!g) return;
        try {
            x = new XMLHttpRequest();
            x.open('GET', KAR_RELAYS[i] + g.topic + '/json?poll=1&since=' + encodeURIComponent(karGs().since[i] || '30m'), true);
            x.timeout = 8000;
            x.onload = function () {
                if (x.status !== 200 || K.g !== g) return;
                String(x.responseText || '').split('\n').forEach(function (l) { if (l) karGuestEv(i, l); });
                karGuestDone();
            };
            x.send();
        } catch (e) {}
    }
    /** Слушать комнату: ntfy.sh — потоком (открылся заново — сразу один опрос: сообщения, пришедшие при обрыве), все 4 сервера —
     *  опросом по очереди раз в 5 с (ntfy.sh — пока поток не открыт). Слушаем, пока открыт «Караоке» или идёт песня, и
     *  комната жива; экран открылся снова или песня началась — включаемся сами (ревью 2.4.50: раньше только из окна QR). */
    function karGuestOn() {
        var K = kar(), g, t = karRoom();
        if (K.g && K.g.topic === t) { K.g.until = Date.now() + 6 * 3600000; return; }
        karGuestOff();
        g = K.g = { topic: t, ri: 0, es: null, until: Date.now() + 6 * 3600000 };
        try {
            if (window.EventSource) {
                g.es = new EventSource(KAR_RELAYS[0] + g.topic + '/sse');
                g.es.onmessage = function (e) { karGuestEv(0, e.data); karGuestDone(); };
                g.es.onopen = function () { karPoll(0); };
            }
        } catch (e) { g.es = null; }
        g.timer = setInterval(function () {
            if ((!K.screen && !K.playing) || Date.now() > g.until || !karRoomAlive()) return karGuestOff();
            var i = g.ri;
            g.ri = (g.ri + 1) % KAR_RELAYS.length;
            if (i === 0 && g.es && g.es.readyState === 1) { i = g.ri; g.ri = (g.ri + 1) % KAR_RELAYS.length; }   // поток открыт — ntfy.sh не опрашиваем
            karPoll(i);
        }, 5000);
    }
    /** Включиться самим, если комната уже есть (хозяин показывал QR в эти 12 часов): ntfy — только если QR через интернет
     *  показывали, Wi-Fi — если он открывался. */
    function karGuestResume() {
        var r = karRoomRec();
        if (!r) return;
        if (r.net || !KAR_LAN_RE.test(r.s || '')) karGuestOn();
        if (r.lan) karLanOn();
    }
    function karGuestOff() {
        var g = kar().g;
        if (!g) return;
        clearInterval(g.timer);
        try { if (g.es) g.es.close(); } catch (e) {}
        kar().g = null;
    }
    /* --- по Wi-Fi: через службу Lampa (BSTelegram.karSvc — ключ доступа к службе остаётся в bstg.js) --- */
    function karApi() { var B = window.BSTelegram; return B && fn(B, 'karSvc') ? B : null; }
    /** Открыть сервер для гостей (или взять открытый) и опрашивать его раз в 2 с, пока открыт «Караоке» или идёт песня.
     *  cb(состояние с port и ip) или cb(null) — службы нет, она старая, адреса в сети нет. */
    function karLanOn(cb) {
        var K = kar(), B = karApi(), r, L;
        cb = cb || function () {};
        karRoom();
        r = karRoomRec();
        if (!B || !r) return cb(null);
        if (K.lan && K.lan.secret === r.s) {
            K.lan.until = Date.now() + 6 * 3600000;
            if (K.lan.port) return cb(K.lan);
            K.lan.wait.push(cb);
            if (!K.lan.busy && K.lan.fails) { K.lan.retryAt = 0; karLanStart(K.lan); }   // ждёт повтора — спросить сейчас
            return;
        }
        karLanOff(!!K.lan);                                    // другой секрет («Новый код»): ждавших прежнего не будим
        L = K.lan = { secret: r.s, port: 0, ip: '', gen: '', busy: false, until: Date.now() + 6 * 3600000, wait: [cb], timer: 0, ever: false, fails: 0, retryAt: 0 };
        L.timer = setInterval(function () {
            if (K.lan !== L) return clearInterval(L.timer);
            if ((!K.screen && !K.playing) || Date.now() > L.until || !karRoomAlive()) return karLanOff();
            if (!L.port) { if (!L.busy && L.fails && Date.now() >= L.retryAt) karLanStart(L); return; }
            karLanPoll(L);
        }, 2000);
        karLanStart(L);
    }
    var KAR_LAN_TRIES = 6;
    function karLanStart(L) {
        var K = kar(), B = karApi();
        if (!B) return karLanOff();
        L.busy = true;
        B.karSvc('POST', '/kar/start', { secret: L.secret }, function (st, j) {
            var ok = st === 200 && !!j && j.ok === true && (j.port | 0) > 0 && /^\d{1,3}(\.\d{1,3}){3}$/.test(typeof j.ip === 'string' ? j.ip : ''), w;
            L.busy = false;
            if (K.lan !== L) {
                // ответ для прежнего секрета пришёл позже нового запроса: служба могла открыть сервер старого кода — закрыть его
                // (/kar/stop закрывает только сервер с этим секретом; новый код опрос откроет снова, увидев open: false)
                if (st === 200 && j && j.ok) B.karSvc('POST', '/kar/stop', { secret: L.secret });
                return;
            }
            if (ok) { L.port = j.port | 0; L.ip = j.ip; L.gen = String(j.gen || ''); L.ever = true; L.fails = 0; karRoomSet('lan', true); }
            else if (st === 200 && j && j.ok) { B.karSvc('POST', '/kar/stop', { secret: L.secret }); L.busy = false; L.port = 0; }   // адреса в сети нет — сервер не нужен
            else if (L.ever && st !== 400 && ++L.fails < KAR_LAN_TRIES) {
                // открывали уже (служба перезапустилась) — сбой временный: повтор через 2, 4, 8… с (не больше 30)
                L.retryAt = Date.now() + Math.min(30000, 2000 * Math.pow(2, L.fails - 1));
                return;
            }
            w = L.wait; L.wait = [];
            if (!ok) karLanOff(false, true);
            else if (K.lanDraw) K.lanDraw();                    // служба перезапустилась — порт мог смениться: QR заново
            for (var i = 0; i < w.length; i++) w[i](ok ? L : null);
        }, 8000);
    }
    /** Что уже забрали со службы: {g: номер открытия сервера, s: номер последней песни}. В памяти (K.lanSince) и в
     *  localStorage — после перезапуска Lampa не повторять; память — главная (localStorage может быть полон). */
    function karLanSince() {
        var K = kar(), o = K.lanSince;
        if (o) return o;
        try { o = JSON.parse(lsGet(KAR_LAN) || 'null'); } catch (e) { o = null; }
        return (K.lanSince = o && typeof o.g === 'string' && typeof o.s === 'number' ? { g: o.g, s: o.s } : { g: '', s: 0 });
    }
    function karLanPoll(L) {
        var K = kar(), B = karApi(), was = karLanSince();
        if (L.busy || !L.port || !B || !(K.d && K.d.d)) return;      // каталог ещё не загружен — песни подождут на службе
        L.busy = true;
        B.karSvc('GET', '/kar/poll?after=' + (was.s | 0) + '&gen=' + encodeURIComponent(was.g), undefined, function (st, j) {
            L.busy = false;
            if (K.lan !== L || st !== 200 || !j || j.ok !== true) return;
            if (!j.open) { L.port = 0; L.fails = 0; return karLanStart(L); }    // служба перезапустилась или закрыла сервер по времени — открыть снова
            var g = String(j.gen || ''), from = g === was.g ? was.s : 0, top = from, items = isArr(j.items) ? j.items.slice() : [], i, x, gs = karGs();
            items.sort(function (a, b) { return (a && +a.s || 0) - (b && +b.s || 0); });
            for (i = 0; i < items.length; i++) {
                x = items[i];
                if (!x || typeof x.s !== 'number' || x.s <= from || !x.m) continue;
                // очередь полна или 10 песен в минуту уже взяли — эту и следующие не отмечаем прочитанными: возьмём позже
                if (!karGuestMsg(JSON.stringify({ k: 'kar1', id: x.m.id, n: x.m.n })) && gs.why) break;
                top = x.s;
            }
            if (g !== was.g || top !== was.s) { K.lanSince = { g: g, s: top }; lsSet(KAR_LAN, JSON.stringify(K.lanSince)); }
            karGuestDone();
        }, 5000);
    }
    /** Перестать опрашивать. superseded — сменили секрет: ждавших не будим и сервер не трогаем (новый /kar/start его сменит).
     *  Иначе («Караоке» закрыт и ничего не играет, комната кончилась) — службе /kar/stop: в сети сервер не висит; секрет
     *  остаётся в комнате — откроем экран снова, karGuestResume откроет тот же адрес. noStop — сервер и так не открылся. */
    function karLanOff(superseded, noStop) {
        var K = kar(), L = K.lan, B = karApi(), w;
        if (!L) return;
        clearInterval(L.timer);
        K.lan = null;
        w = L.wait; L.wait = [];
        if (superseded) return;
        if (B && !noStop && (L.port || L.busy)) B.karSvc('POST', '/kar/stop', { secret: L.secret });
        for (var i = 0; i < w.length; i++) w[i](null);
    }
    /** QR через интернет показан: с этой минуты комната слушает ntfy (и после перезапуска — karGuestResume). */
    function karNetUse() { karRoomSet('net', true); karGuestOn(); }

    /** Окно с QR. Сначала — по Wi-Fi; не вышло или «Другой способ» — через интернет (sunic.stream, потом GitHub Pages). Слушать
     *  начинаем сразу и не прекращаем при закрытии окна — гости добавляют, пока идёт караоке. */
    function karGuestShow() {
        var K = kar(), mode = 'wait', page = 0, lanOk = false, lanUrl = '', gone = false, root = div('bs-kar-guest'), q = div('bs-kar-guest__qr', root), t = div('bs-kar-guest__t', root);
        karRoom();
        var draw = function () {
            var L = K.lan, r = karRoomRec(), url = '', ps, i, e;
            if (L && L.port) lanUrl = 'http://' + L.ip + ':' + L.port + '/k/' + L.secret;
            if (mode === 'lan' && lanUrl) {
                url = lanUrl;      // служба открывает сервер заново (перезапустилась) — пока прежний адрес
                ps = ['Наведите камеру телефона на QR-код.', 'Телефон должен быть в той же Wi-Fi сети, что и телевизор.',
                    'На телефоне найдите песню (можно голосом) и нажмите «＋» — она встанет в эту очередь.'];
            } else if (mode === 'net') {
                url = KAR_PAGES[page] + (r ? r.t : karRoom());
                ps = ['Наведите камеру телефона на QR-код.', 'На телефоне найдите песню (можно голосом) и нажмите «＋» — она встанет в эту очередь.',
                    'Добавлять могут все гости. Код действует 12 часов.'];
            } else ps = ['Готовим QR-код…'];   // ждём службу (может подниматься до 20 с) — «Другой способ» работает и сейчас
            while (t.firstChild) t.removeChild(t.firstChild);
            for (i = 0; i < ps.length; i++) { e = document.createElement('p'); e.textContent = ps[i]; t.appendChild(e); }
            div('bs-kar-guest__u', t, url.replace(/^https?:\/\//, '').replace(/#.*$/, ''));
            while (q.firstChild) q.removeChild(q.firstChild);
            if (url) { try { Lampa.Utils.qrcode(url, q); } catch (x) { log('караоке qr', x && x.message); } }
        };
        var toNet = function (pg) { mode = 'net'; page = pg; karNetUse(); draw(); };
        var lan = function () {
            var r0 = karRoomRec(), sec = r0 ? r0.s : '';
            karLanOn(function (L) {
                var r1 = karRoomRec();
                if (!r1 || r1.s !== sec || (L && L.secret !== sec)) return;   // ответ для прежнего кода («Новый код» нажали, пока ждали)
                lanOk = !!L;
                if (gone) return;                                  // окно уже закрыли — в интернет сами не переходим
                if (L && mode === 'wait') mode = 'lan';
                if (!L && mode !== 'net') return toNet(0);
                draw();
            });
        };
        draw();
        K.lanDraw = function () { if (mode === 'lan' && !gone) draw(); };
        var close = function () { gone = true; K.lanDraw = null; try { Lampa.Modal.close(); } catch (e) {} try { Lampa.Controller.toggle('content'); } catch (e) {} };
        try {
            Lampa.Modal.open({ title: 'Песни с телефона', html: $(root), size: 'medium', onBack: close,
                buttons: [{ name: 'Не открывается? Другой способ', onSelect: function () {
                    // Wi-Fi → интернет (sunic.stream) → интернет (GitHub Pages) → снова Wi-Fi, если он есть
                    if (mode !== 'net') return toNet(0);
                    if (page === 0) return toNet(1);
                    if (lanOk && K.lan && K.lan.port) { mode = 'lan'; return draw(); }
                    toNet(0);
                } },
                    { name: 'Новый код', onSelect: function () {
                        karRoom(true);
                        if (mode === 'net') karNetUse(); else karGuestOff();          // старая тема ntfy больше не нужна
                        lanUrl = '';
                        if (karApi()) { if (mode !== 'net') mode = 'wait'; lan(); }   // и новый секрет Wi-Fi (служба закроет старый)
                        draw();
                        try { Lampa.Noty.show('Новый код: старый больше не добавляет песни'); } catch (e) {}
                    } },
                    { name: 'Готово', onSelect: close }] });
            // своё окно по центру по высоте (аудит дизайна №09: стояло у верхней кромки; ширина прежняя); общий .modal не трогаем, окно
            // удаляется при закрытии вместе с классом
            $(root).closest('.modal').addClass('bs-kar-gm');
        } catch (e) { log('караоке гости', e && e.message); }
        if (karApi()) lan(); else toNet(0);
    }

    /* --- экран --- */
    function KaraokeScreen(object) {
        var self = this, K = kar(), html = div('bs-kar'), dead = false, d = null;
        var btnGuest, qAt = 0, qOff = 0, top, searchEl, noteEl, cats = [], catEls = [], headT, headH, abcBox, rowsBox, rows = [], qBox, qCnt, qList, btnSing, btnClear, hint;
        var cat = (K.cat !== 'find' && K.cat) || (new Date().getMonth() === 11 || new Date().getMonth() === 0 ? 'ny' : 'pop');
        var abcIn = null, list = [], off = 0, at = 0, lastSz = karSz(), area = 'cats', catAt = 0, abcAt = 0, letters = [], artist = '', query = '', btnAt = 0, artBack = null;
        /* Выбор языка (владелец 2026-12-11: «хочу узбекские песни искать или русские»): «Все · Русские · Зарубежные · Узбекские ·
         * Детские» — строкой над буквами в «Исполнителях А–Я» и над найденным в поиске. */
        var flt = K.flt || 'all', fltAt = 0, fltBox = null, fltEls = [], fltT = 0;
        var warmT = 0;
        /* Поиск — как поиск «Стрима» (владелец 2026-12-14: «поиск в караоке … нужно сделать как стрим поиск одинаковым»): ОК на
         * поле — слева вместо разделов та же экранная клавиатура (ssKeyboard, 70-search-screen.js), справа найденные песни
         * сразу по мере набора (KAR_FIND_MS после клавиши); до набора — недавние запросы и «Популярное». Очередь на это время
         * скрыта (место клавиатуре); «Назад» — к разделам. srch — режим поиска, kbBox/KB — клавиатура, kEl — клавиша в фокусе. */
        var srch = false, kbBox = null, KB = null, kEl = null, findT = 0, srchBack = null, KAR_FIND_MS = 250, findMs = 0, idxT = 0;
        this.create = function () { try { build(); } catch (e) { log('караоке:', e && e.message); } return this.render(); };
        this.render = function (js) { return js ? html : $(html); };
        function build() {
            karCss();
            top = div('bs-kar__top', html);
            var logo = div('bs-kar__logo', top), mic = div('bs-kar__mic', logo);
            mic.innerHTML = ICONS.mic || '';
            div('bs-kar__name', logo, 'Караоке');
            searchEl = div('bs-kar__search', top, voiceOk() ? 'Песня или исполнитель · можно голосом 🎤' : 'Песня или исполнитель');
            noteEl = div('bs-kar__note', top, 'Песни с YouTube');
            var main = div('bs-kar__main', html);
            kbBox = div('bs-ss__kb bs-kar__kb', main);
            var cb = div('bs-kar__cats', main), mid = div('bs-kar__mid', main);
            KB = ssKeyboard(kbBox, {
                label: 'Песня или исполнитель',
                type: kType,
                del: function () { if (query) { query = query.slice(0, -1); kChanged(); } },
                clear: function () { if (query) { query = ''; kChanged(); } },
                heard: heard,
                relaid: function () { if (area === 'kb' && !alive(kEl)) { kEl = KB.first(); paint(); } }
            });
            KB.keys();
            KAR_CATS.forEach(function (c) {
                if (c.sep) return div('bs-kar__sep', cb);
                var e = div('bs-kar__cat', cb, c.name);
                e.bsId = c.id;
                cats.push(c); catEls.push(e);
            });
            var head = div('bs-kar__head', mid);
            headT = div('bs-kar__ht', head); headH = div('bs-kar__hh', head);
            fltBox = div('bs-kar__flt hide', mid);
            KAR_FLT.forEach(function (f) { fltEls.push(div('bs-kar__f', fltBox, f.name)); });
            abcBox = div('bs-kar__abc hide', mid);
            rowsBox = div('bs-kar__rows', mid);
            for (var i = 0; i < KAR_N; i++) {
                var r = div('bs-kar__row hide', rowsBox);
                r.bsN = div('bs-kar__n', r);
                r.bsImg = document.createElement('img'); r.bsImg.className = 'bs-kar__img'; r.bsImg.setAttribute('alt', ''); r.appendChild(r.bsImg);
                var t = div('bs-kar__t', r);
                r.bsS = div('bs-kar__s', t); r.bsA = div('bs-kar__a', t);
                r.bsD = div('bs-kar__d', r); r.bsQ = div('bs-kar__qm', r);
                rows.push(r);
            }
            qBox = div('bs-kar__q', main);
            var qh = div('bs-kar__qh', qBox, 'Очередь');
            qCnt = div('bs-kar__qn hide', qh);
            qList = div('bs-kar__ql', qBox);
            var qb = div('bs-kar__qb', qBox);
            btnGuest = div('bs-kar__b bs-kar__b--guest', qBox, '📱 Добавлять с телефона');
            btnSing = div('bs-kar__b bs-kar__b--main', qb, '▶ Петь');
            btnClear = div('bs-kar__b', qb, 'Очистить');
            hint = div('bs-kar__hint', html);
            touchOn();
            for (var j = 0; j < cats.length; j++) if (cats[j].id === cat) catAt = j;
            K.screen = self;
            headT.textContent = 'Загружаем песни…';
            karData(function (x) {
                if (dead) return;
                d = x;
                if (!d) { headT.textContent = 'Песни не загрузились'; headH.textContent = '· проверьте интернет и откройте «Караоке» ещё раз'; return; }
                setCat(cat);
                self.paintQueue();
                // прогрев плеера — песней из очереди, иначе первой песней на экране; когда экран уже показан
                if (!K.warmed) warmT = setTimeout(function () {
                    var q = karIds(KAR_Q), x = q.length ? q[0] : '';
                    if (!x && list.length && typeof list[0] === 'number' && d.s[list[0]]) x = d.s[list[0]].id;
                    if (!dead && !K.playing) karWarm(x);
                }, KAR_WARM_AT);
            });
            self.paintQueue();
        }
        /* Касание и мышь (телефон, ПК; визуальная проверка 2026-12-18: экран был только для пульта — у элементов нет «selector»,
         * касание ничего не делало). Нажатие = фокус на этот элемент + ОК, колесо и смахивание по списку — песни вверх / вниз.
         * Пульт ТВ этих событий не шлёт: его путь не меняется. */
        function touchOn() {
            html.addEventListener('click', function (e) { try { tap(e.target); } catch (x) { log('караоке касание', x && x.message); } }, false);
            html.addEventListener('wheel', function (e) {
                if (dead || srch || !list.length || !e.deltaY) return;
                if (area !== 'rows') { area = 'rows'; rowsAt(at); } else rowsAt(Math.max(0, Math.min(list.length - 1, at + (e.deltaY > 0 ? 1 : -1))));
                paint();
            }, false);
            var y0 = null;
            rowsBox.addEventListener('touchstart', function (e) { y0 = e.touches && e.touches.length === 1 ? e.touches[0].clientY : null; }, false);
            rowsBox.addEventListener('touchend', function (e) {
                var t = e.changedTouches && e.changedTouches[0], dy = t && y0 !== null ? t.clientY - y0 : 0;
                y0 = null;
                if (dead || !list.length || Math.abs(dy) < 30) return;
                var n = vis();                                   // смахнули — страница песен (вверх — дальше по списку)
                off = Math.max(0, Math.min(Math.max(0, list.length - n), dy < 0 ? off + n : off - n));
                at = off; area = 'rows'; paintRows(); paint();
            }, false);
        }
        function tap(t) {
            if (dead) return;
            var i;
            for (; t && t !== html; t = t.parentNode) {
                if (t.bsAct && kbBox.contains(t)) { area = 'kb'; kEl = t; return enter(); }
                if (t === searchEl) { area = 'search'; return enter(); }
                if (t === btnGuest || t === btnSing || t === btnClear) { area = 'btns'; btnAt = t === btnGuest ? 0 : t === btnSing ? 1 : 2; paint(); return enter(); }
                if ((i = catEls.indexOf(t)) >= 0) { area = 'cats'; catAt = i; return enter(); }
                if ((i = rows.indexOf(t)) >= 0) { if (off + i >= list.length) return; area = 'rows'; rowsAt(off + i); paint(); return enter(); }
                if ((i = fltEls.indexOf(t)) >= 0) { area = 'flt'; fltAt = i; return enter(); }
                if (abcIn && t.parentNode === abcIn) { area = 'abc'; abcAt = Array.prototype.indexOf.call(abcIn.children, t); return enter(); }
                if (qs && (i = qs.it.indexOf(t)) >= 0) { area = 'q'; qAt = qOff + i; self.paintQueue(); paint(); return enter(); }
            }
        }
        /* список: номера песен (или исполнители в «Исполнители А–Я») */
        function setCat(id, keepPos) {
            var sw = false;
            cat = K.cat = id; artist = ''; query = id === 'find' ? query : '';
            if (nextD && d) { d = nextD; nextD = null; sw = true; swaps++; }   // свежий каталог ждал, пока пульт уйдёт из списка
            if (!d) return;
            if (id === 'fav' || id === 'rec') list = idsToList(karIds(id === 'fav' ? KAR_FAV : KAR_REC));
            else if (id === 'art') list = flt === 'all' ? d.arts : artsOf(flt);
            else if (id === 'find') list = findList();
            else list = d.c[id] || [];
            if (!keepPos) { off = 0; at = 0; }
            if (at > list.length - 1) at = Math.max(0, list.length - 1);   // сняли последнюю из «Мои песни» — фокус на живой строке
            if (off > at) off = at;
            if (!list.length && area === 'rows') area = srch ? 'kb' : 'cats';
            letters = [];
            if (id === 'art') { for (var i = 0; i < list.length; i++) if (!i || list[i].l !== list[i - 1].l) letters.push({ l: list[i].l, i: i }); }
            paintHead(); paintFlt(); paintAbc(); paintRows(); paint();
            if (sw) { self.paintQueue(); if (K.playing) karSync(); }   // очередь — по свежему: песня гостя, которой не было в прежнем (повторное ревью logic-4)
            if (id === 'find') ySoon();
        }
        /* Свежий каталог пришёл в фоне, а экран открыт со вчерашним (ревью каталога tv-1: раньше он доходил только до памяти, экран
         * оставался со старым до следующего открытия). Пульт не в списке — меняем сразу: раздел тот же, песня в фокусе — та же, если
         * есть; в списке (песни, буквы, песни исполнителя) — под пультом не меняем, свежий встанет при следующей смене списка. */
        var nextD = null, swaps = 0;
        this.swap = function (nd) {
            if (dead || !d || !nd || nd === d || (nd.b === d.b && nd.n === d.n)) return;
            nextD = nd;
            if (area === 'rows' || area === 'abc' || artist) { self.paintQueue(); return; }   // список под пультом не меняем, очередь — уже по свежему
            var b = { at: at, off: off, key: rowKey(list[at]) };
            setCat(cat, true);
            restoreAt(b);
            paintRows(); paint();
        };
        /** Песня очереди по id (повторное ревью new-1): свежий каталог ждёт, пока пульт уйдёт из списка (nextD), а очередь, её меню и
         *  «▶ Петь» — уже по нему (гость добавил песню, которой во вчерашнем нет); нет в свежем — из каталога экрана. */
        function qSong(id) {
            var c = nextD && nextD.by.hasOwnProperty(id) ? nextD : d;
            return id && c && c.by.hasOwnProperty(id) ? c.s[c.by[id]] : null;
        }
        /** Строка списка — ключом, который не меняется со сменой каталога (повторное ревью logic-1): песня — по id, исполнитель — по имени. */
        function rowKey(v) {
            if (typeof v === 'number') return d && d.s[v] ? 's' + d.s[v].id : '';
            if (!v || typeof v !== 'object') return '';
            return v.ys ? 's' + v.ys.id : v.a ? 'a' + v.a : v.rq ? 'q' + v.rq : v.hy ? 'hy' : v.hp ? 'hp' : '';
        }
        /** Вернуться в список на ту же строку (повторное ревью logic-1): каталог мог смениться, пока были в поиске или у исполнителя, —
         *  у строк другие номера, список другой длины (фокус оставался за концом: ОК ничего не делал, «вверх» застревал). Та же песня
         *  или исполнитель — на неё; нет — прежнее место, но не дальше конца. */
        function restoreAt(b) {
            var i, n;
            at = b.at; off = b.off;
            if (b.key && rowKey(list[at]) !== b.key) for (i = 0; i < list.length; i++) if (rowKey(list[i]) === b.key) { at = i; break; }
            if (at > list.length - 1) at = Math.max(0, list.length - 1);
            n = vis();
            if (at < off) off = at; else if (at >= off + n) off = at - n + 1;
            if (off > Math.max(0, list.length - n)) off = Math.max(0, list.length - n);
            if (!list.length && area === 'rows') area = srch ? 'kb' : 'cats';
        }
        function artsOf(g) { var o = [], i; for (i = 0; i < d.arts.length; i++) if (d.arts[i].g[g]) o.push(d.arts[i]); return o; }
        function artN(v) { return flt === 'all' ? v.n.length : v.g[flt] || 0; }
        function fltOn() { return (cat === 'art' && !artist) || cat === 'find'; }
        function paintFlt() {
            var on = fltOn(), i;
            flipCls(fltBox, 'hide', !on);
            if (!on) return;
            for (i = 0; i < KAR_FLT.length; i++) { flipCls(fltEls[i], 'bs-kar__f--on', KAR_FLT[i].id === flt); if (KAR_FLT[i].id === flt && area !== 'flt') fltAt = i; }
        }
        /** Язык выбран (фокус постоял 0,18 с или ОК): список заново, фокус остаётся на строке языков. */
        function fltSet(id) {
            clearTimeout(fltT); fltT = 0;
            if (id === flt) return;
            flt = K.flt = id;
            setCat(cat);
        }
        function fltSoon() { clearTimeout(fltT); var id = KAR_FLT[fltAt].id; fltT = setTimeout(function () { fltT = 0; if (!dead) fltSet(id); }, 180); }
        function idsToList(ids) { var o = []; for (var i = 0; i < ids.length; i++) if (d.by.hasOwnProperty(ids[i])) o.push(d.by[ids[i]]); return o; }
        /** fEx — песен со всеми словами как набраны, fL — номера (karFind); в списке сейчас: fCut — найдено, fRest — «Похожие»,
         *  fY — есть раздел «С YouTube» (шапка — по ним, ревью tv-2: «ничего не нашли» стояло над песнями с YouTube). */
        var fEx = 0, fL = [], fCut = 0, fRest = 0, fY = false;
        function find(q) {
            var r = karFind(d, q, flt);
            fEx = r.ex; fL = r.l;
            return findCompose(fL);
        }
        /** Найденное: песни со всеми словами как набраны, «С YouTube» (заголовок {hy} и песни {ys}; только ТВ Samsung и Android),
         *  потом «Похожие» ({hp}) — по основе слова и с частью слов: «о море моря» — 12 песен о море, а «Море» Антонова, может, только
         *  на YouTube, и он не должен быть за ними внизу; «любэ» — «Люби меня» не «найдено». Номера — с 1 в каждом разделе. */
        function findCompose(l) {
            var y = yBlock(l), cut = Math.min(fEx, l.length), o = l.slice(0, cut), i;
            fCut = cut; fRest = l.length - cut; fY = y.length > 0;
            if (y.length) o = o.concat(y);
            if (l.length > cut) { if (o.length) o.push({ hp: 1 }); for (i = cut; i < l.length; i++) o.push(l[i]); }
            return o;
        }
        /** Шапка поиска — по тому, что в списке: «найдено» (как набрано), «с YouTube» (или «ищем на YouTube…»), «похожих». */
        function findHead() {
            var p = [];
            if (fCut) p.push('найдено: ' + karSongs(fCut));
            if (fY) { if (yst === 'wait') p.push('ищем на YouTube…'); else if (yst === 'err') p.push('YouTube не ответил'); else if (yN) p.push('с YouTube: ' + karSongs(yN)); }
            else if (!fCut && yAhead()) p.push('поищем на YouTube…');   // ждём паузы пульта (повторное ревью logic-3: было «ничего не нашли»)
            if (fRest) p.push((p.length ? 'похожих: ' : 'точно не нашли · похожих: ') + fRest);
            return p.length ? '· ' + p.join(' · ') : '· ничего не нашли';
        }
        /* Песни с YouTube в поиске (владелец 2026-12-30): в каталоге меньше KAR_YT_FEW песен со всеми словами как набраны («о море
         * моря» — 12 песен по основе слова, а нужной нет), в запросе от 3 букв — один запрос «<запрос> караоке» (ytSearch: очередь,
         * ответ помнится 15 мин), когда пульт на клавиатуре постоял KAR_YT_IDLE (ревью tv-1: на ТВ буквы набирают стрелками, буква —
         * 1–2 с; раньше запрос уходил через 0,8 с после буквы — почти на каждую), сразу — если ушли к песням или сказали голосом.
         * Запрос сменился или экран закрыт — ответ не нужен (ytDrop). Только где есть раздел «YouTube» (ytAvail; правило 17).
         * yq — запрос, для которого ищем или нашли; yst: '' · 'wait' · 'ok' · 'none' · 'err'; yl — песни (karYtSongs); yown —
         * владелец запроса; kLast — время последней клавиши пульта на клавиатуре поиска. */
        var ytOn = false, yq = '', yst = '', yl = [], yown = null, ytT = 0, yN = 0, kLast = 0;
        try { ytOn = ytAvail(); } catch (e) { ytOn = false; }
        function yKey() { return query.replace(/\s+/g, ' ').replace(/^\s|\s$/g, '').toLowerCase(); }
        function yWant() { return ytOn && srch && !dead && cat === 'find' && !artist && (yKey().match(KAR_LET) || []).length >= 3 && fEx < KAR_YT_FEW && scrActive(); }
        /** Экран — тот, что сейчас открыт: «Назад» (Activity.backward) уничтожает экран только через 0,2 с, а поверх может открыться другой. */
        function scrActive() {
            var a = null;
            try { a = Lampa.Activity.active(); } catch (e) { return true; }
            if (!a || a.component !== C_KAR) return false;
            return !a.activity || !('component' in a.activity) || a.activity.component === self;
        }
        function yBlock(l) {
            var o = [], has = {}, i;
            yN = 0;
            if (!ytOn || !yst || yq !== yKey()) return o;
            for (i = 0; i < l.length; i++) if (d.s[l[i]]) has[d.s[l[i]].id] = 1;     // уже найдена в каталоге — не повторяем
            o.push({ hy: 1 });
            for (i = 0; i < yl.length; i++) if (!has.hasOwnProperty(yl[i].id)) o.push({ ys: yl[i] });
            yN = o.length - 1;
            return o;
        }
        function yHead() {
            return ['С YouTube', yst === 'wait' ? 'ищем…' : yst === 'err' ? 'YouTube не ответил · ОК — ещё раз' : yst === 'none' ? 'ничего не нашли' : yN ? karSongs(yN) : 'все уже есть выше'];
        }
        /** Поиск по каталогу закончился — нужен ли YouTube; для этого запроса уже ищем или нашли — ничего. Пульт на клавиатуре —
         *  ждём, пока постоит KAR_YT_IDLE; ушли к песням или сказали голосом (kLast = 0) — сразу. */
        function ySoon() {
            clearTimeout(ytT); ytT = 0;
            if ((yst && yq === yKey()) || !yWant()) return;
            ytT = setTimeout(yGo, area === 'kb' ? Math.max(0, kLast + KAR_YT_IDLE - Date.now()) : 0);
        }
        /** YouTube для этого запроса ещё впереди: ждём паузы пульта (или запрос вот-вот уйдёт). */
        function yAhead() { return !(yst && yq === yKey()) && yWant(); }
        /** Клавиша пульта на клавиатуре поиска (стрелка, буква): YouTube ждёт снова. */
        function yPoke() { kLast = Date.now(); if (ytT) { clearTimeout(ytT); ytT = setTimeout(yGo, KAR_YT_IDLE); } }
        /** С клавиатуры ушли к песням — YouTube не ждёт (поиск по каталогу ещё не прошёл — ySoon спросит сразу сам). */
        function yNow() { if (ytT) { clearTimeout(ytT); ytT = 0; yGo(); } }
        function yStop() { clearTimeout(ytT); ytT = 0; if (yown) { try { ytDrop(yown); } catch (e) {} } yown = null; yq = ''; yst = ''; yl = []; }
        function yGo() {
            ytT = 0;
            if (!yWant()) return;
            var key = yKey(), own = yown = { dead: false }, text = query.replace(/\s+/g, ' ').replace(/^\s|\s$/g, '');
            yq = key; yst = 'wait'; yl = [];
            relist();
            ytSearch(/караоке|karaoke/i.test(text) ? text : text + ' караоке', own, function (err, cards) {
                if (dead || own.dead || yown !== own || yq !== key) return;
                yown = null;
                yl = err ? [] : karYtSongs(cards);
                yst = err ? 'err' : yl.length ? 'ok' : 'none';
                relist();
            });
        }
        function sameItem(a, b) { return a === b || (!!a && !!b && typeof a === 'object' && typeof b === 'object' && ((!!a.ys && !!b.ys && a.ys.id === b.ys.id) || (!!a.hy && !!b.hy) || (!!a.hp && !!b.hp))); }
        /** Пришли песни с YouTube (или «ищем…»): список поиска заново, фокус — на той же строке, где был. */
        function relist() {
            if (dead || !srch || cat !== 'find' || artist || query.replace(/\s/g, '').length < 2) return;
            var cur = list[at], i, n = vis();
            list = findCompose(fL);
            for (i = 0; i < list.length; i++) if (sameItem(list[i], cur)) { at = i; break; }
            if (at > list.length - 1) at = Math.max(0, list.length - 1);
            if (at < off) off = at; else if (at >= off + n) off = at - n + 1;
            if (!list.length && area === 'rows') area = 'kb';
            paintHead(); paintRows(); paint();
        }
        /** Номер песни в её разделе: после строки-заголовка — снова с 1 (заголовки — только в поиске; в разделах до 900 песен не ищем). */
        function numAt(L, rq) { if (cat === 'find') for (var i = L - 1; i >= 0; i--) if (list[i] && (list[i].hy || list[i].hp)) return L - i; return L + 1 - rq; }
        /** Набрано меньше 2 букв (как поиск «Стрима») — недавние запросы ({rq}) и «Популярное»; иначе — найденные песни. */
        function findList() {
            if (query.replace(/\s/g, '').length >= 2) return find(query);
            fEx = fCut = fRest = 0; fY = false; fL = [];
            var o = [], r = karQs(), i, p = d.c.pop || [];
            for (i = 0; i < r.length; i++) o.push({ rq: r[i] });
            for (i = 0; i < p.length && o.length < 60; i++) if (flt === 'all' || d.lg[p[i]] === flt) o.push(p[i]);
            return o;
        }
        function karQs() { var v = null; try { v = JSON.parse(lsGet(KAR_QS) || '[]'); } catch (e) { v = null; } return isArr(v) ? v.filter(function (x) { return typeof x === 'string' && x; }).slice(0, 5) : []; }
        /** Запрос «принят» (с найденной песней что-то сделали) — в недавние, новые первыми, без повторов. */
        function karQsAdd() {
            var t = query.replace(/\s+/g, ' ').replace(/^\s|\s$/g, ''), r;
            if (cat !== 'find' || t.replace(/\s/g, '').length < 2) return;
            r = karQs().filter(function (x) { return x.toLowerCase() !== t.toLowerCase(); });
            r.unshift(t);
            lsSet(KAR_QS, JSON.stringify(r.slice(0, 5)));
        }
        function catName(id) { for (var i = 0; i < cats.length; i++) if (cats[i].id === id) return cats[i].name; return ''; }
        function paintHead() {
            if (artist) { headT.textContent = artist; headH.textContent = '· ' + karSongs(list.length) + ' · «Назад» — к исполнителям'; }
            else if (cat === 'find' && query.replace(/\s/g, '').length < 2) { headT.textContent = list.length && list[0] && list[0].rq ? 'Недавние запросы и популярное' : 'Популярное'; headH.textContent = query ? '· наберите ещё букву' : '· наберите песню или исполнителя'; }
            else if (cat === 'find') {
                headT.textContent = '«' + query + '»';
                headH.textContent = findHead();
            }
            else if (cat === 'art') { headT.textContent = 'Исполнители'; headH.textContent = '· ' + list.length + ' · ОК — песни исполнителя'; }
            else {
                headT.textContent = catName(cat);
                headH.textContent = list.length ? '· ' + karSongs(list.length) : cat === 'fav' ? '· удержите ОК на песне → «В Мои песни»' : cat === 'rec' ? '· здесь будут спетые песни' : '· пока пусто';
            }
            hint.textContent = hint.bsText = cat === 'art' && !artist ? 'ОК — песни исполнителя' : 'ОК — в очередь · удержать ОК — петь сразу, в «Мои песни», все песни исполнителя';
            if (srch && area === 'kb') hint.textContent = 'Песни ищутся сразу, пока набираете · «Назад» — к разделам';
        }
        function paintAbc() {
            var on = cat === 'art' && !artist && letters.length > 1;
            flipCls(abcBox, 'hide', !on);
            abcBox.innerHTML = ''; abcIn = null;
            if (!on) return;
            abcIn = div('bs-kar__abcin', abcBox);
            for (var i = 0; i < letters.length; i++) div('bs-kar__l', abcIn, letters[i].l);
            abcShift();
        }
        /** Строка букв — одна; едет (только transform) так, чтобы буква в фокусе была видна. Буква — 2.1em с полем. */
        function abcShift() {
            if (!abcIn) return;
            var fs = parseFloat((window.getComputedStyle ? getComputedStyle(abcIn.firstChild || abcIn).fontSize : '') || '') || 0;
            var w = abcBox.clientWidth, n = fs > 0 && w > 0 ? Math.max(5, Math.floor((w - 0.2 * fs) / (1.826 * fs))) : 15;   // буква 1.55em + .276em
            var x = Math.max(0, Math.min(abcAt - Math.floor(n / 2), letters.length - n)) * 1.826, v = x ? 'translate3d(-' + x + 'em,0,0)' : '';
            if (x) v = 'translate3d(-' + Math.round(x * fs) + 'px,0,0)';   // em буквы ≠ em строки: сдвиг в пикселях
            abcIn.style.webkitTransform = v; abcIn.style.transform = v;
        }
        function vis() { return KAR_ROWS[karSz()] - (cat === 'art' && !artist && letters.length > 1 ? 1 : 0) - (fltOn() ? 1 : 0); }
        /** Вид строки: '' — песня, 'art' — исполнитель или недавний запрос (без картинки), 'h' / 'hy' — заголовок раздела (hy — «С YouTube»). */
        function rowKind(r, k) { flipCls(r, 'bs-kar__row--art', k === 'art'); flipCls(r, 'bs-kar__row--h', k === 'h' || k === 'hy'); flipCls(r, 'bs-kar__row--y', k === 'hy'); }
        /** Строки: у каждой — ключ того, что в ней написано; совпал — строку не трогаем (после сдвига списка на одну песню
         *  меняется одна строка, а не восемь: замер 2.4.48 при CPU ×6 — 20–30 мс пересчёта на шаг). */
        function paintRows() {
            var q = karIds(KAR_Q), i, r, v, x, n = vis(), key, rq = 0;
            while (cat === 'find' && list[rq] && list[rq].rq) rq++;          // песни после недавних запросов — с номера 1
            for (i = 0; i < KAR_N; i++) {
                r = rows[i]; v = i < n ? list[off + i] : undefined;
                if (v === undefined) { flipCls(r, 'hide', true); r.bsKey = ''; continue; }
                flipCls(r, 'hide', false);
                if (cat === 'art' && !artist) {
                    if (!v || !v.n) { flipCls(r, 'hide', true); r.bsKey = ''; continue; }
                    key = 'a' + v.a + '|' + artN(v);
                    if (r.bsKey === key) continue;
                    r.bsKey = key;
                    rowKind(r, 'art');
                    r.bsN.textContent = v.l; r.bsS.textContent = v.a; r.bsA.textContent = karSongs(artN(v)); r.bsD.textContent = ''; r.bsQ.textContent = '›';
                    flipCls(r.bsQ, 'bs-kar__qm--in', false);
                    continue;
                }
                if (v && v.rq) {                                     // недавний запрос (поиск, пока ничего не набрано)
                    key = 'r' + v.rq;
                    if (r.bsKey === key) continue;
                    r.bsKey = key;
                    rowKind(r, 'art');
                    r.bsN.textContent = '↺'; r.bsS.textContent = v.rq; r.bsA.textContent = 'Недавний запрос'; r.bsD.textContent = ''; r.bsQ.textContent = '›';
                    flipCls(r.bsQ, 'bs-kar__qm--in', false);
                    continue;
                }
                if (v && (v.hy || v.hp)) {                           // заголовок раздела поиска: «С YouTube», «Похожие»
                    var ht = v.hy ? yHead() : ['Похожие', 'ещё из каталога'];
                    key = 'h' + ht[0] + '|' + ht[1];
                    if (r.bsKey === key) continue;
                    r.bsKey = key;
                    rowKind(r, v.hy ? 'hy' : 'h');
                    r.bsN.textContent = ''; r.bsS.textContent = ht[0]; r.bsA.textContent = ht[1]; r.bsD.textContent = ''; r.bsQ.textContent = '';
                    flipCls(r.bsQ, 'bs-kar__qm--in', false);
                    continue;
                }
                x = typeof v === 'number' ? d.s[v] : v && v.ys ? v.ys : null;
                if (!x) { flipCls(r, 'hide', true); r.bsKey = ''; continue; }
                var inq = q.indexOf(x.id) >= 0, num = numAt(off + i, rq);
                key = 's' + (typeof v === 'number' ? v : 'y' + x.id) + '|' + num + '|' + inq;
                if (r.bsKey === key) continue;
                r.bsKey = key;
                rowKind(r, '');
                r.bsN.textContent = String(num);
                var src = 'https://i.ytimg.com/vi/' + x.id + '/mqdefault.jpg';
                if (r.bsImg.getAttribute('src') !== src) r.bsImg.setAttribute('src', src);
                r.bsS.textContent = x.s; r.bsA.textContent = x.a || ' '; r.bsD.textContent = karDur(x.d);
                r.bsQ.textContent = inq ? '✓' : '+';
                flipCls(r.bsQ, 'bs-kar__qm--in', inq);
            }
        }
        /* Очередь: строки-заготовки (подпись, «сейчас поёт», 4 песни, «и ещё», пусто) — меняются только текст и картинка.
         * Раньше панель собиралась заново (innerHTML + новые картинки) на каждый ОК: ~50 мс отрисовки при CPU ×6. */
        var qs = null;
        function qMake() {
            var o = { l1: div('bs-kar__ql-l hide', qList, 'Сейчас поёт'), now: qSlot(true), l2: div('bs-kar__ql-l hide', qList), it: [] };
            for (var i = 0; i < 4; i++) o.it.push(qSlot(false));
            o.more = div('bs-kar__ql-more hide', qList); o.empty = div('bs-kar__ql-e hide', qList, 'ОК на песне — и она здесь. Потом «▶ Петь».');
            return o;
            function qSlot(cur) {
                var it = div('bs-kar__qi hide' + (cur ? ' bs-kar__qi--now' : ''), qList);
                it.bsImg = document.createElement('img'); it.bsImg.className = 'bs-kar__qimg'; it.bsImg.setAttribute('alt', ''); it.appendChild(it.bsImg);
                var t = div('bs-kar__qt', it); it.bsS = div('bs-kar__qs', t); it.bsA = div('bs-kar__qa', t);
                return it;
            }
        }
        function qSet(it, x, by) {
            flipCls(it, 'hide', !x);
            if (!x) return;
            var a = (by ? '📱 ' + by + ' · ' : '') + (x.a || ' ');
            var src = 'https://i.ytimg.com/vi/' + x.id + '/mqdefault.jpg';
            if (it.bsImg.getAttribute('src') !== src) it.bsImg.setAttribute('src', src);
            if (it.bsS.textContent !== x.s) it.bsS.textContent = x.s;
            if (it.bsA.textContent !== a) it.bsA.textContent = a;
        }
        function qTxt(el, on, t) { flipCls(el, 'hide', !on); if (on && el.textContent !== t) el.textContent = t; }
        this.paintQueue = function () {
            if (dead) return;
            var q = karIds(KAR_Q), i, x, now = K.now ? qSong(K.now) : null, sz = karSz(), max = now ? KAR_QNOW[sz] : KAR_QN[sz], who = karWho();
            if (!qs) qs = qMake();
            if (qAt > q.length - 1) qAt = Math.max(0, q.length - 1);
            if (qAt < qOff) qOff = qAt; else if (qAt >= qOff + max) qOff = qAt - max + 1;
            if (qOff > Math.max(0, q.length - max)) qOff = Math.max(0, q.length - max);
            if (qOff < 0) qOff = 0;
            if (area === 'q' && !q.length) { area = 'btns'; btnAt = 1; if (fEl) paint(); }
            qCnt.textContent = String(q.length);
            flipCls(qCnt, 'hide', !q.length);
            flipCls(qs.l1, 'hide', !now); qSet(qs.now, now, now && who[now.id]);
            qTxt(qs.l2, !!d && q.length > 0, qOff ? '↑ ещё ' + qOff : now ? 'Дальше' : 'Споём');
            for (i = 0; i < 4; i++) { x = d && i < max && qOff + i < q.length ? qSong(q[qOff + i]) : null; qSet(qs.it[i], x, x && who[x.id]); }
            qTxt(qs.more, !!d && q.length > qOff + max, 'и ещё ' + karSongs(q.length - qOff - max));
            flipCls(qs.empty, 'hide', !d || q.length > 0 || !!now);
            marks(q);
        };
        /** Только отметки «+ / ✓» у видимых песен (ОК «в очередь» не меняет сам список). */
        function marks() { if (d && rows.length) paintRows(); }   // ключ строки включает «в очереди» — изменится только отметка
        function flipCls(el, c, on) { if (!el) return; var has = (' ' + el.className + ' ').indexOf(' ' + c + ' ') >= 0; if (has === !!on) return; el.className = on ? el.className + ' ' + c : (' ' + el.className + ' ').replace(' ' + c + ' ', ' ').replace(/^\s+|\s+$/g, ''); }
        /* фокус: свой (без Navigator) — одна строка с классом focus */
        var fEl = null;
        function focusEl() {
            if (area === 'search') return searchEl;
            if (area === 'kb') return alive(kEl) || (kEl = KB.first());
            if (area === 'cats') return catEls[catAt];
            if (area === 'abc') return abcIn ? abcIn.children[abcAt] : null;
            if (area === 'flt') return fltEls[fltAt];
            if (area === 'btns') return btnAt === 0 ? btnGuest : btnAt === 1 ? btnSing : btnClear;
            if (area === 'q') return qs && qs.it[qAt - qOff] || null;
            return rows[at - off];
        }
        function paint() {
            var el = focusEl();
            if (fEl && fEl !== el) flipCls(fEl, 'focus', false);
            fEl = el;
            if (el) flipCls(el, 'focus', true);
            for (var i = 0; i < catEls.length; i++) flipCls(catEls[i], 'bs-kar__cat--on', cats[i].id === cat);
            var lv = area === 'rows' ? list[at] : null;
            var h = srch && area === 'kb' ? 'Песни ищутся сразу, пока набираете · «Назад» — к разделам' : area === 'q' ? 'ОК на песне очереди — петь следующей, выше, ниже, убрать' : area === 'btns' && btnAt === 0 ? 'Гости добавляют песни со своих телефонов по QR-коду' :
                lv && lv.hy ? (yst === 'err' ? 'ОК — искать на YouTube ещё раз' : 'Ниже — песни с YouTube: ОК на песне — в очередь, как из каталога') : lv && lv.hp ? 'Ниже — ещё песни из каталога, похожие на запрос' : hint.bsText;
            if (h && hint.textContent !== h) hint.textContent = h;
        }
        function rowsAt(n) {                                   // фокус на песню n: список едет так, чтобы она была видна
            if (n < 0 || n >= list.length) return;
            at = n;
            var o = off, k = vis();
            if (at < off) off = at; else if (at >= off + k) off = at - k + 1;
            if (off === o + 1) { rowsBox.insertBefore(rows[0], rows[k - 1].nextSibling); rows.splice(k - 1, 0, rows.shift()); }   // верхняя строка уходит вниз
            else if (off === o - 1) { rowsBox.insertBefore(rows[k - 1], rows[0]); rows.unshift(rows.splice(k - 1, 1)[0]); }       // нижняя — наверх
            paintRows();
        }
        function move(dir) {
            if (srch) { if (area === 'kb') yPoke(); return kMove(dir); }
            if (area === 'search') {
                if (dir === 'right') { toQueue(); return paint(); }
                if (dir === 'down') area = fltOn() ? 'flt' : list.length && cat !== 'art' ? 'rows' : 'cats';
            } else if (area === 'cats') {
                if (dir === 'up') { if (catAt) { catAt--; catSoon(); } else { catNow(); area = 'search'; } }
                else if (dir === 'down') { if (catAt < cats.length - 1) { catAt++; catSoon(); } }
                else if (dir === 'right') { catNow(); if (list.length) area = letters.length > 1 && cat === 'art' ? 'abc' : 'rows'; else toQueue(); }
                if (area === 'rows') rowsAt(at);
                if (area === 'abc') { abcAt = 0; abcShift(); }
            } else if (area === 'flt') {
                if (dir === 'left') { if (fltAt) { fltAt--; fltSoon(); } else { fltSet(KAR_FLT[fltAt].id); area = 'cats'; } }
                else if (dir === 'right') { if (fltAt < KAR_FLT.length - 1) { fltAt++; fltSoon(); } }
                else if (dir === 'up') { fltSet(KAR_FLT[fltAt].id); area = 'search'; }
                else if (dir === 'down') {
                    fltSet(KAR_FLT[fltAt].id);
                    if (cat === 'art' && letters.length > 1) { area = 'abc'; abcAt = 0; abcShift(); }
                    else if (list.length) { area = 'rows'; rowsAt(at); }
                }
            } else if (area === 'abc') {
                if (dir === 'left') { if (abcAt) abcAt--; else area = 'cats'; }
                else if (dir === 'right') { if (abcAt < letters.length - 1) abcAt++; }
                else if (dir === 'down') { area = 'rows'; rowsAt(at); }
                else if (dir === 'up') area = fltOn() ? 'flt' : 'search';
                abcShift();
            } else if (area === 'rows') {
                if (dir === 'up') { if (at > 0) rowsAt(at - 1); else area = cat === 'art' && !artist && letters.length > 1 ? 'abc' : fltOn() ? 'flt' : 'search'; }
                else if (dir === 'down') { if (at < list.length - 1) rowsAt(at + 1); }
                else if (dir === 'left') area = 'cats';
                else if (dir === 'right') toQueue();
            } else if (area === 'q') {
                var qn = karIds(KAR_Q).length;
                if (dir === 'up') { if (qAt > 0) qAt--; else area = 'search'; }
                else if (dir === 'down') { if (qAt < qn - 1) qAt++; else { area = 'btns'; btnAt = 0; } }
                else if (dir === 'left') area = list.length ? 'rows' : 'cats';
                if (area === 'q') self.paintQueue();
                if (area === 'rows') rowsAt(at);
            } else if (area === 'btns') {
                if (dir === 'left') { if (btnAt === 2) btnAt = 1; else area = list.length ? 'rows' : 'cats'; }
                else if (dir === 'up') { if (btnAt) btnAt = 0; else if (karIds(KAR_Q).length) { area = 'q'; qAt = karIds(KAR_Q).length - 1; self.paintQueue(); } else area = 'search'; }
                else if (dir === 'down' && !btnAt) btnAt = 1;
                else if (dir === 'right' && btnAt === 1) btnAt = 2;
                if (area === 'rows') rowsAt(at);
            }
            paint();
        }
        /** Пульт в поиске: клавиатура — общим пультом ssKeyboard (с правого края — к песням), чипы языков над песнями, песни;
         *  влево с чипов и песен — на клавиатуру (на ту же клавишу), вправо с песен некуда. */
        function kMove(dir) {
            var k;
            if (area === 'kb') {
                k = KB.nav(alive(kEl) || KB.first(), dir);
                if (k === 'res') kRes();
                else if (k && k !== 'menu') kEl = k;
            } else if (area === 'flt') {
                if (dir === 'left') { if (fltAt) { fltAt--; fltSoon(); } else { fltSet(KAR_FLT[fltAt].id); area = 'kb'; } }
                else if (dir === 'right') { if (fltAt < KAR_FLT.length - 1) { fltAt++; fltSoon(); } }
                else if (dir === 'down') { fltSet(KAR_FLT[fltAt].id); if (list.length) { area = 'rows'; rowsAt(at); } }
            } else if (area === 'rows') {
                if (dir === 'up') { if (at > 0) rowsAt(at - 1); else area = 'flt'; }
                else if (dir === 'down') { if (at < list.length - 1) rowsAt(at + 1); }
                else if (dir === 'left') area = 'kb';
            } else area = 'kb';
            paint();
        }
        function kRes() { if (list.length) { area = 'rows'; rowsAt(at); } else area = 'flt'; yNow(); }
        function kType(c) {
            if (query.length >= Q_MAX) { try { Lampa.Noty.show('В запросе не больше ' + Q_MAX + ' букв'); } catch (e) {} return; }
            query += c;
            kChanged();
        }
        /** Сказали голосом (клавиатура поиска): запрос — сказанное, YouTube — без паузы пульта. */
        function heard(t) { if (!srch || dead) return; query = String(t || '').slice(0, Q_MAX); kLast = 0; kChanged(); }
        /** Запрос сменился: поле — сразу, песни — через KAR_FIND_MS после последней клавиши (набирают подряд — не ищем на каждую). */
        function kChanged() {
            KB.show(query);
            clearTimeout(findT);
            clearTimeout(ytT); ytT = 0;                             // песни с YouTube — только после паузы набора, не на каждую букву
            if (yq && yq !== yKey()) yStop();                       // запрос другой — прежний ответ YouTube не нужен
            findT = setTimeout(function () { findT = 0; if (!dead && srch && d) { var t0 = Date.now(); setCat('find'); paint(); findMs = Date.now() - t0; } }, KAR_FIND_MS);
        }
        /** Войти в поиск: клавиатура вместо разделов, очередь скрыта; запрос — пустой, недавние и «Популярное». */
        function kOpen() {
            if (!d) { try { Lampa.Noty.show('Песни ещё загружаются, подождите'); } catch (e) {} return; }
            srchBack = { cat: cat, at: at, off: off, key: rowKey(list[at]) };
            srch = true; query = ''; at = 0; off = 0;
            if (KAR_LANGS.indexOf(cat) >= 0) flt = K.flt = cat;   // искали из «Узбекских» — ищем узбекские (можно сменить)
            flipCls(html, 'bs-kar--find', true);
            KB.show('');
            area = 'kb'; kEl = KB.first();
            setCat('find');
            paint();
            // тексты поиска каталога — сейчас, пока человек тянется к буквам, а не на первой паузе набора (один раз на каталог)
            if (!d.f) { clearTimeout(idxT); idxT = setTimeout(function () { idxT = 0; if (!dead && d) karIdx(d); }, 60); }
        }
        function kClose() {
            var b = srchBack;
            clearTimeout(findT); findT = 0;
            yStop();                                                // ушли из поиска — YouTube не ждём
            srch = false; srchBack = null;
            flipCls(html, 'bs-kar--find', false);
            searchEl.textContent = voiceOk() ? 'Песня или исполнитель · можно голосом 🎤' : 'Песня или исполнитель';   // поиск снова — с пустого, как в «Стриме»
            query = '';
            if (b) { setCat(b.cat); restoreAt(b); }
            area = 'search';
            if (list.length) rowsAt(at);
            paint();
        }
        function alive(el) { return el && document.body.contains(el) ? el : null; }
        /* Листаем разделы — сразу двигается только фокус, а список меняется, когда пульт остановился (0,18 с): на слабом ТВ смена
         * списка — это 8 строк текста и картинок, а за удержанной кнопкой они не успевали (тестер 2.4.47: 35–110 мс на шаг).
         * Ушли вправо, ОК, «Назад» — список меняется сразу. */
        var catT = 0;
        function catSoon() { clearTimeout(catT); catT = setTimeout(function () { catT = 0; if (!dead) catNow(); }, 180); }
        function catNow() { clearTimeout(catT); catT = 0; if (cats[catAt] && cats[catAt].id !== cat) setCat(cats[catAt].id); }
        /** Вправо к очереди: есть песни — на первую, нет — на «▶ Петь». */
        function toQueue() { if (karIds(KAR_Q).length) { area = 'q'; qAt = 0; self.paintQueue(); } else { area = 'btns'; btnAt = 1; } }
        /** Песня очереди: ОК или удержание — меню (владелец 2026-12-11: «управление очередью»). */
        function qMenu() {
            var q = karIds(KAR_Q), id = q[qAt], x = qSong(id);
            if (!x) return;
            var items = [];
            if (qAt > 0) items.push({ title: '⤒ Петь следующей', v: 'first' }, { title: '↑ Выше', v: 'up' });
            if (qAt < q.length - 1) items.push({ title: '↓ Ниже', v: 'down' });
            items.push({ title: '▶ Петь сейчас', v: 'now' }, { title: '✕ Убрать из очереди', v: 'del' });
            Lampa.Select.show({
                title: x.s + (x.a ? ' — ' + x.a : ''),
                items: items,
                onBack: function () { Lampa.Controller.toggle('content'); },
                onSelect: function (it) {
                    Lampa.Controller.toggle('content');
                    var l = karIds(KAR_Q), i = l.indexOf(id);
                    if (i < 0) return;
                    if (it.v === 'now') return sing(id);
                    l.splice(i, 1);
                    if (it.v === 'first') { l.unshift(id); qAt = 0; }
                    else if (it.v === 'up') { l.splice(Math.max(0, i - 1), 0, id); qAt = Math.max(0, i - 1); }
                    else if (it.v === 'down') { l.splice(i + 1, 0, id); qAt = i + 1; }
                    else { if (qAt > l.length - 1) qAt = Math.max(0, l.length - 1); karWhoSet(id, ''); }
                    karSave(KAR_Q, l);
                    if (!l.length) { area = 'btns'; btnAt = 1; }
                    self.paintQueue(); karSync(); paint();
                }
            });
        }
        /** Песня в фокусе; с YouTube — сначала в каталог экрана (karYtAdd), дальше — как песня каталога. */
        function curSong() { var v = list[at]; if (!d || v === undefined || v === null) return null; if (typeof v === 'number') return d.s[v] || null; return v.ys ? karYtAdd(d, v.ys) : null; }
        function toggleQueue(x) {
            var q = karIds(KAR_Q), i = q.indexOf(x.id);
            if (i >= 0) q.splice(i, 1); else q.push(x.id);
            karSave(KAR_Q, q); karWhoSet(x.id, '');
            if (srch) karQsAdd();
            self.paintQueue(); karSync();
            try { Lampa.Noty.show(i >= 0 ? 'Убрали из очереди' : 'В очереди: ' + q.length + (srch ? ' · «Назад» — к очереди' : ' · «▶ Петь» справа')); } catch (e) {}
        }
        function sing(first) {
            var q = karIds(KAR_Q);
            if (!d) { try { Lampa.Noty.show('Песни ещё загружаются, подождите'); } catch (e) {} return; }   // тестер 2.4.47: была ошибка JS
            if (first && srch) karQsAdd();
            if (first) { if (q.indexOf(first) >= 0) q.splice(q.indexOf(first), 1); q.unshift(first); karSave(KAR_Q, q); }
            if (!q.length) { try { Lampa.Noty.show('Очередь пуста: ОК на песне добавляет её'); } catch (e) {} return; }
            karPlay(nextD || d, q, nextD ? d : null);                // очередь — по свежему каталогу, если он ждёт ухода пульта из списка
        }
        function enter() {
            if (area === 'search') return kOpen();
            if (area === 'kb') { yPoke(); var kk = alive(kEl) || KB.first(); if (kk && kk.bsAct) kk.bsAct(kk); return paint(); }
            if (srch && area === 'rows' && list[at] && list[at].rq) { query = String(list[at].rq).slice(0, Q_MAX); KB.show(query); clearTimeout(findT); if (yq && yq !== yKey()) yStop(); setCat('find'); rowsAt(0); return paint(); }
            // строка-заголовок раздела: «С YouTube» после ошибки — искать ещё раз; иначе ничего (песни — строками ниже)
            if (srch && area === 'rows' && list[at] && (list[at].hy || list[at].hp)) { if (list[at].hy && yst === 'err') { yStop(); yGo(); } return paint(); }
            if (area === 'flt') { fltSet(KAR_FLT[fltAt].id); return paint(); }
            if (area === 'cats') { catNow(); area = list.length ? (cat === 'art' && letters.length > 1 ? 'abc' : 'rows') : area; if (area === 'rows') rowsAt(at); return paint(); }
            if (area === 'abc') { var L = letters[abcAt]; if (L) { area = 'rows'; off = Math.min(L.i, Math.max(0, list.length - vis())); rowsAt(L.i); } return paint(); }
            if (area === 'q') return qMenu();
            if (area === 'btns') {
                if (btnAt === 0) return karGuestShow();
                if (btnAt === 1) return sing();
                karSave(KAR_Q, []); self.paintQueue(); karSync();
                try { Lampa.Noty.show('Очередь очищена'); } catch (e) {}
                return;
            }
            if (cat === 'art' && !artist) { var A = list[at]; if (A) openArtist(A.a); return; }
            var x = curSong();
            if (x) toggleQueue(x);
        }
        function artOf(a) { for (var i = 0; d && i < d.arts.length; i++) if (d.arts[i].a === a) return d.arts[i]; return null; }
        function openArtist(a) {
            var n = artOf(a);
            if (!n) return;
            artBack = { cat: cat, at: at, off: off, area: area, srch: srch, key: rowKey(list[at]) };
            if (srch) { srch = false; flipCls(html, 'bs-kar--find', false); }   // песни исполнителя — обычным экраном; «Назад» — снова в поиск
            artist = a; list = n.n.slice(0); off = 0; at = 0; area = 'rows';
            if (flt !== 'all' && n.g[flt]) list = list.filter(function (i) { return d.lg[i] === flt; });   // «Узбекские» — его узбекские песни
            paintHead(); paintFlt(); paintAbc(); paintRows(); paint();
        }
        function long() {
            if (area === 'q') return qMenu();
            var x = area === 'rows' ? curSong() : null;
            if (area === 'kb') return enter();                      // удержали ОК на клавише — та же буква
            if (!x || (cat === 'art' && !artist)) return enter();
            var q = karIds(KAR_Q), fav = karIds(KAR_FAV), items = [{ title: '▶ Петь сейчас', v: 'now' }, { title: q.indexOf(x.id) >= 0 ? 'Убрать из очереди' : '＋ В очередь', v: 'q' },
                { title: fav.indexOf(x.id) >= 0 ? 'Убрать из «Мои песни»' : '★ В «Мои песни»', v: 'fav' }];
            if (x.a && !artist && artOf(x.a)) items.push({ title: '♫ Все песни: ' + karEsc(x.a), v: 'art' });
            Lampa.Select.show({
                title: x.s + (x.a ? ' — ' + x.a : ''),                // заголовок ядро ставит как текст (.text), пункты — как HTML
                items: items,
                onBack: function () { Lampa.Controller.toggle('content'); },
                onSelect: function (it) {
                    Lampa.Controller.toggle('content');
                    if (it.v === 'now') sing(x.id);
                    else if (it.v === 'q') toggleQueue(x);
                    else if (it.v === 'art') openArtist(x.a);
                    else {
                        var f = karIds(KAR_FAV), i = f.indexOf(x.id);
                        if (i >= 0) f.splice(i, 1); else f.unshift(x.id);
                        karSave(KAR_FAV, f);
                        try { Lampa.Noty.show(i >= 0 ? 'Убрали из «Мои песни»' : 'Добавили в «Мои песни»'); } catch (e) {}
                        if (cat === 'fav') setCat('fav', true);
                    }
                }
            });
        }
        function back() {
            if (artist) {
                var b = artBack; artist = '';
                if (b && b.cat === 'art') { list = flt === 'all' ? d.arts : artsOf(flt); paintFlt(); area = b.area; restoreAt(b); paintHead(); paintAbc(); paintRows(); paint(); }
                else if (b && b.srch) { srch = true; flipCls(html, 'bs-kar--find', true); setCat('find'); area = b.area; restoreAt(b); rowsAt(at); paint(); }
                else if (b) { setCat(b.cat); area = b.area; restoreAt(b); rowsAt(at); paint(); }   // назад в тот же раздел, на ту же песню
                else setCat(cat);
                return;
            }
            if (srch) return kClose();
            if (area !== 'cats') { area = 'cats'; return paint(); }
            clearTimeout(catT); catT = 0;
            Lampa.Activity.backward();
        }
        this.start = function () {
            if (dead) return;
            var C = Lampa.Controller;
            C.add('content', {
                link: self,
                toggle: function () {
                    // размер интерфейса сменили на ходу: число рядов и мест в очереди другое
                    var sz = karSz();
                    if (sz !== lastSz) { lastSz = sz; if (at >= off + vis()) off = Math.max(0, at - vis() + 1); paintRows(); self.paintQueue(); }
                    paint();
                },
                up: function () { move('up'); }, down: function () { move('down'); },
                left: function () { move('left'); }, right: function () { move('right'); },
                enter: enter, long: long, back: back
            });
            C.toggle('content');
            karUnder(true);
            karGuestResume();
        };
        this.pause = function () { karUnder(false); };
        this.stop = function () {};
        this.destroy = function () { dead = true; clearTimeout(findT); clearTimeout(idxT); yStop(); if (KB) KB.stop(); clearTimeout(catT); clearTimeout(fltT); clearTimeout(warmT); karWarmOff(); karUnder(false); if (K.screen === self) K.screen = null; if (html.parentNode) html.parentNode.removeChild(html); };
        // для проверок (tests/run.cjs, браузер)
        this.bs = { move: move, enter: enter, long: long, back: back, next: karNextShow, heard: heard, state: function () { return { area: area, cat: cat, at: at, off: off, n: list.length, artist: artist, srch: srch, query: query, findMs: findMs, btn: btnAt, yt: yst, ytOn: ytOn, key: rowKey(list[at]), sw: swaps }; } };
    }
    /** Пока открыт «Караоке», экраны Lampa под ним (главная «Стрима» — сотни элементов) не рисуются: экран непрозрачный, а
     *  браузер ТВ всё равно перерисовывал и пересчитывал их на каждое нажатие (замер 2.4.48 при CPU ×6: до 110 мс). */
    function karUnder(on) { try { document.body.classList[on ? 'add' : 'remove']('bs-kar-on'); } catch (e) {} }
    function karCss() {
        if (document.getElementById('bs-kar-css')) return;
        var NIGHT = '#0B1326', DUSK = '#17213D', EVE = '#26345A', SCR = '#F3F5FA', FOG = '#A9B3CB', DIM = '#7E89A6', RED = '#FF5A5F';
        var flex = 'display:-webkit-box;display:-webkit-flex;display:flex', mid = '-webkit-box-align:center;-webkit-align-items:center;align-items:center';
        var grow = '-webkit-box-flex:1;-webkit-flex:1;flex:1;min-width:0', ell = 'white-space:nowrap;overflow:hidden;text-overflow:ellipsis';
        // кольцо фокуса — внутри, как вид D «Стрима» (focusFill: светлая заливка, кромка 4 px #74829D, контраст 3,5:1): внешнее
        // (.2em #fff) обрезали предки с overflow/contain:strict — категория у левого края, буквы, поиск, строки при поиске
        // (аудит дизайна №05), и при 1280 оно было 3–3,8 px (правило 25: ≥4)
        var RING = 'box-shadow:inset 0 0 0 4px #74829D';
        var c = '.bs-kar{position:relative;height:100%;box-sizing:border-box;padding:1.3em 5vw 0 3.6em;color:' + SCR + ';background:' + NIGHT + ';overflow:hidden;font-size:1.09em}' +
            // размер интерфейса «Обычный»/«Больше» — текст крупнее (аудит дизайна №10; раньше сжимали до пикселей «Меньше»): по высоте
            // меньше строк (KAR_ROWS/KAR_QN) и ниже колонки, по ширине — уже очередь и плотнее чипы, чтобы «Все · … · Детские» влезли
            // (слева у экрана и так ~1,7em отступа Lampa: при «Обычный»/«Больше» край остаётся в безопасной зоне 5%)
            'body.size--normal .bs-kar__main{height:30.1em}body.size--bigger .bs-kar__main{height:28em}' +
            'body.size--normal .bs-kar{padding-left:2.6em}body.size--bigger .bs-kar{padding-left:2.4em}' +
            'body.size--normal .bs-kar__cats,body.size--normal .bs-kar__mid,body.size--bigger .bs-kar__cats,body.size--bigger .bs-kar__mid{margin-right:1em}' +
            'body.size--normal .bs-kar__q{width:19.6em}body.size--bigger .bs-kar__q{width:19.1em}' +
            'body.size--normal .bs-kar__b--guest,body.size--bigger .bs-kar__b--guest{padding:0 .4em}' +
            'body.size--bigger .bs-kar__cats{width:12.2em}body.size--bigger .bs-kar__cat{padding:0 .55em}' +
            'body.size--normal .bs-kar__f{padding:0 .42em;margin-right:.22em}body.size--bigger .bs-kar__f{padding:0 .34em;margin-right:.15em}' +
            '.bs-kar__top{' + flex + ';' + mid + ';height:2.9em}' +
            '.bs-kar__logo{' + flex + ';' + mid + ';font-size:1.7em;font-weight:800;margin-right:1.2em}' +
            '.bs-kar__mic{width:1.25em;height:1.25em;border-radius:50%;background:' + RED + ';' + flex + ';' + mid + ';-webkit-box-pack:center;-webkit-justify-content:center;justify-content:center;margin-right:.45em}' +
            '.bs-kar__mic svg{width:.7em;height:.7em;color:#fff}' +
            '.bs-kar__search{' + grow + ';height:2.07em;line-height:2.07em;border-radius:1.04em;background:#1A2340;padding:0 1em;font-size:1.28em;color:' + FOG + ';' + ell + '}' +
            '.bs-kar__search.focus{background:' + SCR + ';color:' + NIGHT + ';' + RING + '}' +
            '.bs-kar__note{margin-left:1.1em;font-size:1.28em;color:' + FOG + ';white-space:nowrap}' +
            '.bs-kar__main{' + flex + ';margin-top:1em;height:32.2em}' +
            '.bs-kar__cats{width:13.2em;margin-right:1.3em}' +
            '.bs-kar__cat{height:2.07em;line-height:2.07em;border-radius:.58em;padding:0 .76em;font-size:1.28em;font-weight:600;color:#C9D1E6;' + ell + ';margin-bottom:.25em}' +
            '.bs-kar__cat--on{background:' + EVE + ';color:#fff;box-shadow:inset .2em 0 0 ' + RED + '}' +
            '.bs-kar__cat.focus{background:' + SCR + ';color:' + NIGHT + ';' + RING + '}' +
            '.bs-kar__sep{height:.08em;background:#1E2848;margin:.35em .7em .5em}' +
            '.bs-kar__mid{' + grow + ';margin-right:1.3em}' +
            '.bs-kar__head{' + ell + ';margin-bottom:.35em;height:2em;line-height:2em}' +
            '.bs-kar__ht{display:inline;font-size:1.45em;font-weight:800;margin-right:.4em}' +
            '.bs-kar__hh{display:inline;font-size:1.28em;color:' + FOG + '}' +
            '.bs-kar__abc{overflow:hidden;height:2.4em;margin-bottom:.35em;white-space:nowrap}.bs-kar__abcin{white-space:nowrap;padding:.2em 0 0 .2em}' +
            '.bs-kar__flt{height:2.4em;margin-bottom:.35em;white-space:nowrap;overflow:hidden;padding:.3em 0 0 .3em;box-sizing:border-box}' +
            '.bs-kar__f{display:inline-block;height:1.44em;line-height:1.44em;border-radius:.72em;padding:0 .58em;margin-right:.32em;background:#141C35;font-size:1.28em;font-weight:700;color:#C9D1E6}' +
            '.bs-kar__f--on{background:' + EVE + ';color:#fff;box-shadow:inset 0 -.14em 0 ' + RED + '}' +
            '.bs-kar__f.focus{background:' + SCR + ';color:' + NIGHT + ';' + RING + '}' +
            '.bs-kar__l{display:inline-block;width:1.39em;height:1.44em;line-height:1.44em;text-align:center;border-radius:.36em;background:#141C35;font-size:1.28em;font-weight:700;color:#C9D1E6;margin-right:.25em}' +
            '.bs-kar__l.focus{background:' + SCR + ';color:' + NIGHT + ';' + RING + '}' +
            // строка 4em и промежуток .65em (аудит №06: было 3.35 и .2 — текст занимал 3.16em из 3.35, строки слипались)
            '.bs-kar__row{' + flex + ';' + mid + ';height:4em;border-radius:.65em;background:#121A31;margin-bottom:.65em;padding:0 .8em 0 .4em}' +
            '.bs-kar__row.focus{background:' + SCR + ';color:' + NIGHT + ';' + RING + '}' +
            '.bs-kar__n{width:1.7em;text-align:right;font-size:1.28em;color:' + DIM + ';margin-right:.6em}' +
            '.bs-kar__img{width:4.1em;height:2.3em;object-fit:cover;border-radius:.35em;margin-right:.75em;background:#1A2340}' +
            '.bs-kar__row--art .bs-kar__img{display:none}' +
            // заголовок раздела в поиске («С YouTube», «Похожие»): без картинки, номера и кружка, фон экрана; «С YouTube» — красным
            '.bs-kar__row--h{background:transparent;padding-left:.9em}.bs-kar__row--h .bs-kar__img,.bs-kar__row--h .bs-kar__n,.bs-kar__row--h .bs-kar__qm{display:none}' +
            '.bs-kar__row--y .bs-kar__s{color:' + RED + '}.bs-kar__row--y.focus .bs-kar__s{color:' + NIGHT + '}' +
            '.bs-kar__t{' + grow + '}' +
            '.bs-kar__s{font-size:1.35em;font-weight:700;' + ell + ';line-height:1.2}' +
            '.bs-kar__a{font-size:1.28em;color:' + FOG + ';' + ell + ';line-height:1.2}' +
            '.bs-kar__d{font-size:1.28em;color:' + FOG + ';margin:0 .8em}' +
            '.bs-kar__qm{width:1.7em;height:1.7em;line-height:1.5em;text-align:center;border-radius:50%;border:.12em solid #3A4870;font-size:1.4em;color:#C9D1E6;box-sizing:border-box}' +
            '.bs-kar__qm--in{background:#1F6B4A;border-color:#1F6B4A;color:#fff}' +
            '.bs-kar__row.focus .bs-kar__n,.bs-kar__row.focus .bs-kar__a,.bs-kar__row.focus .bs-kar__d{color:#3C4766}' +
            '.bs-kar__row.focus .bs-kar__qm{border-color:' + NIGHT + ';color:' + NIGHT + '}.bs-kar__row.focus .bs-kar__qm--in{color:#fff}' +
            '.bs-kar__q{width:20.5em;border-radius:.9em;background:#121A31;padding:.9em;box-sizing:border-box;position:relative;height:100%}' +
            '.bs-kar__qh{font-size:1.45em;font-weight:800;' + flex + ';' + mid + '}' +
            '.bs-kar__qn{font-size:.9em;background:' + RED + ';border-radius:.7em;padding:0 .45em;margin-left:.45em;line-height:1.4}' +
            '.bs-kar__ql-l{font-size:1.28em;color:' + DIM + ';text-transform:uppercase;letter-spacing:.05em;margin:.4em 0 .15em}' +
            // аудит №07: строка очереди 4em, название и исполнитель — с промежутком (было 3.35em, текст 2.94 из 2.95)
            '.bs-kar__qi{' + flex + ';' + mid + ';padding:.3em;border-radius:.5em;height:4em;box-sizing:border-box}' +
            '.bs-kar__qi--now{background:#1A2547;box-shadow:inset .16em 0 0 ' + RED + '}' +
            // фокус в очереди (тестировщик 2.4.59: не было видно ничего)
            '.bs-kar__qi.focus{background:' + SCR + ';color:' + NIGHT + ';' + RING + '}.bs-kar__qi.focus .bs-kar__qa{color:#3C4766}' +
            '.bs-kar__qimg{width:4.5em;height:2.55em;object-fit:cover;border-radius:.35em;margin-right:.6em}' +
            '.bs-kar__qt{' + grow + '}.bs-kar__qs{font-size:1.28em;font-weight:700;' + ell + ';line-height:1.15}.bs-kar__qa{font-size:1.28em;color:' + FOG + ';' + ell + ';line-height:1.15;margin-top:.15em}' +
            '.bs-kar__ql-more,.bs-kar__ql-e{font-size:1.28em;color:' + FOG + ';margin-top:.3em}' +
            '.bs-kar__qb{position:absolute;left:.9em;right:.9em;bottom:.9em;' + flex + ';' + mid + '}' +
            '.bs-kar__b{height:2.07em;line-height:2.07em;border-radius:1.04em;background:' + EVE + ';font-size:1.28em;font-weight:700;padding:0 .8em;text-align:center;' + ell + '}' +
            '.bs-kar__b--guest{position:absolute;left:.7em;right:.7em;bottom:3.52em;background:#1A2547}' +
            '.bs-kar-guest{display:-webkit-box;display:-webkit-flex;display:flex;-webkit-box-align:center;-webkit-align-items:center;align-items:center}' +
            '.bs-kar-guest__qr{width:14em;height:14em;background:#fff;border-radius:.6em;margin-right:1.5em;-webkit-flex-shrink:0;flex-shrink:0}.bs-kar-guest__qr svg{width:100%;height:100%}' +
            '.bs-kar-guest__t p{font-size:1.4em;margin:0 0 .6em;line-height:1.35}.bs-kar-guest__u{font-size:1.4em;color:#A9B3CB;word-break:break-all}' +
            '.modal.bs-kar-gm{' + flex + ';' + mid + ';-webkit-box-pack:center;-webkit-justify-content:center;justify-content:center;padding:5vh 1.5em;box-sizing:border-box}' +
            '.bs-kar-gm .modal__content{margin:0;width:100%;max-height:90vh;box-sizing:border-box}' +
            // «Не открывается? Другой способ»: текст ≥28/19 px, фокус — кольцо без увеличения (увеличенную кнопку срезал край окна, аудит B-5)
            'body .modal.bs-kar-gm .modal__footer .modal__button{font-size:1.39em}' +
            'body .modal.bs-kar-gm .modal__footer .modal__button.focus{-webkit-transform:none;transform:none;' + RING + '}' +
            '.bs-kar__b--main{' + grow + ';background:#b52b35;margin-right:.5em}' +
            '.bs-kar__b.focus{background:' + SCR + ';color:' + NIGHT + ';' + RING + '}' +
            '.bs-kar__hint{margin-top:.7em;font-size:1.28em;color:' + DIM + ';' + ell + '}' +
            '.bs-kar .hide{display:none}' +
            // поиск: клавиатура «Стрима» (классы и вид bs-ss__* — общие, 80-settings-css-export.js) на месте разделов, очередь
            // скрыта; шрифт — экрана «Караоке» (×1.09 к поиску «Стрима»: при размере «Меньше» клавиши 29 px при 1920, правило 25 —
            // ≥28; у «Стрима» 26,7), слова нижнего ряда — как буквы (1.25em давало 18,6 px при 1280)
            '.bs-kar__kb{display:none;font-size:.917em}' +
            '.bs-kar--find .bs-kar__kb{display:block}.bs-kar--find .bs-kar__cats,.bs-kar--find .bs-kar__q{display:none}body .bs-kar--find .bs-kar__mid{margin-right:0}' +
            '.bs-kar--find .bs-kar__search{visibility:hidden}' +
            'body.bs-kar-on .activity:not(.activity--active),body.bs-kar-on .bs-tn{visibility:hidden}' +
            // ТВ, вид «Стрим» (не ПК и не телефон — как у афиши: :not(.bs-tn-web)): шапка ядра и левая колонка — в безопасной зоне 5 %
            // (проверка 2026-12-19: логотип x=32, часы до x=1886 и y=12 при 1920, колонка x=65). Шапка ниже на 5vh, место под неё —
            // 5vh + её высота (кнопки ядра 2.8em) + зазор; свой верхний отступ экрана убран, чтобы подсказка внизу осталась в зоне
            'body.bs-stream.bs-kar-on:not(.bs-tn-web) .head__body{padding:5vh 5vw 0}' +
            'body.bs-stream.bs-kar-on:not(.bs-tn-web) .head__time{margin-top:0}' +
            'body.bs-stream.bs-kar-on:not(.bs-tn-web) .wrap__content{padding-top:calc(5vh + 3.1em)}' +
            'body.bs-stream:not(.bs-tn-web) .bs-kar{padding-top:0;padding-left:5vw}' +
            // строки и блоки — границы пересчёта (размер задан): смена текста пересчитывает строку, а не всю страницу (замер 2.4.48)
            // у .bs-kar__main — без paint: клавиши поиска растут в фокусе (×1.1, focusFill) и у левого края обрезались бы
            '.bs-kar__top,.bs-kar__head,.bs-kar__abc,.bs-kar__flt,.bs-kar__row,.bs-kar__cat,.bs-kar__qi{contain:strict}.bs-kar__main{contain:size layout style}' +
            // плашки поверх видео во время песни: «◀ Назад» слева сверху, «Дальше через …» справа сверху — обе в безопасной зоне 5%,
            // одного вида; название следующей — до 2 строк (аудит №08: было в 3,5% от края и обрезалось многоточием в одну строку)
            '.bs-kar-next{position:fixed;right:5%;top:5%;z-index:9999;max-width:45%;box-sizing:border-box;background:rgba(18,26,49,.94);border-radius:.9em;padding:.55em 1em;color:' + SCR + ';box-shadow:0 .6em 2em rgba(0,0,0,.5)}' +
            '.bs-kar-back{position:fixed;left:5%;top:5%;z-index:9999;background:rgba(18,26,49,.94);border-radius:.9em;padding:.55em 1em;color:' + SCR + ';font-size:1.4em;box-shadow:0 .6em 2em rgba(0,0,0,.5);' + flex + ';' + mid + ';cursor:pointer;pointer-events:auto}' +
            '.bs-kar-back__k{font-weight:800;margin-right:.45em}.bs-kar-back__t{color:' + FOG + '}' +
            '.bs-kar-next__l{font-size:1.4em;color:' + FOG + '}' +
            '.bs-kar-next__t{font-size:1.5em;font-weight:800;line-height:1.25;max-height:2.5em;overflow:hidden;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;word-wrap:break-word}' +
            // узкое окно (телефон, ≤720 px; ТВ — 1280/1920, сюда не попадает; визуальная проверка 2026-12-18: при 390 px три колонки
            // не влезали — строки песен 14 px шириной под «Очередью»): одна колонка с прокруткой — разделы строкой с прокруткой
            // вбок, песни на всю ширину, очередь и кнопки под ними; подсказки пульта не нужны
            '@media screen and (max-width:720px){' +
                'body .bs-kar.bs-kar{padding:.8em 4vw 2em;overflow-y:auto;-webkit-overflow-scrolling:touch}' +
                'body .bs-kar .bs-kar__note{display:none}' +
                '.bs-kar__logo{margin-right:.6em}' +
                'body .bs-kar .bs-kar__main{display:block;height:auto;contain:none;margin-top:.6em}' +
                'body .bs-kar .bs-kar__cats{width:auto;margin:0 0 .6em;white-space:nowrap;overflow-x:auto;overflow-y:hidden;-webkit-overflow-scrolling:touch;padding:.25em .1em}' +
                'body .bs-kar .bs-kar__cat{display:inline-block;vertical-align:top;margin:0 .35em 0 0;contain:none;overflow:visible}' +
                '.bs-kar__sep{display:none}' +
                'body .bs-kar .bs-kar__mid{margin-right:0}' +
                'body .bs-kar .bs-kar__q{width:auto;height:auto;margin-top:.6em;padding-bottom:.9em}' +
                'body .bs-kar .bs-kar__b--guest{position:relative;left:auto;right:auto;bottom:auto;display:block;margin-top:.6em}' +
                '.bs-kar__qb{position:relative;left:auto;right:auto;bottom:auto;margin-top:.6em}' +
                '.bs-kar__hint{display:none}' +
                '.bs-kar__d{margin:0 .5em}' +
            '}';
        var st = document.createElement('style');
        st.id = 'bs-kar-css';
        st.textContent = c;
        (document.head || document.body).appendChild(st);
    }
