//!part Часть 5 из 9 файла src/bsstream.js (строки 1783–2181 при разделении): карточка фильма / сериала, сериал на карточке.
//!part Правьте здесь, не в src/bsstream.js; затем соберите: python tools/join.py (сверка: --check).
//!part Общие имена (S, помощники, константы) — в 00-core.js. Строки //!part в склейку не попадают.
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
