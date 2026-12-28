//!part Окно рядов главной «Стрима» на ТВ. Создание и уничтожение карточек остаются у ядра и плагинов.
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
