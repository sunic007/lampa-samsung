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

    /* ---------- полоса слева: меню Lampa ---------- */

    var ICONS = {
        apps: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="2"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2" fill="currentColor"/></svg>',
        search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>',
        np: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3c3 4 6 6 6 10a6 6 0 0 1-12 0c0-3 2-5 3-6 0 2 1 3 2 3 0-3 0-5 1-7z"/></svg>',
        list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14"/></svg>',
        cont: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M10 8.5v7l5.5-3.5z"/></svg>',
        more: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
        play: '<svg viewBox="0 0 24 24"><path d="M6 4l14 8-14 8z" fill="currentColor"/></svg>',
        plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 5v14M5 12h14"/></svg>',
        check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
        info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/></svg>',
        like: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M7 11v9H4v-9zM7 11l4-8c2 0 3 1 3 3v3h5c1 0 2 1 2 2l-2 7c0 1-1 2-2 2H7"/></svg>',
        film: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M10 9.5v5l4-2.5z"/></svg>',
        eps: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 6h16M4 12h16M4 18h10"/></svg>',
        // вид B: значок в кружке — «Смотреть»/«Продолжить» и «Все серии» сериала
        cplay: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="10"/><path d="M10 8l6 4-6 4z" fill="currentColor"/></svg>',
        ceps: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="10"/><path d="M8 8.5h8M8 12h8M8 15.5h8"/></svg>',
        clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
        mic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>',
        // «Главная» наверху карточки (40-card.js homeBtn) и «Хронологии» (bschrono.js)
        home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="M3 11.5L12 4l9 7.5"/><path d="M5.5 10v10h5v-6h3v6h5V10"/></svg>'
    };
    // порядок полосы: [data-action, свой пункт: название, значок, действие]; без названия, но со значком — пункт другого
    // модуля со своим значком на полосе. «Турецкие сериалы» (bs_turk, bsmenu.js) на полосе больше нет (владелец 2026-12-03):
    // они — подборка в «Мои сервисы» (вкладка главной); в меню «Как в Lampa» пункт остаётся, его настройка — в «Интерфейс»
    var RAIL = [
        ['bs_stream_apps', 'Sunic Apps', 'apps', function () { openApps(); }],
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
                have = M.addButton(ICONS[r[2]], r[1], r[3]);
                if (have && have.attr) have.attr('data-action', r[0]);
            }
            if (have && have.length) {
                have.addClass('bs-sn bs-sn-' + i);
                if (!r[1] && r[2]) railIcon(have[0], ICONS[r[2]]);
            }
        }
    }
    /** Значок чужого пункта на полосе — свой; прежний вернёт unrailIcons(), когда «Стрим» выключат. */
    function railIcon(el, svg) {
        var ico = el && fn(el, 'querySelector') ? el.querySelector('.menu__ico') : null;
        if (!ico || typeof ico.bsIco === 'string') return;
        ico.bsIco = ico.innerHTML;
        ico.innerHTML = svg;
    }
    function unrailIcons() {
        $('.menu .bs-sn').each(function () {
            var ico = fn(this, 'querySelector') ? this.querySelector('.menu__ico') : null;
            if (ico && typeof ico.bsIco === 'string') { ico.innerHTML = ico.bsIco; ico.bsIco = null; }
        });
    }
    /** Полоса видна всегда (класс menu--always — как настройка Lampa «Всегда показывать левое меню»; саму настройку не
     *  трогаем). Только на ТВ-экране: на телефоне меню Lampa — своё окно, а без полосы нужны и шапка Lampa, и всё меню
     *  (класс bs-stream-rail — от него зависят и стили «без шапки» и узкого меню). */
    function rail() {
        if (!S.on) return;
        var tv = true;
        try { if (Lampa.Platform && fn(Lampa.Platform, 'screen')) tv = !!Lampa.Platform.screen('tv'); } catch (e) {}
        // телефон / планшет (сенсор или узкий экран, как phoneLook): меню сверху тоже (владелец 2026-12-16: на планшете и телефоне
        // меню не было — оно выключалось здесь как «не ТВ»). Браузер на компьютере — как было.
        // порог — тот же, что у phoneLook (до 1280 px): планшет 1024×768 не должен остаться без меню (2026-12-18)
        if (!tv && !phoneLook() && !desktopHome()) { if ($('body').hasClass('bs-stream-rail')) unrail(); topOff(); return; }
        if (topRail()) return;                                            // меню сверху вместо полосы (15-topnav.js)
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
    /** Всё меню Lampa в полосе («Ещё») показать / свернуть. Свернули — прокрутку полосы в начало: ядро прокручивает меню
     *  к пункту в фокусе, а после «Ещё» → раздел → Назад полосу никто не фокусирует — её значки оставались сдвинуты за
     *  верх экрана (тестер 2.4.22). Ядро считает сдвиг заново от пункта при каждом фокусе — своего счёта не держим. */
    function railAll(on) {
        // зовётся на каждую смену контроллера (и на каждом «вниз» по рядам): без $('body') и записи класса, если он тот же
        var was = !!document.body && hasCls(document.body, 'bs-stream-all');
        if (was === !!on) return;
        bodyClass('bs-stream-all', on);
        if (on) return;
        try {
            var b = document.querySelector('.wrap__left .scroll__body'), st = b && b.style;
            if (!st) return;
            if (st.transform) st.transform = 'translate3d(0px, 0px, 0px)';
            if (st.webkitTransform) st.webkitTransform = 'translate3d(0px, 0px, 0px)';
            if (st.marginTop) st.marginTop = '0px';
        } catch (e) {}
    }
    /** «Назад» в открытой полосе — закрыть её (пульт на экран), как у Netflix. В ядре «Назад» в меню — шаг назад по
     *  истории экранов, а на главной — ничего: полоса оставалась открытой (тестер 2.4.22). Без полосы — как в ядре. */
    function railBackHook() {
        try {
            var en = Lampa.Controller.enabled(), c = en && en.name === 'menu' ? en.controller : null;
            if (!c || c.bsBack || !fn(c, 'back')) return;
            c.bsBack = c.back;
            c.back = function () {
                // меню открыто кнопкой «Назад» из меню сверху, и ядро здесь спрашивает «Выйти?» (ТВ) — дальше как в Lampa
                if (S.on && $('body').hasClass('bs-stream-rail') && !topMenuOut()) { try { Lampa.Controller.toggle('content'); return; } catch (e) {} }
                return c.bsBack.apply(this, arguments);
            };
        } catch (e) {}
    }
    function more() {
        railAll(!$('body').hasClass('bs-stream-all'));
        try { Lampa.Controller.toggle('menu'); } catch (e) {}
    }
    /** Поиск Lampa открыли с полосы «Ещё» (всё меню) или значком шапки — экран поиска «Стрима» (только на ТВ с полосой:
     *  на телефоне — как в Lampa). «Во всех источниках Lampa» на нём открывает обычный поиск Lampa — его не трогаем. */
    function streamSearch() { return S.on && $('body').hasClass('bs-stream-rail'); }
    function onMenu(e) {
        if (!e || e.type !== 'action' || e.action !== 'search' || !fn(e, 'abort') || !streamSearch()) return;
        e.abort();
        railAll(false);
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
    /** «Sunic Apps» с полосы — настройки Lampa сразу на нашем разделе (loader.js BS_ROOT); Назад — снова на этот пункт
     *  полосы (и из подразделов: «Назад» подраздела ведёт в «Sunic Apps», а оттуда — на полосу). */
    var APPS = 'bs_apps';
    function openApps() {
        var C = Lampa.Controller, St = Lampa.Settings;
        S.apps = true;
        C.toggle('settings');
        if (St && fn(St, 'create')) St.create(APPS, { onBack: appsBack });
    }
    function appsBack() { leaveSettings('menu'); }
    /** Закрыть настройки, как их закрывает сама Lampa: уход с её контроллера 'settings' убирает панель (его gone). */
    function leaveSettings(to) {
        var C = Lampa.Controller;
        S.apps = false;
        try { C.toggle('settings'); } catch (e) {}
        C.toggle(to);
        try { if (Lampa.Activity && fn(Lampa.Activity, 'mixState')) Lampa.Activity.mixState(); } catch (e) {}
    }
    /** Раздел «Sunic Apps» открылся (и после подраздела): пока пришли с полосы — Назад на полосу; «Профиль» — первым. */
    function onSettings(e) {
        if (!S.on || !e || e.name !== APPS) return;
        if (S.apps && e.params && !e.params.onBack) e.params.onBack = appsBack;
        var b = e.body && fn(e.body, 'find') ? e.body.find('[data-name="bs_stream_profile"]') : null;
        if (b && b.length && b.prev().length) b.parent().prepend(b);
    }
    /** «Профиль» (раньше — пункт полосы): то же, что значок профиля в шапке Lampa (её на главной «Стрима» нет). */
    function profile() {
        leaveSettings(S.live || 'content');
        headAction('open--profile');
    }
    /** Назад на пункт полосы (тестировщик 2.4.19): экран, открытый с полосы, закрыли — фокус на том пункте, а не на
     *  «Смотреть» афиши. Помним на экране, с которого нажали (Activity.active()), — вернулись на него (событие ядра
     *  'archive' бывает только при «Назад») — меню ядра с фокусом на пункте. «Настройки» — панель, не экран: закрыли
     *  (пульт ушёл из settings*) — так же. «Sunic Apps» и «Ещё» возвращаются на полосу сами. */
    var RAIL_SELF = { bs_stream_apps: 1, bs_stream_more: 1 };
    function onEnter(e) {
        var t = e && e.target;
        if (!S.on || !t || !hasCls(document.body, 'bs-stream-rail')) return;   // без jQuery: зовут на каждый ОК
        var it = up(t, 'bs-sn'), a = it && up(it, 'menu') ? it.getAttribute('data-action') : '';
        if (!a || RAIL_SELF[a]) return;
        if (a === 'settings') { S.railSet = { el: it, armed: false }; return; }
        S.railSet = null;
        try { var cur = Lampa.Activity.active(); if (cur && typeof cur === 'object') cur.bsRailFrom = it; } catch (x) {}
    }
    /** Сам элемент или ближайший родитель с классом cls (без jQuery: ядро шлёт события и с не-jQuery целями). */
    function up(el, cls) {
        var re = new RegExp('(^|\\s)' + cls + '(\\s|$)');
        for (var i = 0; el && i < 8; i++, el = el.parentNode) if (el.className && re.test(String(el.className))) return el;
        return null;
    }
    function railFocus(el) {
        if (!el || !el.parentNode || !S.on) return;
        if (topRailFocus()) return;                                       // меню сверху: на пункт S (всё меню)
        var C = Lampa.Controller;
        C.toggle('menu');
        if (fn(C, 'collectionFocus')) C.collectionFocus(el, up(el, 'menu') || el.parentNode);
    }
    function railReturn(o) {
        var el = o && o.bsRailFrom;
        if (!el) return;
        o.bsRailFrom = null;
        setTimeout(function () { try { if (Lampa.Activity.active() === o) railFocus(el); } catch (x) {} }, 0);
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
            else if (o.component === 'bs_turk' || o.component === 'bs_turk_grid') a = 'main';   // раздел открывают с вкладки главной
        }
        try { $('.menu .bs-sn--on').removeClass('bs-sn--on'); if (a) $('.menu .menu__item[data-action="' + a + '"]').addClass('bs-sn--on'); } catch (e) {}
    }

    /** Контроллеры экранов и полосы — туда фокус можно вернуть. Окна поверх экрана (выбор профиля, Select, настройки,
     *  клавиатура…) закрываются сами — возвращать фокус в них нельзя: окно уже закрыто, пульт застревает. */
    var LIVE = { content: 1, items_line: 1, full_start: 1, menu: 1, bs_stream_bill: 1, bs_stream_tabs: 1 };
    function onToggle(e) {
        var name = e && e.name;
        if (!S.on || !name) return;
        if (name !== 'items_line') pillShade(false);                     // фокус ушёл с рядов — тень меню снова полная
        if (topTake(name)) return;                                        // меню сверху (15-topnav.js): «влево» в полосу, вверх в шапку
        // на главной шапки Lampa нет (как у Netflix): вверх с края — остаёмся, где были; окно поверх экрана ядро закрывает
        // уходом в шапку (настройки, выбор профиля) — её здесь нет: на экран, где был фокус до окна (а не в окно)
        if (name === 'head' && $('body').hasClass('bs-stream-nohead') && $('body').hasClass('bs-stream-rail') && S.prev && S.prev !== 'head') {
            var back = LIVE[S.prev] ? S.prev : S.live || 'content';
            setTimeout(function () { try { Lampa.Controller.toggle(back); } catch (x) {} }, 0);
            return;
        }
        if (S.railSet) {                                                  // «Настройки» с полосы: открылись — закрылись
            if (/^settings/.test(name)) S.railSet.armed = true;
            else if (name !== 'menu') {
                var rs = S.railSet;
                S.railSet = null;
                if (rs.armed) { setTimeout(function () { try { railFocus(rs.el); } catch (x) {} }, 0); return; }
            }
        }
        if (name !== 'menu') railAll(false);
        else railBackHook();
        if (name === 'content') stuckCheck();
        if (LIVE[name]) S.apps = false;                                   // настройки закрыли не через Назад
        if (name === 'full_start') restoreFull();
        if (LIVE[name] && name !== 'menu') S.live = name;
        S.prev = name;
    }
    /** Пульт на заглушке ядра: ActivitySlide.start ставит невидимый 'content' без кнопок (работает только «влево» — в меню)
     *  до того, как экран возьмёт пульт. Окно, закрывшееся уже после «Назад» (загрузка ссылки, реклама перед видео),
     *  возвращает пульт в 'content' — а это снова заглушка: на карточке и в поиске пульт «не работает» (владелец
     *  2026-12-02). Осталось так через 0,6 с — механизм ядра (как Status.onComplite): activity.toggle(), экран снова берёт
     *  пульт. Только наши экраны и экраны Lampa в виде «Стрима»; не чаще раза в 3 с на экран; при загрузке — нет. */
    // actor, bookmarks — экраны ядра в новом виде (2.4.19); экраны источников (плагины) не трогаем: их toggle может искать заново
    var RESUME = { main: 1, full: 1, category: 1, category_full: 1, actor: 1, favorite: 1, bookmarks: 1, bs_continue: 1, bs_stream_search: 1, bs_stream_episodes: 1, bs_stream_source: 1, bs_chrono: 1 };
    function stuckCheck() {
        var C = Lampa.Controller, en = C.enabled(), ctrl = en && en.controller;
        // заглушка ActivitySlide: invisible, без link и без down; у Base ядра (category_full, favorite) invisible тоже, но есть link/down
        if (!ctrl || !ctrl.invisible || ctrl.link || typeof ctrl.down === 'function') return;
        clearTimeout(S.stuckT);
        S.stuckT = setTimeout(function () {
            try {
                var a = Lampa.Activity.active(), act = a && a.activity;
                if (!S.on || C.enabled().controller !== ctrl || !act || !RESUME[a.component] || !act.is_started || !fn(act, 'toggle')) return;
                if (act.bsResumeAt && Date.now() - act.bsResumeAt < 3000) return;
                if ($(act.render()).hasClass('activity--load') || $('body').hasClass('settings--open')) return;
                try { if (Lampa.Player.opened()) return; } catch (x) {}
                act.bsResumeAt = Date.now();
                log('пульт на заглушке — экран снова берёт пульт:', a.component);
                act.toggle();
            } catch (x) { log('пульт:', x && x.message); }
        }, 600);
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
            if (b) {
                cont.bsPressed = null;
                if (b.parentNode === cont) return Lampa.Controller.collectionFocus(b, cont);
                if (st && st.contains(b)) return Lampa.Controller.collectionFocus(b, st);   // чип источника — под рядом кнопок
            }
            // Фокус ядра встал на спрятанную кнопку (тестер 2.4.22: «Продолжить просмотр» → ОК на сериале → экран источника →
            // Назад: карточка открыта под источником, человек на ней ещё не был — ядро берёт свою первую кнопку «Источники»,
            // а она в «Стриме» спрятана: фокуса не видно). Тогда — на главную кнопку карточки.
            var f = st ? $(st).find('.selector.focus')[0] : null;
            if (!st || !st.bsFull || (f && shown(f))) return;                  // bsFull — карточка уже оформлена (fullPage)
            var main = null, pick = ['.bs-sf-play', '.full-start-new__buttons .bs-watch.selector', '.full-start-new__buttons .selector'], i, j, all;
            for (i = 0; i < pick.length && !main; i++) { all = $(st).find(pick[i]); for (j = 0; j < all.length && !main; j++) if (shown(all[j])) main = all[j]; }
            if (main) Lampa.Controller.collectionFocus(main, st);
        } catch (e) {}
    }
    /** Элемент виден (занимает место на экране). */
    function shown(el) { return !!el && !!(el.offsetWidth || el.offsetHeight); }

    /** Один шаг обработчика: упал — только журнал «BS stream <шаг>: …», остальные шаги и весь «Стрим» работают дальше
     *  (раньше любая ошибка выключала «Стрим» целиком до перезапуска, хотя главная уже была нарисована). */
    function step(name, f) {
        try { f(); return true; } catch (x) { log(name + ':', (x && x.message) || String(x)); return false; }
    }
    function onActivity(e) {
        if (!e || !S.on) return;
        watchActivity(e);
        var o = e.object || {}, c = e.component;
        if (c === 'full' && e.type === 'init') { S.fullAt = Date.now(); S.okReal = false; }   // двойной ОК: okGuard (00-core.js); окно — от создания карточки; ОК, открывший её, уже сработал
        if (e.type === 'init') {
            S.live = '';                                           // новый экран: его контроллер ещё не включался
            step('вкладки раздела', function () { secMark(o); });   // экран открыт с вкладки раздела — пометить (20-data-services.js)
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
            if (c === 'category_full' && o.source === TOP_ALL) step('топ: все', function () { topAllUse(o.activity && o.activity.component); });
            if (c === 'category' || c === 'actor') step('категория', function () { category(o.activity && o.activity.component); });
            if (c === 'favorite' && o.type === 'book' && o.bs_stream) step('мой список', function () { listEmpty(o.activity && o.activity.component); });
            if (c === 'main' && o.source === MINE) step('моё', function () { mineEmptyUse(o.activity && o.activity.component); });
        }
        if (e.type === 'archive') step('полоса', function () { railReturn(o); });
        if (e.type === 'destroy' && SB.act === o) step('вкладки раздела', secBarOff);
        if (e.type === 'start') {
            step('ряд: ещё', function () { pillStart(o); });
            step('серия', function () { episodeLeft(o); });
            if (c === 'full') step('карточка', function () { refull(o); });
            if (c === 'full') step('карточка: серия', function () { playRefresh(o); });
            // «Мой список» с полосы и «Продолжить просмотр» (bsstyle.js) — сетка Lampa в виде «Стрима»
            var cont = c === 'bs_continue', list = cont || (c === 'favorite' && o.type === 'book' && !!o.bs_stream), cat = c === 'category' || c === 'category_full' || c === 'actor';
            var page = list || cat ? '' : pageKind(c);                // прочие экраны (2.4.19): источники, закладки, история…
            step('классы', function () {
                bodyClass('bs-stream-home', c === 'main');
                bodyClass('bs-stream-list', list);
                bodyClass('bs-stream-cont', cont);
                bodyClass('bs-stream-cat', cat);
                pageClass(page);
                bodyClass('bs-stream-nohead', NOHEAD.hasOwnProperty(c) || list || cat || !!page);
            });
            if (cat) step('заголовок', function () { catTitle(o); });
            if (page && page !== 'bare') step('заголовок', function () { pageTitle(o, c); });
            step('слой', function () { if (Lampa.Layer && fn(Lampa.Layer, 'update')) Lampa.Layer.update(); });
            step('полоса', function () { railItems(); railMark(o); });
            step('меню сверху', function () { topScreen(o); });
            step('вкладки раздела', function () { secBarSync(o); });
        }
    }

    /** Пустой «Мой список» (тестировщик 2.4.19): вместо «Ваше избранное / Добавляйте в избранное…» ядра — по-простому. Модуль
     *  сразу за Router ядра (он ставит текст в onEmpty), до Empty (рисует по params.empty). */
    var LIST_EMPTY = { title: 'Мой список пуст', descr: 'Добавляйте фильмы и сериалы значком закладки на карточке' };
    function listEmpty(comp) {
        if (!comp || !fn(comp, 'use') || comp.__bsEmpty) return;
        comp.__bsEmpty = true;
        comp.use({
            onEmpty: function () {
                if (!S.on) return;
                var p = this.params && this.params.empty;
                if (p) { p.title = LIST_EMPTY.title; p.descr = LIST_EMPTY.descr; }
            }
        }, 1);
    }
    /** Кнопка ядра «Еще» в заголовке ряда — словом «Все», как у «Топ 10» (визуальный проход 2026-12-18: два слова для одного
     *  действия «открыть весь ряд»). Только текст; «Стрим» выключили — слово ядра обратно (pillWordsBack). */
    var PILL_WORD = 'Все';
    function pillWord(e) {
        if (!S.on || !e || !e.line || (e.type !== 'create' && e.type !== 'visible')) return;
        var h = e.line.html, m = h && h.querySelector ? h.querySelector('.items-line__head .items-line__more') : null;
        if (!m || hasCls(m, 'bs-top-all') || m.bsWord !== undefined) return;
        m.bsWord = m.textContent;
        $(m).addClass('bs-more-w');
        m.textContent = PILL_WORD;
    }
    function pillWordsBack() {
        var roots = [$('body')];                                   // и экраны в истории (их нет в документе)
        try { (Lampa.Activity.all() || []).forEach(function (a) { if (a && a.activity && fn(a.activity, 'render')) roots.push($(a.activity.render())); }); } catch (e) {}
        roots.forEach(function (r) {
            try { r.find('.bs-more-w').each(function () { if (this.bsWord !== undefined) { this.textContent = this.bsWord; this.bsWord = undefined; } }).removeClass('bs-more-w'); } catch (e) {}
        });
    }
    /** Заглушка на месте постера: значок и название (видна с классом bs-img-fail). */
    /*  Заглушка ставится каждой карточке ряда, а ряд ядро строит целиком в одной задаче: разбор значка SVG (innerHTML) на
     *  каждую карточку — заметная доля своего на нажатие «вниз» (замер «плавно» 2.4.25). Значок разбираем один раз,
     *  карточкам — копия (cloneNode). */
    function placeholder(view, text) {
        if (!view || view.querySelector('.bs-ph')) return;
        // У широкого кадра название уже написано под изображением. Ему нужен только значок.
        var ph, im = view.querySelector('.card__img');
        if (text === null) ph = div('bs-ph bs-ph--wide');
        else if (S.phTpl) ph = S.phTpl.cloneNode(true);
        else {
            ph = div('bs-ph');
            ph.innerHTML = ICONS.film;
            div('bs-ph__t', ph, '');
            if (fn(ph, 'cloneNode')) S.phTpl = ph.cloneNode(true);
        }
        if (text !== null && ph.lastChild) ph.lastChild.textContent = okText(text);
        view.insertBefore(ph, im ? im.nextSibling : view.firstChild);     // значки и рейтинг Lampa — поверх
    }
    /** Название карточки — всегда текстом, без логотипа-картинки (владелец 2026-12-28: «логотип вообще убери, он его шатает
     *  туда-сюда»: сначала крупное название, потом логотип — и оно уменьшалось). Картинки, которые кладут в название ядро или
     *  плагины, прячет CSS; если текст они убрали (заменили картинкой) — возвращаем название своей строкой bs-sf__tname. */
    function titleText(ti) {
        if (!ti) return;
        var tn = null, c;
        for (c = ti.firstChild; c && !tn; c = c.nextSibling) if (/(^|\s)bs-sf__tname(\s|$)/.test(c.className || '')) tn = c;
        var other = String(ti.textContent || '').replace(tn ? String(tn.textContent || '') : '', '');   // текст, кроме своей строки
        if ($.trim(other)) { if (tn) ti.removeChild(tn); return; }        // текст ядра на месте — своей строки не надо
        var name = $.trim(String(ti.bsName || ''));
        if (!tn && name) span(ti, name, 'bs-sf__tname');
    }
    /** Следит за названием карточки: ядро или плагин меняют его (картинка вместо текста) — текст вернётся до отрисовки кадра. */
    function titleWatch(ti) {
        if (!ti || ti.bsMo || typeof window.MutationObserver !== 'function') return;
        ti.bsMo = new window.MutationObserver(function () { if (S.on && $(ti).closest('.bs-sf').length) titleText(ti); });
        ti.bsMo.observe(ti, { childList: true, subtree: true, characterData: true });
    }
    /** Постер не загрузился (или ядро поставило свою «битую» картинку с адресом) — заглушка с названием, на любом экране
     *  «Стрима» (главная, «Мой список», «Продолжить просмотр»). Событие картинок не всплывает — ловим на погружении. */
    function onImg(e) {
        var t = e && e.target;
        // картинка в названии карточки (логотип ядра или плагина) спрятана CSS — название остаётся текстом (запас без MutationObserver)
        if (S.on && t && t.tagName === 'IMG' && e.type === 'load' && t.parentNode && /(^|\s)full-start-new__title(\s|$)/.test(t.parentNode.className || '')) {
            titleText(t.parentNode);
            return;
        }
        if (!S.on || !t || t.tagName !== 'IMG' || !/(^|\s)card__img(\s|$)/.test(t.className || '') || !t.parentNode) return;
        var view = t.parentNode, bad = e.type === 'error' || /img_broken\.svg/.test(t.src || '');
        if (bad) {
            var c = view.parentNode, ti = c && c.querySelector ? c.querySelector('.card__title') : null;
            placeholder(view, ti ? ti.textContent : '');
        }
        // каждая загрузка постера — сюда (ряд ядро строит целиком): класс трогаем, только если он меняется, без jQuery
        if (hasCls(view, 'bs-img-fail') !== bad) $(view).toggleClass('bs-img-fail', bad);
    }

    /* ---------- меню сверху (задача 19, владелец 2026-12-04 «да, делай»; _docs/google-tv-study.md, макеты C:\tztmp\mock19) ----------
     *  В «Стриме» на ТВ вместо полосы слева — одна строка сверху: [S] · [поиск] · Для вас · Фильмы · Сериалы · Мультики ·
     *  Турецкие · Моё … справа [настройки] · часы. S — всё прежнее меню Lampa (в нём первым «Sunic Apps» — наш раздел
     *  настроек, «Новое и популярное», «Мой список», все пункты Lampa и плагинов), поиск — экран поиска «Стрима»,
     *  настройки — настройки Lampa. Выбранный раздел — светлый текст с полоской снизу, в фокусе — белая «таблетка».
     *  Пульт: вверх с верхнего ряда экрана — в меню (на выбранный раздел); влево / вправо — по меню; ОК — открыть (фокус
     *  остаётся в меню, как в Google TV); вниз — обратно на экран, туда, где был фокус; «Назад» с экрана — в меню,
     *  «Назад» в меню — как в Lampa (назад / выход). Фокус ушёл в ряды ниже афиши — меню уезжает вверх и гаснет (200 мс,
     *  только transform / opacity; слабый ТВ — сразу), вернулся на афишу или в меню — снова видно.
     *  Полоса остаётся запасным видом: localStorage bs_stream_topnav = 'false' (выключатель на случай поломки).
     *  Разделы — экраны Lampa: «Фильмы» / «Сериалы» / «Мультики» — category ядра (как пункты меню Lampa), «Турецкие» —
     *  bs_turk, «Моё» — главная со своим источником MINE (продолжить, мой список, история). Раздел, открытый из меню,
     *  заменяет предыдущий раздел (Activity.replace), а не копится в истории: «Назад» из раздела — на «Для вас». */
    var TOP = 'bs_stream_top', MINE = 'bs_stream_mine', TOP_ID = 'bs-tn', TOP_KEY = 'bs_stream_topnav';
    // шестерёнка (рисунок Feather Icons «settings», MIT): прежний значок — круг с лучами — был похож на солнце (владелец 2026-12-24)
    var TOP_GEAR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>';
    // [ключ, подпись, значок, что сказать голосом / подсказка]
    var TOP_ITEMS = [['apps', 'S', '', 'Sunic Apps и всё меню'], ['search', '', 'search', 'Поиск'], ['home', 'Для вас'], ['movie', 'Фильмы'],
        ['tv', 'Сериалы'], ['kids', 'Мультики'], ['turk', 'Турецкие'], ['mine', 'Моё'], ['look', '', 'look', 'Вид главной: включить классический'],
        ['set', '', 'gear', 'Настройки']];
    // «Классический» (issue #27, Telegram 2026-12-23: «прям на главном экране где то в углу менять тему»): справа, перед
    // настройками, — вправо с последнего раздела; только на главной («Для вас», вкладки сервисов) и если не выключен
    // (Sunic Apps → Интерфейс → Кнопка смены вида, bs_look_btn). ОК — BSLook.toggle(): тот же путь, что «Стиль главной».
    var TOP_LOOK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="3" y="3.5" width="18" height="9" rx="1.5"/><rect x="3" y="15.5" width="4.6" height="5" rx="1"/><rect x="9.7" y="15.5" width="4.6" height="5" rx="1"/><rect x="16.4" y="15.5" width="4.6" height="5" rx="1"/></svg>';
    // экраны с меню сверху (те, где была полоса и которые открываются из меню)
    var TOP_SCREENS = { main: 1, category: 1, category_full: 1, bs_turk: 1, bs_turk_grid: 1, favorite: 1, bs_continue: 1 };
    // пульт у экрана (не у окна поверх него): отсюда вверх / «Назад» ведут в меню
    var TOP_LIVE = { content: 1, items_line: 1, bs_stream_bill: 1, bs_stream_tabs: 1, bs_stream_sectabs: 1 };
    var BACK_KEYS = [8, 27, 461, 10009, 88];
    var TN = { on: false, el: null, items: {}, shown: false, cur: '', want: '', prev: '', going: false, fromMenu: false, set: null, foc: null,
        hidden: false, clockT: 0, focF: null, back: null };

    /* Шапка Lampa до первого экрана (ядро 3.5.4: заставка гаснет сразу — 0 мс + 250 мс вместо 1000 + 500). Меню сверху прячет
     * .head только классом bs-tn-on, а его ставит первый экран; до него на миг видна шапка ядра (логотип, поиск, колокольчик,
     * профиль). Выбран «Стрим» с меню сверху — прячем шапку сразу при загрузке модуля (класс на html и свой маленький стиль:
     * стили модуля ставятся только при включении). Снимается на первом экране (topScreen), при выключении меню (topOff) и
     * через 30 с на всякий случай. Классический вид, настройки и «Назад» не трогает: класса там нет. */
    var BOOT_CLS = 'bs-tn-boot', BOOT_CSS_ID = 'bs-tn-boot-css';
    function bootOn() {
        try {
            var d = document.documentElement, v = lsGet('bs_home_style'), st;
            if (v && v.charAt(0) === '"') v = v.slice(1, -1);              // Lampa.Storage может записать строку в кавычках
            if (!d || v !== 'stream' || lsGet(TOP_KEY) === 'false') return;
            if (!document.getElementById(BOOT_CSS_ID)) {
                st = document.createElement('style');
                st.id = BOOT_CSS_ID;
                st.type = 'text/css';
                st.appendChild(document.createTextNode('html.' + BOOT_CLS + ' .head{display:none}'));
                (document.head || document.getElementsByTagName('head')[0] || d).appendChild(st);
            }
            if (!hasCls(d, BOOT_CLS)) d.className = (d.className ? d.className + ' ' : '') + BOOT_CLS;
            clearTimeout(TN.bootT);
            TN.bootT = setTimeout(bootOff, 30000);
        } catch (e) {}
    }
    function bootOff() {
        try {
            clearTimeout(TN.bootT);
            TN.bootT = 0;
            var d = document.documentElement, st = document.getElementById(BOOT_CSS_ID);
            if (d && hasCls(d, BOOT_CLS)) d.className = (' ' + d.className + ' ').replace(' ' + BOOT_CLS + ' ', ' ').replace(/^\s+|\s+$/g, '');
            if (st && st.parentNode) st.parentNode.removeChild(st);
        } catch (e) {}
    }
    bootOn();

    /** Меню сверху нужно: «Стрим» включён и его не выключили запасным ключом. */
    function topWanted() { return S.on && lsGet(TOP_KEY) !== 'false'; }
    // Platform.screen('tv') also matches desktop browsers; use the device detector instead.
    function desktopHome() {
        try {
            return window.innerWidth > 1024 && window.BSDevice && fn(BSDevice, 'tv') && !BSDevice.tv() &&
                !hasCls(document.body, 'true--mobile') && !hasCls(document.body, 'touch-device') &&
                window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
        } catch (e) { return false; }
    }
    function later(f) { setTimeout(function () { try { f(); } catch (e) { log('меню сверху:', e && e.message); } }, 0); }
    function hasCls(el, c) { return !!el && (' ' + (el.className || '') + ' ').indexOf(' ' + c + ' ') >= 0; }

    /** Из rail(): на ТВ вместо полосы — меню сверху. true — сделано (полосу не ставить). */
    function topRail() {
        if (!topWanted()) { if (TN.on) topOff(); return false; }
        var b = $('body');
        // menu--always — как у полосы: ядро (frameUpdate, .layer--width) вычитает ширину левого меню из ширины экрана; меню
        // Lampa здесь — невидимая полоска 1,8em (поле слева: экран от 96 px при 1920), всё меню (S) — поверх экрана
        if (!TN.on || !b.hasClass('bs-stream-top') || !b.hasClass('bs-stream-rail') || !b.hasClass('menu--always')) {
            b.addClass('menu--always bs-stream-rail bs-stream-top');
            TN.on = true;
            topBuild();
            try { topScreen(Lampa.Activity.active()); } catch (e) {}
            try { secBarSync(Lampa.Activity.active()); } catch (e) {}   // «Стрим» включили снова на экране раздела — строка тоже
            layer();
        }
        return true;
    }
    /** Меню сверху убрать (не ТВ, «Стрим» выключили, выключатель): классы и сама строка. */
    function topOff() {
        bootOff();                                                 // шапку Lampa до первого экрана больше не прячем
        TN.on = false;
        TN.shown = false;
        clearTimeout(TN.clockT);
        secWant('', null);
        secBarOff();                                               // строка вкладок экрана раздела — только с меню сверху
        bodyClass('bs-stream-top', false);
        bodyClass('bs-tn-on', false);
        bodyClass('bs-tn-sec', false);
        bodyClass('bs-tn-hide', false);
        bodyClass('bs-tn-focus', false);
        bodyClass('bs-tn-short', false);
        bodyClass('bs-tn-pc', false);
        bodyClass('bs-tn-web', false);
        TN.short = false;
        TN.hidden = false;                                         // класс сняли — и отметку (иначе при включении меню не уедет)
        if (TN.el && TN.el.parentNode) TN.el.parentNode.removeChild(TN.el);
        if (TN.reserveStyle && TN.reserveStyle.parentNode) TN.reserveStyle.parentNode.removeChild(TN.reserveStyle);
        TN.reserveStyle = null;
        if (TN.noticeStyle && TN.noticeStyle.parentNode) TN.noticeStyle.parentNode.removeChild(TN.noticeStyle);
        TN.noticeStyle = null;
        if (TN.noticeObs) { try { TN.noticeObs.disconnect(); } catch (e) {} TN.noticeObs = null; }
        TN.el = null;
        TN.items = {};
    }
    /** Строка меню: один раз на включение. */
    function topBuild() {
        if (TN.el && TN.el.parentNode) return TN.el;
        if (!TN.tabBound) { document.addEventListener('keydown', topTab, true); TN.tabBound = true; }
        // телефон / планшет (phoneLook): строка меню шире экрана — листается пальцем (своя прокрутка браузера, CSS .bs-tn--touch);
        // на ТВ класса нет — строка как была (владелец 2026-12-16, фото телефона)
        var bar = TN.el = div('bs-tn'), row = div('bs-tn__row', bar), i, it;
        bar.id = TOP_ID;
        TN.items = {};
        for (i = 0; i < TOP_ITEMS.length; i++) {
            it = TOP_ITEMS[i];
            if (it[0] === 'look') div('bs-tn__gap', row);
            var el = div('bs-tn__i selector bs-tn__i--' + it[0] + (it[2] || it[0] === 'apps' ? ' bs-tn__i--ico' : ''), row, it[1]);
            el.setAttribute('data-top', it[0]);
            el.setAttribute('role', 'button');
            el.setAttribute('tabindex', '0');
            el.setAttribute('aria-label', it[3] || it[1]);
            if (it[3]) el.setAttribute('title', it[3]);
            // «Классический» — только значок (владелец 2026-12-24: «вместо надписи оставить только иконку»); слово — в aria-label / подсказке
            if (it[2]) el.innerHTML = it[2] === 'gear' ? TOP_GEAR : it[2] === 'look' ? TOP_LOOK : ICONS[it[2]];
            topBind(el, it[0]);
            TN.items[it[0]] = el;
        }
        TN.clock = div('bs-tn__clock', row);
        (document.body || document.documentElement).appendChild(bar);
        topMode();
        topClock();
        topMark();
        lookSync();
        return bar;
    }
    /** Вид строки меню по устройству (на каждом экране: окно могли сузить / расширить). ПК (desktopHome: мышь, окно > 1024) —
     *  bs-tn-pc: одна компактная шапка на всех экранах меню, не только на главной (визуальная проверка 2026-12-18: на «Фильмах»
     *  шапка ТВ 205 px закрывала первый ряд, шрифт 31 px против 18 px на главной). Телефон / планшет — строка листается пальцем
     *  (bs-tn--touch); окно ПК 1025–1280 px (phoneLook тоже true) — это ПК, не телефон: иначе поля телефона (4vw) сдвигали
     *  меню от края экрана (S на 94 px при крае рядов 36). bs-tn-web — не ТВ (ПК или телефон). На ТВ классов нет — как было. */
    function topMode() {
        if (!TN.el) return;
        var pc = desktopHome(), touch = !pc && phoneLook();
        bodyClass('bs-tn-pc', pc);
        bodyClass('bs-tn-web', pc || touch);
        $(TN.el).toggleClass('bs-tn--touch', touch);
        later(topReserve);
    }
    // Сообщение ядра (.noty). Телефон: внизу над нижней панелью навигации. ТВ и ПК на экране с афишей (главная, вкладка
    // сервиса): справа под строками меню и вкладок — там только арт афиши (на экране фильма — справа сверху); внизу оно закрывало ряд «Топ-10» с фокусом
    // (владелец 2026-12-04; проверка 2026-12-19). Остальные экраны — нижний правый угол безопасной зоны. Место считается по
    // настоящим элементам в момент показа сообщения и при смене экрана/размера окна, не на нажатие пульта.
    function noticeShown(el) {
        if (!el || !fn(el, 'getBoundingClientRect')) return null;
        var r = el.getBoundingClientRect(), cs;
        if (!r.width || !r.height || r.bottom <= 0 || r.top > window.innerHeight / 2) return null;
        try { cs = getComputedStyle(el); if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity === 0) return null; } catch (e) {}
        return r;
    }
    function noticePlace() {
        if (!TN.on || !TN.el) return;
        var W = window.innerWidth, H = window.innerHeight, nav = document.querySelector('.navigation-bar'), r = nav && nav.getBoundingClientRect();
        var bottom = H * .05, right = W * .05, top = 0, css, i, list, q;
        if (r && r.width && r.height && r.top < H && r.left < W) {
            if (r.width > W / 2) bottom = Math.max(bottom, H - r.top + H * .02);
            else if (r.left > W / 2) right = Math.max(right, W - r.left + W * .02);
        }
        // экран с афишей: главная / вкладка сервиса (панель афиши) или экран фильма (арт справа сверху, внизу — ряд «Похожее»)
        var hero = !hasCls(TN.el, 'bs-tn--touch') && !hasCls(document.body, 'bs-tn-sec') &&
            (noticeShown(document.querySelector('.activity--active .bs-sh__panel')) || noticeShown(document.querySelector('.activity--active .bs-sf')));
        if (hero) {
            top = H * .05;
            list = [];
            if (TN.shown && !hasCls(document.body, 'bs-tn-hide')) { list.push(TN.el.querySelector('.bs-tn__row')); list.push(document.getElementById(SB_ID)); }
            q = document.querySelectorAll('.activity--active .bs-tabs');
            for (i = 0; i < q.length; i++) list.push(q[i]);
            for (i = 0; i < list.length; i++) { r = noticeShown(list[i]); if (r) top = Math.max(top, r.bottom + H * .015); }
        }
        css = 'html body.bs-stream.bs-stream-top .noty{right:' + Math.ceil(right) + 'px!important;' +
            (hero ? 'top:' + Math.ceil(top) + 'px!important;bottom:auto!important;max-width:45vw!important}' : 'bottom:' + Math.ceil(bottom) + 'px!important}');
        /* «Караоке» на ТВ и ПК: в нижнем правом углу — «▶ Петь» и «Очистить», сообщение ядра («Lampa запущена») закрывало их
         * ~3 с (аудит 2026-12-19). Свободное место экрана — строка шапки ядра между названием «Караоке» и её значками: ставим
         * туда, по настоящим элементам (значки шапки, название, первая строка экрана, высота самого сообщения). Шапки нет или
         * места меньше ширины сообщения — как на остальных экранах. Телефон и планшет: сообщение над нижней панелью, кнопок
         * там нет — не трогаем. */
        var kar = !hero && !hasCls(TN.el, 'bs-tn--touch') ? document.querySelector('.activity--active .bs-kar') : null;
        if (kar && noticeShown(kar)) {
            var ha = noticeShown(document.querySelector('.head .head__actions')), ht = noticeShown(document.querySelector('.head .head__title'));
            var first = kar.querySelector('.bs-kar__top') || kar, fr = first.getBoundingClientRect(), nt = document.querySelector('.noty'), nh = nt ? nt.offsetHeight : 0;
            var gap = W * .015, from = ht ? ht.right + gap : W * .05, room = ha ? ha.left - gap - from : 0;
            if (ha && ha.left > W * .4 && room > W * .15 && (!nt || !nt.offsetWidth || nt.offsetWidth <= room)) {
                // по высоте — в строке значков; ниже первой строки «Караоке» (поиск) не опускаем: сдвигаем вверх, но не выше 2,5 % экрана
                top = Math.max(H * .025, Math.min(Math.max(H * .05, ha.top), fr.top - nh - H * .005));
                css = 'html body.bs-stream.bs-stream-top .noty{right:' + Math.ceil(W - ha.left + gap) + 'px!important;top:' + Math.floor(top) +
                    'px!important;bottom:auto!important;max-width:' + Math.floor(room) + 'px!important}';
            }
        }
        if (!TN.noticeStyle) { TN.noticeStyle = document.createElement('style'); document.head.appendChild(TN.noticeStyle); }
        if (TN.noticeStyle.textContent !== css) TN.noticeStyle.textContent = css;
    }
    function noticeWatch() {
        if (TN.noticeObs || typeof MutationObserver !== 'function') return;
        var el = document.querySelector('.noty');
        if (!el) return;
        TN.noticeWas = hasCls(el, 'noty--visible');
        TN.noticeObs = new MutationObserver(function () {
            var on = hasCls(el, 'noty--visible');
            if (on && !TN.noticeWas) { try { noticePlace(); } catch (e) {} }
            TN.noticeWas = on;
        });
        TN.noticeObs.observe(el, { attributes: true, attributeFilter: ['class'] });
    }
    // Measure only on screen/viewport changes, never on remote focus moves. The
    // category scrollport starts below the actual navigation, including its gap.
    function topReserve() {
        if (!TN.on || !TN.el) return;
        noticePlace();
        noticeWatch();
        if (!hasCls(document.body, 'bs-tn-sec')) return;
        var height = Math.ceil(TN.el.offsetHeight + (parseFloat(getComputedStyle(TN.el).fontSize) || 0));
        if (!TN.reserveStyle) { TN.reserveStyle = document.createElement('style'); document.head.appendChild(TN.reserveStyle); }
        var css = 'html body.bs-stream-top.bs-tn-on.bs-tn-sec .activity--active .activity__body:before{height:' + height + 'px!important;flex:0 0 ' + height + 'px;-webkit-flex:0 0 ' + height + 'px}';
        if (TN.reserveStyle.textContent !== css) TN.reserveStyle.textContent = css;
        try { layer(); } catch (e) {}
    }
    function topBind(el, key) {
        $(el).on('hover:enter', function () { step('меню сверху', function () { topGo(key); }); })
            .on('hover:focus', function () { TN.want = key; if (hasCls(TN.el, 'bs-tn--touch')) touchReveal(el.parentNode, el); });
        if (phoneLook() && el.addEventListener) el.addEventListener('click', function () { if (hasCls(TN.el, 'bs-tn--touch')) touchReveal(el.parentNode, el); });
        if (el.addEventListener) el.addEventListener('focus', function () {
            if (hasCls(TN.el, 'bs-tn--touch')) touchReveal(el.parentNode, el);
        });
    }
    // Desktop Tab bridges Lampa's div selectors to native focus. Remote arrows remain owned by Lampa.
    function topTab(e) {
        if (!TN.on || !TN.shown || e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey || e.isComposing) return;
        var target = e.target, tag = target && target.tagName, code = e.keyCode || e.which;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (target && target.isContentEditable)) return;
        if ((code === 13 || code === 32) && target && (target.getAttribute('data-bs-tab') === '1' || target.getAttribute('data-top'))) {
            e.preventDefault(); e.stopImmediatePropagation(); $(target).trigger('hover:enter'); return;
        }
        if (code !== 9) return;
        // Do not cross a dialog or player boundary into the home behind it.
        var name = (Lampa.Controller.enabled() || {}).name || '';
        if (name !== TOP && !TOP_LIVE[name]) return;
        var nodes = document.querySelectorAll('.bs-tn .selector,.activity--active .selector'), list = [], at = -1, i, r;
        for (i = 0; i < nodes.length; i++) {
            r = nodes[i].getBoundingClientRect();
            if (!r.width || !r.height || r.bottom <= 0 || r.top >= window.innerHeight || r.right <= 0 || r.left >= window.innerWidth) continue;
            if (window.getComputedStyle(nodes[i]).visibility === 'hidden') continue;
            nodes[i].setAttribute('tabindex', '0'); nodes[i].setAttribute('data-bs-tab', '1');
            if (nodes[i] === document.activeElement) at = list.length;
            list.push(nodes[i]);
        }
        if (!list.length) return;
        e.preventDefault(); e.stopImmediatePropagation();
        if (at < 0 && e.shiftKey) at = 0;
        var next = list[(at + (e.shiftKey ? -1 : 1) + list.length) % list.length];
        var top = next.getAttribute('data-top');
        if (top) {
            if (name !== TOP) TN.tabPrev = name;
            topFocus(top);
        } else if (name === TOP) {
            $(next).trigger('hover:focus');
            Lampa.Controller.toggle(TN.tabPrev && TOP_LIVE[TN.tabPrev] ? TN.tabPrev : 'content');
        }
        next.focus(); $(next).trigger('hover:focus');
    }
    /** Часы: раз в минуту, ровно на её смене (без setInterval). */
    function topClock() {
        clearTimeout(TN.clockT);
        if (!TN.on || !TN.clock) return;
        var d = new Date(), h = d.getHours(), m = d.getMinutes();
        TN.clock.textContent = (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
        TN.clockT = setTimeout(topClock, (60 - d.getSeconds()) * 1000 + 50);
    }

    /** Раздел экрана: 'home' | 'movie' | 'tv' | 'kids' | 'turk' | 'mine' | '' (экран меню без своего раздела). */
    function topSection(o) {
        if (!o || typeof o !== 'object') return '';
        var c = o.component;
        if (c === 'main') return o.source === NP ? '' : o.source === MINE ? 'mine' : 'home';
        if (c === 'category' || c === 'category_full') {
            if (o.url === 'movie' && String(o.genres) === '16') return 'kids';
            return o.url === 'tv' ? 'tv' : o.url === 'movie' ? 'movie' : '';
        }
        if (c === 'bs_turk' || c === 'bs_turk_grid') return 'turk';
        if (c === 'favorite' || c === 'bs_continue') return 'mine';
        return '';
    }
    /** Экран начался ('activity' start): есть ли на нём меню и какой раздел выбран. */
    function topScreen(o) {
        if (!TN.on) return;
        var c = o && o.component, sec = secAt(o);
        if (c) bootOff();                                          // первый экран: шапку дальше ведёт bs-tn-on
        // экран раздела Lampa, открытый с вкладки главной (secBarSync): меню и на нём, выбрано «Для вас» — он часть главной
        TN.shown = !!c && (TOP_SCREENS.hasOwnProperty(c) || !!sec);
        TN.cur = sec ? 'home' : TN.shown ? topSection(o) : '';
        bodyClass('bs-tn-on', TN.shown);
        bodyClass('bs-tn-sec', TN.shown && !sec && c === 'category' && !!TN.cur);   // раздел из меню: его название — в меню, заголовка нет
        topMode();
        topMark();
        lookSync();
        topLook();
    }
    /** Пункт «Классический»: виден на главной, если кнопка не выключена в настройках (BSLook.btnOn). На экране — раз в смену
     *  экрана и из настроек (BSLook зовёт BSStream.lookSync), не на нажатие пульта. */
    function lookSync() {
        var el = TN.items.look, on = false, a = null;
        if (!el) return;
        try { a = Lampa.Activity.active(); } catch (e) {}
        try { on = TN.shown && !!a && a.component === 'main' && TN.cur === 'home' && !!window.BSLook && fn(BSLook, 'toggle') && BSLook.btnOn(); } catch (e) { on = false; }
        TN.lookOn = on;
        $(el).toggleClass('hide', !on);
        if (!on && TN.want === 'look') {                        // пункт пропал под фокусом — на настройки рядом
            TN.want = 'set';
            try { if ((Lampa.Controller.enabled() || {}).name === TOP) Lampa.Controller.collectionFocus(TN.items.set, TN.el); } catch (e) {}
        }
    }
    function topMark() {
        for (var k in TN.items) if (TN.items.hasOwnProperty(k)) $(TN.items[k]).toggleClass('bs-tn__i--on', k === TN.cur);
        // телефон: строка шире экрана — выбранный раздел в видимой части; экрана без раздела («Все» с «Топ 10») — строка с начала,
        // логотип S целиком (раньше оставалась прошлая прокрутка: от S — полоска у края)
        if (TN.el && hasCls(TN.el, 'bs-tn--touch') && TN.el.firstChild) {
            var row = TN.el.firstChild, on = TN.items[TN.cur];
            if (on) touchReveal(row, on); else row.scrollLeft = 0;
        }
    }

    /** Фокус — в меню (на пункт key; без него — на выбранный раздел). false — меню на этом экране нет. */
    function topFocus(key) {
        if (!TN.on || !TN.shown || !TN.el) return false;
        TN.want = key || TN.cur || 'home';
        var C = Lampa.Controller;
        try { TN.act = Lampa.Activity.active(); } catch (e) { TN.act = null; }
        C.add(TOP, {
            toggle: function () {
                if (!TN.el) return C.toggle('content');
                // на экране фокус не виден, пока пульт в меню (иначе две «таблетки»: «Смотреть» и пункт меню)
                try { $('.activity--active .selector.focus,#' + SB_ID + ' .selector.focus').removeClass('focus'); } catch (e) {}
                C.collectionSet(TN.el);
                var target = TN.items[TN.want] || TN.items.home;
                // У собственной строки все пункты видимы вместе. Не читаем offsetParent
                // между сменой режима афиши и отрисовкой уже выбранного пункта.
                if (!target || !fn(window.Navigator, 'focus') || !Navigator.focus(target)) C.collectionFocus(target || false, TN.el);
                topLook();
            },
            update: function () {
                frame(function () { if (TN.on && (Lampa.Controller.enabled() || {}).name === TOP) layer(); });
            },
            left: function () { topStep(-1); },
            right: function () { topStep(1); },
            up: function () {},
            down: function () { topDown(); },
            back: function () { topBack(); },
            gone: function () { bodyClass('bs-tn-focus', false); }
        });
        C.toggle(TOP);
        return true;
    }
    function topStep(d) {
        var keys = [], i, at = -1;
        for (i = 0; i < TOP_ITEMS.length; i++) { keys.push(TOP_ITEMS[i][0]); if (TOP_ITEMS[i][0] === TN.want) at = i; }
        var n = keys[at + d];
        if (n === 'look' && !TN.lookOn) n = keys[at + d + d];     // спрятанный пункт пропускаем
        if (at < 0 || !n || !TN.items[n]) return;
        TN.want = n;
        Lampa.Controller.collectionFocus(TN.items[n], TN.el);
    }
    /** Вниз из меню — на экран, туда, где был фокус (контроллер экрана помнит свой пункт). У главной со строкой вкладок
     *  сервисов — всегда на вкладки: они сразу под меню (тестер 2.4.22: после «Назад» с вкладки сервиса «вниз» проскакивал
     *  вкладки и вставал на «Смотреть»). */
    function topDown() {
        TN.going = true;
        try {
            var a = null;
            try { a = Lampa.Activity.active(); } catch (e) {}
            var c = a && a.activity && a.activity.component;
            if (c && fn(c, 'bsTabs') && c.bsTabs()) return;
            if (SB.el && SB.act === a && secBarFocus('')) return;   // экран раздела: вкладки тоже сразу под меню
            Lampa.Controller.toggle(S.live && TOP_LIVE[S.live] ? S.live : 'content');
        } finally { TN.going = false; }
    }
    /** Всё меню Lampa поверх экрана (пункт «S»). byBack — открыли кнопкой «Назад» из меню сверху (topBack). */
    function topMenuAll(byBack) {
        var C = Lampa.Controller;
        TN.fromMenu = true;
        TN.byBack = !!byBack;
        bodyClass('bs-stream-all', true);
        C.toggle('menu');
        var first = $('.menu .menu__item[data-action="bs_stream_apps"]').first();    // первым — «Sunic Apps»
        if (first.length && fn(C, 'collectionFocus')) C.collectionFocus(first[0], $('.menu')[0]);
    }
    /** «Назад» во всём меню Lampa, открытом кнопкой «Назад» (topBack), ведёт дальше, как в Lampa, — к вопросу «Выйти?»:
     *  только там, где ядро его задаёт (ТВ и приложения). В браузере и на сайте вопроса нет — меню закрываем (railBackHook). */
    function topMenuOut() {
        if (!TN.on || !TN.byBack || !TN.fromMenu) return false;
        try { var P = Lampa.Platform; return !(P.is('browser') || (fn(P, 'desktop') && P.desktop())); } catch (e) { return false; }
    }
    /** «Назад» в меню: вкладка сервиса — на «Всё» (как раньше с афиши сервиса); есть прошлый экран — назад, как в Lampa.
     *  Первый экран (главная, прошлого нет) — открыть всё меню Lampa (решение владельца 2026-12-04, задача 19: «Назад с
     *  главной — прежнее меню Lampa»; тестер 2.4.68: «Назад» в меню сверху не делал ничего). Из него «Назад» на ТВ — вопрос
     *  ядра «Выйти?», на сайте — обратно сюда; из приложения «Назад» сам не выводит. */
    function topBack() {
        var a = null, n = 2;
        try { a = Lampa.Activity.active(); n = (Lampa.Activity.all() || []).length; } catch (e) {}
        if (a && a.component === 'main' && a.source === SVC_SRC) return svcGo('all', '', '');
        if (n <= 1 && document.querySelector('.menu .menu__item')) return topMenuAll(true);
        Lampa.Activity.backward();
    }

    /** Экран раздела key (объект для Activity). */
    function topObj(key) {
        var src = 'tmdb';
        try { src = Lampa.Storage.field('source') || 'tmdb'; } catch (e) {}
        var up = String(src).toUpperCase(), o = null;
        if (key === 'home') o = { url: '', title: 'Главная - ' + up, component: 'main', source: src, page: 1 };
        else if (key === 'movie') o = { url: 'movie', title: 'Фильмы - ' + up, component: 'category', source: src, page: 1 };
        else if (key === 'tv') o = { url: 'tv', title: 'Сериалы - ' + up, component: 'category', source: src, page: 1 };
        else if (key === 'kids') o = { url: 'movie', title: 'Мультфильмы - ' + up, component: 'category', genres: 16, source: src, page: 1 };
        else if (key === 'turk') o = { url: '', title: 'Турецкие сериалы', component: 'bs_turk', page: 1 };
        else if (key === 'mine') o = { url: '', title: 'Моё', component: 'main', source: MINE, page: 1, bs_all: true };
        if (o) o.bs_top = 1;
        return o;
    }
    /** ОК на пункте меню. */
    function topGo(key) {
        var C = Lampa.Controller, A = Lampa.Activity, a = null, all = [];
        try { a = A.active(); all = A.all() || []; } catch (e) {}
        if (key === 'apps') return topMenuAll(false);        // всё меню Lampa поверх экрана; вправо / «Назад» — снова сюда
        if (key === 'search') { topFrom(a, 'search'); return openSearch(); }
        if (key === 'look') {                               // вид главной — классический (BSLook: сообщение, пульт главной)
            if (window.BSLook && fn(BSLook, 'toggle')) BSLook.toggle();
            return;
        }
        if (key === 'set') {                                // настройки Lampa (как пункт меню: с родительским контролем)
            TN.set = { armed: false };
            var PC = Lampa.ParentalControl;
            if (PC && fn(PC, 'personal')) PC.personal('settings', function () { C.toggle('settings'); }, false, true);
            else C.toggle('settings');
            return;
        }
        if (key === 'turk' && !(Lampa.Component && fn(Lampa.Component, 'get') && Lampa.Component.get('bs_turk'))) {
            try { Lampa.Noty.show('Раздел «Турецкие сериалы» недоступен'); } catch (e) {}
            return;
        }
        secWant('', null);                                 // пункт меню — экран раздела больше не ждём
        if (secAt(a)) {                                    // экран раздела (часть главной, выбрано «Для вас»)
            S.tabsFocus = '';                              // вернёмся на главную не с вкладки раздела
            if (key === 'home') return A.backward();       // «Для вас» — назад на главную, фокус в меню
            var so = topObj(key);
            if (so) A.replace(so, true);                   // другой пункт — вместо экрана раздела: «Назад» с него — на главную
            return;
        }
        if (topSection(a) === key) {
            if (key === 'home' && a.source === SVC_SRC) return svcGo('all', '', '');   // «Для вас» с вкладки сервиса — «Всё»
            return topDown();                              // уже здесь — на экран
        }
        var below = all.length > 1 ? all[all.length - 2] : null;
        if (key === 'home' && a && a.bs_top && below && topSection(below) === 'home') return A.backward();   // «Для вас» — назад к главной
        var o = topObj(key);
        if (!o) return;
        if (a && a.bs_top) A.replace(o, true); else A.push(o);
    }
    /** С экрана a открыли что-то пунктом меню key (поиск): вернулись на a — фокус на этот пункт. */
    function topFrom(a, key) { if (a && typeof a === 'object') TN.back = { act: a, key: key }; }

    /** Из onToggle (10-rail.js), на каждое переключение пульта. true — переключение забрали (обычную обработку не делать). */
    function topTake(name) {
        var prev = TN.prev;
        TN.prev = name;
        if (!TN.on) return false;
        secBarPrev(name);                                     // пульт экрана раздела (бывает не 'content') — туда вернёт строка
        if (name === TOP) { bodyClass('bs-tn-focus', true); topLook(); return false; }
        if (name === 'menu') {
            if ($('body').hasClass('bs-stream-all')) { topLook(); return false; }
            // «влево» с края экрана, «Назад» из «Sunic Apps» — не в спрятанную полосу: обратно на экран или в меню сверху
            var back = prev && TOP_LIVE[prev] ? prev : '';
            later(function () { if (back) Lampa.Controller.toggle(back); else if (!topFocus(TN.fromMenu ? 'apps' : '')) Lampa.Controller.toggle(S.live || 'content'); });
            return true;
        }
        if (name === 'head') {
            if (!TN.shown) return false;
            var key = '';
            if (TN.set && TN.set.armed) key = 'set';
            else if (prev === 'menu' && TN.fromMenu) key = 'apps';
            // экран раздела: вверх с его верхнего ряда (любой пульт экрана, и плагина) — на строку вкладок под меню
            else if (SB.el && prev && prev !== CT_STABS && !GUARD_PASS.test(prev)) { later(function () { secBarFocus(prev); }); return true; }
            else if (prev && TOP_LIVE[prev]) key = TN.cur || 'home';       // вверх с верхнего ряда экрана (ядро уходит в шапку)
            if (!key) return false;
            TN.set = null;
            later(function () { topFocus(key); });
            return true;
        }
        if (/^settings/.test(name)) { if (TN.set) TN.set.armed = true; return false; }
        if (TN.set && TN.set.armed) { TN.set = null; if (TN.shown && TOP_LIVE[name]) { later(function () { topFocus('set'); }); return false; } }
        if (prev === 'menu' && TN.fromMenu) {                 // из всего меню вправо — снова в меню сверху
            TN.fromMenu = false;
            var byBack = TN.byBack;
            TN.byBack = false;
            // меню открывали кнопкой «Назад» с раздела — фокус обратно на этот раздел, а не на «S»
            if (TN.shown && TOP_LIVE[name]) { later(function () { topFocus(byBack ? '' : 'apps'); }); return false; }
        }
        if (TOP_LIVE[name]) {
            var a = null;
            try { a = Lampa.Activity.active(); } catch (e) {}
            var bk = TN.back;
            if (bk && bk.act === a) {                         // вернулись с экрана, открытого из меню (поиск) — на его пункт
                TN.back = null;                                  // (экран ещё не начался — меню проверит topFocus позже)
                later(function () { topFocus(bk.key); });
                return false;
            }
            // экран взял пульт сам, пока человек в меню (открыли раздел, данные пришли позже, «Назад» на прошлый раздел) —
            // фокус остаётся в меню; вниз — на этот экран
            // (тот же экран — на пункт, где человек стоит; новый — на его раздел)
            if (prev === TOP && !TN.going) later(function () { topFocus(a && a === TN.act ? TN.want : ''); });
        }
        later(topLook);
        return false;
    }

    /** Меню видно / спрятано: в меню или на афише — видно; фокус ушёл ниже первого ряда — уезжает вверх. */
    function topLook() {
        if (!TN.on || !TN.el) return;
        var hide = false, en = '';
        try { en = (Lampa.Controller.enabled() || {}).name || ''; } catch (e) {}
        if (!TN.shown || en === 'menu') hide = true;
        else if (en !== TOP && TOP_LIVE[en] && !hasCls(document.body, 'bs-desktop-home')) hide = topDeep();
        if (hide !== TN.hidden) { TN.hidden = hide; bodyClass('bs-tn-hide', hide); }
        // вкладка сервиса, сетка «Турецких»: свои строки сразу под меню — тень меню только за его строкой (иначе гасит их)
        var short = TN.shown && (!!SB.el || topShort());
        if (short !== !!TN.short) { TN.short = short; bodyClass('bs-tn-short', short); }
    }
    /* topLook — на каждой стрелке. Поиск по экрану класса, которого на нём нет (.bs-sh--empty, .bs-tk--grid), проходит все
     * его узлы: чем ниже по рядам, тем дольше — до 10 мс на нажатие при процессоре ×6 у конца главной (замер «плавно»
     * 2.4.25, browser-smoke --budget-only, deep6). Экран и корень «Стрима» на нём (.bs-sh) запоминаем, пока экран тот же;
     * найденную сетку «Турецких» — тоже (у экрана она не пропадает). */
    var TL = { act: null, sh: null, grid: false };
    /** Экран Lampa с фокусом (.activity--active); TL.sh — корень «Стрима» на нём (главная, вкладка, «Моё», категория) или null. */
    function topAct() {
        var a = TL.act;
        if (!a || !a.parentNode || !hasCls(a, 'activity--active')) {
            a = document.querySelector ? document.querySelector('.activity--active') : null;
            TL.act = a; TL.sh = null; TL.grid = false;
        }
        if (a && (!TL.sh || !TL.sh.parentNode)) TL.sh = a.querySelector('.bs-sh');         // у главной он в самом начале экрана
        return a;
    }
    function topShort() {
        var a = topAct(), sh = TL.sh;
        if (!a) return false;
        if (sh) return hasCls(sh, 'bs-sh--svc') || hasCls(sh, 'bs-sh--home');
        if (!TL.grid) TL.grid = !!a.querySelector('.bs-tk--grid');                           // не главная «Стрима» — сетка «Турецких»?
        return TL.grid;
    }
    /** Фокус на экране ниже верхнего ряда — меню уезжает. Главная («Для вас», «Моё»): по режиму афиши (ряды — уехало).
     *  Прочие экраны держат место под меню сами (заголовок экрана не прокручивается) — меню видно всегда. */
    function topDeep() {
        var sh = topAct() ? TL.sh : null, panel = sh ? sh.querySelector('.bs-sh__panel') : null;
        if (sh && hasCls(sh, 'bs-sh--empty')) return false;            // пустое «Моё»: надпись под меню, меню на месте
        return !!panel && !hasCls(panel, 'bs-sh--bill');
    }

    /** Фокус верхнего меню. Клавиши принимает общий обработчик пульта в enable. */
    function topStart() {
        if (Lampa.Api && Lampa.Api.sources && !Lampa.Api.sources[MINE]) Lampa.Api.sources[MINE] = mineSource();
        topGuard(true);
        backHook();
        if (!fn(document, 'addEventListener') || TN.focF) return;
        TN.focF = function (e) { TN.foc = e && e.target; };
        document.addEventListener('hover:focus', TN.focF, true);
        if (!TN.resizeF && fn(window, 'addEventListener')) { TN.resizeF = function () { later(topReserve); }; window.addEventListener('resize', TN.resizeF, false); }
    }
    /* «Влево» с края экрана: ряды ядра (ТОП 10, «Сейчас смотрят»…), экраны плагинов и наши экраны зовут
     * Controller.toggle('menu'). Ядро сразу показывает левое меню (menu--open, .wrap__left), а topTake возвращал пульт
     * только после — вспышка меню (владелец 2026-12-10 / 12-11). Пока меню сверху включено, спрятанное меню не
     * открываем вовсе: с экрана рядов остаёмся где были, с других экранов — сразу в меню сверху (как раньше, без вспышки).
     * Всё меню через «S» (bs-stream-all), настройки, окна и шапка идут как в ядре. */
    var GUARD_PASS = /^(menu|head|select|modal|keyboard|player|settings|bs_stream_top$)/;
    function topGuard(on) {
        var C = Lampa.Controller;
        if (!C || !fn(C, 'toggle')) return;
        if (!on) { if (C.toggle === TN.guard && TN.guardWas) C.toggle = TN.guardWas; TN.guard = TN.guardWas = null; return; }
        if (TN.guard && C.toggle === TN.guard) return;
        var was = TN.guardWas = C.toggle;
        TN.guard = C.toggle = function (name) {
            if (name === 'menu' && TN.on && !TN.fromMenu && S.on && !hasCls(document.body, 'bs-stream-all')) {
                var en = '';
                try { en = (C.enabled() || {}).name || ''; } catch (e) {}
                if (en && !GUARD_PASS.test(en)) {
                    if (!TOP_LIVE[en]) later(function () { topFocus(''); });   // экран без рядов меню — наверх, в меню
                    return;
                }
            }
            return was.apply(this, arguments);
        };
    }
    function topStop() {
        topGuard(false);
        try { if (TN.focF) document.removeEventListener('hover:focus', TN.focF, true); } catch (e) {}
        TN.focF = null;
        if (TN.resizeF && fn(window, 'removeEventListener')) window.removeEventListener('resize', TN.resizeF, false);
        TN.resizeF = null;
        TN.foc = TN.back = TN.set = TN.act = null;
        TL.act = TL.sh = null;
        TN.fromMenu = false;
        topOff();
        try { var src = Lampa.Api && Lampa.Api.sources; if (src && src[MINE] && src[MINE].bsStream) delete src[MINE]; } catch (e) {}
    }
    /** Нажатие пульта (до ядра). Вверх: ничего не сдвинулось (верхний ряд экрана) — в меню. «Назад» с экрана раздела из меню (кроме
     *  главной — у неё своё: с рядов наверх, onlyBack) и из всего меню — в меню. */
    function topKey(e, code) {
        if (!TN.on || !TN.shown || !e) return;
        code = code || e.keyCode || e.which || 0;
        if (code !== 38 && BACK_KEYS.indexOf(code) < 0) {
            // На главной режим меняет контроллер: topTake уже обновляет меню.
            if (TN.cur !== 'home' && (code === 40 || code === 37 || code === 39)) later(topLook);
            return;
        }
        var en = Lampa.Controller.enabled() || {}, name = en.name || '';
        if (code === 38) {
            if (!TOP_LIVE[name] || S.keyRep) { later(topLook); return; }   // зажатое «вверх» в меню не выезжает
            // экран раздела (чужой экран): «фокус не сдвинулся» — не повод уходить наверх (плагин двигает фокус сам, позже
            // или без hover:focus). Наверх — только когда экран сам уходит в шапку (topTake 'head' → строка вкладок)
            if (SB.el && name !== CT_STABS) { later(topLook); return; }
            var was = TN.foc, ctrl = en.controller;
            later(function () {
                var now = Lampa.Controller.enabled() || {};
                if (now.controller === ctrl && TN.foc === was) topFocus();
                else topLook();
            });
            return;
        }
        // Назад из раздела, открытого сверху, возвращает в меню. У главной со своей
        // панелью это делает onlyBack, у остальных экранов остаётся история Lampa.
        var fromMenu = name === 'menu' && TN.fromMenu;
        if (!fromMenu) {
            var a = Lampa.Activity.active();
            if (!TOP_LIVE[name] || !(a && a.bs_top)) return;
            if (a.component === 'main' && document.querySelector('.activity--active .bs-sh__panel') &&
                !document.querySelector('.activity--active .empty')) return;
        }
        var byBack = fromMenu && TN.byBack;
        if (fromMenu) {
            if (topMenuOut()) return;                           // меню открыто кнопкой «Назад», ТВ: дальше ядро — «Выйти?»
            TN.fromMenu = TN.byBack = false; bodyClass('bs-stream-all', false);
        }
        try { e.preventDefault(); } catch (x) {}
        if (fn(e, 'stopImmediatePropagation')) e.stopImmediatePropagation(); else if (fn(e, 'stopPropagation')) e.stopPropagation();
        topFocus(fromMenu && !byBack ? 'apps' : '');
    }
    /** Главная («Для вас», «Моё», «Новое и популярное»): «Назад» ведёт наверх и в меню (onlyBack). false — меню нет (как раньше). */
    function topHomeBack() { return TN.on && TN.shown && !!TN.el; }
    /* «Назад» с одним экраном (владелец 2026-12-28, ТВ: вкладка «Новый год» → карточка → «Хронология», одно «Назад» —
     * сразу «Выйти?»; tests/chrono-back.mjs --mode refresh|held). После синхронизации истории/закладок ядро помечает экраны
     * waite_refresh: такой экран стартует с голым пультом 'content' (back = Activity.backward) и ~0,5 с ждёт пересоздания —
     * onlyBack главной (меню сверху) в это время не работает, и backward ядра при одном экране задаёт «Выйти?». Здесь тот
     * же путь, что у onlyBack, — в меню сверху; «Выйти?» — как задумано: «Назад» из всего меню Lampa (пульт 'menu').
     * Выключатель bs_back_guard=false — и это, и проглатывание повторов «Назад» (S.keyDown, 00-core.js); для проверок по
     * половинам: 'nohook' — без обёртки backward, 'nodrop' — без проглатывания. Проглатывание работает и с полосой слева
     * (bs_stream_topnav=false): дребезг «Назад» там тот же; обёртке нужно меню сверху. */
    var BACK_GUARD_KEY = 'bs_back_guard', BACK_AFTER_START_MS = 350, BACK_DROP_KEYS = [10009, 461, 27, 88];
    function backGuardOn(part) { var v = lsGet(BACK_GUARD_KEY); return v !== 'false' && !(part && v === 'no' + part); }
    /** Поле ввода (ядро, плагины): 88 — это и буква X/«ч» на клавиатуре ПК, зажатую букву не глушим. */
    function backTyping(el) {
        var tag = el && el.tagName ? String(el.tagName).toUpperCase() : '';
        return tag === 'INPUT' || tag === 'TEXTAREA' || !!(el && el.isContentEditable);
    }
    /** true — backward ядра не звать: один экран, это главная, меню сверху есть, пульт не в меню (ни Lampa, ни сверху). */
    function backHomeGuard(n, comp, ctrl, top) { return n === 1 && comp === 'main' && !!top && ctrl !== 'menu' && ctrl !== TOP; }
    /** true — нажатие «Назад» проглотить: повтор зажатой кнопки или первые 350 мс после прошлого «Назад», которое сменило
     *  экран (дребезг пульта на медленном ТВ: ядро отсекает только 100 мс, и одно нажатие уходило на 2–3 экрана). Экран,
     *  пересозданный ядром сам (обновление), «Назад» не глушит. sinceBack — мс от прошлого «Назад», moved — после него
     *  стартовал экран. Backspace (8) не трогаем — поле ввода. */
    function backKeyDrop(code, rep, sinceBack, moved) {
        return BACK_DROP_KEYS.indexOf(code) >= 0 && (!!rep || (!!moved && sinceBack >= 0 && sinceBack < BACK_AFTER_START_MS));
    }
    /** Обёртка Lampa.Activity.backward — одна на запуск (выключение «Стрима» её не снимает: она смотрит S.on и меню сверху). */
    function backHook() {
        var A = Lampa.Activity, orig = A && A.backward;
        if (TN.backHooked || !fn(A, 'backward')) return;
        TN.backHooked = true;
        A.backward = function () {
            try {
                if (S.on && backGuardOn('hook')) {
                    var all = A.all() || [], a = all[all.length - 1], ctrl = (Lampa.Controller.enabled() || {}).name;
                    if (backHomeGuard(all.length, a && a.component, ctrl, topHomeBack()) && topFocus()) return;
                }
            } catch (e) { log('назад:', e && e.message); }
            return orig.apply(this, arguments);
        };
    }
    /** Вкладки сервисов на «Всё» спрятаны (сервисы — рядом «Ваши сервисы»); у вкладки сервиса они видны под меню. */
    function topNoTabs(kind) { return false; }   // вкладки сервисов есть и на «Для вас» (владелец 2026-12-04: «нет вкладки Netflix»)
    /** Возврат на пункт полосы (railFocus) — при меню сверху это пункт S (всё меню открывали оттуда). */
    function topRailFocus() { return TN.on && TN.shown && topFocus('apps'); }

    /* ---------- «Моё»: продолжить просмотр, мой список, история — главная со своим источником ---------- */
    var MINE_MAX = 30;
    function mineSource() {
        var fav = function (type) {
            try {
                return (Lampa.Favorite.get({ type: type }) || []).filter(function (c) { return c && c.id; }).slice(0, MINE_MAX);
            } catch (e) { return null; }
        };
        return {
            bsStream: true,
            clear: function () {},
            main: function (params, oncomplete, onerror) {
                var out = [], cont = [];
                try { cont = contCards(true); } catch (e) { cont = null; }
                if (cont && cont.length) out.push({ results: cont.slice(0, MINE_MAX), title: T_MINE.cont, bs_mark: 'cont' });
                var book = fav('book'), hist = fav('history');
                if (book && book.length) out.push({ results: book, title: T_MINE.list });
                if (hist && hist.length) out.push({ results: hist, title: T_MINE.hist });
                if (out.length) oncomplete(out); else onerror({ bsMineEmpty: !!(cont && book && hist) });
                return function () {};
            }
        };
    }
    var T_MINE = { cont: 'Продолжить просмотр', list: 'Мой список', hist: 'История' };
    /** После Simple ядра: у его кнопки уже есть пульт и возврат фокуса. Повтор нужен только при ошибке чтения. */
    function mineEmptyUse(comp) {
        if (!comp || !fn(comp, 'use') || comp.__bsMine) return;
        comp.__bsMine = true;
        comp.use({
            onEmpty: function (status) {
                if (!S.on || !this.empty_class) return;
                var empty = $(this.empty_class.render(true));
                $(this.html).addClass('bs-sh--empty');
                if (!(status && status.bsMineEmpty)) {
                    empty.find('.empty__title').text('Не удалось загрузить «Моё»');
                    empty.find('.empty__descr').text('Попробуйте обновить список.');
                    return;
                }
                empty.find('.empty__title').text('Здесь появятся ваши фильмы');
                empty.find('.empty__descr').text('Нажмите «В список» на карточке фильма. Фильмы и сериалы, которые вы начали смотреть, появятся здесь сами.');
                empty.find('.empty__footer .simple-button').last().text('Выбрать фильм').off('hover:enter').on('hover:enter', function () {
                    var catalog = topObj('movie');
                    delete catalog.bs_top;                         // дочерний экран: Назад сразу вернёт кнопку пустой полки
                    Lampa.Activity.push(catalog);
                });
            }
        });
    }

    /* ---------- оформление меню сверху ---------- */
    function topCss(A) {
        var tr = function (p, v) { return '-webkit-' + p + ':' + v + ';' + p + ':' + v; };
        var flex = 'display:-webkit-box;display:-webkit-flex;display:flex', mid = '-webkit-box-align:center;-webkit-align-items:center;align-items:center';
        var NIGHT = '#0B1326', SCR = '#F3F5FA', FOGA = 'rgba(169,179,203,.78)', EASE = 'cubic-bezier(.2,.8,.2,1)';
        var B = 'body.bs-stream-top', I = '.bs-tn .bs-tn__i';
        return [
            /* полосы нет: меню Lampa — только как «всё меню» (S), поверх экрана слева; экран — от края */
            // сильнее правил ядра для menu--always (body.menu--always:not(.light--version) .wrap__left: 5em)
            'html ' + B + '.bs-stream-rail .wrap__left{width:1.8em}',
            'html ' + B + '.bs-stream-rail:not(.menu--open) .wrap__left,html ' + B + '.bs-stream-rail:not(.menu--open) .wrap__left--hidden{visibility:hidden}',
            'html ' + B + '.bs-stream-rail.menu--open .wrap__left{visibility:visible}',
            // скрытое меню не занимает место: иначе 1.8em пустой полосы слева (видно в браузере, 1280 px, 2026-12-18)
            // и нулевой ширины: ядро (frameUpdate, menu--always) вычитает ширину .wrap__left из ширины экрана — скрытое меню
            // 1.8em давало пустую полосу справа на всех экранах: 41 px на 1920, 19 px на 390 (BUG-032, 2026-12-18)
            'html ' + B + ':not(.menu--open) .wrap__left{position:absolute;left:0;top:0;bottom:0;width:0;min-width:0;overflow:hidden}',
            B + ' .menu [data-action="bs_stream_more"]{display:none}',
            B + '.bs-tn-on .head{display:none}',
            'html ' + B + '.bs-tn-on .wrap__content{padding-top:0}',
            /* строка меню */
            '.bs-tn{display:none}',
            B + '.bs-tn-on .bs-tn{display:block;position:fixed;z-index:15;left:0;top:0;right:0;height:9em;pointer-events:none;' +
                // ТВ — как в 2.4.73: тень сверху, к низу 9em прозрачная. Непрозрачный фон BUG-036 нужен только телефону (.bs-tn--touch,
                // 80-settings-css-export.js) и ПК (там своя шапка 88 px): на всю высоту 9em он резал ряды экранов разделов
                // («Фильмы»: заголовок «Сейчас смотрят» и верх постеров под сплошной полосой до 205 px, проверка 2026-12-18)
                'background:-webkit-linear-gradient(top,rgba(11,19,38,.92) 0%,rgba(11,19,38,.6) 55%,rgba(11,19,38,0) 100%);' +
                'background:linear-gradient(180deg,rgba(11,19,38,.92) 0%,rgba(11,19,38,.6) 55%,rgba(11,19,38,0) 100%);' +
                tr('transform', 'translateZ(0)') + ';-webkit-transition:-webkit-transform .2s ' + EASE + ',opacity .2s ' + EASE + ';transition:transform .2s ' + EASE + ',opacity .2s ' + EASE + '}',
            B + '.bs-tn-on.bs-tn-hide .bs-tn{opacity:0;' + tr('transform', 'translate3d(0,-100%,0)') + '}',
            'body.bs-stream-lite .bs-tn,body.no--animation .bs-tn{-webkit-transition:none!important;transition:none!important}',
            // 1.35em от шрифта Lampa: 30–31 px при 1920, 20–21 px при 1280 (правило 25); поля 96 px при 1920 (5 %)
            '.bs-tn__row{' + flex + ';' + mid + ';padding:calc(5vh + 3px) 3.1em 0;font-size:1.35em;line-height:1.2;pointer-events:auto}',
            I + '{position:relative;z-index:0;margin-right:.35em;padding:.2em .78em;border-radius:1.2em;color:' + FOGA + ';font-weight:600;white-space:nowrap;' +
                '-webkit-transition:-webkit-transform .16s ' + EASE + ',color 0s linear .034s;transition:transform .16s ' + EASE + ',color 0s linear .034s}',
            I + ':before{content:"";position:absolute;left:0;top:0;right:0;bottom:0;z-index:-1;border-radius:inherit;border:4px solid #74829D;background:' + SCR + ';opacity:0;' + tr('transition', 'opacity .16s ' + EASE) + '}',
            I + '.bs-tn__i--on{color:' + SCR + '}',
            I + '.bs-tn__i--on:after{content:"";position:absolute;left:.78em;right:.78em;bottom:.02em;height:.14em;border-radius:.07em;background:' + SCR + '}',
            I + '.focus{color:' + NIGHT + ';' + tr('transform', 'scale(1.08)') + ';-webkit-transition:-webkit-transform .16s ' + EASE + ',color 0s linear .012s;transition:transform .16s ' + EASE + ',color 0s linear .012s}',
            I + '.focus:before{opacity:1}',
            I + '.focus:after{opacity:0}',
            'body.bs-stream-lite ' + I + ',body.bs-stream-lite ' + I + ':before{-webkit-transition:none;transition:none}',
            '.bs-tn .bs-tn__i--ico{padding:.2em .45em}',
            '.bs-tn .bs-tn__i--ico svg{display:block;width:1.05em;height:1.05em}',
            '.bs-tn .bs-tn__i--apps{width:1.5em;height:1.5em;padding:0;margin-right:.55em;border-radius:.3em;background:' + A + ';color:' + SCR + ';font-weight:800;text-align:center;line-height:1.5em}',
            '.bs-tn .bs-tn__i--apps.focus{color:' + NIGHT + '}',
            '.bs-tn .bs-tn__gap{-webkit-box-flex:1;-webkit-flex:1 1 auto;flex:1 1 auto}',
            // «Классический» — значок, как у настроек (bs-tn__i--ico); зазор до шестерёнки — в фокусе (рост 1.08) не наезжает
            '.bs-tn .bs-tn__i--look{margin-right:.35em}',
            '.bs-tn .bs-tn__clock{margin-left:.6em;color:' + SCR + ';font-weight:700;font-variant-numeric:tabular-nums}',
            /* заголовок экрана (Lampa без шапки) — под меню; у раздела из меню («Фильмы», «Сериалы», «Мультики») — только место */
            'html ' + B + '.bs-tn-on .activity--active .activity__body:before{padding-top:2.6em}',
            'html ' + B + '.bs-tn-on.bs-tn-sec .activity--active .activity__body:before{content:"";display:block;padding:0;font-size:1em;height:4.7em}',
            // QA 2026-12-18 BUG-014: на планшете 768×1024 строка меню (текст до ~5vh + 3px + 1.35em·1.2) налезала на первый ряд
            // «Сейчас смотрят». Отступ под меню — по высоте её текста; большие экраны (ТВ) не меняем.
            '@media screen and (max-width:1024px){html ' + B + '.bs-tn-on.bs-tn-sec .activity--active .activity__body:before{height:calc(5vh + 3px + 3.6em)}}',
            /* главная («Всё») и вкладка сервиса: вкладки сервисов — вторая строка под меню */
            // (строка «Сериалы · Фильмы» встаёт на место подписи «Netflix Сериал»: сервис и так выбран во вкладках)
            // вкладка сервиса (Netflix · Сериалы): вкладки — вторая строка под меню (с зазором), афиша — под ними; тень меню —
            // только за его строкой (иначе она гасит края вкладок), логотип ниже, описание в 2 строки — чтобы всё поместилось
            // владелец 2026-12-10: «вкладки склеились» с меню — зазор 4 → ~11 px при 1280 (было top:4.9em)
            B + ' .bs-sh--svc .bs-tabs,' + B + ' .bs-sh--home .bs-tabs{top:5.4em}',
            B + '.bs-tn-short .bs-tn{height:4.9em}',
            // экран раздела Lampa с вкладки главной (secBarSync): строка вкладок — там же, где на главной (под меню, тот же
            // отступ слева), поверх экрана; экран — ниже неё: место сверху и списки ядра (высота окна по JS) короче на него.
            // Меню уехало (всё меню Lampa открыто) — уезжает и строка (только opacity / transform)
            '#' + SB_ID + '{display:none}',
            B + '.bs-tn-on.bs-sec-on #' + SB_ID + '{display:block;position:fixed;z-index:16;left:0;top:0;right:0;height:0;' + tr('transform', 'translateZ(0)') +
                ';-webkit-transition:-webkit-transform .2s ' + EASE + ',opacity .2s ' + EASE + ';transition:transform .2s ' + EASE + ',opacity .2s ' + EASE + '}',
            B + '.bs-tn-on.bs-sec-on.bs-tn-hide #' + SB_ID + '{opacity:0;' + tr('transform', 'translate3d(0,-9em,0)') + '}',
            'body.bs-stream-lite #' + SB_ID + ',body.no--animation #' + SB_ID + '{-webkit-transition:none!important;transition:none!important}',
            '#' + SB_ID + ' .bs-tabs{top:5.4em;left:' + SB_LEFT + 'em}',
            'html ' + B + '.bs-tn-on.bs-sec-on .activity--active .activity__body:before{content:""!important;display:block!important;padding:0!important;font-size:1em!important;height:' + SB_H + 'em!important}',
            'html ' + B + '.bs-tn-on.bs-sec-on .activity--active .layer--wheight{max-height:calc(100vh - ' + SB_H + 'em)}',
            // сетка «Турецких» (restyle-tk): заголовок — под меню; строка «Турецкие сериалы» не нужна — раздел выбран в меню
            // воздух под меню ~0.8em (тестер 2.4.23 I: «2026» было в 4–7 px от меню)
            B + '.bs-tn-on .bs-tk--grid .bs-tk__ghead{top:5.5em}',
            B + '.bs-tn-on .bs-tk--grid .bs-tk__ghead .bs-tk__kick{display:none}',
            // без строки «Турецкие сериалы» и без подписи «Найдено: N» (bsturk.js: класс bs-tk--sub) фильтры и сетка — выше на
            // это место (тестер 2.4.22 №23: пустая полоса ~70 px под «2026»)
            B + '.bs-tn-on .bs-tk--grid:not(.bs-tk--sub) .bs-tk__fbar{top:8.4em}',
            B + '.bs-tn-on .bs-tk--grid:not(.bs-tk--sub) .bs-tk__gwrap{top:12.4em}',
            B + '.bs-tn-on .bs-tk--grid:not(.bs-tk--sub) .bs-tk__gsub{min-height:0;margin:0}',      // пустая подпись места не держит
            B + ' .bs-sh--svc .bs-sh__logo,' + B + ' .bs-sh--home .bs-sh__logo{height:5em}',   // логотип крупнее (владелец 2026-12-04: при 1280 был 70 px)
            // афиша одной высоты (2.4.24, см. 80-settings-css-export.js): описание держит место своих строк (2, со «ТОП 10» — 1);
            // место логотипа — по тому, что над текстом: капсула «Сериалы · Фильмы» и строка «ТОП 10» — ниже, ничего — до вкладок
            B + ' .bs-sh--svc .bs-sh--bill .bs-sh__descr,' + B + ' .bs-sh--home .bs-sh--bill .bs-sh__descr{min-height:2.8em}',
            B + ' .bs-sh--svc .bs-sh--bill .bs-sh__badge:not(.hide)~.bs-sh__descr,' + B + ' .bs-sh--home .bs-sh--bill .bs-sh__badge:not(.hide)~.bs-sh__descr{min-height:1.4em}',
            B + ' .bs-sh--svc .bs-sh--bill .bs-tabs--sub~.bs-sh__info .bs-sh__descr{-webkit-line-clamp:2;min-height:2.8em}',
            B + ' .bs-sh--svc .bs-sh--bill .bs-tabs--sub~.bs-sh__info--rank .bs-sh__descr{-webkit-line-clamp:1;min-height:1.4em}',
            // вкладки ниже на .5em (2026-12-10) — логотип под капсулой «Сериалы · Фильмы» на столько же ниже (было 4.8 и 4em)
            B + ' .bs-sh--svc .bs-sh--bill .bs-tabs--sub~.bs-sh__info .bs-sh__logo{height:4.3em}',
            B + ' .bs-sh--svc .bs-sh--bill .bs-tabs--sub~.bs-sh__info--rank .bs-sh__logo{height:3.5em}',
            B + ' .bs-sh--svc .bs-sh--bill .bs-tabs:not(.bs-tabs--sub)~.bs-sh__info .bs-sh__logo,' + B + ' .bs-sh--home .bs-sh--bill .bs-tabs:not(.bs-tabs--sub)~.bs-sh__info .bs-sh__logo{height:7.5em}',
            B + ' .bs-sh--svc .bs-sh--bill .bs-tabs:not(.bs-tabs--sub)~.bs-sh__info--rank .bs-sh__logo,' + B + ' .bs-sh--home .bs-sh--bill .bs-tabs:not(.bs-tabs--sub)~.bs-sh__info--rank .bs-sh__logo{height:5em}',
            // афиша (вариант A, владелец 2026-12-10: «логотип фильма не слева, а справа», «текст подними выше»): логотип — справа на
            // кадре (правый край — на 95vw, безопасная зона 5 %; 40.2em = ширина .bs-sh__info 36em + её отступ 2.4em родителя в em логотипа; замер на ТВ 1920), из потока текста ушёл — текст афиши выше на 3em. За логотипом —
            // мягкое тёмное пятно (радиальный градиент, без filter/blur: слабые ТВ). Ряды (.bs-sh--rows) — как были, логотип слева.
            B + ' .bs-sh--bill .bs-sh__info{' + tr('transform', 'translateY(11.6em)') + '}',
            B + ' .bs-sh--bill .bs-sh__info .bs-sh__logo{position:absolute;left:auto;right:calc(40.2em - 95vw);top:50%;margin-top:-3.75em;width:24em;height:7.5em!important;' +
                '-webkit-box-pack:end;-webkit-justify-content:flex-end;justify-content:flex-end;-webkit-box-align:center;-webkit-align-items:center;align-items:center;' + tr('transform', 'none') + '!important}',
            B + ' .bs-sh--bill .bs-sh__info .bs-sh__logo:before{content:"";position:absolute;z-index:-1;left:-25%;right:-15%;top:-45%;bottom:-45%;' +
                'background:radial-gradient(closest-side,rgba(10,12,20,.72),rgba(10,12,20,.45) 55%,rgba(10,12,20,0))}',
            // владелец 2026-12-10: «название текстом подними выше, чем ТОП 10; иконку ТОП 10 убери — просто текстом». Название (капсула
            // в строке сведений) на афише — отдельной строкой над текстом: span остаётся в .bs-sh__meta, но строка сведений без
            // position, и название встаёт от края .bs-sh__info (absolute) над первой строкой; без рамки, крупно. Плашка «ТОП 10» — нет.
            B + ' .bs-sh--bill .bs-sh__info .bs-sh__meta{position:static}',
            B + ' .bs-sh--bill .bs-sh__info .bs-sh__meta .bs-sh__mname{position:absolute;left:0;bottom:100%;margin-bottom:.35em;max-width:100%;padding:0;border:0!important;background:none;font-size:1.7em;font-weight:800;line-height:1.2}',
            B + ' .bs-sh__badge .bs-sh__top{display:none}',
            // вкладка сервиса с капсулой «Сериалы · Фильмы» — текст на 1.6em ниже, чтобы название не легло на капсулу
            B + ' .bs-sh--svc .bs-sh--bill .bs-tabs--sub~.bs-sh__info{' + tr('transform', 'translateY(13.2em)') + '}',
            // сообщения Lampa — справа сверху под строкой вкладок (при многих сервисах закрывали их), не поверх ряда «Топ 10» (владелец 2026-12-04)
            // (тестер 2.4.22: правый край — в безопасной зоне, как часы: 4.3em от края; текст ≥ 28 px при 1920 / 19 при 1280; точка
            // — нейтральная: «нет трейлера» не «успех»; ошибка ядра (noty--style--error) — красная, как была; фон почти сплошной —
            // если всё же ляжет на что-то — текст под ним не просвечивает)
            'html ' + B + ' .noty,html ' + B + '.bs-panel-up .noty{left:auto!important;right:5vw!important;top:auto!important;bottom:5vh!important;max-width:90vw!important;min-width:0!important;background:rgba(12,14,22,.96)!important;' + tr('transform', 'translateY(.6em)') + '!important}',
            'html ' + B + ' .noty.noty--visible{' + tr('transform', 'none') + '!important}',
            'html ' + B + ' .noty .noty__text{font-size:1.28em!important}',
            'html ' + B + ' .noty .noty__text:before{background:' + FOGA + '}',
            'html ' + B + ' .noty.noty--style--error .noty__text:before{background:#FF7B6E}',
            B + ' .bs-sh--svc .bs-sh__descr,' + B + ' .bs-sh--home .bs-sh__descr{-webkit-line-clamp:2}',
            // (с плашкой «Топ 10» — описание в одну строку: иначе текст афиши встаёт под вкладки)
            B + ' .bs-sh--svc .bs-sh__badge:not(.hide)~.bs-sh__descr,' + B + ' .bs-sh--home .bs-sh__badge:not(.hide)~.bs-sh__descr,' + B + ' .bs-sh--np .bs-sh__badge:not(.hide)~.bs-sh__descr{-webkit-line-clamp:1}',
            // «Моё», «Новое и популярное» (без афиши с кнопками): меню над текстом не уезжает, пока фокус в меню — панель выше на место
            // меню (тестер 2.4.22: логотип уходил под меню и за верх экрана, −37 px при 1920, с «ТОП 10» и описанием в 2 строки);
            // самый высокий набор (логотип, «ТОП 10», строка сведений, описание) кончается под меню
            B + ' .bs-sh--np>.bs-sh__panel{height:21.2em}',
            B + ' .bs-sh--svc .bs-sh__tag{visibility:hidden}',
            /* пустое «Моё»: надпись по центру места под меню, внутри безопасной зоны, на чистом фоне (без афиши и прошлого экрана) */
            '.bs-sh--empty>.bs-sh__ground,.bs-sh--empty>.bs-sh__panel{display:none}',
            '.bs-sh--empty>.scroll{position:static;-webkit-mask-image:none;mask-image:none}',
            // (ряд прокрутки ядра — will-change / transform: иначе он, а не экран, — рамка для надписи)
            '.bs-sh--empty>.scroll .scroll__content,.bs-sh--empty>.scroll .scroll__body{position:static;will-change:auto;contain:none;-webkit-transform:none!important;transform:none!important}',
            '.bs-sh--empty .empty{position:absolute;left:0;top:0;right:0;bottom:0;height:auto!important;z-index:2;width:auto;max-width:none;margin:0;box-sizing:border-box;padding:7em 5% 5%;background:' + NIGHT + ';' +
                '-webkit-box-pack:center;-webkit-justify-content:center;justify-content:center;-webkit-box-align:center;-webkit-align-items:center;align-items:center;text-align:center}',
            '.bs-sh--empty .empty .empty__img{width:10.5em;-webkit-flex-shrink:0;flex-shrink:0}',
            '.bs-sh--empty .empty .empty__descr{font-size:1.39em!important;max-width:27em;color:rgba(169,179,203,.95)}'
        ].join('');
    }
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
        mic: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><rect x="18" y="6" width="12" height="22" rx="6"/><path d="M10 22a14 14 0 0 0 28 0M24 36v6"/></svg>',
        // «YouTube» с переводом: экран с «речью» — свой значок, не знак YouTube
        play: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="8" width="38" height="26" rx="5"/><path d="M21 15v12l10-6z"/><path d="M14 42h20"/></svg>',
        check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>'
    };
    var COLL_ICO = { tr: 'crescent', dorama: 'fan', anime: 'sakura', ny: 'tree' };
    // «Телеканалы» и «Музыка» идут в плеере IPTV ядра (BSTv.start без него пункт не ставит) — нет его, нет и разделов
    function bsTv() { var B = window.BSTv, ok = false; try { ok = !!Lampa.Player && fn(Lampa.Player, 'iptv'); } catch (e) {} return ok && B && fn(B, 'open') ? B : null; }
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
        // «YouTube» — шестой плиткой, только когда раздел есть на этом ТВ (ytAvail)
        COLLS.concat([NY, secById('sec_karaoke')], secAvail(secById('sec_youtube')) ? [secById('sec_youtube')] : []).forEach(function (c) {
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

    // Одна очередь на все главные, в том числе при переходе между вкладками. У отрывка два img.
    var artPending = [], artRunning = [], artHomes = [], artFrame = false, artAfterAbort = false;
    /*  Сколько картинок очередь грузит сразу. Было 2: адреса картинок TMDB и зеркала отвечают первым байтом через 0,5–1 с
     *  (замер 2026-12-27 из Ташкента), а постер весит 10–40 КБ — время уходит на ожидание ответа, не на канал. Афиша с
     *  логотипом занимали оба места, постеры первого ряда шли по два: 5 видимых — 2,7 с после главной при ответе 0,7 с.
     *  4 места + 2 запроса вне очереди (см. ниже) = 6 — предел соединений браузера на один адрес (HTTP/1.1): сверх него
     *  браузер ставил бы запросы в свою очередь без нашего приоритета «сначала видимое». tests/poster-timing.mjs --check.
     *  Слабый ТВ (lite: BSDevice.weak / «Плавный режим») оставляет прежние 2 места — всего не больше 4 запросов (ревью Codex). */
    var ART_SLOTS = 4, ART_SLOTS_LITE = 2;
    function artSlots() { return typeof lite === 'function' && lite() ? ART_SLOTS_LITE : ART_SLOTS; }
    function artWake() {
        if (artFrame) return;
        artFrame = true;
        frame(function () {
            artFrame = false;
            if (!S.on || document.hidden) return;
            // После снятия src даём браузеру полный кадр отменить запрос. Иначе повтор
            // того же URL из callback тайм-аута может присоединиться к зависшей загрузке.
            if (artAfterAbort) {
                artAfterAbort = false;
                artWake();
                return;
            }
            var used = 0, j, slots = artSlots();
            artPending.sort(function (a, b) { return a.priority - b.priority; });
            artRunning.forEach(function (job) { used += job.images.length; });
            // Каждая плитка уступает афише один раз. После перезапуска даём ей догрузиться.
            if (used >= slots && artPending.length && artPending[0].priority < 0) {
                for (var i = artRunning.length - 1; i >= 0; i--) {
                    j = artRunning[i];
                    if (j.priority < 0 || j.preempted) continue;
                    j.preempted = true;
                    artDrop(j);
                    j.cancel();
                    artPending.push(j);
                    // artDrop разбудит очередь в следующем кадре, когда браузер отменит старый запрос.
                    return;
                }
            }
            // Задание «когда очередь свободна» (idle: логотипы сервисов заранее) уступает любому обычному сразу и каждый раз:
            // медленный логотип не держит место постеров. Его загрузку обрываем, оно возвращается в конец очереди.
            if (artPending.length && !artPending[0].idle) {
                for (var k = artRunning.length - 1; k >= 0; k--) {
                    j = artRunning[k];
                    if (!j.idle) continue;
                    artDrop(j);
                    j.cancel();
                    artPending.push(j);
                    return;                                          // artDrop разбудит очередь в следующем кадре
                }
            }
            // Ещё два запроса возможны вне очереди: фон ядра у Shots и показ готового кадра как CSS-фона.
            while (artPending.length && used + artPending[0].images.length <= slots) {
                // idle — по одному, только в пустую очередь и только пока открыта главная: на карточке фильма и других экранах
                // чужих запросов не добавляем (бюджет картинок карточки, --stream-only «лёгкая карточка»)
                if (artPending[0].idle && (used || !artIdleOk())) break;
                j = artPending.shift();
                used += j.images.length;
                artRunning.push(j);
                j.begin();
            }
        });
    }
    function artIdleOk() {
        try { var a = Lampa.Activity.active(); return !!a && a.component === 'main'; } catch (e) { return false; }
    }
    function artRemove(list, j) {
        var i = list.indexOf(j);
        if (i >= 0) list.splice(i, 1);
    }
    function artDrop(j) {
        if (!j) return;
        artRemove(artPending, j);
        artRemove(artRunning, j);
        if (j.finish) j.finish();
        artWake();
    }
    function artQueue(images, start, priority, retry, done, cancel) {
        var j = { images: images, priority: priority };
        j.cancel = function () {
            if (cancel) cancel();
            images.forEach(function (im) {
                if (!im.complete || !im.naturalWidth) im.removeAttribute('src');
            });
        };
        j.begin = function () {
            var left = images.slice();
            var end = function (timedOut) {
                artDrop(j);
                if (timedOut) {
                    j.cancel();
                    artAfterAbort = true;
                }
                if (done) done(timedOut);
            };
            // У обычного постера ядро само сообщает об отказе через 15 с и повторяет через 2 с.
            // Даём закончить всю цепочку. Для пары Shots, логотипа и афиши достаточно 9 с.
            var timeout = retry && images.length === 1 ? 25000 : 9000;
            var timer = setTimeout(function () { end(true); }, timeout);
            var ended = function (ev) {
                // После сетевой ошибки ядро повторяет этот же постер с зеркала или подставляет локальную заглушку.
                // До её загрузки запрос всё ещё принадлежит карточке.
                if (retry && ev.type === 'error' && fn(ev.target, 'onerror') &&
                    !/img_broken\.svg(?:$|[?#])/.test(ev.target.getAttribute('src') || '')) return;
                artRemove(left, ev.target);
                if (!left.length) end(false);
            };
            j.finish = function () {
                clearTimeout(timer);
                images.forEach(function (im) {
                    im.removeEventListener('load', ended);
                    im.removeEventListener('error', ended);
                });
                j.finish = null;
            };
            images.forEach(function (im) {
                im.addEventListener('load', ended);
                im.addEventListener('error', ended);
            });
            try { start(); } catch (e) { end(true); log('картинка', e && e.message); }
        };
        artPending.push(j);
        artWake();
        return j;
    }
    /** Логотип и кадр афиши имеют приоритет перед очередной плиткой. До начала задания decode() не вызывается. */
    function artImage(im, start, reset) {
        if (!fn(im, 'addEventListener') || !S.on) return start();
        artDrop(im.bsArtJob);
        im.bsArtJob = artQueue([im], start, -1, false, function (timedOut) {
            im.bsArtJob = null;
            if (timedOut && fn(im, 'onerror')) im.onerror();
        });
        im.bsArtJob.suspend = function () {
            im.onload = im.onerror = null;
            if (reset) reset();
            im.removeAttribute('src');
        };
    }
    function artFree(im) {
        if (im && im.bsArtJob) { artDrop(im.bsArtJob); im.bsArtJob = null; }
    }
    function artOff() {
        artHomes.slice().forEach(function (screen) { screen.stop(); });
        artPending.concat(artRunning).forEach(function (j) { artDrop(j); if (j.suspend) j.suspend(); });
    }
    /** Ширина кадра в фокусе (масштаб D). У слабого ТВ выбираем меньшую копию; постеры и сторонние адреса сохраняем. */
    function artPath(path, width, weak) {
        if (!/\/t\/p\/w780\//.test(path)) return path;
        var need = width * 1.1;
        var size = weak || need <= 300 ? 300 : need <= 500 ? 500 : 780;
        return path.replace('/t/p/w780/', '/t/p/w' + size + '/');
    }
    /*  Постер главной (аудит скорости 2026-12-27, пункт 4): ядро берёт копию из настройки poster_size (по умолчанию w300), а
     *  на экране постер 176 px при 1920 и 117 px при 1280. Берём наименьшую копию TMDB для постеров (w92/w154/w185) не меньше
     *  ширины на экране × devicePixelRatio: w185 — на 55 % меньше байт, декодированная картинка 540 → 206 КБ. Меняем только
     *  w300 по умолчанию и только в меньшую сторону: w200/w500, выбранные человеком, и телефоны с dpr 2–3 (нужно > 300)
     *  остаются как были. Адрес зеркала (TMDB.image) сохраняется — меняется только размер в пути. Увеличение карточки в фокусе
     *  (×1.1) не учитываем — решение: при 1920 w185 растягивается до 194 px (~5 % только у карточки в фокусе), зато экономия;
     *  с запасом ×1.1 вышла бы w342 — больше прежней w300. */
    function posterPath(path, width) {
        if (!width || !/\/t\/p\/w300\//.test(path)) return path;
        var need = width * (window.devicePixelRatio || 1);
        var size = need <= 92 ? 92 : need <= 154 ? 154 : need <= 185 ? 185 : 0;
        return size ? path.replace('/t/p/w300/', '/t/p/w' + size + '/') : path;
    }
    /** Ширина копии TMDB в адресе картинки (…/t/p/w300/… → 300); 0 — адрес не такой. */
    function artSize(url) { var m = /\/t\/p\/w(\d+)\//.exec(url || ''); return m ? +m[1] : 0; }
    function homeArt(comp) {
        var previous = [], paused = false, dead = false, scheduled = false, weak = lite(), wideWidth = 0, viewport = 0, grow = false, posterBox = {}, posterEpoch = 0, frameNo = 0;
        // screen('tv') верно и для браузера на компьютере; на desktop-главной фокус от колеса не двигается —
        // окно «рядом с фокусом» оставило бы дальние ряды без картинок (BUG-030, 2026-12-18)
        var tv = fn(Lampa.Platform, 'screen') && Lampa.Platform.screen('tv') && !desktopHome(), retryScroll;
        var maker = Lampa.Maker, poster = maker && fn(maker, 'map') && (maker.map('Card') || {}).Card;
        var episode = maker && fn(maker, 'map') && (maker.map('Episode') || {}).Card;
        // Ядро сообщает о видимости при прокрутке. На ТВ дополнительно учитываем окно пульта.
        function clear(card) {
            card.timedOut = false;
            if (!card.job) return;
            artDrop(card.job);
            card.job.cancel();
            card.job = null;
        }
        /*  Окно браузера стало шире без перезагрузки (QA 2.4.68 BUG-004: 1280 → 1920, кадры 16:9 остались w300 при ширине
         *  324–356 px). Загруженному кадру нужна копия крупнее — снимаем отметку «готов»: очередь перезапросит его один раз,
         *  когда его ряд рядом с фокусом (прежняя картинка видна, пока грузится новая). Хватает — не трогаем; окно стало уже —
         *  тоже. У ТВ размер окна не меняется; слабый ТВ всегда берёт w300 (сюда не доходит). Одно чтение раскладки — в кадре
         *  после resize (getPosterPath меряет ширину карточки один раз на размер окна). Постеры (posterPath) — так же: 1280 →
         *  1920 даёт w154 → w185. */
        function upgrade() {
            (comp.items || []).forEach(function (row) {
                (row.bsArt || []).forEach(function (card) {
                    if (!card.sized || !card.done) return;
                    var have = artSize(card.images[0].getAttribute('src')), want = 0;
                    if (!have) return;
                    try { want = artSize(card.item.getPosterPath()); } catch (e) { want = 0; }
                    if (want > have) { card.done = false; card.up = true; }
                });
            });
        }
        /*  Копию крупнее грузим в отдельную картинку (не в саму карточку): пришла — ставим её адрес карточке, она встаёт из
         *  памяти браузера без пустого кадра. Загрузку отменили (ряд ушёл от фокуса) или она не удалась — у карточки остаётся
         *  прежняя картинка: её src не снимаем, заглушка ядра img_broken.svg не появляется (ревью 2.4.68, BUG-004). Отменённую
         *  повторим, когда ряд снова рядом; неудачную — только после следующего resize. */
        function upgradeJob(card, priority) {
            var probe = new Image(), url = '';
            if (!fn(probe, 'addEventListener') || !fn(probe, 'removeAttribute')) { card.up = false; card.done = true; return null; }
            return artQueue([probe], function () {
                try { url = card.item.getPosterPath(); } catch (e) { url = ''; }
                if (!url) throw new Error('нет адреса');
                probe.src = url;
            }, priority, false, function (timedOut) {
                card.job = null;
                card.up = false;
                card.done = true;
                if (!timedOut && url && probe.naturalWidth > 0 && !dead && S.on) card.images[0].src = url;
                probe = null;
            });
        }
        function sync() {
            scheduled = false;
            frameNo++;
            if (grow) { grow = false; if (!dead && !weak && S.on) upgrade(); }
            if (retryScroll) {
                retryScroll.removeEventListener('scroll', wake, true);
                retryScroll = null;
            }
            var rows = comp.items || [], i = comp.active || 0;
            var near = [];
            if (!dead && !paused && !document.hidden) {
                near = tv ? rows.slice(Math.max(0, i - 1), i + (comp.bsRowWindow ? 3 : 2)) : rows.slice();
            }
            previous.forEach(function (row) { if (near.indexOf(row) < 0) (row.bsArt || []).forEach(clear); });
            previous = near;
            near.forEach(function (row) {
                var ahead = rows[i] === row ? 0 : rows[i + 1] === row ? 10 : 20;
                (row.bsArt || []).forEach(function (card) {
                    if (card.done) return;
                    var at = row.items.indexOf(card.item);
                    var distance = Math.abs(at - (row.active || 0));
                    if (!card.visible || at < 0 || (tv && distance > 7)) return clear(card);
                    if (tv && card.timedOut) return;
                    var priority = ahead + distance;
                    if (card.job) {
                        card.job.priority = priority;
                        return;
                    }
                    if (card.up) { card.job = upgradeJob(card, priority); return; }
                    card.job = artQueue(card.images, card.load, priority, true, function (timedOut) {
                        card.job = null;
                        card.done = !timedOut;
                        card.timedOut = timedOut;
                        // В уже видимом ряду ядро не шлёт visible второй раз.
                        if (timedOut && !tv && !retryScroll && fn(comp.html, 'addEventListener')) {
                            retryScroll = comp.html;
                            retryScroll.addEventListener('scroll', wake, true);
                        }
                    }, function () {
                        clearTimeout(card.item.img_timer);
                        clearTimeout(card.item.img_timer_next);
                    });
                });
            });
        }
        function wake() {
            if (!scheduled && !dead) { scheduled = true; frame(sync); }
        }
        function card(item, row) {
            // Карточки плагинов со своим onlyVisible оставляем им. Обычный постер и обе картинки Shots
            // запускает родной onVisible, включая его повторы, запасные адреса и отметку загрузки.
            var cs = item.components, loader, rec;
            if (!isArr(cs) || !fn(item, 'use')) return;
            for (var i = 0; i < cs.length; i++) {
                if (fn(cs[i], 'onlyVisible')) return;
                if (cs[i] === poster || cs[i] === episode) loader = cs[i];
            }
            if (!loader) return;
            // Shots посылает visible во время create, до добавления в ряд. Ставим перехват сразу
            // после создания img ядром, до обработчиков плагина. Действие очереди начнётся в кадре.
            item.use({
                onCreate: function () {
                    var imgs, original = item.getPosterPath, sized = false;
                    if (item.img && fn(item, 'getPosterPath')) imgs = [item.img];
                    else if (item.img_episode && item.img_poster) imgs = [item.img_episode, item.img_poster];
                    if (!imgs || !fn(imgs[0], 'addEventListener')) return;
                    imgs.forEach(function (im) {
                        if (/(?:^|\/)img_load\.svg$/.test(im.getAttribute('src') || '')) im.removeAttribute('src');
                    });
                    if (fn(item, 'getPosterPath') && item.params && item.params.style && item.params.style.name === 'wide') {
                        sized = true;
                        item.getPosterPath = function () {
                            var path = original.apply(this, arguments);
                            if (dead || !S.on) return path;
                            if (weak) return artPath(path, 0, true);
                            // Все штатные широкие карточки этого экрана имеют ширину 14,2 em.
                            // При переходе в следующий ряд не нужна новая синхронная раскладка.
                            if (!wideWidth || viewport !== window.innerWidth) {
                                viewport = window.innerWidth;
                                wideWidth = item.img.offsetWidth;
                            }
                            return artPath(path, wideWidth || viewport / 6, false);
                        };
                    } else if (fn(item, 'getPosterPath') && item.data && item.data.poster_path && !(item.params && item.params.style &&
                            item.params.style.name === 'collection')) {
                        // Ширина постера — одно чтение раскладки на вид карточки и размер окна (чтение на каждый ряд — +3–5 мс на
                        // нажатие при CPU ×6 в budget deep6). Вид: «Топ-10» (bs-st-card, постер 7.7em рядом с цифрой) или
                        // обычный; на ТВ — общий для всех рядов главной, на телефоне и компьютере — на ряд (ряды «Топ-10» на
                        // телефоне крупнее). Ширина 0 (ещё не в раскладке) — адрес ядра без изменений и новое чтение не раньше
                        // следующего кадра очереди. resume/resize (размер интерфейса) — мерим заново (posterEpoch).
                        sized = true;
                        item.getPosterPath = function () {
                            var path = original.apply(this, arguments);
                            if (dead || !S.on) return path;
                            var html = item.html, kind = html && /(?:^|\s)bs-st-card(?:\s|$)/.test(html.className || '') ? 'st' : 'n';
                            var holder = tv ? posterBox : (row.bsPosterBox || (row.bsPosterBox = {})), box = holder[kind];
                            if (!box || box.epoch !== posterEpoch || box.vp !== window.innerWidth || (!box.w && box.frame !== frameNo)) {
                                box = holder[kind] = { epoch: posterEpoch, vp: window.innerWidth, frame: frameNo, w: item.img.offsetWidth || 0 };
                            }
                            return posterPath(path, box.w);
                        };
                    }
                    rec = { item: item, images: imgs, job: null, visible: false, sized: sized, load: function () { loader.onVisible.call(item); } };
                    (row.bsArt || (row.bsArt = [])).push(rec);
                },
                onlyVisible: function () {
                    // После смены вида ядро может ещё держать этот экземпляр в истории.
                    cs.forEach(function (c) { if (c !== loader && fn(c, 'onVisible')) c.onVisible.call(item); });
                    if (!rec || dead || !S.on) return loader.onVisible.call(item);
                    rec.visible = true;
                    wake();
                },
                onDestroy: function () { if (rec) { clear(rec); artRemove(row.bsArt, rec); } }
            }, cs.indexOf(loader) + 1);
        }
        function visibility() {
            if (!document.hidden) { wake(); artWake(); return; }
            sync();
            // Афиша, логотип и предзагрузка вкладки могут быть ещё вне DOM.
            artRunning.slice().forEach(function (j) {
                if (!j.suspend || j.idle) return;                    // idle (логотипы сервисов) не трогаем: его suspend — только для artOff, иначе новая главная ставила их в очередь второй раз (ревью 2.4.69)
                artDrop(j);
                j.suspend();
                artPending.unshift(j);
            });
        }
        if (fn(document, 'addEventListener')) document.addEventListener('visibilitychange', visibility);
        var screen = {
            card: card, wake: wake,
            resize: function () { wideWidth = 0; posterEpoch++; grow = true; wake(); },
            resume: function () { paused = false; wideWidth = 0; posterEpoch++; wake(); artWake(); },   // artWake: отложенные idle-задания
            pause: function () { paused = true; sync(); },
            stop: function () {
                dead = true; sync();
                artRemove(artHomes, screen);
                if (fn(document, 'removeEventListener')) document.removeEventListener('visibilitychange', visibility);
            }
        };
        artHomes.push(screen);
        return screen;
    }
    /* ---------- свои экраны ---------- */

    function registerAll() {
        var L = Lampa;
        if (L.Component && fn(L.Component, 'add')) {
            L.Component.add(C_SEARCH, SearchScreen);
            L.Component.add(C_EPS, EpisodesScreen);
            L.Component.add(C_SRC, SourceScreen);
            L.Component.add(C_KAR, KaraokeScreen);
            if (ytAvail()) L.Component.add(C_YT, YoutubeScreen);     // «YouTube» с переводом — только на ТВ Samsung
        }
        if (L.Api && L.Api.sources && !L.Api.sources[NP]) L.Api.sources[NP] = npSource();
        if (L.Api && L.Api.sources && !L.Api.sources[SVC_SRC]) L.Api.sources[SVC_SRC] = svcSource();
        topAllSrc();                                       // весь «Топ 10» (31-home-window.js) — и для экрана из истории Lampa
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
    /** «Трейлер» с афиши: трейлеры знает только карточка (ядро грузит их с ней) — открыть карточку и нажать на ней «Трейлер»
     *  (40-card: S.trailerFor). Трейлера нет — карточка остаётся открытой. */
    function trailerOpen(c) {
        if (c && c.bs_play) return c.bs_play();                 // ролик YouTube «Нового года» — кнопок кроме «Смотреть» нет
        if (!c || !c.id) return;
        S.trailerFor = { id: c.id, at: Date.now() };
        openFull(c);
    }
    function openFull(c) {
        if (c && c.bs_play) return c.bs_play();
        if (!c || !c.id) return;
        if (Lampa.Router && fn(Lampa.Router, 'call')) Lampa.Router.call('full', c);
        else Lampa.Activity.push({ url: '', component: 'full', id: c.id, method: isTv(c) ? 'tv' : 'movie', card: c, source: c.source || 'tmdb' });
    }
    /** «Смотреть» с афиши: открыть карточку и нажать на ней «Смотреть» (как бот и bsstyle.js) — источник выбирает Sunic Apps. */
    function watch(c) {
        if (c && c.bs_play) return c.bs_play();
        if (!c || !c.id) return;
        var own = c.params && c.params.emit && (c.params.emit.onlyEnter || c.params.emit.onEnter);
        if (own) return own();                       // «Продолжить просмотр» — с места
        if (fn(S2(), '_watchFor')) S2()._watchFor(c.id);
        var a = null;
        try { a = Lampa.Activity.active(); } catch (e) {}
        S.heroWatch = { id: c.id, at: Date.now(), home: a };
        openFull(c);
    }
    /** «Назад» на заставке поиска источника (bssources.js veilCancel), «Смотреть» нажали на афише: карточка открыта только
     *  ради кнопки — закрываем и её, человек сразу на главной (фокус — где был, на «Смотреть»). Тестер 2.4.22 №14.
     *  Метка нажатия (S.heroWatch) — на одну заставку (тестер 2.4.23 E): первая заставка этой карточки её берёт (watchVeil),
     *  любая следующая, запуск плеера (watchDone) и закрытие этой карточки (watchActivity) — снимают. */
    function watchCancelled(id) {
        var w = S.heroWatch, all, n;
        S.heroWatch = null;
        if (!w || !w.veil || !id || w.id != id || Date.now() - w.at > 120000) return false;
        try {
            all = Lampa.Activity.all(); n = all.length;
            var top = all[n - 1], card = top && (top.card || (top.component === 'full' && top));
            if (n < 2 || top.component !== 'full' || !card || card.id != id || all[n - 2] !== w.home || (w.full && top !== w.full)) return false;
            Lampa.Activity.backward();
            return true;
        } catch (e) { log('отмена «Смотреть»', e && e.message); return false; }
    }
    /** Заставка поиска источника открылась (bssources.js veilOn): первая — для карточки с афиши, остальные снимают метку. */
    function watchVeil(id) {
        var w = S.heroWatch, a = null;
        if (!w || w.veil || !id || w.id != id) { S.heroWatch = null; return; }
        w.veil = true;
        try { a = Lampa.Activity.active(); } catch (e) {}
        if (a && a.component === 'full') w.full = a;
    }
    /** Видео пошло (bssources.js, Player 'start') — «Назад» дальше не про нажатие на афише. */
    function watchDone() { S.heroWatch = null; }
    /** Карточку, открытую с афиши, закрыли — метка ей больше не нужна. */
    function watchActivity(e) {
        var w = S.heroWatch, o;
        if (!w || !e || e.type !== 'destroy' || e.component !== 'full') return;
        o = e.object || {};
        if (w.full ? o === w.full : !(o.card || o).id || (o.card || o).id == w.id) S.heroWatch = null;
    }

    /* ---------- главная ---------- */

    function decorate(comp, object) {
        if (!comp || !fn(comp, 'use') || !comp.html || !comp.scroll || !fn(comp.scroll, 'minus')) throw new Error('у главной нет use/html/scroll.minus');
        if (comp.__bsStyle) return;
        comp.__bsStyle = 'stream';
        bodyClass('bs-stream-lite', lite());                              // «Плавный режим» могли включить после старта
        if (object.source !== NP) svcStart(object);                      // запомнена вкладка сервиса — сразу она
        var kind = object.source === NP || object.source === MINE ? 'np' : object.source === SVC_SRC ? 'svc' : 'home';
        comp.use(homeModule(comp, kind));
        if (kind === 'home' && !desktopHome()) homeWindow(comp);
    }

    /** Что показать о карточке: info bsstyle.js + рейтинг, логотип, место в топе, подпись «продолжить». */
    /** Карточка ряда CUB «Shots» (отрывок: кадр, сезон и серия, озвучка; фильм — в card_*): у неё нет ни названия, ни
     *  кадра фильма, ядро подписывает её «Серия undefined» — афиша показывала это и «Фильм» без кадра (тестер 2.4.22).
     *  Показываем фильм / сериал отрывка: название, год, тип, кадр самого отрывка, у сериала — «N сезон, M серия». */
    function shotAbout(el) {
        var sh = null, meta = [];
        try { sh = S2()._shot(el); } catch (x) { sh = null; }            // один разбор отрывка на все виды главной (bsstyle.js)
        if (!sh) return null;
        if (sh.year) meta.push({ t: sh.year });
        meta.push({ t: sh.tv ? 'Сериал' : 'Фильм' });
        return { title: sh.title, descr: '', img: sh.img, card: sh.card, tv: sh.tv, rank: null, meta: meta,
            label: ['Отрывок', sh.season ? seLabel(sh.season, sh.episode) : '', sh.voice].filter(Boolean).join(' · ') };
    }
    /** Название для заглушки постера. У отрывка «Shots» своё название — подпись ядра к пустому полю («Серия undefined»,
     *  QA 2.4.68 BUG-006): берём название его фильма; иное «undefined» не показываем (okText). */
    function phTitle(el) {
        var sh = null;
        if (el && el.card_id) { try { sh = S2()._shot(el); } catch (x) { sh = null; } }
        return sh ? sh.title : okText(el.title) || okText(el.name);
    }
    /** Афиша из ряда r: первый фильм с кадром TMDB или ролик YouTube «Нового года» (bs_about с кадром). */
    function billOf(r) {
        for (var i = 0; i < (r || []).length; i++) {
            if (r[i] && r[i].bs_about && r[i].bs_about.img) return r[i].bs_about;
            if (r[i] && r[i].backdrop_path) return about(r[i]);
        }
        return null;
    }
    function about(el) {
        if (el && el.bs_about) return el.bs_about;            // ролик YouTube «Нового года» (20-data-services: nyAbout)
        var sh = shotAbout(el);
        if (sh) return sh;
        var i = S2()._info(el);
        if (!i) return null;
        var d = i.card, r = S.ranks[kid(d)], meta = [];
        if (rating(d)) meta.push({ t: rating(d), c: 'bs-sh__match', k: kid(d) });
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

    /** Картинки логотипов в памяти (до LOGO_IMGS): логотип, который уже грузили, встаёт в том же кадре, что и фокус. */
    var LOGO_IMGS = 40;
    function logoImg(url) {
        var c = S.logoImg || (S.logoImg = { map: {}, keys: [] }), im = c.map[url];
        if (im) return im;
        im = new Image();
        im.className = 'bs-sh__logoimg';
        im.bsUrl = url;
        im.bsReady = false;
        im.bsWait = [];
        var fin = function (ok) {
            im.onload = im.onerror = null;
            im.bsReady = ok;
            // широкий тонкий логотип («ЧЕЛОВЕК ИЗ СТАЛИ», 16 : 1) в 20em шириной был ~22 px в высоту — шире, до колонки текста
            // афиши (36em); высота блока та же — ничего не сдвигается (тестер 2.4.22 №21)
            var r = ok && im.naturalHeight > 0 ? im.naturalWidth / im.naturalHeight : 0;
            if (r >= 6) im.className = 'bs-sh__logoimg ' + (r >= 11 ? 'bs-sh__logoimg--xwide' : 'bs-sh__logoimg--wide');
            if (!ok) { delete c.map[url]; c.keys = c.keys.filter(function (k) { return k !== url; }); }
            var w = im.bsWait;
            im.bsWait = [];
            for (var i = 0; i < w.length; i++) { try { w[i](ok); } catch (e) {} }
        };
        c.map[url] = im;
        c.keys.push(url);
        while (c.keys.length > LOGO_IMGS) { var old = c.keys.shift(), o = c.map[old]; delete c.map[old]; if (o && !o.parentNode) { artFree(o); o.src = ''; } }
        artImage(im, function () {
            im.onload = function () { fin(true); };
            im.onerror = function () { fin(false); };
            im.src = url;
        });
        return im;
    }
    /** Память логотипов — освободить («Стрим» выключили, последняя главная закрыта): загрузки прервать, ждущих забыть. */
    function freeLogoImgs() {
        var c = S.logoImg;
        S.logoImg = null;
        if (!c) return;
        for (var i = 0; i < c.keys.length; i++) {
            var im = c.map[c.keys[i]];
            if (!im) continue;
            artFree(im);
            im.onload = im.onerror = null;
            im.bsWait = [];
            if (!im.parentNode) im.src = '';
        }
    }
    /** Следующий кадр (старые WebKit без requestAnimationFrame — через 16 мс). */
    function frame(f) {
        var raf = window.requestAnimationFrame || window.webkitRequestAnimationFrame;
        if (typeof raf === 'function') raf.call(window, f); else setTimeout(f, 16);
    }
    /** Фон Lampa (размытый кадр на трёх холстах во весь экран) на главной «Стрима» не виден (свой кадр афиши), но ядро
     *  перерисовывает его через секунду после каждой остановки фокуса: загрузка, размытие, переход на холстах в каждом
     *  кадре — на ТВ это рывок при следующем нажатии. Карточке ряда (модули Lampa: card.use) — свой onlyFocus: вызывает
     *  все onFocus карточки, кроме того, что главная Lampa добавила ради фона (объект ровно { onEnter, onFocus }), — пока
     *  фон Lampa скрыт (главная «Стрима»). Чей-то onlyFocus уже есть — не трогаем. Замер (browser-smoke streamSmooth,
     *  CPU ×6): задачи ядра фона по 100–200 мс и перерисовка экрана в каждом кадре перехода холстов. Не делать невидимую
     *  работу на ТВ — https://www.oxagile.com/article/samsung-tizen-tv-apps-for-all-tips-for-low-end-tvs/ */
    function quietBg(card) {
        var cs = card && card.components, bg = null;
        if (!isArr(cs)) return;
        for (var i = cs.length - 1; i >= 0; i--) {
            var c = cs[i];
            if (!c || typeof c !== 'object') continue;
            if (typeof c.onlyFocus === 'function') return;
            var k = Object.keys(c);
            if (!bg && k.length === 2 && typeof c.onFocus === 'function' && typeof c.onEnter === 'function') bg = c;
        }
        if (!bg || !fn(card, 'use')) return;
        card.use({
            onlyFocus: function () {
                var self = this, args = arguments, hidden = S.on && /(^|\s)bs-stream-(home|nohead)(\s|$)/.test(document.body.className || '');
                (self.components || []).forEach(function (c) {
                    if (c && typeof c.onFocus === 'function' && (c !== bg || !hidden)) { try { c.onFocus.apply(self, args); } catch (e) { log('карточка', e && e.message); } }
                });
            }
        });
    }

    /* ---------- прочие экраны в виде «Стрима» (2.4.19): в «Стриме» весь интерфейс новый, старый вид Lampa — только в настройках.
     * Экраны источников после «Смотреть» (плагины) и торренты, закладки и история всех видов, актёр, релизы, ТВ-каналы,
     * экраны сторонних плагинов — без шапки Lampa и её размытого фона, свой заголовок; вид — CSS ниже (pagesCss). ---------- */
    var SRC_COMP = { online_mod: 'Online Mod', lampac: 'Lampac', lampac_z: 'Z01', lampacskaz: 'Skaz', lordfilm: 'Lordfilm', smotret24: 'Showy',
        smotret24_ru: 'Showy', smotret24_com: 'Showy', modss: "MODS's", mods: "MODS's", online: 'Онлайн', torrents: 'Торренты' };
    var PAGE_COMP = { favorite: 'page', bookmarks: 'page', relise: 'page', timetable: 'page', mytorrents: 'page', bstv_shop: 'page', radiovera: 'bare', tvskaz: 'bare', cub_sport: 'bare' };
    var PAGE_CLS = { src: 'bs-stream-src', page: 'bs-stream-page', bare: 'bs-stream-bare' };   // bare — экраны сторонних плагинов: свой вид, только без шапки и фона
    function pageKind(c) { return SRC_COMP.hasOwnProperty(c) ? 'src' : PAGE_COMP.hasOwnProperty(c) ? PAGE_COMP[c] : ''; }
    function pageClass(kind) { for (var k in PAGE_CLS) if (PAGE_CLS.hasOwnProperty(k)) bodyClass(PAGE_CLS[k], k === kind); }
    /** Заголовок такого экрана: название экрана ядра (без « - CUB»); пустое или имя компонента — понятное имя источника. */
    function pageTitle(o, c) {
        var t = String(o.title || '').replace(/\s+-\s+[A-Za-z0-9_ ]+$/, '');
        if (!t || t === c) t = SRC_COMP[c] || '';
        var r = o.activity && fn(o.activity, 'render') ? $(o.activity.render()).find('.activity__body').first() : null;
        if (r && r.length) r.attr('data-bs-title', t).find('.explorer__left').first().attr('data-bs-title', t);
    }

    function homeModule(comp, kind) {
        var art = homeArt(comp);
        var desktop = desktopHome(), desktopUpdate, desktopMinus;
        // афиша с кнопками — у домашней главной и у вкладки сервиса; вкладки сверху — у них же (не в «Новое и популярное»)
        var bill = kind === 'home' || kind === 'svc', obj = comp.object || {}, svc = kind === 'svc' ? svcById(obj.bs_svc) : null;
        var svcKind = svc ? svcKindOf(svc, obj.bs_svc_kind) : '', curTab = svc ? svc.id : 'all';
        var h = { dead: false, mode: bill ? 'bill' : 'rows', tabs: null, tabFocus: '', tabLast: null, tabRow: null, onTabs: false, tag: null, bill: null, waitBill: false, data: null, timer: 0, want: '', loader: null,
            layers: [], imgs: [null, null], preT: 0, front: 0, fading: false, fadeT: 0, pend: null, lastBtn: null, root: null, panel: null, info: null, empty: true, name: null, logoImg: null };

        // Раскладка от текущего окна: телефонный вид или сброс (см. homeViewport). Для окна на ПК не трогаем.
        function sizing() {
            if (desktop || h.dead) return;
            if (phoneLook()) homeViewport(comp.html); else homeViewportReset(comp.html);
        }
        // Окно перешло между «ПК» и «телефон» (граница 1024 px): раскладка и поведение экрана собираются при открытии,
        // поэтому экран пересоздаём ядром (тот же объект, та же вкладка). Один раз на экран; сразу после — тот же вид.
        function modeSwitch() {
            if (h.dead || h.remade || desktopHome() === desktop) return false;
            h.remade = true;
            setTimeout(function () { try { Lampa.Activity.replace({}, false); } catch (e) { log('главная', e && e.message); } }, 0);
            return true;
        }
        function build() {
            var root = comp.html, ground, info, btns;
            h.root = root;
            if (desktop) {
                bodyClass('bs-desktop-home', true);
                $(root).addClass('bs-sh--desktop');
                // Keep the DOM and scrollTop when an activity is archived. Only the vertical
                // TV scroller is bypassed; horizontal row scrolling still belongs to Lampa.
                desktopUpdate = comp.scroll.update;
                desktopMinus = comp.scroll.minus;
                comp.scroll.update = function () {};
                comp.scroll.minus = function () {};
                h.desktopWheel = function (e) {
                    h.desktopInteracted = false;
                    // Let the browser consume pixel deltas, but keep the global TV wheel
                    // handler from translating the same gesture into focus commands.
                    if (!e.ctrlKey) e.stopPropagation();
                };
                root.addEventListener('wheel', h.desktopWheel, false);
                // Автопрокрутка к фокусу — только после клавиш (стрелки); мышь и колесо её выключают: наведение мыши на
                // карточку у края не должно двигать страницу.
                h.desktopIntent = function (e) { h.desktopInteracted = !!(e && e.type === 'keydown' && !h.desktopPaused); };
                root.addEventListener('mousemove', h.desktopIntent, false);
                document.addEventListener('keydown', h.desktopIntent, true);
                h.desktopScroll = function () {
                    var y = root.scrollTop;
                    $(root).toggleClass('bs-desktop-up', y < (h.desktopY || 0) || y < 24);
                    bodyClass('bs-desktop-compact', y > 24);
                    h.desktopY = y;
                    desktopFeed();
                    // картинки карточек ядро грузит по Layer.visible — его вызывал скролл ядра, на desktop он выключен (2026-12-18)
                    if (!h.desktopVis) {
                        h.desktopVis = true;
                        frame(function () {
                            h.desktopVis = false;
                            if (!h.dead && h.root) try { Lampa.Layer.visible(h.root); } catch (e) {}
                        });
                    }
                };
                root.addEventListener('scroll', h.desktopScroll, false);
                $(root).addClass('bs-desktop-up');
            }
            // колесо мыши на главной «Стрим»: ядро шлёт его в «влево/вправо» (фокус по горизонтали), ряды не листались.
            // Вертикальное колесо — пульт вверх/вниз (Navigator ядра), не чаще раза в 250 мс (2026-12-18).
            if (!desktop && root && root.addEventListener && !h.wheelOn) {
                h.wheelOn = true;
                root.addEventListener('wheel', function (e) {
                    var now = Date.now();
                    if (h.dead || !window.Navigator || typeof Navigator.move !== 'function' || !e.deltaY) return;
                    if (e.preventDefault) e.preventDefault();
                    if (now - (h.wheelT || 0) < 250) return;
                    h.wheelT = now;
                    try { Navigator.move(e.deltaY > 0 ? 'down' : 'up'); } catch (x) {}
                }, { passive: false });
            }
            // QA 2026-12-18 BUG-009: Tab уводил фокус браузера (BODY / случайный элемент), а фокус Lampa не двигался.
            // Tab / Shift+Tab — тот же шаг фокуса Lampa (вправо / влево); браузер не получает свой фокус.
            if (root && root.addEventListener && !h.tabOn) {
                h.tabOn = true;
                root.addEventListener('keydown', function (e) {
                    if (h.dead || (e.key !== 'Tab' && e.keyCode !== 9) || e.ctrlKey || e.altKey || e.metaKey) return;
                    if (e.preventDefault) e.preventDefault();
                    if (!window.Navigator || typeof Navigator.move !== 'function') return;
                    try { Navigator.move(e.shiftKey ? 'left' : 'right'); } catch (x) {}
                }, false);
            }
            $(root).addClass('bs-sh bs-sh--' + kind);
            ground = div('bs-sh__ground');
            root.insertBefore(ground, root.firstChild);
            h.layers = [div('bs-sh__img', ground), div('bs-sh__img', ground)];
            div('bs-sh__shade', ground);
            h.panel = div('bs-sh__panel');
            info = h.info = div('bs-sh__info', h.panel);
            // плашка сервиса — первой в строке сведений (paint): фон — плитка сервиса, кромка — его яркий цвет
            if (svc) h.tag = heroTag(svc);
            h.logo = div('bs-sh__logo', info);
            h.name = div('bs-sh__name', h.logo);
            h.badge = div('bs-sh__badge hide', info);
            h.meta = div('bs-sh__meta', info);
            h.label = div('bs-sh__label hide', info);
            h.descr = div('bs-sh__descr', info);
            if (bill) {
                btns = div('bs-sh__btns', info);
                // владелец 2026-12-04: «Смотреть» — крупная, цвета сервиса (на «Всё» — наш синий); остальное — круглые значки
                // с подписью под ними: «Подробнее», «В список», «Трейлер»
                h.btnMain = button(btns, 'Смотреть', 'play', 'bs-sh__btn--main', function () { watch(actionCard()); });
                // цвет — плитка сервиса (тёмный его цвет); белая заливка фокуса — слой ::before поверх фона кнопки
                if (svc && svc.tile) h.btnMain.style.backgroundColor = svc.tile;
                h.ibs = [icoButton(btns, 'Подробнее', 'info', function () { openFull(actionCard()); }),
                    h.btnBook = icoButton(btns, 'В список', 'plus', function () { bookToggle(); }),
                    icoButton(btns, 'Трейлер', 'film', function () { trailerOpen(actionCard()); })];
            }
            root.insertBefore(h.panel, ground.nextSibling);
            comp.scroll.minus(h.panel);
            mode(h.mode);
            $(info).addClass('bs-sh__info--empty');
            h.empty = true;
            if (bill) { tabs(); billboard(); }
            if (desktop && h.tabs) root.insertBefore(h.tabs, h.panel);
            sizing();
        }
        function desktopFeed() {
            if (!desktop || h.dead || h.desktopPaused || !h.root || h.root.scrollHeight - h.root.scrollTop > h.root.clientHeight * 2) return;
            if (isArr(comp.loaded) && comp.loaded.length) comp.emit('pushLoaded');
            else if (!comp.next_wait) comp.emit('loadNext');
        }
        /* --- вкладки «Всё · сервисы · ＋ Мои сервисы» и «Сериалы · Фильмы» (задача 16) --- */
        function tab(box, key, text, on, cls) {
            var t = div('bs-tab selector' + (on ? ' bs-tab--on' : '') + (cls ? ' ' + cls : ''), box, text);
            t.setAttribute('data-tab', key);
            // фокус простоял SVC_PRE мс — ряды и кадр афиши этой вкладки грузим заранее; кнопка зажата — ждём, пока отпустят
            var pre = function () {
                if (h.dead || !h.onTabs || h.tabFocus !== key) return;
                if (S.keyRep) { h.preT = setTimeout(pre, SVC_PRE); return; }
                var to = tabTo(key);
                try { svcPre(to[0], to[1], prePlan({ on: on, mine: key === 'tab:mine', lite: $('body').hasClass('bs-stream-lite'), noAnim: noAnim() })); } catch (e) { log('заранее', e && e.message); }
            };
            $(t).on('hover:focus', function () {
                h.tabLast = t;
                if (key.indexOf('sub:') !== 0) h.tabRow = t;      // вверх с капсулы — сюда
                h.tabFocus = key;
                S.tabNow = key;                                     // вкладка в фокусе сейчас — её и поставит новая главная (svcGoStep)
                if (tabGhostOn()) { try { tabGhostFocus(key); } catch (e) {} }   // заготовка ещё стоит — фокус виден и в ней
                tabsScroll(h.tabs, t);                              // 7+ сервисов: вкладка в фокусе — всегда целиком на экране
                clearTimeout(h.preT);
                var to = tabTo(key);
                if (key === 'tab:mine' || on || P.key !== preKey(to[0], to[1])) svcPreDrop(false);   // фокус ушёл — загруженное заранее для другой вкладки не нужно
                if (key === 'tab:mine' || on || svcIsSection(to[0])) return;   // раздел Lampa открывается только по ОК
                // экран меняет только ОК (владелец 2026-12-05: «не переключать, пока не нажал ОК»); фокус, простоявший
                // SVC_PRE мс, только загружает её ряды и кадр заранее — по ОК смена быстрее
                h.preT = setTimeout(pre, SVC_PRE);
            }).on('hover:enter', function () {
                // главную уже перестраивают, а фокус ушёл дальше (tabStep: S.tabsFocus) — ОК на ту вкладку, где фокус теперь,
                // а не на прежнюю в фокусе (на ней смена уже идёт); капсула прежней главной и «＋ Мои сервисы» — не трогаем
                var f = h.dead ? S.tabsFocus || '' : '';
                if (f && f !== key && f.indexOf('tab:') === 0 && f !== 'tab:mine') return svcGo(f.slice(4), '', f);
                if (key === 'tab:mine') return svcPick();
                if (!on) tabGo(key);
            });
            return t;
        }
        /** Куда ведёт вкладка: [сервис или 'all', вид]. */
        function tabTo(key) { var p = key.split(':'); return p[0] === 'sub' ? [curTab, p[1]] : [p[1], '']; }
        function tabGo(key) { var to = tabTo(key); svcGo(to[0], to[1], key); }
        function tabs() {
            var bar = h.tabs = tabsBar(curTab, svc, svcKind, tab);
            h.panel.insertBefore(bar, h.panel.firstChild);
            comp.bsTabs = function () { return toTabs('', true); };   // «вниз» из меню сверху (topDown) — на строку вкладок
            secLate(0);
            // логотипы окна «Мои сервисы» — заранее, когда главная уже показана (не мешаем первому экрану)
            setTimeout(function () { try { if (!h.dead) svcLogoWarm(); } catch (e) {} }, 4000);
        }
        /* Отмеченный раздел Lampa, которого при постройке строки ещё не было: пункт меню плагина появляется позже главной
         * (тестер 2.4.25: «Спорт» cub_sport — вкладки нет после каждого запуска). Перепроверяем через SEC_LATE мс и при
         * возврате на главную (onController); появился — ставим его вкладку на своё место среди разделов, остальные вкладки
         * не трогаем. Пока фокус на строке вкладок — ждём (строка под пультом не сдвигается); force — фокус сейчас поставят
         * заново. Проверка — пара запросов к разметке меню, и только пока есть отмеченный раздел без вкладки. */
        var SEC_LATE = [1000, 2500, 5000, 10000];
        function secLate(n, force) {
            clearTimeout(h.secT);
            if (h.dead || !h.tabs) return;
            var mine = svcMine(), row = h.tabs.querySelector ? h.tabs.querySelector('.bs-tabs__row') : null, left = 0, i, j, c, t, at;
            if (!row) return;
            // вкладки, что уже есть, — одним проходом (проверка идёт и в нажатии «вниз» с вкладок: замер --budget-only)
            var have = {}, all = h.tabs.querySelectorAll('.bs-tab');
            for (i = 0; i < all.length; i++) have[all[i].getAttribute('data-tab')] = 1;
            for (i = 0; i < mine.length; i++) {
                if (have['tab:' + mine[i]]) continue;
                c = secById(mine[i]);
                if (!c) continue;
                if ((h.onTabs && !force) || !secAvail(c)) { left++; continue; }
                t = tab(row, 'tab:' + mine[i], c.name, false, 'bs-tab--sec');
                for (at = null, j = i + 1; !at && j < mine.length; j++) if (secById(mine[j])) at = tabEl('tab:' + mine[j]);   // порядок — как в «Моих сервисах»
                row.insertBefore(t, at || tabEl('tab:mine'));
            }
            if (left && n < SEC_LATE.length) h.secT = setTimeout(function () { secLate(n + 1); }, SEC_LATE[n]);
        }
        function tabEl(key) {
            var all = h.tabs && h.tabs.querySelectorAll ? h.tabs.querySelectorAll('.bs-tab') : [];
            for (var i = 0; i < all.length; i++) if (all[i].getAttribute('data-tab') === key) return all[i];
            return null;
        }
        /** Капсула «Сериалы · Фильмы» под вкладками (или null) и её выбранный вид. */
        function subBox() { return h.tabs && h.tabs.querySelector ? h.tabs.querySelector('.bs-tabs__sub') : null; }
        function subOn() { var b = subBox(); return b ? b.querySelector('.bs-tab--on') || b.querySelector('.bs-tab') : null; }
        function inSub(el) { return !!el && !!el.parentNode && el.parentNode === subBox(); }
        /** На вкладки. key — на эту вкладку; top — пришли из меню сверху: на строку вкладок (не на капсулу). Снизу (с афиши)
         *  — на ту, где был фокус, а впервые — на ближайшую сверху: капсулу (есть) или выбранную вкладку. */
        function toTabs(key, top) {
            if (!h.tabs || h.dead || topNoTabs(kind)) return false;   // меню сверху: на «Всё» вкладок нет
            var C = Lampa.Controller;
            if (key) h.tabLast = tabEl(key) || h.tabLast;
            else if (top && inSub(h.tabLast)) h.tabLast = h.tabRow || null;
            else if (!top && !h.tabLast) h.tabLast = subOn();
            if (bill && h.bill && h.mode !== 'bill') { mode('bill'); paint(h.bill, true); }
            h.onTabs = true;
            $(h.panel).addClass('bs-sh--tabs');
            C.add(CT_TABS, {
                link: comp,
                toggle: function () {
                    if (h.dead || !h.tabs) return C.toggle('content');
                    C.collectionSet(h.tabs);
                    C.collectionFocus(h.tabLast || tabEl('tab:' + curTab) || false, h.tabs);
                },
                // две строки (владелец 2026-12-05): вкладки сервисов и под ними капсула «Сериалы · Фильмы»; по строке ходим
                // влево / вправо сами (не по геометрии); вниз: вкладки → капсула → афиша; вверх: капсула → вкладка, где был
                // фокус (иначе выбранная), со строки вкладок — в меню сверху (topKey: фокус не сдвинулся)
                // (главную уже перестраивают — h.dead: строки нет, пульт ждёт новую главную; как tabStep)
                up: function () { if (h.dead) return; if (inSub(h.tabLast)) focusTab(h.tabRow || tabEl('tab:' + curTab)); },
                down: function () { if (h.dead) return; var u = !inSub(h.tabLast) && subOn(); if (u) focusTab(u); else leaveTabs(); },
                left: function () { if (!tabStep(-1) && !S.keyRep && !TN.on) C.toggle('menu'); },     // зажатое «влево» в полосу не выезжает
                right: function () { tabStep(1); },
                back: function () { leaveTabs(); }
            });
            C.toggle(CT_TABS);
            return true;
        }
        function focusTab(el) { if (el) Lampa.Controller.collectionFocus(el, h.tabs); }
        function tabStep(d) {
            var f = h.tabLast, line = f && f.parentNode, sib = line && line.querySelectorAll ? line.querySelectorAll('.bs-tab') : [], i;   // только своя строка
            for (i = 0; i < sib.length; i++) if (sib[i] === f) break;
            var n = sib[i + d];
            if (!n || i >= sib.length) return false;
            if (h.dead) {
                // главную уже перестраивают (Activity.replace на новую вкладку), а пульт ещё у этой строки: нажатие не теряем —
                // новая главная поставит фокус на эту вкладку (S.tabsFocus, onController); ОК сейчас — смена на неё (hover:enter)
                h.tabLast = n;
                S.tabsFocus = n.getAttribute('data-tab') || '';
                try { tabGhostFocus(S.tabsFocus); } catch (e) {}
                return true;
            }
            focusTab(n);
            return true;
        }
        function offTabs() {
            S.tabNow = '';
            if (!h.onTabs) return;
            clearTimeout(h.preT);
            h.onTabs = false;
            if (h.panel) $(h.panel).removeClass('bs-sh--tabs');
            secLate(SEC_LATE.length);
        }
        function leaveTabs() {
            offTabs();
            if (toBill()) return;
            if (comp.items && comp.items.length) toRows(); else toTabs();
        }
        /** Круглая кнопка-значок с подписью под ней (фокус — у круга; подпись светлеет вместе с ним). */
        function icoButton(box, text, icon, act) {
            var w = div('bs-sh__ib', box), b = button(w, '', icon, 'bs-sh__btn--ic', act);
            b.bsLabel = div('bs-sh__ibl', w, text);
            return b;
        }
        /** «В список» (закладка Lampa 'book') у карточки афиши: значок ＋ / ✓ и подпись «В список» / «В списке». */
        /** Афиша — ролик YouTube: «Подробнее», «В список», «Трейлер» у него нет — прячем (и пульт на них не попадает). */
        function ytBill(on) {
            for (var i = 0; i < (h.ibs || []).length; i++) {
                flip(h.ibs[i].parentNode, 'hide', on);
                flip(h.ibs[i], 'selector', !on);
            }
        }
        function actionCard() { var a = desktop && h.data ? h.data : h.bill; return a && a.card; }
        function bookOn() { var c = actionCard(), on = false; try { on = !!c && !!Lampa.Favorite.check(c).book; } catch (e) {} return on; }
        function bookSync() {
            var b = h.btnBook;
            if (!b || h.dead) return;
            var on = bookOn();
            if (b.bsOn === on) return;
            b.bsOn = on;
            b.innerHTML = ICONS[on ? 'check' : 'plus'];
            b.bsLabel.textContent = on ? 'В списке' : 'В список';
            $(b).toggleClass('bs-sh__btn--on', on);
        }
        function bookToggle() {
            var c = actionCard();
            if (!c || !c.id || !Lampa.Favorite || !fn(Lampa.Favorite, 'toggle')) return;
            bookFlip(c);
            bookSync();
        }
        function button(box, text, icon, cls, act) {
            var b = div('bs-sh__btn selector ' + cls, box);
            b.innerHTML = ICONS[icon];
            span(b, text);
            $(b).on('hover:enter', function () { try { act(); } catch (e) { log('кнопка', e && e.message); } })
                .on('hover:focus', function () { h.lastBtn = b; });
            return b;
        }
        /** Афиша ↔ ряды. Классы режима — на панели афиши (вкладки, текст, кнопки) и на прокрутке рядов, НЕ на корне
         *  главной: класс на общем предке рядов заставлял пересчитывать стили всех карточек (772 элемента, ~60 мс из
         *  100 мс нажатия «вниз» при процессоре ×6; норма — 16 мс). */
        function mode(m) {
            var b = m === 'bill';
            if (h.dead) return;                                     // главную закрыли: узлы отпущены (onDestroy)
            h.mode = m;
            if (h.panel) $(h.panel).toggleClass('bs-sh--bill', b).toggleClass('bs-sh--rows', !b);
            if (!h.scrollEl || !h.scrollEl.nodeType) { try { h.scrollEl = comp.scroll && fn(comp.scroll, 'render') ? comp.scroll.render(true) : null; } catch (e) { h.scrollEl = null; } }
            if (h.scrollEl) $(h.scrollEl).toggleClass('bs-sc--bill', b);
        }
        /** Афиша: № 1 топа фильмов дня с кадром; нет — популярное за неделю. */
        function billboard() {
            var set = function (r) {
                if (h.dead || h.bill) return;
                h.bill = billOf(r);
                if (!h.bill) return;
                ytBill(!!(h.bill.card && h.bill.card.bs_play));
                bookSync();
                // главная открылась раньше афиши (стиль сменили в настройках, медленная сеть) — фокус ушёл в ряды; человек не
                // двигался — на афишу, как при обычном старте
                if (h.waitBill) { h.waitBill = false; if (untouched() && toBill()) return; }
                if (h.mode === 'bill') paint(h.bill, true);
            };
            if (svc) {
                var rs = svcRowsOf(svc, svcKind), r0 = rs[0];
                // афиша — из ряда TMDB; у «Музыки» и «Клипов» рядов TMDB нет — из первого ряда роликов (у каналов кадра нет)
                for (var k = 0; k < rs.length; k++) if (!NY_DATA_ROWS[rs[k]]) { r0 = rs[k]; break; }
                if (NY_DATA_ROWS[r0]) for (k = 0; k < rs.length; k++) if (NY_DATA_ROWS[rs[k]] !== 'ch') { r0 = rs[k]; break; }
                return r0 === 'chart' ? svcBillRow(svc, svcKind, set) : svcRow(svc, svcKind, r0, set);   // чарта нет — афиша из следующего ряда
            }
            top10('movie', function (r) { set(r); if (!h.bill) hot(set); });
        }

        /* --- фокус --- */
        function toBill(menuFocus) {
            if (!bill || !h.bill || h.dead) return false;
            var C = Lampa.Controller;
            offTabs();
            mode('bill');
            function paintBill() {
                if (h.dead || h.mode !== 'bill') return;
                paint(h.bill, true);
                if (!h.onTabs) tabsScroll(h.tabs, tabEl('tab:' + curTab));
            }
            if (menuFocus && comp.bsRowWindow) frame(paintBill);
            else paintBill();
            // как у Netflix: на афише ряды снова с начала — вниз попадёт в первый ряд
            if (comp.active && comp.items && comp.items[0]) {
                comp.active = 0;
                if (comp.bsRowWindow) comp.bsRowWindow(true);
                else {
                    try { if (fn(comp.scroll, 'update') && fn(comp.items[0], 'render')) comp.scroll.update(comp.items[0].render(true), true); } catch (e) {}
                }
                art.wake();
            }
            C.add(BILL, {
                link: comp,
                toggle: function () {
                    if (h.dead || !h.panel) return C.toggle('content');     // главную закрыли, а контроллер остался у ядра
                    C.collectionSet(h.panel);
                    C.collectionFocus(h.lastBtn || h.btnMain || false, h.panel);
                },
                // вверх — на вкладки через ИХ контроллер (toTabs): раньше Navigator сам переносил фокус на вкладку, пульт
                // оставался у афиши (h.onTabs = false) — и загрузка вкладки заранее (фокус на ней) не работала до первого ОК
                up: function () { if (!toTabs() && Navigator.canmove('up')) Navigator.move('up'); },
                down: function () {
                    // Штатные кнопки афиши стоят в одной строке. Под ними всегда первый ряд фильмов.
                    if (kind === 'home' && h.lastBtn && fn(Navigator, 'getFocusedElement') && Navigator.getFocusedElement() === h.lastBtn) return toRows();
                    if (Navigator.canmove('down')) Navigator.move('down'); else toRows();
                },
                // меню сверху (15-topnav.js): левой полосы нет — «влево» с края афиши ничего не делает (владелец 2026-12-10: «влево на
                // «Смотреть» — вспышка левого меню»: ядро открывало спрятанное меню, topTake возвращало фокус)
                left: function () { if (Navigator.canmove('left')) Navigator.move('left'); else if (!S.keyRep && !TN.on) C.toggle('menu'); },
                right: function () { if (Navigator.canmove('right')) Navigator.move('right'); },
                back: function () { comp.emit('back'); }
            });
            // При Назад из рядов пульт сразу переходит в верхнее меню.
            // Промежуточный фокус на кнопке афиши заставлял ядро пересчитать раскладку дважды.
            if (!menuFocus) C.toggle(BILL);
            return true;
        }
        /** Фокус всё ещё там, куда его поставил старт главной: первая карточка первого ряда этой главной. */
        function untouched() {
            try {
                var a = Lampa.Activity.active(), en = Lampa.Controller.enabled() || {};
                if (!a || !a.activity || a.activity.component !== comp || (en.name !== 'items_line' && en.name !== 'content') || (comp.active || 0) !== 0) return false;
                var it = comp.items && comp.items[0], r = it && fn(it, 'render') ? it.render(true) : null, f = r && r.querySelector ? r.querySelector('.card') || r.querySelector('.items-line__body .selector') : null;   // первый ряд может быть любым (ядро 3.5.1: порядок рядов меняет человек; у «Shots» карточки — .card-episode)
                return !!f && /(^|\s)focus(\s|$)/.test(f.className || '');
            } catch (e) { return false; }
        }
        function toRows() {
            offTabs();
            var it = comp.items && comp.items[comp.active || 0];
            // Если сохранена первая плитка, штатный выбор первой даст тот же фокус без проверки
            // offsetParent после снятия фокуса с кнопок афиши (пересчёт всех карточек).
            if (kind === 'home' && h.mode === 'bill' && it && it.bsCardWindow && it.last && it.active === 0 &&
                it.scroll.render(true).querySelector('.selector:not(.hide)') === it.last) it.last = null;
            if (it && fn(it, 'toggle')) it.toggle(); else Lampa.Controller.toggle('content');
        }

        /* --- афиша / сведения о карточке в фокусе ---
         *  Текст (название, значок топа, строка сведений, описание) — сразу, в том же кадре, что и фокус. Кадр и логотип —
         *  после остановки фокуса (HERO_MS): при удержании пульта ТВ не грузит и не декодирует каждый промежуточный кадр. */
        function show(el, data, deferDetails) {
            var a = about(el);
            if (!a || h.dead) return;
            a.near = near(el, data);
            paint(a, false, deferDetails);
        }
        /** Соседи карточки в ряду — их логотипы загрузим заранее (следующее нажатие покажет логотип сразу). */
        function near(el, data) {
            var r = data && isArr(data.results) ? data.results : null, i = r ? r.indexOf(el) : -1, out = [];
            if (i < 0) return out;
            if (r[i + 1]) out.push(r[i + 1]);
            if (i > 0 && r[i - 1]) out.push(r[i - 1]);
            return out;
        }
        /* paint — на каждое движение фокуса по ряду (в том же нажатии, что и фокус): только то, что изменилось, и без jQuery
         * (поиск $('body') и toggleClass на каждом нажатии) — замер «плавно» 2.4.25: своё на нажатие при процессоре ×6 — до
         * 33 мс при пределе 16 (browser-smoke --budget-only). Что видно — то же самое. */
        function paint(a, instant, deferDetails) {
            if (h.dead || !h.panel) return;
            h.data = a;
            if (desktop || a === h.bill) bookSync();             // desktop actions follow the displayed title
            if (h.empty) { flip(h.info, 'bs-sh__info--empty', false); h.empty = false; }
            setTitle(a, lightVer() ? null : logoKnown(a.card));        // «Облегчённая версия» — название только текстом
            // Название и логотип должны совпадать с фокусом уже в первом кадре.
            // Остальные сведения обновляем один раз для оставшейся в фокусе карточки.
            if (deferDetails) frame(function () {
                if (!h.dead && h.mode === 'rows' && h.data === a) paintDetails(a, false);
            });
            else paintDetails(a, instant);
        }
        /** Места в «Топ-10» сервиса этой вкладки (ряд с меткой top) — для строки «ТОП 10» афиши (paintDetails). */
        function svcRanks(data) {
            if (h.dead || kind !== 'svc' || !svc || !isArr(data)) return;
            for (var i = 0, n = 0; i < data.length; i++) {
                var d = data[i], r = d && d.bs_mark === 'top' && isArr(d.results) ? d.results : null;
                if (!r) continue;
                if (!h.ranks) h.ranks = {};
                for (var j = 0; j < r.length && j < 10; j++) if (r[j] && r[j].id) { h.ranks[kid(r[j])] = { n: r[j].bs_rank > 0 ? r[j].bs_rank : j + 1, tv: !!(r[j].name && !r[j].title) || svcKind === 'tv', of: svc.name }; n++; }
            }
            if (n && h.data && !h.dead) paintRank(h.data);            // афиша уже нарисована — дописать только её строку (кадр и логотип не трогаем: при удержании кнопки грузились бы для промежуточной карточки — ревью 2.4.69)
        }
        function paintRank(a) {
            // вкладка сервиса: место — в «Топ-10» этого сервиса (его ряд на этой главной), а не в общем топе дня: у первого в
            // ряду «Топ-10 сериалов Netflix» афиша писала «№ 3 среди сериалов сегодня» (тестер 2.4.68). Нет в топе сервиса — строки нет;
            // ряд с номерами у сервиса теперь только настоящий недельный чарт (chart) — «№ N среди … Netflix за неделю»
            var r = kind === 'svc' ? (a.card && h.ranks && h.ranks[kid(a.card)]) || null : a.rank, rk = r ? r.n + '|' + (r.tv ? 1 : 0) + (r.of ? '|' + r.of : '') : '';
            if (h.rankKey !== rk) {
                h.rankKey = rk;
                h.badge.innerHTML = '';
                if (r) heroBadge(h.badge, r);
                flip(h.badge, 'hide', !r);
                flip(h.info, 'bs-sh__info--rank', !!r);              // CSS: строка «ТОП 10» есть — под капсулой логотип ниже (2.4.24)
            }
        }
        function paintDetails(a, instant) {
            paintRank(a);
            if (h.metaFor !== a) {
                h.metaFor = a;
                heroMeta(h.meta, a, h.tag, svc && svc.color);
            }
            if (h.labelText !== a.label) { h.labelText = a.label; h.label.textContent = a.label; flip(h.label, 'hide', !a.label); }
            if (h.descrText !== a.descr) { h.descrText = a.descr; h.descr.textContent = a.descr; }
            clearTimeout(h.timer);
            if (instant) settle(a);
            else h.timer = setTimeout(function () { if (h.data === a) settle(a); }, hasCls(document.body, 'bs-stream-lite') ? HERO_LITE_MS : HERO_MS);
        }
        /** Класс c у el — есть (on) или нет; className меняем, только если правда меняется. */
        function flip(el, c, on) {
            if (!el || hasCls(el, c) === !!on) return;
            el.className = on ? (el.className ? el.className + ' ' : '') + c : (' ' + el.className + ' ').replace(' ' + c + ' ', ' ').replace(/^\s+|\s+$/g, '');
        }
        /** Фокус остановился: кадр, логотип (не знаем — запрос TMDB), логотипы соседей — заранее. */
        function settle(a) {
            if (lightVer()) return picture('');                       // «Облегчённая версия»: без кадра и логотипов (lightVer, 00-core.js)
            picture(a.img);
            if (logoKnown(a.card) === null) logo(a.card, function (url) { if (!h.dead && h.data === a && url && !lightVer()) setTitle(a, url); });   // настройку включили, пока шёл запрос — логотип не ставим
            (a.near || []).forEach(function (c) { logo(c, function (url) { if (url && !h.dead && h.data === a && !document.hidden && !lightVer()) logoImg(url); }, true); });
        }
        /** Название: текст — сразу; логотип — поверх текста, когда картинка готова (из памяти — в том же кадре, иначе
         *  проявляется). Высота блока постоянная (7,2em) — ничего не прыгает. Логотип другой карточки не остаётся ни на кадр. */
        function setTitle(a, url) {
            var lg = h.logo, cur = h.logoImg;
            // картинка логотипа одна на все главные (logoImg): другая главная могла забрать её к себе — тогда она уже не наша
            if (cur && cur.parentNode !== lg) { h.logoImg = cur = null; flip(lg, 'bs-sh__logo--img', false); }
            if (lg.getAttribute('data-title') !== a.title) {
                lg.setAttribute('data-title', a.title);
                h.name.textContent = a.title;
                if (cur && cur.parentNode) cur.parentNode.removeChild(cur);
                h.logoImg = cur = null;
                flip(lg, 'bs-sh__logo--img', false);
            }
            if (!url || (cur && cur.bsUrl === url)) return;
            var im = logoImg(url), put = function (now) {
                if (h.dead || h.data !== a || lg.getAttribute('data-title') !== a.title || lightVer()) return;
                if (h.logoImg && h.logoImg.parentNode) h.logoImg.parentNode.removeChild(h.logoImg);
                h.logoImg = im;
                lg.appendChild(im);
                flip(lg, 'bs-sh__logo--now', !!now);
                if (now) { flip(lg, 'bs-sh__logo--img', true); return; }
                // картинка уже в блоке (прозрачная) — проявить в следующем кадре, иначе переход не сработает
                frame(function () { if (h.logoImg === im) flip(lg, 'bs-sh__logo--img', true); });
            };
            if (im.bsReady) put(true);
            else im.bsWait.push(function (ok) { if (ok) put(false); });
        }
        /*  Кадр показываем только готовым: после img.decode() (старые движки — onload и следующий кадр), см. heroLoad. Кадр,
         *  загруженный заранее (остановка фокуса на вкладке), берём готовым (preTake). Фокус ушёл раньше — загрузку обрываем. */
        function picture(url) {
            if (url === h.want) return;
            h.want = url;
            if (h.loader) { heroFree(h.loader); h.loader = null; }
            if (!url) return swap('', null);
            var im = preTake(url) || new Image();
            h.loader = im;
            heroLoad(im, url, function (ok) {
                if (h.loader !== im) return;
                h.loader = null;
                if (ok) swap(url, im); else { heroFree(im); swap('', null); }
            });
        }
        /** Новый кадр — верхний слой проявляется поверх старого (старый остаётся целиком под ним: провала в чёрное нет);
         *  после перехода старый слой убираем и освобождаем его картинку (память ТВ). Пока идёт переход, следующий кадр
         *  ждёт его конца. */
        /*  im — декодированная картинка кадра: держим ссылку, пока кадр на экране (браузер не выбросит декодированное), и
         *  отпускаем вместе со слоем (h.imgs — по одной на слой, всего не больше двух). Идёт смена вкладки (заготовка поверх
         *  экрана, tabGhostOn) — кадр встаёт сразу, без своего перехода: заготовку над ним снимаем сразу. */
        function swap(url, im) {
            if (h.dead || h.layers.length < 2) { heroFree(im); return; }
            if (h.fading) { if (h.pend) heroFree(h.pend.im); h.pend = { url: url, im: im || null }; return; }
            var inst = tabGhostOn(), to = 1 - h.front, next = h.layers[to], prev = h.layers[h.front], was = h.front;
            var ms = noAnim() || inst ? 0 : hasCls(document.body, 'bs-stream-lite') ? FADE_LITE_MS : FADE_MS;
            next.style.backgroundImage = url ? 'url("' + url.replace(/"/g, '%22') + '")' : 'none';
            heroFree(h.imgs[to]);
            h.imgs[to] = im || null;
            $(prev).removeClass('bs-top');
            $(next).toggleClass('bs-now', inst).addClass('bs-top bs-on');
            h.front = to;
            h.fading = true;
            clearTimeout(h.fadeT);
            if (inst) tabGhostPoke();
            h.fadeT = setTimeout(function () {
                h.fading = false;
                if (h.dead) return;
                $(prev).removeClass('bs-on bs-now');
                prev.style.backgroundImage = 'none';
                heroFree(h.imgs[was]);                              // прежний кадр ушёл — его картинку отпускаем
                h.imgs[was] = null;
                ghostKeepDrop(next.parentNode);                     // кадр от заготовки вкладки (tabGhostKeep) — под новым, больше не нужен
                if (!h.pend) return;
                // следующий кадр ждал конца перехода и ляжет в этот же, только что погашенный слой: браузер должен увидеть
                // opacity 0 между «сняли bs-on» и «поставили bs-on», иначе кадр встал бы рывком, без растворения. Не через
                // getComputedStyle (пересчёт стиля всей страницы внутри задачи — замер --budget-only), а через кадр: после
                // двух requestAnimationFrame стиль со снятым bs-on браузер уже посчитал сам. Пока ждём — кадр по-прежнему
                // в h.pend (новый заменяет его, как во время перехода).
                h.fading = true;
                frame(function () { frame(function () {
                    h.fading = false;
                    var p = h.pend;
                    h.pend = null;
                    if (h.dead) { if (p) heroFree(p.im); return; }
                    if (p) swap(p.url, p.im);
                }); });
            }, ms + 40);
        }

        /* --- карточки в рядах: топ, начатое, скоро --- */
        function desktopReveal(view) {
            if (!desktop || !h.desktopInteracted || h.dead || !h.root || !view) return;
            var box = view.getBoundingClientRect(), viewport = h.root.getBoundingClientRect();
            var nav = TN.el && TN.el.getBoundingClientRect(), tabs = h.tabs && h.tabs.getBoundingClientRect();
            var pad = Math.max(8, view.offsetHeight * .08), top = Math.max(viewport.top, nav ? nav.bottom : 0) + pad;
            if (tabs && hasCls(h.root, 'bs-desktop-up')) top = Math.max(top, tabs.bottom + pad);
            var bottom = Math.min(viewport.bottom, window.innerHeight * .95) - pad;
            if (box.top < top) h.root.scrollTop -= top - box.top;
            else if (box.bottom > bottom) h.root.scrollTop += box.bottom - bottom;
        }
        function card(item, el, data) {
            var r = item && fn(item, 'render') ? item.render(true) : null;
            if (!r || !r.appendChild) return;
            var view = r.querySelector ? r.querySelector('.card__view') : null;
            // Native desktop scrolling must also reveal keyboard/mouse focus. TV
            // keeps its existing transform controller and does no extra layout work.
            if (desktop) $(r).on('hover:focus', function () { desktopReveal(view || r); });
            if (data.bs_mark === 'svc') return svcTile(r, view, el);
            if (view) placeholder(view, kind === 'home' && hasCls(r, 'card--wide') ? null : phTitle(el));
            voteBadge(r, el, h);
            if (data.bs_mark === 'top') {
                // настоящее место в чарте (bs_rank, ряд Netflix: № 1 мог не найтись), иначе — порядок в ряду
                var n = el.bs_rank > 0 ? el.bs_rank : data.results.indexOf(el) + 1;
                if (n < 1 || n > 10) return;
                $(r).addClass('bs-st-card' + (n === 10 ? ' bs-st-card--10' : ''));
                var num = div('bs-st-num' + (n === 10 ? ' bs-st-num--10' : ''), null, String(n));
                r.insertBefore(num, r.firstChild);
                if (view && phoneLook()) topTitle(view, el);
            } else if (data.bs_mark === 'cont' && view && el.bs_progress > 0) {
                var bar = div('bs-sp', view), fill = div('', bar);
                fill.style.width = Math.round(el.bs_progress * 100) + '%';
            } else if (data.bs_mark === 'soon' && view && el.release_date && String(el.release_date) > today()) {
                div('bs-ssoon', view, dateRu(el.release_date));
            }
        }
        /** Плитка «Ваши сервисы»: название в цвете сервиса (без логотипа), «＋ Добавить» — пунктиром. */
        function svcTile(r, view, el) {
            var s = svcById(el.bs_svc_tile), add = el.bs_svc_tile === '+', bg = el.bs_tile_bg || (s ? s.tile : '');
            $(r).addClass('bs-svt' + (add ? ' bs-svt--add' : ''));
            if (!view) return;
            if (bg) view.style.backgroundColor = bg;
            if (el.bs_tile_img) {                                   // «Новый год»: клип или канал — картинка и подпись внизу
                $(r).addClass('bs-svt--img bs-svt--' + (el.bs_tile_kind || 'clip'));
                var im = document.createElement('img');
                im.className = 'bs-svt__img';
                im.setAttribute('alt', '');
                im.onerror = function () { if (im.parentNode) im.parentNode.removeChild(im); };
                im.src = el.bs_tile_img;
                view.appendChild(im);
            }
            div('bs-svt__n', view, s && !el.bs_tile_img ? s.name : el.bs_tile_name || el.title || '＋ Добавить');
        }
        /** Ряды ниже фокуса. Ядро строит следующий ряд только в конце анимации прокрутки (и не чаще раза в 300 мс), а новую
         *  порцию просит, когда прокрутка дошла до конца. Если идти вниз быстрее (зажать «вниз», 10 нажатий по 250 мс), фокус
         *  вставал на последнем построенном ряду: прокрутка упёрлась, достраивать некому — «вниз» не работал, пока не нажмёшь
         *  «вверх». Поэтому на каждом «вниз» сами держим два ряда ниже фокуса: готовый кусок — строим, нет — просим порцию
         *  (и через 500 мс строим пришедшее); ряд добавился — прокрутку ставим по ряду в фокусе. */
        function feed(c, again) {
            if (h.dead || !isArr(c.items) || !c.items.length || (c.active || 0) < c.items.length - 2) return;
            var n = c.items.length;
            if (isArr(c.loaded) && c.loaded.length) c.emit('pushLoaded');
            else if (!again && !c.next_wait) {
                c.emit('loadNext');
                clearTimeout(h.feedT);
                h.feedT = setTimeout(function () { try { feed(c, true); } catch (e) {} }, 500);
            }
            if (c.items.length > n && c.items[c.active] && fn(c.scroll, 'update')) c.scroll.update(c.items[c.active].render(true));
        }
        function stop() {
            if (desktop) {
                bodyClass('bs-desktop-home', false);
                bodyClass('bs-desktop-compact', false);
                if (h.root) {
                    h.root.removeEventListener('wheel', h.desktopWheel, false);
                    h.root.removeEventListener('scroll', h.desktopScroll, false);
                    h.root.removeEventListener('mousemove', h.desktopIntent, false);
                }
                if (h.desktopIntent && fn(document, 'removeEventListener')) document.removeEventListener('keydown', h.desktopIntent, true);
                if (desktopUpdate) comp.scroll.update = desktopUpdate;
                if (desktopMinus) comp.scroll.minus = desktopMinus;
            }
            if (phoneLook()) bodyClass('bs-stream-touch-tabs', false);
            h.dead = true;
            voteFree(h);
            art.stop();
            clearTimeout(h.feedT);
            clearTimeout(h.timer);
            clearTimeout(h.fadeT);
            clearTimeout(h.preT);
            // картинки афиши отпускаем: загрузку обрываем, декодированное не держим
            heroFree(h.loader);
            if (h.pend) heroFree(h.pend.im);
            heroFree(h.imgs[0]);
            heroFree(h.imgs[1]);
            h.loader = h.pend = null;
            h.imgs = [null, null];
        }
        function plain(e) {
            log('главная', e && e.message);
            stop();
            try {
                if (h.scrollEl) $(h.scrollEl).removeClass('bs-sc--bill');
                $(comp.html).removeClass('bs-sh bs-sh--home bs-sh--np bs-sh--svc').children('.bs-sh__panel, .bs-sh__ground').remove();
                comp.scroll.minus();
            } catch (x) {}
            // фона экрана больше нет — сезонный слой (стоял сразу за ним) обратно под окно Lampa, не над рядами
            try { if (fn(window.BSSeason, 'place')) BSSeason.place(); } catch (x) {}
        }

        return {
            onCreate: function () { S.homes = (S.homes || 0) + 1; try { build(); } catch (e) { plain(e); } },
            onStart: function () { art.resume(); h.desktopPaused = false; if (desktop) { bodyClass('bs-desktop-home', true); h.desktopScroll(); } else sizing(); },
            onPause: function () { art.pause(); h.desktopPaused = true; if (desktop) { bodyClass('bs-desktop-home', false); bodyClass('bs-desktop-compact', false); } if (phoneLook()) bodyClass('bs-stream-touch-tabs', false); },
            onResize: function () { art.resize(); if (!modeSwitch()) sizing(); },
            onController: function (ctrl) {
                if (h.dead || !ctrl || !bill) return;
                var t = ctrl.toggle;
                // главная открылась или вернулись на неё — на афише (как у Netflix), если были на ней
                ctrl.toggle = function () {
                    if (desktop) return t.apply(this, arguments);
                    // сменили вкладку пультом — фокус снова на вкладках; был на вкладках (ушли в полосу и вернулись) — туда же
                    try { secLate(SEC_LATE.length, true); } catch (x) {}  // вернулись на главную: раздел мог появиться — его вкладку до фокуса
                    if (S.tabsFocus) { var f = S.tabsFocus; S.tabsFocus = ''; if (toTabs(f)) return; }
                    if (h.onTabs && toTabs()) return;
                    if (kind === 'svc' && h.empty0 && !(comp.items && comp.items.length) && toTabs()) return;   // у сервиса пусто — на вкладки
                    if (h.mode === 'bill') {
                        if (h.bill && toBill()) return;
                        if (!h.bill) h.waitBill = true;                   // афиши ещё нет — ряды; афиша заберёт фокус, когда придёт
                    }
                    return t.apply(this, arguments);
                };
            },
            onInstance: function (item, data) {
                // Rows arrive asynchronously; size their cards after the core appends them.
                if (desktop) frame(function () { desktopFeed(); });
                else frame(function () { sizing(); });
                if (h.dead || !data) return;
                try {
                    if (data.bs_mark === 'svc') {
                        // ролик YouTube «Нового года» — сведения над рядами следуют за фокусом, как у фильма (у плиток сервисов и каналов их нет)
                        if (item && fn(item, 'use')) item.use({ onActive: function (c, el) { if (h.mode !== 'rows') mode('rows'); if (el && el.bs_about) show(el, data, !!item.bsCardWindow); }, onAppend: function (c, el) { try { card(c, el, data); } catch (e) {} } });
                        return;
                    }
                    if (data.bs_mark !== 'top' && S2()._widen(data, true) && item && item.params && item.params.items) item.params.items.view = Math.min(item.params.items.view || 7, 7);
                    if (item && fn(item, 'use')) item.use({
                        onActive: function (c, el) {
                            art.wake();
                            if (h.mode !== 'rows') mode('rows');
                            show(el, data, !!item.bsCardWindow);
                        },
                        onInstance: function (c) { try { quietBg(c); art.card(c, item); } catch (e) {} },
                        onAppend: function (c, el) { try { card(c, el, data); } catch (e) {} }
                    });
                } catch (e) { log('ряд', e && e.message); }
            },
            onBuild: function (data) {
                tabGhostPoke();                                   // ряды пришли — заготовке новой вкладки пора проверить готовность
                try { svcRanks(data); } catch (e) { log('топ сервиса', e && e.message); }
                if (h.dead || h.data || bill || !isArr(data)) return;
                for (var i = 0; i < data.length; i++) {
                    var r = data[i] && data[i].results;
                    if (isArr(r) && r.length && about(r[0])) { paint(about(r[0]), true); break; }
                }
            },
            onEmpty: function () {
                if (kind !== 'svc' || h.dead || !h.panel) return plain(null);
                h.empty0 = true;
                // у сервиса ничего не пришло (нет сети, пустой ответ) — вкладки остаются, можно уйти на другую
                $(h.info).removeClass('bs-sh__info--empty');
                h.empty = false;
                h.name.textContent = 'Не удалось загрузить';
                h.descr.textContent = 'Проверьте интернет или выберите другую вкладку';
                h.metaFor = h.labelText = h.descrText = null;             // панель переписана мимо paint — в следующий раз заново
                if (h.tag) { h.meta.innerHTML = ''; h.meta.appendChild(h.tag); }
            },
            // кнопка зажата — ряд строим не внутри нажатия, а в следующем кадре и не больше одного на кадр (ревью 2.4.22:
            // постройка ряда в каждом повторе «вниз» не укладывалась в 16 мс)
            onDown: function () {
                var c = this;
                if (kind !== 'home' && !S.keyRep) { try { feed(c, false); } catch (e) { log('ряды', e && e.message); } return; }
                if (h.feedF) return;
                h.feedF = true;
                frame(function () { h.feedF = false; try { feed(c, false); } catch (e) { log('ряды', e && e.message); } });
            },
            onlyUp: function () {
                var c = this;
                c.active--;
                if (c.active < 0) {
                    c.active = 0;
                    // выше некуда: афиша, вкладки; нет их («Моё», «Новое и популярное») — меню сверху (ревью 2.4.22: ядро пересоздаёт
                    // контроллер при toggle, и topKey этого «вверх» не видел); меню выключено — остаёмся
                    if (!toBill() && !toTabs() && !topFocus() && c.items[0]) c.items[0].toggle();
                } else c.items[c.active].toggle();
            },
            onlyBack: function () {
                // меню сверху (15-topnav.js): Назад — наверх (на афишу) и в меню; «Назад» в меню — как в Lampa
                if (topHomeBack()) { if (bill && h.mode !== 'bill') toBill(true); topFocus(); return; }
                // Назад с рядов — на афишу; с афиши (и в «Новое и популярное») — как в Lampa
                if (bill && h.mode !== 'bill' && toBill()) return;
                if (kind === 'svc') return svcGo('all', '', '');          // с афиши сервиса — на «Всё»
                Lampa.Activity.backward();
            },
            onDestroy: function () {
                stop();
                svcStop(obj);                                     // источник вкладки, подставленный svcStart, — обратно
                S.homes = Math.max(0, (S.homes || 0) - 1);
                if (!S.homes) freeLogoImgs();                     // главных больше нет — логотипы в памяти не держим
                // картинка логотипа — из общей памяти: вынуть из закрытого экрана, иначе она держит всё его дерево
                if (h.logoImg && h.logoImg.parentNode) h.logoImg.parentNode.removeChild(h.logoImg);
                h.panel = h.data = h.bill = h.info = h.name = h.logoImg = h.pend = h.root = h.scrollEl = null;
                h.layers = [];
            }
        };
    }

    function homeWindow(comp) {
        var maker = Lampa.Maker;
        if (!maker || !fn(maker, 'map') || !fn(Lampa.Platform, 'screen') || !Lampa.Platform.screen('tv')) return;
        var create = (maker.map('Main') || {}).Create, modules = maker.map('Line') || {};
        if (!fn(create, 'onCreateAndAppend') || !modules.Items || !fn(comp, 'has') || !comp.has(create) ||
            !fn(comp.scroll, 'update') || !fn(comp.scroll, 'immediate') || !isArr(comp.components) ||
            comp.components.some(function (m) { return fn(m, 'onlyCreateAndAppend'); })) return;
        var dead = false, scheduled = false, lastCenter = null, activity = null, viewportHeight = 0;
        // После раскладки браузер уже знает высоту ряда. Старые ТВ измеряют его при выгрузке.
        // есть не на всех ТВ — проверка typeof выше; линтер Chromium 47 этого не видит
        // eslint-disable-next-line compat/compat
        var measure = typeof window.ResizeObserver === 'function' ? new window.ResizeObserver(function (entries) {
            entries.forEach(function (entry) {
                if (!entry.contentRect.height) return;
                var node = entry.target, oldHeight = node.bsRowHeight;
                node.bsRowSize = dimensions(node, false);
                if (oldHeight && node.bsRowHeight !== oldHeight) laterRows();
            });
        }) : null;
        // Ширина карточки ряда — так же, после раскладки: при выгрузке карточки ряд не читает раскладку внутри кадра
        // (замер --budget-only: чтение размеров в sync — 4–5 мс на нажатие при CPU ×6, и потом вторая раскладка кадра).
        // Одинаковые карточки (класс и размер те же) дают ту же строку — стиль читаем один раз на вид карточки.
        var cardSizes = {}, cardKinds = 0;
        // eslint-disable-next-line compat/compat
        var cardMeasure = measure ? new window.ResizeObserver(function (entries) {
            entries.forEach(function (entry) {
                var r = entry.contentRect, node = entry.target;
                if (!r.width) return;
                var key = node.className + '|' + r.width + '|' + r.height, size = cardSizes[key];
                if (!size) {
                    if (++cardKinds > 50) { cardSizes = {}; cardKinds = 1; }
                    size = cardSizes[key] = dimensions(node, true);
                }
                node.bsCardSize = size;
            });
        }) : null;
        function cardWatch(node) {
            if (!cardMeasure || !node || node.bsCardWatch) return;
            node.bsCardWatch = true;
            cardMeasure.observe(node);
        }
        function buildRow(data) {
            var count = comp.items.length;
            comp.components.forEach(function (m) {
                if (fn(m, 'onCreateAndAppend')) m.onCreateAndAppend.call(comp, data);
            });
            if (measure && comp.items.length > count) measure.observe(comp.items[count].render(true));
        }
        // scroll.update читает геометрию сразу после смены фокуса и текста афиши. Совмещаем
        // повторные запросы одной прокрутки до кадра, оставляя сам фокус и ОК синхронными.
        function scrollOnFrame(scroll) {
            var update = scroll.update, immediate = scroll.immediate, next, center, waiting = false;
            scroll.update = function (target, align) {
                next = target; center = align;
                if (waiting) return;
                waiting = true;
                frame(function () {
                    var el = next && (next.nodeType ? next : next[0]);
                    waiting = false; next = null;
                    if (!dead && el && comp.html.contains(el)) update.call(scroll, el, center);
                });
            };
            scroll.immediate = function () { next = null; return immediate.apply(scroll, arguments); };
        }
        scrollOnFrame(comp.scroll);

        // Пустое место имеет тот же размер, что и выгруженный элемент. Старый DOM и его img нигде не сохраняются.
        function slot(data, css) {
            var node = document.createElement('div');
            node.style.cssText = css;
            node.setAttribute('aria-hidden', 'true');
            return { bsSlot: true, data: data, render: function (js) { return js ? node : $(node); },
                destroy: function () { if (node.parentNode) node.parentNode.removeChild(node); } };
        }
        function dimensions(node, horizontal) {
            var s = window.getComputedStyle(node), em = parseFloat(s.fontSize) || 1;
            var pixels = horizontal ? node.offsetWidth : node.offsetHeight;
            if (!horizontal) node.bsRowHeight = pixels + (parseFloat(s.marginTop) || 0) + (parseFloat(s.marginBottom) || 0);
            var size = pixels / em;
            var prop = horizontal ? 'width' : 'height';
            return prop + ':' + size + 'em;flex-shrink:0;-webkit-flex-shrink:0;margin:' +
                [s.marginTop,s.marginRight,s.marginBottom,s.marginLeft].map(function (v) { return (parseFloat(v) || 0) / em + 'em'; }).join(' ');
        }
        function park(list, i, css) {
            var item = list[i], node = item.render(true), place = slot(item.data, css);
            if (measure && list === comp.items) measure.unobserve(node);
            else if (node.bsCardWatch) { node.bsCardWatch = false; cardMeasure.unobserve(node); }
            place.index = item.active || 0;
            if (node.parentNode) node.parentNode.replaceChild(place.render(true), node);
            list[i] = place;
            item.destroy();
            return place;
        }
        // Плагин мог убрать узел или заглушку. Восстанавливаем место по ближайшему соседу.
        function insertAt(owner, i, el) {
            for (var n = i + 1; n < owner.items.length; n++) {
                var next = owner.items[n].render(true);
                if (next.parentNode) { next.parentNode.insertBefore(el, next); return; }
            }
            owner.scroll.append(el);
        }
        function replace(owner, i, build) {
            var list = owner.items, place = list[i], len = list.length, node = place.render(true);
            build(place.data);
            if (list.length === len) return null;
            var item = list.pop();
            var el = item.render(true);
            if (node.parentNode) node.parentNode.replaceChild(el, node);
            else insertAt(owner, i, el);
            list[i] = item;
            return item;
        }

        // Ядро запоминает индекс в items и добавляет «Ещё», когда достигнут конец results.
        // В выгруженных позициях остаётся только ширина. При движении назад ядро снова создаёт ту же карточку.
        function windowCards(line, data) {
            if (!isArr(data.results) || !fn(line, 'has') || !line.has(modules.Items) || !fn(line.scroll, 'update') || !fn(line.scroll, 'immediate') ||
                line.components.some(function (m) { return fn(m, 'onlyScroll'); })) return;
            scrollOnFrame(line.scroll);
            var limit = data.bs_wide || data.bs_mark === 'top' ? 6 : 7;
            line.view = Math.min(line.view || limit, limit);
            var first = line.has(modules.MoreFirst) ? 1 : 0, busy = false, queued = false, gone = false;
            function sync(position) {
                if (gone || busy || document.hidden || !line.items.length) return;
                busy = true;
                try {
                    var items = line.items, end = data.results.length + first;
                    var lo = Math.max(first, Math.min(position - 2, end - limit)), hi = Math.min(end, lo + limit);
                    var add = function (d) { line.emit('createAndAppend', d); };
                    var sample = '', sizes = [], i, it, el, changed = false;
                    for (i = first; i < Math.min(items.length, end); i++) {
                        it = items[i];
                        if (!it.bsSlot && (i < lo || i >= hi)) { el = it.render(true); sizes[i] = el.bsCardSize || dimensions(el, true); }
                    }
                    for (i = first; i < sizes.length; i++) {
                        if (sizes[i]) {
                            var p = park(items, i, sizes[i]);
                            p.data = data.results[i-first];
                            sample = p.render(true).style.cssText;
                            changed = true;
                        }
                    }
                    for (i = items.length; i < hi; i++) {
                        if (i < lo && sample) {
                            it = slot(data.results[i-first], sample);
                            line.scroll.append(it.render(true)); items.push(it);
                        } else add(data.results[i-first]);
                        changed = true;
                    }
                    for (i = lo; i < hi; i++) {
                        if (items[i] && items[i].bsSlot) { replace(line, i, add); changed = true; }
                    }
                    if (changed && Lampa.Controller.own(line)) {
                        // фокус на «Ещё» / «Все» в заголовке ряда — кнопка остаётся в наборе и в фокусе
                        var pill = onPill(line), set = Array.prototype.slice.call(line.scroll.render(true).querySelectorAll('.selector'));
                        if (pill) set.push(pill);
                        Navigator.setCollection(set);
                        Navigator.focused(pill || line.last);
                    }
                    // Ядро повторно измеряет даже уже загруженные плитки при обходе всего ряда.
                    for (i = lo; i < hi; i++) {
                        el = items[i] && items[i].render(true);
                        if (el && (!el.called_visible || el.visibility === 'hidden')) Lampa.Layer.visible(el);
                        if (el && !items[i].bsSlot) cardWatch(el);
                    }
                } finally { busy = false; }
            }
            function soon() {
                if (queued || gone) return;
                queued = true;
                frame(function () { queued = false; if (!gone && !dead) sync(line.active); });
            }
            // В обычном горизонтальном ряду сосед уже известен. Navigator.focus сохраняет
            // штатные hover:focus, афишу и обработчики карточки, без двух поисков по координатам.
            function step(ctrl, key, delta) {
                var original = ctrl[key];
                ctrl[key] = function () {
                    var neighbor = line.items[line.active + delta];
                    if (neighbor && !neighbor.bsSlot && line.last === Navigator.getFocusedElement() &&
                        Navigator.focus(neighbor.render(true))) return;
                    return original.apply(ctrl, arguments);
                };
            }
            line.bsCardWindow = sync;
            var navigation = {
                onController: function (ctrl) {
                    if (!(data.params && data.params.createInstance) && fn(Navigator, 'getFocusedElement') &&
                        !line.components.some(function (m) { return m !== navigation && fn(m, 'onController') && !m.bsWindowUpdate; })) {
                        step(ctrl, 'left', -1); step(ctrl, 'right', 1);
                    }
                },
                onActive: soon,
                // карточки ряда — под наблюдение сразу: к первому сдвигу окна их ширина уже известна
                onAppend: function (card) { if (card && fn(card, 'render')) cardWatch(card.render(true)); },
                onlyScroll: function () {
                    // Выполняем штатные обработчики плагинов, в том числе добавление кнопки «Ещё».
                    soon();
                    line.components.forEach(function (m) { if (m !== modules.Items && fn(m, 'onScroll')) m.onScroll.call(line); });
                },
                onDestroy: function () {
                    gone = true;
                    // ряд выгружен или закрыт — его карточки из наблюдения (наблюдатель держал бы их узлы в памяти)
                    if (cardMeasure) line.items.forEach(function (it) {
                        var n = it && !it.bsSlot && fn(it, 'render') ? it.render(true) : null;
                        if (n && n.bsCardWatch) { n.bsCardWatch = false; cardMeasure.unobserve(n); }
                    });
                }
            };
            line.use(navigation);
        }
        function materialize(i) {
            var place = comp.items[i];
            if (!place || !place.bsSlot) return place;
            var item = replace(comp, i, buildRow);
            if (item && place.index && item.bsCardWindow) {
                item.bsCardWindow(place.index);
                if (!item.items[place.index] && modules.More && item.has(modules.More)) modules.More.onScroll.call(item);
                var saved = item.items[place.index];
                if (saved) {
                    item.active = place.index; item.last = saved.render(true);
                    item.scroll.immediate(item.last, !item.params.items.align_left);
                }
            }
            if (item) Lampa.Layer.visible(item.render(true));
            return item;
        }
        function wake(place) {
            place.toggle = function () {
                var i = comp.items.indexOf(place);
                var item = i >= 0 && materialize(i);
                if (item) item.toggle();
            };
            return place;
        }
        function update() {
            if (dead || document.hidden || !comp.items.length) return;
            if (!activity) {
                var node = comp.html;
                while (node && !hasCls(node, 'activity')) node = node.parentNode;
                activity = node;
            }
            if (!activity || !hasCls(activity, 'activity--active')) return;
            var center = comp.active || 0, items = comp.items, sizes = [], changed = false, i;
            var first = Math.max(0, center - 1), last = Math.min(items.length - 1, center + 1);
            if (last + 1 < items.length) {
                // Размеры готовы после раскладки. На старых ТВ измеряем до перестройки DOM.
                // Неизвестная высота или два коротких ряда — готовим и начало третьего.
                var activeRow = items[center].render(true), nextRow = items[last].render(true), height = 0;
                if (measure && activeRow.bsRowHeight && nextRow.bsRowHeight) height = activeRow.bsRowHeight + nextRow.bsRowHeight;
                else if (!measure && !items[center].bsSlot && !items[last].bsSlot) height = items[last + 1].render(true).offsetTop - activeRow.offsetTop;
                if (!viewportHeight) viewportHeight = comp.scroll.render(true).clientHeight;
                if (!height || height < viewportHeight) {
                    last++;
                    first = center;
                }
            }
            // «Назад» может сразу показать первый ряд с любой глубины. Его карточки и
            // загруженные постеры оставляем на месте, остальные ряды по-прежнему выгружаем.
            for (i = 1; i < items.length; i++) {
                if (!items[i].bsSlot && (i < first || i > last)) {
                    var row = items[i].render(true);
                    sizes[i] = row.bsRowSize || dimensions(row, false);
                }
            }
            for (i = 0; i < sizes.length; i++) if (sizes[i]) { wake(park(items, i, sizes[i])); changed = true; }
            if (first > 0 && items[0].bsSlot) { materialize(0); changed = true; }
            for (i = first; i <= last; i++) {
                if (items[i].bsSlot) { materialize(i); changed = true; }
            }
            if (changed) Lampa.Layer.update(comp.html);
        }
        function laterRows() {
            if (scheduled || dead) return;
            scheduled = true;
            frame(function () { scheduled = false; update(); });
        }
        comp.bsRowWindow = function (backToFirst) {
            if (!backToFirst) return update();
            var row = comp.items[0].render(true);
            if (!row.parentNode) insertAt(comp, 0, row);
            // Нулевой ряд уже готов. К первому кадру афиши прокручиваем прямо к нему,
            // без анимации через заглушки; устаревшую прокрутку отменяет immediate.
            frame(function () {
                if (!dead && comp.active === 0 && comp.items[0]) comp.scroll.immediate(comp.items[0].render(true), true);
            });
            laterRows();
        };
        comp.use({
            onlyCreateAndAppend: function (data) {
                if (comp.items.length <= (comp.active || 0) + 1) return buildRow(data);
                var p = wake(slot(data, 'height:15em'));
                comp.fragment.appendChild(p.render(true)); comp.items.push(p);
            },
            onInstance: function (line, data) {
                windowCards(line, data);
                line.use({
                    bsWindowUpdate: true,
                    onController: function (ctrl) {
                        // Иначе Lampa пересчитывает размеры всей страницы при каждой вертикальной стрелке.
                        if (!ctrl.update) ctrl.update = laterRows;
                    },
                    onToggle: function () {
                        if (lastCenter !== line) { lastCenter = line; laterRows(); }
                    }
                });
            },
            onStart: function () { viewportHeight = 0; laterRows(); },
            onPushLoaded: laterRows,
            onResize: function () {
                viewportHeight = 0;
                cardSizes = {}; cardKinds = 0;
                laterRows();
                frame(function () {
                    if (dead) return;
                    var line = comp.items[comp.active];
                    if (line && line.last && line.scroll && comp.html.offsetWidth)
                        line.scroll.immediate(line.last, !line.params.items.align_left);
                });
            },
            onInsertLines: laterRows,
            onDestroy: function () { dead = true; lastCenter = null; activity = null; if (measure) measure.disconnect(); if (cardMeasure) cardMeasure.disconnect(); }
        });
    }

    /* ---------- «Ещё» и «Все» в заголовке ряда (владелец 2026-12-12: «Ещё» не нажать пультом — Artel Android TV, Samsung) ----------
     *  Ядро ставит кнопку «Ещё» (.items-line__more) в заголовок ряда, у которого больше одной страницы (More.onVisible), но
     *  пульт ряда (Line.toggle) знает только карточки: «вверх» сразу уходит в ряд выше или в меню. Здесь, только в «Стриме»:
     *  на каждом включении пульта ряда (событие ядра 'line' toggle) — «вверх» с карточки на видимую кнопку заголовка этого
     *  ряда; с кнопки «вверх» — как было, «вниз» — на ту же карточку, влево / вправо — ничего. Зажатое «вверх» кнопки
     *  пропускает (идёт по рядам как раньше). ОК на кнопке — экран открылся, «Назад» — фокус снова на кнопке.
     *  Ряды «Топ 10» с номерами (bs_mark 'top': топ дня главной, недельный чарт Netflix): своя кнопка «Все» — весь топ, ровно 10 с номерами (category_full ядра со
     *  своим источником TOP_ALL: те же 10 карточек, без запросов TMDB); нажатие мышью / пальцем на название ряда — то же. */
    var TOP_ALL = 'bs_stream_topall', TOP_ALL_MAX = 8;
    function headPill(line) {
        var h = line && line.html && line.html.querySelector ? line.html.querySelector('.items-line__head') : null, m = h && h.querySelector('.items-line__more');
        return m && (m.offsetWidth || m.offsetHeight) ? m : null;
    }
    function navFocused() { try { return fn(Navigator, 'getFocusedElement') ? Navigator.getFocusedElement() : null; } catch (e) { return null; } }
    /** Фокус сейчас на кнопке заголовка этого ряда. */
    function onPill(line) { var f = navFocused(); return !!f && hasCls(f, 'items-line__more') && !!line && !!line.html && line.html.contains(f) ? f : null; }
    function onLine(e) {
        if (!S.on || !e || !e.line) return;
        if (e.type === 'create' && e.data && e.data.bs_mark === 'top') step('топ: все', function () { topAllPill(e.line, e.data); });
        else if (e.type === 'visible') step('ряд: ещё', function () {     // без offsetWidth: событие идёт внутри нажатия при прокрутке (ревью)
            var m = e.line.html && e.line.html.querySelector ? e.line.html.querySelector('.items-line__head .items-line__more') : null;
            if (m) pillMark(e.line, m);
        });
        else if (e.type === 'toggle') step('ряд: ещё', function () { pillNav(e.line); });
    }
    /** ОК (пульт, мышь, палец) на кнопке заголовка: запомнить ряд и экран — «Назад» на этот экран вернёт фокус на кнопку. */
    function pillMark(line, m) {
        if (m.bsPill) return;
        m.bsPill = true;
        m.addEventListener('hover:enter', function () { pillRemember(line); });
    }
    function pillRemember(line) {
        // экран ряда — тот, в чьём дереве ряд: обработчик ядра у «Ещё» (стоит раньше нашего) мог уже открыть новый экран
        var a = null, all = [];
        try { all = Lampa.Activity.all() || []; } catch (e) {}
        for (var i = all.length - 1; i >= 0 && !a; i--) {
            var r = all[i] && all[i].activity && fn(all[i].activity, 'render') ? all[i].activity.render(true) : null;
            if (r && r.contains && line.html && r.contains(line.html)) a = all[i];
        }
        S.pillBack = a ? { line: line, from: a, to: null } : null;
    }
    /** Из onActivity 'start': первый старт после ОК — открытый экран; старт любого третьего экрана (меню, вкладка) — забыть. */
    function pillStart(o) {
        var b = S.pillBack, f = navFocused();
        pillShade(!!f && hasCls(f, 'items-line__more'));          // ядро включает ряд (и фокус на кнопке после «Назад») до события 'start' — тень не гасим
        if (!b) return;
        if (!b.to && o !== b.from) b.to = o;
        else if (o !== b.from && o !== b.to) S.pillBack = null;
    }
    /** Фокус на кнопку заголовка: в набор пульта и фокус Navigator (родные hover:focus — меню сверху видит, что фокус ушёл).
     *  false — фокус не встал (кнопку ядро не приняло) — пусть идёт обычное «вверх». */
    function toPill(line, m) {
        pillMark(line, m);
        try {
            Lampa.Controller.collectionAppend(m);
            Navigator.focus(m);
        } catch (e) { return false; }
        var ok = navFocused() === m;
        pillShade(ok);
        return ok;
    }
    /** Кнопка в фокусе у самого верха экрана (первый ряд «Фильмов», «Сериалов») — под тенью меню сверху; пока она в фокусе,
     *  тень только за строкой меню (как у вкладки сервиса, bs-tn-short). */
    function pillShade(on) { if (!!S.pillShade !== on) { S.pillShade = on; bodyClass('bs-pill-on', on); } }
    function pillNav(line) {
        var C = Lampa.Controller, en = C.enabled() || {}, ctrl = en.controller;
        if (en.name !== 'items_line' || !ctrl || ctrl.link !== line || !fn(Navigator, 'focus') || !line.html || !line.scroll || !fn(line.scroll, 'render')) return;
        var b = S.pillBack, act = null;
        try { act = Lampa.Activity.active(); } catch (e) {}
        if (b && b.line === line && b.from === act) {             // вернулись с экрана, открытого кнопкой, — на неё
            S.pillBack = null;
            var back = headPill(line);
            if (back) toPill(line, back);
        }
        if (!onPill(line)) pillShade(false);
        if (ctrl.bsPill) return;
        ctrl.bsPill = true;
        // у старых рядов ядра и плагинов обработчика может не быть (или он не функция) — такие не трогаем
        var wrap = function (k, make) { var o = ctrl[k]; if (typeof o === 'function') ctrl[k] = make(o); };
        wrap('up', function (up) {
            return function () {
                if (S.on && !S.keyRep && !onPill(line)) {
                    var m = headPill(line);
                    if (m && toPill(line, m)) return;
                } else pillShade(false);
                return up.apply(this, arguments);
            };
        });
        wrap('down', function (down) {
            return function () {
                if (!onPill(line)) return down.apply(this, arguments);
                pillShade(false);
                var body = line.scroll.render(true), last = line.last;
                C.collectionSet(body);                             // кнопку из набора — влево / вправо по карточкам не ловят её
                C.collectionFocus(last && body.contains(last) ? last : false, body);
            };
        });
        wrap('left', function (left) { return function () { if (!onPill(line)) return left.apply(this, arguments); }; });
        wrap('right', function (right) { return function () { if (!onPill(line)) return right.apply(this, arguments); }; });
    }

    /** Кнопка «Все» у названия ряда «Топ 10»; название ряда — тоже нажимается (мышь, палец). */
    function topAllPill(line, data) {
        var html = line.html, head = html && html.querySelector ? html.querySelector('.items-line__head') : null;
        $(html).addClass('bs-st-line');
        if (!head || head.querySelector('.items-line__more') || !isArr(data.results) || data.results.length < 2) return;
        var open = function () { if (S.on) topAllOpen(data); };
        var b = div('items-line__more selector bs-top-all', head, 'Все');
        pillMark(line, b);
        $(b).on('hover:enter', open);
        var t = head.querySelector('.items-line__title');
        if (t) { $(t).addClass('bs-top-all__t'); t.addEventListener('click', function () { pillRemember(line); open(); }); }
    }
    /** Ключ топа — постоянный: по нему экран из истории Lampa (после перезапуска) запросит те же 10 снова. */
    function topAllKey(data) {
        if (data.title === T.topm) return 'top_m';
        if (data.title === T.topt) return 'top_t';
        if (data.bs_svc) return 'svc:' + data.bs_svc + ':' + (data.bs_svc_kind || '');
        return 't:' + String(data.title || '');
    }
    function topAllOpen(data) {
        var st = S.topAll || (S.topAll = {}), keys = S.topAllKeys || (S.topAllKeys = []);
        // главные топы узнаём по названию: после перезапуска (экран из истории Lampa) их можно запросить снова
        var key = topAllKey(data);
        st[key] = data.results.slice(0, 10);
        if (keys.indexOf(key) < 0) keys.push(key);
        while (keys.length > TOP_ALL_MAX) delete st[keys.shift()];
        topAllSrc();
        Lampa.Activity.push({ component: 'category_full', source: TOP_ALL, url: key, title: data.title || 'Топ 10', page: 1 });
    }
    /** Источник Api для category_full: те же 10 карточек с номерами; одна страница. */
    function topAllSrc() {
        var A = Lampa.Api;
        if (!A || !A.sources || A.sources[TOP_ALL]) return;
        A.sources[TOP_ALL] = {
            bsStream: true,
            clear: function () {},
            list: function (params, ok, err) {
                var key = params && params.url, got = S.topAll && S.topAll[key];
                var fin = function (r) {
                    r = isArr(r) ? r.slice(0, 10) : [];
                    if (!r.length) { if (typeof err === 'function') err(); return; }
                    ok({ page: 1, total_pages: 1, results: r.map(function (c, i) {
                        var o = {};
                        for (var k in c) if (c.hasOwnProperty(k)) o[k] = c[k];
                        if (!(o.bs_rank > 0)) o.bs_rank = i + 1;   // у чарта Netflix — настоящее место, без перенумерации
                        if (!o.source || o.source === TOP_ALL) o.source = 'tmdb';
                        return o;
                    }) });
                };
                if (got) return fin(got);
                if (key === 'top_m' || key === 'top_t') return top10(key === 'top_t' ? 'tv' : 'movie', fin);
                var sv = /^svc:([^:]+):(.*)$/.exec(String(key || '')), s = sv && svcById(sv[1]);
                if (s) return svcRow(s, svcKindOf(s, sv[2]), s.chart ? 'chart' : 'top', fin);   // номера — только у настоящего чарта
                fin([]);
            }
        };
    }
    /** Номер топа на постере сетки. Модуль экрана — на 'activity' init (как у главной). */
    function topAllUse(comp) {
        if (!comp || !fn(comp, 'use') || comp.__bsTopAll) return;
        comp.__bsTopAll = true;
        comp.use({
            onAppend: function (item, el) {
                var r = item && fn(item, 'render') ? item.render(true) : null, v = r && r.querySelector ? r.querySelector('.card__view') : null;
                if (!v || !el || !(el.bs_rank > 0)) return;
                $(r).addClass('bs-ta-card');
                div('bs-ta-n' + (el.bs_rank === 10 ? ' bs-ta-n--10' : ''), v, String(el.bs_rank));
            }
        });
    }

    /* ---------- «Топ 10» на телефоне: название на постере (владелец 2026-12-12: «как Netflix … так же сделай») ----------
     *  У Netflix название — часть картинки постера (title treatment). У постеров TMDB его часто нет, а подписи под карточкой в
     *  ряду топа «Стрим» не показывает — на телефоне не видно, что за фильм. Поэтому на постер внизу, на тёмном градиенте —
     *  логотип названия TMDB (тот же запрос и кеш, что у афиши: logo()), пока его нет или его нет вовсе — название текстом
     *  (2 строки). Только телефоны и сенсорные экраны: на ТВ узлов и запросов не добавляем (бюджет §C2). */
    // null means leave the TV cascade, DOM and request budget entirely alone.
    function homeViewportValues(width, height, tv, barHeight) {
        if (tv) return null;
        var poster = Math.min(220, width * .34), gap = width * .04;
        return { hero: height * .44, button: Math.max(44, Math.min(52, height * .055)),
            poster: poster, gap: gap, numeral: poster * .6, bottom: Math.max(0, barHeight) };
    }
    // Раскладка телефона зависит только от текущего окна: при выходе из телефонного окна (ресайз, поворот) снимаем
    // всё, что мы выставляли inline и классом, иначе высота hero и отступы прежнего окна остаются и поднимают контент
    // на шапку (BUG-035). Повторный вызов — то же состояние, что и при первом.
    function homeViewportReset(root) {
        if (!root) return;
        $(root).removeClass('bs-sh--touch');
        var panel = root.querySelector('.bs-sh__panel');
        if (panel) { panel.style.minHeight = ''; panel.style.paddingTop = ''; }
        var body = root.querySelector('.scroll > .scroll__content > .scroll__body');
        if (body) body.style.paddingBottom = '';
        var cards = root.querySelectorAll('.card'), nums = root.querySelectorAll('.bs-st-num'), buttons = root.querySelectorAll('.bs-sh__btn');
        var i;
        for (i = 0; i < cards.length; i++) { cards[i].style.width = ''; cards[i].style.marginRight = ''; }
        for (i = 0; i < nums.length; i++) nums[i].style.fontSize = '';
        for (i = 0; i < buttons.length; i++) buttons[i].style.height = '';
        bodyClass('bs-stream-touch-tabs', false);
    }
    function homeViewport(root) {
        if (!phoneLook()) { homeViewportReset(root); return; }
        var bar = document.querySelector('.navigation-bar');
        var v = homeViewportValues(window.innerWidth, window.innerHeight, false, bar ? bar.getBoundingClientRect().height : 0);
        $(root).addClass('bs-sh--touch');
        // Inline dimensions are the Chrome 47 fallback for CSS min()/clamp(). No new nodes.
        var panel = root.querySelector('.bs-sh__panel');
        if (panel) {
            panel.style.minHeight = v.hero + 'px';
            // Include the optional service sub-row in the navigation reserve.
            var tabs = root.querySelector('.bs-tabs'), nav = document.querySelector('.bs-tn--touch .bs-tn__row');
            var edge = panel.getBoundingClientRect().top, bottom = edge;
            if (nav) bottom = Math.max(bottom, nav.getBoundingClientRect().bottom);
            if (tabs) bottom = Math.max(bottom, tabs.getBoundingClientRect().bottom);
            panel.style.paddingTop = Math.ceil(bottom - edge + window.innerHeight * .012) + 'px';
        }
        var body = root.querySelector('.scroll > .scroll__content > .scroll__body');
        if (body) body.style.paddingBottom = v.bottom + 'px';
        var cards = root.querySelectorAll('.card'), nums = root.querySelectorAll('.bs-st-num'), buttons = root.querySelectorAll('.bs-sh__btn');
        var i;
        for (i = 0; i < cards.length; i++) { cards[i].style.width = v.poster + 'px'; cards[i].style.marginRight = v.gap + 'px'; }
        for (i = 0; i < nums.length; i++) nums[i].style.fontSize = v.numeral + 'px';
        for (i = 0; i < buttons.length; i++) buttons[i].style.height = v.button + 'px';
        var activity = root;
        while (activity && !hasCls(activity, 'activity')) activity = activity.parentNode;
        if (activity) bodyClass('bs-stream-touch-tabs', !!root.querySelector('.bs-tabs'));
    }
    function phoneLook() {
        try { if (window.BSDevice && fn(BSDevice, 'tv') && BSDevice.tv()) return false; } catch (e) {}
        // телефон и планшет — окно до 1280 px (1024×768, 1280×800 и т.п.). Lampa.Platform.screen('tv') здесь не спрашиваем:
        // он считает планшет в альбомной ориентации и любой браузер без касания «телевизором» (проверено 2026-12-18).
        if ((window.innerWidth || 9999) <= 1280) return true;
        try { if (Lampa.Platform.screen('tv')) return false; } catch (e) {}
        var b = document.body;
        return hasCls(b, 'true--mobile') || hasCls(b, 'touch-device');
    }
    function topTitle(view, el) {
        if (view.querySelector('.bs-st-t')) return;
        var t = div('bs-st-t', view);
        $(view).addClass('bs-st-tv');
        div('bs-st-t__x', t, el.title || el.name || '');
        var put = function (url) {
            if (!url || !t.parentNode || lightVer()) return;          // «Облегчённая версия» включили, пока шёл запрос
            var im = document.createElement('img');
            im.className = 'bs-st-t__img';
            im.setAttribute('alt', '');
            im.onload = function () { im.onload = im.onerror = null; $(t).addClass('bs-st-t--logo'); };
            im.onerror = function () { im.onload = im.onerror = null; if (im.parentNode) im.parentNode.removeChild(im); };
            im.src = url;
            t.appendChild(im);
        };
        if (lightVer()) return;                                        // «Облегчённая версия»: название текстом, без запроса логотипа
        var k = kid(el), have = S.ttlLogo && S.ttlLogo[k];
        if (typeof have === 'string') return put(have);
        // свой запрос по одному: очередь логотипов афиши (LOGO_QMAX) не трогаем
        var q = S.ttlQ || (S.ttlQ = []);
        q.push({ c: el, k: k, node: t, put: put, at: Date.now() });
        if (!S.ttlRun) ttlNext();
    }
    /** Язык интерфейса Lampa (как у названия текстом): логотип — только на нём, как у Netflix (локализованная надпись). */
    function ttlLang() { var l = 'ru'; try { l = String(Lampa.Storage.get('language', 'ru') || 'ru').slice(0, 2); } catch (e) {} return l; }
    function ttlPick(list, lang) {
        var best = null;
        for (var i = 0; i < (list || []).length; i++) {
            var l = list[i];
            if (!l || !l.file_path || l.iso_639_1 !== lang) continue;
            var png = /\.png$/i.test(l.file_path), bpng = best && /\.png$/i.test(best.file_path);
            if (!best || (png && !bpng) || (png === bpng && (+l.width || 0) > (+best.width || 0))) best = l;
        }
        return best ? img(best.file_path, 'w500') : '';
    }
    function ttlNext() {
        var q = S.ttlQ || [], j = null, wait = [], L = window.Lampa, now = Date.now();
        // карточку ряд ставит в документ чуть позже; не попала за 3 с (ряд убран, экран закрыт) — не запрашиваем
        while (!j && q.length) {
            var x = q.shift();
            if (document.body && document.body.contains(x.node)) j = x;
            else if (now - x.at < 3000) wait.push(x);
        }
        if (wait.length) S.ttlQ = q = wait.concat(q);
        S.ttlRun = !!j || !!q.length;
        if (!j) { if (q.length) setTimeout(ttlNext, 300); return; }
        var m = S.ttlLogo || (S.ttlLogo = {}), n = 0, done = false, timer = 0, lang = ttlLang();
        var fin = function (url) {
            if (done) return;
            done = true;
            clearTimeout(timer);
            if (url !== null) {
                for (var x in m) if (m.hasOwnProperty(x)) n++;
                if (n > 200) m = S.ttlLogo = {};
                m[j.k] = url;
            }
            try { j.put(url || ''); } catch (e) {}
            setTimeout(ttlNext, 0);
        };
        timer = setTimeout(function () { fin(null); }, NET_MS + 3000);
        try {
            var net = new L.Reguest();
            if (fn(net, 'timeout')) net.timeout(NET_MS);
            net.silent(L.TMDB.api((isTv(j.c) ? 'tv/' : 'movie/') + j.c.id + '/images?include_image_language=' + lang + '&api_key=' + L.TMDB.key()),
                function (r) { fin(ttlPick(r && r.logos, lang)); }, function () { fin(null); });
        } catch (e) { fin(null); }
    }
    /* ---------- карточка фильма / сериала (событие Lampa 'full') ---------- */

    /** Меню «⋯» карточки: ядро перед показом шлёт 'full' / 'options' со списком — кладём первыми «Подробнее» (окно ⓘ),
     *  «Реакции» и «Подписаться» (их кнопки на карточке «Стрима» спрятаны). Возврат из окна — фокус на «⋯». */
    function optionsMenu(e) {
        var h = e.link && e.link.html, cont = h && fn(h, 'find') ? h.find('.full-start-new__buttons')[0] : null;
        if (!cont || !fn(cont.bsMore, 'call')) return;                  // не карточка «Стрима» (bsMore ставит buttons)
        var dots = $(cont).find('.button--options')[0], items = [];
        // ядро после выбора пункта зовёт только его onSelect (Select уже закрыт, пульт ещё на меню): сначала пульт на карточку,
        // потом действие; «⋯» — куда вернуть фокус (после press() ядро сбрасывает bsPressed — ставим ещё раз)
        var item = function (title, act) { items.push({ title: title, onSelect: function () {
            try { Lampa.Controller.toggle('content'); } catch (x) {}
            cont.bsPressed = dots || null;
            try { act(); } catch (x) { log('меню', x && x.message); }
            cont.bsPressed = dots || null;
        } }); };
        item('Подробнее', cont.bsMore);
        if (fn(cont, 'bsSrc')) item('Источник', cont.bsSrc);                // сериал: экран «Источник» (задача 12)
        // «Торренты» ядра (кнопка есть, когда включён парсер — сам человек или плагин вроде torr.to): на карточке «Стрима»
        // она спрятана, и торренты были недоступны совсем (владелец 2026-12-16: «добавил плагин, но нигде его нет»)
        var tor = fn(h, 'find') ? h.find('.view--torrent')[0] : null;
        if (tor && !$(tor).hasClass('hide')) item($.trim($(tor).text()) || 'Торренты', function () { press(tor); });
        if (fn(cont, 'bsTrailer')) item('Трейлер', cont.bsTrailer);         // «Трейлер» — здесь, не кнопкой (задача 17)
        var fav = $(cont).find('.button--book')[0];
        if (fav && $(cont).find('.bs-sf-book').length) item('Избранное', function () { press(fav); });   // меню ядра: «Позже», статусы
        var react = $(cont).find('.button--reaction')[0], sub = $(cont).find('.button--subscribe')[0];
        if (react && !$(react).hasClass('hide')) item('Реакции', function () { press(react); });
        if (sub && !$(sub).hasClass('hide')) item($.trim($(sub).text()) || 'Подписаться', function () { press(sub); });
        for (var i = items.length - 1; i >= 0; i--) e.options.unshift(items[i]);
    }
    function onFull(e) {
        if (S.on && e && e.type === 'options' && isArr(e.options)) return step('карточка: меню ⋯', function () { optionsMenu(e); });
        if (S.on && e && e.type === 'build' && e.name === 'description' && e.item) return step('карточка: подробно', function () { descrModule(e.item); });
        if (S.on && e && e.type === 'start' && e.link) return step('карточка: лёгкая', function () { light(e.link); });
        if (S.on && e && e.type === 'build' && e.name === 'start' && e.item) return step('карточка: лёгкая', function () { lastDown(e.item, e.link); noPoster(e.item); homeKeys(e.item); });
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
            // design2 (задача 17): над названием плашки «Сериал» / «Фильм», качество, возраст; под ним строка без точек —
            // рейтинг, (у сериала — N сезонов), год, (у фильма — длительность); пункты разделены отступами
            var box = div('bs-sf__info'), line = div('bs-sf__meta', box), add = function (t, c) { if (t) span(line, t, c); };
            var tags = div('bs-sf__tags'), tag = function (t, c) { if (t) span(tags, t, 'bs-sf__box' + (c ? ' ' + c : '')); };
            var year = String(m.release_date || m.first_air_date || '').slice(0, 4), pg = $.trim(start.find('.full-start__pg').first().text() || '');
            tag(isTv(m) ? 'Сериал' : 'Фильм');
            tag(quality(m), 'bs-sf__q');
            tag(pg);
            add(rating(m), 'bs-sf__match');
            if (line.querySelector('.bs-sf__match')) line.querySelector('.bs-sf__match').bsVoteK = kid(m);
            if (isTv(m)) add(runtime(m));
            add(year);
            if (!isTv(m)) add(runtime(m));
            div('bs-sf__descr', box, String(m.overview || '').slice(0, 600));   // актёры, жанры — в «Подробнее» (ⓘ)
            var t0 = titleEl[0], r0 = right[0];
            if (t0 && t0.parentNode) { t0.parentNode.insertBefore(box, t0.nextSibling); t0.parentNode.insertBefore(tags, t0); }
            else if (r0) { r0.insertBefore(box, r0.firstChild); r0.insertBefore(tags, box); }
        });
        step('карточка: название', function () {
            // название — всегда текстом, крупно (владелец 2026-12-28: без логотипа — он «шатал» название); картинки ядра
            // и плагинов в названии прячет CSS, текст вернёт titleText
            var t0 = titleEl[0];
            if (!t0) return;
            t0.bsName = m.title || m.name || $.trim(t0.textContent || '');
            titleText(t0);
            titleWatch(t0);
        });
        step('карточка: кадр', function () { narrowArt(body, m); });
        step('карточка: место под кадр', function () {
            var art = body.find('.full-start__background')[0], available = !!(m.backdrop_path || m.poster_path || m.background_image), failed = false;
            var sync = function () { body.toggleClass('bs-sf--no-art', failed || !available || !art || !art.naturalWidth || /img_broken\.svg/.test(art.src || '')); };
            sync();
            if (art && art.addEventListener) { art.addEventListener('load', sync, false); art.addEventListener('error', function () { failed = true; sync(); }, false); }
        });
        step('карточка: кнопки', function () { buttons(e, m); });
        step('карточка: главная', function () { homeBtn(body, start); });
        step('карточка: похожее', function () { similar(start, d, e.link); });
        step('карточка: ряды плагинов', function () { plugRows(body, e.link); });
        // ряды Lampa ниже («Рекомендации», «Похожие») — постеры Lampa: те же фильмы уже в «Похожем» (кадры 16:9 там
        // выходили огромными, QA7)
        setTimeout(function () {                                         // кнопки (и картинки в названии) плагинов появляются позже
            try { if (S.on && onScreen(body)) { buttons(e, m); plugRows(body, e.link); if (titleEl[0]) titleText(titleEl[0]); } } catch (x) {}
        }, 1500);
    }
    /** Окно до 790 px (телефон): ядро убирает кадр карточки — у него там постер слева, а в «Стриме» колонка постера спрятана,
     *  и верх первого экрана был пустым (~270 px, визуальный проход 2026-12-18). Свой кадр тем же классом (раскладка, .dim ядра
     *  при прокрутке); нет кадра — постер. Условия ядра те же: не лёгкая версия, не «18+». */
    function narrowArt(body, m) {
        if (!body[0] || body.find('.full-start__background').length || (window.innerWidth || 0) > 790 || m.adult) return;
        try { if (Lampa.Storage.field('light_version')) return; } catch (x) {}
        var url = m.backdrop_path ? img(m.backdrop_path, 'w780') : m.poster_path ? img(m.poster_path, 'w500') : '';
        if (!url) return;
        var im = document.createElement('img');
        im.className = 'full-start__background bs-sf__bg';
        im.setAttribute('alt', '');
        im.onload = function () { im.onload = im.onerror = null; $(im).addClass('loaded'); };
        im.onerror = function () { im.onload = im.onerror = null; if (im.parentNode) im.parentNode.removeChild(im); };
        im.src = url;
        body[0].insertBefore(im, body[0].firstChild);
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
            // плитка в фокусе всегда видна: ряд сдвигается (только transform)
            var reveal = function () {
                var vw = box.offsetWidth || 0, l = t.offsetLeft || 0, w = t.offsetWidth || 0;
                if (!vw) return;
                // справа — запас под рост плитки (5 % ширины) и рамку с ободком: в конце ряда рамка не обрезается
                var pad = Math.ceil(w * 0.09) + 2;
                if (l + w - shift > vw - pad) shift = l + w - vw + pad;
                if (l - shift < 0) shift = Math.max(0, l);
                row.style.webkitTransform = row.style.transform = shift ? 'translateX(' + (-shift) + 'px)' : '';
            };
            // мышь (ядро: класс focus и hover:hover, без hover:focus): наведённая плитка у края — тоже целиком, иначе её кольцо резал
            // край ряда («Крид 3» при 1280, визуальный проход 2026-12-18); прокрутку карточки мышью не трогаем
            $(t).on('hover:enter', function () { start[0].bsSim = t; openFull(c); }).on('hover:hover', reveal).on('hover:focus', function () {
                reveal();
                // длинное название, описание, кнопки в два ряда (720p, «Больше» в размере интерфейса) — «Похожее» ниже края
                // экрана: прокрутка карточки ядра (Scroll.shift) ровно настолько, чтобы ряд был виден
                try {
                    // нижний край ряда (с рамкой фокуса в нижнем отступе) — внутри безопасной зоны 95% (тестер: кольцо на y=1057 при 1920)
                    var H = window.innerHeight || 0, over = H ? Math.ceil(box.getBoundingClientRect().bottom - H * 0.95) : 0;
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
    /** Вернулись на карточку сериала (из плеера, «Все серии») — главная кнопка по новому плану. */
    function playRefresh(o) {
        var r = o && o.activity && fn(o.activity, 'render') ? $(o.activity.render()) : null, b = r ? r.find('.bs-sf-play')[0] : null;
        if (b && b.bsMovie) playUpdate(r, b.bsMovie);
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
    /* ---------- «Главная» наверху карточки (владелец 2026-12-28: «поставь в каждой карточке на главный экран наверху, чтоб
     * пользователь сам поднимал пультом и возвращал») ----------
     * После нескольких фильмов подряд («Новый год» → карточка → «Хронология» → фильм → фильм…) люди терялись в «Назад».
     * Кнопка-«таблетка» над плашками «Фильм / 4K»: вверх с верхнего ряда кнопок — на неё, вниз — обратно на ту кнопку,
     * ОК — на главную, что внизу истории экранов (с той же вкладкой). «Назад» — как было. Тот же переход — у «Хронологии»
     * (bschrono.js зовёт BSStream.home). */

    /** Куда вернуться: all — история экранов ядра (Activity.all). Главная — самый нижний экран 'main' (вкладка сервиса — та
     *  же главная; «Новинки» и «Моё» — нет; «Все» у Топ-10 — category_full, не 'main'). {at: её место (-1 — нет), back:
     *  сколько экранов над ней, fresh: главной в истории нет — открыть её вместо всех экранов}. Чистая функция (тесты). */
    function homePlan(all) {
        var n = isArr(all) ? all.length : 0, i;
        for (i = 0; i < n; i++) if (topSection(all[i]) === 'home') return { at: i, back: n - 1 - i, fresh: false };
        return { at: -1, back: Math.max(0, n - 1), fresh: true };
    }
    /** Вырезать экраны list[from..to] из истории ядра: живые уничтожить, как это делает само ядро (destroy и событие
     *  'destroy'). Ни один не запускается и ничего не грузит (ревью P1: «Назад» подряд пересоздавал экран на 5 ниже —
     *  pages_save_total — и запускал промежуточные; их поздние данные забирали пульт у главной). */
    function homeCut(list, from, to) {
        if (to < from) return;
        var gone = list.splice(from, to - from + 1), act = [];
        // из истории — сразу; уничтожение — после перехода, по одному экрану за задачу (слабый ТВ: не одним куском с постройкой
        // главной). Ядро так же уничтожает закрытый экран через 200 мс. Слайды вырезанных прячем сразу — не мелькают
        gone.forEach(function (o) {
            if (!o || !o.activity) return;
            act.push({ o: o, a: o.activity });
            o.activity = null;
            try { $(act[act.length - 1].a.render()).removeClass('activity--active').addClass('hide'); } catch (e) {}
        });
        act.forEach(function (x, i) {
            setTimeout(function () {
                try { x.a.destroy(); } catch (e) { log('главная', e && e.message); }
                try { Lampa.Listener.send('activity', { component: x.o.component, type: 'destroy', object: x.o }); } catch (e) {}
            }, 250 + i * 60);
        });
    }
    /** Второй ОК сразу за первым (человек жмёт дважды) не нажимает «Смотреть» на афише главной (ревью P2): ОК пульта — HOME_GUARD
     *  мс после перехода — мимо. Коды ОК — как у ядра (Keypad isEnter); ядро жмёт ОК на keyup — гасим и keydown, и keyup. */
    var HOME_GUARD = 700;
    function homeKey(e) {
        if (!S.homeAt || Date.now() - S.homeAt > HOME_GUARD) return;
        var k = e && (e.keyCode || e.which);
        if (k !== 13 && k !== 29443 && k !== 117 && k !== 65385) return;
        try { e.preventDefault(); if (fn(e, 'stopImmediatePropagation')) e.stopImmediatePropagation(); else e.stopPropagation(); } catch (x) {}
    }
    function homeGuard() {
        S.homeAt = Date.now();
        if (S.homeKeyOn || !fn(window, 'addEventListener')) return;
        S.homeKeyOn = true;
        window.addEventListener('keydown', homeKey, true);              // раньше ядра: его обработчики — не в фазе захвата
        window.addEventListener('keyup', homeKey, true);
    }
    /** ОК на «Главной»: экраны между главной и этим — вырезать из истории (homeCut), этот закрыть одним «Назад» ядра — ядро само
     *  запустит главную (уничтожена — построит заново, с той же вкладкой); вопроса «Выйти?» нет — в истории два экрана. Главной
     *  в истории нет (открыли по ссылке) — вырезать все нижние и этот заменить главной, как пункт меню «Главная». Плеер открыт —
     *  закрыть. Activity.all() вдруг копия — по-старому, «Назад» по одному. */
    function goHome() {
        var A = Lampa.Activity, all = [], p, n, i, o;
        try { all = A.all() || []; } catch (e) { return; }
        p = homePlan(all);
        n = all.length;
        try { if (Lampa.Player && fn(Lampa.Player, 'opened') && Lampa.Player.opened()) Lampa.Player.close(); } catch (e) {}
        S.tabsFocus = '';                                               // на главной — фокус на её содержимом, не на вкладке раздела
        homeGuard();
        if (!n || (!p.fresh && !p.back)) return;
        if (A.all() === all) {
            if (p.fresh) { homeCut(all, 0, n - 2); o = topObj('home'); if (o) A.replace(o, true); return; }
            homeCut(all, p.at + 1, n - 2);
            A.backward();
            return;
        }
        for (i = 0; i < p.back; i++) {
            var len = (A.all() || []).length;
            A.backward();
            if ((A.all() || []).length !== len - 1) return;             // ядро не закрыло экран — дальше не идём (и не заменяем не тот)
        }
        if (p.fresh) { o = topObj('home'); if (o) A.replace(o, true); }
    }
    /** Фокус — в верхней строке ряда (rects: [{top, height}] видимых кнопок ряда, f — кнопка в фокусе): выше неё в ряду
     *  кнопок нет (на телефоне ряд переносится — со второй строки «вверх» остаётся у ядра). Чистая функция (тесты). */
    function homeRow(rects, f) {
        if (!f || !isArr(rects) || !rects.length) return false;
        var top = Infinity;
        rects.forEach(function (r) { if (r && r.height > 0 && r.top < top) top = r.top; });
        return f.top - top < Math.max(4, f.height / 2);
    }
    function homeBtn(body, start) {
        if (!start || !start[0] || start.find('.bs-sf-home').length) return;
        var right = start.find('.full-start-new__right').first()[0] || start[0];
        // в конце блока, а не первым: ядро без запомненной кнопки фокусирует первый .selector блока — это была бы «Главная»;
        // наверх её ставит CSS (position:absolute над плашками)
        var b = div('bs-sf-home selector', right);
        b.innerHTML = ICONS.home;
        span(b, 'Главная');
        b.setAttribute('data-bs-title', 'Главная');
        $(b).on('hover:enter', function () { step('карточка: главная', goHome); });
        body.addClass('bs-sf--home');
    }
    /** Где «Главная» и фокус в блоке кнопок карточки (item — модуль 'start' ядра). */
    function homeAt(item) {
        try {
            var r = $(item.render()), root = r.hasClass('full-start-new') ? r[0] : r.find('.full-start-new').first()[0];
            var el = root ? $(root).find('.bs-sf-home')[0] : null;
            if (!el || !shown(el)) return null;
            var f = $(root).find('.selector.focus')[0], cont = $(root).find('.full-start-new__buttons')[0], row = false;
            if (f && f !== el && cont && cont.contains(f)) {
                var rects = [];
                $(cont).find('.selector').each(function () { if (shown(this)) rects.push(this.getBoundingClientRect()); });
                row = homeRow(rects, f.getBoundingClientRect());
            }
            return { el: el, root: root, f: f, on: f === el, row: row };
        } catch (e) { return null; }
    }
    /** Пульт блока кнопок: вверх с верхней строки ряда — на «Главную» (откуда пришли — помним), вверх с неё — ничего, вниз —
     *  обратно на ту кнопку (её нет — главная кнопка или первая в ряду). Модуль ядра onController, как lastDown. */
    function homeKeys(item) {
        if (item.__bsHome || !fn(item, 'use')) return;
        item.__bsHome = 1;
        item.use({
            onController: function (ctrl) {
                if (!ctrl || !fn(ctrl, 'up') || !fn(ctrl, 'down') || ctrl.__bsHome) return;
                var up = ctrl.up, down = ctrl.down;
                ctrl.__bsHome = 1;
                ctrl.up = function () {
                    var h = S.on ? homeAt(item) : null;
                    if (h && h.on) return;
                    if (h && h.row) {
                        h.root.bsHomeFrom = h.f;
                        try { Lampa.Controller.collectionFocus(h.el, h.root); return; } catch (x) {}
                    }
                    return up.apply(this, arguments);
                };
                ctrl.down = function () {
                    var h = S.on ? homeAt(item) : null;
                    if (h && h.on) {
                        var back = h.root.bsHomeFrom, $r = $(h.root);
                        if (!back || !shown(back) || !h.root.contains(back)) back = $r.find('.bs-sf-play')[0];
                        if (!back || !shown(back)) back = $r.find('.full-start-new__buttons .selector').filter(function () { return shown(this); })[0];
                        if (back) { try { Lampa.Controller.collectionFocus(back, h.root); return; } catch (x) {} }
                    }
                    return down.apply(this, arguments);
                };
            }
        });
    }
    /** «Стрим» выключили — открытые карточки (и те, что в истории экранов) снова как в Lampa: без нашей строки,
     *  кнопок и своей строки названия. */
    function unFull() {
        var roots = [$('body')];
        try { (Lampa.Activity.all() || []).forEach(function (a) { if (a && a.activity && fn(a.activity, 'render')) roots.push($(a.activity.render())); }); } catch (e) {}
        roots.forEach(function (r) {
            try {
                r.find('.bs-sf-nosel').removeClass('bs-sf-nosel').addClass('selector');
                r.find('.bs-sf-x').removeClass('bs-sf-x');
                r.find('.full--poster').each(function () { if (this.bsSrc !== undefined) { if (!this.getAttribute('src')) this.setAttribute('src', this.bsSrc); this.bsSrc = undefined; } });
                r.find('.bs-sf__tname, .bs-sf__bg').remove();
                r.find('.bs-book').removeClass('bs-book bs-book-on bs-book--own');
                r.find('.bs-sf__info, .bs-sf__tags, .bs-sf-btn, .bs-sf__sim, .bs-sf__play, .bs-sf-home').remove();
                r.find('.bs-sf').removeClass('bs-sf bs-sf--tv bs-sf--play bs-sf--home');
                if (r.hasClass('bs-sf')) r.removeClass('bs-sf bs-sf--tv bs-sf--play bs-sf--home');
            } catch (e) {}
        });
    }
    /** Свои кнопки рядом с родными (родные не заменяем: на них держатся bsmenu/bssources/bstg). */
    /** Лучший трейлер из пунктов списка ядра (items: {id — ключ YouTube, code — язык, time}): русский, потом английский;
     *  официальный «Trailer» (тип TMDB), потом любой «Trailer», потом официальный; среди равных — новее. videos — ответ
     *  TMDB (results: type, official, key). Чистая функция (тесты). */
    function trailerPick(items, videos) {
        var by = {}, best = null, bk = null, lang = '';
        // язык — как у TMDB в настройках Lampa, потом английский (тестер 2.4.23 F); нет настройки — русский
        try { lang = String(Lampa.Storage.field('tmdb_lang') || ''); } catch (e) {}
        lang = lang || 'ru';
        ((videos && isArr(videos.results)) ? videos.results : []).forEach(function (v) { if (v && v.key) by[v.key] = v; });
        (isArr(items) ? items : []).forEach(function (it) {
            if (!it || it.separator || !it.url) return;
            // тип у видео есть — решает он (тизер «Official Trailer» — не трейлер); нет — по названию
            var v = by[it.id] || {}, tr = v.type ? v.type === 'Trailer' : /трейлер|trailer/i.test(String(v.name || it.title || ''));
            var k = [it.code === lang ? 0 : it.code === 'en' ? 1 : 2, tr && v.official ? 0 : tr ? 1 : v.official ? 2 : 3, -(+it.time || 0)];
            if (!bk || k[0] < bk[0] || (k[0] === bk[0] && (k[1] < bk[1] || (k[1] === bk[1] && k[2] < bk[2])))) { best = it; bk = k; }
        });
        return best;
    }
    /** «Трейлер»: кнопка ядра показывает список YouTube даже при одном трейлере (тестер 2.4.22 №15) — его не показываем,
     *  сразу выбираем лучший тем же действием ядра (onSelect: плеер Lampa или приложение YouTube на Android, плейлист —
     *  остальные). Подмена Select.show — только на время этого нажатия (ядро зовёт её сразу, в том же вызове). */
    /** Названия роликов — целиком. Для своего списка ядро сокращает их до 50 знаков с многоточием в середине
     *  («Мстители: Доктор Дум — Р...йлер (4K, Дубляж, 2026)»); списка мы не показываем, а в плеере такое название — заголовок
     *  (тестер 2.4.68). Полное название — из ответа TMDB (videos.results: key, name); длинное плеер обрежет с конца сам. */
    function trailerNames(items, videos) {
        var by = {};
        ((videos && isArr(videos.results)) ? videos.results : []).forEach(function (v) { if (v && v.key && v.name) by[v.key] = String(v.name); });
        (isArr(items) ? items : []).forEach(function (it) {
            if (it && it.id && by[it.id] && typeof it.title === 'string' && it.title !== by[it.id] && it.title.indexOf('...') > 0) it.title = by[it.id];
        });
    }
    function trailerPlay(btn, videos) {
        var Sel = Lampa.Select, show = Sel && Sel.show;
        if (fn(Sel, 'show')) Sel.show = function (o) {
            Sel.show = show;
            var it = o && fn(o, 'onSelect') && /youtube/i.test(String(o.title || '')) ? trailerPick(o.items, videos) : null;
            if (!it) return show.apply(Sel, arguments);
            trailerNames(o.items, videos);
            try { o.onSelect(it); } catch (x) { log('трейлер', x && x.message); return show.apply(Sel, arguments); }
        };
        try { press(btn); } finally { if (Sel && Sel.show !== show) Sel.show = show; }
    }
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
        // «Трейлер» — в меню «⋯» и у фильма, и у сериала (design2, задача 17: ряд с «Трейлером» выходил шире ~60% экрана;
        // тестер 2026-12-03: у фильма он ещё был кнопкой — сделали одинаково)
        var trailer = function () { trailerPlay(body.find('.view--trailer').first(), e.data && e.data.videos); };
        cont[0].bsTrailer = body.find('.view--trailer').length ? trailer : null;
        // открыли с афиши кнопкой «Трейлер» (30-home trailerOpen) — сразу трейлер; нет его — скажем
        var tf = S.trailerFor;
        if (tf && m && tf.id === m.id && Date.now() - tf.at < 8000) {
            S.trailerFor = null;
            // за 300 мс могли уйти с карточки («Назад») — тогда трейлер не запускаем (ревью 2.4.22)
            if (cont[0].bsTrailer) setTimeout(function () { try { if (cont.closest('.activity--active').length) trailer(); } catch (x) {} }, 300);
            else try { Lampa.Noty.show(isTv(m) ? 'У этого сериала нет трейлера' : 'У этого фильма нет трейлера'); } catch (x) {}
        }
        if (isTv(m)) step('карточка: серия', function () { seriesButtons(e, m, cont, add); });
        // фильм — та же главная кнопка и строка источника, что у сериала (владелец 2026-12-04); нет bssources.js — как было
        else if (window.BSSources && fn(BSSources, 'playOn')) step('карточка: фильм', function () { seriesButtons(e, m, cont, add); });
        if (isTv(m) && Lampa.Component && fn(Lampa.Component, 'get') && Lampa.Component.get(C_EPS)) add('bs-sf-eps', 'Все серии', 'ceps', function () {
            Lampa.Activity.push({ url: '', title: m.name || m.title || 'Все серии', component: C_EPS, card: m, page: 1 });
        }, false, true);
        // «Подробнее», «Реакции», «Подписаться» — в меню «⋯» (владелец 2026-12-03: на карточке только «Избранное»,
        // «Нравится» и «⋯» — компактнее); пункты добавляет optionsMenu, когда ядро собирает меню
        cont[0].bsMore = function () { moreOpen(e, m); };
        cont[0].bsSrc = cont.find('.bs-sf-play').length ? function () { sourceOpen(e, m); } : null;
        if (Lampa.Favorite && fn(Lampa.Favorite, 'toggle')) {
            // «В список» — своя кнопка (сразу, как на афише); родная закладка ядра спрятана, её меню — пункт «⋯» «Избранное»
            add('bs-sf-book', 'В список', 'plus', function () { bookFlip(m); bookMark(cont[0]); }, true);
            var like = add('bs-sf-like', 'Нравится', 'like', function (b) { Lampa.Favorite.toggle('like', m); mark(b); bookMark(cont[0]); }, true);
            if (like) mark(like);
        }
        cont[0].bsMovie = m;
        bookMark(cont[0]);
        function mark(b) { var on = false; try { on = !!Lampa.Favorite.check(m).like; } catch (x) {} b.toggleClass('bs-sf-btn--on', on); }
    }
    /** Значок закладки на карточке закрашен, только когда карточка в «Моём списке» (отметка 'book'). Ядро красит его при
     *  любой отметке — и после «Нравится» закладка выглядела поставленной (тестер 2.4.22). Цвет — классом (CSS сильнее
     *  атрибута fill, который ставит ядро). */
    function bookMark(cont) {
        var m = cont && cont.bsMovie, on = false;
        if (!m) return;
        try { on = !!Lampa.Favorite.check(m).book; } catch (x) {}
        $(cont).find('.button--book').addClass('bs-book').toggleClass('bs-book-on', on).toggleClass('bs-book--own', $(cont).find('.bs-sf-book').length > 0);
        $(cont).find('.bs-sf-book').each(function () {
            if (this.bsOn === on) return;
            this.bsOn = on;
            this.innerHTML = ICONS[on ? 'check' : 'plus'];
            this.setAttribute('data-bs-title', on ? 'В списке' : 'В список');
            $(this).toggleClass('bs-sf-btn--on', on);
        });
    }
    /** Отметки поменялись (меню закладки ядра, другой экран) — значки открытых карточек заново. */
    function bookMarks() {
        try { $('.bs-sf .full-start-new__buttons').each(function () { bookMark(this); }); } catch (e) {}
    }

    /* ---------- сериал на карточке: «Смотреть 1 сезон, 1 серия» / «Продолжить N сезон, M серия» / «Следующая» ----------
     * Задача 12 (владелец 2026-12-03, макеты watch-new / watch-cont): старый экран источников Lampa — только в настройках.
     * Главная кнопка сериала включает серию сама: что включить — BSContinue.plan (наша память bs_resume и таймлайн
     * Lampa); через какой источник — выбранный на экране «Источник» или тот, где смотрели (bs_resume.src), иначе первый
     * по правилу 22 (BSSources.playOn: поиск по источникам под заставкой). Серию плагину передаёт episodeSeed (память
     * сезона + lampac_continue_episode), экран плагина под заставкой не виден; не включилось нигде — «Все серии» и
     * короткое уведомление (playFailed), не старый экран. «Смотреть» Sunic Apps (bsmenu.js, .bs-watch) у сериала
     * спрятана: её место — наша кнопка. */
    function planOf(m) {
        if (!isTv(m)) return filmPlan(m);
        var p = null;
        try { if (window.BSContinue && fn(BSContinue, 'plan')) p = BSContinue.plan(m); } catch (x) { log('серия:', x && x.message); }
        return p || { mode: 'new', s: 1, e: 1 };
    }
    /** План фильма для главной кнопки (владелец 2026-12-04: «Продолжить» и на карточке фильма): начат и не досмотрен —
     *  'cont' (доля, остаток), иначе 'new' («Смотреть»). Место — из памяти bscontinue (запись фильма) и таймлайна Lampa,
     *  кто свежее (как у сериала); источник, озвучка, качество — где смотрели. Досмотрен — от FILM_DONE % (как DONE там). */
    var FILM_DONE = 92;
    function filmPlan(m) {
        var B = window.BSContinue, out = { mode: 'new', film: true }, list = [], r = null, tl = null, later = '', i;
        if (!m || !(m.id > 0)) return out;
        try { list = B && fn(B, '_load') ? B._load() || [] : []; } catch (x) { list = []; }
        for (i = 0; i < list.length && !r; i++) if (list[i] && list[i].card && list[i].card.id == m.id && !isTv(list[i].card)) r = list[i];
        var pos = r ? r.pos | 0 : 0, dur = r ? r.dur | 0 : 0, done = !!(r && r.done);
        if (r) { out.src = r.src || ''; out.voice = r.voice || ''; out.q = r.q || ''; out.at = +r.at || 0; }
        try { tl = B && fn(B, '_lampaView') ? B._lampaView(m, 0, 0) : null; } catch (x) { tl = null; }
        try { later = tl && fn(B, '_pickLater') ? B._pickLater(r, tl) : ''; } catch (x) { later = ''; }
        if (tl && later === 'lampa') {
            done = tl.percent >= FILM_DONE;
            if (tl.duration > 0) dur = Math.round(tl.duration);
            pos = Math.round(tl.time || (tl.percent > 0 && dur ? tl.percent / 100 * dur : 0));
        }
        if (done || !(dur > 0) || !(pos > 0) || pos / dur * 100 >= FILM_DONE) return out;
        out.mode = 'cont'; out.pos = pos; out.dur = dur; out.left = Math.max(0, dur - pos); out.pct = Math.min(100, Math.round(pos / dur * 100));
        return out;
    }
    function seLabel(s, e) { return s + ' сезон, ' + e + ' серия'; }
    /** Имя источника по ключу bssources.js: 'z01' → «Z01», 'x:Своё' → «Своё». */
    function srcName(key) {
        key = String(key || '');
        if (!key) return '';
        if (key.indexOf('x:') === 0) return key.slice(2);
        try { if (window.BSSources && fn(BSSources, 'nameOf')) return BSSources.nameOf(key); } catch (x) {}
        return key;
    }
    /** Строка источника под кнопками: «Z01 · LostFilm · 1080p ▾» — только то, что знаем; ничего — «Источник: автоматически». */
    function chipText(p, key) {
        var src = key || p.src || '', parts = [srcName(src)];
        if (src && src === p.src) parts.push(p.voice || '', p.q || '');
        parts = parts.filter(Boolean);
        return (parts.length ? parts.join(' · ') : 'Источник: автоматически') + ' ▾';
    }
    function leftText(sec) {
        var m = Math.max(1, Math.round(sec / 60));
        return 'Осталось ' + (m >= 60 ? Math.floor(m / 60) + ' ч ' + (m % 60 < 10 ? '0' : '') + (m % 60) + ' мин' : m + ' мин');
    }
    /** Кнопка и строки под ней — по текущему плану (и после возврата из плеера). */
    function playUpdate(body, m) {
        var b = body.find('.bs-sf-play').first(), box = body.find('.bs-sf__play').first();
        if (!b.length) return;
        var p = planOf(m), key = titleSrc(m, p), film = !isTv(m);
        b[0].bsPlan = p;
        // p.end — всё вышедшее досмотрено, следующей серии ещё нет: последняя с начала («Смотреть»)
        b.find('.bs-sf-play__t').text(p.mode === 'cont' && !p.end ? 'Продолжить' : p.mode === 'next' ? 'Следующая:' : 'Смотреть');
        // у сериала рядом — «N сезон, M серия», у начатого фильма — остаток («осталось 1 ч 40 мин»)
        b.find('.bs-sf-play__s').text(film ? (p.mode === 'cont' ? leftText(p.left).replace(/^О/, 'о') : '') : seLabel(p.s, p.e));
        b.attr('data-bs-title', $.trim(b.text()));
        if (!box.length) return;
        var bar = box.find('.bs-sf__bar'), left = box.find('.bs-sf__left');
        var show = p.mode === 'cont' && p.dur > 0 && p.pct > 0;
        var fill = bar.toggleClass('hide', !show).find('div')[0];
        if (fill && fill.style) fill.style.width = (show ? p.pct : 0) + '%';
        left.toggleClass('hide', !show || film).text(show && !film ? leftText(p.left) : '');   // у фильма остаток уже на кнопке
        box.find('.bs-sf__chip').text(chipText(p, key));
    }
    /* Источник, выбранный человеком для сериала (экран «Источник»): bs_stream_src {t<id>: {k, at}}, до SRC_MAX. Главнее
     * последнего просмотра (bs_resume.src), если выбран позже него. */
    var SRC_KEY = 'bs_stream_src', SRC_MAX = 100;
    function srcMap() {
        var v = null;
        try { v = JSON.parse(lsGet(SRC_KEY) || 'null'); } catch (x) {}
        if (!v || typeof v !== 'object' || isArr(v)) return {};
        // память могла испортиться (null, строка вместо записи) — такие записи не берём: иначе map[b].at ломал запоминание
        var out = {};
        for (var k in v) if (v.hasOwnProperty(k) && v[k] && typeof v[k] === 'object' && typeof v[k].k === 'string') out[k] = v[k];
        return out;
    }
    function srcRemember(m, key) {
        var map = srcMap(), out = {};
        map[kid(m)] = { k: String(key || ''), at: Date.now() };
        Object.keys(map).sort(function (a, b) { return (map[b].at || 0) - (map[a].at || 0); }).slice(0, SRC_MAX).forEach(function (k) { out[k] = map[k]; });
        lsSet(SRC_KEY, JSON.stringify(out));
    }
    function titleSrc(m, p) {
        var c = srcMap()[kid(m)];
        if (c && c.k && (!p || !p.src || !(p.at > 0) || c.at >= p.at)) return c.k;
        return (p && p.src) || '';
    }
    /** Плагины источников ещё грузятся (bssources.js: после главной; кончится — BSSources.settled) — ждём, а не сдаёмся. */
    function srcPending() { try { return !!(window.BSSources && fn(BSSources, 'pending') && BSSources.pending()); } catch (x) { return false; } }
    /** Включить серию s/e через источник key (пусто — по правилу 22). Кнопки плагинов ещё не пришли — ждём до 3 с. */
    function seriesGo(body, m, s, e, key) {
        // второй ОК, пока ждём кнопки плагинов, второй круг не начинает; метка — на самой карточке (ушли с экрана —
        // круг кончается сам и метку снимает; новая карточка — новый body)
        var el = body && body[0];
        if (el && el.bsGoing) return;
        if (el) el.bsGoing = true;
        episodeWant(m, s, e);
        var tries = 0;
        (function go() {
            var ok = false;
            try { ok = !!(window.BSSources && fn(BSSources, 'playOn') && BSSources.playOn(body, m, key)); } catch (x) { log('смотреть:', x && x.message); }
            // плагины грузятся — ждём, пока загрузка не кончится (pending ограничен сроками загрузки), без счёта попыток;
            // кончилась — ещё до 3 с, потом playOn сам берёт по правилу 22, а не вышло — прежний запасной путь
            if (!ok && srcPending() && onScreen(body)) { tries = 0; return setTimeout(go, 250); }
            if (!ok && ++tries < 12 && onScreen(body)) return setTimeout(go, 250);
            if (el) el.bsGoing = false;
            if (!ok) playFailed(m, 'Источники не загрузились — выберите серию позже');
        })();
    }
    /** ОК на главной кнопке фильма: через выбранный на экране «Источник» / тот, где смотрели, иначе первый по правилу 22
     *  (BSSources.playOn — тот же путь, что у серии; место просмотра плеер берёт из таймлайна Lampa). Кнопки плагинов
     *  ещё не пришли — ждём до 3 с; не вышло — прежняя «Смотреть» Sunic Apps (bsmenu.js), как было до своей кнопки. */
    function filmPlay(body, m) {
        var el = body && body[0], key = titleSrc(m, planOf(m)), tries = 0;
        if (el && el.bsGoing) return;
        if (el) el.bsGoing = true;
        (function go() {
            var ok = false;
            try { ok = !!(window.BSSources && fn(BSSources, 'playOn') && BSSources.playOn(body, m, key)); } catch (x) { log('смотреть:', x && x.message); }
            // плагины грузятся — ждём, пока загрузка не кончится (pending ограничен сроками загрузки), без счёта попыток;
            // кончилась — ещё до 3 с, потом playOn сам берёт по правилу 22, а не вышло — прежний запасной путь
            if (!ok && srcPending() && onScreen(body)) { tries = 0; return setTimeout(go, 250); }
            if (!ok && ++tries < 12 && onScreen(body)) return setTimeout(go, 250);
            if (el) el.bsGoing = false;
            if (ok || !onScreen(body)) return;
            var w = body.find('.full-start-new__buttons').first().find('.bs-watch').first();
            if (w.length) press(w);
            else { try { Lampa.Noty.show('Источники не загрузились — попробуйте позже'); } catch (x) {} }
        })();
    }
    /** ОК на главной кнопке сериала: серия, выбранная в «Все серии» / «Источник» (S.ep.chosen, свежая), иначе план. */
    function seriesPlay(body, m) {
        var w = S.ep;
        if (w && w.id == m.id && w.chosen && Date.now() - w.at < 20000) {
            w.chosen = false;
            return seriesGo(body, m, w.s, w.e, w.src || titleSrc(m, planOf(m)));
        }
        var p = planOf(m);
        seriesGo(body, m, p.s, p.e, titleSrc(m, p));
    }
    /** Серия для «Стрима» ждёт своего экрана источника (bssources.js: заставка, а «не вышло» — в «Все серии»). */
    function wantsEpisode(id) {
        var w = S.ep;
        return !!(S.on && w && id && w.id == id && Date.now() <= w.until);
    }
    /** Серию этого сериала плагину больше не навязываем (bssources.js: источники ждут выбора — человек выберет сам). */
    function episodeDrop(c) { if (S.ep && c && S.ep.id == c.id) S.ep = null; }
    /** Не вышло включить серию: закрыть экраны источников до карточки и открыть «Все серии» с уведомлением. */
    function playFailed(m, t) {
        S.ep = null;
        var tries = 0, said = false, say = function () { if (said) return; said = true; try { Lampa.Noty.show(t); } catch (x) {} };
        (function go() {
            if (++tries > 25) return say();
            setTimeout(function () {
                var a = null;
                try { a = Lampa.Activity.active(); } catch (x) { return say(); }
                try { if (Lampa.Player.opened()) { Lampa.Player.close(); return go(); } } catch (x) {}
                if (a && (a.component === C_EPS || a.component === C_SRC)) return say();
                if (a && a.component === 'full' && idOf(a) == m.id) {
                    try { Lampa.Activity.push({ url: '', title: m.name || m.title || 'Все серии', component: C_EPS, card: m, page: 1 }); } catch (x) { log('все серии:', x && x.message); }
                    return say();
                }
                var own = '';
                try { own = window.BSSources && fn(BSSources, '_compOwner') ? BSSources._compOwner(a && a.component) : ''; } catch (x) {}
                if (a && (own || pageKind(a.component) === 'src')) { try { Lampa.Activity.backward(); } catch (x) {} return go(); }
                say();                                                      // человек ушёл с карточки сам — только уведомление
            }, 300);
        })();
    }
    /** «Смотреть» Sunic Apps (bsmenu.js) у сериала спрятана: не в наборе пульта; фокус был на ней — на нашу. */
    function hideWatch(body) {
        var w = body.find('.full-start-new__buttons > .bs-watch'), our = body.find('.bs-sf-play')[0];
        if (!w.length || !our) return;
        var had = w.hasClass('focus');
        w.removeClass('selector focus');
        if (!had) return;
        var st = body.find('.full-start-new').first();
        try { Lampa.Controller.collectionSet(st.length ? st : body); Lampa.Controller.collectionFocus(our, st.length ? st : body); } catch (x) {}
    }
    function seriesButtons(e, m, cont, add) {
        var body = e.body;
        var b = add('bs-sf-play', 'Смотреть', 'cplay', function () { if (isTv(m)) seriesPlay(body, m); else filmPlay(body, m); }, false, false);
        body.addClass('bs-sf--play');                                   // своя главная кнопка: «Смотреть» bsmenu и «Источники» ядра спрятаны
        if (b) {
            b.find('span').remove();
            span(b[0], 'Смотреть', 'bs-sf-play__t');
            span(b[0], '', 'bs-sf-play__s');
            b[0].bsMovie = m;
        }
        if (!body.find('.bs-sf__play').length) {
            var box = div('bs-sf__play'), bar = div('bs-sf__bar hide', box);
            div('', bar);
            div('bs-sf__left hide', box);
            var chip = div('bs-sf__chip selector', box);
            $(chip).on('hover:enter', function () { cont[0].bsPressed = chip; sourceOpen(e, m); });   // Назад из «Источника» — фокус на чип
            cont[0].parentNode.insertBefore(box, cont[0].nextSibling);
        }
        playUpdate(body, m);
        hideWatch(body);
        // фокуса на кнопках нет (карточка только открылась) — на главную кнопку
        if (b && onScreen(body) && !body.find('.full-start-new .focus').length) {
            var st = body.find('.full-start-new').first();
            try { if (e.link && e.link.items && e.link.items[0]) e.link.items[0].last = b[0]; } catch (x) {}
            try { Lampa.Controller.collectionSet(st); Lampa.Controller.collectionFocus(b[0], st); } catch (x) {}
        }
    }
    /* ---------- «Источник»: свой экран выбора источника сериала (задача 12, макет watch-src) ----------
     * Слева — онлайн-источники по порядку правила 22 (BSSources.sourcesInfo: Z01 → Online Mod → Lordfilm → Showy, Skaz,
     * свои плагины), справа — озвучка выбранного. Только то, что известно без запросов (честно, без выдумок):
     *  — плагин выключен в «Онлайн-источниках» / не загрузился (нет его кнопки на карточке) / «нет доступа» запомнен
     *    (bssources.js, 7 дней) / Skaz без входа — строка тусклая, причина словами;
     *  — где смотрели этот сериал (bs_resume.src) — «здесь смотрели», с озвучкой и качеством из нашей памяти.
     * Живой проверки источников, числа озвучек и качества по каждому источнику НЕТ: плагины отдают их только своему экрану
     * (свой компонент, свои запросы) — открыть каждый в фоне значит гонять все плагины ради списка. Озвучки справа — только
     * та, что запомнили; остальные покажет и запомнит сам источник. ОК на источнике — серия из него (выбор помним для
     * сериала: bs_stream_src, им пользуется «Продолжить»); ОК на озвучке — то же. Назад — откуда пришли.
     * Список строится один раз; при движении меняется только правая часть (текст), анимации нет. */
    function sourceOpen(e, m) {
        var p = planOf(m);
        Lampa.Activity.push({ url: '', title: 'Источник', component: C_SRC, card: m, bs_s: p.s, bs_e: p.e, page: 1 });
    }
    /** Кнопки онлайн-источников карточки этого сериала (карточка ниже в истории экранов) — [] если её нет. */
    function cardButtons(id) {
        var out = [];
        try {
            var all = Lampa.Activity.all() || [];
            for (var i = all.length - 1; i >= 0; i--) {
                var a = all[i];
                if (a && a.component === 'full' && idOf(a) == id && a.activity && fn(a.activity, 'render')) {
                    $(a.activity.render()).find('.buttons--container > .full-start__button').each(function () { out.push($(this)); });
                    break;
                }
            }
        } catch (x) {}
        return out;
    }
    /** Серия s/e из источника key: вернуться на карточку (сколько экранов выше — столько «Назад») и нажать главную кнопку
     *  сериала (seriesPlay возьмёт серию и источник из S.ep). Карточки в истории нет — открыть её. */
    function playFrom(card, s, e, key) {
        var B = S2(), all = [], at = -1, i;
        srcRemember(card, key);
        if (isTv(card)) episodeWant(card, s, e, true, key);            // фильм: главная кнопка возьмёт источник из памяти (titleSrc)
        try { all = Lampa.Activity.all() || []; } catch (x) {}
        for (i = all.length - 1; i >= 0; i--) if (all[i] && all[i].component === 'full' && idOf(all[i]) == card.id) { at = i; break; }
        if (at < 0) { if (fn(B, '_watchFor')) B._watchFor(card.id); return openFull(card); }
        var target = all[at], steps = all.length - 1 - at, expected = all.slice(0);
        (function back() {
            var current;
            try { current = Lampa.Activity.all() || []; } catch (x) { return; }
            if (current.length !== expected.length) return;
            for (var j = 0; j < current.length; j++) if (current[j] !== expected[j]) return;
            if (steps-- > 0) {
                expected.pop();
                try { Lampa.Activity.backward(); } catch (x) { return; }
                return setTimeout(back, 250);
            }
            if (!fn(B, '_watchFor')) return;
            var alive = !!(target.activity && fn(target.activity, 'render'));
            if (alive) B._watchFor(card.id, target); else B._watchFor(card.id);
        })();
    }
    /** Строки экрана «Источник» по сведениям bssources.js: [{key, name, ok, why, here, cur}] — чистая функция (тесты). */
    function sourceRows(info, p, chosen) {
        var rows = (info || []).map(function (s) {
            var why = s.skazLogin ? 'нужен вход в Skaz TV' : !s.on ? 'выключен в настройках' : s.denied ? 'нет доступа' : !s.loaded ? 'не загрузился' : '';
            return { key: s.key, name: s.name, ok: !why, why: why, here: !!(p && p.src && p.src === s.key), cur: false };
        });
        var cur = chosen || (p && p.src) || '', hit = null, i;
        for (i = 0; i < rows.length && !hit; i++) if (cur && rows[i].key === cur) hit = rows[i];
        if (hit) hit.cur = true;
        return rows;
    }
    function SourceScreen(object) {
        var self = this, card = object.card || {}, s = object.bs_s | 0 || 1, ep = object.bs_e | 0 || 1, tv = isTv(card);
        var html = div('bs-se bs-sx'), left = div('bs-se__left bs-sx__left', html), right = div('bs-se__right bs-sx__right', html);
        var rows = [], lastRow = null, here = null, voiceBox = null, voiceHead = null, hint = null, dead = false, shown = null, pad = null;
        /* Телефон и планшет (касание, не ТВ): подсказка говорила про кнопки пульта («ОК — смотреть…», «↑↓», «вправо», «Назад —
         * обратно»), которых там нет (аудит 2026-12-19). С касанием — одна подсказка про нажатие; ТВ и ПК с клавиатурой — как было. */
        var touchUi = false;
        // касание — по главному указателю (палец, нет наведения) или по классам ядра; «есть сенсор» не годится: у ноутбука с
        // сенсорным экраном главные — мышь и клавиатура
        try {
            touchUi = !(window.BSDevice && fn(BSDevice, 'tv') && BSDevice.tv()) && (hasCls(document.body, 'true--mobile') || hasCls(document.body, 'touch-device') ||
                !!(window.matchMedia && window.matchMedia('(hover: none), (pointer: coarse)').matches));
        } catch (x) { touchUi = false; }
        function say(remote) {
            if (!hint) return;
            hint.textContent = !touchUi ? remote : rows.some(function (row) { return row.ok; }) ? 'Нажмите на источник, чтобы смотреть из него' : '';
        }
        /** Нижняя панель ядра на телефоне лежит поверх экрана: последний текст уходил под неё и не дочитывался. В конце экрана —
         *  пустое место высотой с панель (по настоящей панели: её верх до низа окна); панели нет или она сбоку — ноль. */
        function navPad() {
            if (!pad) return;
            var h = 0;
            try {
                var nav = document.querySelector('.navigation-bar'), r = nav && nav.getBoundingClientRect(), W = window.innerWidth, H = window.innerHeight;
                if (r && r.height && r.width > W / 2 && r.top > H / 2 && r.top < H && getComputedStyle(nav).display !== 'none') h = Math.ceil(H - r.top + H * .01);
            } catch (x) { h = 0; }
            pad.style.height = h ? h + 'px' : '0';                    // виден только в вёрстке столбцом (телефон, CSS до 600 px)
        }
        this.create = function () {
            try { build(); } catch (x) { log('источник:', x && x.message); }
            return this.render();
        };
        function build() {
            var p = planOf(card), chosen = srcMap()[kid(card)], info = [];
            div('bs-se__title', left, 'Источник');
            var backButton = div('bs-sx__back selector', left, 'Назад');
            if (backButton.setAttribute) { backButton.setAttribute('role', 'button'); backButton.setAttribute('tabindex', '0'); }
            $(backButton).on('hover:enter', function () { Lampa.Activity.backward(); });
            if (backButton.addEventListener) backButton.addEventListener('click', function () { $(backButton).trigger('hover:enter'); });
            div('bs-se__sub', left, [card.name || card.title || '', tv ? seLabel(s, ep) : '', 'выбор запомнится для этого ' + (tv ? 'сериала' : 'фильма')].filter(Boolean).join(' · '));
            try { if (window.BSSources && fn(BSSources, 'sourcesInfo')) info = BSSources.sourcesInfo(cardButtons(card.id)); } catch (x) { log('источник:', x && x.message); }
            rows = sourceRows(info, p, chosen && chosen.k);
            var list = div('bs-sx__list', left);
            if (!rows.length) div('bs-se__empty', list, 'Источников нет — включите их в «Sunic Apps → Онлайн-источники»');
            rows.forEach(function (r) {
                var el = div('bs-se__season bs-sx__src selector' + (r.ok ? '' : ' bs-sx__src--off') + (r.cur ? ' bs-sx__src--cur' : ''), list);
                span(el, (r.cur ? '✓ ' : '') + r.name, 'bs-sx__name');
                span(el, r.why || (r.here ? 'здесь смотрели' : 'готов'), 'bs-sx__state' + (r.ok ? ' bs-sx__state--ok' : ''));
                r.el = el;
                $(el).on('hover:focus', function () { lastRow = here = el; voices(r, p); })
                    .on('hover:enter', function () { go(r); });
            });
            hint = div('bs-se__hint', left, '');
            voiceHead = div('bs-se__title bs-sx__vh', right, '');
            voiceBox = div('bs-sx__voices', right);
            pad = div('bs-sx__pad', html);
            var first = null;
            rows.forEach(function (r) { if (!first && r.cur) first = r; });
            voices(first || rows[0], p);
        }
        function go(r) {
            if (!r) return;
            if (!r.ok) { try { Lampa.Noty.show(r.name + ': ' + r.why); } catch (x) {} return; }
            playFrom(card, s, ep, r.key);
        }
        /** Правая часть: озвучка этого источника — только запомненная (где смотрели); иначе честная подсказка. */
        function voices(r, p) {
            if (!r || !voiceBox || shown === r) return;            // тот же источник — правую часть не перестраиваем
            shown = r;
            voiceBox.innerHTML = '';
            if (!r.ok) {
                var available = rows.some(function (row) { return row.ok; });
                voiceHead.textContent = r.name + ' — ' + r.why;
                say((available ? '↑↓ — выбрать источник · ' : '') + 'Назад — обратно');
                div('bs-se__empty bs-sx__note', voiceBox, available ?
                    'Выберите готовый источник' + (touchUi ? '' : ' слева') + ', чтобы посмотреть ' + (tv ? 'серию' : 'фильм') :
                    'Вернитесь в настройки: «Sunic Apps» → «Онлайн-источники».');
                refresh();
                return;
            }
            // торренты (bssources.js: строка, когда они включены в Lampa) — список раздач ядра, озвучек тут нет
            if (r.key === 'torrents') {
                voiceHead.textContent = r.name;
                say('ОК — открыть торренты · Назад — обратно');
                div('bs-se__empty bs-sx__note', voiceBox, 'Откроется список раздач этого ' + (tv ? 'сериала' : 'фильма') + ' — раздачу выберете сами');
                refresh();
                return;
            }
            voiceHead.textContent = 'Озвучка в ' + r.name;
            if (r.here && p.voice) {
                var v = div('bs-se__season bs-sx__voice bs-sx__src--cur selector', voiceBox);
                span(v, p.voice, 'bs-sx__name');
                if (p.q) span(v, p.q, 'bs-sx__state');
                $(v).on('hover:focus', function () { here = v; }).on('hover:enter', function () { go(r); });
            }
            // «вправо — озвучка» — только когда справа есть что выбрать (тестер 2026-12-03: подсказка была, а вправо — ничего)
            say('ОК — смотреть из этого источника' + (r.here && p.voice ? ' · вправо — озвучка' : '') + ' · Назад — обратно');
            div('bs-se__empty bs-sx__note', voiceBox, r.here && p.voice ? 'Другие озвучки покажет источник — его выбор запомнится сам' :
                'Список озвучек источник показывает сам, когда включит ' + (tv ? 'серию' : 'фильм') + '; выбор он запомнит');
            refresh();
        }
        function target() {
            var on = function (el) { return el && document.body.contains(el) ? el : null; };
            var cur = null;
            rows.forEach(function (r) { if (!cur && r.cur) cur = r.el; });
            return on(here) || on(lastRow) || cur || (rows[0] && rows[0].el) || false;
        }
        function refresh() {
            try {
                var C = Lampa.Controller;
                if (C.enabled().name !== 'content' || Lampa.Activity.active().activity.component !== self) return;
                C.collectionSet(html);
                if (here && document.body.contains(here)) C.collectionFocus(here, html);     // набор пульта заново — фокус на месте
            } catch (x) {}
        }
        this.start = function () {
            if (dead) return;
            var C = Lampa.Controller;
            navPad();                                                  // панель ядра могла появиться / уйти (поворот телефона)
            C.add('content', {
                link: self,
                toggle: function () { C.collectionSet(html); C.collectionFocus(target(), html); },
                up: function () { if (Navigator.canmove('up')) Navigator.move('up'); },
                down: function () { if (Navigator.canmove('down')) Navigator.move('down'); },
                left: function () {
                    if ($(voiceBox).find('.focus').length && lastRow) return C.collectionFocus(lastRow, html);
                    if (Navigator.canmove('left')) Navigator.move('left'); else C.toggle('menu');
                },
                right: function () {
                    var v = $(voiceBox).find('.selector')[0];
                    if (v && !$(voiceBox).find('.focus').length) return C.collectionFocus(v, html);
                },
                back: function () { Lampa.Activity.backward(); }
            });
            C.toggle('content');
        };
        this.pause = function () {};
        this.stop = function () {};
        this.render = function (js) { return js ? html : $(html); };
        this.destroy = function () { dead = true; if (html.parentNode) html.parentNode.removeChild(html); };
    }

    /* ---------- «Подробнее» (ⓘ на карточке): всё лишнее с карточки — в окно по кнопке ----------
     * Владелец 2026-12-02: «Lampa перегружена: про режиссёров, про фильм, лишние постеры — убрать под значок». Ряды ядра
     * под первым экраном («Подробно», «Комментарии», «Метаданные», «Настроения», режиссёр, актёры, коллекция,
     * «Рекомендации», «Похожие») на карточке не строятся: на событии 'full' start ядро ещё не собрало ряды — его build
     * видит только 'start' и 'episodes' (light). Данные уже пришли с карточкой (Api.full): окно ⓘ (Lampa.Modal, как у
     * ядра: пульт, колесо, касание, Назад) строит из них DOM и просит фото только когда его открыли; закрыли — DOM и
     * картинки убраны. На карточке остаются кадр, название, строка сведений, 3 строки описания, кнопки,
     * один ряд «Похожее». Чужие ряды плагинов (не кнопки) на карточке спрятаны (plugRows). */
    // 2.4.22 (тестер): ряд ядра «Сезон N» ('episodes': старый вид, белая плитка «Еще», последний сезон, «вверх» мимо
    // «Похожего», открывал старые «Серии» ядра) тоже не строим — у «Стрима» свои «Все серии»
    var KEEP_ROWS = { start: 1 }, MORE_CAST = 18, MORE_REV = 8;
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
                    // «вниз» с любой кнопки ряда — на строку источника под кнопками (она у левого края: с «⋯» и «Нравится»
                    // ядро по геометрии уходило мимо неё в «Похожее» — тестер 2.4.22)
                    var ch = S.on ? chipBelow(item) : null;
                    if (ch) { try { Lampa.Controller.collectionFocus(ch.el, ch.root); return; } catch (x) {} }
                    var its = link && isArr(link.items) ? link.items : null, last = its && its[its.length - 1] === item && its.length >= ((link.rows && link.rows.length) || 0);
                    if (S.on && last && !Navigator.canmove('down')) return;
                    return down.apply(this, arguments);
                };
            }
        });
    }
    /** Строка источника под кнопками карточки, если фокус сейчас в ряду кнопок (иначе null). */
    function chipBelow(item) {
        try {
            var r = $(item.render()), root = r.hasClass('full-start-new') ? r[0] : r.find('.full-start-new').first()[0];
            if (!root) return null;
            var f = $(root).find('.full-start-new__buttons .selector.focus')[0], chip = $(root).find('.bs-sf__chip.selector')[0];
            return f && chip && shown(chip) ? { el: chip, root: root } : null;
        } catch (e) { return null; }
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
        var start = body.find('.full-start-new').first()[0], sb = start && start.parentNode;
        if (!sb) return;
        $(sb).children().each(function () {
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
    /** Текст без разметки (отзывы CUB): теги — строкой, без разбора в DOM (чужой <img onerror> не выполнится), основные
     *  сущности раскрываем, пробелы схлопываем. */
    var ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
    function plainText(s) {
        return String(s == null ? '' : s).replace(/<[^>]*>?/g, ' ').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, function (all, e) {
            if (e.charAt(0) === '#') {
                var n = e.charAt(1) === 'x' || e.charAt(1) === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
                return n > 0 && n < 65536 ? String.fromCharCode(n) : '';
            }
            var k = e.toLowerCase();
            return ENT.hasOwnProperty(k) ? ENT[k] : all;
        }).replace(/[\s\u00a0]+/g, ' ').replace(/^ | $/g, '');
    }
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
            var t = plainText(r && (r.text || r.comment));   // текст бывает с разметкой — убираем строкой, не через DOM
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
        Lampa.Modal.open({ title: '', html: $(box), size: 'large', scroll_to_center: true, onBack: function () { close(true); } });
        try {
            var r = Lampa.Modal.render(), title = m.title || m.name || '';
            if (r) {
                r.addClass('bs-sfm').toggleClass('modal--empty-title', !title);
                var head = r.find('.modal__title')[0];
                if (head) head.textContent = title;
            }
        } catch (x) {}
    }

    /* ---------- «Эпизоды»: сезоны слева, серии справа ---------- */

    /* ОК на серии — та самая серия. Источник выбирает Sunic Apps («Смотреть», rule 22). Источники на Lampac (Skaz, Z01)
     * открывают сезон из своей памяти сезона (seasonMemory, как bsfix.js при смене источника) и сами включают серию из
     * lampac_continue_episode в объекте экрана (как bscontinue.js). Ставим оба, когда экран источника этого сериала
     * создаётся (событие ядра 'activity' init) — до первого запроса списка. Источник без памяти сезона — экран как
     * обычно, серию выбирает человек. Ушли с карточки и её источников или прошло 90 с — больше не навязываем. */
    var EP_MS = 90000;
    /** chosen — серию выбрал человек («Все серии», «Источник»): главная кнопка карточки включит её, а не свой план;
     *  src — источник, выбранный на экране «Источник». */
    function episodeWant(c, s, e, chosen, src) { S.ep = { id: c.id, s: s, e: e, until: Date.now() + EP_MS, at: Date.now(), chosen: !!chosen, src: src || '' }; }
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

    /** Отступ от низа экрана для строки в фокусе: безопасная зона ТВ (~5% высоты) и место для рамки и роста строки. */
    function seBottomPad(view) { return Math.max(20, Math.round((+view || 0) * 0.05) + 12); }
    function EpisodesScreen(object) {
        var self = this, card = object.card || {}, html = div('bs-se bs-se--eps'), left = div('bs-se__left', html), right = div('bs-se__right', html);
        var list = div('bs-se__list', right), seasons = [], cur = -1, timer = 0, dead = false, last = null, chosen = null, lastSeason = null, here = null, shift = 0;
        /* На какую серию поставить фокус, когда серии сезона загрузятся: goEp — номер серии (план просмотра) или -1 (первая:
         * «вправо», нажатое до загрузки), goFor — номер сезона в списке, для которого это задумано, loading — какой сезон
         * сейчас грузится. Ревью 2.4.22: цель не была привязана к сезону — ушёл на другой сезон во время загрузки, и фокус
         * прыгал на серию с тем же номером чужого сезона; пустой сезон оставлял -1 навсегда; ушёл на «Источник ▾» — фокус
         * отбирали. Теперь: только для своего сезона и пока фокус на его кнопке (или нигде); фокус на любой другой кнопке
         * слева цель отменяет. */
        var goEp = 0, goFor = -1, loading = -1;
        function goDrop() { goEp = 0; goFor = -1; }
        this.create = function () {
            try { build(); } catch (e) { log('эпизоды:', e && e.message); }        // экран всё равно открывается: Назад работает
            return this.render();
        };
        function build() {
            var hd = div('bs-se__title', left, card.name || card.title || '');
            hd.setAttribute('data-id', card.id || '');
            self.sub = div('bs-se__sub', left);
            self.seasonsBox = div('bs-se__seasons', left);
            // «Источник ▾» (задача 12): свой экран выбора источника этого сериала
            var src = div('bs-se__season bs-se__src selector', left, 'Источник ▾');
            $(src).on('hover:focus', function () { lastSeason = here = src; goDrop(); }).on('hover:enter', function () {
                // сезон и серия — что человек выбрал сам: ОК на сезоне или фокус на серии; иначе план просмотра. Открытый сейчас
                // сезон не годится: сезоны открываются и по фокусу, а путь вниз к «Источник ▾» идёт через все сезоны ниже
                // (тестер 2.4.23 №3: ОК на «Сезон 2» — и «5 сезон, 1 серия»); сезон 0 («Спецматериалы») — тоже сезон
                var p = planOf(card), c = chosen || { s: p.s, e: p.e };
                Lampa.Activity.push({ url: '', title: 'Источник', component: C_SRC, card: card, bs_s: c.s, bs_e: c.e, page: 1 });
            });
            // коротко: длинная подсказка с длинным списком сезонов уходила за нижний край (аудит дизайна №18)
            div('bs-se__hint', left, 'ОК на серии — смотреть');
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
            // открываем на сезоне и серии, с которых «Смотреть» продолжит (план bscontinue: начатая или следующая серия).
            // Раньше спрашивали BSContinue.last(card) без сезона и серии — он всегда отвечал null, и экран открывался на 1-м сезоне.
            var want = 0, rec = planOf(card);
            if (!rec || rec.mode === 'new') rec = null;
            seasons.forEach(function (s, i) {
                var b = div('bs-se__season selector', self.seasonsBox, s.name || ('Сезон ' + s.season_number));
                b.setAttribute('data-n', s.season_number);
                if (rec && rec.s === s.season_number) want = i;
                $(b).on('hover:focus', function () { lastSeason = here = b; seasonShow(b); if (goFor !== i) goDrop(); clearTimeout(timer); timer = setTimeout(function () { pick(i); }, IMG_DELAY); })
                    .on('hover:enter', function () {
                        var p = planOf(card), sn = +s.season_number || 0;
                        chosen = { s: sn, e: p && p.s === sn && +p.e > 0 ? +p.e : 1 };   // ОК на сезоне — выбор для «Источника»
                        pick(i);
                    });
            });
            if (rec && seasons[want] && seasons[want].season_number === rec.s && +rec.e > 0) { goEp = +rec.e; goFor = want; }
            if (seasons.length) pick(want);
            else list.innerHTML = '<div class="bs-se__empty">Серий пока нет</div>';
            refresh();
        }
        function pick(i) {
            if (dead || i === cur || !seasons[i]) return;
            if (goFor !== i) goDrop();                              // открывают другой сезон — прежняя цель не к нему
            cur = loading = i;
            var btn = $(self.seasonsBox).find('.bs-se__season')[i] || null;
            $(self.seasonsBox).find('.bs-se__season').removeClass('bs-se__season--on').eq(i).addClass('bs-se__season--on');
            if (btn) seasonShow(btn);                               // открытый сезон (план просмотра, поздний сезон) — виден в списке
            var n = seasons[i].season_number;
            list.innerHTML = '<div class="bs-se__empty">Загрузка…</div>';
            shift = 0; list.style.webkitTransform = list.style.transform = '';
            var done = function (json) {
                if (dead || cur !== i) { if (goFor === i) goDrop(); return; }
                var go = goFor === i ? goEp : 0, row = null;
                goDrop();
                loading = -1;
                episodes((json && json.episodes) || [], n);
                // фокус — на нужную серию (план просмотра; «вправо», нажатое до загрузки серий), если фокус на кнопке ЭТОГО
                // сезона или его нет (экран ещё не взял пульт, элемент ушёл из DOM)
                if (go && (!here || here === btn || !document.body.contains(here))) {
                    var rows = $(list).find('.bs-se__ep'), ri;
                    for (ri = 0; ri < rows.length; ri++) if (go > 0 && rows[ri].getAttribute('data-e') === String(go)) row = rows[ri];
                    row = row || rows[0];
                    if (row) last = here = row;
                }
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
                row.setAttribute('data-e', String(+ep.episode_number || 0));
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
                $(row).on('hover:focus', function () { last = here = row; chosen = { s: +sn || 0, e: +ep.episode_number || 1 }; follow(row); }).on('hover:enter', function () {
                    if ($(row).hasClass('bs-se__ep--soon')) { try { Lampa.Noty.show(note); } catch (x) {} return; }
                    play(sn, +ep.episode_number || 1);
                });
            });
        }
        /** Сезон в фокусе виден: длинный список сезонов прокручивается в своей области (колонка слева — по высоте экрана,
         *  «Источник ▾» и подсказка под ней всегда видны; аудит дизайна №18). Запас — под рост 1.05 и кромку фокуса. */
        function seasonShow(b) {
            var box = self.seasonsBox, t = b.offsetTop, h = b.offsetHeight, v = box.clientHeight, pad = 10;
            if (!v || box.scrollHeight <= v) return;
            if (t - pad < box.scrollTop) box.scrollTop = Math.max(0, t - pad);
            else if (t + h + pad > box.scrollTop + v) box.scrollTop = t + h + pad - v;
        }
        /** Серия в фокусе всегда видна: список сдвигается (только transform). */
        function follow(row) {
            var top = offTop(row), hgt = row.offsetHeight || 0, pad = offTop(list), view = right.offsetHeight || 600;
            var low = seBottomPad(view);                                // серия в фокусе — в безопасной зоне ТВ (была у y = 1063 из 1080)
            if (top + hgt - shift > view - low) shift = top + hgt - view + low;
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
            // экран ещё не вставлен в страницу (серии пришли сразу, из памяти) — элемент своего экрана тоже годится
            var on = function (el) { return el && (document.body.contains(el) || (!document.body.contains(html) && $.contains(html, el))) ? el : null; };
            return on(here) || on(lastSeason) || $(self.seasonsBox).find('.bs-se__season--on')[0] || false;
        }
        /** ОК на серии: «Смотреть» на карточке сериала (Sunic Apps выбирает источник, rule 22), источник откроет эту серию
         *  (episodeSeed). Карточка под экраном жива — назад и сразу «Смотреть»; в архиве — назад, «Смотреть», когда ядро её
         *  соберёт (событие 'full' complite); под экраном не она (стартовая страница из истории) — открыть карточку. */
        function play(sn, en) {
            var B = S2(), id = card.id, all = [], prev = null, watchFor = fn(B, '_watchFor');
            if (!id) return;
            episodeWant(card, sn, en, true);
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
                    var on = $(html).find('.bs-se__season.focus'), k = -1, j;
                    if (on.length) {
                        for (j = 0; j < seasons.length; j++) if (String(seasons[j].season_number) === on[0].getAttribute('data-n')) k = j;
                        // сезон в фокусе ещё не открыт (ждёт IMG_DELAY) или его серии грузятся: в старый список фокус не ставим —
                        // его сейчас сотрут, и фокус пропадал на ~1 с. Открываем сезон сразу, фокус — на первую серию после загрузки
                        if (k >= 0 && k !== cur) { clearTimeout(timer); goEp = -1; goFor = k; pick(k); return; }
                        var f = last && $.contains(list, last) ? last : $(list).find('.bs-se__ep')[0];
                        if (f) return C.collectionFocus(f, html);
                        if (k >= 0 && loading === k) { goEp = -1; goFor = k; }   // серии ещё грузятся — фокус на первую, когда придут
                        return;                                                // сезон пуст — идти некуда
                    }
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
    // Раскладка — как на обычной клавиатуре (ЙЦУКЕН / QWERTY, владелец 2026-12-02): человек сразу знает, где буква.
    // Samsung TV: экранная клавиатура в раскладках QWERTY и ABC — https://developer.samsung.com/tv/design/text-input/ ;
    // в сравнении ТВ-клавиатур у QWERTY Samsung лучшая оценка, пробел и «стереть» — крупные клавиши отдельно (мнение одного
    // автора) — https://ediblecode.com/blog/tv-keyboards/ . Ряды — строки; «Ё» в конце нижнего ряда.
    var KEYS = {
        ru: ['йцукенгшщзхъ', 'фывапролджэ', 'ячсмитьбюё-'],
        en: ['qwertyuiop', 'asdfghjkl', 'zxcvbnm-'],
        num: ['1234567890', ':-.,!?']
    };
    var KB_KEY = 'bs_stream_kb';      // последняя раскладка букв: ru / en

    /* ---------- недавние запросы ---------- */
    // До набора — недавние запросы (Apple HIG, tvOS search fields: показывать недавние и популярные до ввода —
    // https://developer.apple.com/design/human-interface-guidelines/search-fields ; Android TV: при фокусе — история).
    // Хранятся там же, где история поиска Lampa ('search_history': массив строк, новые в конце, синхронизация CUB) —
    // одна история и в поиске Lampa, и в «Стриме». Без повторов (без учёта регистра), не больше 10.
    // Ядро 3.5.4: история у каждого профиля своя (Lampa.Account.SearchHistory: ключ search_history_<профиль>, очередь в CUB,
    // перенос общего ключа — всё внутри неё). Есть она — читаем, добавляем и удаляем только через неё; нет (3.5.3) — общий ключ.
    var RECENT_KEY = 'search_history', RECENT_MAX = 10;
    function recentCore() {
        try { var A = Lampa.Account, H = A && A.SearchHistory; return H && fn(H, 'get') && fn(H, 'add') && fn(H, 'remove') ? H : null; } catch (e) { return null; }
    }
    function recentRaw() {
        var v = null, H = recentCore();
        if (H) { try { v = H.get(); } catch (e) { v = []; } return isArr(v) ? v : []; }
        try { v = Lampa.Storage.get(RECENT_KEY, '[]'); } catch (e) { try { v = JSON.parse(lsGet(RECENT_KEY) || '[]'); } catch (x) { v = []; } }
        return isArr(v) ? v : [];
    }
    function recentSave(list) {
        try { Lampa.Storage.set(RECENT_KEY, list); } catch (e) { lsSet(RECENT_KEY, JSON.stringify(list)); }
    }
    /** Недавние: новые первыми, без повторов, не больше 10. */
    function recentList() {
        var raw = recentRaw(), out = [], seen = {}, i, v, k;
        for (i = raw.length - 1; i >= 0 && out.length < RECENT_MAX; i--) {
            v = String(raw[i] == null ? '' : raw[i]).replace(/\s+/g, ' ').replace(/^\s|\s$/g, '');
            k = v.toLowerCase();
            if (v && !seen[k]) { seen[k] = 1; out.push(v); }
        }
        return out;
    }
    /** Запомнить запрос: в конец, прежние такие же (без учёта регистра) — убрать; в хранилище — не больше 50 (у ядра 15 на экране). */
    function recentAdd(q) {
        q = String(q || '').replace(/\s+/g, ' ').replace(/^\s|\s$/g, '');
        if (q.replace(/\s/g, '').length < 2) return;
        var H = recentCore();
        if (H) { try { H.add(q); } catch (e) {} return; }   // ядро само: без повторов (без учёта регистра), в конец, не больше 50
        var raw = recentRaw(), out = [], k = q.toLowerCase(), i;
        for (i = 0; i < raw.length; i++) if (String(raw[i]).replace(/\s+/g, ' ').replace(/^\s|\s$/g, '').toLowerCase() !== k) out.push(raw[i]);
        out.push(q);
        recentSave(out.slice(-50));
    }
    function recentClear() {
        var raw = recentRaw(), H = recentCore();
        if (H) { try { for (var j = 0; j < raw.length; j++) H.remove(raw[j]); } catch (e) {} return; }   // у ядра «очистить» нет: удаляем по одному (уйдёт и в CUB)
        recentSave([]);
        try { for (var i = 0; i < raw.length; i++) Lampa.Storage.remove(RECENT_KEY, raw[i]); } catch (e) {}   // как ядро: удаление уходит в синхронизацию
    }
    /** Экран поиска открыт: пусть ядро подтянет историю профиля из CUB (само решает, пора ли; без Premium — ничего не делает). */
    function recentRefresh() {
        try { var H = recentCore(); if (H && fn(H, 'refresh')) H.refresh(); } catch (e) {}
    }
    /** Родительский контроль Lampa включён (или детский профиль) — недавние запросы не показываем. */
    function parental() {
        try { var P = Lampa.ParentalControl; return !!(P && fn(P, 'enabled') && P.enabled()); } catch (e) { return false; }
    }
    function voiceOk() {
        try { if (window.BSDevice && fn(BSDevice, 'voice')) return !!BSDevice.voice(); } catch (e) {}
        return false;
    }
    /* ---------- поиск: все источники ядра, вкладки ---------- */

    /* Источники — те же, что у поиска Lampa: Lampa.Api.availableDiscovery() (TMDB, CUB и источники плагинов в
     * Lampa.Api.sources с discovery, например Кинопоиск) и добавленные через Lampa.Search.addSource (AI-ассистент ядра,
     * плагины). Вторые ядро держит в закрытом массиве — запоминаем их сами: hookSearch() ставится при загрузке модуля
     * (update.js грузит bs*.js раньше ядра), ловит появление window.Lampa и оборачивает addSource / removeSource (родная
     * функция зовётся как была). Источник зовём как ядро (Results.search): search({query: encodeURIComponent(q)}, cb(rows)),
     * rows — [{type: 'movie'|'tv'|'person'|…, results: [карточки]}]. Не ответил за SRC_MS — без него. «Ленивые»
     * (params.lazy — AI-ассистент: у него дневной лимит) ядро зовёт только на своей вкладке; мы — только по явному действию:
     * ОК на плитке, недавний запрос или пункт «Спросить AI-ассистента». Торрент-парсер — не фильмы, его не зовём.
     * Список добавленных — на самом Lampa.Search (bsSources): второй запуск модуля видит те же источники. */
    var SRC_MS = 8000, SS_MAX = 60, SS_KEEP = 200;
    function extraSrc() {
        var Sr = window.Lampa && Lampa.Search;
        return Sr && isArr(Sr.bsSources) ? Sr.bsSources : [];
    }
    function wrapSearch(L) {
        var Sr = L && L.Search;
        if (!Sr || !fn(Sr, 'addSource')) return false;
        if (!isArr(Sr.bsSources)) Sr.bsSources = [];
        if (Sr.bsWrapped) return true;
        var add = Sr.addSource, rem = Sr.removeSource;
        Sr.addSource = function (src) {
            try { if (src && Sr.bsSources.indexOf(src) < 0) Sr.bsSources.push(src); } catch (e) {}
            return add.apply(this, arguments);
        };
        if (fn(Sr, 'removeSource')) Sr.removeSource = function (src) {
            var i = Sr.bsSources.indexOf(src);
            if (i >= 0) Sr.bsSources.splice(i, 1);
            return rem.apply(this, arguments);
        };
        Sr.bsWrapped = true;
        return true;
    }
    function streamChosen() {
        var v = lsGet('bs_home_style');
        if (v && v.charAt(0) === '"') v = v.slice(1, -1);
        return v === 'stream';
    }
    /** При загрузке модуля (только если выбран «Стрим»): ядро уже есть — обернуть сразу; нет — дождаться присваивания
     *  window.Lampa (initClass ядра, до старта и до плагинов) и обернуть тогда, свойство снова обычное. */
    function hookSearch() {
        if (!streamChosen()) return;
        try {
            if (window.Lampa) { wrapSearch(window.Lampa); return; }
            var d = Object.getOwnPropertyDescriptor(window, 'Lampa'), val;
            if (d) return;
            Object.defineProperty(window, 'Lampa', {
                configurable: true, enumerable: true,
                get: function () { return val; },
                set: function (v) {
                    val = v;
                    var ok = false;
                    try { ok = wrapSearch(v); } catch (e) {}
                    if (ok) { try { Object.defineProperty(window, 'Lampa', { value: v, writable: true, configurable: true, enumerable: true }); } catch (e) {} }
                }
            });
        } catch (e) { log('источники поиска:', e && e.message); }
    }
    function parserSrc(s) {
        var t = String((s && s.title) || ''), p = '';
        try { p = Lampa.Lang.translate('title_parser'); } catch (e) {}
        return (p && p !== 'title_parser' && t === p) || /торрент|torrent|парсер|parser|jackett/i.test(t);
    }
    /** Источники поиска по порядку: discovery ядра (выбранный источник первым), потом добавленные через addSource.
     *  Нет availableDiscovery (старое ядро) — Lampa.Api.search (TMDB), как раньше. Детский профиль — только CUB (как ядро:
     *  Results — permit.child). */
    function childProfile() {
        try { var P = Lampa.Account && Lampa.Account.Permit; return !!(P && P.child); } catch (e) { return false; }
    }
    function searchSources() {
        var A = window.Lampa && Lampa.Api, out = [], i, extra = extraSrc();
        if (childProfile()) {
            try { if (A && A.sources && A.sources.cub && fn(A.sources.cub, 'discovery')) out = [A.sources.cub.discovery()]; } catch (e) { out = []; }
            return out.filter(function (s) { return s && fn(s, 'search'); });
        }
        try { if (A && fn(A, 'availableDiscovery')) out = (A.availableDiscovery() || []).slice(); } catch (e) { out = []; }
        if (!out.length && A && fn(A, 'search')) out.push({ title: 'TMDB', bsRaw: true, search: function (p, done) {
            A.search({ query: p.query }, function (r) {
                var rows = [];
                ['movie', 'tv'].forEach(function (k) { if (r && r[k] && isArr(r[k].results)) rows.push({ type: k, results: r[k].results }); });
                done(rows);
            });
        } });
        for (i = 0; i < extra.length; i++) if (out.indexOf(extra[i]) < 0) out.push(extra[i]);
        return out.filter(function (s) { return s && fn(s, 'search') && !parserSrc(s); });
    }
    /** Позвать источник. Молчит SRC_MS или упал — cb(null) (больше не ждём); ответ после этого — всё равно cb(rows), один раз.
     *  Возвращает stop(): таймер снят, поздний ответ не нужен. */
    function srcCall(src, q, cb) {
        var waited = false, got = false, t = 0;
        var give = function () { if (!waited) { waited = true; clearTimeout(t); cb(null); } };
        t = setTimeout(give, SRC_MS);
        try {
            src.search({ query: src.bsRaw ? q : encodeURIComponent(q) }, function (rows) {
                if (got) return;
                got = true;
                waited = true;
                clearTimeout(t);
                cb(isArr(rows) ? rows : []);
            });
        } catch (e) { log('источник поиска ' + (src && src.title), e && e.message); give(); }
        return function () { clearTimeout(t); waited = true; got = true; };
    }
    function ssNorm(s) {
        return String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/[\s\-–—:;,.!?'"«»()\[\]&\/\\_+*#№]+/g, ' ').replace(/^\s+|\s+$/g, '');
    }
    function ssTurkish(c) { return !!c && (c.original_language === 'tr' || (isArr(c.origin_country) && c.origin_country.indexOf('TR') >= 0)); }
    /** Карточка фильма или сериала (не актёр, не торрент, не своя карточка ряда) и её тип. */
    function ssKind(c, rowType) {
        if (!c || !c.id || !(c.title || c.name) || (c.params && c.params.createInstance)) return '';
        if (rowType === 'person' || (c.known_for_department && !c.release_date && !c.first_air_date && !c.poster_path) || (c.gender !== undefined && c.profile_path !== undefined && !c.poster_path)) return '';
        // ряд против полей карточки: CUB отдаёт фильм (только title/release_date) в ряду 'tv' — тестер 2.4.23 C; верим полям
        if (rowType === 'tv' && c.title && c.release_date && !isTv(c)) return 'movie';
        if (rowType === 'movie' && !c.title && !c.original_title && !c.release_date && isTv(c)) return 'tv';
        if (rowType === 'movie' || rowType === 'tv') return rowType;
        return isTv(c) ? 'tv' : 'movie';
    }
    function ssBanned(c, k) {
        var b = window.lampa_settings && window.lampa_settings.dcma;
        if (!isArr(b)) return false;
        for (var i = 0; i < b.length; i++) if (b[i] && b[i].id == c.id && b[i].cat === k) return true;    // как ядро (Results.dmca)
        return false;
    }
    /** Ответы источников в одном списке: без повторов; релевантность проверяется до лимитов хранения и выдачи.
     *  Повтор: тот же тип и id (TMDB и CUB — общие id TMDB; у других источников id свои), или тот же тип + название
     *  (или оригинальное) + год у карточки другого источника. В одном ответе — по популярности.
     *  Группа — по источнику, который дал карточку: TMDB и CUB — 'tmdb'; другой источник (плагин, Кинопоиск, AI) — 'x:'+название,
     *  если у карточки нет своего source (не tmdb/cub). Пришла карточка TMDB, а её название с годом уже у другого
     *  источника — она встаёт на его место (та же позиция, фокус не прыгает): у TMDB полная карточка Lampa.
     *  Карточки источника не меняем (флаги — на своей записи). */
    /** Дата выхода целиком (ГГГГ-ММ-ДД) или ''. */
    function ssDate(c) { var v = String((c && (c.release_date || c.first_air_date)) || ''); return /^\d{4}-\d\d-\d\d/.test(v) ? v.slice(0, 10) : ''; }
    /** Общие для источников id карточки: Кинопоиск ('KP_123' у источника KP, kinopoisk_id у CUB) и IMDb. */
    function ssExt(c) {
        var out = [], kp = c.kinopoisk_id || c.kp_id || (/^KP_(\d+)$/.exec(String(c.id)) || [])[1], im = c.imdb_id;
        kp = parseInt(kp, 10);
        if (kp > 0) out.push('#kp:' + kp);
        if (typeof im === 'string' && /^tt\d+$/.test(im)) out.push('#imdb:' + im);
        return out;
    }
    function ssRu(c) { return /[а-яё]/i.test(String(c.title || c.name || '')); }
    function ssStore(q) { return { q: q || '', list: [], ids: {}, names: {}, answered: [], wait: 0, lazy: [], asked: [], stops: [] }; }
    function srcTmdb(src) { return !src || !!src.bsRaw || /^(tmdb|cub)$/i.test(String(src.title || '')); }
    /** Запись, которая теперь показывает эту карточку (после слияния повторов — победитель, by). */
    function ssLive(x) { for (var i = 0; x && x.by && i < 20; i++) x = x.by; return x || null; }
    /** Кто остаётся из повторов: карточка TMDB/CUB (0) раньше чужой (2), с русским названием (0) раньше без него (1). */
    function ssRank(x) { return (x.g === 'tmdb' ? 0 : 2) + (ssRu(x.c) ? 0 : 1); }
    /** Rank against both displayed and original titles before applying the result limits. */
    function ssRelevance(c, q) {
        var query = ssNorm(q), best = 0;
        if (!query) return best;
        [c.title, c.name, c.original_title, c.original_name].forEach(function (title) {
            var t = ssNorm(title), score = 0;
            if (t === query) score = 3;
            else if (t.indexOf(query + ' ') === 0) score = 2;
            else if ((' ' + t + ' ').indexOf(' ' + query + ' ') >= 0) score = 1;
            best = Math.max(best, score);
        });
        return best;
    }
    function ssOrder(list, q) {
        return list.sort(function (a, b) {
            // сначала совпадение с запросом, потом порядок прихода (тестер 2.4.22: новое — в конец, прежнее не двигается)
            return ssRelevance(b.c, q) - ssRelevance(a.c, q) || (a.seq || 0) - (b.seq || 0);
        });
    }
    /** Запись e встала на место o (сама или цепочкой замен до отрисовки) — плитку можно заменить на месте. */
    function ssWas(e, o) { for (var i = 0, p = e && e.prev; p && i < 20; i++, p = p.prev) if (p === o) return true; return false; }
    function ssKey(e) { return e ? e.g + ':' + e.k + ':' + e.c.id : ''; }
    var SS_SEQ = 0;
    function ssAdd(st, rows, title, src) {
        var batch = [], n = 0;
        (isArr(rows) ? rows : []).forEach(function (row) {
            if (!row || !isArr(row.results) || row.type === 'person') return;
            row.results.forEach(function (c, i) {
                var k = ssKind(c, row.type);
                if (k && !ssBanned(c, k)) batch.push({ c: c, k: k, row: row, i: batch.length, p: +c.popularity || 0 });
            });
        });
        batch.sort(function (a, b) { return b.p - a.p || a.i - b.i; });
        var sup = srcTmdb(src) ? 'tmdb' : 'x', own = function (c) { return c.source && c.source !== 'tmdb' && c.source !== 'cub'; };
        batch.forEach(function (e) {
            var c = e.c, g = sup === 'tmdb' ? 'tmdb' : own(c) ? String(c.source) : 'x:' + String(title || (src && src.title) || '');
            var id = g + ':' + e.k + ':' + c.id, y = ssYear(c), names = [], d = ssDate(c), dup = [], i, x, en, win, at, was;
            if (y) [c.title || c.name, c.original_title || c.original_name].forEach(function (t) { t = ssNorm(t); if (t) names.push(e.k + ':' + t + ':' + y); });
            names = names.concat(ssExt(c));
            x = ssLive(st.ids[id]);                                        // тот же источник, тип и id — та же карточка
            if (x) dup.push(x);
            for (i = 0; i < names.length; i++) {
                x = ssLive(st.names[names[i]]);
                if (!x || dup.indexOf(x) >= 0) continue;
                // Keep catalogue deduplication, but never merge conflicting external IDs.
                var leftIds = ssExt(c), rightIds = ssExt(x.c), conflict = false;
                leftIds.forEach(function (key) {
                    rightIds.forEach(function (other) {
                        if (key.split(':')[0] === other.split(':')[0] && key !== other) conflict = true;
                    });
                });
                if (conflict) continue;
                // тот же источник, другой id: повтор, если общий id Кинопоиска / IMDb или то же название и та же дата (до дня)
                if (x.g === g && names[i].charAt(0) !== '#' && !(d && d === ssDate(x.c))) continue;
                dup.push(x);
            }
            en = { c: c, k: e.k, g: g, sup: sup, s: src || null, row: e.row, t: String(title || (src && src.title) || ''), seq: ++SS_SEQ };
            if (!dup.length) {
                st.ids[id] = en;
                names.forEach(function (k) { if (!st.names[k]) st.names[k] = en; });
                st.list.push(en);
                n++;
                return;
            }
            // повтор (тестер 2.4.23 B): все совпавшие и новая — одна плитка, в любом порядке ответов. Остаётся карточка TMDB/CUB
            // (полная карточка Lampa), из них — с русским названием, иначе прежняя; встаёт на место первой из совпавших,
            // остальные убираются, их ключи ведут к ней (by). Та же карточка (st.ids) новой не уступает.
            at = -1;
            dup.forEach(function (o) { var j = st.list.indexOf(o); if (j >= 0 && (at < 0 || j < at)) at = j; });
            dup.sort(function (a, b) { var p = st.list.indexOf(a), q = st.list.indexOf(b); return (p < 0 ? 1e9 : p) - (q < 0 ? 1e9 : q); });
            win = dup[0];
            dup.forEach(function (o) { if (ssRank(o) < ssRank(win)) win = o; });
            if (!st.ids[id] && ssRank(en) < ssRank(win)) { win = en; dup.push(en); }
            st.ids[id] = win;
            names.forEach(function (k) { if (!st.names[k]) st.names[k] = win; });
            dup.forEach(function (o) { if (o !== win) o.by = win; });
            if (at < 0) return;                                            // совпало только с тем, что за пределом списка
            was = st.list[at];
            if (was === win && dup.length === 1) return;                   // просто повтор — список не меняется
            for (i = st.list.length - 1; i > at; i--) if (dup.indexOf(st.list[i]) >= 0) st.list.splice(i, 1);
            if (was !== win) { win.prev = was; win.seq = was.seq; st.list[at] = win; }
            n++;
        });
        ssOrder(st.list, st.q);
        if (st.list.length > SS_KEEP) st.list.length = SS_KEEP;
        if (n && title && st.answered.indexOf(title) < 0) st.answered.push(title);
        return n;
    }
    /** Выбор над результатами (список по ОК): разделы, потом источники ('src:'+название источника). */
    var TABS = [['all', 'Везде'], ['movie', 'Фильмы'], ['tv', 'Сериалы'], ['cartoon', 'Мультфильмы'], ['anime', 'Аниме'], ['dorama', 'Дорамы'], ['tr', 'Турецкие']], TAB_KEY = 'bs_ss_tab', TABS_KEY = 'bs_ss_tabs', TABS_MAX = 50;
    function tabCat(t) { for (var i = 0; i < TABS.length; i++) if (TABS[i][0] === t) return TABS[i][1]; return ''; }
    function tabSrc(t) { return typeof t === 'string' && t.indexOf('src:') === 0 && t.length > 4 && t.length < 80 ? t.slice(4) : ''; }
    function escHtml(t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
    function tabOk(t) { return !!tabCat(t) || !!tabSrc(t); }
    function tabName(t) { return tabCat(t) || tabSrc(t) || 'Везде'; }
    function ssHas(a, v) { return isArr(a) && a.indexOf(v) >= 0; }
    /** Мультфильм — жанр 16 (у карточек плагинов жанры бывают объектами). */
    function ssAnim(c) {
        if (ssHas(c.genre_ids, 16)) return true;
        if (isArr(c.genres)) for (var i = 0; i < c.genres.length; i++) if (c.genres[i] === 16 || (c.genres[i] && c.genres[i].id === 16)) return true;
        return false;
    }
    function ssJp(c) { return c.original_language === 'ja' || ssHas(c.origin_country, 'JP'); }
    function ssAnime(e) { return (ssAnim(e.c) && ssJp(e.c)) || !!(e.row && e.row.type === 'anime'); }
    var ASIA_L = ['ko', 'zh', 'cn', 'ja', 'th'], ASIA_C = ['KR', 'CN', 'TW', 'JP', 'TH'];
    function ssAsia(c) {
        if (ASIA_L.indexOf(c.original_language) >= 0) return true;
        for (var i = 0; isArr(c.origin_country) && i < c.origin_country.length; i++) if (ASIA_C.indexOf(c.origin_country[i]) >= 0) return true;
        return false;
    }
    /** Турецкие — сериалы на турецком или из Турции; с отбором «Турецких сериалов» (с обложкой, без ток-шоу), если он есть.
     *  Дорамы — азиатские сериалы (Корея, Китай, Тайвань, Япония, Таиланд), не мультфильмы. Источник — карточки, которые он дал. */
    function ssIn(e, tab) {
        var s = tabSrc(tab);
        if (s) return e.t === s;
        if (tab === 'movie' || tab === 'tv') return e.k === tab;
        if (tab === 'cartoon') return ssAnim(e.c) && !ssAnime(e);
        if (tab === 'anime') return ssAnime(e);
        if (tab === 'dorama') return e.k === 'tv' && !ssAnim(e.c) && !ssAnime(e) && ssAsia(e.c);
        if (tab !== 'tr') return true;
        if (e.k !== 'tv' || !ssTurkish(e.c)) return false;
        try { if (window.BSTurk && fn(BSTurk, '_keep')) return BSTurk._keep(e.c); } catch (x) {}
        return true;
    }
    function ssFilter(list, tab) { var out = [], i; for (i = 0; i < list.length; i++) if (ssIn(list[i], tab)) out.push(list[i]); return out; }
    function qKey(q) { return String(q || '').replace(/\s+/g, ' ').replace(/^\s|\s$/g, '').toLowerCase(); }
    function tabLast() { var t = lsGet(TAB_KEY); return tabOk(t) ? t : 'all'; }
    /** Вкладки запросов: массив пар [запрос, вкладка], новые в конце (у объекта числовые ключи идут первыми — порядок
     *  ломался). Старый вид (объект) — не читаем. */
    function tabList() {
        var o = null, out = [], i;
        try { o = JSON.parse(lsGet(TABS_KEY) || 'null'); } catch (e) {}
        if (!isArr(o)) return out;
        for (i = 0; i < o.length; i++) if (isArr(o[i]) && typeof o[i][0] === 'string' && tabOk(o[i][1])) out.push(o[i]);
        return out;
    }
    /** Вкладка недавнего запроса ('' — не запоминали). */
    function tabFor(q) {
        var k = qKey(q), l = tabList(), i;
        for (i = l.length - 1; i >= 0; i--) if (l[i][0] === k) return l[i][1];
        return '';
    }
    /** Запомнить вкладку запроса: последний — в конец, не больше TABS_MAX (старые уходят). Родительский контроль — не запоминаем. */
    function tabRemember(q, tab) {
        var k = qKey(q), l, out = [], i;
        if (k.replace(/\s/g, '').length < 2 || !tabOk(tab) || parental()) return;
        l = tabList();
        for (i = 0; i < l.length; i++) if (l[i][0] !== k) out.push(l[i]);
        out.push([k, tab]);
        lsSet(TABS_KEY, JSON.stringify(out.slice(-TABS_MAX)));
    }
    function tabClear() { lsSet(TABS_KEY, '[]'); }

    /** Год карточки для плитки поиска: из даты выхода фильма или сериала; даты нет — ''. */
    function ssYear(c) {
        var y = c ? String(c.release_date || c.first_air_date || '').slice(0, 4) : '';
        return /^\d{4}$/.test(y) ? y : '';
    }
    /** Элементы-«selector» прямо в box (без вложенных). */
    function ssSel(box) {
        var out = [], i, c;
        for (i = 0; box && i < box.children.length; i++) { c = box.children[i]; if (/(^|\s)selector(\s|$)/.test(c.className || '')) out.push(c); }
        return out;
    }
    /** Элемент списка, ближайший к el по горизонтали (ряды клавиш сдвинуты, как на клавиатуре): вверх/вниз — тот же столбец. */
    function ssNear(list, el) {
        var best = list[0] || null, d = 1e9, x = el.offsetLeft + el.offsetWidth / 2, i, c, dx;
        for (i = 0; i < list.length; i++) { c = list[i]; dx = Math.abs(c.offsetLeft + c.offsetWidth / 2 - x); if (dx < d) { d = dx; best = c; } }
        return best;
    }
    /** Экранная клавиатура поиска «Стрима»: подпись, поле запроса, ЙЦУКЕН / QWERTY / цифры (KEYS), ряд «Пробел · ⌫ Стереть ·
     *  Очистить · EN · 123» и голос (voiceOk). Одна на поиск «Стрима» и поиск «Караоке» (владелец 2026-12-14: «поиск в караоке
     *  … нужно сделать как стрим поиск одинаковым») — тот же вид, те же классы bs-ss__*, тот же пульт.
     *  Запрос и что с ним делать — у экрана: o.type(c), o.del(), o.clear(), o.heard(текст голосом); o.label — подпись;
     *  o.bind(b) — события клавиши (поиск «Стрима» — hover:* ядра; «Караоке» — свой фокус); ОК на клавише — b.bsAct(b);
     *  o.relaid() — раскладка сменилась (клавиши букв новые). Клавиши букв рисует keys() — экран зовёт, когда готов. */
    function ssKeyboard(kb, o) {
        var letters = lsGet(KB_KEY) === 'en' ? 'en' : 'ru', layout = letters, recog = null, vTimer = 0, dead = false, vLabel = null, v = null;
        div('bs-ss__label', kb, o.label);
        var qEl = div('bs-ss__q', kb);
        var qIn, composing = false;
        if (o.nativeInput) {
            qIn = document.createElement('input');
            qIn.className = 'bs-ss__qt';
            qIn.type = 'text';
            qIn.maxLength = Q_MAX;
            qIn.placeholder = 'Начните вводить';
            qIn.setAttribute('aria-label', o.label);
            qIn.setAttribute('autocomplete', 'off');
            qIn.style.cssText = 'width:100%;min-width:0;box-sizing:border-box;background:transparent;color:inherit;font:inherit;border:0;outline-offset:4px;';
            qEl.appendChild(qIn);
            qIn.addEventListener('compositionstart', function () { composing = true; });
            qIn.addEventListener('compositionend', function () { composing = false; o.heard(qIn.value); });
            qIn.addEventListener('input', function () { if (!composing) o.heard(qIn.value); });
        } else qIn = div('bs-ss__qt', qEl);
        var grid = div('bs-ss__keys', kb);
        var row = div('bs-ss__row', kb);
        key(row, 'Пробел', 'bs-ss__key--wide', function () { o.type(' '); }, 'space');
        key(row, '⌫ Стереть', 'bs-ss__key--wide', function () { o.del(); }, 'del');
        key(row, 'Очистить', 'bs-ss__key--wide', function () { o.clear(); }, 'clear');
        var abc = key(row, 'EN', 'bs-ss__key--wide', function () { letters = letters === 'ru' ? 'en' : 'ru'; layout = letters; lsSet(KB_KEY, letters); keys(); if (o.relaid) o.relaid(); }, 'lang');
        var num = key(row, '123', 'bs-ss__key--wide', function () { layout = layout === 'num' ? letters : 'num'; keys(); if (o.relaid) o.relaid(); }, 'num');
        if (voiceOk()) {
            v = key(kb, '', 'bs-ss__voice', voice);
            v.innerHTML = ICONS.mic;
            vLabel = span(v, VOICE);
        }
        function key(box, text, cls, act, name) {
            var b = div('bs-ss__key selector ' + (cls || ''), box, text);
            if (name) b.setAttribute('data-act', name);
            b.bsAct = act;
            if (o.bind) o.bind(b);
            return b;
        }
        function keys() {
            grid.innerHTML = '';
            KEYS[layout].forEach(function (r) {
                var rw = div('bs-ss__krow', grid);
                r.split('').forEach(function (c) { key(rw, c, '', function () { o.type(c); }); });
            });
            // на клавише — куда она переключит: «EN» / «RU»; в цифрах «123» — путь обратно к буквам
            abc.textContent = letters === 'en' ? 'RU' : 'EN';
            num.textContent = layout === 'num' ? (letters === 'en' ? 'ABC' : 'АБВ') : '123';
        }
        /** Запрос в поле; длинный — виден конец. */
        function show(q) {
            if (o.nativeInput) { if (qIn.value !== (q || '')) qIn.value = q || ''; }
            else qIn.textContent = q || '';
            $(qEl).toggleClass('bs-ss__q--empty', !q);
            if (!o.nativeInput) { try { qIn.scrollLeft = qIn.scrollWidth; } catch (e) {} }
        }
        function rows() { var out = [], i; for (i = 0; i < grid.children.length; i++) out.push(ssSel(grid.children[i])); return out; }
        /** Пульт по клавиатуре: клавиши — по рядам (вверх/вниз — ближайший столбец), ряд слов, голос. Ответ: клавиша, 'res' (с
         *  правого края — к результатам), 'menu' (с левого края), null (дальше некуда), undefined — el не клавиша. */
        function nav(el, dir) {
            var rs = rows(), wide = ssSel(row), j = wide.indexOf(el), ri = -1, ci = -1, r, rw;
            for (r = 0; el && r < rs.length && ri < 0; r++) { ci = rs[r].indexOf(el); if (ci >= 0) ri = r; }
            if (ri >= 0) {
                rw = rs[ri];
                if (dir === 'left') return ci ? rw[ci - 1] : 'menu';
                if (dir === 'right') return ci + 1 < rw.length ? rw[ci + 1] : 'res';
                if (dir === 'up') return ri ? ssNear(rs[ri - 1], el) : null;
                return ri + 1 < rs.length ? ssNear(rs[ri + 1], el) : ssNear(wide, el);
            }
            if (j >= 0) {
                if (dir === 'left') return j ? wide[j - 1] : 'menu';
                if (dir === 'right') return j + 1 < wide.length ? wide[j + 1] : 'res';
                if (dir === 'up') return rs.length ? ssNear(rs[rs.length - 1], el) : null;
                return v;
            }
            if (el && el === v) {
                if (dir === 'left') return 'menu';
                if (dir === 'right') return 'res';
                return dir === 'up' ? wide[0] || null : null;
            }
            return undefined;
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
                r.onresult = function (e) { try { var s = String(e.results[0][0].transcript || ''); if (s) { got = true; o.heard(s); } } catch (x) {} };
                r.onerror = function (e) { err = String((e && e.error) || 'error'); };
                r.onend = function () { if (recog === r) recog = null; fin(); };
                r.start();
                if (vLabel) vLabel.textContent = 'Говорите…';
                // запасной таймер: некоторые движки так и не присылают onend — кнопка не должна застрять на «Говорите…»
                clearTimeout(vTimer);
                vTimer = setTimeout(function () { if (done || dead) return; try { r.stop(); } catch (x) {} vTimer = setTimeout(fin, 1500); }, 12000);
            } catch (e) { log('голос', e && e.message); err = 'error'; fin(); }
        }
        /** Экран закрыт: микрофон больше не слушает. */
        function stop() {
            dead = true;
            clearTimeout(vTimer);
            if (recog) { try { recog.abort(); } catch (e) {} recog = null; }
        }
        return { input: o.nativeInput ? qIn : null, composing: function () { return composing; }, grid: grid, row: row, abc: abc, num: num, voice: v, keys: keys, show: show, rows: rows, nav: nav, stop: stop,
            first: function () { return $(grid).find('.bs-ss__key')[0] || null; } };
    }
    function SearchScreen(object) {
        object = object || {};
        var self = this, html = div('bs-ss'), kb = div('bs-ss__kb', html), res = div('bs-ss__res', html);
        var q = '', fullAt = 0, timer = 0, dead = false, seq = 0, last = null, lastKey = null, lastRes = null, rec, keepT = 0, grid, row, rTitle, rGrid, KB = null;
        var sel = ssSel, nearest = ssNear;
        var tab = tabOk(object.bs_tab) ? object.bs_tab : tabLast(), tabsEl, view, body, srcEl, store = null, shown = [], mode = '', committed = '', tabT = 0, scrollY = 0, met = null, painted = 0;
        // backKey/backIdx — плитка, к которой вернуться (экран создан заново после карточки); toFirst — после недавнего запроса
        // фокус на первую плитку; stale — набран новый запрос, его ответа ещё нет (прежние плитки не нажимаются); fNow — что в фокусе
        var backKey = '', backIdx = -1, toFirst = false, stale = false, fNow = null, srcList = null, aiEl = null, Q_MS = 900;
        this.create = function () {
            try { build(); } catch (e) { log('поиск:', e && e.message); }
            // ядро 3.5.4 подтягивает историю профиля из CUB позже (и с других устройств) — перерисуем «Недавние», как поиск ядра
            try { var H = recentCore(); if (H && H.listener && fn(H.listener, 'follow')) { recHist = H; H.listener.follow('change', onRecChange); } } catch (e) {}
            recentRefresh();
            return this.render();
        };
        var recHist = null;
        /** История поиска сменилась (CUB, другое устройство): пустой запрос и фокус не на самих «Недавних» — перерисовать. */
        function onRecChange() {
            if (dead || q || !rec || recs().indexOf(fNow) >= 0) return;
            try { recent(); refresh(); } catch (e) {}
        }
        function build() {
            // Поле ввода системы — только на узком экране (телефон: своя клавиатура). ПК и ТВ — экранная клавиатура как у
            // YouTube (владелец 2026-12-19: «поиск нужно вернуть как в YouTube»); буквы с обычной клавиатуры ПК идут в запрос (onKey).
            // Условие «мышь» (hover/pointer:fine) убрано: его давали ПК и ТВ с указкой — у них пропадала экранная клавиатура.
            var nativeInput = !!(window.matchMedia && window.matchMedia('(max-width: 900px)').matches);
            if (nativeInput) html.className += ' bs-ss--native';
            if (window.BSDevice && fn(BSDevice, 'tv') && BSDevice.tv()) html.className += ' bs-ss--tv';
            KB = ssKeyboard(kb, {
                nativeInput: nativeInput,
                label: 'Поиск фильмов, сериалов, актёров',
                type: type,
                del: function () { q = q.slice(0, -1); changed(); },
                clear: function () { if (q) { q = ''; changed(); } },
                heard: function (s) { q = s.slice(0, Q_MAX); changed(); },
                relaid: function () { refresh(); },
                bind: function (b) { $(b).on('hover:enter', function () { b.bsAct(b); }).on('hover:focus', function () { last = lastKey = fNow = b; }); }
            });
            grid = KB.grid; row = KB.row; self.abc = KB.abc; self.num = KB.num;
            tabsEl = div('bs-ss__tabs', res);
            // одна кнопка «Везде · 60 ▾»: ОК — список разделов и источников (владелец 2026-12-03: выпадающий список, не ряд кнопок)
            var pb = div('bs-ss__tab bs-ss__tab--on selector', tabsEl);
            pb.setAttribute('data-tab', tab);
            span(pb, tabName(tab), 'bs-ss__tn');
            span(pb, '', 'bs-ss__n');
            span(pb, '▾', 'bs-ss__arr');
            $(pb).on('hover:focus', function () { last = fNow = pb; reveal(pb); }).on('hover:enter', function () { noBack(); openList(); });
            view = div('bs-ss__view', res);
            body = div('bs-ss__body', view);
            rec = div('bs-ss__recent', body);
            rTitle = div('bs-ss__title', body, 'Популярное сегодня');
            srcEl = div('bs-ss__src', body);
            rGrid = div('bs-ss__grid', body);
            // «Спросить AI-ассистента»: в конце результатов (и при «Ничего не нашли»), пока «ленивый» источник не спрошен
            aiEl = div('bs-ss__ai selector');
            span(aiEl, 'Спросить AI-ассистента');
            $(aiEl).on('hover:enter', function () {
                noBack();
                if (stale) return;
                var tl = sel(rGrid), i = tl.indexOf(aiEl);
                last = lastRes = tl[i - 1] || curTab();
                askLazy();
            }).on('hover:focus', function () { last = lastRes = fNow = aiEl; reveal(aiEl); });
            KB.keys();
            refresh();
            // вернулись к экрану, который ядро создало заново (после карточки): тот же запрос, вкладка и плитка (по ключу, запасной — номер)
            if (object.bs_key || (typeof object.bs_idx === 'number' && object.bs_idx >= 0)) { backKey = String(object.bs_key || ''); backIdx = typeof object.bs_idx === 'number' && object.bs_idx >= 0 ? object.bs_idx : -1; }
            if (object.bs_q) q = String(object.bs_q).slice(0, Q_MAX);
            changed(true);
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
            KB.show(q);
            clearTimeout(timer);
            if (!first) { noBack(); object.bs_q = q; object.bs_key = ''; object.bs_idx = -1; }
            if (q && rec.firstChild) { if (recs().indexOf(last) >= 0) last = alive(lastKey); rec.innerHTML = ''; met = null; }   // набираем — недавние убрать
            if (q.replace(/\s/g, '').length < 2) return popular();
            if (first) return find();
            // до ответа на новый запрос прежние плитки — не те: тусклые и не нажимаются; поздние ответы прежнего — мимо
            seq++;
            if (!stale) { stale = true; $(html).addClass('bs-ss--stale'); }
            timer = setTimeout(find, Q_MS);
        }
        function noBack() { backKey = ''; backIdx = -1; toFirst = false; }
        function sources() { return srcList || (srcList = searchSources()); }     // availableDiscovery пишет в консоль — раз на экран
        function setSrc(t) {
            if (!t !== !srcEl.textContent) met = null;      // пустая строка источников скрыта — сетка сдвигается
            srcEl.textContent = t;
        }
        /** Источникам прежнего запроса: onCancel (как ядро) тем, кто ещё не ответил; таймеры ожидания — снять. */
        function cancel(st) {
            if (!st || st.off) return;
            st.off = true;
            st.asked.forEach(function (w) { if (w.on && fn(w.src, 'onCancel')) { w.on = false; try { w.src.onCancel(); } catch (e) {} } });
            st.stops.forEach(function (f) { try { f(); } catch (e) {} });
        }
        /** Вкладка: подсветка сразу, список — через TAB_MS после остановки (листают вкладки — не строим плитки на каждое нажатие). */
        var TAB_MS = 200;
        function setTab(t) {
            if (!tabOk(t) || t === tab) return;
            tab = t;
            object.bs_tab = t;
            lsSet(TAB_KEY, t);
            if (q && committed === q) tabRemember(q, t);
            tabMark();
            clearTimeout(tabT);
            tabT = setTimeout(function () { if (!dead) showTab(); }, TAB_MS);
        }
        /** Кнопка выбора: название выбранного и сколько в нём найдено. */
        function tabMark() {
            var b = curTab();
            if (!b) return;
            b.setAttribute('data-tab', tab);
            b.firstChild.textContent = tabName(tab);
            counts();
        }
        function tabCount(t) { return mode === 'q' && store ? Math.min(SS_MAX, ssFilter(store.list, t).length) : -1; }
        /** Список выбора (Lampa.Select): разделы с числом найденного, потом «Источники» — кто ответил; «ленивый» AI —
         *  «— спросить». Пустые («· 0») не предлагаем — выбирать там нечего (тестер 2.4.22); «Везде» и выбранный — всегда.
         *  Назад — к кнопке. */
        function openList() {
            var items = [], n, st = mode === 'q' && store ? store : null, srcs = [], lz = [];
            var it = function (v, title, extra) { var o = { title: escHtml(title), v: v, selected: v === tab }; if (extra) o.ask = true; items.push(o); };
            TABS.forEach(function (x) { n = tabCount(x[0]); if (n === 0 && x[0] !== 'all' && x[0] !== tab) return; it(x[0], x[1] + (n >= 0 ? ' · ' + n : '')); });
            if (st) {
                st.answered.forEach(function (t) { if (t && srcs.indexOf(t) < 0) srcs.push(t); });
                st.lazy.forEach(function (s) { var t = String(s.title || ''); if (t && srcs.indexOf(t) < 0) lz.push(t); });
                if (tabSrc(tab) && srcs.indexOf(tabSrc(tab)) < 0 && lz.indexOf(tabSrc(tab)) < 0) srcs.push(tabSrc(tab));
                srcs = srcs.filter(function (t) { return tabCount('src:' + t) > 0 || 'src:' + t === tab; });
                if (srcs.length || lz.length) items.push({ title: 'Источники', separator: true });
                srcs.forEach(function (t) { it('src:' + t, t + ' · ' + tabCount('src:' + t)); });
                lz.forEach(function (t) { it('src:' + t, t + ' — спросить', true); });
            }
            var back = function () { try { Lampa.Controller.toggle('content'); } catch (e) {} };
            try {
                Lampa.Select.show({
                    title: 'Показать',
                    items: items,
                    onBack: back,
                    onSelect: function (a) {
                        back();
                        if (dead || !a || !tabOk(a.v)) return;
                        setTab(a.v);
                        if (a.ask) askLazy();
                    }
                });
            } catch (e) { log('поиск: список', e && e.message); }
        }
        function showTab() {
            if (mode === 'q' && store) {
                if (store.q !== q) return;                 // новый запрос ещё не отправлен — его вкладку нарисует find()
                if (tab === 'tr' && !childProfile()) turkMore(seq, store, store.q);
                draw(true);
            } else popular();
        }
        function popular() {
            var my = ++seq, n = recent(), t = tabSrc(tab) ? 'all' : tab;
            cancel(store);
            mode = 'pop'; store = null;
            counts();
            setSrc('');
            rTitle.textContent = t === 'tr' ? 'Популярные турецкие сериалы' : 'Популярное сегодня';
            var put = function (list) {
                if (my !== seq || dead) return;
                var out = [];
                list.forEach(function (c) { var k = ssKind(c); if (k) { var e = { c: c, k: k, g: 'tmdb' }; if (ssIn(e, t)) out.push(e); } });
                tiles(out.slice(0, n ? 6 : 12), false);    // с недавними — 2 ряда
            };
            if (t === 'tr' && window.BSTurk && fn(BSTurk, '_get') && fn(BSTurk, '_query') && fn(BSTurk, '_merge')) {
                try { return BSTurk._get(BSTurk._query({}, today()), function (j) { put(j ? BSTurk._merge([j], {}) : []); }, self, true); } catch (e) {}
            }
            hot(put);
        }
        /** «Недавние запросы» (пустой запрос): значок часов, ОК — запрос в поле, его вкладка и поиск; в конце — «Очистить историю». */
        function recent() {
            var was = recs().indexOf(last) >= 0, list = !q && !parental() ? recentList() : [];
            rec.innerHTML = '';
            met = null;
            if (!list.length) { if (was) last = alive(lastKey); return 0; }
            div('bs-ss__title', rec, 'Недавние запросы');
            var box = div('bs-ss__rqs', rec);
            list.forEach(function (v) {
                var b = div('bs-ss__rq selector', box);
                b.innerHTML = ICONS.clock;
                span(b, v);
                $(b).on('hover:enter', function () {
                    var t = tabFor(v);
                    q = v.slice(0, Q_MAX);
                    if (t && t !== tab) { tab = t; object.bs_tab = t; lsSet(TAB_KEY, t); tabMark(); }
                    noBack();
                    toFirst = true;                         // пришли результаты — фокус на первую плитку
                    object.bs_q = q; object.bs_key = ''; object.bs_idx = -1;
                    changed(true); commit(q); askLazy();
                    if (!alive(fNow)) refresh();
                }).on('hover:focus', function () { last = lastRes = fNow = b; reveal(b); });
            });
            var c = div('bs-ss__rq bs-ss__rq--clear selector', box, 'Очистить историю');
            $(c).on('hover:enter', function () { recentClear(); tabClear(); last = lastRes = null; recent(); popular(); last = alive(lastKey); refresh(); }).on('hover:focus', function () { last = lastRes = fNow = c; reveal(c); });
            if (was) last = lastRes = sel(box)[0];
            return list.length;
        }
        /** Запрос: все источники сразу; каждый ответ — сразу на экран с ранжированием до лимита. */
        function find() {
            var my = ++seq, text = q, st = ssStore(text);
            cancel(store);
            mode = 'q'; store = st; committed = '';
            rTitle.textContent = 'Ищем «' + text + '»…';
            setSrc('');
            counts();
            st.wait++;                                 // пока раздаём запрос — «все ответили» не наступает (источник может ответить сразу)
            sources().forEach(function (src) {
                if (src.params && src.params.lazy) st.lazy.push(src);       // AI — только по явному действию (askLazy)
                else ask(my, st, src, text);
            });
            if (tab === 'tr' && !childProfile()) turkMore(my, st, text);
            st.wait--;
            draw();
            clearTimeout(keepT);                       // пробыли на результатах 2 с — запрос в «Недавние» (не каждую букву)
            keepT = setTimeout(function () { if (!dead && q === text && my === seq && st.list.length) commit(text); }, 2000);
        }
        function ask(my, st, src, text) {
            var waiting = true, w = { src: src, on: true };
            st.wait++;
            st.asked.push(w);
            st.stops.push(srcCall(src, text, function (rows) {
                if (rows) w.on = false;
                if (my !== seq || dead || st !== store) return;
                if (waiting) { waiting = false; st.wait--; }      // не ответил вовремя — не ждём; придёт позже — допишем в конец
                if (rows) ssAdd(st, rows, String(src.title || ''), src);
                draw();
            }));
        }
        /** «Турецкие»: ещё 2 страницы поиска сериалов TMDB с отбором «Турецких сериалов» (как их сетка), один раз на запрос. */
        function turkMore(my, st, text) {
            var Tk = window.BSTurk;
            if (st.tr || !Tk || !fn(Tk, '_get') || !fn(Tk, '_merge')) return;
            st.tr = true;
            var got = [], left = 2;
            st.wait++;
            [1, 2].forEach(function (pg) {
                try {
                    Tk._get('search/tv?query=' + encodeURIComponent(text) + '&page=' + pg, function (j) {
                        got[pg - 1] = j;
                        if (--left || my !== seq || dead) return;
                        st.wait--;
                        ssAdd(st, [{ type: 'tv', results: Tk._merge(got, {}) }], 'TMDB', null);
                        draw();
                    }, self, true);
                } catch (e) { if (!--left && my === seq) { st.wait--; draw(); } }
            });
        }
        /** Запрос «принят»: в «Недавние» с вкладкой. */
        function commit(text) {
            if (!text) return;
            recentAdd(text);
            tabRemember(text, tab);
            committed = text;
        }
        /** «Ленивые» источники (AI: дневной лимит) — только по действию человека: ОК на плитке, недавний запрос, «Спросить AI». */
        function askLazy() {
            var st = store, my = seq;
            if (!st || mode !== 'q' || stale || !st.lazy.length || st.q !== q) return;
            var l = st.lazy;
            st.lazy = [];
            l.forEach(function (src) { ask(my, st, src, st.q); });
            draw();
        }
        function counts() {
            var b = curTab(), n = tabCount(tab);
            if (b && b.children[1]) b.children[1].textContent = n >= 0 ? '· ' + n : '';
        }
        /** Вкладка поверх общего списка: ранжируем до лимита; при перестроении сохраняем ключ фокусной карточки. */
        function draw(fresh) {
            if (mode !== 'q' || !store) return;
            var st = store, i, ts = tabSrc(tab);
            // источник, выбранный для прежнего запроса, этому не ответил — «Везде» («ленивый» не спрошен — ждёт ОК)
            if (ts && st.wait <= 0 && st.answered.indexOf(ts) < 0 && !st.lazy.some(function (s) { return String(s.title || '') === ts; })) { tab = 'all'; object.bs_tab = tab; tabMark(); fresh = true; }
            var list = ssOrder(ssFilter(st.list, tab), st.q).slice(0, SS_MAX), same = !fresh && list.length >= shown.length, swap = [];
            for (i = 0; same && i < shown.length; i++) if (list[i] !== shown[i]) { if (ssWas(list[i], shown[i])) swap.push(i); else same = false; }
            if (same) tiles(list.slice(shown.length), true, list, swap.length ? swapTiles(swap, list) : null);
            else if (fresh || list.length || st.wait <= 0) tiles(list, false);     // пока ищем и пусто — прежние плитки не убираем
            counts();
            setSrc(st.answered.join(' · ') + (st.wait > 0 && st.answered.length ? ' · ищем ещё…' : ''));
            var name = tab === 'all' ? '' : (tabSrc(tab) ? ' в источнике «' : ' в разделе «') + tabName(tab) + '»';
            rTitle.textContent = list.length ? 'Лучшие результаты' : st.wait > 0 ? 'Ищем «' + st.q + '»…' : 'Ничего не нашли по «' + st.q + '»' + name;
        }
        /** Карточка TMDB встала на место такой же от другого источника — плитка меняется на месте (фокус — на новой). */
        function swapTiles(idx, list) {
            var tl = sel(rGrid), out = [];
            idx.forEach(function (i) {
                var old = tl[i], nt;
                if (!old) return;
                nt = tile(list[i]);
                rGrid.insertBefore(nt, old);
                rGrid.removeChild(old);
                if (i < painted && nt.bsPic) nt.style.backgroundImage = 'url("' + nt.bsPic + '")';
                if (last === old) last = nt;
                if (lastRes === old) lastRes = nt;
                shown[i] = list[i];
                out.push(nt);
            });
            return out;
        }
        /** «Спросить AI-ассистента» — последним в сетке, пока «ленивый» источник этого запроса не спрошен. */
        function syncAi() {
            var need = mode === 'q' && !!store && store.lazy.length > 0;
            if (need) { if (rGrid.lastChild !== aiEl) rGrid.appendChild(aiEl); }
            else if (aiEl.parentNode) {
                aiEl.parentNode.removeChild(aiEl);
                if (last === aiEl) last = lastRes = sel(rGrid).slice(-1)[0] || curTab();
            }
            return need;
        }
        /** Плитки: add — дописать в конец (all — весь новый список), иначе заменить. Фокус был в результатах — там же.
         *  Вернулись с карточки — фокус на ту же плитку (по ключу; номер — если её нет, когда все ответили). */
        function tiles(list, add, all, extra) {
            var was = sel(rGrid).indexOf(last), focusedKey = was >= 0 && shown[was] ? ssKey(shown[was]) : '', added = extra ? extra.slice() : [], hadAi = rGrid.lastChild === aiEl, i, bi = -1;
            if (!add) {
                if (aiEl.parentNode) aiEl.parentNode.removeChild(aiEl);
                if (lastRes === aiEl) lastRes = null;          // «Спросить AI» прежнего списка — не место возврата вправо с клавиатуры
                rGrid.innerHTML = ''; shown = []; painted = 0; met = null; scrollTo(0);
            }
            else if (all) shown = all.slice(0, shown.length);
            if (stale) { stale = false; $(html).removeClass('bs-ss--stale'); }
            list.forEach(function (e) { shown.push(e); added.push(tile(e)); });
            if (syncAi() && add && !hadAi) added.push(aiEl);
            paint(Math.max(painted, 12));
            var tl = sel(rGrid), done = mode !== 'q' || !store || store.wait <= 0;
            if (backKey || backIdx >= 0) {
                if (backKey) for (i = 0; i < shown.length && bi < 0; i++) if (ssKey(shown[i]) === backKey) bi = i;
                if (bi < 0 && done && backIdx >= 0 && backIdx < shown.length) bi = backIdx;
                if (bi >= 0 && tl[bi]) { last = lastRes = tl[bi]; noBack(); }
                else if (done) noBack();
            } else if (toFirst) {
                if (shown.length && tl[0]) { last = lastRes = tl[0]; toFirst = false; }
                else if (done) toFirst = false;            // ничего не нашли — фокус остаётся на клавиатуре
            } else if (was >= 0 && !add) {
                for (i = 0; focusedKey && i < shown.length; i++) if (ssKey(shown[i]) === focusedKey) { was = i; break; }
                last = tl[Math.min(was, tl.length - 1)] || alive(lastKey) || null;
                if (last && last !== lastKey) lastRes = last;
            }
            refresh(add ? added : null);
        }
        function tile(e) {
            var c = e.c, t = div('bs-ss__tile selector', rGrid), p = c.backdrop_path || c.poster_path || '';
            t.setAttribute('data-kind', e.k);
            t.bsPic = /^https?:\/\//.test(p) ? p : p ? img(p, 'w300') : String(c.img || c.poster || '');
            var nm = div('bs-ss__name', t, c.title || c.name || ''), y = ssYear(c);
            // год — после пробела: иначе «Ходоровского2013» одно слово, не переносится и режется без многоточия (тестер 2.4.23 D)
            if (y) { var ys = document.createElement('span'); ys.className = 'bs-ss__yr'; ys.textContent = y; nm.appendChild(document.createTextNode(' ')); nm.appendChild(ys); }
            $(t).on('hover:enter', function () { pick(e, t); }).on('hover:focus', function () { last = lastRes = fNow = t; reveal(t); });
            return t;
        }
        /** Картинки — только рядам на экране и следующему (не 60 кадров сразу на слабом ТВ). */
        function paint(upto) {
            var tl = sel(rGrid), i;
            for (i = painted; i < tl.length && i < upto; i++) if (tl[i].bsPic) tl[i].style.backgroundImage = 'url("' + tl[i].bsPic + '")';
            painted = Math.max(painted, Math.min(upto, tl.length));
        }
        function pick(e, t) {
            noBack();
            if (stale) return;                             // плитка прежнего запроса — новый ещё ищется
            var c = selectedCardCopy(e.c), o, k;
            if (q) commit(q);
            askLazy();
            object.bs_q = q; object.bs_tab = tab; object.bs_key = ssKey(e); object.bs_idx = sel(rGrid).indexOf(t);
            // карточка не от TMDB/CUB (плагин, Кинопоиск, AI) — как ядро: onSelect её источника; line — заглушка (у нас нет ряда)
            if (e.s && e.sup === 'x' && fn(e.s, 'onSelect')) {
                try { e.s.onSelect({ data: { type: e.k, results: [c] }, line: stubLine(), query: q, element: c, item_data: c }, function () {}); }
                catch (x) {
                    log('источник поиска onSelect', x && x.message);
                    try { Lampa.Noty.show('Не получилось открыть — попробуйте другой результат'); } catch (y) {}
                }
                return;
            }
            if (e.g === 'tmdb' && !c.source) { o = {}; for (k in c) if (c.hasOwnProperty(k)) o[k] = c[k]; o.source = 'tmdb'; c = o; }   // копия: карточку источника не меняем
            openFull(c);
        }
        function stubLine() {
            return { toggle: function () {}, render: function (js) { var d = document.createElement('div'); return js ? d : $(d); } };
        }
        /** Прокрутка результатов — сдвигом (transform), фокус целиком в области результатов с запасом на рамку и увеличение.
         *  Размеры читаем один раз после смены плиток (не на каждое нажатие). */
        function metrics() {
            if (met) return met;
            var tl = sel(rGrid), a = tl[0], b = tl[RC];
            if (!a) return null;
            var h = a.offsetHeight, top = a.offsetTop + (a.offsetParent === body ? 0 : rGrid.offsetTop), step = b ? b.offsetTop - a.offsetTop : h * 1.1, vh = view.clientHeight, pt = parseFloat(window.getComputedStyle ? getComputedStyle(view).paddingTop : 0) || 0;
            if (!(h > 0) || !(vh > 0)) return null;
            // низ: рамка последнего ряда — не ближе 5% высоты экрана к его краю (безопасная зона ТВ); pad — рост 1.06 и кольцо
            // фокуса (design2: зазор + солнце, до 13 px при 1920)
            var sb = 0;
            try { var H = window.innerHeight || 0, vr = view.getBoundingClientRect(); if (H > 0 && vr) sb = Math.max(0, Math.ceil(H * 0.05 - (H - vr.bottom))); } catch (e) {}
            return (met = { h: h, top: top, step: step > 0 ? step : h, vh: vh, pt: pt, pad: Math.round(h * 0.04) + 16, sb: sb });
        }
        function scrollTo(y) {
            if (y === scrollY) return;
            scrollY = y;
            var v = 'translate3d(0,' + (-y) + 'px,0)';
            body.style.webkitTransform = v;
            body.style.transform = v;
        }
        function reveal(el) {
            if (!el || !view) return;
            var t = sel(rGrid).indexOf(el);
            if (t < 0) return scrollTo(0);                         // вкладки и недавние — наверху
            var r = Math.floor(t / RC);
            paint((r + 3) * RC);
            if (r === 0) return scrollTo(0);
            var m = metrics();
            if (!m) return;
            var top = m.pt + m.top + r * m.step, bot = top + m.h, y = scrollY;
            if (top - y < m.pt + m.pad) y = top - m.pt - m.pad;
            if (bot - y > m.vh - m.pad - m.sb) y = bot - m.vh + m.pad + m.sb;
            scrollTo(Math.max(0, Math.round(y)));
        }
        /** Фокус и набор элементов пульта. added — плитки только дописаны: фокус тот же — их просто добавить (hover:focus
         *  не стреляет заново на каждый ответ источника). */
        function refresh(added) {
            try {
                var C = Lampa.Controller;
                if (C.enabled().name !== 'content' || Lampa.Activity.active().activity.component !== self || !alive(html)) return;   // ещё не на экране — фокус не трогаем
                var to = alive(last) || alive(lastKey) || (KB && KB.input ? curTab() : $(grid).find('.bs-ss__key')[0]) || false;
                if (added && to && to === fNow) { if (added.length && fn(C, 'collectionAppend')) C.collectionAppend(added); return; }
                C.collectionSet(html);
                if (KB && KB.input && document.activeElement === KB.input) return;
                C.collectionFocus(to, html);
            } catch (e) {}
        }
        function alive(el) { return el && document.body.contains(el) ? el : null; }
        function recs() { var b = rec && rec.lastChild; return b && /bs-ss__rqs/.test(b.className || '') ? sel(b) : []; }
        function curTab() { return sel(tabsEl)[0] || null; }
        function toRes() { return alive(lastRes) || recs()[0] || sel(rGrid)[0] || curTab(); }
        /** Строки недавних (перенос по ширине): соседняя строка по вертикали, ближайшая по горизонтали. */
        function recLine(list, el, d) {
            var y = el.offsetTop, ys = [], i, line = [];
            for (i = 0; i < list.length; i++) if (ys.indexOf(list[i].offsetTop) < 0) ys.push(list[i].offsetTop);
            ys.sort(function (a, b) { return a - b; });
            var k = ys.indexOf(y) + d;
            if (k < 0 || k >= ys.length) return null;
            for (i = 0; i < list.length; i++) if (list[i].offsetTop === ys[k]) line.push(list[i]);
            return nearest(line, el);
        }
        function toKb() { return alive(lastKey) || $(grid).find('.bs-ss__key')[0] || null; }
        var RC = 3;                                     // плиток результатов в ряд
        /** Пульт: клавиши — по рядам (вверх/вниз — ближайший столбец), с края — в результаты (3 в ряд) и обратно; над
         *  результатами — вкладки (влево/вправо — по вкладкам, вниз — в результаты, вверх с первого ряда — на вкладку).
         *  Navigator по координатам оставлял мёртвые места. */
        /** Влево с клавиатуры — на пункт полосы этого экрана («Поиск»), а не на первый пункт меню. */
        function toRail() {
            var it = null;
            try { it = $('.menu .menu__item[data-action="bs_stream_search"]')[0] || null; } catch (e) {}
            if (it && S.on && alive(it)) railFocus(it); else Lampa.Controller.toggle('menu');
        }
        function move(dir) {
            noBack();
            var el = alive(last), tl = sel(rGrid), tb = sel(tabsEl), k = KB.nav(el, dir);
            var t = tl.indexOf(el), m = tl.length, to = null, menu = false, rq = recs(), h = rq.indexOf(el), b = tb.indexOf(el);
            if (k !== undefined) {                          // клавиатура: общий пульт ssKeyboard
                if (k === 'menu') menu = true; else to = k === 'res' ? toRes() : k;
            } else if (b >= 0) {
                if (dir === 'left') to = toKb();
                else if (dir === 'down') to = rq[0] || tl[0] || null;
            } else if (h >= 0) {
                if (dir === 'left') to = h ? rq[h - 1] : toKb();
                else if (dir === 'right') to = rq[h + 1] || null;
                else if (dir === 'up') to = recLine(rq, el, -1) || curTab();
                else to = recLine(rq, el, 1) || tl[0] || null;
            } else if (t >= 0) {
                if (dir === 'left') to = t % RC ? tl[t - 1] : toKb();
                else if (dir === 'right') to = t % RC < RC - 1 && t + 1 < m ? tl[t + 1] : null;
                else if (dir === 'up') to = t >= RC ? tl[t - RC] : rq.length ? nearest(rq, el) : curTab();
                else to = t + RC < m ? tl[t + RC] : Math.floor(t / RC) < Math.floor((m - 1) / RC) ? tl[m - 1] : null;
            } else {
                if (Navigator.canmove(dir)) Navigator.move(dir); else if (dir === 'left') Lampa.Controller.toggle('menu');
                return;
            }
            if (to) Lampa.Controller.collectionFocus(to, html);
            else if (menu) toRail();
        }
        this.start = function () {
            if (dead) return;
            var C = Lampa.Controller;
            C.add('content', {
                link: self,
                toggle: function () {
                    C.collectionSet(html);
                    C.collectionFocus(alive(last) || (KB && KB.input ? curTab() : $(grid).find('.bs-ss__key')[0]) || false, html);
                },
                up: function () { move('up'); },
                down: function () { move('down'); },
                left: function () { move('left'); },
                right: function () { move('right'); },
                back: function () { Lampa.Activity.backward(); }
            });
            C.toggle('content');
            if (!kbOn && window.addEventListener) { kbOn = true; window.addEventListener('keydown', onKey, true); window.addEventListener('keyup', onNativeKeyUp, true); window.addEventListener('paste', onPaste, true); }
        };
        /** Обычная клавиатура (браузер, MSX на ПК): буквы, цифры и пробел — сразу в запрос. Стрелки, OK и «Назад» — пульт
         *  ядра Lampa (коды «Назад» на разных ТВ разные — их не трогаем). */
        var kbOn = false;
        function onKey(e) {
            var k = e && e.key;
            if (KB && KB.input && e.target === KB.input) {
                // Keep browser editing defaults, but do not let Lampa consume text keys or shortcuts.
                if (k !== 'Escape') {
                    if (e.stopImmediatePropagation) e.stopImmediatePropagation();
                    if (k === 'Enter' && !e.isComposing && e.keyCode !== 229 && !KB.composing()) {
                        if (e.preventDefault) e.preventDefault();
                        clearTimeout(timer); find();
                    }
                }
                return;
            }
            if (e && e.target && (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable)) return;
            if (e && (e.isComposing || e.keyCode === 229)) return;
            // Ctrl+V / Cmd+V: ядро гасит клавишу (preventDefault), и браузер не присылает «paste» — до ядра её не пускаем
            if (!dead && e && (e.ctrlKey || e.metaKey) && !e.altKey && e.keyCode === 86) {
                try { if (Lampa.Controller.enabled().name === 'content' && Lampa.Activity.active().activity.component === self && e.stopImmediatePropagation) e.stopImmediatePropagation(); } catch (x) {}
                return;
            }
            if (dead || typeof k !== 'string' || e.ctrlKey || e.altKey || e.metaKey) return;
            try { if (Lampa.Controller.enabled().name !== 'content' || Lampa.Activity.active().activity.component !== self) return; } catch (x) { return; }
            // BUG-001: Backspace стирает символ запроса; иначе он уходил в ядро как «Назад» и закрывал поиск.
            // Пустой запрос — ничего не делаем (Escape закрывает поиск).
            if (k === 'Backspace' || k === 'Delete') {
                if (e.preventDefault) e.preventDefault();
                if (e.stopPropagation) e.stopPropagation();
                if (k === 'Backspace' && q) { q = q.slice(0, -1); changed(); }
                return;
            }
            if (k.length !== 1) return;
            if (k === ' ' && !q) return;
            if (e.preventDefault) e.preventDefault();
            if (e.stopPropagation) e.stopPropagation();      // буква — в запрос, не в сочетания клавиш ядра
            type(k.toLowerCase());
        }
        function onNativeKeyUp(e) {
            // Lampa activates its selector on keyup, independently of keydown.defaultPrevented.
            if (KB && KB.input && e.target === KB.input && e.key !== 'Escape' && e.stopImmediatePropagation) e.stopImmediatePropagation();
        }
        /** Вставка текста (Ctrl+V на ПК) при экранной клавиатуре — в запрос (BUG-003: вставка не работала). В своё поле
         *  ввода (телефон) браузер вставляет сам. Только строка: переводы строк — пробелы, лишнее сверх Q_MAX отбрасываем. */
        function onPaste(e) {
            if (dead || !e || (KB && KB.input && e.target === KB.input)) return;
            if (e.target && (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable)) return;
            try { if (Lampa.Controller.enabled().name !== 'content' || Lampa.Activity.active().activity.component !== self) return; } catch (x) { return; }
            var t = '';
            try { t = String((e.clipboardData || window.clipboardData).getData('text') || ''); } catch (x) { return; }
            t = t.replace(/\s+/g, ' ').replace(/^ +| +$/g, '').toLowerCase();
            if (!t) return;
            if (e.preventDefault) e.preventDefault();
            q = (q + t).slice(0, Q_MAX);
            changed();
        }
        function kbOff() { if (kbOn) { kbOn = false; window.removeEventListener('keydown', onKey, true); window.removeEventListener('keyup', onNativeKeyUp, true); window.removeEventListener('paste', onPaste, true); } }
        this.pause = function () { kbOff(); };
        this.stop = function () { kbOff(); };
        this.render = function (js) { return js ? html : $(html); };
        this.destroy = function () {
            dead = true;
            try { if (recHist) recHist.listener.remove('change', onRecChange); } catch (e) {}
            recHist = null;
            kbOff();
            clearTimeout(timer);
            clearTimeout(keepT);
            clearTimeout(tabT);
            cancel(store);
            try { if (window.BSTurk && fn(BSTurk, '_drop')) BSTurk._drop(self); } catch (e) {}
            if (KB) KB.stop();                                 // ушли из поиска — микрофон не слушает дальше
            if (html.parentNode) html.parentNode.removeChild(html);
        };
        this._type = function (s) { for (var i = 0; i < s.length; i++) type(s.charAt(i)); };
        this._query = function () { return q; };
        this._tab = function () { return tab; };
        this._setTab = function (t) { setTab(t); };
        this._list = function () { openList(); };
        this._recent = function () { return recs().map(function (b) { return b.textContent; }); };
        this._ai = function () { return rGrid && rGrid.lastChild === aiEl ? aiEl : null; };
        this._stale = function () { return stale; };
        this._shown = function () { return shown; };
    }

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
    /** Каталог: из памяти (сутки) или по адресам по очереди; cb(каталог или null) — ровно один раз. Сеть не ответила —
     *  вчерашний каталог лучше пустого. */
    function karData(cb) {
        var K = kar(), c = null;
        if (K.d && Date.now() - K.d.t < NY_TTL) return cb(K.d.d);
        try { c = JSON.parse(lsGet(KAR_KEY) || 'null'); } catch (e) { c = null; }
        if (c && !karOk(c.d)) c = null;
        if (c && Date.now() - (+c.t || 0) < NY_TTL && Date.now() >= (+c.t || 0)) { K.d = { t: +c.t, d: karPrep(c.d) }; return cb(K.d.d); }
        if (c) {                                               // вчерашний каталог — сразу на экран, свежий — тихо в фоне (ревью 2.4.47:
            K.d = { t: Date.now() - NY_TTL + 600000, d: karPrep(c.d) };   // без этого при плохой сети 4 адреса × 12 с пустого экрана)
            cb(K.d.d); cb = null;
        }
        if (cb) K.wait.push(cb);
        if (K.load) return;
        K.load = true;
        var urls = karUrls();
        var fin = function (d) {
            var l = K.wait, i; K.wait = []; K.load = false;
            if (d) { lsSet(KAR_KEY, JSON.stringify({ t: Date.now(), d: d })); K.d = { t: Date.now(), d: karPrep(d) }; }
            else if (c) K.d = { t: Date.now() - NY_TTL + 600000, d: karPrep(c.d) };   // через 10 мин попробуем снова
            for (i = 0; i < l.length; i++) { try { l[i](K.d ? K.d.d : null); } catch (e) { log('караоке', e && e.message); } }
        };
        var go = function (i) {
            if (i >= urls.length) return fin(null);
            var x = new XMLHttpRequest(), done = false, end = function (d) { if (done) return; done = true; clearTimeout(t); if (d) fin(d); else go(i + 1); };
            var t = setTimeout(function () { try { x.abort(); } catch (e) {} end(null); }, NET_MS * 2);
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
    function karFold(t) {
        t = karLow(t).replace(/[а-яўқғҳ]/g, function (c) { return KAR_TR[c]; });
        return t.replace(/['`\u2018\u2019\u02bb\u02bc]/g, '').replace(/kh|x/g, 'h').replace(/q/g, 'k').replace(/dj/g, 'j').replace(/([a-z])\1+/g, '$1');
    }
    function karFindText(x) { var a = karFold(x.a); return karFold(x.s) + ' ' + a + (KAR_AKA.hasOwnProperty(a) ? ' ' + KAR_AKA[a] : ''); }
    function karIds(k) { var v = null; try { v = JSON.parse(lsGet(k) || '[]'); } catch (e) { v = null; } if (!isArr(v)) return []; var o = []; for (var i = 0; i < v.length; i++) if (typeof v[i] === 'string' && KAR_ID.test(v[i]) && o.indexOf(v[i]) < 0) o.push(v[i]); return o; }
    function karSave(k, v) { lsSet(k, JSON.stringify(v.slice(0, 200))); }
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
    function karPlay(d, ids) {
        var K = kar(), list = [], i, it;
        if (!d) return;
        for (i = 0; i < ids.length; i++) { it = karItem(d, ids[i]); if (it) list.push(it); }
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
        K.now = id;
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
        } catch (e) { log('караоке', e && e.message); }
    }
    function karInList(l, id) { for (var i = 0; i < l.length; i++) if (l[i].bs_kar === id) return true; return false; }
    function karEnd() { var K = kar(); K.playing = null; K.now = ''; karNextHide(); karBackHide(); if (K.screen) K.screen.paintQueue(); }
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
        var K = kar(), d = K.d && K.d.d, m = null, q, w, n, x, now = Date.now(), gs = karGs();
        gs.why = '';                                           // 'full' / 'rate' — не взяли сейчас, но можно позже (опрос службы повторит)
        try { m = JSON.parse(String(text || '')); } catch (e) { return false; }
        if (!m || m.k !== 'kar1' || typeof m.id !== 'string' || !KAR_ID.test(m.id) || !d || !d.by.hasOwnProperty(m.id)) return false;
        q = karIds(KAR_Q);
        if (q.indexOf(m.id) >= 0 || m.id === K.now) return false;
        if (q.length >= 100) { gs.why = 'full'; return false; }
        gs.rate = (gs.rate || []).filter(function (t) { return now - t < 60000; });
        if (gs.rate.length >= 10) { gs.why = 'rate'; return false; }
        gs.rate.push(now);
        n = typeof m.n === 'string' ? m.n.replace(/[\u0000-\u001f\u007f<>&"]/g, '').replace(/^\s+|\s+$/g, '').slice(0, 20) : '';
        q.push(m.id); karSave(KAR_Q, q);
        karWhoSet(m.id, n);
        x = d.s[d.by[m.id]];
        try { Lampa.Noty.show(karEsc('📱 ' + (n || 'Гость') + ': ' + x.s + ' — в очереди')); } catch (e) {}
        gs.dirty = true;
        return true;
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
        var srch = false, kbBox = null, KB = null, kEl = null, findT = 0, srchBack = null, KAR_FIND_MS = 250, findMs = 0;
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
                heard: function (t) { if (!srch || dead) return; query = t.slice(0, Q_MAX); kChanged(); },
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
            cat = K.cat = id; artist = ''; query = id === 'find' ? query : '';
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
        function find(q) {
            var w = karFold(q).split(/\s+/), o = [], i, x, t, j, ok;
            if (!d.f) { d.f = []; for (i = 0; i < d.s.length; i++) d.f.push(d.s[i] ? karFindText(d.s[i]) : ''); }   // один раз на каталог
            for (i = 0; i < d.s.length && o.length < 300; i++) {
                x = d.s[i]; if (!x || (flt !== 'all' && d.lg[i] !== flt)) continue;
                t = d.f[i]; ok = true;
                for (j = 0; j < w.length && ok; j++) if (w[j] && t.indexOf(w[j]) < 0) ok = false;
                if (ok) o.push(i);
            }
            return o;
        }
        /** Набрано меньше 2 букв (как поиск «Стрима») — недавние запросы ({rq}) и «Популярное»; иначе — найденные песни. */
        function findList() {
            if (query.replace(/\s/g, '').length >= 2) return find(query);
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
            else if (cat === 'find') { headT.textContent = '«' + query + '»'; headH.textContent = list.length ? '· найдено: ' + karSongs(list.length) : '· ничего не нашли'; }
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
                    flipCls(r, 'bs-kar__row--art', true);
                    r.bsN.textContent = v.l; r.bsS.textContent = v.a; r.bsA.textContent = karSongs(artN(v)); r.bsD.textContent = ''; r.bsQ.textContent = '›';
                    flipCls(r.bsQ, 'bs-kar__qm--in', false);
                    continue;
                }
                if (v && v.rq) {                                     // недавний запрос (поиск, пока ничего не набрано)
                    key = 'r' + v.rq;
                    if (r.bsKey === key) continue;
                    r.bsKey = key;
                    flipCls(r, 'bs-kar__row--art', true);
                    r.bsN.textContent = '↺'; r.bsS.textContent = v.rq; r.bsA.textContent = 'Недавний запрос'; r.bsD.textContent = ''; r.bsQ.textContent = '›';
                    flipCls(r.bsQ, 'bs-kar__qm--in', false);
                    continue;
                }
                x = typeof v === 'number' ? d.s[v] : null;
                if (!x) { flipCls(r, 'hide', true); r.bsKey = ''; continue; }
                var inq = q.indexOf(x.id) >= 0;
                key = 's' + v + '|' + (off + i - rq) + '|' + inq;
                if (r.bsKey === key) continue;
                r.bsKey = key;
                flipCls(r, 'bs-kar__row--art', false);
                r.bsN.textContent = String(off + i + 1 - rq);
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
            var q = karIds(KAR_Q), i, x, now = K.now && d && d.by.hasOwnProperty(K.now) ? d.s[d.by[K.now]] : null, sz = karSz(), max = now ? KAR_QNOW[sz] : KAR_QN[sz], who = karWho();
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
            for (i = 0; i < 4; i++) { x = d && i < max && qOff + i < q.length && d.by.hasOwnProperty(q[qOff + i]) ? d.s[d.by[q[qOff + i]]] : null; qSet(qs.it[i], x, x && who[x.id]); }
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
            var h = srch && area === 'kb' ? 'Песни ищутся сразу, пока набираете · «Назад» — к разделам' : area === 'q' ? 'ОК на песне очереди — петь следующей, выше, ниже, убрать' : area === 'btns' && btnAt === 0 ? 'Гости добавляют песни со своих телефонов по QR-коду' : hint.bsText;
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
            if (srch) return kMove(dir);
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
        function kRes() { if (list.length) { area = 'rows'; rowsAt(at); } else area = 'flt'; }
        function kType(c) {
            if (query.length >= Q_MAX) { try { Lampa.Noty.show('В запросе не больше ' + Q_MAX + ' букв'); } catch (e) {} return; }
            query += c;
            kChanged();
        }
        /** Запрос сменился: поле — сразу, песни — через KAR_FIND_MS после последней клавиши (набирают подряд — не ищем на каждую). */
        function kChanged() {
            KB.show(query);
            clearTimeout(findT);
            findT = setTimeout(function () { findT = 0; if (!dead && srch && d) { var t0 = Date.now(); setCat('find'); paint(); findMs = Date.now() - t0; } }, KAR_FIND_MS);
        }
        /** Войти в поиск: клавиатура вместо разделов, очередь скрыта; запрос — пустой, недавние и «Популярное». */
        function kOpen() {
            if (!d) { try { Lampa.Noty.show('Песни ещё загружаются, подождите'); } catch (e) {} return; }
            srchBack = { cat: cat, at: at, off: off };
            srch = true; query = ''; at = 0; off = 0;
            if (KAR_LANGS.indexOf(cat) >= 0) flt = K.flt = cat;   // искали из «Узбекских» — ищем узбекские (можно сменить)
            flipCls(html, 'bs-kar--find', true);
            KB.show('');
            area = 'kb'; kEl = KB.first();
            setCat('find');
            paint();
        }
        function kClose() {
            var b = srchBack;
            clearTimeout(findT); findT = 0;
            srch = false; srchBack = null;
            flipCls(html, 'bs-kar--find', false);
            searchEl.textContent = voiceOk() ? 'Песня или исполнитель · можно голосом 🎤' : 'Песня или исполнитель';   // поиск снова — с пустого, как в «Стриме»
            query = '';
            if (b) { setCat(b.cat); off = b.off; at = b.at; }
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
            var q = karIds(KAR_Q), id = q[qAt], x = id && d && d.by.hasOwnProperty(id) ? d.s[d.by[id]] : null;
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
        function curSong() { var v = list[at]; return d && typeof v === 'number' && d.s[v] ? d.s[v] : null; }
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
            karPlay(d, q);
        }
        function enter() {
            if (area === 'search') return kOpen();
            if (area === 'kb') { var kk = alive(kEl) || KB.first(); if (kk && kk.bsAct) kk.bsAct(kk); return paint(); }
            if (srch && area === 'rows' && list[at] && list[at].rq) { query = String(list[at].rq).slice(0, Q_MAX); KB.show(query); clearTimeout(findT); setCat('find'); rowsAt(0); return paint(); }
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
            artBack = { cat: cat, at: at, off: off, area: area, srch: srch };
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
                if (b && b.cat === 'art') { list = flt === 'all' ? d.arts : artsOf(flt); paintFlt(); off = b.off; at = b.at; area = b.area; paintHead(); paintAbc(); paintRows(); paint(); }
                else if (b && b.srch) { srch = true; flipCls(html, 'bs-kar--find', true); setCat('find'); off = b.off; at = b.at; area = b.area; rowsAt(at); paint(); }
                else if (b) { setCat(b.cat); off = b.off; at = b.at; area = b.area; rowsAt(at); paint(); }   // назад в тот же раздел, на ту же песню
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
        this.destroy = function () { dead = true; clearTimeout(findT); if (KB) KB.stop(); clearTimeout(catT); clearTimeout(fltT); clearTimeout(warmT); karWarmOff(); karUnder(false); if (K.screen === self) K.screen = null; if (html.parentNode) html.parentNode.removeChild(html); };
        // для проверок (tests/run.cjs, браузер)
        this.bs = { move: move, enter: enter, long: long, back: back, next: karNextShow, state: function () { return { area: area, cat: cat, at: at, off: off, n: list.length, artist: artist, srch: srch, query: query, findMs: findMs }; } };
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
    /* ---------- «YouTube» с переводом ----------
     * Владелец 2026-12-16: раздел «YouTube» в «Стриме» — искать и смотреть ролики и эфиры с переводом голосом без TizenBrew и
     * режима разработчика. Раздел есть на ТВ Samsung и в Lampa на Android (ytAvail); где его нет или стоит bs_yt = 'false' —
     * нет ни вкладки, ни запросов, ни элементов, ни слушателей.
     * Два способа перевода (ytMode): 'live' — на ТВ Samsung, как описано ниже; 'link' — в Lampa на Android (звук ролика там
     * не прочитать: CORS), видео играет мост YouTube ядра, Gemini смотрит ролик по ссылке — 77-youtube-link.js.
     * bs_yt_mode = 'link' включает его и на ТВ Samsung (для пробы). На Android запросы каталога идут через native ядра.
     * Каталог: гостевой поиск YouTube (страница youtube.com/tv даёт контекст, youtubei/v1/search — карточки lockupViewModel).
     * Видео: youtubei/v1/player (клиент IOS_PRODUCER) → HLS в плеер Lampa. Перевод: отдельная звуковая дорожка HLS →
     * decodeAudioData → PCM 16 кГц кусками по 0,1 с → Gemini Live Translate (WebSocket) → PCM 24 кГц → WebAudio поверх видео,
     * громкость оригинала на это время приглушается. Проба на «Офис тв» (Tizen 6.5): _tools/ytdub (ytdub-probe.js).
     * Ключ Gemini — только с телефона по QR (sunic.stream/voice/pair.html, запечатан секретом из QR, идёт через ntfy);
     * в журнал ключ не пишется никогда. Всё, что пришло от YouTube, — недоверенное: только textContent, id — YT_ID,
     * картинки — только https с i.ytimg.com / yt3.ggpht.com. */
    var C_YT = 'bs_youtube', YT_FLAG = 'bs_yt', YT_KEY = 'bs_yt_key', YT_LANG = 'bs_yt_lang', YT_HIST = 'bs_yt_hist', YT_CTX = 'bs_yt_ctx', YT_QS = 'bs_yt_qs', YT_Q = 'bs_yt_q', YT_RETRY = [0, 1000, 2000, 4000, 8000, 15000];   // bs_yt_q = 'auto' — все качества; иначе только HD (720p и выше)
    var YT_MODE = 'bs_yt_mode', YT_DEVKEY = 'bs_yt_devkey', YT_NET_SAID = 30000;
    // страница youtube.com/tv отдаёт контекст ТВ-клиента; на Android запрос идёт не из браузера ТВ — представляемся ТВ Samsung
    var YT_TV_UA = 'Mozilla/5.0 (SMART-TV; LINUX; Tizen 6.5) AppleWebKit/537.36 (KHTML, like Gecko) 85.0.4183.93/6.5 TV Safari/537.36';
    var YT_DUCK = 'bs_yt_duck', YT_GAIN = 'bs_yt_gain', YT_VOICE = 'bs_yt_voice', YT_USE = 'bs_yt_use', YT_AUTO = 'bs_yt_auto', YT_SKIP = 'bs_yt_nokey', YT_ADDED = 'bs_yt_added';
    var YT_ID = /^[\w-]{11}$/, YT_CTX_TTL = 6 * 3600000, YT_FIND_TTL = 15 * 60000, YT_NET_MS = 20000, YT_HIST_MAX = 100, YT_ROW_MAX = 30;
    var YT_IOS = 'com.google.ios.youtubeproducer/0.147.945 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)';
    var YT_MODELS = ['models/gemini-4-live-translate', 'models/gemini-3.5-live-translate-preview'];   // первая — та, что в документации Google сейчас; пробная 3.5 — запасная
    var YT_LANGS = ['uz', 'ru', 'en'], YT_LANG_NAME = { uz: 'узбекский', ru: 'русский', en: 'английский' };
    // Запас голоса YT_VBUF (владелец 2026-12-16: «буфер на 5 сек, чтоб перевод не зависал»): Gemini отдаёт голос в темпе речи,
    // по 0,25 с; без запаса задержка сети в треть секунды рвала фразу. Чтобы голос не отстал от картинки, звук ролика
    // уходит в Gemini на те же 5 с раньше: опережение YT_LEAD = 2,5 (ответ Gemini) + запас.
    // Подстройка (владелец: «балансер… система должна понимать и подстраивать перевод»): запас — у сеанса (s.buf).
    // «Авто»: начинаем с 5 с; очередь опустела посреди речи (связь не успевает) — запас +2 с, до 10; в прямом эфире
    // запас не больше того, что эфир успел отдать впереди плеера. Вручную: 3, 5 или 8 с.
    var YT_VBUF = 5, YT_ANS = 2.5, YT_LEAD = YT_ANS + YT_VBUF, YT_CHUNK = 0.1, YT_BUF = 'bs_yt_buf', YT_BUFS = ['auto', '3', '5', '8'], YT_BUF_MAX = 10;
    var YT_DUCKS = ['10', 'off', '30'], YT_DUCK_NAME = { '10': '10%', off: 'не приглушать', '30': '30%' };
    var YT_GAINS = ['50', '100', '150', '200'];
    var YT_VOICES = ['', 'Puck', 'Charon', 'Kore', 'Fenrir', 'Aoede', 'Leda', 'Orus', 'Zephyr'];
    var YT_TOKENS_S = 25, YT_USD_IN = 3.5, YT_USD_OUT = 21;      // оценка расхода: 25 токенов на секунду звука; $ за 1 млн токенов
    var YT_RELAYS = ['https://ntfy.sh/', 'https://ntfy.envs.net/', 'https://ntfy.adminforge.de/', 'https://ntfy.hostux.net/'];   // как RELAYS в bstg.js
    var YT_PAIR_PAGE = 'https://sunic.stream/voice/pair.html', YT_PAIR_MIN = 15, YT_PAIR_MS = 2500;
    // «Главная» и «Эфиры» — ряды из гостевого поиска по теме (гостевая лента YouTube пуста по замыслу YouTube)
    var YT_HOME = [{ name: 'Новости', q: 'world news today' }, { name: 'Наука и техника', q: 'science technology explained' },
        { name: 'Природа и путешествия', q: 'nature travel documentary 4k' }, { name: 'Детям', q: 'kids cartoons educational' },
        { name: 'Музыка', q: 'music video' }, { name: 'Спорт', q: 'sports highlights' }];
    var YT_LIVE = [{ name: 'Новости в эфире', q: 'news live' }, { name: 'Природа и города в эфире', q: 'live cam nature city' },
        { name: 'Космос в эфире', q: 'space live stream' }, { name: 'Музыка в эфире', q: 'music live radio' },
        { name: 'Спорт в эфире', q: 'sport live' }, { name: 'Эфиры на русском', q: 'прямой эфир' }];

    function yt() { return S.yt || (S.yt = { ctx: null, ctxWait: null, ctxH: null, cache: {}, q: [], run: 0, act: [], ses: null, ac: null, bus: null, pair: null, hist: null, opening: null, sayEl: null, sayT: 0, menuT: 0, menu: false, screen: null }); }
    /** Раздел есть, когда приложение .wgt на ТВ Samsung или Lampa на Android (BS_ANDROID ставит lampa-android), и есть
     *  WebAudio. Браузер и MSX — нет (каталогу нужен запрос мимо CORS). С 2.4.70 включён у всех (владелец 2026-12-16:
     *  «Показать „YouTube“ всем»); bs_yt = 'false' — выключатель. */
    function ytAvail() {
        var app = false;
        if (lsGet(YT_FLAG) === 'false') return false;
        try { app = window.BSDevice && fn(window.BSDevice, 'samsungApp') ? !!window.BSDevice.samsungApp() : typeof tizen !== 'undefined' && !!tizen.application; } catch (e) { app = false; }
        if (!app && window.BS_ANDROID) app = true;
        return app && !!(window.AudioContext || window.webkitAudioContext);
    }
    /** Способ перевода: 'live' — звук ролика в Gemini Live (ТВ Samsung); 'link' — Gemini смотрит ролик по ссылке
     *  (Android; на ТВ Samsung — bs_yt_mode = 'link', для пробы). */
    function ytMode() { return lsGet(YT_MODE) === 'link' || window.BS_ANDROID ? 'link' : 'live'; }
    /** Один раз: «YouTube» — в мои сервисы (вкладка главной). Раздела нет (не ТВ Samsung, выключатель) — ничего. */
    function ytMineOnce() {
        if (lsGet(YT_ADDED) || !ytAvail()) return;
        lsSet(YT_ADDED, '1');
        var mine = svcMine();
        if (mine.indexOf('sec_youtube') < 0) { mine.push('sec_youtube'); svcSave(mine); }
    }
    function ytOpen() {
        var a = null;
        if (!ytAvail()) { try { Lampa.Noty.show('Раздела «YouTube» на этом ТВ нет'); } catch (e) {} return; }
        try { a = Lampa.Activity.active(); } catch (e) {}
        if (a && a.component === C_YT) return;
        // флаг поставили уже после запуска — экран ещё не зарегистрирован (registerAll, 30-home.js)
        try { if (fn(Lampa.Component, 'get') && !Lampa.Component.get(C_YT)) Lampa.Component.add(C_YT, YoutubeScreen); } catch (e) {}
        Lampa.Activity.push({ url: '', title: 'YouTube', component: C_YT, page: 1 });
    }

    /* --- разбор (чистые функции, tests/run.cjs) --- */
    /** id ролика из ссылки или сам id; не похоже — null. */
    function ytParseId(text) {
        text = String(text || '').replace(/^\s+|\s+$/g, '');
        var m = /(?:[?&]v=|youtu\.be\/|\/live\/|\/shorts\/|\/embed\/)([\w-]{11})(?![\w-])/.exec(text);
        if (m) return m[1];
        return YT_ID.test(text) ? text : null;
    }
    /** Адрес из плейлиста: только https; относительный — от адреса самого плейлиста. */
    function ytAbs(u, base) {
        u = String(u || '').replace(/^\s+|\s+$/g, '');
        if (!u) return '';
        if (/^https:\/\//i.test(u)) return u;
        if (/^[a-z][a-z0-9+.-]*:/i.test(u) || u.indexOf('//') === 0) return '';          // http:, data:, //хост — не берём
        base = String(base || '').replace(/[?#].*$/, '');
        var m = /^(https:\/\/[^\/]+)(\/.*)?$/i.exec(base);
        if (!m) return '';
        return u.charAt(0) === '/' ? m[1] + u : m[1] + String(m[2] || '/').replace(/[^\/]*$/, '') + u;
    }
    /** Главный плейлист HLS → адрес отдельной звуковой дорожки (#EXT-X-MEDIA TYPE=AUDIO … URI="…") или ''. */
    function ytAudioUri(master, base) {
        var lines = String(master || '').split('\n'), i, m, u;
        for (i = 0; i < lines.length; i++) {
            if (lines[i].indexOf('#EXT-X-MEDIA') !== 0 || !/TYPE=AUDIO/.test(lines[i])) continue;
            m = /URI="([^"]+)"/.exec(lines[i]);
            u = m ? ytAbs(m[1], base) : '';
            if (u) return u;
        }
        return '';
    }
    /** Главный плейлист → свой для плеера: одна звуковая группа (та, где больше качеств) и, при hd, только 720p и выше
     *  (нет таких — все качества группы). YouTube делит качества на две группы по звуку, и родной плеер Samsung берёт
     *  первую — в ней только 144p и 240p. Адреса — полные, только https. '' — разобрать не удалось. */
    function ytMasterPick(master, base, hd) {
        var lines = String(master || '').split('\n'), head = [], vars = [], groups = {}, best = '', i, l, m, u, h, k, out = [];
        if (lines.length > 400) return '';
        for (i = 0; i < lines.length; i++) { m = /^#EXT-X-STREAM-INF.*AUDIO="([\w-]{1,40})"/.exec(lines[i]); if (m) groups[m[1]] = (groups[m[1]] || 0) + 1; }
        for (k in groups) if (groups.hasOwnProperty(k) && (!best || groups[k] > groups[best])) best = k;
        if (!best) return '';
        for (i = 0; i < lines.length; i++) {
            l = String(lines[i]).replace(/\s+$/, '');
            if (!l) continue;
            if (l.indexOf('#EXT-X-STREAM-INF') === 0) {
                u = ytAbs(String(lines[i + 1] || '').replace(/\s+$/, ''), base); i++;
                if (!u || l.indexOf('AUDIO="' + best + '"') < 0) continue;
                h = +(/RESOLUTION=\d+x(\d+)/.exec(l) || [0, 0])[1] || 0;
                vars.push({ h: h, inf: l, url: u });
                continue;
            }
            if (l.indexOf('#EXT-X-MEDIA') === 0) {
                if (/TYPE=AUDIO/.test(l) && l.indexOf('GROUP-ID="' + best + '"') < 0) continue;
                m = /URI="([^"]+)"/.exec(l);
                if (m) { u = ytAbs(m[1], base); if (!u) continue; l = l.replace(m[0], 'URI="' + u + '"'); }
                head.push(l); continue;
            }
            if (l.charAt(0) === '#') head.push(l);
        }
        if (hd) { for (i = 0; i < vars.length; i++) if (vars[i].h >= 720) out.push(vars[i]); }
        if (!out.length) out = vars;
        if (!out.length || head[0] !== '#EXTM3U') return '';
        for (i = 0; i < out.length; i++) { head.push(out[i].inf); head.push(out[i].url); }
        return head.join('\n') + '\n';
    }
    /** Встроенный плеер Lampa (hls.js) вместо родного Samsung — только пока идёт наше видео: настройку человека не
     *  трогаем, подменяем ответ Storage.field на время сеанса. С родным плеером YouTube идёт в 144p–240p. */
    function ytInnerCan() { try { return !!(window.Hls && Hls.isSupported() && window.URL && URL.createObjectURL && window.Blob); } catch (e) { return false; } }
    function ytInnerOn() {
        var Y = yt(), St = window.Lampa && Lampa.Storage;
        if (!St || !fn(St, 'field')) return false;
        if (!Y.fieldMine || St.field !== Y.fieldMine) {
            Y.fieldOrig = St.field;
            Y.fieldMine = St.field = function (n) {
                if (yt().inner) { if (n === 'player') return 'inner'; if (n === 'player_hls_method') return 'hlsjs'; }
                return Y.fieldOrig.apply(this, arguments);
            };
        }
        Y.inner = true;
        return true;
    }
    function ytInnerOff() {
        var Y = yt(), St = window.Lampa && Lampa.Storage;
        Y.inner = false;
        if (Y.fieldMine && St && St.field === Y.fieldMine) { St.field = Y.fieldOrig; Y.fieldMine = Y.fieldOrig = null; }
        if (Y.blob) { try { URL.revokeObjectURL(Y.blob); } catch (e) {} Y.blob = ''; }
    }
    /** Плейлист звука → [{seq, url, dur}]: номер первого куска — #EXT-X-MEDIA-SEQUENCE (эфир), длина — #EXTINF. */
    function ytPlaylist(text, base) {
        var lines = String(text || '').split('\n'), seq = 0, dur = 0, out = [], i, l, m, u;
        for (i = 0; i < lines.length && out.length < 20000; i++) {
            l = lines[i].replace(/^\s+|\s+$/g, '');
            if (!l) continue;
            if ((m = /^#EXT-X-MEDIA-SEQUENCE:(\d+)/.exec(l))) seq = +m[1];
            else if ((m = /^#EXTINF:([\d.]+)/.exec(l))) dur = +m[1] || 0;
            else if (l.charAt(0) !== '#') { u = ytAbs(l, base); if (u) out.push({ seq: seq, url: u, dur: dur }); seq++; }
        }
        return out;
    }
    /** Шкала времени кусков. Запись — подряд с нуля. Эфир — по номеру куска: ноль — первый увиденный кусок (st.seq0),
     *  длина куска — st.segDur; следующий список эфира ложится на ту же шкалу. */
    function ytSegTimes(list, live, st) {
        var i, t = 0;
        if (!live) { for (i = 0; i < list.length; i++) { list[i].start = t; t += list[i].dur; list[i].end = t; } return list; }
        if (list.length && st.seq0 == null) { st.seq0 = list[0].seq; st.segDur = list[0].dur || 5; }
        for (i = 0; i < list.length; i++) { list[i].start = (list[i].seq - st.seq0) * st.segDur; list[i].end = list[i].start + list[i].dur; }
        return list;
    }
    function ytClean(v, max) { return String(v === null || v === undefined ? '' : v).replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').replace(/\s+/g, ' ').replace(/^\s|\s$/g, '').slice(0, max); }
    function ytStr(v) { return typeof v === 'string' ? v : v && typeof v.content === 'string' ? v.content : v && typeof v.simpleText === 'string' ? v.simpleText : ''; }
    /** Картинка — только https с серверов картинок YouTube. */
    function ytThumbOk(u) { return typeof u === 'string' && u.length < 600 && /^https:\/\/(i\.ytimg\.com|yt3\.ggpht\.com)\/[^\s"'<>\\]*$/.test(u); }
    function ytThumb(it) { return it && ytThumbOk(it.im) ? it.im : it && YT_ID.test(it.id || '') ? 'https://i.ytimg.com/vi/' + it.id + '/mqdefault.jpg' : ''; }
    /** «1:02:33» → секунды; не время — 0. */
    function ytDurSec(t) {
        var m = /^(\d{1,3}):(\d{2})(?::(\d{2}))?$/.exec(String(t || '').replace(/\s/g, ''));
        if (!m) return 0;
        return m[3] ? +m[1] * 3600 + +m[2] * 60 + +m[3] : +m[1] * 60 + +m[2];
    }
    function ytClock(sec) {
        sec = Math.max(0, Math.round(+sec || 0));
        var h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60;
        return (h ? h + ':' + (m < 10 ? '0' : '') : '') + m + ':' + (s < 10 ? '0' : '') + s;
    }
    /** Обход ответа YouTube без рекурсии и с пределом узлов; cb(узел) === true — внутрь узла не идём. */
    function ytWalk(root, max, cb) {
        var st = [root], n = 0, x, k, i, keys, has = Object.prototype.hasOwnProperty;
        while (st.length && n < max) {
            x = st.pop();
            if (!x || typeof x !== 'object') continue;
            n++;
            if (isArr(x)) { for (i = x.length - 1; i >= 0; i--) if (x[i] && typeof x[i] === 'object') st.push(x[i]); continue; }
            if (cb(x) === true) continue;
            keys = [];
            for (k in x) if (has.call(x, k) && x[k] && typeof x[k] === 'object') keys.push(k);
            for (i = keys.length - 1; i >= 0; i--) st.push(x[keys[i]]);
        }
    }
    /** lockupViewModel → карточка { id, t название, c канал, m подпись, d секунды, l эфир, im картинка } или null.
     *  Форма ответа у YouTube меняется — берём защитно: id — contentId либо любой вложенный videoId. */
    function ytCard(l) {
        var id = '', im = '', bw = 0, dur = 0, live = false, title = '', ch = '', meta = [], md, rows, i, j, parts, t;
        if (!l || typeof l !== 'object') return null;
        if (typeof l.contentType === 'string' && l.contentType.indexOf('VIDEO') < 0 && l.contentType.indexOf('MUSIC') < 0) return null;     // плейлист, канал, подборка
        if (typeof l.contentId === 'string' && YT_ID.test(l.contentId)) id = l.contentId;
        if (!id) ytWalk(l, 600, function (x) { if (!id && typeof x.videoId === 'string' && YT_ID.test(x.videoId)) id = x.videoId; return !!id; });
        if (!id) return null;
        ytWalk(l.contentImage, 300, function (x) {
            var s, k, b;
            if (x.image && isArr(x.image.sources)) {
                s = x.image.sources;
                for (k = 0; k < s.length; k++) {                    // самая маленькая не уже 300 px (показ ~320 px), иначе самая широкая
                    if (!s[k] || !ytThumbOk(s[k].url)) continue;
                    b = +s[k].width || 0;
                    if (!im || (bw < 300 && b > bw) || (b >= 300 && b < bw)) { im = s[k].url; bw = b; }
                }
            }
            b = x.thumbnailBadgeViewModel;
            if (b && typeof b === 'object') {
                t = ytClean(ytStr(b.text), 20);
                if (ytDurSec(t)) dur = ytDurSec(t);
                else if (/LIVE/.test(String(b.badgeStyle || '')) || /live|эфир|трансляц|jonli|canl|vivo|direct/i.test(t)) live = true;
            }
        });
        md = l.metadata && l.metadata.lockupMetadataViewModel;
        title = ytClean(md ? ytStr(md.title) : '', 140);
        rows = md && md.metadata && md.metadata.contentMetadataViewModel && md.metadata.contentMetadataViewModel.metadataRows;
        for (i = 0; isArr(rows) && i < rows.length; i++) {
            parts = rows[i] && rows[i].metadataParts;
            for (j = 0; isArr(parts) && j < parts.length; j++) {
                t = ytClean(parts[j] && ytStr(parts[j].text), 60);
                if (!t) continue;
                if (!ch) ch = t; else if (meta.length < 2) meta.push(t);
            }
        }
        if (!title) return null;
        return { id: id, t: title, c: ch, m: meta.join(' · '), d: live ? 0 : dur, l: live && !dur, im: im };
    }
    /** Ответ поиска → карточки по порядку, без повторов. */
    function ytCards(d, max) {
        var out = [], seen = {};
        max = max || 60;
        ytWalk(d, 200000, function (x) {
            var c;
            if (!x.lockupViewModel || typeof x.lockupViewModel !== 'object') return false;
            c = out.length < max ? ytCard(x.lockupViewModel) : null;
            if (c && !seen.hasOwnProperty(c.id)) { seen[c.id] = 1; out.push(c); }
            return true;
        });
        return out;
    }
    /** Подпись карточки: «Канал · 9:18» или «Канал · эфир». */
    function ytMeta(it) { var a = []; if (it.c) a.push(it.c); if (it.l) a.push('эфир'); else if (it.d) a.push(ytClock(it.d)); return a.join(' · ') || ' '; }

    /* --- сеть --- */
    /** Запрос; cb(ошибка | null, ответ, код) — ровно один раз. Возвращает { stop } — отменить (cb('отмена')). */
    function ytXhr(method, url, body, type, ms, cb) {
        var x = null, done = false, t = 0;
        function fin(err, res, status) {
            if (done) return;
            done = true; clearTimeout(t);
            try { if (x) { x.onload = x.onerror = null; if (err) x.abort(); } } catch (e) {}
            cb(err, res, status || 0);
        }
        try {
            x = new XMLHttpRequest();
            x.open(method, url, true);
            if (body) x.setRequestHeader('Content-Type', 'application/json');
            if (type) x.responseType = type;
            x.onload = function () { var ok = x.status === 200; fin(ok ? null : 'HTTP ' + x.status, ok ? x.response : null, x.status); };
            x.onerror = function () { fin('нет связи'); };
            t = setTimeout(function () { fin('нет ответа'); }, ms || YT_NET_MS);
            x.send(body || null);
        } catch (e) { fin('нет связи'); }
        return { stop: function () { fin('отмена'); } };
    }
    /** Каталог на Android: XMLHttpRequest к youtube.com закрыт CORS — запрос идёт через native ядра (Lampa.Reguest). */
    function ytNative() { return !!window.BS_ANDROID && ytMode() === 'link' && !!(window.Lampa && typeof Lampa.Reguest === 'function'); }
    /** Текстовый запрос каталога: на Android — через ytNat, иначе ytXhr. Тот же договор: cb(ошибка, текст, код), { stop }. */
    function ytNet(method, url, body, ms, cb) { return ytNative() ? ytNat(method, url, body, ms, cb) : ytXhr(method, url, body, '', ms, cb); }
    /** Запрос через ядро: new Lampa.Reguest().native(url, ок, ошибка, тело, { dataType: 'text', headers, timeout }).
     *  У ядра метод — по наличию тела (есть тело — POST), отмены нет: «отмена» — clear() и свой флаг; свой сторож времени. */
    function ytNat(method, url, body, ms, cb) {
        var done = false, t = 0, net = null, h = { 'User-Agent': YT_TV_UA, 'Accept-Language': 'en-US,en;q=0.8' };
        function fin(err, res, status) {
            if (done) return;
            done = true; clearTimeout(t);
            if (err) { try { if (net) net.clear(); } catch (e) {} }
            cb(err, res, status || 0);
        }
        ms = ms || YT_NET_MS;
        t = setTimeout(function () { fin('нет ответа'); }, ms + 2000);
        if (method === 'POST' && body) h['Content-Type'] = 'application/json';
        try {
            net = new Lampa.Reguest();
            net['native'](url, function (res) {
                var txt = typeof res === 'string' ? res : res && typeof res === 'object' ? JSON.stringify(res) : '';
                if (!txt) return fin('YouTube ответил пусто');
                fin(null, txt, 200);
            }, function (e) {
                var st = e && typeof e === 'object' ? +e.status || +e.code || 0 : 0;
                fin(st ? 'HTTP ' + st : 'нет связи', null, st);
            }, method === 'POST' && body ? body : undefined, { dataType: 'text', headers: h, timeout: ms });
        } catch (e) { fin('нет связи'); }
        return { stop: function () { fin('отмена'); } };
    }
    /** Каталог не пришёл на Android — понятная плашка (не чаще раза в 30 с), только пока экран открыт. */
    function ytNetSay(err) {
        var Y = yt();
        if (!ytNative() || !Y.screen || err === 'отмена' || Date.now() - (Y.netSaid || 0) < YT_NET_SAID) return;
        Y.netSaid = Date.now();
        ytSay('YouTube не ответил на этом устройстве (' + ytClean(err, 40) + '). ОК на ряду — загрузить снова.');
    }
    function ytCtxOk(c) { return !!c && typeof c === 'object' && !isArr(c) && !!c.client && typeof c.client === 'object' && typeof c.client.clientName === 'string'; }
    function ytCtxDrop() { yt().ctx = null; try { window.localStorage.removeItem(YT_CTX); } catch (e) {} }
    /** Гостевой контекст YouTube: память и localStorage (6 ч), иначе со страницы youtube.com/tv. cb(ошибка, контекст). */
    function ytCtx(cb) {
        var Y = yt(), c = null;
        if (Y.ctx && Date.now() - Y.ctx.t < YT_CTX_TTL && Date.now() >= Y.ctx.t) return cb(null, Y.ctx.c);
        try { c = JSON.parse(lsGet(YT_CTX) || 'null'); } catch (e) { c = null; }
        if (c && ytCtxOk(c.c) && Date.now() - (+c.t || 0) < YT_CTX_TTL && Date.now() >= (+c.t || 0)) { Y.ctx = { t: +c.t, c: c.c }; return cb(null, c.c); }
        if (Y.ctxWait) { Y.ctxWait.push(cb); return; }
        Y.ctxWait = [cb];
        Y.ctxH = ytNet('GET', 'https://www.youtube.com/tv', null, YT_NET_MS, function (err, html) {
            var l = Y.ctxWait || [], i, m, ctx = null, s;
            Y.ctxWait = null; Y.ctxH = null;
            if (!err) {
                m = /"INNERTUBE_CONTEXT":(\{.*?\}),"INNERTUBE_CONTEXT_CLIENT_NAME"/.exec(String(html || ''));
                try { ctx = m ? JSON.parse(m[1]) : null; } catch (e) { ctx = null; }
                if (!ytCtxOk(ctx)) { ctx = null; err = 'YouTube ответил непонятно'; }
            }
            if (ctx) {
                Y.ctx = { t: Date.now(), c: ctx };
                try { s = JSON.stringify(Y.ctx); if (s.length < 20000) lsSet(YT_CTX, s); } catch (e) {}
            }
            if (!ctx) ytNetSay(err || 'нет связи');
            for (i = 0; i < l.length; i++) { try { l[i](ctx ? null : err || 'нет связи', ctx); } catch (e) { log('yt', e && e.message); } }
        });
    }
    /** Поиск: не больше двух запросов разом, остальные ждут. owner = { dead } — чей запрос: owner.dead — ответ не нужен.
     *  cb(ошибка, карточки). Ответ на запрос помнится 15 минут. */
    function ytSearch(q, owner, cb) {
        var Y = yt(), c = Y.cache.hasOwnProperty('q:' + q) ? Y.cache['q:' + q] : null;
        if (c && Date.now() - c.t < YT_FIND_TTL && Date.now() >= c.t) return cb(null, c.c);
        Y.q.push({ q: q, owner: owner, cb: cb });
        ytQueue();
    }
    function ytQueue() {
        var Y = yt(), j;
        while (Y.run < 2 && Y.q.length) {
            j = Y.q.shift();
            if (j.owner && j.owner.dead) continue;
            Y.run++;
            ytSearchRun(j, false);
        }
    }
    function ytSearchRun(j, again) {
        var Y = yt(), rec = { owner: j.owner, h: null }, over = false;
        function fin(err, cards) {
            var i = Y.act.indexOf(rec);
            if (over) return;
            over = true;
            if (i >= 0) Y.act.splice(i, 1);
            Y.run--;
            if (!(j.owner && j.owner.dead)) { try { j.cb(err, cards || []); } catch (e) { log('yt', e && e.message); } }
            ytQueue();
        }
        Y.act.push(rec);
        ytCtx(function (err, ctx) {
            if (over) return;
            if (j.owner && j.owner.dead) return fin('отмена');
            if (err) return fin(err);
            rec.h = ytNet('POST', 'https://www.youtube.com/youtubei/v1/search?prettyPrint=false', JSON.stringify({ context: ctx, query: j.q }), YT_NET_MS, function (e2, text, status) {
                var d = null, cards, k, n = 0, old = '';
                rec.h = null;
                if (over) return;
                if ((status === 400 || status === 403) && !again) {   // контекст устарел — взять заново и повторить один раз
                    ytCtxDrop();
                    over = true; k = Y.act.indexOf(rec); if (k >= 0) Y.act.splice(k, 1);
                    if (j.owner && j.owner.dead) { Y.run--; return ytQueue(); }
                    return ytSearchRun(j, true);
                }
                if (e2) { ytNetSay(e2); return fin(e2); }
                try { d = JSON.parse(text); } catch (e) { d = null; }
                if (!d || typeof d !== 'object') return fin('YouTube ответил непонятно');
                cards = ytCards(d, 60);
                for (k in Y.cache) if (Y.cache.hasOwnProperty(k)) { n++; if (!old || Y.cache[k].t < Y.cache[old].t) old = k; }
                if (n >= 30 && old) delete Y.cache[old];             // память — не больше 30 запросов
                Y.cache['q:' + j.q] = { t: Date.now(), c: cards };
                fin(null, cards);
            });
        });
    }
    /** Запросы этого владельца больше не нужны: идущие — отменить, ждущие — убрать. */
    function ytDrop(owner) {
        var Y = yt(), a = Y.act.slice(), i;
        if (!owner) return;
        owner.dead = true;
        for (i = Y.q.length - 1; i >= 0; i--) if (Y.q[i].owner === owner) Y.q.splice(i, 1);
        for (i = 0; i < a.length; i++) if (a[i].owner === owner && a[i].h) a[i].h.stop();
    }
    /** Поток ролика: youtubei/v1/player (клиент IOS_PRODUCER) → { hls, title, channel, live }. Возвращает { stop }. */
    function ytStream(id, cb) {
        return ytXhr('POST', 'https://www.youtube.com/youtubei/v1/player?prettyPrint=false', JSON.stringify({
            context: { client: { clientName: 'IOS_PRODUCER', clientVersion: '0.147.945', hl: 'en', userAgent: YT_IOS, deviceMake: 'Apple', deviceModel: 'iPhone16,2', osName: 'iPhone', osVersion: '18.3.2.22D82' } },
            videoId: id, contentCheckOk: true, racyCheckOk: true
        }), '', YT_NET_MS, function (err, text) {
            var d = null, ps, hls, vd;
            if (err) return cb(err === 'отмена' ? err : 'YouTube: ' + err);
            try { d = JSON.parse(text); } catch (e) { d = null; }
            if (!d || typeof d !== 'object') return cb('YouTube ответил непонятно');
            ps = d.playabilityStatus || {};
            if (ps.status !== 'OK') return cb('YouTube: ' + (ytClean(ps.reason || ps.status, 140) || 'видео недоступно'));
            hls = d.streamingData && d.streamingData.hlsManifestUrl;
            if (typeof hls !== 'string' || !/^https:\/\/[^\s"'<>]+$/.test(hls)) return cb('YouTube не дал поток для этого видео');
            vd = d.videoDetails || {};
            cb(null, { hls: hls, title: ytClean(vd.title, 140) || id, channel: ytClean(vd.author, 60), live: !!vd.isLive });
        });
    }

    /* --- настройки перевода и история --- */
    /** Ключ Gemini лежит в localStorage запечатанным под этот телевизор (номер устройства + номер приложения Tizen):
     *  в резервной копии CUB и на другом телевизоре это набор букв, а не ключ. Плагины на этом же ТВ прочитать его
     *  могут — от них защищает только служба, а соединение с Google открывает страница. Нет шифра или номеров
     *  устройства — ключ лежит как есть (как раньше). Старый открытый ключ запечатываем при первом чтении. */
    function ytDev() {
        var a = '', b = '';
        try { a = String(window.webapis.productinfo.getDuid() || ''); } catch (e) {}
        try { b = String(window.tizen.systeminfo.getCapability('http://tizen.org/system/tizenid') || ''); } catch (e2) {}
        if (a.length + b.length >= 8) return a + '|' + b;
        return window.BS_ANDROID ? ytInstallId() : '';
    }
    /** Android: номеров устройства у страницы нет — свой случайный номер установки (bs_yt_devkey, в отчёт не идёт).
     *  Защита СЛАБЕЕ, чем на ТВ Samsung: номер лежит в том же localStorage, что и запечатанный ключ, — копия всего
     *  localStorage (резервная копия CUB, если она берёт всё) откроет ключ. От случайного взгляда на bs_yt_key защищает,
     *  от того, кто скопировал всё хранилище, — нет. Не сохранился — печати нет, ключ лежит как есть (как раньше). */
    function ytInstallId() {
        var id = lsGet(YT_DEVKEY) || '', C = window.BSTelegram && window.BSTelegram.crypt, r = null, i, a = 'abcdefghijklmnopqrstuvwxyz0123456789';
        if (/^[a-z0-9]{24,64}$/.test(id)) return 'android|' + id;
        try { r = C && fn(C, 'rnd') ? C.rnd(24) : null; } catch (e) { r = null; }
        id = '';
        for (i = 0; i < 24; i++) id += a.charAt((r && r.length > i ? r[i] : Math.floor(Math.random() * 256)) % a.length);
        lsSet(YT_DEVKEY, id);
        return lsGet(YT_DEVKEY) === id ? 'android|' + id : '';
    }
    /* Ключ и его шифр — только здесь, в замыкании: ни в yt() (он виден через BSStream._yt.st()), ни в экспорте —
     * иначе любой чужой плагин на странице прочитал бы ключ человека. Запросы с ключом делают только 76/77. */
    var ytKB, ytKR = null, ytKV = '';
    function ytKeyBox() {
        var B = window.BSTelegram, c = B && B.crypt, dev;
        if (ytKB !== undefined) return ytKB;
        dev = c && fn(c, 'key') && fn(c, 'seal') && fn(c, 'open') ? ytDev() : '';
        ytKB = dev ? { c: c, k: c.key('bs-yt-key-v1|' + dev) } : null;
        return ytKB;
    }
    function ytKeyPut(key) {
        var box = ytKeyBox(), raw = key;
        try { if (box) raw = JSON.stringify(box.c.seal(box.k, key)); } catch (e) { raw = key; }
        lsSet(YT_KEY, raw);
        ytKR = raw; ytKV = key;
    }
    function ytKeyGet() {
        var raw = lsGet(YT_KEY) || '', box, val = '', o = null;
        if (!raw) return '';
        if (ytKR === raw) return ytKV;
        if (raw.charAt(0) === '{') {
            box = ytKeyBox();
            try { o = JSON.parse(raw); val = box ? box.c.open(box.k, o) : ''; } catch (e) { val = ''; }
            val = typeof val === 'string' && /^[\w.-]{20,200}$/.test(val) ? val : '';   // чужой телевизор, испорчено — ключа нет
            ytKR = raw; ytKV = val;
            return val;
        }
        if (!/^[\w.-]{20,200}$/.test(raw)) return '';
        ytKeyPut(raw);                                               // лежал открытым — запечатать
        return raw;
    }
    function ytHasKey() { return !!ytKeyGet(); }
    function ytLang() { var l = lsGet(YT_LANG); return YT_LANGS.indexOf(l) >= 0 ? l : 'uz'; }
    function ytOpt(key, list, def) { var v = lsGet(key); return v !== null && list.indexOf(v) >= 0 ? v : def; }
    function ytBufMode() { return ytOpt(YT_BUF, YT_BUFS, 'auto'); }
    function ytBufOf(s) { return s && s.buf > 0 ? s.buf : YT_VBUF; }
    function ytLeadOf(s) { return YT_ANS + ytBufOf(s); }
    function ytBufText(s) { var m = ytBufMode(); return m === 'auto' ? 'авто' + (s && s.translating ? ' (сейчас ' + Math.round(ytBufOf(s)) + ' с)' : '') : m + ' с'; }
    function ytDuckMode() { return ytOpt(YT_DUCK, YT_DUCKS, '10'); }
    function ytGain() { return +ytOpt(YT_GAIN, YT_GAINS, '200') / 100; }     // 200% — громкость голоса из пробы на ТВ
    function ytVoice() { return ytOpt(YT_VOICE, YT_VOICES, ''); }
    function ytAuto() { return lsGet(YT_AUTO) !== 'false'; }
    function ytNext(key, list, cur) { var v = list[(list.indexOf(cur) + 1) % list.length]; lsSet(key, v); return v; }
    /** Расход за сегодня: секунды отправленного звука и секунды голоса перевода. */
    function ytUse() {
        var u = null;
        try { u = JSON.parse(lsGet(YT_USE) || 'null'); } catch (e) { u = null; }
        if (!u || typeof u !== 'object' || u.d !== today()) return { d: today(), i: 0, o: 0, k: 0, q: 0, t: 0 };
        // i, o — секунды звука туда и голоса обратно (live); k — секунды видео, переведённые по ссылке, q — запросы, t — токены (link)
        return { d: u.d, i: Math.max(0, +u.i || 0), o: Math.max(0, +u.o || 0), k: Math.max(0, +u.k || 0), q: Math.max(0, +u.q || 0), t: Math.max(0, +u.t || 0) };
    }
    function ytUseAdd(i, o) { var u = ytUse(); if (!(i > 0) && !(o > 0)) return; u.i = Math.round((u.i + (+i || 0)) * 10) / 10; u.o = Math.round((u.o + (+o || 0)) * 10) / 10; lsSet(YT_USE, JSON.stringify(u)); }
    function ytUseText(u) {
        u = u || ytUse();
        if (ytMode() === 'link') return '≈ ' + Math.round((+u.k || 0) / 60) + ' мин видео переведено сегодня';   // цены этих моделей неизвестны — без $
        var usd = (u.i * YT_TOKENS_S * YT_USD_IN + u.o * YT_TOKENS_S * YT_USD_OUT) / 1e6;
        return '≈ ' + Math.round(u.i / 60) + ' мин · ≈$' + usd.toFixed(2) + ' сегодня';
    }
    /** Ключ из сообщения с телефона: без пробелов; чужой сервис (Groq gsk_, OpenRouter sk-or-) — 'other'; не похоже — ''. */
    function ytKeyFrom(text) {
        var k = String(text === null || text === undefined ? '' : text).replace(/\s+/g, '');
        if (/^gsk_|^sk-or-/.test(k)) return 'other';
        return /^[\w.-]{20,200}$/.test(k) ? k : '';       // ключи Google бывают с точками («AQ.…»), не только «AIza…»
    }
    /** История: [{ id, t, c, im, p позиция, d длина, l эфир, w когда }], новые первыми, не больше 100. */
    function ytHist() {
        var Y = yt(), v = null, o = [], i, x, seen = {};
        if (Y.hist) return Y.hist;
        try { v = JSON.parse(lsGet(YT_HIST) || '[]'); } catch (e) { v = null; }
        for (i = 0; isArr(v) && i < v.length && o.length < YT_HIST_MAX; i++) {
            x = v[i];
            if (!x || typeof x !== 'object' || !YT_ID.test(x.id || '') || seen.hasOwnProperty(x.id)) continue;
            seen[x.id] = 1;
            o.push({ id: x.id, t: ytClean(x.t, 140) || x.id, c: ytClean(x.c, 60), im: ytThumbOk(x.im) ? x.im : '', p: Math.max(0, +x.p || 0), d: Math.max(0, +x.d || 0), l: !!x.l, w: +x.w || 0 });
        }
        Y.hist = o;
        return o;
    }
    function ytHistSave() { var Y = yt(); if (Y.hist) lsSet(YT_HIST, JSON.stringify(Y.hist.slice(0, YT_HIST_MAX))); }
    function ytHistGet(id) { var h = ytHist(), i; for (i = 0; i < h.length; i++) if (h[i].id === id) return h[i]; return null; }
    /** Посмотрели: запись — в начало истории (позиция прежняя, пока плеер не сообщит новую). */
    function ytHistPut(it) {
        var h = ytHist(), old = ytHistGet(it.id), x;
        if (!YT_ID.test(it.id || '')) return null;
        if (old) h.splice(h.indexOf(old), 1);
        x = { id: it.id, t: ytClean(it.t, 140) || it.id, c: ytClean(it.c, 60), im: ytThumbOk(it.im) ? it.im : '', p: old ? old.p : 0, d: old ? old.d : Math.max(0, +it.d || 0), l: !!it.l, w: Date.now() };
        h.unshift(x);
        if (h.length > YT_HIST_MAX) h.length = YT_HIST_MAX;
        ytHistSave();
        return x;
    }
    function ytHistDel(id) { var h = ytHist(), x = ytHistGet(id); if (x) { h.splice(h.indexOf(x), 1); ytHistSave(); } }
    /** Запись, которую можно продолжить: не эфир, посмотрели больше 30 с и меньше 95%. */
    function ytResumeAt(x) { return x && !x.l && x.p > 30 && (!x.d || x.p < x.d * 0.95) ? x.p : 0; }
    function ytQs() { var v = null; try { v = JSON.parse(lsGet(YT_QS) || '[]'); } catch (e) { v = null; } return isArr(v) ? v.filter(function (x) { return typeof x === 'string' && !!x; }).slice(0, 6).map(function (x) { return ytClean(x, 100); }) : []; }
    function ytQsAdd(q) {
        var t = ytClean(q, 100), r;
        if (t.replace(/\s/g, '').length < 2) return;
        r = ytQs().filter(function (x) { return x.toLowerCase() !== t.toLowerCase(); });
        r.unshift(t);
        lsSet(YT_QS, JSON.stringify(r.slice(0, 6)));
    }

    /* --- плашка поверх видео и экрана: только текст --- */
    function ytEm() { var w = window.innerWidth || 0, h = window.innerHeight || 0; return w > 0 && h > 0 ? Math.round(Math.min(w / 120, h / 67.5) * 100) / 100 : 16; }
    function ytSay(text, keep) {
        var Y = yt(), el = Y.sayEl;
        ytCss();
        if (!el) el = Y.sayEl = div('bs-yt-say');
        el.style.fontSize = Math.round(ytEm() * 18) / 10 + 'px';   // 1.8em экрана: 28,8 px при 1920, 19,2 px при 1280
        if (el.textContent !== text) el.textContent = text;
        if (!el.parentNode && document.body) document.body.appendChild(el);
        clearTimeout(Y.sayT); Y.sayT = 0;
        if (!keep) Y.sayT = setTimeout(ytSayHide, 6000);
    }
    function ytSayHide() { var Y = yt(), el = Y.sayEl; clearTimeout(Y.sayT); Y.sayT = 0; if (el && el.parentNode) el.parentNode.removeChild(el); }

    /* --- перевод: голос (WebAudio) --- */
    function ytVideo() { try { return Lampa.PlayerVideo.video(); } catch (e) { return null; } }
    function ytBus() {
        var Y = yt(), gain, lim;
        if (Y.bus) return Y.bus;
        try {
            gain = Y.ac.createGain(); lim = Y.ac.createDynamicsCompressor();
            gain.gain.value = ytGain();
            lim.threshold.value = -6; lim.knee.value = 6; lim.ratio.value = 12; lim.attack.value = 0.003; lim.release.value = 0.15;
            gain.connect(lim); lim.connect(Y.ac.destination);
            Y.bus = gain; Y.busGain = gain;
        } catch (e) { Y.bus = Y.ac.destination; Y.busGain = null; }
        return Y.bus;
    }
    /** Оригинал тише, пока говорит перевод: 10% или 30%; «не приглушать» — не трогаем. */
    function ytDuck(s) {
        var mode = ytDuckMode(), v, lv, org;
        if (s.duck || mode === 'off') return;
        v = ytVideo(); if (!v) return;
        // мост YouTube ядра громкость только принимает (volume без чтения) — прежняя громкость из настройки плеера
        org = typeof v.volume === 'number' ? v.volume : s.link ? ytPlayerVol() : null;
        if (org === null) return;                                   // плеер Samsung (AVPlay): громкости у него нет
        lv = mode === '30' ? 0.3 : 0.1;
        try { s.duck = { original: org, level: lv }; v.volume = lv; } catch (e) { s.duck = null; }
        if (!s.link) { try { if (Lampa.PlayerVideo.volume) Lampa.PlayerVideo.volume(lv); } catch (e2) {} }   // по ссылке — не пишем в настройку плеера
    }
    function ytPlayerVol() { var v = NaN; try { v = parseFloat(Lampa.Storage.get('player_volume', '1')); } catch (e) {} return v >= 0 && v <= 1 ? v : 1; }
    function ytUnduck(s) {
        var d = s.duck, v;
        clearTimeout(s.duckTimer); s.duckTimer = 0; clearTimeout(s.duckIn); s.duckIn = 0;
        if (!d) return;
        s.duck = null; v = ytVideo();
        try { if (v) v.volume = d.original; } catch (e) {}
        if (!s.link) { try { if (Lampa.PlayerVideo.volume) Lampa.PlayerVideo.volume(d.original); } catch (e2) {} }
    }
    /** Пауза видео: очередь голоса не выбрасываем (в ней до YT_LEAD секунд уже готового перевода), а останавливаем
     *  звуковой контекст; видео пошло — голос продолжает с того же места. Нет suspend — как раньше, очередь сбрасываем. */
    function ytHold(s, on) {
        var ac = yt().ac;
        if (on) {
            if (s.held) return;                                     // suspend и resume — не сразу: по state не судим
            if (ac && ac.suspend && ac.state !== 'closed') { try { ac.suspend(); s.held = true; ytUnduck(s); return; } catch (e) {} }
            ytVoiceOff(s); return;
        }
        if (!s.held) return;
        s.held = false;
        try { if (ac && ac.resume) ac.resume(); } catch (e2) {}
        if (s.voices.length) ytDuck(s);
    }
    function ytVoiceOff(s) {
        var l = s.voices, i;
        s.voices = []; s.voiceEnd = 0;
        for (i = 0; i < l.length; i++) { l[i].onended = null; try { l[i].stop(); } catch (e) {} try { l[i].disconnect(); } catch (e2) {} }
        ytUnduck(s);
    }
    /** Кусок голоса перевода (PCM 24 кГц): ставим встык за предыдущим; отстали — чуть быстрее, сильно отстали — с чистого листа. */
    function ytVoiceIn(s, pcm) {
        var Y = yt(), ac = Y.ac, now, backlog, speed, ab, out, i, node, at, buf;
        if (Y.ses !== s || !ac || !pcm.length) return;
        if ((s.pausedNow && !s.held) || ac.state === 'closed') return;   // пауза: очередь стоит (контекст приостановлен), голос копим
        now = ac.currentTime; backlog = s.voiceEnd - now;
        buf = ytBufOf(s);
        if (backlog > buf + 15) { ytVoiceOff(s); backlog = 0; }
        // очередь опустела, хотя голос шёл (не начало и не перемотка): связь не успевает — в «авто» запас больше
        if (backlog <= 0 && s.voiceEnd > 0 && !s.pausedNow) {
            s.dry = (s.dry || 0) + 1;
            if (s.bufAuto && buf < YT_BUF_MAX) { buf = s.buf = Math.min(YT_BUF_MAX, buf + 2); log('yt: голос прервался — запас ' + buf + ' с'); }
        }
        // запас держим около buf: накопилось лишнее — чуть быстрее (иначе голос отстаёт от картинки), запас тает — чуть медленнее
        speed = backlog > buf + 6 ? 1.2 : backlog > buf + 3 ? 1.1 : backlog > buf + 1 ? 1.05 : backlog > 0 && backlog < buf / 2 ? 0.94 : 1;
        try {
            ab = ac.createBuffer(1, pcm.length, 24000); out = ab.getChannelData(0);
            for (i = 0; i < pcm.length; i++) out[i] = pcm[i] / 32768;
            node = ac.createBufferSource(); node.buffer = ab; node.connect(ytBus());
            at = backlog > 0 ? s.voiceEnd : now + buf;           // очередь пуста (начало, после перемотки, обрыв) — сначала копим запас
            node.playbackRate.value = speed; node.start(at);
            s.voiceEnd = at + ab.duration / speed; s.voiceSeconds += ab.duration;
            s.voices.push(node);
            node.onended = function () { var k = s.voices.indexOf(node); if (k >= 0) s.voices.splice(k, 1); try { node.disconnect(); } catch (e) {} };
            // оригинал приглушаем, когда голос зазвучит, а не когда пришёл; таймер один — куски идут каждые 0,25 с
            if (s.duck || s.duckIn) { if (s.duck) ytDuck(s); }
            else if (at - now > 0.5) s.duckIn = setTimeout(function () { s.duckIn = 0; if (yt().ses === s && s.voices.length && !s.pausedNow) ytDuck(s); }, (at - now) * 1000);
            else ytDuck(s);
            clearTimeout(s.duckTimer);
            s.duckTimer = setTimeout(function () { if (yt().ses === s) ytUnduck(s); }, (s.voiceEnd - now) * 1000 + 6000);
            if (!s.played) { s.played = 1; ytSay('Перевод идёт: ' + YT_LANG_NAME[s.language] + '. Настройки — кнопка «Перевод» в плеере (на пульте: зелёная — выключить, жёлтая — язык).'); }
        } catch (e) { log('yt: голос', e && e.message); }
    }

    /* --- перевод: Gemini Live Translate (WebSocket) --- */
    function ytSockOff(s) {
        var ws = s.socket;
        s.socket = null; s.ready = false; s.sleep = false;
        clearTimeout(s.retryT); clearTimeout(s.setupT); s.retryT = s.setupT = 0;
        if (ws) { ws.onopen = ws.onclose = ws.onerror = ws.onmessage = null; try { ws.close(); } catch (e) {} }
    }
    /** Связь оборвалась (не отказ Google): та же модель и голос, паузы 0–1–2–4–8–15 с, до минуты; потом — стоп. */
    function ytRetry(s) {
        var now = Date.now(), wait;
        if (yt().ses !== s || !s.translating) return;
        ytSockOff(s);
        if (s.readyAt && now - s.readyAt > 30000) s.retryN = 0;      // до обрыва работало — считаем заново
        s.readyAt = 0;
        if (s.retryN >= 8) { ytFail(s, 'Связь с Google прервана.'); return; }
        wait = YT_RETRY[Math.min(s.retryN, YT_RETRY.length - 1)]; s.retryN++;
        if (!wait) { ytConnect(s); return; }
        ytSay('Перевод: связь прервалась, подключаемся снова…', true);
        s.retryT = setTimeout(function () { s.retryT = 0; if (yt().ses === s && s.translating) ytConnect(s); }, wait);
    }
    /** Видео на паузе, а связь закрылась: Google сам рвёт сеанс через 120 с без звука от нас (код 1008, без goAway).
     *  Не переподключаемся по кругу, пока видео стоит, — поднимем связь, когда оно пойдёт (ytTick). */
    function ytSleep(s) { ytSockOff(s); s.sleep = true; s.retryN = 0; log('yt: пауза — связь с Gemini отпущена'); }
    function ytFail(s, text) { log('yt: перевод остановлен', text); ytTransOff(s, text); }
    function ytConnect(s) {
        var key = ytKeyGet(), now = Date.now(), ws, ready = false, voice = s.voiceOff ? '' : ytVoice();
        if (!key) { ytSay('Перевод не подключён. Откройте «YouTube» и нажмите «Перевод» вверху.'); return; }
        ytSockOff(s);
        s.reconnects = s.reconnects.filter(function (t) { return now - t < 60000; });
        if (s.reconnects.length >= 12) { ytFail(s, 'Связь с Google прервана.'); return; }
        s.reconnects.push(now);
        try { ws = new WebSocket('wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent?key=' + encodeURIComponent(key)); }
        catch (e) { ytFail(s, 'Не удалось открыть соединение с Google.'); return; }
        s.socket = ws; ws.binaryType = 'arraybuffer';
        s.setupT = setTimeout(function () { s.setupT = 0; if (s.socket === ws && !ready) { log('yt: Gemini не ответил'); ytRetry(s); } }, 12000);
        /** Соединение не поднялось: сначала без выбранного голоса (его могли не принять), потом следующая модель. */
        function next() {
            if (voice) { s.voiceOff = true; s.reconnects.pop(); ytConnect(s); return true; }
            if (s.modelIndex < YT_MODELS.length - 1) { s.modelIndex++; s.voiceOff = false; s.reconnects.pop(); ytConnect(s); return true; }
            return false;
        }
        ws.onopen = function () {
            var gc = { responseModalities: ['AUDIO'], translationConfig: { targetLanguageCode: s.language, echoTargetLanguage: false } };
            if (s.socket !== ws) return;
            if (voice) gc.speechConfig = { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } };
            try { ws.send(JSON.stringify({ setup: { model: YT_MODELS[s.modelIndex], generationConfig: gc } })); } catch (e) {}
        };
        ws.onerror = ws.onclose = function (ev) {
            var why = ev && typeof ev.reason === 'string' ? ev.reason.slice(0, 300) : '', code = ev && +ev.code || 0, said;
            if (s.socket !== ws) return;
            said = !!why || code === 1007 || code === 1008 || code === 1011;      // закрыл сам Google, а не сеть
            log('yt: соединение закрыто', (ev && ev.code) + ' ' + ytClean(why, 120));
            if (/quota|exceeded|resource.?exhausted|billing/i.test(why)) return ytFail(s, 'Google ограничил квоту. Проверьте проект в Google AI Studio.');
            if (/api.?key|unauthenticated|not valid/i.test(why)) return ytFail(s, 'Google не принял ключ Gemini.');
            if (/permission|denied|not allowed|unsupported.*location/i.test(why)) return ytFail(s, 'Google не разрешил доступ к модели перевода.');
            if (ready && s.pausedNow) { ytSleep(s); return; }
            if (ready || !said) { ytRetry(s); return; }
            if (next()) return;
            ytFail(s, 'Связь с Google прервана.' + (why ? ' Ответ: ' + ytClean(why, 120) : ''));
        };
        ws.onmessage = function (event) {
            var m, sc, parts, i, d, raw, bytes, j, msg;
            if (s.socket !== ws) return;
            try {
                m = JSON.parse(typeof event.data === 'string' ? event.data : new TextDecoder().decode(event.data));
                if (m.error) {
                    msg = ytClean(m.error.message || m.error.status || 'ошибка', 140);
                    if (!ready && voice && /voice/i.test(msg) && next()) return;
                    ytFail(s, 'Google: ' + msg); return;
                }
                if (m.goAway && ready) { if (s.pausedNow) ytSleep(s); else ytConnect(s); return; }
                if (m.setupComplete && !ready) {
                    ready = true; s.ready = true; s.readyAt = Date.now(); s.streamPos = null;
                    clearTimeout(s.setupT); s.setupT = 0;
                    log('yt: Gemini готов', YT_MODELS[s.modelIndex] + ' ' + s.language);
                    if (!s.played) ytSay('Перевод подключён: ' + YT_LANG_NAME[s.language] + '. Голос начнётся через несколько секунд — копим запас, чтобы он не прерывался.');
                }
                sc = m.serverContent; parts = (sc && sc.modelTurn && sc.modelTurn.parts) || [];
                for (i = 0; i < parts.length; i++) {
                    d = parts[i].inlineData;
                    if (!d || typeof d.data !== 'string' || !/^audio\/pcm/i.test(d.mimeType || '') || d.data.length > 1280000) continue;
                    raw = atob(d.data); if (!raw.length || raw.length % 2) continue;
                    bytes = new Uint8Array(raw.length);
                    for (j = 0; j < raw.length; j++) bytes[j] = raw.charCodeAt(j);
                    s.received++;
                    ytVoiceIn(s, new Int16Array(bytes.buffer));
                }
            } catch (e) { /* один плохой кадр не должен рвать сеанс */ }
        };
    }
    function ytSendPcm(s, pcm) {
        var bytes = new Uint8Array(pcm.buffer), i;
        for (i = 0; i < bytes.length; i += 3200) {                  // 3200 байт = 0,1 с (16 кГц, 16 бит, моно)
            s.socket.send(JSON.stringify({ realtimeInput: { audio: { mimeType: 'audio/pcm;rate=16000', data: btoa(String.fromCharCode.apply(null, bytes.subarray(i, i + 3200))) } } }));
        }
    }

    /* --- перевод: звук ролика (отдельная дорожка HLS) --- */
    function ytListLoad(s, cb) {
        if (s.listH) return;
        s.listH = ytXhr('GET', s.audioUrl, null, '', YT_NET_MS, function (err, text) {
            var list;
            s.listH = null; s.listAt = Date.now();
            if (yt().ses !== s) return;
            if (err) { s.listErrors++; if (cb) cb(err); return; }
            list = ytPlaylist(text, s.audioUrl);
            if (!list.length) { if (cb) cb('пустой плейлист'); return; }
            s.segs = ytSegTimes(list, s.live, s);
            if (cb) cb(null);
        });
    }
    function ytSegAt(s, t) {
        var i, g;
        for (i = 0; i < s.segs.length; i++) { g = s.segs[i]; if (t >= g.start - 0.001 && t < g.end - 0.001) return g; }
        return null;
    }
    function ytSegLoad(s, seg) {
        var epoch = s.epoch, t0 = Date.now(), ac = yt().ac;
        if (s.loading !== null || (s.next && s.next.seq === seg.seq) || (s.decoded && s.decoded.seq === seg.seq) || !ac) return;
        s.loading = seg.seq;
        function done(item) {
            if (yt().ses !== s || s.epoch !== epoch) return;
            s.loading = null;
            if (item) s.next = item; else { s.skipped++; s.badSeq = seg.seq; }
        }
        s.segH = ytXhr('GET', seg.url, null, 'arraybuffer', YT_NET_MS, function (err, buf) {
            s.segH = null;
            if (yt().ses !== s || s.epoch !== epoch) return;
            if (err || !buf) return done(null);
            s.bytes += buf.byteLength;
            try {
                ac.decodeAudioData(buf, function (ab) {
                    s.decodeMs = Date.now() - t0;
                    done({ seq: seg.seq, start: seg.start, end: Math.min(seg.end, seg.start + ab.duration), segEnd: seg.end, audio: ab });
                }, function () { done(null); });
            } catch (e) { done(null); }
        });
    }
    /** Время плеера на шкале звука. Эфир: плеер начинает примерно за 3 куска до конца списка, дальше идём по его часам. */
    function ytMediaNow(s) {
        var v = ytVideo(), t, last;
        if (!v) return null;
        t = +v.currentTime || 0;
        if (!s.live) return t;
        if (s.liveAnchor == null) {
            if (!s.segs.length || t <= 0) return null;
            last = s.segs[s.segs.length - 1];
            s.liveAnchor = Math.max(0, last.end - 3 * s.segDur) - t;
        }
        return s.liveAnchor + t;
    }
    function ytPumpReset(s) { s.streamPos = null; s.decoded = null; s.next = null; s.epoch++; s.loading = null; if (s.segH) { s.segH.stop(); s.segH = null; } }
    /** Встать на время плеера. Кусок под этим временем уже готов или качается — оставляем его (иначе медленная
     *  загрузка перезапускалась бы каждую секунду и перевод не начался бы никогда); нет — с чистого листа.
     *  Перемотка (прыжок больше 6 с) — старый голос замолкает. */
    function ytPumpTo(s, now) {
        var p = Math.max(now - 0.2, 0), seg = ytSegAt(s, p), q = seg ? seg.seq : null, prev = s.streamPos;
        if (s.jumped) { s.jumped = false; if (prev != null) { log('yt: перемотка — голос заново', Math.round(now)); ytVoiceOff(s); ytHold(s, false); } }   // отставание подачи голос не сбрасывает
        if (q !== null && ((s.decoded && s.decoded.seq === q) || (s.next && s.next.seq === q) || s.loading === q)) {
            if (s.decoded && s.decoded.seq !== q) s.decoded = null;
            s.streamPos = p; return;
        }
        ytPumpReset(s); s.streamPos = p;
    }
    /** Отправка звука в Gemini с опережением YT_LEAD: за один шаг — не больше 1,2 с звука кусками по YT_CHUNK. */
    function ytPump(s) {
        var now, target, room, budget = 1.2, d, seg, from, to, count, audio, rate, step, width, channels, pcm, c, i, k, j, pos, val, used, p, nx;
        if (yt().ses !== s || !s.translating || !s.ready || !s.socket || s.socket.readyState !== 1 || s.pausedNow) return;
        now = ytMediaNow(s); if (now == null) return;
        if (s.live && s.segs.length) {                              // эфир: впереди плеера звука столько, сколько эфир успел отдать
            room = Math.max(1, Math.floor((s.segs[s.segs.length - 1].end - now - 1 - YT_ANS) * 2) / 2);
            if (ytBufOf(s) > room) { s.buf = room; log('yt: эфир — запас ' + room + ' с'); }
        }
        target = now + ytLeadOf(s);
        if (s.jumped || s.streamPos == null || s.streamPos < now - 1 || s.streamPos > target + 6) ytPumpTo(s, now);   // начало, перемотка, отставание
        while (budget > 0 && s.streamPos < target) {
            d = s.decoded;
            if (!d || s.streamPos >= d.end - 1 / 16000 || s.streamPos < d.start - 0.05) {
                // звук куска после декодирования бывает короче, чем в плейлисте: идём к началу следующего куска,
                // иначе подача застревала на этом месте на несколько секунд (на ТВ — каждые 10–15 с)
                if (d && s.streamPos >= d.end - 1 / 16000 && d.segEnd > s.streamPos) s.streamPos = d.segEnd;
                s.decoded = null;
                if (s.next && s.streamPos >= s.next.start - 0.05 && s.streamPos < s.next.end) { s.decoded = s.next; s.next = null; continue; }
                seg = ytSegAt(s, s.streamPos);
                if (!seg) { if (s.live && Date.now() - s.listAt > 2500) ytListLoad(s); return; }
                if (s.badSeq === seg.seq) { s.streamPos = seg.end; s.badSeq = null; continue; }
                if (s.next && s.next.seq !== seg.seq) s.next = null;
                ytSegLoad(s, seg); return;
            }
            from = Math.max(s.streamPos, d.start); to = Math.min(from + YT_CHUNK, d.end, target);
            count = Math.floor((to - from) * 16000);
            if (count <= 0) { if (to >= d.end - 1 / 16000) { s.streamPos = d.end; s.decoded = null; continue; } return; }
            audio = d.audio; rate = audio.sampleRate; step = rate / 16000; width = Math.max(1, Math.round(step));
            channels = []; pcm = new Int16Array(count);
            for (c = 0; c < audio.numberOfChannels; c++) channels.push(audio.getChannelData(c));
            for (i = 0; i < count; i++) {
                pos = Math.floor((from - d.start) * rate + i * step); val = 0; used = 0;
                for (k = 0; k < width; k++) {
                    p = pos + k; if (p >= audio.length) break;
                    for (j = 0; j < channels.length; j++) val += channels[j][p];
                    used += channels.length;
                }
                pcm[i] = used ? Math.round(Math.max(-1, Math.min(1, val / used)) * 32767) : 0;
            }
            try { ytSendPcm(s, pcm); } catch (e) { log('yt: отправка', e && e.message); return; }
            s.sent++; s.sentSeconds += count / 16000; s.streamPos = from + count / 16000; budget -= count / 16000;
        }
        if (s.decoded && !s.next && s.loading === null && s.decoded.end - s.streamPos < 4) {   // следующий кусок — заранее
            nx = ytSegAt(s, s.decoded.end + 0.01);
            if (nx) ytSegLoad(s, nx); else if (s.live && Date.now() - s.listAt > 2500) ytListLoad(s);
        }
    }
    /** 5 раз в секунду: пауза (время плеера не идёт) — голос молчит; позиция — в историю; расход — в память. */
    function ytTick(s) {
        var v, t, nowMs = Date.now(), paused, dur;
        if (yt().ses !== s) return;
        v = ytVideo();
        if (!v) { if (nowMs - s.created > 15000) ytEnd('Плеер закрыт.'); return; }
        t = +v.currentTime || 0;
        if (s.lastT >= 0 && Math.abs(t - s.lastT) > 2) s.jumped = true;   // перемотка: время плеера прыгнуло
        if (t !== s.lastT) { s.lastT = t; s.lastTAt = nowMs; }
        paused = s.link ? ylPaused(s, v, nowMs) : nowMs - s.lastTAt > 900;
        if (paused !== s.pausedNow) {
            s.pausedNow = paused;
            if (s.translating) { if (s.link) ylHold(s, paused); else ytHold(s, paused); }
            if (!paused && s.sleep && s.translating) { ytSay('Перевод: подключаемся снова…', true); ytConnect(s); }   // после долгой паузы
        }
        if (s.resume && !paused && t > 0) ytResume(s, t);            // «Продолжить просмотр»: видео пошло — на своё место, один раз
        if (!s.live && t > 0 && nowMs - s.histAt > 5000) {
            s.histAt = nowMs; dur = +v.duration;
            if (s.rec) { s.rec.p = Math.round(t); if (dur > 0 && isFinite(dur)) s.rec.d = Math.round(dur); s.histDirty = true; }
        }
        if (nowMs - s.saveAt > 15000) ytSesSave(s);
        if (s.live && s.audioUrl && nowMs - s.listAt > 4000) ytListLoad(s);
        if (s.live && s.liveAnchor == null && !paused && t > 0) ytMediaNow(s);   // привязка эфира — сразу, пока плеер у края
        // плеер сам возвращает громкость (смена качества, буферизация) — пока голос звучит, держим приглушение
        if (s.duck && !s.held && typeof v.volume === 'number' && Math.abs(v.volume - s.duck.level) > 0.01) { try { v.volume = s.duck.level; } catch (e) {} }
        if (s.translating) { if (s.link) ylTick(s, v); else ytPump(s); }
    }
    function ytResume(s, t) {
        var to = s.resume;
        s.resume = 0;
        if (to > t + 10) { try { if (fn(Lampa.PlayerVideo, 'to')) Lampa.PlayerVideo.to(to); } catch (e) {} }
    }
    function ytSesSave(s) {
        s.saveAt = Date.now();
        if (s.histDirty) { s.histDirty = false; ytHistSave(); }
        ytUseAdd(s.sentSeconds - s.useIn, s.voiceSeconds - s.useOut);
        s.useIn = s.sentSeconds; s.useOut = s.voiceSeconds;
        if (s.lk) ylUseSave(s);
    }

    /* --- перевод: управление --- */
    function ytTransOn(s) {
        var Y = yt(), AC;
        if (s && s.link) return ylOn(s);                           // по ссылке — 77-youtube-link.js
        if (!s || s.translating) return;
        if (!s.audioUrl) { ytSay(s.audioWait ? 'Звуковая дорожка ещё загружается — попробуйте через пару секунд.' : 'У этого видео нет отдельной звуковой дорожки — перевод недоступен.'); return; }
        if (!ytHasKey()) { ytSay('Перевод не подключён. Откройте «YouTube» и нажмите «Перевод» вверху.'); return; }
        try {
            AC = window.AudioContext || window.webkitAudioContext;
            if (!Y.ac) { Y.ac = new AC(); Y.bus = null; Y.busGain = null; }
            if (Y.ac.resume) Y.ac.resume();
        } catch (e) { ytSay('Звук перевода на этом телевизоре недоступен.'); return; }
        s.translating = true; s.language = ytLang(); s.modelIndex = 0; s.voiceOff = false; s.reconnects = []; s.retryN = 0; s.readyAt = 0; s.played = 0;
        s.bufAuto = ytBufMode() === 'auto'; s.buf = s.bufAuto ? YT_VBUF : +ytBufMode(); s.dry = 0;
        ytSay('Перевод: подключаемся…', true);
        ytConnect(s);
    }
    function ytTransOff(s, text) {
        if (!s) return;
        if (s.link) return ylOff(s, text);
        s.translating = false; s.held = false; ytSockOff(s); ytVoiceOff(s);
        ytPumpReset(s);
        ytSay(text || 'Перевод выключен. Включить — кнопка «Перевод» в плеере или зелёная на пульте.');
    }
    /** Язык, голос сменили на ходу — переподключиться с новыми. */
    function ytTransRestart(s, text) {
        if (s && s.link) return ylRestart(s, text);
        if (!s || !s.translating) { if (text) ytSay(text); return; }
        ytVoiceOff(s); s.language = ytLang(); s.played = 0; s.reconnects = []; s.voiceOff = false; s.modelIndex = 0;
        ytSay(text + '…', true);
        ytConnect(s);
    }
    /** Конец сеанса: всё остановить и отпустить — таймер, запросы, соединение, голос, громкость, слушатели, звуковой контекст. */
    function ytEnd(text) {
        var Y = yt(), s = Y.ses, ac = Y.ac;
        Y.menu = false;                                             // ядро закрывает Select без onBack
        if (!s) return;
        Y.ses = null;
        clearInterval(s.timer); clearTimeout(Y.menuT); Y.menuT = 0;
        if (s.masterH) s.masterH.stop();
        if (s.listH) s.listH.stop();
        if (s.segH) s.segH.stop();
        s.masterH = s.listH = s.segH = null;
        ytSockOff(s); ytVoiceOff(s);
        s.decoded = null; s.next = null; s.segs = [];
        ytSesSave(s); ytHistSave();
        ylEnd(s);
        try { window.removeEventListener('keydown', ytKey, true); } catch (e) {}
        try { Lampa.Player.listener.remove('destroy', ytOnDestroy); } catch (e2) {}
        ytPanelOff();
        Y.ac = null; Y.bus = null; Y.busGain = null;
        ytInnerOff();
        if (ac) { try { ac.close(); } catch (e3) {} }
        if (text) ytSay(text); else ytSayHide();
        log('yt: сеанс закрыт', text || '');
        if (Y.screen) Y.screen.refresh();
    }
    function ytOnDestroy() { ytEnd(); }
    /** Кнопка «Перевод» в панели плеера — пока идёт наше видео: настройки и включение без цветных кнопок пульта. */
    function ytPanelOff() {
        var l, i;
        try { l = document.querySelectorAll('.bs-btn-yt'); for (i = l.length - 1; i >= 0; i--) if (l[i].parentNode && l[i].parentNode.parentNode) l[i].parentNode.parentNode.removeChild(l[i].parentNode); } catch (e) {}
    }
    function ytPanelOn() {
        var p, box, wrap, btn;
        try {
            if (!window.$ || !Lampa.PlayerPanel || !fn(Lampa.PlayerPanel, 'render')) return;
            p = Lampa.PlayerPanel.render(); p = p && p[0] ? p[0] : p;
            box = p && p.querySelector ? p.querySelector('.player-panel__right') : null;
            if (!box || box.querySelector('.bs-btn-yt')) return;
            wrap = document.createElement('div'); wrap.className = 'player-panel__box-buttons';
            btn = document.createElement('div'); btn.className = 'button selector bs-panel-btn bs-btn-yt';
            btn.style.cssText = 'padding:0 .8em;width:auto;font-size:1.1em';   // ≥24 px при 1920
            btn.textContent = 'Перевод';
            wrap.appendChild(btn); box.insertBefore(wrap, box.firstChild);
            window.$(btn).on('hover:enter', function () { if (yt().ses) ytMenu(false); });
        } catch (e) { log('yt: кнопка плеера', e && e.message); }
    }
    function ytSession(info, card, o) {
        var Y = yt(), s;
        ytEnd();
        s = { created: Date.now(), id: card.id, live: !!info.live, link: !!info.link, lk: null, hls: info.hls, audioUrl: '', audioWait: true, segs: [], seq0: null, segDur: 5, liveAnchor: null,
            listAt: 0, listErrors: 0, listH: null, segH: null, masterH: null, translating: false, ready: false, socket: null, reconnects: [], modelIndex: 0, voiceOff: false, language: ytLang(),
            streamPos: null, decoded: null, next: null, loading: null, epoch: 0, badSeq: null, sent: 0, sentSeconds: 0, received: 0, skipped: 0, bytes: 0, decodeMs: 0,
            voices: [], voiceEnd: 0, voiceSeconds: 0, played: 0, duck: null, duckTimer: 0, lastT: -1, lastTAt: Date.now(), pausedNow: false,
            resume: info.live ? 0 : +o.pos || 0, rec: o.rec || null, histAt: Date.now(), histDirty: false, saveAt: Date.now(), useIn: 0, useOut: 0, timer: 0 };
        Y.ses = s;
        try { window.addEventListener('keydown', ytKey, true); } catch (e) {}
        try { Lampa.Player.listener.follow('destroy', ytOnDestroy); } catch (e2) {}
        ytPanelOn();
        s.timer = setInterval(function () { ytTick(s); }, 200);
        if (s.link) {                                               // по ссылке: потока и звуковой дорожки нет — сразу перевод
            s.audioWait = false;
            if (ytHasKey() && ytAuto()) ytTransOn(s);
            else if (ytHasKey() && !s.live) ytSay('Видео идёт без перевода. Включить — кнопка «Перевод» в плеере или зелёная на пульте.');
            return s;
        }
        function onMaster(err, master) {
            s.masterH = null;
            if (yt().ses !== s) return;
            s.audioWait = false;
            if (!err) s.audioUrl = ytAudioUri(master, info.hls);
            if (err || !s.audioUrl) { if (ytHasKey() && ytAuto()) ytSay(err ? 'Не удалось прочитать поток — видео идёт без перевода.' : 'У этого видео нет отдельной звуковой дорожки — перевод недоступен.'); return; }
            s.audioWait = true;
            ytListLoad(s, function (e) {
                s.audioWait = false;
                if (e) { s.audioUrl = ''; if (ytHasKey() && ytAuto()) ytSay('Звуковая дорожка недоступна — видео идёт без перевода.'); return; }
                if (ytHasKey() && ytAuto()) ytTransOn(s);
                else if (ytHasKey()) ytSay('Видео идёт без перевода. Включить — кнопка «Перевод» в плеере или зелёная на пульте.');
            });
        }
        if (typeof info.master === 'string') onMaster('', info.master);          // плейлист уже прочитан при запуске
        else s.masterH = ytXhr('GET', info.hls, null, '', YT_NET_MS, onMaster);
        return s;
    }
    /** ОК на карточке: поток → плеер Lampa → сеанс перевода. Новое нажатие отменяет прежний запрос. */
    function ytPlay(card, o) {
        var Y = yt(), id = card && card.id, my;
        o = o || {};
        if (!YT_ID.test(id || '') || !ytAvail()) return;
        ytPlayCancel();
        if (ytMode() === 'link') return ytPlayLink(card, o);
        my = Y.opening = { dead: false, h: null };
        ytSay('YouTube: получаем видео…', true);
        my.h = ytStream(id, function (err, info) {
            if (my.dead || Y.opening !== my) return;
            if (err) { Y.opening = null; ytSay(err); return; }
            // главный плейлист нужен и плееру (свой список качеств), и переводу (звуковая дорожка) — берём один раз
            my.h = ytXhr('GET', info.hls, null, '', YT_NET_MS, function (e2, master) {
                var url = info.hls, pick = '', data;
                if (my.dead || Y.opening !== my) return;
                Y.opening = null;
                ytSayHide();
                ytEnd();                                               // прежний сеанс закрываем до подмены плеера
                if (!e2 && typeof master === 'string') {
                    info.master = master;
                    if (ytInnerCan()) pick = ytMasterPick(master, info.hls, lsGet(YT_Q) !== 'auto');
                }
                data = { url: url, title: card.t || info.title, bs_yt: id };
                if (pick && ytInnerOn()) {
                    try { Y.blob = URL.createObjectURL(new Blob([pick], { type: 'application/vnd.apple.mpegurl' })); data.url = Y.blob + '#.m3u8'; data.hls_type = 'hlsjs'; }
                    catch (e3) { ytInnerOff(); data.url = url; }
                }
                try {
                    Lampa.Player.play(data);
                    if (fn(Lampa.Player, 'playlist')) Lampa.Player.playlist([]);
                } catch (e) { ytInnerOff(); log('yt: плеер', e && e.message); ytSay('Не удалось включить видео'); return; }
                o.rec = ytHistPut({ id: id, t: card.t || info.title, c: card.c || info.channel, im: card.im, d: card.d, l: info.live });
                ytSession(info, card, o);
            });
        });
    }
    /** По ссылке: видео играет плеер YouTube ядра (мост youtube.html, как «Караоке»); потока у нас нет, youtubei/v1/player
     *  не спрашиваем. Эфир узнаём по карточке (значок LIVE) или по истории. */
    function ytPlayLink(card, o) {
        var id = card.id, data = { url: 'https://www.youtube.com/watch?v=' + id, youtube: true, title: card.t || id, bs_yt: id };
        ytSayHide();
        ytEnd();
        try {
            Lampa.Player.play(data);
            if (fn(Lampa.Player, 'playlist')) Lampa.Player.playlist([]);
        } catch (e) { log('yt: плеер', e && e.message); ytSay('Не удалось включить видео'); return; }
        o.rec = ytHistPut({ id: id, t: card.t, c: card.c, im: card.im, d: card.d, l: !!card.l });
        ytSession({ link: true, live: !!card.l }, card, o);
    }
    function ytPlayCancel() { var Y = yt(), p = Y.opening; Y.opening = null; if (p) { p.dead = true; if (p.h) p.h.stop(); ytSayHide(); } }
    /** Цветные кнопки, пока идёт наше видео: зелёная — перевод вкл/выкл, жёлтая — язык, красная — стоп, синяя — настройки. */
    function ytKey(e) {
        var Y = yt(), s = Y.ses, c = e && e.keyCode, open = false;
        if (!s || !e || (c !== 403 && c !== 404 && c !== 405 && c !== 406)) return;
        try { open = !!Lampa.Player.opened(); } catch (x) { open = false; }
        if (!open) return;
        try { e.preventDefault(); e.stopImmediatePropagation(); } catch (x2) {}
        if (e.repeat) return;                                       // удержание кнопки — не наше и не чужое
        if (Y.menu) return;                                         // открыты настройки перевода — там выбирают пультом
        if (c === 404) { if (s.translating) ytTransOff(s); else ytTransOn(s); }
        else if (c === 403) { if (s.translating) ytTransOff(s, 'Перевод остановлен. Включить — кнопка «Перевод» в плеере или зелёная на пульте.'); }
        else if (c === 405) { ytNext(YT_LANG, YT_LANGS, ytLang()); ytTransRestart(s, 'Язык перевода: ' + YT_LANG_NAME[ytLang()]); }
        else ytMenu(false);
    }
    /** Настройки перевода (синяя кнопка в плеере, «Перевод» на экране): ОК на строке — следующее значение. Подписи — свои
     *  постоянные строки (в Lampa.Select они идут как HTML — чужого текста здесь нет). */
    function ytMenu(full, onPair, at) {
        var Y = yt(), prev = 'content', items = [], s = Y.ses, has = ytHasKey(), i, link = s ? !!s.link : ytMode() === 'link';
        try { prev = Lampa.Controller.enabled().name || 'content'; } catch (e) {}
        if (prev === 'select') return;
        function back() {
            var b;
            Y.menu = false;
            try { Lampa.Controller.toggle(prev); } catch (e) {}
            try { b = prev === 'player_panel' ? document.querySelector('.bs-btn-yt') : null; if (b) Lampa.Controller.collectionFocus(b, Lampa.PlayerPanel.render()); } catch (e2) {}
        }
        function again(v) { back(); clearTimeout(Y.menuT); Y.menuT = setTimeout(function () { Y.menuT = 0; ytMenu(full, onPair, v); }, 60); }
        if (at !== 'forget') Y.forgetAsk = false;
        if (s && !full) items.push({ title: !has ? 'Перевод не подключён — раздел «YouTube», кнопка «Перевод»' : s.translating ? 'Перевод: включён — выключить' : 'Перевод: выключен — включить', v: 'on' });
        items.push({ title: 'Язык перевода: ' + YT_LANG_NAME[ytLang()], v: 'lang' });
        items.push({ title: 'Голос: ' + (ytVoice() || 'обычный'), v: 'voice' });
        items.push({ title: 'Громкость перевода: ' + ytOpt(YT_GAIN, YT_GAINS, '200') + '%', v: 'gain' });
        if (!link) items.push({ title: 'Запас голоса (плавность): ' + ytBufText(s), v: 'buf' });   // по ссылке запаса нет: фраза ждёт своего времени
        items.push({ title: 'Громкость оригинала во время перевода: ' + YT_DUCK_NAME[ytDuckMode()], v: 'duck' });
        if (!link) items.push({ title: 'Качество видео: ' + (lsGet(YT_Q) === 'auto' ? 'авто (при слабом интернете)' : 'HD') + (s ? ' — со следующего видео' : ''), v: 'q' });   // качество выбирает плеер YouTube
        if (full) {
            items.push({ title: 'Перевод при запуске видео: ' + (ytAuto() ? 'включён' : 'выключен'), v: 'auto' });
            items.push({ title: has ? 'Ключ Gemini подключён — сменить с телефона' : 'Подключить перевод с телефона (QR-код)', v: 'pair' });
            if (has) items.push({ title: Y.forgetAsk ? 'Точно отключить? ОК ещё раз — ключ будет удалён с телевизора' : 'Отключить перевод на этом телевизоре', v: 'forget' });
        }
        for (i = 0; i < items.length; i++) if (items[i].v === at) items[i].selected = true;   // после ОК фокус остаётся на той же строке
        Y.menu = true;
        try {
            Lampa.Select.show({
                title: 'Перевод' + (has ? ' · ' + ytUseText() : ''), items: items, onBack: back,
                onSelect: function (a) {
                    if (a.v === 'on') { if (has) { if (s.translating) ytTransOff(s); else ytTransOn(s); } }
                    else if (a.v === 'lang') { ytNext(YT_LANG, YT_LANGS, ytLang()); if (s) ytTransRestart(s, 'Язык перевода: ' + YT_LANG_NAME[ytLang()]); }
                    else if (a.v === 'voice') { ytNext(YT_VOICE, YT_VOICES, ytVoice()); if (s) ytTransRestart(s, 'Голос перевода: ' + (ytVoice() || 'обычный')); }
                    else if (a.v === 'buf') { ytNext(YT_BUF, YT_BUFS, ytBufMode()); if (s) ytTransRestart(s, 'Запас голоса: ' + ytBufText(null)); }
                    else if (a.v === 'gain') { ytNext(YT_GAIN, YT_GAINS, ytOpt(YT_GAIN, YT_GAINS, '200')); try { if (Y.busGain) Y.busGain.gain.value = ytGain(); } catch (e) {} }
                    else if (a.v === 'duck') { ytNext(YT_DUCK, YT_DUCKS, ytDuckMode()); if (s) ytUnduck(s); }
                    else if (a.v === 'q') lsSet(YT_Q, lsGet(YT_Q) === 'auto' ? 'hd' : 'auto');
                    else if (a.v === 'auto') lsSet(YT_AUTO, ytAuto() ? 'false' : 'true');
                    else if (a.v === 'pair') { back(); if (onPair) onPair(); return; }
                    else if (a.v === 'forget' && !Y.forgetAsk) { Y.forgetAsk = true; return again('forget'); }
                    else if (a.v === 'forget') { Y.forgetAsk = false; try { window.localStorage.removeItem(YT_KEY); } catch (e) {} try { window.localStorage.removeItem(YT_SKIP); } catch (e2) {} if (s && s.translating) ytTransOff(s, 'Перевод отключён.'); }
                    if (Y.screen) Y.screen.chip();
                    again(a.v);
                }
            });
        } catch (e) { Y.menu = false; log('yt: меню', e && e.message); }
    }

    /* --- ключ Gemini с телефона по QR (как в Sunic Voice): ТВ придумывает тему ntfy и секрет, QR ведёт на страницу
     * sunic.stream/voice/pair.html#<тема>.<секрет>; телефон запечатывает ключ секретом и шлёт в тему; ТВ по очереди
     * опрашивает серверы раз в 2,5 с, 15 минут, и открывает сообщение. Шифр — Crypt из bstg.js (BSTelegram.crypt). --- */
    var ytPK = null;                                                  // ключ шифра пары — в замыкании, не в yt().pair
    function ytCrypt() { var B = window.BSTelegram, c = B && B.crypt; return c && fn(c, 'key') && fn(c, 'open') && fn(c, 'secret') && fn(c, 'rnd') ? c : null; }
    function ytPairStop() {
        var Y = yt(), p = Y.pair;
        Y.pair = null; ytPK = null;
        if (p) { clearInterval(p.timer); if (p.h) p.h.stop(); p.h = null; }
    }
    /** cbs: note(текст) — подсказка под QR, done() — ключ сохранён, old() — код устарел. Ответ: адрес для QR или ''. */
    function ytPairStart(cbs) {
        var Y = yt(), C = ytCrypt(), a = 'abcdefghijkmnpqrstuvwxyz23456789', r, topic = 'svoice-', i, secret, p;
        ytPairStop();
        if (!C) return '';
        try {
            r = C.rnd(16); secret = C.secret();
            for (i = 0; i < r.length; i++) topic += a.charAt(r[i] % a.length);
            ytPK = C.key('svoice-pair-v1|' + secret);
            p = Y.pair = { topic: topic, since: {}, ri: 0, until: Date.now() + YT_PAIR_MIN * 60000, h: null, cbs: cbs || {}, timer: 0 };
        } catch (e) { Y.pair = null; ytPK = null; return ''; }
        p.timer = setInterval(ytPairPoll, YT_PAIR_MS);
        ytPairPoll();
        return YT_PAIR_PAGE + '#' + topic + '.' + secret;
    }
    function ytPairPoll() {
        var Y = yt(), my = Y.pair, C = ytCrypt(), relay;
        if (!my || my.h || !C) return;
        if (Date.now() > my.until) { ytPairStop(); if (my.cbs.old) my.cbs.old(); return; }
        relay = YT_RELAYS[my.ri % YT_RELAYS.length]; my.ri++;
        my.h = ytXhr('GET', relay + my.topic + '/json?poll=1&since=' + encodeURIComponent(my.since[relay] || '15m'), null, '', 10000, function (err, text) {
            var lines, i, m, sealed, key, opened;
            my.h = null;
            if (Y.pair !== my || err) return;
            lines = String(text || '').split('\n');
            for (i = 0; i < lines.length && i < 50; i++) {
                m = null; try { m = JSON.parse(lines[i]); } catch (e) { continue; }
                if (!m || m.event !== 'message' || typeof m.message !== 'string' || m.message.length > 4000) continue;
                if (typeof m.id === 'string' && /^[\w-]{1,40}$/.test(m.id)) my.since[relay] = m.id;
                sealed = null; try { sealed = JSON.parse(m.message); } catch (e2) { continue; }
                opened = ytPK ? C.open(ytPK, sealed) : null;                      // чужое или изменённое сообщение — пусто
                if (opened === null || opened === undefined || opened === false || opened === '') continue;
                key = ytKeyFrom(opened);
                if (!key) { if (my.cbs.note) my.cbs.note('Это не похоже на ключ Gemini. Скопируйте ключ из Google AI Studio целиком и отправьте ещё раз.'); continue; }
                if (key === 'other') { if (my.cbs.note) my.cbs.note('Это ключ другого сервиса. Нужен ключ Gemini из Google AI Studio (начинается на AIza…).'); continue; }
                ytKeyPut(key);
                log('yt: ключ Gemini получен');                       // сам ключ и его части в журнал не пишем
                ytPairStop();
                if (my.cbs.done) my.cbs.done();
                return;
            }
        });
    }

    /* --- экран --- */
    function YoutubeScreen(object) {
        var self = this, Y = yt(), html = div('bs-yt'), dead = false, net = { dead: false }, find = null;
        var TABS = [{ id: 'home', name: 'Главная' }, { id: 'live', name: 'Эфиры' }, { id: 'hist', name: 'История' }, { id: 'find', name: 'Поиск' }];
        var N_ROWS = 2, N_COLS = 5, FIND_COLS = 3, FIND_MS = 900;
        var lateT = 0, tab = 'home', tabAt = 0, tabEls = [], chipEl, kbBox, KB = null, kEl = null, mainEl, noteEl, hintEl, slots = [], topics = {}, rows = [], rAt = 0, rOff = 0;
        var area = 'rows', fEl = null, query = '', asked = '', findT = 0, loadT = 0, imgT = 0, keysOn = false;
        var pairEl = null, pairQr = null, pairNote = null, pairBtns = [], pAt = 0, pairBack = 'tabs';
        this.create = function () { try { build(); } catch (e) { log('yt:', e && e.message); } return this.render(); };
        this.render = function (js) { return js ? html : $(html); };
        function flip(el, c, on) { if (!el) return; var has = (' ' + el.className + ' ').indexOf(' ' + c + ' ') >= 0; if (has === !!on) return; el.className = on ? el.className + ' ' + c : (' ' + el.className + ' ').replace(' ' + c + ' ', ' ').replace(/^\s+|\s+$/g, ''); }
        function txt(el, t) { if (el.textContent !== t) el.textContent = t; }
        function alive(el) { return el && document.body.contains(el) ? el : null; }
        function cols() { return tab === 'find' ? FIND_COLS : N_COLS; }
        function build() {
            var top, tb, body, i, hk;
            ytCss();
            html.style.fontSize = ytEm() + 'px';                    // размер — от экрана (1em = ширина / 120), а не от «Размера интерфейса»
            top = div('bs-yt__top', html);
            div('bs-yt__name', top, 'YouTube');
            tb = div('bs-yt__tabs', top);
            for (i = 0; i < TABS.length; i++) tabEls.push(div('bs-yt__tab', tb, TABS[i].name));
            chipEl = div('bs-yt__chip', top);
            body = div('bs-yt__body', html);
            kbBox = div('bs-ss__kb bs-yt__kb', body);
            mainEl = div('bs-yt__main', body);
            noteEl = div('bs-yt__note hide', mainEl);
            for (i = 0; i < N_ROWS; i++) slots.push(slot());
            hintEl = div('bs-yt__hint', html);
            hk = function (cls, t) { var k = div('bs-yt__hk', hintEl); div('bs-yt__dot ' + cls, k); div('bs-yt__hl', k, t); };
            hk('bs-yt__dot--g', 'перевод вкл / выкл'); hk('bs-yt__dot--y', 'язык'); hk('bs-yt__dot--b', 'настройки перевода');
            hintEl.bsT = div('bs-yt__ht', hintEl);
            KB = ssKeyboard(kbBox, {
                label: 'Поиск на YouTube',
                type: function (c) { if (query.length >= Q_MAX) { try { Lampa.Noty.show('В запросе не больше ' + Q_MAX + ' букв'); } catch (e) {} return; } query += c; changed(); },
                del: function () { if (query) { query = query.slice(0, -1); changed(); } },
                clear: function () { if (query) { query = ''; changed(); } },
                heard: function (t) { if (dead || tab !== 'find') return; query = String(t || '').slice(0, Q_MAX); changed(); },
                relaid: function () { if (area === 'kb' && !alive(kEl)) { kEl = KB.first(); paint(); } }
            });
            KB.keys();
            topics.home = topicRows(YT_HOME, false);
            topics.live = topicRows(YT_LIVE, true);
            Y.screen = self;
            setTab('home');
            if (!ytHasKey() && lsGet(YT_SKIP) !== '1') pairOpen();   // первый вход без ключа: «Подключите перевод»
        }
        function slot() {
            var s = div('bs-yt__row hide', mainEl), h = div('bs-yt__rh', s), i, c;
            s.bsT = div('bs-yt__rt', h); s.bsS = div('bs-yt__st hide', h);
            s.bsStrip = div('bs-yt__strip', s); s.bsC = []; s.bsRow = null;
            for (i = 0; i < N_COLS; i++) {
                c = div('bs-yt__c hide', s.bsStrip);
                c.bsImg = document.createElement('img'); c.bsImg.className = 'bs-yt__img'; c.bsImg.setAttribute('alt', ''); c.appendChild(c.bsImg);
                c.bsP = div('bs-yt__pr', c); c.bsT = div('bs-yt__ct', c); c.bsM = div('bs-yt__cm', c); c.bsKey = '';
                s.bsC.push(c);
            }
            placeCards(s);
            return s;
        }
        /** Место ряда и карточки — по номеру в списке, сдвигом; меняем только то, что изменилось. */
        function shift(el, x, y) {
            var k = x + '|' + y, v;
            if (el.bsAt === k) return;
            el.bsAt = k; v = 'translate(' + x + 'em,' + y + 'em)';
            el.style.webkitTransform = v; el.style.transform = v;
        }
        /** Ряд, приехавший с другого края: на нажатии — только место и фокус, содержимое — следующим кадром
         *  (текст с новыми буквами на ТВ раскладывается ~9 мс; вместе с нажатием кадр выходил за 16 мс). */
        function late(s, r) {
            s.bsRow = r || null; s.bsLate = true;
            flip(s, 'bs-yt__row--wait', true);
            if (!lateT) lateT = setTimeout(lateRun, 0);
        }
        function lateRun() {
            var i, s;
            lateT = 0;
            if (dead) return;
            for (i = 0; i < slots.length; i++) { s = slots[i]; if (s.bsLate) { s.bsLate = false; paintSlot(s, s.bsRow); flip(s, 'bs-yt__row--wait', false); } }
            paint();
        }
        function place() { var i; for (i = 0; i < slots.length; i++) shift(slots[i], 0, i * 24.7); }
        function placeCards(s) { var i; for (i = 0; i < s.bsC.length; i++) shift(s.bsC[i], i * 21.76, 0); }
        function topicRows(list, live) { var o = [], i; for (i = 0; i < list.length; i++) o.push({ name: list[i].name, q: list[i].q, live: live, items: [], st: 'idle', at: 0, off: 0 }); return o; }
        function chunkRows(items, n, name, hist) {
            var o = [], i;
            for (i = 0; i < items.length; i += n) o.push({ name: i ? '' : name, q: '', items: items.slice(i, i + n), st: 'ok', at: 0, off: 0, hist: !!hist });
            return o;
        }
        function homeRows() {
            var h = ytHist(), c = [], i;
            for (i = 0; i < h.length && c.length < 10; i++) if (ytResumeAt(h[i])) c.push(h[i]);
            return (c.length ? [{ name: 'Продолжить просмотр', q: '', items: c, st: 'ok', at: 0, off: 0, hist: true, cont: true }] : []).concat(topics.home);
        }
        function findRows() {
            var r = ytQs(), o = [], i;
            if (find && find.rows) return find.rows;
            for (i = 0; i < r.length; i++) o.push({ q: r[i] });
            return o.length ? chunkRows(o, FIND_COLS, 'Недавние запросы') : [];
        }
        function tabRows() { return tab === 'home' ? homeRows() : tab === 'live' ? topics.live : tab === 'hist' ? chunkRows(ytHist(), N_COLS, 'Вы смотрели', true) : findRows(); }
        function noteText() {
            if (rows.length) return '';
            if (tab === 'hist') return 'Здесь появятся видео, которые вы смотрели.';
            if (tab === 'find') return 'Наберите запрос — видео появятся здесь. Можно на русском, английском или узбекском.';
            return '';
        }
        function setTab(id) {
            var i;
            tab = id;
            for (i = 0; i < TABS.length; i++) if (TABS[i].id === id) tabAt = i;
            flip(html, 'bs-yt--find', id === 'find');
            setRows(tabRows(), true);
        }
        /** Новый список рядов: фокус — на прежнем ряду, если он остался (история изменилась, пока смотрели). */
        function setRows(list, reset) {
            var cur = rows[rAt], i;
            rows = list;
            i = reset ? 0 : rows.indexOf(cur);
            rAt = i >= 0 ? i : Math.min(rAt, Math.max(0, rows.length - 1));
            if (!reset && i < 0 && cur && rows[rAt] && rows[rAt].items) {   // ряд собран заново (убрали из истории) — карточка на том же месте
                rows[rAt].at = Math.max(0, Math.min(cur.at || 0, rows[rAt].items.length - 1)); rows[rAt].off = Math.max(0, Math.min(cur.off || 0, rows[rAt].at));
            }
            if (reset) rOff = 0;
            if (rAt < rOff) rOff = rAt; else if (rAt >= rOff + N_ROWS) rOff = rAt - N_ROWS + 1;
            if (rOff > Math.max(0, rows.length - N_ROWS)) rOff = Math.max(0, rows.length - N_ROWS);
            for (i = 0; i < rows.length; i++) clampRow(rows[i]);
            if (area === 'rows' && !rows.length) area = tab === 'find' ? 'kb' : 'tabs';
            paintAll();
            loadSoon(0);
        }
        function clampRow(r) {
            var n = r.items.length, k = cols();
            if (r.at > n - 1) r.at = Math.max(0, n - 1);
            if (r.off > r.at) r.off = r.at;
            if (r.at >= r.off + k) r.off = r.at - k + 1;
            if (r.off > Math.max(0, n - k)) r.off = Math.max(0, n - k);
        }
        function rowState(r) { return r.st === 'load' || r.st === 'idle' ? 'Загружаем…' : r.st === 'err' ? 'Не загрузилось · ОК — повторить' : !r.items.length ? 'Ничего не нашлось' : ''; }
        function paintSlot(s, r) {
            var i, st, n = cols();
            s.bsRow = r || null;
            flip(s, 'hide', !r);
            if (!r) { for (i = 0; i < N_COLS; i++) paintCard(s.bsC[i], null, null); return; }
            st = rowState(r);
            txt(s.bsT, r.name || '');
            flip(s.bsS, 'hide', !st); txt(s.bsS, st);
            for (i = 0; i < N_COLS; i++) paintCard(s.bsC[i], r.st === 'ok' && i < n ? r.items[r.off + i] : null, r);
        }
        /** Карточка: ключ того, что на ней написано; совпал — не трогаем (сдвиг ряда на одну карточку меняет одну). Всё — textContent. */
        function paintCard(c, it, r) {
            var key, pct;
            if (!it) { flip(c, 'hide', true); if (c.bsKey) { c.bsKey = ''; imgSet(c.bsImg, ''); } return; }
            flip(c, 'hide', false);
            key = it.q && !it.id ? 'q' + it.q : it.id + '|' + (r && r.hist ? it.p + '|' + it.d : '');
            if (c.bsKey === key) return;
            c.bsKey = key;
            flip(c, 'bs-yt__c--q', !it.id);
            if (!it.id) { txt(c.bsT, it.q); txt(c.bsM, 'Недавний запрос'); imgSet(c.bsImg, ''); c.bsP.style.width = '0'; return; }
            txt(c.bsT, it.t); txt(c.bsM, ytMeta(it));
            pct = r && r.hist && it.d > 0 && !it.l ? Math.max(0, Math.min(100, Math.round(it.p / it.d * 100))) : 0;
            c.bsP.style.width = pct ? pct + '%' : '0';
            imgSet(c.bsImg, ytThumb(it));
        }
        /* Картинки: только у видимых карточек (их не больше 10), не раньше чем пульт остановился, не больше 4 загрузок разом. */
        function imgSet(im, url) {
            if (im.bsUrl === url) return;
            im.bsUrl = url; im.bsBusy = false; im.bsDone = !url;
            im.onload = im.onerror = null;
            try { if (im.removeAttribute) im.removeAttribute('src'); } catch (e) {}
            flip(im, 'bs-yt__img--on', false);
            if (url) { clearTimeout(imgT); imgT = setTimeout(imgPump, lite() ? 350 : 160); }
        }
        function imgPump() {
            var all = [], i, j, busy = 0;
            imgT = 0;
            if (dead) return;
            for (i = 0; i < slots.length; i++) for (j = 0; j < slots[i].bsC.length; j++) all.push(slots[i].bsC[j].bsImg);
            for (i = 0; i < all.length; i++) if (all[i].bsBusy) busy++;
            for (i = 0; i < all.length && busy < 4; i++) if (all[i].bsUrl && !all[i].bsDone && !all[i].bsBusy) { imgGo(all[i]); busy++; }
        }
        function imgGo(im) {
            var u = im.bsUrl;
            im.bsBusy = true;
            im.onload = im.onerror = function (e) {
                if (im.bsUrl !== u) return;
                im.bsBusy = false; im.bsDone = true; im.onload = im.onerror = null;
                if (e && e.type === 'load') flip(im, 'bs-yt__img--on', true);
                if (!dead) imgPump();
            };
            im.setAttribute('src', u);
        }
        function paintAll() {
            var i, n = noteText();
            place();
            for (i = 0; i < slots.length; i++) if (slots[i].bsLate) { slots[i].bsLate = false; flip(slots[i], 'bs-yt__row--wait', false); }
            for (i = 0; i < tabEls.length; i++) flip(tabEls[i], 'bs-yt__tab--on', TABS[i].id === tab);
            self.chip();
            flip(noteEl, 'hide', !n); txt(noteEl, n);
            for (i = 0; i < N_ROWS; i++) paintSlot(slots[i], rows[rOff + i]);
            paint();
        }
        function slotOf(r) { for (var i = 0; i < slots.length; i++) if (slots[i].bsRow === r) return slots[i]; return null; }
        this.chip = function () {
            if (dead || !chipEl) return;
            txt(chipEl, 'Перевод: ' + (!ytHasKey() ? 'не подключён' : !ytAuto() ? 'выключен' : YT_LANG_NAME[ytLang()]));
        };
        /* ряды грузятся, когда показаны и пульт остановился; разом — не больше двух запросов (ytQueue) */
        function loadSoon(ms) { clearTimeout(loadT); loadT = setTimeout(loadVisible, ms === undefined ? 250 : ms); }
        function loadVisible() {
            var i, r;
            loadT = 0;
            if (dead) return;
            for (i = 0; i < N_ROWS; i++) { r = rows[rOff + i]; if (r && r.q && r.st === 'idle') rowLoad(r); }
        }
        function rowLoad(r) {
            var s;
            r.st = 'load';
            s = slotOf(r); if (s) paintSlot(s, r);
            ytSearch(r.q, net, function (err, cards) {
                var o = [], i, c;
                if (dead) return;
                for (i = 0; !err && i < cards.length && o.length < YT_ROW_MAX; i++) {
                    c = cards[i];
                    if (r.live ? c.l : !c.l && (!c.d || c.d > 60)) o.push(c);      // «Главная» — записи длиннее минуты, «Эфиры» — только эфиры
                }
                r.items = o; r.st = err ? 'err' : 'ok'; r.at = 0; r.off = 0;
                s = slotOf(r);
                if (s) { paintSlot(s, r); paint(); }
            });
        }
        /* фокус — свой (без Navigator): один элемент с классом focus */
        function focusEl() {
            var r, s;
            if (area === 'pair') return pairBtns[pAt] || null;
            if (area === 'tabs') return tabAt < TABS.length ? tabEls[tabAt] : chipEl;
            if (area === 'kb') return alive(kEl) || (kEl = KB.first());
            r = rows[rAt]; s = r ? slotOf(r) : null;
            if (!s) return null;
            return r.st === 'ok' && r.items.length ? s.bsC[r.at - r.off] : s.bsS;
        }
        function paint() {
            var el = focusEl(), r = rows[rAt], it = area === 'rows' && r && r.st === 'ok' ? r.items[r.at] : null, h;
            if (fEl && fEl !== el) flip(fEl, 'focus', false);
            fEl = el;
            if (el) flip(el, 'focus', true);
            h = area === 'pair' ? '«Назад» — закрыть' : area === 'kb' ? 'Видео ищутся, когда вы остановились · вправо — к найденному' :
                area === 'tabs' ? (tabAt < TABS.length ? 'ОК — открыть вкладку' : 'ОК — язык, голос и громкость перевода') :
                it && it.id ? (ytResumeAt(ytHistGet(it.id)) ? 'ОК — продолжить просмотр · удержать ОК — с начала или убрать' : 'ОК — смотреть') : it ? 'ОК — искать снова' : '«Назад» — к вкладкам';
            if (hintEl && hintEl.bsT) txt(hintEl.bsT, h);
        }
        /** Фокус на карточку n ряда: ряд едет так, чтобы она была видна; сдвиг на одну — крайняя карточка переходит на другой край. */
        function cardAt(r, n) {
            var s = slotOf(r), o = r.off, k = cols(), c;
            if (n < 0 || n >= r.items.length) return;
            r.at = n;
            if (n < r.off) r.off = n; else if (n >= r.off + k) r.off = n - k + 1;
            if (s && k === N_COLS && r.off === o + 1) { c = s.bsC.shift(); s.bsC.push(c); placeCards(s); }
            else if (s && k === N_COLS && r.off === o - 1) { c = s.bsC.pop(); s.bsC.unshift(c); placeCards(s); }
            if (s && r.off !== o && !s.bsLate) paintSlot(s, r);
        }
        /** Фокус на ряд n: видны два ряда; сдвиг на один — ушедший ряд переходит на другой край и получает новое содержимое. */
        function rowAt(n, col) {
            var o = rOff, r, s;
            if (n < 0 || n >= rows.length) return;
            rAt = n;
            if (n < rOff) rOff = n; else if (n >= rOff + N_ROWS) rOff = n - N_ROWS + 1;
            if (rOff === o + 1) { s = slots.shift(); slots.push(s); place(); late(s, rows[rOff + N_ROWS - 1]); }
            else if (rOff === o - 1) { s = slots.pop(); slots.unshift(s); place(); late(s, rows[rOff]); }
            else if (rOff !== o) paintAll();
            r = rows[rAt];
            if (col !== undefined && r.st === 'ok' && r.items.length) cardAt(r, Math.min(r.off + col, r.items.length - 1));   // тот же столбец
            if (rOff !== o) loadSoon();
        }
        function toRows() { if (!rows.length) return false; area = 'rows'; rowAt(rAt); return true; }
        function move(dir) {
            var r, k, col;
            if (yt().opening) return;                               // «получаем видео…» — фокус стоит на карточке
            if (area === 'pair') {
                if (dir === 'left' && pAt > 0) pAt--; else if (dir === 'right' && pAt < pairBtns.length - 1) pAt++;
            } else if (area === 'tabs') {
                if (dir === 'left') { if (tabAt > 0) tabAt--; }
                else if (dir === 'right') { if (tabAt < TABS.length) tabAt++; }
                else if (dir === 'down') {
                    if (tabAt < TABS.length && TABS[tabAt].id !== tab) setTab(TABS[tabAt].id);   // ушли вниз с другой вкладки — она и открывается
                    else if (tabAt >= TABS.length) tabAt = tabIndex();
                    if (tab === 'find') { area = 'kb'; kEl = alive(kEl) || KB.first(); } else toRows();
                }
            } else if (area === 'kb') {
                k = KB.nav(alive(kEl) || KB.first(), dir);
                if (k === 'res') { findNow(); toRows(); }
                else if (k === null && dir === 'up') { area = 'tabs'; tabAt = tabIndex(); }
                else if (k && k !== 'menu') kEl = k;
            } else {
                r = rows[rAt];
                if (!r) { area = 'tabs'; tabAt = tabIndex(); return paint(); }
                col = r.st === 'ok' ? r.at - r.off : 0;
                if (dir === 'left') { if (r.st === 'ok' && r.at > 0) cardAt(r, r.at - 1); else if (tab === 'find') area = 'kb'; }
                else if (dir === 'right') { if (r.st === 'ok') cardAt(r, r.at + 1); }
                else if (dir === 'up') { if (rAt > 0) rowAt(rAt - 1, col); else { area = 'tabs'; tabAt = tabIndex(); } }
                else if (dir === 'down') rowAt(rAt + 1, col);
            }
            paint();
        }
        function tabIndex() { for (var i = 0; i < TABS.length; i++) if (TABS[i].id === tab) return i; return 0; }
        /* поиск: запрос уходит, когда набор остановился (FIND_MS) или фокус ушёл вправо; прежний запрос отменяется */
        function changed() {
            KB.show(query);
            clearTimeout(findT);
            findT = setTimeout(findNow, FIND_MS);
        }
        function findNow() {
            var q = ytClean(query, Q_MAX), my;
            clearTimeout(findT); findT = 0;
            if (dead || tab !== 'find' || q === asked) return;
            asked = q;
            if (find) ytDrop(find.owner);
            find = null;
            if (q.replace(/\s/g, '').length < 2) return setRows(findRows(), true);
            my = find = { owner: { dead: false }, rows: [{ name: '«' + q + '»', q: '', items: [], st: 'load', at: 0, off: 0 }] };
            setRows(my.rows, true);
            ytSearch(q, my.owner, function (err, cards) {
                if (dead || find !== my) return;
                if (err) my.rows[0].st = 'err';
                else my.rows = cards.length ? chunkRows(cards, FIND_COLS, '«' + q + '»') : [{ name: '«' + q + '»', q: '', items: [], st: 'ok', at: 0, off: 0 }];
                if (tab === 'find') setRows(my.rows, true);
            });
        }
        function play(it, fromStart) {
            var h = ytHistGet(it.id);
            if (tab === 'find') ytQsAdd(asked);
            ytPlay(it, { pos: fromStart ? 0 : ytResumeAt(h) });
        }
        function enter() {
            var r, it, kk;
            if (area === 'pair') { kk = pairBtns[pAt]; if (kk && kk.bsAct) kk.bsAct(); return; }
            if (area === 'tabs') {
                if (tabAt >= TABS.length) return ytMenu(true, pairOpen);
                if (TABS[tabAt].id !== tab) setTab(TABS[tabAt].id);
                if (tab === 'find') { area = 'kb'; kEl = alive(kEl) || KB.first(); } else toRows();
                return paint();
            }
            if (area === 'kb') { kk = alive(kEl) || KB.first(); if (kk && kk.bsAct) kk.bsAct(kk); return paint(); }
            r = rows[rAt];
            if (!r) return;
            if (r.st === 'err') { if (r.q) rowLoad(r); else { asked = ''; findNow(); } return paint(); }
            it = r.st === 'ok' ? r.items[r.at] : null;
            if (!it) return;
            if (!it.id) { query = String(it.q || '').slice(0, Q_MAX); KB.show(query); findNow(); return paint(); }
            play(it, false);
        }
        function long() {
            var r = rows[rAt], it = area === 'rows' && r && r.st === 'ok' ? r.items[r.at] : null, items;
            if (!it || !it.id) return enter();
            items = [{ title: '▶ Смотреть с начала', v: 'start' }];
            if (ytResumeAt(ytHistGet(it.id))) items.unshift({ title: '▶ Продолжить просмотр', v: 'go' });
            if (ytHistGet(it.id)) items.push({ title: '✕ Убрать из истории', v: 'del' });
            try {
                Lampa.Select.show({
                    title: it.t,                                    // заголовок ядро ставит как текст (.text), пункты — как HTML: в пунктах чужого текста нет
                    items: items,
                    onBack: function () { Lampa.Controller.toggle('content'); },
                    onSelect: function (a) {
                        Lampa.Controller.toggle('content');
                        if (a.v === 'del') { ytHistDel(it.id); self.refresh(); }
                        else play(it, a.v === 'start');
                    }
                });
            } catch (e) { log('yt:', e && e.message); }
        }
        function back() {
            if (area === 'pair') return pairClose(false);
            ytPlayCancel();
            if (area !== 'tabs') { area = 'tabs'; tabAt = tabIndex(); return paint(); }
            Lampa.Activity.backward();
        }
        /** История изменилась (посмотрели, убрали): «История» и ряд «Продолжить просмотр» — заново. */
        this.refresh = function () {
            if (dead) return;
            if (tab === 'hist' || tab === 'home') setRows(tabRows(), false); else paintAll();
        };
        /* --- «Подключите перевод»: QR и выбор «Смотреть без перевода» --- */
        function pairOpen() {
            var box, tx, bb, i, ps;
            if (pairEl || dead) return;
            pairEl = div('bs-yt__pair', html); box = div('bs-yt__pbox', pairEl);
            pairQr = div('bs-yt__qr', box); tx = div('bs-yt__ptx', box);
            div('bs-yt__ph', tx, 'Подключите перевод');
            ps = ['Видео будут звучать на узбекском, русском или английском: переводит Gemini (Google) по вашему ключу. Google может брать плату за перевод — расход за день виден в настройках перевода.',
                '1. Наведите камеру телефона на QR-код.', '2. Вставьте свой ключ Gemini из Google AI Studio и нажмите «Отправить».', '3. Телевизор сам сохранит ключ — набирать его пультом не нужно.'];
            for (i = 0; i < ps.length; i++) div('bs-yt__pp', tx, ps[i]);
            pairNote = div('bs-yt__pn', tx);
            bb = div('bs-yt__pb', tx);
            pairBtns = [div('bs-yt__b', bb, ytHasKey() ? 'Закрыть' : 'Смотреть без перевода'), div('bs-yt__b', bb, 'Новый код')];
            pairBtns[0].bsAct = function () { pairClose(true); };
            pairBtns[1].bsAct = pairRun;
            pairBack = area; area = 'pair'; pAt = 0;
            pairRun();
            paint();
        }
        function pairRun() {
            var url = ytPairStart({
                note: function (t) { if (pairNote) txt(pairNote, t); },
                old: function () { if (pairNote) txt(pairNote, 'QR-код устарел. Нажмите «Новый код».'); if (pairQr) pairQr.innerHTML = ''; },
                done: function () { try { Lampa.Noty.show('Перевод подключён'); } catch (e) {} pairClose(false); }
            });
            pairQr.innerHTML = '';
            if (!url) { txt(pairNote, 'QR-код на этом телевизоре сейчас недоступен. Можно смотреть без перевода.'); return; }
            try { Lampa.Utils.qrcode(url, pairQr); } catch (e) { log('yt: qr', e && e.message); }
            txt(pairNote, 'Ждём ключ с телефона… Код действует ' + YT_PAIR_MIN + ' минут.');
        }
        function pairClose(skip) {
            ytPairStop();
            if (skip && !ytHasKey()) lsSet(YT_SKIP, '1');
            if (pairEl && pairEl.parentNode) pairEl.parentNode.removeChild(pairEl);
            pairEl = pairQr = pairNote = null; pairBtns = [];
            if (area === 'pair') area = pairBack === 'rows' && !rows.length ? 'tabs' : pairBack;
            if (area === 'rows' && !toRows()) area = 'tabs';
            self.chip();
            paint();
        }
        /** Цветные кнопки на экране (в плеере — ytKey): зелёная — перевод при запуске, жёлтая — язык, синяя — настройки. */
        function onKey(e) {
            var c = e && e.keyCode, en = '', open = false;
            if (dead || !e || (c !== 404 && c !== 405 && c !== 406)) return;
            try { en = Lampa.Controller.enabled().name; open = !!Lampa.Player.opened(); } catch (x) {}
            if (en !== 'content' || open) return;
            try { e.preventDefault(); e.stopImmediatePropagation(); } catch (x2) {}   // иначе ядро откроет «Нравится», «Позже», «Историю»
            if (e.repeat || area === 'pair') return;
            if (c === 404) { if (!ytHasKey()) return pairOpen(); lsSet(YT_AUTO, ytAuto() ? 'false' : 'true'); }
            else if (c === 405) ytNext(YT_LANG, YT_LANGS, ytLang());
            else return ytMenu(true, pairOpen);
            self.chip();
        }
        function keys(on) {
            if (on === keysOn) return;
            keysOn = on;
            try { if (on) window.addEventListener('keydown', onKey, true); else window.removeEventListener('keydown', onKey, true); } catch (e) {}
        }
        /** Экран Lampa начинается правее края (полоса меню): левый отступ уменьшаем на этот сдвиг — поля слева и справа равны. */
        function edge() {
            var l = 0;
            try { l = Math.round(html.getBoundingClientRect().left) || 0; } catch (e) {}
            html.style.paddingLeft = l > 0 && l < 200 ? 'calc(6.4em - ' + l + 'px)' : '';
        }
        this.start = function () {
            if (dead) return;
            var C = Lampa.Controller;
            C.add('content', {
                link: self,
                toggle: function () { html.style.fontSize = ytEm() + 'px'; edge(); paint(); },
                up: function () { move('up'); }, down: function () { move('down'); },
                left: function () { move('left'); }, right: function () { move('right'); },
                enter: enter, long: long, back: back
            });
            C.toggle('content');
            ytUnder(true);
            keys(true);
        };
        this.pause = function () { ytUnder(false); keys(false); };
        this.stop = function () {};
        this.destroy = function () {
            dead = true;
            clearTimeout(findT); clearTimeout(loadT); clearTimeout(imgT); clearTimeout(lateT);
            keys(false);
            if (KB) KB.stop();
            ytDrop(net); if (find) ytDrop(find.owner);
            if (Y.ctxH) Y.ctxH.stop();
            ytPlayCancel(); ytPairStop();
            for (var i = 0; i < slots.length; i++) for (var j = 0; j < slots[i].bsC.length; j++) { slots[i].bsC[j].bsImg.onload = slots[i].bsC[j].bsImg.onerror = null; }
            ytUnder(false);
            if (Y.screen === self) Y.screen = null;
            if (html.parentNode) html.parentNode.removeChild(html);
        };
        // для проверок (tests/run.cjs, браузер)
        this.bs = { move: move, enter: enter, long: long, back: back, tab: setTab, pair: pairOpen, find: function (q) { query = q; changed(); findNow(); },
            state: function () { var r = rows[rAt]; return { area: area, tab: tab, tabAt: tabAt, rAt: rAt, rOff: rOff, rows: rows.length, at: r ? r.at : -1, off: r ? r.off : -1, st: r ? r.st : '', query: query, pair: !!pairEl }; } };
    }
    /** Пока открыт «YouTube», экраны Lampa под ним не рисуются (как у «Караоке»): экран непрозрачный. */
    function ytUnder(on) { try { document.body.classList[on ? 'add' : 'remove']('bs-yt-on'); } catch (e) {} }
    function ytCss() {
        if (document.getElementById('bs-yt-css')) return;
        var NIGHT = '#0B1326', DUSK = '#17213D', EVE = '#26345A', SCR = '#F3F5FA', FOG = '#A9B3CB', SUN = '#FFB547', SEL = '#606E93';
        var flex = 'display:-webkit-box;display:-webkit-flex;display:flex', mid = '-webkit-box-align:center;-webkit-align-items:center;align-items:center';
        var grow = '-webkit-box-flex:1;-webkit-flex:1;flex:1;min-width:0', ell = 'white-space:nowrap;overflow:hidden;text-overflow:ellipsis';
        // Размеры — в em экрана: 1em = ширина / 120 (16 px при 1920, 10,67 px при 1280), задаётся в ytEm. Текст — не мельче
        // 1.8em: 28,8 px при 1920 и 19,2 px при 1280 (правило 25). Поля — 5% экрана (6.4em по бокам с запасом на рамку).
        // Фокус: светлая заливка и кромка 4 px #74829D внутри (как «Караоке»), у карточки — светлая рамка .4em вокруг кадра
        // (6,4 px при 1920, 4,3 px при 1280; #F3F5FA на #0B1326 — 16 : 1). Ничего не анимируется.
        var RING = 'box-shadow:inset 0 0 0 4px #74829D';
        var c = '.bs-yt{position:relative;height:100%;box-sizing:border-box;padding:3.4em 6.4em 0;color:' + SCR + ';background:' + NIGHT + ';overflow:hidden;line-height:1.25}' +
            '.bs-yt .hide{display:none}' +
            '.bs-yt__top{' + flex + ';' + mid + ';height:4.4em}' +
            '.bs-yt__name{font-size:2.4em;font-weight:800;margin-right:1em;white-space:nowrap}' +
            '.bs-yt__tabs{' + grow + ';white-space:nowrap}' +
            '.bs-yt__tab{display:inline-block;height:1.9em;line-height:1.9em;padding:0 .8em;margin-right:.25em;border-radius:.95em;font-size:1.8em;font-weight:600;color:' + FOG + '}' +
            '.bs-yt__tab--on{color:' + SCR + ';font-weight:800;background:' + SEL + '}' +
            '.bs-yt__chip{height:1.9em;line-height:1.9em;padding:0 .9em;border-radius:.95em;font-size:1.8em;font-weight:600;background:' + EVE + ';white-space:nowrap}' +
            '.bs-yt__tab.focus,.bs-yt__chip.focus,.bs-yt__b.focus,.bs-yt__st.focus{background:' + SCR + ';color:' + NIGHT + ';' + RING + '}' +
            '.bs-yt__body{' + flex + ';margin-top:1.2em;height:49.4em}' +
            '.bs-yt__kb{display:none;font-size:1.26em}.bs-yt--find .bs-yt__kb{display:block}' +
            '.bs-yt__main{' + grow + ';position:relative}' +
            '.bs-yt__note{font-size:1.8em;color:' + FOG + ';padding-top:1em;max-width:32em}' +
            // ряды и карточки стоят на месте, порядок — сдвигом (transform): перестановка в DOM стоила 5–12 мс раскладки на ТВ
            '.bs-yt__row{position:absolute;left:0;right:0;top:0;height:23.3em}' +
            '.bs-yt__rh{' + flex + ';' + mid + ';height:3.6em;white-space:nowrap}' +
            '.bs-yt__rt{font-size:2em;font-weight:800;margin-right:.6em;' + ell + '}' +
            '.bs-yt__st{font-size:1.8em;color:' + FOG + ';height:1.7em;line-height:1.7em;padding:0 .6em;border-radius:.85em}' +
            '.bs-yt__strip{position:relative;height:19.7em}.bs-yt__row--wait{visibility:hidden}' +
            '.bs-yt__c{position:absolute;left:0;top:.4em;width:20.16em}' +
            // кадр: подложка (и рамка фокуса) — :before карточки; картинка проявляется, когда загрузилась
            '.bs-yt__c:before{content:"";position:absolute;left:0;top:0;width:20.16em;height:11.34em;border-radius:.6em;background:' + DUSK + '}' +
            '.bs-yt__img{display:block;position:relative;width:20.16em;height:11.34em;border-radius:.6em;object-fit:cover;opacity:0}' +
            '.bs-yt__img--on{opacity:1}' +
            '.bs-yt__c.focus:before{box-shadow:0 0 0 .4em ' + SCR + '}' +
            '.bs-yt__pr{position:absolute;left:0;top:11.04em;height:.3em;width:0;background:' + SUN + ';border-radius:0 0 0 .6em}' +
            '.bs-yt__ct{font-size:1.8em;font-weight:600;line-height:1.22;height:2.44em;margin-top:.33em;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;word-wrap:break-word;color:#DCE1EE}' +
            '.bs-yt__cm{font-size:1.8em;line-height:1.22;height:1.22em;margin-top:.12em;color:' + FOG + ';' + ell + '}' +
            '.bs-yt__c.focus .bs-yt__ct{color:#fff}' +
            '.bs-yt__c--q .bs-yt__img{visibility:hidden}.bs-yt__c--q .bs-yt__ct{position:absolute;left:.5em;right:.5em;top:.9em;margin:0;color:' + SCR + '}' +
            '.bs-yt__c--q .bs-yt__cm{margin-top:2.89em}' +
            '.bs-yt__hint{' + flex + ';' + mid + ';height:3em;white-space:nowrap;color:' + FOG + '}' +
            '.bs-yt__hk{' + flex + ';' + mid + ';margin-right:1.6em}' +
            '.bs-yt__dot{width:1.2em;height:1.2em;border-radius:50%;margin-right:.6em}' +
            '.bs-yt__dot--g{background:#3DBE6B}.bs-yt__dot--y{background:#F2C83B}.bs-yt__dot--b{background:#4F8DFF}' +
            '.bs-yt__hl{font-size:1.8em}' +
            '.bs-yt__ht{' + grow + ';font-size:1.8em;text-align:right;' + ell + '}' +
            // «Подключите перевод» — поверх экрана, непрозрачно
            '.bs-yt__pair{position:absolute;left:0;top:0;right:0;bottom:0;background:' + NIGHT + ';' + flex + ';' + mid + ';-webkit-box-pack:center;-webkit-justify-content:center;justify-content:center;padding:3.4em 6.4em;box-sizing:border-box;z-index:2}' +
            '.bs-yt__pbox{' + flex + ';' + mid + ';max-width:100em}' +
            '.bs-yt__qr{width:26em;height:26em;background:#fff;border-radius:1em;margin-right:3.5em;-webkit-flex-shrink:0;flex-shrink:0;overflow:hidden}.bs-yt__qr svg{width:100%;height:100%;display:block}' +
            '.bs-yt__ptx{' + grow + '}' +
            '.bs-yt__ph{font-size:3em;font-weight:800;margin-bottom:.5em}' +
            '.bs-yt__pp{font-size:1.8em;line-height:1.35;margin-bottom:.5em;color:#DCE1EE}' +
            '.bs-yt__pn{font-size:1.8em;line-height:1.35;margin:.8em 0 1em;color:' + SUN + ';min-height:1.35em}' +
            '.bs-yt__pb{' + flex + ';' + mid + '}' +
            '.bs-yt__b{height:2.1em;line-height:2.1em;padding:0 1.1em;margin-right:.6em;border-radius:1.05em;font-size:1.8em;font-weight:700;background:' + EVE + ';white-space:nowrap}' +
            'body.bs-yt-on .activity:not(.activity--active),body.bs-yt-on .bs-tn{visibility:hidden}' +
            // границы пересчёта: смена текста карточки не пересчитывает страницу; без paint — рамка фокуса выходит за карточку
            '.bs-yt__top,.bs-yt__hint{contain:layout style}.bs-yt__row{contain:size layout style}.bs-yt__c{contain:layout style}' +
            // плашка состояния перевода поверх видео: в безопасной зоне; размер текста ставит ytSay (1.8em экрана)
            '.bs-yt-say{position:fixed;left:5%;top:6%;max-width:60%;z-index:9999;background:rgba(23,33,61,.96);color:' + SCR + ';border-left:.22em solid ' + SCR + ';border-radius:.4em;padding:.5em .9em;line-height:1.35;pointer-events:none;box-shadow:0 .3em 1em rgba(0,0,0,.5)}';
        var st = document.createElement('style');
        st.id = 'bs-yt-css';
        st.textContent = c;
        (document.head || document.body).appendChild(st);
    }
    /* ---------- «YouTube»: перевод по ссылке ----------
     * В Lampa на Android (и в браузере) звук ролика странице не прочитать: серверы видео YouTube не отдают CORS, а видео
     * играет мост ядра youtube.html (iframe). Поэтому Gemini сам смотрит ролик по ссылке (проба на «Офис тв» 2026-12-16):
     *  1) кусок видео → POST v1beta/interactions, слой «transcript» (≈5 с на 60 с видео, ≈80 токенов; пусто или не
     *     разобрать — один раз слоем «audio», ≈17 с, ≈1500 токенов) → JSON-список фраз [{s, e, t}]. Куски идут от места
     *     плеера: первый — короткий (20 с), начинается на 10 с впереди плеера (успеть перевести и озвучить; в самом начале видео — с 0), дальше по 60 с
     *     встык; включили перевод посреди видео или перемотали — снова от места плеера, не с начала;
     *  2) фразы подряд → блоки до ~18 с речи и 400 букв (паузу длиннее 2,5 с не склеиваем) → ОДИН запрос голоса Gemini TTS
     *     на блок (WAV 24 кГц), по одному разом (на ТВ 4 разом давали 429), только на 30 с вперёд. Было: запрос на каждую
     *     фразу — ~13 запросов на минуту видео и 429; стало ~5 (1 перевод + ~4 блока);
     *  3) раз в 200 мс (ytTick): время плеера дошло до начала блока и голос готов — играет через общую шину голоса
     *     (громкость — та же настройка), оригинал приглушён; не влезает до следующего блока — быстрее, до 1,25; опоздал —
     *     пропускаем (короткий — больше 1,5 с, длинный — больше 20 % его длины, не больше 4 с); два разом не звучат.
     * Сбои Google (503, 429, сеть, 25 с без ответа): перевод — сразу следующая модель, по кругу — пауза 2–4–8–16–30 с;
     * голос — пауза 2…30 с (или сколько просит Google). Остановка — только после 20 сбоев подряд или при ошибке ключа,
     * квоты, доступа. Кусок или блок, который плеер уже проехал, отменяется и не держит следующий. Голоса держим не
     * больше 6 минут (слабые устройства). Ключ — только в заголовке x-goog-api-key, не в адресе, не в журнале, не на
     * плашке. В журнал — строки «yt: …» на каждый ответ и каждый пропуск. Эфиры так не переводятся. */
    var YL_API = 'https://generativelanguage.googleapis.com/v1beta/interactions';
    var YL_TR_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-4-hydrogen'], YL_TTS_MODELS = ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts'];
    var YL_LEAD = 10, YL_FIRST = 20, YL_CHUNK = 60, YL_AHEAD = 40, YL_TTS_AHEAD = 30, YL_TTS_MAX = 1, YL_LATE = 1.5, YL_LATE_MAX = 4, YL_FAST = 1.25, YL_KEEP = 360;
    var YL_BLOCK = 18, YL_BLOCK_FIRST = 10, YL_BLOCK_CH = 400, YL_GAP = 2.5;
    var YL_WAIT_MAX = 30000, YL_FAILS = 20, YL_TR_MS = 25000, YL_TTS_MS = 30000, YL_TTS_EST = 3, YL_PH_MAX = 300, YL_PH_N = 60;
    var YL_LANG_EN = { uz: 'Uzbek (Latin script)', ru: 'Russian', en: 'English' };

    /* --- куски, ответ Gemini, фразы, блоки (чистые функции, tests/run.cjs) --- */
    /** Фразы → блоки для одного запроса голоса: подряд, пока блок не длиннее lim с (первый блок после включения — короче,
     *  чтобы голос пошёл быстрее) и 400 букв; пауза в речи длиннее 2,5 с — новый блок (голос не уезжает от картинки). */
    function ylBlocks(ph, first) {
        var out = [], b = null, i, p, lim;
        for (i = 0; i < ph.length; i++) {
            p = ph[i];
            lim = first && !out.length ? YL_BLOCK_FIRST : YL_BLOCK;
            if (b && (p.s - b.e > YL_GAP || p.e - b.s > lim || b.t.length + 1 + p.t.length > YL_BLOCK_CH)) { out.push(b); b = null; }
            if (!b) b = { s: p.s, e: p.e, t: p.t, k: 1 };
            else { b.e = p.e; b.t += ' ' + p.t; b.k++; }
        }
        if (b) out.push(b);
        return out;
    }
    /** Насколько блок может опоздать и всё же прозвучать: короткий — 1,5 с, длинный — 20 % длины, не больше 4 с. */
    function ylLateOk(b) { return Math.min(YL_LATE_MAX, Math.max(YL_LATE, (b.e - b.s) * 0.2)); }
    /** Сколько ждать после «подождите»: Retry-After (секунды) или RetryInfo.retryDelay «23s» в теле ошибки Google; нет — 0. */
    function ylRetryMs(header, body) {
        var s = parseFloat(header), d = null, l, i, m;
        if (s > 0) return Math.min(YL_WAIT_MAX, s * 1000);
        try { d = JSON.parse(body); } catch (e) { d = null; }
        l = d && d.error && isArr(d.error.details) ? d.error.details : [];
        for (i = 0; i < l.length && i < 10; i++) {
            m = l[i] && typeof l[i].retryDelay === 'string' ? /^(\d+(?:\.\d+)?)s$/.exec(l[i].retryDelay) : null;
            if (m) return Math.min(YL_WAIT_MAX, +m[1] * 1000);
        }
        return 0;
    }
    function ylLog(msg) { try { console.log('yt: ' + msg); } catch (e) {} }
    function ylSpan(x) { return Math.round(x.a !== undefined ? x.a : x.s) + '–' + Math.round(x.b !== undefined ? x.b : x.e) + ' с'; }
    /** Просьба к Gemini: одна для всех трёх языков (просьба — по-английски, язык — словом). Время — от начала ВСЕГО видео. */
    function ylPrompt(lang, a, b) {
        var L = YL_LANG_EN[lang] || YL_LANG_EN.uz;
        return 'You get the part of the video from ' + a + ' s to ' + b + ' s. Translate everything said in it into ' + L + ' for a voice-over. ' +
            'Answer with ONLY a JSON array and nothing else: [{"s":start,"e":end,"t":"translated phrase"}]. ' +
            '"s" and "e" are seconds counted from the START OF THE WHOLE VIDEO (absolute time, between ' + a + ' and ' + b + '), not from the start of this part. ' +
            'Split the speech into phrases of 3 to 8 seconds that follow the speaker. Write natural spoken ' + L + ' that can be said in the same time as the original or faster: ' +
            'short words, no filler. Put only the words to say into "t": no speaker names, no timestamps, no sound descriptions, no notes. ' +
            'Leave out phrases that are already in ' + L + '. If nobody speaks, answer [].';
    }
    function ylTrBody(id, model, layer, a, b, lang) {
        return { model: model, input: [
            { type: 'video', uri: 'https://www.youtube.com/watch?v=' + id, processing: { type: 'static', content_layers: [layer], start_offset: a + 's', end_offset: b + 's' } },
            { type: 'text', text: ylPrompt(lang, a, b) }] };
    }
    function ylTtsBody(model, text, voice) {
        return { model: model, input: [{ type: 'user_input', content: [{ type: 'text', text: text }] }], response_format: { type: 'audio' },
            generation_config: { speech_config: [{ voice: voice || 'Kore' }] } };
    }
    /** Части ответа: steps[] (model_output) → content[]. Форма у новой точки Google может меняться — берём защитно. */
    function ylParts(d) {
        var out = [], st = d && isArr(d.steps) ? d.steps : [], i, c, j;
        for (i = 0; i < st.length && i < 50; i++) {
            if (!st[i] || typeof st[i] !== 'object' || (st[i].type && st[i].type !== 'model_output')) continue;
            c = isArr(st[i].content) ? st[i].content : [];
            for (j = 0; j < c.length && j < 50; j++) if (c[j] && typeof c[j] === 'object') out.push(c[j]);
        }
        if (!out.length && d && isArr(d.outputs)) for (i = 0; i < d.outputs.length && i < 50; i++) if (d.outputs[i] && typeof d.outputs[i] === 'object') out.push(d.outputs[i]);
        return out;
    }
    function ylText(d) { var p = ylParts(d), t = '', i; for (i = 0; i < p.length; i++) if (p[i].type === 'text' && typeof p[i].text === 'string') t += p[i].text; return t; }
    function ylAudio(d) {
        var p = ylParts(d), i;
        for (i = 0; i < p.length; i++) if (p[i].type === 'audio' && typeof p[i].data === 'string' && p[i].data.length < 8000000) return { data: p[i].data, mime: String(p[i].mime_type || p[i].mimeType || '') };
        return null;
    }
    /** JSON-список из ответа: без ```-ограждений, с текстом до и после; {phrases:[…]} — тоже. Не нашли — null. */
    function ylJson(text) {
        var t = String(text === null || text === undefined ? '' : text), i, j, v, k, n = 0;
        if (t.length > 200000) return null;
        t = t.replace(/```[a-z]*/gi, '').replace(/^\s+|\s+$/g, '');
        try { v = JSON.parse(t); } catch (e) { v = undefined; }
        if (isArr(v)) return v;
        if (v && typeof v === 'object') { for (k in v) if (v.hasOwnProperty(k) && isArr(v[k])) return v[k]; return null; }
        for (i = t.indexOf('['); i >= 0 && n < 40; i = t.indexOf('[', i + 1)) {
            for (j = t.lastIndexOf(']'); j > i && n < 40; j = t.lastIndexOf(']', j - 1)) {
                n++;
                try { v = JSON.parse(t.slice(i, j + 1)); } catch (e2) { continue; }
                if (isArr(v)) return v;
            }
        }
        return null;
    }
    /** Число секунд: 12, «12.5», «1:05», «0:01:05»; не время — NaN. */
    function ylNum(v) {
        var m;
        if (typeof v === 'number') return isFinite(v) ? v : NaN;
        if (typeof v !== 'string') return NaN;
        v = v.replace(/^\s+|\s+$|s$/g, '');
        if (/^\d+(\.\d+)?$/.test(v)) return +v;
        m = /^(?:(\d{1,2}):)?(\d{1,3}):(\d{2}(?:\.\d+)?)$/.exec(v);
        return m ? (+m[1] || 0) * 3600 + +m[2] * 60 + +m[3] : NaN;
    }
    /** Фразы куска [a, b] → [{s, e, t}] по порядку, внутри куска, без пустых и наложений.
     *  Время в ответе бывает и от начала видео, и от начала куска (видели оба): что подходит большему числу фраз;
     *  поровну — от начала видео, как просили. */
    function ylNorm(list, a, b) {
        var raw = [], out = [], i, x, s, e, t, abs = 0, rel = 0, shift = 0, span = b - a, p;
        for (i = 0; isArr(list) && i < list.length && raw.length < 200; i++) {
            x = list[i];
            if (!x || typeof x !== 'object') continue;
            s = ylNum(x.s !== undefined ? x.s : x.start); e = ylNum(x.e !== undefined ? x.e : x.end);
            t = ytClean(typeof x.t === 'string' ? x.t : typeof x.text === 'string' ? x.text : '', YL_PH_MAX);
            if (!(s >= 0) || !t || /^[\s.,!?…-]*$/.test(t)) continue;
            raw.push({ s: s, e: e, t: t });
        }
        if (a > 0) {
            for (i = 0; i < raw.length; i++) { if (raw[i].s >= a - 1 && raw[i].s <= b + 1) abs++; if (raw[i].s <= span + 1) rel++; }
            if (rel > abs) shift = a;
        }
        for (i = 0; i < raw.length; i++) {
            s = raw[i].s + shift; e = raw[i].e + shift;
            if (s >= b - 0.2 || s < a - 3 || e <= a) continue;              // не из этого куска
            s = Math.max(a, s);
            if (!(e > s + 0.2)) e = s + 3;
            e = Math.min(b, e);
            out.push({ s: Math.round(s * 100) / 100, e: Math.round(e * 100) / 100, t: raw[i].t });
        }
        out.sort(function (x1, x2) { return x1.s - x2.s; });
        for (i = 1; i < out.length; i++) {
            p = out[i - 1];
            if (out[i].s - p.s < 0.05) { out.splice(i, 1); i--; continue; }   // повтор той же фразы
            if (out[i].s < p.e) p.e = out[i].s;                               // наложение — прежняя кончается, где началась новая
        }
        return out.slice(0, YL_PH_N);
    }
    /** Ответ с ошибкой → { k: 'fatal' | 'retry' | 'bad', text }. fatal — перевод остановить (ключ, квота, доступ);
     *  retry — подождать и спросить другую модель (503, 429, сеть, нет модели); bad — этот кусок или фраза не вышли. */
    function ylErr(status, body) {
        var m = '', d = null;
        try { d = JSON.parse(body); } catch (e) { d = null; }
        if (d && d.error && typeof d.error === 'object') m = String(d.error.message || '') + ' ' + String(d.error.status || '');
        else if (typeof body === 'string') m = body.slice(0, 300);
        if (!status || status === 429 || status >= 500 || status === 404) return { k: 'retry', text: '' };
        if (status === 400 || status === 401 || status === 403) {
            if (/api.?key|unauthenticated|not valid|API_KEY/i.test(m) || status === 401) return { k: 'fatal', text: 'Google не принял ключ Gemini.' };
            if (/quota|exceeded|resource.?exhausted|billing/i.test(m)) return { k: 'fatal', text: 'Google ограничил квоту. Проверьте проект в Google AI Studio.' };
            if (/permission|denied|not allowed|unsupported.*location|location.*not supported/i.test(m) || status === 403) return { k: 'fatal', text: 'Google не разрешил доступ к модели перевода.' };
        }
        return { k: 'bad', text: '' };
    }
    /** Запрос к Gemini: ключ — только заголовком. cb(код, текст, сколько ждать мс, истёк срок) — один раз; stop() — без ответа. */
    function ylPost(body, ms, cb) {
        var x = null, done = false, t = 0;
        function fin(status, text, wait, late) {
            if (done) return;
            done = true; clearTimeout(t);
            try { if (x) x.onload = x.onerror = null; } catch (e) {}
            cb(status, text, wait || 0, !!late);
        }
        try {
            x = new XMLHttpRequest();
            x.open('POST', YL_API, true);
            x.setRequestHeader('Content-Type', 'application/json');
            x.setRequestHeader('x-goog-api-key', ytKeyGet());
            x.onload = function () {
                var st = +x.status || 0, txt = typeof x.responseText === 'string' ? x.responseText : typeof x.response === 'string' ? x.response : '', h = '';
                if (st !== 200) { try { h = typeof x.getResponseHeader === 'function' ? x.getResponseHeader('Retry-After') : ''; } catch (e) { h = ''; } }
                fin(st, txt, st === 200 ? 0 : ylRetryMs(h, txt));
            };
            x.onerror = function () { fin(0, ''); };
            t = setTimeout(function () { try { x.abort(); } catch (e) {} fin(0, '', 0, true); }, ms);
            x.send(JSON.stringify(body));
        } catch (e) { setTimeout(function () { fin(0, ''); }, 0); }
        return { stop: function () { if (done) return; done = true; clearTimeout(t); try { x.onload = x.onerror = null; x.abort(); } catch (e) {} } };
    }
    /** Текст ошибки для журнала: без ключа, коротко. */
    function ylLogText(status, body) {
        var k = ytKeyGet(), m = String(body || '');
        if (k) m = m.split(k).join('***');
        m = ytClean(m.slice(0, 400), 160);
        return status + (m ? ' ' + m : '');
    }
    function ylTokens(lk, d) { var n = d && d.usage ? Math.max(0, +d.usage.total_input_tokens || 0) + Math.max(0, +d.usage.total_output_tokens || 0) : 0; lk.use.t += n; return n; }
    function ylSec(t0) { return Math.round((Date.now() - t0) / 100) / 10 + ' с'; }

    /* --- сеанс перевода по ссылке: s.lk --- */
    function ylState(s) {
        return { lang: s.language, chunks: [], ph: [], tr: null, tts: [], cur: null, held: 0, dur: 0, tm: 0, sm: 0, trWait: 0, ttsWait: 0, trFail: 0, ttsFail: 0,
            badRun: 0, ttsBad: 0, played: false, unduckAt: 0, use: { k: 0, q: 0, t: 0 }, saved: { k: 0, q: 0, t: 0 } };
    }
    function ylOn(s) {
        var Y = yt(), AC;
        if (!s || s.translating) return;
        if (s.live) { ytSay('Перевод прямых эфиров на этом устройстве пока недоступен.'); return; }
        if (!ytHasKey()) { ytSay('Перевод не подключён. Откройте «YouTube» и нажмите «Перевод» вверху.'); return; }
        try {
            AC = window.AudioContext || window.webkitAudioContext;
            if (!Y.ac) { Y.ac = new AC(); Y.bus = null; Y.busGain = null; }
            if (Y.ac.resume) Y.ac.resume();
        } catch (e) { ytSay('Звук перевода на этом устройстве недоступен.'); return; }
        s.translating = true; s.language = ytLang(); s.jumped = false;
        if (!s.lk || s.lk.lang !== s.language) s.lk = ylState(s);         // выключили и включили на том же языке — готовое не выбрасываем
        s.lk.trFail = s.lk.ttsFail = 0; s.lk.trWait = s.lk.ttsWait = 0; s.lk.played = false;
        ylReopen(s, ylClock(s));
        ytSay('Перевод готовится… Голос начнётся через 10–20 секунд.', true);
    }
    /** Всё, что идёт сейчас, — остановить: запросы, голос; готовые фразы и голос остаются (в пределах YL_KEEP). */
    function ylStop(s) {
        var lk = s.lk, i, b;
        if (!lk) return;
        ylQuiet(s);
        if (lk.tr) { lk.tr.h.stop(); if (lk.tr.c.st === 'load') lk.tr.c.st = 'wait'; lk.tr = null; }
        for (i = 0; i < lk.tts.length; i++) { lk.tts[i].h.stop(); if (lk.tts[i].b.st === 'load') lk.tts[i].b.st = 'new'; }
        lk.tts = [];
        for (i = 0; i < lk.ph.length; i++) { b = lk.ph[i]; if (b.st === 'dec') b.st = 'new'; }
    }
    function ylOff(s, text) {
        if (!s) return;
        s.translating = false;
        ylStop(s); ytVoiceOff(s);
        ytSay(text || 'Перевод выключен. Включить — кнопка «Перевод» в плеере или зелёная на пульте.');
    }
    function ylFail(s, text) { ylLog('перевод остановлен: ' + text); ylOff(s, text); }
    /** Язык или голос сменили на ходу. Язык — переводим заново; голос — тот же текст, голос заново. */
    function ylRestart(s, text) {
        var lk = s && s.lk, i, b;
        if (!s || !s.translating) { if (text) ytSay(text); return; }
        ylStop(s); ytVoiceOff(s);
        s.language = ytLang();
        if (!lk || lk.lang !== s.language) s.lk = ylState(s);
        else for (i = 0; i < lk.ph.length; i++) { b = lk.ph[i]; ylFree(s, b); if (b.st !== 'done' && b.st !== 'skip') b.st = 'new'; }
        s.lk.played = false;
        ylReopen(s, ylClock(s));
        ytSay(text + '…', true);
    }
    /** Конец сеанса: всё остановить и отпустить, голос — из памяти. */
    function ylEnd(s) {
        var lk = s.lk, i;
        if (!lk) return;
        ylUseSave(s);
        ylStop(s);
        for (i = 0; i < lk.ph.length; i++) lk.ph[i].buf = null;
        lk.ph = []; lk.chunks = []; lk.held = 0;
        s.lk = null;
    }
    function ylFree(s, b) { if (b.buf) { s.lk.held = Math.max(0, s.lk.held - b.dur); b.buf = null; } }
    /** Голоса больше YL_KEEP секунд: сначала уже прозвучавшее (старое первым), потом то, что дальше всего впереди.
     *  Ближние YL_TTS_AHEAD секунд не трогаем — иначе голос тут же заказывался бы снова. */
    function ylTrim(s, now) {
        var lk = s.lk, i, p, list = [];
        if (lk.held <= YL_KEEP) return;
        for (i = 0; i < lk.ph.length; i++) { p = lk.ph[i]; if (p.buf && (!lk.cur || lk.cur.p !== p) && (p.e < now || p.s > now + YL_TTS_AHEAD)) list.push(p); }
        list.sort(function (x, y) { var bx = x.e < now, by = y.e < now; return bx !== by ? (bx ? -1 : 1) : bx ? x.s - y.s : y.s - x.s; });
        for (i = 0; i < list.length && lk.held > YL_KEEP; i++) { p = list[i]; ylFree(s, p); if (p.st === 'ok') p.st = 'new'; }
    }
    /** Время плеера. Мост YouTube сообщает время не каждые 200 мс — между сообщениями досчитываем сами (не больше 1,5 с). */
    function ylClock(s) {
        var v = ytVideo(), t = v ? +v.currentTime || 0 : 0;
        if (s.pausedNow || s.lastT < 0) return t;
        return Math.max(t, s.lastT + Math.min(1.5, Math.max(0, (Date.now() - s.lastTAt) / 1000)));
    }
    /** Пауза моста: стоит paused и время не идёт 0,4 с — пауза; время не идёт 2,5 с (буферизация) — тоже. */
    function ylPaused(s, v, nowMs) { return (v.paused === true && nowMs - s.lastTAt > 400) || nowMs - s.lastTAt > 2500; }
    function ylHold(s, on) { if (!on) return; ylQuiet(s); if (s.lk) s.lk.unduckAt = 0; ytUnduck(s); }
    /** Кусок нужен с места now: ещё не проехан и не слишком далеко впереди. */
    function ylUseful(c, now) { return c.b > now + 1 && c.a <= now + YL_LEAD + YL_AHEAD; }
    /** Включение или перемотка: голос молчит; заказанный голос и перевод куска не отсюда — в мусор (не держат новый);
     *  готовое после нового места — снова к показу. Перевод пойдёт от места плеера (ylNext), не с начала видео. */
    function ylReopen(s, now) {
        var lk = s.lk, i, b, c, n = 0;
        ylQuiet(s);
        for (i = 0; i < lk.tts.length; i++) { lk.tts[i].h.stop(); if (lk.tts[i].b.st === 'load') lk.tts[i].b.st = 'new'; n++; }
        lk.tts = [];
        if (lk.tr && !ylUseful(lk.tr.c, now)) { lk.tr.h.stop(); lk.tr.c.st = 'wait'; lk.tr = null; n++; }
        for (i = lk.chunks.length - 1; i >= 0; i--) { c = lk.chunks[i]; if (c.st === 'wait' && !ylUseful(c, now)) lk.chunks.splice(i, 1); }   // не переведённое не отсюда — забыть
        for (i = 0; i < lk.ph.length; i++) {
            b = lk.ph[i];
            if (b.s >= now - 0.5 && (b.st === 'done' || b.st === 'skip')) b.st = b.buf ? 'ok' : 'new';
        }
        lk.trWait = Math.min(lk.trWait, Date.now()); lk.trFail = 0;
        if (n) ylLog('с места ' + Math.round(now) + ' с: отменено запросов — ' + n);
    }
    function ylQuiet(s) {
        var lk = s.lk, c = lk && lk.cur;
        if (!c) return;
        lk.cur = null;
        c.node.onended = null;
        try { c.node.stop(); } catch (e) {}
        try { c.node.disconnect(); } catch (e2) {}
        lk.unduckAt = Date.now() + 700;
    }
    /** Докуда от now перевод уже есть или готовится: идём по кускам встык (кусок, начинающийся в пределах YL_LEAD
     *  впереди, тоже считается — его готовим как раз к этому месту). Ничего — сам now. */
    function ylFront(lk, now) {
        var t = now, i, c, moved = true, n = 0;
        while (moved && n++ < 300) {
            moved = false;
            for (i = 0; i < lk.chunks.length; i++) { c = lk.chunks[i]; if (c.b > t + 0.5 && c.a <= t + YL_LEAD + 0.5) { t = c.b; moved = true; break; } }
        }
        return t;
    }
    /** Следующий кусок к переводу: сначала повтор (другой слой, сбой), потом продолжение встык, пока впереди меньше 40 с.
     *  Ничего не покрывает место плеера — короткий кусок с YL_LEAD впереди (включили посреди видео, перемотали). */
    function ylNext(s, now) {
        var lk = s.lk, i, c, f, a, b, fresh;
        for (i = 0; i < lk.chunks.length; i++) { c = lk.chunks[i]; if (c.st === 'wait' && ylUseful(c, now)) return c; }
        f = ylFront(lk, now);
        if (f - now >= YL_AHEAD) return null;
        fresh = f === now;
        a = !fresh ? f : now < 2 ? 0 : Math.ceil(now + YL_LEAD);                // в самом начале видео — с 0: плеер ещё грузится
        if (lk.dur > 0 && a >= lk.dur - 1) return null;
        b = a + (fresh ? YL_FIRST : YL_CHUNK);
        if (lk.dur > 0) b = Math.min(b, Math.ceil(lk.dur));
        for (i = 0; i < lk.chunks.length; i++) if (lk.chunks[i].a >= a && lk.chunks[i].a < b) b = lk.chunks[i].a;   // впереди уже есть — встык
        if (b - a < 2) return null;
        c = { a: a, b: b, st: 'wait', layer: 'transcript', first: fresh };
        lk.chunks.push(c);
        lk.chunks.sort(function (x, y) { return x.a - y.a; });
        if (lk.chunks.length > 150) lk.chunks.splice(0, 1);
        return c;
    }
    /** Сбой Google (503, 429, сеть, нет ответа). Перевод: сразу следующая модель; все модели подряд — пауза 2–4–8–16–30 с.
     *  Голос: пауза 2–4–8–16–30 с (или сколько просит Google) и другая модель голоса. Стоп — только после 20 сбоев подряд. */
    function ylBack(s, tts, status, ask) {
        var lk = s.lk, n, wait, L = tts ? YL_TTS_MODELS : YL_TR_MODELS;
        if (tts) { n = ++lk.ttsFail; lk.sm = (lk.sm + 1) % L.length; wait = Math.max(ask, Math.min(YL_WAIT_MAX, 2000 * Math.pow(2, n - 1))); lk.ttsWait = Date.now() + wait; }
        else { n = ++lk.trFail; lk.tm = (lk.tm + 1) % L.length; wait = n < L.length ? 0 : Math.max(ask, Math.min(YL_WAIT_MAX, 2000 * Math.pow(2, n - L.length))); lk.trWait = Date.now() + wait; }
        ylLog((tts ? 'голос' : 'перевод') + ': сбой ' + n + ' подряд — ' + (wait ? 'ждём ' + Math.round(wait / 1000) + ' с, ' : '') + 'дальше модель ' + L[tts ? lk.sm : lk.tm]);
        if (n >= YL_FAILS) return ylFail(s, status === 404 ? 'Модели перевода Google сейчас недоступны.' : status === 429 || status >= 500 ? 'Google сейчас перегружен. Перевод остановлен — включите его позже.' : 'Связь с Google прервана.');
        if (!lk.played) ytSay(wait ? 'Перевод: Google перегружен — ждём ' + Math.ceil(wait / 1000) + ' с и пробуем снова…' : 'Перевод: Google не ответил — пробуем другую модель…', true);
        else if (wait >= 4000) ytSay('Перевод: Google перегружен — голос продолжится через ' + Math.ceil(wait / 1000) + ' с.');
    }
    function ylTr(s, c) {
        var lk = s.lk, model = YL_TR_MODELS[lk.tm], layer = c.layer, job = { c: c, h: null }, t0 = Date.now();
        c.st = 'load';
        lk.tr = job; lk.use.q++;
        job.h = ylPost(ylTrBody(s.id, model, layer, c.a, c.b, lk.lang), YL_TR_MS, function (status, text, ask, late) {
            var d = null, arr, ph, bl, er, i, tok;
            if (yt().ses !== s || s.lk !== lk || lk.tr !== job) return;
            lk.tr = null;
            if (status !== 200) {
                er = ylErr(status, text);
                ylLog('перевод ' + ylSpan(c) + ' (' + model + ', ' + layer + '): ' + (late ? 'нет ответа за ' + YL_TR_MS / 1000 + ' с' : ylLogText(status, text)) + ' за ' + ylSec(t0));
                if (er.k === 'fatal') return ylFail(s, er.text);
                if (er.k === 'retry') { c.st = 'wait'; return ylBack(s, false, status, ask); }
                if (layer === 'transcript') { c.layer = 'audio'; c.st = 'wait'; return; }
                return ylBad(s, c);
            }
            lk.trFail = 0;
            try { d = JSON.parse(text); } catch (e) { d = null; }
            tok = ylTokens(lk, d);
            arr = d ? ylJson(ylText(d)) : null;
            ph = arr ? ylNorm(arr, c.a, c.b) : null;
            if ((!ph || !ph.length) && layer === 'transcript') {                // субтитров нет — слушает звук
                ylLog('перевод ' + ylSpan(c) + ' (' + model + ', transcript): ' + (ph ? 'пусто' : 'не разобрать') + ' за ' + ylSec(t0) + ' — ещё раз слоем audio');
                c.layer = 'audio'; c.st = 'wait'; return;
            }
            if (!ph) { ylLog('перевод ' + ylSpan(c) + ' (' + model + ', audio): ответ не разобрать за ' + ylSec(t0)); return ylBad(s, c); }
            c.st = 'ok'; lk.badRun = 0; lk.use.k += c.b - c.a;
            bl = ylBlocks(ph, c.first && !lk.played);
            for (i = 0; i < bl.length; i++) { bl[i].st = 'new'; bl[i].buf = null; bl[i].dur = 0; lk.ph.push(bl[i]); }
            lk.ph.sort(function (x, y) { return x.s - y.s; });
            ylLog('перевод ' + ylSpan(c) + ' (' + model + ', ' + layer + '): 200 за ' + ylSec(t0) + ', фраз ' + ph.length + ' → блоков ' + bl.length + ', токенов ' + tok);
            if (!ph.length && !lk.played) ytSay('В этой части видео речи нет — голос начнётся, когда заговорят.', true);
        });
    }
    function ylBad(s, c) {
        var lk = s.lk;
        c.st = 'bad'; lk.badRun++;
        if (lk.badRun >= 3) return ylFail(s, 'Gemini не смог разобрать это видео — перевод недоступен.');
        if (!lk.played) ytSay('Gemini не разобрал речь в этой части видео — переводим дальше…', true);
    }
    /** Голос блока — один запрос: WAV из ответа → decodeAudioData; не вышло — разбираем WAV / PCM 16 бит сами. */
    function ylTts(s, b) {
        var lk = s.lk, model = YL_TTS_MODELS[lk.sm], job = { b: b, h: null }, t0 = Date.now();
        b.st = 'load'; lk.use.q++;
        job.h = ylPost(ylTtsBody(model, b.t, s.voiceOff ? '' : ytVoice()), YL_TTS_MS, function (status, text, ask, late) {
            var d = null, au, er, bytes, tok;
            if (yt().ses !== s || s.lk !== lk) return;
            if (lk.tts.indexOf(job) >= 0) lk.tts.splice(lk.tts.indexOf(job), 1);
            if (b.st !== 'load') return;
            if (status !== 200) {
                er = ylErr(status, text);
                ylLog('голос блока ' + ylSpan(b) + ' (' + model + '): ' + (late ? 'нет ответа за ' + YL_TTS_MS / 1000 + ' с' : ylLogText(status, text)) + ' за ' + ylSec(t0));
                if (er.k === 'fatal') return ylFail(s, er.text);
                if (er.k === 'retry') { b.st = 'new'; return ylBack(s, true, status, ask); }
                b.st = 'bad';
                if (++lk.ttsBad >= 3 && !s.voiceOff && ytVoice()) { s.voiceOff = true; lk.ttsBad = 0; ylLog('выбранный голос не принят — обычный'); }
                return;
            }
            lk.ttsFail = 0; lk.ttsBad = 0;
            try { d = JSON.parse(text); } catch (e) { d = null; }
            tok = ylTokens(lk, d);
            au = d ? ylAudio(d) : null;
            bytes = au ? ylBytes(au.data) : null;
            if (!bytes || !bytes.length) { b.st = 'bad'; ylLog('голос блока ' + ylSpan(b) + ' (' + model + '): 200, но звука в ответе нет'); return; }
            b.st = 'dec';
            ylDecode(bytes, au.mime, function (ab) {
                if (yt().ses !== s || s.lk !== lk || b.st !== 'dec') return;
                if (!ab || !(ab.duration > 0)) { b.st = 'bad'; ylLog('голос блока ' + ylSpan(b) + ': звук не разобрать'); return; }
                b.buf = ab; b.dur = ab.duration; b.st = 'ok'; lk.held += ab.duration;
                ylLog('голос блока ' + ylSpan(b) + ' (' + model + '): 200 за ' + ylSec(t0) + ', звука ' + Math.round(ab.duration * 10) / 10 + ' с, токенов ' + tok);
                ylTrim(s, ylClock(s));
            });
        });
        lk.tts.push(job);
    }
    function ylBytes(b64) {
        var raw, out, i;
        try { raw = atob(String(b64).replace(/\s+/g, '')); } catch (e) { return null; }
        out = new Uint8Array(raw.length);
        for (i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
        return out;
    }
    /** WAV (RIFF, PCM 16 бит) или голый PCM 16 бит → AudioBuffer; не похоже — null. */
    function ylPcm(bytes, mime) {
        var ac = yt().ac, rate = 24000, ch = 1, bits = 16, off = -1, len = 0, p = 12, id, n, dv, ab, i, c, k, out, m;
        if (!ac || !bytes || bytes.length < 4) return null;
        dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        if (bytes.length > 44 && String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]) === 'RIFF') {
            while (p + 8 <= bytes.length) {
                id = String.fromCharCode(bytes[p], bytes[p + 1], bytes[p + 2], bytes[p + 3]); n = dv.getUint32(p + 4, true);
                if (id === 'fmt ') { ch = dv.getUint16(p + 10, true) || 1; rate = dv.getUint32(p + 12, true) || 24000; bits = dv.getUint16(p + 22, true); }
                else if (id === 'data') { off = p + 8; len = Math.min(n, bytes.length - off); break; }
                p += 8 + n + (n % 2);
            }
        } else if (/pcm|l16/i.test(mime)) { off = 0; len = bytes.length; m = /rate=(\d+)/i.exec(mime); if (m) rate = +m[1]; }
        if (off < 0 || bits !== 16 || ch < 1 || ch > 2 || rate < 8000 || rate > 96000) return null;
        n = Math.floor(len / (2 * ch));
        if (!n) return null;
        try {
            ab = ac.createBuffer(ch, n, rate);
            for (c = 0; c < ch; c++) { out = ab.getChannelData(c); for (i = 0, k = off + c * 2; i < n; i++, k += 2 * ch) out[i] = dv.getInt16(k, true) / 32768; }
        } catch (e) { return null; }
        return ab;
    }
    function ylDecode(bytes, mime, cb) {
        var ac = yt().ac, done = false, buf;
        function fin(ab) { if (done) return; done = true; cb(ab); }
        if (!ac) return fin(null);
        if (/pcm|l16/i.test(mime) && !/wav/i.test(mime)) return fin(ylPcm(bytes, mime));
        try {
            buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
            ac.decodeAudioData(buf, function (ab) { fin(ab); }, function () { fin(ylPcm(bytes, mime)); });
        } catch (e) { fin(ylPcm(bytes, mime)); }
    }
    /** Блок зазвучал: не влезает до начала следующего блока — быстрее, до 1,25. */
    function ylStart(s, p, i, now) {
        var Y = yt(), lk = s.lk, next = null, k, slot, rate = 1, node;
        for (k = i + 1; k < lk.ph.length; k++) if (lk.ph[k].s > p.s + 0.05) { next = lk.ph[k].s; break; }
        slot = (next !== null ? next : Math.max(p.e, p.s + p.dur)) - now;
        if (p.dur > slot) rate = slot > 0 ? Math.min(YL_FAST, p.dur / slot) : YL_FAST;
        p.st = 'done';
        try {
            node = Y.ac.createBufferSource(); node.buffer = p.buf; node.connect(ytBus());
            node.playbackRate.value = rate;
            node.onended = function () { if (lk.cur && lk.cur.node === node) { lk.cur = null; lk.unduckAt = Date.now() + 700; } try { node.disconnect(); } catch (e) {} };
            node.start(0);
        } catch (e) { ylLog('блок ' + ylSpan(p) + ': звук не запустить — ' + (e && e.message)); return; }
        lk.cur = { node: node, p: p, rate: rate, until: Date.now() + p.dur / rate * 1000 + 400 };
        lk.unduckAt = 0;
        ylLog('блок ' + ylSpan(p) + ': звучит' + (now - p.s > 0.3 ? ', опоздание ' + Math.round((now - p.s) * 10) / 10 + ' с' : '') + (rate > 1 ? ', скорость ' + Math.round(rate * 100) / 100 : ''));
        ytDuck(s);
        if (!lk.played) { lk.played = true; ytSay('Перевод идёт: ' + YT_LANG_NAME[s.language] + '. Настройки — кнопка «Перевод» в плеере (на пульте: зелёная — выключить, жёлтая — язык).'); }
    }
    function ylDrop(lk, c) { var i = lk.chunks.indexOf(c); if (i >= 0) lk.chunks.splice(i, 1); }
    /** Раз в 200 мс (ytTick): перемотка, отмена проеханного, следующий кусок, голос следующего блока, игра блока. */
    function ylTick(s, v) {
        var lk = s.lk, now, d, i, p, c, late;
        if (!lk || !s.translating || s.resume) return;              // «Продолжить просмотр»: ждём перехода на своё место
        d = +v.duration; if (d > 0 && isFinite(d)) lk.dur = d;
        now = ylClock(s);
        if (s.jumped) { s.jumped = false; ylLog('перемотка на ' + Math.round(now) + ' с — перевод с нового места'); ylReopen(s, now); }
        // перевод куска, который плеер уже проехал, — отменить: он не держит следующий
        if (lk.tr && lk.tr.c.b <= now + 1) { c = lk.tr.c; lk.tr.h.stop(); lk.tr = null; ylDrop(lk, c); ylLog('перевод ' + ylSpan(c) + ': плеер уже проехал — отменён'); }
        for (i = lk.chunks.length - 1; i >= 0; i--) { c = lk.chunks[i]; if (c.st === 'wait' && c.b <= now + 1) { lk.chunks.splice(i, 1); ylLog('перевод ' + ylSpan(c) + ': плеер уже проехал — не нужен'); } }
        if (!lk.tr && Date.now() >= lk.trWait) { c = ylNext(s, now); if (c) ylTr(s, c); }
        if (!s.translating) return;
        // голос, что не успеет к своему блоку, — отменить
        for (i = 0; i < lk.tts.length; i++) {
            p = lk.tts[i].b;
            if (now - p.s > ylLateOk(p)) { lk.tts[i].h.stop(); lk.tts.splice(i, 1); i--; p.st = 'skip'; ylLog('голос блока ' + ylSpan(p) + ': плеер уже проехал — отменён'); }
        }
        // голос: по одному запросу разом, блоки по порядку, только на YL_TTS_AHEAD с вперёд
        if (lk.tts.length < YL_TTS_MAX && Date.now() >= lk.ttsWait) {
            for (i = 0; i < lk.ph.length; i++) {
                p = lk.ph[i];
                if (p.s > now + YL_TTS_AHEAD) break;
                if (p.st !== 'new' || p.s <= now - 0.5) continue;
                if (!s.pausedNow && p.s + ylLateOk(p) < now + YL_TTS_EST) { p.st = 'skip'; ylLog('голос блока ' + ylSpan(p) + ': пропуск — к сроку не успеть, не заказываем'); continue; }
                ylTts(s, p); break;
            }
        }
        if (s.pausedNow || !s.translating) return;
        if (lk.cur && Date.now() >= lk.cur.until) { lk.cur.node.onended = null; try { lk.cur.node.disconnect(); } catch (e) {} lk.cur = null; lk.unduckAt = Date.now() + 700; }
        if (!lk.cur) {
            for (i = 0; i < lk.ph.length; i++) {
                p = lk.ph[i];
                if (p.st === 'done' || p.st === 'skip' || p.st === 'bad') continue;
                if (p.s > now + 0.05) break;
                late = now - p.s;
                if (late > ylLateOk(p)) {                                 // опоздал — мимо (и голос, что ещё в пути)
                    ylLog('блок ' + ylSpan(p) + ': пропуск — ' + (p.st === 'ok' ? 'голос готов, но опоздал на ' + Math.round(late * 10) / 10 + ' с' : 'голос не готов к сроку'));
                    p.st = 'skip'; ylFree(s, p); continue;
                }
                if (p.st === 'ok') ylStart(s, p, i, now);
                break;
            }
        }
        if (!lk.cur && lk.unduckAt && Date.now() >= lk.unduckAt) { lk.unduckAt = 0; ytUnduck(s); }   // пауза между блоками короче 0,7 с — оригинал не дёргаем
        ylTrim(s, now);
    }
    /** Расход за день: минуты переведённого видео, запросы, токены (цены этих моделей неизвестны — без $). */
    function ylUseSave(s) {
        var lk = s.lk, u, dk, dq, dt;
        if (!lk) return;
        dk = lk.use.k - lk.saved.k; dq = lk.use.q - lk.saved.q; dt = lk.use.t - lk.saved.t;
        if (!(dk > 0) && !(dq > 0) && !(dt > 0)) return;
        u = ytUse(); u.k += dk; u.q += dq; u.t += dt;
        lsSet(YT_USE, JSON.stringify(u));
        lk.saved = { k: lk.use.k, q: lk.use.q, t: lk.use.t };
    }
    /* ---------- настройки ---------- */

    /** «Стрим» в списке стилей (bsstyle.js): ТВ с «Получать новые версии первым» (bs_beta) или он уже выбран. */
    function offered() {
        var v = lsGet('bs_home_style');
        if (v && v.charAt(0) === '"') v = v.slice(1, -1);
        return true;        // «Стрим» теперь предлагаем всем (выбор вида, bslook.js); раньше: bs_beta или уже выбран
    }
    function addSettings() {
        if (!window.Lampa || !Lampa.SettingsApi || !offered()) return;    // цвет акцента — только там, где есть сам «Стрим»
        Lampa.SettingsApi.addParam({
            component: 'bs_update',
            param: { name: KEY_ACCENT, type: 'select', values: ACCENTS, 'default': 'red' },
            field: { name: 'Цвет акцента «Стрима»', description: 'Для стиля главной «Стрим (как Netflix)»' },
            onChange: function (v) { lsSet(KEY_ACCENT, ACCENTS.hasOwnProperty(v) ? v : 'red'); if (S.on) addCss(); }
        });
        // «Профиль» — первым в разделе «Sunic Apps» (вместо пункта полосы «Профиль»), только в «Стриме» и если у Lampa он есть
        Lampa.SettingsApi.addParam({
            component: APPS,
            param: { name: 'bs_stream_profile', type: 'button' },
            field: { name: 'Профиль', description: 'Сменить профиль Lampa' },
            onRender: function (item) { try { item.toggleClass('hide', !(S.on && $('.head .open--profile').length)); } catch (e) {} },
            onChange: function () { step('профиль', profile); }
        });
    }
    // BSStyle переключает оформление синхронно после BSStream.disable().
    // Правила «Подборок» живут в его таблице стилей и удаляются вместе с ней.
    function collectionFocusCss() {
        var sheet = document.getElementById('bs-style-css');
        if (!sheet || sheet.bsCollectionFocus || !hasCls(document.body, 'bs-style-podborki')) return;
        sheet.appendChild(document.createTextNode('.bs-home--podborki .items-line .card.focus{z-index:1}' +
            '@media(max-width:1600px){.bs-home--podborki .card.focus .card__view:after{border-width:4px}}' +
            // Под афишей помещаются постер ×1,2, три строки названия и год.
            '.bs-home--podborki .bs-hero{max-height:11em}'));
        sheet.bsCollectionFocus = true;
    }
    function start() {
        try { addSettings(); } catch (e) { log('настройки', e && e.message); }
        try { svcForget(); } catch (e) { log('сервис', e && e.message); }
        if (fn(S2(), 'current') && S2().current() === 'podborki') frame(collectionFocusCss);
    }

    /* ---------- оформление: только transform и opacity, без blur и backdrop-filter (слабые ТВ) ---------- */
    function css(A) {
        var tr = function (p, v) { return '-webkit-' + p + ':' + v + ';' + p + ':' + v; };
        var flex = 'display:-webkit-box;display:-webkit-flex;display:flex', row = flex + ';-webkit-box-align:center;-webkit-align-items:center;align-items:center';
        var grad = function (dir, wdir, stops) { return 'background:-webkit-linear-gradient(' + wdir + ',' + stops + ');background:linear-gradient(' + dir + ',' + stops + ')'; };
        var clamp = function (n) { return 'overflow:hidden;display:-webkit-box;-webkit-line-clamp:' + n + ';-webkit-box-orient:vertical'; };
        var SB = 'body.bs-stream:not(.settings--open) ';
        var TK = 'body.bs-stream.bs-turk-on:not(.settings--open) .selectbox__';
        /* Вид D (владелец 2026-12-03, _docs/mockups/buttons-live-D.gif) — как в Google TV (androidx.tv.material3): фон — ночь,
         * поверхности — сумерки / вечер, текст — экран / туман. Кнопка — «таблетка»: без фокуса вечер .8 и текст .8, в фокусе
         * белая, тёмный текст, рост 1.1 и матовая кромка внутри заливки. Карточка — скругление 8dp, в фокусе рост 1.1 и светлая рамка
         * (4 px при 1280, 5 px при 1920), без свечения. Солнце — ТОЛЬКО прогресс и значок «новый». Движется только
         * transform и opacity (.16 с): белая заливка и рамка — слой (::before / ::after), проявляется прозрачностью. Цвет
         * подписи меняется шагом (переход цвета 0 с с задержкой — без промежуточных кадров) в тот момент, когда заливка проявилась
         * на ~30 %: в фокус — через 12 мс, из фокуса — через 34 мс (заливка гаснет той же кривой). До шага читается прежний цвет
         * подписи, после — новый: подпись видна весь переход (_docs/review-2.4.20/3-motion.md, п. 5; замер контраста —
         * browser-smoke --card-buttons-only). Анимацию фокуса ядра (advanced--animation: прыжок 1.1 → .9 → 1) у своих кнопок и
         * карточек отключаем — она спорила бы с ростом.
         * Слабый ТВ (bs-stream-lite) — без переходов. */
        var NIGHT = '#0B1326', DUSK = '#17213D', EVE = '#26345A', SCR = '#F3F5FA', FOG = '#A9B3CB', SUN = '#FFB547';
        var EASE = 'cubic-bezier(.2,.8,.2,1)', NA = function (a) { return 'rgba(11,19,38,' + a + ')'; };
        // кнопка и вкладка без фокуса на кадре афиши: сплошной «вечер» + светлая кромка (владелец 2026-12-04: полупрозрачные
        // тёмные плашки терялись на пёстром кадре); кромка — внутренняя тень, размеры не меняет; SEL — выбранная вкладка
        // кромка .5 + тень кадра под вкладками (.8) и под текстом (.9): край плашки не слабее 3 : 1 к любому кадру (на белом
        // кадре под тенью .8 фон не ярче #3C4251, кромка на «вечере» — #8D95AA: 3.3 : 1)
        // SEL к фону строки вкладок (DUSK #17213D): 3.14 : 1 (тестер 2.4.25: прежний #4F5B7A — 2.35 : 1, меньше 3 : 1 для
        // не-текста); белый текст на SEL — 4.6 : 1; от белой вкладки в фокусе отличается ясно
        var SEL = '#606E93';
        // «Смотреть» на «Всё» — наш синий (белый текст 8 : 1); у вкладки сервиса — его плитка (ALL_SVC: tile)
        var MAINB = '#2B4A8F';
        var BTN = 'rgba(38,52,90,.8)', BTX = 'rgba(243,245,250,.8)', INK = '#46506A', PILL = '1.5em', CARD_R = '.7em';
        // тёмный ободок снаружи светлой рамки (сплошной, без размытия — не свечение): рамка читается и на светлом кадре
        // (_docs/review-2.4.20/5-frames-colour.md, F3); .14em — 2 px при 1280, 3 px при 1920
        var HALO = '0 0 0 .14em rgba(11,19,38,.9)';
        var rowRing = '.bs-sh .card .card__view:after,.bs-sh .card.focus .card__view:after,.bs-sh .card.hover .card__view:after';
        var MOVE = 'transform .16s ' + EASE, STEP = 'color 0s linear .034s', STEP_IN = 'color 0s linear .012s';
        var sels = function (sel, sfx) { return sel.split(',').map(function (s) { return s + sfx; }).join(','); };
        var lite = function (sel, sfx) { return sel.split(',').map(function (s) { return (/^body\./.test(s) ? s.replace(/^body/, 'body.bs-stream-lite') : 'body.bs-stream-lite ' + s) + (sfx || ''); }).join(','); };
        var trans = function (v) { return '-webkit-transition:' + v.replace(/transform/g, '-webkit-transform') + ';transition:' + v; };
        // кнопка: sel — элементы (через запятую); белая заливка — слой ::before; scale — рост в фокусе (0 — без роста)
        var focusFill = function (sel, scale) {
            scale = scale === undefined ? 1.1 : scale;
            return [sels(sel, '') + '{position:relative;z-index:0;' + trans(MOVE + ',' + STEP) + '}',
                sels(sel, ':before') + '{content:"";position:absolute;left:0;top:0;right:0;bottom:0;z-index:-1;border-radius:inherit;pointer-events:none;' +
                    'border:4px solid #74829D;background:' + SCR + ';box-shadow:none;opacity:0;' + tr('transition', 'opacity .16s ' + EASE) + '}',
                sels(sel, '.focus') + '{color:' + NIGHT + ';' + trans(MOVE + ',' + STEP_IN) + (scale ? ';' + tr('transform', 'scale(' + scale + ')') : '') + '}',
                sels(sel, '.focus:before') + '{opacity:1}',
                lite(sel) + ',' + lite(sel, '.focus') + ',' + lite(sel, ':before') + '{' + tr('transition', 'none') + '}'];
        };
        // рамка карточки: fs — шрифт элемента (рамка .22em от основы Lampa), снаружи по краю
        var cardBorder = function (fs) {
            var w = Math.round(22 / fs) / 100;
            return 'content:"";position:absolute;left:-' + w + 'em;top:-' + w + 'em;right:-' + w + 'em;bottom:-' + w + 'em;border:' + w + 'em solid ' + SCR + ';border-radius:' + (Math.round(92 / fs) / 100) + 'em;' +
                'background:none;box-shadow:' + HALO + ';pointer-events:none;opacity:0;' + tr('transition', 'opacity .16s ' + EASE);
        };
        // карточка / плитка: светлая рамка — слой pe (':before' / ':after'), рост scale
        var focusCard = function (sel, fs, scale, pe) {
            pe = pe || ':before';
            return [sels(sel, '') + '{position:relative;' + trans(MOVE) + '}',
                sels(sel, pe) + '{' + cardBorder(fs) + '}',
                sels(sel, '.focus') + '{' + tr('transform', 'scale(' + scale + ')') + '}',
                sels(sel, '.focus' + pe) + '{opacity:1}',
                lite(sel) + ',' + lite(sel, pe) + '{' + tr('transition', 'none') + '}'];
        };
        var out = [
            /* полоса слева — меню Lampa */
            'body.bs-stream-rail .wrap__left--hidden{visibility:visible}',
            'body.bs-stream .wrap__left{z-index:20}',
            'body.bs-stream-rail:not(.bs-stream-all) .menu .menu__item:not(.bs-sn),body.bs-stream-rail:not(.bs-stream-all) .menu__split{display:none}',
            'body.bs-stream .menu .menu__list{' + flex + ';-webkit-box-orient:vertical;-webkit-flex-direction:column;flex-direction:column}',
            'body.bs-stream .menu .menu__item{-webkit-box-ordinal-group:51;-webkit-order:50;order:50;background:transparent;color:' + FOG + '}',
            'body.bs-stream-rail:not(.bs-stream-all) .menu{padding-top:6em}',
            'body.bs-stream .menu .menu__item{border-radius:' + PILL + '}',
            'body.bs-stream .menu .menu__item.focus,body.bs-stream .menu .menu__item.hover{background:transparent;color:' + NIGHT + ';' + tr('transform', 'none') + '}',
            'body.bs-stream .menu .menu__item.hover:not(.focus){color:' + SCR + '}',
            'body.bs-stream .menu .menu__item.focus .menu__text{font-weight:700}',
            'body.bs-stream .menu .menu__item.focus .menu__ico [stroke]{stroke:' + NIGHT + '}',
            'body.bs-stream .menu .menu__item.hover:not(.focus) .menu__ico [stroke]{stroke:#fff}',
            'body.bs-stream .menu .menu__item.focus .menu__ico path[fill]:not([fill="none"]){fill:' + NIGHT + '}',
            'body.bs-stream .menu .menu__item.hover:not(.focus) .menu__ico path[fill]:not([fill="none"]){fill:#fff}',
            'body.bs-stream .menu .menu__item.focus .menu__ico img{-webkit-filter:invert(1);filter:invert(1)}',
            'body.bs-stream .menu .bs-sn--on{color:' + SCR + '}',
            'body.bs-stream .menu .bs-sn--on:after{content:"";position:absolute;left:.25em;top:30%;bottom:30%;width:.22em;border-radius:.11em;background:' + SCR + '}',
            'body.bs-stream .menu .bs-sn--on.focus:after{background:' + NIGHT + '}',
            'body.bs-stream .menu .menu__item[data-action^="bs_stream_"] .menu__ico svg{width:1.6em;height:1.6em}',
            'body.bs-stream.menu--open .wrap__left:before{content:"";position:fixed;left:0;top:0;bottom:0;width:60em;z-index:-1;pointer-events:none;' + grad('90deg', 'left', NA('.98') + ' 0%,' + NA('.98') + ' 42%,' + NA('.7') + ' 68%,' + NA(0) + ' 100%') + '}',
            // ПК и телефон (bs-tn-web; ТВ — как было): подложка всего меню — на всё окно. Под списком (24em) почти сплошная, правее —
            // тень .9 до края: текст главной и вкладки сервисов под меню не читаются (было: к 60em подложка гасла до 0 — правее
            // меню текст и вкладки оставались яркими; проверка 2026-12-18)
            'body.bs-stream.bs-tn-web.menu--open .wrap__left:before{width:100vw;' + grad('90deg', 'left', NA('.98') + ' 0,' + NA('.98') + ' 26em,' + NA('.9') + ' 36em,' + NA('.9') + ' 100%') + '}',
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
            'body.bs-stream{background:' + NIGHT + '}',
            '.bs-sh{position:relative;z-index:0;color:' + SCR + '}',
            '.bs-sh__ground{position:absolute;top:0;left:-6em;right:0;bottom:0;z-index:-1;overflow:hidden;background:' + NIGHT + '}',
            // два слоя кадра — свои слои видеокарты (translateZ), новый проявляется поверх старого (bs-top), только opacity
            '.bs-sh__img{position:absolute;top:0;right:0;width:76%;height:78%;background-size:cover;background-position:50% 20%;background-repeat:no-repeat;opacity:0;' + tr('transform', 'translateZ(0)') + '}',
            '.bs-sh__img.bs-on{opacity:1;' + tr('transition', 'opacity .4s ease-out') + '}',
            '.bs-sh__img.bs-top{z-index:1}',
            // смена вкладки: кадр новой главной встаёт сразу, без перехода — заготовку над ним снимаем сразу (tabGhostDrop)
            'body .bs-sh__img.bs-on.bs-now,body.bs-stream-lite .bs-sh__img.bs-on.bs-now{' + tr('transition', 'none') + '}',
            /* заготовка новой вкладки (#bs-tab-ghost, задача 21): прежний кадр афиши через 0,3 с ожидания притухает; пустые места
             * текста и карточек; переходы — только opacity */
            '.bs-gh{position:absolute;left:0;top:0;width:100%;height:100%}',
            '#bs-tab-ghost .bs-sh__img.bs-on{opacity:1;' + tr('transition', 'none') + '}',
            '#bs-tab-ghost.bs-gh--wait .bs-sh__img.bs-on:not(.bs-gh__new){opacity:.35;' + tr('transition', 'opacity .25s linear .3s') + '}',
            'body.bs-stream-lite #bs-tab-ghost.bs-gh--wait .bs-sh__img.bs-on:not(.bs-gh__new),body.no--animation #bs-tab-ghost.bs-gh--wait .bs-sh__img.bs-on:not(.bs-gh__new){opacity:1;' + tr('transition', 'none') + '}',
            // кадр афиши новой вкладки проявляется в заготовке (анимация, а не переход: начинается с первого же кадра слоя)
            '@-webkit-keyframes bs-gh-in{from{opacity:0}to{opacity:1}}',
            '@keyframes bs-gh-in{from{opacity:0}to{opacity:1}}',
            '#bs-tab-ghost .bs-gh__new{-webkit-animation:bs-gh-in .25s linear both;animation:bs-gh-in .25s linear both}',
            'body.bs-stream-lite #bs-tab-ghost .bs-gh__new,body.no--animation #bs-tab-ghost .bs-gh__new{-webkit-animation:none;animation:none}',
            '.bs-gh__bar{display:block;max-width:100%;border-radius:.3em;background:rgba(243,245,250,.13)}',
            '.bs-gh__bar--name{height:3.2em}',
            '.bs-gh__bar--line{height:1em;margin:.2em 0}',
            '.bs-gh__bar--title{height:1.75em}',
            '.bs-gh .bs-sh__btn.bs-gh__btn{background:rgba(243,245,250,.13);border-color:transparent;-webkit-box-shadow:none;box-shadow:none}',
            // заготовку сняли — текст афиши новой главной проявляется (только opacity)
            '.bs-sh__info--in{-webkit-animation:bs-gh-in .2s linear both;animation:bs-gh-in .2s linear both}',
            'body.bs-stream-lite .bs-sh__info--in,body.no--animation .bs-sh__info--in{-webkit-animation:none;animation:none}',
            '.bs-gh .bs-sh__descr.bs-gh__sk{display:block}',
            '.bs-gh__cards{' + flex + ';overflow:hidden;padding-left:1.8em}',
            '.bs-gh .bs-gh__card{-webkit-flex-shrink:0;flex-shrink:0}',
            '.bs-gh .bs-gh__card .card__view{background:rgba(243,245,250,.09)}',
            '.bs-gh .bs-gh__card .card__view:after,.bs-gh .bs-gh__card .card__view:before{display:none}',
            'body.bs-stream-lite .bs-sh__img.bs-on{' + tr('transition', 'opacity .16s') + '}',
            // «Облегчённая версия» ядра (light--version, lightVer() в 00-core.js): кадра афиши нет — нет и его слоёв и теней над ним
            // (большие слои с градиентами — память и отрисовка слабого ТВ); фон — сплошная «ночь», текст на ней читается
            'body.light--version .bs-sh__img,body.light--version .bs-sh__shade{display:none}',
            'body.light--version .bs-sh__info{text-shadow:none}',
            // логотипа нет — название текстом в две строки: в афише с кнопками при 3.3em оно доставало до вкладок сервисов и
            // садилось на строку «№ 1» (снимки C:/tztmp/light-shots); 2.6em — две строки в блоке 7.2em с запасом (≥ 28 px при 1920)
            'body.light--version .bs-sh--bill .bs-sh__name{font-size:2.6em;line-height:1.08}',
            // тень слева под текстом — плотная (владелец 2026-12-04: «логотип сливается с фоном» — серый логотип «Кольца власти»
            // лежал на лицах кадра): «ночь» не слабее .9 до трети кадра (колонка текста), дальше — быстро в прозрачность
            // строка сведений шире колонки описания (до ~55 % экрана, тестер 2.4.22) — и за её концом тень плотная (.88 до 45 % кадра):
            // белый текст ≥ 4,5 : 1 и на светлом кадре (browser-smoke --svc-tabs-only)
            '.bs-sh__shade{position:absolute;z-index:2;top:0;right:0;width:76%;height:78%;' + grad('90deg', 'left', NIGHT + ' 0%,' + NA('.95') + ' 18%,' + NA('.9') + ' 31%,' + NA('.88') + ' 45%,' + NA('.5') + ' 56%,' + NA(0) + ' 70%') + '}',
            '.bs-sh__shade:after{content:"";position:absolute;left:0;right:0;bottom:0;height:55%;' + grad('0deg', 'bottom', NIGHT + ' 0%,' + NA('.6') + ' 45%,' + NA(0) + ' 100%') + '}',
            // тень сверху — под вкладками сервисов и «Сериалы · Фильмы»: плашки вкладок лежат на тёмном, какой бы ни был кадр
            '.bs-sh__shade:before{content:"";position:absolute;left:0;right:0;top:0;height:32%;' + grad('180deg', 'top', NA('.86') + ' 0%,' + NA('.8') + ' 56%,' + NA(0) + ' 100%') + '}',
            '.bs-sh--np .bs-sh__shade:before{display:none}',
            '.bs-sh--np .bs-sh__img,.bs-sh--np .bs-sh__shade{height:62%}',
            // владелец 2026-12-04 («на ТВ большая пустота над рядами»): название — рядом с логотипом, текст афиши стал ниже — панель
            // на 4em ниже (ряды под ней выше), запас под текст в рядах тоже; вид с кнопками прежний: его сдвиги на 4em больше
            '.bs-sh__panel{position:relative;z-index:2;height:16em}',
            '.bs-sh__info{position:absolute;left:2.4em;bottom:.4em;width:36em;' + tr('transition', 'transform .35s,opacity .3s') + ';text-shadow:0 .06em .5em rgba(0,0,0,.6)}',
            '.bs-sh__info--empty{opacity:0}',
            '.bs-sh--bill .bs-sh__info{' + tr('transform', 'translateY(14.6em)') + '}',
            // ряды: блок текста постоянной высоты (самый высокий набор строк) — название стоит на месте, а не прыгает на 80–170 px,
            // когда у соседней карточки нет значка «ТОП 10» или описание в одну строку; свободное место — под описанием
            '.bs-sh--rows .bs-sh__info{min-height:13.6em}',
            '.bs-sh--svc .bs-sh--rows .bs-sh__info{min-height:13.6em}',
            '.bs-sh__logo{position:relative;height:7.2em;' + flex + ';-webkit-box-align:end;-webkit-align-items:flex-end;align-items:flex-end;' + tr('transform-origin', '0 100%') + ';' + tr('transition', 'transform .35s') + '}',
            '.bs-sh--rows .bs-sh__logo{' + tr('transform', 'scale(.66)') + '}',
            // название текстом — сразу; логотип — поверх него (снизу слева), проявляется; блок той же высоты — ничего не прыгает
            '.bs-sh__logoimg{position:absolute;left:0;bottom:0;max-height:100%;max-width:24em;display:block;opacity:0;' + tr('transition', 'opacity .2s') + '}',
            '.bs-sh__name{font-size:3.3em;font-weight:800;line-height:1.02;letter-spacing:-.01em;' + clamp(2) + ';' + tr('transition', 'opacity .2s') + '}',
            '.bs-sh__logo--img .bs-sh__logoimg{opacity:1}',
            // тёмный контур у картинки-логотипа (афиша и карточка): тёмно-серый логотип читается и на тёмном, светлый — на светлом;
            // фильтр постоянный, без перехода; на слабом ТВ (bs-stream-lite) — без фильтра, там хватает плотной тени слева
            '.bs-sh__logoimg{-webkit-filter:drop-shadow(0 0 .25em rgba(11,19,38,.9));filter:drop-shadow(0 0 .25em rgba(11,19,38,.9))}',
            'body.bs-stream-lite .bs-sh__logoimg{-webkit-filter:none;filter:none}',
            '.bs-sh__logo--img .bs-sh__name{opacity:0}',
            '.bs-sh__logo--now .bs-sh__logoimg,.bs-sh__logo--now .bs-sh__name,body.bs-stream-lite .bs-sh__logoimg,body.bs-stream-lite .bs-sh__name{' + tr('transition', 'none') + '}',
            '.bs-sh--rows .bs-sh__logo .bs-sh__name{font-size:3.6em}',
            // владелец 2026-12-04 (вариант 1): логотип-картинка — один в блоке постоянной высоты (прижат к низу слева), а название
            // текстом — первым в строке сведений под ним: всегда с одного места, не прыгает от ширины логотипа
            '.bs-sh__logo--img .bs-sh__logoimg{position:static;max-height:100%;max-width:20em;-webkit-flex-shrink:0;flex-shrink:0}',
            // широкий логотип (6 : 1 и шире) — шире, до колонки текста (36em): иначе буквы в нём ~22 px (тестер 2.4.22 №21)
            '.bs-sh__logoimg.bs-sh__logoimg--wide,.bs-sh__logo--img .bs-sh__logoimg.bs-sh__logoimg--wide{max-width:27em}',
            '.bs-sh__logoimg.bs-sh__logoimg--xwide,.bs-sh__logo--img .bs-sh__logoimg.bs-sh__logoimg--xwide{max-width:34em}',
            '.bs-sh__logo--img .bs-sh__name{display:none}',
            '.bs-sh__meta .bs-sh__mname{display:none;font-weight:700;color:' + SCR + '}',
            // владелец 2026-12-04: название в строке выделено — светлая рамка-капсула; отступ внутри, чтобы рамка не липла к буквам на ТВ;
            // длинное название — с многоточием (целиком оно на логотипе), чтобы рейтинг, год и тип всегда были видны
            '.bs-sh__logo--img~.bs-sh__meta .bs-sh__mname{display:inline-block;vertical-align:middle;max-width:18em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:.14em .75em;line-height:1.2;border:.1em solid rgba(243,245,250,.6);border-radius:.55em;background:rgba(243,245,250,.1)}',
            // в рядах блок с логотипом уменьшен меньше, чем блок с названием текстом (.8 против .66): под логотипом теперь строка
            // названия, и сам логотип стал мелким — 68 px из 1080 (тестер 2.4.22); так он 93 px, строка под ним — 29 px
            '.bs-sh--rows .bs-sh__logo.bs-sh__logo--img{' + tr('transform', 'scale(.8)') + '}',
            '.bs-sh--rows .bs-sh__logo--img .bs-sh__logoimg{max-height:100%}',
            '.bs-sh__badge{' + row + ';margin-top:.9em;font-weight:700;font-size:1.39em}',
            '.bs-sh__top{display:inline-block;border:.08em solid ' + FOG + ';color:' + SCR + ';font-size:1em;font-weight:800;line-height:1;padding:.2em .3em;margin-right:.6em;text-align:center;border-radius:.2em}',
            '.bs-sh__topsp{display:none}',
            // design2: строка сведений без точек и капса — отступами; рейтинг — светлым и жирным, остальное — «туман»
            // одна строка: пункты без пробелов между собой не переносятся по одному, а с плашкой сервиса строка длиннее — хвост (жанр) уходит в «…»
            // строка шире колонки описания (тестер 2.4.22: обрезалась у 48 % экрана, справа ~900 px пусто): 33.6em строки = 42em Lampa —
            // кончается у ~55 % ширины экрана (1054 из 1920, 703 из 1280); многоточие — только в самом конце
            '.bs-sh__meta{width:30.2em;margin-top:.7em;color:' + FOG + ';font-size:1.39em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
            '.bs-sh__meta span{margin-right:1em}',
            // над рядами (малая афиша) строка длиннее: название капсулой, плашка сервиса, рейтинг, год, тип, жанр — в 30em рейтинг
            // и год уходили в «…» («84% рейти…», тестер 2.4.68, 1280). Строка шире (справа свободно), а у сервиса капсула названия
            // короче — рейтинг виден при любом названии
            '.bs-sh--rows .bs-sh__meta{width:40em}',
            '.bs-sh--svc .bs-sh__logo--img~.bs-sh__meta .bs-sh__mname{max-width:14em}',
            '.bs-sh__match{color:' + SCR + ';font-weight:700}',
            '.bs-sh__soon{color:' + A + ';font-weight:700}',
            '.bs-sh__label{margin-top:.5em;color:' + SCR + ';font-weight:700;font-size:1.39em}',
            '.bs-sh__descr{margin-top:.6em;color:' + SCR + ';line-height:1.4;font-size:1.39em;' + clamp(2) + '}',
            '.bs-sh--bill .bs-sh__descr{-webkit-line-clamp:3}',
            /* Афиша (вид с кнопками) — одной высоты, какой бы ни был текст (2.4.24, тестер: пустая полоса 75–125 px под вкладками):
             * блок текста прижат к низу, поэтому описание держит место всех своих строк (min-height = строк × 1.4em), а
             * место логотипа зависит от того, что над текстом: капсула «Сериалы · Фильмы» под вкладками (.bs-tabs--sub) и строка
             * «ТОП 10» (.bs-sh__info--rank) — логотип ниже; ни того ни другого — выше, до вкладок. Только в виде с кнопками
             * (.bs-sh--bill): в рядах блок свой (min-height 13.6em). Меню сверху — свои числа (15-topnav.js). */
            '.bs-sh--bill .bs-sh__descr{min-height:4.2em}',
            '.bs-sh--svc .bs-sh--bill .bs-sh__badge:not(.hide)~.bs-sh__descr{min-height:2.8em}',
            // под капсулой: описание — 2 строки; «ТОП 10» — в одну строку (плашка «ТОП 10» и «№ 1 …» рядом), отступ меньше
            '.bs-sh--bill .bs-tabs--sub~.bs-sh__info .bs-sh__descr{-webkit-line-clamp:2;min-height:2.8em}',
            '.bs-tabs--sub~.bs-sh__info .bs-sh__badge{margin-top:.45em}',
            '.bs-tabs--sub~.bs-sh__info .bs-sh__top br{display:none}',
            '.bs-tabs--sub~.bs-sh__info .bs-sh__topsp{display:inline}',
            '.bs-sh--svc .bs-sh--bill .bs-tabs--sub~.bs-sh__info .bs-sh__logo{height:8.5em}',
            '.bs-sh--svc .bs-sh--bill .bs-tabs--sub~.bs-sh__info--rank .bs-sh__logo{height:6em}',
            '.bs-sh--svc .bs-sh--bill .bs-tabs:not(.bs-tabs--sub)~.bs-sh__info .bs-sh__logo,.bs-sh--home .bs-sh--bill .bs-tabs:not(.bs-tabs--sub)~.bs-sh__info .bs-sh__logo{height:9.5em}',
            '.bs-sh--svc .bs-sh--bill .bs-tabs:not(.bs-tabs--sub)~.bs-sh__info--rank .bs-sh__logo{height:7.4em}',
            '.bs-sh--home .bs-sh--bill .bs-tabs:not(.bs-tabs--sub)~.bs-sh__info--rank .bs-sh__logo{height:5.7em}',   // описание — 3 строки (у сервиса — 2)
            '.bs-sh__btns{display:none;margin-top:1.3em}',
            '.bs-sh--bill .bs-sh__btns{' + flex + '}',
            '.bs-sh__btn{' + row + ';height:2.95em;padding:0 1.2em 0 1em;margin-right:1.5em;border-radius:' + PILL + ';background:' + EVE + ';color:' + BTX + ';font-weight:700;font-size:1.25em;text-shadow:none}',
            /* владелец 2026-12-04 (как Prime Video + Apple TV): «Смотреть» — шире, закрашена цветом сервиса (плитка сервиса — тёмный
             * его цвет, белый текст ≥ 4,5 : 1; на «Всё» — наш синий); в фокусе — белая, как всё. Остальное — круглые значки
             * (диаметр = высота «Смотреть») с подписью под ними ≥ 28 px при 1920 */
            '.bs-sh__btn--main{padding:0 2em 0 1.6em;background:' + MAINB + ';color:' + SCR + '}',
            // владелец 2026-12-10 («чтобы не нарушать симметричность — подпись при наведении»): подпись кнопки-круга видна только
            // у кнопки в фокусе и не держит ширину — круги стоят на равном шаге; подпись по центру под кругом (только opacity)
            '.bs-sh__ib{position:relative;display:inline-block;vertical-align:top;margin-right:1.2em;text-align:center}',
            '.bs-sh__btn.bs-sh__btn--ic{width:2.95em;padding:0;margin:0 auto;' + tr('justify-content', 'center') + ';-webkit-box-pack:center;' + tr('transform-origin', '50% 50%') + '}',
            '.bs-sh__btn.bs-sh__btn--ic span{display:none}',
            '.bs-sh__btn.bs-sh__btn--ic svg{margin:0;width:1.35em;height:1.35em}',
            '.bs-sh__ibl{position:absolute;left:50%;top:100%;margin-top:.35em;font-size:1.28em;font-weight:600;line-height:1.2;color:' + FOG + ';white-space:nowrap;text-shadow:0 1px 3px rgba(0,0,0,.6);opacity:0;' + tr('transform', 'translateX(-50%)') + ';' + tr('transition', 'opacity .15s') + '}',
            '.bs-sh__ib .bs-sh__btn.focus+.bs-sh__ibl{color:' + SCR + ';opacity:1}',
            // первая кнопка растёт от левого края — не выходит за край текста
            '.bs-sh__btn:first-child{' + tr('transform-origin', '0 50%') + '}',
            '.bs-sh__btn svg{width:1.3em;height:1.3em;margin-right:.6em}',
            '.bs-sh__btn--main{font-weight:800}',
            /* ряды: ряд в фокусе сразу под панелью; афиша — прокрутка ниже (transform) */
            '.bs-sh>.scroll{position:relative;z-index:1;' + tr('transition', 'transform .35s') + '}',
            // 10.4 em: постеры первого ряда под афишей кончаются у границы безопасной зоны (1026 из 1080), а не у самого края
            // экрана (при 11.6 em — 1053: тестер 2.4.22); до кнопок афиши остаётся 1.7 em
            '.bs-sh>.scroll.bs-sc--bill{' + tr('transform', 'translateY(14.4em)') + '}',
            '.bs-sh>.scroll>.scroll__content{padding-top:.8em}',
            // без маски (mask-image над движущимися рядами — не compositor-only: смешивание всего экрана с маской в каждом
            // кадре; https://web.dev/articles/simplify-paint-complexity-and-reduce-paint-areas ): низ уходит в чёрный
            // неподвижной полосой градиента поверх рядов (фон там и так чёрный)
            '.bs-sh>.scroll.scroll--mask{-webkit-mask-image:none;mask-image:none}',
            '.bs-sh>.scroll:after{content:"";position:absolute;left:0;right:0;bottom:0;height:10%;z-index:2;pointer-events:none;' + grad('180deg', 'top', NA(0) + ' 0%,' + NIGHT + ' 100%') + '}',
            '.bs-sh .items-line{padding-bottom:1.4em}',
            '.bs-sh .items-line__head{margin-bottom:.7em;padding-left:2.4em}',
            '.bs-sh .items-line__title{font-size:1.5em;font-weight:700;color:' + SCR + '}',
            '.bs-sh .items-line__body>.scroll>.scroll__content{padding-left:1.8em;padding-right:3em}',
            // последняя карточка ряда в фокусе (рост и рамка) — не ближе 5% к правому краю (рамка была у x = 1897 из 1920):
            // пустой блок в конце ряда — ядро считает конец ряда по ширине его содержимого (поле прокрутки и отступ карточки
            // на него не влияют)
            '.bs-sh .items-line__body>.scroll>.scroll__content>.scroll__body:after{content:"";display:block;-webkit-flex-shrink:0;flex-shrink:0;width:3.6em;height:1px}',
            // прокрутка ряда (design2): 260 мс; кнопка пульта зажата (bs-keyrep) — 120 мс linear, не отстаёт от фокуса
            '.bs-sh .items-line__body>.scroll>.scroll__content>.scroll__body{' + tr('transition', 'transform .26s cubic-bezier(.25,.1,.25,1)') + '}',
            'body.bs-keyrep .bs-sh .items-line__body>.scroll>.scroll__content>.scroll__body,body.bs-keyrep .bs-sf__simrow{' + tr('transition', 'transform .12s linear') + '}',
            'body.bs-stream-lite .bs-sh .items-line__body>.scroll>.scroll__content>.scroll__body{' + tr('transition', 'transform .12s linear') + '}',
            // внизу — обычный отступ: после последнего ряда нет пустого экрана (11j); что карточка в фокусе
            // последнего ряда целиком на экране, проверяет browser-smoke --focus-only
            '.bs-sh>.scroll>.scroll__content>.scroll__body{padding-bottom:2em}',
            '.bs-sh .card__title,.bs-sh .card__age,.bs-sh .card--wide .card__promo-text{display:none}',
            // отступ между кадрами 1,8em (ядро даёт 1em): кадр ×1.06 с кольцом фокуса не ближе ~16 px к соседу при 1920 (design2)
            '.bs-sh .card--wide{width:14.2em;margin-right:2.3em}',
            // design2: название ПОД кадром (не на картинке: на ярком кадре не читалось) — слой ядра .card__promo опущен под
            // кадр (top:100%), без затемнения; под кадром место (margin-bottom) — ряд не налезает на следующий
            '.bs-sh .card--wide .card__view{margin-bottom:2.7em}',
            '.bs-sh .card--wide .card__promo{top:100%;bottom:auto;left:0;right:0;padding:.55em .1em 0;background:none;border-radius:0;text-shadow:none}',
            // название — одной строкой, длинное — «…»; 1,3em ≈ 30 px при 1920 (правило 25)
            '.bs-sh .card--wide .card__promo-title{font-size:1.3em;font-weight:600;line-height:1.25;color:' + SCR + ';white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:block}',
            // ряд прокручен — карточки обрезаются у края содержимого, а не уходят под значки полосы. Прямоугольная обрезка
            // (overflow) вместо clip-path: clip-path над движущимся рядом на старых Chromium/WebKit — маска в каждом кадре.
            // Сверху и снизу — запас под увеличенную карточку и рамку фокуса; слева край на .6em — первая карточка в фокусе
            // (с рамкой и ростом) целиком видна правее полосы
            '.bs-sh .items-line__body>.scroll{overflow:hidden;margin:-1.6em 0 -1.6em .6em;padding:1.6em 0}',
            /* постер не загрузился — заглушка с названием вместо адреса картинки Lampa */
            '.bs-sh .card__img-broken{display:none}',
            '.bs-sh .full-episode__img{-webkit-transition:none;transition:none}',
            '.bs-ph{display:none;position:absolute;left:0;top:0;right:0;bottom:0;border-radius:inherit;overflow:hidden;' + grad('135deg', '315deg', EVE + ' 0%,' + DUSK + ' 100%') + '}',
            '.bs-sh .card__img:not([src])+.bs-ph,.bs-img-fail .bs-ph{display:block}',
            '.bs-img-fail .card__img{visibility:hidden}',
            '.bs-ph svg,.bs-ph--wide:before{position:absolute;left:50%;top:38%;width:2.6em;height:2.6em;margin:-1.3em 0 0 -1.3em;color:#5A6A96}',
            '.bs-ph--wide:before{content:"";background:center/contain no-repeat url("data:image/svg+xml,' + encodeURIComponent(ICONS.film.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ').replace('currentColor', '#5A6A96')) + '")}',
            '.bs-ph__t{position:absolute;left:.7em;right:.7em;bottom:2.6em;color:#fff;font-weight:800;font-size:1.05em;line-height:1.2;' + clamp(3) + '}',
            '.bs-sh .card--wide .bs-ph__t{display:none}',
            '.bs-sh .card .card__view,.bs-sh .card .card__img{border-radius:' + CARD_R + '}',
            /* вкладки «Всё · сервисы · ＋ Мои сервисы» (задача 16): текст 1.32em ≈ 29 px при 1920 (≈ 19,5 при 1280), рамка фокуса
             * .22em ≈ 4,8 px; видны на афише и когда в фокусе; в рядах — прячутся (только opacity) */
            // место строки — до границы безопасной зоны справа (5 % ширины: 4.3em от края экрана — 98 px при 1920, 65 при 1280);
            // 7+ сервисов — лента .bs-tabs__in в одну строку едет за фокусом (tabsScroll, только transform) в окне .bs-tabs__vp,
            // лишнее обрезано окном; капсула «Сериалы · Фильмы» — второй строкой под ним, вне окна (владелец 2026-12-05)
            '.bs-tabs{position:absolute;left:2.4em;right:4.3em;top:1.1em;text-align:left;z-index:3;white-space:nowrap;' + tr('transition', 'opacity .25s') + '}',
            '.bs-tabs__vp{position:relative;overflow:hidden;white-space:nowrap}',
            // за краем окна есть ещё вкладки — край уходит в тень: 5 % окна (поле tabsScroll — 6.5 %: вкладка в фокусе не в тени),
            // к самому краю почти сплошная «ночь» — полоса ленты не обрывается резким краем; вкладка, которую режет край, —
            // прозрачная (bs-tab--cut): обрезанного слова нет (тестер 2.4.24: «Disn», «Ив»). Слои постоянные, меняется только opacity
            '.bs-tabs__vp:before,.bs-tabs__vp:after{content:"";position:absolute;top:0;bottom:0;width:5%;z-index:1;pointer-events:none;opacity:0;' + tr('transition', 'opacity .2s') + '}',
            '.bs-tabs__vp:before{left:0;' + grad('90deg', 'left', NA('.97') + ' 0%,' + NA('.85') + ' 35%,' + NA(0) + ' 100%') + '}',
            '.bs-tabs__vp:after{right:0;' + grad('270deg', 'right', NA('.97') + ' 0%,' + NA('.85') + ' 35%,' + NA(0) + ' 100%') + '}',
            '.bs-tabs--more-l:before,.bs-tabs--more-r:after{opacity:1}',
            '.bs-tabs__row .bs-tab--cut{opacity:0}',
            'body.bs-stream-lite .bs-tabs__vp:before,body.bs-stream-lite .bs-tabs__vp:after,.bs-gh .bs-tabs__vp:before,.bs-gh .bs-tabs__vp:after{' + tr('transition', 'none') + '}',
            '.bs-tabs__in{position:relative;display:inline-block;vertical-align:top;white-space:nowrap;' + trans('transform .2s cubic-bezier(.2,.8,.2,1)') + '}',
            'body.bs-stream-lite .bs-tabs__in,body.no--animation .bs-tabs__in,.bs-gh .bs-tabs__in{' + tr('transition', 'none') + '}',
            // Phone-only native scrolling, with safe-area insets and room for focus scaling.
            '.bs-tabs.bs-tabs--touch,body.bs-stream .bs-sh.bs-sh--touch .bs-tabs.bs-tabs--touch{left:4vw;right:4vw;left:calc(4vw + env(safe-area-inset-left,0px));right:calc(4vw + env(safe-area-inset-right,0px))}',
            'body.bs-stream .bs-tabs--touch .bs-tabs__vp,body.bs-stream .bs-tn--touch .bs-tn__row{overflow-x:auto;overflow-y:hidden;-webkit-overflow-scrolling:touch;scrollbar-width:none}',
            '.bs-tabs--touch .bs-tabs__vp::-webkit-scrollbar,.bs-tn--touch .bs-tn__row::-webkit-scrollbar{display:none}',
            '.bs-tabs--touch .bs-tabs__in{-webkit-transform:none!important;transform:none!important;padding:8px;box-sizing:content-box}',
            '.bs-tabs--touch .bs-tabs__row .bs-tab--cut{opacity:1}',
            '.bs-tabs--touch .bs-tabs__vp:before,.bs-tabs--touch .bs-tabs__vp:after{display:none}',
            'body.bs-stream .bs-tn--touch .bs-tn__row{margin-left:4vw;margin-right:4vw;margin-left:calc(4vw + env(safe-area-inset-left,0px));margin-right:calc(4vw + env(safe-area-inset-right,0px));padding:calc(5vh + 3px) 8px 8px}',
            '.bs-tn--touch .bs-tn__row>*{-webkit-flex-shrink:0;flex-shrink:0}',
            // BUG-036 (телефон): под строкой меню — непрозрачная «ночь», высотой со строку (пункты 48px выше 4.9em bs-tn-short:
            // низ фона был на 52px, пунктов — на 93px)
            'html body.bs-stream-top.bs-tn-on .bs-tn.bs-tn--touch{height:auto;background:#0B1326}',
            '.bs-sh--rows:not(.bs-sh--tabs) .bs-tabs{opacity:0}',
            // «сегменты» (владелец 2026-12-04, вариант 1 из шести): сервисы — одна общая капсула (фон «сумерки»), выбранный в ней
            // закрашен; «Сериалы · Фильмы» — отдельная капсула с кромкой справа на той же строке
            // (владелец 2026-12-04: как на макете — обе капсулы тёмные, без обводки. Стандарт §C «край ≥ 3 : 1» здесь не
            // применяем: вкладки узнаются по тексту (≥ 4,5 : 1), выбранная — по заливке, фокус — белая плашка)
            '.bs-tabs__row,.bs-tabs__sub{display:inline-block;vertical-align:middle;white-space:nowrap;border-radius:' + PILL + ';padding:.25em;background:' + DUSK + '}',
            // «Сериалы · Фильмы» — своей строкой под вкладками (окно ленты — блок), по левому краю, зазор .35em
            '.bs-tabs__sub{margin-top:.35em}',
            // design2: вкладки — текст; выбранная подчёркнута, «＋ Мои сервисы» — в пунктирной рамке; фокус — белая плашка и
            // кольцо (focusRing ниже), без роста
            '.bs-tab{display:inline-block;vertical-align:middle;margin:0 .15em 0 0;padding:.28em .85em;border-radius:' + PILL + ';font-size:1.39em;font-weight:600;line-height:1.25;color:' + FOG + ';background:transparent;max-width:12.7em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',   // длинное имя раздела плагина — не на полэкрана (тестировщик 2.4.59)
            // (владелец 2026-12-04: «чуть меньше, чем наверху» — 1.26em ≈ 28,7 px при 1920, меню — ≈ 29,4; меньше 28 нельзя — стандарт §B)
            '.bs-tab:last-child{margin-right:0}',
            '.bs-tab:first-child{' + tr('transform-origin', '0 50%') + '}',
            // владелец 2026-12-04: вкладки прозрачные (только кромка), выбранная — закрашена, без черты снизу; в фокусе — белая
            // заливка (focusFill)
            '.bs-tab--on{color:' + SCR + ';font-weight:800;background:' + SEL + '}',
            '.bs-tab--add{color:' + BTX + '}',
            '.bs-tab.focus{color:' + NIGHT + '}',
            '.bs-tab--sub{margin:0 .15em 0 0}',
            // плашка сервиса — в строке сведений (была цветной строкой над логотипом: синий «Prime Video» на синем кадре не
            // читался, а со значком «ТОП 10» строка наезжала на «Сериалы · Фильмы»); фон — цвет плитки сервиса, текст белый
            // высота и ось — как у рамки названия рядом (тестер 2.4.22: 41 px против 46): 1.2 + 2 × .17 + 2 × .07 = 1.68em, по середине строки
            '.bs-sh__svc{display:inline-block;vertical-align:middle;padding:.17em .6em;border-radius:' + PILL + ';border:.07em solid transparent;color:' + SCR + ';font-weight:700;line-height:1.2;text-shadow:none}',
            '.bs-sh--svc .bs-sh__badge:not(.hide)~.bs-sh__descr{-webkit-line-clamp:2}',
            '.bs-sh--svc .bs-sh__logo{height:6.4em}',
            '.bs-sh--svc .bs-sh__img,.bs-sh--svc .bs-sh__shade{height:84%}',
            /* ряд «Ваши сервисы»: плитки-названия (без логотипов и картинок) */
            '.bs-sh .bs-svt .card__img,.bs-sh .bs-svt .bs-ph,.bs-sh .bs-svt .card__promo,.bs-sh .bs-svt .card__vote,.bs-sh .bs-svt .card__icons,.bs-sh .bs-svt .card__marker{display:none}',
            '.bs-sh .bs-svt .card__view{background:' + EVE + '}',
            '.bs-sh .bs-svt--add .card__view{background:' + DUSK + '}',
            '.bs-svt__n{position:absolute;left:.4em;right:.4em;top:50%;' + tr('transform', 'translateY(-50%)') + ';text-align:center;color:' + SCR + ';font-size:1.5em;font-weight:800;line-height:1.15;' + clamp(2) + '}',
            '.bs-svt--add .bs-svt__n{color:' + FOG + ';font-size:1.3em;font-weight:700}',
            // «Новый год»: клип (кадр YouTube) или канал (логотип по центру), подпись внизу на затемнении
            '.bs-svt__img{position:absolute;left:0;top:0;width:100%;height:100%;object-fit:cover;border-radius:inherit}',
            '.bs-svt--ch .bs-svt__img{left:20%;top:12%;width:60%;height:56%;object-fit:contain}',
            '.bs-svt--img .bs-svt__n{top:auto;bottom:0;left:0;right:0;' + tr('transform', 'none') + ';padding:1.4em .5em .3em;text-align:left;font-size:1em;font-weight:700;line-height:1.15;max-height:2.3em;box-sizing:content-box;' +
                'background:linear-gradient(to top,rgba(0,0,0,.85),rgba(0,0,0,0));border-radius:0 0 .6em .6em}',
            /* окно «Мои сервисы», вариант A (владелец 2026-12-05): «клавиши» цвета сервиса — градиент, блик сверху, «губа» снизу,
             * мягкая тень; логотип белый (у Иви своя плашка); не отмеченная — под тёмным слоем и с пустым кружком, отмеченная —
             * белый кружок с галочкой. Шрифт окна — от экрана (svcPick: 1em = 16 px при 1920, 10.7 px при 1280), размеры — в em;
             * самый мелкий текст 1.8em (28.8 / 19.2 px). Поле — 7em слева и справа (безопасная зона 5 % — 6em; плитка в фокусе
             * с ростом 1.08 и рамкой остаётся в ней). */
            '.bs-svp{position:fixed;left:0;top:0;right:0;bottom:0;z-index:60;overflow:hidden;background-color:' + NIGHT + ';background-image:radial-gradient(ellipse at 50% -20%,#1C2747 0%,' + NIGHT + ' 60%);color:' + SCR + ';font-size:16px;line-height:1.2;text-align:left}',
            // окно непрозрачное во весь экран: Lampa под ним не рисуем (svcPickShow — слои главной в кадрах нажатий)
            'body.bs-svp-on #app,body.bs-svp-on .bs-tn{visibility:hidden}',
            '.bs-svp__box{position:absolute;left:7em;top:3.375em;width:106em}',
            '.bs-svp__title{font-size:3.5em;font-weight:800;line-height:1.143;letter-spacing:-.02em}',
            '.bs-svp__sub{font-size:1.875em;line-height:1.333;color:' + FOG + '}',
            '.bs-svp__sec{margin:.45em 0 .4em;font-size:2em;line-height:1.375;font-weight:800}',
            '.bs-svp__secn{display:inline;margin-left:.42em;font-size:.9em;font-weight:600;color:#8E98B0}',
            '.bs-svp__grid{white-space:normal}',
            '.bs-svp__t{position:relative;display:inline-block;vertical-align:top;margin:0 1.3333em 1.25em 0;border-radius:1em;background-color:#1B2338;' +
                'box-shadow:0 .5em 1.25em rgba(0,0,0,.55),inset 0 2px 0 rgba(255,255,255,.22),inset 0 -.25em 0 rgba(0,0,0,.28)}',
            '.bs-svp__t--svc{width:14em;height:7.625em}',
            '.bs-svp__t--coll{width:20.1333em;height:6.875em}',
            '.bs-svp__t--sec{width:14em;height:7.5em}',
            '.bs-svp__t--svc:nth-child(7n),.bs-svp__t--sec:nth-child(7n),.bs-svp__t--coll:nth-child(5n){margin-right:0}',
            '.bs-svp__t--coll,.bs-svp__t--sec{background-image:linear-gradient(165deg,#26304A,#161D30 60%,#10162A)}',
            // не отмеченная — под тёмным слоем (:after; :before — рамка фокуса); в фокусе слой слабее
            '.bs-svp__t:after{content:"";position:absolute;left:0;top:0;right:0;bottom:0;border-radius:inherit;pointer-events:none;background:rgba(11,16,32,.58)}',
            '.bs-svp__t--coll:after,.bs-svp__t--sec:after{background:rgba(11,16,32,.35)}',
            '.bs-svp__t--on:after{opacity:0}',
            '.bs-svp__t.focus:not(.bs-svp__t--on):after{opacity:.45}',
            '.bs-svp__n,.bs-svp__lg,.bs-svp__ic{position:absolute;z-index:2}',
            '.bs-svp__lg{left:50%;top:50%;max-width:58%;max-height:40%;' + tr('transform', 'translate(-50%,-50%)') + ';' + tr('filter', 'brightness(0) invert(1)') + ';opacity:0}',
            '.bs-svp__lg--wide{max-width:62%}',
            '.bs-svp__lg--plate{' + tr('filter', 'none') + ';max-height:56%}',
            '.bs-svp__t--lg .bs-svp__lg{opacity:1}',
            '.bs-svp__t--lg:not(.bs-svp__t--on):not(.focus) .bs-svp__lg{opacity:.8}',
            '.bs-svp__t--lg .bs-svp__n,.bs-svp__t--wait .bs-svp__n{opacity:0}',
            '.bs-svp__t--svc .bs-svp__n{left:.16em;right:.16em;top:50%;' + tr('transform', 'translateY(-50%)') + ';text-align:center;font-size:1.9em;font-weight:800;line-height:1.15;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
            '.bs-svp__ic svg,.bs-svp__ic img{display:block;width:100%;height:100%}',
            '.bs-svp__t--coll .bs-svp__ic{left:1.4em;top:50%;width:3.25em;height:3.25em;margin-top:-1.625em}',
            '.bs-svp__t--coll .bs-svp__n{left:2.99em;right:1.92em;top:50%;' + tr('transform', 'translateY(-50%)') + ';font-size:1.875em;font-weight:800;line-height:1.12}',
            '.bs-svp__t--sec .bs-svp__ic{left:50%;top:1.05em;width:3em;height:3em;margin-left:-1.5em}',
            '.bs-svp__t--sec .bs-svp__n{left:.1em;right:.1em;bottom:.47em;text-align:center;font-size:1.8em;font-weight:800;line-height:1.11;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
            // больше 7 разделов (плагины Lampa, владелец 2026-12-13) — плитки разделов ниже: значок слева, название справа; окно без прокрутки
            '.bs-svp--many .bs-svp__sub{display:none}',
            '.bs-svp--many .bs-svp__sec{margin:.3em 0 .25em}',
            '.bs-svp--many .bs-svp__t--sec{width:20.1333em;height:4.5em;margin-bottom:.9em}',
            '.bs-svp--many .bs-svp__t--sec:nth-child(7n){margin-right:1.3333em}',
            '.bs-svp--many .bs-svp__t--sec:nth-child(5n){margin-right:0}',
            '.bs-svp--many .bs-svp__t--sec .bs-svp__ic{left:.8em;top:50%;width:2.2em;height:2.2em;margin:-1.1em 0 0}',
            // название — до двух строк («Мультфильмы (cub)»), длинное слово — многоточием
            '.bs-svp--many .bs-svp__t--sec .bs-svp__n{left:1.84em;right:1.56em;bottom:auto;top:50%;' + tr('transform', 'translateY(-50%)') + ';text-align:left;white-space:normal;line-height:1.05;max-height:2.1em;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2}',
            '.bs-svp--many .bs-svp__t--sec .bs-svp__ok{top:50%;margin-top:-1.0625em}',
            '.bs-svp__t--coll:not(.bs-svp__t--on) .bs-svp__n,.bs-svp__t--sec:not(.bs-svp__t--on) .bs-svp__n{color:#B4BDD0}',
            '.bs-svp__t--coll:not(.bs-svp__t--on) .bs-svp__ic,.bs-svp__t--sec:not(.bs-svp__t--on) .bs-svp__ic{opacity:.75}',
            '.bs-svp__ok{position:absolute;z-index:3;right:.55em;top:.55em;width:2.25em;height:2.25em;box-sizing:border-box;border-radius:50%;border:.1875em solid rgba(255,255,255,.55);color:transparent}',
            '.bs-svp__ok svg{display:block;width:100%;height:100%}',
            '.bs-svp__t--coll .bs-svp__ok,.bs-svp__t--sec .bs-svp__ok{width:2.125em;height:2.125em;right:.5em;top:.5em}',
            '.bs-svp__t--on .bs-svp__ok{background:#fff;border-color:#fff;color:' + NIGHT + ';box-shadow:0 .2em .5em rgba(0,0,0,.4)}',
            // низ: «Выбрано: N» · «Готово» (белая; в фокусе рост и белое кольцо через тёмный зазор) · подсказка
            '.bs-svp__bar{position:relative;height:4.375em;margin-top:.35em}',
            '.bs-svp__cnt,.bs-svp__hint{position:absolute;top:0;line-height:2.43em;font-size:1.8em;color:' + FOG + ';white-space:nowrap}',
            '.bs-svp__cnt{left:0}',
            '.bs-svp__hint{right:0}',
            '.bs-svp__key{display:inline-block;min-width:1.44em;padding:0 .33em;margin:0 .3em 0 .78em;line-height:1.33em;border-radius:.28em;background:#222B44;color:#fff;font-weight:700;text-align:center}',
            '.bs-svp__done{position:absolute;left:50%;top:0;width:10.353em;height:2.059em;margin-left:-5.176em;line-height:2.059em;text-align:center;border-radius:1.03em;' +
                // без фокуса — тёмная «таблетка» с тонким контуром (тестер 2.4.25: белая читалась как второй фокус); белая — только в фокусе
                'background-color:#222B44;color:' + SCR + ';font-size:2.125em;font-weight:800;' +
                'box-shadow:inset 0 0 0 .06em rgba(169,179,203,.55);' + trans(MOVE) + '}',
            '.bs-svp__done.focus{' + tr('transform', 'scale(1.1)') + ';background-color:#E9EDF5;background-image:linear-gradient(180deg,#FFFFFF,#DCE2EE);color:' + NIGHT +
                ';box-shadow:0 0 0 .1em ' + NIGHT + ',0 0 0 .28em ' + SCR + ',0 .19em .47em rgba(0,0,0,.5)}',
            // слабый ТВ: без размытой тени и переходов
            'body.bs-stream-lite .bs-svp__t{box-shadow:inset 0 2px 0 rgba(255,255,255,.22),inset 0 -.25em 0 rgba(0,0,0,.28)}',
            /* фокус в окне — без переходов (владелец 2026-12-06, 2.4.28: «в «Мои сервисы» управление с пультом лагает»). Рост
             * плитки, рамка и слой ставятся сразу: переход transform у плитки без своего слоя — это слой на время перехода (создать,
             * перерисовать окно, собрать слои) и снова при его конце, у двух плиток на каждое нажатие; при CPU ×6 главный поток
             * был занят ~80 мс на нажатие, без переходов ~20 (browser-smoke --svc-lag-only). Вид тот же, что после перехода. */
            '.bs-svp .bs-svp__t,.bs-svp .bs-svp__t:before,.bs-svp .bs-svp__t:after,.bs-svp .bs-svp__lg,.bs-svp .bs-svp__done{' + tr('transition', 'none') + '}',
            // и без раскладки на нажатие: transform none ↔ scale() — смена блока-контейнера, раскладка плитки; scale(1) ↔ scale(1.08) — нет
            '.bs-svp__t{' + tr('transform', 'scale(1)') + '}',
            /* телефон (svcPick: .bs-svp--phone, 1em ≈ 10 px при 390; визуальная проверка 2026-12-18: окно ТВ сжималось до подписей
             * 8–10 px): плитки — сеткой во всю ширину (3 в ряд при 390, подборки — 2), окно прокручивается, «Готово» — во всю
             * ширину, подсказки пульта не нужны */
            '.bs-svp.bs-svp--phone{overflow-y:auto;-webkit-overflow-scrolling:touch}',
            '.bs-svp--phone .bs-svp__box{position:relative;left:auto;top:auto;width:auto;margin:0 1.6em;padding:1.6em 0 2.4em}',
            '.bs-svp--phone .bs-svp__title{font-size:3em}',
            '.bs-svp--phone .bs-svp__sub{font-size:1.7em}',
            '.bs-svp--phone .bs-svp__grid{display:-webkit-grid;display:grid;grid-template-columns:repeat(auto-fill,minmax(10.5em,1fr));grid-gap:1em}',
            '.bs-svp--phone .bs-svp__grid--coll{grid-template-columns:repeat(auto-fill,minmax(16em,1fr))}',
            'body .bs-svp--phone .bs-svp__t{display:block;width:auto;margin:0}',
            '.bs-svp--phone .bs-svp__bar{height:auto;margin-top:1.6em}',
            '.bs-svp--phone .bs-svp__cnt{position:static;display:block;text-align:center;line-height:1.6}',
            '.bs-svp--phone .bs-svp__hint{display:none}',
            // длинное слово («Мультфильмы») в узкой плитке раздела не залезает под кружок отметки
            '.bs-svp--phone .bs-svp__t--sec .bs-svp__n{overflow:hidden}.bs-svp--phone.bs-svp--many .bs-svp__t--sec .bs-svp__n{font-size:1.5em;left:2.21em;right:1.87em}',
            '.bs-svp--phone .bs-svp__done{position:relative;left:auto;display:block;width:auto;margin:.3em 0 0}',
            '.bs-sh .card.focus,.bs-sh .card.hover{' + tr('transform-origin', '50% 0') + '!important}',
            // кадр растёт вниз от верхнего края (не на заголовок ряда); первая карточка ряда — ещё и от левого края (не за край текста)
            '.bs-sh .card .card__view{' + tr('transform-origin', '50% 0') + '!important}',
            '.bs-sh .card:first-child .card__view{' + tr('transform-origin', '0 0') + '!important}',
            // тема или плагин, которые увеличивают карточку в фокусе (на ТВ владельца — до 1,2), здесь не нужны: рост задаём сами
            // (иначе карточка наезжает на название следующего ряда)
            'body .bs-sh .card.focus,body .bs-sh .card.hover{' + tr('transform', 'none') + '!important}',
            '.bs-sh .card .card__view{' + trans(MOVE) + '}',
            'body.bs-stream-lite .bs-sh .card .card__view{' + tr('transition', 'none') + '}',
            '.bs-sh .card.focus .card__view{' + tr('transform', 'scale(1.1)') + '}',
            '.bs-sh .items-line .card.focus,body.bs-stream-list .activity--active .card.focus{z-index:1}',
            // вид D: рамка фокуса — светлая, снаружи по краю кадра, слой ::after (проявляется прозрачностью), без свечения; с ростом 1.1
            // не касается соседа, номера и заголовка (browser-smoke --focus-only, --card-focus-only)
            rowRing + '{z-index:2;' + cardBorder(1) + '}',
            '.bs-sh .card.focus .card__view:after{opacity:1}',
            // Карточка Shots у ядра — отдельный компонент, кадр и подпись растут независимо.
            '.bs-sh .card-episode{margin-right:2.25em}',
            '.bs-sh .card-episode .full-episode{' + tr('transform-origin', '50% 0') + '}',
            '.bs-sh .card-episode:first-child .full-episode{' + tr('transform-origin', '0 0') + '}',
            '.bs-sh .card-episode.focus .full-episode{' + tr('transform', 'scale(1.1)') + '}',
            '.bs-sh .card-episode.focus .full-episode:after{left:-4px;right:-4px;top:-4px;bottom:-4px;border-width:4px}',
            // При смене окна рядов изображения готовы группой. Рисуем их и кромку сразу,
            // движение сохраняют скролл и выбранная карточка D.
            '.bs-sh--home .items-line img,.bs-sh--home .card .card__view:after,.bs-sh--home .card.focus .card__view:after,' +
                '.bs-sh--home .card:not(.focus) .card__view,.bs-sh--home .bs-sh__logo,.bs-sh--home .bs-tabs,' +
                '.bs-sh--home .bs-tab:before,.bs-sh--home .bs-sh__btn:before,' +
                '.bs-sh--home .bs-sh__info,body.bs-stream-home .noty,body.bs-stream-home .bs-tn{' + tr('transition', 'none') + '!important}',
            '.bs-sh--home .bs-tab,.bs-sh--home .bs-sh__btn{-webkit-transition-property:-webkit-transform!important;transition-property:transform!important}',
            '.bs-sh .card.hover:not(.focus) .card__view:after{opacity:.5}',
            'body.bs-stream-lite .bs-sh .card .card__view:after{' + tr('transition', 'none') + '}',
            /* топ 10: большая цифра с обводкой и постер */
            // владелец 2026-12-04: «1, 2, 3 слишком крупные» — цифры на четверть меньше (10.5 → 7.8em), постер той же ширины (7.7em) ближе
            // тестер 2.4.22: цифры стояли на нижнем поле карточки (1em ниже постера) — ниже безопасной зоны (1050 из 1026 при 1920);
            // теперь на линии низа постера (чуть выше: обводка цифры не за зоной), а между карточками на .6em больше — постер в фокусе
            // (×1.1 с рамкой) не касается следующей цифры
            '.bs-sh .bs-st-card{width:12.9em;padding-left:5.2em;margin-right:1.6em;position:relative;box-sizing:border-box}',
            '.bs-st-num{position:absolute;left:.02em;bottom:.15em;z-index:0;font-size:7.8em;font-weight:900;line-height:.8;color:' + NIGHT + ';letter-spacing:-.06em;-webkit-text-stroke:.025em ' + FOG + ';text-shadow:none}',
            // «10» шире — у десятой карточки место под цифры шире, «0» не под постером (как у Netflix: цифры крупные)
            '.bs-sh .bs-st-card--10{width:14.8em;padding-left:7.1em}',
            '.bs-st-num--10{font-size:5.5em;letter-spacing:-.06em;bottom:.213em}',
            '.bs-st-card .card__view{position:relative;z-index:1}',
            // «Топ 10»: постер растёт от левого края — не на свою цифру
            '.bs-sh .bs-st-card .card__view,.bs-sh .bs-st-card:first-child .card__view{' + tr('transform-origin', '0 0') + '!important}',
            '.bs-st-card.focus .bs-st-num{-webkit-text-stroke-color:' + SCR + '}',
            /* «Ещё» ядра и «Все» топа в заголовке ряда (владелец 2026-12-12): пультом — «вверх» с карточки (31-home-window.js);
             * не мельче 28 px при 1920, в фокусе — белая «таблетка» и светлая рамка 4 px за тёмным зазором 2 px (стандарт §фокус) */
            'body.bs-stream .items-line__head .items-line__more{font-size:1.25em;background:' + BTN + ';color:' + BTX + ';border-radius:' + PILL + ';-webkit-flex-shrink:0;flex-shrink:0}',
            'body.bs-stream .items-line__head .items-line__more.focus{background:' + SCR + ';color:' + NIGHT + ';box-shadow:0 0 0 2px ' + NIGHT + ',0 0 0 6px ' + SCR + '}',
            // сразу за названием ряда, а не у правого края (был за безопасной зоной: x до 1885 из 1920)
            'body.bs-stream .items-line__head .items-line__more{margin-left:.8em;margin-right:auto}',
            '.bs-top-all__t{cursor:pointer}',
            // «Ещё» первого ряда в фокусе — не под тенью меню сверху (тестер T7): тень только за строкой меню
            'html body.bs-stream-top.bs-pill-on.bs-tn-on .bs-tn{height:4.9em}',
            // «Все» не выше строки названия: ряд топа той же высоты, что и без кнопки (тестер: +17 px при 1920 сдвигали всё ниже)
            '.bs-top-all{margin-top:-.4em;margin-bottom:-.4em}',
            // палец: место нажатия «Все» не меньше 44 px в высоту (кнопка та же, поле нажатия — невидимое, вокруг неё)
            'body.touch-device .bs-top-all,body.true--mobile .bs-top-all{position:relative;z-index:3}',
            'body.touch-device .bs-top-all:before,body.true--mobile .bs-top-all:before{content:"";position:absolute;left:-10px;right:-10px;top:-14px;bottom:-14px}',
            /* весь «Топ 10» (category_full со своим источником): номер с обводкой у левого нижнего угла постера */
            '.bs-ta-card .card__view{position:relative}',
            '.bs-ta-card .bs-ph__t{display:none}',
            // номер меньше (было 5em / 3.9em): закрывал логотип-название внизу постера («ЧЕЛОВЕК-ПАУК», «AVENGERS» — повторный проход 2026-12-18)
            '.bs-ta-n{position:absolute;left:.12em;bottom:.08em;z-index:3;font-size:3.2em;font-weight:900;line-height:.8;letter-spacing:-.06em;color:' + NIGHT + ';-webkit-text-stroke:.05em ' + SCR + ';text-shadow:0 .04em .25em rgba(11,19,38,.8);pointer-events:none}',
            '.bs-ta-n--10{font-size:2.6em;letter-spacing:-.1em}',
            /* название на постере топа (только телефоны и сенсорные экраны — 30-home.js topTitle): логотип TMDB или текст на тёмном низе */
            '.bs-st-t{position:absolute;left:0;right:0;bottom:0;z-index:2;padding:30px 4% 7px 11%;pointer-events:none;' + grad('180deg', 'top', 'rgba(0,0,0,0) 0%,rgba(0,0,0,.82) 62%') + '}',
            '.bs-st-t__x{font-size:13px;font-weight:800;line-height:1.15;color:#fff;text-align:center;word-break:break-word;' + clamp(2) + '}',
            '.bs-st-t__img{display:block;margin:0 auto;max-width:100%;max-height:34px;-o-object-fit:contain;object-fit:contain}',
            '.bs-st-t--logo .bs-st-t__x{display:none}',
            '.bs-st-tv .bs-ph__t{display:none}',                         // название уже на постере — у заглушки без второго
            /* телефон (≤600 px): ряд топа как у Netflix — ~2,5 карточки на ширину (следующая выглядывает), постер 2:3, большая цифра
             * с белой обводкой заходит на левый нижний угол постера, «10» уже; название ряда ~18 px. ТВ (от 1280) не затронут. */
            '@media screen and (max-width:600px){' +
                '.bs-sh .bs-st-line .items-line__title{font-size:18px}' +
                '.bs-st-t__img{max-height:10vw}' +                        // логотип выше только на телефоне (планшет — 34 px, ревью)
                // цифра прижата правым краем к постеру и заходит на него на 10 % ширины постера (2,3vw из 23vw): у широких «4», «10»
                // не больше, чем у узкой «1», — надпись на постере справа от неё (тестер: «10» закрывала начало логотипа)
                '.bs-sh .bs-st-card{width:35vw;padding-left:12vw;margin-right:1.6vw}' +
                '.bs-sh .bs-st-card--10{width:38vw;padding-left:15vw}' +
                '.bs-sh .bs-st-num{font-size:24vw;left:auto;right:20.7vw;bottom:auto;top:14.9vw;z-index:2;white-space:nowrap;letter-spacing:-.07em;-webkit-text-stroke:3px #fff}' +
                '.bs-sh .bs-st-num--10{font-size:21vw;top:17.6vw;letter-spacing:-.13em}' +
                // «Через N дн.» (Skaz) — наверх справа: внизу его закрывала цифра и он лез на логотип
                '.bs-sh .bs-st-card .card__badge--next-episode{top:.21em;right:.21em;left:auto;bottom:auto;max-width:-webkit-calc(100% - .42em);max-width:calc(100% - .42em)}' +
                '.bs-sh .bs-st-card .card__vote{display:none}' +
            '}',
            // TV safe margins; bs-tn-web marks PC and phone layouts.
            'body.bs-stream:not(.bs-tn-web) .bs-sh__info,body.bs-stream:not(.bs-tn-web) .bs-tabs{left:5vw}',
            'body.bs-stream:not(.bs-tn-web) .bs-sh .items-line__head{padding-left:5vw}',
            'body.bs-stream:not(.bs-tn-web) .bs-sh .items-line__body>.scroll>.scroll__content{padding-left:calc(5vw - .6em + 1px)}',
            'body.bs-stream:not(.bs-tn-web) .bs-sh .full-episode__date{font-size:1.5vw;line-height:1.2;white-space:normal;overflow-wrap:break-word}',
            'body.bs-stream:not(.bs-tn-web) .head__time-date,body.bs-stream:not(.bs-tn-web) .head__time-week{font-size:1.5vw}',
            // экран фильма на ТВ: текст, кнопки и «Похожее» — от 5 % ширины (было 80–93 px при 1920 и 53–62 при 1280, по размеру
            // интерфейса; проверка 2026-12-19). 1.5em — отступ ядра у .full-start-new, 1.2em — свой отступ ряда под кольцо фокуса
            'body.bs-stream:not(.bs-tn-web) .bs-sf .full-start-new__body{padding-left:calc(5vw - 1.5em)}',
            'body.bs-stream:not(.bs-tn-web) .bs-sf__sim{margin-left:calc(5vw - 2.7em)}',
            'body.bs-stream .card__type{background:#c62828}',
            // цели касания ≥ 44 px: окно до 1024 px (телефон, планшет, узкое окно ПК) и — любой ширины — устройство с касанием без ТВ
            // (планшет 1280×800: условие по ширине его не ловило; аудит 2026-12-19). Класс bs-tn-web на ТВ не ставится.
            (function () {
                var taps =
                    'body.bs-stream.bs-tn-web .bs-tk--s .bs-tk__btn,body.bs-stream.bs-tn-web .bs-svp__t--sec,body.bs-stream.bs-tn-web .bs-kar__b,body.bs-stream.bs-tn-web .bs-tk--s .bs-tk__chip,body.bs-stream.bs-tn-web .items-line__more,body.bs-stream.bs-tn-web .bs-top-all,body.bs-stream.bs-tn-web .bs-sf .full-start__button,body.bs-stream.bs-tn-web .bs-sf-btn,body.bs-stream.bs-tn-web .bs-sf__chip,body.bs-stream.bs-tn-web .bs-sf-home,body.bs-stream.bs-tn-web .empty__footer .simple-button,body.bs-stream.bs-tn-web .head__action{min-width:44px;min-height:44px;box-sizing:border-box}' +
                    'body.bs-stream.bs-tn-web .items-line__more,body.bs-stream.bs-tn-web .bs-top-all{display:inline-flex;align-items:center;justify-content:center}' +
                    'body.bs-stream.bs-tn-web .head__menu-icon{min-width:44px;min-height:44px;display:flex;align-items:center;justify-content:center}' +
                    'body.bs-stream.bs-tn-web .bs-top-all:before{display:none}';
                return '@media screen and (max-width:1024px){' + taps + 'body.bs-stream.bs-tn-web .navigation-bar__label,body.bs-stream.bs-tn-web .card__age{font-size:12px}' + '}' +
                    '@media (hover:none),(pointer:coarse){' + taps +
                        // строка меню и вкладки сервисов — как на телефоне (там это уже так до 900 px): пункт 48 px, вкладка 44 px
                        'body.bs-stream-top.bs-tn-web .bs-tn--touch .bs-tn__i{min-width:44px;min-height:48px;box-sizing:border-box;display:-webkit-flex;display:flex;-webkit-align-items:center;align-items:center;-webkit-justify-content:center;justify-content:center}' +
                        'body.bs-stream-top.bs-tn-on.bs-tn-web .bs-tn--touch .bs-tn__row>*{-webkit-flex-shrink:0;flex-shrink:0}' +
                        'body.bs-stream-top.bs-tn-on.bs-tn-web .bs-sh.bs-sh--touch .bs-tabs{top:calc(5vh + 3px + 48px + 8px + 6px)}' +
                        'body.bs-stream.bs-tn-web .bs-tab{min-height:44px;box-sizing:border-box;padding-top:calc((44px - 1.25em)/2);padding-bottom:calc((44px - 1.25em)/2)}' +
                        'body.bs-stream.bs-tn-web .bs-sx .bs-sx__src{min-height:44px;box-sizing:border-box;-webkit-align-items:center;align-items:center}' +
                    '}';
            })(),
            // окно 601–1280 px без пульта (ПК 1280, планшет): название на постере топа — внизу; рейтинг ядра (низ справа) и «Через N дн.»
            // лежали на его плашке («8.7» под «Эшреф Тек», визуальный проход 2026-12-18). Рейтинг — вверх справа, «Через» — под «TV».
            // Класс bs-st-tv ставит только topTitle (телефоны и окна без пульта), на ТВ его нет
            '@media screen and (min-width:601px){' +
                '.bs-sh .bs-st-card .bs-st-tv .card__vote{top:.3em;bottom:auto}' +
                '.bs-sh .bs-st-card .bs-st-tv .card__badge--next-episode{top:1.7em;bottom:auto}' +
            '}',
            // «Через 4 дн.» шире узкого постера топа: было «Через …» (1920) — теперь в две строки (растёт от своего края, не на рейтинг)
            '.bs-sh .bs-st-card .card__badge--next-episode{white-space:normal;text-overflow:clip;line-height:1.1}',
            // ПК и телефон (bs-tn-web, не ТВ): на узком постере топа «Через 4 дн.» в две строки по 30 px закрывал треть постера и логотип
            // (повторный проход 2026-12-18) — мельче, одной строкой, под значком «TV»
            'body.bs-tn-web .bs-sh .bs-st-card .card__badge--next-episode{font-size:.9em;white-space:nowrap;top:2.6em;bottom:auto;left:.3em;right:auto}',
            /* Touch home: fluid viewport sizing; JS supplies bounded px values on Chrome 47.
             * This class is never applied on TV, including touch-capable TVs. */
            'body.bs-stream-touch-tabs .head__title{visibility:hidden}',
            'body.bs-stream .bs-sh.bs-sh--touch>.bs-sh__panel{height:auto;min-height:44vh;box-sizing:border-box;padding-top:calc(5vh + 108px);padding-bottom:1vh}',
            'body.bs-stream .bs-sh.bs-sh--touch .bs-sh__info{position:relative;left:auto;right:auto;bottom:auto;margin-left:4vw;margin-right:4vw;width:auto;min-height:0;-webkit-transform:none!important;transform:none!important}',
            'body.bs-stream .bs-sh.bs-sh--touch .bs-sh__logo{position:relative!important;left:auto!important;right:auto!important;top:auto!important;bottom:auto!important;margin-top:0!important;height:6.5vh!important;max-width:92vw;margin-bottom:.8vh}',
            'body.bs-stream .bs-sh.bs-sh--touch .bs-sh__logoimg{max-width:65vw;max-height:8vh}',
            'body.bs-stream .bs-sh.bs-sh--touch .bs-sh__name{font-size:3vh}',
            'body.bs-stream .bs-sh.bs-sh--touch .bs-sh__meta{width:auto;max-width:100%;font-size:calc(12px + .3vh);margin-top:.5vh}',
            'body.bs-stream .bs-sh.bs-sh--touch .bs-sh__mname{display:none}',
            'body.bs-stream .bs-sh.bs-sh--touch .bs-sh__badge{font-size:calc(12px + .3vh);margin-top:.5vh}',
            'body.bs-stream .bs-sh.bs-sh--touch .bs-sh__descr{font-size:calc(12px + .3vh);min-height:0;max-height:4.8vh;line-height:1.4;margin-top:.7vh;-webkit-line-clamp:2}',
            'body.bs-stream .bs-sh.bs-sh--touch .bs-sh__btns{margin-top:1.5vh}',
            'body.bs-stream .bs-sh.bs-sh--touch .bs-sh__btn{font-size:calc(12px + .3vh);margin-right:3vw;padding-left:3vw;padding-right:3vw}',
            'body.bs-stream .bs-sh.bs-sh--touch .bs-sh__btn--ic{width:5.5vh;min-width:44px;padding:0}',
            'body.bs-stream .bs-sh.bs-sh--touch .bs-sh__ib{margin-right:0}',
            'body.bs-stream .bs-sh.bs-sh--touch .bs-tabs{left:4vw;right:4vw;top:calc(5vh + 37px)}',
            'body.bs-stream .bs-sh.bs-sh--touch>.scroll{-webkit-transform:none!important;transform:none!important}',
            'body.bs-stream .bs-sh.bs-sh--touch .items-line__head{display:-webkit-flex;display:flex;-webkit-align-items:center;align-items:center;padding-left:4vw;padding-right:4vw}',
            'body.bs-stream .bs-sh.bs-sh--touch .items-line__title{font-size:calc(14px + .5vh);-webkit-flex:1 1 auto;flex:1 1 auto;min-width:0;white-space:normal}',
            'body.bs-stream .bs-sh.bs-sh--touch .items-line__more{position:relative;left:auto;right:auto;margin:.2em 0 .2em .8em;-webkit-flex:0 0 auto;flex:0 0 auto}',
            'body.bs-stream .bs-sh.bs-sh--touch .items-line__body>.scroll>.scroll__content{padding-left:4vw;padding-right:4vw}',
            'body.bs-stream .bs-sh.bs-sh--touch .card{width:34vw;max-width:220px;margin-right:4vw}',
            'body.bs-stream .bs-sh.bs-sh--touch .bs-st-card{padding-left:0}',
            'body.bs-stream .bs-sh.bs-sh--touch .bs-st-num{font-size:20.4vw;left:0;right:auto;top:auto;bottom:.15em;z-index:2;-webkit-text-stroke:2px #fff}',
            /* Desktop home only: one native vertical scroller, with a fixed header reserve.
             * Never resize the reserve on scroll: returning from a card keeps its position. */
            // контейнер с самого верха, место под шапку — внутренний отступ: арт hero идёт под шапку без резкой границы на 88 px (2026-12-18).
            // sticky считается от края содержимого (после padding-top 88): top:0 — под шапкой 88, -24px — под компактной 64
            'body.bs-stream .bs-sh.bs-sh--desktop{height:100%;margin-top:0;padding-top:88px;box-sizing:border-box;overflow-y:auto;overflow-x:hidden;scroll-padding-top:88px;overflow-anchor:none}',
            'body.bs-stream .bs-sh.bs-sh--desktop>.bs-sh__panel{height:auto!important;min-height:0;padding:20px 2.4em 24px}',
            'body.bs-stream .bs-sh.bs-sh--desktop .bs-sh__info{position:relative;left:auto;bottom:auto;width:36em;max-width:100%;min-height:0;transform:none!important;-webkit-transform:none!important;transition:none}',
            'body.bs-stream .bs-sh.bs-sh--desktop .bs-sh__logo{position:relative!important;top:auto!important;bottom:auto!important;height:5em!important}',
            'body.bs-stream .bs-sh.bs-sh--desktop .bs-sh__descr{min-height:0;-webkit-line-clamp:2}',
            // строка сведений на ПК: название рамкой рядом с логотипом — повтор логотипа, из-за него жанр резался до «Ф…» (1920);
            // без него и с переносом целыми пунктами сведения видны все (повторный проход 2026-12-18)
            'body.bs-stream .bs-sh.bs-sh--desktop .bs-sh__info .bs-sh__meta .bs-sh__mname{display:none}',
            'body.bs-stream .bs-sh.bs-sh--desktop .bs-sh__meta{width:auto;max-width:100%;white-space:normal;overflow:visible}',
            'body.bs-stream .bs-sh.bs-sh--desktop .bs-sh__meta>span{white-space:nowrap;display:inline-block}',
            // режим «афиша» (фокус на кнопках, вкладках, после Esc / прокрутки наверх) — та же раскладка, что у «рядов»: правила ТВ
            // для афиши (15-topnav.js: логотип справа на кадре, right:calc(40.2em - 95vw); название над текстом, absolute bottom:100%)
            // здесь не отменялись — логотип уезжал на арт (x≈710–1000 при 1280), название 36 px вставало под вкладки (проверка 2026-12-18)
            'body.bs-stream .bs-sh.bs-sh--desktop .bs-sh--bill .bs-sh__info .bs-sh__logo{left:auto!important;right:auto!important;margin-top:0!important;height:5em!important;width:auto;-webkit-box-pack:start;-webkit-justify-content:flex-start;justify-content:flex-start}',
            'body.bs-stream .bs-sh.bs-sh--desktop .bs-sh--bill .bs-sh__info .bs-sh__logo:before{display:none}',
            'body.bs-stream .bs-sh.bs-sh--desktop .bs-sh--bill .bs-sh__info .bs-sh__meta .bs-sh__mname{position:static;bottom:auto;margin-bottom:0;max-width:18em;padding:.14em .75em;border:.1em solid rgba(243,245,250,.6)!important;background:rgba(243,245,250,.1);font-size:1em;font-weight:700;line-height:1.2}',
            'body.bs-stream .bs-sh.bs-sh--desktop>.bs-tabs{position:sticky;top:0;left:auto;right:auto;margin:0;padding:12px 2.4em;background:linear-gradient(180deg,rgba(11,19,38,.85) 0%,rgba(11,19,38,.5) 60%,rgba(11,19,38,0) 100%);opacity:1;visibility:hidden;pointer-events:none}',
            'body.bs-stream .bs-sh.bs-sh--desktop.bs-desktop-up>.bs-tabs{visibility:visible;pointer-events:auto}',
            // прокрутка вниз (bs-desktop-compact): полоса фильтров непрозрачная, как и шапка; наверху арт проходит под ней
            'body.bs-stream.bs-desktop-compact .bs-sh.bs-sh--desktop>.bs-tabs{top:-24px;background:#0B1326}',
            'body.bs-stream .bs-sh.bs-sh--desktop>.scroll{height:auto!important;overflow:visible;transform:none!important;-webkit-transform:none!important;transition:none}',
            'body.bs-stream .bs-sh.bs-sh--desktop>.scroll>.scroll__content{height:auto!important;overflow:visible}',
            'body.bs-stream .bs-sh.bs-sh--desktop>.scroll>.scroll__content>.scroll__body{height:auto!important;transform:none!important;-webkit-transform:none!important;will-change:auto}',
            'body.bs-stream .bs-sh.bs-sh--desktop>.scroll:after{display:none}',
            // ПК и телефон (прокрутка окна, а не ядра): ряд ядра и каждая его карточка — свои слои (will-change:transform). Картинки,
            // пришедшие из памяти браузера, пока ряд под краем окна, Chrome в этих слоях не перерисовывал: «Новинки», «Топ 10
            // сериалов» оставались заглушками при загруженных картинках, пока что-то не перерисует ряд (визуальный проход
            // 2026-12-18; Chromium: без обоих слоёв картинки видны сразу, 4 прогона из 4; без одного из них — нет). Сдвиг ряда и рост
            // карточки — тот же transform, слой на время перехода Chrome даёт сам. ТВ (прокрутка ядра, классы не ставятся) не трогаем
            'body.bs-stream .bs-sh.bs-sh--desktop .items-line .scroll__body,body.bs-stream .bs-sh.bs-sh--touch .items-line .scroll__body,' +
                'body.bs-stream .bs-sh.bs-sh--desktop .card,body.bs-stream .bs-sh.bs-sh--touch .card{will-change:auto}',
            // арт hero на ПК прокручивается вместе с рядами: без затухания его низ (667 px) — резкая линия под «Топ 10».
            // Короче и прозрачный к низу: полностью виден до середины окна, исчезает к ~3/4 (владелец 2026-12-18)
            'body.bs-stream .bs-sh.bs-sh--desktop>.bs-sh__ground{-webkit-mask-image:linear-gradient(180deg,#fff 0,#fff 48%,transparent 74%);mask-image:linear-gradient(180deg,#fff 0,#fff 48%,transparent 74%)}',
            // зимний слой (src/bsseason.js) здесь тоже высотой с арт и едет с рядами: его дымка в нижних 16% обрывалась светлой полосой под «Топ 10» — гасим тем же затуханием
            'body.bs-stream .bs-sh.bs-sh--desktop>.bs-ssn{-webkit-mask-image:linear-gradient(180deg,#fff 0,#fff 48%,transparent 74%);mask-image:linear-gradient(180deg,#fff 0,#fff 48%,transparent 74%)}',
            // ряд постеров (2:3) на ПК — не выше трети окна: в «Новом году» первый ряд — постеры ширины ядра (291 px при 1920, 436 px
            // в высоту), их низ с рейтингом уходил за край окна (визуальная проверка 2026-12-18). Кадры 16:9 и «Топ 10» не трогаем
            'body.bs-stream .bs-sh.bs-sh--desktop .items-line .card:not(.card--wide):not(.bs-st-card){max-width:24vh}',
            '@media (min-width:1025px) and (hover:hover) and (pointer:fine){' +
                /* низ шапки .85 = верх полосы фильтров: один градиент без шва на 88 px */
                // шапка ПК — на всех экранах меню (bs-tn-pc, 15-topnav.js topMode), не только на главной: на «Фильмах» / «Сериалах» /
                // «Мультиках» / «Турецких» была шапка ТВ (9em, 205 px при 1920) и шрифт 31 px вместо 18 px (проверка 2026-12-18).
                // Поле слева — 2.4em шрифта экрана (поле .bs-tn, не строки с её 18 px): S встаёт по краю рядов и афиши (55 px при
                // 1920, 36 px при 1280; было 43 и 94)
                'body.bs-stream-top.bs-tn-on.bs-tn-pc .bs-tn{height:88px;padding:0 2.4em;box-sizing:border-box;background:linear-gradient(180deg,rgba(11,19,38,.92) 0%,rgba(11,19,38,.85) 100%);opacity:1;transform:none;-webkit-transform:none}' +
                'body.bs-stream-top.bs-tn-on.bs-tn-pc .bs-tn__row{padding:20px 0;font-size:18px}' +
                'body.bs-stream-top.bs-tn-on.bs-tn-pc.bs-desktop-compact .bs-tn{height:64px;background:#0B1326}' +
                'body.bs-stream-top.bs-tn-on.bs-tn-pc.bs-desktop-compact .bs-tn__row{padding:10px 0}' +
                // экран раздела из меню: ряды — от низа шапки 88 px (место 4.7em считалось от шапки ТВ). Шапка здесь сплошная —
                // ряды под ней не просвечивают (как в компактной шапке главной)
                'body.bs-stream-top.bs-tn-on.bs-tn-pc:not(.bs-desktop-home) .bs-tn{background:#0B1326}' +
                'html body.bs-stream-top.bs-tn-on.bs-tn-pc.bs-tn-sec .activity--active .activity__body:before{height:88px}' +
            '}',
            /* полоса просмотра, дата выхода */
            // прогресс — солнце на тёмной полосе по низу кадра (design2)
            '.bs-sp{position:absolute;left:0;right:0;bottom:0;height:.32em;border-radius:0 0 ' + CARD_R + ' ' + CARD_R + ';background:' + NA('.75') + ';z-index:3;overflow:hidden}',
            '.bs-sp>div{height:100%;background:' + SUN + '}',
            // подписи Lampa и плагинов на карточке — внутри кадра и не на рейтинге / названии: «TV» и «4K» вверху слева
            // (есть обе — вторая строкой ниже, issue #28); «Через 4 дн.» / «Завтра» (Skaz) — у постера над рейтингом, у кадра 16:9 вверху справа
            // и не мельче 28 px на 1920 (в ядре .8 em = 18 px — тестер 2.4.22); поля меньше — плашка не разрастается
            '.bs-sh .card__type,body.bs-stream-list .activity--active .card__type{left:.4em;top:.45em}',
            '.bs-sh .card__type,.bs-sh .card .card__quality,body.bs-stream-list .activity--active .card__type,body.bs-stream-list .activity--active .card__quality{font-size:1.25em;line-height:1.15;padding:.12em .35em}',
            // плашка ядра «card-watched» (тёмный блок «Эп…» поверх кадра карточки в фокусе, в кадре 16:9 обрезан) — в «Стриме»
            // не показываем: просмотр — полоса внизу кадра и строка афиши (тестер 2.4.22)
            'body.bs-stream .card .card-watched{display:none!important}',
            // .card в селекторе — сильнее .card .card__quality{bottom:2em} из bs.css при любом порядке загрузки (фото владельца 2026-12-13:
            // top + bottom растягивали «4K» в огромный жёлтый блок)
            '.bs-sh .card .card__quality{left:.4em;top:.45em;bottom:auto}',
            // issue #28 (Telegram 2026-12-23): «Фильм» / «Сериал» / «Мульт» от плагинов подписей — и у фильмов, со «4K» в одном
            // углу. Прежний сдвиг «4K» вправо (left:2.6em у .card--tv) годился только для «TV» ядра. Теперь: есть обе плашки —
            // вторая по порядку в DOM встаёт строкой ниже (top = .45 + высота плашки 1.15 + 2 × .12 + зазор .21 = 2.05 своих em),
            // по ширине слова ничего не считаем; подписи, добавленные плагином позже, — тоже (CSS, без JS на карточку)
            '.bs-sh .card .card__type~.card__quality,.bs-sh .card .card__quality~.card__type{left:.4em;top:2.05em;bottom:auto}',
            // «Сегодня» / «Через 3 дн.»: у ядра ~.72em — 14,8 px при 1920 (аудит B 2026-12-14); 1.39em от карточки — ≥ 28 / 19 px при «маленьком»
            '.bs-sh .card__badge--next-episode{font-size:1.39em;bottom:1.76em;left:.21em;right:auto;top:auto;-webkit-transform:none;transform:none;max-width:-webkit-calc(100% - .42em);max-width:calc(100% - .42em);box-sizing:border-box;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
            // у кадра 16:9 — справа под строкой «TV» / «4K» (низ строки ≈ 2.2em карточки): крупная плашка вверху наезжала на «4K»
            '.bs-sh .card--wide .card__badge--next-episode{top:1.73em;right:.23em;left:auto;bottom:auto}',
            '.bs-ssoon{position:absolute;left:.5em;top:.5em;z-index:3;background:' + NA('.78') + ';color:' + SCR + ';padding:.25em .6em;border-radius:.25em;font-weight:700;font-size:.9em}',

            /* карточка фильма: первый экран — кадр, сведения, кнопки, внизу «Похожее»; «Подробно» Lampa и ряды — ниже */
            'body.bs-stream .bs-sf .full-start-new__left,body.bs-stream .bs-sf .full-start-new__head,body.bs-stream .bs-sf .full-start-new__tagline,body.bs-stream .bs-sf .full-start-new__rate-line,body.bs-stream .bs-sf .full-start-new__details,body.bs-stream .bs-sf .full-start-new__reactions{display:none}',
            // первый экран — на всю высоту (сначала em для старых движков без vh), кадр на весь экран; сведения, кнопки и
            // «Похожее» — одним блоком у низа, «Похожее» сразу под кнопками: свободное место — сверху, на кадре, а не пустая
            // полоса между кнопками и рядом (владелец 2026-12-03, фото с ТВ: «Агенты Щ.И.Т.», «Разведка»)
            'body.bs-stream .bs-sf .full-start-new{position:relative;box-sizing:border-box;padding-bottom:1.4em;min-height:44em;min-height:-webkit-calc(100vh - 2.6em);min-height:calc(100vh - 2.6em);' +
                flex + ';-webkit-box-orient:vertical;-webkit-flex-direction:column;flex-direction:column;-webkit-box-pack:end;-webkit-justify-content:flex-end;justify-content:flex-end}',
            'body.bs-stream .bs-sf .full-start-new>*{-webkit-flex-shrink:0;flex-shrink:0}',
            'body.bs-stream .bs-sf .full-start-new__body{padding-left:2.4em}',
            'body.bs-stream .bs-sf .full-start-new__right{padding-top:2em;text-shadow:0 .06em .5em rgba(0,0,0,.7)}',
            '.bs-sf__info{max-width:40em}',
            // «Главная» наверху карточки (владелец 2026-12-28; 40-card.js homeBtn): «таблетка» над плашками «Фильм / 4K», у края
            // текста (5 % на ТВ); в DOM она в конце колонки (первый .selector ядро фокусирует само), наверх её ставит absolute,
            // место над плашками — верхнее поле карточки и padding колонки (кнопка 3em и зазор). Шрифт 1.25em — 28,6 px при 1920 / 19 при 1280, как кнопки; рост в фокусе —
            // вправо (transform-origin слева), заливка и кольцо 4 px — focusFill ниже, как у кнопок
            // кнопка — в верхнем поле карточки (padding-top 5vh у .full-start-new, край безопасной зоны), колонке остаётся добавить
            // только то, что ниже поля (ревью: с полными 3.5em «Похожее» уходило за низ экрана при длинном названии)
            'body.bs-stream .bs-sf.bs-sf--home .full-start-new__right{position:relative;padding-top:3.5em;padding-top:-webkit-calc(3.5em - 5vh);padding-top:calc(3.5em - 5vh)}',
            'body.bs-stream .bs-sf.bs-sf--home.bs-sf--no-art .full-start-new__right{padding-top:3.5em}',
            'body.bs-stream .bs-sf.bs-sf--no-art .bs-sf-home{top:0}',
            'body.bs-stream .bs-sf .bs-sf-home{position:absolute;left:0;top:-5vh;' + row + ';height:2.4em;padding:0 1.1em 0 .9em;border-radius:' + PILL + ';border:0;' +
                'font-weight:700;font-size:1.25em;line-height:1;text-shadow:none;box-shadow:none;box-sizing:border-box;white-space:nowrap;' + tr('transform-origin', '0 50%') + '}',
            // цвет — простым классом: в фокусе его меняет focusFill (.bs-sf-home.focus), правило сильнее его перебило бы
            '.bs-sf-home{background:' + BTN + ';color:' + BTX + '}',
            '.bs-sf-home svg{width:1.2em;height:1.2em;-webkit-flex-shrink:0;flex-shrink:0}',
            '.bs-sf-home span{margin-left:.5em}',
            // название — всегда текстом, крупно и жирно, не больше двух строк с многоточием; размер задан с первого кадра
            // (владелец 2026-12-28: логотип-картинка «шатал» название — убран; картинки ядра и плагинов в названии спрятаны)
            'body.bs-stream .bs-sf .full-start-new__title{font-size:4.2em;font-weight:800;line-height:1.08;letter-spacing:-.01em;margin-bottom:.1em;max-width:10em;color:#fff;' +
                clamp(2) + ';text-shadow:0 .03em .08em rgba(0,0,0,.85),0 0 .4em rgba(0,0,0,.55)}',
            'body.bs-stream .bs-sf .full-start-new__title img{display:none!important}',
            // design2: строка сведений — отступами, без точек; «Сериал», «4K», «16+» — обведённые плашки над названием
            '.bs-sf__meta{margin-top:.8em;color:' + FOG + ';font-size:1.39em}',
            '.bs-sf__meta span{margin-right:1em;display:inline-block;vertical-align:middle}',
            '.bs-sf__match{color:' + SCR + ';font-weight:700}',
            '.bs-sf__tags{margin-bottom:.6em}',
            '.bs-sf__box{display:inline-block;vertical-align:middle;margin-right:.5em;border:.08em solid #5A6A96;padding:.1em .45em;border-radius:.2em;font-size:1.39em;font-weight:700;line-height:1.3;color:' + SCR + '}',
            // шрифты карточки по правилу 25: текст ≥ 28 px при 1920 (≥ 19 при 1280), мелкое ≥ 24 (тестировщик 2026-12-03)
            '.bs-sf__descr{margin-top:.7em;color:' + SCR + ';font-size:1.39em;line-height:1.5;' + clamp(3) + '}',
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
            // значок закладки закрашен только у карточки из «Моего списка» (класс ставит bookMark; ядро красит при любой отметке)
            'body.bs-stream .bs-sf .button--book.bs-book path{fill:transparent}',
            'body.bs-stream .bs-sf .button--book.bs-book-on path{fill:currentColor}',
            'body.bs-stream .bs-sf .full-start-new__buttons>.button--book,body.bs-stream .bs-sf .full-start-new__buttons>.bs-sf-book{-webkit-box-ordinal-group:5;-webkit-order:4;order:4}',
            // своя «В список» есть — родная закладка спрятана (её меню «Избранное» — пункт «⋯»), тестер 2.4.22 №17
            'body.bs-stream .bs-sf .full-start-new__buttons>.button--book.bs-book--own{display:none!important}',
            'body.bs-stream .bs-sf .full-start-new__buttons>.bs-sf-like{-webkit-box-ordinal-group:6;-webkit-order:5;order:5}',
            // «Реакции» и «Подписаться» — в меню «⋯» (optionsMenu); на карточке только «Избранное», «Нравится», «⋯»
            'body.bs-stream .bs-sf .full-start-new__buttons>.button--reaction,body.bs-stream .bs-sf .full-start-new__buttons>.button--subscribe{display:none!important}',
            // кнопки как в макете: 52 px при 1280×720 (3,4em от размера Lampa: ширина экрана / 84)
            // design2: 84 px при 1920 (2,95em от 1,25em: ширина / 84 × 1,25), текст 28,6 px при 1920 / 19 при 1280 (правило 25);
            // отступ .95em — кольцо фокуса (4 + 4 px при 1280, 6,6 + 6,6 при 1920) не ближе 8 px к соседней кнопке
            'body.bs-stream .bs-sf .full-start__button,.bs-sf-btn{' + row + ';height:2.95em;padding:0 1.2em;margin:0 1.5em .95em 0;border-radius:' + PILL + ';border:0;background:' + BTN + ';color:' + BTX + ';font-weight:700;font-size:1.25em;box-shadow:none;text-shadow:none;box-sizing:border-box}',
            '.bs-sf-btn svg{width:1.3em;height:1.3em}',
            '.bs-sf-btn span{margin-left:.55em}',
            'body.bs-stream .bs-sf .full-start__button.bs-watch,body.bs-stream .bs-sf .full-start__button.button--priority{font-weight:800}',
            // Вид D: в фокусе светлая «таблетка» с внутренней кромкой, рост 1.1 (focusFill ниже). Отступ 1.5em: выросшая кнопка
            // не ближе 8 px к соседней и при 1280, и при 1920 (browser-smoke --card-buttons-only). Главная кнопка — первая в ряду:
            // растёт от левого края (не выходит за край текста), поэтому отступ после неё больше — на её рост вправо
            'body.bs-stream .bs-sf .full-start-new__buttons>.bs-sf-play,body.bs-stream .bs-sf .full-start-new__buttons>.bs-watch,body.bs-stream .bs-sf .full-start-new__buttons>.button--priority,.bs-sf__chip{' + tr('transform-origin', '0 50%') + '}',
            'body.bs-stream .bs-sf .full-start-new__buttons>.bs-sf-play{margin-right:2.9em}',
            'body.bs-stream .bs-sf .full-start-new__buttons>.bs-watch,body.bs-stream .bs-sf .full-start-new__buttons>.button--priority{margin-right:2em}',
            // сериал (задача 12): главная кнопка «Смотреть / Продолжить · N сезон, M серия»; «Смотреть» Sunic Apps и «Источник и
            // озвучка» ядра спрятаны — их место заняли наша кнопка и строка источника под кнопками
            'body.bs-stream .bs-sf.bs-sf--tv .full-start-new__buttons>.bs-watch,body.bs-stream .bs-sf.bs-sf--tv .full-start-new__buttons>.button--play{display:none!important}',
            // и у фильма со своей главной кнопкой (bs-sf--play): «Источник и озвучка» теперь строкой источника под кнопкой
            'body.bs-stream .bs-sf.bs-sf--play .full-start-new__buttons>.bs-watch,body.bs-stream .bs-sf.bs-sf--play .full-start-new__buttons>.button--play{display:none!important}',
            'body.bs-stream .bs-sf .full-start-new__buttons>.bs-sf-play{-webkit-box-ordinal-group:1;-webkit-order:0;order:0;font-weight:800}',
            // «Хронология» (bschrono.js ставит её первой, после «Смотреть» bsmenu) — после своей главной кнопки, а не перед ней
            'body.bs-stream .bs-sf.bs-sf--play .full-start-new__buttons>.bs-chrono-btn{-webkit-box-ordinal-group:2;-webkit-order:1;order:1}',
            '.bs-sf-play svg,.bs-sf-eps svg{width:1.45em;height:1.45em}',
            '.bs-sf-play__t{margin-left:.55em;white-space:nowrap}',
            '.bs-sf-play__s{margin-left:.6em;font-weight:400;color:' + FOG + ';white-space:nowrap;' + trans(STEP) + '}',
            '.bs-sf-play.focus .bs-sf-play__s{color:' + INK + ';' + trans(STEP_IN) + '}',
            'body.bs-stream-lite .bs-sf-play__s{' + tr('transition', 'none') + '}',
            '.bs-sf__play{margin-top:.1em}',
            '.bs-sf__bar{width:22em;max-width:100%;height:.3em;border-radius:.15em;background:' + EVE + ';overflow:hidden;margin-bottom:.6em}',
            '.bs-sf__bar>div{height:100%;background:' + SUN + '}',
            '.bs-sf__left{color:' + FOG + ';font-size:1.39em;margin-bottom:.6em}',
            '.bs-sf__chip{display:inline-block;font-size:1.39em;line-height:1;padding:.7em 1.2em;border:0;border-radius:' + PILL + ';background:' + BTN + ';color:' + BTX + ';text-shadow:none;margin-bottom:.6em}',
            'body.bs-stream .bs-sf .full-start__button.button--play>span{display:none}',
            'body.bs-stream .bs-sf .full-start__button.button--play:after{content:"Источник и озвучка";margin-left:.55em}',
            'body.bs-stream .bs-sf .full-start__button.button--book>span,body.bs-stream .bs-sf .full-start__button.button--reaction>span,body.bs-stream .bs-sf .full-start__button.button--subscribe>span{display:none}',
            'body.bs-stream .bs-sf .full-start__button.button--book,body.bs-stream .bs-sf .full-start__button.button--reaction,body.bs-stream .bs-sf .full-start__button.button--options,body.bs-stream .bs-sf .full-start__button.button--subscribe,.bs-sf-btn--round{width:2.95em;padding:0;border-radius:50%;border:0;-webkit-box-pack:center;-webkit-justify-content:center;justify-content:center}',
            // главная кнопка всегда с подписью «Смотреть» (Lampa прячет подписи кнопок без фокуса — оставался один значок Z / Skaz)
            // («Смотреть» Sunic Apps — bs-watch; кнопку, которую человек закрепил первой в Lampa — button--priority без bs-watch,
            // например «Торренты», — не переименовываем: её подпись видна всегда)
            'body.bs-stream .bs-sf .full-start__button.bs-watch>span{display:none}',
            'body.bs-stream .bs-sf .full-start__button.bs-watch:after{content:"Смотреть";margin-left:.55em;white-space:nowrap}',
            'body.bs-stream .bs-sf .full-start__button.button--priority:not(.bs-watch)>span{display:inline;margin-left:.55em;white-space:nowrap}',
            // Меню выбора Lampa (Lampa.Select: «⋯», «Источник», «Озвучка», «Качество», сортировка, фильтр) — в стиле «Стрима»:
            // тёмная скруглённая панель справа с мягкой тенью, крупные строки (читаются с 3 м), фокус — белая плашка и чёрный текст
            // (не одним оттенком серого, как у ядра: tvOS HIG https://developer.apple.com/design/human-interface-guidelines/focus-and-selection),
            // выбранное — галочка цветом текста (на белой плашке не пропадает), чекбоксы и заголовки разделов в том же виде.
            // Только оформление: разметка и пульт ядра не тронуты. В «Настройках» (body.settings--open) остаётся вид Lampa.
            // Движение — только transform и opacity (ядро двигает панель transform 0.2 с; затемнение — opacity), без blur и теней,
            // что анимируются: слабым ТВ тяжело. Мышь и касание: ядро ставит .focus и при наведении, отдельный .hover — тоже.
            // Настройки Lampa в «Стриме» (аудит дизайна 20): разметка, порядок и пульт — ядра (наши пункты — только в «Sunic Apps»),
            // меняем лишь читаемость: панель — сумерки, текст — экран; пояснения не прозрачные (у ядра opacity .5 и 1em —
            // ~23 px при 1920), а туман 1.3em (≥ 28 px при 1920, ≥ 19 px при 1280); в фокусе — цвет текста плашки (белая у
            // «стекла» — тёмный текст). Фокус без «стекла» — вечер вместо серого #353535 ядра.
            'body.bs-stream .settings__content{background:' + DUSK + ';color:' + SCR + '}',
            // список настроек ядро делает высотой во всё окно, хотя он начинается под заголовком «Настройки» (ядро вычитает высоту
            // своей шапки, а в «Стриме» она спрятана): последний пункт («Обновление») уходил за нижний край на 26–39 px
            // (тестер 2.4.68). Запас внизу списка — на высоту заголовка и поля: пункт в фокусе виден целиком
            'body.bs-stream .settings__body .scroll__body{padding-bottom:6em}',
            'body.bs-stream .settings-param__descr{opacity:1;color:' + FOG + ';font-size:1.39em;line-height:1.35;margin-top:.5em}',
            'body.bs-stream .settings-param.focus .settings-param__descr,body.bs-stream .settings-folder.focus .settings-param__descr{color:inherit}',
            'body.bs-stream:not(.glass--style) .settings-param.focus,body.bs-stream:not(.glass--style) .settings-folder.focus{background-color:' + EVE + '}',
            // кольцо фокуса (правило 25, аудит B 2026-12-14: одна заливка «вечер» на «сумерках» — 1.3 : 1): 4 px «экран» внутри
            // края строки (у «стекла» фокус — белая плашка, ей кольцо не нужно) — и при 1280 не тоньше 4 px, контраст к «вечеру» и «сумеркам» > 10 : 1; без размеров и движения
            'body.bs-stream:not(.glass--style) .settings-param.focus,body.bs-stream:not(.glass--style) .settings-folder.focus{box-shadow:inset 0 0 0 4px ' + SCR + '}',
            // панель настроек — у правого края экрана: строка во всю её ширину, правая сторона кольца — на 1918 из 1920 (за безопасной
            // зоной, визуальный проход 2026-12-18). Строки — с полем справа и скруглением: кольцо целиком внутри
            'body.bs-stream .settings__body .settings-folder,body.bs-stream .settings__body .settings-param{margin-right:1.2em;border-radius:.6em}',
            SB + '.selectbox__content{background:' + DUSK + ';border-radius:.9em 0 0 .9em;box-shadow:-.4em 0 2.4em rgba(0,0,0,.55)}',
            '@media screen and (max-width:480px){' + SB + '.selectbox__content{border-radius:1.4em 1.4em 0 0}}',
            SB + '.selectbox__layer{background:' + NA('.6') + ';-webkit-animation:bs-sb-fade .2s;animation:bs-sb-fade .2s}',
            '@-webkit-keyframes bs-sb-fade{from{opacity:0}to{opacity:1}}@keyframes bs-sb-fade{from{opacity:0}to{opacity:1}}',
            SB + '.selectbox__head{padding:1.4em 1.8em .5em}',
            SB + '.selectbox__title{font-size:1.9em;font-weight:800;color:' + SCR + '}',
            // запас внизу: последний пункт (у «Года» — «1990-е и раньше») доезжает до экрана целиком (11d); сверху и между
            // пунктами — место под кольцо фокуса (design2: зазор и солнце, как у кнопок карточки — задача 17)
            SB + '.selectbox__body .scroll__body{padding-top:.5em;padding-bottom:2.4em}',
            // Фильтры турецкой сетки: заголовок стоит над прокруткой, последний пункт доезжает выше нижнего поля ТВ.
            '@media screen and (min-width:768px){' + TK + 'head{padding-top:5vh}' +
                TK + 'body{height:auto!important;min-height:0;overflow:hidden}' +
                TK + 'body .scroll__content{padding:5vh 0}' +
                TK + 'body .scroll__body{padding:0 0 .75em}}',
            SB + '.selectbox-item{margin:.3em 5.2em .3em 1em;padding:.95em 1.1em;border-radius:' + CARD_R + ';color:' + SCR + '}',
            SB + '.selectbox-item__title{font-size:1.45em;font-weight:600;line-height:1.3}',
            SB + '.selectbox-item__subtitle{margin-top:.25em;font-size:1.25em;color:' + FOG + ';' + trans(STEP) + '}',
            SB + '.selectbox-item.focus,' + SB + '.selectbox-item.hover{background:transparent;color:' + NIGHT + '}',
            SB + '.selectbox-item.focus .selectbox-item__subtitle,' + SB + '.selectbox-item.hover .selectbox-item__subtitle{color:' + INK + '}',
            SB + '.selectbox-item__icon svg{color:inherit}',
            SB + '.selectbox-item.selected:not(.nomark),' + SB + '.selectbox-item.picked{padding-right:3.4em}',
            SB + '.selectbox-item.selected:not(.nomark)::after,' + SB + '.selectbox-item.picked::after{right:1.5em;border-color:currentColor}',
            SB + '.selectbox-item--checkbox{padding-right:3.4em}',
            SB + '.selectbox-item__checkbox{top:50%;right:1.2em;margin-top:-.7em;border-color:' + FOG + '}',
            SB + '.selectbox-item--checked .selectbox-item__checkbox{border-color:currentColor}',
            SB + '.selectbox-item--checked .selectbox-item__checkbox::after{border-color:currentColor}',
            SB + '.selectbox .settings-param-title{padding:1.1em 1.8em .3em}',
            SB + '.selectbox .settings-param-title>span{font-size:1.25em;font-weight:700;color:' + FOG + '}',
            // Кнопки карточки (владелец 2026-12-02: «Избранное» тёмное, значка не видно). Одна схема на все кнопки — свои, ядра
            // и плагинов (.full-start__button, любые .button--* / .view--*): без фокуса полупрозрачная тёмная плашка и БЕЛЫЕ значок
            // и подпись, в фокусе БЕЛАЯ плашка и ЧЁРНЫЕ значок и подпись; значки рисуются цветом текста (currentColor).
            // Круглая рамка не перебивает фон фокуса (раньше правило круглых кнопок шло позже фокуса и красило «Избранное»,
            // «Реакции», «⋯» тёмным и в фокусе). Контраст значка и подписи не меньше 4.5:1 в любом состоянии: WCAG 2.1
            // https://www.w3.org/TR/WCAG21/#contrast-minimum и https://www.w3.org/TR/WCAG21/#non-text-contrast; фокус не одним
            // цветом, а сменой плашки и кольцом: https://www.w3.org/TR/WCAG21/#focus-visible, tvOS HIG
            // https://developer.apple.com/design/human-interface-guidelines/focus-and-selection
            // (вид D: рамки у кнопок нет — белая заливка и рост)
            'body.bs-stream .bs-sf .full-start__button svg,.bs-sf-btn svg{color:inherit}',
            // жёстко заданные цвета значков плагинов (fill/stroke в разметке): тёмный на тёмной плашке и белый на белой не видны —
            // перекрашиваем только такие значения (цветные логотипы и главную кнопку не трогаем)
            // (вид B: главная кнопка без фокуса тоже серая — правило и для неё)
            hard(HARD_DARK, ':not(.focus)', '#fff'),
            hard(HARD_LIGHT, '.focus', '#000'),
            // включено («Избранное», «Нравится»): значок закрашен, у «Нравится» ещё и точка цвета акцента — и без фокуса, и в фокусе
            '.bs-sf-btn--on{position:relative}',
            '.bs-sf-btn--on svg path{fill:currentColor}',
            '.bs-sf-btn--on.bs-sf-book svg path{fill:none}',                                // «В списке» — галочка линией, как на афише
            '.bs-sf-btn--on:after{content:"";position:absolute;top:-.05em;right:-.05em;width:.6em;height:.6em;border-radius:50%;background:' + A + ';border:.1em solid ' + SCR + ';box-sizing:border-box}',
            'body.bs-stream .bs-sf .full-start__button svg,body.bs-stream .bs-sf .full-start__button img{width:1.3em;height:1.3em;margin:0;-webkit-flex-shrink:0;flex-shrink:0}',
            'body.bs-stream .bs-sf .full-start__button>span{margin-left:.55em}',
            // «Похожее»: ряд кадров 16:9 сразу под кнопками (220×124 при 1280×720)
            // запас слева и сверху — под кольцо фокуса и рост плитки (обрезка ряда — overflow:hidden)
            '.bs-sf__sim{position:relative;margin:.3em 0 0 .95em;overflow:hidden;padding:.8em 0 1em 1.2em}',
            '.bs-sf__simtitle{font-size:1.5em;font-weight:800;margin-bottom:.5em;color:' + SCR + '}',
            '.bs-sf__simrow{white-space:nowrap;' + tr('transition', 'transform .26s cubic-bezier(.25,.1,.25,1)') + '}',
            // без overflow:hidden у плитки: кольцо фокуса — слой ::before снаружи (focusRing), затемнение — по скруглению
            '.bs-sf__tile{display:inline-block;vertical-align:top;position:relative;width:14.4em;height:8.1em;margin-right:2.3em;border-radius:' + CARD_R + ';background:' + DUSK + ' center/cover no-repeat;white-space:normal}',
            '.bs-sf__tile:first-child{' + tr('transform-origin', '0 50%') + '}',
            '.bs-sf__tile:after{content:"";position:absolute;left:0;right:0;bottom:0;height:80%;border-radius:0 0 ' + CARD_R + ' ' + CARD_R + ';' + grad('0deg', 'bottom', NA('.95') + ' 0%,' + NA('.85') + ' 45%,' + NA(0) + ' 100%') + '}',
            '.bs-sf__tilename{position:absolute;left:.6em;right:.6em;bottom:.5em;z-index:1;font-weight:700;font-size:1.39em;line-height:1.2;text-shadow:0 .06em .3em rgba(0,0,0,.8);' + clamp(2) + '}',
            // (рост и рамка плитки в фокусе — focusCard ниже)
            // кадр — на весь экран, под полосой слева и до низа (у Lampa он сдвинут вправо на 8em и поднят на 6em);
            // ниже первого экрана (прокрутка) ядро ставит .dim — кадр тусклее, ряды на тёмном
            'body.bs-stream .bs-sf .full-start__background{left:-5em;top:0;width:-webkit-calc(100% + 5em);width:calc(100% + 5em);height:100%;max-width:none;object-fit:cover;object-position:50% 20%;opacity:1!important;' + tr('mask-image', 'none') + ';' + tr('transition', 'opacity .4s') + '}',
            'body.bs-stream .bs-sf .full-start__background.dim{opacity:.25!important}',
            // затемнение слева и снизу (как в макете): текст и «Похожее» — на тёмном даже на светлом кадре
            'body.bs-stream .bs-sf:after{content:"";position:absolute;left:-5em;top:0;right:0;bottom:0;z-index:-1;pointer-events:none;' +
                'background:-webkit-linear-gradient(bottom,' + NIGHT + ' 0%,' + NA('.92') + ' 22%,' + NA('.5') + ' 38%,' + NA(0) + ' 55%),-webkit-linear-gradient(left,' + NIGHT + ' 0%,' + NA('.92') + ' 35%,' + NA('.55') + ' 58%,' + NA('.2') + ' 78%,' + NA('.1') + ' 100%);' +
                'background:linear-gradient(0deg,' + NIGHT + ' 0%,' + NA('.92') + ' 22%,' + NA('.5') + ' 38%,' + NA(0) + ' 55%),linear-gradient(90deg,' + NIGHT + ' 0%,' + NA('.92') + ' 35%,' + NA('.55') + ' 58%,' + NA('.2') + ' 78%,' + NA('.1') + ' 100%)}',
            // ниже первого экрана: ряды Lampa (актёры, рекомендации) — тёмные, заголовки как на главной
            'body.bs-stream .bs-sf .items-line__title{font-size:1.5em;font-weight:700;color:' + SCR + '}',
            // остатки вида ядра в «Стриме» (review-2.4.20, F4): карточки ядра, «Ещё», серии на карточке — светлая рамка с тёмным ободком, как у своих
            'body.bs-stream .card.focus .card__view:after,body.bs-stream .full-episode.focus:after,body.bs-stream .card-episode.focus .full-episode:after{border-color:' + SCR + ';box-shadow:' + HALO + '}',
            'body.bs-stream .card-more__box{background:' + BTN + ';color:' + BTX + ';border-radius:' + CARD_R + '}',
            'body.bs-stream .card-more.focus .card-more__box{background:' + SCR + ';color:' + NIGHT + '}',
            'body.bs-stream .card-more.focus .card-more__box:after{display:none}',
            'body.bs-stream .bs-sf .card .card__view{border-radius:' + CARD_R + '}',

            /* ⓘ «Подробнее»: чужие ряды плагинов на карточке спрятаны; окно — тёмное, крупный текст, фокус — белая рамка */
            'body.bs-stream .bs-sf .bs-sf-x{display:none!important}',
            'body.bs-stream .modal.bs-sfm .modal__content{background:' + DUSK + ';color:' + SCR + ';border-radius:.9em;box-shadow:0 1em 3em rgba(0,0,0,.6)}',
            'body.bs-stream .modal.bs-sfm .modal__title{font-size:2.2em;font-weight:800;color:' + SCR + '}',
            '.bs-sfm__body{padding:0 .6em 2em;font-size:1.35em;line-height:1.5}',
            '.bs-sfm__tag{color:' + FOG + ';font-style:italic;margin-bottom:.4em}',
            '.bs-sfm__h{font-size:1.15em;font-weight:800;color:' + SCR + ';margin:1em 0 .4em}',
            '.bs-sfm__blk>.bs-sfm__h{margin-top:0}',
            '.bs-sfm__blk{padding:.45em .7em;margin-left:-.7em;border-radius:' + CARD_R + '}',
            '.bs-sfm__blk.focus,.bs-sfm__blk.hover{background:' + EVE + '}',
            // сведения: промежуток между полями заметно больше межстрочного (аудит дизайна 19: было .08em — шли сплошным списком)
            '.bs-sfm__f{' + flex + ';padding:.35em 0}',
            '.bs-sfm__k{width:12em;padding-right:.6em;box-sizing:border-box;-webkit-flex-shrink:0;flex-shrink:0;color:' + FOG + '}',
            '.bs-sfm__v{min-width:0;-webkit-box-flex:1;-webkit-flex:1;flex:1;color:' + SCR + '}',
            '.bs-sfm__rev{margin-bottom:.4em;white-space:pre-line}',
            '.bs-sfm__like{display:block;margin-top:.3em;color:' + FOG + ';font-size:.85em}',
            '.bs-sfm__grid{' + flex + ';-webkit-flex-wrap:wrap;flex-wrap:wrap}',
            '.bs-sfm__t{width:8.2em;margin:0 .9em 1em 0;text-align:center;border-radius:.4em;padding:.3em 0}',
            '.bs-sfm__ph{width:6em;height:6em;margin:0 auto .4em;border-radius:50%;background:' + EVE + ' center/cover no-repeat;' + trans(MOVE) + '}',
            'body.bs-stream-lite .bs-sfm__ph{' + tr('transition', 'none') + '}',
            '.bs-sfm__c .bs-sfm__ph{width:6.6em;height:9.9em;border-radius:' + CARD_R + '}',
            '.bs-sfm__t.focus .bs-sfm__ph,.bs-sfm__t.hover .bs-sfm__ph{box-shadow:0 0 0 .22em ' + SCR + ';' + tr('transform', 'scale(1.1)') + '}',
            '.bs-sfm__n{font-size:.92em;font-weight:700;color:' + SCR + ';line-height:1.25;' + clamp(2) + '}',
            '.bs-sfm__s{font-size:.8em;color:' + FOG + ';line-height:1.25;' + clamp(2) + '}',

            /* «Фильмы», «Сериалы» с полосы (экран Lampa 'category'): без шапки, свой заголовок, тёмный фон, кадры 16:9 */
            'body.bs-stream-cat .background{opacity:0}',
            // экраны со своим заголовком (сетка «Все» / «Ещё», «Мой список», «Продолжить», источники и страницы): непрозрачная тень
            // меню (BUG-036, высотой 9em) закрывала заголовок под меню — сверху пустая полоса ~90 px (визуальный проход 2026-12-18).
            // Тень — только за строкой меню, как у bs-tn-short; у разделов из меню (bs-tn-sec) и со строкой вкладок (bs-sec-on) — как было
            'html body.bs-stream-top.bs-tn-on.bs-stream-cat:not(.bs-tn-sec):not(.bs-sec-on) .bs-tn,html body.bs-stream-top.bs-tn-on.bs-stream-list:not(.bs-sec-on) .bs-tn,' +
                'html body.bs-stream-top.bs-tn-on.bs-stream-src:not(.bs-sec-on) .bs-tn,html body.bs-stream-top.bs-tn-on.bs-stream-page:not(.bs-sec-on) .bs-tn{height:4.9em}',
            'body.bs-stream-cat .activity--active .activity__body{background:' + NIGHT + '}',
            // под заголовком — отступ и короткое затухание: название ряда, уехавшего вверх, не липнет к заголовку (тестер 2.4.22)
            'body.bs-stream-rail.bs-stream-cat .activity--active .activity__body:before{content:attr(data-bs-title);display:block;padding:1.1em 0 .4em 1.25em;font-size:2em;line-height:1;font-weight:800;color:' + SCR + '}',
            'body.bs-stream-rail.bs-stream-cat .activity--active .activity__body:after{content:"";position:absolute;left:0;right:0;top:5em;height:1.3em;z-index:2;pointer-events:none;' + grad('180deg', 'top', NIGHT + ' 0%,' + NA(0) + ' 100%') + '}',
            // «Еще» ряда — не мельче 28 px и не ближе 5% к правому краю (был 23 px у x = 1886 из 1920)
            'body.bs-stream-cat .activity--active .items-line__more{font-size:1.25em}',
            'body.bs-stream-cat .activity--active .items-line__head{padding-right:4.3em}',
            '.bs-sh--cat>.scroll>.scroll__content>.scroll__body{padding-bottom:4em}',
            'body.bs-stream-cat .activity--active .items-line__more{background:' + BTN + ';color:' + BTX + ';border-radius:' + PILL + '}',
            'body.bs-stream-cat .activity--active .items-line__more.focus{background:' + SCR + ';color:' + NIGHT + '}',
            'body.bs-stream-cat .activity--active .card__img-broken{display:none}',
            // сетка («Все» ряда «Топ 10», «Ещё»): её прокрутка у ядра высотой во всё окно, а начинается под меню и заголовком
            // (~8em) — последний ряд не доезжал: подпись карточки в фокусе резал нижний край (тестер 2.4.68). Запас внизу сетки
            'body.bs-stream-rail.bs-stream-cat .activity--active .scroll__body>.mapping--grid,body.bs-stream-rail.bs-stream-cat .activity--active .scroll__body>.category-full{padding-bottom:9em}',
            // «Еще» (category_full): карточка в фокусе (её «4K» слева) не обрезается краем экрана
            'body.bs-stream-cat .activity--active .category-full,body.bs-stream-cat .activity--active .mapping--grid{padding-left:2.6em;padding-right:4.3em;box-sizing:border-box}',
            // тестер 2.4.22: тема ×1.2 (ТВ владельца) растила карточку на соседние постеры и подписи, сетка шла до 1885 из 1920.
            // Как в «Моём списке»: рост темы здесь не нужен — свой ×1.05 у постера (вниз от верхнего края, название ниже на место
            // роста); между постерами 2em — рост и рамка ядра (.5em) не касаются соседа; справа сетка кончается у безопасной зоны
            'body.bs-stream-cat .activity--active .mapping--grid>.card,body.bs-stream-cat .activity--active .category-full>.card{padding-left:1em;padding-right:1em;box-sizing:border-box}',
            'body.bs-stream-cat .activity--active .mapping--grid .card.focus,body.bs-stream-cat .activity--active .mapping--grid .card.hover,' +
                'body.bs-stream-cat .activity--active .category-full .card.focus,body.bs-stream-cat .activity--active .category-full .card.hover{' + tr('transform', 'none') + '!important}',
            'body.bs-stream-cat .activity--active .mapping--grid .card .card__view,body.bs-stream-cat .activity--active .category-full .card .card__view{' + trans(MOVE) + ';' + tr('transform-origin', '50% 0') + '}',
            'body.bs-stream-lite.bs-stream-cat .activity--active .mapping--grid .card .card__view,body.bs-stream-lite.bs-stream-cat .activity--active .category-full .card .card__view{' + tr('transition', 'none') + '}',
            'body.bs-stream-cat .activity--active .mapping--grid .card.focus .card__view,body.bs-stream-cat .activity--active .category-full .card.focus .card__view{' + tr('transform', 'scale(1.05)') + '}',
            'body.bs-stream-cat .activity--active .mapping--grid .card__title,body.bs-stream-cat .activity--active .category-full .card__title{margin-top:1.1em}',
            // сетка («Все» топа, «Ещё»; визуальный проход 2026-12-18): «TV» и «4K» — внутри постера, как на главной (у ядра —
            // левее края, у карточки в фокусе торчали из рамки); «Сегодня» / «Через N дн.» — над рейтингом, а не на нём (телефон);
            // длинное слово в названии («Сверхъестественное») — переносом, а не обрезкой по краю
            'body.bs-stream-cat .activity--active .card__type{left:.4em;top:.45em}',
            'body.bs-stream-cat .activity--active .card__type,body.bs-stream-cat .activity--active .card .card__quality{font-size:1.25em;line-height:1.15;padding:.12em .35em}',
            'body.bs-stream-cat .activity--active .card .card__quality{left:.4em;top:.45em;bottom:auto}',
            'body.bs-stream-cat .activity--active .card .card__type~.card__quality,body.bs-stream-cat .activity--active .card .card__quality~.card__type{left:.4em;top:2.05em;bottom:auto}',
            'body.bs-stream-cat .activity--active .card__badge--next-episode{font-size:1.39em;bottom:1.76em;left:.21em;right:auto;top:auto;-webkit-transform:none;transform:none;max-width:-webkit-calc(100% - .42em);max-width:calc(100% - .42em);box-sizing:border-box;white-space:normal;line-height:1.1}',
            // весь «Топ 10»: внизу слева — номер, «Через N дн.» — вверх справа (слева «TV»)
            'body.bs-stream-cat .activity--active .bs-ta-card .card__badge--next-episode{top:.3em;right:.3em;left:auto;bottom:auto;max-width:-webkit-calc(100% - 3.4em);max-width:calc(100% - 3.4em)}',
            'body.bs-stream-cat .activity--active .mapping--grid .card__title,body.bs-stream-cat .activity--active .category-full .card__title{overflow-wrap:break-word;word-wrap:break-word;' + clamp(3) + '}',

            /* эпизоды */
            '.bs-se{' + flex + ';height:100%;color:' + SCR + ';background:' + NIGHT + '}',
            // фон панели — и в поле невидимого меню Lampa слева (~40 px): тень того же цвета влево, без блюра; размеров не меняет
            // (тестер 2.4.22 №18: полоса другого фона у левого края «Все серии» и «Источника»)
            '.bs-se__left{width:19em;-webkit-flex-shrink:0;flex-shrink:0;padding:3em 1.4em 0 2.4em;background:' + DUSK + ';box-sizing:border-box}',
            // панель до края экрана — только с меню сверху; с полосой слева (bs_stream_topnav=false) тень закрашивала её фон (тестер 2.4.23 J)
            'body.bs-stream-top .bs-se__left{box-shadow:-6em 0 0 ' + DUSK + '}',
            '.bs-se__title{font-size:1.9em;font-weight:800;line-height:1.1}',
            '.bs-se__sub{color:' + FOG + ';margin:.4em 0 1.4em;font-size:1.39em}',
            '.bs-se__season{' + tr('transform-origin', '0 50%') + ';padding:.7em 1.1em;border-radius:' + PILL + ';color:' + FOG + ';font-size:1.39em;font-weight:600;margin-bottom:.6em}',
            '.bs-se__season--on{color:' + SCR + ';font-weight:800;background:' + BTN + '}',
            '.bs-se__src{margin-top:1em;background:' + BTN + ';color:' + BTX + '}',
            // «Источник» (задача 12): строки источников — как сезоны «Все серии»; недоступные тусклые, причина справа
            // справа — место для роста строки в фокусе (1.05 от левого края): раньше она вылезала за край панели (тестер 2.4.22)
            '.bs-sx .bs-sx__left{width:46%;max-width:none;padding-right:4.2em}',
            '.bs-sx__src{' + flex + ';-webkit-box-pack:justify;-webkit-justify-content:space-between;justify-content:space-between;color:' + SCR + '}',
            // недоступный источник (Skaz без входа): тусклее обычных строк, но текст читается — FOG на NIGHT ≈ 9:1 (было opacity .5 ≈ 3:1)
            '.bs-sx__src--off{color:' + FOG + ';font-weight:400}',
            '.bs-sx__src--cur{box-shadow:inset 0 0 0 .1em ' + FOG + '}',
            '.bs-sx__state{margin-left:1em;font-weight:400;color:' + FOG + '}',
            '.bs-sx__state--ok{color:' + SCR + '}',
            '.bs-sx__src.focus .bs-sx__state{color:' + INK + '}',
            '.bs-sx__src.focus .bs-sx__state--ok{color:' + NIGHT + '}',
            '.bs-sx__vh{font-size:1.6em}',
            '.bs-sx__back{display:none}',
            '.bs-sx__pad{display:none;-webkit-flex-shrink:0;flex-shrink:0;width:100%}',
            '.bs-sx__note{margin-top:1em;color:' + FOG + ';line-height:1.5}',
            '.bs-se__hint{margin-top:1.6em;color:' + FOG + ';font-size:1.39em;line-height:1.4}',
            // «Все серии»: колонка слева — столбец по высоте экрана с полем снизу 5% (безопасная зона ТВ); сезоны сжимаются и
            // прокручиваются (seasonShow), «Источник ▾» и подсказка всегда видны (аудит дизайна №18: подсказка уходила под край
            // при 8+ сезонах). Поле справа и сверху у сезонов — под рост 1.05 строки в фокусе (overflow её иначе обрезал бы)
            '.bs-se--eps .bs-se__left{' + flex + ';-webkit-box-orient:vertical;-webkit-flex-direction:column;flex-direction:column;padding-bottom:5vh}',
            '.bs-se--eps .bs-se__left>*{-webkit-flex-shrink:0;flex-shrink:0}',
            '.bs-se--eps .bs-se__left>.bs-se__seasons{position:relative;-webkit-flex:0 1 auto;flex:0 1 auto;min-height:0;overflow:hidden;margin:-.4em -1.4em -.4em 0;padding:.4em 1.4em .4em 0}',
            '.bs-se__right{-webkit-box-flex:1;-webkit-flex-grow:1;flex-grow:1;overflow:hidden;padding:3em 5.4em 0 1.6em;position:relative}',   // справа — безопасная зона: строка в фокусе (рост 1.03 и рамка) не ближе 5% к краю
            '.bs-se__list{' + tr('transition', 'transform .25s') + '}',
            '.bs-se__ep{' + flex + ';padding:.8em;border-radius:' + CARD_R + ';margin-bottom:.4em;background:transparent}',
            '.bs-se__ep{margin-bottom:.7em}',
            '.bs-se__ep.focus{background:' + EVE + '}',
            // (серия в фокусе — карточка-строка: вечерний фон, светлая рамка и рост 1.03 — focusCard ниже; строка во всю ширину, рост 1.1 не поместился бы)
            '.bs-se__ep--soon{opacity:.6}',
            '.bs-se__num{width:2em;font-size:1.6em;font-weight:800;color:' + FOG + ';text-align:center;-webkit-flex-shrink:0;flex-shrink:0;-webkit-align-self:center;align-self:center}',
            '.bs-se__thumb{position:relative;width:12em;height:6.75em;-webkit-flex-shrink:0;flex-shrink:0;border-radius:.3em;background:' + DUSK + ' center/cover no-repeat;margin:0 1.2em 0 .6em;overflow:hidden}',
            '.bs-se__thumb--none{' + grad('135deg', '315deg', EVE + ' 0%,' + DUSK + ' 100%') + '}',
            '.bs-se__thumb svg{position:absolute;left:50%;top:50%;width:2.2em;height:2.2em;margin:-1.1em 0 0 -1.1em;color:#5A6A96}',
            '.bs-se__body{-webkit-box-flex:1;-webkit-flex-grow:1;flex-grow:1;min-width:0}',
            '.bs-se__top{' + flex + ';-webkit-box-pack:justify;-webkit-justify-content:space-between;justify-content:space-between}',
            // название серии — крупнее описания под ним (1.45 против 1.25 em: 33 и 28 px на 1920; было 26 px — мельче описания, тестер 2.4.22)
            '.bs-se__name{font-size:1.6em;font-weight:800;line-height:1.2;' + clamp(1) + '}',
            '.bs-se__dur{color:' + FOG + ';margin-left:1em;-webkit-flex-shrink:0;flex-shrink:0;font-size:1.39em}',
            '.bs-se__text{color:' + FOG + ';line-height:1.4;margin-top:.35em;font-size:1.39em;' + clamp(2) + '}',
            '.bs-se__note{margin-top:.35em;color:' + SCR + ';font-weight:700;font-size:1.39em}',
            '.bs-se__empty{color:' + FOG + ';padding:1em;font-size:1.39em}',

            /* поиск */
            '.bs-ss{' + flex + ';height:100%;color:' + SCR + ';background:' + NIGHT + ';padding:2.6em 0 0 2.4em;box-sizing:border-box}',
            '.bs-ss__kb{position:relative;width:31em;-webkit-flex-shrink:0;flex-shrink:0;margin-right:2em}',
            '.bs-ss__label{color:' + FOG + ';font-size:1.39em;margin-bottom:.45em}',
            '.bs-ss__q{height:2.4em;line-height:2.4em;padding:0 .8em;background:' + DUSK + ';border-bottom:.18em solid ' + SCR + ';font-size:1.39em;font-weight:600;margin-bottom:.8em}',
            '.bs-ss__qt{height:100%;overflow:hidden;white-space:nowrap}',
            '.bs-ss__q--empty .bs-ss__qt:before{content:"Начните вводить";color:#7D88A6;font-weight:400}',
            // ряды как на клавиатуре: клавиши одной ширины, 2-й и 3-й ряд сдвинуты; крупные буквы — читаются с 3 м;
            // фокус — белая клавиша, чуть крупнее (только transform)
            '.bs-ss__krow{white-space:nowrap;margin-bottom:.45em}',
            '.bs-ss__krow:nth-child(2){padding-left:4.1%}',
            '.bs-ss__krow:nth-child(3){padding-left:8.2%}',
            '.bs-ss__key{display:inline-block;vertical-align:top;width:7.2%;margin-right:1.1%;height:2.2em;line-height:2.2em;text-align:center;border-radius:1.1em;background:' + BTN + ';color:' + BTX + ';font-size:1.39em;font-weight:700;box-sizing:border-box}',
            // нижний ряд: слова 28 px (были 22 — тестер 2.4.22), ширина клавиши — по слову (flex): «Очистить» в пятую часть ряда не входит
            '.bs-ss__row{' + flex + ';white-space:nowrap;margin-top:.5em}',
            '.bs-ss__key--wide{display:block;width:auto;-webkit-box-flex:1;-webkit-flex:1 1 auto;flex:1 1 auto;margin-right:1%;padding:0 .35em;font-size:1.39em;font-weight:600;white-space:nowrap}',
            '.bs-ss__row .bs-ss__key--wide:last-child{margin-right:0}',
            '.bs-ss__voice{float:none;width:auto;' + row + ';-webkit-box-pack:center;-webkit-justify-content:center;justify-content:center;margin-top:.8em;height:2.6em}',
            '.bs-ss__voice svg{width:1.2em;height:1.2em;margin-right:.6em}',
            // результаты: вкладки сверху, под ними область с прокруткой сдвигом (.bs-ss__body); у области поля — рамка фокуса и
            // увеличение плитки у её края не обрезаются
            // справа — безопасная зона ТВ: не ближе 5% ширины к краю (с рамкой и увеличением плитки в фокусе)
            '.bs-ss__res{-webkit-box-flex:1;-webkit-flex-grow:1;flex-grow:1;min-width:0;padding-right:5.2em;' + flex + ';-webkit-box-orient:vertical;-webkit-flex-direction:column;flex-direction:column}',
            '.bs-ss__tabs{white-space:nowrap;-webkit-flex-shrink:0;flex-shrink:0;padding:.3em 0 .5em}',
            '.bs-ss__tab{display:inline-block;vertical-align:top;margin-right:1.2em;padding:.4em 1em;border-radius:' + PILL + ';font-size:1.3em;font-weight:700;color:' + FOG + ';background:transparent}',
            '.bs-ss__tab:first-child{' + tr('transform-origin', '0 50%') + '}',
            // выбранная вкладка — плашка «вечер» и белый текст, прочие — без плашки (как .bs-tab главной): раньше плашка была
            // у всех, и выбранную было не отличить (ревью 2.4.22)
            '.bs-ss__tab--on{color:' + SCR + ';background:' + EVE + '}',
            '.bs-ss__n{margin-left:.45em;font-weight:600;opacity:.75}',
            '.bs-ss__n:empty{display:none}',
            '.bs-ss__arr{margin-left:.5em;font-size:1em}',
            '.bs-ss__view{position:relative;-webkit-box-flex:1;-webkit-flex:1 1 0;flex:1 1 0;min-height:0;overflow:hidden;margin:0 -1.4em;padding:.9em 1.4em 0}',
            '.bs-ss__body{position:relative;' + tr('transition', 'transform .25s') + '}',
            '.bs-ss__title{font-size:1.3em;font-weight:800;margin-bottom:.3em}',
            '.bs-ss__src{line-height:1.4em;color:' + FOG + ';font-size:1.3em;margin-bottom:.5em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
            '.bs-ss__src:empty{display:none}',
            // без overflow:hidden: рамка фокуса плитки (scale 1.05 и тень) у края сетки не обрезается
            '.bs-ss__grid:after{content:"";display:block;clear:both}',
            // без overflow:hidden: кольцо фокуса — слой ::before снаружи (focusRing ниже); затемнение — по скруглению
            '.bs-ss__tile{float:left;position:relative;width:30.6%;margin:0 4.1% 3.4% 0;padding-bottom:17.2%;border-radius:' + CARD_R + ';background:' + DUSK + ' center/cover no-repeat}',
            '.bs-ss__grid>:nth-child(3n){margin-right:0}',
            // подпись на плитке — на плотном затемнении (контраст ≥ 4.5:1 и на светлом кадре: review-2.4.20, 5-frames-colour)
            '.bs-ss__tile:after{content:"";position:absolute;left:0;right:0;bottom:0;height:80%;border-radius:0 0 ' + CARD_R + ' ' + CARD_R + ';' + grad('0deg', 'bottom', NA('.95') + ' 0%,' + NA('.85') + ' 45%,' + NA(0) + ' 100%') + '}',
            // длинное слово переносится, а не режется сбоку; не влезло в две строки — многоточие (тестер 2.4.23 D)
            '.bs-ss__name{position:absolute;left:.45em;right:.45em;bottom:.35em;z-index:1;font-weight:800;font-size:1.3em;line-height:1.15;word-wrap:break-word;' + clamp(2) + '}',
            // год после названия: четыре «Дюны» в результатах без года не различить (тестер 2.4.22)
            '.bs-ss__yr{white-space:nowrap;font-weight:600;color:' + FOG + '}',
            // (рост и рамка плитки в фокусе — focusCard ниже)
            '.bs-ss__ai{float:left;position:relative;width:30.6%;margin:0 4.1% 3.4% 0;padding-bottom:17.2%;border-radius:' + CARD_R + ';background:' + EVE + ';box-sizing:border-box}',
            '.bs-ss__ai span{position:absolute;left:.5em;right:.5em;top:50%;' + tr('transform', 'translateY(-50%)') + ';text-align:center;font-weight:800;font-size:1.3em;line-height:1.15}',
            // набран новый запрос, ответа ещё нет — прежние плитки тусклые (и не нажимаются)
            '.bs-ss--stale .bs-ss__grid{opacity:.4}',
            '.bs-ss__recent .bs-ss__title{margin-bottom:.5em}',
            '.bs-ss__rqs{margin-bottom:1.2em}',
            '.bs-ss__rq{display:inline-block;vertical-align:top;margin:0 1em .7em 0;padding:.4em .9em;border-radius:' + PILL + ';background:' + BTN + ';color:' + BTX + ';font-size:1.25em;font-weight:600;white-space:nowrap;max-width:14em;overflow:hidden;text-overflow:ellipsis}',
            '.bs-ss__rq svg{width:1em;height:1em;vertical-align:-.12em;margin-right:.45em;color:' + FOG + '}',
            '.bs-ss__rq--clear{background:' + NA('.35') + ';color:' + FOG + '}',

            /* «Мой список»: без шапки Lampa, свой заголовок; тема не увеличивает карточку на соседнюю */
            'body.bs-stream-list .activity--active .activity__body:before{content:"' + T.list + '";display:block;padding:1.3em 0 .2em 1.25em;font-size:2em;font-weight:800;color:' + SCR + '}',
            'body.bs-stream-list.bs-stream-cont .activity--active .activity__body:before{content:"' + T.cont + '"}',
            // постер не загрузился — заглушка (название и так под карточкой); под карточкой место для рамки фокуса (тема — 1,2)
            'body.bs-stream-list .card__img-broken{display:none}',
            'body.bs-stream-list .bs-ph__t{display:none}',
            'body.bs-stream-list .activity--active .card__title{margin-top:1.1em}',
            // сетка — от линии заголовка (рамка первой карточки была у самой полосы, x = 130) и до безопасной зоны справа;
            // между карточками — место для роста и рамки той, что в фокусе (касались); подпись под названием — не мельче 28 px
            'body.bs-stream-list .activity--active .mapping--grid{padding-left:1.75em;padding-right:3.5em}',
            'body.bs-stream-list .activity--active .mapping--grid>.card{padding-left:.75em;padding-right:.75em}',
            'body.bs-stream-list .activity--active .card__age{font-size:1.25em;line-height:1.2;color:' + FOG + ';' + clamp(2) + '}',
            'body.bs-stream-list .activity--active .card.focus,body.bs-stream-list .activity--active .card.hover{' + tr('transform', 'none') + '!important}',
            'body.bs-stream-list .activity--active .card .card__view{border-radius:' + CARD_R + ';' + trans(MOVE) + ';' + tr('transform-origin', '50% 0') + '}',
            'body.bs-stream-lite.bs-stream-list .activity--active .card .card__view{' + tr('transition', 'none') + '}',
            'body.bs-stream-list .activity--active .card.focus .card__view{' + tr('transform', 'scale(1.05)') + '}',
            'body.bs-stream-list .activity--active .card.focus .card__view:after{border-color:' + SCR + '}'
        ]);
        // вид D: один фокус везде. Кнопки, вкладки, клавиши, строки меню — белая заливка слоем и рост (focusFill);
        // карточки и плитки — светлая рамка слоем и рост (focusCard). Строки списков (сезоны, источники, меню выбора Lampa) растут
        // на 1.04–1.05 (ListItem в tv.material3 — 1.05), серия (строка во всю ширину) — на 1.03
        out.push('body.bs-stream .bs-sf .full-start__button,body.bs-stream .menu .menu__item,.bs-sh .card .card__view,body.bs-stream .bs-sf .card .card__view{-webkit-animation:none!important;animation:none!important}');
        out = out.concat(
            focusFill('body.bs-stream .menu .menu__item:not(.traverse)', 0),
            focusFill('body.bs-stream .bs-sf .full-start__button,.bs-sf-btn,.bs-sf__chip'),
            focusFill('.bs-sf-home'),                           // «Главная» наверху карточки — как кнопки
            // Keep the button's hit rectangle fixed; animate only its paint layer.
            focusFill('.bs-sh__btn', 0),
            focusFill('.bs-tab'),
            focusCard('.bs-svp__t', 0.58, 1.08),                // «Мои сервисы»: рамка .38em — не тоньше 4 px и при 1280 (6 px при 1920), рост 1.08
            focusCard('.bs-sf__tile', 1, 1.1),
            focusFill('.bs-se__season', 1.05),
            focusCard('.bs-se__ep', 1, 1.03),
            focusFill('.bs-ss__key'),
            focusFill('.bs-ss__tab'),
            focusCard('.bs-ss__tile', 1, 1.1),
            focusCard('.bs-ss__ai', 1, 1.1),
            focusFill('.bs-ss__rq'),
            ['.bs-ss__rq.focus svg{color:' + NIGHT + '}'],
            focusFill(SB + '.selectbox-item', 1.04));
        // При 720p штатные .22em дают 3px. Внешняя кромка совпадает с краем слоя и после округления.
        out.push('@media(max-width:1600px){' + rowRing + ',' +
            '.bs-sf__tile:before,.bs-se__ep:before,.bs-ss__tile:before,.bs-ss__ai:before{left:-4px;top:-4px;right:-4px;bottom:-4px;border-width:4px}}');
        out.push(
            'body.bs-stream .selector:focus{outline:4px solid ' + SCR + ';outline-offset:3px}',
            '.bs-ss.bs-ss--native{-webkit-flex-direction:column;flex-direction:column}',
            '.bs-ss.bs-ss--native .bs-ss__kb{width:100%;margin-right:0;padding-right:5.2em;box-sizing:border-box}',
            '.bs-ss--native .bs-ss__q{min-height:48px;box-sizing:border-box}',
            '.bs-ss--native input.bs-ss__qt{display:block;width:100%;min-width:0;border:0;padding:0;background:transparent;color:inherit;font:inherit;box-sizing:border-box}',
            '.bs-ss--native input.bs-ss__qt:focus{outline:4px solid ' + SCR + ';outline-offset:4px}',
            '.bs-ss--native .bs-ss__keys,.bs-ss--native .bs-ss__row,.bs-ss--native .bs-ss__voice{display:none}',
            '@media screen and (max-width:900px){' +
                '.bs-ss{display:-webkit-flex;display:flex;-webkit-flex-direction:column;flex-direction:column;padding:16px;min-height:0;font-size:16px}' +
                '.bs-ss .bs-ss__kb,.bs-ss.bs-ss--native .bs-ss__kb{width:100%;margin:0 0 12px;padding-right:0;box-sizing:border-box}' +
                '.bs-ss__res{width:100%;padding:0;min-height:0;-webkit-flex:1 1 auto;flex:1 1 auto}' +
                '.bs-ss__tabs{overflow-x:auto;padding:6px 4px 12px}' +
                '.bs-ss__tab{min-height:44px;padding:12px;font-size:16px;box-sizing:border-box;margin-right:8px}' +
                '.bs-ss__tile,.bs-ss__ai{width:48%;padding-bottom:27%;margin-right:4%;min-height:100px;box-sizing:border-box}' +
                '.bs-ss__grid>:nth-child(3n){margin-right:4%}' +
                '.bs-ss__grid>:nth-child(2n){margin-right:0}' +
                '.bs-ss__name{font-size:18px}' +
                'body.bs-stream-top.bs-tn-on .bs-tn--touch .bs-tn__row{font-size:16px;padding-top:calc(5vh + 3px);overflow-x:auto;overflow-y:hidden;-webkit-overflow-scrolling:touch}' +
                // строка шире экрана — правый край гаснет: видно, что её можно листать (обрезанные «Сериалы» — повторный проход 2026-12-18)
                'body.bs-stream-top.bs-tn-on .bs-tn--touch .bs-tn__row{-webkit-mask-image:linear-gradient(90deg,#fff 0,#fff 84%,transparent 100%);mask-image:linear-gradient(90deg,#fff 0,#fff 84%,transparent 100%)}' +
                'body.bs-stream-top.bs-tn-on .bs-tn--touch .bs-tn__row>*{-webkit-flex-shrink:0;flex-shrink:0}' +
                'body.bs-stream-top .bs-tn--touch .bs-tn__i{min-width:44px;min-height:48px;box-sizing:border-box;display:-webkit-flex;display:flex;-webkit-align-items:center;align-items:center;-webkit-justify-content:center;justify-content:center}' +
                // порядок пунктов — как на ТВ и ПК: S, поиск, «Для вас»… («Моё» первым стояло левее логотипа — визуальная проверка 2026-12-18)
                // строка меню: сверху 5vh + 3px, пункт 48px, снизу 8px (правила выше) — вкладки сервисов ниже неё (были на 11px под ней,
                // «Всё» на 90–134 при низе меню 101), афиша — под вкладками (вкладка 44px + поля строки ~5px + зазор)
                'body.bs-stream-top.bs-tn-on .bs-sh.bs-sh--touch .bs-tabs{top:calc(5vh + 3px + 48px + 8px + 6px)}' +
                // Fallback until homeViewport measures the navigation; inline padding takes precedence.
                'body.bs-stream-top.bs-tn-on .bs-sh.bs-sh--touch>.bs-sh__panel{padding-top:calc(5vh + 3px + 48px + 8px + 6px + 49px + 10px)}' +
                // место под строкой меню (её низ — 5vh + 3px + 48px + 8px, фон сплошной) + 8px воздуха: заголовок экрана («Топ 10 фильмов
                // сегодня» на «Все») и первый ряд раздела («Сейчас смотрят») не уходят под строку (были на 55–76 px и 97 px при её низе 101)
                'html body.bs-stream-top.bs-tn-on.bs-tn-web .activity--active .activity__body:before{padding-top:calc(5vh + 3px + 48px + 8px + 8px)}' +
                'html body.bs-stream-top.bs-tn-on.bs-tn-web.bs-tn-sec .activity--active .activity__body:before{height:calc(5vh + 3px + 48px + 8px + 8px)}' +
                'body.bs-stream .bs-tabs__vp{overflow-x:auto}' +
                'body.bs-stream .bs-tab{min-height:44px;box-sizing:border-box}' +
            '}',
            '@media screen and (max-width:1279px){' +
                // между плитками по горизонтали — 8 px (стояли вплотную, 0 px: проверка 2026-12-19, BUG-028); при 320 px — всё ещё 2 в ряд
                '@supports(display:grid){.bs-ss__grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));grid-column-gap:8px;column-gap:8px}.bs-ss__grid:after{display:none}.bs-ss__grid>.bs-ss__tile,.bs-ss__grid>.bs-ss__ai{float:none;width:100%;min-width:140px;margin:0 0 16px!important;padding-bottom:56.25%;box-sizing:border-box}}' +
            '}',
            '@media screen and (max-width:360px){body.bs-stream .bs-sf .bs-sf-play__s{display:none}body.bs-stream .bs-sf .bs-sf-play__t{flex-shrink:0}}',
            '@media screen and (max-width:600px){' +
                '.bs-sx{flex-direction:column;height:100%;overflow-y:auto;font-size:16px;padding-top:12vh;box-sizing:border-box}' +
                '.bs-sx .bs-sx__back{display:block;min-height:44px;padding:12px;box-sizing:border-box;margin:8px 0}' +
                '.bs-sx .bs-sx__left,.bs-sx .bs-sx__right{width:100%;max-width:100%;padding:16px;box-sizing:border-box;flex-shrink:0}' +
                '.bs-sx .bs-sx__left{border-radius:18px 18px 0 0}' +
                '.bs-sx .bs-sx__src{min-height:44px;box-sizing:border-box;flex-wrap:wrap;padding:12px;max-width:100%}' +
                '.bs-sx__name,.bs-sx__state{min-width:0;max-width:100%;white-space:normal;overflow-wrap:break-word;word-wrap:break-word}' +
                '.bs-sx .bs-sx__state{margin-left:0;flex-basis:100%;margin-top:4px}' +
                '.bs-sx .bs-sx__pad{display:block}' +
                '.bs-ss__tile,.bs-ss__ai{width:100%;padding-bottom:56.25%;margin-right:0!important;min-height:150px}' +
                'body.bs-stream .bs-sf .full-start__buttons,body.bs-stream .bs-sf .full-start-new__buttons{max-width:100%;-webkit-flex-wrap:wrap;flex-wrap:wrap}' +
                'body.bs-stream .bs-sf .full-start__button{max-width:100%;margin-right:8px;padding-left:12px;padding-right:12px;min-height:48px}' +
                'body.bs-stream .bs-sf .full-start-new__buttons>.bs-sf-play,body.bs-stream .bs-sf .full-start-new__buttons>.bs-watch,body.bs-stream .bs-sf .full-start-new__buttons>.button--priority{margin-right:8px}' +
                'body.bs-stream .bs-sf .bs-sf-play{-webkit-flex-wrap:wrap;flex-wrap:wrap;height:auto;padding-top:10px;padding-bottom:10px}' +
                // «Смотреть» — своей строкой во всю ширину, «Хронология», «+», «Нравится», «⋯» — одной строкой под ней (было: «Нравится»
                // и «⋯» уезжали на вторую строку отдельно, визуальный проход 2026-12-18)
                // весь «Топ 10» на телефоне: постер ~90 px — «Через N дн.» строкой под «TV» во всю ширину (справа от «TV» ей места нет)
                'body.bs-stream-cat .activity--active .bs-ta-card .card__badge--next-episode{top:1.6em;left:.21em;right:auto;max-width:-webkit-calc(100% - .42em);max-width:calc(100% - .42em);white-space:normal}' +
                'body.bs-stream .bs-sf .full-start-new__buttons>.bs-sf-play{-webkit-box-flex:1;-webkit-flex:1 0 100%;flex:1 0 100%;margin-right:0;margin-bottom:10px;-webkit-box-pack:center;-webkit-justify-content:center;justify-content:center}' +
                'body.bs-stream .bs-sf .bs-sf-play__s{white-space:normal;min-width:0;overflow-wrap:break-word}' +
                SB + '.selectbox__content{width:100%;left:0;top:auto;bottom:0;max-height:90vh;height:auto!important;border-radius:18px 18px 0 0;padding-bottom:env(safe-area-inset-bottom,0px);-webkit-transform:translate3d(0,100%,0);transform:translate3d(0,100%,0)}' +
                'body.bs-stream.selectbox--open .selectbox__content{-webkit-transform:translate3d(0,0,0);transform:translate3d(0,0,0)}' +
                SB + '.selectbox__body{min-height:0;max-height:72vh;overflow-y:auto;height:auto!important}' +
                SB + '.selectbox-item{margin:4px 16px;min-height:48px;box-sizing:border-box}' +
                SB + '.selectbox-item__title,' + SB + '.selectbox-item__subtitle{white-space:normal;min-width:0;max-width:100%;overflow-wrap:break-word;word-wrap:break-word}' +
            '}'
        );
        out.push(
            // Categories have their own bounded scrollport. Padding a full-height
            // scroller only moved its origin; cards could still pass under the nav.
            'html body.bs-stream-top.bs-tn-on.bs-tn-sec .activity--active .activity__body{height:100%;display:-webkit-flex;display:flex;-webkit-flex-direction:column;flex-direction:column}',
            'html body.bs-stream-top.bs-tn-on.bs-tn-sec .activity--active .bs-sh--cat{height:0;min-height:0;-webkit-flex:1 1 0;flex:1 1 0;overflow:hidden}',
            'html body.bs-stream-top.bs-tn-on.bs-tn-sec .activity--active .bs-sh--cat>.scroll{max-height:100%;box-sizing:border-box}',
            'body.bs-stream-top.bs-tn-on.bs-tn-sec .bs-tn{height:auto;padding-bottom:.75em;background:' + NIGHT + '}',
            // Compact details follow their content; absent/failed art never reserves a hero.
            'body.bs-stream .bs-sf .full-start-new{min-height:0;padding-top:5vh;-webkit-box-pack:start;-webkit-justify-content:flex-start;justify-content:flex-start}',
            'body.bs-stream .bs-sf.bs-sf--no-art .full-start-new{padding-top:0}',
            'body.bs-stream .bs-sf .full-start-new__right{margin:0;padding:0;overflow:visible}',
            // Арт афиши — на весь фон, как был (вписанный в колонку давал резкий нижний край — владелец не любит обрезки фона).
            'body.bs-stream .bs-sh.bs-sh--desktop .bs-sh__info{width:42%;max-width:42%}',
            'body.bs-stream .bs-sh.bs-sh--desktop .bs-sh__btns{' + flex + '}',
            'body.bs-stream .bs-sh.bs-sh--desktop .bs-sh__logo{right:auto!important;max-width:100%;width:auto}',
            'body.bs-stream .bs-sh--home:not(.bs-sh--touch):not(.bs-sh--desktop) .bs-sh--bill .bs-sh__info{top:calc(5vh + 7em);bottom:auto;width:42%;min-height:0;-webkit-transform:none!important;transform:none!important}',
            'body.bs-stream .bs-sh--home:not(.bs-sh--touch):not(.bs-sh--desktop) .bs-sh--bill .bs-sh__info .bs-sh__logo{position:relative;left:auto;right:auto;top:auto;margin-top:0;width:100%;height:3.5em!important;-webkit-justify-content:flex-start;justify-content:flex-start}',
            'body.bs-stream .bs-sh--home:not(.bs-sh--touch):not(.bs-sh--desktop) .bs-sh--bill .bs-sh__logo:before{display:none}',
            'body.bs-stream .bs-sh--home:not(.bs-sh--touch):not(.bs-sh--desktop) .bs-sh--bill .bs-sh__mname{display:none}',
            'body.bs-stream .bs-sh:not(.bs-sh--touch) .bs-sh__logoimg{max-width:100%}',
            '.bs-ss.bs-ss--tv{padding-left:5vw;padding-right:5vw}',
            '.bs-ss--tv .bs-ss__q{border:4px solid ' + SCR + ';box-sizing:border-box}',
            '@media (max-height:500px) and (orientation:landscape){' +
                'body.bs-stream .bs-sh.bs-sh--touch>.bs-sh__panel{min-height:0!important;padding-bottom:4px}' +
                'body.bs-stream .bs-sh.bs-sh--touch .bs-sh__descr,body.bs-stream .bs-sh.bs-sh--touch .bs-sh__badge{display:none}' +
                'body.bs-stream .bs-sh.bs-sh--touch .bs-sh__info{max-width:65%;display:-webkit-flex;display:flex;-webkit-flex-wrap:wrap;flex-wrap:wrap;-webkit-align-items:center;align-items:center}' +
                'body.bs-stream .bs-sh.bs-sh--touch .bs-sh__info .bs-sh__logo{height:8vh!important;min-height:24px;max-height:32px;width:45%!important;margin:0 5% 4px 0;-webkit-justify-content:flex-start;justify-content:flex-start}' +
                'body.bs-stream .bs-sh.bs-sh--touch .bs-sh__meta{width:50%;margin:0;overflow:hidden}' +
                'body.bs-stream .bs-sh.bs-sh--touch .bs-sh__name{font-size:20px}' +
                'body.bs-stream .bs-sh.bs-sh--touch .bs-sh__btns{margin-top:4px;width:100%}' +
                'body.bs-stream .bs-sh.bs-sh--touch .bs-sh__btn--ic{width:44px;min-width:44px}' +
                'body.bs-stream .bs-sh.bs-sh--touch .bs-st-card{width:18vh!important}' +
                'body.bs-stream .bs-sh.bs-sh--touch .bs-st-num{font-size:11vh!important;bottom:0}' +
                'body.bs-stream .bs-sh.bs-sh--touch .bs-sh__img{width:50%;height:100%;background-size:contain;background-position:right top}' +
            '}'
        );
        return out.concat(pagesCss(A, tr, trans(MOVE)), phoneCss()).join('\n');
    }

    /** ТЕЛЕФОН И ПЛАНШЕТ — размеры как у ядра Lampa (владелец 2026-12-24: «бери, исходя из кода лампы, и внедряй под наш
     *  интерфейс»; S25 Ultra: «Все» с высоту заголовка, сетка «Все» сдвинута влево, фон карточки обрезан панелью).
     *  «Стрим» задан в em под ТВ (крупнее для 3 м); ядро на телефоне берёт тот же em (body: innerWidth / 84.17, не меньше
     *  10.6 px) и свои множители — здесь множители ядра для тех же элементов, на тех же порогах ширины (src/css/app.css:
     *  991 / 767 / 580 / 480 / 400 px). Только окна до 991 px и только bs-tn-web (на ТВ этого класса нет, ширина ТВ — 1280/1920):
     *  вид ТВ не меняется. Последним в списке — поверх правил «Стрима» выше. */
    function phoneCss() {
        var W = 'html body.bs-stream.bs-tn-web ';
        return [
            '@media screen and (max-width:991px){' +
                // заголовок ряда — как .items-line__title ядра (font-size 1.6em); было 1.3em в разделах и calc(14px + .5vh) на главной
                W + '.items-line__head .items-line__title{font-size:1.6em}' +
                // «Все» / «Ещё» у названия ряда — как .items-line__more ядра: шрифт ряда (1em), padding .4em 1em, скругление 2em,
                // отступ от названия 2em (справа auto — у названия, как было в «Стриме»). Было 1.25em и min-height 44 px — пилюля в 3 раза выше строки названия.
                // Цель касания ≥ 44 px остаётся — прозрачной зоной :before вокруг (видимый размер — как у ядра)
                W + '.items-line__head .items-line__more{font-size:1em;padding:.4em 1em;border-radius:2em;min-height:0;min-width:0;margin:0 auto 0 2em;position:relative;line-height:1.2}' +
                W + '.items-line__head .items-line__more:before{content:"";display:block;position:absolute;left:-4px;right:-4px;top:-webkit-calc(50% - 22px);top:calc(50% - 22px);bottom:-webkit-calc(50% - 22px);bottom:calc(50% - 22px)}' +
                // сетка «Все» / «Ещё» и сетки закладок / истории — как .mapping--grid ядра: padding 0 1em, у карточки 0 .5em 1em
                // (число столбцов — классы ядра cols--6: 6 / 5 до 767 / 4 до 580 / 3 до 480). Было 2.6em слева и 4.3em справа
                // (безопасная зона ТВ) — на телефоне сетка уезжала влево, справа пусто, столбцы уже, названия в 3 строки
                W + '.activity--active .mapping--grid,' + W + '.activity--active .category-full{padding-left:1em;padding-right:1em}' +
                W + '.activity--active .mapping--grid>.card,' + W + '.activity--active .category-full>.card{padding:0 .5em 1em .5em}' +
                // заголовок экрана над сеткой — у края постеров (1em + .5em ядра; шрифт заголовка 2em → .75em)
                'html body.bs-stream-rail.bs-stream-cat.bs-tn-web .activity--active .activity__body:before,html body.bs-stream-rail.bs-stream-page.bs-tn-web .activity--active .activity__body:before{padding-left:.75em}' +
                // ряды главной и разделов — от 1.5em, как .items-line__head ядра (padding 0 1.5em) и его карточки (1.5em от края);
                // было 2.4em (x = 25 из 412) в разделах и 4vw + .6em на главной (название и постеры не по одной линии).
                // У прокрутки ряда «Стрима» margin-left .6em (место под рамку фокуса) — поле содержимого 1.5em − .6em = .9em
                W + '.bs-sh .items-line__head{padding-left:1.5em;padding-right:1.5em}' +
                W + '.bs-sh .items-line__body>.scroll>.scroll__content{padding-left:.9em}' +
                // карточка фильма: колонка — по полям ядра (.full-start-new padding 1.5em с обеих сторон), без своего отступа
                // слева 2.4em (было: текст с x = 41, «Смотреть» до правого поля 16 px — кнопка шире колонки текста)
                W + '.bs-sf .full-start-new__body{padding-left:0}' +
                // «Похожее» — от того же края (было .95em + 1.2em)
                W + '.bs-sf__sim{margin-left:0;padding-left:0}' +
                // кнопки карточки — как .full-start__button ядра: шрифт 1.3em, высота 2.8em, padding .3em 1em, между ними .75em;
                // круглые — ширина = высота. Было 1.25em / 2.95em / отступ 1.5em и min-height 44–48 px. Своей зоны касания нет — как у
                // ядра (:before у этих кнопок — заливка фокуса focusFill с pointer-events:none; растягивать её нельзя, ревью Codex)
                W + '.bs-sf .full-start__button,' + W + '.bs-sf .bs-sf-btn{font-size:1.3em;height:2.8em;min-height:0;padding:.3em 1em;margin-right:.75em;position:relative}' +
                W + '.bs-sf .full-start__button.button--book,' + W + '.bs-sf .full-start__button.button--reaction,' + W + '.bs-sf .full-start__button.button--options,' + W + '.bs-sf .full-start__button.button--subscribe,' + W + '.bs-sf .bs-sf-btn--round{width:2.8em;min-width:0;padding:0}' +
                W + '.bs-sf .full-start-new__buttons>.bs-sf-play{height:auto;min-height:2.8em;padding:.3em 1em}' +
                // «Источник» — у ядра такой кнопки нет; ближайшая — та же .full-start__button: 1.3em, высота 2.8em, padding 0 1em
                // (было 1.39em и .7em 1.2em — 44 px)
                W + '.bs-sf .bs-sf__chip{font-size:1.3em;line-height:2.8em;height:2.8em;padding:0 1em;min-height:0;position:relative}' +
                // «Главная» наверху: высота касания 44 px (список taps) — место над плашками под неё
                W + '.bs-sf.bs-sf--home .full-start-new__right{padding-top:-webkit-calc(44px + .9em);padding-top:calc(44px + .9em)}' +
                W + '.bs-sf .bs-sf-home{top:0}' +
            '}',
            // серии на узком экране: у ядра на телефоне серии — одна колонка во всю ширину (body.true--mobile .full-episode__body
            // flex: кадр и текст строкой), у «Стрима» — две колонки ТВ (сезоны 19em слева), и на 412 px у серий не оставалось места
            // под название, а список прокручивался только фокусом пульта (overflow hidden + transform). До 767 px (порог ядра):
            // сезоны — строкой сверху (листается пальцем), серии — списком ниже, экран листается сам; размеры текста — как у
            // .full-episode ядра: название 1.3em, дата и прочее 1em, номер 2em. Подсказка «ОК на серии» — для пульта, здесь не нужна
            '@media screen and (max-width:767px){' +
                W + '.bs-se{-webkit-box-orient:vertical;-webkit-flex-direction:column;flex-direction:column;overflow-y:auto;-webkit-overflow-scrolling:touch}' +
                W + '.bs-se .bs-se__left{width:auto;padding:1.5em 1.5em .5em;box-shadow:none;-webkit-flex-shrink:0;flex-shrink:0}' +
                W + '.bs-se.bs-se--eps .bs-se__left{padding-bottom:.5em}' +
                W + '.bs-se .bs-se__title{font-size:2.6em}' +                               // как .full-start-new__title ядра до 480 px
                W + '.bs-se .bs-se__sub{font-size:1.3em;margin-bottom:.8em}' +
                W + '.bs-se.bs-se--eps .bs-se__left>.bs-se__seasons{display:-webkit-flex;display:flex;overflow-x:auto;overflow-y:hidden;margin:0 -1.5em;padding:.4em 1.5em}' +
                W + '.bs-se .bs-se__season{-webkit-flex-shrink:0;flex-shrink:0;margin:0 .5em 0 0;font-size:1.3em;padding:.3em 1em;line-height:2.2em}' +
                W + '.bs-se .bs-se__src{-webkit-align-self:flex-start;align-self:flex-start;margin-top:.6em}' +
                W + '.bs-se .bs-se__hint{display:none}' +
                W + '.bs-se .bs-se__right{overflow:visible;padding:.5em 1.5em 7em}' +    // снизу — место под панель «Назад / Главная»
                W + '.bs-se .bs-se__list{-webkit-transform:none!important;transform:none!important}' +
                W + '.bs-se .bs-se__ep{padding:.5em 0}' +
                W + '.bs-se .bs-se__num{font-size:2em;width:1.5em}' +
                W + '.bs-se .bs-se__thumb{width:12em;height:6.75em;margin:0 1em 0 .3em}' +
                W + '.bs-se .bs-se__name{font-size:1.3em;-webkit-line-clamp:2}' +
                W + '.bs-se .bs-se__dur,' + W + '.bs-se .bs-se__text,' + W + '.bs-se .bs-se__note{font-size:1em}' +
            '}',
            // карточка фильма: до 480 px ядро делает .full-start-new__right панелью (тёмный градиент, скругление 2em сверху,
            // margin -1.5em, margin-top -20vh) — она наезжает на постер ядра. В «Стриме» постера нет, кадр на весь фон, и панель
            // шириной колонки текста давала видимый край справа и «обрезанный» фон (S25 Ultra). Панель ядра здесь не нужна
            '@media screen and (max-width:480px){' +
                W + '.bs-sf .full-start-new__right{background:none;border-radius:0;margin:0}' +
            '}',
            // скрытая строка вкладок сервисов (opacity 0) не перехватывает касания (ветка fix/stream-touch, 2ed6440807)
            'body.bs-stream .bs-sh--rows:not(.bs-sh--tabs).bs-sh--touch .bs-tabs{pointer-events:none}'
        ];
    }

    /** Вид прочих экранов (2.4.19, классы ставит onActivity: bs-stream-src — источники и торренты, bs-stream-page — закладки,
     *  история, релизы, ТВ-каналы; bs-stream-cat — ещё и актёр). Пустой экран, окна (Modal), ввод PIN и подсказка снизу —
     *  во всём «Стриме», кроме открытых настроек (там вид Lampa). Только фон, скругления, жирные крупные надписи и фокус
     *  заливкой — без размытия и тяжёлых эффектов (слабые ТВ). */
    function pagesCss(A, tr, move) {
        var P = 'body.bs-stream-page .activity--active', R = 'body.bs-stream-src .activity--active', E = 'body.bs-stream .activity--active .empty';
        var NIGHT = '#0B1326', DUSK = '#17213D', EVE = '#26345A', SCR = '#F3F5FA', FOG = '#A9B3CB', INK = '#46506A', BTN = 'rgba(38,52,90,.8)', PILL = '1.5em', CARD_R = '.7em';
        // вид D: кнопки ядра и плагинов на экранах «Стрима» — «таблетки», в фокусе белые и растут на 1.1 (только transform)
        var grow = function (sel, k) { return [sel + '{' + move + '}', 'body.bs-stream-lite' + sel.replace(/^body/, '') + '{' + tr('transition', 'none') + '}', sel + '.focus{' + tr('transform', 'scale(' + (k || 1.1) + ')') + '}']; };
        var NS = 'body.bs-stream:not(.settings--open) ', F = function (sel, sfx) { return sel + '.focus' + (sfx || '') + ',' + sel + '.hover' + (sfx || ''); };
        return [
            /* заголовок экрана (как у «Фильмов»); у источников — над левой колонкой, не сдвигая список */
            'body.bs-stream-rail.bs-stream-page .activity--active .activity__body:before{content:attr(data-bs-title);display:block;padding:1.1em 0 .1em 1.25em;font-size:2em;font-weight:800;color:' + SCR + '}',
            // (на левой колонке: плагин со своим видом прячет её — Skaz — и заголовок не ложится на его текст)
            'body.bs-stream-rail.bs-stream-src .activity--active .explorer__left{position:relative}',
            'body.bs-stream-rail.bs-stream-src .activity--active .explorer__left[data-bs-title]:before{content:attr(data-bs-title);position:absolute;z-index:2;left:.75em;top:.75em;right:.5em;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-size:2em;font-weight:800;color:#fff;pointer-events:none}',
            'body.bs-stream-rail.bs-stream-src .activity--active .explorer__left[data-bs-title] .scroll__body{padding-top:4.4em}',
            'body.bs-stream-page .background,body.bs-stream-src .background,body.bs-stream-bare .background{opacity:0}',
            // списки без затухания сверху (как на главной): строка в фокусе у верхнего края не бледнеет
            P + ' .scroll--mask,' + R + ' .scroll--mask{-webkit-mask-image:-webkit-linear-gradient(top,#fff 0%,#fff 92%,rgba(255,255,255,0) 100%);mask-image:linear-gradient(to bottom,#fff 0%,#fff 92%,rgba(255,255,255,0) 100%)}',

            /* источники: строки озвучек (Online Mod, Lordfilm), торренты, кнопки фильтра */
            R + ' .online{background:' + DUSK + ';border-radius:' + CARD_R + ';padding:1em 1.4em;margin:0}',
            R + ' .online+.online{margin-top:.6em}',
            F(R + ' .online') + '{background:' + SCR + ';color:' + NIGHT + ';box-shadow:none;margin:0;padding:1em 1.4em}',
            R + ' .online__title{font-size:1.5em;font-weight:700;line-height:1.25}',
            R + ' .online__quality{margin-top:.4em;color:' + FOG + ';font-weight:600}',
            F(R + ' .online', ' .online__quality') + '{color:' + INK + '}',
            F(R + ' .online', ' svg') + '{color:' + NIGHT + '}',
            F(R + ' .online', ' svg [stroke]') + '{stroke:' + NIGHT + '}',
            F(R + ' .online', ' svg [fill]:not([fill="none"])') + '{fill:' + NIGHT + '}',
            R + ' .lordfilm-item{background:' + DUSK + ';border-radius:' + CARD_R + ';margin:0 1.5em .6em;padding:1em 1.4em}',
            F(R + ' .lordfilm-item') + '{background:' + SCR + ';color:' + NIGHT + '}',
            R + ' .lordfilm-item__title{font-size:1.4em;font-weight:700}',
            F(R + ' .lordfilm-item', ' .lordfilm-item__details') + '{color:' + INK + '}',
            F(R + ' .lordfilm-item', ' .lordfilm-item__badge') + '{background:rgba(11,19,38,.12)}',
            R + ' .torrent-item{background:' + DUSK + ';border-radius:' + CARD_R + '}',
            R + ' .torrent-item__title{font-weight:700}',
            F(R + ' .torrent-item') + '{background:' + EVE + '}',
            R + ' .torrent-item.focus:after{border:.22em solid ' + SCR + ';border-radius:1em;box-shadow:none}',
            R + ' .torrent-filter .simple-button{background:' + BTN + ';color:' + SCR + ';border-radius:2em;font-weight:600}',
            F(R + ' .torrent-filter .simple-button') + '{background:' + SCR + ';color:' + NIGHT + '}',
            R + ' .torrent-filter .simple-button>div{background:rgba(255,255,255,.14);border-radius:1em}',
            F(R + ' .torrent-filter .simple-button', '>div') + '{background:rgba(11,19,38,.12)}',
            R + ' .explorer-card__title{font-weight:800}',
            R + ' .empty-filter__title{font-weight:800}',
            // подсказка внизу («Удерживайте OK…») — тёмная полоса вместо синей
            'body.bs-stream .helper{background:' + DUSK + ';color:' + SCR + ';box-shadow:0 -.1em 0 ' + EVE + '}',
            'body.bs-stream .helper__body{font-size:1.15em;padding:.8em}',

            /* закладки, история, «Позже», релизы: ряды и сетка как в «Моём списке», без старой пары значков на постере */
            P + ' .items-line__title{font-size:1.3em;font-weight:700;color:' + SCR + '}',
            P + ' .card__view,' + P + ' .card__img{border-radius:' + CARD_R + '}',
            P + ' .card.focus .card__view:after{border-color:' + SCR + '}',
            P + ' .card__title{font-weight:600;color:' + SCR + '}',
            P + ' .card__age{color:' + FOG + '}',
            P + ' .card__icons{display:none}',
            P + ' .mapping--grid,' + P + ' .category-full{padding-left:2.6em;box-sizing:border-box}',
            F(P + ' .mapping--grid .card') + '{' + tr('transform', 'none') + '!important}',
            P + ' .mapping--grid .card .card__view{' + move + ';' + tr('transform-origin', '50% 0') + '}',
            P + ' .mapping--grid .card.focus .card__view{' + tr('transform', 'scale(1.05)') + '}',
            P + ' .mapping--grid .card__title{margin-top:1.1em}',
            P + ' .register{background:' + BTN + ';border-radius:' + CARD_R + '}',
            F(P + ' .register') + '{background:' + SCR + ';color:' + NIGHT + '}',
            P + ' .register.focus:after{display:none}',
            P + ' .register__name{font-weight:600}',
            P + ' .register__counter{font-weight:800}',
            P + ' .bookmarks-folder__layer{background:' + DUSK + ';border-radius:' + CARD_R + '}',
            P + ' .bookmarks-folder__body{border-radius:' + CARD_R + '}',
            P + ' .bookmarks-folder__title{font-weight:700;font-size:1.3em}',
            // «Ещё» ряда (category_full) и актёр — надписи как на главной
            'body.bs-stream-cat .activity--active .card__title{font-weight:600;color:' + SCR + '}',
            'body.bs-stream-cat .activity--active .card__age{color:' + FOG + '}',
            'body.bs-stream-cat .activity--active .items-line__title{font-size:1.3em;font-weight:700;color:' + SCR + '}',

            /* пустой экран и ошибка */
            E + '__img{height:8em;margin-bottom:1.6em;opacity:.35}',
            E + '__icon svg,' + E + '__icon img{width:12em!important;height:8em!important;margin-bottom:1.6em}',
            E + '__title{font-size:1.9em;font-weight:800;color:' + SCR + '}',
            E + '__descr{font-size:1.39em;color:' + FOG + '}',
            E + '__footer .simple-button{background:' + BTN + ';color:' + SCR + ';border-radius:' + PILL + ';font-weight:700}',
            F(E + '__footer .simple-button') + '{background:' + SCR + ';color:' + NIGHT + '}',

            /* окна ядра (профиль, «О приложении»…) и ввод PIN — не в настройках */
            NS + '.modal{background-color:rgba(11,19,38,.8)}',
            NS + '.modal__content{background:' + DUSK + ';border-radius:.9em;box-shadow:0 0 0 .08em ' + EVE + '}',
            NS + '.modal__title{font-weight:800;font-size:1.9em}',
            NS + '.modal__button{background:' + BTN + ';border-radius:' + PILL + ';font-weight:700}',
            F(NS + '.modal__button') + '{background:' + SCR + ';color:' + NIGHT + '}',
            NS + '.settings-input__content{background:' + DUSK + '}',
            // без своей черты снизу: в ядре 3.5.4 поле ввода — полоса со своим фоном, черта ложилась внутрь неё (в 3.5.3 поле и без неё видно)
            NS + '.settings-input__input{font-weight:700}',
            NS + '.settings-input .simple-keyboard .hg-button{background:' + EVE + ';border-radius:.5em;font-weight:600}',
            NS + '.settings-input .simple-keyboard .hg-button.focus,' + NS + '.settings-input .simple-keyboard .hg-button:hover{background:' + SCR + ';color:' + NIGHT + '}',
            // значки клавиш в 3.5.4 — svg цвета текста (на белой клавише тёмные сами); прежнее :after{filter:invert} — для картинок-значков
            // 3.5.3, их в 3.5.4 нет; для 3.5.3 клавишу в фокусе и так обращает общее правило bs.css (.hg-button.focus:after)
            NS + '.pincode{background:' + NIGHT + '}',
            NS + '.pincode__title{font-weight:800}',
            NS + '.pincode__code>div{background:' + EVE + '}',
            NS + '.pincode__code>div:before{background-color:' + SCR + '}'
        ].concat(grow(NS + '.modal__button'), grow(E + '__footer .simple-button'), grow(R + ' .torrent-filter .simple-button', 1.06));
    }

    hookSearch();

    return { start: start, enable: enable, disable: disable, on: isOn, openSearch: openSearch, openNp: openNp, openList: openList, lookSync: function () { try { lookSync(); } catch (e) {} },
        _state: S, _missing: missing, _decorate: decorate, _homeModule: homeModule, _about: about, _rating: rating, _vote: vote, _votes: function () { return { n: VOTES_N, gen: VOTES_GEN }; }, _okText: okText, _top10: top10, _soon: soon,
        _contCards: contCards, _pickLogo: pickLogo, _plainText: plainText, _logo: logo, _rowCall: rowCall, _onActivity: onActivity, _onToggle: onToggle, _onEnter: onEnter, _recentList: recentList, _recentAdd: recentAdd, _recentClear: recentClear,
        _searchSources: searchSources, _wrapSearch: wrapSearch, _ssStore: ssStore, _ssAdd: ssAdd, _ssFilter: ssFilter, _tabFor: tabFor, _tabRemember: tabRemember, _tabLast: tabLast,
        _yt: { st: yt, avail: ytAvail, open: ytOpen, parseId: ytParseId, abs: ytAbs, audioUri: ytAudioUri, masterPick: ytMasterPick, panelOn: ytPanelOn, innerOn: ytInnerOn, innerOff: ytInnerOff, playlist: ytPlaylist, segTimes: ytSegTimes, card: ytCard, cards: ytCards, thumbOk: ytThumbOk, thumb: ytThumb,
            durSec: ytDurSec, clock: ytClock, meta: ytMeta, keyFrom: ytKeyFrom, useText: ytUseText, hist: ytHist, histPut: ytHistPut, resumeAt: ytResumeAt, search: ytSearch, drop: ytDrop, play: ytPlay, end: ytEnd, key: ytKey,
            pairStart: ytPairStart, pairStop: ytPairStop, Screen: YoutubeScreen, COMP: C_YT, MODELS: YT_MODELS, LEAD: YT_LEAD, VBUF: YT_VBUF, CHUNK: YT_CHUNK,
            mode: ytMode, net: ytNet, use: ytUse, menu: ytMenu, link: { blocks: ylBlocks, lateOk: ylLateOk, retryMs: ylRetryMs, front: ylFront, prompt: ylPrompt, json: ylJson, num: ylNum, norm: ylNorm, err: ylErr, text: ylText, audio: ylAudio, pcm: ylPcm, trim: ylTrim,
                TR: YL_TR_MODELS, TTS: YL_TTS_MODELS, API: YL_API, KEEP: YL_KEEP } },
        _svc: { list: SERVICES, colls: COLLS, ny: NY, nyPath: nyPath, nyData: nyData, nyDataRow: nyDataRow, nyPlay: nyPlay, NY_URLS: NY_URLS, kar: { st: kar, open: karOpen, data: karData, prep: karPrep, play: karPlay, warm: karWarm, warmOff: karWarmOff, started: karStarted, time: karTime, urls: karUrls, Screen: KaraokeScreen, COMP: C_KAR, fold: karFold, findText: karFindText, guestMsg: karGuestMsg, room: karRoom, sync: karSync, guestOff: karGuestOff, guestShow: karGuestShow, resume: karGuestResume, roomRec: karRoomRec, lanOn: karLanOn, lanOff: karLanOff, lanPoll: karLanPoll }, kindName: KIND_NAME, migrate: svcMigrate, rowsOf: svcRowsOf, turkTools: turkTools, mine: svcMine, save: svcSave, toggle: svcToggle, tab: svcTab, path: svcPath, title: svcTitle, row: svcRow, billRow: svcBillRow, chart: { data: chartData, row: chartRow, fresh: chartFresh, ok: chartOk, URLS: CHART_URLS, KEY: CHART_KEY, TTL: CHART_TTL, OLD: CHART_OLD }, store: { get: svcStoreGet, put: svcStorePut, pack: svcStorePack, save: svcStoreSave, slim: svcSlim, TTL: SVC_TTL, SOFT: SVC_SOFT, KEEP: SVC_KEEP, BYTES: SVC_BYTES },
            pre: svcPre, preDrop: svcPreDrop, prePlan: prePlan, preKey: preKey, preTake: preTake, preState: P, flyDrop: svcFlyDrop, heroLoad: heroLoad, heroFree: heroFree, go: svcGo, goStep: svcGoStep, ghost: G, ghostWatch: tabGhostWatch, ghostTick: tabGhostTick, ghostDrop: tabGhostDrop, source: svcSource, tiles: svcTilesRow, start: svcStart, stop: svcStop, forget: svcForget, kindOf: svcKindOf, pick: svcPick, gridStep: gridStep,
            secs: SECS, secList: secList, secOpen: secOpen, isSection: svcIsSection, logoUrl: svcLogoUrl },
        wantsEpisode: wantsEpisode, playFailed: playFailed, watchCancelled: watchCancelled, watchVeil: watchVeil, watchDone: watchDone, episodeDrop: episodeDrop, playEpisode: seriesGo, _seriesGo: seriesGo, _sourceRows: sourceRows, _Source: SourceScreen, _playFrom: playFrom, _svcPill: svcPill, _planOf: planOf, _filmPlan: filmPlan, _chipText: chipText, _leftText: leftText, _srcMap: srcMap, _srcRemember: srcRemember, _titleSrc: titleSrc, _seriesPlay: seriesPlay, _trailerPick: trailerPick, _trailerNames: trailerNames, _logoImg: logoImg,
        _ghostReady: ghostReady, _ssYear: ssYear, _titleText: titleText, _bookMark: bookMark, _seBottomPad: seBottomPad, _onFull: onFull, _fullPage: fullPage, home: goHome, _homePlan: homePlan, _homeRow: homeRow, _railItems: railItems, _rail: rail, _runtime: runtime, _npSource: npSource,
        _Search: SearchScreen, _Episodes: EpisodesScreen, _css: function () { return css(accent()); }, _lite: lite, _light: lightVer, _topTitle: topTitle, RAIL: RAIL,
        _top: { state: TN, items: TOP_ITEMS, take: topTake, go: topGo, focus: topFocus, section: topSection, obj: topObj, key: topKey, look: topLook, mine: mineSource, css: topCss } };
})();
