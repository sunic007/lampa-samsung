//!part Часть 7 из 9 файла src/bsstream.js (строки 2504–3013 при разделении): «Эпизоды», клавиатура поиска, недавние запросы, источники и вкладки поиска.
//!part Правьте здесь, не в src/bsstream.js; затем соберите: python tools/join.py (сверка: --check).
//!part Общие имена (S, помощники, константы) — в 00-core.js. Строки //!part в склейку не попадают.
    /* ---------- «Эпизоды»: сезоны слева, серии справа ---------- */

    /* ОК на серии — та самая серия. Источник выбирает Sunic Apps («Смотреть», rule 22). Источники на Lampac (Skaz, Z01)
     * открывают сезон из своей памяти сезона (seasonMemory, как bsfix.js при смене источника) и сами включают серию из
     * lampac_continue_episode в объекте экрана (как bscontinue.js). Ставим оба, когда экран источника этого сериала
     * создаётся (событие ядра 'activity' init) — до первого запроса списка. Источник без памяти сезона — экран как
     * обычно, серию выбирает человек. Ушли с карточки и её источников или прошло 90 с — больше не навязываем. */
    var EP_MS = 90000;
    /** chosen — серию выбрал человек («Все серии», «Источник»): главная кнопка карточки включит её, а не свой план;
     *  src — источник, выбранный на экране «Источник». */
    function episodeWant(c, s, e, chosen, src) { S.ep = { id: c.id, s: s, e: e, until: Date.now() + EP_MS, at: Date.now(), chosen: !!chosen, src: src || '' }; }
    function idOf(o) { return o && ((o.movie && o.movie.id) || (o.card && o.card.id) || (o.component === 'full' && o.id)); }
    /** Человек всё ещё на карточке этого сериала или его источниках (поиск источника бывает дольше 90 с) — срок продлеваем. */
    function episodeAlive(w) {
        var a = null;
        try { a = Lampa.Activity.active(); } catch (x) {}
        if (idOf(a) == w.id) w.until = Date.now() + EP_MS;
        return Date.now() <= w.until;
    }
    function episodeSeed(o) {
        try {
            var w = S.ep, c = o && o.activity && o.activity.component;
            if (!w || !o || !o.movie || o.movie.id != w.id) return;
            if (!episodeAlive(w)) { S.ep = null; return; }
            if (!c || !fn(c, 'seasonMemory')) return;
            c.seasonMemory(w.s);
            o.lampac_continue_episode = w.e;
            log('серия', 'S' + w.s + ' E' + w.e);
            if (w.told) return;
            w.told = true;                                     // как bscontinue.js; его «Продолжаю: …» здесь не о той серии
            var t = 'Включаю: сезон ' + w.s + ', серия ' + w.e;
            if (window.BSSkaz && fn(BSSkaz, 'toast')) BSSkaz.toast(t, 3000); else Lampa.Noty.show(t);
        } catch (x) { log('серия', x && x.message); }
    }
    function episodeLeft(o) {
        var w = S.ep;
        if (!w) return;
        if (idOf(o) != w.id || Date.now() > w.until) S.ep = null;
        else w.until = Date.now() + EP_MS;                  // всё на карточке или источниках этого сериала
    }

    /** Отступ от низа экрана для строки в фокусе: безопасная зона ТВ (~5% высоты) и место для рамки и роста строки. */
    function seBottomPad(view) { return Math.max(20, Math.round((+view || 0) * 0.05) + 12); }
    function EpisodesScreen(object) {
        var self = this, card = object.card || {}, html = div('bs-se bs-se--eps'), left = div('bs-se__left', html), right = div('bs-se__right', html);
        var list = div('bs-se__list', right), seasons = [], cur = -1, timer = 0, dead = false, last = null, chosen = null, lastSeason = null, here = null, shift = 0;
        /* На какую серию поставить фокус, когда серии сезона загрузятся: goEp — номер серии (план просмотра) или -1 (первая:
         * «вправо», нажатое до загрузки), goFor — номер сезона в списке, для которого это задумано, loading — какой сезон
         * сейчас грузится. Ревью 2.4.22: цель не была привязана к сезону — ушёл на другой сезон во время загрузки, и фокус
         * прыгал на серию с тем же номером чужого сезона; пустой сезон оставлял -1 навсегда; ушёл на «Источник ▾» — фокус
         * отбирали. Теперь: только для своего сезона и пока фокус на его кнопке (или нигде); фокус на любой другой кнопке
         * слева цель отменяет. */
        var goEp = 0, goFor = -1, loading = -1;
        function goDrop() { goEp = 0; goFor = -1; }
        this.create = function () {
            try { build(); } catch (e) { log('эпизоды:', e && e.message); }        // экран всё равно открывается: Назад работает
            return this.render();
        };
        function build() {
            var hd = div('bs-se__title', left, card.name || card.title || '');
            hd.setAttribute('data-id', card.id || '');
            self.sub = div('bs-se__sub', left);
            self.seasonsBox = div('bs-se__seasons', left);
            // «Источник ▾» (задача 12): свой экран выбора источника этого сериала
            var src = div('bs-se__season bs-se__src selector', left, 'Источник ▾');
            $(src).on('hover:focus', function () { lastSeason = here = src; goDrop(); }).on('hover:enter', function () {
                // сезон и серия — что человек выбрал сам: ОК на сезоне или фокус на серии; иначе план просмотра. Открытый сейчас
                // сезон не годится: сезоны открываются и по фокусу, а путь вниз к «Источник ▾» идёт через все сезоны ниже
                // (тестер 2.4.23 №3: ОК на «Сезон 2» — и «5 сезон, 1 серия»); сезон 0 («Спецматериалы») — тоже сезон
                var p = planOf(card), c = chosen || { s: p.s, e: p.e };
                Lampa.Activity.push({ url: '', title: 'Источник', component: C_SRC, card: card, bs_s: c.s, bs_e: c.e, page: 1 });
            });
            // коротко: длинная подсказка с длинным списком сезонов уходила за нижний край (аудит дизайна №18)
            div('bs-se__hint', left, 'ОК на серии — смотреть');
            if (isArr(card.seasons) && card.seasons.length) draw(card.seasons);
            else load();
        }
        function load() {
            var L = Lampa;
            try {
                var net = new L.Reguest();
                net.silent(L.TMDB.api('tv/' + card.id + '?api_key=' + L.TMDB.key() + '&language=ru'), function (j) { draw((j && j.seasons) || []); }, function () { draw([]); });
            } catch (e) { draw([]); }
        }
        function draw(list0) {
            if (dead) return;
            seasons = list0.filter(function (s) { return s && s.season_number > 0 && (s.episode_count > 0 || s.air_date); });
            if (!seasons.length) seasons = list0.filter(function (s) { return s && s.season_number >= 0; });
            var n = seasons.length;
            self.sub.textContent = [n ? n + ' ' + (n === 1 ? 'сезон' : n < 5 ? 'сезона' : 'сезонов') : '', String(card.first_air_date || '').slice(0, 4)].filter(Boolean).join(' · ');
            self.seasonsBox.innerHTML = '';
            // открываем на сезоне и серии, с которых «Смотреть» продолжит (план bscontinue: начатая или следующая серия).
            // Раньше спрашивали BSContinue.last(card) без сезона и серии — он всегда отвечал null, и экран открывался на 1-м сезоне.
            var want = 0, rec = planOf(card);
            if (!rec || rec.mode === 'new') rec = null;
            seasons.forEach(function (s, i) {
                var b = div('bs-se__season selector', self.seasonsBox, s.name || ('Сезон ' + s.season_number));
                b.setAttribute('data-n', s.season_number);
                if (rec && rec.s === s.season_number) want = i;
                $(b).on('hover:focus', function () { lastSeason = here = b; seasonShow(b); if (goFor !== i) goDrop(); clearTimeout(timer); timer = setTimeout(function () { pick(i); }, IMG_DELAY); })
                    .on('hover:enter', function () {
                        var p = planOf(card), sn = +s.season_number || 0;
                        chosen = { s: sn, e: p && p.s === sn && +p.e > 0 ? +p.e : 1 };   // ОК на сезоне — выбор для «Источника»
                        pick(i);
                    });
            });
            if (rec && seasons[want] && seasons[want].season_number === rec.s && +rec.e > 0) { goEp = +rec.e; goFor = want; }
            if (seasons.length) pick(want);
            else list.innerHTML = '<div class="bs-se__empty">Серий пока нет</div>';
            refresh();
        }
        function pick(i) {
            if (dead || i === cur || !seasons[i]) return;
            if (goFor !== i) goDrop();                              // открывают другой сезон — прежняя цель не к нему
            cur = loading = i;
            var btn = $(self.seasonsBox).find('.bs-se__season')[i] || null;
            $(self.seasonsBox).find('.bs-se__season').removeClass('bs-se__season--on').eq(i).addClass('bs-se__season--on');
            if (btn) seasonShow(btn);                               // открытый сезон (план просмотра, поздний сезон) — виден в списке
            var n = seasons[i].season_number;
            list.innerHTML = '<div class="bs-se__empty">Загрузка…</div>';
            shift = 0; list.style.webkitTransform = list.style.transform = '';
            var done = function (json) {
                if (dead || cur !== i) { if (goFor === i) goDrop(); return; }
                var go = goFor === i ? goEp : 0, row = null;
                goDrop();
                loading = -1;
                episodes((json && json.episodes) || [], n);
                // фокус — на нужную серию (план просмотра; «вправо», нажатое до загрузки серий), если фокус на кнопке ЭТОГО
                // сезона или его нет (экран ещё не взял пульт, элемент ушёл из DOM)
                if (go && (!here || here === btn || !document.body.contains(here))) {
                    var rows = $(list).find('.bs-se__ep'), ri;
                    for (ri = 0; ri < rows.length; ri++) if (go > 0 && rows[ri].getAttribute('data-e') === String(go)) row = rows[ri];
                    row = row || rows[0];
                    if (row) last = here = row;
                }
                refresh();                                          // новые серии — в набор пульта (иначе вправо до них не дойти)
            };
            try {
                if (Lampa.Api && fn(Lampa.Api, 'seasons')) Lampa.Api.seasons(card, [n], function (r) { done(r && r[String(n)]); });
                else throw new Error('нет Api.seasons');
            } catch (e) {
                var net = new Lampa.Reguest();
                net.silent(Lampa.TMDB.api('tv/' + card.id + '/season/' + n + '?api_key=' + Lampa.TMDB.key() + '&language=ru'), done, function () { done(null); });
            }
        }
        function episodes(eps, sn) {
            list.innerHTML = '';
            if (!eps.length) { list.innerHTML = '<div class="bs-se__empty">Серий пока нет</div>'; return; }
            var t = today();
            eps.forEach(function (ep) {
                var row = div('bs-se__ep selector', list), num = div('bs-se__num', row, String(ep.episode_number));
                row.setAttribute('data-e', String(+ep.episode_number || 0));
                var th = div('bs-se__thumb', row), body = div('bs-se__body', row), top = div('bs-se__top', body);
                if (ep.still_path) th.style.backgroundImage = 'url("' + img(ep.still_path, 'w300') + '")';
                else { $(th).addClass('bs-se__thumb--none'); th.innerHTML = ICONS.film; }
                div('bs-se__name', top, ep.name || ('Серия ' + ep.episode_number));
                if (ep.runtime) div('bs-se__dur', top, ep.runtime + ' мин');
                div('bs-se__text', body, ep.overview || '');
                var p = 0;
                try { if (Lampa.Timeline && fn(Lampa.Timeline, 'watchedEpisode')) p = +Lampa.Timeline.watchedEpisode(card, sn, ep.episode_number) || 0; } catch (x) {}
                var note = '', ago = daysFrom(ep.air_date);
                if (ep.air_date && String(ep.air_date) > t) { note = 'Выйдет ' + dateRu(ep.air_date); $(row).addClass('bs-se__ep--soon'); }
                else if (p >= 90) note = 'Просмотрено';
                else if (p > 0) note = 'Продолжить · ' + Math.round(p) + '%';
                else if (ago !== null && ago <= 14) note = 'Новая серия';
                if (note) div('bs-se__note', body, note);
                if (p > 0) { var bar = div('bs-sp', th), f = div('', bar); f.style.width = Math.min(100, Math.round(p)) + '%'; }
                $(row).on('hover:focus', function () { last = here = row; chosen = { s: +sn || 0, e: +ep.episode_number || 1 }; follow(row); }).on('hover:enter', function () {
                    if ($(row).hasClass('bs-se__ep--soon')) { try { Lampa.Noty.show(note); } catch (x) {} return; }
                    play(sn, +ep.episode_number || 1);
                });
            });
        }
        /** Сезон в фокусе виден: длинный список сезонов прокручивается в своей области (колонка слева — по высоте экрана,
         *  «Источник ▾» и подсказка под ней всегда видны; аудит дизайна №18). Запас — под рост 1.05 и кромку фокуса. */
        function seasonShow(b) {
            var box = self.seasonsBox, t = b.offsetTop, h = b.offsetHeight, v = box.clientHeight, pad = 10;
            if (!v || box.scrollHeight <= v) return;
            if (t - pad < box.scrollTop) box.scrollTop = Math.max(0, t - pad);
            else if (t + h + pad > box.scrollTop + v) box.scrollTop = t + h + pad - v;
        }
        /** Серия в фокусе всегда видна: список сдвигается (только transform). */
        function follow(row) {
            var top = offTop(row), hgt = row.offsetHeight || 0, pad = offTop(list), view = right.offsetHeight || 600;
            var low = seBottomPad(view);                                // серия в фокусе — в безопасной зоне ТВ (была у y = 1063 из 1080)
            if (top + hgt - shift > view - low) shift = top + hgt - view + low;
            if (top - shift < pad) shift = Math.max(0, top - pad);
            list.style.webkitTransform = list.style.transform = 'translateY(' + (-shift) + 'px)';
        }
        /** Верх элемента от верха правой колонки без сдвига (у сдвинутого списка offsetTop — от самого списка). */
        function offTop(el) {
            var t = 0;
            while (el && el !== right) { t += el.offsetTop || 0; el = el.offsetParent; }
            return t;
        }
        /** Куда фокус при возврате на экран: где был (сезон или серия), иначе текущий сезон. */
        function target() {
            // экран ещё не вставлен в страницу (серии пришли сразу, из памяти) — элемент своего экрана тоже годится
            var on = function (el) { return el && (document.body.contains(el) || (!document.body.contains(html) && $.contains(html, el))) ? el : null; };
            return on(here) || on(lastSeason) || $(self.seasonsBox).find('.bs-se__season--on')[0] || false;
        }
        /** ОК на серии: «Смотреть» на карточке сериала (Sunic Apps выбирает источник, rule 22), источник откроет эту серию
         *  (episodeSeed). Карточка под экраном жива — назад и сразу «Смотреть»; в архиве — назад, «Смотреть», когда ядро её
         *  соберёт (событие 'full' complite); под экраном не она (стартовая страница из истории) — открыть карточку. */
        function play(sn, en) {
            var B = S2(), id = card.id, all = [], prev = null, watchFor = fn(B, '_watchFor');
            if (!id) return;
            episodeWant(card, sn, en, true);
            try { all = fn(Lampa.Activity, 'all') ? Lampa.Activity.all() || [] : []; } catch (x) {}
            prev = all.length > 1 ? all[all.length - 2] : null;
            if (!prev || prev.component !== 'full' || ((prev.card && prev.card.id) || prev.id) != id) {
                if (watchFor) B._watchFor(id);
                return openFull(card);
            }
            var alive = !!(prev.activity && fn(prev.activity, 'render'));
            if (!alive && watchFor) B._watchFor(id);
            Lampa.Activity.backward();
            if (alive && watchFor) B._watchFor(id, prev);
        }
        function refresh() {
            try {
                var C = Lampa.Controller;
                if (C.enabled().name !== 'content' || Lampa.Activity.active().activity.component !== self) return;
                C.collectionSet(html);
                C.collectionFocus(target(), html);
            } catch (e) {}
        }
        this.start = function () {
            if (dead) return;
            var C = Lampa.Controller;
            C.add('content', {
                link: self,
                toggle: function () {
                    C.collectionSet(html);
                    C.collectionFocus(target(), html);
                },
                up: function () { if (Navigator.canmove('up')) Navigator.move('up'); },
                down: function () { if (Navigator.canmove('down')) Navigator.move('down'); },
                left: function () {
                    if ($(last).hasClass('focus') && lastSeason) return C.collectionFocus(lastSeason, html);
                    if (Navigator.canmove('left')) Navigator.move('left'); else C.toggle('menu');
                },
                right: function () {
                    var on = $(html).find('.bs-se__season.focus'), k = -1, j;
                    if (on.length) {
                        for (j = 0; j < seasons.length; j++) if (String(seasons[j].season_number) === on[0].getAttribute('data-n')) k = j;
                        // сезон в фокусе ещё не открыт (ждёт IMG_DELAY) или его серии грузятся: в старый список фокус не ставим —
                        // его сейчас сотрут, и фокус пропадал на ~1 с. Открываем сезон сразу, фокус — на первую серию после загрузки
                        if (k >= 0 && k !== cur) { clearTimeout(timer); goEp = -1; goFor = k; pick(k); return; }
                        var f = last && $.contains(list, last) ? last : $(list).find('.bs-se__ep')[0];
                        if (f) return C.collectionFocus(f, html);
                        if (k >= 0 && loading === k) { goEp = -1; goFor = k; }   // серии ещё грузятся — фокус на первую, когда придут
                        return;                                                // сезон пуст — идти некуда
                    }
                    if (Navigator.canmove('right')) Navigator.move('right');
                },
                back: function () { Lampa.Activity.backward(); }
            });
            C.toggle('content');
        };
        this.pause = function () {};
        this.stop = function () {};
        this.render = function (js) { return js ? html : $(html); };
        this.destroy = function () { dead = true; clearTimeout(timer); if (html.parentNode) html.parentNode.removeChild(html); };
    }

    /* ---------- «Поиск»: клавиатура слева, результаты справа ---------- */

    var Q_MAX = 100, VOICE = 'Сказать голосом';
    // Раскладка — как на обычной клавиатуре (ЙЦУКЕН / QWERTY, владелец 2026-12-02): человек сразу знает, где буква.
    // Samsung TV: экранная клавиатура в раскладках QWERTY и ABC — https://developer.samsung.com/tv/design/text-input/ ;
    // в сравнении ТВ-клавиатур у QWERTY Samsung лучшая оценка, пробел и «стереть» — крупные клавиши отдельно (мнение одного
    // автора) — https://ediblecode.com/blog/tv-keyboards/ . Ряды — строки; «Ё» в конце нижнего ряда.
    var KEYS = {
        ru: ['йцукенгшщзхъ', 'фывапролджэ', 'ячсмитьбюё-'],
        en: ['qwertyuiop', 'asdfghjkl', 'zxcvbnm-'],
        num: ['1234567890', ':-.,!?']
    };
    var KB_KEY = 'bs_stream_kb';      // последняя раскладка букв: ru / en

    /* ---------- недавние запросы ---------- */
    // До набора — недавние запросы (Apple HIG, tvOS search fields: показывать недавние и популярные до ввода —
    // https://developer.apple.com/design/human-interface-guidelines/search-fields ; Android TV: при фокусе — история).
    // Хранятся там же, где история поиска Lampa ('search_history': массив строк, новые в конце, синхронизация CUB) —
    // одна история и в поиске Lampa, и в «Стриме». Без повторов (без учёта регистра), не больше 10.
    // Ядро 3.5.4: история у каждого профиля своя (Lampa.Account.SearchHistory: ключ search_history_<профиль>, очередь в CUB,
    // перенос общего ключа — всё внутри неё). Есть она — читаем, добавляем и удаляем только через неё; нет (3.5.3) — общий ключ.
    var RECENT_KEY = 'search_history', RECENT_MAX = 10;
    function recentCore() {
        try { var A = Lampa.Account, H = A && A.SearchHistory; return H && fn(H, 'get') && fn(H, 'add') && fn(H, 'remove') ? H : null; } catch (e) { return null; }
    }
    function recentRaw() {
        var v = null, H = recentCore();
        if (H) { try { v = H.get(); } catch (e) { v = []; } return isArr(v) ? v : []; }
        try { v = Lampa.Storage.get(RECENT_KEY, '[]'); } catch (e) { try { v = JSON.parse(lsGet(RECENT_KEY) || '[]'); } catch (x) { v = []; } }
        return isArr(v) ? v : [];
    }
    function recentSave(list) {
        try { Lampa.Storage.set(RECENT_KEY, list); } catch (e) { lsSet(RECENT_KEY, JSON.stringify(list)); }
    }
    /** Недавние: новые первыми, без повторов, не больше 10. */
    function recentList() {
        var raw = recentRaw(), out = [], seen = {}, i, v, k;
        for (i = raw.length - 1; i >= 0 && out.length < RECENT_MAX; i--) {
            v = String(raw[i] == null ? '' : raw[i]).replace(/\s+/g, ' ').replace(/^\s|\s$/g, '');
            k = v.toLowerCase();
            if (v && !seen[k]) { seen[k] = 1; out.push(v); }
        }
        return out;
    }
    /** Запомнить запрос: в конец, прежние такие же (без учёта регистра) — убрать; в хранилище — не больше 50 (у ядра 15 на экране). */
    function recentAdd(q) {
        q = String(q || '').replace(/\s+/g, ' ').replace(/^\s|\s$/g, '');
        if (q.replace(/\s/g, '').length < 2) return;
        var H = recentCore();
        if (H) { try { H.add(q); } catch (e) {} return; }   // ядро само: без повторов (без учёта регистра), в конец, не больше 50
        var raw = recentRaw(), out = [], k = q.toLowerCase(), i;
        for (i = 0; i < raw.length; i++) if (String(raw[i]).replace(/\s+/g, ' ').replace(/^\s|\s$/g, '').toLowerCase() !== k) out.push(raw[i]);
        out.push(q);
        recentSave(out.slice(-50));
    }
    function recentClear() {
        var raw = recentRaw(), H = recentCore();
        if (H) { try { for (var j = 0; j < raw.length; j++) H.remove(raw[j]); } catch (e) {} return; }   // у ядра «очистить» нет: удаляем по одному (уйдёт и в CUB)
        recentSave([]);
        try { for (var i = 0; i < raw.length; i++) Lampa.Storage.remove(RECENT_KEY, raw[i]); } catch (e) {}   // как ядро: удаление уходит в синхронизацию
    }
    /** Экран поиска открыт: пусть ядро подтянет историю профиля из CUB (само решает, пора ли; без Premium — ничего не делает). */
    function recentRefresh() {
        try { var H = recentCore(); if (H && fn(H, 'refresh')) H.refresh(); } catch (e) {}
    }
    /** Родительский контроль Lampa включён (или детский профиль) — недавние запросы не показываем. */
    function parental() {
        try { var P = Lampa.ParentalControl; return !!(P && fn(P, 'enabled') && P.enabled()); } catch (e) { return false; }
    }
    function voiceOk() {
        try { if (window.BSDevice && fn(BSDevice, 'voice')) return !!BSDevice.voice(); } catch (e) {}
        return false;
    }
    /* ---------- поиск: все источники ядра, вкладки ---------- */

    /* Источники — те же, что у поиска Lampa: Lampa.Api.availableDiscovery() (TMDB, CUB и источники плагинов в
     * Lampa.Api.sources с discovery, например Кинопоиск) и добавленные через Lampa.Search.addSource (AI-ассистент ядра,
     * плагины). Вторые ядро держит в закрытом массиве — запоминаем их сами: hookSearch() ставится при загрузке модуля
     * (update.js грузит bs*.js раньше ядра), ловит появление window.Lampa и оборачивает addSource / removeSource (родная
     * функция зовётся как была). Источник зовём как ядро (Results.search): search({query: encodeURIComponent(q)}, cb(rows)),
     * rows — [{type: 'movie'|'tv'|'person'|…, results: [карточки]}]. Не ответил за SRC_MS — без него. «Ленивые»
     * (params.lazy — AI-ассистент: у него дневной лимит) ядро зовёт только на своей вкладке; мы — только по явному действию:
     * ОК на плитке, недавний запрос или пункт «Спросить AI-ассистента». Торрент-парсер — не фильмы, его не зовём.
     * Список добавленных — на самом Lampa.Search (bsSources): второй запуск модуля видит те же источники. */
    var SRC_MS = 8000, SS_MAX = 60, SS_KEEP = 200;
    function extraSrc() {
        var Sr = window.Lampa && Lampa.Search;
        return Sr && isArr(Sr.bsSources) ? Sr.bsSources : [];
    }
    function wrapSearch(L) {
        var Sr = L && L.Search;
        if (!Sr || !fn(Sr, 'addSource')) return false;
        if (!isArr(Sr.bsSources)) Sr.bsSources = [];
        if (Sr.bsWrapped) return true;
        var add = Sr.addSource, rem = Sr.removeSource;
        Sr.addSource = function (src) {
            try { if (src && Sr.bsSources.indexOf(src) < 0) Sr.bsSources.push(src); } catch (e) {}
            return add.apply(this, arguments);
        };
        if (fn(Sr, 'removeSource')) Sr.removeSource = function (src) {
            var i = Sr.bsSources.indexOf(src);
            if (i >= 0) Sr.bsSources.splice(i, 1);
            return rem.apply(this, arguments);
        };
        Sr.bsWrapped = true;
        return true;
    }
    function streamChosen() {
        var v = lsGet('bs_home_style');
        if (v && v.charAt(0) === '"') v = v.slice(1, -1);
        return v === 'stream';
    }
    /** При загрузке модуля (только если выбран «Стрим»): ядро уже есть — обернуть сразу; нет — дождаться присваивания
     *  window.Lampa (initClass ядра, до старта и до плагинов) и обернуть тогда, свойство снова обычное. */
    function hookSearch() {
        if (!streamChosen()) return;
        try {
            if (window.Lampa) { wrapSearch(window.Lampa); return; }
            var d = Object.getOwnPropertyDescriptor(window, 'Lampa'), val;
            if (d) return;
            Object.defineProperty(window, 'Lampa', {
                configurable: true, enumerable: true,
                get: function () { return val; },
                set: function (v) {
                    val = v;
                    var ok = false;
                    try { ok = wrapSearch(v); } catch (e) {}
                    if (ok) { try { Object.defineProperty(window, 'Lampa', { value: v, writable: true, configurable: true, enumerable: true }); } catch (e) {} }
                }
            });
        } catch (e) { log('источники поиска:', e && e.message); }
    }
    function parserSrc(s) {
        var t = String((s && s.title) || ''), p = '';
        try { p = Lampa.Lang.translate('title_parser'); } catch (e) {}
        return (p && p !== 'title_parser' && t === p) || /торрент|torrent|парсер|parser|jackett/i.test(t);
    }
    /** Источники поиска по порядку: discovery ядра (выбранный источник первым), потом добавленные через addSource.
     *  Нет availableDiscovery (старое ядро) — Lampa.Api.search (TMDB), как раньше. Детский профиль — только CUB (как ядро:
     *  Results — permit.child). */
    function childProfile() {
        try { var P = Lampa.Account && Lampa.Account.Permit; return !!(P && P.child); } catch (e) { return false; }
    }
    function searchSources() {
        var A = window.Lampa && Lampa.Api, out = [], i, extra = extraSrc();
        if (childProfile()) {
            try { if (A && A.sources && A.sources.cub && fn(A.sources.cub, 'discovery')) out = [A.sources.cub.discovery()]; } catch (e) { out = []; }
            return out.filter(function (s) { return s && fn(s, 'search'); });
        }
        try { if (A && fn(A, 'availableDiscovery')) out = (A.availableDiscovery() || []).slice(); } catch (e) { out = []; }
        if (!out.length && A && fn(A, 'search')) out.push({ title: 'TMDB', bsRaw: true, search: function (p, done) {
            A.search({ query: p.query }, function (r) {
                var rows = [];
                ['movie', 'tv'].forEach(function (k) { if (r && r[k] && isArr(r[k].results)) rows.push({ type: k, results: r[k].results }); });
                done(rows);
            });
        } });
        for (i = 0; i < extra.length; i++) if (out.indexOf(extra[i]) < 0) out.push(extra[i]);
        return out.filter(function (s) { return s && fn(s, 'search') && !parserSrc(s); });
    }
    /** Позвать источник. Молчит SRC_MS или упал — cb(null) (больше не ждём); ответ после этого — всё равно cb(rows), один раз.
     *  Возвращает stop(): таймер снят, поздний ответ не нужен. */
    function srcCall(src, q, cb) {
        var waited = false, got = false, t = 0;
        var give = function () { if (!waited) { waited = true; clearTimeout(t); cb(null); } };
        t = setTimeout(give, SRC_MS);
        try {
            src.search({ query: src.bsRaw ? q : encodeURIComponent(q) }, function (rows) {
                if (got) return;
                got = true;
                waited = true;
                clearTimeout(t);
                cb(isArr(rows) ? rows : []);
            });
        } catch (e) { log('источник поиска ' + (src && src.title), e && e.message); give(); }
        return function () { clearTimeout(t); waited = true; got = true; };
    }
    function ssNorm(s) {
        return String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/[\s\-–—:;,.!?'"«»()\[\]&\/\\_+*#№]+/g, ' ').replace(/^\s+|\s+$/g, '');
    }
    function ssTurkish(c) { return !!c && (c.original_language === 'tr' || (isArr(c.origin_country) && c.origin_country.indexOf('TR') >= 0)); }
    /** Карточка фильма или сериала (не актёр, не торрент, не своя карточка ряда) и её тип. */
    function ssKind(c, rowType) {
        if (!c || !c.id || !(c.title || c.name) || (c.params && c.params.createInstance)) return '';
        if (rowType === 'person' || (c.known_for_department && !c.release_date && !c.first_air_date && !c.poster_path) || (c.gender !== undefined && c.profile_path !== undefined && !c.poster_path)) return '';
        // ряд против полей карточки: CUB отдаёт фильм (только title/release_date) в ряду 'tv' — тестер 2.4.23 C; верим полям
        if (rowType === 'tv' && c.title && c.release_date && !isTv(c)) return 'movie';
        if (rowType === 'movie' && !c.title && !c.original_title && !c.release_date && isTv(c)) return 'tv';
        if (rowType === 'movie' || rowType === 'tv') return rowType;
        return isTv(c) ? 'tv' : 'movie';
    }
    function ssBanned(c, k) {
        var b = window.lampa_settings && window.lampa_settings.dcma;
        if (!isArr(b)) return false;
        for (var i = 0; i < b.length; i++) if (b[i] && b[i].id == c.id && b[i].cat === k) return true;    // как ядро (Results.dmca)
        return false;
    }
    /** Ответы источников в одном списке: без повторов; релевантность проверяется до лимитов хранения и выдачи.
     *  Повтор: тот же тип и id (TMDB и CUB — общие id TMDB; у других источников id свои), или тот же тип + название
     *  (или оригинальное) + год у карточки другого источника. В одном ответе — по популярности.
     *  Группа — по источнику, который дал карточку: TMDB и CUB — 'tmdb'; другой источник (плагин, Кинопоиск, AI) — 'x:'+название,
     *  если у карточки нет своего source (не tmdb/cub). Пришла карточка TMDB, а её название с годом уже у другого
     *  источника — она встаёт на его место (та же позиция, фокус не прыгает): у TMDB полная карточка Lampa.
     *  Карточки источника не меняем (флаги — на своей записи). */
    /** Дата выхода целиком (ГГГГ-ММ-ДД) или ''. */
    function ssDate(c) { var v = String((c && (c.release_date || c.first_air_date)) || ''); return /^\d{4}-\d\d-\d\d/.test(v) ? v.slice(0, 10) : ''; }
    /** Общие для источников id карточки: Кинопоиск ('KP_123' у источника KP, kinopoisk_id у CUB) и IMDb. */
    function ssExt(c) {
        var out = [], kp = c.kinopoisk_id || c.kp_id || (/^KP_(\d+)$/.exec(String(c.id)) || [])[1], im = c.imdb_id;
        kp = parseInt(kp, 10);
        if (kp > 0) out.push('#kp:' + kp);
        if (typeof im === 'string' && /^tt\d+$/.test(im)) out.push('#imdb:' + im);
        return out;
    }
    function ssRu(c) { return /[а-яё]/i.test(String(c.title || c.name || '')); }
    function ssStore(q) { return { q: q || '', list: [], ids: {}, names: {}, answered: [], wait: 0, lazy: [], asked: [], stops: [] }; }
    function srcTmdb(src) { return !src || !!src.bsRaw || /^(tmdb|cub)$/i.test(String(src.title || '')); }
    /** Запись, которая теперь показывает эту карточку (после слияния повторов — победитель, by). */
    function ssLive(x) { for (var i = 0; x && x.by && i < 20; i++) x = x.by; return x || null; }
    /** Кто остаётся из повторов: карточка TMDB/CUB (0) раньше чужой (2), с русским названием (0) раньше без него (1). */
    function ssRank(x) { return (x.g === 'tmdb' ? 0 : 2) + (ssRu(x.c) ? 0 : 1); }
    /** Rank against both displayed and original titles before applying the result limits. */
    function ssRelevance(c, q) {
        var query = ssNorm(q), best = 0;
        if (!query) return best;
        [c.title, c.name, c.original_title, c.original_name].forEach(function (title) {
            var t = ssNorm(title), score = 0;
            if (t === query) score = 3;
            else if (t.indexOf(query + ' ') === 0) score = 2;
            else if ((' ' + t + ' ').indexOf(' ' + query + ' ') >= 0) score = 1;
            best = Math.max(best, score);
        });
        return best;
    }
    function ssOrder(list, q) {
        return list.sort(function (a, b) {
            // сначала совпадение с запросом, потом порядок прихода (тестер 2.4.22: новое — в конец, прежнее не двигается)
            return ssRelevance(b.c, q) - ssRelevance(a.c, q) || (a.seq || 0) - (b.seq || 0);
        });
    }
    /** Запись e встала на место o (сама или цепочкой замен до отрисовки) — плитку можно заменить на месте. */
    function ssWas(e, o) { for (var i = 0, p = e && e.prev; p && i < 20; i++, p = p.prev) if (p === o) return true; return false; }
    function ssKey(e) { return e ? e.g + ':' + e.k + ':' + e.c.id : ''; }
    var SS_SEQ = 0;
    function ssAdd(st, rows, title, src) {
        var batch = [], n = 0;
        (isArr(rows) ? rows : []).forEach(function (row) {
            if (!row || !isArr(row.results) || row.type === 'person') return;
            row.results.forEach(function (c, i) {
                var k = ssKind(c, row.type);
                if (k && !ssBanned(c, k)) batch.push({ c: c, k: k, row: row, i: batch.length, p: +c.popularity || 0 });
            });
        });
        batch.sort(function (a, b) { return b.p - a.p || a.i - b.i; });
        var sup = srcTmdb(src) ? 'tmdb' : 'x', own = function (c) { return c.source && c.source !== 'tmdb' && c.source !== 'cub'; };
        batch.forEach(function (e) {
            var c = e.c, g = sup === 'tmdb' ? 'tmdb' : own(c) ? String(c.source) : 'x:' + String(title || (src && src.title) || '');
            var id = g + ':' + e.k + ':' + c.id, y = ssYear(c), names = [], d = ssDate(c), dup = [], i, x, en, win, at, was;
            if (y) [c.title || c.name, c.original_title || c.original_name].forEach(function (t) { t = ssNorm(t); if (t) names.push(e.k + ':' + t + ':' + y); });
            names = names.concat(ssExt(c));
            x = ssLive(st.ids[id]);                                        // тот же источник, тип и id — та же карточка
            if (x) dup.push(x);
            for (i = 0; i < names.length; i++) {
                x = ssLive(st.names[names[i]]);
                if (!x || dup.indexOf(x) >= 0) continue;
                // Keep catalogue deduplication, but never merge conflicting external IDs.
                var leftIds = ssExt(c), rightIds = ssExt(x.c), conflict = false;
                leftIds.forEach(function (key) {
                    rightIds.forEach(function (other) {
                        if (key.split(':')[0] === other.split(':')[0] && key !== other) conflict = true;
                    });
                });
                if (conflict) continue;
                // тот же источник, другой id: повтор, если общий id Кинопоиска / IMDb или то же название и та же дата (до дня)
                if (x.g === g && names[i].charAt(0) !== '#' && !(d && d === ssDate(x.c))) continue;
                dup.push(x);
            }
            en = { c: c, k: e.k, g: g, sup: sup, s: src || null, row: e.row, t: String(title || (src && src.title) || ''), seq: ++SS_SEQ };
            if (!dup.length) {
                st.ids[id] = en;
                names.forEach(function (k) { if (!st.names[k]) st.names[k] = en; });
                st.list.push(en);
                n++;
                return;
            }
            // повтор (тестер 2.4.23 B): все совпавшие и новая — одна плитка, в любом порядке ответов. Остаётся карточка TMDB/CUB
            // (полная карточка Lampa), из них — с русским названием, иначе прежняя; встаёт на место первой из совпавших,
            // остальные убираются, их ключи ведут к ней (by). Та же карточка (st.ids) новой не уступает.
            at = -1;
            dup.forEach(function (o) { var j = st.list.indexOf(o); if (j >= 0 && (at < 0 || j < at)) at = j; });
            dup.sort(function (a, b) { var p = st.list.indexOf(a), q = st.list.indexOf(b); return (p < 0 ? 1e9 : p) - (q < 0 ? 1e9 : q); });
            win = dup[0];
            dup.forEach(function (o) { if (ssRank(o) < ssRank(win)) win = o; });
            if (!st.ids[id] && ssRank(en) < ssRank(win)) { win = en; dup.push(en); }
            st.ids[id] = win;
            names.forEach(function (k) { if (!st.names[k]) st.names[k] = win; });
            dup.forEach(function (o) { if (o !== win) o.by = win; });
            if (at < 0) return;                                            // совпало только с тем, что за пределом списка
            was = st.list[at];
            if (was === win && dup.length === 1) return;                   // просто повтор — список не меняется
            for (i = st.list.length - 1; i > at; i--) if (dup.indexOf(st.list[i]) >= 0) st.list.splice(i, 1);
            if (was !== win) { win.prev = was; win.seq = was.seq; st.list[at] = win; }
            n++;
        });
        ssOrder(st.list, st.q);
        if (st.list.length > SS_KEEP) st.list.length = SS_KEEP;
        if (n && title && st.answered.indexOf(title) < 0) st.answered.push(title);
        return n;
    }
    /** Выбор над результатами (список по ОК): разделы, потом источники ('src:'+название источника). */
    var TABS = [['all', 'Везде'], ['movie', 'Фильмы'], ['tv', 'Сериалы'], ['cartoon', 'Мультфильмы'], ['anime', 'Аниме'], ['dorama', 'Дорамы'], ['tr', 'Турецкие']], TAB_KEY = 'bs_ss_tab', TABS_KEY = 'bs_ss_tabs', TABS_MAX = 50;
    function tabCat(t) { for (var i = 0; i < TABS.length; i++) if (TABS[i][0] === t) return TABS[i][1]; return ''; }
    function tabSrc(t) { return typeof t === 'string' && t.indexOf('src:') === 0 && t.length > 4 && t.length < 80 ? t.slice(4) : ''; }
    function escHtml(t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
    function tabOk(t) { return !!tabCat(t) || !!tabSrc(t); }
    function tabName(t) { return tabCat(t) || tabSrc(t) || 'Везде'; }
    function ssHas(a, v) { return isArr(a) && a.indexOf(v) >= 0; }
    /** Мультфильм — жанр 16 (у карточек плагинов жанры бывают объектами). */
    function ssAnim(c) {
        if (ssHas(c.genre_ids, 16)) return true;
        if (isArr(c.genres)) for (var i = 0; i < c.genres.length; i++) if (c.genres[i] === 16 || (c.genres[i] && c.genres[i].id === 16)) return true;
        return false;
    }
    function ssJp(c) { return c.original_language === 'ja' || ssHas(c.origin_country, 'JP'); }
    function ssAnime(e) { return (ssAnim(e.c) && ssJp(e.c)) || !!(e.row && e.row.type === 'anime'); }
    var ASIA_L = ['ko', 'zh', 'cn', 'ja', 'th'], ASIA_C = ['KR', 'CN', 'TW', 'JP', 'TH'];
    function ssAsia(c) {
        if (ASIA_L.indexOf(c.original_language) >= 0) return true;
        for (var i = 0; isArr(c.origin_country) && i < c.origin_country.length; i++) if (ASIA_C.indexOf(c.origin_country[i]) >= 0) return true;
        return false;
    }
    /** Турецкие — сериалы на турецком или из Турции; с отбором «Турецких сериалов» (с обложкой, без ток-шоу), если он есть.
     *  Дорамы — азиатские сериалы (Корея, Китай, Тайвань, Япония, Таиланд), не мультфильмы. Источник — карточки, которые он дал. */
    function ssIn(e, tab) {
        var s = tabSrc(tab);
        if (s) return e.t === s;
        if (tab === 'movie' || tab === 'tv') return e.k === tab;
        if (tab === 'cartoon') return ssAnim(e.c) && !ssAnime(e);
        if (tab === 'anime') return ssAnime(e);
        if (tab === 'dorama') return e.k === 'tv' && !ssAnim(e.c) && !ssAnime(e) && ssAsia(e.c);
        if (tab !== 'tr') return true;
        if (e.k !== 'tv' || !ssTurkish(e.c)) return false;
        try { if (window.BSTurk && fn(BSTurk, '_keep')) return BSTurk._keep(e.c); } catch (x) {}
        return true;
    }
    function ssFilter(list, tab) { var out = [], i; for (i = 0; i < list.length; i++) if (ssIn(list[i], tab)) out.push(list[i]); return out; }
    function qKey(q) { return String(q || '').replace(/\s+/g, ' ').replace(/^\s|\s$/g, '').toLowerCase(); }
    function tabLast() { var t = lsGet(TAB_KEY); return tabOk(t) ? t : 'all'; }
    /** Вкладки запросов: массив пар [запрос, вкладка], новые в конце (у объекта числовые ключи идут первыми — порядок
     *  ломался). Старый вид (объект) — не читаем. */
    function tabList() {
        var o = null, out = [], i;
        try { o = JSON.parse(lsGet(TABS_KEY) || 'null'); } catch (e) {}
        if (!isArr(o)) return out;
        for (i = 0; i < o.length; i++) if (isArr(o[i]) && typeof o[i][0] === 'string' && tabOk(o[i][1])) out.push(o[i]);
        return out;
    }
    /** Вкладка недавнего запроса ('' — не запоминали). */
    function tabFor(q) {
        var k = qKey(q), l = tabList(), i;
        for (i = l.length - 1; i >= 0; i--) if (l[i][0] === k) return l[i][1];
        return '';
    }
    /** Запомнить вкладку запроса: последний — в конец, не больше TABS_MAX (старые уходят). Родительский контроль — не запоминаем. */
    function tabRemember(q, tab) {
        var k = qKey(q), l, out = [], i;
        if (k.replace(/\s/g, '').length < 2 || !tabOk(tab) || parental()) return;
        l = tabList();
        for (i = 0; i < l.length; i++) if (l[i][0] !== k) out.push(l[i]);
        out.push([k, tab]);
        lsSet(TABS_KEY, JSON.stringify(out.slice(-TABS_MAX)));
    }
    function tabClear() { lsSet(TABS_KEY, '[]'); }

