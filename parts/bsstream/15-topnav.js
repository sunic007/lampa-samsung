//!part Часть 15 файла src/bsstream.js (задача 19, 2026-12-04): одно меню сверху вместо полосы слева, как в Google TV.
//!part Правьте здесь, не в src/bsstream.js; затем соберите: python tools/join.py (сверка: --check).
//!part Общие имена (S, помощники, константы) — в 00-core.js. Строки //!part в склейку не попадают.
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
