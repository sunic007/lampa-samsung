//!part Часть 1 из 9 файла src/bsstream.js (строки 1–259 при разделении): шапка модуля, var BSStream = (function () {, константы, помощники, S, что нужно от ядра, включить / выключить.
//!part Правьте здесь, не в src/bsstream.js; затем соберите: python tools/join.py (сверка: --check).
//!part Общие имена (S, помощники, константы) — в 00-core.js. Строки //!part в склейку не попадают.
/*
 * «Стрим» — вид Sunic Apps Lampa как у Netflix на телевизоре (2024–2026): «Sunic Apps → Интерфейс → Стиль главной →
 * Стрим (как Netflix)» (bs_home_style = 'stream'). По умолчанию выключен — тогда модуль ничего не делает: ни класса, ни
 * стилей, ни слушателей, ни запросов. Включает его bsstyle.js (BSStyle.apply / start) — свои стили bsstyle тогда выключены.
 *
 *  Что видит человек:
 *   — слева узкая полоса значков (меню Lampa в виде полосы): Sunic Apps (наш раздел настроек; в нём первым — «Профиль»
 *     Lampa), Поиск, Главная, Сериалы, Турецкие сериалы (пункт bsmenu.js, если включён), Фильмы, Новое и популярное, Мой список, Продолжить просмотр, Ещё (всё меню
 *     Lampa), Настройки. Фокус на полосе — она раскрывается с подписями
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
 *   — «Поиск»: клавиатура слева (ЙЦУКЕН, цифры, EN, пробел, стереть; голос — если устройство умеет), справа вкладки
 *     «Везде · Фильмы · Сериалы · Турецкие» и результаты всех источников поиска Lampa (TMDB, CUB, источники плагинов и
 *     AI-ассистент) одним списком без повторов, до 60, с прокруткой; «Поиск» из всего меню Lampa («Ещё»), значок поиска
 *     шапки и «Поиск» «Турецких сериалов» (на вкладке «Турецкие») ведут сюда же;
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
    var C_SEARCH = 'bs_stream_search', C_EPS = 'bs_stream_episodes', C_SRC = 'bs_stream_source', NP = 'bs_stream_np';
    var ACCENTS = { red: 'Красный', amber: 'Янтарный', mint: 'Мятный', blue: 'Синий' };
    var ACCENT_HEX = { red: '#D93A3A', amber: '#F2A93B', mint: '#5BC8AF', blue: '#7AA7FF' };
    var IMG_DELAY = 300, NET_MS = 6000;
    /* Плавность (жалоба 2026-12-02, Samsung Q60B, Tizen 6.5: «карточки и постеры дёргаются, название отстаёт»):
     *  кадр афиши — через HERO_MS после остановки фокуса (не декодировать каждый промежуточный кадр при удержании пульта),
     *  смена — новый слой поверх старого за FADE_MS (без провала в чёрное); на слабом ТВ (bs-stream-lite) — реже и короче.
     *  Источники: анимировать только transform / opacity — https://web.dev/articles/stick-to-compositor-only-properties-and-manage-layer-count ;
     *  translateZ(0) для анимируемого, мало DOM-работы — https://developer.samsung.com/smarttv/develop/guides/application-performance-improvement/launch-time-optimization.html ;
     *  классы устройств и урезание эффектов на слабых — https://netflixtechblog.com/bringing-rich-experiences-to-memory-constrained-tv-devices-6de771eabb16 ;
     *  предзагрузка соседей по фокусу, не трогать тяжёлое при быстром повторе — https://www.diagnal.com/optimising-lightning-js-webtv-applications-for-smart-tvs/ */
    // design2 (задача 17): кадр — через 350 мс после остановки фокуса, растворение двух слоёв 400 мс ease-out
    var HERO_MS = 350, HERO_LITE_MS = 500, FADE_MS = 400, FADE_LITE_MS = 160;
    /* Зажатая кнопка пульта (повтор чаще KEY_REP_MS или e.repeat) — класс bs-keyrep: ряды прокручиваются за 120 мс linear,
     * а не 260 мс (design2), чтобы прокрутка не отставала от фокуса. */
    var KEY_REP_MS = 170;
    var T = { cont: 'Продолжить просмотр', topm: 'Топ 10 фильмов сегодня', topt: 'Топ 10 сериалов сегодня', rec: 'Рекомендуем вам',
        fresh: 'Новинки', soon: 'Скоро', hot: 'Все смотрят', np: 'Новое и популярное', list: 'Мой список', search: 'Поиск', story: 'Продолжить историю' };
    var MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];

    function lsGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
    function lsSet(k, v) { try { window.localStorage.setItem(k, v); } catch (e) {} }
    function log(a, b) { try { console.log('BS stream', a, b === undefined ? '' : b); } catch (e) {} }
    function isArr(a) { return Object.prototype.toString.call(a) === '[object Array]'; }
    /** «ТУРЕЦКИЙ СЕРИАЛ» → «Турецкий сериал» (design2: подписи без капса). */
    function noCaps(s) { s = String(s || ''); return s.charAt(0) + s.slice(1).toLowerCase(); }
    function fn(o, k) { return !!o && typeof o[k] === 'function'; }
    function isTv(c) { return !!(c && (c.name || c.original_name || c.first_air_date || c.number_of_seasons || c.media_type === 'tv')); }
    function kid(c) { return (isTv(c) ? 't' : 'm') + (c && c.id); }
    /** «В список» (закладка Lampa 'book') — сразу и с коротким сообщением; на афише и в карточке одинаково (тестер 2.4.22 №17:
     *  в карточке открывалось меню «Избранное» ядра — оно теперь пунктом «⋯»). Возвращает, в списке ли теперь. */
    function bookFlip(c) {
        var on = false;
        if (!c || !c.id || !Lampa.Favorite || !fn(Lampa.Favorite, 'toggle')) return false;
        Lampa.Favorite.toggle('book', c);
        try { on = !!Lampa.Favorite.check(c).book; } catch (e) {}
        try { Lampa.Noty.show(on ? 'Добавлено в «Мой список»' : 'Убрано из «Моего списка»'); } catch (e) {}
        return on;
    }
    /** Единая шкала для афиши, рядов и карточки: vote_average 0..10 → десятые
     *  → целый процент. Выбор одинаков для одного набора ответов независимо от
     *  их порядка: источник TMDB, затем свежесть bs_vt (сеть новее кеша), число
     *  голосов и оценка. IMDb/KP и CUB Top 100 остаются отдельными показателями.
     *  Память ограничена двумя поколениями; до VOTE_ELS ссылок на фильм.
     *  При смене выбранных данных обновляем плашки, афишу и открытую карточку.
     *  voteFree освобождает ссылки разобранной главной. */
    var VOTES = {}, VOTES_OLD = {}, VOTES_N = 0, VOTES_GEN = 1500, VOTE_LIVE = 9e15, VOTE_ELS = 8;
    function voteGet(k) {
        if (VOTES.hasOwnProperty(k)) return VOTES[k];
        return VOTES_OLD.hasOwnProperty(k) ? votePut(k, VOTES_OLD[k]) : null;
    }
    function votePut(k, e) {
        if (++VOTES_N > VOTES_GEN) { VOTES_OLD = VOTES; VOTES = {}; VOTES_N = 1; }
        return (VOTES[k] = e);
    }
    /** Рейтинг ×10. Приоритет не зависит от порядка ответов: TMDB, свежесть,
     *  число голосов, затем оценка. Не смешиваем отдельные imdb_rating/kp_rating.
     *  Вход vote_average всегда в шкале 0..10; 77 не означает 7.7. */
    function vote(c) {
        var v = c ? Number(c.vote_average) : 0, k, t, e, p, src, n, better;
        if (!(v > 0 && v <= 10) || !isFinite(v)) return 0;
        p = Math.min(100, Math.round(parseFloat(v.toFixed(1)) * 10));
        if (!(p > 0)) return 0;                                  // 0.04 → «0.0»: ядро плашку не ставит
        k = kid(c);
        t = +c.bs_vt > 0 ? +c.bs_vt : VOTE_LIVE;
        src = !c.source || c.source === 'tmdb' ? 2 : c.source === 'cub' ? 1 : 0;
        n = Math.max(0, +c.vote_count || 0);
        e = voteGet(k);
        if (!e) { votePut(k, { p: p, t: t, src: src, n: n }); return p; }
        better = src > e.src || (src === e.src && (t > e.t ||
            (t === e.t && (n > e.n || (n === e.n && p > e.p)))));
        if (better) {
            e.t = t; e.src = src; e.n = n;
            if (p !== e.p) { e.p = p; try { votePaint(e, k); } catch (x) {} }
        }
        return e.p;
    }
    function voteText(p) { return p >= 100 ? '10' : (p / 10).toFixed(1); }
    function rating(c) { var p = vote(c); return p ? p + '% рейтинг' : ''; }
    /** Плашка рейтинга на постере (её поставило ядро) — число фильма из общей памяти. Рейтинг CUB «Топ 100»
     *  (cub_hundred_*) — другой источник: его плашку не трогаем. h — главная, чья это плашка (voteFree). */
    function voteBadge(r, el, h) {
        if (!r || !r.querySelector || !el || typeof el !== 'object' || el.cub_hundred_rating || el.cub_hundred_fire) return;
        var p = vote(el), b = p ? r.querySelector('.card__vote') : null, s, e, l, i, keep;
        if (!b) return;
        s = voteText(p);
        if (b.textContent !== s) b.textContent = s;
        e = voteGet(kid(el));
        if (!e) return;
        l = e.els || [];
        for (keep = [], i = 0; i < l.length; i++) {
            if (l[i].b === b) return;                              // эта плашка уже записана
            if (!l[i].h || !l[i].h.dead) keep.push(l[i]);          // плашки разобранных главных — вон
        }
        keep.push({ b: b, h: h || null });
        if (keep.length > VOTE_ELS) keep.shift();
        e.els = keep;
        if (h) { if (!h.votes) h.votes = []; if (h.votes.indexOf(e) < 0) h.votes.push(e); }
    }
    /** Главную h разобрали — ссылки на её плашки отпускаем (иначе узлы разобранных главных жили бы в памяти чисел). */
    function voteFree(h) {
        var l = h && h.votes ? h.votes : [], i, j, e, keep;
        for (i = 0; i < l.length; i++) {
            e = l[i];
            if (!e.els) continue;
            for (keep = [], j = 0; j < e.els.length; j++) if (e.els[j].h !== h) keep.push(e.els[j]);
            e.els = keep.length ? keep : null;
        }
        if (h) h.votes = null;
    }
    function votePaint(e, k) {
        var l = e.els || [], s = voteText(e.p), i;
        for (i = 0; i < l.length; i++) if (l[i].b.textContent !== s) l[i].b.textContent = s;
        // афиша главной, если на ней сейчас этот фильм (heroMeta пишет ключ фильма в bsVoteK): её строка — тем же числом
        l = fn(document, 'querySelectorAll') ? document.querySelectorAll('.bs-sh__match, .bs-sf__match') : [];
        s = e.p + '% рейтинг';
        for (i = 0; i < l.length; i++) if (l[i].bsVoteK === k && l[i].textContent !== s) l[i].textContent = s;
    }
    /** Текст, который можно показать: не подпись к пустому полю («Серия undefined», «Сезон NaN», «null», «[object Object]»). */
    /*  Пустышка — только целой строкой (регистр любой: «Undefined», «NULL») или целым словом в начале / в конце в точном
     *  написании JavaScript («Серия undefined», «NaN мин», «[object Object]»): так её и даёт склейка строки с пустым полем.
     *  Название, где такое слово внутри или в другом написании («The Undefined Hour», «Nan Goldin», «Null and Void»), — как есть. */
    var JUNK_ALL = /^\s*(?:undefined|nan|null|\[object [^\]]*\])\s*$/i, JUNK_EDGE = /^(?:undefined|NaN|null|\[object [^\]]*\])\s|\s(?:undefined|NaN|null|\[object [^\]]*\])$/;
    function okText(v) {
        v = v === null || v === undefined ? '' : String(v);
        return JUNK_ALL.test(v) || JUNK_EDGE.test(v) ? '' : v;
    }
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
    function dayShift(n) { var d = new Date(Date.now() + n * 86400000), m = d.getMonth() + 1, dd = d.getDate(); return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (dd < 10 ? '0' : '') + dd; }
    function daysFrom(s) { var t = Date.parse(String(s || '').slice(0, 10)); return isNaN(t) ? null : Math.floor((Date.now() - t) / 86400000); }

    var NOHEAD = { main: 1, full: 1, bs_stream_search: 1, bs_stream_episodes: 1, bs_stream_source: 1, bs_chrono: 1, bs_youtube: 1 };   // экраны без шапки Lampa (как у Netflix); bs_chrono — «Хронология»
    var S = { on: false, failed: false, follow: null, fullFollow: null, appFollow: null, toggleFollow: null, storeFollow: null, imgFollow: null,
        rows: null, prev: '', live: '', ranks: {}, logos: {}, logoAll: null, ep: null, comps: false, src: false, railT: 0, stuckT: 0, home: false, menuFollow: null, headFollow: null };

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

    // жёстко заданные цвета значков (fill / stroke в разметке плагинов) → цвет плашки; sel — состояние кнопки
    var HARD_DARK = ['#000', '#000000', 'black', '#111', '#222', '#333'], HARD_LIGHT = ['#fff', '#FFF', '#ffffff', '#FFFFFF', 'white'];
    function hard(list, sel, color) {
        var f = [], st = [], i, pre = 'body.bs-stream .bs-sf .full-start__button' + sel + ' svg ';
        for (i = 0; i < list.length; i++) { f.push(pre + '[fill="' + list[i] + '"]'); st.push(pre + '[stroke="' + list[i] + '"]'); }
        return f.join(',') + '{fill:' + color + '}' + st.join(',') + '{stroke:' + color + '}';
    }

    function addCss() {
        var old = document.getElementById(CSS_ID);
        if (old && old.getAttribute('data-accent') === accent()) return;
        if (old && old.parentNode) old.parentNode.removeChild(old);
        var s = document.createElement('style');
        s.id = CSS_ID;
        s.type = 'text/css';
        s.setAttribute('data-accent', accent());
        s.appendChild(document.createTextNode(css(accent()) + topCss(accent())));   // + меню сверху (15-topnav.js)
        (document.head || document.getElementsByTagName('head')[0] || document.body).appendChild(s);
    }
    function removeCss() { var s = document.getElementById(CSS_ID); if (s && s.parentNode) s.parentNode.removeChild(s); }
    function bodyClass(cls, on) { try { if (document.body) $(document.body).toggleClass(cls, !!on); } catch (e) {} }
    function layer() { try { if (Lampa.Layer && fn(Lampa.Layer, 'update')) Lampa.Layer.update(); } catch (e) {} }
    /** Слабое устройство (BSDevice.weak: старые Tizen / webOS / MSX на старом движке, «Плавный режим») — короче переходы,
     *  реже смена кадра афиши, карточка в фокусе без анимации роста (класс bs-stream-lite). */
    function lite() {
        if (lightVer()) return true;
        try { if (window.BSDevice && fn(window.BSDevice, 'weak')) return !!window.BSDevice.weak(); } catch (e) {}
        return lsGet('bs_smooth') === 'true';
    }
    /** «Облегчённая версия» ядра (Настройки → Интерфейс, Storage light_version; у body класс light--version). «Стрим» с ней —
     *  как на слабом ТВ (bs-stream-lite) и ещё легче: афиша без кадра и без логотипа (название текстом), без теней кадра —
     *  ни загрузки и декодирования кадра 780 px, ни смены слоёв с переходом, ни запроса логотипа на каждую карточку
     *  (замер browser-smoke --budget-only при BS_LIGHT=1). Выключена — всё как прежде. */
    function lightVer() {
        try { return !!(Lampa.Storage && fn(Lampa.Storage, 'field') && Lampa.Storage.field('light_version')); } catch (e) { return false; }
    }
    /** Анимации Lampa выключены (настройка «Анимация» / «Плавный режим») — переходы без ожидания. */
    /* Двойной ОК. Карточка фильма открылась по ОК, и в первые OK_GUARD_MS мс после её создания (событие 'activity' init:
     * S.fullAt; 'start' приходит позже и окно не сдвигает) человек отпустил ОК ещё раз — этот ОК попадал в «Смотреть» и
     * запускал просмотр. Такой ОК гасим. Ядро нажимает ОК на отпускании клавиши (keyup → Controller.enter → hover:enter в
     * том же вызове): отпускание помечаем S.okReal (свой keyup на погружении — раньше ядра), метку снимает setTimeout 0.
     * Нажатия программой (bsstyle «Смотреть» с афиши — Lampa.Utils.trigger, ОК на серии) идут без клавиши — их не трогаем. */
    var OK_KEYS = [13, 29443, 65385, 117], OK_GUARD_MS = 600;
    function okGuard(e) {
        var at = S.fullAt || 0;
        if (!S.okReal || !at || Date.now() - at >= OK_GUARD_MS) return false;
        try { e.preventDefault(); } catch (x) {}
        try { if (fn(e, 'stopImmediatePropagation')) e.stopImmediatePropagation(); else e.stopPropagation(); } catch (x) {}
        return true;
    }
    /** Фокус на первой карточке ряда главной «Стрима» — и пульт сейчас у рядов (ядро: 'items_line'; 'content' — экран):
     *  в полосе, настройках и окнах поверх главной класс focus у карточки остаётся, а «влево» там — не про ряд. */
    function firstInRow() {
        var en = null;
        try { en = Lampa.Controller.enabled(); } catch (x) {}
        if (!en || (en.name !== 'content' && en.name !== 'items_line')) return false;
        var f = document.querySelector ? document.querySelector('.activity--active .bs-sh .items-line .card.focus') : null, p = f;
        if (!f) return false;
        while ((p = p.previousElementSibling)) if (/(^|\s)card(\s|$)/.test(p.className || '')) return false;
        return true;
    }
    function noAnim() { return !!document.body && (' ' + (document.body.className || '') + ' ').indexOf(' no--animation ') >= 0; }

    /** Включить «Стрим». false — не получилось (вид Lampa). Повторный вызов — ничего не делает. */
    function enable() {
        if (S.on) return true;
        if (S.failed) return false;
        var miss = missing();
        if (miss) return fallback('нет ' + miss);
        try {
            S.follow = function (e) { if (e && e.type === 'start') S.actAt = Date.now(); try { onActivity(e); } catch (x) { log('экран:', x && x.message); } };
            S.fullFollow = function (e) { onFull(e); };
            Lampa.Listener.follow('activity', S.follow);
            Lampa.Listener.follow('full', S.fullFollow);
            S.lineFollow = function (e) { onLine(e); step('ряд: все', function () { pillWord(e); }); };   // «Ещё» / «Все» в заголовке ряда (31-home-window.js, 10-rail.js)
            Lampa.Listener.follow('line', S.lineFollow);
            S.favFollow = function (e) { if (e && e.target === 'favorite') bookMarks(); };   // значок закладки — только «Мой список»
            Lampa.Listener.follow('state:changed', S.favFollow);
            // «Смотреть» Sunic Apps (bsmenu.js) встала позже нашей кнопки сериала — убрать её из набора пульта
            S.watchFollow = function (e) { if (e && e.type === 'add' && e.body && (e.body.hasClass('bs-sf--tv') || e.body.hasClass('bs-sf--play'))) { step('карточка: серия', function () { hideWatch(e.body); }); setTimeout(function () { step('карточка: серия', function () { hideWatch(e.body); }); }, 0); } };
            Lampa.Listener.follow('bs_watch', S.watchFollow);
            S.toggleFollow = function (e) { step('пульт', function () { onToggle(e); }); };
            Lampa.Controller.listener.follow('toggle', S.toggleFollow);
            if (Lampa.Storage && Lampa.Storage.listener && fn(Lampa.Storage.listener, 'follow')) {
                S.storeFollow = function (e) {
                    if (e && e.name === 'light_version') bodyClass('bs-stream-lite', lite());   // экраны ядро перестроит само (refresh)
                    if (e && /^(menu_always|animation|mask|light_version|interface_size|glass_style|black_style|advanced_animation|keyboard_type|card_interfice_poster|card_interfice_cover|glass_opacity)$/.test(e.name)) setTimeout(function () { step('полоса', rail); }, 0);
                };
                Lampa.Storage.listener.follow('change', S.storeFollow);
            }
            S.imgFollow = function (e) { try { onImg(e); } catch (x) {} };
            try { wrapSearch(Lampa); } catch (x) {}          // «Стрим» включили без перезапуска — источники плагинов, что придут позже
            // «Поиск» из всего меню Lampa («Ещё») — свой экран поиска (ядро разрешает отменить пункт: abort)
            S.menuFollow = function (e) { step('поиск', function () { onMenu(e); }); };
            Lampa.Listener.follow('menu', S.menuFollow);
            if (Lampa.Settings && Lampa.Settings.listener && fn(Lampa.Settings.listener, 'follow')) {
                S.setFollow = function (e) { step('настройки', function () { onSettings(e); }); };
                Lampa.Settings.listener.follow('open', S.setFollow);
            }
            // значок поиска в шапке Lampa (на экранах, где шапка есть) — тоже свой экран
            S.headFollow = function (e) { try { secWantDrop(); if (okGuard(e)) return; onEnter(e); onHeadSearch(e); } catch (x) { log('поиск:', x && x.message); } };
            if (fn(document, 'addEventListener')) document.addEventListener('hover:enter', S.headFollow, true);
            if (fn(document, 'addEventListener')) { document.addEventListener('error', S.imgFollow, true); document.addEventListener('load', S.imgFollow, true); }
            S.keyDown = function (e) {
                var t = Date.now(), rep = !!(e && e.repeat) || t - (S.keyAt || 0) < KEY_REP_MS;
                S.keyAt = t;
                if (rep !== !!S.keyRep) { S.keyRep = rep; bodyClass('bs-keyrep', rep); }
                var code = e ? e.keyCode || e.which || 0 : 0;
                // «Назад»: повтор зажатой кнопки и дребезг сразу после смены экрана не уводят дальше одного экрана (15-topnav.js)
                if (e && BACK_DROP_KEYS.indexOf(code) >= 0 && !backTyping(e.target) && backGuardOn('drop')) {
                    if (backKeyDrop(code, e.repeat, t - (S.backAt || 0), (S.actAt || 0) >= (S.backAt || 0) && !!S.backAt)) {
                        try { e.preventDefault(); } catch (x) {}
                        if (fn(e, 'stopImmediatePropagation')) e.stopImmediatePropagation(); else if (fn(e, 'stopPropagation')) e.stopPropagation();
                        return;
                    }
                    S.backAt = t;
                }
                // зажатое «влево» доезжает до первой карточки ряда и останавливается; левая полоса — отдельным нажатием
                if (rep && (code === 37 || code === 4)) { try { if (firstInRow() && e) { e.preventDefault(); if (fn(e, 'stopImmediatePropagation')) { e.stopImmediatePropagation(); return; } } } catch (x) {} }
                // Общее нажатие для вида и верхнего меню: один capture-слушатель пульта.
                if (TN.on) { try { topKey(e, code); } catch (x) { log('меню сверху:', x && x.message); } }
            };
            S.keyUp = function (e) {
                if (S.keyRep) { S.keyRep = false; bodyClass('bs-keyrep', false); }
                // ОК с пульта: ядро нажмёт его сейчас же (okGuard). Метка нужна только в окне после открытия карточки — иначе
                // okGuard её не смотрит, и таймер в каждом отпускании ОК (смена вкладки, ряды) ни к чему
                var at = S.fullAt || 0;
                if (e && at && Date.now() - at < OK_GUARD_MS && OK_KEYS.indexOf(e.keyCode || e.which || 0) >= 0) {
                    S.okReal = true;
                    setTimeout(function () { S.okReal = false; }, 0);
                }
            };
            if (fn(document, 'addEventListener')) { document.addEventListener('keydown', S.keyDown, true); document.addEventListener('keyup', S.keyUp, true); }
            addCss();
            bodyClass('bs-stream', true);
            bodyClass('bs-stream-lite', lite());
            S.on = true;
            registerAll();
            try { svcMigrate(); } catch (e) { log('сервисы: перенос', e && e.message); }
            homeMain();
            topStart();                                  // меню сверху вместо полосы (15-topnav.js)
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
        try { if (S.lineFollow) L.Listener.remove('line', S.lineFollow); } catch (e) {}
        try { if (S.favFollow) L.Listener.remove('state:changed', S.favFollow); } catch (e) {}
        try { if (S.watchFollow) L.Listener.remove('bs_watch', S.watchFollow); } catch (e) {}
        try { if (S.appFollow) L.Listener.remove('app', S.appFollow); } catch (e) {}
        try { if (S.menuFollow) L.Listener.remove('menu', S.menuFollow); } catch (e) {}
        try { if (S.setFollow) L.Settings.listener.remove('open', S.setFollow); } catch (e) {}
        try { if (S.headFollow) document.removeEventListener('hover:enter', S.headFollow, true); } catch (e) {}
        try { if (S.toggleFollow) L.Controller.listener.remove('toggle', S.toggleFollow); } catch (e) {}
        try { if (S.storeFollow) L.Storage.listener.remove('change', S.storeFollow); } catch (e) {}
        try { if (S.imgFollow) { document.removeEventListener('error', S.imgFollow, true); document.removeEventListener('load', S.imgFollow, true); } } catch (e) {}
        try { if (S.keyDown) { document.removeEventListener('keydown', S.keyDown, true); document.removeEventListener('keyup', S.keyUp, true); } } catch (e) {}
        S.keyDown = S.keyUp = null;
        artOff();
        S.keyRep = S.okReal = false;
        try { tabGhostDrop(true); } catch (e) {}                 // снимок прежней главной (смена вкладки) — убрать сразу
        bodyClass('bs-keyrep', false);
        S.follow = S.fullFollow = S.lineFollow = S.watchFollow = S.appFollow = S.toggleFollow = S.storeFollow = S.imgFollow = S.menuFollow = S.headFollow = S.setFollow = null;
        S.apps = false;
        clearTimeout(S.railT);
        clearTimeout(S.stuckT);
        freeLogoImgs();
        var was = S.on;
        S.on = false;
        VOTES = {}; VOTES_OLD = {}; VOTES_N = 0;                                 // и ссылки на плашки рейтинга (voteBadge)
        removeRows();
        unHomeMain();
        try { var src = L.Api && L.Api.sources; if (src && src[NP] && src[NP].bsStream) delete src[NP]; if (src && src[SVC_SRC] && src[SVC_SRC].bsStream) delete src[SVC_SRC]; if (src && src[TOP_ALL] && src[TOP_ALL].bsStream) delete src[TOP_ALL]; } catch (e) {}
        svcPickClose();
        try { svcPreDrop(true); if (S.svcStoreT) svcStoreSave(); } catch (e) {}   // загруженное заранее — отпустить; память рядов — дописать
        S.svcCache = S.svcStore = S.svcFly = S.svcFresh = null;
        S.ttlQ = S.topAll = S.topAllKeys = S.pillBack = null;     // телефонные логотипы топа, весь топ, возврат на «Ещё»
        S.ttlRun = false;
        bodyClass('bs-pill-on', false);
        S.pillShade = false;
        try { svcForget(); } catch (e) {}                        // источника вкладки сервиса больше нет — и в сохранённом экране
        unFull();
        unCategory();
        pillWordsBack();
        try { unrailIcons(); $('.menu [data-action^="bs_stream_"]').remove(); $('.menu .bs-sn').removeClass('bs-sn bs-sn--on ' + snClasses()); } catch (e) {}
        bodyClass('bs-stream', false);
        bodyClass('bs-stream-lite', false);
        bodyClass('bs-stream-home', false);
        bodyClass('bs-stream-nohead', false);
        pageClass('');
        bodyClass('bs-stream-list', false);
        bodyClass('bs-stream-cont', false);
        railAll(false);
        bodyClass('bs-stream-cat', false);
        S.home = false;
        topStop();
        if (was || $('body').hasClass('bs-stream-rail')) unrail();
        removeCss();
        frame(collectionFocusCss);
    }
    function fallback(why) {
        log('вид Lampa:', why || 'ошибка');
        disable();
        S.failed = true;
        return false;
    }
    function isOn() { return S.on; }

