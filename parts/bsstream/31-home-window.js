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
        var measure = typeof window.ResizeObserver === 'function' ? new window.ResizeObserver(function (entries) {
            entries.forEach(function (entry) {
                if (!entry.contentRect.height) return;
                var node = entry.target, oldHeight = node.bsRowHeight;
                node.bsRowSize = dimensions(node, false);
                if (oldHeight && node.bsRowHeight !== oldHeight) laterRows();
            });
        }) : null;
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
                    var sample = '', sizes = [], i, it, changed = false;
                    for (i = first; i < Math.min(items.length, end); i++) {
                        it = items[i];
                        if (!it.bsSlot && (i < lo || i >= hi)) sizes[i] = dimensions(it.render(true), true);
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
                        Navigator.setCollection(Array.prototype.slice.call(line.scroll.render(true).querySelectorAll('.selector')));
                        Navigator.focused(line.last);
                    }
                    // Ядро повторно измеряет даже уже загруженные плитки при обходе всего ряда.
                    for (i = lo; i < hi; i++) {
                        var el = items[i] && items[i].render(true);
                        if (el && (!el.called_visible || el.visibility === 'hidden')) Lampa.Layer.visible(el);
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
                onlyScroll: function () {
                    // Выполняем штатные обработчики плагинов, в том числе добавление кнопки «Ещё».
                    soon();
                    line.components.forEach(function (m) { if (m !== modules.Items && fn(m, 'onScroll')) m.onScroll.call(line); });
                },
                onDestroy: function () { gone = true; }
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
                laterRows();
                frame(function () {
                    if (dead) return;
                    var line = comp.items[comp.active];
                    if (line && line.last && line.scroll && comp.html.offsetWidth)
                        line.scroll.immediate(line.last, !line.params.items.align_left);
                });
            },
            onInsertLines: laterRows,
            onDestroy: function () { dead = true; lastCenter = null; activity = null; if (measure) measure.disconnect(); }
        });
    }
