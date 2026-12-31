//!part Часть 4 из 9 файла src/bsstream.js (строки 1173–1782 при разделении): свои экраны, главная, прочие экраны в виде «Стрима», homeModule.
//!part Правьте здесь, не в src/bsstream.js; затем соберите: python tools/join.py (сверка: --check).
//!part Общие имена (S, помощники, константы) — в 00-core.js. Строки //!part в склейку не попадают.
    /* ---------- свои экраны ---------- */

    function registerAll() {
        var L = Lampa;
        if (L.Component && fn(L.Component, 'add')) {
            L.Component.add(C_SEARCH, SearchScreen);
            L.Component.add(C_EPS, EpisodesScreen);
            L.Component.add(C_SRC, SourceScreen);
            L.Component.add(C_KAR, KaraokeScreen);
            L.Component.add(C_QZ, QuizComp);                         // «Викторина» (78-quiz.js): где её не видно — первым экраном не открывается
            L.Component.add(C_LT, LotoComp);                         // «Лото» (79-loto.js): выключено или телефон/планшет — первым экраном не открывается
            if (ytAvail()) L.Component.add(C_YT, YoutubeScreen);     // «YouTube» с переводом — только на ТВ Samsung
        }
        if (L.Api && L.Api.sources && !L.Api.sources[NP]) L.Api.sources[NP] = npSource();
        if (L.Api && L.Api.sources && !L.Api.sources[SVC_SRC]) L.Api.sources[SVC_SRC] = svcSource();
        topAllSrc();                                       // весь «Топ 10» (31-home-window.js) — и для экрана из истории Lampa
    }
    /** Экран «Викторина» для ядра (bs_quiz). Где её не видно (quizGate, 20-data-services.js: пакет старее 2.4.99, браузер, MSX,
     *  Android), ядро всё равно может открыть её первым экраном запуска: «последнее место» (стартовая страница «последняя») или
     *  ссылка ?component=bs_quiz (в браузере ядро само пишет экран в адрес). Тогда вместо игры — пустой экран, который сразу
     *  уводит на главную «Стрима» (goHome — как «Назад» из восстановленной «Викторины», quizLeave): ни службы, ни quiz.json,
     *  ни QR. Ядро создаёт экран раньше, чем кладёт его в историю (push$3: create$4, потом activities.push): пустая история —
     *  первый экран запуска. С экрана (quizOpen; проверки BSStream._quiz.open()) — настоящая игра, как раньше. */
    function QuizComp(object) {
        var n = 1, html, gone = false;
        try { n = (Lampa.Activity.all() || []).length; } catch (e) { n = 1; }
        if (n > 0 || quizGate()) return new QuizScreen(object);
        html = div('bs-qz-away');
        this.create = function () { return this.render(); };
        this.render = function (js) { return js ? html : $(html); };
        // после того как ядро допишет этот экран (start, адрес) — заменить его главной; уже убран — ничего
        this.start = function () { setTimeout(function () { if (gone) return; try { goHome(); } catch (e) { log('викторина: на главную', e && e.message); } }, 0); };
        this.pause = function () {};
        this.stop = function () {};
        this.destroy = function () { gone = true; if (html.parentNode) html.parentNode.removeChild(html); };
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
                if (key === 'tab:mine' || on || svcIsSection(to[0]) || key === 'sub:quiz' || key === 'sub:loto') return;   // раздел Lampa, «Викторина» и «Лото» открываются только по ОК
                // экран меняет только ОК (владелец 2026-12-05: «не переключать, пока не нажал ОК»); фокус, простоявший
                // SVC_PRE мс, только загружает её ряды и кадр заранее — по ОК смена быстрее
                h.preT = setTimeout(pre, SVC_PRE);
            }).on('hover:enter', function () {
                // главную уже перестраивают, а фокус ушёл дальше (tabStep: S.tabsFocus) — ОК на ту вкладку, где фокус теперь,
                // а не на прежнюю в фокусе (на ней смена уже идёт); капсула прежней главной и «＋ Мои сервисы» — не трогаем
                var f = h.dead ? S.tabsFocus || '' : '';
                if (f && f !== key && f.indexOf('tab:') === 0 && f !== 'tab:mine') return svcGo(f.slice(4), '', f);
                if (key === 'tab:mine') return svcPick();
                if (key === 'sub:quiz') return quizOpen();
                if (key === 'sub:loto') return lotoOpen();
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

