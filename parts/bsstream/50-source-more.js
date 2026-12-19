//!part Часть 6 из 9 файла src/bsstream.js (строки 2182–2503 при разделении): «Источник» (выбор источника сериала), «Подробнее».
//!part Правьте здесь, не в src/bsstream.js; затем соберите: python tools/join.py (сверка: --check).
//!part Общие имена (S, помощники, константы) — в 00-core.js. Строки //!part в склейку не попадают.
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

