//!part Часть 8 из 9 файла src/bsstream.js (строки 3014–3609 при разделении): SearchScreen целиком.
//!part Правьте здесь, не в src/bsstream.js; затем соберите: python tools/join.py (сверка: --check).
//!part Общие имена (S, помощники, константы) — в 00-core.js. Строки //!part в склейку не попадают.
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

