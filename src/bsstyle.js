/*
 * «Стиль главной» — три вида главного экрана на выбор: «Кинозал», «Подборки», «Витрина». По умолчанию «Как в Lampa» —
 * тогда этот модуль ничего не делает: ни класса на странице, ни стилей, ни слушателей, ни запросов, главная — обычная Lampa.
 *
 *  Что видит человек (все три стиля):
 *   — сверху крупная афиша «Рекомендуем» — популярное за неделю (TMDB trending/all/week); листается только по пульту
 *     (вправо с последней кнопки) или раз в 15 с, пока экран виден. В «Кинозале» и «Витрине», пока человек листает
 *     ряды, афиша показывает карточку в фокусе; в «Кинозале» с карточки вверх на кнопки афиша остаётся на ней («Смотреть»,
 *     «Подробнее», «Позже» — для неё), вправо с последней кнопки — снова «Рекомендуем»;
 *   — ряд в фокусе — сразу под афишей (без пустой полосы); карточка в фокусе растёт вниз, не на название ряда;
 *   — первые ряды: «Рекомендуем вам» (TMDB recommendations по 1–3 последним фильмам из истории и закладок Lampa; у нового
 *     человека — популярное, TMDB movie/popular) и «Новинки месяца» (фильмы, вышедшие за 30 дней, по популярности); дальше —
 *     ряды самой Lampa как есть. Пустых рядов и пустой афиши не бывает: нет ответа — запасной список или ряда нет;
 *   — «Продолжить просмотр» — отдельная кнопка (пункт бокового меню в «Кинозале», раздел сверху в «Подборках» и «Витрине»):
 *     экран с начатыми фильмами и сериалами Sunic Apps (bscontinue.js), пусто — понятная подсказка.
 *  Ответы TMDB храним 6 часов (bs_style_cache, маленький) — второй запуск без ожидания; нет сети — старые (до 7 дней).
 *
 *  Как сделано. Только родными средствами ядра Lampa 3.x, без подмены его функций:
 *   — главная — компонент 'main' (класс Main: модули Items/Create/Next…, Emit.use). Lampa шлёт событие 'activity' с type
 *     'init' ДО create() компонента — в этот момент добавляем ему свой модуль через comp.use({...}): onCreate (панель
 *     над рядами; высоту рядов ядро считает само — scroll.minus(панель)), onInstance (ряд → его карточки), onBuild,
 *     onEmpty, onDestroy и onlyUp (стрелка вверх с первого ряда — на нашу панель, а не сразу в шапку);
 *   — ряды — Lampa.ContentRows (как ряды самой Lampa и bscontinue.js), запросы — Lampa.TMDB.api/key + Lampa.Reguest;
 *   — фокус карточки — событие ряда 'active' (Items: hover:focus → emit('active', карточка, данные)) — так же его
 *     слушает сама главная; для всех видов карточек, в том числе чужих;
 *   — широкие карточки — родной стиль карточки ядра params.style = {name: 'wide'} (картинка backdrop w780), как ряды
 *     «В высоком качестве» самой Lampa; данные ряда копируем, кеш Lampa не меняем;
 *   — экран «Продолжить просмотр» — родной класс ядра 'Category' (Lampa.Maker.make), сетка карточек как в разделах;
 *   — пульт — только Lampa.Controller и Navigator (как в шапке и меню Lampa): вверх/вниз/влево/вправо/ОК/Назад;
 *   — кнопки разделов сверху нажимают СУЩЕСТВУЮЩИЕ пункты бокового меню ('hover:enter', как пульт), пункты меню не
 *     переименовываем и не убираем (их ищут по тексту bsfeatures.js, bsmenu.js, bstv.js). Нет пункта — нет кнопки.
 *  Чего не делаем: не меняем настройки Lampa (размер, фон), не трогаем карточку фильма, нет setInterval и
 *  MutationObserver; кадр афиши — одна загрузка через 300 мс после остановки фокуса (листание не грузит десятки).
 *  Что-то из API ядра пропало или упало — пишем в журнал и возвращаем обычный вид Lampa (класс снимаем).
 *  Меняется стиль в настройках — главная перестраивается, как только закрыли настройки (Activity.replace()).
 *
 *  Всё здесь — свой код (MIT). Раскладка — по макетам владельца (Кинозал, Подборки, Витрина).
 */
var BSStyle = (function () {
    var KEY = 'bs_home_style';
    var STYLES = { lampa: 'Как в Lampa', kinozal: 'Кинозал', podborki: 'Подборки', vitrina: 'Витрина', stream: 'Стрим (как Netflix)' };
    var ORDER = ['lampa', 'kinozal', 'podborki', 'vitrina', 'stream'];
    var STREAM = 'stream';      // «Стрим» — свой модуль bsstream.js: стили этого модуля выключены, вид ведёт BSStream
    var CSS_ID = 'bs-style-css', PANEL_CTRL = 'bs_home_panel', IMG_DELAY = 300, ROTATE_MS = 15000;
    var CONT_COMP = 'bs_continue', CONT_TITLE = 'Продолжить просмотр', CONT_EMPTY = 'Здесь появятся фильмы, которые вы начали смотреть';

    function lsGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
    function lsSet(k, v) { try { window.localStorage.setItem(k, v); } catch (e) {} }
    function log(a, b) { try { console.log('BS style', a, b === undefined ? '' : b); } catch (e) {} }
    function isArr(a) { return Object.prototype.toString.call(a) === '[object Array]'; }
    function fn(o, k) { return !!o && typeof o[k] === 'function'; }
    function isTv(c) { return !!(c && (c.name || c.original_name || c.first_air_date || c.number_of_seasons || c.media_type === 'tv')); }
    /** «Нажать ОК» на элементе так же, как пульт (Lampa.Utils.trigger — родное событие): его ловят и обработчики ядра
     *  (addEventListener), и jQuery. $(el).trigger() до обработчиков ядра не доходит — карточка не открывалась (2.4.12). */
    function fire(el, name) {
        if (!el) return false;
        try { if (window.Lampa && Lampa.Utils && fn(Lampa.Utils, 'trigger')) { Lampa.Utils.trigger(el, name); return true; } } catch (e) {}
        try {
            var ev = document.createEvent('Event');
            ev.initEvent(name, false, true);
            el.dispatchEvent(ev);
            return true;
        } catch (e) { return false; }
    }

    /** Выбранный стиль; неизвестное значение — «Как в Lampa». */
    function current() {
        var v = lsGet(KEY);
        if (v && v.charAt(0) === '"') v = v.slice(1, -1);       // Lampa.Storage может записать строку в кавычках
        return STYLES.hasOwnProperty(v) ? v : 'lampa';
    }

    var state = { style: 'lampa', on: false, failed: false, follow: null, rebuild: null, rebuildAct: null, rows: null, appFollow: null };

    /* ---------- что нужно от ядра ---------- */

    /** Чего не хватает в Lampa для стилей ('' — всё есть). */
    function missing() {
        var L = window.Lampa;
        if (!L) return 'Lampa';
        if (!L.Listener || !fn(L.Listener, 'follow') || !fn(L.Listener, 'remove')) return 'Listener';
        if (!L.Controller || !fn(L.Controller, 'add') || !fn(L.Controller, 'toggle') || !fn(L.Controller, 'collectionSet') || !fn(L.Controller, 'collectionFocus')) return 'Controller';
        if (!L.Activity || !fn(L.Activity, 'active')) return 'Activity';
        if (!window.Navigator || !fn(window.Navigator, 'canmove') || !fn(window.Navigator, 'move')) return 'Navigator';
        if (typeof window.$ !== 'function') return 'jQuery';
        return '';
    }

    /* ---------- включить / выключить ---------- */

    function bodyClass(style, on) {
        try {
            var b = document.body;
            if (!b) return;
            for (var i = 0; i < ORDER.length; i++) $(b).removeClass('bs-style-' + ORDER[i]);
            if (on && style !== 'lampa') $(b).addClass('bs-style-' + style);
        } catch (e) {}
    }

    function addCss() {
        if (document.getElementById(CSS_ID)) return;
        var s = document.createElement('style');
        s.id = CSS_ID;
        s.type = 'text/css';
        s.appendChild(document.createTextNode(CSS));
        (document.head || document.getElementsByTagName('head')[0] || document.body).appendChild(s);
    }
    function removeCss() { var s = document.getElementById(CSS_ID); if (s && s.parentNode) s.parentNode.removeChild(s); }

    /** «Стрим» (bsstream.js) включить / выключить. true — включён. */
    function stream(on) {
        try {
            if (!window.BSStream) return false;
            if (on) return !!BSStream.enable();
            BSStream.disable();
        } catch (e) { log('стрим', e && e.message); }
        return false;
    }
    /** Варианты в настройках. «Стрим» — у всех (с экрана выбора вида bslook.js; раньше — только ТВ с bs_beta). */
    function shown() {
        var out = {};
        for (var i = 0; i < ORDER.length; i++) out[ORDER[i]] = STYLES[ORDER[i]];
        return out;
    }
    function streamOn() { try { return !!(window.BSStream && BSStream.on()); } catch (e) { return false; } }

    /** Включить стиль: класс на body, стили и один слушатель 'activity'. false — не получилось (вид Lampa). */
    function install(style) {
        if (style === STREAM) { uninstall(); return stream(true); }
        if (style === 'lampa' || !STYLES.hasOwnProperty(style)) { uninstall(); return false; }
        if (state.failed) return false;
        var miss = missing();
        if (miss) return fallback('нет ' + miss);
        try {
            state.style = style;
            if (!state.follow) {
                state.follow = function (e) { onActivity(e); };
                Lampa.Listener.follow('activity', state.follow);
            }
            addCss();
            bodyClass(style, true);
            state.on = true;
            return true;
        } catch (e) { return fallback(e && e.message); }
    }

    /** Выключить всё: класс, стили, слушатели, наши ряды и пункт меню. Нарисованная главная перестроится при выходе
     *  из настроек. */
    function uninstall() {
        try { if (state.follow && window.Lampa && Lampa.Listener && fn(Lampa.Listener, 'remove')) Lampa.Listener.remove('activity', state.follow); } catch (e) {}
        try { if (state.appFollow && window.Lampa && Lampa.Listener && fn(Lampa.Listener, 'remove')) Lampa.Listener.remove('app', state.appFollow); } catch (e) {}
        state.follow = state.appFollow = null;
        state.on = false;
        state.style = 'lampa';
        bodyClass('', false);
        try { removeCss(); } catch (e) {}
        removeRows();
        menuButton(false);
    }

    /** Не вышло — обычный вид Lampa до перезапуска (настройку человека не меняем). */
    function fallback(why) {
        log('вид Lampa:', why || 'ошибка');
        uninstall();
        state.failed = true;
        return false;
    }

    /** То, что можно сделать только с готовой Lampa: ряды на главной и пункт меню «Продолжить просмотр» (Кинозал). */
    function extras() {
        if (!state.on) return;
        try { addRows(); } catch (e) { log('ряды', e && e.message); }
        try { menuButton(state.style === 'kinozal'); } catch (e) { log('меню', e && e.message); }
    }

    function onActivity(e) {
        if (!e || e.type !== 'init' || e.component !== 'main' || !state.on) return;
        try {
            var comp = e.object && e.object.activity && e.object.activity.component;
            decorate(comp, state.style);
        } catch (x) { fallback('главная: ' + (x && x.message)); }
    }

    /* ---------- данные TMDB: кеш 6 ч ---------- */

    // CACHE_MAX: «Стрим» держит ~10 списков (топы, «Скоро», «Все смотрят», рекомендации…) — с запасом, без вытеснения по кругу
    var CACHE_KEY = 'bs_style_cache', FRESH = 6 * 3600000, STALE = 7 * 86400000, CACHE_MAX = 12, NET_MS = 6000, LIST_MAX = 20;
    var CARD_FIELDS = ['id', 'title', 'name', 'original_title', 'original_name', 'poster_path', 'backdrop_path', 'release_date',
        'first_air_date', 'vote_average', 'genre_ids', 'original_language'];

    /** Кеш целиком: из localStorage разбираем один раз, дальше — в памяти (пишет в него только этот модуль). */
    var cacheMem = null;
    function cacheAll() {
        if (cacheMem) return cacheMem;
        var o = null;
        try { o = JSON.parse(lsGet(CACHE_KEY) || 'null'); } catch (e) {}
        return (cacheMem = o && typeof o === 'object' && !isArr(o) ? o : {});
    }
    /** Список из кеша: fresh — только свежий (6 ч), иначе — не старше недели. null — нет. */
    function cacheGet(k, fresh, now) {
        var e = cacheAll()[k], age;
        if (!e || !isArr(e.r)) return null;
        age = (now || Date.now()) - (+e.t || 0);
        if (age < 0 || age > (fresh ? FRESH : STALE)) return null;
        return e.r;
    }
    function cachePut(k, r) {
        var all = cacheAll(), keys;
        all[k] = { t: Date.now(), r: r };
        keys = Object.keys(all).sort(function (a, b) { return (+all[b].t || 0) - (+all[a].t || 0); });
        for (var i = CACHE_MAX; i < keys.length; i++) delete all[keys[i]];
        try { lsSet(CACHE_KEY, JSON.stringify(all)); } catch (e) { log('кеш', e && e.message); }
    }
    /** Ряду — копии карточек: ядро дописывает им params (Utils.createInstance), в кеш и в другие ряды это попасть не должно.
     *  at — время данных из кеша (bs_vt): «Стрим» по нему знает, что рейтинг из прошлого списка старее пришедшего из сети
     *  (QA 2.4.68 BUG-002: один фильм — «5.7» в «Топ 10» из недельного кеша и «5.5» в свежем ряду). */
    function copies(r, at) {
        var out = [], c, k, i;
        for (i = 0; i < (r || []).length; i++) {
            c = {};
            for (k in r[i]) if (Object.prototype.hasOwnProperty.call(r[i], k)) c[k] = r[i][k];
            if (at > 0) c.bs_vt = at;
            out.push(c);
        }
        return out;
    }
    function cacheTime(k) { var e = cacheAll()[k]; return e ? +e.t || 0 : 0; }

    /** Карточка из ответа TMDB — только нужные поля (кеш маленький); люди и взрослое — нет. */
    function slim(x) {
        if (!x || typeof x !== 'object' || !(x.id > 0) || x.adult || x.media_type === 'person' || !(x.title || x.name) || !x.poster_path) return null;
        var c = { source: 'tmdb' };
        for (var i = 0; i < CARD_FIELDS.length; i++) if (x[CARD_FIELDS[i]] !== undefined && x[CARD_FIELDS[i]] !== null) c[CARD_FIELDS[i]] = x[CARD_FIELDS[i]];
        if (x.overview) c.overview = String(x.overview).slice(0, 400);
        if (x.media_type === 'tv' && !c.name) c.name = c.title;
        return c;
    }
    function slimAll(list) {
        var out = [], have = {}, c;
        for (var i = 0; i < (list || []).length && out.length < LIST_MAX; i++) {
            c = slim(list[i]);
            if (!c || have[(isTv(c) ? 't' : 'm') + c.id]) continue;
            have[(isTv(c) ? 't' : 'm') + c.id] = 1;
            out.push(c);
        }
        return out;
    }

    /** Запрос к TMDB родными средствами Lampa: ok(results[]) / err(). */
    function tmdb(path, ok, err) {
        var L = window.Lampa;
        if (!L || !L.TMDB || !fn(L.TMDB, 'api') || !fn(L.TMDB, 'key') || typeof L.Reguest !== 'function') return err();
        var url = L.TMDB.api(path + (path.indexOf('?') < 0 ? '?' : '&') + 'api_key=' + L.TMDB.key() + '&language=ru');
        var net = new L.Reguest();
        if (fn(net, 'timeout')) net.timeout(NET_MS);
        net.silent(url, function (j) { ok(j && isArr(j.results) ? j.results : []); }, function () { err(); });
    }

    /* Прошлый список — сразу, свежий — тихо в кеш. Обычный запуск ТВ — на следующий день: кеш старше 6 ч, и раньше каждый
     * ряд главной и афиша «Стрима» ждали свой ответ TMDB (до NET_MS + 1,5 с, если TMDB молчит) — экран стоял пустым, хотя
     * вчерашние списки лежали рядом. Теперь список не старше недели (STALE — тот же срок, что и при «сеть не ответила»)
     * отдаём сразу, а свежий запрашиваем после показа: по одному, начиная через REFRESH_WAIT (первые кадры и картинки
     * главной уже идут), и только в кеш — показанные ряды и афишу не перерисовываем (ничего не прыгает, фокус на месте);
     * свежее увидит следующая главная. Неудачу помним REFRESH_RETRY — мёртвый TMDB не дёргаем на каждое открытие. */
    var REFRESH_WAIT = 4000, REFRESH_GAP = 300, REFRESH_RETRY = 5 * 60000, refreshQ = [], refreshAt = {}, refreshOn = false;
    function refresh(k, path) {
        var now = Date.now();
        if (refreshAt[k] && now - refreshAt[k] >= 0 && now - refreshAt[k] < REFRESH_RETRY) return;
        refreshAt[k] = now;
        refreshQ.push([k, path]);
        if (!refreshOn) { refreshOn = true; setTimeout(refreshNext, REFRESH_WAIT); }
    }
    function refreshNext() {
        var q = refreshQ.shift(), done = false, guard = 0;
        if (!q) { refreshOn = false; return; }
        var next = function () { if (done) return; done = true; clearTimeout(guard); setTimeout(refreshNext, REFRESH_GAP); };
        guard = setTimeout(next, NET_MS + 1500);
        try {
            tmdb(q[1], function (res) {
                var r = slimAll(res);
                if (r.length && !done) cachePut(q[0], r);
                next();
            }, next);
        } catch (e) { next(); }
    }

    /** Список по ключу: свежий кеш — сразу; прошлый (до недели) — тоже сразу, свежий — фоном в кеш (refresh); кеша нет —
     *  сеть; нет ответа — []. cb зовётся ровно один раз. */
    function list(k, path, cb) {
        var fresh = cacheGet(k, true), done = false, timer = 0;
        if (fresh) return cb(copies(fresh, cacheTime(k)));
        var old = cacheGet(k, false);
        if (old) { cb(copies(old, cacheTime(k))); try { refresh(k, path); } catch (e) {} return; }
        var fin = function (r, at) { if (done) return; done = true; clearTimeout(timer); cb(copies(r, at)); };
        var stale = function () { fin(cacheGet(k, false) || [], cacheTime(k)); };
        timer = setTimeout(stale, NET_MS + 1500);
        try {
            tmdb(path, function (res) {
                var r = slimAll(res);
                if (r.length) { cachePut(k, r); fin(r); } else stale();
            }, stale);
        } catch (e) { stale(); }
    }

    function day(off) {
        var d = new Date(Date.now() + off * 86400000), m = d.getMonth() + 1, dd = d.getDate();
        return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (dd < 10 ? '0' : '') + dd;
    }

    function popular(cb) { list('popular', 'movie/popular', cb); }
    function trending(cb) { list('trend', 'trending/all/week', cb); }

    /** Новинки месяца: фильмы, вышедшие за 30 дней, по популярности; мало — «сейчас в кино». */
    function newRow(cb) {
        list('new', 'discover/movie?sort_by=popularity.desc&include_adult=false&vote_count.gte=3&primary_release_date.gte=' + day(-30) +
            '&primary_release_date.lte=' + day(0), function (r) {
            if (r.length >= 6) return cb(r);
            list('now', 'movie/now_playing', function (n) { cb(n.length > r.length ? n : r); });
        });
    }

    /** От чего рекомендовать: 1–3 последних из истории Lampa, потом закладки (смотрю, нравится, позже). */
    function seeds() {
        var out = [], have = {}, F = window.Lampa && Lampa.Favorite, types = ['history', 'book', 'like', 'wath'];
        if (!F || !fn(F, 'get')) return out;
        for (var t = 0; t < types.length && out.length < 3; t++) {
            var l = [];
            try { l = F.get({ type: types[t] }) || []; } catch (e) {}
            for (var i = 0; i < l.length && out.length < 3; i++) {
                var c = l[i];
                if (!c || !(c.id > 0) || (c.source && c.source !== 'tmdb' && c.source !== 'cub')) continue;
                var k = (isTv(c) ? 't' : 'm') + c.id;
                if (have[k]) continue;
                have[k] = 1;
                out.push({ id: c.id, tv: isTv(c) });
            }
        }
        return out;
    }
    function historyIds() {
        var ids = {};
        try { (Lampa.Favorite.get({ type: 'history' }) || []).forEach(function (c) { if (c && c.id) ids[(isTv(c) ? 't' : 'm') + c.id] = 1; }); } catch (e) {}
        return ids;
    }

    /** «Рекомендуем вам»: рекомендации TMDB по 1–3 последним; новый человек или мало — популярное. */
    function recRow(cb) {
        var s = seeds();
        if (!s.length) return popular(cb);
        var got = [], left = s.length;
        s.forEach(function (x, n) {
            list('rec:' + (x.tv ? 't' : 'm') + x.id, (x.tv ? 'tv/' : 'movie/') + x.id + '/recommendations', function (r) {
                got[n] = r;
                if (--left) return;
                var seen = historyIds(), out = [], have = {}, i, j, c, k;
                for (i = 0; i < s.length; i++) seen[(s[i].tv ? 't' : 'm') + s[i].id] = 1;
                for (j = 0; j < LIST_MAX; j++) for (i = 0; i < got.length; i++) {      // по очереди из каждого списка
                    c = got[i] && got[i][j];
                    if (!c) continue;
                    k = (isTv(c) ? 't' : 'm') + c.id;
                    if (seen[k] || have[k]) continue;
                    have[k] = 1;
                    out.push(c);
                }
                if (out.length >= 8) return cb(out.slice(0, LIST_MAX));
                popular(function (p) {
                    for (i = 0; i < p.length && out.length < LIST_MAX; i++) {
                        k = (isTv(p[i]) ? 't' : 'm') + p[i].id;
                        if (!have[k] && !seen[k]) { have[k] = 1; out.push(p[i]); }
                    }
                    cb(out);
                });
            });
        });
    }

    /* ---------- ряды на главной (Lampa.ContentRows) ---------- */

    var ROW_REC = 'Рекомендуем вам', ROW_NEW = 'Новинки месяца';
    function rowCall(load, title) {
        return function (params, screen) {
            if (!state.on || screen !== 'main') return;
            return function (call) {
                var done = false;
                var fin = function (r) {
                    if (done) return;
                    done = true;
                    call({ results: isArr(r) ? r.slice(0, LIST_MAX) : [], title: title });   // пустой ряд Lampa сама не рисует
                };
                setTimeout(function () { fin([]); }, NET_MS + 2000);   // главная не ждёт нас дольше 8 с (холодный старт без сети)
                try { load(fin); } catch (e) { log('ряд', e && e.message); fin([]); }
            };
        };
    }
    /** Зарегистрировать наши ряды (один раз). Порядок: «Рекомендуем вам», «Новинки месяца», дальше ряды Lampa. */
    function addRows() {
        if (state.rows) return true;
        var CR = window.Lampa && Lampa.ContentRows;
        if (!CR || !fn(CR, 'add')) return false;
        state.rows = [
            { name: 'bs_style_rec', title: ROW_REC, index: 0, screen: ['main'], call: rowCall(recRow, ROW_REC) },
            { name: 'bs_style_new', title: ROW_NEW, index: 1, screen: ['main'], call: rowCall(newRow, ROW_NEW) }
        ];
        for (var i = 0; i < state.rows.length; i++) CR.add(state.rows[i]);
        return true;
    }
    function removeRows() {
        if (!state.rows) return;
        try { for (var i = 0; i < state.rows.length; i++) Lampa.ContentRows.remove(state.rows[i]); } catch (e) {}
        state.rows = null;
    }

    /* ---------- «Продолжить просмотр»: отдельный экран ---------- */

    var CONT_ICON = '<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="2"/><path d="M10 8.5v7l5.5-3.5z" fill="currentColor"/></svg>';

    /** Карточки начатого — записи bscontinue.js (ОК продолжает с места), за ними история Lampa (как ряд ядра «Продолжить
     *  просмотр» — Favorite.continues: история без досмотренных и брошенных; там свежие первыми), без повторов. */
    var CONT_MAX = 40;
    function continueCards() {
        var own = [], seen = {}, out = [], i;
        try { own = window.BSContinue && fn(BSContinue, '_homeContinue') ? BSContinue._homeContinue() || [] : []; } catch (e) { own = []; }
        for (i = 0; i < own.length; i++) if (own[i] && own[i].id && !seen[own[i].id]) { seen[own[i].id] = 1; out.push(own[i]); }
        var F = window.Lampa && Lampa.Favorite, get = function (t) { try { var l = F.get({ type: t }); return isArr(l) ? l : []; } catch (e) { return []; } };
        if (F && fn(F, 'get')) {
            var hist = get('history'), skip = {};
            get('viewed').concat(get('thrown')).forEach(function (c) { if (c && c.id) skip[c.id] = 1; });
            for (i = 0; i < hist.length && out.length < CONT_MAX; i++) {
                var c = hist[i];
                if (!c || !c.id || seen[c.id] || skip[c.id]) continue;
                seen[c.id] = 1;
                var k, cp = {};
                for (k in c) if (c.hasOwnProperty(k)) cp[k] = c[k];             // копия: сетка ядра дописывает в карточку своё
                out.push(cp);
            }
        }
        return out;
    }
    /** Экран: сетка карточек родным классом ядра 'Category'; пусто — подсказка. */
    function continueComponent(object) {
        var cards = continueCards();
        object.params = object.params || {};
        object.params.empty = { title: CONT_TITLE, descr: CONT_EMPTY };
        var comp = Lampa.Maker.make('Category', object);
        comp.use({
            onCreate: function () {
                if (cards.length) this.build({ results: cards, total_pages: 1 }); else this.empty();
            },
            onInstance: function (item, data) {
                if (item && fn(item, 'use')) item.use({
                    onFocus: function () { try { Lampa.Background.change(Lampa.Utils.cardImgBackground(data)); } catch (e) {} }
                });
            }
        });
        return comp;
    }
    function registerContinue() {
        var L = window.Lampa;
        if (!L || !L.Component || !fn(L.Component, 'add') || !L.Maker || !fn(L.Maker, 'make')) return false;
        if (!fn(L.Component, 'get') || L.Component.get(CONT_COMP) !== continueComponent) L.Component.add(CONT_COMP, continueComponent);
        return true;
    }
    /** Открыть «Продолжить просмотр»; нет класса ядра — простой список; пусто — подсказка. */
    function openContinue() {
        if (registerContinue()) return Lampa.Activity.push({ url: '', title: CONT_TITLE, component: CONT_COMP, page: 1 });
        var cards = continueCards();
        if (!cards.length || !Lampa.Select) { try { Lampa.Noty.show(CONT_EMPTY); } catch (e) {} return 'empty'; }
        Lampa.Select.show({
            title: CONT_TITLE,
            items: cards.map(function (c) { return { title: c.title || c.name || '', subtitle: c.bs_label || '', card: c }; }),
            onSelect: function (a) {
                var c = a && a.card, em = c && c.params && c.params.emit;
                try {
                    if (em && fn(em, 'onlyEnter')) em.onlyEnter();
                    else if (c && c.id) Lampa.Activity.push({ url: '', component: 'full', id: c.id, method: c.first_air_date || c.number_of_seasons ? 'tv' : 'movie', card: c, source: c.source || 'tmdb' });   // из истории Lampa — карточка
                } catch (e) {}
            },
            onBack: function () { Lampa.Controller.toggle('content'); }
        });
        return 'select';
    }
    function menuButton(on) {
        try {
            var have = $('.menu [data-action="' + CONT_COMP + '"]');
            if (!on) { have.remove(); return; }
            if (have.length || !window.Lampa || !Lampa.Menu || !fn(Lampa.Menu, 'addButton')) return;
            var el = Lampa.Menu.addButton(CONT_ICON, CONT_TITLE, openContinue);
            el.attr('data-action', CONT_COMP);
            var main = $('.menu .menu__list:eq(0) [data-action="main"]');
            if (main.length) el.insertAfter(main);
        } catch (e) {}
    }

    /* ---------- главная ---------- */

    /** Добавить главной наш модуль. Бросает исключение, если у компонента нет нужного. */
    function decorate(comp, style) {
        if (!comp || !fn(comp, 'use') || !comp.html || !comp.scroll || !fn(comp.scroll, 'minus')) throw new Error('у главной нет use/html/scroll.minus');
        if (comp.__bsStyle) return;
        comp.__bsStyle = style;
        comp.use(homeModule(comp, style));
    }

    var TABS = {
        podborki: [['Для вас', 'home'], [CONT_TITLE, 'continue'], ['Фильмы', 'a:movie'], ['Сериалы', 'a:tv'], ['Мультики', 'kids'], ['ТВ-каналы', 't:Телеканалы'], ['Моё', 'a:favorite'], ['Поиск', 'search']],
        vitrina: [['Главная', 'home'], ['Продолжить', 'continue'], ['Фильмы', 'a:movie'], ['Сериалы', 'a:tv'], ['Мультики', 'kids'], ['Поиск', 'search']]
    };

    /** Существующий пункт меню (или кнопка шапки) для кнопки раздела; пустой набор — такого нет. */
    function target(t) {
        try {
            if (t === 'search') return $('.head .open--search').first();
            if (t === 'kids') {
                var k = $('.menu .menu__item[data-action="bs_kids"]').first();   // «Мультики» Sunic Apps (bsmenu.js)
                return k.length ? k : $('.menu .menu__item[data-action="cartoon"]').first();
            }
            if (t.indexOf('a:') === 0) return $('.menu .menu__item[data-action="' + t.slice(2) + '"]').first();
            if (t.indexOf('t:') === 0) {
                var name = t.slice(2);
                return $('.menu .menu__item').filter(function () { return $.trim($(this).find('.menu__text').text()) === name; }).first();
            }
        } catch (e) {}
        return $([]);
    }

    var GENRES = { 28: 'Боевик', 12: 'Приключения', 16: 'Мультфильм', 35: 'Комедия', 80: 'Криминал', 99: 'Документальный', 18: 'Драма',
        10751: 'Семейный', 14: 'Фэнтези', 36: 'История', 27: 'Ужасы', 10402: 'Музыка', 9648: 'Детектив', 10749: 'Мелодрама',
        878: 'Фантастика', 10770: 'Телефильм', 53: 'Триллер', 10752: 'Военный', 37: 'Вестерн', 10759: 'Боевик', 10762: 'Детский',
        10764: 'Реалити-шоу', 10765: 'Фантастика', 10766: 'Мыльная опера', 10767: 'Ток-шоу', 10768: 'Военный' };

    /** Название, которое можно показать: не пустое и не подпись ядра к пустому полю («Серия undefined», «undefined»). */
    function named(v) { v = v === null || v === undefined ? '' : String(v); return v && !/(^|\s)(undefined|NaN)$/.test(v) ? v : ''; }
    /** Отрывок CUB «Shots» (ряд на главной; ядро 3.5.1 ставит его между первыми рядами): у него нет своего названия —
     *  фильм в card_*, кадр в screen, у сериала сезон и серия. null — не отрывок. Его же читает «Стрим» (bsstream.js). */
    function shot(el) {
        if (!el || typeof el !== 'object' || !el.card_id || !named(el.card_title) || typeof el.screen !== 'string') return null;
        var tv = el.card_type === 'tv', year = String(el.card_year || '').slice(0, 4), c = { id: el.card_id, source: 'tmdb', poster_path: el.card_poster || '' };
        if (tv) { c.name = String(el.card_title); c.first_air_date = String(el.card_year || ''); }
        else { c.title = String(el.card_title); c.release_date = String(el.card_year || ''); }
        return { title: String(el.card_title), tv: tv, year: /^\d{4}$/.test(year) ? year : '', img: el.screen, card: c,
            season: tv && +el.season > 0 && +el.episode > 0 ? +el.season : 0, episode: tv && +el.season > 0 && +el.episode > 0 ? +el.episode : 0,
            voice: el.voice_name ? String(el.voice_name).slice(0, 40) : '' };
    }
    /** Что показать о карточке: {title, meta[], descr, img}. null — не карточка фильма. */
    function info(el) {
        if (!el || typeof el !== 'object') return null;
        var sh = shot(el);
        if (sh) {
            var sm = [sh.tv ? 'Сериал' : 'Фильм'], sa = '';
            if (sh.year) sm.push(sh.year);
            if (sh.season) sm.push(sh.season + ' сезон, ' + sh.episode + ' серия');
            try { if (sh.card.poster_path) sa = Lampa.Api.img(sh.card.poster_path, 'w500'); } catch (e) {}
            return { title: sh.title, meta: sm, descr: '', img: sh.img, alt: sa, card: sh.card, tv: sh.tv };
        }
        var d = el;
        // серия из расписания или карточка неизвестного ряда ядра без своего названия — её фильм / сериал
        if (!named(d.title) && !named(d.name) && d.card && typeof d.card === 'object') d = d.card;
        var title = named(d.title) || named(d.name);
        if (!title) return null;
        var tv = isTv(d);
        var year = String(d.release_date || d.first_air_date || '').slice(0, 4);
        var g = isArr(d.genre_ids) && d.genre_ids.length ? GENRES[d.genre_ids[0]] : (isArr(d.genres) && d.genres[0] && d.genres[0].name) || '';
        var meta = [tv ? 'Сериал' : 'Фильм'];
        if (/^\d{4}$/.test(year)) meta.push(year);
        if (g) meta.push(g);
        if (+d.vote_average > 0) meta.push('★ ' + parseFloat(d.vote_average + '').toFixed(1));   // округление — как у плашки ядра и у «Стрима» (vote)
        var img = '', alt = '';
        try {
            if (d.backdrop_path) img = Lampa.Api.img(d.backdrop_path, 'w780');
            else if (d.poster_path) img = Lampa.Api.img(d.poster_path, 'w500');
            else if (typeof d.background_image === 'string') img = d.background_image;
            if (d.backdrop_path && d.poster_path) alt = Lampa.Api.img(d.poster_path, 'w500');   // кадр не загрузился — постер
        } catch (e) {}
        return { title: String(title), meta: meta, descr: String(d.overview || d.description || ''), img: img || '', alt: alt, card: d, tv: tv };
    }

    /** Ряд обычных карточек фильмов, у большинства есть кадр (backdrop) — показать широкими (родной стиль 'wide'). */
    function widen(data, lineModule) {
        if (!data || !isArr(data.results) || !data.results.length || data.bs_wide) return false;
        // lineModule — «Стрим»: ряд со своим module (CUB: «Огонь!», «Топ 100», подборки) тоже в кадры, если карточки обычные
        if (data.line_type || data.cardClass || (data.params && (data.params.createInstance || (data.params.module && !lineModule)))) return false;
        var r, i, has = 0;
        for (i = 0; i < data.results.length; i++) {
            r = data.results[i];
            if (!r || typeof r !== 'object' || r.profile_path || !(r.title || r.name)) return false;
            if (r.params && (r.params.createInstance || r.params.module || (r.params.style && r.params.style.name && r.params.style.name !== 'default'))) return false;
            if (r.backdrop_path) has++;
        }
        if (has < data.results.length * 0.7) return false;
        // копии: данные главной Lampa держит в кеше — после смены стиля ряды должны быть прежними
        data.results = data.results.map(function (x) {
            var c = {}, p = {}, k;
            for (k in x) if (Object.prototype.hasOwnProperty.call(x, k)) c[k] = x[k];
            if (x.params) for (k in x.params) if (Object.prototype.hasOwnProperty.call(x.params, k)) p[k] = x.params[k];
            p.style = { name: 'wide' };
            c.params = p;
            return c;
        });
        data.bs_wide = true;
        return true;
    }

    /* «Смотреть» с главной (и «Эпизоды» «Стрима»): когда карточка откроется — нажать на ней «Смотреть» Sunic Apps
     * (bsmenu.js, .bs-watch) или «Онлайн», как это делает «▶️ Смотреть» из бота (bstg.js). Слушатель — на одну карточку,
     * не дольше минуты и только пока человек на ней: ушёл (Назад, другой экран) — ничего не нажимаем, и тот же фильм,
     * открытый потом вручную, сам не включится. obj — карточка уже на экране (активность ядра): жмём на ней сразу. */
    var watching = null;
    function cardIdOf(o) { return o && ((o.card && o.card.id) || (o.component === 'full' && o.id)); }
    function watchFor(id, obj) {
        var L = window.Lampa;
        if (!L || !L.Listener || !fn(L.Listener, 'follow')) return;
        if (watching) watching.stop();
        var w = { id: id, obj: null, dead: false }, t = 0;
        w.stop = function () {
            w.dead = true;
            try { L.Listener.remove('full', w.f); } catch (x) {}
            try { L.Listener.remove('activity', w.a); } catch (x) {}
            clearTimeout(t);
            if (watching === w) watching = null;
        };
        /** Карточка всё ещё та, что на экране, и её разметка в документе. */
        w.here = function (body) {
            try {
                if (!body || !body[0] || !document.body.contains(body[0])) return false;
                var a = L.Activity.active();
                return !w.obj || a === w.obj;
            } catch (x) { return false; }
        };
        w.press = function (body) {
            var tries = 0;
            (function press() {
                if (w.dead || !w.here(body)) return w.stop();
                // сериал в «Стриме» — его главная кнопка (bsstream.js: серия из «Все серии», источник по правилу 22)
                var b = body.find('.bs-sf-play').first();
                if (!b.length) b = body.find('.bs-watch').first();
                if (!b.length) body.find('.full-start__button').each(function () {
                    var x = $(this);
                    if (!b.length && (x.hasClass('lampac--button') || /^(Онлайн|Online)$/i.test($.trim(x.text())))) b = x;
                });
                if (b.length && document.body.contains(b[0])) { w.stop(); return fire(b[0], 'hover:enter'); }
                if (++tries < 20) setTimeout(press, 300); else w.stop();
            })();
        };
        w.f = function (e) {
            if (!e || (e.type !== 'complite' && e.type !== 'complete') || !e.body) return;
            var card = (e.data && e.data.movie) || (e.object && e.object.card);
            if (!card || card.id != id) return w.stop();
            if (e.object) w.obj = e.object;
            try { L.Listener.remove('full', w.f); } catch (x) {}
            w.press(e.body);
        };
        // другой экран (Назад на главную, другой фильм) — человек передумал
        w.a = function (e) {
            if (!e || e.type !== 'start') return;
            var o = e.object;
            if (w.obj ? o !== w.obj : cardIdOf(o) != id) w.stop();
        };
        t = setTimeout(w.stop, 60000);
        watching = w;
        if (fn(L.Listener, 'remove')) L.Listener.follow('activity', w.a);
        if (obj && obj.activity && fn(obj.activity, 'render')) {
            w.obj = obj;
            var body = null;
            try { body = $(obj.activity.render()); } catch (x) {}
            return w.press(body);
        }
        L.Listener.follow('full', w.f);
    }

    function homeModule(comp, style) {
        var h = { panel: null, hero: null, layers: [], front: 0, timer: 0, rot: 0, want: '', loader: null,
            data: null, el: null, lastPanel: null, dead: false, featured: [], fi: 0, mode: 'featured', row: '',
            onPanel: false, lastCtrl: '', compact: false, line: null, grow: 1, growDone: false, growTimer: 0, ctrlFollow: null };
        var follows = style !== 'podborki';             // Кинозал и Витрина: афиша — карточка в фокусе

        function div(cls, parent, text) {
            var d = document.createElement('div');
            d.className = cls;
            if (text) d.textContent = text;
            if (parent) parent.appendChild(d);
            return d;
        }

        /* --- панель: разделы, афиша, кнопки --- */
        function build() {
            var root = comp.html, panel, inf, btns, ground, i;
            $(root).addClass('bs-home bs-home--' + style);
            ground = div('bs-home__ground');
            root.insertBefore(ground, root.firstChild);
            if (style === 'vitrina') h.layers = [div('bs-home__img', ground), div('bs-home__img', ground)];
            div('bs-home__shade', ground);

            panel = div('bs-home__panel');
            if (TABS[style]) {
                var tabs = div('bs-tabs'), box = div('bs-tabs__box', tabs);
                for (i = 0; i < TABS[style].length; i++) tab(box, TABS[style][i]);
                panel.appendChild(tabs);
            }
            var hero = div('bs-hero', panel);
            if (style !== 'vitrina') {
                var bg = div('bs-hero__bg', hero);
                h.layers = [div('bs-hero__img', bg), div('bs-hero__img', bg)];
                div('bs-hero__shade', bg);
            }
            inf = div('bs-hero__info', hero);
            // порядок строк — как в макетах: Кинозал — тип/год над названием; Подборки — подпись; Витрина — название
            h.label = div('bs-hero__label', inf);
            if (style === 'kinozal') h.meta = div('bs-hero__meta', inf);
            h.title = div('bs-hero__title', inf);
            if (style !== 'kinozal') h.meta = div('bs-hero__meta', inf);
            if (style !== 'podborki') h.descr = div('bs-hero__descr', inf);
            if (style !== 'vitrina') {
                btns = div('bs-hero__btns', inf);
                button(btns, 'Смотреть', 'bs-hero__btn--main', watch);
                button(btns, 'Подробнее', '', open);
                if (style === 'kinozal') h.later = button(btns, 'Позже', 'bs-hero__btn--later', later);
            }
            h.dots = div('bs-hero__dots', hero);
            h.hero = hero;
            h.panel = panel;
            root.insertBefore(panel, ground.nextSibling);
            comp.scroll.minus(panel);                    // высоту рядов ядро считает само: экран − шапка − панель
            try { root.addEventListener('error', onImg, true); root.addEventListener('load', onImg, true); } catch (e) {}
            $(hero).addClass('bs-hero--empty');
            checkTabs();
            trending(function (r) {                      // свежий кеш — сразу, ещё до рядов
                if (h.dead) return;
                h.featured = r.filter(function (c) { return c.backdrop_path; }).slice(0, 8);
                if (h.featured.length && (h.mode === 'featured' || !h.data)) feature(0, true);
                rotateLater();
            });
        }

        /** Постер или кадр карточки не загрузился (или ядро поставило свою «битую» картинку) — заставка в цветах стиля
         *  вместо значка битой картинки. Событие картинок не всплывает — ловим на погружении, только у карточек главной. */
        function onImg(e) {
            var t = e && e.target;
            if (!t || t.tagName !== 'IMG' || !/(^|\s)card__img(\s|$)/.test(t.className || '') || !t.parentNode) return;
            $(t.parentNode).toggleClass('bs-img-fail', e.type === 'error' || /img_broken\.svg/.test(t.src || ''));
        }

        function tab(box, t) {
            var b = div('bs-tab selector' + (t[1] === 'home' ? ' bs-tab--active' : ''), box, t[0]);
            b.setAttribute('data-bs-target', t[1]);
            $(b).on('hover:enter', function () { press(t[1]); }).on('hover:focus', function () { h.lastPanel = b; });
        }
        function button(box, text, cls, act) {
            var b = div('bs-hero__btn selector ' + cls, box, text);
            $(b).on('hover:enter', function () { try { act(); } catch (e) { log('кнопка', e && e.message); } })
                .on('hover:focus', function () { h.lastPanel = b; });
            return b;
        }
        /** Кнопки разделов без пункта в меню — прячем (пункт выключили в настройках или его ещё нет). */
        function checkTabs() {
            if (!h.panel) return;
            $(h.panel).find('.bs-tab').each(function () {
                var t = this.getAttribute('data-bs-target');
                $(this).toggleClass('hide', t !== 'home' && t !== 'continue' && !target(t).length);
            });
        }
        function press(t) {
            if (t === 'home') return toRows();
            if (t === 'continue') return openContinue();
            var el = target(t);
            if (!el.length) { checkTabs(); return; }
            fire(el[0], 'hover:enter');                  // как ОК на пункте меню: ядро и модули делают своё
        }

        /* --- действия кнопок --- */
        function cardEl() {
            var e = h.mode === 'focus' ? h.el : null;
            return e && e.parentNode && document.body.contains(e) ? e : null;
        }
        /** «Подробнее» — то же, что ОК на карточке (у рядов Sunic Apps ОК продолжает с места). */
        function open() {
            var e = cardEl();
            if (e) return fire(e, 'hover:enter');
            var d = h.data && h.data.card;
            if (!d || !d.id) return;
            if (Lampa.Router && fn(Lampa.Router, 'call')) Lampa.Router.call('full', d);
            else Lampa.Activity.push({ url: '', component: 'full', id: d.id, method: h.data.tv ? 'tv' : 'movie', card: d, source: d.source || 'tmdb' });
        }
        /** «Смотреть» — открыть карточку и нажать на ней «Смотреть» (кнопка Sunic Apps или «Онлайн»), как бот. */
        function watch() {
            var d = h.data && h.data.card;
            if (!d || !d.id) return;
            var own = d.params && d.params.emit && (d.params.emit.onlyEnter || d.params.emit.onEnter);
            if (!own) watchFor(d.id);                    // у рядов Sunic Apps ОК сам продолжает с места
            open();
        }
        function later() {
            var d = h.data && h.data.card;
            if (!d || !d.id || !Lampa.Favorite || !fn(Lampa.Favorite, 'toggle')) return;
            Lampa.Favorite.toggle('wath', d);
            laterLabel();
        }
        function laterLabel() {
            if (!h.later) return;
            var on = false;
            try { on = !!(h.data && h.data.card && Lampa.Favorite.check(h.data.card).wath); } catch (e) {}
            h.later.textContent = on ? '✓ Позже' : 'Позже';
        }

        /* --- фокус: панель ↔ ряды --- */
        function focusables() { return h.panel ? $(h.panel).find('.selector').not('.hide') : $([]); }
        function toPanel() {
            if (!focusables().length) return false;
            var C = Lampa.Controller;
            C.add(PANEL_CTRL, {
                link: comp,
                toggle: function () {
                    if (h.dead || !h.panel) return C.toggle('content');     // главную закрыли, а контроллер остался у ядра
                    h.onPanel = true;                     // вернулись с другого экрана, из шапки или меню — снова сюда
                    setCompact(false);
                    checkTabs();
                    // Кинозал: вверх с карточки — афиша остаётся на ней («Смотреть», «Подробнее», «Позже» — для неё);
                    // Подборки и Витрина (на панели только разделы) — снова «Рекомендуем»
                    if (h.featured.length && h.mode !== 'featured' && !keepCard()) feature(h.fi, false);
                    C.collectionSet(h.panel);
                    var last = h.lastPanel && !$(h.lastPanel).hasClass('hide') ? h.lastPanel : null;
                    if (!last && style !== 'vitrina') last = $(h.panel).find('.bs-hero__btn').first()[0];
                    if (!last) last = $(h.panel).find('.bs-tab--active').not('.hide')[0];
                    C.collectionFocus(last || false, h.panel);
                },
                up: function () { if (Navigator.canmove('up')) Navigator.move('up'); else C.toggle('head'); },
                down: function () { if (Navigator.canmove('down')) Navigator.move('down'); else toRows(); },
                left: function () { if (Navigator.canmove('left')) Navigator.move('left'); else C.toggle('menu'); },
                right: function () {
                    if (Navigator.canmove('right')) return Navigator.move('right');
                    if (!$(h.lastPanel).hasClass('bs-hero__btn')) return;
                    if (h.mode !== 'featured') feature(h.fi, false);              // с карточки — снова «Рекомендуем»
                    else if (h.featured.length > 1) feature(h.fi + 1, false);     // следующая афиша
                },
                back: function () { comp.emit('back'); }   // как «Назад» на рядах главной
            });
            C.toggle(PANEL_CTRL);
            return true;
        }
        /** Афиша на карточке из рядов и на панели есть кнопки для неё — только Кинозал. */
        function keepCard() { return style === 'kinozal' && h.mode === 'focus' && !!h.data; }
        function toRows() {
            h.onPanel = false;
            var it = comp.items && comp.items[comp.active || 0];
            if (it && fn(it, 'toggle')) it.toggle(); else Lampa.Controller.toggle('content');
        }
        /** Пульт возвращается на главную (Назад с другого экрана, вниз из шапки, вправо из меню) — ядро зовёт toggle
         *  контроллера 'content' (ряды). Были на панели (разделы, кнопки афиши) или пришли из шапки над ней — на панель,
         *  на ту же кнопку; иначе — как в Lampa. */
        function wrapContent(ctrl) {
            if (!ctrl || !fn(ctrl, 'toggle') || ctrl.__bsStyle) return;
            var orig = ctrl.toggle;
            ctrl.__bsStyle = true;
            ctrl.toggle = function () {
                if (!h.dead && (h.onPanel || h.lastCtrl === 'head')) {
                    try { comp.scroll.restorePosition(); } catch (e) {}
                    if (toPanel()) return;
                }
                return orig.apply(this, arguments);
            };
        }
        function followCtrl() {
            var C = Lampa.Controller;
            if (h.ctrlFollow || !C || !C.listener || !fn(C.listener, 'follow')) return;
            h.ctrlFollow = function (e) { if (e && e.name && e.name !== 'content') h.lastCtrl = e.name; };
            C.listener.follow('toggle', h.ctrlFollow);
        }

        /* --- ряд в фокусе: целиком на экране, увеличенная карточка не закрывает соседний ряд --- */
        /** Кинозал и Витрина: ряд постеров выше широкого — пока он в фокусе, афиша низкая (название и строка о фильме),
         *  иначе постер с названием и годом уходит за нижний край. Высоту прокрутки ядро пересчитывает (Layer.update). */
        function setCompact(on) {
            on = !!on && (style === 'kinozal' || style === 'vitrina');
            if (on === h.compact || !comp.html) return;
            h.compact = on;
            $(comp.html).toggleClass('bs-home--compact', on);
            try { if (Lampa.Layer && fn(Lampa.Layer, 'update')) Lampa.Layer.update(comp.html); } catch (e) {}
        }
        /** Рост карточки темой. 'active' приходит раньше, чем ядро ставит .focus (замер — 1,0), и увеличение идёт с
         *  анимацией — через 400 мс замеряем карточку, которая в фокусе тогда (человек мог уйти на другой ряд). Готово, когда
         *  рост найден; нет — замер на следующем ряду (без роста темы — раз на смену ряда, не на каждое движение). */
        function measureGrow(el) {
            h.grow = Math.max(h.grow, scaleOf(el));
            if (h.grow > 1.005) { h.growDone = true; return; }
            clearTimeout(h.growTimer);
            h.growTimer = setTimeout(function () {
                var cur = h.el && h.el.parentNode ? h.el : el;
                if (h.dead || h.growDone || !h.line || !cur.parentNode) return;
                var g = scaleOf(cur);
                if (g > h.grow + 0.005) { h.grow = g; h.growDone = true; padLine(h.line, cur); }
            }, 400);
        }
        function lineOf(el) {
            for (var p = el; p && p !== comp.html; p = p.parentNode) if (p.className && /(^|\s)items-line(\s|$)/.test(p.className)) return p;
            return null;
        }
        /** Тема или плагин увеличивает карточку в фокусе (на ТВ — до 1,2), растёт она вниз — под рядом в фокусе
         *  оставляем столько места, на сколько она выросла, чтобы название следующего ряда было видно. */
        function growOf(el) {
            try {
                var r = el.getBoundingClientRect(), h0 = el.offsetHeight;
                return h0 > 0 && r.height > 0 ? r.height / h0 : 1;
            } catch (e) { return 1; }
        }
        function scaleOf(el) { var v = $(el).find('.card__view')[0]; return Math.max(growOf(el), v ? growOf(v) : 1); }
        function padLine(line, el) {
            if (!line || !el) return;
            var body = $(line).find('.items-line__body')[0] || line, h0 = el.offsetHeight || 0, em = 0;
            try { em = parseFloat(window.getComputedStyle(line).fontSize) || 0; } catch (e) {}
            var px = Math.max(0, Math.round((h.grow - 1) * h0 + (h.grow > 1.01 ? em * 0.6 : 0)));
            body.style.paddingBottom = px ? px + 'px' : '';
        }
        /** Фокус на карточке. Замеры раскладки (рост карточки, высота, шрифт) — дорогие на слабых ТВ: рост — один раз на
         *  главную (тема одна для всех карточек), отступ и «ряды выше» — только когда сменился ряд. */
        function focusLine(el) {
            if (!el) return;
            var line = lineOf(el);
            setCompact(!/(^|\s)card--wide(\s|$)/.test(el.className || ''));
            if (line === h.line) return;
            if (h.line) {
                var old = $(h.line).find('.items-line__body')[0] || h.line;
                old.style.paddingBottom = '';
            }
            h.line = line;
            if (!line) return;
            // ряды выше ряда в фокусе — за краем прокрутки; у конца списка (ядро ещё не догрузило ряды) их хвост
            // (названия и годы под постерами) виднелся бы под афишей — прячем, пока фокус ниже
            var above = true;
            $(line.parentNode ? line.parentNode.children : []).each(function () {
                if (this === line) { above = false; $(this).removeClass('bs-line--above'); }
                else if (/(^|\s)items-line(\s|$)/.test(this.className || '')) $(this).toggleClass('bs-line--above', above);
            });
            if (!h.growDone) measureGrow(el);
            padLine(line, el);
        }

        /* --- афиша --- */
        function feature(i, instant) {
            if (!h.featured.length) return;
            h.fi = (i + h.featured.length) % h.featured.length;
            h.mode = 'featured';
            show(h.featured[h.fi], instant);
            dots();
        }
        function dots() {
            if (!h.dots) return;
            var html = '';
            if (h.mode === 'featured' && h.featured.length > 1) for (var i = 0; i < h.featured.length; i++) html += '<i' + (i === h.fi ? ' class="bs-on"' : '') + '></i>';
            h.dots.innerHTML = html;
        }
        /** Афиша сама сменяется раз в 15 с — только пока она «Рекомендуем», главная на экране и ТВ не спит. */
        function rotateLater() {
            clearTimeout(h.rot);
            if (h.dead || h.featured.length < 2) return;
            h.rot = setTimeout(function () {
                if (h.dead) return;
                var visible = !document.hidden, mine = false, onPanel = false;
                try { var a = Lampa.Activity.active(); mine = !!(a && a.activity && a.activity.component === comp); } catch (e) {}
                try { onPanel = Lampa.Controller.enabled().name === PANEL_CTRL; } catch (e) {}
                if (!visible) return;                    // спит — следующий раз при visibilitychange
                if (mine && h.mode === 'featured' && !onPanel) feature(h.fi + 1, false);
                rotateLater();
            }, ROTATE_MS);
        }
        function onVisible() { if (!document.hidden) rotateLater(); }
        try { document.addEventListener('visibilitychange', onVisible); } catch (e) {}

        function show(el, instant) {
            var i = info(el);
            if (!i || h.dead) return;
            h.data = i;
            clearTimeout(h.timer);
            if (instant) return paint(i);
            h.timer = setTimeout(function () { paint(i); }, IMG_DELAY);   // листают — не перерисовываем каждую карточку
        }
        function paint(i) {
            if (h.dead || !h.hero) return;
            $(h.hero).removeClass('bs-hero--empty');
            var feat = h.mode === 'featured';
            h.label.textContent = feat ? 'Рекомендуем' : (style === 'podborki' ? h.row : '');
            $(h.label).toggleClass('hide', !h.label.textContent);
            h.title.textContent = i.title;
            h.meta.textContent = style === 'kinozal' ? i.meta.join(' · ').toUpperCase() : i.meta.join(' · ');
            if (h.descr) h.descr.textContent = i.descr;
            laterLabel();
            dots();
            picture(i.img, i.alt);
        }
        /** Кадр — одна загрузка; готов — плавно сменяет прежний (только opacity). */
        function picture(url, alt) {
            if (url === h.want) return;
            h.want = url;
            if (h.loader) { h.loader.onload = h.loader.onerror = null; h.loader = null; }
            if (!url) return swap('');
            var img = new Image();
            h.loader = img;
            img.onload = function () { if (h.loader === img) { h.loader = null; swap(url); } };
            img.onerror = function () {                  // кадр не загрузился — постер, нет и его — заставка
                if (h.loader !== img) return;
                h.loader = null;
                if (alt && alt !== url) { h.want = ''; picture(alt); } else swap('');
            };
            img.src = url;
        }
        function swap(url) {
            if (h.dead || h.layers.length < 2) return;
            $(comp.html).toggleClass('bs-home--noimg', !url);   // нет картинки — аккуратная заставка, а не чёрная пустота
            var next = h.layers[1 - h.front], prev = h.layers[h.front];
            next.style.backgroundImage = url ? 'url("' + url.replace(/"/g, '%22') + '")' : 'none';
            $(next).addClass('bs-on');
            $(prev).removeClass('bs-on');
            h.front = 1 - h.front;
        }

        /** Что-то пошло не так на этой главной — убираем своё, остаётся обычная Lampa. */
        function plain(e) {
            if (e) log('главная', e && e.message);
            stop();
            try {
                $(comp.html).removeClass('bs-home bs-home--' + style).children('.bs-home__panel, .bs-home__ground').remove();
                comp.scroll.minus();
            } catch (x) {}
            // фона экрана больше нет — сезонный слой (стоял сразу за ним) обратно под окно Lampa, не над рядами
            try { if (window.BSSeason && typeof BSSeason.place === 'function') BSSeason.place(); } catch (x) {}
            if (e) fallback('главная: ' + (e && e.message));
        }
        function stop() {
            h.dead = true;
            clearTimeout(h.timer);
            clearTimeout(h.rot);
            clearTimeout(h.growTimer);
            try { if (h.ctrlFollow) Lampa.Controller.listener.remove('toggle', h.ctrlFollow); } catch (e) {}
            h.ctrlFollow = null;
            try { document.removeEventListener('visibilitychange', onVisible); } catch (e) {}
            try { comp.html.removeEventListener('error', onImg, true); comp.html.removeEventListener('load', onImg, true); } catch (e) {}
            if (h.loader) { h.loader.onload = h.loader.onerror = null; h.loader = null; }
        }

        return {
            onCreate: function () {
                try { build(); followCtrl(); } catch (e) { plain(e); }
            },
            onInstance: function (item, data) {
                if (h.dead) return;
                try {
                    if ((style === 'kinozal' || style === 'vitrina') && widen(data) && item && item.params && item.params.items) item.params.items.view = Math.min(item.params.items.view || 7, 6);
                    if (item && fn(item, 'use')) item.use({
                        onActive: function (card, el) {
                            h.el = card && fn(card, 'render') ? card.render(true) : null;
                            h.row = data && data.title ? String(data.title) : '';
                            h.onPanel = false;
                            try { focusLine(h.el); } catch (e) { log('ряд в фокусе', e && e.message); }
                            if (!follows && h.featured.length) return;           // Подборки: «Подборка дня» — своя
                            h.mode = 'focus';
                            show(el);
                        }
                    });
                } catch (e) { log('ряд', e && e.message); }
            },
            onBuild: function (data) {
                if (h.dead || h.data || !isArr(data)) return;
                // «Рекомендуем» ещё не пришло (нет кеша и сети) — первая карточка первого ряда, афиша не пустая
                for (var i = 0; i < data.length; i++) {
                    var r = data[i] && data[i].results;
                    if (isArr(r) && r.length && info(r[0])) { h.row = data[i].title ? String(data[i].title) : ''; h.mode = 'focus'; show(r[0], true); break; }
                }
                setTimeout(checkTabs, 2000);             // «Мультики», «Телеканалы» модули добавляют в меню чуть позже
            },
            onEmpty: function () { plain(null); },
            onController: function (ctrl) { if (!h.dead) wrapContent(ctrl); },
            onlyUp: function () {
                // как у Lampa (Items.onUp), только с первого ряда — сначала на нашу панель, потом в шапку
                var c = this;
                c.active--;
                if (c.active < 0) {
                    c.active = 0;
                    if (h.dead || !toPanel()) Lampa.Controller.toggle('head');
                } else c.items[c.active].toggle();
            },
            onDestroy: function () {
                stop();
                h.el = h.data = h.panel = h.hero = h.line = null;
                h.layers = [];
                h.featured = [];
            }
        };
    }

    /* Смена стиля в настройках: главная перестраивается, когда человек вышел из настроек (фокус вернулся на главную).
     * Ещё одна главная глубже в истории экранов — когда на неё вернулись (событие 'activity' start). Слушатели ставим
     * только после смены и снимаем, как только перестроили (у «Как в Lampa» без смены стиля их нет). */
    function wanted() { return state.on ? state.style : streamOn() ? STREAM : 'lampa'; }
    function builtStyle(o) { var c = o && o.activity && o.activity.component; return (c && c.__bsStyle) || 'lampa'; }
    /** Главные в истории экранов, нарисованные не тем стилем (кроме той, что на экране сейчас). */
    function staleMains() {
        var n = 0, want = wanted(), a = null;
        try { a = Lampa.Activity.active(); } catch (e) {}
        try { (Lampa.Activity.all() || []).forEach(function (o) { if (o && o !== a && o.component === 'main' && o.activity && builtStyle(o) !== want) n++; }); } catch (e) {}
        return n;
    }
    function rebuildActive() {
        setTimeout(function () {
            try {
                var a = Lampa.Activity.active();
                if (a && a.component === 'main' && builtStyle(a) !== wanted()) Lampa.Activity.replace();   // ещё не перестроена
            } catch (x) { log('перестроить', x && x.message); }
        }, 0);
    }
    function scheduleRebuild() {
        var L = window.Lampa;
        if (!L || !L.Controller || !L.Controller.listener || !fn(L.Controller.listener, 'follow')) return;
        if (!state.rebuild) {
            state.rebuild = function (e) {
                if (!e || ['content', 'head', 'menu', 'items_line', PANEL_CTRL, 'bs_stream_bill'].indexOf(e.name) < 0) return;
                var a = null;
                try { a = Lampa.Activity.active(); } catch (x) {}
                if (!a || a.component !== 'main') return;
                try { Lampa.Controller.listener.remove('toggle', state.rebuild); } catch (x) {}
                state.rebuild = null;
                if (builtStyle(a) !== wanted()) rebuildActive();
            };
            L.Controller.listener.follow('toggle', state.rebuild);
        }
        if (!state.rebuildAct && staleMains() && L.Listener && fn(L.Listener, 'follow')) {
            state.rebuildAct = function (e) {
                if (!e || e.type !== 'start' || e.component !== 'main') return;
                if (builtStyle(e.object) !== wanted()) return rebuildActive();
                if (!staleMains()) {                                  // все главные в истории — в нужном стиле
                    try { Lampa.Listener.remove('activity', state.rebuildAct); } catch (x) {}
                    state.rebuildAct = null;
                }
            };
            L.Listener.follow('activity', state.rebuildAct);
        }
    }

    /** Применить стиль сейчас (из настроек). */
    function apply(style) {
        if (!STYLES.hasOwnProperty(style)) style = 'lampa';
        state.failed = false;
        if (style !== STREAM) stream(false);
        if (style === 'lampa') uninstall();
        else if (install(style)) extras();
        scheduleRebuild();
    }

    function addSettings() {
        if (!window.Lampa || !Lampa.SettingsApi) return;
        Lampa.SettingsApi.addParam({
            component: 'bs_update',
            param: { name: KEY, type: 'select', values: shown(), 'default': 'lampa' },
            field: { name: 'Стиль главной', description: 'Как выглядит главный экран. Меняется, когда закроете настройки' },
            onChange: function (v) { v = STYLES.hasOwnProperty(v) ? v : 'lampa'; lsSet(KEY, v); apply(v); }
        });
    }

    function start() {
        try { addSettings(); } catch (e) { log('настройки', e && e.message); }
        try { registerContinue(); } catch (e) { log('экран', e && e.message); }   // экран мог открыться из истории Lampa
        if (current() !== 'lampa' && !state.on && !state.failed) install(current());
        extras();
    }

    /* Главная строится через ~500 мс после готовности Lampa — раньше, чем до нас доходит очередь в loader.js. Поэтому
     * слушатель ставим сразу, как появится Lampa.Listener, а ряды — на событии Lampa 'app' ready (после рядов самой Lampa,
     * до первой главной), как bscontinue.js. Только если стиль выбран — по умолчанию ничего. */
    function early() {
        if (current() === 'lampa' || state.early) return;
        var t0 = Date.now(), timer = state.early = setInterval(function () {
            var stop = false;
            try {
                if (state.on || state.failed) stop = true;
                else if (window.Lampa && Lampa.Listener && fn(Lampa.Listener, 'follow') && Lampa.Controller && document.body) {
                    if (install(current())) {
                        if (window.appready) extras();
                        else {
                            state.appFollow = function (e) { if (e && e.type === 'ready') { try { extras(); } catch (x) {} } };
                            Lampa.Listener.follow('app', state.appFollow);
                        }
                    }
                    stop = true;
                }
            } catch (e) { stop = true; }
            if (stop || Date.now() - t0 > 60000) { clearInterval(timer); state.early = null; }
        }, 50);
    }
    early();

    /* ---------- оформление (анимации — только transform и opacity; без blur и backdrop-filter: слабые ТВ) ---------- */
    var CSS = [
        '.bs-home{position:relative;z-index:0}',
        '.bs-home>.scroll{position:relative;z-index:1}',
        // ряд в фокусе — сразу под панелью: у прокрутки главной Lampa сверху отступ 2,5em и маска-затухание — под афишей
        // это пустая полоса; затухание оставляем только снизу (маска — не blur, слабым ТВ по силам), а отступ .8em —
        // у панели, не в прокрутке: в отступе прокрутки виднелся хвост прошлого ряда (названия и годы под постерами)
        '.bs-home>.scroll>.scroll__content{padding-top:0}',
        '.bs-home__panel{padding-bottom:.8em}',
        '.bs-home .bs-line--above{visibility:hidden}',
        // запас снизу: ядро прокручивает ряд в фокусе к верху, но не дальше конца списка — пока нижние ряды не догружены,
        // ряд останавливался ниже, с пустой полосой под афишей
        '.bs-home>.scroll>.scroll__content>.scroll__body{padding-bottom:8em}',
        '.bs-home>.scroll.scroll--mask{-webkit-mask-image:-webkit-linear-gradient(top,#fff 0%,#fff 92%,rgba(255,255,255,0) 100%);mask-image:linear-gradient(to bottom,#fff 0%,#fff 92%,rgba(255,255,255,0) 100%)}',
        '.bs-home__ground{position:absolute;top:-8em;left:-16em;right:0;bottom:0;z-index:-1;overflow:hidden}',
        '.bs-home__panel{position:relative;z-index:1}',
        '.bs-hero{position:relative;overflow:hidden}',
        '.bs-hero__bg{position:absolute;top:0;bottom:0;right:0;width:68%}',
        '.bs-hero__img,.bs-home__img{position:absolute;top:0;left:0;right:0;bottom:0;background-size:cover;background-position:50% 25%;background-repeat:no-repeat;opacity:0;-webkit-transition:opacity .45s;transition:opacity .45s}',
        '.bs-hero__img.bs-on,.bs-home__img.bs-on{opacity:1}',
        '.bs-hero__info{position:relative;z-index:1}',
        '.bs-hero__label{font-size:.9em;font-weight:800;letter-spacing:.15em;text-transform:uppercase;margin-bottom:.5em}',
        '.bs-hero__meta{font-weight:600;letter-spacing:.12em;font-size:.9em}',
        '.bs-hero__title{font-weight:800;line-height:1.1;overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}',
        '.bs-hero__descr{line-height:1.45;overflow:hidden;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical}',
        '.bs-hero--empty .bs-hero__info,.bs-hero--empty .bs-hero__dots{opacity:0}',
        '.bs-hero__btns{display:-webkit-box;display:-webkit-flex;display:flex;margin-top:1em}',
        '.bs-hero__btn{height:2.6em;line-height:2.6em;padding:0 1.4em;margin-right:.8em;border-radius:.6em;font-weight:600;background:rgba(244,241,234,.16);color:#F4F1EA;-webkit-transition:-webkit-transform .15s;transition:transform .15s}',
        '.bs-hero__btn.focus{-webkit-transform:scale(1.06);transform:scale(1.06)}',
        // точки — вне 5% безопасной зоны у правого края экрана (афиша доходит до края)
        '.bs-hero__dots{position:absolute;right:6%;bottom:1.2em;z-index:1;line-height:0}',
        '.bs-hero__dots i{display:inline-block;width:.8em;height:.25em;margin-left:.45em;border-radius:.2em;background:rgba(255,255,255,.3)}',
        '.bs-hero__dots i.bs-on{width:1.8em;background:#fff}',
        '.bs-tabs__box{display:-webkit-box;display:-webkit-flex;display:flex}',
        '.bs-tab{padding:.5em 1.3em;margin-right:.35em;border-radius:2em;font-weight:600;white-space:nowrap}',
        '.bs-home .card--wide .card__promo-text{display:none}',
        // У широкой карточки оценка остаётся на кадре. Под ним резервируем две строки для названия, в том числе в двойном ряду.
        '.bs-home--kinozal .card--wide .card__view,.bs-home--vitrina .card--wide .card__view{margin-bottom:4em}',
        '.bs-home--kinozal .card--wide .card__promo,.bs-home--vitrina .card--wide .card__promo{top:100%;bottom:auto;padding:.65em 0 0;background:none}',
        '.bs-home--kinozal .card--wide .card__promo-title,.bs-home--vitrina .card--wide .card__promo-title{font-size:1.28em;font-weight:600;line-height:1.2;word-wrap:break-word}',
        // На широких кадрах увеличение всей карточки темой в 1,2 раза закрывает соседей. Рамка и подъём самой «Витрины» остаются.
        '.bs-home--kinozal .card--wide.focus,.bs-home--vitrina .card--wide.focus{-webkit-transform:none!important;transform:none!important}',
        // справа у ряда запас: последняя карточка в фокусе (рамка, увеличение темой) не обрезается краем экрана
        // (пустой элемент в конце ряда: отступ справа у flex-ряда в ширину прокрутки не входит)
        '.bs-home .items-line .scroll--horizontal .scroll__body:after{content:"";display:block;-webkit-flex:0 0 2.5em;flex:0 0 2.5em;width:2.5em;height:1px}',
        // нет постера или кадра — заставка вместо значка битой картинки
        '.bs-home .bs-img-fail{background:-webkit-linear-gradient(315deg,#2A2E36 0%,#16181D 100%);background:linear-gradient(135deg,#2A2E36 0%,#16181D 100%)}',
        '.bs-home .bs-img-fail .card__img{visibility:hidden}',
        '.bs-home--noimg .bs-hero__bg,.bs-home--noimg .bs-home__ground{background-image:-webkit-radial-gradient(70% 40%,circle,rgba(255,255,255,.1) 0%,rgba(255,255,255,0) 60%);background-image:radial-gradient(circle at 70% 40%,rgba(255,255,255,.1) 0%,rgba(255,255,255,0) 60%)}',
        // карточка в фокусе растёт только вниз и в стороны: если её увеличивает тема или плагин (на ТВ — до 1,2), край и
        // рамка не наезжают на название ряда над ней
        '.bs-home .card.focus,.bs-home .card.hover,.bs-home .card.focus .card__view,.bs-home .card.hover .card__view{-webkit-transform-origin:50% 0 !important;transform-origin:50% 0 !important}',

        /* Кинозал: тёмный зал, крупная афиша, широкие кадры, акцент янтарный */
        '.bs-home--kinozal .bs-home__ground{background:#0B0B0E}',
        '.bs-home--kinozal .bs-hero{height:20em}',
        '.bs-home--kinozal .bs-hero__shade{position:absolute;top:0;left:0;right:0;bottom:0;background:-webkit-linear-gradient(left,#0B0B0E 0%,rgba(11,11,14,.6) 30%,rgba(11,11,14,0) 65%);background:linear-gradient(90deg,#0B0B0E 0%,rgba(11,11,14,.6) 30%,rgba(11,11,14,0) 65%)}',
        '.bs-home--kinozal .bs-hero__shade:after{content:"";position:absolute;left:0;right:0;bottom:0;height:35%;background:-webkit-linear-gradient(bottom,#0B0B0E,rgba(11,11,14,0));background:linear-gradient(0deg,#0B0B0E,rgba(11,11,14,0))}',
        // текст афиши прижат к низу: короче он (одна строка названия, без подписи) — свободно сверху, на кадре, а не над рядами
        '.bs-home--kinozal .bs-hero__info{position:absolute;left:1.5em;bottom:1.2em;width:30em;color:#F4F1EA}',
        '.bs-home--kinozal .bs-hero__label{color:#0B0B0E;background:#F2A93B;display:inline-block;padding:.2em .6em;border-radius:.3em;font-size:1.28em}',
        // ряд постеров в фокусе — афиша низкая: строка о фильме и название в одну строку (кнопки — когда вернутся на афишу)
        '.bs-home--kinozal.bs-home--compact .bs-hero{height:8em}',
        '.bs-home.bs-home--compact .bs-hero__label,.bs-home.bs-home--compact .bs-hero__descr,.bs-home.bs-home--compact .bs-hero__btns,.bs-home.bs-home--compact .bs-hero__dots{display:none}',
        '.bs-home.bs-home--compact .bs-hero__title{-webkit-line-clamp:1;margin-bottom:0}',
        '.bs-home--kinozal.bs-home--compact .bs-hero__title{font-size:2.2em}',
        '.bs-home--noimg.bs-home--kinozal .bs-hero__bg{background-color:#1A1712}',
        '.bs-home--kinozal .bs-hero__meta{color:#F2A93B;margin-bottom:.4em;font-size:1.28em;letter-spacing:.04em}',
        '.bs-home--kinozal .bs-hero__title{font-size:2.7em;margin-bottom:.25em}',
        '.bs-home--kinozal .bs-hero__descr{color:#C9C4BA;font-size:1.28em;line-height:1.3;-webkit-line-clamp:2}',
        '.bs-home--kinozal .bs-hero__btn{font-size:1.28em;height:2.15em;line-height:2.15em;padding:0 1em}',
        '.bs-home--kinozal .bs-hero__btn--main{background:#F4F1EA;color:#0B0B0E;font-weight:800}',
        '.bs-home--kinozal .bs-hero__btn.focus{box-shadow:0 0 0 .2em #F2A93B}',
        '.bs-home--kinozal .card--wide{width:16em}',
        '.bs-home--kinozal .card.focus .card__view:after,.bs-home--kinozal .card.hover .card__view:after{border-color:#F2A93B}',
        '.bs-home--kinozal .items-line__title{font-size:1.25em}',

        /* Подборки: разделы-«таблетки», «Подборка дня» со скруглением, компактные ряды; акцент мятный */
        '.bs-home--podborki .bs-home__ground{background:#12161C}',
        '.bs-home--podborki .bs-home__panel{padding:.4em 1.5em 0}',
        '.bs-home--podborki .bs-tab{color:#AEB7C2}',
        '.bs-home--podborki .bs-tab--active{background:#E8EDF2;color:#12161C;font-weight:800}',
        '.bs-home--podborki .bs-tab.focus{background:#5BC8AF;color:#0D1A17}',
        '.bs-home--podborki .bs-hero{height:13.5em;margin-top:.9em;border-radius:1.2em;background:#1D2430}',
        '.bs-home--podborki .bs-hero__bg{width:62%}',
        '.bs-home--podborki .bs-hero__shade{position:absolute;top:0;left:0;right:0;bottom:0;background:-webkit-linear-gradient(left,#1D2430 0%,rgba(29,36,48,.55) 35%,rgba(29,36,48,0) 75%);background:linear-gradient(90deg,#1D2430 0%,rgba(29,36,48,.55) 35%,rgba(29,36,48,0) 75%)}',
        '.bs-home--podborki .bs-hero__info{position:absolute;left:1.8em;bottom:1.3em;width:28em;color:#E8EDF2}',
        '.bs-home--podborki .bs-hero__label{color:#5BC8AF}',
        '.bs-home--podborki .bs-hero__title{font-size:2.1em}',
        '.bs-home--podborki .bs-hero__meta{color:#C3CBD5;letter-spacing:0;font-size:.95em;margin-top:.4em}',
        '.bs-home--podborki .bs-hero__btns{margin-top:.8em}',
        '.bs-home--podborki .bs-hero__btn{border-radius:2em;height:2.4em;line-height:2.4em;background:rgba(232,237,242,.16);color:#E8EDF2}',
        '.bs-home--podborki .bs-hero__btn--main{background:#5BC8AF;color:#0D1A17;font-weight:800}',
        '.bs-home--podborki .bs-hero__btn.focus{box-shadow:0 0 0 .2em #E8EDF2}',
        '.bs-home--podborki .items-line{font-size:.8em}',
        '.bs-home--podborki .card.focus .card__view:after,.bs-home--podborki .card.hover .card__view:after{border-color:#E8EDF2}',

        /* Витрина: весь экран — кадр карточки, разделы по центру, большие плитки 16:9 поднимаются в фокусе */
        '.bs-home--vitrina .bs-home__ground{background:#101412}',
        '.bs-home--vitrina .bs-home__img{background-position:50% 20%}',
        '.bs-home--vitrina .bs-home__shade{position:absolute;top:0;left:0;right:0;bottom:0;background:-webkit-linear-gradient(bottom,rgba(10,14,12,.96) 0%,rgba(10,14,12,.8) 42%,rgba(10,14,12,.15) 75%,rgba(10,14,12,.45) 100%);background:linear-gradient(0deg,rgba(10,14,12,.96) 0%,rgba(10,14,12,.8) 42%,rgba(10,14,12,.15) 75%,rgba(10,14,12,.45) 100%)}',
        '.bs-home--vitrina .bs-tabs{text-align:center;padding-top:.3em}',
        '.bs-home--vitrina .bs-tabs__box{display:inline-block;padding:.3em;border-radius:2em;background:rgba(255,255,255,.14);white-space:nowrap}',
        '.bs-home--vitrina .bs-tab{display:inline-block;color:#fff;margin:0 .1em;font-size:1.28em;padding:.36em .9em}',
        '.bs-home--vitrina .bs-tab--active{background:rgba(255,255,255,.92);color:#101412;font-weight:800}',
        '.bs-home--vitrina .bs-tab.focus{background:#fff;color:#101412;box-shadow:0 0 0 .15em rgba(255,255,255,.6)}',
        '.bs-home--vitrina .bs-hero{height:16em}',
        '.bs-home--vitrina.bs-home--compact .bs-hero{height:6.5em}',
        '.bs-home--vitrina.bs-home--compact .bs-hero__title{font-size:2.2em}',
        '.bs-home--vitrina .bs-hero__info{position:absolute;left:1.5em;bottom:.6em;width:34em;color:#fff}',
        '.bs-home--vitrina .bs-hero__label{color:#DDE3EA;font-size:1.28em}',
        '.bs-home--vitrina .bs-hero__title{font-size:2.8em}',
        '.bs-home--vitrina .bs-hero__meta{color:#DDE3EA;letter-spacing:0;font-size:1.28em;margin-top:.4em}',
        '.bs-home--vitrina .bs-hero__descr{color:#C8D0C9;font-size:1.28em;margin-top:.4em;line-height:1.3;-webkit-line-clamp:2}',
        '.bs-home--vitrina .card--wide{width:19em}',
        '.bs-home--vitrina .card .card__view{-webkit-transition:-webkit-transform .2s;transition:transform .2s;-webkit-transform-origin:50% 50%;transform-origin:50% 50%}',
        '.bs-home--vitrina .card--wide.focus .card__view{-webkit-transform:translateY(-.25em) scale(1.05);transform:translateY(-.25em) scale(1.05)}',
        '.bs-home--vitrina .items-line__head{margin-bottom:1.1em}',   // место для подъёма карточки в фокусе
        '.bs-home--vitrina .bs-hero__info{text-shadow:0 .08em .4em rgba(0,0,0,.55)}',
        '.bs-home--vitrina .items-line__title{font-size:1.28em;color:#DDE3EA}'
    ].join('\n');

    return { start: start, current: current, apply: apply, arm: early, openContinue: openContinue, STYLES: STYLES,
        _state: state, _install: install, _uninstall: uninstall, _extras: extras, _decorate: decorate, _homeModule: homeModule,
        _info: info, _shot: shot, _widen: widen, _target: target, _missing: missing, _onActivity: onActivity, _recRow: recRow, _newRow: newRow,
        _trending: trending, _seeds: seeds, _cacheGet: cacheGet, _slim: slim, _rowCall: rowCall, _continueComponent: continueComponent,
        _registerContinue: registerContinue, _menuButton: menuButton, _css: function () { return CSS; },
        _list: list, _day: day, _watchFor: watchFor };
})();
