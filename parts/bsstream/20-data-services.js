//!part Часть 3 из 9 файла src/bsstream.js (строки 639–1172 при разделении): данные, ряды главной, «Новое и популярное», «Мои сервисы».
//!part Правьте здесь, не в src/bsstream.js; затем соберите: python tools/join.py (сверка: --check).
//!part Общие имена (S, помощники, константы) — в 00-core.js. Строки //!part в склейку не попадают.
    /* ---------- данные ---------- */

    // A UI selection owns its copy; late catalogue/provider updates cannot rewrite it.
    function selectedCardCopy(card) { return JSON.parse(JSON.stringify(card || {})); }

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
    function contCards(reportError) {
        var B = window.BSContinue, cards = [], recs = [], by = {}, skip = {};
        try { if (lsGet('bs_home_rows') === 'true' && fn(B, '_homeNews')) (B._homeNews() || []).forEach(function (c) { if (c && c.id) skip[c.id] = 1; }); } catch (e) {}
        try { cards = fn(B, '_homeContinue') ? B._homeContinue(skip, reportError) || [] : []; } catch (e) { if (reportError) throw e; }
        try { recs = fn(B, '_load') ? B._load() || [] : []; } catch (e) { recs = []; }
        for (var i = 0; i < recs.length; i++) if (recs[i] && recs[i].card && !by[recs[i].card.id]) by[recs[i].card.id] = recs[i];
        contOverview(cards);
        return cards.map(function (c) {
            var r = by[c.id], p = r && r.dur > 0 ? Math.max(0.03, Math.min(1, r.pos / r.dur)) : 0;
            if (r && r.done) p = 1;
            c.bs_progress = p;
            if (r && +r.at > 0) c.bs_vt = +r.at;                    // рейтинг в памяти «Продолжить» — того дня (vote, 00-core.js)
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
        if (c && c.bs_play) return '';                        // ролик YouTube «Нового года» — логотипа нет, название текстом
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
        if (c && c.bs_play) return cb('');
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
    /** «Продолжить историю» (bschrono.js, обзор «Хронологии» 2026-12-24 п. 10): следующий фильм франшиз, где человек
     *  досмотрел фильм, — сразу за «Продолжить просмотр». Карточки — только из кеша «Хронологии» (на главной сеть не ждём);
     *  недостающие схемы она догружает сама после показа главной (не больше 3 за запуск). Нет карточек — ряда нет. */
    function storyRow(params, screen) {
        if (!S.on || screen !== 'main') return;
        var cards = [];
        try {
            if (fn(window.BSChrono, 'storyWarm')) BSChrono.storyWarm();
            cards = fn(window.BSChrono, 'storyCards') ? BSChrono.storyCards() || [] : [];
        } catch (e) { log('ряд истории', e && e.message); cards = []; }
        if (!cards.length) return;
        return function (call) { call({ results: cards, title: T.story, bs_mark: 'story' }); };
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
            { name: 'bs_stream_story', title: T.story, index: 0, screen: ['main'], call: storyRow },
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
     *  Экран меняет только ОК на вкладке (владелец 2026-12-05); фокус на ней — только загрузка заранее; ряды сервиса — один раз за запуск (память). */
    var SVC_SRC = 'bs_stream_svc', SVC_TAB = 'bs_svc_tab', SVC_MINE = 'bs_svc_mine', CT_TABS = 'bs_stream_tabs', PICK = 'bs_stream_pick';
    var SVC_DEF = ['netflix', 'kinopoisk', 'okko', 'ny', 'sec_karaoke'], SVC_MIG2 = 'bs_svc_mig2';
    // tile — фон плитки (белый текст поверх), color — акцент (подчёркивание, значок афиши) на чёрном
    var SERVICES = [
        { id: 'netflix', name: 'Netflix', on: 'на Netflix', tile: '#7A0E12', color: '#F0262E', net: '213', prov: 8, region: 'US', chart: 'netflix' },
        { id: 'kinopoisk', name: 'Кинопоиск', on: 'на Кинопоиске', tile: '#6E3208', color: '#FF7A1A', net: '3827', prov: 117, region: 'RU', comp: '293648|119413' },
        { id: 'okko', name: 'Okko', on: 'в Okko', tile: '#3A1E78', color: '#A27BFF', net: '3871', prov: 115, region: 'RU', comp: '175169' },
        { id: 'apple', name: 'Apple TV+', on: 'на Apple TV+', tile: '#3A3A3E', color: '#E5E5EA', net: '2552', prov: 350, region: 'US', orig: '194232' },
        { id: 'hbo', name: 'HBO', on: 'на HBO', tile: '#3C1F74', color: '#B08CFF', net: '49|3186', prov: 1899, region: 'US' },
        { id: 'amazon', name: 'Prime Video', on: 'на Prime Video', tile: '#0B4566', color: '#2BB2F0', net: '1024', prov: 9, region: 'US', comp: '210099' },
        { id: 'disney', name: 'Disney+', on: 'на Disney+', tile: '#10296A', color: '#5C95FF', net: '2739', prov: 337, region: 'US' },
        { id: 'hulu', name: 'Hulu', on: 'на Hulu', tile: '#0B5530', color: '#1CE783', net: '453', prov: 15, region: 'US' },
        { id: 'paramount', name: 'Paramount+', on: 'на Paramount+', tile: '#0B3A86', color: '#4B93FF', net: '4330', prov: 2303, region: 'US' },
        { id: 'premier', name: 'Premier', on: 'на Premier', tile: '#4E4A08', color: '#F0DC2A', net: '2859', prov: 570, region: 'RU', comp: '185582|119813' },
        { id: 'wink', name: 'Wink', on: 'в Wink', tile: '#6A2A0E', color: '#FF8248', net: '5806', prov: 0, region: 'RU', comp: '224306' },
        { id: 'ivi', name: 'Иви', on: 'на Иви', tile: '#6A0E2A', color: '#F2416B', net: '3923', prov: 0, region: 'RU', comp: '144130' },
        { id: 'start', name: 'Start', on: 'на Start', tile: '#5A470A', color: '#F5C518', net: '2493', prov: 0, region: 'RU', comp: '114676|134291' },
        { id: 'kion', name: 'KION', on: 'в KION', tile: '#5A0A3A', color: '#FF4F9A', net: '4085', prov: 0, region: 'RU', comp: '294156' }
    ];
    /* Ряды вкладки сервиса (владелец 2026-12-24, вариант Б: «Топ-10 … сегодня» был неправдой — это популярность TMDB по
     * всему каталогу: у Apple TV+ «Интерстеллар» и «Титаник», у сериалов Netflix — CID 1998 года и WWE RAW). Названия —
     * только то, что ряд правда показывает: top — «Популярное на X» (популярность TMDB, без номеров), pop — «Новое на X»
     * (по дате выхода, свежие первыми, не позже сегодня), new — «Вышло за год на X» (популярное из вышедшего за 365 дней),
     * rated — «Высокий рейтинг на X». Номера на постерах и «Топ-10» — только у настоящего чарта (chart): пока он есть
     * только у Netflix — официальный недельный топ Netflix (ветка tops-data, tools/netflix_top_build.py). Чарта нет
     * (сеть, старше 14 дней) — ряд chart пустой и ядро его не рисует: первым идёт «Новое на Netflix» (по дате выхода).
     * Apple TV+ (orig): фильмы во всех рядах — только Apple Originals (with_companies 194232 «Apple Studios», проверено живыми
     * запросами TMDB 2026-12-24: F1, «Ущелье», «Тенцинг», «Убийцы цветочной луны», «Наполеон» — как в топе tv.apple.com).
     * Остальные 12 сервисов (исследование _docs/research-service-tops-2026-12-24.md: открытого чарта нет, собирать с сайтов
     * Кинопоиска, Wink, Premier запрещают их условия) — первым рядом now: сериалы «Сейчас выходит на X» (сеть, серии за
     * последние 45 дней, без новостей, реалити и ток-шоу; меньше 10 — добираем вышедшими за 18 месяцев), фильмы «Новые
     * фильмы на X» (свои студии сервиса comp за 18 месяцев; у HBO, Disney+, Hulu, Paramount+ студии нет — каталог по
     * подписке, но только вышедшее за 18 месяцев и от 50 оценок: турецкий «Recep İvedik 8» с 23 оценками был первым у Disney+ и Hulu). on — «на Кинопоиске», «в Okko» (склонение, правило 15). */
    var SVC_ROWS = ['top', 'pop', 'new', 'rated'], CHART_ROWS = ['chart', 'pop', 'top', 'new', 'rated'], NOW_ROWS = ['now', 'top', 'pop', 'rated'];
    var NOW_DAYS = 45, NOW_BACK = 548, NOW_MIN = 10, NOW_NO = 'without_genres=10763,10764,10767';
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
    /* «Новый год» (владелец 2026-12-11): вкладка рядом с сервисами; с 2.4.48 (владелец: «в мои сервисы поставить — выбрать
     * и убрать как остальное») отмечается в окне «Мои сервисы» среди подборок, у всех включена один раз (svcMigrate2). Виды — капсулой под вкладками: Фильмы · Сериалы · Музыка · Клипы. Ряды собираются сами
     * запросами TMDB discover по новогодним ключевым словам (nyPath) и обновляются как ряды сервисов (память 30 мин – 6 ч);
     * ручного списка нет. Запросы проверены живыми ответами TMDB 2026-12-11 (непустые). */
    var NY = { id: 'ny', name: 'Новый год', tile: '#0F5C3C', color: '#FF5A5F', coll: true, kinds: ['movie', 'tv', 'music', 'clip'], tagName: 'НОВЫЙ ГОД',
        rowsBy: { movie: ['ussr', 'holly', 'family', 'ru', 'fresh'], tv: ['show', 'kids', 'special'], music: ['mixru', 'concru', 'mixworld', 'concworld', 'nych'], clip: ['yru', 'yworld'] },
        titles: { ussr: 'Советская новогодняя классика', holly: 'Голливудские рождественские фильмы', family: 'Семейные фильмы и мультфильмы',
            ru: 'Русские новогодние фильмы', fresh: 'Новинки к празднику', show: 'Новогодние сериалы', kids: 'Мультсериалы и семейные сериалы',
            special: 'Спецвыпуски', concert: 'Новогодние концерты и шоу', song: 'Русские новогодние песни и огоньки', musical: 'Рождественские мюзиклы',
            nych: 'Новогодние музыкальные каналы', yru: 'Русские новогодние клипы', yworld: 'Зарубежные новогодние клипы',
            mixru: 'Русские новогодние сборники песен', mixworld: 'Зарубежные рождественские сборники', concru: 'Новогодние концерты и огоньки',
            concworld: 'Рождественские концерты', karru: 'Новогоднее караоке', karworld: 'Рождественское караоке на английском',
            'short': 'Песни и короткие музыкальные фильмы' } };
    /* Музыка и клипы «Нового года» — не из TMDB (владелец 2026-12-11: «нет клипов и музыки — в Lampa есть отдельный интерфейс»):
     * ny.json ветки ny-data (tools/ny_build.py, каждый день — workflow ny-build.yml) — клипы YouTube (поиск без ключа) и живые
     * новогодние музыкальные телеканалы из списков IPTV. Клип играет встроенный плеер YouTube Lampa (ряд — плейлистом),
     * канал — плеер Lampa по ссылке HLS. Адреса по очереди (правило 16); данные помним сутки (bs_ny_data).
     * «Музыка» — тоже только YouTube (владелец 2026-12-11: «музыка открывается как фильмы — сделать подборку как в клипах»):
     * сборники песен и концерты целиком (ny.json music.*) и каналы; рядов TMDB у «Музыки» и «Клипов» больше нет.
     * Караоке — свой экран «Караоке» (75-karaoke.js); вид «Караоке» во вкладке «Новый год» убран в 2.4.48 (владелец: «дубль»). */
    var NY_DATA_ROWS = { nych: 'ch', yru: 'ru', yworld: 'world', mixru: 'music.mix_ru', mixworld: 'music.mix_world', concru: 'music.conc_ru',
        concworld: 'music.conc_world' }, NY_KEY = 'bs_ny_data', NY_TTL = 86400000;
    var NY_URLS = ['https://raw.githubusercontent.com/sunic007/lampa-samsung/ny-data/ny.json', 'https://cdn.jsdelivr.net/gh/sunic007/lampa-samsung@ny-data/ny.json',
        'https://fastly.jsdelivr.net/gh/sunic007/lampa-samsung@ny-data/ny.json', 'https://sunic.stream/gh/sunic007/lampa-samsung@ny-data/ny.json'];
    function nyRead() { var j = null; try { j = JSON.parse(lsGet(NY_KEY) || 'null'); } catch (e) { j = null; } return j && j.d && typeof j.d === 'object' ? j : null; }
    /** ny.json: из памяти (не старше суток) или по адресам по очереди; cb(данные или null) — ровно один раз. */
    function nyData(cb) {
        var c = nyRead(), wait = S.nyWait || (S.nyWait = []);
        // данные прежней версии (без «Музыки» и «Караоке», 2.4.43–44) — устаревшие: ряды были бы пустыми до суток
        if (c && c.d.music && c.d.karaoke && Date.now() - (+c.t || 0) < NY_TTL && Date.now() >= (+c.t || 0)) return cb(c.d);
        wait.push(cb);
        if (wait.length > 1) return;
        var fin = function (d) {
            var l = S.nyWait || []; S.nyWait = [];
            if (d) { try { window.localStorage.setItem(NY_KEY, JSON.stringify({ t: Date.now(), d: d })); } catch (e) {} }
            else if (c) d = c.d;                                   // сеть не ответила — вчерашние данные лучше пустых
            for (var i = 0; i < l.length; i++) { try { l[i](d || null); } catch (e) { log('новый год', e && e.message); } }
        };
        var go = function (i) {
            if (i >= NY_URLS.length) return fin(null);
            var x = new XMLHttpRequest(), done = false, end = function (d) { if (done) return; done = true; clearTimeout(t); if (d) fin(d); else go(i + 1); };
            var t = setTimeout(function () { try { x.abort(); } catch (e) {} end(null); }, NET_MS);
            try {
                x.open('GET', NY_URLS[i], true);
                x.onreadystatechange = function () {
                    if (x.readyState !== 4) return;
                    var d = null;
                    try { d = x.status === 200 ? JSON.parse(x.responseText) : null; } catch (e) { d = null; }
                    end(d && d.clips && typeof d.clips === 'object' ? d : null);
                };
                x.send();
            } catch (e) { end(null); }
        };
        go(0);
    }
    var NY_ID = /^[\w-]{11}$/, NY_URL = /^https?:\/\/[^\s"'()<>\\]+$/;
    function nyYt(id) { return 'https://www.youtube.com/watch?v=' + id; }
    /** Ряд из ny.json: плитки с картинкой; ОК — плеер Lampa (клипы — плейлист ряда с выбранного). */
    function nyDataRow(row, cb) {
        nyData(function (d) {
            var key = NY_DATA_ROWS[row] || '', out = [], list = [], i, x;
            if (!key) return cb([]);
            var dot = key.indexOf('.'), grp = dot > 0 ? d && d[key.slice(0, dot)] : null;
            var src = !d ? [] : key === 'ch' ? d.ch : dot > 0 ? grp && typeof grp === 'object' && grp[key.slice(dot + 1)] : d.clips && d.clips[key];
            if (!isArr(src)) src = [];
            for (i = 0; i < src.length && out.length < 40; i++) {
                x = src[i];
                if (key === 'ch') {
                    if (!x || !NY_URL.test(x.u || '') || !x.n) continue;
                    out.push(nyTile(String(x.n), NY_URL.test(x.l || '') ? x.l : '', { title: String(x.n), url: x.u }, null, 'ch'));
                } else {
                    if (!x || !NY_ID.test(x.id || '') || !x.t) continue;
                    var it = { title: String(x.t), url: nyYt(x.id), youtube: true };
                    list.push(it);
                    out.push(nyTile(String(x.t), 'https://i.ytimg.com/vi/' + x.id + '/mqdefault.jpg', it, list, 'clip', nyAbout(x, it, list)));
                }
            }
            cb(out);
        });
    }
    function nyTile(name, img, play, list, kind, ab) {
        var t = svcTileItem('ny', name, function () { nyPlay(play, list); }, '#0F3A2A');
        t.bs_tile_img = img;
        t.bs_tile_kind = kind;
        if (ab) t.bs_about = ab;
        return t;
    }
    /** Длительность ролика: «4 мин», «1 ч 25 мин». */
    function nyDur(sec) {
        var m = Math.round((+sec || 0) / 60), hh = Math.floor(m / 60);
        if (m < 1) return '';
        return hh ? hh + ' ч' + (m % 60 ? ' ' + (m % 60) + ' мин' : '') : m + ' мин';
    }
    /** Сведения ролика для афиши и строки над рядами (как у фильма): кадр YouTube, канал, длительность. card.bs_play —
     *  «Смотреть» включает ролик сразу (карточки фильма у ролика нет; 30-home: watch / openFull / trailerOpen). */
    function nyAbout(x, it, list) {
        var meta = [{ t: 'YouTube' }], dur = nyDur(x.d);
        if (dur) meta.push({ t: dur });
        return { title: it.title, descr: x.ch ? 'Канал: ' + String(x.ch) : '', img: 'https://i.ytimg.com/vi/' + x.id + '/maxresdefault.jpg',
            card: { title: it.title, bs_play: function () { nyPlay(it, list); } }, tv: false, rank: null, meta: meta, label: '' };
    }
    function nyPlay(it, list) {
        try { karWarmOff(); } catch (e) {}                          // прогрев «Караоке» ещё идёт — второй плеер YouTube не нужен
        try {
            var P = Lampa.Player;
            P.play({ title: it.title, url: it.url, youtube: it.youtube });
            if (list && list.length > 1 && fn(P, 'playlist')) P.playlist(list.slice(list.indexOf(it)).concat(list.slice(0, list.indexOf(it))));
        } catch (e) { log('новый год', e && e.message); try { Lampa.Noty.show('Не удалось включить'); } catch (x) {} }
    }
    var KIND_NAME = { tv: 'Сериалы', movie: 'Фильмы', music: 'Музыка', clip: 'Клипы', karaoke: 'Караоке' };
    var ALL_SVC = SERVICES.concat(COLLS, [NY]), SVC_MIG = 'bs_svc_mig1';
    /* Логотипы сервисов (окно «Мои сервисы», вариант A — владелец 2026-12-05) — logo_path сетей TMDB, не в
     * репозитории: грузятся при показе через Lampa.Api.img (w300) — как постеры, с прокси TMDB человека. Логотип белый
     * (CSS-фильтр), у Иви — своя плашка (plate). wide — длинный логотип (шире поле). Пока логотип грузится или не
     * загрузился — на его месте название текстом (то же место, ничего не прыгает). */
    var SVC_LOGO = { netflix: '/wwemzKWzjKYJFfCeiB57q3r4Bcm.png', kinopoisk: '/dvC56dxf4I2ghZwniRFBlpHBZJ0.png', okko: '/pMy0zJmwHTsmR2mxLd4ifkOSq6h.png',
        apple: '/bngHRFi794mnMq34gfVcm9nDxN1.png', hbo: '/tuomPhY2UtuPTqqFnKMVHvSb724.png', amazon: '/w7HfLNm9CWwRmAMU58udl2L7We7.png',
        disney: '/1edZOYAfoyZyZ3rklNSiUpXX30Q.png', hulu: '/pqUTCleNUiTLAVlelGxUgWn1ELh.png', paramount: '/fi83B1oztoS47xxcemFdPMhIzK.png',
        premier: '/4DiR7PslgAChddmMiICeF6knwnW.png', wink: '/nMd8AApGO1w0uCLx4JiKnlcFYTM.png', ivi: '/oji1XHaTzRyLaXJoR2EWHizZkJS.png',
        start: '/4WexbzcfwxtGtnhvAoHWhKrA1jt.png', kion: '/iMenrHI1yGe7xbND6aQSOviB5Sz.png' };
    (function () {
        for (var i = 0; i < SERVICES.length; i++) SERVICES[i].logo = SVC_LOGO[SERVICES[i].id] || '';
        svcById('ivi').plate = true;
        svcById('kinopoisk').wide = svcById('paramount').wide = svcById('premier').wide = true;
    })();
    function svcLogoUrl(s) { return s && s.logo ? img(s.logo, 'w300') : ''; }
    /** Логотип сервиса s в плитку t (поверх названия-заглушки): загрузился — у плитки класс on; не загрузился — картинку
     *  убираем, остаётся название. cls — класс картинки. */
    function svcLogo(t, s, cls, on, wait) {
        var url = svcLogoUrl(s);
        if (!t || !url) return null;
        var im = document.createElement('img'), timer = 0;
        im.className = cls + (s.plate ? ' ' + cls + '--plate' : '') + (s.wide ? ' ' + cls + '--wide' : '');
        im.setAttribute('alt', '');
        /* владелец 2026-12-10: «при открытии меняются лого — сделать статично». Название-заглушку прячем (класс wait), пока
         * логотип грузится: обычно он уже в памяти (svcLogoWarm) и встаёт сразу; не пришёл за SVC_LOGO_WAIT — название */
        var shown = function () { clearTimeout(timer); if (wait) $(t).removeClass(wait); };
        im.onerror = function () { im.onload = im.onerror = null; $(t).removeClass(on); if (im.parentNode) im.parentNode.removeChild(im); shown(); };
        im.onload = function () { if (!im.naturalWidth) return im.onerror && im.onerror(); im.onload = im.onerror = null; $(t).addClass(on); shown(); };
        t.appendChild(im);
        im.src = url;
        if (im.complete && im.naturalWidth) im.onload();               // из памяти — сразу, без кадра с названием
        else if (wait && im.onload) { $(t).addClass(wait); timer = setTimeout(shown, SVC_LOGO_WAIT); }
        return im;
    }
    /** Логотипы окна «Мои сервисы» — заранее в память (14 картинок w300 по 2–6 КБ), раз за запуск: окно открывается уже с ними.
     *  Через общую очередь картинок главной (artQueue) самым низким приоритетом (idle) — по одной, когда постерам и афише очередь
     *  не нужна (тестер 2.4.68: 14 new Image() разом через 4 с после главной — 14–16 запросов одновременно при пределе 4). */
    var SVC_LOGO_WAIT = 1500, SVC_LOGO_PRI = 1e6;
    function svcLogoWarm() {
        if (S.svcLogoWarm) return;
        var keep = S.svcLogoWarm = [];
        var one = function (url) {
            var im = new Image();
            keep.push(im);                                           // держим ссылку — картинка остаётся в памяти браузера
            if (!fn(im, 'addEventListener') || !fn(im, 'removeAttribute')) { im.src = url; return; }
            // «Стрим» выключили (artOff) — недогруженное забываем: включат снова — начнём заново
            var j = artQueue([im], function () { im.src = url; }, SVC_LOGO_PRI, false, null);
            j.idle = true;                                           // по одному и только пока очередь пуста; постеру уступает сразу
            j.suspend = function () { if (S.svcLogoWarm === keep) S.svcLogoWarm = null; };
        };
        for (var i = 0; i < SERVICES.length; i++) if (svcLogoUrl(SERVICES[i])) one(svcLogoUrl(SERVICES[i]));
    }
    /* «Разделы Lampa» в окне «Мои сервисы» (владелец 2026-12-05): отмеченный раздел — вкладка главной после сервисов, ОК на
     * ней открывает сам раздел (главная остаётся главной). Раздел показываем, только если он есть на этом ТВ при открытии
     * окна и при постройке строки вкладок: пункт меню Lampa (act — data-action; text — подпись у пунктов плагинов без
     * data-action), компонент плагина (comp) или свой модуль (has / go). Отмеченный раздел, которого на ТВ нет, — молча
     * не показываем (из моих не удаляем: плагин может загрузиться позже). */
    var SEC_ICO = {
        tv: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="13" width="38" height="26" rx="4"/><path d="M17 5l7 8 7-8M17 44h14"/></svg>',
        radio: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="17" width="38" height="24" rx="4"/><path d="M12 17L34 6"/><circle cx="31" cy="29" r="6"/><path d="M11 25h8M11 31h8"/></svg>',
        music: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 36V9l22-4v27"/><circle cx="12" cy="36" r="6"/><circle cx="34" cy="32" r="6"/></svg>',
        sport: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="24" cy="24" r="18"/><path d="M24 15l8 6-3 10H19l-3-10z"/><path d="M24 6v9M32 21l9-3M29 31l5 8M19 31l-5 8M16 21l-9-3"/></svg>',
        cartoon: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="24" cy="26" r="16"/><circle cx="11" cy="10" r="6"/><circle cx="37" cy="10" r="6"/><circle cx="18" cy="24" r="1.5" fill="currentColor"/><circle cx="30" cy="24" r="1.5" fill="currentColor"/><path d="M18 32c3 3 9 3 12 0"/></svg>',
        hd: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="10" width="40" height="28" rx="5"/><path d="M12 18v12M20 18v12M12 24h8M27 18v12h4a6 6 0 0 0 0-12z"/></svg>',
        torrent: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 6v16a14 14 0 0 0 28 0V6h-8v16a6 6 0 0 1-12 0V6z"/><path d="M10 14h8M30 14h8"/></svg>',
        crescent: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M27 8a16 16 0 1 0 0 32 13 13 0 1 1 0-32z"/><path d="M35 18l1.8 4.2 4.5.3-3.5 2.9 1.1 4.4-3.9-2.4-3.9 2.4 1.1-4.4-3.5-2.9 4.5-.3z" fill="currentColor" stroke-width="1"/></svg>',
        fan: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M24 40L6 20a26 26 0 0 1 36 0z"/><path d="M24 40L15 13M24 40V10M24 40l9-27"/></svg>',
        sakura: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M24 22c-6-5-6-13 0-16 6 3 6 11 0 16zM26 24c5-6 13-6 16 0-3 6-11 6-16 0zM24 26c6 5 6 13 0 16-6-3-6-11 0-16zM22 24c-5 6-13 6-16 0 3-6 11-6 16 0z"/><circle cx="24" cy="24" r="2" fill="currentColor"/></svg>',
        tree: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M24 5l8 11h-5l9 12h-6l9 11H9l9-11h-6l9-12h-5z"/><path d="M24 39v5"/></svg>',
        // «Лото»: бочонок с номером
        keg: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 8h20c3 5 4 11 4 16s-1 11-4 16H14c-3-5-4-11-4-16s1-11 4-16z"/><path d="M11 16h26M11 32h26"/><path d="M21 21l3-2v10"/></svg>',
        mic: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><rect x="18" y="6" width="12" height="22" rx="6"/><path d="M10 22a14 14 0 0 0 28 0M24 36v6"/></svg>',
        // «YouTube» с переводом: экран с «речью» — свой значок, не знак YouTube
        play: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="8" width="38" height="26" rx="5"/><path d="M21 15v12l10-6z"/><path d="M14 42h20"/></svg>',
        check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>'
    };
    var COLL_ICO = { tr: 'crescent', dorama: 'fan', anime: 'sakura', ny: 'tree' };
    // «Телеканалы» и «Музыка» идут в плеере IPTV ядра (BSTv.start без него пункт не ставит) — нет его, нет и разделов
    function bsTv() { var B = window.BSTv, ok = false; try { ok = !!Lampa.Player && fn(Lampa.Player, 'iptv'); } catch (e) {} return ok && B && fn(B, 'open') ? B : null; }
    /* «Викторина» — только там, где телефоны правда могут войти в игру (владелец 2026-12-31: «не хочу, чтобы кто не установил
     * через твой инсталлер, а ты обновил, а там есть викторина, но они не могут подключиться»). Игроки входят через службу ТВ
     * (service/service.js v7+ и её страница service/quiz.html), а служба приходит только с пакетом .wgt: обновление модулей
     * с GitHub (update.js) меняет JS, но не службу. Поэтому решает версия УСТАНОВЛЕННОГО пакета — tizen…appInfo.version (её
     * же читает update.js; BS_REMOTE_VERSION и BS_PACKAGE_VERSION — версия модулей, не пакета), и только НАШЕГО пакета —
     * id приложения <packageId>.Lampa (quizOurApp: src/config.xml — 0SG81L944p.Lampa, пакеты владельца собраны с тем же
     * config.xml; TV Installer может поставить пакет под другим id — тогда <новый>.Lampa, и служба при нём):
     *  • наш пакет 2.4.99 и новее — служба v7 (публичный пакет 2.4.99; с новым кодом ТВ совместима — tests/browser-smoke.mjs
     *    --quiz-only на service.js и quiz.html тега v2.4.99) или v8 (пакеты владельца и 2.4.100) — «Викторина» видна, и в
     *    первый же запуск после обновления модулей (решение синхронное — без позднего появления);
     *  • пакет старее (служба v6 без игры), нет tizen.application (браузер, сайт, MSX), Android-плагин (BS_ANDROID — и когда
     *    плагин поставлен в чужую Lampa на ТВ Samsung со своей версией), страница сайта sunic.stream/lampa (BS_SITE_VERSION
     *    из .github/msx/site/lampa/index.php — и внутри чужого приложения Tizen: модуль TizenBrew, чужой .wgt с адресом
     *    сайта), любое чужое приложение Tizen (id приложения не <packageId>.Lampa: его версия — не версия нашего пакета) —
     *    не видна.
     * Решается сразу, когда строятся вкладки: без запросов и ожидания (правило 25); удачное чтение Tizen — одно за запуск.
     * Вызов Tizen бросил — не видна, но сбой не запоминаем (разовый сбой не прячет её до перезапуска и на ТВ владельца):
     * следующая постройка вкладок спросит снова, всего не больше QZ_GATE_TRY раз за запуск. Не видна — нет вида в капсуле
     * «Нового года» (tabsBar), нет раздела sec_quiz (и сохранённого в «Моих сервисах»), ядро не открывает её первым экраном
     * запуска (QuizComp, 30-home.js).
     * Выключатель для проверок и поддержки — localStorage bs_quiz_gate: 'show' — видна везде (и первым экраном),
     * 'hide' — не видна нигде; иное значение или нет — как выше. */
    var QZ_GATE = 'bs_quiz_gate', QZ_GATE_PKG = 2004099, QZ_GATE_TRY = 5, qzPkg = -1, qzPkgBad = 0;
    /** Наш ли пакет .wgt: id приложения — packageId + '.Lampa' (src/config.xml: 0SG81L944p.Lampa в пакете 0SG81L944p).
     *  С 0SG81L944p не сравниваем (ревью 2, R1-1): TV Installer с 2.3.14 при отказе ТВ [118, -22] и без приложения с прежним
     *  id ставит тот же пакет под случайным id из 10 знаков (WidgetInstaller retryWithNewId, PackageIdRenamer) — меняет
     *  0SG81L944p в config.xml везде, одинаково: id приложения <новый>.Lampa, служба <новый>.LampaService (её id bstg.js svcId
     *  и service.js берут из appInfo) — служба там есть, телефоны входят. Чужое приложение Tizen (XYZ.Other), appInfo без
     *  packageId или без id — не наш. */
    function quizOurApp(a) { var p = a && a.packageId; return typeof p === 'string' && p !== '' && a.id === p + '.Lampa'; }
    /** Версия установленного пакета .wgt числом (2.4.99 → 2004099, как num() в update.js); 0 — нет Tizen (браузер, MSX,
     *  Android), не наш пакет (quizOurApp) или нет версии — это запоминаем до перезапуска. Вызов Tizen бросил —
     *  0 без запоминания (не больше QZ_GATE_TRY попыток за запуск). */
    function quizPkgNum() {
        var a = null, m = null;
        if (qzPkg >= 0) return qzPkg;
        try {
            if (typeof tizen === 'undefined' || !tizen || !tizen.application) { qzPkg = 0; return 0; }   // не приложение Tizen
            a = tizen.application.getCurrentApplication().appInfo;
        } catch (e) {
            if (++qzPkgBad >= QZ_GATE_TRY) qzPkg = 0;
            return 0;
        }
        try { if (quizOurApp(a)) m = /(\d+)\.(\d+)\.(\d+)/.exec(String(a.version || '')); } catch (e) { m = null; }
        qzPkg = m ? +m[1] * 1e6 + +m[2] * 1e3 + +m[3] : 0;
        return qzPkg;
    }
    /** «Викторина» на этом устройстве: вид в «Новом годе», раздел, экран первым при запуске. Не бросает. */
    function quizGate() {
        var o = lsGet(QZ_GATE);
        if (o === 'show') return true;
        if (o === 'hide') return false;
        try { if (window.BS_ANDROID || window.BS_SITE_VERSION) return false; } catch (e) { return false; }
        return quizPkgNum() >= QZ_GATE_PKG;
    }
    var SECS = [
        { id: 'sec_tv', name: 'Телеканалы', ico: 'tv', color: '#4FA3FF', has: function () { return !!bsTv(); }, go: function () { bsTv().open(); } },
        { id: 'sec_radio', name: 'Радио', ico: 'radio', color: '#FFB547', act: ['radio'], text: 'Радио', comp: 'radio' },
        // «Музыка» — музыкальные телеканалы (наш список IPTV music, bsfeatures.js) сразу в плеере «Телеканалов»
        { id: 'sec_music', name: 'Музыка', ico: 'music', color: '#FF6FB1', has: function () { var B = bsTv(); return !!B && fn(B, 'openOur') && fn(B, 'hasOur') && B.hasOur('music'); },
            go: function () { bsTv().openOur('music'); } },
        { id: 'sec_sport', name: 'Спорт', ico: 'sport', color: '#5BE08A', act: ['cub_sport', 'sport'], text: 'Спорт', comp: 'cub_sport' },
        { id: 'sec_cartoon', name: 'Мультфильмы', ico: 'cartoon', color: '#FFD84A', act: ['cartoon'] },
        { id: 'sec_relise', name: 'Релизы', ico: 'hd', color: '#9AA8FF', act: ['relise'] },
        { id: 'sec_mytorrents', name: 'Торренты', ico: 'torrent', color: '#C7A2FF', act: ['mytorrents'] },
        // «Караоке» (владелец 2026-12-11) — вкладкой сразу после «Нового года»; с 2.4.48 отмечается в «Мои сервисы», как всё
        { id: 'sec_karaoke', name: 'Караоке', ico: 'mic', color: '#FF5A5F', tile: '#8C1D2B', own: true, has: function () { return true; }, go: karOpen },
        // «Викторина» (владелец 2026-12-30, 78-quiz.js): игроки с телефонов по Wi-Fi — тоже в капсуле видов «Нового года» (sub:quiz);
        // только где телефоны могут войти (quizGate): иначе раздела нет и там, где его сохранили в «Моих сервисах»
        { id: 'sec_quiz', name: 'Викторина', ico: 'tree', color: '#FFD43B', tile: '#0F5C3C', own: true, has: function () { return quizGate(); }, go: quizOpen },
        // «Лото Деда Мороза» (владелец 2026-12-31, 79-loto.js): без телефонов — где есть пульт или клавиатура (ТВ, приставка, компьютер;
        // на телефоне и планшете играть нечем — нет, lotoOn); выключатель bs_loto = 'false'
        { id: 'sec_loto', name: 'Лото', ico: 'keg', color: '#FF8A7A', tile: '#7A1F3D', own: true, has: function () { return lotoOn(); }, go: lotoOpen },
        // «YouTube» с переводом (владелец 2026-12-16, 76-youtube.js) — только на ТВ Samsung (ytAvail); без него
        // раздела нет ни во вкладках, ни в «Мои сервисы»
        { id: 'sec_youtube', name: 'YouTube', ico: 'play', color: '#7AA7FF', tile: '#1F3A6E', own: true, has: function () { return ytAvail(); }, go: function () { ytOpen(); } }
    ];
    /* Разделы плагинов (владелец 2026-12-13: «в самой лампе что-то добавляешь — в мои сервисы раздела Lampa не добавляется»):
     * любой пункт меню Lampa, который поставил плагин (Настройки Lampa → Расширения), — тоже раздел. Не берём пункты ядра,
     * наши (bs_…) и те, у которых уже есть свой раздел, сервис или подборка с тем же названием. id: по data-action
     * (sec_a_<действие>), у пункта без него — по подписи (sec_t_<хеш>); пункта сейчас нет — раздел не показываем, из моих
     * не удаляем (плагин может загрузиться позже). Цвет — из палитры по id, значок — копия значка пункта меню. */
    var SEC_CORE = ['main', 'feed', 'movie', 'cartoon', 'tv', 'myperson', 'catalog', 'filter', 'relise', 'anime', 'favorite', 'history',
        'subscribes', 'timetable', 'mytorrents', 'settings', 'about', 'console', 'edit', 'achievements'];   // achievements — ядро 3.5.3 (CUB)
    var SEC_PAL = ['#4FA3FF', '#FFB547', '#FF6FB1', '#5BE08A', '#9AA8FF', '#C7A2FF', '#4FD6D0', '#FF8A5B'];
    var SEC_DYN = {};
    function secTrim(s) { return String(s || '').replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, ''); }
    function secHash(s) { var h = 5381, i; for (i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36); }
    // подпись — только из .menu__text (не весь пункт: в значке бывает свой текст); без неё пункт без data-action не берём
    function secText(el) { var t = el && el.querySelector ? el.querySelector('.menu__text') : null; return secTrim(t ? t.textContent : ''); }
    function secDynId(el) {
        var a = el.getAttribute ? el.getAttribute('data-action') : '', tx = secText(el);
        if (a) return /^[\w-]{1,40}$/.test(a) ? 'sec_a_' + a : 'sec_t_' + secHash('a:' + a);
        return tx ? 'sec_t_' + secHash(tx) : '';
    }
    function secDyn(id) {
        var c = SEC_DYN[id], m, n;
        if (c) return c;
        if (!/^sec_[at]_[\w-]+$/.test(id)) return null;
        m = 0; for (n = 0; n < id.length; n++) m = (m + id.charCodeAt(n)) % SEC_PAL.length;
        return (SEC_DYN[id] = { id: id, name: '', dyn: true, color: SEC_PAL[m] });
    }
    var SEC_DYN_MAX = 15;                                            // вместе с нашими — не больше трёх рядов окна (окно без прокрутки)
    function secNames() {
        var names = {};
        SECS.concat(ALL_SVC).forEach(function (x) { names[String(x.name || '').toLowerCase()] = 1; if (x.text) names[x.text.toLowerCase()] = 1; if (x.tab) names[String(x.tab).toLowerCase()] = 1; });
        return names;
    }
    /** Пункт меню — свой раздел плагина: виден в меню (скрытые человеком в редакторе меню и наш скрытый «IPTV» — нет), не ядро,
     *  не наш, нет раздела, сервиса или подборки с таким названием. Один и тот же отбор — для окна и для вкладок (ревью 2.4.59). */
    function secDynOk(el, names) {
        var a = el.getAttribute ? el.getAttribute('data-action') || '' : '', tx = secText(el).toLowerCase();
        if (!tx || hasCls(el, 'hidden') || hasCls(el, 'hide') || SEC_CORE.indexOf(a) >= 0 || /^bs_/.test(a) || names[tx]) return false;
        for (var i = 0; i < SECS.length; i++) if (SECS[i].act && SECS[i].act.indexOf(a) >= 0) return false;
        return true;
    }
    /** Пункты меню — разделы плагинов: [{c, el}] (узел меню не храним: меню могут перестроить). */
    function secDynScan() {
        var out = [], seen = {}, names = secNames(), all, i, id, c;
        try { all = $('.menu .menu__item'); } catch (e) { all = []; }
        for (i = 0; i < all.length; i++) {
            if (!secDynOk(all[i], names)) continue;
            id = secDynId(all[i]);
            if (!id || seen[id]) continue;
            seen[id] = 1;
            c = secDyn(id);
            c.name = secText(all[i]);
            out.push({ c: c, el: all[i] });
        }
        return out;
    }
    /** Пункт меню раздела плагина сейчас (или null); заодно обновляет его название. */
    function secDynItem(c) {
        var l = secDynScan(), i;
        for (i = 0; i < l.length; i++) if (l[i].c === c) return l[i].el;
        return null;
    }
    function secDynList() { return secDynScan().map(function (x) { return x.c; }); }
    function secById(id) { for (var i = 0; i < SECS.length; i++) if (SECS[i].id === id) return SECS[i]; return typeof id === 'string' ? secDyn(id) : null; }
    function svcIsSection(id) { return !!secById(id); }
    /** Пункт меню Lampa раздела: по data-action, у пунктов плагинов без него — по подписи. */
    function secItem(c) {
        var i, el, all;
        if (c && c.dyn) return secDynItem(c);
        try {
            for (i = 0; c.act && i < c.act.length; i++) {
                el = $('.menu .menu__item[data-action="' + c.act[i] + '"]');
                if (el.length) return el[0];
            }
            if (!c.text) return null;
            all = $('.menu .menu__item');
            for (i = 0; i < all.length; i++) {
                el = all[i].querySelector ? all[i].querySelector('.menu__text') : null;
                if (el && String(el.textContent || '').replace(/^\s+|\s+$/g, '') === c.text) return all[i];
            }
        } catch (e) {}
        return null;
    }
    function secComp(c) { try { return !!c.comp && !!(Lampa.Component && fn(Lampa.Component, 'get') && Lampa.Component.get(c.comp)); } catch (e) { return false; } }
    /** Раздел есть на этом ТВ сейчас. */
    function secAvail(c) {
        if (!c) return false;
        if (c.has) { try { return !!c.has(); } catch (e) { return false; } }
        return !!secItem(c) || secComp(c);
    }
    function secList() { var out = []; for (var i = 0; i < SECS.length; i++) if (secAvail(SECS[i])) out.push(SECS[i]); return out.concat(secDynList()).slice(0, SEC_DYN_MAX + 1); }
    /** ОК на вкладке раздела: свой модуль, пункт меню Lampa (как ОК на нём — его ловят и ядро, и плагин) или экран компонента. */
    function secOpen(id) {
        var c = secById(id), it;
        if (!c || !secAvail(c)) { try { Lampa.Noty.show(c && c.name ? 'Раздела «' + karEsc(c.name) + '» на этом ТВ нет' : 'Этого раздела на ТВ сейчас нет'); } catch (e) {} return; }
        try {
            if (c.go) return c.go();
            it = secItem(c);
            if (it) return press(it);
            Lampa.Activity.push({ url: '', title: c.name, component: c.comp, page: 1 });
        } catch (e) { log('раздел', e && e.message); }
    }

    /** Экран раздела, с которого уже ушли «Назад», пульт не берёт. Ядро уничтожает экран через 200 мс после «Назад», а до
     *  того он считается запущенным: его данные, пришедшие в эти 200 мс, зовут activity.toggle() — пульт уходил экрану,
     *  которого уже нет, и на главной фокус пропадал (тестер 2.4.25: ОК и сразу «Назад» на «Релизах»). */
    function secGuard(o) {
        var a = o && o.activity, tg;
        if (!a || a.bsGuard || !fn(a, 'toggle')) return;
        a.bsGuard = true;
        tg = a.toggle;
        a.toggle = function () {
            var cur = null;
            try { cur = Lampa.Activity.active(); } catch (e) {}
            if (cur && cur !== o) return;
            return tg.apply(this, arguments);
        };
    }

    /* ---------- строка вкладок на экране раздела (владелец 2026-12-16: «захожу в раздел "В качестве" — потом пропадают
     *  вкладки все, и не только тут») ----------
     *  Раздел Lampa (пункт меню плагина, «Релизы», «Спорт»…) открывает свой экран поверх главной. На нём — то же меню сверху
     *  с выбранным «Для вас» и под ним строка вкладок главной с выбранной вкладкой этого раздела: вверх с экрана — на строку,
     *  влево / вправо — по вкладкам, ОК — как на главной: сервис или «Всё» — назад на главную, на эту вкладку; другой раздел —
     *  вместо этого экрана (назад на главную и сразу его экран: история не копится); «Назад» — на главную, на вкладку раздела.
     *  Строка — одна на весь «Стрим» (#bs-sec-tabs у body, как меню сверху), только пока этот экран в работе: открыли поверх
     *  карточку, поиск, другой экран — строку убираем (вернулись — ставим снова), экран закрыт — убираем; слушатели — у её
     *  вкладок (уходят с ней), таймеров нет. Экран раздела помечаем при его создании (bs_sec, 'init'): ОК на вкладке
     *  раздела — следующий экран поверх этой главной за SB_WAIT мс (пункт плагина может открыть экран не сразу). Свои экраны
     *  во весь экран («Караоке», «YouTube») и окна поверх главной («Телеканалы», «Музыка») — без строки, как раньше.
     *  Пометка сохраняется с экраном (Lampa: «последний экран» при запуске) — поэтому строка только если прямо под экраном —
     *  главная со вкладками (после перезапуска её нет — строки нет). */
    // SB_LEFT — отступ строки слева, как у строки главной (поле меню Lampa 1.8em + отступ строки 2.4em); SB_H — место под меню
    // и строкой (строка кончается на ~8.4em) с зазором — экран раздела начинается ниже
    var CT_STABS = 'bs_stream_sectabs', SB_ID = 'bs-sec-tabs', SB_WAIT = 2000, SB_LEFT = 4.2, SB_H = 9.2;
    var SB = { el: null, tabs: null, act: null, id: '', last: null, prev: '', want: null, fit: [] };
    /** ОК на вкладке раздела id (с главной home): следующий экран поверх неё — экран раздела. '' — не ждём. */
    function secWant(id, home) { SB.want = id && home ? { id: id, home: home, at: Date.now(), armed: false } : null; }
    /** Человек нажал ОК на чём-то ещё (карточка, пункт меню) после ОК на вкладке раздела: экран раздела больше не ждём
     *  (иначе за SB_WAIT мс пометили бы чужой экран). Нажатие самого пункта раздела (secOpen) — до armed, его не считаем. */
    function secWantDrop() { if (SB.want && SB.want.armed) SB.want = null; }
    /** Экран создаётся ('init', до 'start'; ядро ещё не положило его в список): открыт с вкладки раздела — пометить. */
    function secMark(o) {
        var w = SB.want, a = null;
        if (!w || !o || typeof o !== 'object') return;
        SB.want = null;                                             // ждём только первый экран после ОК
        // карточка фильма и наши экраны — не экран раздела (пункт плагина ничего не открыл, а человек за эти 2 с ушёл дальше)
        if (Date.now() - w.at > SB_WAIT || o === w.home || o.component === 'full' || /^bs_/.test(String(o.component || ''))) return;
        try { a = Lampa.Activity.active(); } catch (e) {}
        if (a !== w.home) return;                                   // поверх той самой главной (не замена её и не глубже)
        o.bs_sec = w.id;
        S.tabsFocus = 'tab:' + w.id;                                // экран открылся и позже ОК (пункт плагина) — «Назад» тоже на вкладку
        secGuard(o);
    }
    /** Вкладка раздела для экрана o ('' — строки нет): помечен, сейчас верхний, под ним — главная со вкладками. */
    function secAt(o) {
        if (!o || typeof o !== 'object' || !o.bs_sec || !S.on || !TN.on) return '';
        var all = [], b, c;
        try { all = Lampa.Activity.all() || []; } catch (e) {}
        b = all.length > 1 && all[all.length - 1] === o ? all[all.length - 2] : null;
        if (!b || b.component !== 'main' || b.source === NP || b.source === MINE) return '';
        c = secById(o.bs_sec);
        return c && !c.own && !c.go ? o.bs_sec : '';
    }
    /** Экран начался / закрыт: строка — у экрана раздела, у остальных её нет. */
    function secBarSync(o) {
        var id = secAt(o);
        if (!id) return secBarOff();
        if (SB.el && SB.act === o && SB.id === id) return;
        secBarOff();
        var C = Lampa.Controller, wrap = div('bs-stabs'), on = null, bar;
        wrap.id = SB_ID;
        bar = tabsBar(id, null, '', function (box, key, text, sel, cls) {
            var t = div('bs-tab selector' + (sel ? ' bs-tab--on' : '') + (cls ? ' ' + cls : ''), box, text);
            t.setAttribute('data-tab', key);
            if (sel) on = t;
            $(t).on('hover:focus', function () { SB.last = t; tabsScroll(SB.tabs, t); })
                .on('hover:enter', function () { step('вкладки раздела', function () { secBarGo(key); }); });
            return t;
        });
        wrap.appendChild(bar);
        SB.el = wrap; SB.tabs = bar; SB.act = o; SB.id = id; SB.last = on;
        (document.body || document.documentElement).appendChild(wrap);
        bodyClass('bs-sec-on', true);
        C.add(CT_STABS, {
            toggle: function () {
                if (!SB.tabs) return C.toggle(SB.prev || 'content');
                // фокус экрана под строкой не виден, пока пульт на ней (иначе две «таблетки»)
                try { $('.activity--active .selector.focus').removeClass('focus'); } catch (e) {}
                C.collectionSet(SB.tabs);
                C.collectionFocus(SB.last || false, SB.tabs);
            },
            left: function () { secBarStep(-1); },
            right: function () { secBarStep(1); },
            up: function () { topFocus(''); },
            down: function () { C.toggle(SB.prev || 'content'); },
            back: function () { secBarBack(); }
        });
        if (on) tabsScroll(bar, on);                                // много вкладок — выбранная видна
        frame(function () { if (SB.act === o) secBarFit(); });
        try { if (Lampa.Layer && fn(Lampa.Layer, 'update')) Lampa.Layer.update(); } catch (e) {}
        topLook();
    }
    /** Списки экрана раздела (.layer--wheight: высоту им ставит ядро — окно минус шапка, а шапки нет) — не ниже экрана: от
     *  своего верха до низа окна. У экрана плагина над списком бывает своя шапка — общей поправки CSS (9.2em) мало, низ
     *  списка уходил за экран. Меряем один раз на кадре (не в нажатии) и при каждом входе на строку; снимаем в secBarOff. */
    function secBarFit() {
        var o = SB.act, root = null, els, i, top, h = window.innerHeight || 0;
        try { root = o && o.activity && fn(o.activity, 'render') ? o.activity.render(true) : null; } catch (e) { root = null; }
        if (!root || !root.querySelectorAll || !h) return;
        if (root.jquery) root = root[0];
        if (!root || !root.querySelectorAll) return;
        els = root.querySelectorAll('.layer--wheight');
        for (i = 0; i < els.length; i++) {
            top = els[i].getBoundingClientRect ? els[i].getBoundingClientRect().top : 0;
            if (!(top > 0) || top >= h) continue;
            els[i].style.maxHeight = Math.max(80, Math.round(h - top)) + 'px';
            if (SB.fit.indexOf(els[i]) < 0) SB.fit.push(els[i]);
        }
    }
    function secBarOff() {
        for (var i = 0; i < SB.fit.length; i++) SB.fit[i].style.maxHeight = '';
        SB.fit = [];
        if (!SB.el) return;
        try { $(SB.el).remove(); } catch (e) { if (SB.el.parentNode) SB.el.parentNode.removeChild(SB.el); }
        SB.el = SB.tabs = SB.act = SB.last = null;
        SB.id = SB.prev = '';
        bodyClass('bs-sec-on', false);
        topLook();
    }
    /** Пульт экрана раздела (у плагина бывает свой, не 'content'): со строки «вниз» — к нему. Зовёт и topTake на каждое
     *  переключение, пока строка стоит: окна (select, modal…), меню, шапка и сама строка — не пульт экрана. */
    function secBarPrev(name) { if (SB.el && name && name !== CT_STABS && name !== TOP && !GUARD_PASS.test(name)) SB.prev = name; }
    /** Пульт — на строку (вверх с экрана, вниз из меню сверху). prev — откуда пришли (туда вернёт «вниз»). */
    function secBarFocus(prev) {
        if (!SB.el || !SB.tabs) return false;
        secBarPrev(prev);
        secBarFit();
        Lampa.Controller.toggle(CT_STABS);
        return true;
    }
    function secBarStep(d) {
        var f = SB.last, line = f && f.parentNode, sib = line && line.querySelectorAll ? line.querySelectorAll('.bs-tab') : [], i;
        for (i = 0; i < sib.length; i++) if (sib[i] === f) break;
        var n = sib[i + d];
        if (!n || i >= sib.length) return;
        SB.last = n;
        Lampa.Controller.collectionFocus(n, SB.tabs);
    }
    /** «Назад» со строки — как с экрана раздела: на главную, фокус на вкладку раздела. */
    function secBarBack() {
        S.tabsFocus = 'tab:' + SB.id;
        Lampa.Activity.backward();
    }
    /** ОК на вкладке строки: назад на главную (фокус — на эту вкладку) и там — как ОК на ней. */
    function secBarGo(key) {
        var id = key.indexOf('tab:') === 0 ? key.slice(4) : '', A = Lampa.Activity, all = [], home, a = null;
        if (!id || !SB.act || id === SB.id) return;                // своя вкладка — ничего (как выбранная на главной)
        try { all = A.all() || []; } catch (e) {}
        home = all[all.length - 2];
        S.tabsFocus = key;
        A.backward();
        try { a = A.active(); } catch (e) {}
        if (!home || a !== home) return;                            // назад не вышло — дальше не идём
        if (id === 'mine') return svcPick();
        svcGo(id, '', key);                                          // «Всё», сервис — вкладка главной; раздел — его экран
    }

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
    function svcRowsOf(s, kind) { return s && s.rowsBy ? s.rowsBy[svcKindOf(s, kind)] || [] : s && s.rows ? s.rows : s && s.chart ? CHART_ROWS : s && s.orig ? SVC_ROWS : NOW_ROWS; }
    /** Один раз (bs_svc_mig1): у кого «Турецкие сериалы» были на полосе «Стрима» и кто ими пользовался (менял настройку пункта,
     *  открывал сетку раздела или начинал турецкий сериал) — «Турецкие сериалы» в мои сервисы. Новым — Netflix, Кинопоиск, Okko. */
    function svcMigrate() {
        svcMigrate2();
        ytMineOnce();                                               // «YouTube» — только на ТВ Samsung (76-youtube.js)
        if (lsGet(SVC_MIG)) return;
        lsSet(SVC_MIG, '1');
        if (lsGet('bs_menu_turk') === 'false') return;
        var used = lsGet('bs_menu_turk') === 'true' || !!lsGet('bs_turk_filter');
        if (!used) { try { used = !!(window.BSTurk && fn(BSTurk, '_contCards') && BSTurk._contCards().length); } catch (e) { used = false; } }
        if (!used) return;
        var mine = svcMine();
        if (mine.indexOf('tr') < 0) { mine.push('tr'); svcSave(mine); }
    }
    /** Один раз (bs_svc_mig2, 2.4.48): «Новый год» и «Караоке» стали отмечаемыми — у кого список уже сохранён, добавить их
     *  в конец (до того они были у всех всегда); потом человек снимает их, как любой сервис. */
    function svcMigrate2() {
        if (lsGet(SVC_MIG2)) return;
        lsSet(SVC_MIG2, '1');
        if (!lsGet(SVC_MINE)) return;                               // список не сохранён — по умолчанию они уже есть (SVC_DEF)
        var mine = svcMine();
        if (mine.indexOf('ny') < 0) mine.push('ny');
        if (mine.indexOf('sec_karaoke') < 0) mine.push('sec_karaoke');
        svcSave(mine);
    }
    /** Мои сервисы (порядок — порядок отметок): сервисы, подборки и разделы Lampa (sec_…); пусто или испорчено — по умолчанию
     *  Netflix, Кинопоиск, Okko. */
    function svcMine() {
        var out = [], a = null;
        try { a = JSON.parse(lsGet(SVC_MINE) || 'null'); } catch (e) { a = null; }
        if (isArr(a)) for (var i = 0; i < a.length; i++) if (typeof a[i] === 'string' && (svcById(a[i]) || secById(a[i])) && out.indexOf(a[i]) < 0) out.push(a[i]);
        return out.length ? out : SVC_DEF.slice();
    }
    /** Сохранить; хотя бы один сервис или подборка должны остаться (одни разделы Lampa — не главная: у них нет рядов) —
     *  иначе false и ничего не меняем. */
    function svcSave(list) {
        var out = [], real = 0;
        for (var i = 0; i < (list || []).length; i++) if ((svcById(list[i]) || secById(list[i])) && out.indexOf(list[i]) < 0) { out.push(list[i]); if (svcById(list[i])) real++; }
        if (!real) return false;
        lsSet(SVC_MINE, JSON.stringify(out));
        return true;
    }
    /** Отметка в окне: снять — убрать; поставить — в конец (порядок отметок). */
    function svcToggle(list, id) {
        var out = (list || []).slice(), i = out.indexOf(id);
        if (i >= 0) out.splice(i, 1); else if (svcById(id) || secById(id)) out.push(id);
        return out;
    }
    /** Запомненная вкладка: 'all' или id сервиса из моих. */
    function svcTab() { var t = lsGet(SVC_TAB), s = t && t !== 'all' ? svcById(t) : null; return s && svcMine().indexOf(t) >= 0 ? t : 'all'; }
    function svcKinds(s) { return s && s.kinds ? s.kinds : s && s.prov ? ['tv', 'movie'] : ['tv']; }
    function svcKindOf(s, k) { var ks = svcKinds(s); return ks.indexOf(k) >= 0 ? k : ks[0]; }
    /** Запрос подборки. Турецкие — запросы и фильтр bsturk.js (BSTurk._query: язык tr, без ток-шоу, реалити, новостей и
     *  мультфильмов, от 5 оценок); нет bsturk.js — такой же запрос здесь. Дорамы — ko|zh|ja|th без мультфильмов и шоу;
     *  аниме — жанр 16 + язык ja (сериалы и фильмы). */
    function svcCollPath(s, kind, row, d) {
        if (s.id === 'ny') return nyPath(kind, row, d);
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
    /** Ряды «Нового года»: новогодние ключевые слова TMDB (christmas, new year, new year's eve, santa claus, christmas eve,
     *  happy new year, christmas special). Советская классика — страна SU; голливудские — США и Британия без боевиков, ужасов,
     *  криминала и войны (иначе «Крепкий орешек» и «Бэтмен» впереди «Один дома»); музыка — жанр 10402; концерты — ключ concert
     *  и christmas вместе; клипы — музыка до 10 мин, короткие — 11–45 мин. Спецвыпуски — фильмы-спецвыпуски (TMDB не ищет
     *  отдельные серии). */
    var NY_KW = '207317%7C252123%7C613%7C1991%7C260365%7C336526%7C255088';
    function nyPath(kind, row, d) {
        var m = 'discover/movie?include_adult=false&', k = 'with_keywords=' + NY_KW + '&';
        switch (row) {
            case 'ussr': return m + k + 'with_origin_country=SU&sort_by=vote_count.desc';
            case 'holly': return m + 'with_keywords=207317%7C1991%7C260365&with_origin_country=US%7CGB&without_genres=28,80,27,53,10752&sort_by=vote_count.desc';
            case 'family': return m + k + 'with_genres=10751%7C16&vote_count.gte=50&sort_by=popularity.desc';
            case 'ru': return m + k + 'with_original_language=ru&primary_release_date.gte=1992-01-01&sort_by=vote_count.desc';
            case 'fresh': return m + k + 'primary_release_date.gte=' + d(-400) + '&primary_release_date.lte=' + d(0) + '&sort_by=popularity.desc';
            case 'show': return 'discover/tv?include_adult=false&' + k + 'without_genres=16,10762,10763,10764,10767&sort_by=popularity.desc';
            case 'kids': return 'discover/tv?include_adult=false&' + k + 'with_genres=10751%7C10762&sort_by=popularity.desc';   // семейные и детские (без жанра «анимация»: туда попадало аниме для взрослых)
            case 'special': return m + 'with_keywords=255088&sort_by=popularity.desc';
            case 'concert': return m + 'with_keywords=6029,207317&sort_by=popularity.desc';
            case 'song': return m + k + 'with_genres=10402&with_original_language=ru&sort_by=popularity.desc';
            case 'musical': return m + k + 'with_genres=10402&with_runtime.gte=60&sort_by=vote_count.desc';
            case 'clip': return m + k + 'with_genres=10402&with_runtime.lte=10&sort_by=vote_count.desc';
            default: return m + k + 'with_genres=10402&with_runtime.gte=11&with_runtime.lte=45&sort_by=popularity.desc';
        }
    }
    /** Запрос TMDB discover для ряда сервиса (без api_key / language — их добавляет svcRow). */
    function svcPath(s, kind, row) {
        var tv = kind === 'tv', ru = s.region === 'RU', B = S2(), d = function (n) { return B && fn(B, '_day') ? B._day(n) : n ? dayShift(n) : today(); };
        if (s.coll) return svcCollPath(s, kind, row, function (n) { return B && fn(B, '_day') ? B._day(n) : n ? dayShift(n) : today(); });
        var date = tv ? 'first_air_date' : 'primary_release_date';
        if (row === 'chart') return 'chart:' + s.chart + ':' + kind;     // не запрос TMDB: готовый топ (chartRow)
        var prov = 'with_watch_providers=' + s.prov + '&watch_region=' + s.region + '&with_watch_monetization_types=flatrate';
        if (row === 'now' || row === 'now2') {
            // «Сейчас выходит» / «Новые фильмы»: now2 — добор сериалов, вышедших за 18 месяцев (svcRow, если now меньше 10)
            if (tv) return 'discover/tv?include_adult=false&with_networks=' + s.net + '&' + NOW_NO + (row === 'now' ?
                '&air_date.gte=' + d(-NOW_DAYS) + '&air_date.lte=' + d(7) : '&first_air_date.gte=' + d(-NOW_BACK) + '&first_air_date.lte=' + d(0)) + '&sort_by=popularity.desc';
            return 'discover/movie?include_adult=false&' + (s.comp ? 'with_companies=' + s.comp.replace(/\|/g, '%7C') : prov + '&vote_count.gte=50') +
                '&primary_release_date.gte=' + d(-NOW_BACK) + '&primary_release_date.lte=' + d(0) + '&sort_by=popularity.desc';
        }
        // фильмы Apple TV+ — Apple Originals (студия), а не каталог по подписке (там «Интерстеллар» и «Титаник»)
        var p = 'discover/' + (tv ? 'tv' : 'movie') + '?include_adult=false&' + (tv ? 'with_networks=' + s.net : s.orig ? 'with_companies=' + s.orig : prov);
        // сериалы по популярности: без новостей, реалити и ток-шоу (у американских — и от 50 оценок): иначе у Netflix первыми
        // шли индийский CID (1998), WWE RAW и «Улица Сезам», у российских — «Дом-2» (ежедневные выпуски набирают популярность TMDB)
        if (row === 'top') return p + '&sort_by=popularity.desc' + (tv ? '&' + NOW_NO + (ru ? '' : '&vote_count.gte=50') : '');
        // «Новое на X»: по дате выхода, свежие первыми; немного оценок — чтобы не шли пустые карточки без описания
        if (row === 'pop') return p + '&sort_by=' + date + '.desc&' + date + '.lte=' + d(0) + '&vote_count.gte=' + (ru ? (tv ? 1 : 3) : 10);
        if (row === 'new') return p + '&sort_by=popularity.desc&' + date + '.gte=' + d(-365) + '&' + date + '.lte=' + d(0);
        return p + '&sort_by=vote_average.desc&vote_count.gte=' + (ru ? (tv ? 5 : 50) : (tv ? 100 : 300));
    }
    function svcTitle(s, kind, row) {
        var tv = kind === 'tv';
        if (s.titles && s.titles[row]) return s.titles[row];
        // настоящий недельный топ (Netflix публикует его по вторникам за прошлую неделю) — не «сегодня»
        if (row === 'chart') return 'Топ-10 ' + (tv ? 'сериалов ' : 'фильмов ') + s.name + ' за неделю';
        var on = s.on || 'на ' + s.name;
        if (row === 'now') return tv ? 'Сейчас выходит ' + on : 'Новые фильмы ' + on;
        return (row === 'top' ? 'Популярное ' : row === 'pop' ? 'Новое ' : row === 'new' ? 'Вышло за год ' : 'Высокий рейтинг ') + on;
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
    var SVC_STORE = 'bs_svc_rows', SVC_TTL = 6 * 3600000, SVC_SOFT = 30 * 60000, SVC_KEEP = 28, SVC_BYTES = 100000, SVC_OVER = 220;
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
        if (s && s.id === 'ny' && NY_DATA_ROWS[row]) { nyDataRow(row, function (r) { if (cb) cb(r); }); return 'ny:' + row; }
        if (row === 'chart') { chartRow(s, kind, function (r) { if (cb) cb(r); }); return svcPath(s, kind, row); }
        if (row === 'now' && kind === 'tv') {
            // сериалов с сериями за 45 дней у российских сетей в TMDB мало (3–12): меньше 10 — добираем вышедшими за 18 месяцев
            return svcRow(s, kind, 'now1', function (a) {
                if (!cb) return;
                if (a.length >= NOW_MIN) return cb(a);
                svcRow(s, kind, 'now2', function (b) {
                    var have = {}, out = [], i;
                    for (i = 0; i < a.length; i++) { have[a[i].id] = 1; out.push(a[i]); }
                    for (i = 0; i < b.length && out.length < 20; i++) if (!have[b[i].id]) { have[b[i].id] = 1; out.push(b[i]); }
                    cb(out);
                });
            }, pre);
        }
        if (row === 'now1') row = 'now';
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
                    if (s.id === 'ny' && !x.poster_path) continue;     // «Новый год»: без обложки — не карточка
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

    /* ---------- настоящий «Топ-10 Netflix за неделю» (ряд chart, владелец 2026-12-24) ----------
     *  netflix.json ветки tops-data (tools/netflix_top_build.py, каждый день — workflow tops-build.yml): официальная
     *  недельная таблица Netflix (мировая — в RU/UZ Netflix нет), названия сопоставлены с TMDB, карточки уже по-русски —
     *  ряду не нужно ни одного запроса TMDB. Адреса по очереди (правило 16), память — CHART_TTL (6 ч; сеть не ответила —
     *  прежняя копия). Неделя старше CHART_OLD (14 дней: Netflix перестал обновлять, сборка сломалась) — чарта нет, ряд
     *  пустой: на вкладке первым идёт «Новое на Netflix» (по дате выхода) — старый топ под видом нынешнего не показываем. */
    var CHART_KEY = 'bs_tops_data', CHART_TTL = 6 * 3600000, CHART_OLD = 14 * 86400000;
    // ревью Codex: ответ больше CHART_MAX знаков не разбираем (наш файл ~12 КБ), в списке смотрим не больше CHART_SCAN
    // карточек; вся цепочка адресов не ответила — CHART_BACK не спрашиваем снова (каждая смена вкладки — 4 запроса)
    var CHART_MAX = 65536, CHART_SCAN = 50, CHART_BACK = 10 * 60000, OWN = Object.prototype.hasOwnProperty;
    var CHART_URLS = ['https://raw.githubusercontent.com/sunic007/lampa-samsung/tops-data/netflix.json', 'https://cdn.jsdelivr.net/gh/sunic007/lampa-samsung@tops-data/netflix.json',
        'https://fastly.jsdelivr.net/gh/sunic007/lampa-samsung@tops-data/netflix.json', 'https://sunic.stream/gh/sunic007/lampa-samsung@tops-data/netflix.json'];
    /** Похоже на netflix.json: версия 1, неделя датой, списки фильмов и сериалов. */
    function chartOk(d) { return !!d && d.v === 1 && /^\d{4}-\d\d-\d\d$/.test(d.week || '') && isArr(d.movie) && isArr(d.tv); }
    /** Неделя чарта не старше CHART_OLD (часы ТВ ушли назад — тоже свежий: не прятать топ из-за неверных часов). */
    function chartFresh(d, now) {
        var w = String(d.week).split('-'), t = Date.UTC(+w[0], +w[1] - 1, +w[2]);
        return !isNaN(t) && (now || Date.now()) - t <= CHART_OLD;
    }
    /** Копия чарта: память модуля (localStorage мог не принять запись — полон или выключен), иначе localStorage. */
    function chartRead() {
        if (S.chartMem) return S.chartMem;
        var j = null, raw = lsGet(CHART_KEY) || '';
        try { j = raw && raw.length <= CHART_MAX * 2 ? JSON.parse(raw) : null; } catch (e) { j = null; }
        return j && chartOk(j.d) ? (S.chartMem = j) : null;
    }
    /** netflix.json: из памяти (не старше CHART_TTL) или по адресам по очереди; cb(данные или null) — ровно один раз. */
    function chartData(cb) {
        var c = chartRead(), wait = S.chartWait || (S.chartWait = []), now = Date.now(), age = c ? now - (+c.t || 0) : -1;
        if (c && age >= 0 && age < CHART_TTL) return cb(c.d);
        if (S.chartFail && now - S.chartFail >= 0 && now - S.chartFail < CHART_BACK) return cb(c ? c.d : null);   // недавно не ответил никто
        wait.push(cb);
        if (wait.length > 1) return;
        var fin = function (d) {
            var l = S.chartWait || []; S.chartWait = [];
            if (d) {
                S.chartFail = 0;
                S.chartMem = { t: Date.now(), d: d };
                try { var str = JSON.stringify(S.chartMem); if (str.length <= CHART_MAX * 2) window.localStorage.setItem(CHART_KEY, str); } catch (e) {}
            } else {
                S.chartFail = Date.now();
                if (c) d = c.d;                                    // сеть не ответила — прежняя копия (свежесть недели проверит chartRow)
            }
            for (var i = 0; i < l.length; i++) { try { l[i](d || null); } catch (e) { log('топ', e && e.message); } }
        };
        if (typeof XMLHttpRequest === 'undefined') return fin(null);
        var go = function (i) {
            if (i >= CHART_URLS.length) return fin(null);
            var x = new XMLHttpRequest(), done = false, end = function (d) { if (done) return; done = true; clearTimeout(t); if (d) fin(d); else go(i + 1); };
            var t = setTimeout(function () { try { x.abort(); } catch (e) {} end(null); }, NET_MS);
            try {
                x.open('GET', CHART_URLS[i], true);
                x.onreadystatechange = function () {
                    if (x.readyState !== 4) return;
                    var d = null, txt = x.status === 200 ? x.responseText : '';
                    try { d = typeof txt === 'string' && txt && txt.length <= CHART_MAX ? JSON.parse(txt) : null; } catch (e) { d = null; }
                    end(chartOk(d) ? d : null);
                };
                x.send();
            } catch (e) { end(null); }
        };
        go(0);
    }
    /** Место карточки в чарте Netflix (nf.r, 1–10) или 0. Номер — настоящий: не нашлась № 1 — первая карточка остаётся № 2. */
    function chartRank(x) { var r = x && x.nf && typeof x.nf === 'object' ? x.nf.r : 0; return typeof r === 'number' && r >= 1 && r <= 10 && r % 1 === 0 ? r : 0; }
    /** Ряд чарта: до 10 карточек вида kind по местам (bs_rank — место у Netflix); чарта нет или он старый — []. cb — ровно один раз,
     *  что бы ни лежало в файле (иначе partNext ядра ждёт ряд вечно). */
    function chartRow(s, kind, cb) {
        if (!s || s.chart !== 'netflix') return cb([]);
        chartData(function (d) {
            var out = [], have = {}, place = {}, B = S2();
            try {
                var src = d && chartFresh(d) ? d[kind === 'tv' ? 'tv' : 'movie'] : [];
                for (var i = 0; i < src.length && i < CHART_SCAN && out.length < 10; i++) {
                    var x = src[i], rank = chartRank(x);
                    if (!x || typeof x !== 'object' || !rank || place[rank] || typeof x.id !== 'number' || have[x.id] || typeof x.poster_path !== 'string' || !(x.title || x.name)) continue;
                    var o = {};
                    for (var k in x) if (OWN.call(x, k) && k !== 'nf') o[k] = x[k];
                    if (kind === 'tv' && !o.media_type) o.media_type = 'tv';
                    var c = B && fn(B, '_slim') ? B._slim(o) : o;
                    if (!c) continue;
                    c.bs_rank = rank;
                    have[x.id] = place[rank] = 1;
                    out.push(c);
                }
                out.sort(function (a, b) { return a.bs_rank - b.bs_rank; });
            } catch (e) { log('топ', e && e.message); out = []; }
            cb(out);
        });
    }
    /** Ряд для афиши вкладки: первый ряд; у чарта, если он пуст, — следующий ряд (иначе афиша без кадра). */
    function svcBillRow(s, kind, cb, pre) {
        var rows = svcRowsOf(s, kind);
        if (rows[0] !== 'chart' || rows.length < 2) return svcRow(s, kind, rows[0], cb, pre);
        return svcRow(s, kind, 'chart', function (r) { if (r.length) cb(r); else svcRow(s, kind, rows[1], cb, pre); }, pre);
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
        if (im.bsReady) return cb(true);
        if (im.bsUrl === url) return heroLoadNow(im, url, cb);
        artImage(im, function () { heroLoadNow(im, url, cb); }, function () { im.bsUrl = ''; im.bsLoad = null; });
    }
    function heroLoadNow(im, url, cb) {
        var fin = function (ok) {
            if (im.bsLoad !== fin) return;
            im.bsLoad = null;
            im.onload = im.onerror = null;
            if (ok) im.bsReady = true;
            else im.bsUrl = '';
            cb(ok);
        };
        im.bsLoad = fin;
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
                if (im.bsLoad !== fin) return;
                // decode() отказал: загрузку оборвали (src = '') — тогда нас уже не ждут; иначе картинка могла загрузиться
                if (im.complete && im.naturalWidth > 0) fin(true); else if (im.bsUrl === url && !im.complete) plain(); else fin(false);
            });
        } catch (e) { plain(); }
    }
    function heroFree(im) { if (!im) return; artFree(im); im.onload = im.onerror = im.bsLoad = null; im.bsReady = false; im.bsUrl = ''; try { im.src = ''; } catch (e) {} }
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
            a = billOf(r);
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
        var rows = svcRowsOf(s, k), n = mode === 'all' ? rows.length : Math.min(2, rows.length);
        for (var i = 0; i < n; i++) P.paths.push(i ? svcRow(s, k, rows[i], null, true) : svcBillRow(s, k, hero, true));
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
    /** Источник Api ядра для вкладки сервиса: params.bs_svc, params.bs_svc_kind ('tv' | 'movie'; у «Нового года» ещё 'music' | 'clip'). */
    function svcSource() {
        return {
            bsStream: true,
            clear: function () {},
            main: function (params, oncomplete, onerror) {
                var s = svcById(params && params.bs_svc), kind = svcKindOf(s, params && params.bs_svc_kind);
                if (!s) { onerror(); return function () {}; }
                var parts = svcRowsOf(s, kind).map(function (row) {
                    // номера на постерах (bs_mark top) — только у настоящего чарта
                    return function (call) { svcRow(s, kind, row, function (r) { call({ results: r, title: svcTitle(s, kind, row), bs_mark: row === 'chart' ? 'top' : s.id === 'ny' && NY_DATA_ROWS[row] ? 'svc' : '', bs_svc: s.id, bs_svc_kind: kind }); }); };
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
        svcMine().forEach(function (id) { var s = svcById(id); if (s) out.push(tile(id, s.name, function () { svcGo(id, '', ''); })); });   // разделы Lampa — только вкладками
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
        var mine = svcMine();
        var kar = mine.indexOf('sec_karaoke') >= 0 && mine.indexOf(NY.id) >= 0;
        mine.forEach(function (id) {
            var s = svcById(id);
            if (!s) return;
            put('tab:' + id, s.tab || s.name, curTab === id);
            if (id === NY.id && kar) put('tab:sec_karaoke', 'Караоке', curTab === 'sec_karaoke', 'bs-tab--sec');   // «Караоке» — сразу за «Новым годом»
        });
        // разделы Lampa — после сервисов; ОК открывает раздел (svcGo → secOpen); раздела нет на этом ТВ — вкладки нет;
        // выбранной вкладка раздела бывает только в строке на его экране (secBarSync)
        mine.forEach(function (id) { var c = secById(id); if (c && !(kar && id === 'sec_karaoke') && secAvail(c)) put('tab:' + id, c.name, curTab === id, 'bs-tab--sec'); });
        put('tab:mine', '＋ Мои сервисы', false, 'bs-tab--add');
        if (svc && svcKinds(svc).length > 1) {
            bar.className += ' bs-tabs--sub';                       // есть вторая строка (CSS, проверки)
            var sub = div('bs-tabs__sub', bar);
            svcKinds(svc).forEach(function (k) {
                var t = mk(sub, 'sub:' + k, KIND_NAME[k] || k, k === svcKind, 'bs-tab--sub');
                if (k === svcKind) t.style.borderColor = svc.color;
            });
            // «Новый год»: последний вид — «Викторина»; это не ряды, а свой экран (78-quiz.js): ОК открывает его (tab() в 30-home.js).
            // Только где телефоны могут войти в игру (quizGate): иначе капсула кончается «Клипами»
            if (svc === NY && quizGate()) mk(sub, 'sub:quiz', 'Викторина', false, 'bs-tab--sub');
            // и «Лото» (79-loto.js) — тоже свой экран по ОК; где есть пульт или клавиатура (lotoOn: не телефон и не планшет), выключатель bs_loto
            if (svc === NY && lotoOn()) mk(sub, 'sub:loto', 'Лото', false, 'bs-tab--sub');
        }
        if (phoneLook()) tabsTouch(bar);                            // телефон / планшет: ленту тянут пальцем (на ТВ — ничего)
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
     *  Размеры (offsetWidth и т. п.), прочитанные в нажатии сразу после смены фокуса, заставляют браузер считать раскладку
     *  всей главной прямо в нажатии (замер 2.4.25, ×6: первая стрелка по вкладкам новой главной 128–221 мс; каждая — 25–37 мс
     *  при 7+ сервисах). Поэтому строку меряем один раз (tabsMeasure: окно, лента, место и ширина каждой вкладки — на самой
     *  строке, bar.bsM) и дальше считаем только по замеру; заново — новая строка (новая главная) или другая ширина окна.
     *  Замера ещё нет — меряем в ближайшем кадре (раскладку браузер считает там всё равно), не в нажатии. Фокус вкладки
     *  меняет только transform (scale) — места вкладок не двигает. */
    function tabsScroll(bar, el) {
        var vp = bar && bar.firstChild, box = vp && vp.firstChild;
        if (!box || !el || !box.style || !('offsetLeft' in el) || el.parentNode !== box.firstChild) return;
        if (hasCls(bar, 'bs-tabs--touch')) { touchReveal(vp, el); return; }
        var m = bar.bsM;
        if (!m || m.iw !== window.innerWidth) {
            bar.bsWant = el;
            if (bar.bsWait) return;                                 // замер уже назначен — встанем к последней вкладке в фокусе
            bar.bsWait = true;
            frame(function () {
                bar.bsWait = false;
                var want = bar.bsWant;
                bar.bsWant = null;
                if (!bar.parentNode || !tabsMeasure(bar)) return;   // строка ушла или не видна (экран не построен) — потом
                tabsScroll(bar, want);
            });
            return;
        }
        if (m.fit && !S.tabsX) return;                              // всё влезает с запасом (обычный случай: до 6 сервисов)
        var vw = m.vw, full = m.full, k = el.getAttribute('data-tab'), p = m.at[k];
        if (!p) return;
        var x = S.tabsX || 0, pad = Math.round(vw * 0.065), l = p[0], r = l + p[1];
        if (l - x < pad) x = l - pad;
        if (r - x > vw - pad) x = r - vw + pad;
        x = Math.max(0, Math.min(x, full - vw + pad));             // у последней вкладки — то же поле (растёт в фокусе)
        S.tabsX = x;
        tabsShift(box, x);
        var cls = 'bs-tabs__vp' + (x > 0 ? ' bs-tabs--more-l' : '') + (full - x > vw + 1 ? ' bs-tabs--more-r' : '');
        S.tabsVp = cls;
        if (vp.className !== cls) vp.className = cls;
        var tabs = box.firstChild.childNodes, cut = {}, i, t, on;
        for (i = 0; i < tabs.length; i++) {
            t = tabs[i];
            p = m.at[t.getAttribute('data-tab')];
            if (!p) continue;
            on = p[0] < x - 1 || p[0] + p[1] > x + vw + 1;
            if (on) cut[t.getAttribute('data-tab')] = 1;
            if (on !== /(^| )bs-tab--cut( |$)/.test(t.className)) $(t).toggleClass('bs-tab--cut', on);
        }
        S.tabsCut = cut;
    }
    /** Замер строки вкладок (один на строку): null — строка не видна. fit — влезает с запасом 10 % (шрифт мог догрузиться). */
    function tabsMeasure(bar) {
        var vp = bar && bar.firstChild, box = vp && vp.firstChild, row = box && box.firstChild;
        if (!row) return null;
        var vw = vp.clientWidth || 0, full = box.offsetWidth || 0, at = {}, tabs = row.childNodes, i;
        if (vw <= 0) return null;
        for (i = 0; i < tabs.length; i++) if (tabs[i].getAttribute) at[tabs[i].getAttribute('data-tab')] = [tabs[i].offsetLeft, tabs[i].offsetWidth];
        return (bar.bsM = { iw: window.innerWidth, vw: vw, full: full, fit: full <= vw * 0.9, at: at });
    }
    // Native phone scrolling leaves the TV transform controller untouched.
    function touchReveal(vp, el) {
        if (!vp || !el || !vp.contains(el)) return;
        var r = vp.getBoundingClientRect(), e = el.getBoundingClientRect(), pad = 8;
        if (e.left < r.left + pad) vp.scrollLeft -= r.left + pad - e.left;
        else if (e.right > r.right - pad) vp.scrollLeft += e.right - r.right + pad;
    }
    function tabsTouch(bar) {
        var vp = bar.firstChild;
        bar.className += ' bs-tabs--touch';
        if (vp.addEventListener) vp.addEventListener('click', function (e) {
            var el = e.target;
            while (el && el !== vp && !hasCls(el, 'bs-tab')) el = el.parentNode;
            if (el !== vp) touchReveal(vp, el);
        });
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
        if (svcIsSection(tab)) {                                    // вкладка раздела Lampa: открыть раздел, главная остаётся;
            // «Назад» из раздела — фокус снова на эту вкладку (onController), но только если раздел открыл свой экран:
            // у окна поверх главной («Телеканалы», «Музыка») и у «раздела нет» возврата экрана не будет, и запись
            // сработала бы позже — «Назад» с карточки увёл бы на вкладку раздела (ревью 2.4.25)
            var was = null, now = null, sc = secById(tab);
            try { was = Lampa.Activity.active(); } catch (e) {}
            secWant(sc && !sc.own && !sc.go ? tab : '', was);       // экран, который раздел откроет, — со строкой вкладок (secMark)
            secOpen(tab);
            try { now = Lampa.Activity.active(); } catch (e) {}
            if (now && now !== was) { S.tabsFocus = focusKey || ''; secGuard(now); }
            if (SB.want) SB.want.armed = true;                      // пункт нажат; следующее ОК человека — уже не он (secWantDrop)
            return;
        }
        secWant('', null);                                          // вкладка сервиса — экран раздела больше не ждём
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
        tabGhostHold();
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
        // где он сейчас, а не на назначенную вкладку: нажатие не теряется (тестер 2.4.22); вкладку дальше сменит ОК
        // Фокус на капсуле «Сериалы · Фильмы» прежней главной (нажали «вниз», пока шла смена) — это вид ПРЕЖНЕГО сервиса: на новой
        // главной — капсула с её выбранным видом (есть) или назначенная вкладка; иначе фокус встал бы на «sub:movie» новой
        // главной — вид, который никто не выбирал (ревью 2.4.24; ОК на нём сменил бы вид)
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
     * его картинки отпускаем. Заготовка не ловит ни пульт, ни мышь. Без setInterval: цепочка setTimeout.
     * Сроки (тестер 2.4.68): заготовка стоит, пока новая главная не нарисована или не сообщила об отказе (ghostReady), но не
     * дольше TAB_GHOST_MAX мс — при медленной сети «назад на Всё» строится 4–6 с, и прежний срок 3 с оставлял на это время
     * голую крутилку без вкладок. Перестройка не началась за TAB_GHOST_START мс — убираем. Нажатие пульта снимает заготовку,
     * только если пульт после него НЕ на строке вкладок (ушли вниз, Назад, меню): «вправо» и ОК по вкладкам идут под
     * заготовкой — её вкладка в фокусе сдвигается (tabGhostFocus), следующая смена перезаполняет её (tabGhostHold). */
    var TAB_GHOST_ID = 'bs-tab-ghost', TAB_GHOST_MAX = 12000, TAB_GHOST_START = 3000, TAB_GHOST_ART = 1500, TAB_GHOST_TICK = 50, TAB_GHOST_IN = 200;
    var G = { el: null, t: 0, since: 0, key: null, keyT: 0, go: null, goT: 0, live: false, act: null };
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
        skRow(b, !!s && svcRowsOf(s, kind)[0] === 'chart');
        skRow(b, false);
    }
    /** Значок «ТОП 10» и место в топе (афиша главной и заготовка вкладки). */
    function heroBadge(badge, r) {
        var top = div('bs-sh__top', badge, 'ТОП');
        span(top, ' ', 'bs-sh__topsp');                            // пробел — только в одну строку (под капсулой, CSS; 2.4.24)
        top.appendChild(document.createElement('br'));
        top.appendChild(document.createTextNode('10'));
        // r.of — сервис, в чьём топе это место (вкладка сервиса): как в названии его ряда «Топ-10 сериалов Netflix за неделю»;
        // без r.of — общий топ дня главной (TMDB trending/day)
        div('bs-sh__rank', badge, '№ ' + r.n + ' среди ' + (r.tv ? 'сериалов' : 'фильмов') + (r.of ? ' ' + r.of + ' за неделю' : ' сегодня'));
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
    function heroMeta(meta, a, tag, color) {
        // Строка следует за фокусом синхронно. Между фильмами меняем её текст, сохраняя готовые span.
        var name = meta.firstChild, i, node, value, offset = tag ? 2 : 1;
        if (!hasCls(name, 'bs-sh__mname')) {
            name = document.createElement('span'); name.className = 'bs-sh__mname';
            if (color) name.style.borderColor = color;
            meta.insertBefore(name, meta.firstChild);
        }
        if (name.textContent !== a.title) name.textContent = a.title;
        if (tag && tag.parentNode !== meta) meta.insertBefore(tag, name.nextSibling);
        for (i = 0; i < a.meta.length; i++) {
            node = meta.children[offset + i]; value = a.meta[i];
            if (!node) { node = document.createElement('span'); meta.appendChild(node); }
            if (node.className !== (value.c || '')) node.className = value.c || '';
            if (node.textContent !== value.t) node.textContent = value.t;
            if (node.bsVoteK !== (value.k || '')) node.bsVoteK = value.k || '';   // чей рейтинг в строке (votePaint, 00-core.js)
        }
        while (meta.children.length > offset + i) meta.removeChild(meta.lastChild);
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
        ghostOneArt(g);
        sh.appendChild(g);
        tabGhostFill(sh, s, kind);
        box.bsHome = slides;
        return box;
    }
    /** В копии фона прежней главной — один слой кадра: тот, что виден сверху (bs-top с картинкой; кадр ещё проявлялся —
     *  он и есть новый), во всю яркость (без bs-now: переход копии задаёт CSS заготовки); второй слой (уходящий кадр или пустой) — вон: в копии нет перехода, а пустой или
     *  полупрозрачный верхний слой давал «провал афиши в чёрное» при смене вкладки. Картинки нет ни у одного — копия пустая. */
    function ghostOneArt(g) {
        var ls = g && g.querySelectorAll ? g.querySelectorAll('.bs-sh__img') : [], keep = null, i, l;
        var pic = function (x) { var b = x.style && x.style.backgroundImage; return !!b && b !== 'none' && /(^|\s)bs-on(\s|$)/.test(x.className || ''); };
        for (i = 0; i < ls.length && !keep; i++) if (/(^|\s)bs-top(\s|$)/.test(ls[i].className || '') && pic(ls[i])) keep = ls[i];
        for (i = ls.length - 1; i >= 0 && !keep; i--) if (pic(ls[i])) keep = ls[i];
        for (i = 0; i < ls.length; i++) {
            l = ls[i];
            if (l === keep) continue;
            l.style.backgroundImage = 'none';
            if (l.parentNode) l.parentNode.removeChild(l);
        }
        if (keep) keep.className = 'bs-sh__img bs-on bs-top';     // во всю яркость — CSS заготовки (#bs-tab-ghost .bs-on), притухание — bs-gh--wait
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
        G.t = setTimeout(tabGhostTick, TAB_GHOST_START);            // перестройка не началась (svcGoStep) — всё равно уберём
    }
    /** Назначена новая смена вкладки, а главная прежней цели ещё строится под заготовкой (QA 2.4.68 BUG-003: «Всё → Netflix →
     *  HBO» быстро). Заготовка теперь про новую вкладку (svcGoStep её перезаполнит): по готовности ПРЕЖНЕЙ цели её не снимаем —
     *  иначе до своей перестройки на экране были афиша, выбранная вкладка и ряды прежней вкладки. Следить начнёт снова
     *  tabGhostWatch новой перестройки; не началась за TAB_GHOST_START мс — уберём (tabGhostTick). */
    function tabGhostHold() {
        if (!G.el || !G.live) return;
        G.live = false;
        G.since = Date.now();
        clearTimeout(G.t);
        G.t = setTimeout(tabGhostTick, TAB_GHOST_START);
    }
    /** Пульт сейчас на строке вкладок (своей или прежней главной, пока новая строится — tabStep). */
    function tabGhostOnTabs() {
        try { var en = Lampa.Controller.enabled(); return !!en && en.name === CT_TABS; } catch (e) { return false; }
    }
    /** Нажатие пульта при заготовке (слушатель в capture — раньше ядра). Решаем ПОСЛЕ того, как ядро обработало нажатие:
     *  пульт остался на строке вкладок («влево / вправо», ОК — следующая смена) — заготовка стоит; ушёл с неё — снимаем,
     *  человек должен видеть, куда идёт. (Тестер 2.4.68, BUG-003: прежде снимало любое нажатие — «вправо» перед ОК на
     *  следующей вкладке открывало недостроенную прежнюю.) */
    function tabGhostKey() {
        if (G.keyT || !G.el) return;
        // два шага: меню сверху переводит пульт своим setTimeout(0) (topKey → later), он стоит в очереди после нашего первого —
        // с одним шагом «вверх» со вкладок оставлял заготовку с отметкой фокуса до следующего нажатия (ревью 2.4.69)
        G.keyT = setTimeout(function () {
            G.keyT = setTimeout(function () {
                G.keyT = 0;
                if (G.el && !tabGhostOnTabs()) tabGhostDrop(false);
            }, 0);
        }, 0);
    }
    /** Фокус пульта ушёл на другую вкладку, пока главная строится под заготовкой (tabStep прежней главной): та же вкладка
     *  в фокусе и в заготовке — нажатие видно сразу. */
    function tabGhostFocus(key) {
        var l = G.el && G.el.querySelectorAll ? G.el.querySelectorAll('.bs-tab') : [], i, on;
        for (i = 0; i < l.length; i++) {
            on = !!key && l[i].getAttribute('data-tab') === key;
            if (on !== hasCls(l[i], 'focus')) $(l[i])[on ? 'addClass' : 'removeClass']('focus');
        }
    }
    /** Перестройка главной началась: следим, когда новая готова; прежний кадр под заготовкой притухает (класс bs-gh--wait). */
    function tabGhostWatch() {
        if (!G.el) return;
        G.live = true;
        G.since = Date.now();
        $(G.el).addClass('bs-gh--wait');
        try { var na = Lampa.Activity.active(), ne = na && na.activity && fn(na.activity, 'render') ? na.activity.render() : null; tabGhostCalm(ne && ne[0] ? ne[0] : ne); } catch (e) {}
        if (!G.key) {
            G.key = tabGhostKey;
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
        return ghostReady({ home: !!n, cards: !!n && !!n.querySelector('.card, .items-line__body .selector'), rows: !!n && !!n.querySelector('.items-line'), art: !!n && !!n.querySelector('.bs-sh__img.bs-on'),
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
        clearTimeout(G.keyT);
        G.keyT = 0;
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
        if (!now) { try { tabGhostKeep(el); } catch (e) {} }
        gone();
        if (now || noAnim() || $('body').hasClass('bs-stream-lite')) return;
        // текст афиши новой главной проявляется на месте пустых плашек (только opacity); в заготовке текста не было — слой текста один
        try {
            var info = document.querySelector('.activity--active .bs-sh__info');
            if (info) { $(info).addClass('bs-sh__info--in'); setTimeout(function () { $(info).removeClass('bs-sh__info--in'); }, TAB_GHOST_IN + 100); }
        } catch (e) {}
    }
    /** Заготовку снимаем, а кадра афиши у новой главной ещё нет (картинка из сети дольше TAB_GHOST_ART мс; замер 2.4.25:
     *  «Prime Video → Всё» при 1280 — 1,9 с чёрного): кадр, что был виден в заготовке (новый или притухший прежний), остаётся
     *  нижним слоем в фоне новой главной (bs-gh__keep, с той же яркостью). Её кадр придёт — проявится поверх, а этот слой
     *  уберёт swap главной после перехода; не придёт за TAB_GHOST_KEEP мс — уберём сами. */
    var TAB_GHOST_KEEP = 8000;
    function tabGhostKeep(el) {
        var act = document.querySelector('.activity--active'), n = act ? act.querySelector('.bs-sh') : null, gr = n ? n.querySelector('.bs-sh__ground') : null, i;
        if (!gr || !el || !el.querySelectorAll || gr.querySelector('.bs-gh__keep')) return;
        var pic = function (x) { var b = x.style && x.style.backgroundImage; return !!b && b !== 'none'; };
        var own = gr.querySelectorAll('.bs-sh__img.bs-on');
        for (i = 0; i < own.length; i++) if (pic(own[i])) return;    // у новой главной кадр уже есть
        var src = el.querySelector('.bs-gh__new'), ls = el.querySelectorAll('.bs-sh__img.bs-on');
        if (!src || !pic(src)) for (src = null, i = ls.length - 1; i >= 0 && !src; i--) if (pic(ls[i])) src = ls[i];
        if (!src) return;
        var op = 1;
        try { op = parseFloat(window.getComputedStyle(src).opacity); } catch (e) { op = 1; }
        if (!(op > 0.05)) return;
        var k = div('bs-sh__img bs-on bs-gh__keep');
        k.style.backgroundImage = src.style.backgroundImage;
        if (src.style.height) k.style.height = src.style.height;  // высота прежнего кадра (заготовка её держала) — без скачка
        k.style.cssText += ';opacity:' + Math.min(1, op) + ';-webkit-transition:none;transition:none';
        gr.insertBefore(k, gr.firstChild);                         // под слоями кадра главной: её кадр проявится поверх
        setTimeout(function () { ghostKeepDrop(gr); }, TAB_GHOST_KEEP);
    }
    /** Убрать нижний слой кадра от заготовки (bs-gh__keep) из фона главной. */
    function ghostKeepDrop(gr) {
        var k = gr && gr.querySelector ? gr.querySelector('.bs-gh__keep') : null;
        if (!k) return;
        k.style.backgroundImage = 'none';
        if (k.parentNode) k.parentNode.removeChild(k);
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
    /** Цвет hex, смешанный с белым (k > 0) или чёрным (k < 0) на |k|. */
    function svcShade(hex, k) {
        var m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || ''), t = k > 0 ? 255 : 0, a = Math.abs(k), out = [], i, c;
        if (!m) return hex || '';
        for (i = 1; i <= 3; i++) { c = parseInt(m[i], 16); out.push(Math.round(c + (t - c) * a)); }
        return 'rgb(' + out.join(',') + ')';
    }
    function svcGrad(a, b, c) { return 'linear-gradient(165deg,' + a + ',' + b + ' 55%,' + c + ')'; }
    /** Окно «Мои сервисы» (вариант A, владелец 2026-12-05): «клавиши» цвета сервиса с белым логотипом; «Подборки»; «Разделы
     *  Lampa» (только те, что есть на этом ТВ). ОК — отметка, «Готово» — сохранить, «Назад» — закрыть без сохранения.
     *  Размер — от экрана (1em = ширина / 120, как 16 px при 1920), а не от шрифта Lampa: окно целиком влезает в экран без
     *  прокрутки при любом «Размере интерфейса». */
    function svcPick() {
        if (S.pick) return;
        var C = Lampa.Controller, en = null, sel = svcMine();
        try { en = C.enabled(); } catch (e) {}
        var prev = en && en.name && en.name !== PICK ? en.name : 'content';
        var win = div('bs-svp'), box = div('bs-svp__box', win), tiles = {}, secs = secList().filter(function (c) { return !c.own; }), cnt, grid, sec, map = null;
        var vw = window.innerWidth || 0, vh = window.innerHeight || 0, em = vw > 0 && vh > 0 ? Math.min(vw / 120, vh / 67.5) : 0;
        // телефон (меньшая сторона окна ≤600 px, не ТВ; визуальная проверка 2026-12-18: при 390 px окно ТВ уменьшалось до 1em = 3 px —
        // подписи 8–10 px в верхних 200 px, ниже пусто): своя сетка во всю ширину с прокруткой (.bs-svp--phone), 1em — от меньшей
        // стороны (≈10 px при 390: подписи от 17 px)
        var phone = false;
        try { phone = vw > 0 && vh > 0 && Math.min(vw, vh) <= 600 && !(window.BSDevice && fn(BSDevice, 'tv') && BSDevice.tv()); } catch (e) {}
        if (phone) { em = Math.min(vw, vh) / 40; win.className += ' bs-svp--phone'; }
        if (em > 0) win.style.fontSize = Math.round(em * 100) / 100 + 'px';
        div('bs-svp__title', box, 'Мои сервисы');
        div('bs-svp__sub', box, 'Отметьте, чем пользуетесь — они станут вкладками на главной');
        var mark = function () {
            var n = 0, k, on, t;
            for (k in tiles) if (tiles.hasOwnProperty(k)) {
                t = tiles[k]; on = sel.indexOf(k) >= 0;
                if (on) n++;
                $(t).toggleClass('bs-svp__t--on', on);
                if (t.bsBg && t.bsBgNow !== on) { t.bsBgNow = on; t.style.backgroundImage = on ? t.bsBg : ''; }
            }
            cnt.textContent = 'Выбрано: ' + n;
        };
        var head = function (text, extra) {
            sec = div('bs-svp__sec', box, text);
            if (extra) div('bs-svp__secn', sec, extra);
            grid = div('bs-svp__grid', box);
        };
        var put = function (id, cls) {
            var t = div('bs-svp__t ' + cls + ' selector', grid);
            t.setAttribute('data-svc', id);
            tiles[id] = t;
            $(t).on('hover:enter', function () { sel = svcToggle(sel, id); mark(); });
            return t;
        };
        var ok = function (t) { var o = div('bs-svp__ok', t); o.innerHTML = SEC_ICO.check; };
        var ico = function (t, name, color) { var i = div('bs-svp__ic', t); i.innerHTML = SEC_ICO[name] || ''; i.style.color = color; };
        // значок раздела плагина — копия значка его пункта меню (узлы, не разметка строкой); нет значка — пусто
        var dynIco = function (t, c) {
            var i = div('bs-svp__ic', t), src = null, k;
            i.style.color = c.color;
            try { src = secDynItem(c); src = src && src.querySelector ? src.querySelector('.menu__ico') : null; } catch (e) { src = null; }
            for (k = 0; src && src.childNodes && k < src.childNodes.length; k++) i.appendChild(src.childNodes[k].cloneNode(true));
        };
        head('Сервисы', String(SERVICES.length));
        SERVICES.forEach(function (s) {
            var t = put(s.id, 'bs-svp__t--svc');
            t.style.backgroundColor = s.tile;
            t.style.backgroundImage = svcGrad(svcShade(s.tile, 0.22), s.tile, svcShade(s.tile, -0.38));
            div('bs-svp__n', t, s.name);                            // название — пока логотип грузится или если не загрузился
            svcLogo(t, s, 'bs-svp__lg', 'bs-svp__t--lg', 'bs-svp__t--wait');
            ok(t);
        });
        // «Подборки» — после сервисов, так же отмечаются и становятся вкладкой главной; цвет — у отмеченной
        head('Подборки');
        grid.className += ' bs-svp__grid--coll';                    // телефон: подборки и длинные разделы — по 2 в ряд (CSS .bs-svp--phone)
        // 2.4.48: и «Новый год», и наш экран «Караоке» — тоже здесь; пять плиток в строку (окно без прокрутки), подпись — короткая
        // «YouTube» — шестой плиткой, только когда раздел есть на этом ТВ (ytAvail); «Лото» (79-loto.js) — последней, где оно есть (lotoOn)
        COLLS.concat([NY, secById('sec_karaoke')], secAvail(secById('sec_youtube')) ? [secById('sec_youtube')] : [], secAvail(secById('sec_loto')) ? [secById('sec_loto')] : []).forEach(function (c) {
            var t = put(c.id, 'bs-svp__t--coll');
            t.bsBg = svcGrad(svcShade(c.tile, -0.2), svcShade(c.tile, -0.38), svcShade(c.tile, -0.62));   // темнее плитки: белый текст читается
            ico(t, COLL_ICO[c.id] || c.ico, c.color);
            div('bs-svp__n', t, c.tab || c.name);
            ok(t);
        });
        if (secs.length > 7) win.className += ' bs-svp--many';
        if (secs.length) {
            head('Разделы Lampa');
            if (secs.length > 7) grid.className += ' bs-svp__grid--coll';
            secs.forEach(function (c) {
                var t = put(c.id, 'bs-svp__t--sec');
                t.bsBg = svcGrad(svcShade(c.color, -0.45), svcShade(c.color, -0.68), svcShade(c.color, -0.8));
                if (c.dyn) dynIco(t, c); else ico(t, c.ico, c.color);
                div('bs-svp__n', t, c.name);
                ok(t);
            });
        }
        var bar = div('bs-svp__bar', box);
        cnt = div('bs-svp__cnt', bar);
        var done = div('bs-svp__done selector', bar, 'Готово'), hint = div('bs-svp__hint', bar);
        hint.innerHTML = '<span class="bs-svp__key">OK</span>отметить<span class="bs-svp__key">Назад</span>без изменений';
        mark();
        var close = function (save) {
            if (!S.pick) return;
            // раздел плагина, которого в окне нет (плагин удалили), при «Готово» убираем: иначе его не снять никогда (ревью 2.4.59)
            if (save) sel = sel.filter(function (x) { var c = secById(x); return !(c && c.dyn) || !!tiles[x]; });
            if (save && !svcSave(sel)) { try { Lampa.Noty.show('Оставьте хотя бы один сервис или подборку'); } catch (e) {} return; }
            S.pick = null;
            svcPickShow(false);
            if (win.parentNode) win.parentNode.removeChild(win);
            try { C.toggle(prev); } catch (e) {}
            if (save) svcSaved();
        };
        $(done).on('hover:enter', function () { close(true); });
        document.body.appendChild(win);
        // очень много разделов (плагины) — окно всё равно целиком на экране: уменьшаем общий размер (одно измерение при открытии)
        try {
            var bb = box.getBoundingClientRect ? box.getBoundingClientRect() : null, k = bb && vh > 0 && bb.bottom > vh - em ? (vh - em) / bb.bottom : 1;
            if (em > 0 && k < 1 && !phone) win.style.fontSize = Math.round(em * Math.max(0.7, k) * 100) / 100 + 'px';
        } catch (e) {}
        svcPickShow(true);
        S.pick = { win: win, close: close };
        C.add(PICK, {
            toggle: function () { C.collectionSet(win); C.collectionFocus(tiles[sel[0]] || tiles[SERVICES[0].id], win); },
            up: function () { step('up'); },
            down: function () { step('down'); },
            left: function () { step('left'); },
            right: function () { step('right'); },
            back: function () { close(false); }
        });
        /* Пульт в окне — по своей карте плиток (владелец 2026-12-06, 2.4.28: «в «Мои сервисы» управление с пультом лагает»).
         * Раньше каждое нажатие мерило все плитки заново: «вниз» / «вверх» — 25 getBoundingClientRect и поиск по окну
         * (до 17 мс своего JS при CPU ×6), «влево» / «вправо» — пульт ядра (Navigator.canmove, затем move: дважды все плитки,
         * 12–22 мс). Окно не прокручивается и плитки не двигаются: карту (offset* от окна — без увеличения в фокусе) снимаем
         * один раз на первом нажатии, затем шаг — арифметика по ней (browser-smoke --svc-lag-only). */
        function step(dir) {
            var cur = -1, i, b, c, j = -1, dx = 1e9, d;
            if (!map) map = gridMap(win);
            for (i = 0; i < map.els.length; i++) if (map.els[i].classList.contains('focus')) { cur = i; break; }
            if (cur < 0) return;
            if (dir === 'up' || dir === 'down') j = gridStep(map.boxes, cur, dir);
            else {
                c = map.boxes[cur];
                for (i = 0; i < map.boxes.length; i++) {           // тот же ряд, ближайшая в сторону нажатия; с края ряда — никуда
                    b = map.boxes[i];
                    if (i === cur || !b.w || Math.abs(b.t + b.h / 2 - (c.t + c.h / 2)) > c.h / 2) continue;
                    d = dir === 'left' ? c.l - b.l : b.l - c.l;
                    if (d > 0 && d < dx) { dx = d; j = i; }
                }
            }
            if (j >= 0) C.collectionFocus(map.els[j], win);
        }
        C.toggle(PICK);
    }
    function svcPickClose() { if (S.pick) { var w = S.pick.win; S.pick = null; svcPickShow(false); if (w && w.parentNode) w.parentNode.removeChild(w); } }
    /** Окно открыто — Lampa под ним (#app, меню сверху) не рисуем: окно непрозрачное во весь экран, а главная под ним — ~50
     *  композитных слоёв (карточки с will-change), которые ТВ иначе собирает в каждом кадре нажатия (стандарт §C2: слоёв
     *  ≤ ~20). visibility, а не display: размеры и прокрутка главной не меняются, закрыли — та же главная без перестройки. */
    function svcPickShow(on) { try { document.body.classList.toggle('bs-svp-on', !!on); } catch (e) {} }
    /** Карта плиток окна: элементы .selector и их место от окна (offset* — без transform, то есть без роста плитки в фокусе). */
    function gridMap(root) {
        var els = root.querySelectorAll('.selector'), out = { els: [], boxes: [] }, i, e, l, t;
        for (i = 0; i < els.length; i++) {
            l = 0; t = 0;
            for (e = els[i]; e && e !== root; e = e.offsetParent) { l += e.offsetLeft; t += e.offsetTop; }
            out.els.push(els[i]);
            out.boxes.push({ l: l, t: t, w: els[i].offsetWidth, h: els[i].offsetHeight });
        }
        return out;
    }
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

