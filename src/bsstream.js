/*
 * «Стрим» — вид Sunic Apps Lampa как у Netflix на телевизоре (2024–2026): «Sunic Apps → Интерфейс → Стиль главной →
 * Стрим (как Netflix)» (bs_home_style = 'stream'). По умолчанию выключен — тогда модуль ничего не делает: ни класса, ни
 * стилей, ни слушателей, ни запросов. Включает его bsstyle.js (BSStyle.apply / start) — свои стили bsstyle тогда выключены.
 *
 *  Что видит человек:
 *   — слева узкая полоса значков (меню Lampa в виде полосы): Профиль, Поиск, Главная, Сериалы, Фильмы, Новое и популярное,
 *     Мой список, Продолжить просмотр, Ещё (всё меню Lampa), Настройки. Фокус на полосе — она раскрывается с подписями
 *     и тёмным градиентом поверх экрана; вправо — обратно;
 *   — главная: большая афиша на весь экран (кадр, логотип названия из TMDB, «ТОП 10 · № N среди фильмов сегодня»,
 *     описание, «Смотреть» / «Подробнее»), под ней ряды кадров 16:9. Вниз — афиша сжимается и показывает карточку в фокусе
 *     (логотип, год, жанр, описание, кадр), ряд в фокусе — сразу под ней. Ряды: «Продолжить просмотр» (только если есть,
 *     с полосой просмотра), «Топ 10 фильмов сегодня», «Рекомендуем вам», «Топ 10 сериалов сегодня» (большие цифры),
 *     «Новинки», дальше ряды самой Lampa в том же виде (и «Огонь!», «Топ 100», подборки; как в Lampa — только ряды со своими
 *     карточками: «Shots», актёры). Постер не загрузился — заглушка с названием. Назад с рядов — на афишу, с афиши — как в
 *     Lampa (выход);
 *   — карточка фильма: кадр на весь экран с плотным затемнением слева и снизу, логотип, строка «рейтинг · год · возраст ·
 *     длительность · 4K/HD» (у сериала «N сезонов · год · возраст»), описание, в ролях и жанр, кнопки «Смотреть» (та же
 *     кнопка Lampa / Sunic Apps — не заменяем, подпись всегда «Смотреть»), «Трейлер», «Источник и озвучка», «Мой список»
 *     (закладка Lampa), «Нравится»; внизу первого экрана — «Похожее» (кадры 16:9 из рекомендаций, что Lampa уже
 *     загрузила); «Подробно» и ряды Lampa — ниже, ряды тоже кадрами. У сериала — «Эпизоды»: сезоны слева, серии справа
 *     (кадр, описание, длительность, полоса просмотра и «просмотрено» / «продолжить» / «новая» / «выйдет …»);
 *   — «Фильмы» и «Сериалы» с полосы — экраны Lampa без шапки, со своим заголовком, ряды кадрами 16:9;
 *   — «Поиск»: клавиатура слева (русские буквы, цифры, ABC, пробел, стереть; голос — если устройство умеет), результаты
 *     справа (поиск TMDB: Lampa.Api.search ищет там, какой бы источник ни был выбран), «Во всех источниках» — обычный
 *     поиск Lampa со всеми источниками; «Поиск» из всего меню Lampa («Ещё») и значок поиска шапки ведут сюда же;
 *   — «Мой список» — закладки Lampa (без шапки Lampa, свой заголовок); «Новое и популярное» — «Скоро» (с датами), «Все
 *     смотрят», топ 10 сериалов и фильмов.
 *  Плеер, экраны источников и настройки — как были.
 *
 *  Как сделано. Только родными средствами ядра Lampa 3.x, без подмены его функций:
 *   — главная — компонент 'main': на событии 'activity' init — comp.use({...}) (как bsstyle.js): панель над рядами
 *     (scroll.minus), onInstance (ряд → кадры 16:9, цифры топа, полосы просмотра), onlyUp / onlyBack, onController
 *     (старт — на афише);
 *   — ряды — Lampa.ContentRows, данные — общие с bsstyle.js (BSStyle._list: TMDB + кеш 6 ч bs_style_cache);
 *   — полоса — само меню Lampa: класс menu--always (как настройка «Всегда показывать левое меню», саму настройку не
 *     меняем), лишние пункты прячутся классом, свои — Lampa.Menu.addButton; пункты меню не переименовываем и не убираем;
 *   — карточка фильма — событие Lampa 'full': класс и порядок кнопок через CSS, свои кнопки рядом с родными;
 *   — пульт — Lampa.Controller и Navigator. Анимации — только transform и opacity, без blur и backdrop-filter; кадр —
 *     одна загрузка через 300 мс после остановки фокуса; нет setInterval и MutationObserver.
 *  Нет нужного API ядра (или не вышло оформить домашнюю главную) — журнал «BS stream вид Lampa: …» и обычный вид Lampa до
 *  перезапуска. Упал один шаг на другом экране — только этот шаг (журнал «BS stream <шаг>: …»), «Стрим» работает дальше.
 *
 *  Всё здесь — свой код (MIT). Раскладка — по открытым описаниям интерфейса Netflix для ТВ и макетам владельца; товарных
 *  знаков Netflix нет (ни названия, ни логотипа, ни шрифта Netflix Sans, свой цвет акцента).
 */
var BSStream = (function () {
    var KEY_ACCENT = 'bs_stream_accent', CSS_ID = 'bs-stream-css', BILL = 'bs_stream_bill';
    var C_SEARCH = 'bs_stream_search', C_EPS = 'bs_stream_episodes', NP = 'bs_stream_np';
    var ACCENTS = { red: 'Красный', amber: 'Янтарный', mint: 'Мятный', blue: 'Синий' };
    var ACCENT_HEX = { red: '#D93A3A', amber: '#F2A93B', mint: '#5BC8AF', blue: '#7AA7FF' };
    var IMG_DELAY = 300, NET_MS = 6000;
    var T = { cont: 'Продолжить просмотр', topm: 'Топ 10 фильмов сегодня', topt: 'Топ 10 сериалов сегодня', rec: 'Рекомендуем вам',
        fresh: 'Новинки', soon: 'Скоро', hot: 'Все смотрят', np: 'Новое и популярное', list: 'Мой список', search: 'Поиск' };
    var MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];

    function lsGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
    function lsSet(k, v) { try { window.localStorage.setItem(k, v); } catch (e) {} }
    function log(a, b) { try { console.log('BS stream', a, b === undefined ? '' : b); } catch (e) {} }
    function isArr(a) { return Object.prototype.toString.call(a) === '[object Array]'; }
    function fn(o, k) { return !!o && typeof o[k] === 'function'; }
    function isTv(c) { return !!(c && (c.name || c.original_name || c.first_air_date || c.number_of_seasons || c.media_type === 'tv')); }
    function kid(c) { return (isTv(c) ? 't' : 'm') + (c && c.id); }
    function div(cls, parent, text) {
        var d = document.createElement('div');
        d.className = cls;
        if (text) d.textContent = text;
        if (parent) parent.appendChild(d);
        return d;
    }
    /** «ОК» на элементе так, как это делает ядро (родное событие hover:enter): его ловят и обработчики jQuery, и
     *  addEventListener ядра — $.trigger до вторых не доходит. */
    function press(el) {
        el = el && (el.jquery || el.els) ? el[0] : el;
        if (!el) return false;
        try { if (Lampa.Utils && fn(Lampa.Utils, 'trigger') && el.dispatchEvent) { Lampa.Utils.trigger(el, 'hover:enter'); return true; } } catch (e) {}
        try {
            if (el.dispatchEvent && document.createEvent) { var ev = document.createEvent('Event'); ev.initEvent('hover:enter', false, true); el.dispatchEvent(ev); return true; }
        } catch (e) {}
        try { $(el).trigger('hover:enter'); } catch (e) {}
        return true;
    }
    function accent() { var a = lsGet(KEY_ACCENT); return ACCENT_HEX[a] || ACCENT_HEX.red; }
    function S2() { return window.BSStyle; }
    function img(path, size) { try { return path ? Lampa.Api.img(path, size) : ''; } catch (e) { return ''; } }
    function dateRu(s) {
        var m = /^(\d{4})-(\d\d)-(\d\d)/.exec(String(s || ''));
        return m ? (+m[3]) + ' ' + MONTHS[+m[2] - 1] : '';
    }
    function today() { var d = new Date(), m = d.getMonth() + 1, dd = d.getDate(); return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (dd < 10 ? '0' : '') + dd; }
    function daysFrom(s) { var t = Date.parse(String(s || '').slice(0, 10)); return isNaN(t) ? null : Math.floor((Date.now() - t) / 86400000); }

    var NOHEAD = { main: 1, full: 1, bs_stream_search: 1, bs_stream_episodes: 1, bs_chrono: 1 };   // экраны без шапки Lampa (как у Netflix); bs_chrono — «Хронология»
    var S = { on: false, failed: false, follow: null, fullFollow: null, appFollow: null, toggleFollow: null, storeFollow: null, imgFollow: null,
        rows: null, prev: '', live: '', ranks: {}, logos: {}, logoAll: null, ep: null, comps: false, src: false, railT: 0, home: false, menuFollow: null, headFollow: null };

    /* ---------- что нужно от ядра ---------- */

    function missing() {
        var B = S2();
        if (!B || !fn(B, '_info') || !fn(B, '_widen') || !fn(B, '_list') || !fn(B, '_recRow') || !fn(B, '_newRow')) return 'BSStyle';
        var m = fn(B, '_missing') ? B._missing() : 'BSStyle';
        if (m) return m;
        if (!Lampa.Controller.listener || !fn(Lampa.Controller.listener, 'follow')) return 'Controller.listener';
        if (!fn(Lampa.Activity, 'push')) return 'Activity.push';
        return '';
    }

    /* ---------- включить / выключить ---------- */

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
    function removeCss() { var s = document.getElementById(CSS_ID); if (s && s.parentNode) s.parentNode.removeChild(s); }
    function bodyClass(cls, on) { try { if (document.body) $(document.body).toggleClass(cls, !!on); } catch (e) {} }
    function layer() { try { if (Lampa.Layer && fn(Lampa.Layer, 'update')) Lampa.Layer.update(); } catch (e) {} }

    /** Включить «Стрим». false — не получилось (вид Lampa). Повторный вызов — ничего не делает. */
    function enable() {
        if (S.on) return true;
        if (S.failed) return false;
        var miss = missing();
        if (miss) return fallback('нет ' + miss);
        try {
            S.follow = function (e) { try { onActivity(e); } catch (x) { log('экран:', x && x.message); } };
            S.fullFollow = function (e) { onFull(e); };
            Lampa.Listener.follow('activity', S.follow);
            Lampa.Listener.follow('full', S.fullFollow);
            S.toggleFollow = function (e) { step('пульт', function () { onToggle(e); }); };
            Lampa.Controller.listener.follow('toggle', S.toggleFollow);
            if (Lampa.Storage && Lampa.Storage.listener && fn(Lampa.Storage.listener, 'follow')) {
                S.storeFollow = function (e) { if (e && /^(menu_always|animation|mask|light_version|interface_size|glass_style|black_style|advanced_animation|keyboard_type|card_interfice_poster|card_interfice_cover|glass_opacity)$/.test(e.name)) setTimeout(function () { step('полоса', rail); }, 0); };
                Lampa.Storage.listener.follow('change', S.storeFollow);
            }
            S.imgFollow = function (e) { try { onImg(e); } catch (x) {} };
            // «Поиск» из всего меню Lampa («Ещё») — свой экран поиска (ядро разрешает отменить пункт: abort)
            S.menuFollow = function (e) { step('поиск', function () { onMenu(e); }); };
            Lampa.Listener.follow('menu', S.menuFollow);
            // значок поиска в шапке Lampa (на экранах, где шапка есть) — тоже свой экран
            S.headFollow = function (e) { try { onHeadSearch(e); } catch (x) { log('поиск:', x && x.message); } };
            if (fn(document, 'addEventListener')) document.addEventListener('hover:enter', S.headFollow, true);
            if (fn(document, 'addEventListener')) { document.addEventListener('error', S.imgFollow, true); document.addEventListener('load', S.imgFollow, true); }
            addCss();
            bodyClass('bs-stream', true);
            S.on = true;
            registerAll();
            rail();
            if (window.appready) ready();
            else {
                S.appFollow = function (e) { if (e && e.type === 'ready') { try { ready(); } catch (x) { log('готово', x && x.message); } } };
                Lampa.Listener.follow('app', S.appFollow);
            }
            return true;
        } catch (e) { return fallback(e && e.message); }
    }
    /** То, что можно только с готовой Lampa: ряды и пункты полосы. */
    function ready() {
        if (!S.on) return;
        try { addRows(); } catch (e) { log('ряды', e && e.message); }
        try { railItems(); } catch (e) { log('полоса', e && e.message); }
        clearTimeout(S.railT);
        S.railT = setTimeout(function () { try { if (S.on) railItems(); } catch (e) {} }, 2500);   // пункты других модулей появляются позже
    }

    /** Выключить всё: классы, стили, слушатели, ряды, свои пункты меню. Нарисованная главная перестроится (bsstyle.js). */
    function disable() {
        var L = window.Lampa;
        try { if (S.follow) L.Listener.remove('activity', S.follow); } catch (e) {}
        try { if (S.fullFollow) L.Listener.remove('full', S.fullFollow); } catch (e) {}
        try { if (S.appFollow) L.Listener.remove('app', S.appFollow); } catch (e) {}
        try { if (S.menuFollow) L.Listener.remove('menu', S.menuFollow); } catch (e) {}
        try { if (S.headFollow) document.removeEventListener('hover:enter', S.headFollow, true); } catch (e) {}
        try { if (S.toggleFollow) L.Controller.listener.remove('toggle', S.toggleFollow); } catch (e) {}
        try { if (S.storeFollow) L.Storage.listener.remove('change', S.storeFollow); } catch (e) {}
        try { if (S.imgFollow) { document.removeEventListener('error', S.imgFollow, true); document.removeEventListener('load', S.imgFollow, true); } } catch (e) {}
        S.follow = S.fullFollow = S.appFollow = S.toggleFollow = S.storeFollow = S.imgFollow = S.menuFollow = S.headFollow = null;
        clearTimeout(S.railT);
        var was = S.on;
        S.on = false;
        removeRows();
        try { var src = L.Api && L.Api.sources; if (src && src[NP] && src[NP].bsStream) delete src[NP]; } catch (e) {}
        unFull();
        unCategory();
        try { $('.menu [data-action^="bs_stream_"]').remove(); $('.menu .bs-sn').removeClass('bs-sn bs-sn--on ' + snClasses()); } catch (e) {}
        bodyClass('bs-stream', false);
        bodyClass('bs-stream-home', false);
        bodyClass('bs-stream-nohead', false);
        bodyClass('bs-stream-list', false);
        bodyClass('bs-stream-cont', false);
        bodyClass('bs-stream-all', false);
        bodyClass('bs-stream-cat', false);
        S.home = false;
        if (was || $('body').hasClass('bs-stream-rail')) unrail();
        removeCss();
    }
    function fallback(why) {
        log('вид Lampa:', why || 'ошибка');
        disable();
        S.failed = true;
        return false;
    }
    function isOn() { return S.on; }

    /* ---------- полоса слева: меню Lampa ---------- */

    var ICONS = {
        profile: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="9" cy="10" r=".8"/><circle cx="15" cy="10" r=".8"/><path d="M8.5 14.5c2 1.8 5 1.8 7 0"/></svg>',
        search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>',
        np: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3c3 4 6 6 6 10a6 6 0 0 1-12 0c0-3 2-5 3-6 0 2 1 3 2 3 0-3 0-5 1-7z"/></svg>',
        list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14"/></svg>',
        cont: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M10 8.5v7l5.5-3.5z"/></svg>',
        more: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
        play: '<svg viewBox="0 0 24 24"><path d="M6 4l14 8-14 8z" fill="currentColor"/></svg>',
        info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/></svg>',
        like: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M7 11v9H4v-9zM7 11l4-8c2 0 3 1 3 3v3h5c1 0 2 1 2 2l-2 7c0 1-1 2-2 2H7"/></svg>',
        film: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M10 9.5v5l4-2.5z"/></svg>',
        eps: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 6h16M4 12h16M4 18h10"/></svg>',
        mic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>'
    };
    // порядок полосы: [data-action, свой пункт: название, значок, действие]
    var RAIL = [
        ['bs_stream_profile', 'Профиль', 'profile', function () { headAction('open--profile'); }],
        ['bs_stream_search', T.search, 'search', function () { openSearch(); }],
        ['main'], ['tv'], ['movie'],
        ['bs_stream_np', T.np, 'np', function () { openNp(); }],
        ['bs_stream_list', T.list, 'list', function () { openList(); }],
        ['bs_stream_cont', T.cont, 'cont', function () { openCont(); }],
        ['bs_stream_more', 'Ещё', 'more', function () { more(); }],
        ['settings']
    ];
    function snClasses() { var a = []; for (var i = 0; i < RAIL.length; i++) a.push('bs-sn-' + i); return a.join(' '); }

    /** Пункт меню Lampa в полосу; своих нет — добавить (Lampa.Menu.addButton). */
    function railItems() {
        var M = Lampa.Menu, have;
        for (var i = 0; i < RAIL.length; i++) {
            var r = RAIL[i];
            have = $('.menu .menu__item[data-action="' + r[0] + '"]').first();
            if (!have.length && r[1] && M && fn(M, 'addButton')) {
                if (r[0] === 'bs_stream_profile' && !$('.head .open--profile').length) continue;
                have = M.addButton(ICONS[r[2]], r[1], r[3]);
                if (have && have.attr) have.attr('data-action', r[0]);
            }
            if (have && have.length) have.addClass('bs-sn bs-sn-' + i);
        }
    }
    /** Полоса видна всегда (класс menu--always — как настройка Lampa «Всегда показывать левое меню»; саму настройку не
     *  трогаем). Только на ТВ-экране: на телефоне меню Lampa — своё окно, а без полосы нужны и шапка Lampa, и всё меню
     *  (класс bs-stream-rail — от него зависят и стили «без шапки» и узкого меню). */
    function rail() {
        if (!S.on) return;
        var tv = true;
        try { if (Lampa.Platform && fn(Lampa.Platform, 'screen')) tv = !!Lampa.Platform.screen('tv'); } catch (e) {}
        if (!tv) { if ($('body').hasClass('bs-stream-rail')) unrail(); return; }
        if (!$('body').hasClass('menu--always') || !$('body').hasClass('bs-stream-rail')) {
            $('body').addClass('menu--always bs-stream-rail');
            layer();
        }
    }
    function unrail() {
        var always = false;
        try { always = !!(Lampa.Platform.screen('tv') && Lampa.Storage.field('menu_always')); } catch (e) {}
        $('body').removeClass('bs-stream-rail');
        if (!always) $('body').removeClass('menu--always');
        layer();
    }
    /** «Ещё» — всё меню Lampa (пока фокус в меню). */
    function more() {
        bodyClass('bs-stream-all', !$('body').hasClass('bs-stream-all'));
        try { Lampa.Controller.toggle('menu'); } catch (e) {}
    }
    /** Поиск Lampa открыли с полосы «Ещё» (всё меню) или значком шапки — экран поиска «Стрима» (только на ТВ с полосой:
     *  на телефоне — как в Lampa). «Во всех источниках Lampa» на нём открывает обычный поиск Lampa — его не трогаем. */
    function streamSearch() { return S.on && $('body').hasClass('bs-stream-rail'); }
    function onMenu(e) {
        if (!e || e.type !== 'action' || e.action !== 'search' || !fn(e, 'abort') || !streamSearch()) return;
        e.abort();
        bodyClass('bs-stream-all', false);
        openSearch();
    }
    function onHeadSearch(e) {
        var t = e && e.target;
        if (!t || !t.className || !/(^|\s)open--search(\s|$)/.test(String(t.className)) || !streamSearch() || !$(t).closest('.head').length) return;
        if (fn(e, 'stopPropagation')) e.stopPropagation();
        if (fn(e, 'stopImmediatePropagation')) e.stopImmediatePropagation();
        openSearch();
    }
    function headAction(cls) {
        var b = $('.head .' + cls).first();
        if (b.length) press(b);
    }
    /** Пункт полосы текущего экрана — белый, с полоской акцента. */
    function railMark(o) {
        var a = '';
        if (o) {
            if (o.component === 'main') a = o.source === NP ? 'bs_stream_np' : 'main';
            else if (o.component === 'category' || o.component === 'category_full') a = o.url === 'tv' ? 'tv' : o.url === 'movie' ? 'movie' : '';
            else if (o.component === 'favorite' && o.type === 'book') a = 'bs_stream_list';
            else if (o.component === 'bs_continue') a = 'bs_stream_cont';
            else if (o.component === C_SEARCH) a = 'bs_stream_search';
        }
        try { $('.menu .bs-sn--on').removeClass('bs-sn--on'); if (a) $('.menu .menu__item[data-action="' + a + '"]').addClass('bs-sn--on'); } catch (e) {}
    }

    /** Контроллеры экранов и полосы — туда фокус можно вернуть. Окна поверх экрана (выбор профиля, Select, настройки,
     *  клавиатура…) закрываются сами — возвращать фокус в них нельзя: окно уже закрыто, пульт застревает. */
    var LIVE = { content: 1, items_line: 1, full_start: 1, menu: 1, bs_stream_bill: 1 };
    function onToggle(e) {
        var name = e && e.name;
        if (!S.on || !name) return;
        // на главной шапки Lampa нет (как у Netflix): вверх с края — остаёмся, где были; окно поверх экрана ядро закрывает
        // уходом в шапку (настройки, выбор профиля) — её здесь нет: на экран, где был фокус до окна (а не в окно)
        if (name === 'head' && $('body').hasClass('bs-stream-nohead') && $('body').hasClass('bs-stream-rail') && S.prev && S.prev !== 'head') {
            var back = LIVE[S.prev] ? S.prev : S.live || 'content';
            setTimeout(function () { try { Lampa.Controller.toggle(back); } catch (x) {} }, 0);
            return;
        }
        if (name !== 'menu') bodyClass('bs-stream-all', false);
        if (name === 'full_start') restoreFull();
        if (LIVE[name] && name !== 'menu') S.live = name;
        S.prev = name;
    }
    /** Вернулись на карточку («Трейлер», «Эпизоды» → Назад): ядро помнит только свои кнопки — фокус на нашу, нажатую. */
    function restoreFull() {
        try {
            var a = Lampa.Activity.active(), r = a && a.activity && fn(a.activity, 'render') ? $(a.activity.render()) : null;
            var cont = r ? r.find('.full-start-new__buttons')[0] : null, b = cont && cont.bsPressed, st = r ? r.find('.full-start-new')[0] : null, t = st && st.bsSim;
            if (t) {                                            // открывали карточку из «Похожего» — фокус на ту плитку
                st.bsSim = null;
                if (st.contains(t)) return Lampa.Controller.collectionFocus(t, st);
            }
            if (!b) return;
            cont.bsPressed = null;
            if (b.parentNode === cont) Lampa.Controller.collectionFocus(b, cont);
        } catch (e) {}
    }

    /** Один шаг обработчика: упал — только журнал «BS stream <шаг>: …», остальные шаги и весь «Стрим» работают дальше
     *  (раньше любая ошибка выключала «Стрим» целиком до перезапуска, хотя главная уже была нарисована). */
    function step(name, f) {
        try { f(); return true; } catch (x) { log(name + ':', (x && x.message) || String(x)); return false; }
    }
    function onActivity(e) {
        if (!e || !S.on) return;
        var o = e.object || {}, c = e.component;
        if (e.type === 'init') {
            S.live = '';                                           // новый экран: его контроллер ещё не включался
            step('серия', function () { episodeSeed(o); });
            if (c === 'main') {
                var comp = o.activity && o.activity.component;
                // не вышло оформить домашнюю главную — нужного API ядра нет: весь вид Lampa (журнал «BS stream вид Lampa: …»);
                // «Новое и популярное» и вторая главная — только этот экран как в Lampa
                if (o.source === NP || S.home) {
                    // не оформилась — помечаем как сделанную: иначе bsstyle.js (rebuildAct) перестраивал бы её снова и снова
                    if (!step('главная', function () { decorate(comp, o); }) && comp && typeof comp === 'object') comp.__bsStyle = 'stream';
                }
                else {
                    try { decorate(comp, o); S.home = true; } catch (x) { fallback('главная: ' + (x && x.message)); return; }
                }
            }
            if (c === 'category') step('категория', function () { category(o.activity && o.activity.component); });
        }
        if (e.type === 'start') {
            step('серия', function () { episodeLeft(o); });
            if (c === 'full') step('карточка', function () { refull(o); });
            // «Мой список» с полосы и «Продолжить просмотр» (bsstyle.js) — сетка Lampa в виде «Стрима»
            var cont = c === 'bs_continue', list = cont || (c === 'favorite' && o.type === 'book' && !!o.bs_stream), cat = c === 'category' || c === 'category_full';
            step('классы', function () {
                bodyClass('bs-stream-home', c === 'main');
                bodyClass('bs-stream-list', list);
                bodyClass('bs-stream-cont', cont);
                bodyClass('bs-stream-cat', cat);
                bodyClass('bs-stream-nohead', NOHEAD.hasOwnProperty(c) || list || cat);
            });
            if (cat) step('заголовок', function () { catTitle(o); });
            step('слой', function () { if (Lampa.Layer && fn(Lampa.Layer, 'update')) Lampa.Layer.update(); });
            step('полоса', function () { railMark(o); });
        }
    }

    /** Заглушка на месте постера: значок и название (видна с классом bs-img-fail). */
    function placeholder(view, text) {
        if (!view || view.querySelector('.bs-ph')) return;
        var ph = div('bs-ph'), im = view.querySelector('.card__img');
        ph.innerHTML = ICONS.film;
        div('bs-ph__t', ph, text || '');
        view.insertBefore(ph, im ? im.nextSibling : view.firstChild);     // значки и рейтинг Lampa — поверх
    }
    /** Логотип названия годится: не меньше 400×60 по своему размеру (мелкий растягивался и мылился, тёмный тонкий —
     *  не читался, QA8). Тёмный ли он — не узнать: картинки с чужого адреса холст не отдаёт. */
    var LOGO_W = 400, LOGO_H = 60;
    function logoBig(im) { return (+im.naturalWidth || 0) >= LOGO_W && (+im.naturalHeight || 0) >= LOGO_H; }
    /** Логотип в названии карточки поставил плагин (позже нас). Крупный — оставляем (без обрезки по строке); мелкий —
     *  название текстом, а вместо него — свой логотип из TMDB (крупнее), если он годится. */
    function titleLogo(ti, im) {
        if (logoBig(im)) { $(ti).addClass('bs-sf__logo'); return; }
        $(im).addClass('bs-sf__logo-off');
        $(ti).removeClass('bs-sf__logo');
        if (!$(ti).find('.bs-sf__tname').length) span(ti, ti.bsName || '', 'bs-sf__tname');
        var m = ti.bsMovie;
        if (!m || !m.id || ti.bsOwnTry) return;
        ti.bsOwnTry = 1;
        logo(m, function (url) {
            if (!url) return;
            var own = new Image();
            own.onload = function () {
                if (!S.on || !logoBig(own)) return;
                $(ti).find('.bs-sf__tname').remove();
                ti.appendChild(own);
                $(ti).addClass('bs-sf__logo');
            };
            own.src = url;
        });
    }
    /** Постер не загрузился (или ядро поставило свою «битую» картинку с адресом) — заглушка с названием, на любом экране
     *  «Стрима» (главная, «Мой список», «Продолжить просмотр»). Событие картинок не всплывает — ловим на погружении. */
    function onImg(e) {
        var t = e && e.target;
        // логотип в названии карточки (наш или плагина, который ставит его позже нас) — название без обрезки по строке
        if (S.on && t && t.tagName === 'IMG' && e.type === 'load' && t.parentNode && /(^|\s)full-start-new__title(\s|$)/.test(t.parentNode.className || '')) {
            titleLogo(t.parentNode, t);
            return;
        }
        if (!S.on || !t || t.tagName !== 'IMG' || !/(^|\s)card__img(\s|$)/.test(t.className || '') || !t.parentNode) return;
        var view = t.parentNode, bad = e.type === 'error' || /img_broken\.svg/.test(t.src || '');
        if (bad) {
            var c = view.parentNode, ti = c && c.querySelector ? c.querySelector('.card__title') : null;
            placeholder(view, ti ? ti.textContent : '');
        }
        $(view).toggleClass('bs-img-fail', bad);
    }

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
        return cards.map(function (c) {
            var r = by[c.id], p = r && r.dur > 0 ? Math.max(0.03, Math.min(1, r.pos / r.dur)) : 0;
            if (r && r.done) p = 1;
            c.bs_progress = p;
            return c;
        });
    }

    /** Логотип названия: TMDB {tv|movie}/{id}/images (ru, en, без языка). cb(url|''); кеш в памяти и маленький в localStorage. */
    var LOGO_KEY = 'bs_stream_logos', LOGO_MAX = 120;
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
        lsSet(LOGO_KEY, JSON.stringify(all));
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
    function logo(c, cb) {
        var have = logoKnown(c);
        if (have !== null) return cb(have);
        var L = window.Lampa;
        if (!c || !c.id || !L.TMDB || !fn(L.TMDB, 'api') || !fn(L.TMDB, 'key') || typeof L.Reguest !== 'function') return cb('');
        var done = false, fin = function (p) { if (done) return; done = true; logoSave(c, p); cb(S.logos[kid(c)] || ''); };
        try {
            var net = new L.Reguest();
            if (fn(net, 'timeout')) net.timeout(NET_MS);
            net.silent(L.TMDB.api((isTv(c) ? 'tv/' : 'movie/') + c.id + '/images?include_image_language=ru,en,null&api_key=' + L.TMDB.key()),
                function (j) { fin(pickLogo(j && j.logos)); }, function () { done = true; cb(''); });
        } catch (e) { cb(''); }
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

    /* ---------- свои экраны ---------- */

    function registerAll() {
        var L = Lampa;
        if (L.Component && fn(L.Component, 'add')) {
            L.Component.add(C_SEARCH, SearchScreen);
            L.Component.add(C_EPS, EpisodesScreen);
        }
        if (L.Api && L.Api.sources && !L.Api.sources[NP]) L.Api.sources[NP] = npSource();
    }
    /** Свой поиск; он уже на экране (полоса, «Ещё» → «Поиск», значок шапки) — второй такой экран не открываем. */
    function openSearch() {
        var a = null;
        try { a = Lampa.Activity.active(); } catch (e) {}
        if (a && a.component === C_SEARCH) return;
        Lampa.Activity.push({ url: '', title: T.search, component: C_SEARCH, page: 1 });
    }
    function openNp() { Lampa.Activity.push({ url: '', title: T.np, component: 'main', source: NP, page: 1 }); }
    function openList() { Lampa.Activity.push({ url: '', title: T.list, component: 'favorite', type: 'book', page: 1, bs_stream: 1 }); }
    function openCont() {
        if (fn(S2(), 'openContinue')) return S2().openContinue();
        try { Lampa.Noty.show('Здесь появятся фильмы, которые вы начали смотреть'); } catch (e) {}
    }
    function openFull(c) {
        if (!c || !c.id) return;
        if (Lampa.Router && fn(Lampa.Router, 'call')) Lampa.Router.call('full', c);
        else Lampa.Activity.push({ url: '', component: 'full', id: c.id, method: isTv(c) ? 'tv' : 'movie', card: c, source: c.source || 'tmdb' });
    }
    /** «Смотреть» с афиши: открыть карточку и нажать на ней «Смотреть» (как бот и bsstyle.js) — источник выбирает Sunic Apps. */
    function watch(c) {
        if (!c || !c.id) return;
        var own = c.params && c.params.emit && (c.params.emit.onlyEnter || c.params.emit.onEnter);
        if (own) return own();                       // «Продолжить просмотр» — с места
        if (fn(S2(), '_watchFor')) S2()._watchFor(c.id);
        openFull(c);
    }

    /* ---------- главная ---------- */

    function decorate(comp, object) {
        if (!comp || !fn(comp, 'use') || !comp.html || !comp.scroll || !fn(comp.scroll, 'minus')) throw new Error('у главной нет use/html/scroll.minus');
        if (comp.__bsStyle) return;
        comp.__bsStyle = 'stream';
        comp.use(homeModule(comp, object.source === NP ? 'np' : 'home'));
    }

    /** Что показать о карточке: info bsstyle.js + рейтинг, логотип, место в топе, подпись «продолжить». */
    function about(el) {
        var i = S2()._info(el);
        if (!i) return null;
        var d = i.card, r = S.ranks[kid(d)], meta = [];
        if (+d.vote_average > 0) meta.push({ t: Math.round(+d.vote_average * 10) + '% рейтинг', c: 'bs-sh__match' });
        var year = String(d.release_date || d.first_air_date || '').slice(0, 4);
        if (d.release_date && String(d.release_date) > today()) meta.push({ t: 'Выйдет ' + dateRu(d.release_date), c: 'bs-sh__soon' });
        else if (/^\d{4}$/.test(year)) meta.push({ t: year });
        meta.push({ t: i.tv ? 'Сериал' : 'Фильм' });
        for (var k = 1; k < i.meta.length; k++) if (!/^★|^\d{4}$/.test(i.meta[k])) meta.push({ t: i.meta[k] });
        return { title: i.title, descr: i.descr, img: i.img, card: d, tv: i.tv, rank: r || null, meta: meta, label: el.bs_label || d.bs_label || '' };
    }

    /** Экраны Lampa 'category' — не только «Фильмы» / «Сериалы» с полосы, но и жанры, подборки, «Ещё» с карточки: ряды
     *  кадрами 16:9, как на главной, — только вид карточек (стиль 'wide' Lampa); что открывается и как ходит пульт — как в
     *  Lampa. «Стрим» выключили — unCategory() возвращает постеры рядам, которые ещё не нарисованы. */
    function category(comp) {
        if (!comp || !fn(comp, 'use') || !comp.html || comp.__bsStyle) return;
        comp.__bsStyle = 'stream';
        comp.__bsWide = [];
        $(comp.html).addClass('bs-sh bs-sh--cat');
        comp.use({
            onInstance: function (item, data) {
                if (!S.on || comp.__bsStyle !== 'stream') return;
                try {
                    if (data && S2()._widen(data, true)) {
                        comp.__bsWide.push(data);
                        if (item && item.params && item.params.items) item.params.items.view = Math.min(item.params.items.view || 7, 7);
                    }
                } catch (e) { log('категория', e && e.message); }
            }
        });
    }
    /** Ряд, переведённый в кадры (bsstyle _widen), — снова постерами: стиль 'wide' снимаем (до _widen его не было). */
    function narrow(data) {
        if (!data || !data.bs_wide) return;
        (isArr(data.results) ? data.results : []).forEach(function (c) { if (c && c.params && c.params.style && c.params.style.name === 'wide') delete c.params.style; });
        delete data.bs_wide;
    }
    function unCategory() {
        try {
            (Lampa.Activity.all() || []).forEach(function (a) {
                var c = a && a.activity && a.activity.component;
                if (!c || c.__bsStyle !== 'stream' || !c.__bsWide) return;
                c.__bsWide.forEach(narrow);
                c.__bsWide = [];
                c.__bsStyle = '';
                $(c.html).removeClass('bs-sh bs-sh--cat');
            });
        } catch (e) {}
    }
    /** Заголовок экрана без шапки Lampa («Фильмы», «Сериалы»): название экрана ядра без « - CUB». */
    function catTitle(o) {
        var r = o && o.activity && fn(o.activity, 'render') ? $(o.activity.render()).find('.activity__body').first() : null;
        if (r && r.length) r.attr('data-bs-title', String(o.title || '').replace(/\s+-\s+[A-Za-z0-9_ ]+$/, ''));
    }

    function homeModule(comp, kind) {
        var h = { dead: false, mode: kind === 'home' ? 'bill' : 'rows', bill: null, waitBill: false, data: null, timer: 0, want: '', loader: null,
            layers: [], front: 0, lastBtn: null, root: null, panel: null };

        function build() {
            var root = comp.html, ground, info, btns;
            h.root = root;
            $(root).addClass('bs-sh bs-sh--' + kind);
            ground = div('bs-sh__ground');
            root.insertBefore(ground, root.firstChild);
            h.layers = [div('bs-sh__img', ground), div('bs-sh__img', ground)];
            div('bs-sh__shade', ground);
            h.panel = div('bs-sh__panel');
            info = div('bs-sh__info', h.panel);
            h.logo = div('bs-sh__logo', info);
            h.badge = div('bs-sh__badge hide', info);
            h.meta = div('bs-sh__meta', info);
            h.label = div('bs-sh__label hide', info);
            h.descr = div('bs-sh__descr', info);
            if (kind === 'home') {
                btns = div('bs-sh__btns', info);
                h.btnMain = button(btns, 'Смотреть', 'play', 'bs-sh__btn--main', function () { watch(h.bill && h.bill.card); });
                button(btns, 'Подробнее', 'info', '', function () { openFull(h.bill && h.bill.card); });
            }
            root.insertBefore(h.panel, ground.nextSibling);
            comp.scroll.minus(h.panel);
            mode(h.mode);
            $(info).addClass('bs-sh__info--empty');
            if (kind === 'home') billboard();
        }
        function button(box, text, icon, cls, act) {
            var b = div('bs-sh__btn selector ' + cls, box);
            b.innerHTML = ICONS[icon];
            span(b, text);
            $(b).on('hover:enter', function () { try { act(); } catch (e) { log('кнопка', e && e.message); } })
                .on('hover:focus', function () { h.lastBtn = b; });
            return b;
        }
        function mode(m) {
            h.mode = m;
            $(h.root).toggleClass('bs-sh--bill', m === 'bill').toggleClass('bs-sh--rows', m !== 'bill');
        }
        /** Афиша: № 1 топа фильмов дня с кадром; нет — популярное за неделю. */
        function billboard() {
            var set = function (r) {
                if (h.dead || h.bill) return;
                for (var i = 0; i < r.length; i++) if (r[i] && r[i].backdrop_path) { h.bill = about(r[i]); break; }
                if (!h.bill) return;
                // главная открылась раньше афиши (стиль сменили в настройках, медленная сеть) — фокус ушёл в ряды; человек не
                // двигался — на афишу, как при обычном старте
                if (h.waitBill) { h.waitBill = false; if (untouched() && toBill()) return; }
                if (h.mode === 'bill') paint(h.bill, true);
            };
            top10('movie', function (r) { set(r); if (!h.bill) hot(set); });
        }

        /* --- фокус --- */
        function toBill() {
            if (kind !== 'home' || !h.bill || h.dead) return false;
            var C = Lampa.Controller;
            mode('bill');
            paint(h.bill, true);
            // как у Netflix: на афише ряды снова с начала — вниз попадёт в первый ряд
            if (comp.active && comp.items && comp.items[0]) {
                comp.active = 0;
                try { if (fn(comp.scroll, 'update') && fn(comp.items[0], 'render')) comp.scroll.update(comp.items[0].render(true), true); } catch (e) {}
            }
            C.add(BILL, {
                link: comp,
                toggle: function () {
                    if (h.dead || !h.panel) return C.toggle('content');     // главную закрыли, а контроллер остался у ядра
                    C.collectionSet(h.panel);
                    C.collectionFocus(h.lastBtn || h.btnMain || false, h.panel);
                },
                up: function () { if (Navigator.canmove('up')) Navigator.move('up'); },
                down: function () { if (Navigator.canmove('down')) Navigator.move('down'); else toRows(); },
                left: function () { if (Navigator.canmove('left')) Navigator.move('left'); else C.toggle('menu'); },
                right: function () { if (Navigator.canmove('right')) Navigator.move('right'); },
                back: function () { comp.emit('back'); }
            });
            C.toggle(BILL);
            return true;
        }
        /** Фокус всё ещё там, куда его поставил старт главной: первая карточка первого ряда этой главной. */
        function untouched() {
            try {
                var a = Lampa.Activity.active(), en = Lampa.Controller.enabled() || {};
                if (!a || !a.activity || a.activity.component !== comp || (en.name !== 'items_line' && en.name !== 'content') || (comp.active || 0) !== 0) return false;
                var it = comp.items && comp.items[0], r = it && fn(it, 'render') ? it.render(true) : null, f = r && r.querySelector ? r.querySelector('.card') : null;
                return !!f && /(^|\s)focus(\s|$)/.test(f.className || '');
            } catch (e) { return false; }
        }
        function toRows() {
            var it = comp.items && comp.items[comp.active || 0];
            if (it && fn(it, 'toggle')) it.toggle(); else Lampa.Controller.toggle('content');
        }

        /* --- афиша / сведения о карточке в фокусе --- */
        function show(el) {
            var a = about(el);
            if (!a || h.dead) return;
            paint(a, false);
        }
        function paint(a, instant) {
            if (h.dead || !h.panel) return;
            h.data = a;
            $(h.panel).find('.bs-sh__info').removeClass('bs-sh__info--empty');
            title(a);
            var r = a.rank;
            h.badge.innerHTML = '';
            if (r) {
                var top = div('bs-sh__top', h.badge, 'ТОП');
                top.appendChild(document.createElement('br'));
                top.appendChild(document.createTextNode('10'));
                div('bs-sh__rank', h.badge, '№ ' + r.n + ' среди ' + (r.tv ? 'сериалов' : 'фильмов') + ' сегодня');
            }
            $(h.badge).toggleClass('hide', !r);
            h.meta.innerHTML = '';
            for (var i = 0; i < a.meta.length; i++) { var s = document.createElement('span'); s.className = a.meta[i].c || ''; s.textContent = a.meta[i].t; h.meta.appendChild(s); }
            h.label.textContent = a.label;
            $(h.label).toggleClass('hide', !a.label);
            h.descr.textContent = a.descr;
            clearTimeout(h.timer);
            if (instant) picture(a.img); else h.timer = setTimeout(function () { if (h.data === a) picture(a.img); }, IMG_DELAY);
        }
        /** Логотип названия, если знаем; нет — крупный текст, логотип придёт позже (только для той же карточки). */
        function title(a) {
            var known = logoKnown(a.card);
            setTitle(a, known);
            if (known !== null) return;
            setTimeout(function () {
                if (h.dead || h.data !== a) return;
                logo(a.card, function (url) { if (!h.dead && h.data === a && url) setTitle(a, url); });
            }, IMG_DELAY);
        }
        /** Название текстом; логотип — когда картинка загрузилась (без пустого места, пока грузится). */
        function setTitle(a, url) {
            if (!url || h.logo.getAttribute('data-title') !== a.title || !$(h.logo).find('img').length) {
                h.logo.innerHTML = '';
                div('bs-sh__name', h.logo, a.title);
                h.logo.setAttribute('data-title', a.title);
            }
            if (!url) return;
            var im = new Image();
            im.className = 'bs-sh__logoimg';
            im.onload = function () {
                if (h.dead || h.data !== a) return;
                h.logo.innerHTML = '';
                h.logo.appendChild(im);
            };
            im.src = url;
        }
        function picture(url) {
            if (url === h.want) return;
            h.want = url;
            if (h.loader) { h.loader.onload = h.loader.onerror = null; h.loader = null; }
            if (!url) return swap('');
            var im = new Image();
            h.loader = im;
            im.onload = function () { if (h.loader === im) { h.loader = null; swap(url); } };
            im.onerror = function () { if (h.loader === im) { h.loader = null; swap(''); } };
            im.src = url;
        }
        function swap(url) {
            if (h.dead || h.layers.length < 2) return;
            var next = h.layers[1 - h.front], prev = h.layers[h.front];
            next.style.backgroundImage = url ? 'url("' + url.replace(/"/g, '%22') + '")' : 'none';
            $(next).addClass('bs-on');
            $(prev).removeClass('bs-on');
            h.front = 1 - h.front;
        }

        /* --- карточки в рядах: топ, начатое, скоро --- */
        function card(item, el, data) {
            var r = item && fn(item, 'render') ? item.render(true) : null;
            if (!r || !r.appendChild) return;
            var view = r.querySelector ? r.querySelector('.card__view') : null;
            if (view) placeholder(view, el.title || el.name || '');
            if (data.bs_mark === 'top') {
                var n = data.results.indexOf(el) + 1;
                if (n < 1 || n > 10) return;
                $(r).addClass('bs-st-card' + (n === 10 ? ' bs-st-card--10' : ''));
                var num = div('bs-st-num' + (n === 10 ? ' bs-st-num--10' : ''), null, String(n));
                r.insertBefore(num, r.firstChild);
            } else if (data.bs_mark === 'cont' && view && el.bs_progress > 0) {
                var bar = div('bs-sp', view), fill = div('', bar);
                fill.style.width = Math.round(el.bs_progress * 100) + '%';
            } else if (data.bs_mark === 'soon' && view && el.release_date && String(el.release_date) > today()) {
                div('bs-ssoon', view, dateRu(el.release_date));
            }
        }
        function stop() {
            h.dead = true;
            clearTimeout(h.timer);
            if (h.loader) { h.loader.onload = h.loader.onerror = null; h.loader = null; }
        }
        function plain(e) {
            log('главная', e && e.message);
            stop();
            try {
                $(comp.html).removeClass('bs-sh bs-sh--home bs-sh--np bs-sh--bill bs-sh--rows').children('.bs-sh__panel, .bs-sh__ground').remove();
                comp.scroll.minus();
            } catch (x) {}
        }

        return {
            onCreate: function () { try { build(); } catch (e) { plain(e); } },
            onController: function (ctrl) {
                if (h.dead || !ctrl || kind !== 'home') return;
                var t = ctrl.toggle;
                // главная открылась или вернулись на неё — на афише (как у Netflix), если были на ней
                ctrl.toggle = function () {
                    if (h.mode === 'bill') {
                        if (h.bill && toBill()) return;
                        if (!h.bill) h.waitBill = true;                   // афиши ещё нет — ряды; афиша заберёт фокус, когда придёт
                    }
                    return t.apply(this, arguments);
                };
            },
            onInstance: function (item, data) {
                if (h.dead || !data) return;
                try {
                    if (data.bs_mark !== 'top' && S2()._widen(data, true) && item && item.params && item.params.items) item.params.items.view = Math.min(item.params.items.view || 7, 7);
                    if (item && fn(item, 'use')) item.use({
                        onActive: function (c, el) { if (h.mode !== 'rows') mode('rows'); show(el); },
                        onAppend: function (c, el) { try { card(c, el, data); } catch (e) {} }
                    });
                } catch (e) { log('ряд', e && e.message); }
            },
            onBuild: function (data) {
                if (h.dead || h.data || kind === 'home' || !isArr(data)) return;
                for (var i = 0; i < data.length; i++) {
                    var r = data[i] && data[i].results;
                    if (isArr(r) && r.length && about(r[0])) { paint(about(r[0]), true); break; }
                }
            },
            onEmpty: function () { plain(null); },
            onlyUp: function () {
                var c = this;
                c.active--;
                if (c.active < 0) {
                    c.active = 0;
                    if (!toBill() && c.items[0]) c.items[0].toggle();    // выше некуда — остаёмся (шапки на главной нет)
                } else c.items[c.active].toggle();
            },
            onlyBack: function () {
                // Назад с рядов — на афишу; с афиши (и в «Новое и популярное») — как в Lampa
                if (kind === 'home' && h.mode !== 'bill' && toBill()) return;
                Lampa.Activity.backward();
            },
            onDestroy: function () {
                stop();
                h.panel = h.data = h.bill = null;
                h.layers = [];
            }
        };
    }

    /* ---------- карточка фильма / сериала (событие Lampa 'full') ---------- */

    function onFull(e) {
        if (S.on && e && e.type === 'build' && e.name === 'description' && e.item) return step('карточка: подробно', function () { descrModule(e.item); });
        if (S.on && e && e.type === 'start' && e.link) return step('карточка: лёгкая', function () { light(e.link); });
        if (S.on && e && e.type === 'build' && e.name === 'start' && e.item) return step('карточка: лёгкая', function () { lastDown(e.item, e.link); noPoster(e.item); });
        if (!S.on || !e || !e.body || (e.type !== 'complite' && e.type !== 'complete')) return;
        try { fullPage(e); } catch (x) { log('карточка', x && x.message); }
    }
    function runtime(m) {
        var t = +m.runtime || (isArr(m.episode_run_time) && +m.episode_run_time[0]) || 0;
        if (isTv(m)) {
            var n = +m.number_of_seasons || 0;
            return n ? n + ' ' + (n % 10 === 1 && n % 100 !== 11 ? 'сезон' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? 'сезона' : 'сезонов') : '';
        }
        return t ? (t >= 60 ? Math.floor(t / 60) + ' ч ' : '') + (t % 60 ? (t % 60) + ' мин' : '') : '';
    }
    function span(box, text, cls) { var x = document.createElement('span'); x.className = cls || ''; x.textContent = text; box.appendChild(x); return x; }
    /** Качество с карточки Lampa: «4K» / «HD», иное — как есть (TS, CAM…), коротко. */
    function quality(m) {
        var q = String((m && (m.release_quality || m.quality)) || '').toUpperCase();
        if (!q) return '';
        if (/4K|2160|UHD/.test(q)) return '4K';
        if (/1080|720|HD|WEB|BD|BLU|DVD/.test(q)) return 'HD';
        return q.slice(0, 6);
    }
    function fullPage(e) {
        var body = e.body, start = body.find('.full-start-new').first(), d = e.data || {}, m = d.movie || {};
        if (!start.length || body.hasClass('bs-sf')) return;           // старая раскладка карточки — как есть
        start[0].bsFull = e;                                            // выключат и снова включат «Стрим» — оформим заново
        body.addClass('bs-sf' + (isTv(m) ? ' bs-sf--tv' : ''));
        var right = start.find('.full-start-new__right').first(), titleEl = start.find('.full-start-new__title').first();
        // каждая часть — своим шагом: не вышла одна (данные плагина, другое ядро) — остальные на месте
        step('карточка: сведения', function () {
            // строка: рейтинг · год · возраст · длительность · качество; у сериала — «N сезонов · год · возраст»
            var box = div('bs-sf__info'), line = div('bs-sf__meta', box), add = function (t, c) { if (t) span(line, t, c); };
            var year = String(m.release_date || m.first_air_date || '').slice(0, 4), pg = $.trim(start.find('.full-start__pg').first().text() || '');
            if (+m.vote_average > 0) add(Math.round(+m.vote_average * 10) + '% рейтинг', 'bs-sf__match');
            if (isTv(m)) add(runtime(m));
            add(year);
            add(pg, 'bs-sf__box');
            if (!isTv(m)) add(runtime(m));
            add(quality(m), 'bs-sf__box bs-sf__q');
            div('bs-sf__descr', box, String(m.overview || '').slice(0, 600));   // актёры, жанры — в «Подробнее» (ⓘ)
            var t0 = titleEl[0], r0 = right[0];
            if (t0 && t0.parentNode) t0.parentNode.insertBefore(box, t0.nextSibling);
            else if (r0) r0.insertBefore(box, r0.firstChild);
        });
        step('карточка: логотип', function () {
            var t0 = titleEl[0];
            if (t0) { t0.bsName = m.title || m.name || $.trim(t0.textContent || ''); t0.bsMovie = m; }
            if (t0 && !titleEl.find('img').length && m.id) logo(m, function (url) {        // логотипа у Lampa нет — свой из TMDB
                if (!url || titleEl.find('img').length) return;
                var im = new Image();
                im.onload = function () {
                    if (!S.on || !logoBig(im)) return;                         // мелкий — название остаётся текстом
                    if (t0.bsText === undefined) t0.bsText = t0.textContent;    // выключат «Стрим» — вернём название текстом
                    t0.innerHTML = ''; titleEl.addClass('bs-sf__logo'); t0.appendChild(im);
                };
                im.src = url;
            });
        });
        step('карточка: кнопки', function () { buttons(e, m); });
        step('карточка: похожее', function () { similar(start, d, e.link); });
        step('карточка: ряды плагинов', function () { plugRows(body, e.link); });
        // ряды Lampa ниже («Рекомендации», «Похожие») — постеры Lampa: те же фильмы уже в «Похожем» (кадры 16:9 там
        // выходили огромными, QA7)
        setTimeout(function () {                                         // кнопки (и логотип) плагинов появляются позже
            try { if (S.on && onScreen(body)) { buttons(e, m); plugRows(body, e.link); if (titleEl.find('img:not(.bs-sf__logo-off)').length) titleEl.addClass('bs-sf__logo'); } } catch (x) {}   // мелкий спрятанный — не логотип
        }, 1500);
    }
    /** «Похожее» внизу первого экрана карточки: кадры 16:9 из данных, которые Lampa уже загрузила (рекомендации TMDB,
     *  иначе похожие — у TMDB они хуже). Внутри .full-start-new — в наборе пульта кнопок: вниз с кнопок — сюда, вниз отсюда — дальше
     *  по карточке (ядро). ОК — открыть ту карточку. */
    var SIM_MAX = 12;
    function similar(start, d, link) {
        if (start.find('.bs-sf__sim').length) return;
        var src = (d.recomend && isArr(d.recomend.results) && d.recomend.results.length ? d.recomend : d.simular) || {}, list = [];
        (isArr(src.results) ? src.results : []).forEach(function (c) { if (c && c.id && (c.title || c.name) && (c.backdrop_path || c.poster_path) && list.length < SIM_MAX) list.push(c); });
        if (!list.length) return;
        var box = div('bs-sf__sim'), shift = 0, row;
        div('bs-sf__simtitle', box, 'Похожее');
        row = div('bs-sf__simrow', box);
        list.forEach(function (c) {
            var t = div('bs-sf__tile selector', row), pic = c.backdrop_path ? img(c.backdrop_path, 'w300') : img(c.poster_path, 'w300');
            if (pic) t.style.backgroundImage = 'url("' + pic.replace(/"/g, '%22') + '")';
            if (!c.source) c.source = (d.movie && d.movie.source) || 'tmdb';
            div('bs-sf__tilename', t, c.title || c.name || '');
            $(t).on('hover:enter', function () { start[0].bsSim = t; openFull(c); }).on('hover:focus', function () {
                // плитка в фокусе всегда видна: ряд сдвигается (только transform)
                var vw = box.offsetWidth || 0, l = t.offsetLeft || 0, w = t.offsetWidth || 0;
                if (vw) {
                    if (l + w - shift > vw - 16) shift = l + w - vw + 16;
                    if (l - shift < 0) shift = Math.max(0, l);
                    row.style.webkitTransform = row.style.transform = shift ? 'translateX(' + (-shift) + 'px)' : '';
                }
                // длинное название, описание, кнопки в два ряда (720p, «Больше» в размере интерфейса) — «Похожее» ниже края
                // экрана: прокрутка карточки ядра (Scroll.shift) ровно настолько, чтобы ряд был виден
                try {
                    var over = box.getBoundingClientRect().bottom - (window.innerHeight || 0) + 8;
                    if (over > 0 && sc && fn(sc, 'shift')) sc.shift(over);
                } catch (x) {}
            });
        });
        var sc = link && link.scroll;
        // с «Похожего» вверх на кнопки (или ядро вернуло на них фокус) — карточка снова с верха
        if (fn(start[0], 'addEventListener')) start[0].addEventListener('hover:focus', function (ev) {
            var t = ev && ev.target;
            if (!t || $(t).hasClass('bs-sf__tile') || !sc || !fn(sc, 'update')) return;
            try { if (start[0].getBoundingClientRect().top < 0) sc.update(start[0]); } catch (x) {}
        }, true);
        start[0].appendChild(box);
    }
    /** «Подробно» Lampa: его описание спрятано (оно уже на первом экране) — убираем его из набора пульта; других пунктов
     *  («Жанр», «Теги») нет — пульт проходит блок насквозь (вниз с «Похожего» — дальше, снизу вверх — на кнопки), а не
     *  стоит на невидимом. Модуль ядра: onController (Emit.use) — ядро зовёт его при каждом toggle блока. */
    function descrModule(item) {
        if (item.__bsStream || !fn(item, 'use')) return;
        item.__bsStream = 1;
        item.use({
            onController: function (ctrl) {
                if (!ctrl || !fn(ctrl, 'toggle') || ctrl.__bsStream) return;
                var t = ctrl.toggle;
                ctrl.__bsStream = 1;
                ctrl.toggle = function () {
                    var from = S.prev, r = S.on && fn(item, 'render') ? $(item.render(true)) : null, vis = false;
                    if (r) r.find('.full-descr__text.selector').removeClass('selector').addClass('bs-sf-nosel');
                    var out = t.apply(this, arguments);
                    if (!r || !S.on) return out;
                    r.find('.selector').each(function () { if (this.offsetWidth || this.offsetHeight) vis = true; });
                    // вниз некуда («Подробно» — последний блок) — пульт остался бы на невидимом: тогда обратно (и наоборот)
                    if (!vis) setTimeout(function () {
                        try {
                            if (!fn(item, 'emit')) return;
                            var dir = from === 'full_start' ? 'down' : 'up';
                            item.emit(dir);
                            if (stuck()) item.emit(dir === 'down' ? 'up' : 'down');
                        } catch (x) { log('подробно:', x && x.message); }
                    }, 0);
                    return out;
                };
            }
        });
    }
    /** Пульт всё ещё у «Подробно» (ядро не нашло блок в ту сторону). */
    function stuck() {
        try { var en = fn(Lampa.Controller, 'enabled') ? Lampa.Controller.enabled() : null; return !!en && en.name === 'full_descr'; } catch (x) { return false; }
    }
    /** Карточка, с которой сняли раскладку (выключали «Стрим»), снова на экране — оформить заново. */
    function refull(o) {
        try {
            var r = o && o.activity && fn(o.activity, 'render') ? $(o.activity.render()) : null, st = r ? r.find('.full-start-new').first() : null;
            var ev = st && st.length ? st[0].bsFull : null;
            if (ev && ev.body && !ev.body.hasClass('bs-sf')) fullPage(ev);
        } catch (x) { log('карточка', x && x.message); }
    }
    /** Карточка ещё на экране: в документе и это активный экран ядра (ушли — её кнопки не трогаем). */
    function onScreen(body) {
        try {
            var el = body && body[0], a = Lampa.Activity.active(), r = a && a.activity && fn(a.activity, 'render') ? $(a.activity.render())[0] : null;
            return !!(el && r && document.body.contains(el) && (r === el || (fn(r, 'contains') && r.contains(el))));
        } catch (x) { return false; }
    }
    /** «Стрим» выключили — открытые карточки (и те, что в истории экранов) снова как в Lampa: без нашей строки,
     *  кнопок и логотипа вместо названия. */
    function unFull() {
        var roots = [$('body')];
        try { (Lampa.Activity.all() || []).forEach(function (a) { if (a && a.activity && fn(a.activity, 'render')) roots.push($(a.activity.render())); }); } catch (e) {}
        roots.forEach(function (r) {
            try {
                r.find('.bs-sf-nosel').removeClass('bs-sf-nosel').addClass('selector');
                r.find('.bs-sf-x').removeClass('bs-sf-x');
                r.find('.full--poster').each(function () { if (this.bsSrc !== undefined) { if (!this.getAttribute('src')) this.setAttribute('src', this.bsSrc); this.bsSrc = undefined; } });
                r.find('.bs-sf__tname').remove();
                r.find('.bs-sf__logo-off').removeClass('bs-sf__logo-off');
                r.find('.bs-sf__info, .bs-sf-btn, .bs-sf__sim').remove();
                r.find('.bs-sf__logo').each(function () { if (this.bsText !== undefined) { this.textContent = this.bsText; this.bsText = undefined; } }).removeClass('bs-sf__logo');
                r.find('.bs-sf').removeClass('bs-sf bs-sf--tv');
                if (r.hasClass('bs-sf')) r.removeClass('bs-sf bs-sf--tv');
            } catch (e) {}
        });
    }
    /** Свои кнопки рядом с родными (родные не заменяем: на них держатся bsmenu/bssources/bstg). */
    function buttons(e, m) {
        var body = e.body, cont = body.find('.full-start-new__buttons').first();
        if (!cont.length) return;
        if (!cont[0].bsCap && fn(cont[0], 'addEventListener')) {     // нажали родную кнопку — фокус после возврата ведёт ядро
            cont[0].bsCap = 1;
            cont[0].addEventListener('hover:enter', function (ev) { var t = ev && ev.target; if (t && !$(t).hasClass('bs-sf-btn')) cont[0].bsPressed = null; }, true);
        }
        var add = function (cls, text, icon, act, round, opens) {
            if (cont.find('.' + cls).length) return null;
            var b = div('bs-sf-btn selector ' + cls + (round ? ' bs-sf-btn--round' : ''));
            b.innerHTML = ICONS[icon];
            if (!round) span(b, text);
            b.setAttribute('data-bs-title', text);
            $(b).on('hover:enter', function () { cont[0].bsPressed = opens ? b : null; try { act($(b)); } catch (x) { log('кнопка', x && x.message); } });
            cont[0].appendChild(b);
            try {
                if (cont.find('.focus').length && fn(Lampa.Controller, 'collectionAppend')) Lampa.Controller.collectionAppend(b);
            } catch (x) {}
            return $(b);
        };
        if (body.find('.view--trailer').length) add('bs-sf-trailer', 'Трейлер', 'film', function () { press(body.find('.view--trailer').first()); }, false, true);
        if (isTv(m) && Lampa.Component && fn(Lampa.Component, 'get') && Lampa.Component.get(C_EPS)) add('bs-sf-eps', 'Эпизоды', 'eps', function () {
            Lampa.Activity.push({ url: '', title: m.name || m.title || 'Эпизоды', component: C_EPS, card: m, page: 1 });
        }, false, true);
        add('bs-sf-about', 'Подробнее', 'info', function () { moreOpen(e, m); }, true, true);   // ⓘ — блок «Подробнее» ниже
        if (Lampa.Favorite && fn(Lampa.Favorite, 'toggle')) {
            var like = add('bs-sf-like', 'Нравится', 'like', function (b) { Lampa.Favorite.toggle('like', m); mark(b); }, true);
            if (like) mark(like);
        }
        function mark(b) { var on = false; try { on = !!Lampa.Favorite.check(m).like; } catch (x) {} b.toggleClass('bs-sf-btn--on', on); }
    }

    /* ---------- «Подробнее» (ⓘ на карточке): всё лишнее с карточки — в окно по кнопке ----------
     * Владелец 2026-12-02: «Lampa перегружена: про режиссёров, про фильм, лишние постеры — убрать под значок». Ряды ядра
     * под первым экраном («Подробно», «Комментарии», «Метаданные», «Настроения», режиссёр, актёры, коллекция,
     * «Рекомендации», «Похожие») на карточке не строятся: на событии 'full' start ядро ещё не собрало ряды — его build
     * видит только 'start' и 'episodes' (light). Данные уже пришли с карточкой (Api.full): окно ⓘ (Lampa.Modal, как у
     * ядра: пульт, колесо, касание, Назад) строит из них DOM и просит фото только когда его открыли; закрыли — DOM и
     * картинки убраны. На карточке остаются кадр, название, строка сведений, 3 строки описания, кнопки, «Эпизоды»,
     * один ряд «Похожее». Чужие ряды плагинов (не кнопки) на карточке спрятаны (plugRows). */
    var KEEP_ROWS = { start: 1, episodes: 1 }, MORE_CAST = 18, MORE_REV = 8;
    function light(link) {
        if (link.__bsLight || !fn(link, 'build')) return;
        link.__bsLight = 1;
        var build = link.build;
        link.build = function (data) {
            var rows = this.rows;
            if (S.on && isArr(rows)) {
                var keep = rows.filter(function (r) { return KEEP_ROWS[isArr(r) ? r[0] : r]; });
                if (keep.length !== rows.length) {
                    rows.length = 0;                                       // тот же массив: по нему ядро достраивает ряды при прокрутке
                    keep.forEach(function (r) { rows.push(r); });
                    data = rows.slice(0, this.view || 3);
                }
            }
            return build.call(this, data);
        };
    }
    /** Ниже первого экрана рядов нет (у фильма): ядро на «вниз» с последнего блока снова включает его — фокус прыгал с
     *  «Похожего» на первую кнопку. Тогда «вниз» — на месте. Модуль ядра onController, как descrModule. */
    function lastDown(item, link) {
        if (item.__bsLight || !fn(item, 'use')) return;
        item.__bsLight = 1;
        item.use({
            onController: function (ctrl) {
                if (!ctrl || !fn(ctrl, 'down') || ctrl.__bsLight) return;
                var down = ctrl.down;
                ctrl.__bsLight = 1;
                ctrl.down = function () {
                    var its = link && isArr(link.items) ? link.items : null, last = its && its[its.length - 1] === item && its.length >= ((link.rows && link.rows.length) || 0);
                    if (S.on && last && !Navigator.canmove('down')) return;
                    return down.apply(this, arguments);
                };
            }
        });
    }
    /** Постер слева у «Стрима» спрятан (кадр на весь экран) — не качаем его: адрес снят, «Стрим» выключат — вернём (unFull). */
    function noPoster(item) {
        if (!fn(item, 'render')) return;
        $(item.render()).find('.full--poster').each(function () {
            var src = this.getAttribute('src');
            if (src && this.bsSrc === undefined) { this.bsSrc = src; this.removeAttribute('src'); }
        });
    }
    /** Ряды, которые плагины вставили в карточку сами (не через ядро): спрятаны. Кнопки плагинов — в .full-start-new, их не трогаем. */
    function plugRows(body, link) {
        var items = (link && isArr(link.items)) ? link.items : [], own = [];
        items.forEach(function (it) { try { if (fn(it, 'render')) own.push($(it.render())[0]); } catch (x) {} });
        var start = body.find('.full-start-new').first()[0], sb = start ? $(start).parent() : null;
        if (!sb || !sb.length) return;
        sb.children().each(function () {
            if (this === start || own.indexOf(this) >= 0 || $(this).find('.full-start-new').length) return;
            $(this).addClass('bs-sf-x');
        });
    }
    function money(n) { return '$ ' + String(Math.round(+n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' '); }
    function country(c) {
        var k = 'country_' + String((c && c.iso_3166_1) || '').toLowerCase(), t = '';
        try { t = Lampa.Lang.translate(k); } catch (x) {}
        return t && t !== k ? t : c && c.name;
    }
    function names(list, max) { return (isArr(list) ? list : []).map(function (x) { return x && x.name; }).filter(Boolean).slice(0, max || 5).join(', '); }
    /** Окно открыто: DOM из данных карточки. Фото актёров и постеры коллекции — фоном плиток, только сейчас. */
    function moreBuild(d, m, done) {
        var box = div('bs-sfm__body'), tv = isTv(m), facts = [];
        var sec = function (title) { var s = div('bs-sfm__sec', box); if (title) div('bs-sfm__h', s, title); return s; };
        var blk = function (parent, cls, text) { return div('bs-sfm__blk selector' + (cls ? ' ' + cls : ''), parent, text); };
        var f = function (k, v) { if (v) facts.push([k, v]); };
        if (m.tagline) div('bs-sfm__tag', box, m.tagline);
        var tb = blk(sec(), 'bs-sfm__text');                              // заголовок — внутри блока: в фокусе он виден целиком
        div('bs-sfm__h', tb, tv ? 'О сериале' : 'О фильме');
        div('', tb, m.overview || 'Описания нет.');
        // сведения: жанр, страна, премьера, длительность, студия, канал, создатели, бюджет, сборы; съёмочная группа — текстом
        var date = String(m.release_date || m.first_air_date || ''), orig = m.original_title || m.original_name;
        f('Жанр', names(m.genres, 6));
        f('Страна', (isArr(m.production_countries) ? m.production_countries : []).map(country).filter(Boolean).slice(0, 4).join(', '));
        f('Премьера', /^\d{4}-\d\d-\d\d/.test(date) ? dateRu(date) + ' ' + date.slice(0, 4) : date.slice(0, 4));
        f(tv ? 'Сезоны' : 'Длительность', runtime(m) + (tv && +m.number_of_episodes ? ', ' + m.number_of_episodes + ' сер.' : ''));
        if (orig && orig !== (m.title || m.name)) f('Оригинальное название', orig);
        if (tv) { f('Канал', names(m.networks, 3)); f('Создатели', names(m.created_by, 4)); }
        f('Студия', names(m.production_companies, 4));
        if (+m.budget > 0) f('Бюджет', money(m.budget));
        if (+m.revenue > 0) f('Сборы', money(m.revenue));
        var crew = (d.persons && isArr(d.persons.crew)) ? d.persons.crew : [];
        if (!m.adult) [['Режиссёр', /^Director$/], ['Сценарий', /^(Screenplay|Writer|Novel|Story)$/], ['Продюсер', /^Producer$/],
            ['Оператор', /^Director of Photography$/], ['Композитор', /^(Original Music Composer|Music)$/]].forEach(function (j) {
            var seen = {}, who = crew.filter(function (p) { if (!p || !p.name || seen[p.name] || !j[1].test(p.job || '')) return false; seen[p.name] = 1; return true; });
            f(j[0], who.slice(0, 3).map(function (p) { return p.name; }).join(', '));
        });
        if (facts.length) {
            var fb = blk(sec(), 'bs-sfm__facts');
            div('bs-sfm__h', fb, 'Сведения');
            facts.forEach(function (x) { var r = div('bs-sfm__f', fb); div('bs-sfm__k', r, x[0]); div('bs-sfm__v', r, x[1]); });
        }
        if (m.adult) return box;                                           // взрослое: как ядро — без людей, отзывов, коллекции
        var tile = function (grid, cls, pic, name, sub, act) {
            var t = div('bs-sfm__t selector ' + cls, grid), ph = div('bs-sfm__ph', t);
            if (pic) ph.style.backgroundImage = 'url("' + pic.replace(/"/g, '%22') + '")';
            div('bs-sfm__n', t, name);
            if (sub) div('bs-sfm__s', t, sub);
            $(t).on('hover:enter', function () { done(); try { act(); } catch (x) { log('подробнее', x && x.message); } });
            return t;
        };
        var cast = (d.persons && isArr(d.persons.cast)) ? d.persons.cast.filter(function (p) { return p && p.id && p.name; }).slice(0, MORE_CAST) : [];
        if (cast.length) {
            var cg = div('bs-sfm__grid', sec('В ролях'));
            cast.forEach(function (p) {
                tile(cg, 'bs-sfm__p', p.profile_path ? img(p.profile_path, 'w185') : '', p.name, p.character || '', function () {
                    var t = p.name;
                    try { t = Lampa.Lang.translate('title_person'); } catch (x) {}
                    Lampa.Activity.push({ url: p.url, title: t, component: 'actor', id: p.id, source: p.source || m.source || 'tmdb' });   // как ряд «Актеры» ядра
                });
            });
        }
        var col = d.collection && isArr(d.collection.results) ? d.collection.results.filter(function (c) { return c && c.id && c.id !== m.id; }).slice(0, 12) : [];
        if (col.length) {
            var kg = div('bs-sfm__grid', sec('Коллекция'));
            col.forEach(function (c) {
                if (!c.source) c.source = m.source || 'tmdb';
                tile(kg, 'bs-sfm__c', c.poster_path ? img(c.poster_path, 'w200') : '', c.title || c.name || '', String(c.release_date || c.first_air_date || '').slice(0, 4), function () { openFull(c); });
            });
        }
        var rev = d.discuss && isArr(d.discuss.result) ? d.discuss.result.slice(0, MORE_REV) : [], rs = null;
        rev.forEach(function (r) {
            var t = $.trim($('<div>').html(String((r && (r.text || r.comment)) || '')).text());   // как у ядра: текст бывает с разметкой
            if (!t) return;
            if (!rs) rs = sec('Отзывы');
            var b = blk(rs, 'bs-sfm__rev', t.length > 700 ? t.slice(0, 700) + '…' : t);
            if (+r.like_count) span(b, '♥ ' + r.like_count, 'bs-sfm__like');
        });
        return box;
    }
    /** Окно закрыто: фоны плиток (фото) сброшены — картинки отпускаются; DOM удаляет Lampa.Modal.close. */
    function moreFree(box) {
        try { $(box).find('.bs-sfm__ph').each(function () { this.style.backgroundImage = ''; }); } catch (x) {}
    }
    function moreOpen(e, m) {
        if (!Lampa.Modal || !fn(Lampa.Modal, 'open')) return;
        var box = null, closed = false;
        var close = function (back) {
            if (closed) return;
            closed = true;
            moreFree(box);
            try { Lampa.Modal.close(); } catch (x) {}
            if (back) Lampa.Controller.toggle('full_start');               // фокус — на ⓘ (restoreFull: кнопка «открывает»)
        };
        box = moreBuild(e.data || {}, m, function () { close(false); });
        Lampa.Modal.open({ title: m.title || m.name || '', html: $(box), size: 'large', scroll_to_center: true, onBack: function () { close(true); } });
        try { var r = Lampa.Modal.render(); if (r) r.addClass('bs-sfm'); } catch (x) {}
    }

    /* ---------- «Эпизоды»: сезоны слева, серии справа ---------- */

    /* ОК на серии — та самая серия. Источник выбирает Sunic Apps («Смотреть», rule 22). Источники на Lampac (Skaz, Z01)
     * открывают сезон из своей памяти сезона (seasonMemory, как bsfix.js при смене источника) и сами включают серию из
     * lampac_continue_episode в объекте экрана (как bscontinue.js). Ставим оба, когда экран источника этого сериала
     * создаётся (событие ядра 'activity' init) — до первого запроса списка. Источник без памяти сезона — экран как
     * обычно, серию выбирает человек. Ушли с карточки и её источников или прошло 90 с — больше не навязываем. */
    var EP_MS = 90000;
    function episodeWant(c, s, e) { S.ep = { id: c.id, s: s, e: e, until: Date.now() + EP_MS }; }
    function idOf(o) { return o && ((o.movie && o.movie.id) || (o.card && o.card.id) || (o.component === 'full' && o.id)); }
    /** Человек всё ещё на карточке этого сериала или его источниках (поиск источника бывает дольше 90 с) — срок продлеваем. */
    function episodeAlive(w) {
        var a = null;
        try { a = Lampa.Activity.active(); } catch (x) {}
        if (idOf(a) == w.id) w.until = Date.now() + EP_MS;
        return Date.now() <= w.until;
    }
    function episodeSeed(o) {
        try {
            var w = S.ep, c = o && o.activity && o.activity.component;
            if (!w || !o || !o.movie || o.movie.id != w.id) return;
            if (!episodeAlive(w)) { S.ep = null; return; }
            if (!c || !fn(c, 'seasonMemory')) return;
            c.seasonMemory(w.s);
            o.lampac_continue_episode = w.e;
            log('серия', 'S' + w.s + ' E' + w.e);
            if (w.told) return;
            w.told = true;                                     // как bscontinue.js; его «Продолжаю: …» здесь не о той серии
            var t = 'Включаю: сезон ' + w.s + ', серия ' + w.e;
            if (window.BSSkaz && fn(BSSkaz, 'toast')) BSSkaz.toast(t, 3000); else Lampa.Noty.show(t);
        } catch (x) { log('серия', x && x.message); }
    }
    function episodeLeft(o) {
        var w = S.ep;
        if (!w) return;
        if (idOf(o) != w.id || Date.now() > w.until) S.ep = null;
        else w.until = Date.now() + EP_MS;                  // всё на карточке или источниках этого сериала
    }

    function EpisodesScreen(object) {
        var self = this, card = object.card || {}, html = div('bs-se'), left = div('bs-se__left', html), right = div('bs-se__right', html);
        var list = div('bs-se__list', right), seasons = [], cur = -1, timer = 0, dead = false, last = null, lastSeason = null, here = null, shift = 0;
        this.create = function () {
            try { build(); } catch (e) { log('эпизоды:', e && e.message); }        // экран всё равно открывается: Назад работает
            return this.render();
        };
        function build() {
            var hd = div('bs-se__title', left, card.name || card.title || '');
            hd.setAttribute('data-id', card.id || '');
            self.sub = div('bs-se__sub', left);
            self.seasonsBox = div('bs-se__seasons', left);
            div('bs-se__hint', left, 'ОК на серии — смотреть: Sunic Apps откроет источник');
            if (isArr(card.seasons) && card.seasons.length) draw(card.seasons);
            else load();
        }
        function load() {
            var L = Lampa;
            try {
                var net = new L.Reguest();
                net.silent(L.TMDB.api('tv/' + card.id + '?api_key=' + L.TMDB.key() + '&language=ru'), function (j) { draw((j && j.seasons) || []); }, function () { draw([]); });
            } catch (e) { draw([]); }
        }
        function draw(list0) {
            if (dead) return;
            seasons = list0.filter(function (s) { return s && s.season_number > 0 && (s.episode_count > 0 || s.air_date); });
            if (!seasons.length) seasons = list0.filter(function (s) { return s && s.season_number >= 0; });
            var n = seasons.length;
            self.sub.textContent = [n ? n + ' ' + (n === 1 ? 'сезон' : n < 5 ? 'сезона' : 'сезонов') : '', String(card.first_air_date || '').slice(0, 4)].filter(Boolean).join(' · ');
            self.seasonsBox.innerHTML = '';
            var want = 0, rec = null;
            try { rec = fn(window.BSContinue, 'last') ? BSContinue.last(card) : null; } catch (e) {}
            seasons.forEach(function (s, i) {
                var b = div('bs-se__season selector', self.seasonsBox, s.name || ('Сезон ' + s.season_number));
                b.setAttribute('data-n', s.season_number);
                if (rec && rec.s === s.season_number) want = i;
                $(b).on('hover:focus', function () { lastSeason = here = b; clearTimeout(timer); timer = setTimeout(function () { pick(i); }, IMG_DELAY); })
                    .on('hover:enter', function () { pick(i); });
            });
            if (seasons.length) pick(want);
            else list.innerHTML = '<div class="bs-se__empty">Серий пока нет</div>';
            refresh();
        }
        function pick(i) {
            if (dead || i === cur || !seasons[i]) return;
            cur = i;
            $(self.seasonsBox).find('.bs-se__season').removeClass('bs-se__season--on').eq(i).addClass('bs-se__season--on');
            var n = seasons[i].season_number;
            list.innerHTML = '<div class="bs-se__empty">Загрузка…</div>';
            shift = 0; list.style.webkitTransform = list.style.transform = '';
            var done = function (json) {
                if (dead || cur !== i) return;
                episodes((json && json.episodes) || [], n);
                refresh();                                          // новые серии — в набор пульта (иначе вправо до них не дойти)
            };
            try {
                if (Lampa.Api && fn(Lampa.Api, 'seasons')) Lampa.Api.seasons(card, [n], function (r) { done(r && r[String(n)]); });
                else throw new Error('нет Api.seasons');
            } catch (e) {
                var net = new Lampa.Reguest();
                net.silent(Lampa.TMDB.api('tv/' + card.id + '/season/' + n + '?api_key=' + Lampa.TMDB.key() + '&language=ru'), done, function () { done(null); });
            }
        }
        function episodes(eps, sn) {
            list.innerHTML = '';
            if (!eps.length) { list.innerHTML = '<div class="bs-se__empty">Серий пока нет</div>'; return; }
            var t = today();
            eps.forEach(function (ep) {
                var row = div('bs-se__ep selector', list), num = div('bs-se__num', row, String(ep.episode_number));
                var th = div('bs-se__thumb', row), body = div('bs-se__body', row), top = div('bs-se__top', body);
                if (ep.still_path) th.style.backgroundImage = 'url("' + img(ep.still_path, 'w300') + '")';
                else { $(th).addClass('bs-se__thumb--none'); th.innerHTML = ICONS.film; }
                div('bs-se__name', top, ep.name || ('Серия ' + ep.episode_number));
                if (ep.runtime) div('bs-se__dur', top, ep.runtime + ' мин');
                div('bs-se__text', body, ep.overview || '');
                var p = 0;
                try { if (Lampa.Timeline && fn(Lampa.Timeline, 'watchedEpisode')) p = +Lampa.Timeline.watchedEpisode(card, sn, ep.episode_number) || 0; } catch (x) {}
                var note = '', ago = daysFrom(ep.air_date);
                if (ep.air_date && String(ep.air_date) > t) { note = 'Выйдет ' + dateRu(ep.air_date); $(row).addClass('bs-se__ep--soon'); }
                else if (p >= 90) note = 'Просмотрено';
                else if (p > 0) note = 'Продолжить · ' + Math.round(p) + '%';
                else if (ago !== null && ago <= 14) note = 'Новая серия';
                if (note) div('bs-se__note', body, note);
                if (p > 0) { var bar = div('bs-sp', th), f = div('', bar); f.style.width = Math.min(100, Math.round(p)) + '%'; }
                $(row).on('hover:focus', function () { last = here = row; follow(row); }).on('hover:enter', function () {
                    if ($(row).hasClass('bs-se__ep--soon')) { try { Lampa.Noty.show(note); } catch (x) {} return; }
                    play(sn, +ep.episode_number || 1);
                });
            });
        }
        /** Серия в фокусе всегда видна: список сдвигается (только transform). */
        function follow(row) {
            var top = offTop(row), hgt = row.offsetHeight || 0, pad = offTop(list), view = right.offsetHeight || 600;
            if (top + hgt - shift > view - 20) shift = top + hgt - view + 20;
            if (top - shift < pad) shift = Math.max(0, top - pad);
            list.style.webkitTransform = list.style.transform = 'translateY(' + (-shift) + 'px)';
        }
        /** Верх элемента от верха правой колонки без сдвига (у сдвинутого списка offsetTop — от самого списка). */
        function offTop(el) {
            var t = 0;
            while (el && el !== right) { t += el.offsetTop || 0; el = el.offsetParent; }
            return t;
        }
        /** Куда фокус при возврате на экран: где был (сезон или серия), иначе текущий сезон. */
        function target() {
            var on = function (el) { return el && document.body.contains(el) ? el : null; };
            return on(here) || on(lastSeason) || $(self.seasonsBox).find('.bs-se__season--on')[0] || false;
        }
        /** ОК на серии: «Смотреть» на карточке сериала (Sunic Apps выбирает источник, rule 22), источник откроет эту серию
         *  (episodeSeed). Карточка под экраном жива — назад и сразу «Смотреть»; в архиве — назад, «Смотреть», когда ядро её
         *  соберёт (событие 'full' complite); под экраном не она (стартовая страница из истории) — открыть карточку. */
        function play(sn, en) {
            var B = S2(), id = card.id, all = [], prev = null, watchFor = fn(B, '_watchFor');
            if (!id) return;
            episodeWant(card, sn, en);
            try { all = fn(Lampa.Activity, 'all') ? Lampa.Activity.all() || [] : []; } catch (x) {}
            prev = all.length > 1 ? all[all.length - 2] : null;
            if (!prev || prev.component !== 'full' || ((prev.card && prev.card.id) || prev.id) != id) {
                if (watchFor) B._watchFor(id);
                return openFull(card);
            }
            var alive = !!(prev.activity && fn(prev.activity, 'render'));
            if (!alive && watchFor) B._watchFor(id);
            Lampa.Activity.backward();
            if (alive && watchFor) B._watchFor(id, prev);
        }
        function refresh() {
            try {
                var C = Lampa.Controller;
                if (C.enabled().name !== 'content' || Lampa.Activity.active().activity.component !== self) return;
                C.collectionSet(html);
                C.collectionFocus(target(), html);
            } catch (e) {}
        }
        this.start = function () {
            if (dead) return;
            var C = Lampa.Controller;
            C.add('content', {
                link: self,
                toggle: function () {
                    C.collectionSet(html);
                    C.collectionFocus(target(), html);
                },
                up: function () { if (Navigator.canmove('up')) Navigator.move('up'); },
                down: function () { if (Navigator.canmove('down')) Navigator.move('down'); },
                left: function () {
                    if ($(last).hasClass('focus') && lastSeason) return C.collectionFocus(lastSeason, html);
                    if (Navigator.canmove('left')) Navigator.move('left'); else C.toggle('menu');
                },
                right: function () {
                    var on = $(html).find('.bs-se__season.focus').length;
                    if (on) { var f = last && $.contains(list, last) ? last : $(list).find('.bs-se__ep')[0]; if (f) return C.collectionFocus(f, html); }
                    if (Navigator.canmove('right')) Navigator.move('right');
                },
                back: function () { Lampa.Activity.backward(); }
            });
            C.toggle('content');
        };
        this.pause = function () {};
        this.stop = function () {};
        this.render = function (js) { return js ? html : $(html); };
        this.destroy = function () { dead = true; clearTimeout(timer); if (html.parentNode) html.parentNode.removeChild(html); };
    }

    /* ---------- «Поиск»: клавиатура слева, результаты справа ---------- */

    var Q_MAX = 100, VOICE = 'Сказать голосом';
    var KEYS = {
        ru: 'абвгдеёжзийклмнопрстуфхцчшщъыьэюя-'.split(''),
        en: 'abcdefghijklmnopqrstuvwxyz-'.split(''),
        num: '1234567890:-'.split('')
    };
    function voiceOk() {
        try { if (window.BSDevice && fn(BSDevice, 'voice')) return !!BSDevice.voice(); } catch (e) {}
        return false;
    }
    /** Фильмы и сериалы по запросу: Lampa.Api.search ядра — всегда TMDB (не текущий источник), карточки — source 'tmdb'. */
    function searchApi(q, cb) {
        var A = Lampa.Api, fin = function (r) {
            var out = [];
            ['movie', 'tv'].forEach(function (k) { if (r && r[k] && isArr(r[k].results)) r[k].results.forEach(function (c) { if (c && c.id && (c.title || c.name)) { if (!c.source) c.source = 'tmdb'; out.push(c); } }); });
            out.sort(function (a, b) { return (+b.popularity || 0) - (+a.popularity || 0); });
            cb(out.slice(0, 16));
        };
        try {
            if (A && fn(A, 'search')) return A.search({ query: q }, fin);
        } catch (e) {}
        cb([]);
    }

    function SearchScreen(object) {
        var self = this, html = div('bs-ss'), kb = div('bs-ss__kb', html), res = div('bs-ss__res', html);
        var q = '', layout = 'ru', letters = 'ru', fullAt = 0, timer = 0, dead = false, seq = 0, recog = null, vTimer = 0, last = null, lastKey = null, lastRes = null, grid, row, qEl, qIn, rTitle, rGrid, chips, vLabel;
        this.create = function () {
            try { build(); } catch (e) { log('поиск:', e && e.message); }
            return this.render();
        };
        function build() {
            div('bs-ss__label', kb, 'Поиск фильмов, сериалов, актёров');
            qEl = div('bs-ss__q', kb);
            qIn = div('bs-ss__qt', qEl);                // текст — в своей коробке: отступы поля не уезжают при прокрутке
            grid = div('bs-ss__keys', kb);
            row = div('bs-ss__row', kb);
            key(row, 'Пробел', 'bs-ss__key--wide', function () { type(' '); });
            key(row, 'Стереть', 'bs-ss__key--wide', function () { q = q.slice(0, -1); changed(); });
            self.abc = key(row, 'ABC', 'bs-ss__key--wide', function () { letters = letters === 'ru' ? 'en' : 'ru'; layout = letters; keys(); });
            self.num = key(row, '123', 'bs-ss__key--wide', function () { layout = layout === 'num' ? letters : 'num'; keys(); });
            if (voiceOk()) {
                var v = key(kb, '', 'bs-ss__voice', voice);
                v.innerHTML = ICONS.mic;
                vLabel = span(v, VOICE);
            }
            rTitle = div('bs-ss__title', res, 'Популярное сегодня');
            rGrid = div('bs-ss__grid', res);
            chips = div('bs-ss__chips', res);
            keys();
            changed(true);
        }
        function key(box, text, cls, act) {
            var b = div('bs-ss__key selector ' + (cls || ''), box, text);
            $(b).on('hover:enter', function () { act(b); }).on('hover:focus', function () { last = lastKey = b; });
            return b;
        }
        function keys() {
            grid.innerHTML = '';
            KEYS[layout].forEach(function (c) { key(grid, c, '', function () { type(c); }); });
            // на клавише — куда она переключит: «ABC» / «АБВ»; в цифрах «123» — путь обратно к буквам
            self.abc.textContent = letters === 'en' ? 'АБВ' : 'ABC';
            self.num.textContent = layout === 'num' ? (letters === 'en' ? 'ABC' : 'АБВ') : '123';
            refresh();
        }
        function type(c) {
            if (q.length >= Q_MAX) {                                        // не молча; подсказка — не чаще раза в 3 с
                if (Date.now() - fullAt > 3000) { fullAt = Date.now(); try { Lampa.Noty.show('В запросе не больше ' + Q_MAX + ' букв'); } catch (e) {} }
                return;
            }
            q += c;
            changed();
        }
        function changed(first) {
            qIn.textContent = q || '';
            if (chip()) refresh();                                         // «Во всех источниках» — сразу с новым запросом
            $(qEl).toggleClass('bs-ss__q--empty', !q);
            try { qIn.scrollLeft = qIn.scrollWidth; } catch (e) {}       // длинный запрос — виден конец
            clearTimeout(timer);
            if (first || q.replace(/\s/g, '').length < 2) return popular();
            timer = setTimeout(find, 500);
        }
        function popular() {
            var my = ++seq;
            rTitle.textContent = 'Популярное сегодня';
            hot(function (r) { if (my === seq && !dead) tiles(r.slice(0, 12)); });
        }
        function find() {
            var my = ++seq, text = q;
            rTitle.textContent = 'Ищем «' + text + '»…';
            searchApi(text, function (r) {
                if (my !== seq || dead) return;
                rTitle.textContent = r.length ? 'Лучшие результаты' : 'Ничего не нашли по «' + text + '»';
                tiles(r);
            });
        }
        function tiles(list) {
            // фокус был в результатах (на плитке или «Во всех источниках») — после новых результатов он там же, а не на клавише
            var was = sel(rGrid).indexOf(last), wasChip = sel(chips).indexOf(last) >= 0;
            rGrid.innerHTML = '';
            list.forEach(function (c) {
                var t = div('bs-ss__tile selector', rGrid), pic = c.backdrop_path ? img(c.backdrop_path, 'w300') : c.poster_path ? img(c.poster_path, 'w300') : '';
                if (pic) t.style.backgroundImage = 'url("' + pic + '")';
                div('bs-ss__name', t, c.title || c.name || '');
                $(t).on('hover:enter', function () { openFull(c); }).on('hover:focus', function () { last = lastRes = t; });
            });
            chips.innerHTML = '';
            chip();
            if (was >= 0 || wasChip) {
                var tl = sel(rGrid), ch = sel(chips);
                last = (wasChip && ch[0]) || tl[Math.min(Math.max(was, 0), tl.length - 1)] || ch[0] || alive(lastKey) || null;
                if (last && last !== lastKey) lastRes = last;
            }
            refresh();
        }
        /** «Во всех источниках Lampa: «запрос»» — с тем запросом, что в поле (и пока ищем, а не с прошлого). Появилась или
         *  пропала — true (набор пульта обновить). */
        function chip() {
            var all = chips.firstChild, can = !!(Lampa.Search && fn(Lampa.Search, 'open'));
            if (!q || !can) { if (all) chips.innerHTML = ''; return !!all; }
            if (all) { all.textContent = 'Во всех источниках Lampa: «' + q + '»'; return false; }
            all = div('bs-ss__chip selector', chips, 'Во всех источниках Lampa: «' + q + '»');
            $(all).on('hover:enter', function () { Lampa.Search.open({ input: q }); }).on('hover:focus', function () { last = lastRes = all; });
            return true;
        }
        /** Голос: на кнопке «Говорите…», пока слушаем; не расслышали или нет микрофона — кнопка как была и короткая подсказка. */
        function voice() {
            var R = window.SpeechRecognition || window.webkitSpeechRecognition;
            if (!R) return;
            var got = false, err = '', done = false;
            var fin = function () {
                if (done) return;
                done = true;
                if (vLabel) vLabel.textContent = VOICE;
                if (got || dead) return;
                try { Lampa.Noty.show(/not-allowed|service-not-allowed|audio-capture/.test(err) ? 'Нет доступа к микрофону' : 'Не расслышали — попробуйте ещё раз'); } catch (x) {}
            };
            try {
                var r = new R();
                recog = r;
                r.lang = 'ru-RU';
                r.onresult = function (e) { try { var s = String(e.results[0][0].transcript || ''); if (s) { got = true; q = s.slice(0, Q_MAX); changed(); } } catch (x) {} };
                r.onerror = function (e) { err = String((e && e.error) || 'error'); };
                r.onend = function () { if (recog === r) recog = null; fin(); };
                r.start();
                if (vLabel) vLabel.textContent = 'Говорите…';
                // запасной таймер: некоторые движки так и не присылают onend — кнопка не должна застрять на «Говорите…»
                clearTimeout(vTimer);
                vTimer = setTimeout(function () { if (done || dead) return; try { r.stop(); } catch (x) {} vTimer = setTimeout(fin, 1500); }, 12000);
            } catch (e) { log('голос', e && e.message); err = 'error'; fin(); }
        }
        function refresh() {
            try {
                var C = Lampa.Controller;
                if (C.enabled().name !== 'content' || Lampa.Activity.active().activity.component !== self) return;
                C.collectionSet(html);
                C.collectionFocus(alive(last) || alive(lastKey) || $(grid).find('.bs-ss__key')[0] || false, html);
            } catch (e) {}
        }
        function alive(el) { return el && document.body.contains(el) ? el : null; }
        function sel(box) {
            var out = [], i, c;
            for (i = 0; box && i < box.children.length; i++) { c = box.children[i]; if (/(^|\s)selector(\s|$)/.test(c.className || '')) out.push(c); }
            return out;
        }
        function toRes() { return alive(lastRes) || sel(rGrid)[0] || sel(chips)[0] || null; }
        function toKb() { return alive(lastKey) || sel(grid)[0] || null; }
        /** Пульт: клавиши — по рядам и столбцам (6 в ряд), с края — в результаты (4 в ряд) и обратно, вниз из результатов —
         *  «Во всех источниках». Navigator по координатам оставлял мёртвые места (с «ы» вниз, с голоса, без результатов). */
        function move(dir) {
            var el = alive(last), keys = sel(grid), wide = sel(row), tl = sel(rGrid), ch = sel(chips), v = $(kb).find('.bs-ss__voice')[0] || null;
            var i = keys.indexOf(el), j = wide.indexOf(el), t = tl.indexOf(el), n = keys.length, m = tl.length, to = null, menu = false, col;
            if (i >= 0) {
                col = i % 6;
                if (dir === 'left') { if (col) to = keys[i - 1]; else menu = true; }
                else if (dir === 'right') to = col < 5 && i + 1 < n ? keys[i + 1] : toRes();
                else if (dir === 'up') to = i >= 6 ? keys[i - 6] : null;
                else to = i + 6 < n ? keys[i + 6] : Math.floor(i / 6) < Math.floor((n - 1) / 6) ? keys[n - 1] : wide[Math.min(wide.length - 1, Math.floor(col * wide.length / 6))];
            } else if (j >= 0) {
                if (dir === 'left') { if (j) to = wide[j - 1]; else menu = true; }
                else if (dir === 'right') to = j + 1 < wide.length ? wide[j + 1] : toRes();
                else if (dir === 'up') to = keys[Math.min(n - 1, Math.floor((n - 1) / 6) * 6 + Math.round(j * 6 / wide.length))];
                else to = v;
            } else if (el && el === v) {
                if (dir === 'left') menu = true;
                else if (dir === 'right') to = toRes();
                else if (dir === 'up') to = wide[0] || null;
            } else if (t >= 0) {
                if (dir === 'left') to = t % 4 ? tl[t - 1] : toKb();
                else if (dir === 'right') to = t % 4 < 3 && t + 1 < m ? tl[t + 1] : null;
                else if (dir === 'up') to = t >= 4 ? tl[t - 4] : null;
                else to = t + 4 < m ? tl[t + 4] : Math.floor(t / 4) < Math.floor((m - 1) / 4) ? tl[m - 1] : ch[0] || null;
            } else if (el && ch.indexOf(el) >= 0) {
                if (dir === 'left') to = toKb();
                else if (dir === 'up') to = m ? tl[Math.floor((m - 1) / 4) * 4] : null;
            } else {
                if (Navigator.canmove(dir)) Navigator.move(dir); else if (dir === 'left') Lampa.Controller.toggle('menu');
                return;
            }
            if (to) Lampa.Controller.collectionFocus(to, html);
            else if (menu) Lampa.Controller.toggle('menu');
        }
        this.start = function () {
            if (dead) return;
            var C = Lampa.Controller;
            C.add('content', {
                link: self,
                toggle: function () {
                    C.collectionSet(html);
                    C.collectionFocus(alive(last) || $(grid).find('.bs-ss__key')[0] || false, html);
                },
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
            clearTimeout(timer);
            clearTimeout(vTimer);
            if (recog) { try { recog.abort(); } catch (e) {} recog = null; }     // ушли из поиска — микрофон не слушает дальше
            if (html.parentNode) html.parentNode.removeChild(html);
        };
        this._type = function (s) { for (var i = 0; i < s.length; i++) type(s.charAt(i)); };
        this._query = function () { return q; };
    }

    /* ---------- настройки ---------- */

    /** «Стрим» в списке стилей (bsstyle.js): ТВ с «Получать новые версии первым» (bs_beta) или он уже выбран. */
    function offered() {
        var v = lsGet('bs_home_style');
        if (v && v.charAt(0) === '"') v = v.slice(1, -1);
        return lsGet('bs_beta') === 'true' || v === 'stream';
    }
    function addSettings() {
        if (!window.Lampa || !Lampa.SettingsApi || !offered()) return;    // цвет акцента — только там, где есть сам «Стрим»
        Lampa.SettingsApi.addParam({
            component: 'bs_update',
            param: { name: KEY_ACCENT, type: 'select', values: ACCENTS, 'default': 'red' },
            field: { name: 'Цвет акцента «Стрима»', description: 'Для стиля главной «Стрим (как Netflix)»' },
            onChange: function (v) { lsSet(KEY_ACCENT, ACCENTS.hasOwnProperty(v) ? v : 'red'); if (S.on) addCss(); }
        });
    }
    function start() {
        try { addSettings(); } catch (e) { log('настройки', e && e.message); }
    }

    /* ---------- оформление: только transform и opacity, без blur и backdrop-filter (слабые ТВ) ---------- */
    function css(A) {
        var tr = function (p, v) { return '-webkit-' + p + ':' + v + ';' + p + ':' + v; };
        var flex = 'display:-webkit-box;display:-webkit-flex;display:flex', row = flex + ';-webkit-box-align:center;-webkit-align-items:center;align-items:center';
        var grad = function (dir, wdir, stops) { return 'background:-webkit-linear-gradient(' + wdir + ',' + stops + ');background:linear-gradient(' + dir + ',' + stops + ')'; };
        var clamp = function (n) { return 'overflow:hidden;display:-webkit-box;-webkit-line-clamp:' + n + ';-webkit-box-orient:vertical'; };
        var out = [
            /* полоса слева — меню Lampa */
            'body.bs-stream-rail .wrap__left--hidden{visibility:visible}',
            'body.bs-stream .wrap__left{z-index:20}',
            'body.bs-stream-rail:not(.bs-stream-all) .menu .menu__item:not(.bs-sn),body.bs-stream-rail:not(.bs-stream-all) .menu__split{display:none}',
            'body.bs-stream .menu .menu__list{' + flex + ';-webkit-box-orient:vertical;-webkit-flex-direction:column;flex-direction:column}',
            'body.bs-stream .menu .menu__item{-webkit-box-ordinal-group:51;-webkit-order:50;order:50;background:transparent;color:#8C8C8C}',
            'body.bs-stream-rail:not(.bs-stream-all) .menu{padding-top:6em}',
            'body.bs-stream .menu .menu__item.focus,body.bs-stream .menu .menu__item.hover{background:transparent;color:#fff;' + tr('transform', 'none') + '}',
            'body.bs-stream .menu .menu__item.focus .menu__text{font-weight:700}',
            'body.bs-stream .menu .menu__item.focus .menu__ico [stroke],body.bs-stream .menu .menu__item.hover .menu__ico [stroke]{stroke:#fff}',
            'body.bs-stream .menu .menu__item.focus .menu__ico path[fill]:not([fill="none"]),body.bs-stream .menu .menu__item.hover .menu__ico path[fill]:not([fill="none"]){fill:#fff}',
            'body.bs-stream .menu .menu__item.focus .menu__ico img{-webkit-filter:none;filter:none}',
            'body.bs-stream .menu .bs-sn--on{color:#fff}',
            'body.bs-stream .menu .bs-sn--on:after{content:"";position:absolute;left:.25em;top:30%;bottom:30%;width:.22em;border-radius:.11em;background:' + A + '}',
            'body.bs-stream .menu .menu__item[data-action^="bs_stream_"] .menu__ico svg{width:1.6em;height:1.6em}',
            'body.bs-stream.menu--open .wrap__left:before{content:"";position:fixed;left:0;top:0;bottom:0;width:60em;z-index:-1;pointer-events:none;' + grad('90deg', 'left', 'rgba(0,0,0,.97) 0%,rgba(0,0,0,.9) 40%,rgba(0,0,0,.6) 70%,rgba(0,0,0,0) 100%') + '}',
            'body.bs-stream.menu--open .wrap__content{' + tr('transform', 'none') + '!important}',
            'body.bs-stream.menu--open .wrap__left .menu__text{color:inherit;white-space:nowrap}',
            // «Продолжить просмотр» жирным — целиком (QA 2.4.17); :not(.light--version) — иначе правило Lampa (15em) той же силы
            'body.bs-stream.menu--always.menu--open:not(.light--version) .wrap__left>.scroll{width:24em}'
        ];
        for (var i = 0; i < RAIL.length; i++) out.push('body.bs-stream .menu .bs-sn-' + i + '{-webkit-box-ordinal-group:' + (i + 1) + ';-webkit-order:' + i + ';order:' + i + '}');
        out = out.concat([
            /* главная без шапки Lampa (на ТВ, с полосой: в ней всё, что было в шапке), фон — свой */
            'body.bs-stream-rail.bs-stream-nohead .head{display:none}',
            'body.bs-stream-rail.bs-stream-nohead .wrap__content,body.bs-stream-rail.bs-stream-nohead .wrap__left{padding-top:0}',
            'body.bs-stream-home .background{opacity:0}',
            // экраны без шапки (главная, карточка, поиск, эпизоды, «Мой список») — свой фон, цветной фон Lampa не просвечивает в полосе
            'body.bs-stream-nohead .background{opacity:0}',
            'body.bs-stream{background:#000}',
            '.bs-sh{position:relative;z-index:0;color:#fff}',
            '.bs-sh__ground{position:absolute;top:0;left:-6em;right:0;bottom:0;z-index:-1;overflow:hidden;background:#000}',
            '.bs-sh__img{position:absolute;top:0;right:0;width:76%;height:78%;background-size:cover;background-position:50% 20%;background-repeat:no-repeat;opacity:0;' + tr('transition', 'opacity .45s') + '}',
            '.bs-sh__img.bs-on{opacity:1}',
            '.bs-sh__shade{position:absolute;top:0;right:0;width:76%;height:78%;' + grad('90deg', 'left', '#000 0%,rgba(0,0,0,.55) 22%,rgba(0,0,0,0) 55%') + '}',
            '.bs-sh__shade:after{content:"";position:absolute;left:0;right:0;bottom:0;height:55%;' + grad('0deg', 'bottom', '#000 0%,rgba(0,0,0,.6) 45%,rgba(0,0,0,0) 100%') + '}',
            '.bs-sh--np .bs-sh__img,.bs-sh--np .bs-sh__shade{height:62%}',
            '.bs-sh__panel{position:relative;z-index:2;height:20em}',
            '.bs-sh__info{position:absolute;left:2.4em;bottom:.4em;width:34em;' + tr('transition', 'transform .35s,opacity .3s') + ';text-shadow:0 .06em .5em rgba(0,0,0,.6)}',
            '.bs-sh__info--empty{opacity:0}',
            '.bs-sh--bill .bs-sh__info{' + tr('transform', 'translateY(10.6em)') + '}',
            '.bs-sh__logo{height:7.2em;' + flex + ';-webkit-box-align:end;-webkit-align-items:flex-end;align-items:flex-end;' + tr('transform-origin', '0 100%') + ';' + tr('transition', 'transform .35s') + '}',
            '.bs-sh--rows .bs-sh__logo{' + tr('transform', 'scale(.66)') + '}',
            '.bs-sh__logoimg{max-height:100%;max-width:24em;display:block}',
            '.bs-sh__name{font-size:3.3em;font-weight:800;line-height:1.02;letter-spacing:-.01em;' + clamp(2) + '}',
            '.bs-sh--rows .bs-sh__logo .bs-sh__name{font-size:3.6em}',
            '.bs-sh__badge{' + row + ';margin-top:.9em;font-weight:700;font-size:1.1em}',
            '.bs-sh__top{display:inline-block;background:' + A + ';color:#fff;font-size:.9em;font-weight:800;line-height:1;padding:.2em .25em;margin-right:.6em;text-align:center;border-radius:.15em}',
            '.bs-sh__meta{margin-top:.7em;color:#E5E5E5;font-size:1em}',
            '.bs-sh__meta span{margin-right:.9em}',
            '.bs-sh__match{color:#46D369;font-weight:700}',
            '.bs-sh__soon{color:' + A + ';font-weight:700}',
            '.bs-sh__label{margin-top:.5em;color:' + A + ';font-weight:700}',
            '.bs-sh__descr{margin-top:.6em;color:#D2D2D2;line-height:1.45;font-size:1.05em;' + clamp(2) + '}',
            '.bs-sh--bill .bs-sh__descr{-webkit-line-clamp:3}',
            '.bs-sh__btns{display:none;margin-top:1.3em}',
            '.bs-sh--bill .bs-sh__btns{' + flex + '}',
            '.bs-sh__btn{' + row + ';height:2.7em;padding:0 1.5em 0 1.2em;margin-right:.8em;border-radius:.3em;background:rgba(109,109,110,.7);color:#fff;font-weight:700;font-size:1.05em;text-shadow:none;' + tr('transition', 'transform .15s') + '}',
            '.bs-sh__btn svg{width:1.3em;height:1.3em;margin-right:.6em}',
            '.bs-sh__btn--main{background:#fff;color:#000}',
            '.bs-sh__btn.focus{background:#fff;color:#000;box-shadow:0 0 0 .16em #000,0 0 0 .34em #fff;' + tr('transform', 'scale(1.05)') + '}',
            /* ряды: ряд в фокусе сразу под панелью; афиша — прокрутка ниже (transform) */
            '.bs-sh>.scroll{position:relative;z-index:1;' + tr('transition', 'transform .35s') + '}',
            '.bs-sh--bill>.scroll{' + tr('transform', 'translateY(11.6em)') + '}',
            '.bs-sh>.scroll>.scroll__content{padding-top:.8em}',
            '.bs-sh>.scroll.scroll--mask{-webkit-mask-image:-webkit-linear-gradient(top,#fff 0%,#fff 90%,rgba(255,255,255,0) 100%);mask-image:linear-gradient(to bottom,#fff 0%,#fff 90%,rgba(255,255,255,0) 100%)}',
            '.bs-sh .items-line{padding-bottom:1.4em}',
            '.bs-sh .items-line__head{margin-bottom:.7em;padding-left:2.4em}',
            '.bs-sh .items-line__title{font-size:1.3em;font-weight:700;color:#E5E5E5}',
            '.bs-sh .items-line__body>.scroll>.scroll__content{padding-left:2.4em;padding-right:3em}',
            // последний ряд тоже встаёт под панель (иначе он внизу, и карточка в фокусе уходит за край экрана)
            '.bs-sh>.scroll>.scroll__content>.scroll__body{padding-bottom:16em}',
            '.bs-sh .card__title,.bs-sh .card__age,.bs-sh .card--wide .card__promo-text{display:none}',
            '.bs-sh .card--wide{width:14.2em}',
            '.bs-sh .card--wide .card__promo{padding:1.6em .8em .7em}',
            // название — до рейтинга (справа внизу), длинное — «…»
            '.bs-sh .card--wide .card__promo-title{font-size:1.05em;font-weight:800;line-height:1.2;padding-right:3.3em;box-sizing:border-box;word-wrap:break-word;overflow-wrap:break-word;' + clamp(2) + '}',
            // ряд прокручен — карточки обрезаются по краю содержимого (где названия рядов), а не уходят под значки полосы
            '.bs-sh .items-line__body>.scroll{-webkit-clip-path:inset(-3em -3em -3em 1.3em);clip-path:inset(-3em -3em -3em 1.3em)}',
            /* постер не загрузился — заглушка с названием вместо адреса картинки Lampa */
            '.bs-sh .card__img-broken{display:none}',
            '.bs-ph{display:none;position:absolute;left:0;top:0;right:0;bottom:0;border-radius:inherit;overflow:hidden;' + grad('135deg', '315deg', '#303030 0%,#141414 100%') + '}',
            '.bs-img-fail .bs-ph{display:block}',
            '.bs-img-fail .card__img{visibility:hidden}',
            '.bs-ph svg{position:absolute;left:50%;top:38%;width:2.6em;height:2.6em;margin:-1.3em 0 0 -1.3em;color:#5C5C5C}',
            '.bs-ph__t{position:absolute;left:.7em;right:.7em;bottom:2.6em;color:#fff;font-weight:800;font-size:1.05em;line-height:1.2;' + clamp(3) + '}',
            '.bs-sh .card--wide .bs-ph__t{display:none}',
            '.bs-sh .card .card__view{border-radius:.35em}',
            '.bs-sh .card.focus,.bs-sh .card.hover,.bs-sh .card.focus .card__view,.bs-sh .card.hover .card__view{' + tr('transform-origin', '50% 0') + '!important}',
            // тема или плагин, которые увеличивают карточку в фокусе (на ТВ владельца — до 1,2), здесь не нужны: рост задаём сами
            // (иначе карточка наезжает на название следующего ряда)
            'body .bs-sh .card.focus,body .bs-sh .card.hover{' + tr('transform', 'none') + '!important}',
            '.bs-sh .card .card__view{' + tr('transition', 'transform .2s') + '}',
            '.bs-sh .card.focus .card__view{' + tr('transform', 'scale(1.06)') + '}',
            '.bs-sh .card.focus .card__view:after,.bs-sh .card.hover .card__view:after{border-color:#fff}',
            /* топ 10: большая цифра с обводкой и постер */
            '.bs-sh .bs-st-card{width:12.6em;padding-left:4.9em;position:relative;box-sizing:border-box}',
            '.bs-st-num{position:absolute;left:-.04em;bottom:0;z-index:0;font-size:10.5em;font-weight:900;line-height:.8;color:#000;letter-spacing:-.06em;-webkit-text-stroke:.025em #8C8C8C;text-shadow:none}',
            // «10» шире — у десятой карточки место под цифры шире, «0» не под постером (как у Netflix: цифры крупные)
            '.bs-sh .bs-st-card--10{width:15.4em;padding-left:7.7em}',
            '.bs-st-num--10{font-size:7.4em;letter-spacing:-.06em}',
            '.bs-st-card .card__view{position:relative;z-index:1}',
            '.bs-st-card.focus .bs-st-num{-webkit-text-stroke-color:#fff}',
            /* полоса просмотра, дата выхода */
            '.bs-sp{position:absolute;left:.7em;right:.7em;bottom:.6em;height:.28em;border-radius:.14em;background:rgba(255,255,255,.35);z-index:3;overflow:hidden}',
            '.bs-sp>div{height:100%;background:' + A + '}',
            // подписи Lampa и плагинов на карточке — внутри кадра и не на рейтинге / названии: «TV» и «4K» вверху слева
            // (у сериала «4K» правее «TV»); «Через 4 дн.» / «Завтра» (Skaz) — у постера над рейтингом, у кадра 16:9 вверху справа
            '.bs-sh .card__type{left:.4em;top:.45em}',
            '.bs-sh .card__quality{left:.4em;top:.45em;bottom:auto}',
            '.bs-sh .card--tv .card__quality{left:3em}',
            '.bs-sh .card__badge--next-episode{bottom:3.4em;left:.4em;right:auto;top:auto;-webkit-transform:none;transform:none;max-width:-webkit-calc(100% - .8em);max-width:calc(100% - .8em);box-sizing:border-box;white-space:nowrap;overflow:hidden}',
            '.bs-sh .card--wide .card__badge--next-episode{top:.45em;right:.45em;left:auto;bottom:auto}',
            '.bs-ssoon{position:absolute;left:.5em;top:.5em;z-index:3;background:rgba(0,0,0,.78);color:#fff;padding:.25em .6em;border-radius:.25em;font-weight:700;font-size:.9em}',

            /* карточка фильма: первый экран — кадр, сведения, кнопки, внизу «Похожее»; «Подробно» Lampa и ряды — ниже */
            'body.bs-stream .bs-sf .full-start-new__left,body.bs-stream .bs-sf .full-start-new__head,body.bs-stream .bs-sf .full-start-new__tagline,body.bs-stream .bs-sf .full-start-new__rate-line,body.bs-stream .bs-sf .full-start-new__details,body.bs-stream .bs-sf .full-start-new__reactions{display:none}',
            // первый экран — на всю высоту (сначала em для старых движков без vh), «Похожее» прижато к низу
            'body.bs-stream .bs-sf .full-start-new{position:relative;box-sizing:border-box;padding-bottom:14em;min-height:44em;min-height:-webkit-calc(100vh - 2.6em);min-height:calc(100vh - 2.6em)}',
            'body.bs-stream .bs-sf .full-start-new__body{padding-left:2.4em}',
            'body.bs-stream .bs-sf .full-start-new__right{padding-top:2em;text-shadow:0 .06em .5em rgba(0,0,0,.7)}',
            '.bs-sf__info{max-width:40em}',
            'body.bs-stream .bs-sf .full-start-new__title{font-size:4.2em;font-weight:800;line-height:1.02;letter-spacing:-.01em;margin-bottom:.1em;-webkit-line-clamp:2;max-width:10em}',
            'body.bs-stream .bs-sf .full-start-new__title img,.bs-sf__logo img{max-height:1.4em;max-width:6.5em;width:auto;height:auto;display:block}',
            'body.bs-stream .bs-sf .full-start-new__title img.bs-sf__logo-off{display:none!important}',
            // тёмный логотип на тёмном кадре (QA7: «Тринити») — мягкий светлый ореол фоном самой картинки (виден сквозь её
            // прозрачные места; без filter). Логотип ставят и плагины (позже нас) — правило на любую картинку в названии
            'body.bs-stream .bs-sf .full-start-new__title.bs-sf__logo{overflow:visible;display:block;-webkit-line-clamp:none;line-height:1}',
            'body.bs-stream .bs-sf .full-start-new__title img{padding:.1em 0;margin-left:0!important;' +
                'background:-webkit-radial-gradient(center,ellipse closest-side,rgba(255,255,255,.45) 0%,rgba(255,255,255,.2) 60%,rgba(255,255,255,0) 100%);' +
                'background:radial-gradient(closest-side,rgba(255,255,255,.45) 0%,rgba(255,255,255,.2) 60%,rgba(255,255,255,0) 100%)}',
            '.bs-sf__meta{margin-top:.8em;color:#D2D2D2;font-size:1.1em}',
            '.bs-sf__meta span{margin-right:.9em;display:inline-block;vertical-align:middle}',
            '.bs-sf__match{color:#46D369;font-weight:800}',
            '.bs-sf__box{border:.07em solid #8C8C8C;padding:0 .4em;border-radius:.15em;font-size:.85em;font-weight:800;line-height:1.4}',
            '.bs-sf__descr{margin-top:.7em;color:#E5E5E5;font-size:1.18em;line-height:1.5;' + clamp(3) + '}',
            '.bs-sf__more{margin-top:.7em;color:#BCBCBC;line-height:1.6;font-size:1em}',
            '.bs-sf__more>div{' + clamp(1) + '}',
            // описание уже в шапке карточки — в «Подробно» Lampa не повторяем (остальные сведения там остаются)
            'body.bs-stream .bs-sf .full-descr__text{display:none}',
            'body.bs-stream .bs-sf .full-start-new__buttons{' + flex + ';-webkit-flex-wrap:wrap;flex-wrap:wrap;margin-top:1.2em}',
            'body.bs-stream .bs-sf .full-start-new__buttons>*{-webkit-box-ordinal-group:9;-webkit-order:8;order:8}',
            'body.bs-stream .bs-sf .full-start-new__buttons>.button--priority,body.bs-stream .bs-sf .full-start-new__buttons>.bs-watch{-webkit-box-ordinal-group:1;-webkit-order:0;order:0}',
            'body.bs-stream .bs-sf .full-start-new__buttons>.bs-sf-eps{-webkit-box-ordinal-group:2;-webkit-order:1;order:1}',
            'body.bs-stream .bs-sf .full-start-new__buttons>.bs-sf-trailer{-webkit-box-ordinal-group:3;-webkit-order:2;order:2}',
            'body.bs-stream .bs-sf .full-start-new__buttons>.button--play{-webkit-box-ordinal-group:4;-webkit-order:3;order:3}',
            'body.bs-stream .bs-sf .full-start-new__buttons>.button--book{-webkit-box-ordinal-group:5;-webkit-order:4;order:4}',
            'body.bs-stream .bs-sf .full-start-new__buttons>.bs-sf-like{-webkit-box-ordinal-group:6;-webkit-order:5;order:5}',
            // кнопки как в макете: 52 px при 1280×720 (3,4em от размера Lampa: ширина экрана / 84)
            'body.bs-stream .bs-sf .full-start__button,.bs-sf-btn{' + row + ';height:2.95em;padding:0 1.3em;margin:0 .55em .6em 0;border-radius:.3em;background:rgba(109,109,110,.7);color:#fff;font-weight:700;font-size:1.15em;box-shadow:none;text-shadow:none;box-sizing:border-box;' + tr('transition', 'transform .15s') + '}',
            '.bs-sf-btn svg{width:1.3em;height:1.3em}',
            '.bs-sf-btn span{margin-left:.55em}',
            'body.bs-stream .bs-sf .full-start__button.bs-watch,body.bs-stream .bs-sf .full-start__button.button--priority{background:#fff;color:#000;font-weight:800}',
            'body.bs-stream .bs-sf .full-start__button.focus,.bs-sf-btn.focus{background:#fff;color:#000;box-shadow:0 0 0 .14em #000,0 0 0 .3em #fff;' + tr('transform', 'scale(1.05)') + '}',
            'body.bs-stream .bs-sf .full-start__button.button--play>span{display:none}',
            'body.bs-stream .bs-sf .full-start__button.button--play:after{content:"Источник и озвучка";margin-left:.55em}',
            'body.bs-stream .bs-sf .full-start__button.button--book>span,body.bs-stream .bs-sf .full-start__button.button--reaction>span,body.bs-stream .bs-sf .full-start__button.button--subscribe>span{display:none}',
            'body.bs-stream .bs-sf .full-start__button.button--book,body.bs-stream .bs-sf .full-start__button.button--reaction,body.bs-stream .bs-sf .full-start__button.button--options,body.bs-stream .bs-sf .full-start__button.button--subscribe,.bs-sf-btn--round{width:2.95em;padding:0;border-radius:50%;background:rgba(0,0,0,.4);border:.12em solid #B3B3B3;-webkit-box-pack:center;-webkit-justify-content:center;justify-content:center}',
            // главная кнопка всегда с подписью «Смотреть» (Lampa прячет подписи кнопок без фокуса — оставался один значок Z / Skaz)
            // («Смотреть» Sunic Apps — bs-watch; кнопку, которую человек закрепил первой в Lampa — button--priority без bs-watch,
            // например «Торренты», — не переименовываем: её подпись видна всегда)
            'body.bs-stream .bs-sf .full-start__button.bs-watch>span{display:none}',
            'body.bs-stream .bs-sf .full-start__button.bs-watch:after{content:"Смотреть";margin-left:.55em;white-space:nowrap}',
            'body.bs-stream .bs-sf .full-start__button.button--priority:not(.bs-watch)>span{display:inline;margin-left:.55em;white-space:nowrap}',
            '.bs-sf-btn--on{border-color:' + A + '!important;color:' + A + '}',
            'body.bs-stream .bs-sf .full-start__button svg,body.bs-stream .bs-sf .full-start__button img{width:1.3em;height:1.3em;margin:0;-webkit-flex-shrink:0;flex-shrink:0}',
            'body.bs-stream .bs-sf .full-start__button>span{margin-left:.55em}',
            // «Похожее»: ряд кадров 16:9 внизу первого экрана (220×124 при 1280×720)
            '.bs-sf__sim{position:absolute;left:3.9em;right:0;bottom:1.4em;overflow:hidden;padding:.5em 0 .6em .3em}',
            '.bs-sf__simtitle{font-size:1.3em;font-weight:800;margin-bottom:.5em;color:#fff}',
            '.bs-sf__simrow{white-space:nowrap;' + tr('transition', 'transform .25s') + '}',
            '.bs-sf__tile{display:inline-block;vertical-align:top;position:relative;width:14.4em;height:8.1em;margin-right:.8em;border-radius:.4em;background:#262626 center/cover no-repeat;overflow:hidden;white-space:normal;' + tr('transition', 'transform .2s') + '}',
            '.bs-sf__tile:after{content:"";position:absolute;left:0;right:0;bottom:0;height:60%;' + grad('0deg', 'bottom', 'rgba(0,0,0,.85),rgba(0,0,0,0)') + '}',
            '.bs-sf__tilename{position:absolute;left:.6em;right:.6em;bottom:.5em;z-index:1;font-weight:800;font-size:1em;line-height:1.2;text-shadow:0 .06em .3em rgba(0,0,0,.8);' + clamp(2) + '}',
            '.bs-sf__tile.focus{box-shadow:0 0 0 .2em #fff;' + tr('transform', 'scale(1.05)') + '}',
            // кадр — на весь экран, под полосой слева и до низа (у Lampa он сдвинут вправо на 8em и поднят на 6em);
            // ниже первого экрана (прокрутка) ядро ставит .dim — кадр тусклее, ряды на тёмном
            'body.bs-stream .bs-sf .full-start__background{left:-5em;top:0;width:-webkit-calc(100% + 5em);width:calc(100% + 5em);height:100%;max-width:none;object-fit:cover;object-position:50% 20%;opacity:1!important;' + tr('mask-image', 'none') + ';' + tr('transition', 'opacity .4s') + '}',
            'body.bs-stream .bs-sf .full-start__background.dim{opacity:.25!important}',
            // затемнение слева и снизу (как в макете): текст и «Похожее» — на тёмном даже на светлом кадре
            'body.bs-stream .bs-sf:after{content:"";position:absolute;left:-5em;top:0;right:0;bottom:0;z-index:-1;pointer-events:none;' +
                'background:-webkit-linear-gradient(bottom,#000 0%,rgba(0,0,0,.92) 22%,rgba(0,0,0,.5) 38%,rgba(0,0,0,0) 55%),-webkit-linear-gradient(left,#000 0%,rgba(0,0,0,.92) 35%,rgba(0,0,0,.55) 58%,rgba(0,0,0,.2) 78%,rgba(0,0,0,.1) 100%);' +
                'background:linear-gradient(0deg,#000 0%,rgba(0,0,0,.92) 22%,rgba(0,0,0,.5) 38%,rgba(0,0,0,0) 55%),linear-gradient(90deg,#000 0%,rgba(0,0,0,.92) 35%,rgba(0,0,0,.55) 58%,rgba(0,0,0,.2) 78%,rgba(0,0,0,.1) 100%)}',
            // ниже первого экрана: ряды Lampa (актёры, рекомендации) — тёмные, заголовки как на главной
            'body.bs-stream .bs-sf .items-line__title{font-size:1.3em;font-weight:700;color:#E5E5E5}',
            'body.bs-stream .bs-sf .card.focus .card__view:after{border-color:#fff}',
            'body.bs-stream .bs-sf .card .card__view{border-radius:.35em}',

            /* ⓘ «Подробнее»: чужие ряды плагинов на карточке спрятаны; окно — тёмное, крупный текст, фокус — белая рамка */
            'body.bs-stream .bs-sf .bs-sf-x{display:none!important}',
            'body.bs-stream .bs-sf .full-start-new__buttons>.bs-sf-about{-webkit-box-ordinal-group:7;-webkit-order:6;order:6}',
            'body.bs-stream .modal.bs-sfm .modal__content{background:#141414;color:#E5E5E5;border-radius:.6em;box-shadow:0 1em 3em rgba(0,0,0,.8)}',
            'body.bs-stream .modal.bs-sfm .modal__title{font-size:2.2em;font-weight:800;color:#fff}',
            '.bs-sfm__body{padding:0 .6em 2em;font-size:1.35em;line-height:1.5}',
            '.bs-sfm__tag{color:#A3A3A3;font-style:italic;margin-bottom:.4em}',
            '.bs-sfm__h{font-size:1.15em;font-weight:800;color:#fff;margin:1em 0 .4em}',
            '.bs-sfm__blk>.bs-sfm__h{margin-top:0}',
            '.bs-sfm__blk{padding:.45em .7em;margin-left:-.7em;border-radius:.4em}',
            '.bs-sfm__blk.focus,.bs-sfm__blk.hover{background:rgba(255,255,255,.1);box-shadow:inset .25em 0 0 #fff}',
            '.bs-sfm__f{' + flex + ';padding:.08em 0}',
            '.bs-sfm__k{width:11em;-webkit-flex-shrink:0;flex-shrink:0;color:#A3A3A3}',
            '.bs-sfm__v{color:#fff}',
            '.bs-sfm__rev{margin-bottom:.4em;white-space:pre-line}',
            '.bs-sfm__like{display:block;margin-top:.3em;color:#A3A3A3;font-size:.85em}',
            '.bs-sfm__grid{' + flex + ';-webkit-flex-wrap:wrap;flex-wrap:wrap}',
            '.bs-sfm__t{width:8.2em;margin:0 .9em 1em 0;text-align:center;border-radius:.4em;padding:.3em 0}',
            '.bs-sfm__ph{width:6em;height:6em;margin:0 auto .4em;border-radius:50%;background:#333 center/cover no-repeat;' + tr('transition', 'transform .15s') + '}',
            '.bs-sfm__c .bs-sfm__ph{width:6.6em;height:9.9em;border-radius:.35em}',
            '.bs-sfm__t.focus .bs-sfm__ph,.bs-sfm__t.hover .bs-sfm__ph{box-shadow:0 0 0 .2em #fff;' + tr('transform', 'scale(1.06)') + '}',
            '.bs-sfm__n{font-size:.92em;font-weight:700;color:#fff;line-height:1.25;' + clamp(2) + '}',
            '.bs-sfm__s{font-size:.8em;color:#A3A3A3;line-height:1.25;' + clamp(2) + '}',

            /* «Фильмы», «Сериалы» с полосы (экран Lampa 'category'): без шапки, свой заголовок, тёмный фон, кадры 16:9 */
            'body.bs-stream-cat .background{opacity:0}',
            'body.bs-stream-cat .activity--active .activity__body{background:#000}',
            'body.bs-stream-rail.bs-stream-cat .activity--active .activity__body:before{content:attr(data-bs-title);display:block;padding:1.1em 0 .1em 1.25em;font-size:2em;font-weight:800;color:#fff}',
            '.bs-sh--cat>.scroll>.scroll__content>.scroll__body{padding-bottom:4em}',
            'body.bs-stream-cat .activity--active .items-line__more{background:#262626;color:#fff}',
            'body.bs-stream-cat .activity--active .items-line__more.focus{background:#fff;color:#000}',
            'body.bs-stream-cat .activity--active .card__img-broken{display:none}',
            // «Еще» (category_full): карточка в фокусе (её «4K» слева) не обрезается краем экрана
            'body.bs-stream-cat .activity--active .category-full,body.bs-stream-cat .activity--active .mapping--grid{padding-left:2.6em;box-sizing:border-box}',

            /* эпизоды */
            '.bs-se{' + flex + ';height:100%;color:#fff;background:#0A0A0A}',
            '.bs-se__left{width:19em;-webkit-flex-shrink:0;flex-shrink:0;padding:3em 1.2em 0 2.4em;background:#000;box-sizing:border-box}',
            '.bs-se__title{font-size:1.9em;font-weight:800;line-height:1.1}',
            '.bs-se__sub{color:#A3A3A3;margin:.4em 0 1.4em}',
            '.bs-se__season{padding:.7em 1em;border-radius:.3em;color:#A3A3A3;font-size:1.15em;font-weight:600;margin-bottom:.3em}',
            '.bs-se__season--on{color:#fff;font-weight:800;background:rgba(255,255,255,.08);box-shadow:inset .22em 0 0 ' + A + '}',
            '.bs-se__season.focus{background:#fff;color:#000}',
            '.bs-se__hint{margin-top:1.6em;color:#8C8C8C;font-size:.9em;line-height:1.4}',
            '.bs-se__right{-webkit-box-flex:1;-webkit-flex-grow:1;flex-grow:1;overflow:hidden;padding:3em 3em 0 1.6em;position:relative}',
            '.bs-se__list{' + tr('transition', 'transform .25s') + '}',
            '.bs-se__ep{' + flex + ';padding:.8em;border-radius:.4em;margin-bottom:.4em;background:transparent}',
            '.bs-se__ep.focus{background:#1C1C1C;box-shadow:0 0 0 .18em #fff}',
            '.bs-se__ep.focus .bs-se__thumb{box-shadow:0 0 0 .1em rgba(255,255,255,.4)}',
            '.bs-se__ep--soon{opacity:.6}',
            '.bs-se__num{width:2em;font-size:1.6em;font-weight:800;color:#8C8C8C;text-align:center;-webkit-flex-shrink:0;flex-shrink:0;-webkit-align-self:center;align-self:center}',
            '.bs-se__thumb{position:relative;width:12em;height:6.75em;-webkit-flex-shrink:0;flex-shrink:0;border-radius:.3em;background:#333 center/cover no-repeat;margin:0 1.2em 0 .6em;overflow:hidden}',
            '.bs-se__thumb--none{' + grad('135deg', '315deg', '#3A3A3A 0%,#222 100%') + '}',
            '.bs-se__thumb svg{position:absolute;left:50%;top:50%;width:2.2em;height:2.2em;margin:-1.1em 0 0 -1.1em;color:#777}',
            '.bs-se__body{-webkit-box-flex:1;-webkit-flex-grow:1;flex-grow:1;min-width:0}',
            '.bs-se__top{' + flex + ';-webkit-box-pack:justify;-webkit-justify-content:space-between;justify-content:space-between}',
            '.bs-se__name{font-size:1.15em;font-weight:800;' + clamp(1) + '}',
            '.bs-se__dur{color:#A3A3A3;margin-left:1em;-webkit-flex-shrink:0;flex-shrink:0}',
            '.bs-se__text{color:#B3B3B3;line-height:1.45;margin-top:.35em;font-size:.95em;' + clamp(2) + '}',
            '.bs-se__note{margin-top:.35em;color:' + A + ';font-weight:700;font-size:.9em}',
            '.bs-se__empty{color:#8C8C8C;padding:1em}',

            /* поиск */
            '.bs-ss{' + flex + ';height:100%;color:#fff;background:#000;padding:2.6em 0 0 2.4em;box-sizing:border-box}',
            '.bs-ss__kb{width:20em;-webkit-flex-shrink:0;flex-shrink:0;margin-right:2.4em}',
            '.bs-ss__label{color:#A3A3A3;font-size:.95em;margin-bottom:.6em}',
            '.bs-ss__q{height:2.4em;line-height:2.4em;padding:0 .8em;background:#1A1A1A;border-bottom:.18em solid ' + A + ';font-size:1.3em;font-weight:600;margin-bottom:.8em}',
            '.bs-ss__qt{height:100%;overflow:hidden;white-space:nowrap}',
            '.bs-ss__q--empty .bs-ss__qt:before{content:"Начните вводить";color:#6D6D6D;font-weight:400}',
            '.bs-ss__keys{overflow:hidden}',
            '.bs-ss__key{float:left;width:15.4%;margin:0 1.5% 1.5% 0;height:2.3em;line-height:2.3em;text-align:center;border-radius:.25em;background:#262626;font-size:1.1em;font-weight:600;box-sizing:border-box}',
            '.bs-ss__keys .bs-ss__key:nth-child(6n){margin-right:0}',
            '.bs-ss__row{overflow:hidden;margin-top:.3em}',
            '.bs-ss__key--wide{width:23.8%;font-size:.95em}',
            '.bs-ss__row .bs-ss__key--wide:nth-child(4n){margin-right:0}',
            '.bs-ss__key.focus{background:#fff;color:#000}',
            '.bs-ss__voice{float:none;width:auto;' + row + ';-webkit-box-pack:center;-webkit-justify-content:center;justify-content:center;margin-top:.8em;height:2.6em}',
            '.bs-ss__voice svg{width:1.2em;height:1.2em;margin-right:.6em}',
            '.bs-ss__res{-webkit-box-flex:1;-webkit-flex-grow:1;flex-grow:1;min-width:0;padding-right:2.4em}',
            '.bs-ss__title{font-size:1.3em;font-weight:800;margin-bottom:.8em}',
            '.bs-ss__grid{overflow:hidden}',
            '.bs-ss__tile{float:left;position:relative;width:23.5%;margin:0 2% 2% 0;padding-bottom:13.2%;border-radius:.35em;background:#1A1A1A center/cover no-repeat;overflow:hidden;' + tr('transition', 'transform .2s') + '}',
            '.bs-ss__tile:nth-child(4n){margin-right:0}',
            '.bs-ss__tile:after{content:"";position:absolute;left:0;right:0;bottom:0;height:60%;' + grad('0deg', 'bottom', 'rgba(0,0,0,.85),rgba(0,0,0,0)') + '}',
            '.bs-ss__name{position:absolute;left:.6em;right:.6em;bottom:.5em;z-index:1;font-weight:800;font-size:.95em;' + clamp(2) + '}',
            '.bs-ss__tile.focus{box-shadow:0 0 0 .2em #fff;' + tr('transform', 'scale(1.05)') + '}',
            '.bs-ss__chips{margin-top:.6em}',
            '.bs-ss__chip{display:inline-block;padding:.5em 1em;border-radius:2em;background:#262626;color:#fff;font-weight:600}',
            '.bs-ss__chip.focus{background:#fff;color:#000}',

            /* «Мой список»: без шапки Lampa, свой заголовок; тема не увеличивает карточку на соседнюю */
            'body.bs-stream-list .activity--active .activity__body:before{content:"' + T.list + '";display:block;padding:1.3em 0 .2em 1.25em;font-size:2em;font-weight:800;color:#fff}',
            'body.bs-stream-list.bs-stream-cont .activity--active .activity__body:before{content:"' + T.cont + '"}',
            // постер не загрузился — заглушка (название и так под карточкой); под карточкой место для рамки фокуса (тема — 1,2)
            'body.bs-stream-list .card__img-broken{display:none}',
            'body.bs-stream-list .bs-ph__t{display:none}',
            'body.bs-stream-list .activity--active .card__title{margin-top:1.1em}',
            'body.bs-stream-list .activity--active .card.focus,body.bs-stream-list .activity--active .card.hover{' + tr('transform', 'none') + '!important}',
            'body.bs-stream-list .activity--active .card .card__view{' + tr('transition', 'transform .2s') + ';' + tr('transform-origin', '50% 0') + '}',
            'body.bs-stream-list .activity--active .card.focus .card__view{' + tr('transform', 'scale(1.05)') + '}'
        ]);
        return out.join('\n');
    }

    return { start: start, enable: enable, disable: disable, on: isOn, openSearch: openSearch, openNp: openNp, openList: openList,
        _state: S, _missing: missing, _decorate: decorate, _homeModule: homeModule, _about: about, _top10: top10, _soon: soon,
        _contCards: contCards, _pickLogo: pickLogo, _logo: logo, _rowCall: rowCall, _onActivity: onActivity, _onToggle: onToggle,
        _onFull: onFull, _fullPage: fullPage, _railItems: railItems, _rail: rail, _runtime: runtime, _npSource: npSource,
        _Search: SearchScreen, _Episodes: EpisodesScreen, _css: function () { return css(accent()); }, RAIL: RAIL };
})();
