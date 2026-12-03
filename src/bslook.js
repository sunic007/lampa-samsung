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
 *  решаем сразу при загрузке этого файла (дешёвая проверка localStorage) и рисуем экран. Раньше экран ждал готовую
 *  главную и выскакивал поверх неё через ~2 с. Lampa при этом НЕ ждёт выбора: она грузится и запускается ЗА экраном
 *  (слой непрозрачный, клавиши до неё не доходят — свой слушатель keydown: ← → ОК «Назад»). Раньше запуск ждал выбора,
 *  и после ОК человек ещё ~5,5 с (слабый ТВ) смотрел на заставку. После ОК: Lampa ещё на заставке — вид записан, главная
 *  сразу строится в нём; главная уже есть — слой держим, пока она не нарисована в выбранном виде (перестройка идёт за
 *  слоем, не дольше DRAWN_MS), и растворяем за FADE_MS. Главная «не того вида» не видна ни на кадр. Страховка: человек
 *  не отвечает EARLY_IDLE мс — слой уходит, вид прежний, спросим в следующий раз. Там, где Lampa уже запущена, когда
 *  приходят наши модули (плагин Android, MSX), — start() после готовности, пульт через Lampa.Controller; после выбора
 *  слой так же ждёт новую главную и растворяется.
 *
 *  Как сделано. Поздний путь — только Lampa.Controller (пульт на любой платформе: Samsung, Android, MSX, браузер), свой слой в body,
 *  без setInterval и MutationObserver. Выбор записываем в bs_home_style и применяем тем же путём, что пункт настроек:
 *  BSStyle.apply() — главная перестраивается, как только пульт вернулся к ней. «Классический» не меняет «Кинозал»,
 *  «Подборки» и «Витрину», если человек уже выбрал один из них, — только выключает «Стрим».
 *  Картинки (640×360, свои макеты с кадрами фильмов Blender Foundation, CC BY) лежат в пакете (img/look-*.jpg); ТВ,
 *  обновившийся с GitHub без нового пакета, Android, MSX и браузер берут их с jsDelivr → sunic.stream/gh. Ниоткуда не
 *  пришли — под картинкой простой рисунок вида из CSS, экран работает и без сети.
 *
 *  Всё здесь — свой код (MIT).
 */
var BSLook = (function () {
    var KEY = 'bs_home_style', ASKED = 'bs_look_asked', CTRL = 'bs_look', CSS_ID = 'bs-look-css', ROOT_ID = 'bs-look';
    var STREAM = 'stream', CLASSIC = 'lampa';
    var HOME_CTRL = ['content', 'head', 'menu', 'items_line', 'bs_home_panel', 'bs_stream_bill'];
    var TRY_MS = 700, TRY_MAX = 28;
    var EARLY_IDLE = 90000;      // экран первым: столько ждём ответа без единого нажатия, потом убираем экран (вид прежний)
    var FADE_MS = 220;           // слой растворяется (opacity), а не пропадает одним кадром
    var DRAWN_MS = 3000, POLL_MS = 100, UP_MS = 5000;    // после выбора ждём главную в выбранном виде за слоем — не дольше DRAWN_MS
    var KEYS = { left: [37, 4], right: [39, 5], enter: [13, 29443, 117, 65385], back: [8, 27, 461, 10009, 88] };   // как в Lampa
    var MIRRORS = ['https://cdn.jsdelivr.net/gh/', 'https://fastly.jsdelivr.net/gh/', 'https://gcore.jsdelivr.net/gh/', 'https://sunic.stream/gh/'];
    var TEXT = {
        title: 'Как показывать Lampa?',
        sub: 'Выберите вид. Поменять можно в любой момент: Sunic Apps → Интерфейс',
        foot: '← → выбрать · ОК — готово',
        weak: 'Для этого ТВ легче классический',
        stream: ['Стрим', 'Как в онлайн-кинотеатрах: большая обложка, ряды, «Мои сервисы», продолжить с места'],
        classic: ['Классический', 'Привычная Lampa: меню слева, ряды постеров. Легче для старых ТВ'],
        tag: 'новый'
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
        early: false, idle: null, key: null, upd: null, closing: false, waitT: null, fadeT: null, up: null, upT: null, down: false };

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
        pic.appendChild(el('bs-look__check'));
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

    function show() {
        var L = window.Lampa, c = null;
        if (S.open || asked()) return;
        try { c = fn(L.Controller, 'enabled') ? L.Controller.enabled() : null; } catch (e) {}
        S.prev = (c && c.name) || 'content';
        mount();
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
    }

    /* ---------- уход экрана: дождаться главной в выбранном виде и раствориться ---------- */

    function q(sel, root) { try { return (root || document).querySelector(sel); } catch (e) { return null; } }
    /** У Lampa уже есть экран (главная строится или построена)? Нет — под слоем её заставка, ждать нечего. */
    function started() { return !!q('.activity'); }
    /** Главная нарисована в выбранном виде: есть карточки, и это «Стрим» ровно тогда, когда выбран он. */
    function drawn() {
        var a = q('.activity--active');
        if (!a || !q('.card', a)) return false;
        return (current() === STREAM) === !!q('.bs-sh', a);
    }
    /* Клавиши, пока слой на экране, до Lampa не доходят — ни keydown, ни keyup: ОК ядро выполняет на keyup (Keypad),
     * иначе ОК на нашей карточке открыл бы фильм на главной под слоем. Слушатели стоят раньше слушателей ядра (модуль
     * загружен до него), в фазе перехвата. Слой ушёл, а клавишу ещё держат — её keyup тоже наш (не дольше UP_MS). */
    function swallow() {
        if (S.key || !fn(window, 'addEventListener')) return;
        S.key = onKey;
        window.addEventListener('keydown', S.key, true);
        if (!S.up) { S.up = onUp; window.addEventListener('keyup', S.up, true); }
    }
    function unup() {
        if (S.upT) { try { clearTimeout(S.upT); } catch (e) {} S.upT = null; }
        if (S.up) { try { window.removeEventListener('keyup', S.up, true); } catch (e) {} S.up = null; }
        S.down = false;
    }
    function unkey() {
        if (S.key) { try { window.removeEventListener('keydown', S.key, true); } catch (e) {} S.key = null; }
        if (S.down && S.up) S.upT = setTimeout(function () { S.upT = null; unup(); }, UP_MS); else unup();
    }
    function onUp(e) {
        try { e.preventDefault(); if (fn(e, 'stopImmediatePropagation')) e.stopImmediatePropagation(); else e.stopPropagation(); } catch (x) {}
        S.down = false;
        if (!S.key) unup();                                      // слой уже ушёл — это был keyup клавиши, нажатой на нём
    }
    function gone() {
        if (S.fadeT) { try { clearTimeout(S.fadeT); } catch (e) {} S.fadeT = null; }
        if (S.waitT) { try { clearTimeout(S.waitT); } catch (e) {} S.waitT = null; }
        S.closing = false;
        S.early = false;
        unkey();
        try { removeEl(ROOT_ID); removeEl(CSS_ID); } catch (e) {}
        S.root = null;
        S.cards = {};
    }
    function fade() {
        S.waitT = null;
        if (!S.root || !S.root.parentNode) return gone();
        try { S.root.className = 'bs-look bs-look--out'; } catch (e) { return gone(); }
        S.fadeT = setTimeout(gone, FADE_MS + 40);                // по таймеру, не по transitionend: слой уйдёт и без анимации
    }
    /** Слой остаётся (клавиши глотаем), пока главная не готова, потом растворяется. wait — есть чего ждать. */
    function leave(wait) {
        var left = Math.ceil(DRAWN_MS / POLL_MS);
        S.closing = true;
        swallow();
        var step = function () {
            S.waitT = null;
            var ok = true;
            try { ok = !wait || drawn() || --left <= 0; } catch (e) { ok = true; }
            if (ok) fade(); else S.waitT = setTimeout(step, POLL_MS);
        };
        try { step(); } catch (e) { gone(); }
    }

    /** Закрыть: вопрос задан (больше не спрашиваем), пульт — туда, где был. changed — вид поменяли. */
    function close(changed, silent) {
        var was = S.open, early = S.early, c = null;
        if (S.closing) return;
        S.open = false;
        S.done = true;
        if (S.timer) { try { clearTimeout(S.timer); } catch (e) {} S.timer = null; }
        if (S.idle) { try { clearTimeout(S.idle); } catch (e) {} S.idle = null; }
        if (S.upd) { lsSet('bs_upd_try', S.upd); S.upd = null; }
        if (was && !silent) lsSet(ASKED, '1');
        if (!was) return gone();
        if (early) {
            // Lampa запускается за слоем сама. Главная уже есть, а вид сменили — пульт главной: BSStyle перестроит её
            // (тот же путь, что после настроек). Поверх главной окно — не трогаем, перестроится, когда его закроют.
            try {
                if (changed && started() && window.Lampa && Lampa.Controller) {
                    c = fn(Lampa.Controller, 'enabled') ? Lampa.Controller.enabled() : null;
                    if (c && c.name && HOME_CTRL.indexOf(c.name) >= 0) Lampa.Controller.toggle('content');
                }
            } catch (e) { log('пульт', e && e.message); }
        } else {
            try { Lampa.Controller.toggle(changed ? 'content' : S.prev); } catch (e) { log('пульт', e && e.message); }
        }
        leave(started());
    }

    /** ОК на карточке. «Классический» при «Кинозале»/«Подборках»/«Витрине» ничего не меняет. */
    function choose(kind) {
        var cur = current(), want = kind === STREAM ? STREAM : (cur === STREAM ? CLASSIC : cur), changed = want !== cur, L = window.Lampa;
        if (!S.open) return;
        if (changed) {
            lsSet(KEY, want);
            try {
                if (S.early && !(L && L.Listener && L.Controller)) {
                    // Lampa ещё не поднялась: записали — и главная сразу строится в выбранном виде. BSStyle решал, ждать ли
                    // ему главную, при загрузке своего файла (до выбора) — просим решить заново.
                    if (window.BSStyle && fn(BSStyle, 'arm')) BSStyle.arm();
                }
                // Lampa уже работает (за слоем или поздний путь): тот же путь, что у пункта «Стиль главной» — главная
                // перестроится, когда пульт вернётся к ней (close)
                else if (window.BSStyle && fn(BSStyle, 'apply')) BSStyle.apply(want);
            } catch (e) { log('применить', e && e.message); }
        }
        close(changed);
    }

    function start() {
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
        S.idle = setTimeout(function () { S.idle = null; if (S.open && S.early) { log('нет ответа — вид прежний'); close(false, true); } }, EARLY_IDLE);
    }
    function onKey(e) {
        if (!e || !(S.closing || (S.open && S.early))) return;
        var c = e.keyCode || e.which || 0;
        try { e.preventDefault(); if (fn(e, 'stopImmediatePropagation')) e.stopImmediatePropagation(); else e.stopPropagation(); } catch (x) {}
        S.down = true;
        if (S.closing) return;                                   // слой уходит: клавишу глотаем (главная под слоем её не получит)
        idle();
        try {
            if (KEYS.left.indexOf(c) >= 0) focus(STREAM);
            else if (KEYS.right.indexOf(c) >= 0) focus(CLASSIC);
            else if (KEYS.enter.indexOf(c) >= 0) choose(S.focus);
            else if (KEYS.back.indexOf(c) >= 0) close(false);
        } catch (x) { log('пульт', x && x.message); close(false, true); }
    }
    function showEarly() {
        S.early = true;
        try {
            mount();
            swallow();
            // update.js считает версию функций плохой, если Lampa не поднялась (bs_upd_try). Экран нарисован раньше, чем
            // loader.js запускает Lampa: выключил ТВ в этот миг — версия не виновата. Вернём, когда Lampa пойдёт (hold).
            S.upd = lsGet('bs_upd_try');
            if (S.upd) { try { window.localStorage.removeItem('bs_upd_try'); } catch (e) {} }
            idle();
        } catch (e) { log('экран', e && e.message); close(false, true); }
    }
    /** loader.js перед запуском Lampa. Всегда false — запуск не держим: Lampa грузится и стартует за слоем (он
     *  непрозрачный, клавиши у нас), после ОК человек не ждёт весь запуск на заставке. Экрана на странице нет — убираем
     *  и свой слушатель клавиш, иначе пульт остался бы у невидимого экрана. */
    function hold() {
        if (!S.open || !S.early) return false;
        if (S.upd) { lsSet('bs_upd_try', S.upd); S.upd = null; }
        if (!S.root || !S.root.parentNode) close(false, true);
        return false;
    }

    /* Размеры — в vw (1vw = 19,2 px на 1920 и 12,8 px на 1280): текст не меньше 1.5vw = 28 / 19 px. Без flex gap, inset
     * и var() (Chromium 47); меняется только opacity (фокус — 160 мс кривой «Стрима», уход слоя — FADE_MS). Рамка фокуса — псевдоэлемент 5 px,
     * янтарь #FFB547 на #0B1326, проявляется прозрачностью; галочка — тоже (не display). */
    var CSS = [
        '.bs-look{position:fixed;left:0;top:0;width:100%;height:100%;z-index:9000;background:#0B1326;color:#fff;overflow:hidden;font-family:inherit}',
        '.bs-look--out{opacity:0;pointer-events:none;-webkit-transition:opacity .22s;transition:opacity .22s}',
        'body.bs-stream-lite .bs-look--out,body.no--animation .bs-look--out{-webkit-transition:none;transition:none}',
        '.bs-look__box{position:absolute;left:5%;right:5%;top:50%;text-align:center;-webkit-transform:translateY(-50%);transform:translateY(-50%)}',
        '.bs-look__title{font-size:3.33vw;font-weight:800;line-height:1.15;margin-bottom:.9vw}',
        '.bs-look__sub{font-size:1.67vw;color:#aab4c8;line-height:1.3;margin-bottom:2.6vw}',
        '.bs-look__row{white-space:nowrap;font-size:0}',
        '.bs-look__card{display:inline-block;vertical-align:top;position:relative;width:37.5vw;margin:0 2.08vw;padding:1.46vw;border-radius:14px;background:#141f38;text-align:left;white-space:normal;opacity:.72;cursor:pointer;-webkit-box-sizing:border-box;box-sizing:border-box;-webkit-transition:opacity .16s cubic-bezier(.2,.8,.2,1);transition:opacity .16s cubic-bezier(.2,.8,.2,1)}',
        '.bs-look__card.focus{opacity:1}',
        '.bs-look__card:after{content:"";position:absolute;left:-10px;top:-10px;right:-10px;bottom:-10px;border:5px solid #FFB547;border-radius:20px;pointer-events:none;opacity:0;-webkit-transition:opacity .16s cubic-bezier(.2,.8,.2,1);transition:opacity .16s cubic-bezier(.2,.8,.2,1)}',
        '.bs-look__card.focus:after{opacity:1}',
        '.bs-look__pic{position:relative;height:0;padding-top:56.25%;border-radius:10px;overflow:hidden;margin-bottom:1.35vw;background:#0d1730}',
        '.bs-look__img{position:absolute;left:0;top:0;width:100%;height:100%;opacity:0;-webkit-transition:opacity .2s;transition:opacity .2s}',
        '.bs-look__img--ok{opacity:1}',
        '.bs-look__check{opacity:0;-webkit-transition:opacity .16s cubic-bezier(.2,.8,.2,1);transition:opacity .16s cubic-bezier(.2,.8,.2,1);position:absolute;right:2.4%;top:4%;width:2.9vw;height:2.9vw;border-radius:50%;background:#FFB547}',
        '.bs-look__card.focus .bs-look__check{opacity:1}',
        'body.bs-stream-lite .bs-look__card,body.bs-stream-lite .bs-look__card:after,body.bs-stream-lite .bs-look__check,body.bs-stream-lite .bs-look__img{-webkit-transition:none;transition:none}',
        '.bs-look__check:after{content:"";position:absolute;left:36%;top:18%;width:22%;height:46%;border:solid #0B1326;border-width:0 .32vw .32vw 0;-webkit-transform:rotate(45deg);transform:rotate(45deg)}',
        '.bs-look__name{font-size:2.29vw;font-weight:800;line-height:1.2;margin-bottom:.5vw}',
        '.bs-look__tag{display:inline-block;vertical-align:middle;margin-left:.75vw;padding:.1vw .65vw;border-radius:6px;background:#FFB547;color:#0B1326;font-size:1.5vw;font-weight:700;line-height:1.3}',
        '.bs-look__descr{font-size:1.56vw;color:#aab4c8;line-height:1.35;min-height:4.3vw}',
        '.bs-look__hint{font-size:1.5vw;color:#FFB547;line-height:1.3;margin-top:1.5vw}',
        '.bs-look__foot{font-size:1.5vw;color:#9aa5bb;line-height:1.3;margin-top:1.6vw}',
        /* запасной рисунок вида под картинкой */
        '.bs-look__mock{position:absolute;left:0;top:0;width:100%;height:100%}',
        '.bs-look__mock--stream{background:#1c2c52}',
        '.bs-look__mock--lampa{background:#1d1d1d}',
        '.bs-look__m-title{position:absolute;left:6%;top:22%;width:38%;height:10%;border-radius:4px;background:#fff}',
        '.bs-look__m-btn{position:absolute;left:6%;top:42%;width:22%;height:11%;border-radius:4px;background:#fff;opacity:.85}',
        '.bs-look__m-tile{position:absolute;bottom:6%;width:17%;height:24%;border-radius:4px;background:#4a5f96}',
        '.bs-look__m-tile--0{left:6%}.bs-look__m-tile--1{left:25%}.bs-look__m-tile--2{left:44%}.bs-look__m-tile--3{left:63%}.bs-look__m-tile--4{left:82%}',
        '.bs-look__m-menu{position:absolute;left:0;top:0;width:7%;height:100%;background:#151515}',
        '.bs-look__m-post{position:absolute;top:14%;width:13%;height:52%;border-radius:4px;background:#4a4a4a}',
        '.bs-look__m-post--0{left:11%}.bs-look__m-post--1{left:26%}.bs-look__m-post--2{left:41%}.bs-look__m-post--3{left:56%}.bs-look__m-post--4{left:71%}.bs-look__m-post--5{left:86%}',
        /* телефон в портрете (Android-плагин, браузер): карточки друг под другом */
        '@media (orientation:portrait){.bs-look__title{font-size:6.4vw}.bs-look__sub{font-size:3.6vw;margin-bottom:4vw}.bs-look__row{white-space:normal}',
        '.bs-look__card{display:block;width:auto;margin:0 0 4.5vw;padding:2.6vw}.bs-look__name{font-size:5vw}.bs-look__tag{font-size:3.4vw}',
        '.bs-look__descr{font-size:3.6vw;min-height:0}.bs-look__hint,.bs-look__foot{font-size:3.4vw}.bs-look__check{width:7vw;height:7vw}.bs-look__check:after{border-width:0 .8vw .8vw 0}}'
    ].join('\n');

    try { if (earlyNeed()) showEarly(); } catch (e) { log('первым', e && e.message); try { close(false, true); } catch (x) {} }

    return { start: start, show: show, hold: hold, _early: function () { return S.early; }, _key: onKey, _notHome: notHome, _state: S, _verdict: verdict, _attempt: attempt, _choose: choose, _close: close, _focus: focus,
        _firstFocus: firstFocus, _sources: sources, _css: function () { return CSS; }, _old: function () { return OLD_USER; } };
})();
