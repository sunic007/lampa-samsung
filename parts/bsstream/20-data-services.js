//!part Часть 3 из 9 файла src/bsstream.js (строки 639–1172 при разделении): данные, ряды главной, «Новое и популярное», «Мои сервисы».
//!part Правьте здесь, не в src/bsstream.js; затем соберите: python tools/join.py (сверка: --check).
//!part Общие имена (S, помощники, константы) — в 00-core.js. Строки //!part в склейку не попадают.
    /* ---------- данные ---------- */

    /** Топ 10 за день (TMDB trending/{movie|tv}/day, кеш bsstyle 6 ч); номер — в карточке (bs_rank). */
    function top10(type, cb) {
        S2()._list(type === 'tv' ? 'top_t' : 'top_m', 'trending/' + type + '/day', function (r) {
            var out = [], pre = type === 'tv' ? 't' : 'm';
            for (var k in S.ranks) if (S.ranks.hasOwnProperty(k) && k.charAt(0) === pre) delete S.ranks[k];   // новый топ — старые номера уходят
            for (var i = 0; i < r.length && out.length < 10; i++) {
                var c = r[i];
                if (type === 'tv' && !c.name) c.name = c.title;
                S.ranks[pre + c.id] = { n: out.length + 1, tv: type === 'tv' };
                out.push(c);
            }
            cb(out);
        });
    }
    /** Скоро: фильмы, которые выходят (TMDB movie/upcoming), по дате. */
    function soon(cb) {
        S2()._list('soon', 'movie/upcoming?region=RU', function (r) {
            var t = today(), out = r.filter(function (c) { return String(c.release_date || '') > t; });
            out.sort(function (a, b) { return a.release_date < b.release_date ? -1 : 1; });
            cb(out.length >= 4 ? out : r);
        });
    }
    function hot(cb) { if (fn(S2(), '_trending')) S2()._trending(cb); else cb([]); }

    /** Начатое: карточки bscontinue.js (ОК продолжает с места) + доля просмотра. Включены «Ряды на главной» bscontinue —
     *  сериал с новой серией там в своём ряду «Новые серии», здесь не повторяем (их «Продолжить с места» при «Стриме» нет). */
    function contCards() {
        var B = window.BSContinue, cards = [], recs = [], by = {}, skip = {};
        try { if (lsGet('bs_home_rows') === 'true' && fn(B, '_homeNews')) (B._homeNews() || []).forEach(function (c) { if (c && c.id) skip[c.id] = 1; }); } catch (e) {}
        try { cards = fn(B, '_homeContinue') ? B._homeContinue(skip) || [] : []; } catch (e) { cards = []; }
        try { recs = fn(B, '_load') ? B._load() || [] : []; } catch (e) { recs = []; }
        for (var i = 0; i < recs.length; i++) if (recs[i] && recs[i].card && !by[recs[i].card.id]) by[recs[i].card.id] = recs[i];
        contOverview(cards);
        return cards.map(function (c) {
            var r = by[c.id], p = r && r.dur > 0 ? Math.max(0.03, Math.min(1, r.pos / r.dur)) : 0;
            if (r && r.done) p = 1;
            c.bs_progress = p;
            return c;
        });
    }
    /** Описание для афиши у начатого: память bscontinue хранит карточку без описания — на афише под названием оставалась
     *  пустая полоса (тестер 2.4.22). Берём из истории Lampa (там карточка полная); сети не трогаем. */
    function contOverview(cards) {
        var need = cards.filter(function (c) { return c && c.id && !c.overview; }), hist = [], by = {}, i;
        if (!need.length) return;
        try { hist = Lampa.Favorite.get({ type: 'history' }) || []; } catch (e) { hist = []; }
        for (i = 0; i < hist.length; i++) if (hist[i] && hist[i].id && typeof hist[i].overview === 'string' && hist[i].overview && !by[hist[i].id]) by[hist[i].id] = hist[i];
        need.forEach(function (c) { var h = by[c.id]; if (h && !!(h.name || h.first_air_date) === !!(c.name || c.first_air_date)) c.overview = h.overview.slice(0, 600); });
    }

    /** Логотип названия: TMDB {tv|movie}/{id}/images (ru, en, без языка). cb(url|''); кеш в памяти и маленький в localStorage. */
    var LOGO_KEY = 'bs_stream_logos', LOGO_MAX = 120, LOGO_SAVE_MS = 3000;
    /** Все логотипы из localStorage — разобраны один раз (logoKnown зовётся на каждое движение фокуса). */
    function logoCache() {
        if (S.logoAll) return S.logoAll;
        var o = null;
        try { o = JSON.parse(lsGet(LOGO_KEY) || 'null'); } catch (e) {}
        return (S.logoAll = o && typeof o === 'object' && !isArr(o) ? o : {});
    }
    function logoKnown(c) {
        var k = kid(c);
        if (S.logos.hasOwnProperty(k)) return S.logos[k];
        var all = logoCache();
        if (all[k] && Date.now() - (+all[k].t || 0) < 14 * 86400000) return (S.logos[k] = all[k].p ? img(all[k].p, 'w500') : '');
        return null;
    }
    function logoSave(c, path) {
        var all = logoCache(), keys, k = kid(c);
        all[k] = { p: path || '', t: Date.now() };
        keys = Object.keys(all);
        if (keys.length > LOGO_MAX) {
            keys.sort(function (a, b) { return (+all[a].t || 0) - (+all[b].t || 0); });
            for (var i = 0; i < keys.length - LOGO_MAX; i++) delete all[keys[i]];
        }
        // запись (JSON всех логотипов) — не чаще раза в LOGO_SAVE_MS: логотипы приходят пачкой, пока фокус идёт по ряду
        // (замер «плавно» 2.4.25: localStorage — заметная доля своего на нажатие при процессоре ×6); первая — сразу
        var now = Date.now();
        if (now - (S.logoSaved || 0) >= LOGO_SAVE_MS) { S.logoSaved = now; lsSet(LOGO_KEY, JSON.stringify(all)); }
        else if (!S.logoSaveT) S.logoSaveT = setTimeout(function () { S.logoSaveT = 0; S.logoSaved = Date.now(); if (S.logoAll) lsSet(LOGO_KEY, JSON.stringify(S.logoAll)); }, LOGO_SAVE_MS);
        S.logos[k] = path ? img(path, 'w500') : '';
    }
    function pickLogo(list) {
        var best = null, rank = function (l) { return l.iso_639_1 === 'ru' ? 3 : l.iso_639_1 === 'en' ? 2 : !l.iso_639_1 ? 1 : 0; };
        for (var i = 0; i < (list || []).length; i++) {
            var l = list[i];
            if (!l || !l.file_path || !rank(l)) continue;
            var png = /\.png$/i.test(l.file_path), bpng = best && /\.png$/i.test(best.file_path);
            if (!best || rank(l) > rank(best) || (rank(l) === rank(best) && (png && !bpng || (png === bpng && (+l.width || 0) > (+best.width || 0))))) best = l;
        }
        return best ? best.file_path : '';
    }
    /** Запросы логотипов (TMDB медленный или мёртвый — не заваливаем ни его, ни слабый ТВ): не больше LOGO_PAR сразу,
     *  один запрос на id (ждущие склеиваются), неудача помнится LOGO_FAIL_MS, очередь не длиннее LOGO_QMAX (старое — вон).
     *  low — заранее для соседей: только когда очередь свободна, иначе сразу ''. */
    var LOGO_PAR = 2, LOGO_QMAX = 4, LOGO_FAIL_MS = 5 * 60000;
    function logo(c, cb, low) {
        var have = logoKnown(c);
        if (have !== null) return cb(have);
        var L = window.Lampa;
        if (!c || !c.id || !L.TMDB || !fn(L.TMDB, 'api') || !fn(L.TMDB, 'key') || typeof L.Reguest !== 'function') return cb('');
        var k = kid(c), w = S.logoWait || (S.logoWait = {}), q = S.logoQ || (S.logoQ = []), bad = S.logoFail || (S.logoFail = {});
        if (bad[k] && Date.now() - bad[k] < LOGO_FAIL_MS) return cb('');
        if (w[k]) {
            w[k].push(cb);
            var at = q.indexOf(k);
            if (!low && at > 0) { q.splice(at, 1); q.unshift(k); }       // снова в фокусе — вперёд
            return;
        }
        if (low && ((S.logoRun || 0) >= LOGO_PAR || q.length)) return cb('');
        w[k] = [cb];
        w[k].card = c;
        if (low) q.push(k); else q.unshift(k);
        while (q.length > LOGO_QMAX) logoEnd(q.pop(), null, true);      // фокус давно ушёл — эти не нужны
        logoPump();
    }
    function logoPump() {
        var q = S.logoQ || [];
        while ((S.logoRun || 0) < LOGO_PAR && q.length) logoSend(q.shift());
    }
    /** Ответ для id: p — путь логотипа ('' — нет), null — неудача (помним LOGO_FAIL_MS; drop — выкинут из очереди, не помним). */
    function logoEnd(k, p, drop) {
        var w = S.logoWait && S.logoWait[k];
        if (!w) return;
        delete S.logoWait[k];
        if (p !== null) logoSave(w.card, p);
        else if (!drop) (S.logoFail || (S.logoFail = {}))[k] = Date.now();
        var url = p !== null ? S.logos[k] || '' : '';
        for (var i = 0; i < w.length; i++) { try { w[i](url); } catch (e) { log('логотип', e && e.message); } }
    }
    function logoSend(k) {
        var w = S.logoWait && S.logoWait[k], c = w && w.card, L = window.Lampa;
        if (!c) return;
        S.logoRun = (S.logoRun || 0) + 1;
        var done = false, timer = 0, fin = function (p) {
            if (done) return;
            done = true;
            clearTimeout(timer);
            S.logoRun = Math.max(0, S.logoRun - 1);
            logoEnd(k, p);
            logoPump();
        };
        timer = setTimeout(function () { fin(null); }, NET_MS + 3000);  // запрос не ответил ни так, ни так — место не держим
        try {
            var net = new L.Reguest();
            if (fn(net, 'timeout')) net.timeout(NET_MS);
            net.silent(L.TMDB.api((isTv(c) ? 'tv/' : 'movie/') + c.id + '/images?include_image_language=ru,en,null&api_key=' + L.TMDB.key()),
                function (j) { fin(pickLogo(j && j.logos)); }, function () { fin(null); });
        } catch (e) { fin(null); }
    }

    /* ---------- ряды на главной (Lampa.ContentRows) ---------- */

    function rowCall(load, title, mark) {
        return function (params, screen) {
            if (!S.on || screen !== 'main') return;
            if (mark === 'cont') {
                var cards = contCards();
                if (!cards.length) return;                       // нечего продолжать — ряда нет
                return function (call) { call({ results: cards, title: title, bs_mark: 'cont' }); };
            }
            return function (call) {
                var done = false, fin = function (r) {
                    if (done) return;
                    done = true;
                    call({ results: isArr(r) ? r.slice(0, 20) : [], title: title, bs_mark: mark || '' });   // пустой ряд Lampa не рисует
                };
                setTimeout(function () { fin([]); }, NET_MS + 2000);
                try { load(fin); } catch (e) { log('ряд', e && e.message); fin([]); }
            };
        };
    }
    function addRows() {
        if (S.rows) return true;
        var CR = Lampa.ContentRows, B = S2();
        if (!CR || !fn(CR, 'add')) return false;
        // Lampa вставляет ряды с index 0 по очереди регистрации — регистрируем с конца, первым встанет «Продолжить»
        S.rows = [
            { name: 'bs_stream_new', title: T.fresh, index: 0, screen: ['main'], call: rowCall(B._newRow, T.fresh) },
            { name: 'bs_stream_top_t', title: T.topt, index: 0, screen: ['main'], call: rowCall(function (cb) { top10('tv', cb); }, T.topt, 'top') },
            { name: 'bs_stream_rec', title: T.rec, index: 0, screen: ['main'], call: rowCall(B._recRow, T.rec) },
            { name: 'bs_stream_top_m', title: T.topm, index: 0, screen: ['main'], call: rowCall(function (cb) { top10('movie', cb); }, T.topm, 'top') },
            { name: 'bs_stream_cont', title: T.cont, index: 0, screen: ['main'], call: rowCall(null, T.cont, 'cont') }
        ];
        for (var i = 0; i < S.rows.length; i++) CR.add(S.rows[i]);
        return true;
    }
    /* Главная «Стрима» без рядов ядра, которые повторяют наши (2.4.19, владелец 2026-12-02): источник CUB ставит «Огонь!»,
     * «Топ 100 — Фильмы», «Топ 100 — Сериалы», «В высоком качестве» и «Трейлеры — Новинки», а у «Стрима» уже свои «Топ 10»,
     * «Новинки» и кадры 16:9. Ряд узнаём по адресу запроса ядра (json.url: top/fire/…, top/hundred/…, …uhd=true), трейлеры
     * (адреса у них нет) — по названию из переводов ядра, не по русскому тексту. Только главная «Стрима»: «Новое и
     * популярное», другие экраны и виды главной — как было. Меньше рядов — меньше узлов, картинок и памяти на слабом ТВ. */
    var DUP_URL = /^top\/(fire|hundred)\/|[?&]uhd=true(&|$)/;
    function dupRow(j) {
        if (!j || typeof j !== 'object' || j.bs_mark) return false;
        if (typeof j.url === 'string') return DUP_URL.test(j.url);
        var tr = '', ct = '';
        try { tr = Lampa.Lang.translate('title_trailers') + ' - ' + Lampa.Lang.translate('title_new'); } catch (e) {}
        if (tr && j.title === tr) return true;
        // «Продолжить просмотр» ядра (ряд continue_watch: сериалы из истории Lampa) — второй такой же ряд ниже нашего, одна
        // карточка с обрезанной плашкой «5 - …» (тестер 2.4.22). Свой ряд есть — ряд ядра не нужен; своего нет — оставляем.
        try { ct = Lampa.Lang.translate('title_continue'); } catch (e) {}
        if (ct && ct !== 'title_continue' && j.title === ct) { try { return contCards().length > 0; } catch (e) { return false; } }
        return false;
    }
    function homeMain() {
        var A = Lampa.Api;
        if (!A || !fn(A, 'main') || S.mainOrig) return;
        var orig = S.mainOrig = A.main;
        S.mainWrap = A.main = function (params, ok, err) {
            if (!S.on || !params || params.component !== 'main' || params.source === NP || params.source === SVC_SRC || params.source === MINE || typeof ok !== 'function') return orig.apply(this, arguments);
            var more = null;
            var keep = function (cb, eb) {
                return function (data) {
                    if (!isArr(data)) return cb.apply(this, arguments);
                    var d = data.filter(function (j) { return !dupRow(j); });
                    // ряд «Ваши сервисы» убран (владелец 2026-12-04): сервисы — вкладками над афишей
                    if (data.length && !d.length && more) return more(keep(cb, eb), eb);   // пачка из одних повторов — сразу следующая
                    return cb.call(this, d);
                };
            };
            var r = orig.call(this, params, keep(ok, err), err);
            if (typeof r !== 'function') return r;
            more = r;
            return function (ok2, err2) { return r.call(this, typeof ok2 === 'function' ? keep(ok2, err2) : ok2, err2); };
        };
    }
    function unHomeMain() {
        try { if (S.mainOrig && Lampa.Api.main === S.mainWrap) Lampa.Api.main = S.mainOrig; } catch (e) {}
        S.mainOrig = S.mainWrap = null;
    }
    function removeRows() {
        if (!S.rows) return;
        try { for (var i = 0; i < S.rows.length; i++) Lampa.ContentRows.remove(S.rows[i]); } catch (e) {}
        S.rows = null;
    }

    /* ---------- «Новое и популярное»: главная Lampa со своим источником ---------- */

    /** Источник для Api ядра: main — ряды; clear — ядро зовёт его у всех источников (Api.clear при уходе с экрана). */
    function npSource() {
        return {
            bsStream: true,
            clear: function () {},
            main: function (params, oncomplete, onerror) {
                var parts = [
                    function (call) { soon(function (r) { call({ results: r, title: T.soon, bs_mark: 'soon' }); }); },
                    function (call) { hot(function (r) { call({ results: r, title: T.hot }); }); },
                    function (call) { top10('tv', function (r) { call({ results: r, title: T.topt, bs_mark: 'top' }); }); },
                    function (call) { top10('movie', function (r) { call({ results: r, title: T.topm, bs_mark: 'top' }); }); }
                ];
                if (Lampa.Api && fn(Lampa.Api, 'partNext')) {
                    var load = function (ok, err) { Lampa.Api.partNext(parts, 4, ok, err); };
                    load(oncomplete, onerror);
                    return load;
                }
                var got = [], left = parts.length;
                parts.forEach(function (p, i) { p(function (j) { got[i] = j; if (--left) return; got = got.filter(function (x) { return x && x.results && x.results.length; }); if (got.length) oncomplete(got); else onerror(); }); });
                return function () {};
            }
        };
    }

    /* ---------- «Мои сервисы»: вкладки главной «Стрима» (задача 16, владелец 2026-12-03, набросок 2) ----------
     *  Сверху по центру: «Всё · <мои сервисы> · ＋ Мои сервисы». «Всё» — главная как есть + ряд «Ваши сервисы» (плитки-названия,
     *  без логотипов); вкладка сервиса — та же главная (афиша + ряды) со своим источником Api SVC_SRC: сериалы — TMDB discover
     *  with_networks, фильмы — with_watch_providers + watch_region. Номера проверены живыми запросами TMDB 2026-12-03
     *  (network/{id} — имя, discover — непустой); у Wink, Иви, Start, KION нет провайдера фильмов в TMDB (RU) — только сериалы.
     *  Слабый ТВ: экран меняется, только когда фокус простоял на вкладке SVC_DWELL мс; ряды сервиса — один раз за запуск (память). */
    var SVC_SRC = 'bs_stream_svc', SVC_TAB = 'bs_svc_tab', SVC_MINE = 'bs_svc_mine', SVC_DWELL = 400, CT_TABS = 'bs_stream_tabs', PICK = 'bs_stream_pick';
    var SVC_DEF = ['netflix', 'kinopoisk', 'okko'];
    // tile — фон плитки (белый текст поверх), color — акцент (подчёркивание, значок афиши) на чёрном
    var SERVICES = [
        { id: 'netflix', name: 'Netflix', tile: '#7A0E12', color: '#F0262E', net: '213', prov: 8, region: 'US' },
        { id: 'kinopoisk', name: 'Кинопоиск', tile: '#6E3208', color: '#FF7A1A', net: '3827', prov: 117, region: 'RU' },
        { id: 'okko', name: 'Okko', tile: '#3A1E78', color: '#A27BFF', net: '3871', prov: 115, region: 'RU' },
        { id: 'apple', name: 'Apple TV+', tile: '#3A3A3E', color: '#E5E5EA', net: '2552', prov: 350, region: 'US' },
        { id: 'hbo', name: 'HBO', tile: '#3C1F74', color: '#B08CFF', net: '49|3186', prov: 1899, region: 'US' },
        { id: 'amazon', name: 'Prime Video', tile: '#0B4566', color: '#2BB2F0', net: '1024', prov: 9, region: 'US' },
        { id: 'disney', name: 'Disney+', tile: '#10296A', color: '#5C95FF', net: '2739', prov: 337, region: 'US' },
        { id: 'hulu', name: 'Hulu', tile: '#0B5530', color: '#1CE783', net: '453', prov: 15, region: 'US' },
        { id: 'paramount', name: 'Paramount+', tile: '#0B3A86', color: '#4B93FF', net: '4330', prov: 2303, region: 'US' },
        { id: 'premier', name: 'Premier', tile: '#4E4A08', color: '#F0DC2A', net: '2859', prov: 570, region: 'RU' },
        { id: 'wink', name: 'Wink', tile: '#6A2A0E', color: '#FF8248', net: '5806', prov: 0, region: 'RU' },
        { id: 'ivi', name: 'Иви', tile: '#6A0E2A', color: '#F2416B', net: '3923', prov: 0, region: 'RU' },
        { id: 'start', name: 'Start', tile: '#5A470A', color: '#F5C518', net: '2493', prov: 0, region: 'RU' },
        { id: 'kion', name: 'KION', tile: '#5A0A3A', color: '#FF4F9A', net: '4085', prov: 0, region: 'RU' }
    ];
    var SVC_ROWS = ['top', 'pop', 'new', 'rated'];
    /* «Подборки» в том же окне «Мои сервисы» (владелец 2026-12-03: не плодить пункты меню вроде «Турецких сериалов») —
     * отмечаются и становятся вкладкой главной так же, как сервисы. coll — подборка: свои ряды (rows), запросы (svcCollPath),
     * виды (kinds), подпись афиши (tagName). Запросы проверены живыми запросами TMDB 2026-12-03 (непустые). */
    var COLLS = [
        { id: 'tr', name: 'Турецкие сериалы', tab: 'Турецкие', tile: '#E30A17', color: '#FF4A55', coll: true, kinds: ['tv'], tagName: 'ТУРЕЦКИЙ СЕРИАЛ',
            rows: ['pop', 'new', 'air', 'rated'], titles: { pop: 'Популярные', 'new': 'Новые серии на этой неделе', air: 'Сейчас выходят', rated: 'Высокий рейтинг' } },
        { id: 'dorama', name: 'Дорамы', tile: '#00807E', color: '#2FD3CF', coll: true, kinds: ['tv'], tagName: 'ДОРАМА',
            rows: ['pop', 'new', 'rated'], titles: { pop: 'Популярные дорамы', 'new': 'Новые дорамы', rated: 'Высокий рейтинг' } },
        { id: 'anime', name: 'Аниме', tile: '#C2306F', color: '#FF5FA2', coll: true, kinds: ['tv', 'movie'], tagName: 'АНИМЕ',
            rows: ['pop', 'new', 'rated'], titles: { pop: 'Популярное аниме', 'new': 'Новое аниме', rated: 'Высокий рейтинг' } }
    ];
    var ALL_SVC = SERVICES.concat(COLLS), SVC_MIG = 'bs_svc_mig1';

    /** Фон плашки сервиса в афише: цвет плитки сервиса; светлая плитка (белый текст хуже 4.5 : 1 по WCAG) — темнее
     *  шагами по 12%, пока текст не читается. Считается один раз на сервис. */
    function svcPill(s) {
        if (!s) return '#26345A';
        if (s.pill) return s.pill;
        var m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(s.tile || ''), c = m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : [38, 52, 90], n = 0;
        var lum = function (c) {
            var f = [0, 0, 0], i, v;
            for (i = 0; i < 3; i++) { v = c[i] / 255; f[i] = v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
            return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2];
        };
        var hex = function (v) { v = Math.round(v).toString(16); return v.length < 2 ? '0' + v : v; };
        while (n++ < 12 && (0.913 + 0.05) / (lum(c) + 0.05) < 4.6) c = [c[0] * 0.88, c[1] * 0.88, c[2] * 0.88];   // 0.913 — яркость SCR
        return (s.pill = n > 1 ? ('#' + hex(c[0]) + hex(c[1]) + hex(c[2])).toUpperCase() : s.tile);
    }
    function svcById(id) { for (var i = 0; i < ALL_SVC.length; i++) if (ALL_SVC[i].id === id) return ALL_SVC[i]; return null; }
    function svcRowsOf(s) { return s && s.rows ? s.rows : SVC_ROWS; }
    /** Один раз (bs_svc_mig1): у кого «Турецкие сериалы» были на полосе «Стрима» и кто ими пользовался (менял настройку пункта,
     *  открывал сетку раздела или начинал турецкий сериал) — «Турецкие сериалы» в мои сервисы. Новым — Netflix, Кинопоиск, Okko. */
    function svcMigrate() {
        if (lsGet(SVC_MIG)) return;
        lsSet(SVC_MIG, '1');
        if (lsGet('bs_menu_turk') === 'false') return;
        var used = lsGet('bs_menu_turk') === 'true' || !!lsGet('bs_turk_filter');
        if (!used) { try { used = !!(window.BSTurk && fn(BSTurk, '_contCards') && BSTurk._contCards().length); } catch (e) { used = false; } }
        if (!used) return;
        var mine = svcMine();
        if (mine.indexOf('tr') < 0) { mine.push('tr'); svcSave(mine); }
    }
    /** Мои сервисы (порядок — порядок отметок); пусто или испорчено — по умолчанию Netflix, Кинопоиск, Okko. */
    function svcMine() {
        var out = [], a = null;
        try { a = JSON.parse(lsGet(SVC_MINE) || 'null'); } catch (e) { a = null; }
        if (isArr(a)) for (var i = 0; i < a.length; i++) if (typeof a[i] === 'string' && svcById(a[i]) && out.indexOf(a[i]) < 0) out.push(a[i]);
        return out.length ? out : SVC_DEF.slice();
    }
    /** Сохранить; хотя бы один сервис должен остаться — иначе false и ничего не меняем. */
    function svcSave(list) {
        var out = [];
        for (var i = 0; i < (list || []).length; i++) if (svcById(list[i]) && out.indexOf(list[i]) < 0) out.push(list[i]);
        if (!out.length) return false;
        lsSet(SVC_MINE, JSON.stringify(out));
        return true;
    }
    /** Отметка в окне: снять — убрать; поставить — в конец (порядок отметок). */
    function svcToggle(list, id) {
        var out = (list || []).slice(), i = out.indexOf(id);
        if (i >= 0) out.splice(i, 1); else if (svcById(id)) out.push(id);
        return out;
    }
    /** Запомненная вкладка: 'all' или id сервиса из моих. */
    function svcTab() { var t = lsGet(SVC_TAB); return t && t !== 'all' && svcMine().indexOf(t) >= 0 ? t : 'all'; }
    function svcKinds(s) { return s && s.kinds ? s.kinds : s && s.prov ? ['tv', 'movie'] : ['tv']; }
    function svcKindOf(s, k) { var ks = svcKinds(s); return ks.indexOf(k) >= 0 ? k : ks[0]; }
    /** Запрос подборки. Турецкие — запросы и фильтр bsturk.js (BSTurk._query: язык tr, без ток-шоу, реалити, новостей и
     *  мультфильмов, от 5 оценок); нет bsturk.js — такой же запрос здесь. Дорамы — ko|zh|ja|th без мультфильмов и шоу;
     *  аниме — жанр 16 + язык ja (сериалы и фильмы). */
    function svcCollPath(s, kind, row, d) {
        var tv = kind === 'tv', date = tv ? 'first_air_date' : 'primary_release_date', K = window.BSTurk;
        if (s.id === 'tr') {
            var q = row === 'new' ? { airFrom: d(-7), airTo: d(0) } : row === 'air' ? { status: 'on', airFrom: d(-45) } : row === 'rated' ? { sort: 'top' } : {};
            if (K && fn(K, '_query')) return K._query(q, d(0));
            var p = 'discover/tv?with_original_language=tr&without_genres=16,10763,10764,10767&sort_by=' + (row === 'rated' ? 'vote_average.desc' : 'popularity.desc');
            if (q.airFrom) p += '&air_date.gte=' + q.airFrom + (q.airTo ? '&air_date.lte=' + q.airTo : '');
            if (q.status) p += '&with_status=0';
            return p + '&vote_count.gte=' + (row === 'rated' ? 50 : 5);
        }
        var b = 'discover/' + (tv ? 'tv' : 'movie') + '?include_adult=false&' + (s.id === 'dorama' ?
            'with_original_language=ko%7Czh%7Cja%7Cth&without_genres=16,10763,10764,10767' : 'with_genres=16&with_original_language=ja');
        if (row === 'new') return b + '&sort_by=popularity.desc&' + date + '.gte=' + d(-365) + '&' + date + '.lte=' + d(0);
        if (row === 'rated') return b + '&sort_by=vote_average.desc&vote_count.gte=' + (tv ? 200 : 300);
        return b + '&sort_by=popularity.desc';
    }
    /** Запрос TMDB discover для ряда сервиса (без api_key / language — их добавляет svcRow). */
    function svcPath(s, kind, row) {
        var tv = kind === 'tv', ru = s.region === 'RU', B = S2(), d = function (n) { return B && fn(B, '_day') ? B._day(n) : today(); };
        if (s.coll) return svcCollPath(s, kind, row, function (n) { return B && fn(B, '_day') ? B._day(n) : n ? dayShift(n) : today(); });
        var date = tv ? 'first_air_date' : 'primary_release_date';
        var p = 'discover/' + (tv ? 'tv' : 'movie') + '?include_adult=false&' + (tv ? 'with_networks=' + s.net :
            'with_watch_providers=' + s.prov + '&watch_region=' + s.region + '&with_watch_monetization_types=flatrate');
        if (row === 'top') return p + '&sort_by=popularity.desc';
        if (row === 'pop') return p + '&sort_by=popularity.desc&page=2';
        if (row === 'new') return p + '&sort_by=popularity.desc&' + date + '.gte=' + d(-365) + '&' + date + '.lte=' + d(0);
        return p + '&sort_by=vote_average.desc&vote_count.gte=' + (ru ? (tv ? 5 : 50) : (tv ? 100 : 300));
    }
    function svcTitle(s, kind, row) {
        var tv = kind === 'tv';
        if (s.titles && s.titles[row]) return s.titles[row];
        if (row === 'top') return 'Топ-10 ' + (tv ? 'сериалов ' : 'фильмов ') + s.name + ' сегодня';
        return (row === 'pop' ? 'Популярное на ' : row === 'new' ? 'Новое на ' : 'Высокий рейтинг на ') + s.name;
    }
    function turkKeep(x) {
        var K = window.BSTurk;
        if (K && fn(K, '_keep')) return K._keep(x);
        return !!(x && x.poster_path);
    }
    var SVC_MEM = 30;
    /* Память рядов между запусками (задача 21, владелец 2026-12-04): первая смена вкладки после запуска — без ожидания сети.
     * localStorage bs_svc_rows: { путь запроса: { t: когда, r: карточки } }. Карточки — только нужные поля, описание до
     * SVC_OVER знаков; ряд живёт SVC_TTL (6 ч); старше SVC_SOFT (30 мин) — показываем и тихо обновляем из сети (следующий
     * показ — уже свежий). Не больше SVC_KEEP рядов и SVC_BYTES знаков: лишнее — самое старое — вон. Запись — одна,
     * через секунду после последнего ответа (не в нажатии пульта); хранилище полно или выключено — живём без него. */
    var SVC_STORE = 'bs_svc_rows', SVC_TTL = 6 * 3600000, SVC_SOFT = 30 * 60000, SVC_KEEP = 16, SVC_BYTES = 100000, SVC_OVER = 220;
    var SVC_FIELDS = ['id', 'title', 'name', 'original_title', 'original_name', 'poster_path', 'backdrop_path', 'release_date', 'first_air_date',
        'vote_average', 'genre_ids', 'media_type', 'original_language', 'origin_country', 'source'];
    function svcSlim(c) {
        var o = {}, i, k;
        for (i = 0; i < SVC_FIELDS.length; i++) { k = SVC_FIELDS[i]; if (c[k] !== undefined && c[k] !== null && c[k] !== '') o[k] = c[k]; }
        if (c.overview) o.overview = String(c.overview).slice(0, SVC_OVER);
        return o;
    }
    function svcStoreAll() {
        if (S.svcStore) return S.svcStore;
        var o = null;
        try { o = JSON.parse(lsGet(SVC_STORE) || 'null'); } catch (e) { o = null; }
        return (S.svcStore = o && typeof o === 'object' && !isArr(o) ? o : {});
    }
    /** Ряд из памяти между запусками: { r: карточки, old: пора обновить } или null (нет, просрочен, часы ушли назад). */
    function svcStoreGet(path, now) {
        var e = svcStoreAll()[path], age;
        if (!e || !isArr(e.r) || !e.r.length) return null;
        age = (now || Date.now()) - (+e.t || 0);
        if (age < 0 || age > SVC_TTL) return null;
        return { r: e.r, old: age > SVC_SOFT };
    }
    /** Что останется в хранилище: без просроченных, не больше SVC_KEEP рядов и SVC_BYTES знаков (свежие — первыми). Строка JSON. */
    function svcStorePack(all, now) {
        var keys = Object.keys(all).filter(function (k) { var a = now - (+all[k].t || 0); return a >= 0 && a <= SVC_TTL && isArr(all[k].r); })
            .sort(function (a, b) { return (+all[b].t || 0) - (+all[a].t || 0); }).slice(0, SVC_KEEP), out, s, i;
        for (;;) {
            out = {};
            for (i = 0; i < keys.length; i++) out[keys[i]] = all[keys[i]];
            s = JSON.stringify(out);
            if (s.length <= SVC_BYTES || !keys.length) break;
            keys.pop();
        }
        for (var k in all) if (all.hasOwnProperty(k) && !out.hasOwnProperty(k)) delete all[k];
        return s;
    }
    function svcStorePut(path, cards, now) {
        var all = svcStoreAll(), r = [];
        for (var i = 0; i < cards.length && i < 20; i++) r.push(svcSlim(cards[i]));
        all[path] = { t: now || Date.now(), r: r };
        clearTimeout(S.svcStoreT);
        S.svcStoreT = setTimeout(svcStoreSave, 1000);
    }
    function svcStoreSave() {
        clearTimeout(S.svcStoreT);
        S.svcStoreT = 0;
        if (!S.svcStore) return;
        try { window.localStorage.setItem(SVC_STORE, svcStorePack(S.svcStore, Date.now())); }
        catch (e) { try { window.localStorage.removeItem(SVC_STORE); } catch (x) {} }      // места нет — без памяти между запусками
    }
    function svcMemPut(path, out) {
        var mem = S.svcCache || (S.svcCache = {});
        mem[path] = out;
        var keys = Object.keys(mem);                              // не больше SVC_MEM рядов в памяти: старые — вон
        for (var d = 0; d < keys.length - SVC_MEM; d++) delete mem[keys[d]];
    }
    /** Ряд сервиса: из памяти запуска, из памяти между запусками (свежий — сразу; постарше — сразу и обновить из сети) или
     *  TMDB. cb — ровно один раз, копии карточек (ядро пишет в них params); cb может не быть (загрузка заранее).
     *  pre — запрос «заранее» (его можно отменить: svcFlyDrop). Ответ — путь запроса. */
    function svcRow(s, kind, row, cb, pre) {
        var path = svcPath(s, kind, row), mem = S.svcCache || (S.svcCache = {}), done = false;
        var give = function (r) {
            if (done) return;
            done = true;
            if (!cb) return;
            var out = [];
            for (var i = 0; i < r.length && (row !== 'top' || out.length < 10); i++) { var c = {}; for (var k in r[i]) if (r[i].hasOwnProperty(k)) c[k] = r[i][k]; out.push(c); }
            cb(out);
        };
        if (mem[path]) { give(mem[path]); return path; }
        var st = null;
        try { st = svcStoreGet(path); } catch (e) { st = null; }
        if (st) {
            svcMemPut(path, st.r);
            give(st.r);
            var fresh = S.svcFresh || (S.svcFresh = {});
            if (st.old && !fresh[path]) { fresh[path] = 1; svcFetch(s, kind, path, null, false); }   // показали старое — обновляем тихо
            return path;
        }
        svcFetch(s, kind, path, give, pre);
        return path;
    }
    /** Запрос ряда. Тот же ряд уже в пути (грузится заранее) — второй запрос не шлём, ждём тот же ответ. */
    function svcFetch(s, kind, path, give, pre) {
        var fly = S.svcFly || (S.svcFly = {}), f = fly[path], L = Lampa;
        if (f) { if (give) f.cbs.push(give); if (!pre) f.pre = false; return; }
        if (!L.TMDB || !fn(L.TMDB, 'api') || !fn(L.TMDB, 'key') || typeof L.Reguest !== 'function') { if (give) give([]); return; }
        f = fly[path] = { cbs: give ? [give] : [], pre: !!pre, net: null, late: 0 };
        var end = function (r) {
            if (fly[path] !== f) return;                           // отменён (svcFlyDrop) — ответ не нужен
            delete fly[path];
            clearTimeout(f.late);
            var c = f.cbs;
            f.cbs = [];
            for (var i = 0; i < c.length; i++) { try { c[i](r); } catch (e) { log('сервис', e && e.message); } }
        };
        f.late = setTimeout(function () { end([]); }, NET_MS + 1500);
        try {
            var net = f.net = new L.Reguest();
            if (fn(net, 'timeout')) net.timeout(NET_MS);
            net.silent(L.TMDB.api(path + '&api_key=' + L.TMDB.key() + '&language=ru'), function (j) {
                if (fly[path] !== f) return;
                var out = [], have = {}, B = S2(), res = j && isArr(j.results) ? j.results : [];
                for (var i = 0; i < res.length; i++) {
                    var x = res[i];
                    if (!x || have[x.id]) continue;
                    if (s.id === 'tr' && !turkKeep(x)) continue;   // как в разделе: турецкие, с обложкой, без шоу и мультфильмов
                    if (kind === 'tv' && x.name && !x.media_type) x.media_type = 'tv';
                    var c = B && fn(B, '_slim') ? B._slim(x) : x;
                    if (!c) continue;
                    have[x.id] = 1;
                    out.push(c);
                }
                if (out.length) {                                 // пустой ответ не запоминаем — в следующий раз спросим снова
                    svcMemPut(path, out);
                    try { svcStorePut(path, out); } catch (e) {}
                }
                end(out);
            }, function () { end([]); });
        } catch (e) { log('сервис', e && e.message); end([]); }
    }
    /** Отменить запрос «заранее», если его никто больше не ждёт. У запросов ядра (Lampa.Reguest) настоящей отмены нет:
     *  clear() только забывает обработчики — ответ не разбираем и не храним. */
    function svcFlyDrop(path) {
        var fly = S.svcFly, f = fly && fly[path];
        if (!f || !f.pre) return false;
        delete fly[path];
        clearTimeout(f.late);
        f.cbs = [];
        try { if (f.net && fn(f.net, 'clear')) f.net.clear(); } catch (e) {}
        return true;
    }

    /* ---------- загрузка заранее и кадр афиши (задача 21) ----------
     *  Фокус простоял на вкладке SVC_PRE мс (и кнопка пульта не зажата) — грузим её ряды и ОДИН кадр афиши; фокус ушёл —
     *  запросы забываем (svcFlyDrop), загрузку картинки обрываем (src = ''). Больше одного кадра заранее не держим.
     *  «Плавный режим» и «без анимации» — только ряды (первые два), без картинки. Не понадобилось за SVC_PRE_KEEP — освобождаем.
     *  Кадр считается готовым после img.decode() (Chrome 64+; раньше — onload и следующий кадр): слой афиши получает уже
     *  декодированную картинку и проявляется без рывка. */
    var SVC_PRE = 150, SVC_PRE_KEEP = 10000;
    // key — вкладка; hero — что показать в афише (about) или null; done — ряд афиши известен; img / url — её кадр; ready — кадр декодирован;
    // hold — на вкладку уже переходим; on — кого позвать, когда что-то из этого изменилось (svcGoStep)
    var P = { key: '', paths: [], img: null, url: '', hero: null, done: false, ready: false, hold: false, t: 0, on: null };
    /** Что грузить заранее: 'none' | 'data' (только ряды) | 'all' (ряды и кадр афиши). */
    function prePlan(st) {
        if (!st || st.rep || st.on || st.mine || st.dead) return 'none';
        return st.lite || st.noAnim ? 'data' : 'all';
    }
    function preKey(tab, kind) { var s = tab === 'all' ? null : svcById(tab); return s ? s.id + '|' + svcKindOf(s, kind) : tab === 'all' ? 'all' : ''; }
    /** Картинка готова к показу: cb(true) после декодирования (или загрузки), cb(false) — не загрузилась. Ровно один раз. */
    function heroLoad(im, url, cb) {
        var done = false, fin = function (ok) { if (done) return; done = true; im.onload = im.onerror = null; if (ok) im.bsReady = true; cb(ok); };
        if (im.bsReady) return fin(true);
        var plain = function () { im.onload = function () { frame(function () { fin(true); }); }; };
        im.onerror = function () { fin(false); };
        plain();
        if (im.bsUrl !== url) { im.bsUrl = url; im.src = url; }
        if (!fn(im, 'decode')) return;
        try {
            var p = im.decode();
            if (!p || !fn(p, 'then')) return;
            im.onload = null;
            p.then(function () { fin(true); }, function () {
                // decode() отказал: загрузку оборвали (src = '') — тогда нас уже не ждут; иначе картинка могла загрузиться
                if (im.complete && im.naturalWidth > 0) fin(true); else if (im.bsUrl === url && !im.complete) plain(); else fin(false);
            });
        } catch (e) { plain(); }
    }
    function heroFree(im) { if (!im) return; im.onload = im.onerror = null; im.bsReady = false; im.bsUrl = ''; try { im.src = ''; } catch (e) {} }
    function svcPre(tab, kind, mode) {
        var s = tab === 'all' ? null : svcById(tab), k = s ? svcKindOf(s, kind) : '', key = preKey(tab, kind);
        if (!key || mode === 'none' || P.key === key) return;
        svcPreDrop(true);
        P.key = key;
        P.t = setTimeout(function () { if (P.key === key) svcPreDrop(true); }, SVC_PRE_KEEP);
        var tell = function () { if (P.key === key && P.on) { try { P.on(); } catch (e) { log('заранее', e && e.message); } } };
        var hero = function (r) {
            if (P.key !== key || P.done) return;
            var a = null;
            for (var i = 0; i < r.length && !a; i++) if (r[i] && r[i].backdrop_path) a = about(r[i]);
            P.done = true;
            P.hero = a;
            if (a && a.img && mode === 'all' && typeof Image !== 'undefined') {
                var im = new Image();
                P.img = im;
                P.url = a.img;
                heroLoad(im, a.img, function (ok) {
                    if (P.img !== im) return;
                    if (ok) P.ready = true; else { heroFree(im); P.img = null; P.url = ''; }
                    tell();
                });
            }
            tell();
        };
        if (!s) { top10('movie', hero); return; }                    // «Всё»: ряды грузит ядро, заранее — только афиша
        var rows = svcRowsOf(s), n = mode === 'all' ? rows.length : Math.min(2, rows.length);
        for (var i = 0; i < n; i++) P.paths.push(svcRow(s, k, rows[i], i ? null : hero, true));
    }
    /** Забыть загруженное заранее. force — даже если на эту вкладку уже переходим (P.hold). */
    function svcPreDrop(force) {
        if (!P.key || (P.hold && !force)) return;
        for (var i = 0; i < P.paths.length; i++) svcFlyDrop(P.paths[i]);
        heroFree(P.img);
        clearTimeout(P.t);
        P.key = ''; P.paths = []; P.img = null; P.url = ''; P.hero = null; P.done = P.ready = P.hold = false; P.t = 0; P.on = null;
    }
    /** Афише нужен кадр url: загруженный заранее — отдаём (он больше не «заранее»); иначе null. */
    function preTake(url) {
        if (!P.img || P.url !== url) return null;
        var im = P.img;
        P.img = null;
        return im;
    }
    /** Источник Api ядра для вкладки сервиса: params.bs_svc, params.bs_svc_kind ('tv' | 'movie'). */
    function svcSource() {
        return {
            bsStream: true,
            clear: function () {},
            main: function (params, oncomplete, onerror) {
                var s = svcById(params && params.bs_svc), kind = svcKindOf(s, params && params.bs_svc_kind);
                if (!s) { onerror(); return function () {}; }
                var parts = svcRowsOf(s).map(function (row) {
                    return function (call) { svcRow(s, kind, row, function (r) { call({ results: r, title: svcTitle(s, kind, row), bs_mark: row === 'top' ? 'top' : '' }); }); };
                });
                // «Турецкие сериалы»: после первого ряда — «Фильтры и поиск» (полный раздел bsturk.js с годом, жанром, статусом и поиск)
                if (s.id === 'tr' && turkTools()) parts.splice(1, 0, function (call) { call(turkTools()); });
                if (Lampa.Api && fn(Lampa.Api, 'partNext')) {
                    var load = function (ok, err) { Lampa.Api.partNext(parts, parts.length, ok, err); };
                    load(oncomplete, onerror);
                    return load;
                }
                var got = [], left = parts.length;
                parts.forEach(function (p, i) { p(function (j) { got[i] = j; if (--left) return; got = got.filter(function (x) { return x && x.results && x.results.length; }); if (got.length) oncomplete(got); else onerror(); }); });
                return function () {};
            }
        };
    }
    /** Плитка-название ряда (не карточка фильма): ОК — act. */
    /* Плитка — не фильм и не сериал: только title (без name / first_air_date). С name её принимали за сериал чужие плагины
     * (значок «следующая серия»: запрос TMDB tv/-1 на каждую плитку — ~15 ответов 404 при запуске, тестер 2.4.22). */
    function svcTileItem(id, name, act, bg) {
        return { id: -1, bs_svc_tile: id, bs_tile_bg: bg || '', bs_tile_name: name, title: name, params: { style: { name: 'wide' }, emit: { onlyEnter: act, onlyLong: function () {} } } };
    }
    /** Ряд «Фильтры и поиск» вкладки «Турецкие сериалы»: экраны bsturk.js (сетка с фильтрами, весь раздел) и поиск «Стрима»
     *  на вкладке «Турецкие» (bs_tab: 'tr'). Нет bsturk.js — ряда нет. */
    function turkTools() {
        var K = window.BSTurk;
        if (!K || !fn(K, 'ready') || !K.ready() || !fn(K, 'openGrid') || !fn(K, 'open')) return null;
        var bg = '#5C0A10';
        return { title: 'Фильтры и поиск', bs_mark: 'svc', results: [
            svcTileItem('tool', 'Фильтры: год, жанр, статус', function () { K.openGrid(); }, bg),
            svcTileItem('tool', 'Поиск турецких сериалов', function () { Lampa.Activity.push({ url: '', title: T.search, component: C_SEARCH, page: 1, bs_tab: 'tr' }); }, bg),
            svcTileItem('tool', 'Весь раздел', function () { K.open(); }, bg)
        ] };
    }
    /** Ряд «Ваши сервисы» на вкладке «Всё»: плитки-названия + «＋ Добавить»; ОК — своё (не карточка фильма). */
    function svcTilesRow() {
        var out = [];
        var tile = function (id, name, act) { return svcTileItem(id, name, act); };
        svcMine().forEach(function (id) { var s = svcById(id); out.push(tile(id, s.name, function () { svcGo(id, '', ''); })); });
        out.push(tile('+', '＋ Добавить', function () { svcPick(); }));
        return { title: 'Ваши сервисы', results: out, bs_mark: 'svc' };
    }
    /** Строка вкладок «Всё · сервисы · ＋ Мои сервисы» и под ней «Сериалы · Фильмы» (у сервиса с двумя видами). Одна разметка
     *  для главной (mk делает вкладку с пультом) и для заготовки новой вкладки (tabGhostMake: те же блоки без пульта). */
    function tabsBar(curTab, svc, svcKind, mk) {
        // .bs-tabs > .bs-tabs__vp (окно до границы безопасной зоны, лишнее обрезано) > .bs-tabs__in (лента: 7+ сервисов едет за
        // фокусом, tabsScroll) > .bs-tabs__row; капсула «Сериалы · Фильмы» — своей строкой ПОД вкладками, слева по ним, вне ленты.
        // (Владелец 2026-12-05, фото ТВ: в одной ленте с вкладками капсула при многих сервисах уходила за край — «Сери…»
        // обрезано и с фокусом на «＋ Мои сервисы»: лента едет только до вкладки в фокусе.)
        var bar = div('bs-tabs'), vp = div('bs-tabs__vp', bar), box = div('bs-tabs__in', vp), row = div('bs-tabs__row', box);
        tabsShift(box, S.tabsX || 0);                               // с того же места, что прежняя строка (новая главная, заготовка)
        if (S.tabsVp) vp.className = S.tabsVp;                      // и с той же тенью у краёв, теми же скрытыми вкладками —
        var cut = S.tabsCut || {}, put = function (key, text, on, cls) {   // без мигания при смене вкладки
            var t = mk(row, key, text, on, cls);
            if (cut[key] && t) t.className += ' bs-tab--cut';
        };
        put('tab:all', 'Всё', curTab === 'all');
        svcMine().forEach(function (id) { var s = svcById(id); put('tab:' + id, s.tab || s.name, curTab === id); });
        put('tab:mine', '＋ Мои сервисы', false, 'bs-tab--add');
        if (svc && svcKinds(svc).length > 1) {
            bar.className += ' bs-tabs--sub';                       // есть вторая строка (CSS, проверки)
            var sub = div('bs-tabs__sub', bar);
            svcKinds(svc).forEach(function (k) {
                var t = mk(sub, 'sub:' + k, k === 'tv' ? 'Сериалы' : 'Фильмы', k === svcKind, 'bs-tab--sub');
                if (k === svcKind) t.style.borderColor = svc.color;
            });
        }
        return bar;
    }
    function tabsShift(box, x) {
        var v = x ? 'translate3d(' + (-x) + 'px,0,0)' : '';
        box.style.webkitTransform = v;
        box.style.transform = v;
    }
    /** Лента вкладок шире своего окна (7+ сервисов; окно кончается у границы безопасной зоны справа — CSS .bs-tabs):
     *  ленту сдвигаем (только transform) так, чтобы вкладка el была видна целиком и с полем до края. Сдвиг помним (S.tabsX):
     *  строка новой главной и заготовки встаёт туда же — без скачка. Всё влезает — сдвига нет. Справа / слева есть
     *  скрытые вкладки — у окна класс bs-tabs--more-r / --more-l: край уходит в тень (CSS, только opacity); вкладка, которую
     *  край окна режет, — с классом bs-tab--cut (прозрачная): обрезанного слова («Disn», «Ив») не видно (тестер 2.4.24).
     *  Поле до края (6.5 % окна) шире тени (5 %): вкладка в фокусе не в тени и не обрезана.
     *  Капсулы «Сериалы · Фильмы» здесь нет (она строкой ниже, el из неё — ленту не трогаем).
     *  Размеры (offsetWidth и т. п.) заставляют браузер считать раскладку всей главной прямо в нажатии, а зовут нас на каждый
     *  фокус вкладки и афиши. Поэтому у строки, которая влезает с запасом (обычный случай: до 6 сервисов), меряем один раз
     *  и помним это на ней самой (bar.bsFit — ширина окна при замере; новая главная — новая строка — новый замер). */
    function tabsScroll(bar, el) {
        var vp = bar && bar.firstChild, box = vp && vp.firstChild;
        if (!box || !el || !box.style || typeof el.offsetLeft !== 'number' || el.parentNode !== box.firstChild) return;
        if (bar.bsFit && bar.bsFit === window.innerWidth && !S.tabsX) return;
        var vw = vp.clientWidth || 0, full = box.offsetWidth || 0;
        if (vw <= 0) return;                                        // строка не видна (экран не построен) — потом
        bar.bsFit = full <= vw * 0.9 ? window.innerWidth : 0;      // запас 10 %: вкладка в фокусе крупнее, шрифт мог догрузиться
        var x = S.tabsX || 0, pad = Math.round(vw * 0.065), l = el.offsetLeft, r = l + el.offsetWidth;
        if (l - x < pad) x = l - pad;
        if (r - x > vw - pad) x = r - vw + pad;
        x = Math.max(0, Math.min(x, full - vw + pad));             // у последней вкладки — то же поле (растёт в фокусе)
        S.tabsX = x;
        tabsShift(box, x);
        var cls = 'bs-tabs__vp' + (x > 0 ? ' bs-tabs--more-l' : '') + (full - x > vw + 1 ? ' bs-tabs--more-r' : '');
        S.tabsVp = cls;
        if (vp.className !== cls) vp.className = cls;
        var tabs = box.firstChild.childNodes, cut = {}, i, t, tl, on;
        for (i = 0; i < tabs.length; i++) {
            t = tabs[i];
            tl = t.offsetLeft;
            on = tl < x - 1 || tl + t.offsetWidth > x + vw + 1;
            if (on) cut[t.getAttribute('data-tab')] = 1;
            if (on !== /(^| )bs-tab--cut( |$)/.test(t.className)) $(t).toggleClass('bs-tab--cut', on);
        }
        S.tabsCut = cut;
    }
    /** Перейти на вкладку: тот же экран главной (Activity.replace) — «Назад» с карточки вернёт на эту вкладку.
     *  Перестройка главной в ядре — сотни мс работы (процессор ×6: 0,5–1,2 с), всё это время экран не обновляется. Поэтому
     *  по шагам (svcGoStep), от самого заметного к тяжёлому:
     *   0) в нажатии — ничего, кроме записи «куда» (нажатие укладывается в 16 мс);
     *   1) ближайший кадр — запросы рядов и кадра афиши новой вкладки (если не загружены заранее) и заготовка новой вкладки
     *      поверх экрана: вкладки уже с новой выбранной, пустые места текста и рядов;
     *   2) кадр афиши новой вкладки декодирован — проявляется в заготовке за 250 мс (переход идёт у видеокарты и не
     *      останавливается, пока ядро строит главную). Ждём ряд афиши не дольше GO_DATA мс, кадр — не дольше GO_IMG мс;
     *      «Плавный режим» и «без анимации» — не ждём, кадра заранее нет;
     *   3) перестройка главной; когда новая готова — заготовку убираем сразу (tabGhostDrop). */
    var GO_DATA = 500, GO_IMG = 350;
    function svcGo(tab, kind, focusKey) {
        var a = null;
        try { a = Lampa.Activity.active(); } catch (e) {}
        if (!a || a.component !== 'main' || a.source === NP) return;
        var s = tab === 'all' ? null : svcById(tab), cur = a.source === SVC_SRC ? a.bs_svc : 'all';
        if (tab !== 'all' && !s) return;
        if (cur === tab && (!s || svcKindOf(s, kind) === svcKindOf(s, a.bs_svc_kind))) {
            lsSet(SVC_TAB, tab);
            if (G.go) tabGhostDrop(true);                           // передумали: назначенную смену вкладки отменяем
            return;
        }
        var home = a.source === SVC_SRC ? a.bs_home_src || '' : a.source || '', k = s ? svcKindOf(s, kind) : '', again = !!G.go;
        if (!home) { try { home = Lampa.Storage.field('source') || 'tmdb'; } catch (e) { home = 'tmdb'; } }
        G.go = { a: a, tab: tab, kind: k, s: s, key: focusKey || '', pk: preKey(tab, kind), at: Date.now(), dataAt: 0, step: 0, wait: false, shown: false, art: 0,
            o: s ? { source: SVC_SRC, bs_svc: s.id, bs_svc_kind: k, bs_home_src: home, bs_all: false, bs_svc_auto: 0 } : { source: home, bs_svc: '', bs_svc_kind: '', bs_all: true } };
        clearTimeout(G.goT);
        if (again) { G.goT = setTimeout(svcGoStep, 0); return; }     // смена уже идёт — с начала, на последнюю выбранную вкладку
        frame(svcGoStep);
        G.goT = setTimeout(svcGoStep, 150);                         // кадров нет (вкладка браузера в фоне) — по таймеру
    }
    function svcGoStep() {
        var g = G.go, a = null, now = Date.now();
        if (!g) return;
        var later = function (ms) { clearTimeout(G.goT); G.goT = setTimeout(svcGoStep, ms); };
        try { a = Lampa.Activity.active(); } catch (e) {}
        if (a !== g.a || !S.on) return tabGhostDrop(true);         // экран уже другой (Назад, пункт меню) — ничего не меняем
        if (g.step === 0) {                                        // кадр: заготовка новой вкладки
            g.step = 1;
            var mode = prePlan({ lite: $('body').hasClass('bs-stream-lite'), noAnim: noAnim() });
            g.wait = mode === 'all';
            try {                                                  // запросы рядов и кадра — до постройки заготовки: идут, пока она строится
                if (P.key !== g.pk) svcPre(g.tab, g.kind, mode);   // для другой вкладки загруженное заранее — забыть (внутри svcPre)
                if (P.key === g.pk) P.hold = true;
            } catch (e) { log('заранее', e && e.message); }
            try { tabGhostShow(tabGhostMake(g.s, g.kind)); } catch (e) { log('вкладка', e && e.message); }
            return later(0);
        }
        if (g.step === 1) {                                        // после кадра: ждём ряды и кадр афиши новой вкладки
            g.step = 2;
            if (P.key === g.pk) P.on = svcGoStep;
        }
        if (g.step === 2 && P.key === g.pk) {
            try {
                if (P.done && !g.dataAt) g.dataAt = now;
                if (P.ready && !g.shown) { g.shown = true; tabGhostArt(P.url); }
            } catch (e) { log('вкладка', e && e.message); }
            if (g.wait) {
                var left = !P.done ? GO_DATA - (now - g.at) : P.img && !P.ready ? GO_IMG - (now - g.dataAt) : 0;
                if (left > 0) return later(left);                  // придёт раньше — позовёт P.on
                if (g.art === 1) return;                           // ждём кадр с новой афишей
                if (g.shown && !g.art) {                           // кадр афиши поставлен — дать ему кадр экрана, потом строить
                    g.art = 1;
                    var go = function () { if (G.go === g && g.art === 1) { g.art = 2; svcGoStep(); } };
                    frame(function () { setTimeout(go, 0); });
                    clearTimeout(G.goT);
                    G.goT = setTimeout(go, 120);
                    return;
                }
            }
        }
        clearTimeout(G.goT);
        G.go = null;
        if (P.on === svcGoStep) P.on = null;
        lsSet(SVC_TAB, g.tab);
        // фокус пока шёл дальше по вкладкам (смену назначили, а человек нажал ещё «вправо») — новая главная ставит его туда,
        // где он сейчас, а не на назначенную вкладку: нажатие не теряется (тестер 2.4.22), остановка фокуса сменит вкладку дальше
        // Фокус на капсуле «Сериалы · Фильмы» прежней главной (нажали «вниз», пока шла смена) — это вид ПРЕЖНЕГО сервиса: на новой
        // главной — капсула с её выбранным видом (есть) или назначенная вкладка; иначе остановка фокуса на «sub:movie» новой
        // главной сменила бы вид, который никто не выбирал (ревью 2.4.24)
        var now = S.tabNow || '';
        if (now.indexOf('sub:') === 0) now = g.s && svcKinds(g.s).length > 1 ? 'sub:' + g.kind : '';
        S.tabsFocus = g.key && now ? now : g.key;
        try { Lampa.Activity.replace(g.o); } catch (e) { log('вкладка', e && e.message); tabGhostDrop(true); return; }
        tabGhostWatch();
    }
    /* Смена вкладки без пустого экрана и без «застывшего» прежнего (задача 21, владелец 2026-12-04: «старое висит 1–2 с, потом
     * резкая смена, кадр афиши приходит уже после»). Activity.replace строит главную заново; на это время поверх экрана —
     * заготовка новой вкладки (#bs-tab-ghost, один слой): строка вкладок уже с новой выбранной и на своём месте, кнопки афиши,
     * вместо названия, описания и рядов — пустые места (плашки и рамки карточек), под ними — прежний кадр афиши (через
     * 0,3 с ожидания он притухает: видно, что идёт загрузка). Прежних названия, описания и карточек под новой вкладкой нет.
     * Новая главная готова — есть карточки и её кадр афиши уже декодирован и стоит целиком (или прошло TAB_GHOST_ART мс) —
     * заготовку убираем сразу, без растворения: новая главная под ней стоит на своём месте (tabGhostCalm — без «въезда» ядра),
     * кадр афиши тот же, что в заготовке. Текста афиши и кнопок в заготовке нет (у настоящей афиши вместо названия бывает
     * логотип, строк описания разное число — совпасть до пикселя нельзя): текст новой главной проявляется за TAB_GHOST_IN мс
     * на месте плашек. Двух слоёв текста или вкладок со сдвигом нет ни в одном кадре. Слой — из DOM,
     * его картинки отпускаем. Страховка — TAB_GHOST_MAX мс и любое нажатие пульта. Заготовка не ловит ни пульт, ни мышь.
     * Без setInterval: цепочка setTimeout. */
    var TAB_GHOST_ID = 'bs-tab-ghost', TAB_GHOST_MAX = 3000, TAB_GHOST_ART = 1500, TAB_GHOST_TICK = 50, TAB_GHOST_IN = 200;
    var G = { el: null, t: 0, since: 0, key: null, go: null, goT: 0, live: false, act: null };
    function tabGhostOn() { return !!G.el; }
    /** Пустое место текста (плашка) шириной w. */
    function skBar(box, cls, w) { var b = div('bs-gh__bar ' + cls, box); b.style.width = w; return b; }
    /** Ряд пустых карточек: top — постеры «Топ-10» (с местом под номер), иначе кадры 16:9. */
    function skRow(box, top) {
        var line = div('items-line', box), head = div('items-line__head', line), body, i, c;
        skBar(head, 'bs-gh__bar--title', '16em');
        body = div('bs-gh__cards', div('items-line__body', line));
        for (i = 0; i < (top ? 6 : 5); i++) { c = div('card bs-gh__card' + (top ? ' bs-st-card' : ' card--wide'), body); div('card__view', c); }
    }
    function tabGhostFill(sh, s, kind) {
        var panel = div('bs-sh__panel bs-sh--bill', sh), info, btns, b, sc, fk = G.go ? G.go.key : '';
        var bar = tabsBar(s ? s.id : 'all', s, kind, function (box, key, text, on, cls) {
            // вкладка с фокусом пульта — и в заготовке в фокусе (белая и крупнее): иначе при снятии заготовки она «прыгает»
            var t = div('bs-tab' + (on ? ' bs-tab--on' : '') + (cls ? ' ' + cls : '') + (fk && key === fk ? ' focus' : ''), box, text);
            t.setAttribute('data-tab', key);
            return t;
        });
        panel.appendChild(bar);
        info = div('bs-sh__info', panel);
        skBar(div('bs-sh__logo', info), 'bs-gh__bar--name', '62%');
        skBar(div('bs-sh__meta', info), 'bs-gh__bar--line', '48%');
        b = div('bs-sh__descr bs-gh__sk', info);
        skBar(b, 'bs-gh__bar--line', '100%');
        skBar(b, 'bs-gh__bar--line', '78%');
        btns = div('bs-sh__btns', info);
        div('bs-sh__btn bs-gh__btn', btns).style.width = '8.2em';   // кнопки — тоже пустые места: текста в заготовке нет вовсе
        div('bs-sh__btn bs-gh__btn', btns).style.width = '9.2em';
        sc = div('scroll bs-sc--bill', sh);
        b = div('scroll__body', div('scroll__content', sc));
        skRow(b, !!s && svcRowsOf(s)[0] === 'top');
        skRow(b, false);
    }
    /** Значок «ТОП 10» и место в топе (афиша главной и заготовка вкладки). */
    function heroBadge(badge, r) {
        var top = div('bs-sh__top', badge, 'ТОП');
        span(top, ' ', 'bs-sh__topsp');                            // пробел — только в одну строку (под капсулой, CSS; 2.4.24)
        top.appendChild(document.createElement('br'));
        top.appendChild(document.createTextNode('10'));
        div('bs-sh__rank', badge, '№ ' + r.n + ' среди ' + (r.tv ? 'сериалов' : 'фильмов') + ' сегодня');
    }
    /** Плашка сервиса для строки сведений. */
    function heroTag(svc) {
        var t = document.createElement('span');
        t.className = 'bs-sh__svc';
        t.textContent = svc.tagName ? noCaps(svc.tagName) : svc.name;
        t.style.backgroundColor = svcPill(svc);
        t.style.borderColor = svc.color;
        return t;
    }
    function heroMeta(meta, a, tag) {
        if (tag) meta.appendChild(tag);                              // «Prime Video» · 72% рейтинг · 2022 · Сериал …
        for (var i = 0; i < a.meta.length; i++) { var s = document.createElement('span'); s.className = a.meta[i].c || ''; s.textContent = a.meta[i].t; meta.appendChild(s); }
    }
    /** Кадр афиши новой вкладки декодирован — проявляется в заготовке поверх прежнего (анимация opacity — у видеокарты). */
    function tabGhostArt(url) {
        var el = G.el, g = el && el.querySelector ? el.querySelector('.bs-sh__ground') : null;
        if (!g || !url) return;
        var l = div('bs-sh__img bs-on bs-top bs-gh__new');
        l.style.backgroundImage = 'url("' + url.replace(/"/g, '%22') + '")';
        g.insertBefore(l, g.querySelector('.bs-sh__shade'));
    }
    function tabGhostMake(s, kind) {
        var kindCls = 'bs-sh bs-gh bs-sh--' + (s ? 'svc' : 'home'), old, i;
        if (G.el) {                                                // идём по вкладкам подряд — слой тот же, заготовка новая
            var sh0 = G.el.firstChild;
            old = sh0 ? sh0.childNodes : [];
            for (i = old.length - 1; i >= 0; i--) if (!/(^|\s)bs-sh__ground(\s|$)/.test(old[i].className || '')) sh0.removeChild(old[i]);
            old = sh0 && sh0.querySelectorAll ? sh0.querySelectorAll('.bs-gh__new') : [];       // кадр афиши прежней цели — убрать
            for (i = old.length - 1; i >= 0; i--) { old[i].style.backgroundImage = 'none'; if (old[i].parentNode) old[i].parentNode.removeChild(old[i]); }
            if (sh0) { sh0.className = kindCls; tabGhostFill(sh0, s, kind); }
            return G.el;
        }
        var root = document.querySelector('.activity--active .bs-sh'), slides = root && root.parentNode, box, sh, g, og;
        while (slides && !/(^|\s)activitys__slides(\s|$)/.test(slides.className || '')) slides = slides.parentNode;
        if (!root || !slides || !fn(root, 'getBoundingClientRect')) return null;
        var r = root.getBoundingClientRect(), p = slides.getBoundingClientRect();
        box = document.createElement('div');
        box.id = TAB_GHOST_ID;
        box.style.cssText = 'position:absolute;z-index:5;overflow:hidden;pointer-events:none;left:' + Math.round(r.left - p.left) + 'px;top:' + Math.round(r.top - p.top) + 'px;width:' +
            Math.round(r.width) + 'px;height:' + Math.round(Math.min(r.height, p.bottom - r.top)) + 'px';
        sh = div(kindCls, box);
        // прежний кадр афиши — копия трёх блоков фона (кадр — тот же адрес: браузер берёт его из памяти, без загрузки)
        og = root.querySelector ? root.querySelector('.bs-sh__ground') : null;
        g = og && fn(og, 'cloneNode') ? og.cloneNode(true) : div('bs-sh__ground');
        // у главной и у вкладки сервиса кадр разной высоты (78% и 84%) — прежний кадр остаётся своей высоты, не прыгает
        var oi = og && og.querySelector ? og.querySelector('.bs-sh__img') : null, oh = oi ? oi.offsetHeight : 0, gl = oh && g.children ? g.children : [];
        for (i = 0; i < gl.length; i++) gl[i].style.height = oh + 'px';
        sh.appendChild(g);
        tabGhostFill(sh, s, kind);
        box.bsHome = slides;
        return box;
    }
    function tabGhostShow(box) {
        if (!box) return;
        if (!G.el) {
            G.el = box;
            G.live = false;
            box.bsHome.appendChild(box);
            box.bsHome = null;
        }
        if (G.live) return;                                         // перестройка уже идёт — срок считает tabGhostWatch
        G.since = Date.now();
        clearTimeout(G.t);
        G.t = setTimeout(tabGhostTick, TAB_GHOST_MAX);              // перестройка не началась (svcGoStep) — всё равно уберём
    }
    /** Перестройка главной началась: следим, когда новая готова; прежний кадр под заготовкой притухает (класс bs-gh--wait). */
    function tabGhostWatch() {
        if (!G.el) return;
        G.live = true;
        G.since = Date.now();
        $(G.el).addClass('bs-gh--wait');
        try { var na = Lampa.Activity.active(), ne = na && na.activity && fn(na.activity, 'render') ? na.activity.render() : null; tabGhostCalm(ne && ne[0] ? ne[0] : ne); } catch (e) {}
        if (!G.key) {
            G.key = function () { tabGhostDrop(false); };
            try { window.addEventListener('keydown', G.key, true); } catch (e) {}
        }
        clearTimeout(G.t);
        G.t = setTimeout(tabGhostTick, TAB_GHOST_TICK);
    }
    /** Новая главная под заготовкой встаёт сразу на своё место: без «въезда снизу» ядра (animation-activity) и без
     *  проявления экрана (.activity: opacity .3s). Иначе в момент снятия заготовки текст и вкладки видны дважды со сдвигом.
     *  Анимацию тела экрана выключаем насовсем (вернуть — она начнётся заново), переход экрана возвращаем в tabGhostDrop. */
    function tabGhostCalm(el) {
        if (!el || !el.style || G.act === el) return;
        G.act = el;
        el.style.cssText += ';-webkit-transition:none;transition:none';
        var b = el.querySelector ? el.querySelector('.activity__body') : null;
        if (b && b.style) b.style.cssText += ';-webkit-animation:none;animation:none';
    }
    /** Экран новой главной стоит на месте и виден целиком (страховка, если tabGhostCalm не достал экран сразу). */
    function tabGhostStill(act) {
        if (typeof getComputedStyle !== 'function') return true;
        try {
            var b = act.querySelector('.activity__body'), cs = getComputedStyle(act), cb = b ? getComputedStyle(b) : null, tf = cb ? cb.transform || cb.webkitTransform || 'none' : 'none';
            return !(parseFloat(cs.opacity) < 0.99) && (!cb || (!(parseFloat(cb.opacity) < 0.99) && (tf === 'none' || tf === 'matrix(1, 0, 0, 1, 0, 0)')));
        } catch (e) { return true; }
    }
    /** Новая главная что-то показала (кадр афиши встал, ряды построены) — проверить готовность сейчас, не ждать таймера. */
    function tabGhostPoke() {
        if (!G.el || !G.live) return;
        clearTimeout(G.t);
        G.t = setTimeout(tabGhostTick, 0);
    }
    /** Новая главная нарисована? st: cards — есть карточки, art — кадр афиши встал, told — панель афиши уже не пустая
     *  (текст карточки или «Не удалось загрузить»), loading — у экрана ещё крутилка ядра. Пустая или не загрузившаяся
     *  вкладка сервиса карточек не получит никогда (ревью 2.4.22: снимок висел над ней все TAB_GHOST_MAX мс) — готова,
     *  когда панель заполнена или крутилка ядра убрана. */
    function ghostReady(st, ms) {
        if (!st) return false;
        if (st.cards) return ms >= TAB_GHOST_ART || !!st.art;
        if (st.rows) return false;                                   // ряды уже строятся — карточки сейчас появятся
        return !st.loading && (!!st.told || !st.home);
    }
    function tabGhostReady(ms) {
        var act = document.querySelector('.activity--active'), n = act ? act.querySelector('.bs-sh') : null, info = n ? n.querySelector('.bs-sh__info') : null;
        if (!act) return false;
        tabGhostCalm(act);
        return ghostReady({ home: !!n, cards: !!n && !!n.querySelector('.card'), rows: !!n && !!n.querySelector('.items-line'), art: !!n && !!n.querySelector('.bs-sh__img.bs-on'),
            told: !!info && !/(^|\s)bs-sh__info--empty(\s|$)/.test(info.className || ''), loading: /(^|\s)activity--load(\s|$)/.test(act.className || '') }, ms) && (ms >= TAB_GHOST_MAX || tabGhostStill(act));
    }
    function tabGhostTick() {
        var ms = Date.now() - G.since, ok = false;
        if (!G.el) return;
        if (!G.live) return tabGhostDrop(true);                     // перестройки так и не было
        try { ok = tabGhostReady(ms); } catch (e) { ok = true; }
        if (ok || ms >= TAB_GHOST_MAX) return tabGhostDrop(false);
        G.t = setTimeout(tabGhostTick, TAB_GHOST_TICK);
    }
    /** Убрать заготовку — сразу, без растворения: новая главная под ней уже стоит на своём месте целиком, двух слоёв текста
     *  на экране не бывает ни в одном кадре. Слой — из DOM, его картинки — отпустить, ссылки — обнулить.
     *  now — отменить и назначенную смену вкладки. */
    function tabGhostDrop(now) {
        var el = G.el;
        clearTimeout(G.t);
        if (G.key) { try { window.removeEventListener('keydown', G.key, true); } catch (e) {} G.key = null; }
        G.el = null;
        G.live = false;
        if (now) { clearTimeout(G.goT); G.go = null; }
        if (!el) return;
        var gone = function () {
            if (!el) return;
            var im = el.querySelectorAll ? el.querySelectorAll('.bs-sh__img') : [];
            for (var i = 0; i < im.length; i++) im[i].style.backgroundImage = 'none';
            if (el.parentNode) el.parentNode.removeChild(el);
            el = null;
        };
        if (G.act) { try { G.act.style.transition = ''; G.act.style.webkitTransition = ''; } catch (e) {} G.act = null; }
        gone();
        if (now || noAnim() || $('body').hasClass('bs-stream-lite')) return;
        // текст афиши новой главной проявляется на месте пустых плашек (только opacity); в заготовке текста не было — слой текста один
        try {
            var info = document.querySelector('.activity--active .bs-sh__info');
            if (info) { $(info).addClass('bs-sh__info--in'); setTimeout(function () { $(info).removeClass('bs-sh__info--in'); }, TAB_GHOST_IN + 100); }
        } catch (e) {}
    }
    /** Домашняя главная открывается, а запомнена вкладка сервиса — сразу её источник (без лишней загрузки «Всё»). */
    function svcStart(o) {
        if (!o || o.source === NP || o.source === SVC_SRC || o.bs_all) return;
        var t = svcTab();
        if (t === 'all') return;
        o.bs_home_src = o.source || '';
        o.source = SVC_SRC;
        o.bs_svc = t;
        o.bs_svc_kind = svcKindOf(svcById(t), '');
        o.bs_svc_auto = 1;                                 // источник подставили мы — вернём, когда экран уйдёт (svcStop)
    }
    /* Источник вкладки сервиса (SVC_SRC) живёт в объекте экрана, а Lampa сохраняет этот объект (Storage 'activity') и
     * открывает его при следующем запуске. «Стрим» к тому времени может быть выключен — источника нет, и ядро молча
     * покажет главную TMDB вместо источника человека. Поэтому: экран главной ушёл — подставленный нами источник
     * возвращаем (svcStop); «Стрим» выключили или приложение запускается — чиним и сохранённый объект (svcForget).
     * Вкладку помнит bs_svc_tab: при следующей главной «Стрима» svcStart подставит её снова. */
    function svcUnset(o) {
        if (!o || o.source !== SVC_SRC) return false;
        var home = o.bs_home_src || '';
        if (!home) { try { home = Lampa.Storage.field('source') || 'tmdb'; } catch (e) { home = 'tmdb'; } }
        o.source = home;
        delete o.bs_svc; delete o.bs_svc_kind; delete o.bs_home_src; delete o.bs_svc_auto;
        return true;
    }
    function svcStop(o) { if (o && o.bs_svc_auto) svcUnset(o); }
    function svcForget() {
        var L = window.Lampa, St = L && L.Storage;
        if (!L || (L.Api && L.Api.sources && L.Api.sources[SVC_SRC])) return;   // источник есть — экран откроется как надо
        try { svcUnset(L.Activity.active()); } catch (e) {}
        if (!St || !fn(St, 'get') || !fn(St, 'set')) return;
        var saved = St.get('activity', '{}');
        if (saved && typeof saved === 'object' && svcUnset(saved)) St.set('activity', saved);
    }

    /** Сетка с неровными рядами (окно «Мои сервисы»: 5 · 5 · 4 по центру, подборки, «Готово»): вверх / вниз — в соседний ряд,
     *  на ближайшую по горизонтали плитку (Navigator ядра искал по углу и перескакивал ряд: Wink, Иви, Start, KION были
     *  недостижимы, с «Турецких» не было пути на «Готово» — тестер 2026-12-03). boxes — [{l, t, w, h}], ответ — номер или -1. */
    function gridStep(boxes, cur, dir) {
        var c = boxes[cur], down = dir === 'down', best = -1, row = null, dx = 1e9, i, b, cy, y, x;
        if (!c || (dir !== 'down' && dir !== 'up')) return -1;
        cy = c.t + c.h / 2;
        for (i = 0; i < boxes.length; i++) {                         // ближайший ряд в ту сторону: середина дальше половины высоты
            b = boxes[i]; y = b.t + b.h / 2;
            if (i === cur || !b.w || !b.h || (down ? y <= cy + c.h / 2 : y >= cy - c.h / 2)) continue;
            if (row === null || (down ? y < row : y > row)) row = y;
        }
        if (row === null) return -1;
        x = c.l + c.w / 2;
        for (i = 0; i < boxes.length; i++) {
            b = boxes[i]; y = b.t + b.h / 2;
            if (i === cur || !b.w || !b.h || Math.abs(y - row) > b.h / 2) continue;
            if (Math.abs(b.l + b.w / 2 - x) < dx) { dx = Math.abs(b.l + b.w / 2 - x); best = i; }
        }
        return best;
    }
    /** Окно «Мои сервисы»: сетка всех сервисов, ОК — отметка, «Готово» — сохранить, «Назад» — закрыть без сохранения. */
    function svcPick() {
        if (S.pick) return;
        var C = Lampa.Controller, en = null, sel = svcMine();
        try { en = C.enabled(); } catch (e) {}
        var prev = en && en.name && en.name !== PICK ? en.name : 'content';
        var win = div('bs-svp'), box = div('bs-svp__box', win);
        div('bs-svp__title', box, 'Мои сервисы');
        div('bs-svp__sub', box, 'Отметьте, чем пользуетесь — на главной останутся только они');
        var grid = div('bs-svp__grid', box), tiles = {};
        var mark = function () { for (var k in tiles) if (tiles.hasOwnProperty(k)) $(tiles[k]).toggleClass('bs-svp__t--on', sel.indexOf(k) >= 0); };
        var put = function (s) {
            var t = div('bs-svp__t selector', grid);
            t.setAttribute('data-svc', s.id);
            t.style.backgroundColor = s.tile;
            div('bs-svp__n', t, s.name);
            div('bs-svp__ok', t, '✓');
            tiles[s.id] = t;
            $(t).on('hover:enter', function () { sel = svcToggle(sel, s.id); mark(); });
        };
        SERVICES.forEach(put);
        // «Подборки» — после сервисов, так же отмечаются и становятся вкладкой главной
        div('bs-svp__sec', box, 'Подборки');
        grid = div('bs-svp__grid bs-svp__grid--coll', box);
        COLLS.forEach(put);
        var done = div('bs-svp__done selector', box, 'Готово');
        mark();
        var close = function (save) {
            if (!S.pick) return;
            if (save && !svcSave(sel)) { try { Lampa.Noty.show('Оставьте хотя бы один сервис'); } catch (e) {} return; }
            S.pick = null;
            if (win.parentNode) win.parentNode.removeChild(win);
            try { C.toggle(prev); } catch (e) {}
            if (save) svcSaved();
        };
        $(done).on('hover:enter', function () { close(true); });
        document.body.appendChild(win);
        S.pick = { win: win, close: close };
        C.add(PICK, {
            toggle: function () { C.collectionSet(win); C.collectionFocus(tiles[sel[0]] || grid.firstChild, win); },
            up: function () { vert('up'); },
            down: function () { vert('down'); },
            left: function () { if (Navigator.canmove('left')) Navigator.move('left'); },
            right: function () { if (Navigator.canmove('right')) Navigator.move('right'); },
            back: function () { close(false); }
        });
        function vert(dir) {
            var els = $(win).find('.selector'), boxes = [], cur = -1, i, r, j;
            for (i = 0; i < els.length; i++) {
                try { r = els[i].getBoundingClientRect(); } catch (e) { r = null; }
                boxes.push(r ? { l: r.left, t: r.top, w: r.width, h: r.height } : { l: 0, t: 0, w: 0, h: 0 });
                if ($(els[i]).hasClass('focus')) cur = i;
            }
            j = cur < 0 ? -1 : gridStep(boxes, cur, dir);
            if (j >= 0) C.collectionFocus(els[j], win);
        }
        C.toggle(PICK);
    }
    function svcPickClose() { if (S.pick) { var w = S.pick.win; S.pick = null; if (w && w.parentNode) w.parentNode.removeChild(w); } }
    /** Сохранили «Мои сервисы»: вкладки сервиса, которого больше нет, — на «Всё»; иначе экран заново (вкладки, ряд плиток). */
    function svcSaved() {
        var a = null;
        try { a = Lampa.Activity.active(); } catch (e) {}
        S.tabsX = 0; S.tabsVp = ''; S.tabsCut = null;                 // список другой — сдвиг ленты и тени у краёв мерить заново
        if (!a || a.component !== 'main' || a.source === NP) return;
        var cur = a.source === SVC_SRC ? a.bs_svc : 'all';
        if (cur !== 'all' && svcMine().indexOf(cur) < 0) return svcGo('all', '', 'tab:mine');
        S.tabsFocus = 'tab:mine';
        Lampa.Activity.replace({ bs_all: cur === 'all' });       // экран заново: вкладки и ряд «Ваши сервисы» по новому списку
    }

