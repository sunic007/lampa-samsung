//!part Часть 2 из 9 файла src/bsstream.js (строки 260–638 при разделении): полоса слева: меню Lampa (ICONS, RAIL, rail, step, onActivity, логотип названия).
//!part Правьте здесь, не в src/bsstream.js; затем соберите: python tools/join.py (сверка: --check).
//!part Общие имена (S, помощники, константы) — в 00-core.js. Строки //!part в склейку не попадают.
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
        mic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>'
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
    /** Логотип названия годится: не меньше 400×60 по своему размеру (мелкий растягивался и мылился, тёмный тонкий —
     *  не читался, QA8). Тёмный ли он — не узнать: картинки с чужого адреса холст не отдаёт. */
    var LOGO_W = 400, LOGO_H = 60;
    function logoBig(im) { return (+im.naturalWidth || 0) >= LOGO_W && (+im.naturalHeight || 0) >= LOGO_H; }
    /** Логотип в названии карточки поставил плагин (позже нас). Крупный — оставляем (без обрезки по строке); мелкий —
     *  название текстом, а вместо него — свой логотип из TMDB (крупнее), если он годится. */
    /** В названии виден один логотип: ядро (3.5) или плагин кладёт свой позже нашего из TMDB (или наоборот) — второй
     *  прячем (владелец 2026-12-03: «Агенты Щ.И.Т.» с двумя логотипами). Возвращает true, если видимый логотип уже есть. */
    function oneLogo(ti) {
        var seen = false;
        $(ti).find('img').each(function () {
            if ($(this).hasClass('bs-sf__logo-off')) return;
            if (seen) $(this).addClass('bs-sf__logo-off'); else seen = true;
        });
        return seen;
    }
    /** Название карточки стало логотипом-картинкой: под ним — название текстом, одной строкой (как на афише главной,
     *  владелец 2026-12-04: логотип бывает на другом языке или нечитаемый). Строка — сосед названия, не внутри него. */
    function logoOn(ti) {
        $(ti).addClass('bs-sf__logo');
        var name = $.trim(String(ti.bsName || '')), p = ti.parentNode, u = ti.nextSibling;
        if (!name || !p) return;
        if (!u || !/(^|\s)bs-sf__under(\s|$)/.test(u.className || '')) { u = div('bs-sf__under'); p.insertBefore(u, ti.nextSibling); }
        u.textContent = name;
    }
    function logoOff(ti) {
        $(ti).removeClass('bs-sf__logo');
        var u = ti.nextSibling;
        if (u && u.parentNode && /(^|\s)bs-sf__under(\s|$)/.test(u.className || '')) u.parentNode.removeChild(u);
    }
    function titleLogo(ti, im) {
        if (oneLogo(ti) && $(im).hasClass('bs-sf__logo-off')) return;   // этот — второй, спрятан
        if (logoBig(im)) { logoOn(ti); return; }
        $(im).addClass('bs-sf__logo-off');
        logoOff(ti);
        if (!$(ti).find('.bs-sf__tname').length) span(ti, ti.bsName || '', 'bs-sf__tname');
        var m = ti.bsMovie;
        if (!m || !m.id || ti.bsOwnTry) return;
        ti.bsOwnTry = 1;
        logo(m, function (url) {
            if (!url) return;
            var own = new Image();
            own.onload = function () {
                if (!S.on || !logoBig(own) || $(ti).find('img:not(.bs-sf__logo-off)').length) return;   // уже есть видимый
                $(ti).find('.bs-sf__tname').remove();
                ti.appendChild(own);
                logoOn(ti);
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
        // каждая загрузка постера — сюда (ряд ядро строит целиком): класс трогаем, только если он меняется, без jQuery
        if (hasCls(view, 'bs-img-fail') !== bad) $(view).toggleClass('bs-img-fail', bad);
    }

