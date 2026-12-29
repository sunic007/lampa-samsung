/*
 * «Турецкие сериалы» — свой экран раздела (компонент bs_turk), открывается сразу из пункта левого меню (bsmenu.js).
 * Для тех, кто смотрит только турецкие сериалы: всё новое и текущее на одном экране, годы, жанры, фильтры, поиск.
 *
 *  Что видит человек:
 *   — афиша сверху: популярный турецкий сериал, который сейчас выходит (кадр, название, год, жанры, описание по-русски),
 *     кнопки «Смотреть» (карточка и сразу «Смотреть» Sunic Apps — как с афиши «Стрима»), «Подробнее» (карточка), «Поиск»;
 *   — ниже ряды кадров 16:9 (как в «Стриме»): «Продолжить просмотр» (начатые турецкие сериалы — память bscontinue.js и
 *     история Lampa; есть только если что-то начато), «По годам» (годы от текущего до 2010, «2000-е», «1990-е и раньше»,
 *     первым — «Все сериалы» с последним фильтром), «Новые серии на этой неделе», «Сейчас выходят», «Новинки <год>»,
 *     «Премьеры скоро», «Популярные», «Лучшие по оценкам», «Завершённые — смотреть целиком» и ряды по жанрам. В конце
 *     полного ряда — «Смотреть все» (сетка с тем же запросом). Фокус на ряду — сверху сведения о сериале в фокусе;
 *   — сетка (компонент bs_turk_grid): постеры, сверху «Популярные / Новые / По оценке» и «Год», «Жанр», «Статус»
 *     (выходит / завершён) — окно выбора Lampa; последний фильтр помнится (bs_turk_filter). Листается дальше сама.
 *     Поиск — по названию в TMDB (2 страницы), только турецкие (язык оригинала tr или страна TR); в сетке поиска — ещё
 *     «Искать во всех источниках» (обычный поиск Lampa).
 *  Пульт: стрелки, ОК, Назад. Назад с рядов — на афишу, с афиши — назад (как в Lampa); Назад из сетки — на тот же год /
 *  ряд; влево с первой карточки — меню; вверх с афиши — шапка Lampa (в «Стриме» шапки нет).
 *  Без ток-шоу, реалити, новостей и мультфильмов (жанры TMDB 10767, 10764, 10763, 16), без совсем безвестных (меньше 5
 *  оценок; у «Премьер скоро» оценок ещё нет) и без обложки. Названия и описания — на языке Lampa (ru).
 *
 *  Как сделано (по образцу bschrono.js — свой экран, и bsstream.js — афиша и ряды):
 *   — TMDB — как bsmenu.js: Lampa.TMDB.api (прокси Lampa) + Lampa.Reguest; ответы — в памяти на 30 мин (до CACHE_MAX),
 *     одинаковые запросы склеиваются, одновременно не больше PAR (слабые ТВ); ряды грузятся, когда фокус в NEAR от них;
 *   — картинки: кадры w300, постеры w300, афиша w780 (через IMG_DELAY после остановки фокуса — одна загрузка); кадры
 *     и карточки рядов далеко от фокуса убираются (окно — см. «бюджет слабого ТВ» ниже);
 *   — анимации — только transform и opacity, без blur и backdrop-filter; нет setInterval и MutationObserver;
 *   — в «Стриме» шапка Lampa на этих экранах скрыта (свой класс bs-turk-on на body, как bs-stream-nohead bsstream.js).
 *  Все тексты из TMDB — через textContent. Всё здесь — свой код (MIT). Данные: TMDB (этот продукт использует API TMDB,
 *  но не одобрен и не сертифицирован TMDB). Чужих логотипов и фирменных цветов нет.
 */
var BSTurk = (function () {
    var COMP = 'bs_turk', GRID = 'bs_turk_grid', CSS_ID = 'bs-turk-css', KEY_F = 'bs_turk_filter', TITLE = 'Турецкие сериалы';
    var RETRY_MS = 20000, TTL = 30 * 60000, CACHE_MAX = 80, PAR = 2, NET_MS = 12000, IMG_DELAY = 300, NEAR = 2, ROW_MAX = 20, FIRST_YEAR = 2010;
    var BASE_PX = 22;                                                  // шрифт экрана при высоте 1080 (как «Хронология»)
    var BAD = [16, 10763, 10764, 10767];                               // мультфильмы, новости, реалити, ток-шоу
    var GENRES = [[18, 'Драма'], [10766, 'Мелодрама'], [35, 'Комедия'], [80, 'Криминал'], [9648, 'Детектив'], [10751, 'Семейный'],
        [10759, 'Боевик и приключения'], [10768, 'Исторические'], [10765, 'Фэнтези']];
    var GENRE_NAME = { 10759: 'Боевик', 35: 'Комедия', 80: 'Криминал', 99: 'Документальный', 18: 'Драма', 10751: 'Семейный',
        10762: 'Детский', 9648: 'Детектив', 10765: 'Фэнтези', 10766: 'Мелодрама', 10768: 'Исторический', 37: 'Вестерн' };
    var SORTS = { pop: 'popularity.desc', 'new': 'first_air_date.desc', top: 'vote_average.desc' };
    var SORT_NAME = [['pop', 'Популярные'], ['new', 'Новые'], ['top', 'По оценке']];
    var STATUS = { on: '0', ended: '3%7C4' };                         // TMDB with_status: 0 — выходит, 3 — завершён, 4 — закрыт
    var STATUS_NAME = { '': 'Все', on: 'Выходят', ended: 'Завершённые' };
    var ACCENT_HEX = { red: '#D93A3A', amber: '#F2A93B', mint: '#5BC8AF', blue: '#7AA7FF' };   // как bsstream.js
    var MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
    var SLIM = ['id', 'name', 'original_name', 'poster_path', 'backdrop_path', 'first_air_date', 'genre_ids', 'vote_average', 'vote_count',
        'overview', 'original_language', 'origin_country', 'popularity'];
    var ICON_PLAY = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.5v15l12.5-7.5z"/></svg>';
    var ICON_INFO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="9.5"/><path d="M12 11v6M12 7.2v.1" stroke-linecap="round"/></svg>';
    var ICON_FIND = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5l5 5" stroke-linecap="round"/></svg>';

    function lsGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
    function lsSet(k, v) { try { window.localStorage.setItem(k, v); } catch (e) {} }
    function log(a, b) { try { console.log('BS turk', a, b === undefined ? '' : b); } catch (e) {} }
    function fn(o, k) { return !!o && typeof o[k] === 'function'; }
    function isArr(a) { return Object.prototype.toString.call(a) === '[object Array]'; }
    function isTv(c) { return !!(c && (c.name || c.original_name || c.first_air_date || c.number_of_seasons || c.media_type === 'tv')); }
    function accent() { return ACCENT_HEX[lsGet('bs_stream_accent')] || ACCENT_HEX.red; }
    function img(path, size) { try { return path ? Lampa.Api.img(path, size) : ''; } catch (e) { return ''; } }
    function stream() { try { return $('body').hasClass('bs-stream-rail'); } catch (e) { return false; } }

    /* ---------- даты ---------- */

    function pad(n) { return (n < 10 ? '0' : '') + n; }
    function fmt(d) { return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); }
    function today() { var d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
    /** День через n дней от day (YYYY-MM-DD). */
    function addDays(day, n) {
        var m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(day);
        return m ? fmt(new Date(Date.UTC(+m[1], +m[2] - 1, +m[3] + n))) : '';
    }
    function dateRu(s) { var m = /^(\d{4})-(\d\d)-(\d\d)/.exec(String(s || '')); return m ? (+m[3]) + ' ' + MONTHS[+m[2] - 1] : ''; }

    /* ---------- запросы TMDB ---------- */

    /** Годы для полосы «По годам»: текущий … FIRST_YEAR, «2000-е», «1990-е и раньше». */
    function yearChips(year) {
        var out = [];
        for (var y = year; y >= FIRST_YEAR; y--) out.push({ t: String(y), y: String(y) });
        out.push({ t: '2000-е', y: '2000s' });
        out.push({ t: '1990-е и раньше', y: 'old' });
        return out;
    }
    /** Год из полосы → [с, по] ('' — без границы). Сетка с годом — две фазы (как в каталогах: год сериала — год начала):
     *  1 — премьеры в этих границах (first_air_date), 2 — начатые раньше, но шедшие в них (air_date; без неё «2026 +
     *  Исторические» было пусто: идущие с прошлых лет терялись). */
    function yearRange(y) {
        y = String(y || '');
        if (/^\d{4}$/.test(y)) return [y + '-01-01', y + '-12-31'];
        if (y === '2000s') return ['2000-01-01', '2009-12-31'];
        if (y === 'old') return ['', '1999-12-31'];
        return ['', ''];
    }
    /** Сколько фаз у сетки: у года и «2000-х» две, у «1990-е и раньше» (начатых раньше нет) и без года одна. */
    function phases(y) { return yearRange(y)[0] ? 2 : 1; }
    /** После ответа страницы want (всего total): премьеры кончились — фаза 2 с первой страницы. st — { phase, page, pages }. */
    function turn(st, want, total, y) {
        var n = { phase: st.phase || 1, page: want, pages: total || 1 };
        if (n.page >= n.pages && n.phase < phases(y)) { n.phase = 2; n.page = 0; n.pages = 1; }
        return n;
    }
    /** Год на плитке фазы 2: «2006–2026» (премьера – год фильтра), чтобы совпадал с «Год: 2026»; десятилетие — «с 1998» (года конца в ответе discover нет). */
    function span(first, y) {
        var r = yearRange(y);
        if (!first || !r[0] || first >= r[0].slice(0, 4)) return first;
        return /^\d{4}$/.test(String(y)) ? first + '\u2013' + String(y) : '\u0441 ' + first;
    }
    function yearName(y) { y = String(y || ''); return y === '2000s' ? '2000-е' : y === 'old' ? '1990-е и раньше' : /^\d{4}$/.test(y) ? y : ''; }
    function genreName(g) { for (var i = 0; i < GENRES.length; i++) if (GENRES[i][0] === +g) return GENRES[i][1]; return ''; }

    /** Запрос discover/tv: o — year ('2019', '2000s', 'old'), genre (id), status ('on' | 'ended'), sort ('pop' | 'new' | 'top'),
     *  from / to (first_air_date — премьера), airFrom / airTo (air_date — серии; год их заменяет), vc (минимум оценок; по умолчанию 5, у «По оценке»
     *  50), phase (с годом: 1 — премьеры года, 2 — начатые раньше, шедшие в этом году), page. Каждый параметр — один раз
     *  (повтор TMDB не прощает — «Invalid parameters»). day — сегодня. */
    function query(o, day) {
        o = o || {};
        var p = [], sort = SORTS.hasOwnProperty(o.sort) ? o.sort : 'pop', r = yearRange(o.year), from = o.from || '', to = o.to || '',
            airFrom = o.airFrom, airTo = o.airTo;
        if (r[0] || r[1]) {
            if (o.phase === 2 && r[0]) { from = ''; to = addDays(r[0], -1); airFrom = r[0]; airTo = r[1]; }
            else { from = r[0]; to = r[1]; airFrom = airTo = ''; }
        }
        p.push('with_original_language=tr');
        if (o.genre && BAD.indexOf(+o.genre) < 0) p.push('with_genres=' + (+o.genre));
        p.push('without_genres=' + BAD.join(','));
        p.push('sort_by=' + SORTS[sort]);
        // «Новые» — только уже вышедшие (иначе наверху анонсы без серий)
        if (sort === 'new' && day && (!to || to > day)) to = day;
        if (from) p.push('first_air_date.gte=' + from);
        if (to) p.push('first_air_date.lte=' + to);
        if (airFrom) p.push('air_date.gte=' + airFrom);
        if (airTo) p.push('air_date.lte=' + airTo);
        if (STATUS.hasOwnProperty(o.status)) p.push('with_status=' + STATUS[o.status]);
        var vc = o.vc !== undefined && o.vc !== null ? +o.vc : sort === 'top' ? 50 : 5;
        if (vc > 0) p.push('vote_count.gte=' + vc);
        if (o.page > 1) p.push('page=' + (+o.page));
        return 'discover/tv?' + p.join('&');
    }

    /** Ряды экрана: id, t — название, q — запрос (query), soon — с датой премьеры. */
    function rowsFor(day) {
        var year = +day.slice(0, 4), out = [
            { id: 'week', t: 'Новые серии на этой неделе', q: { airFrom: addDays(day, -7), airTo: day } },
            { id: 'air', t: 'Сейчас выходят', q: { status: 'on', airFrom: addDays(day, -45) } },
            { id: 'new', t: 'Новинки ' + year, q: { from: year + '-01-01', to: day } },
            { id: 'soon', t: 'Премьеры скоро', q: { from: addDays(day, 1), vc: 0 }, soon: true },
            { id: 'pop', t: 'Популярные', q: {} },
            { id: 'top', t: 'Лучшие по оценкам', q: { sort: 'top' } },
            { id: 'ended', t: 'Завершённые — смотреть целиком', q: { status: 'ended' } }
        ];
        GENRES.forEach(function (g) { out.push({ id: 'g' + g[0], t: g[1], q: { genre: g[0] } }); });
        return out;
    }

    function isTurkish(r) { return !!r && (r.original_language === 'tr' || (isArr(r.origin_country) && r.origin_country.indexOf('TR') >= 0)); }
    /** Показываем: турецкий, с обложкой, не ток-шоу / реалити / новости / мультфильм. */
    function keep(r) {
        if (!r || !r.id || !r.poster_path || !isTurkish(r)) return false;
        var g = r.genre_ids || [];
        for (var i = 0; i < BAD.length; i++) if (g.indexOf(BAD[i]) >= 0) return false;
        return true;
    }
    /** Ответы → карточки без повторов (seen — по всем страницам) и без лишнего. */
    function merge(answers, seen) {
        var out = [];
        seen = seen || {};
        (answers || []).forEach(function (j) {
            ((j && j.results) || []).forEach(function (r) {
                if (!keep(r) || seen[r.id]) return;
                seen[r.id] = 1;
                out.push(r);
            });
        });
        return out;
    }
    function slim(r) {
        var o = {};
        for (var i = 0; i < SLIM.length; i++) if (r[SLIM[i]] !== undefined && r[SLIM[i]] !== null) o[SLIM[i]] = r[SLIM[i]];
        if (o.overview) o.overview = String(o.overview).slice(0, 500);
        return o;
    }

    /* ---------- сеть: кеш 30 мин, склейка одинаковых, не больше PAR сразу ---------- */

    var mem = {}, memN = 0, Q = [], running = 0, waiting = {};
    function cacheGet(k) {
        var c = mem[k];
        if (!c) return null;
        if (Date.now() - c.t > TTL) { delete mem[k]; memN--; return null; }
        return c.j;
    }
    function cachePut(k, j) {
        if (!mem[k]) memN++;
        mem[k] = { t: Date.now(), j: j };
        if (memN <= CACHE_MAX) return;
        var keys = Object.keys(mem).sort(function (a, b) { return mem[a].t - mem[b].t; });
        while (memN > CACHE_MAX && keys.length) { delete mem[keys.shift()]; memN--; }
    }
    var net = function (path, ok, fail) {
        if (!window.Lampa || !Lampa.TMDB || !fn(Lampa.TMDB, 'api') || typeof Lampa.Reguest !== 'function') return fail();
        var url = Lampa.TMDB.api(path + (path.indexOf('?') < 0 ? '?' : '&') + 'api_key=' + Lampa.TMDB.key() + '&language=ru');
        var r = new Lampa.Reguest();
        if (fn(r, 'timeout')) r.timeout(NET_MS);
        r.silent(url, ok, fail);
    };
    /** Ответ TMDB по пути: из кеша сразу, иначе в очередь (front — вперёд: ряд на экране). cb(j | null). owner — экран:
     *  ушёл (drop) — его запросы из очереди убираются. */
    function get(path, cb, owner, front) {
        var c = cacheGet(path);
        if (c) return cb(c);
        if (waiting[path]) { waiting[path].push({ cb: cb, o: owner }); if (front) bump(path); return; }
        waiting[path] = [{ cb: cb, o: owner }];
        if (front) Q.unshift(path); else Q.push(path);
        pump();
    }
    function bump(path) { var i = Q.indexOf(path); if (i > 0) { Q.splice(i, 1); Q.unshift(path); } }
    function pump() {
        while (running < PAR && Q.length) send(Q.shift());
    }
    function send(path) {
        running++;
        var done = false, timer = 0;
        var fin = function (j) {
            if (done) return;
            done = true;
            clearTimeout(timer);
            running--;
            if (j) cachePut(path, j);
            var w = waiting[path] || [];
            delete waiting[path];
            for (var i = 0; i < w.length; i++) { try { w[i].cb(j); } catch (e) { log('ответ', e && e.message); } }
            pump();
        };
        timer = setTimeout(function () { fin(null); }, NET_MS + 3000);
        try {
            net(path, function (j) {
                fin(j && isArr(j.results) ? { results: j.results.map(slim), total_pages: Math.min(+j.total_pages || 1, 500), total_results: +j.total_results || 0 } : null);
            }, function () { fin(null); });
        } catch (e) { fin(null); }
    }
    /** Экран ушёл: его ожидающие запросы — из очереди (уже отправленные доходят и попадают в кеш). */
    function drop(owner) {
        Q = Q.filter(function (path) {
            var w = (waiting[path] || []).filter(function (x) { return x.o !== owner; });
            if (w.length) { waiting[path] = w; return true; }
            delete waiting[path];
            return false;
        });
    }

    /* ---------- фильтр сетки (помнится) ---------- */

    function loadFilter() {
        var f = {};
        try { f = JSON.parse(lsGet(KEY_F) || '{}') || {}; } catch (e) { f = {}; }
        return { year: yearName(f.year) ? String(f.year) : '', genre: genreName(f.genre) ? +f.genre : 0,
            status: STATUS.hasOwnProperty(f.status) ? f.status : '', sort: SORTS.hasOwnProperty(f.sort) ? f.sort : 'pop' };
    }
    function saveFilter(f) { lsSet(KEY_F, JSON.stringify({ year: f.year || '', genre: f.genre || 0, status: f.status || '', sort: f.sort || 'pop' })); }
    /** Заголовок сетки: «2019 · Драма · Выходят»; без фильтров — «Все сериалы». */
    function filterTitle(f) {
        var p = [];
        if (yearName(f.year)) p.push(yearName(f.year));
        if (genreName(f.genre)) p.push(genreName(f.genre));
        if (STATUS.hasOwnProperty(f.status)) p.push(STATUS_NAME[f.status]);
        return p.length ? p.join(' · ') : 'Все сериалы';
    }

    /* ---------- начатое ---------- */

    /** Турецкие сериалы, которые человек начал: память «Продолжить с места» (ОК — с места), потом история Lampa. */
    function contCards() {
        var out = [], seen = {}, B = window.BSContinue, recs = [], hist = [];
        try { recs = fn(B, '_load') ? B._load() || [] : []; } catch (e) { recs = []; }
        recs.forEach(function (r) {
            var c = r && r.card;
            if (!c || !c.id || seen[c.id] || !isTurkish(c) || !isTv(c)) return;
            seen[c.id] = 1;
            var label = '';
            try { label = fn(B, '_label') ? B._label(r) : ''; } catch (e) {}
            out.push({ card: c, rec: r, label: label, prog: r.done ? 1 : r.dur > 0 ? Math.max(0.03, Math.min(1, r.pos / r.dur)) : 0 });
        });
        try { if (window.Lampa && Lampa.Favorite && fn(Lampa.Favorite, 'get')) hist = Lampa.Favorite.get({ type: 'history' }) || []; } catch (e) { hist = []; }
        hist.forEach(function (c) {
            if (!c || !c.id || seen[c.id] || !isTurkish(c) || !isTv(c) || (c.source && c.source !== 'tmdb' && c.source !== 'cub')) return;
            seen[c.id] = 1;
            out.push({ card: c, rec: null, label: '', prog: 0 });
        });
        return out.slice(0, ROW_MAX);
    }

    /* ---------- переходы ---------- */

    function full(c) {
        var card = {};
        for (var k in c) if (c.hasOwnProperty(k)) card[k] = c[k];
        card.source = card.source || 'tmdb';
        return card;
    }
    function openFull(c) {
        if (!c || !c.id) return;
        var card = full(c);
        if (Lampa.Router && fn(Lampa.Router, 'call')) Lampa.Router.call('full', card);
        else Lampa.Activity.push({ url: '', component: 'full', id: card.id, method: 'tv', card: card, source: card.source });
    }
    /** «Смотреть»: карточка и сразу её «Смотреть» (как с афиши «Стрима», BSStyle._watchFor). */
    function watch(c) {
        if (!c || !c.id) return;
        try { if (window.BSStyle && fn(BSStyle, '_watchFor')) BSStyle._watchFor(c.id); } catch (e) {}
        openFull(c);
    }
    function open() {
        Lampa.Activity.push({ url: '', title: TITLE, component: COMP, page: 1 });
    }
    function openGrid(f, q) {
        Lampa.Activity.push({ url: '', title: TITLE, component: GRID, page: 1, bs_f: f || loadFilter(), bs_q: q || '' });
    }
    /** «Поиск»: в «Стриме» — общий поиск на вкладке «Турецкие» (владелец 2026-12-03: не клавиатура ТВ); без «Стрима» — как было. */
    function askSearch() {
        try {
            if (window.BSStream && fn(BSStream, 'on') && BSStream.on() && Lampa.Component && (!fn(Lampa.Component, 'get') || Lampa.Component.get('bs_stream_search'))) {
                return Lampa.Activity.push({ url: '', title: 'Поиск', component: 'bs_stream_search', page: 1, bs_tab: 'tr' });
            }
        } catch (e) { log('поиск «Стрима»', e && e.message); }
        try {
            Lampa.Input.edit({ title: 'Название турецкого сериала', value: '', free: true, nosave: true }, function (q) {
                q = String(q || '').replace(/^\s+|\s+$/g, '');
                if (q) openGrid(null, q);
                else { try { Lampa.Controller.toggle('content'); } catch (e) {} }
            });
        } catch (e) { log('поиск', e && e.message); }
    }

    /* ---------- общие части экранов ---------- */

    /* Бюджет слабого ТВ (_docs/standards-agents-tv-ui-2026-12-02.md, часть C): рядов с карточками в DOM — не больше LIVE_UP +
     * LIVE_DOWN + 1 (6), карточек в ряду — не больше WIN (10), картинок сразу — кадры рядов PIC_ROWS (3 ряда × 10) или постеры
     * сетки (4 ряда), афиша — не больше 2 (текущая и уходящая), грузятся не больше IMG_PAR сразу. Карточки стоят по своим
     * местам (left / top в em), окно двигается вместе с фокусом. */
    var LIVE_UP = 1, LIVE_DOWN = 4, WIN = 10, PIC_ROWS = 3, IMG_PAR = 3, LAZY_MS = 40;
    var CW = 13, CH = 7.3, CP = 13.9;                                   // кадр ряда: ширина, высота, шаг (em)
    // высота ряда кадров и ряда «По годам» (em) — без замеров на нажатие; заголовок полки — с зазором до рамки карточки
    // в фокусе (аудит дизайна 2026-12-14 №14, tests/turk-text.mjs)
    var RH = 11.7, KH = 5.8;
    // постер сетки: ширина, высота, шаг по x и y, запас под рост рамки (em). Подписи — 1.3em (≥ 28 px при 1920, 19 при 1280,
    // правило 25), поэтому постер шире: слова названий не рвутся посреди слова, столбцов меньше (аудит №11–13)
    var GW = 11.4, GH = 16.5, GPX = 12.6, GPY = 24.2, GTOP = 1.2;     // GPX: 6 столбцов, рамка справа — в безопасном поле 5%
    /* «Стрим» (body.bs-stream, вид D): текст крупнее (≥ 1.3em — 28 px при 1920, 19 при 1280, правило 25), карточка в фокусе
     * растёт на 1.1 и получает светлую рамку снаружи — шаг рядов и сетки больше, чтобы она не касалась соседей (зазор ≥ .5em,
     * browser-smoke --turk-only). Вид выбирается при создании экрана (класс bs-tk--s); «Как в Lampa» — прежние размеры. */
    var LAY = { c: { cp: CP, rh: RH, kh: KH, gpx: GPX, gpy: GPY, gtop: GTOP }, s: { cp: 14.8, rh: 12.6, kh: 7.2, gpx: 13, gpy: 25.2, gtop: 1.3 } };
    function look() { try { return $('body').hasClass('bs-stream'); } catch (e) { return false; } }

    function div(cls, parent, text) {
        var d = document.createElement('div');
        if (cls) d.className = cls;
        if (text) d.textContent = text;
        if (parent) parent.appendChild(d);
        return d;
    }
    function year(c) { return String((c && c.first_air_date) || '').slice(0, 4); }
    function genres(c, n) {
        return (c.genre_ids || []).map(function (g) { return GENRE_NAME[g] || ''; }).filter(Boolean).slice(0, n || 2).join(', ');
    }
    function meta(c, extra) {
        var p = [];
        if (extra) p.push(extra);
        if (year(c)) p.push(year(c));
        if (genres(c)) p.push(genres(c));
        if (c.vote_average && c.vote_count >= 5) p.push('★ ' + (+c.vote_average).toFixed(1));
        return p.join(' · ');
    }

    /* картинки: очередь, не больше IMG_PAR загрузок сразу; убранная из DOM — из очереди и без адреса (загрузка отменяется) */
    var IQ = [], iRun = 0, iMax = 0;
    function setImg(box, url, cls) {
        if (!url || !box) return;
        var im = box.bsIm;
        if (im && im.getAttribute('data-src') === url) return;
        if (im) unImg(im);
        im = document.createElement('img');
        box.bsIm = im;
        im.className = cls;
        im.setAttribute('data-src', url);
        im.onload = function () { $(im).addClass('bs-tk--on'); $(box).addClass('bs-tk--pic'); idone(im); };
        im.onerror = function () { idone(im); unImg(im); };
        box.insertBefore(im, box.firstChild);
        IQ.push(im);
        ipump();
    }
    function ipump() {
        while (iRun < IMG_PAR && IQ.length) {
            var im = IQ.shift();
            if (!im.parentNode) continue;
            iRun++;
            if (iRun > iMax) iMax = iRun;
            im.bsRun = 1;
            im.src = im.getAttribute('data-src');
        }
    }
    function idone(im) { if (im.bsRun) { im.bsRun = 0; iRun--; } ipump(); }
    function unImg(im) {
        var k = IQ.indexOf(im);
        if (k >= 0) IQ.splice(k, 1);
        im.onload = im.onerror = null;
        if (im.bsRun) { im.bsRun = 0; iRun--; }
        try { im.removeAttribute('src'); } catch (e) {}
        var p = im.parentNode;
        if (p) { if (p.bsIm === im) p.bsIm = null; $(p).removeClass('bs-tk--pic'); p.removeChild(im); }
        ipump();
    }
    function unAll(root) { var ims = root.querySelectorAll('img'); for (var i = 0; i < ims.length; i++) unImg(ims[i]); }
    /** Картинка карточки (первый потомок — коробка кадра) — убрать, если есть; без поиска по DOM. */
    function unCell(el) { var th = el && el.firstChild; if (th && th.bsIm) unImg(th.bsIm); }
    function fit(html) {
        try {
            var w = window.innerWidth || 0, h = window.innerHeight || 720, px = BASE_PX * h / 1080;
            // узкий портрет (телефон ≤720 px; визуальная проверка 2026-12-18: при 390 px шрифт от высоты — 17 px, сведения и кнопки
            // шли до 729 px и обрезались) — от ширины, не мельче 12 px; ТВ и ПК (альбомные) — как было
            if (w > 0 && w <= 720 && w < h) px = Math.min(px, Math.max(12, w / 30));
            html.style.fontSize = px.toFixed(2) + 'px';
        } catch (e) {}
    }
    /** Колесо мыши и тачпад (ПК; визуальная проверка 2026-12-18: экран двигался только пультом) — как стрелки вверх / вниз, не
     *  чаще шага в WHEEL_MS; фокус был в меню сверху — сначала в экран. Пульт ТВ колеса не шлёт: его путь не меняется. */
    var WHEEL_MS = 180;
    function wheel(html, self, move) {
        var at = 0;
        if (!html || typeof html.addEventListener !== 'function') return;
        html.addEventListener('wheel', function (e) {
            var dy = e.deltaY || 0, now = Date.now(), a = null;
            if (!dy || Math.abs(dy) < Math.abs(e.deltaX || 0) || now - at < WHEEL_MS) return;
            try { a = Lampa.Activity.active(); } catch (x) {}
            if (!a || !a.activity || a.activity.component !== self) return;
            at = now;
            if (!mine(self)) { try { Lampa.Controller.toggle('content'); } catch (x) {} }
            try { move(dy > 0 ? 'down' : 'up'); } catch (x) { log('колесо', x && x.message); }
        }, false);
    }
    function emPx(html) { return parseFloat(html.style.fontSize) || BASE_PX; }
    function mine(self) {
        try {
            var C = Lampa.Controller, a = Lampa.Activity.active(), en = fn(C, 'enabled') ? C.enabled() : null;
            return !!a && a.activity && a.activity.component === self && !!en && en.name === 'content';
        } catch (e) { return false; }
    }
    function toMenu() { try { Lampa.Controller.toggle('menu'); } catch (e) {} }
    function toHead() { if (!stream()) { try { Lampa.Controller.toggle('head'); } catch (e) {} } }
    /** Сдвиг (только transform); тот же сдвиг не пишем ещё раз — на каждое нажатие меньше работы. */
    function move3d(el, x, y) {
        var t = 'translate(' + x + ',' + y + ')';
        if (el.bsT === t) return;
        el.bsT = t;
        el.style.webkitTransform = el.style.transform = t;
    }
    /** Отложенный вызов f через ms после ПОСЛЕДНЕГО arm (как clearTimeout + setTimeout), но таймер на каждое нажатие не
     *  пересоздаётся: идёт один, при срабатывании досыпает остаток. Пульт листает — на нажатие только Date.now(). */
    function debounce(f) {
        var t = 0, at = 0, due = 0;
        function tick() {
            var left = due - at;                                  // таймер шёл до at; нажимали ещё — досыпаем разницу
            if (left > 1) { at = due; t = setTimeout(tick, left); return; }
            t = 0;
            f();
        }
        return {
            arm: function (ms) {
                due = Date.now() + ms;
                if (t && at <= due) return;                       // идущий таймер не позже срока — досыпит сам
                if (t) clearTimeout(t);
                at = due;
                t = setTimeout(tick, ms);
            },
            cancel: function () { if (t) { clearTimeout(t); t = 0; } }
        };
    }
    /** Окно из n (WIN) номеров вокруг i: [lo, hi]. */
    function win(i, len, n) {
        var lo = Math.max(0, i - 2), hi = Math.min(len - 1, lo + n - 1);
        return [Math.max(0, Math.min(lo, hi - n + 1)), hi];
    }

    /** Карточка ряда — кадр 16:9 с названием (it.label — подпись, it.prog — доля просмотра, it.soon — дата премьеры). */
    function wideCard(it) {
        var c = it.card, el = div('bs-tk__card selector'), th = div('bs-tk__th', el), nm = c.name || c.original_name || '';
        div('bs-tk__ph', th, nm);
        var cap = div('bs-tk__cap', th);
        div('bs-tk__ct', cap, nm);
        if (it.label) div('bs-tk__cs', cap, it.label);
        else if (it.soon && c.first_air_date) div('bs-tk__cs', cap, 'с ' + dateRu(c.first_air_date));
        if (it.prog > 0) { var bar = div('bs-tk__bar', th), b = div('', bar); b.style.width = Math.round(it.prog * 100) + '%'; }
        el.setAttribute('data-pic', c.backdrop_path ? img(c.backdrop_path, 'w300') : img(c.poster_path, 'w300'));
        if (!c.backdrop_path) el.className += ' bs-tk__card--poster';
        return el;
    }

    /* ---------- экран раздела ---------- */

    function Screen(object) {
        var self = this, dead = false, day = today(), owner = {}, sl = look(), Y = sl ? LAY.s : LAY.c;
        var html = div('bs-tk layer--wheight' + (sl ? ' bs-tk--s' : '')), bg = div('bs-tk__bg', html), shade = div('bs-tk__shade', html);
        var panel = div('bs-tk__panel', html), kick = div('bs-tk__kick', panel, TITLE), name = div('bs-tk__name', panel, ' ');
        var metaEl = div('bs-tk__meta', panel), descr = div('bs-tk__descr', panel), btns = div('bs-tk__btns', panel);
        var list = div('bs-tk__list', html), lines = div('bs-tk__lines', list);
        var L = [], cur = 0, bill = null, failed = false, imgC = null, dirty = true, shown = null, away = false, viewEm = 60, listH = 0, added = [], stale = 0, rowsOn = false;
        // кадр афиши — через IMG_DELAY после последнего нажатия; окно рядов, картинки, коллекция — через LAZY_MS
        var imgT = debounce(function () { if (!dead && !away && imgC) backdrop(img(imgC.backdrop_path, 'w780')); });
        // коллекцию — только пока пульт у нас: в меню / шапке её не перехватываем (ревью Fable 2.4.62), вернёмся — toggle соберёт (dirty)
        var lazyT = debounce(function () { if (!dead && !away) { after(); if (mine(self)) collect(Lampa.Controller, true); else dirty = true; } });
        kick.setAttribute('aria-hidden', 'true');
        shade.setAttribute('aria-hidden', 'true');

        function button(text, icon, cls, act) {
            var b = div('bs-tk__btn selector' + (cls ? ' ' + cls : ''), btns);
            b.innerHTML = icon;
            var s = document.createElement('span');
            s.textContent = text;
            b.appendChild(s);
            b.setAttribute('data-l', '0');
            b.setAttribute('data-i', String(hero ? hero.cells.length : 0));
            $(b).on('hover:enter', function () { try { act(); } catch (e) { log('кнопка', e && e.message); } }).on('hover:focus', onFocus);
            return b;
        }
        var hero = null;
        hero = { kind: 'hero', cells: [], data: [], idx: 0, ready: true };
        hero.cells.push(button('Смотреть', ICON_PLAY, 'bs-tk__btn--main', function () { watch(bill); }));
        hero.cells.push(button('Подробнее', ICON_INFO, '', function () { openFull(bill); }));
        hero.cells.push(button('Поиск', ICON_FIND, '', askSearch));
        hero.n = 3;
        L.push(hero);

        /** Ряд: оболочка постоянной высоты (места рядов не прыгают), карточки — только в окне у фокуса. */
        function line(title, kind) {
            var el = div('bs-tk__line' + (kind === 'chips' ? ' bs-tk__line--chips' : ''), lines);
            div('bs-tk__lt', el, title);
            var rv = div('bs-tk__rv', el), track = div('bs-tk__track', rv);
            var o = { kind: kind || 'row', el: el, track: track, rv: rv, cells: {}, data: [], n: 0, idx: 0, asked: false, ready: false, empty: false, live: false, pic: false, shift: 0, sk: null };
            if (kind !== 'chips') { o.sk = div('bs-tk__sk', track); for (var i = 0; i < 5; i++) div('bs-tk__card bs-tk__card--sk', o.sk).style.left = (i * Y.cp) + 'em'; }
            o.at = L.length;
            L.push(o);
            return o;
        }
        function fill(o, items, more) {
            o.data = items.slice();
            if (more) o.data.push({ all: more });
            o.n = o.data.length;
            o.ready = true;
            o.empty = !items.length;
            if (o.sk && o.sk.parentNode) o.sk.parentNode.removeChild(o.sk);
            o.sk = null;
            if (o.empty) o.el.style.display = 'none';
            draw(o);
            place();
        }
        /** Карточки ряда в окне: рисуем недостающие, убираем ушедшие (с картинками). */
        function draw(o) {
            if (o.kind === 'chips' || !o.ready) return;
            var w = o.live ? win(o.idx, o.n, WIN) : [0, -1], k, i;
            for (k in o.cells) if (o.cells.hasOwnProperty(k) && (+k < w[0] || +k > w[1])) {
                unCell(o.cells[k]);
                o.track.removeChild(o.cells[k]);
                delete o.cells[k];
                stale++;
            }
            for (i = w[0]; i <= w[1]; i++) if (!o.cells[i]) {
                var it = o.data[i], el;
                if (it.all) { el = div('bs-tk__card bs-tk__all selector'); div('bs-tk__allt', el, 'Смотреть все'); }
                else el = wideCard(it);
                el.style.left = (i * Y.cp) + 'em';
                el.setAttribute('data-l', String(o.at));
                el.setAttribute('data-i', String(i));
                (function (it) {
                    $(el).on('hover:enter', function () {
                        if (it.all) return it.all();
                        if (it.rec && window.BSContinue && fn(BSContinue, 'resume')) BSContinue.resume(it.rec); else openFull(it.card);
                    }).on('hover:focus', onFocus);
                })(it);
                o.track.appendChild(el);
                o.cells[i] = el;
                added.push(el);
            }
            for (k in o.cells) if (o.cells.hasOwnProperty(k)) {
                if (o.pic && !o.data[k].all) setImg(o.cells[k].firstChild, o.cells[k].getAttribute('data-pic'), 'bs-tk__img');
                else if (!o.pic) unCell(o.cells[k]);
            }
            o.drawn = o.live ? o.idx : -1;
        }

        /* ряды */
        var cont = contCards();
        if (cont.length) fill(line('Продолжить просмотр'), cont, null);
        var years = line('По годам', 'chips');
        [{ t: 'Все сериалы', y: '', all: true }].concat(yearChips(+day.slice(0, 4))).forEach(function (ch, i) {
            var el = div('bs-tk__chip selector' + (ch.all ? ' bs-tk__chip--all' : ''), years.track, ch.t);
            el.setAttribute('data-l', String(years.at));
            el.setAttribute('data-i', String(i));
            $(el).on('hover:focus', onFocus).on('hover:enter', function () {
                if (ch.all) return openGrid(loadFilter());
                var f = loadFilter();
                openGrid({ year: ch.y, genre: f.genre, status: f.status, sort: 'pop' });
            });
            years.cells[i] = el;
            years.data.push(ch);
        });
        years.n = years.data.length;
        years.ready = years.asked = true;
        rowsFor(day).forEach(function (r) { line(r.t).row = r; });

        /** Ряд не загрузился (сеть, TMDB): не прячем, спрашиваем снова при фокусе/возврате, но не раньше RETRY_MS (без круга). */
        function load(o, front) {
            if (o.asked || !o.row || (o.failAt && Date.now() - o.failAt < RETRY_MS)) return;
            o.asked = true;
            get(query(o.row.q, day), function (j) {
                if (dead) return;
                if (!j) {
                    o.asked = false;
                    o.failAt = Date.now();
                    failed = true;
                    if (!bill && cur === 0) show(null);
                    return;
                }
                o.failAt = 0;
                failed = false;
                var items = merge(j ? [j] : []).slice(0, ROW_MAX).map(function (c) { return { card: c, soon: o.row.soon }; });
                var more = j && items.length >= 12 && (j.total_pages || 1) > 1 ? function () { openGrid(gridOf(o.row)); } : null;
                fill(o, items, more);
                if (o.row.id === 'air' || (o.row.id === 'pop' && !bill)) feature(items);
                if (!away) { after(); place(); }
            }, owner, front);
        }
        /** Сетка «Смотреть все» ряда — тот же запрос, фильтры можно менять. */
        function gridOf(r) {
            var f = {}, k;
            for (k in r.q) if (r.q.hasOwnProperty(k)) f[k] = r.q[k];
            f.title = r.t;
            return f;
        }
        /** Афиша: популярный сериал, который сейчас выходит, — с кадром и русским описанием. */
        function feature(items) {
            if (bill) return;
            for (var i = 0; i < items.length; i++) {
                var c = items[i].card;
                if (c.backdrop_path && c.overview) { bill = c; break; }
            }
            if (bill && cur === 0) show(null);
        }

        /** Сверху — сведения: на афише — её сериал, на рядах — сериал в фокусе, на «По годам» — что там. */
        function show(it) {
            var chip = !!it && !it.card && !it.all, c = it && it.card ? it.card : bill;
            var key = chip ? 'chips' : c;
            if (shown === key && it) return;
            shown = key;
            if (chip) {
                name.textContent = 'По годам';
                metaEl.textContent = 'Все турецкие сериалы года — популярные, новые или с лучшими оценками';
                descr.textContent = '';
                return;
            }
            if (!c) { name.textContent = TITLE; metaEl.textContent = failed ? 'Не удалось загрузить — проверьте интернет' : 'Загрузка…'; descr.textContent = ''; return; }
            name.textContent = c.name || c.original_name || '';
            metaEl.textContent = meta(c, !it || !it.card ? 'Сейчас выходит' : it.soon && c.first_air_date ? 'Премьера ' + dateRu(c.first_air_date) : it.label || '');
            descr.textContent = c.overview || '';
            // адрес кадра — уже в таймере: Lampa.Api.img читает настройки (localStorage), на нажатие это лишнее
            imgC = c;
            imgT.arm(it ? IMG_DELAY : 0);
        }
        /** Кадр афиши: новый поверх (opacity), прежний убирается; недогруженные — сразу (не больше 2 в памяти). */
        function backdrop(url) {
            var all = bg.querySelectorAll('.bs-tk__bgimg'), i, on = null;
            for (i = 0; i < all.length; i++) {
                if (all[i].getAttribute('data-src') === url) return;
                if (/bs-tk--on/.test(all[i].className) && !on) on = all[i];
                else unImg(all[i]);
            }
            if (!url) { if (on) { $(on).removeClass('bs-tk--on'); setTimeout(function () { if (on.parentNode) unImg(on); }, 500); } return; }
            var im = document.createElement('img');
            im.className = 'bs-tk__bgimg';
            im.setAttribute('data-src', url);
            im.onload = function () {
                im.onload = im.onerror = null;
                if (dead) return;
                $(im).addClass('bs-tk--on');
                if (on) { $(on).removeClass('bs-tk--on'); setTimeout(function () { if (on.parentNode) unImg(on); }, 500); }
            };
            im.onerror = function () { unImg(im); };
            bg.appendChild(im);
            im.src = url;
        }

        /** Окно рядов: с карточками — от LIVE_UP выше фокуса до LIVE_DOWN ниже; с кадрами — ряд в фокусе и PIC_ROWS-1 ниже;
         *  данные — для рядов в NEAR+1 от фокуса (ближние — вперёд очереди). */
        function after() {
            var c = Math.max(cur, 1), seen = 0, i, o, back = 0, acc = 0, pull = rowsY().pull;
            // сколько видимых рядов (и «По годам» тоже) над фокусом попадает на экран, когда ряды подтянуты вниз
            for (i = c - 1; i >= 1 && acc < pull - 0.05; i--) if (!L[i].empty) { acc += L[i].kind === 'chips' ? Y.kh : Y.rh; back++; }
            for (i = 1; i < L.length; i++) {
                o = L[i];
                var d = i - c;
                if (d >= -1 && d <= NEAR + 1) load(o, d >= 0 && d <= 1);
            }
            // считаем по видимым рядам (пустые спрятаны)
            var pos = {}, n = 0;
            for (i = 1; i < L.length; i++) if (!L[i].empty) pos[i] = n++;
            var pc = pos[c] !== undefined ? pos[c] : 0;
            for (i = 1; i < L.length; i++) {
                o = L[i];
                if (o.kind === 'chips' || o.empty) continue;
                var p = pos[i] - pc, live = !away && p >= -Math.max(LIVE_UP, back) && p <= LIVE_DOWN, pic = live && p >= -back && p < PIC_ROWS;
                if (live !== o.live || pic !== o.pic || (live && o.drawn !== o.idx)) { o.live = live; o.pic = pic; draw(o); }
                if (live) seen++;
            }
            return seen;
        }
        function usable(o) { return o.ready && !o.empty && o.n > 0; }
        /** Сдвиг рядов: ряд в фокусе — наверху списка, но последний ряд не уходит выше низа экрана (в конце нет пустоты, 11j).
         *  pull — на сколько em ряд в фокусе ниже верха (тогда ряды над ним видны и получают кадры). */
        function rowsY() {
            var y = 0, t = 0, i, h;
            for (i = 1; i < L.length; i++) {
                if (L[i].empty) continue;
                h = L[i].kind === 'chips' ? Y.kh : Y.rh;
                if (i < cur) y += h;
                t += h;
            }
            var raw = y;
            if (listH > 0) y = Math.max(0, Math.min(y, t - listH));
            return { y: y, pull: raw - y };
        }
        /** Ряд в фокусе — сразу под сведениями; карточка в фокусе — слева, у конца ряда — последняя у края (только transform). */
        function place() {
            var y = rowsY().y, o = L[cur];
            move3d(lines, '0', (-y) + 'em');
            if (!o || o.kind === 'hero') return;
            if (o.kind === 'chips') {
                if (!o.xs) chipsAt(o);
                o.shift = Math.max(0, Math.min(o.xs[o.idx], o.wEm - viewEm + 2));
                move3d(o.track, (-o.shift) + 'em', '0');
                return;
            }
            o.shift = Math.max(0, Math.min(o.idx * Y.cp, o.n * Y.cp - (Y.cp - CW) - viewEm + 1));
            move3d(o.track, (-o.shift) + 'em', '0');
        }
        /** Места полосок «По годам» в em (у них разная ширина) — один замер. */
        function chipsAt(o) {
            var x0 = o.cells[0].offsetLeft, em = emPx(html), i;
            o.xs = [];
            for (i = 0; i < o.n; i++) o.xs.push((o.cells[i].offsetLeft - x0) / em);
            o.wEm = o.xs[o.n - 1] + o.cells[o.n - 1].offsetWidth / em;
        }
        /** Замеры — один раз при показе экрана, не на каждое нажатие: ширина рядов, места полосок. */
        function measure() {
            try {
                viewEm = Math.max(20, (list.offsetWidth || 1200) / emPx(html) - 2.4);
                listH = (list.offsetHeight || 0) / emPx(html);
                for (var i = 1; i < L.length; i++) if (L[i].kind === 'chips' && list.offsetWidth) chipsAt(L[i]);
            } catch (e) {}
        }
        function target() { var o = L[cur]; return o ? o.cells[Math.min(o.idx, o.n - 1)] || null : null; }
        /** Фокус — сначала (карточка уже в DOM, раскладка чистая: проверка ядра offsetParent ничего не пересчитывает),
         *  потом окно рядов и сдвиги (только запись стилей). */
        function focus() {
            if (!usable(L[cur]) && cur !== 0) cur = 0;
            var C = Lampa.Controller, t = target(), pre = !!(t && t.parentNode), o = L[cur];
            if (pre) { collect(C); C.collectionFocus(t, html); }
            if (rowsOn !== cur > 0) { rowsOn = cur > 0; $(html).toggleClass('bs-tk--rows', rowsOn); }
            if (pre) {
                // карточка в фокусе уже есть: сейчас — только сдвиги и сведения; окно рядов, картинки, загрузка — после кадра
                place();
                show(cur === 0 ? null : o.data[o.idx] || null);
                lazyT.arm(LAZY_MS);
                return;
            }
            lazyT.cancel();
            after();
            place();
            collect(C);
            t = target();
            if (t) C.collectionFocus(t, html);
            show(cur === 0 ? null : o.data[o.idx] || null);
        }
        /** Коллекция пульта: новые карточки — дописываем; ушедших накопилось много — собираем заново (одна выборка;
         *  ядро при этом снимает фокус — again: вернуть фокус на карточку). */
        function collect(C, again) {
            // после нажатия (again) собираем заново уже от 10 ушедших: короче коллекция — дешевле фокус ядра на каждое нажатие
            if (dirty || stale > (again ? 10 : 40) || !fn(C, 'collectionAppend')) {
                C.collectionSet(html);
                dirty = false;
                stale = 0;
                var t = again && mine(self) ? target() : null;
                if (t) C.collectionFocus(t, html);
            }
            else if (added.length) C.collectionAppend(added);
            added = [];
        }
        function move(dir) {
            var o = L[cur], i;
            if (dir === 'left') { if (o.idx > 0) { o.idx--; focus(); } else toMenu(); return; }
            if (dir === 'right') { if (o.idx < o.n - 1) { o.idx++; focus(); } return; }
            // пустые ряды пропускаем; ряд ещё грузится — ждём его (не перепрыгиваем)
            var step = dir === 'down' ? 1 : -1;
            for (i = cur + step; i >= 0 && i < L.length; i += step) {
                if (i === 0 || usable(L[i])) { cur = i; return focus(); }
                if (!L[i].empty) { after(); return; }
            }
            if (dir === 'up') toHead();
        }
        /** Фокус поставила сама Lampa (мышь, указка; события hover:* ядра не всплывают — слушаем на каждом элементе). */
        function onFocus() {
            var l = +this.getAttribute('data-l'), i = +this.getAttribute('data-i');
            if (!L[l] || (l === cur && i === L[l].idx)) return;
            cur = l;
            L[l].idx = i;
            focus();
        }

        this.create = function () {
            fit(html);
            wheel(html, self, move);
            show(null);
            // афиша — из «Сейчас выходят»: этот ряд — первым в очереди
            for (var i = 1; i < L.length; i++) if (L[i].row && L[i].row.id === 'air') load(L[i], true);
            after();
            return this.render();
        };
        this.start = function () {
            if (dead) return;
            var C = Lampa.Controller;
            away = false;
            body(true);
            C.add('content', {
                link: self,
                toggle: function () { fit(html); measure(); dirty = true; focus(); if (cur === 0 && bill) show(null); },
                up: function () { move('up'); },
                down: function () { move('down'); },
                left: function () { move('left'); },
                right: function () { move('right'); },
                back: function () {
                    if (cur > 0) { cur = 0; hero.idx = 0; return focus(); }
                    Lampa.Activity.backward();
                }
            });
            C.toggle('content');
        };
        /** Ушли на карточку или сетку — картинки рядов и афиши отпускаем (память ТВ), вернулись — грузятся снова. */
        function release() {
            away = true;
            imgT.cancel();
            lazyT.cancel();
            after();
            unAll(bg);
            shown = null;
        }
        this.pause = release;
        this.stop = release;
        this.render = function (js) { return js ? html : $(html); };
        this.destroy = function () {
            dead = true;
            imgT.cancel();
            lazyT.cancel();
            drop(owner);
            unAll(html);
            if (html.parentNode) html.parentNode.removeChild(html);
        };
        this._lines = function () { return L; };
    }

    /* ---------- сетка: год, жанр, статус, сортировка; поиск ---------- */

    function Grid(object) {
        var self = this, dead = false, day = today(), owner = {}, q = String(object.bs_q || ''), f = object.bs_f || loadFilter(), sl = look(), Y = sl ? LAY.s : LAY.c;
        var html = div('bs-tk bs-tk--grid layer--wheight' + (sl ? ' bs-tk--s' : '')), head = div('bs-tk__ghead', html);
        var kick = div('bs-tk__kick', head, TITLE), title = div('bs-tk__gtitle', head), sub = div('bs-tk__gsub', head);
        var bar = div('bs-tk__fbar', html), wrap = div('bs-tk__gwrap', html), grid = div('bs-tk__grid', wrap), msg = div('bs-tk__msg', wrap);
        var data = [], cells = {}, seen = {}, page = 0, pages = 1, busy = false, area = 'grid', idx = 0, bars = [], bidx = 0, cols = 6, rowsUp = 1, hEm = 0, dirty = true, gen = 0, away = false, added = [], stale = 0, own = false, phase = 1, from2 = -1;
        kick.setAttribute('aria-hidden', 'true');

        function chip(text, on, act) {
            var b = div('bs-tk__chip bs-tk__fchip selector' + (on ? ' bs-tk__chip--on' : ''), bar, text);
            b.setAttribute('data-b', String(bars.length));
            $(b).on('hover:enter', function () { try { act(); } catch (e) { log('фильтр', e && e.message); } }).on('hover:focus', onFocus);
            bars.push(b);
            return b;
        }
        function drawBar() {
            bar.innerHTML = '';
            bars = [];
            dirty = true;
            if (q) {
                chip('Искать во всех источниках', false, function () {
                    try { if (Lampa.Search && fn(Lampa.Search, 'open')) Lampa.Search.open({ input: q }); } catch (e) { log('поиск Lampa', e && e.message); }
                });
                return;
            }
            SORT_NAME.forEach(function (s) { chip(s[1], (f.sort || 'pop') === s[0], function () { set('sort', s[0]); }); });
            div('bs-tk__fsep', bar);
            chip('Год: ' + (yearName(f.year) || 'все'), !!yearName(f.year), function () {
                var items = [{ title: 'Все годы', v: '' }].concat(yearChips(+day.slice(0, 4)).map(function (y) { return { title: y.t, v: y.y }; }));
                pick('Год', items, f.year || '', function (v) { set('year', v); });
            });
            chip('Жанр: ' + (genreName(f.genre) || 'все').toLowerCase(), !!genreName(f.genre), function () {
                var items = [{ title: 'Все жанры', v: 0 }].concat(GENRES.map(function (g) { return { title: g[1], v: g[0] }; }));
                pick('Жанр', items, f.genre || 0, function (v) { set('genre', v); });
            });
            chip('Статус: ' + STATUS_NAME[STATUS.hasOwnProperty(f.status) ? f.status : ''].toLowerCase(), STATUS.hasOwnProperty(f.status), function () {
                pick('Статус', [{ title: 'Все', v: '' }, { title: 'Выходят сейчас', v: 'on' }, { title: 'Завершённые', v: 'ended' }], f.status || '', function (v) { set('status', v); });
            });
        }
        function pick(t, items, now, cb) {
            Lampa.Select.show({
                title: t,
                items: items.map(function (x) { return { title: x.title, v: x.v, selected: String(x.v) === String(now) }; }),
                onBack: function () { Lampa.Controller.toggle('content'); },
                onSelect: function (a) { Lampa.Controller.toggle('content'); cb(a.v); }
            });
        }
        /** Фильтр поменяли: свой запрос (поля ряда «Смотреть все» — даты серий, минимум оценок — остаются), помним, сначала. */
        function set(k, v) {
            if (String(f[k] || '') === String(v || '')) return;
            var n = {}, x;
            for (x in f) if (f.hasOwnProperty(x)) n[x] = f[x];
            n[k] = v;
            if (k === 'year') { delete n.from; delete n.to; delete n.airFrom; delete n.airTo; }   // свой год вместо границ ряда («Новинки 2026», «Новые серии на этой неделе»)
            delete n.title;
            f = n;
            saveFilter(f);
            var keep = bidx;
            drawBar();
            bidx = Math.min(keep, bars.length - 1);
            reset();
            if (mine(self)) focus();
        }
        function reset() {
            gen++;
            drop(owner);
            owner = {};
            unAll(grid);
            grid.innerHTML = '';
            data = []; cells = {}; seen = {}; page = 0; pages = 1; busy = false; idx = 0; added = []; stale = 0; phase = 1; from2 = -1;
            move3d(grid, '0', '0');
            title.textContent = q ? 'Поиск: ' + q : f.title || filterTitle(f);
            sub.textContent = '';
            $(html).toggleClass('bs-tk--sub', !!q);    // поиск: место под «Найдено: N» — сразу, сетка не прыгает при ответе (тестер 2.4.23 G)
            msg.textContent = 'Загрузка…';
            dirty = true;
            more();
        }
        function more() {
            if (busy || page >= pages || dead) return;
            busy = true;
            var g = gen, want = page + 1;
            if (q) {
                var got = [], left = 2;
                [1, 2].forEach(function (pg) {
                    get('search/tv?query=' + encodeURIComponent(q) + '&page=' + pg, function (j) {
                        got[pg - 1] = j;
                        if (--left || dead || g !== gen) return;
                        var res = merge(got, seen);
                        res.sort(function (a, b) { return (b.popularity || 0) - (a.popularity || 0); });
                        pages = page = 1;
                        done(res, !got[0] && !got[1]);
                    }, owner, true);
                });
                return;
            }
            var o = {}, k;
            for (k in f) if (f.hasOwnProperty(k)) o[k] = f[k];
            o.page = want;
            o.phase = phase;
            get(query(o, day), function (j) {
                if (dead || g !== gen) return;
                var ph = phase, n;
                if (j) { n = turn({ phase: phase }, want, j.total_pages, f.year); phase = n.phase; page = n.page; pages = n.pages; }
                var res = merge(j ? [j] : [], seen);
                if (ph === 2 && from2 < 0 && res.length) from2 = data.length;   // отсюда — начатые раньше: год плитки диапазоном
                // премьеры кончились пустой страницей — сразу шедшие в этом году (без «Ничего не нашлось» между ними)
                if (ph !== phase && !res.length) { busy = false; more(); return; }
                done(res, !j);
                // вся страница — повторы или без обложек: следующая (иначе сетка решит, что конец);
                // премьер мало — сразу и шедшие в этом году (фокус может стоять на фильтрах, тогда сетка сама не попросит)
                if (j && page < pages && ((!res.length && page < 20) || (ph !== phase && data.length < cols * 3))) more();
            }, owner, true);
        }
        function done(res, err) {
            busy = false;
            data = data.concat(res);
            msg.textContent = data.length ? '' : err ? 'Не удалось загрузить. Проверьте интернет и попробуйте ещё раз.' :
                q ? 'Турецких сериалов «' + q + '» не нашлось' : 'Ничего не нашлось — выберите другой год, жанр или статус.';
            sub.textContent = q && data.length ? 'Найдено: ' + data.length : '';
            $(html).toggleClass('bs-tk--sub', !!q || !!sub.textContent);     // подпись (или запрос) есть — место под неё (меню сверху «Стрима»)
            measure();
            draw();
            if (mine(self)) focus();
        }
        /** Столбцов — сколько постеров помещается; рядов над фокусом — 1, если два ряда помещаются по высоте. */
        function measure() {
            var em = emPx(html), w = (grid.clientWidth || 1200) / em, h = (wrap.offsetHeight || 600) / em;
            cols = Math.max(3, Math.floor((w + (Y.gpx - GW)) / Y.gpx));
            rowsUp = h >= Y.gpy * 2 + Y.gtop ? 1 : 0;
            hEm = h;
        }
        function card(i) {
            var c = data[i], el = div('bs-tk__pcard selector'), th = div('bs-tk__pth', el), nm = c.name || c.original_name || '';
            div('bs-tk__ph', th, nm);
            div('bs-tk__pt', el, nm);
            // начатые раньше — «2006–2026» вместо года премьеры (год совпадает с фильтром); оценку не ставим: в «Стриме» не влезает
            var rng = from2 >= 0 && i >= from2 ? span(year(c), f.year) : '';
            div('bs-tk__ps', el, rng || [year(c), c.vote_average && c.vote_count >= 5 ? '★ ' + (+c.vote_average).toFixed(1) : ''].filter(Boolean).join(' · '));
            el.setAttribute('data-pic', img(c.poster_path, 'w300'));
            el.setAttribute('data-i', String(i));
            $(el).on('hover:enter', function () { openFull(c); }).on('hover:focus', onFocus);
            return el;
        }
        /** Постеры в окне: ряды от 2 выше фокуса до 3 ниже (≤ 6 рядов в DOM), картинки — на 1 выше и 2 ниже. */
        function draw() {
            var row = Math.floor(idx / cols), lo = Math.max(0, (row - 2) * cols), hi = away ? -1 : Math.min(data.length - 1, (row + 4) * cols - 1), k, i;
            for (k in cells) if (cells.hasOwnProperty(k) && (+k < lo || +k > hi)) {
                unCell(cells[k]);
                grid.removeChild(cells[k]);
                delete cells[k];
                stale++;
            }
            for (i = lo; i <= hi; i++) {
                if (!cells[i]) {
                    cells[i] = card(i);
                    grid.appendChild(cells[i]);
                    added.push(cells[i]);
                }
                var el = cells[i], r = Math.floor(i / cols);
                el.style.left = ((i % cols) * Y.gpx) + 'em';
                el.style.top = (Y.gtop + r * Y.gpy) + 'em';
                if (r >= row - 1 && r <= row + 2) setImg(el.firstChild, el.getAttribute('data-pic'), 'bs-tk__img');
                else unCell(el);
            }
            var shift = Math.max(0, row - rowsUp) * Y.gpy;
            // в конце списка — не дальше последнего ряда: он встаёт к низу окна, а не наверх с пустотой под ним
            // (фокус при этом на экране: окно показывает ряды до последнего включительно)
            var last = Math.floor((data.length - 1) / cols);
            if (hEm > 0 && data.length) shift = Math.min(shift, Math.max(0, Y.gtop + (last + 1) * Y.gpy + (look() ? 0.8 : 1.8) - hEm));   // запас: год последнего ряда внутри 95%
            move3d(grid, '0', (-shift) + 'em');
        }
        function collect(C) {
            if (dirty || stale > 40 || !fn(C, 'collectionAppend')) { C.collectionSet(html); dirty = false; stale = 0; }
            else if (added.length) C.collectionAppend(added);
            added = [];
        }
        /** Как на экране раздела: фокус — до перестройки окна, если постер уже в DOM. */
        function focus() {
            var C = Lampa.Controller;
            // постеров ещё нет — фокус на фильтрах, но придут — встанет на первый постер (area не меняем)
            var on = area === 'grid' && !data.length && bars.length ? 'bar' : area;
            var t = on === 'bar' ? bars[bidx] : cells[idx], pre = !!(t && t.parentNode);
            own = true;                                                // свой фокус: onFocus не меняет area
            if (pre) { collect(C); C.collectionFocus(t, html); }
            if (on === 'grid') { draw(); if (idx >= data.length - cols * 2) more(); }
            collect(C);
            if (!pre) { t = on === 'bar' ? bars[bidx] : cells[idx]; if (t) C.collectionFocus(t, html); }
            own = false;
        }
        function move(dir) {
            if (area === 'grid' && !data.length) area = 'bar';
            if (area === 'bar') {
                if (dir === 'left') { if (bidx > 0) { bidx--; focus(); } else toMenu(); }
                else if (dir === 'right') { if (bidx < bars.length - 1) { bidx++; focus(); } }
                else if (dir === 'down') { if (data.length) { area = 'grid'; focus(); } }
                else toHead();
                return;
            }
            var col = idx % cols;
            if (dir === 'left') { if (col > 0) { idx--; focus(); } else toMenu(); }
            else if (dir === 'right') { if (col < cols - 1 && idx < data.length - 1) { idx++; focus(); } }
            else if (dir === 'down') {
                if (idx + cols < data.length) { idx += cols; focus(); }
                else if (Math.floor(idx / cols) < Math.floor((data.length - 1) / cols)) { idx = data.length - 1; focus(); }
                else more();
            }
            else if (idx - cols >= 0) { idx -= cols; focus(); }
            else if (bars.length) { area = 'bar'; focus(); }
            else toHead();
        }
        function onFocus() {
            if (own) return;
            var i = this.getAttribute('data-i'), b = this.getAttribute('data-b');
            if (i !== null && +i !== idx) { area = 'grid'; idx = +i; draw(); return; }
            if (b !== null) { area = 'bar'; bidx = +b; }
        }

        this.create = function () {
            fit(html);
            wheel(html, self, move);
            drawBar();
            reset();
            return this.render();
        };
        this.start = function () {
            if (dead) return;
            var C = Lampa.Controller;
            away = false;
            body(true);
            C.add('content', {
                link: self,
                toggle: function () { fit(html); measure(); dirty = true; focus(); },
                up: function () { move('up'); },
                down: function () { move('down'); },
                left: function () { move('left'); },
                right: function () { move('right'); },
                back: function () { Lampa.Activity.backward(); }
            });
            C.toggle('content');
        };
        function release() { away = true; draw(); }
        this.pause = release;
        this.stop = release;
        this.render = function (js) { return js ? html : $(html); };
        this.destroy = function () {
            dead = true;
            drop(owner);
            unAll(html);
            if (html.parentNode) html.parentNode.removeChild(html);
        };
    }

    /* ---------- «Стрим»: без шапки Lampa на этих экранах ---------- */

    function body(on) { try { $('body').toggleClass('bs-turk-on', !!on); } catch (e) {} }
    function onActivity(e) {
        if (e && e.type === 'start') body(e.component === COMP || e.component === GRID);
    }

    /* ---------- стили: только transform и opacity ---------- */

    function css(A) {
        var tr = function (p, v) { return '-webkit-' + p + ':' + v + ';' + p + ':' + v; };
        var flex = 'display:-webkit-box;display:-webkit-flex;display:flex';
        var grad = function (dir, wdir, stops) { return 'background:-webkit-linear-gradient(' + wdir + ',' + stops + ');background:linear-gradient(' + dir + ',' + stops + ')'; };
        var clamp = function (n) { return 'overflow:hidden;display:-webkit-box;-webkit-line-clamp:' + n + ';-webkit-box-orient:vertical'; };
        var ring = 'box-shadow:0 0 0 .16em #000,0 0 0 .34em #fff';    // фокус — как в «Стриме»
        return [
            'body.bs-stream-rail.bs-turk-on .head{display:none}',
            'body.bs-stream-rail.bs-turk-on .wrap__content,body.bs-stream-rail.bs-turk-on .wrap__left{padding-top:0}',
            'body.bs-turk-on .background{opacity:0}',
            '.bs-tk{position:relative;overflow:hidden;background:#000;color:#fff;font-size:' + BASE_PX + 'px}',
            '.bs-tk__bg{position:absolute;top:0;right:0;width:72%;height:62%;overflow:hidden}',
            '.bs-tk__bgimg{position:absolute;left:0;top:0;width:100%;height:100%;object-fit:cover;object-position:50% 20%;opacity:0;' + tr('transition', 'opacity .45s') + '}',
            '.bs-tk__bgimg.bs-tk--on{opacity:1}',
            '.bs-tk__shade{position:absolute;top:0;right:0;width:72%;height:62%;' + grad('90deg', 'left', '#000 0%,rgba(0,0,0,.6) 25%,rgba(0,0,0,0) 60%') + '}',
            '.bs-tk__shade:after{content:"";position:absolute;left:0;right:0;bottom:0;height:60%;' + grad('0deg', 'bottom', '#000 0%,rgba(0,0,0,.6) 45%,rgba(0,0,0,0) 100%') + '}',
            '.bs-tk__panel{position:absolute;left:2.4em;bottom:47%;width:36em;text-shadow:0 .06em .5em rgba(0,0,0,.6)}',
            '.bs-tk__kick,.bs-tk__ghead .bs-tk__kick{display:none;font-size:.91em;font-weight:800;letter-spacing:.12em;color:#9A9A9A;text-transform:uppercase;margin-bottom:.4em}',
            'body.bs-stream .bs-tk__kick{display:block}',
            '.bs-tk__name{font-size:2.9em;font-weight:800;line-height:1.05;letter-spacing:-.01em;' + clamp(2) + '}',
            '.bs-tk__meta{margin-top:.55em;color:#E5E5E5;font-size:1.3em;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
            '.bs-tk__descr{margin-top:.5em;color:#D2D2D2;line-height:1.45;font-size:1.3em;min-height:2.9em;' + clamp(3) + '}',
            '.bs-tk--rows .bs-tk__descr{-webkit-line-clamp:2}',
            '.bs-tk__btns{' + flex + ';margin-top:1.1em;' + tr('transition', 'opacity .25s') + '}',
            '.bs-tk--rows .bs-tk__btns{opacity:0}',
            '.bs-tk__btn{' + flex + ';-webkit-box-align:center;-webkit-align-items:center;align-items:center;height:2.6em;padding:0 1.4em 0 1.1em;margin-right:.8em;border-radius:.3em;background:rgba(109,109,110,.7);color:#fff;font-weight:700;font-size:1.3em;text-shadow:none;' + tr('transition', 'transform .15s') + '}',
            '.bs-tk__btn svg{width:1.3em;height:1.3em;margin-right:.55em}',
            '.bs-tk__btn--main{background:#fff;color:#000}',
            '.bs-tk__btn.focus{background:#fff;color:#000;' + ring + ';' + tr('transform', 'scale(1.05)') + '}',
            '.bs-tk__list{position:absolute;left:0;right:0;top:55%;bottom:0;overflow:hidden}',
            '.bs-tk__lines{' + tr('transition', 'transform .3s ease-out') + '}',
            '.bs-tk__line{height:' + RH + 'em;box-sizing:border-box;padding-bottom:.6em}',
            '.bs-tk__line--chips{height:' + KH + 'em}',
            '.bs-tk__track{position:relative;height:' + CH + 'em}',
            '.bs-tk__line--chips .bs-tk__track{height:auto}',
            '.bs-tk__sk{position:absolute;left:0;top:0}',
            '.bs-tk__lt{padding-left:1.85em;font-size:1.3em;font-weight:700;color:#E5E5E5;line-height:1.2;height:1.2em;margin-bottom:.5em;white-space:nowrap;overflow:hidden}',
            // поля — под рост карточки в фокусе и кольцо (.22 + .34em): rv режет всё, что за ними
            '.bs-tk__rv{overflow:hidden;padding:.7em 0 .7em 2.4em}',
            '.bs-tk__track{white-space:nowrap;' + tr('transition', 'transform .25s ease-out') + '}',
            '.bs-tk__card{position:absolute;top:0;width:' + CW + 'em;height:' + CH + 'em;border-radius:.35em;background:#1C1C1C;white-space:normal;' + tr('transition', 'transform .2s') + '}',
            '.bs-tk__card--sk{background:#141414}',
            '.bs-tk__card.focus{' + ring + ';' + tr('transform', 'scale(1.06)') + ';z-index:2}',
            '.bs-tk__th{position:absolute;left:0;top:0;right:0;bottom:0;border-radius:inherit;overflow:hidden;' + grad('135deg', '315deg', '#303030 0%,#141414 100%') + '}',
            '.bs-tk__img{position:absolute;left:0;top:0;width:100%;height:100%;object-fit:cover;opacity:0;' + tr('transition', 'opacity .25s') + '}',
            '.bs-tk__card--poster .bs-tk__img{object-position:50% 15%}',
            '.bs-tk__img.bs-tk--on{opacity:1}',
            '.bs-tk__ph{position:absolute;left:.6em;right:.6em;top:.5em;color:#8C8C8C;font-weight:800;font-size:.95em;line-height:1.2;' + clamp(2) + '}',
            '.bs-tk--pic .bs-tk__ph{display:none}',
            '.bs-tk__cap{position:absolute;left:0;right:0;bottom:0;padding:1.6em .6em .45em;' + grad('0deg', 'bottom', 'rgba(0,0,0,.92) 0%,rgba(0,0,0,.55) 60%,rgba(0,0,0,0) 100%') + '}',
            '.bs-tk__ct{font-size:1.3em;font-weight:800;line-height:1.2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
            '.bs-tk__cs{font-size:1.3em;color:#D2D2D2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
            '.bs-tk__badge{position:absolute;left:.45em;top:.45em;background:rgba(0,0,0,.78);color:#fff;padding:.2em .55em;border-radius:.25em;font-weight:700;font-size:.91em}',
            '.bs-tk__bar{position:absolute;left:.6em;right:.6em;bottom:.35em;height:.25em;border-radius:.13em;background:rgba(255,255,255,.35);overflow:hidden}',
            '.bs-tk__bar>div{height:100%;background:' + A + '}',
            '.bs-tk__all{background:#1C1C1C;' + flex + ';-webkit-box-align:center;-webkit-align-items:center;align-items:center;-webkit-box-pack:center;-webkit-justify-content:center;justify-content:center}',
            '.bs-tk__allt{font-size:1.15em;font-weight:800;color:#E5E5E5}',
            '.bs-tk__all.focus{background:#fff}.bs-tk__all.focus .bs-tk__allt{color:#000}',
            '.bs-tk__chip{display:inline-block;vertical-align:top;margin-right:.6em;padding:.5em 1.05em;border-radius:1.4em;background:rgba(255,255,255,.12);color:#E5E5E5;font-size:1.3em;font-weight:700;line-height:1.2;' + tr('transition', 'transform .15s') + '}',
            '.bs-tk__chip--all{background:rgba(255,255,255,.22);color:#fff}',
            '.bs-tk__chip--on{background:rgba(255,255,255,.9);color:#000}',
            '.bs-tk__chip.focus{background:#fff;color:#000;' + ring + ';' + tr('transform', 'scale(1.06)') + '}',
            /* сетка */
            '.bs-tk__ghead{position:absolute;left:2.4em;right:2.4em;top:1.1em}',
            '.bs-tk__gtitle{font-size:1.9em;font-weight:800;line-height:1.15;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
            '.bs-tk__gsub{margin-top:.15em;color:#A3A3A3;font-size:.95em;min-height:1.2em}',
            'body.bs-stream .bs-tk--grid .bs-tk__ghead{top:1.6em}',
            '.bs-tk__fbar{position:absolute;left:2em;right:1em;top:5.6em;white-space:nowrap;overflow:hidden;padding:.6em 0 .6em .8em}',
            'body.bs-stream .bs-tk--grid .bs-tk__fbar{top:7em}',
            '.bs-tk__fsep{display:inline-block;vertical-align:middle;width:.12em;height:1.6em;margin:0 .9em 0 .3em;background:#444}',
            '.bs-tk__gwrap{position:absolute;left:0;right:0;top:10em;bottom:0;overflow:hidden;padding:0 1em 0 2.4em}',
            'body.bs-stream .bs-tk--grid .bs-tk__gwrap{top:10.6em}',
            '.bs-tk__grid{position:relative;' + tr('transition', 'transform .3s ease-out') + '}',
            '.bs-tk__pcard{position:absolute;width:' + GW + 'em;' + tr('transition', 'transform .2s') + '}',
            '.bs-tk__pth{position:relative;height:' + GH + 'em;border-radius:.35em;overflow:hidden;' + grad('135deg', '315deg', '#303030 0%,#141414 100%') + '}',
            '.bs-tk__pcard.focus{' + tr('transform', 'scale(1.06)') + ';z-index:2}',
            '.bs-tk__pcard.focus .bs-tk__pth{' + ring + '}',
            // длинное слово («Сердцебиение») не режется сбоку: переносится, а что не влезло в две строки — «…» (тестер 2.4.23 H;
            // text-overflow сбоку в -webkit-box с line-clamp многоточия не рисует)
            // подписи — 1.3em, как в «Стриме» (аудит дизайна №11); год — с отступом от названия, не прилипает к двум строкам (№13)
            '.bs-tk__pt{margin-top:.55em;font-size:1.3em;font-weight:700;line-height:1.2;height:2.4em;word-wrap:break-word;' + clamp(2) + '}',
            '.bs-tk__ps{margin-top:.5em;font-size:1.3em;line-height:1.25;color:#A3A3A3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
            '.bs-tk__msg{position:absolute;left:2.4em;top:1.5em;right:2.4em;color:#BDBDBD;font-size:1.15em}',
            /* меню сверху (15-topnav.js: непрозрачная полоса .bs-tn поверх экрана): строка «Турецкие сериалы» уходила под неё
             * (визуальная проверка 2026-12-18: обрезана полосой на 1920 и 1280). Раздел и так выбран в меню — строку не показываем
             * (как у сетки), название — в одну строку: высота сведений не зависит от названия и остаётся ниже полосы меню */
            'body.bs-stream-top.bs-tn-on.bs-tn-web .bs-tk--s .bs-tk__panel .bs-tk__kick{display:none}',
            'body.bs-stream-top.bs-tn-on.bs-tn-web .bs-tk--s .bs-tk__name{-webkit-line-clamp:1}',
            /* узкий портрет (телефон): сведения и кнопки — во всю ширину экрана (было 40em = 690 px на экране 390), кнопки — в
             * несколько строк; шрифт экрана при этом — от ширины (fit) */
            '@media screen and (max-width:720px) and (orientation:portrait){' +
                'body .bs-tk .bs-tk__panel{left:1.2em;right:1.2em;width:auto}' +
                'body .bs-tk .bs-tk__btns{-webkit-flex-wrap:wrap;flex-wrap:wrap}' +
                'body .bs-tk .bs-tk__btn{margin:0 1.2em .6em 0}' +
                'body .bs-tk .bs-tk__bg,body .bs-tk .bs-tk__shade{width:100%}' +
            '}',
            // название сериала на телефоне — как .full-start-new__title ядра (app.css: 2.8em до 580 px, 2.6em до 480 px); было 3em.
            // Только bs-tn-web (телефон / ПК; на ТВ класса нет)
            '@media screen and (max-width:580px){html body.bs-tn-web .bs-tk.bs-tk--s .bs-tk__name{font-size:2.8em}}',
            '@media screen and (max-width:480px){html body.bs-tn-web .bs-tk.bs-tk--s .bs-tk__name{font-size:2.6em}}'
        ].concat(streamCss(tr, grad)).join('\n');
    }
    /** Вид «Стрима» (вид D, parts/bsstream/80-settings-css-export.js): фон — ночь, панели — сумерки / вечер, текст — экран /
     *  туман; солнце — только полоса просмотра. Кнопки и полоски — «таблетки»: в фокусе белая заливка слоем ::before (проявляется
     *  прозрачностью) и рост 1.1; выбранная полоска — вечер, жирный текст и черта снизу (без фокуса она не белая). Карточки и
     *  постеры — скругление .7em, в фокусе рост 1.1 и светлая рамка снаружи слоем ::after с тёмным ободком, без свечения.
     *  Текст — не меньше 1.3em (28,6 px при 1920, 19 при 1280: правило 25). Движутся только transform и opacity (.16 с);
     *  слабый ТВ (bs-stream-lite) — без переходов. Всё — внутри .bs-tk--s: «Как в Lampa» не меняется. */
    function streamCss(tr, grad) {
        var NIGHT = '#0B1326', DUSK = '#17213D', EVE = '#26345A', SCR = '#F3F5FA', FOG = '#A9B3CB', SUN = '#FFB547';
        var BTN = 'rgba(38,52,90,.8)', BTX = 'rgba(243,245,250,.8)', NA = function (a) { return 'rgba(11,19,38,' + a + ')'; };
        var EASE = 'cubic-bezier(.2,.8,.2,1)', R = '.7em', PILL = '999px', X = '.bs-tk--s ', G = 'body .bs-tk--s.bs-tk--grid ', GT = 'body:not(.bs-tn-web) .bs-tk--s.bs-tk--grid ', LITE = 'body.bs-stream-lite .bs-tk--s ';
        var move = tr('transition', 'transform .16s ' + EASE), fade = tr('transition', 'opacity .16s ' + EASE);
        var all = function (sel, sfx) { return sel.split(',').map(function (x) { return X + x + (sfx || ''); }).join(','); };
        var lite = function (sel, sfx) { return sel.split(',').map(function (x) { return LITE + x + (sfx || ''); }).join(','); };
        // «таблетка»: белая заливка — слой ::before, текст — ночь, рост scale
        var fill = function (sel, scale) {
            return [all(sel) + '{position:relative;z-index:0;' + move + '}',
                all(sel, ':before') + '{content:"";position:absolute;left:0;top:0;right:0;bottom:0;z-index:-1;border-radius:inherit;pointer-events:none;border:4px solid #74829D;background:' + SCR + ';opacity:0;' + fade + '}',
                all(sel, '.focus') + '{color:' + NIGHT + ';box-shadow:none;' + tr('transform', 'scale(' + scale + ')') + '}',
                all(sel, '.focus:before') + '{opacity:1}',
                lite(sel) + ',' + lite(sel, ':before') + '{-webkit-transition:none;transition:none}'];
        };
        // Светлая рамка снаружи и тёмный ободок поверх любого постера.
        var frame = function (sel, edge) {
            return [all(sel) + '{' + move + '}',
                all(sel, ':after') + '{content:"";position:absolute;left:-' + edge + ';top:-' + edge + ';right:-' + edge + ';bottom:-' + edge + ';z-index:3;border:' + edge + ' solid ' + SCR + ';border-radius:.92em;' +
                    'box-shadow:0 0 0 .14em ' + NA('.9') + ';pointer-events:none;opacity:0;' + fade + '}',
                all(sel, '.focus:after') + '{opacity:1}',
                lite(sel) + ',' + lite(sel, ':after') + '{-webkit-transition:none;transition:none}'];
        };
        return [
            /* экран раздела: фон, афиша, сведения */
            '.bs-tk.bs-tk--s{background:' + NIGHT + ';color:' + SCR + '}',
            X + '.bs-tk__shade{' + grad('90deg', 'left', NIGHT + ' 0%,' + NA('.6') + ' 25%,' + NA(0) + ' 60%') + '}',
            X + '.bs-tk__shade:after{' + grad('0deg', 'bottom', NIGHT + ' 0%,' + NA('.6') + ' 45%,' + NA(0) + ' 100%') + '}',
            X + '.bs-tk__panel{width:40em;text-shadow:0 .06em .5em ' + NA('.6') + '}',
            X + '.bs-tk__kick,' + X + '.bs-tk__ghead .bs-tk__kick{display:block;font-size:1.3em;font-weight:700;letter-spacing:.02em;text-transform:none;color:' + FOG + ';margin-bottom:.25em}',
            X + '.bs-tk__name{font-size:3em;line-height:1.05}',
            X + '.bs-tk__meta{margin-top:.5em;color:' + FOG + ';font-size:1.3em;font-weight:600}',
            X + '.bs-tk__descr{margin-top:.45em;color:' + SCR + ';font-size:1.3em;line-height:1.4;min-height:2.8em}',
            X + '.bs-tk__btns{margin-top:1.1em}',
            X + '.bs-tk__btn{height:2.6em;padding:0 1.2em 0 1em;margin-right:1.5em;border-radius:' + PILL + ';background:' + BTN + ';color:' + BTX + ';font-size:1.3em;text-shadow:none}',
            X + '.bs-tk__btn:first-child{' + tr('transform-origin', '0 50%') + '}',
            X + '.bs-tk__btn--main{background:' + BTN + ';color:' + SCR + ';font-weight:800}',
            /* ряды */
            X + '.bs-tk__line{height:' + LAY.s.rh + 'em}',
            X + '.bs-tk__line--chips{height:' + LAY.s.kh + 'em}',
            X + '.bs-tk__lt{padding-left:1.6em;font-size:1.5em;color:' + SCR + '}',
            X + '.bs-tk__rv{padding:1.1em 0 .9em 2.4em}',
            X + '.bs-tk__card{border-radius:' + R + ';background:' + DUSK + '}',
            X + '.bs-tk__card--sk{background:' + DUSK + '}',
            // название — в подписи внизу кадра; заглушка с тем же названием сверху не нужна
            X + '.bs-tk__th{' + grad('135deg', '315deg', EVE + ' 0%,' + DUSK + ' 100%') + '}',
            X + '.bs-tk__ph{display:none}',
            X + '.bs-tk__cap{padding:1.8em .55em .4em;' + grad('0deg', 'bottom', NA('.94') + ' 0%,' + NA('.6') + ' 60%,' + NA(0) + ' 100%') + '}',
            X + '.bs-tk__ct{font-size:1.3em;font-weight:700}',
            X + '.bs-tk__cs{font-size:1.3em;color:' + FOG + '}',
            X + '.bs-tk__badge{background:' + NA('.78') + ';color:' + SCR + ';font-size:1.3em}',
            X + '.bs-tk__bar{left:0;right:0;bottom:0;height:.3em;border-radius:0;background:' + NA('.75') + '}',
            X + '.bs-tk__bar>div{background:' + SUN + '}',
            X + '.bs-tk__all,' + X + '.bs-tk__all.focus{background:' + EVE + '}',
            X + '.bs-tk__allt,' + X + '.bs-tk__all.focus .bs-tk__allt{font-size:1.3em;color:' + SCR + '}',
            X + '.bs-tk__card.focus{box-shadow:none;' + tr('transform', 'scale(1.1)') + '}',
            /* полоски: годы, сортировка и фильтры сетки; выбранная — вечер, жирный текст и черта снизу */
            X + '.bs-tk__chip{margin-right:1.4em;padding:.5em 1.1em;border-radius:' + PILL + ';background:' + DUSK + ';color:' + FOG + ';font-size:1.3em;font-weight:600}',
            X + '.bs-tk__chip--all{background:' + BTN + ';color:' + SCR + ';font-weight:700}',
            X + '.bs-tk__chip--on{background:' + EVE + ';color:' + SCR + ';font-weight:800}',
            X + '.bs-tk__chip--on:after{content:"";position:absolute;left:30%;right:30%;bottom:.12em;height:.16em;border-radius:.08em;background:' + SCR + '}',
            X + '.bs-tk__chip--on.focus:after{opacity:0}',
            X + '.bs-tk__line--chips .bs-tk__chip:first-child,' + X + '.bs-tk__fbar .bs-tk__chip:first-child{' + tr('transform-origin', '0 50%') + '}',
            /* сетка: заголовок — как у экранов «Стрима» («Фильмы»), в безопасной зоне сверху (G — сильнее прежних правил «Стрима»
             * body.bs-stream .bs-tk--grid …) */
            G + '.bs-tk__ghead{top:2.5em}',
            X + '.bs-tk__gtitle{font-size:2.05em;color:' + SCR + '}',
            X + '.bs-tk__gsub{margin-top:.2em;color:' + FOG + ';font-size:1.3em;min-height:1.25em}',
            G + '.bs-tk__fbar{top:9.4em;left:1.6em;padding:.7em 0 .7em .8em}',
            X + '.bs-tk__fsep{background:' + EVE + ';height:1.9em;margin:0 1.4em 0 .1em}',
            G + '.bs-tk__gwrap{top:13.4em;padding-left:3.6em}',      // рамка первого постера (рост 1.1) — в безопасном поле 5%
            // ТВ (не телефон/ПК, bs-tn-web): общая левая линия «Стрима» 4.4em — меню, заголовок, фильтры и рамка первого постера
            GT + '.bs-tk__ghead{left:4.4em}',
            GT + '.bs-tk__fbar{left:3.6em}',
            GT + '.bs-tk__gwrap{padding-left:5.3em}',
            X + '.bs-tk__pth{overflow:visible;border-radius:' + R + ';' + grad('135deg', '315deg', EVE + ' 0%,' + DUSK + ' 100%') + '}',
            X + '.bs-tk__pth .bs-tk__img{border-radius:inherit}',
            X + '.bs-tk__pcard.focus{' + tr('transform', 'none') + '}',
            X + '.bs-tk__pcard.focus .bs-tk__pth{box-shadow:none;' + tr('transform', 'scale(1.1)') + '}',
            X + '.bs-tk__pcard.focus .bs-tk__pth:after{opacity:1}',
            X + '.bs-tk__pt{margin-top:1.25em;font-size:1.3em;height:2.4em;color:' + SCR + '}',
            X + '.bs-tk__ps{font-size:1.3em;color:' + FOG + '}',
            X + '.bs-tk__msg{color:' + FOG + ';font-size:1.3em}'
        ].concat(fill('.bs-tk__btn', 1.1), fill('.bs-tk__chip', 1.1), frame('.bs-tk__card', '4px'), frame('.bs-tk__pth', '4px'));
    }
    function addCss() {
        var old = document.getElementById(CSS_ID);
        if (old && old.getAttribute('data-accent') === accent()) return;
        if (old && old.parentNode) old.parentNode.removeChild(old);
        var s = document.createElement('style');
        s.id = CSS_ID;
        s.type = 'text/css';
        s.setAttribute('data-accent', accent());
        s.appendChild(document.createTextNode(css(accent())));
        (document.head || document.getElementsByTagName('head')[0] || document.body).appendChild(s);
    }

    /* ---------- запуск ---------- */

    var started = false;
    function ready() { return started; }
    function start() {
        if (started) return;
        try {
            if (!window.Lampa || !Lampa.Component || !fn(Lampa.Component, 'add') || !Lampa.Listener || !fn(Lampa.Listener, 'follow')) return log('нет API ядра');
            Lampa.Component.add(COMP, Screen);
            Lampa.Component.add(GRID, Grid);
            addCss();
            Lampa.Listener.follow('activity', onActivity);
            started = true;
        } catch (e) { log('запуск', e && e.message); }
    }
    /** Открыть раздел (пункт меню bsmenu.js); цвет акцента «Стрима» мог смениться — стили заново. */
    function openSection() {
        try { addCss(); } catch (e) {}
        open();
    }

    return { start: start, ready: ready, open: openSection, openGrid: openGrid, COMP: COMP, GRID: GRID,
        _query: query, _rows: rowsFor, _yearChips: yearChips, _yearRange: yearRange, _phases: phases, _turn: turn, _span: span, _keep: keep, _merge: merge, _isTurkish: isTurkish,
        _addDays: addDays, _get: get, _drop: drop, _cacheGet: cacheGet, _cachePut: cachePut, _filterTitle: filterTitle,
        _loadFilter: loadFilter, _saveFilter: saveFilter, _debounce: debounce, _contCards: contCards, _css: css, _Screen: Screen, _Grid: Grid,
        _setNet: function (f) { net = f; }, _reset: function () { mem = {}; memN = 0; Q = []; running = 0; waiting = {}; },
        _queue: function () { return { q: Q.slice(), running: running }; }, _imgMax: function () { return iMax; } };
})();
