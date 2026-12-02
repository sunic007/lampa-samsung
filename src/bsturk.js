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
 *     рядов дальше FAR от фокуса убираются (память ТВ);
 *   — анимации — только transform и opacity, без blur и backdrop-filter; нет setInterval и MutationObserver;
 *   — в «Стриме» шапка Lampa на этих экранах скрыта (свой класс bs-turk-on на body, как bs-stream-nohead bsstream.js).
 *  Все тексты из TMDB — через textContent. Всё здесь — свой код (MIT). Данные: TMDB (этот продукт использует API TMDB,
 *  но не одобрен и не сертифицирован TMDB). Чужих логотипов и фирменных цветов нет.
 */
var BSTurk = (function () {
    var COMP = 'bs_turk', GRID = 'bs_turk_grid', CSS_ID = 'bs-turk-css', KEY_F = 'bs_turk_filter', TITLE = 'Турецкие сериалы';
    var TTL = 30 * 60000, CACHE_MAX = 80, PAR = 2, NET_MS = 12000, IMG_DELAY = 300, NEAR = 2, FAR = 5, ROW_MAX = 20, FIRST_YEAR = 2010;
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
    /** Год из полосы → [с, по] для first_air_date ('' — без границы). */
    function yearRange(y) {
        y = String(y || '');
        if (/^\d{4}$/.test(y)) return [y + '-01-01', y + '-12-31'];
        if (y === '2000s') return ['2000-01-01', '2009-12-31'];
        if (y === 'old') return ['', '1999-12-31'];
        return ['', ''];
    }
    function yearName(y) { y = String(y || ''); return y === '2000s' ? '2000-е' : y === 'old' ? '1990-е и раньше' : /^\d{4}$/.test(y) ? y : ''; }
    function genreName(g) { for (var i = 0; i < GENRES.length; i++) if (GENRES[i][0] === +g) return GENRES[i][1]; return ''; }

    /** Запрос discover/tv: o — year ('2019', '2000s', 'old'), genre (id), status ('on' | 'ended'), sort ('pop' | 'new' | 'top'),
     *  from / to (first_air_date), airFrom / airTo (air_date — серии), vc (минимум оценок; по умолчанию 5, у «По оценке»
     *  50), page. Каждый параметр — один раз (повтор TMDB не прощает — «Invalid parameters»). day — сегодня. */
    function query(o, day) {
        o = o || {};
        var p = [], sort = SORTS.hasOwnProperty(o.sort) ? o.sort : 'pop', r = yearRange(o.year), from = o.from || r[0], to = o.to || r[1];
        p.push('with_original_language=tr');
        if (o.genre && BAD.indexOf(+o.genre) < 0) p.push('with_genres=' + (+o.genre));
        p.push('without_genres=' + BAD.join(','));
        p.push('sort_by=' + SORTS[sort]);
        // «Новые» — только уже вышедшие (иначе наверху анонсы без серий)
        if (sort === 'new' && day && (!to || to > day)) to = day;
        if (from) p.push('first_air_date.gte=' + from);
        if (to) p.push('first_air_date.lte=' + to);
        if (o.airFrom) p.push('air_date.gte=' + o.airFrom);
        if (o.airTo) p.push('air_date.lte=' + o.airTo);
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
    function askSearch() {
        try {
            Lampa.Input.edit({ title: 'Название турецкого сериала', value: '', free: true, nosave: true }, function (q) {
                q = String(q || '').replace(/^\s+|\s+$/g, '');
                if (q) openGrid(null, q);
                else { try { Lampa.Controller.toggle('content'); } catch (e) {} }
            });
        } catch (e) { log('поиск', e && e.message); }
    }

    /* ---------- общие части экранов ---------- */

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
    function setImg(box, url, cls) {
        var im = box.querySelector('img');
        if (!url) { if (im) unImg(im); return; }
        if (im && im.getAttribute('data-src') === url) return;
        if (!im) { im = document.createElement('img'); im.className = cls; box.insertBefore(im, box.firstChild); }
        im.setAttribute('data-src', url);
        im.onload = function () { $(im).addClass('bs-tk--on'); $(box).addClass('bs-tk--pic'); };
        im.onerror = function () { unImg(im); };
        im.src = url;
    }
    function unImg(im) {
        im.onload = im.onerror = null;
        try { im.removeAttribute('src'); } catch (e) {}
        var p = im.parentNode;
        if (p) { $(p).removeClass('bs-tk--pic'); p.removeChild(im); }
    }
    function fit(html) {
        try { html.style.fontSize = (BASE_PX * (window.innerHeight || 720) / 1080).toFixed(2) + 'px'; } catch (e) {}
    }
    function mine(self) {
        try {
            var C = Lampa.Controller, a = Lampa.Activity.active(), en = fn(C, 'enabled') ? C.enabled() : null;
            return !!a && a.activity && a.activity.component === self && !!en && en.name === 'content';
        } catch (e) { return false; }
    }
    function toMenu() { try { Lampa.Controller.toggle('menu'); } catch (e) {} }
    function toHead() { if (!stream()) { try { Lampa.Controller.toggle('head'); } catch (e) {} } }

    /** Карточка ряда — кадр 16:9 с названием (o.label — подпись, o.prog — доля просмотра, o.soon — дата премьеры). */
    function wideCard(c, o) {
        var el = div('bs-tk__card selector'), th = div('bs-tk__th', el);
        div('bs-tk__ph', th, c.name || c.original_name || '');
        var cap = div('bs-tk__cap', th);
        div('bs-tk__ct', cap, c.name || c.original_name || '');
        if (o && o.label) div('bs-tk__cs', cap, o.label);
        if (o && o.soon && c.first_air_date) div('bs-tk__badge', th, 'с ' + dateRu(c.first_air_date));
        if (o && o.prog > 0) { var bar = div('bs-tk__bar', th), b = div('', bar); b.style.width = Math.round(o.prog * 100) + '%'; }
        el.setAttribute('data-pic', c.backdrop_path ? img(c.backdrop_path, 'w300') : img(c.poster_path, 'w300'));
        if (!c.backdrop_path) $(el).addClass('bs-tk__card--poster');
        return el;
    }
    function pics(cells, on) {
        for (var i = 0; i < cells.length; i++) {
            var th = cells[i].firstChild, url = cells[i].getAttribute('data-pic');
            if (!th || !url) continue;
            if (on) setImg(th, url, 'bs-tk__img');
            else { var im = th.querySelector('img'); if (im) unImg(im); }
        }
    }

    /* ---------- экран раздела ---------- */

    function Screen(object) {
        var self = this, dead = false, day = today(), owner = {};
        var html = div('bs-tk layer--wheight'), bg = div('bs-tk__bg', html), shade = div('bs-tk__shade', html);
        var panel = div('bs-tk__panel', html), kick = div('bs-tk__kick', panel, TITLE), name = div('bs-tk__name', panel, ' ');
        var metaEl = div('bs-tk__meta', panel), descr = div('bs-tk__descr', panel), btns = div('bs-tk__btns', panel);
        var list = div('bs-tk__list', html), lines = div('bs-tk__lines', list);
        var L = [], cur = 0, bill = null, imgT = 0, dirty = true, shown = null;
        kick.setAttribute('aria-hidden', 'true');
        shade.setAttribute('aria-hidden', 'true');

        function button(text, icon, cls, act) {
            var b = div('bs-tk__btn selector' + (cls ? ' ' + cls : ''), btns);
            b.innerHTML = icon;
            var s = document.createElement('span');
            s.textContent = text;
            b.appendChild(s);
            $(b).on('hover:enter', function () { try { act(); } catch (e) { log('кнопка', e && e.message); } }).on('hover:focus', onFocus);
            return b;
        }
        var hero = { kind: 'hero', el: btns, cells: [
            button('Смотреть', ICON_PLAY, 'bs-tk__btn--main', function () { watch(bill); }),
            button('Подробнее', ICON_INFO, '', function () { openFull(bill); }),
            button('Поиск', ICON_FIND, '', askSearch)
        ], idx: 0, ready: true };
        L.push(hero);

        function line(title, kind) {
            var el = div('bs-tk__line', lines), t = div('bs-tk__lt', el, title), rv = div('bs-tk__rv', el), track = div('bs-tk__track', rv);
            for (var i = 0; i < 6; i++) div('bs-tk__card bs-tk__card--sk', track);
            var o = { kind: kind || 'row', el: el, track: track, rv: rv, title: t, cells: [], data: [], idx: 0, asked: false, ready: false, empty: false, pics: false, shift: 0 };
            L.push(o);
            return o;
        }
        function fill(o, items, more) {
            o.track.innerHTML = '';
            o.cells = [];
            o.data = [];
            items.forEach(function (it) {
                var el = wideCard(it.card, it);
                o.track.appendChild(el);
                o.cells.push(el);
                o.data.push(it);
                $(el).on('hover:enter', function () { if (it.rec && window.BSContinue && fn(BSContinue, 'resume')) BSContinue.resume(it.rec); else openFull(it.card); })
                    .on('hover:focus', onFocus);
            });
            if (more) {
                var all = div('bs-tk__card bs-tk__all selector', o.track);
                div('bs-tk__allt', all, 'Смотреть все');
                $(all).on('hover:enter', more).on('hover:focus', onFocus);
                o.cells.push(all);
                o.data.push(null);
            }
            o.ready = true;
            o.empty = !items.length;
            if (o.empty) o.el.style.display = 'none';
            o.pics = false;
            dirty = true;
            layout();
        }

        /* ряды */
        var cont = contCards();
        if (cont.length) {
            var lc = line('Продолжить просмотр');
            lc.asked = true;
            fill(lc, cont, null);
        }
        var years = line('По годам', 'chips');
        years.asked = true;
        years.track.innerHTML = '';
        [{ t: 'Все сериалы', y: '', all: true }].concat(yearChips(+day.slice(0, 4))).forEach(function (ch) {
            var el = div('bs-tk__chip selector' + (ch.all ? ' bs-tk__chip--all' : ''), years.track, ch.t);
            $(el).on('hover:focus', onFocus).on('hover:enter', function () {
                if (ch.all) return openGrid(loadFilter());
                var f = loadFilter();
                openGrid({ year: ch.y, genre: f.genre, status: f.status, sort: 'pop' });
            });
            years.cells.push(el);
            years.data.push(ch);
        });
        years.ready = true;
        rowsFor(day).forEach(function (r) { var o = line(r.t); o.row = r; });

        function load(o, front) {
            if (o.asked || !o.row) return;
            o.asked = true;
            get(query(o.row.q, day), function (j) {
                if (dead) return;
                var items = merge(j ? [j] : []).slice(0, ROW_MAX).map(function (c) { return { card: c, soon: o.row.soon }; });
                var more = j && items.length >= 12 && (j.total_pages || 1) > 1 ? function () { openGrid(gridOf(o.row)); } : null;
                fill(o, items, more);
                if (o.row.id === 'air' || (o.row.id === 'pop' && !bill)) feature(items);
                after();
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

        /** Сверху — сведения: на афише — её сериал, на рядах — сериал в фокусе. */
        function show(it) {
            var c = it ? it.card : bill, chip = it && it.t !== undefined && !it.card;
            if (shown === (chip ? 'chips' : c) && it !== null) return;
            shown = chip ? 'chips' : c;
            if (chip) {
                name.textContent = 'По годам';
                metaEl.textContent = 'Все турецкие сериалы года — популярные, новые или с лучшими оценками';
                descr.textContent = '';
                return;
            }
            if (!c) { name.textContent = TITLE; metaEl.textContent = 'Загрузка…'; descr.textContent = ''; return; }
            name.textContent = c.name || c.original_name || '';
            metaEl.textContent = meta(c, !it ? 'Сейчас выходит' : it.soon && c.first_air_date ? 'Премьера ' + dateRu(c.first_air_date) : it.label || '');
            descr.textContent = c.overview || '';
            clearTimeout(imgT);
            var url = img(c.backdrop_path, 'w780');
            imgT = setTimeout(function () { if (!dead) backdrop(url); }, it ? IMG_DELAY : 0);
        }
        function backdrop(url) {
            var old = bg.querySelector('.bs-tk__bgimg.bs-tk--on');
            if (old && old.getAttribute('data-src') === url) return;
            var im = document.createElement('img');
            im.className = 'bs-tk__bgimg';
            im.setAttribute('data-src', url);
            im.onload = function () {
                if (dead) return;
                $(im).addClass('bs-tk--on');
                var all = bg.querySelectorAll('.bs-tk__bgimg');
                for (var i = 0; i < all.length; i++) if (all[i] !== im) (function (x) { $(x).removeClass('bs-tk--on'); setTimeout(function () { if (x.parentNode) unImg(x); }, 500); })(all[i]);
            };
            im.onerror = function () { unImg(im); };
            if (!url) return;
            bg.appendChild(im);
            im.src = url;
        }

        /** Ряды рядом с фокусом — грузим (ближние — первыми), кадры — рядом, далёкие — убираем. */
        function after() {
            for (var i = 1; i < L.length; i++) {
                var o = L[i], d = Math.abs(i - Math.max(cur, 1));
                if (d <= NEAR + 1) load(o, d <= 1);
                if (!o.ready || o.empty) continue;
                if (d <= NEAR && !o.pics) { pics(o.cells, true); o.pics = true; }
                else if (d > FAR && o.pics) { pics(o.cells, false); o.pics = false; }
            }
        }
        function usable(o) { return o.ready && !o.empty && o.cells.length > 0; }
        /** Ряд в фокусе — сразу под сведениями; на афише — ряды ниже (только transform). */
        function layout() {
            var y = 0;
            if (cur > 0 && L[cur]) y = L[cur].el.offsetTop - (L[1] ? L[1].el.offsetTop : 0);
            lines.style.webkitTransform = lines.style.transform = 'translateY(' + (-y) + 'px)';
            var o = L[cur];
            if (o && o.track && o.cells[o.idx]) {
                var el = o.cells[o.idx], last = o.cells[o.cells.length - 1], view = o.rv.offsetWidth || 1200;
                var max = Math.max(0, last.offsetLeft + last.offsetWidth - view + 40);
                o.shift = Math.max(0, Math.min(el.offsetLeft - (o.cells[0] ? o.cells[0].offsetLeft : 0), max));
                o.track.style.webkitTransform = o.track.style.transform = 'translateX(' + (-o.shift) + 'px)';
            }
        }
        function target() { var o = L[cur]; return o && o.cells.length ? o.cells[Math.min(o.idx, o.cells.length - 1)] : null; }
        function focus() {
            var t = target();
            if (!t) { cur = 0; t = target(); }
            $(html).toggleClass('bs-tk--rows', cur > 0);
            var C = Lampa.Controller;
            if (dirty) { C.collectionSet(html); dirty = false; }
            layout();
            C.collectionFocus(t, html);
            var o = L[cur];
            show(cur === 0 ? null : o.data[o.idx] || (o.kind === 'chips' ? { t: '' } : null));
            after();
        }
        function move(dir) {
            var o = L[cur], i;
            if (dir === 'left') { if (o.idx > 0) { o.idx--; focus(); } else toMenu(); return; }
            if (dir === 'right') { if (o.idx < o.cells.length - 1) { o.idx++; focus(); } return; }
            if (dir === 'down') {
                for (i = cur + 1; i < L.length; i++) if (usable(L[i])) { cur = i; return focus(); }
                // ниже ещё грузится — подождём его
                after();
                return;
            }
            for (i = cur - 1; i >= 0; i--) if (i === 0 || usable(L[i])) { cur = i; return focus(); }
            toHead();
        }
        /** Фокус поставила сама Lampa (мышь, пульт с указкой; события hover:* ядра не всплывают — на каждом элементе). */
        function onFocus() {
            for (var i = 0; i < L.length; i++) {
                var k = L[i].cells.indexOf(this);
                if (k >= 0 && (i !== cur || k !== L[i].idx)) { cur = i; L[i].idx = k; $(html).toggleClass('bs-tk--rows', cur > 0); layout(); var o = L[cur]; show(cur === 0 ? null : o.data[k] || (o.kind === 'chips' ? { t: '' } : null)); after(); return; }
            }
        }

        this.create = function () {
            fit(html);
            show(null);
            after();
            // афиша — из «Сейчас выходят»: этот ряд — первым в очереди
            for (var i = 1; i < L.length; i++) if (L[i].row && L[i].row.id === 'air') load(L[i], true);
            return this.render();
        };
        this.start = function () {
            if (dead) return;
            var C = Lampa.Controller;
            body(true);
            C.add('content', {
                link: self,
                toggle: function () { fit(html); dirty = true; focus(); },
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
        this.pause = function () {};
        this.stop = function () {};
        this.render = function (js) { return js ? html : $(html); };
        this.destroy = function () {
            dead = true;
            clearTimeout(imgT);
            drop(owner);
            $(html).off();
            var ims = html.querySelectorAll('img');
            for (var i = 0; i < ims.length; i++) unImg(ims[i]);
            if (html.parentNode) html.parentNode.removeChild(html);
        };
        this._lines = function () { return L; };
        this._cur = function () { return cur; };
        this._mine = function () { return mine(self); };
    }

    /* ---------- сетка: год, жанр, статус, сортировка; поиск ---------- */

    function Grid(object) {
        var self = this, dead = false, day = today(), owner = {}, q = String(object.bs_q || ''), f = object.bs_f || loadFilter();
        var html = div('bs-tk bs-tk--grid layer--wheight'), head = div('bs-tk__ghead', html);
        var kick = div('bs-tk__kick', head, TITLE), title = div('bs-tk__gtitle', head), sub = div('bs-tk__gsub', head);
        var bar = div('bs-tk__fbar', html), wrap = div('bs-tk__gwrap', html), grid = div('bs-tk__grid', wrap), msg = div('bs-tk__msg', wrap);
        var cells = [], data = [], seen = {}, page = 0, pages = 1, busy = false, area = 'grid', idx = 0, bars = [], bidx = 0, cols = 6, shift = 0, dirty = true, gen = 0;
        kick.setAttribute('aria-hidden', 'true');

        function chip(text, on, act) {
            var b = div('bs-tk__chip bs-tk__fchip selector' + (on ? ' bs-tk__chip--on' : ''), bar, text);
            $(b).on('hover:enter', function () { try { act(); } catch (e) { log('фильтр', e && e.message); } }).on('hover:focus', onFocus);
            bars.push(b);
            return b;
        }
        function drawBar() {
            bar.innerHTML = '';
            bars = [];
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
            // свой год вместо границ ряда («Новинки 2026»)
            if (k === 'year') { delete n.from; delete n.to; }
            delete n.title;
            f = n;
            saveFilter(f);
            var keepB = bidx;
            drawBar();
            bidx = Math.min(keepB, bars.length - 1);
            reset();
        }
        function heading() {
            title.textContent = q ? 'Поиск: ' + q : f.title || filterTitle(f);
        }
        function reset() {
            gen++;
            drop(owner);
            owner = {};
            var ims = grid.querySelectorAll('img');
            for (var i = 0; i < ims.length; i++) unImg(ims[i]);
            grid.innerHTML = '';
            cells = []; data = []; seen = {}; page = 0; pages = 1; busy = false; idx = 0; shift = 0;
            grid.style.webkitTransform = grid.style.transform = 'translateY(0px)';
            heading();
            sub.textContent = '';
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
            get(query(o, day), function (j) {
                if (dead || g !== gen) return;
                if (j) { page = want; pages = j.total_pages || 1; }
                var res = merge(j ? [j] : [], seen);
                done(res, !j);
                // вся страница — повторы или без обложек: следующая (иначе сетка решит, что конец)
                if (j && !res.length && page < pages && page < 20) more();
            }, owner, true);
        }
        function done(res, err) {
            busy = false;
            res.forEach(function (c) {
                var el = div('bs-tk__pcard selector', grid), th = div('bs-tk__pth', el);
                div('bs-tk__ph', th, c.name || c.original_name || '');
                div('bs-tk__pt', el, c.name || c.original_name || '');
                div('bs-tk__ps', el, [year(c), c.vote_average && c.vote_count >= 5 ? '★ ' + (+c.vote_average).toFixed(1) : ''].filter(Boolean).join(' · '));
                el.setAttribute('data-pic', img(c.poster_path, 'w300'));
                $(el).on('hover:enter', function () { openFull(c); }).on('hover:focus', onFocus);
                cells.push(el);
                data.push(c);
            });
            msg.textContent = cells.length ? '' : err ? 'Не удалось загрузить. Проверьте интернет и попробуйте ещё раз.' :
                q ? 'Турецких сериалов «' + q + '» не нашлось' : 'Ничего не нашлось — выберите другой год, жанр или статус.';
            sub.textContent = cells.length ? (q ? 'Найдено: ' + cells.length : '') : '';
            dirty = true;
            measure();
            vis();
            if (mine(self)) {
                if (area === 'grid' && !cells.length && bars.length) area = 'bar';
                focus();
            }
        }
        function measure() {
            if (cells.length < 2) return;
            var top = cells[0].offsetTop, n = 1;
            while (n < cells.length && cells[n].offsetTop === top) n++;
            cols = Math.max(1, n);
        }
        /** Постеры — на видимых рядах и ещё 2 ниже; далёкие — убираем. */
        function vis() {
            var row = Math.floor(idx / cols);
            for (var i = 0; i < cells.length; i++) {
                var d = Math.abs(Math.floor(i / cols) - row), th = cells[i].firstChild, im = th.querySelector('img');
                if (d <= 3) { if (!im) setImg(th, cells[i].getAttribute('data-pic'), 'bs-tk__img'); }
                else if (d > 7 && im) unImg(im);
            }
        }
        function follow() {
            var el = cells[idx];
            if (!el) return;
            var rowH = el.offsetHeight + (cells[cols] ? cells[cols].offsetTop - cells[0].offsetTop - el.offsetHeight : 0);
            var y = el.offsetTop, view = wrap.offsetHeight || 600;
            if (y - shift + el.offsetHeight > view - 10) shift = y + el.offsetHeight - view + 20;
            if (y - shift < 10) shift = Math.max(0, y - Math.round(rowH * 0.1));
            grid.style.webkitTransform = grid.style.transform = 'translateY(' + (-shift) + 'px)';
        }
        function focus() {
            var C = Lampa.Controller;
            if (dirty) { C.collectionSet(html); dirty = false; }
            if (area === 'grid' && !cells.length) area = bars.length ? 'bar' : 'grid';
            var t = area === 'bar' ? bars[bidx] : cells[idx];
            if (!t) return;
            C.collectionFocus(t, html);
            if (area === 'grid') { follow(); vis(); if (idx >= cells.length - cols * 2) more(); }
        }
        function move(dir) {
            if (area === 'bar') {
                if (dir === 'left') { if (bidx > 0) { bidx--; focus(); } else toMenu(); }
                else if (dir === 'right') { if (bidx < bars.length - 1) { bidx++; focus(); } }
                else if (dir === 'down') { if (cells.length) { area = 'grid'; focus(); } }
                else toHead();
                return;
            }
            var col = idx % cols;
            if (dir === 'left') { if (col > 0) { idx--; focus(); } else toMenu(); }
            else if (dir === 'right') { if (col < cols - 1 && idx < cells.length - 1) { idx++; focus(); } }
            else if (dir === 'down') { if (idx + cols < cells.length) { idx += cols; focus(); } else if (Math.floor(idx / cols) < Math.floor((cells.length - 1) / cols)) { idx = cells.length - 1; focus(); } else more(); }
            else if (idx - cols >= 0) { idx -= cols; focus(); }
            else if (bars.length) { area = 'bar'; focus(); }
            else toHead();
        }
        function onFocus() {
            var k = cells.indexOf(this);
            if (k >= 0) { area = 'grid'; idx = k; follow(); vis(); return; }
            k = bars.indexOf(this);
            if (k >= 0) { area = 'bar'; bidx = k; }
        }

        this.create = function () {
            fit(html);
            drawBar();
            reset();
            return this.render();
        };
        this.start = function () {
            if (dead) return;
            var C = Lampa.Controller;
            body(true);
            C.add('content', {
                link: self,
                toggle: function () { fit(html); dirty = true; measure(); focus(); },
                up: function () { move('up'); },
                down: function () { move('down'); },
                left: function () { move('left'); },
                right: function () { move('right'); },
                back: function () { Lampa.Activity.backward(); }
            });
            C.toggle('content');
        };
        this.pause = function () {};
        this.stop = function () {};
        this.render = function (js) { return js ? html : $(html); };
        this.destroy = function () {
            dead = true;
            drop(owner);
            $(html).off();
            var ims = html.querySelectorAll('img');
            for (var i = 0; i < ims.length; i++) unImg(ims[i]);
            if (html.parentNode) html.parentNode.removeChild(html);
        };
        this._state = function () { return { area: area, idx: idx, bidx: bidx, cols: cols, n: cells.length, f: f, page: page, pages: pages }; };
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
            '.bs-tk__meta{margin-top:.55em;color:#E5E5E5;font-size:1.05em;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
            '.bs-tk__descr{margin-top:.5em;color:#D2D2D2;line-height:1.45;font-size:1.05em;min-height:2.9em;' + clamp(3) + '}',
            '.bs-tk--rows .bs-tk__descr{-webkit-line-clamp:2}',
            '.bs-tk__btns{' + flex + ';margin-top:1.1em;' + tr('transition', 'opacity .25s') + '}',
            '.bs-tk--rows .bs-tk__btns{opacity:0}',
            '.bs-tk__btn{' + flex + ';-webkit-box-align:center;-webkit-align-items:center;align-items:center;height:2.6em;padding:0 1.4em 0 1.1em;margin-right:.8em;border-radius:.3em;background:rgba(109,109,110,.7);color:#fff;font-weight:700;font-size:1.05em;text-shadow:none;' + tr('transition', 'transform .15s') + '}',
            '.bs-tk__btn svg{width:1.3em;height:1.3em;margin-right:.55em}',
            '.bs-tk__btn--main{background:#fff;color:#000}',
            '.bs-tk__btn.focus{background:#fff;color:#000;' + ring + ';' + tr('transform', 'scale(1.05)') + '}',
            '.bs-tk__list{position:absolute;left:0;right:0;top:55%;bottom:0;overflow:hidden}',
            '.bs-tk__lines{' + tr('transition', 'transform .3s ease-out') + '}',
            '.bs-tk__line{padding-bottom:.6em}',
            '.bs-tk__lt{padding-left:2.4em;font-size:1.3em;font-weight:700;color:#E5E5E5;margin-bottom:.1em}',
            '.bs-tk__rv{overflow:hidden;padding:.55em 0 .55em 2.4em}',
            '.bs-tk__track{white-space:nowrap;' + tr('transition', 'transform .25s ease-out') + '}',
            '.bs-tk__card{position:relative;display:inline-block;vertical-align:top;width:13em;height:7.3em;margin-right:.9em;border-radius:.35em;background:#1C1C1C;white-space:normal;' + tr('transition', 'transform .2s') + '}',
            '.bs-tk__card--sk{background:#141414}',
            '.bs-tk__card.focus{' + ring + ';' + tr('transform', 'scale(1.06)') + ';z-index:2}',
            '.bs-tk__th{position:absolute;left:0;top:0;right:0;bottom:0;border-radius:inherit;overflow:hidden;' + grad('135deg', '315deg', '#303030 0%,#141414 100%') + '}',
            '.bs-tk__img{position:absolute;left:0;top:0;width:100%;height:100%;object-fit:cover;opacity:0;' + tr('transition', 'opacity .25s') + '}',
            '.bs-tk__card--poster .bs-tk__img{object-position:50% 15%}',
            '.bs-tk__img.bs-tk--on{opacity:1}',
            '.bs-tk__ph{position:absolute;left:.6em;right:.6em;top:.5em;color:#8C8C8C;font-weight:800;font-size:.95em;line-height:1.2;' + clamp(2) + '}',
            '.bs-tk--pic .bs-tk__ph{display:none}',
            '.bs-tk__cap{position:absolute;left:0;right:0;bottom:0;padding:1.6em .6em .45em;' + grad('0deg', 'bottom', 'rgba(0,0,0,.92) 0%,rgba(0,0,0,.55) 60%,rgba(0,0,0,0) 100%') + '}',
            '.bs-tk__ct{font-size:1.02em;font-weight:800;line-height:1.2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
            '.bs-tk__cs{font-size:.91em;color:#D2D2D2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
            '.bs-tk__badge{position:absolute;left:.45em;top:.45em;background:rgba(0,0,0,.78);color:#fff;padding:.2em .55em;border-radius:.25em;font-weight:700;font-size:.91em}',
            '.bs-tk__bar{position:absolute;left:.6em;right:.6em;bottom:.35em;height:.25em;border-radius:.13em;background:rgba(255,255,255,.35);overflow:hidden}',
            '.bs-tk__bar>div{height:100%;background:' + A + '}',
            '.bs-tk__all{background:#1C1C1C;' + flex + ';-webkit-box-align:center;-webkit-align-items:center;align-items:center;-webkit-box-pack:center;-webkit-justify-content:center;justify-content:center}',
            '.bs-tk__allt{font-size:1.15em;font-weight:800;color:#E5E5E5}',
            '.bs-tk__all.focus{background:#fff}.bs-tk__all.focus .bs-tk__allt{color:#000}',
            '.bs-tk__chip{display:inline-block;vertical-align:top;margin-right:.6em;padding:.5em 1.05em;border-radius:1.4em;background:rgba(255,255,255,.12);color:#E5E5E5;font-size:1.05em;font-weight:700;line-height:1.2;' + tr('transition', 'transform .15s') + '}',
            '.bs-tk__chip--all{background:rgba(255,255,255,.22);color:#fff}',
            '.bs-tk__chip--on{background:rgba(255,255,255,.9);color:#000}',
            '.bs-tk__chip.focus{background:#fff;color:#000;' + ring + ';' + tr('transform', 'scale(1.06)') + '}',
            /* сетка */
            '.bs-tk__ghead{position:absolute;left:2.4em;right:2.4em;top:1.1em}',
            '.bs-tk__gtitle{font-size:1.9em;font-weight:800;line-height:1.15;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
            '.bs-tk__gsub{margin-top:.15em;color:#A3A3A3;font-size:.95em;min-height:1.2em}',
            'body.bs-stream .bs-tk--grid .bs-tk__ghead{top:1.6em}',
            '.bs-tk__fbar{position:absolute;left:2.4em;right:1em;top:5.6em;white-space:nowrap;overflow:hidden;padding:.45em 0 .45em .4em}',
            'body.bs-stream .bs-tk--grid .bs-tk__fbar{top:7em}',
            '.bs-tk__fsep{display:inline-block;vertical-align:middle;width:.12em;height:1.6em;margin:0 .9em 0 .3em;background:#444}',
            '.bs-tk__gwrap{position:absolute;left:0;right:0;top:9.2em;bottom:0;overflow:hidden;padding:0 1em 0 2.4em}',
            'body.bs-stream .bs-tk--grid .bs-tk__gwrap{top:10.6em}',
            '.bs-tk__grid{padding-top:.6em;' + tr('transition', 'transform .3s ease-out') + '}',
            '.bs-tk__pcard{position:relative;display:inline-block;vertical-align:top;width:8.4em;margin:0 1.1em 1.3em 0;' + tr('transition', 'transform .2s') + '}',
            '.bs-tk__pth{position:relative;height:12.6em;border-radius:.35em;overflow:hidden;' + grad('135deg', '315deg', '#303030 0%,#141414 100%') + '}',
            '.bs-tk__pcard.focus{' + tr('transform', 'scale(1.06)') + ';z-index:2}',
            '.bs-tk__pcard.focus .bs-tk__pth{' + ring + '}',
            '.bs-tk__pt{margin-top:.45em;font-size:1em;font-weight:700;line-height:1.2;height:2.4em;' + clamp(2) + '}',
            '.bs-tk__ps{font-size:.91em;color:#A3A3A3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
            '.bs-tk__msg{position:absolute;left:2.4em;top:1.5em;right:2.4em;color:#BDBDBD;font-size:1.15em}'
        ].join('\n');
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
        _query: query, _rows: rowsFor, _yearChips: yearChips, _yearRange: yearRange, _keep: keep, _merge: merge, _isTurkish: isTurkish,
        _addDays: addDays, _get: get, _drop: drop, _cacheGet: cacheGet, _cachePut: cachePut, _filterTitle: filterTitle,
        _loadFilter: loadFilter, _saveFilter: saveFilter, _contCards: contCards, _css: css, _Screen: Screen, _Grid: Grid,
        _setNet: function (f) { net = f; }, _reset: function () { mem = {}; memN = 0; Q = []; running = 0; waiting = {}; },
        _queue: function () { return { q: Q.slice(), running: running }; } };
})();
