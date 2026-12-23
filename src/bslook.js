/*
 * «Как показывать Lampa?» — выбор вида при первом запуске: «Стрим» или «Классический». Экран показываем один раз
 * (bs_look_asked): новому человеку — при первом запуске, тем, кто уже пользуется, — один раз после обновления
 * (фокус — на их нынешнем виде). Поменять потом: «Sunic Apps → Интерфейс → Стиль главной».
 *
 *  Что видит человек: тёмно-синий экран на весь ТВ, две большие карточки с картинкой, названием и описанием. Фокус —
 *  янтарная рамка и галочка; ← → — выбрать, ОК — готово, «Назад» — оставить как есть. Мышь и палец: нажать на карточку.
 *  На слабом устройстве (BSDevice.weak()) новому человеку фокус ставим на «Классический» и пишем, что он легче.
 *
 *  Когда НЕ показываем (спросим при следующем запуске): Lampa открылась не на главной — ссылкой на карточку
 *  (window.start_deep_link) или с «последнего места»; открыт плеер; поверх главной чужое окно (ждём до ~20 с).
 *
 *  Когда показываем (с 2.4.21). Экран — ПЕРВОЕ, что видит человек: на ТВ и в браузере, где Lampa запускает loader.js,
 *  решаем сразу при загрузке этого файла (дешёвая проверка localStorage), рисуем экран и просим loader.js подождать с
 *  запуском Lampa (BSLook.hold) — главная ни в одном виде не строится и не мелькает, выбранный вид грузится сразу,
 *  без перестройки. Раньше экран ждал готовую главную и выскакивал поверх неё через ~2 с. Пульт до запуска Lampa —
 *  свой слушатель keydown (← → ОК «Назад»). Страховка: экран не нарисовался — Lampa стартует сразу; человек не
 *  отвечает EARLY_IDLE мс — Lampa стартует с прежним видом, спросим в следующий раз. Там, где Lampa уже запущена, когда
 *  приходят наши модули (плагин Android, MSX), — прежний путь: start() после готовности, пульт через Lampa.Controller.
 *
 *  Пульт (исправление 2.4.21: на ТВ со «Стримом» главная через ~100 мс забирала пульт обратно, и экран нельзя было закрыть).
 *  Пока экран открыт — на ЛЮБОМ пути, — клавиши ловит свой слушатель keydown на window в фазе capture (← → ↑ ↓ ОК «Назад»)
 *  и дальше их не пускает: кто бы ни взял Lampa.Controller (главная, окно, меню), экран остаётся управляемым. Главной
 *  пульт Lampa не отдаём (возвращаем себе, не больше STEAL_MAX раз); окну/меню поверх — не мешаем и при закрытии оставляем
 *  пульт ему. Страховка: IDLE мс без единого нажатия — экран убираем, вид прежний, спросим в следующий запуск. Экрана на
 *  странице нет (чужой код убрал) — клавиши не держим.
 *
 *  Как сделано. Поздний путь — Lampa.Controller (пульт на любой платформе: Samsung, Android, MSX, браузер) + тот же keydown, свой слой в body,
 *  без setInterval и MutationObserver. Выбор записываем в bs_home_style и применяем тем же путём, что пункт настроек:
 *  BSStyle.apply() — главная перестраивается, как только пульт вернулся к ней. «Классический» не меняет «Кинозал»,
 *  «Подборки» и «Витрину», если человек уже выбрал один из них, — только выключает «Стрим».
 *  Картинки (640×360, свои макеты с кадрами фильмов Blender Foundation, CC BY) лежат в пакете (img/look-*.jpg); ТВ,
 *  обновившийся с GitHub без нового пакета, Android, MSX и браузер берут их с jsDelivr → sunic.stream/gh. Ниоткуда не
 *  пришли — под картинкой простой рисунок вида из CSS, экран работает и без сети.
 *
 *  Быстрая смена вида (issue #27, Telegram 2026-12-23: «прям на главном экране где то в углу менять тему»): в классическом
 *  виде — кнопка «Стрим» в шапке Lampa справа (как значки ядра: Lampa.Head.addElement, вверх с главной), только на главной;
 *  в «Стриме» — пункт «Классический» в меню сверху (parts/bsstream/15-topnav.js зовёт BSLook.toggle). ОК — вид сразу
 *  другой (тот же путь, что пункт «Стиль главной»: BSStyle.apply), сообщение говорит, как вернуть. На слабом ТВ при
 *  переходе на «Стрим» — та же подсказка, что на экране выбора: «Для этого ТВ легче классический». Спрятать кнопки —
 *  «Sunic Apps → Интерфейс → Кнопка смены вида» (bs_look_btn, по умолчанию вкл.).
 *
 *  Всё здесь — свой код (MIT).
 */
var BSLook = (function () {
    var KEY = 'bs_home_style', ASKED = 'bs_look_asked', CTRL = 'bs_look', CSS_ID = 'bs-look-css', ROOT_ID = 'bs-look';
    var STREAM = 'stream', CLASSIC = 'lampa';
    var BTN_KEY = 'bs_look_btn', BTN_CSS_ID = 'bs-look-btn-css';
    // значок «вид экрана»: большая плитка сверху и три маленькие снизу (свой рисунок)
    var BTN_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="3" y="3.5" width="18" height="9" rx="1.5"/><rect x="3" y="15.5" width="4.6" height="5" rx="1"/><rect x="9.7" y="15.5" width="4.6" height="5" rx="1"/><rect x="16.4" y="15.5" width="4.6" height="5" rx="1"/></svg>';
    var HOME_CTRL = ['content', 'head', 'menu', 'items_line', 'bs_home_panel', 'bs_stream_bill'];
    var TRY_MS = 700, TRY_MAX = 28;
    var IDLE = 90000;            // столько ждём ответа без единого нажатия, потом убираем экран (до запуска Lampa — запускаем как есть)
    var STEAL_MAX = 8;           // столько раз возвращаем себе пульт Lampa, если его берёт главная (дальше хватает своего keydown)
    var KEYS = { left: [37, 4], right: [39, 5], enter: [13, 29443, 117, 65385], back: [8, 27, 461, 10009, 88] };   // как в Lampa
    var MIRRORS = ['https://cdn.jsdelivr.net/gh/', 'https://fastly.jsdelivr.net/gh/', 'https://gcore.jsdelivr.net/gh/', 'https://sunic.stream/gh/'];
    var TEXT = {
        title: 'Как показывать Lampa?',
        sub: 'Выберите вид. Поменять можно в любой момент: Sunic Apps → Интерфейс',
        foot: '← → выбрать · ОК — готово',
        weak: 'Для этого ТВ легче классический',
        stream: ['Стрим', 'Как в онлайн-кинотеатрах: большая обложка, ряды, «Мои сервисы», продолжить с места'],
        classic: ['Классический', 'Привычная Lampa: меню слева, ряды постеров. Легче для старых ТВ'],
        tag: 'новый',
        btn: 'Стрим',
        btnHint: 'Вид главной: включить «Стрим»',
        toStream: 'Вид главной: «Стрим». Вернуть классический — кнопкой вверху справа или в Sunic Apps → Интерфейс',
        toClassic: 'Вид главной: классический. Вернуть «Стрим» — кнопкой вверху справа или в Sunic Apps → Интерфейс'
    };

    function lsGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
    function lsSet(k, v) { try { window.localStorage.setItem(k, v); } catch (e) {} }
    function log(a, b) { try { console.log('BS look', a, b === undefined ? '' : b); } catch (e) {} }
    function fn(o, k) { return !!o && typeof o[k] === 'function'; }

    /** Человек уже пользовался Lampa с Sunic Apps? Считаем при загрузке модуля — до того, как этот запуск сам запишет
     *  bs_version (loader.js, через 2,5 с после старта). */
    var OLD_USER = (function () {
        var keys = ['bs_version', 'bs_checked', KEY, 'file_view', 'online_view', 'bs_tg_token', 'bs_continue'];
        for (var i = 0; i < keys.length; i++) { var v = lsGet(keys[i]); if (v !== null && v !== '' && v !== '{}' && v !== '[]') return true; }
        return false;
    })();

    var S = { open: false, done: false, focus: STREAM, root: null, cards: {}, prev: 'content', tries: 0, timer: null,
        early: false, go: null, idle: null, key: null, upd: null, follow: null, back: null, steals: 0, up: null, last: 0, upT: null };

    function current() {
        var v = lsGet(KEY);
        if (v && v.charAt(0) === '"') v = v.slice(1, -1);        // Lampa.Storage может записать строку в кавычках
        return v || CLASSIC;
    }
    function asked() { return !!lsGet(ASKED); }
    function weak() { try { return !!(window.BSDevice && BSDevice.weak()); } catch (e) { return false; } }

    /** На какой карточке фокус при открытии. */
    function firstFocus() {
        if (current() === STREAM) return STREAM;
        if (OLD_USER) return CLASSIC;                            // пользуется давно — его нынешний вид
        return weak() ? CLASSIC : STREAM;
    }

    /* ---------- можно ли показать сейчас ---------- */

    function playerOpen() {
        try { if (Lampa.Player && fn(Lampa.Player, 'opened') && Lampa.Player.opened()) return true; } catch (e) {}
        try { return /(^|\s)player--viewing(\s|$)/.test(document.body.className || ''); } catch (e) { return false; }
    }
    /** 'show' — показываем; 'wait' — чуть позже (главная ещё строится, поверх окно); 'skip' — в этот запуск не спрашиваем. */
    function verdict() {
        var L = window.Lampa, a = null, c = null;
        if (asked() || S.done) return 'skip';
        if (!L || !L.Controller || !fn(L.Controller, 'add') || !fn(L.Controller, 'toggle') || !L.Activity || !fn(L.Activity, 'active')) return 'skip';
        if (window.start_deep_link) return 'skip';               // открыли ссылкой на карточку
        if (playerOpen()) return 'skip';
        try { a = L.Activity.active(); } catch (e) {}
        if (!a || !a.component) return 'wait';
        if (a.component !== 'main') return 'skip';               // «последнее место», карточка, ТВ-каналы…
        try { c = fn(L.Controller, 'enabled') ? L.Controller.enabled() : null; } catch (e) {}
        if (c && c.name && HOME_CTRL.indexOf(c.name) < 0) return 'wait';     // окно, выбор, поиск — подождём
        return 'show';
    }
    function attempt() {
        S.timer = null;
        var v = 'skip';
        try { v = verdict(); } catch (e) { log('проверка', e && e.message); }
        if (v === 'show') { try { show(); } catch (e) { log('экран', e && e.message); close(false); } return; }
        if (v === 'wait' && ++S.tries < TRY_MAX) { S.timer = setTimeout(attempt, TRY_MS); return; }
        S.done = true;                                           // до следующего запуска
    }

    /* ---------- картинки ---------- */

    function version() {
        var v = '';
        try { v = String(window.BS_REMOTE_VERSION || ''); } catch (e) {}                 // модули с GitHub (update.js)
        try { if (!/^\d+\.\d+\.\d+$/.test(v) && typeof BS_PACKAGE_VERSION === 'string') v = BS_PACKAGE_VERSION; } catch (e) {}
        return /^\d+\.\d+\.\d+$/.test(v) ? 'v' + v : 'main';
    }
    /** Откуда брать картинку, по порядку: пакет Samsung, затем зеркала jsDelivr и свой хостинг. */
    function sources(name) {
        var out = [], ref = version(), i;
        try { if (window.BSDevice && BSDevice.samsungApp()) out.push('img/' + name); } catch (e) {}
        for (i = 0; i < MIRRORS.length; i++) out.push(MIRRORS[i] + 'sunic007/lampa-samsung@' + ref + '/src/img/' + name);
        return out;
    }
    function loadPic(img, name) {
        var list = sources(name), i = 0;
        img.onload = function () { img.className = 'bs-look__img bs-look__img--ok'; img.onload = img.onerror = null; };
        img.onerror = function () { if (++i < list.length && S.open) img.src = list[i]; else img.onload = img.onerror = null; };
        img.src = list[0];
    }

    /* ---------- экран ---------- */

    function el(cls, text) {
        var d = document.createElement('div');
        d.className = cls;
        if (text) d.appendChild(document.createTextNode(text));
        return d;
    }
    function mock(kind) {
        var m = el('bs-look__mock bs-look__mock--' + kind), i;
        if (kind === STREAM) {
            m.appendChild(el('bs-look__m-title'));
            m.appendChild(el('bs-look__m-btn'));
            for (i = 0; i < 5; i++) m.appendChild(el('bs-look__m-tile bs-look__m-tile--' + i));
        } else {
            m.appendChild(el('bs-look__m-menu'));
            for (i = 0; i < 6; i++) m.appendChild(el('bs-look__m-post bs-look__m-post--' + i));
        }
        return m;
    }
    function card(kind, text, file) {
        var c = el('bs-look__card selector'), pic = el('bs-look__pic'), img = document.createElement('img'), name = el('bs-look__name', text[0]);
        img.className = 'bs-look__img';
        img.alt = '';
        pic.appendChild(mock(kind));
        pic.appendChild(img);
        if (kind === STREAM) name.appendChild(el('bs-look__tag', TEXT.tag));
        c.appendChild(pic);
        c.appendChild(name);
        c.appendChild(el('bs-look__descr', text[1]));
        c.onclick = function () { if (S.focus === kind) choose(kind); else focus(kind); };
        loadPic(img, file);
        S.cards[kind] = c;
        return c;
    }
    function build() {
        var root = el('bs-look'), box = el('bs-look__box'), row = el('bs-look__row');
        root.id = ROOT_ID;
        box.appendChild(el('bs-look__title', TEXT.title));
        box.appendChild(el('bs-look__sub', TEXT.sub));
        row.appendChild(card(STREAM, TEXT.stream, 'look-stream.jpg'));
        row.appendChild(card(CLASSIC, TEXT.classic, 'look-classic.jpg'));
        box.appendChild(row);
        if (weak()) box.appendChild(el('bs-look__hint', TEXT.weak));
        box.appendChild(el('bs-look__foot', TEXT.foot));
        root.appendChild(box);
        return root;
    }
    function addCss() {
        if (document.getElementById(CSS_ID)) return;
        var s = document.createElement('style');
        s.id = CSS_ID;
        s.type = 'text/css';
        s.appendChild(document.createTextNode(CSS));
        (document.head || document.getElementsByTagName('head')[0] || document.body).appendChild(s);
    }
    function removeEl(id) { var n = document.getElementById(id); if (n && n.parentNode) n.parentNode.removeChild(n); }

    function focus(kind) {
        S.focus = kind === STREAM ? STREAM : CLASSIC;
        for (var k in S.cards) if (S.cards.hasOwnProperty(k)) S.cards[k].className = 'bs-look__card selector' + (k === S.focus ? ' focus' : '');
    }

    function mount() {
        addCss();
        S.cards = {};
        S.root = build();
        document.body.appendChild(S.root);
        S.open = true;
        focus(firstFocus());
    }

    function enabledName() {
        try { var c = fn(Lampa.Controller, 'enabled') ? Lampa.Controller.enabled() : null; return (c && c.name) || ''; } catch (e) { return ''; }
    }
    function isHome(name) { return HOME_CTRL.indexOf(name) >= 0; }

    /** Клавиши — экрану, пока он открыт: свой keydown на window в capture. Lampa.Controller может забрать кто угодно. */
    function grab() {
        if (S.key || !fn(window, 'addEventListener')) return;
        S.key = onKey;
        window.addEventListener('keydown', S.key, true);
        dropUp();
        S.up = onUp;
        window.addEventListener('keyup', S.up, true);
    }
    function dropUp() {
        if (S.upT) { try { clearTimeout(S.upT); } catch (e) {} S.upT = null; }
        if (S.up) { try { window.removeEventListener('keyup', S.up, true); } catch (e) {} S.up = null; }
        S.last = 0;
    }
    /** Lampa выполняет ОК по ОТПУСКАНИЮ кнопки: отпускание той клавиши, что закрыла экран, под него не пускаем — иначе ОК
     *  «нажимается» ещё раз на главной (открывал источник фильма с афиши). */
    function onUp(e) {
        var c = e ? (e.keyCode || e.which || 0) : 0;
        if (!S.open && !(S.last && c === S.last)) { dropUp(); return; }
        try { e.preventDefault(); if (fn(e, 'stopImmediatePropagation')) e.stopImmediatePropagation(); else e.stopPropagation(); } catch (x) {}
        if (!S.open) dropUp();
    }
    function ungrab() {
        if (S.key) { try { window.removeEventListener('keydown', S.key, true); } catch (e) {} S.key = null; }
        if (S.up && S.last) { if (!S.upT) S.upT = setTimeout(function () { S.upT = null; dropUp(); }, 1500); }      // ждём отпускания закрывшей клавиши
        else dropUp();
        if (S.idle) { try { clearTimeout(S.idle); } catch (e) {} S.idle = null; }
        if (S.back) { try { clearTimeout(S.back); } catch (e) {} S.back = null; }
        if (S.follow) { try { Lampa.Controller.listener.remove('toggle', S.follow); } catch (e) {} S.follow = null; }
    }
    /** Кто-то взял пульт Lampa, пока экран открыт. Главная (её афиша берёт пульт через ~100 мс после постройки) — возвращаем
     *  себе; окно или меню поверх — не спорим (клавиши всё равно наши), при закрытии пульт останется ему. */
    function watch() {
        var lis = null;
        try { lis = Lampa.Controller.listener; } catch (e) {}
        if (S.follow || !lis || !fn(lis, 'follow')) return;
        S.follow = function (e) {
            var n = e && e.name;
            if (!S.open || S.early || !n || n === CTRL) return;
            S.prev = n;
            if (!isHome(n) || S.back || S.steals >= STEAL_MAX) return;
            S.steals++;
            S.back = setTimeout(function () {
                S.back = null;
                if (!S.open || S.early || !isHome(enabledName())) return;
                try { Lampa.Controller.toggle(CTRL); } catch (x) { log('пульт', x && x.message); }
            }, 0);
        };
        try { lis.follow('toggle', S.follow); } catch (e) { S.follow = null; }
    }

    function show() {
        var L = window.Lampa, ok = false;
        if (S.open || asked()) return;
        S.prev = enabledName() || 'content';
        S.steals = 0;
        mount();
        try {
            L.Controller.add(CTRL, {
                toggle: function () { try { if (fn(Lampa.Controller, 'clear')) Lampa.Controller.clear(); } catch (e) {} },
                left: function () { focus(STREAM); },
                right: function () { focus(CLASSIC); },
                up: function () {},
                down: function () {},
                enter: function () { choose(S.focus); },
                back: function () { close(false); }
            });
            L.Controller.toggle(CTRL);
            ok = true;
        } catch (e) { log('пульт', e && e.message); }
        grab();
        if (!ok && !S.key) { close(false, true); return; }       // пульт взять нечем — экран над главной не оставляем
        watch();
        idle();
    }

    /** Закрыть: вопрос задан (больше не спрашиваем), пульт — туда, где был. changed — вид поменяли. */
    function close(changed, silent) {
        var was = S.open, early = S.early, en = '';
        S.open = false;
        S.done = true;
        ungrab();
        if (S.timer) { try { clearTimeout(S.timer); } catch (e) {} S.timer = null; }
        if (was && !silent) lsSet(ASKED, '1');
        try { removeEl(ROOT_ID); removeEl(CSS_ID); } catch (e) {}
        S.root = null;
        S.cards = {};
        if (early) { release(); return; }                        // Lampa ещё не запущена: пульт возвращать некому
        if (!was) return;
        // пульт сейчас у нас — отдаём главной; у окна/меню, открывшегося поверх, — оставляем ему (иначе окно без пульта)
        en = enabledName();
        try {
            if (!en || en === CTRL) Lampa.Controller.toggle(changed && isHome(S.prev) ? 'content' : S.prev);
            else if (changed && isHome(en)) Lampa.Controller.toggle('content');
        } catch (e) { log('пульт', e && e.message); }
    }

    /** ОК на карточке. «Классический» при «Кинозале»/«Подборках»/«Витрине» ничего не меняет. */
    function choose(kind) {
        var cur = current(), want = kind === STREAM ? STREAM : (cur === STREAM ? CLASSIC : cur), changed = want !== cur;
        if (!S.open) return;
        if (changed && S.early) {
            // Lampa ещё не запущена: записали — и главная сразу строится в выбранном виде. BSStyle решал, ждать ли ему
            // главную, при загрузке своего файла (до выбора) — просим решить заново.
            lsSet(KEY, want);
            try { if (window.BSStyle && fn(BSStyle, 'arm')) BSStyle.arm(); } catch (e) { log('применить', e && e.message); }
        } else if (changed) {
            lsSet(KEY, want);
            // тот же путь, что у пункта «Стиль главной»: главная перестроится, когда пульт вернётся к ней (ниже)
            try { if (window.BSStyle && fn(BSStyle, 'apply')) BSStyle.apply(want); } catch (e) { log('применить', e && e.message); }
        }
        close(changed);
    }

    /* ---------- быстрая смена вида (issue #27) ---------- */

    function btnOn() { return lsGet(BTN_KEY) !== 'false'; }
    /** Кнопка смены вида: «Стрим» ↔ «Классический». Как choose(): «Классический» из «Стрима» — вид Lampa; из классического
     *  (в том числе «Кинозал», «Подборки», «Витрина») — «Стрим». Главная перестраивается, когда пульт вернулся к ней — пульт
     *  и отдаём ей сразу. */
    function toggle() {
        var cur = current(), want = cur === STREAM ? CLASSIC : STREAM, msg = want === STREAM ? TEXT.toStream : TEXT.toClassic;
        lsSet(KEY, want);
        if (window.BSStyle && fn(BSStyle, 'apply')) BSStyle.apply(want);
        if (want === STREAM && weak()) msg = TEXT.weak + '. ' + msg;
        btnSync();
        try { if (window.Lampa && Lampa.Controller && fn(Lampa.Controller, 'toggle')) Lampa.Controller.toggle('content'); } catch (e) { log('пульт', e && e.message); }
        try { if (window.Lampa && Lampa.Noty && fn(Lampa.Noty, 'show')) Lampa.Noty.show(msg); } catch (e) {}
        return want;
    }
    /** Кнопка в шапке Lampa (классический вид): один раз, как значки ядра (поиск, уведомления) — Head.addElement. */
    function btnMake() {
        if (S.btn || !btnOn() || !window.Lampa || !Lampa.Head || !fn(Lampa.Head, 'addElement') || typeof window.$ !== 'function') return S.btn;
        if (!document.getElementById(BTN_CSS_ID)) {
            var st = document.createElement('style');
            st.id = BTN_CSS_ID;
            st.type = 'text/css';
            st.appendChild(document.createTextNode(BTN_CSS));
            (document.head || document.body).appendChild(st);
        }
        var b = document.createElement('div'), t = document.createElement('span');
        b.className = 'head__action selector bs-look-btn hide';
        b.setAttribute('role', 'button');
        b.setAttribute('tabindex', '0');
        b.setAttribute('aria-label', TEXT.btnHint);
        b.setAttribute('title', TEXT.btnHint);
        b.innerHTML = BTN_ICON;
        t.className = 'bs-look-btn__t';
        t.textContent = TEXT.btn;
        b.appendChild(t);
        Lampa.Head.addElement($(b), function () { try { toggle(); } catch (e) { log('кнопка', e && e.message); } });
        S.btn = b;
        return b;
    }
    /** Видна ли кнопка шапки: включена в настройках, вид классический, открыта главная. И меню сверху «Стрима» — тоже. */
    function btnSync() {
        var a = null, show;
        try { a = Lampa.Activity.active(); } catch (e) {}
        show = btnOn() && current() !== STREAM && !!a && a.component === 'main';
        if (show) btnMake();
        if (S.btn) {
            $(S.btn).toggleClass('hide', !show);
            // кнопка была в фокусе и пропала (вид сменили, кнопку выключили) — фокус у шапки ядро поставит заново
            if (!show) $(S.btn).removeClass('focus');
        }
        try { if (window.BSStream && fn(BSStream, 'lookSync')) BSStream.lookSync(); } catch (e) {}
    }
    function btnStart() {
        if (!window.Lampa) return;
        if (Lampa.SettingsApi && fn(Lampa.SettingsApi, 'addParam') && !S.btnSet) {
            S.btnSet = true;
            Lampa.SettingsApi.addParam({
                component: 'bs_update',
                param: { name: BTN_KEY, type: 'trigger', 'default': true },
                field: { name: 'Кнопка смены вида', description: 'На главной: в классическом виде — «Стрим» в шапке справа, в «Стриме» — «Классический» в меню сверху' },
                onChange: function (v) { lsSet(BTN_KEY, String(v === true || v === 'true')); btnSync(); }
            });
        }
        if (!S.btnFollow && Lampa.Listener && fn(Lampa.Listener, 'follow')) {
            S.btnFollow = function (e) { if (e && e.type === 'start') { try { btnSync(); } catch (x) {} } };
            Lampa.Listener.follow('activity', S.btnFollow);
        }
        btnSync();
    }

    function start() {
        try { btnStart(); } catch (e) { log('кнопка вида', e && e.message); }
        if (asked() || S.done || S.open || S.timer) return;
        S.tries = 0;
        S.timer = setTimeout(attempt, TRY_MS);
    }

    /* ---------- до запуска Lampa: экран — первым ---------- */

    function unq(v) { return v && v.charAt(0) === '"' ? v.slice(1, -1) : v; }
    /** Lampa откроется не на главной? Ссылка на карточку (плитка ТВ — PAYLOAD, адрес — ?card= / ?component=) или
     *  «Стартовая страница» не «Главная». То же, что позже видно по start_deep_link и Activity.active(). */
    function notHome() {
        var sp = unq(lsGet('start_page')), q = '', d, i;
        if (sp && sp !== 'main') return true;
        try { q = String(window.location.search || ''); } catch (e) {}
        if (/[?&](card|component)=/.test(q)) return true;
        try {
            d = window.tizen.application.getCurrentApplication().getRequestedAppControl().appControl.data;
            for (i = 0; i < d.length; i++) if (d[i].key === 'PAYLOAD') return true;
        } catch (e) {}
        return false;
    }
    /** Спросить сейчас, до запуска Lampa? Только там, где её запускает loader.js и она ещё не начала. */
    function earlyNeed() {
        if (asked() || S.done || S.open) return false;
        if (window.Lampa || window.appready || window.start_deep_link) return false;
        if (!document.body || !fn(window, 'addEventListener')) return false;
        return !notHome();
    }
    function idle() {
        if (S.idle) { try { clearTimeout(S.idle); } catch (e) {} }
        S.idle = setTimeout(function () { S.idle = null; if (S.open) { log('нет ответа — вид прежний, спросим в следующий раз'); close(false, true); } }, IDLE);
    }
    function onKey(e) {
        if (!S.open || !e) return;
        if (!S.root || !S.root.parentNode) { close(false, true); return; }      // экрана на странице нет — клавиши не держим
        var c = e.keyCode || e.which || 0;
        try { e.preventDefault(); if (fn(e, 'stopImmediatePropagation')) e.stopImmediatePropagation(); else e.stopPropagation(); } catch (x) {}
        idle();
        S.last = c;
        try {
            if (KEYS.left.indexOf(c) >= 0) focus(STREAM);
            else if (KEYS.right.indexOf(c) >= 0) focus(CLASSIC);
            else if (KEYS.enter.indexOf(c) >= 0) choose(S.focus);
            else if (KEYS.back.indexOf(c) >= 0) close(false);
        } catch (x) { log('пульт', x && x.message); close(false, true); }
        if (S.open) S.last = 0;
    }
    function showEarly() {
        S.early = true;
        try {
            mount();
            grab();
            // update.js считает версию функций плохой, если Lampa не поднялась (bs_upd_try). Пока человек выбирает,
            // Lampa и не должна подниматься: выключил ТВ на этом экране — версия не виновата. Вернём при запуске.
            S.upd = lsGet('bs_upd_try');
            if (S.upd) { try { window.localStorage.removeItem('bs_upd_try'); } catch (e) {} }
            idle();
        } catch (e) { log('экран', e && e.message); close(false, true); }
    }
    /** Экран закрыт (или не получился) — отпустить запуск Lampa. */
    function release() {
        var go = S.go;
        S.early = false;
        S.go = null;
        ungrab();
        if (S.upd) { lsSet('bs_upd_try', S.upd); S.upd = null; }
        if (go) { try { go(); } catch (e) { log('запуск', e && e.message); } }
    }
    /** loader.js перед запуском Lampa: true — подождите, позовём go(), когда человек выберет. */
    function hold(go) {
        if (!S.open || !S.early) return false;
        if (!S.root || !S.root.parentNode) { close(false, true); return false; }     // экрана на странице нет — не держим
        S.go = go;
        return true;
    }

    /* Размеры — в vw (1vw = 19,2 px на 1920 и 12,8 px на 1280): текст не меньше 1.5vw = 28 / 19 px. Без flex gap, inset
     * и var() (Chromium 47). Рамка фокуса — светлый псевдоэлемент 4 px на #0B1326. */
    var CSS = [
        '.bs-look{position:fixed;left:0;top:0;width:100%;height:100%;z-index:9000;background:#0B1326;color:#fff;overflow:hidden;font-family:inherit}',
        '.bs-look__box{position:absolute;left:5%;right:5%;top:50%;text-align:center;-webkit-transform:translateY(-50%);transform:translateY(-50%)}',
        '.bs-look__title{font-size:3.33vw;font-weight:800;line-height:1.15;margin-bottom:.9vw}',
        '.bs-look__sub{font-size:1.67vw;color:#A9B3CB;line-height:1.3;margin-bottom:3vw}',
        '.bs-look__row{white-space:nowrap;font-size:0}',
        '.bs-look__card{display:inline-block;vertical-align:top;position:relative;width:37.5vw;margin:0 2.08vw;padding:1.46vw;border-radius:.83vw;background:#17213D;text-align:left;white-space:normal;opacity:.72;cursor:pointer;-webkit-box-sizing:border-box;box-sizing:border-box;-webkit-transition:opacity .16s,-webkit-transform .16s cubic-bezier(.2,.8,.2,1);transition:opacity .16s,transform .16s cubic-bezier(.2,.8,.2,1)}',
        // вид D (как карточка в Google TV): в фокусе рост 1.1 и светлая рамка 4 px — слой, проявляется
        // прозрачностью; без свечения и без галочки. Солнце — только значок «новый»
        '.bs-look__card.focus{opacity:1;-webkit-transform:scale(1.1);transform:scale(1.1)}',
        '.bs-look__card:after{content:"";position:absolute;left:-4px;top:-4px;right:-4px;bottom:-4px;border:4px solid #F3F5FA;border-radius:1.09vw;pointer-events:none;opacity:0;-webkit-transition:opacity .16s;transition:opacity .16s}',
        '.bs-look__card.focus:after{opacity:1}',
        'body.bs-stream-lite .bs-look__card,body.bs-stream-lite .bs-look__card:after{-webkit-transition:none;transition:none}',
        '.bs-look__pic{position:relative;height:0;padding-top:56.25%;border-radius:.5vw;overflow:hidden;margin-bottom:1.35vw;background:#0B1326}',
        '.bs-look__img{position:absolute;left:0;top:0;width:100%;height:100%;opacity:0}',
        '.bs-look__img--ok{opacity:1}',
        '.bs-look__name{font-size:2.29vw;font-weight:800;line-height:1.2;margin-bottom:.5vw}',
        '.bs-look__tag{display:inline-block;vertical-align:middle;margin-left:.75vw;padding:.1vw .65vw;border-radius:6px;background:#FFB547;color:#0B1326;font-size:1.5vw;font-weight:700;line-height:1.3}',
        '.bs-look__descr{font-size:1.56vw;color:#A9B3CB;line-height:1.35;min-height:4.3vw}',
        '.bs-look__hint{font-size:1.5vw;color:#A9B3CB;line-height:1.3;margin-top:2.8vw}',
        '.bs-look__foot{font-size:1.5vw;color:#A9B3CB;line-height:1.3;margin-top:2.8vw}',
        '.bs-look__hint+.bs-look__foot{margin-top:.8vw}',
        /* запасной рисунок вида под картинкой */
        '.bs-look__mock{position:absolute;left:0;top:0;width:100%;height:100%}',
        '.bs-look__mock--stream{background:#1c2c52}',
        '.bs-look__mock--lampa{background:#26345A}',
        '.bs-look__m-title{position:absolute;left:6%;top:22%;width:38%;height:10%;border-radius:4px;background:#fff}',
        '.bs-look__m-btn{position:absolute;left:6%;top:42%;width:22%;height:11%;border-radius:4px;background:#fff;opacity:.85}',
        '.bs-look__m-tile{position:absolute;bottom:6%;width:17%;height:24%;border-radius:4px;background:#4a5f96}',
        '.bs-look__m-tile--0{left:6%}.bs-look__m-tile--1{left:25%}.bs-look__m-tile--2{left:44%}.bs-look__m-tile--3{left:63%}.bs-look__m-tile--4{left:82%}',
        '.bs-look__m-menu{position:absolute;left:0;top:0;width:7%;height:100%;background:#151515}',
        '.bs-look__m-post{position:absolute;top:14%;width:13%;height:52%;border-radius:4px;background:#4a4a4a}',
        '.bs-look__m-post--0{left:11%}.bs-look__m-post--1{left:26%}.bs-look__m-post--2{left:41%}.bs-look__m-post--3{left:56%}.bs-look__m-post--4{left:71%}.bs-look__m-post--5{left:86%}',
        /* телефон в портрете (Android-плагин, браузер): карточки друг под другом */
        '@media (orientation:portrait){.bs-look__title{font-size:6.4vw}.bs-look__sub{font-size:3.6vw;margin-bottom:4vw}.bs-look__row{white-space:normal}',
        '.bs-look__card{display:block;width:auto;margin:0 0 4.5vw;padding:2.6vw}.bs-look__card.focus{-webkit-transform:none;transform:none}.bs-look__card:after{left:-.8vw;top:-.8vw;right:-.8vw;bottom:-.8vw;border-width:.8vw}.bs-look__name{font-size:5vw}.bs-look__tag{font-size:3.4vw}',
        '.bs-look__descr{font-size:3.6vw;min-height:0}.bs-look__hint,.bs-look__foot{font-size:3.4vw}}'
    ].join('\n');

    /* кнопка в шапке: как .head__action.watch-history__filter ядра — «таблетка» со значком и словом; слово 1.4em шапки —
     * не мельче 28 px на 1920 и 19 px на 1280; на телефоне (true--mobile) высота ядра 3em ≥ 44 px */
    var BTN_CSS = [
        '.head__action.bs-look-btn{width:auto;padding:0 .9em 0 .75em;border-radius:2em;display:-webkit-box;display:-webkit-flex;display:flex;-webkit-box-align:center;-webkit-align-items:center;align-items:center;white-space:nowrap}',
        '.head__action.bs-look-btn svg{width:1.5em;height:1.5em;-webkit-flex-shrink:0;flex-shrink:0;margin-right:.45em}',
        '.head__action.bs-look-btn .bs-look-btn__t{font-size:1.4em;font-weight:600;line-height:1}',
        'body.true--mobile .head__action.bs-look-btn{width:auto;min-height:44px;min-width:44px}'
    ].join('\n');

    try { if (earlyNeed()) showEarly(); } catch (e) { log('первым', e && e.message); try { close(false, true); } catch (x) {} }

    return { start: start, show: show, hold: hold, toggle: toggle, btnOn: btnOn, _btnSync: btnSync, _btnCss: function () { return BTN_CSS; }, _early: function () { return S.early; }, _key: onKey, _notHome: notHome, _state: S, _verdict: verdict, _attempt: attempt, _choose: choose, _close: close, _focus: focus,
        _firstFocus: firstFocus, _sources: sources, _css: function () { return CSS; }, _old: function () { return OLD_USER; } };
})();
