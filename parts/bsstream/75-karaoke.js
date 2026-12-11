//!part Часть 75 файла src/bsstream.js (2026-12-11): экран «Караоке» — вкладка рядом с «Новым годом» (владелец: «как в системах караоке»).
//!part Правьте здесь, не в src/bsstream.js; затем соберите: python tools/join.py (сверка: --check).
//!part Общие имена (S, помощники, константы) — в 00-core.js. Строки //!part в склейку не попадают.
    /* ---------- «Караоке» ----------
     * Владелец 2026-12-11: «раздел караоке как в системах караоке», макет 2 одобрен («Вкладка рядом с «Новым годом»»).
     * Каталог — karaoke.json ветки ny-data (tools/karaoke_build.py: песни с проверенных караоке-каналов YouTube, только те,
     * что можно показывать в приложении; каждый день). Слева разделы, посередине песни (8 строк, строки одни и те же —
     * меняется только их текст: слабым ТВ не строить сотни элементов), справа очередь. ОК — в очередь, удержать ОК — меню.
     * Песни играет встроенный плеер YouTube Lampa (как клипы «Нового года»), очередь — его плейлистом; за 20 с до конца
     * песни в углу — «Дальше через 0:19». Цветные и цифровые кнопки не нужны: на пульте Samsung Smart Remote их нет. */
    var C_KAR = 'bs_karaoke', KAR_KEY = 'bs_kar_data', KAR_Q = 'bs_kar_q', KAR_FAV = 'bs_kar_fav', KAR_REC = 'bs_kar_recent', KAR_N = 8, KAR_NEXT_S = 20;
    var KAR_CATS = [{ id: 'fav', name: '★ Мои песни' }, { id: 'rec', name: 'Пели недавно' }, { sep: 1 }, { id: 'ny', name: 'Новогодние' }, { id: 'kids', name: 'Детские' },
        { id: 'pop', name: 'Популярное' }, { id: 'ru', name: 'Наши хиты' }, { id: 'world', name: 'Зарубежные' }, { id: 'uz', name: 'Узбекские' }, { sep: 1 }, { id: 'art', name: 'Исполнители А–Я' }];
    var KAR_ID = /^[\w-]{11}$/;
    function kar() { return S.kar || (S.kar = { d: null, wait: [], playing: null, now: '', hooked: false }); }
    function karUrls() { var o = []; for (var i = 0; i < NY_URLS.length; i++) o.push(NY_URLS[i].replace(/ny\.json$/, 'karaoke.json')); return o; }
    function karOk(d) { return !!d && isArr(d.s) && !!d.c && typeof d.c === 'object'; }
    /** Каталог: из памяти (сутки) или по адресам по очереди; cb(каталог или null) — ровно один раз. Сеть не ответила —
     *  вчерашний каталог лучше пустого. */
    function karData(cb) {
        var K = kar(), c = null;
        if (K.d && Date.now() - K.d.t < NY_TTL) return cb(K.d.d);
        try { c = JSON.parse(lsGet(KAR_KEY) || 'null'); } catch (e) { c = null; }
        if (c && !karOk(c.d)) c = null;
        if (c && Date.now() - (+c.t || 0) < NY_TTL && Date.now() >= (+c.t || 0)) { K.d = { t: +c.t, d: karPrep(c.d) }; return cb(K.d.d); }
        if (c) {                                               // вчерашний каталог — сразу на экран, свежий — тихо в фоне (ревью 2.4.47:
            K.d = { t: Date.now() - NY_TTL + 600000, d: karPrep(c.d) };   // без этого при плохой сети 4 адреса × 12 с пустого экрана)
            cb(K.d.d); cb = null;
        }
        if (cb) K.wait.push(cb);
        if (K.load) return;
        K.load = true;
        var urls = karUrls();
        var fin = function (d) {
            var l = K.wait, i; K.wait = []; K.load = false;
            if (d) { lsSet(KAR_KEY, JSON.stringify({ t: Date.now(), d: d })); K.d = { t: Date.now(), d: karPrep(d) }; }
            else if (c) K.d = { t: Date.now() - NY_TTL + 600000, d: karPrep(c.d) };   // через 10 мин попробуем снова
            for (i = 0; i < l.length; i++) { try { l[i](K.d ? K.d.d : null); } catch (e) { log('караоке', e && e.message); } }
        };
        var go = function (i) {
            if (i >= urls.length) return fin(null);
            var x = new XMLHttpRequest(), done = false, end = function (d) { if (done) return; done = true; clearTimeout(t); if (d) fin(d); else go(i + 1); };
            var t = setTimeout(function () { try { x.abort(); } catch (e) {} end(null); }, NET_MS * 2);
            try {
                x.open('GET', urls[i], true);
                x.onreadystatechange = function () {
                    if (x.readyState !== 4) return;
                    var d = null;
                    try { d = x.status === 200 ? JSON.parse(x.responseText) : null; } catch (e) { d = null; }
                    end(karOk(d) ? d : null);
                };
                x.send();
            } catch (e) { end(null); }
        };
        go(0);
    }
    /** Каталог для экрана: только верные песни; номер песни по id; исполнители по алфавиту. */
    function karPrep(d) {
        var s = [], by = {}, arts = {}, has = Object.prototype.hasOwnProperty, i, x, a, c, k, list, out = { s: s, by: by, c: {}, arts: [] };
        for (i = 0; i < d.s.length; i++) {
            x = d.s[i];
            if (!isArr(x) || !KAR_ID.test(x[0] || '') || !x[1]) { s.push(null); continue; }
            s.push({ id: x[0], s: String(x[1]).slice(0, 90), a: String(x[2] || '').slice(0, 70), d: +x[3] || 0 });
            by[x[0]] = i;
            a = String(x[2] || '').slice(0, 70);                 // исполнитель «constructor», «toString» — тоже просто имя
            if (a && a.charAt(0) !== '@' && !/караоке|karaoke/i.test(a)) { if (!has.call(arts, a)) arts[a] = []; arts[a].push(i); }
        }
        for (k in d.c) {
            if (!has.call(d.c, k) || !isArr(d.c[k])) continue;
            list = [];
            for (i = 0; i < d.c[k].length; i++) { c = d.c[k][i]; if (typeof c === 'number' && s[c]) list.push(c); }
            out.c[k] = list;
        }
        for (a in arts) if (has.call(arts, a)) { k = karLetter(a); out.arts.push({ a: a, n: arts[a], l: k, o: (/[А-Я]/.test(k) ? '1' : /[A-Z]/.test(k) ? '2' : '3') + k + karLow(a) }); }
        // по алфавиту: сначала А–Я, потом A–Z, потом цифры и знаки — буква в строке букв одна (Ё = Е)
        out.arts.sort(function (p, q) { return p.o < q.o ? -1 : p.o > q.o ? 1 : 0; });
        return out;
    }
    function karLetter(a) { var ch = String(a || '').charAt(0).toUpperCase(); return /[А-ЯЁ]/.test(ch) ? (ch === 'Ё' ? 'Е' : ch) : /[A-Z]/.test(ch) ? ch : '#'; }
    /** Подписи меню Lampa.Select идут в разметку как HTML (шаблон {title}) — экранируем. */
    function karEsc(t) { return String(t || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
    function karLow(t) { return String(t || '').toLowerCase().replace(/ё/g, 'е'); }
    function karIds(k) { var v = null; try { v = JSON.parse(lsGet(k) || '[]'); } catch (e) { v = null; } if (!isArr(v)) return []; var o = []; for (var i = 0; i < v.length; i++) if (KAR_ID.test(v[i] || '')) o.push(v[i]); return o; }
    function karSave(k, v) { lsSet(k, JSON.stringify(v.slice(0, 200))); }
    function karDur(sec) { sec = Math.round(+sec || 0); var m = Math.floor(sec / 60), s = sec % 60; return sec ? m + ':' + (s < 10 ? '0' : '') + s : ''; }
    function karSongs(n) { var m = n % 10, h = n % 100; return n + (m === 1 && h !== 11 ? ' песня' : m >= 2 && m <= 4 && (h < 12 || h > 14) ? ' песни' : ' песен'); }
    function karOpen() {
        var a = null;
        try { a = Lampa.Activity.active(); } catch (e) {}
        if (a && a.component === C_KAR) return;
        Lampa.Activity.push({ url: '', title: 'Караоке', component: C_KAR, page: 1 });
    }

    /* --- играть: плейлист Lampa из песен по id; песня началась — из очереди её убираем, в «Пели недавно» кладём --- */
    function karItem(d, id) { var x = d.s[d.by[id]]; return x ? { title: x.s + (x.a ? ' — ' + x.a : ''), url: nyYt(id), youtube: true, bs_kar: id } : null; }
    function karPlay(d, ids) {
        var K = kar(), list = [], i, it;
        if (!d) return;
        for (i = 0; i < ids.length; i++) { it = karItem(d, ids[i]); if (it) list.push(it); }
        if (!list.length) return;
        karHook();
        K.playing = list;
        try {
            Lampa.Player.play(list[0]);
            if (list.length > 1 && fn(Lampa.Player, 'playlist')) Lampa.Player.playlist(list);
        } catch (e) { log('караоке', e && e.message); try { Lampa.Noty.show('Не удалось включить'); } catch (x) {} }
        karStarted(list[0].bs_kar);
    }
    function karIdOf(url) { var m = /[?&]v=([\w-]{11})/.exec(String(url || '')); return m ? m[1] : ''; }
    /** Песня началась (первая — сразу, следующие — по start плеера): «сейчас поёт», из очереди вон, в «Пели недавно». */
    function karStarted(id) {
        var K = kar(), q, r;
        if (!id || K.now === id) return;
        K.now = id;
        q = karIds(KAR_Q); if (q.indexOf(id) >= 0) { q.splice(q.indexOf(id), 1); karSave(KAR_Q, q); }
        r = karIds(KAR_REC); if (r.indexOf(id) >= 0) r.splice(r.indexOf(id), 1); r.unshift(id); karSave(KAR_REC, r.slice(0, 50));
        karNextHide();
        if (K.screen) K.screen.paintQueue();
    }
    function karHook() {
        var K = kar();
        if (K.hooked) return;
        K.hooked = true;
        try {
            // Переход к следующей песне плейлиста ядро делает так: destroy, затем start (app.js, PlayerPlaylist 'select') —
            // на destroy список не забываем сразу, а держим секунду: пришёл start песни из него — поём дальше (ревью 2.4.47).
            Lampa.Player.listener.follow('start', function (data) {
                var id = data && (data.bs_kar || karIdOf(data.url));
                if (!K.playing && K.prev && id && karInList(K.prev, id)) { K.playing = K.prev; }
                K.prev = null; clearTimeout(K.prevT);
                if (K.playing && id && karInList(K.playing, id)) karStarted(id); else if (K.playing && data && !data.bs_kar) karEnd();
            });
            Lampa.Player.listener.follow('destroy', function () {
                var l = K.playing;
                karEnd();
                K.prev = l; clearTimeout(K.prevT);
                if (l) K.prevT = setTimeout(function () { K.prev = null; }, 1500);
            });
            if (Lampa.PlayerVideo && Lampa.PlayerVideo.listener) Lampa.PlayerVideo.listener.follow('timeupdate', karTime);
        } catch (e) { log('караоке', e && e.message); }
    }
    function karInList(l, id) { for (var i = 0; i < l.length; i++) if (l[i].bs_kar === id) return true; return false; }
    function karEnd() { var K = kar(); K.playing = null; K.now = ''; karNextHide(); if (K.screen) K.screen.paintQueue(); }
    /** «Дальше через 0:19»: за KAR_NEXT_S секунд до конца песни, если в плейлисте есть следующая. */
    function karTime(e) {
        var K = kar(), v = null, cur, dur, i, nx;
        if (!K.playing || !K.now) return;
        try { v = Lampa.PlayerVideo.video(); } catch (x) { v = null; }
        cur = e && typeof e.current === 'number' ? e.current : v ? +v.currentTime : NaN;
        dur = e && typeof e.duration === 'number' ? e.duration : v ? +v.duration : NaN;
        if (isNaN(cur) || isNaN(dur) || dur < 30) return karNextHide();
        for (i = 0; i < K.playing.length; i++) if (K.playing[i].bs_kar === K.now) break;
        nx = K.playing[i + 1];
        if (!nx || dur - cur > KAR_NEXT_S || dur - cur < 0) return karNextHide();
        karNextShow(nx.title, Math.ceil(dur - cur));
    }
    function karNextShow(title, left) {
        var K = kar(), el = K.nextEl;
        if (!el) {
            el = K.nextEl = div('bs-kar-next');
            div('bs-kar-next__l', el);
            div('bs-kar-next__t', el);
        }
        if (!el.parentNode) document.body.appendChild(el);
        var l = 'Дальше через ' + karDur(left);                // timeupdate — 10 раз в секунду: пишем, только когда сменилась секунда
        if (el.firstChild.textContent !== l) el.firstChild.textContent = l;
        if (el.lastChild.textContent !== title) el.lastChild.textContent = title;
    }
    function karNextHide() { var el = kar().nextEl; if (el && el.parentNode) el.parentNode.removeChild(el); }

    /* --- экран --- */
    function KaraokeScreen(object) {
        var self = this, K = kar(), html = div('bs-kar'), dead = false, d = null;
        var top, searchEl, noteEl, cats = [], catEls = [], headT, headH, abcBox, rowsBox, rows = [], qBox, qCnt, qList, btnSing, btnClear, hint;
        var cat = (K.cat !== 'find' && K.cat) || (new Date().getMonth() === 11 || new Date().getMonth() === 0 ? 'ny' : 'pop');
        var abcIn = null, list = [], off = 0, at = 0, area = 'cats', catAt = 0, abcAt = 0, letters = [], artist = '', query = '', btnAt = 0, artBack = null;
        this.create = function () { try { build(); } catch (e) { log('караоке:', e && e.message); } return this.render(); };
        this.render = function (js) { return js ? html : $(html); };
        function build() {
            karCss();
            top = div('bs-kar__top', html);
            var logo = div('bs-kar__logo', top), mic = div('bs-kar__mic', logo);
            mic.innerHTML = ICONS.mic || '';
            div('bs-kar__name', logo, 'Караоке');
            searchEl = div('bs-kar__search', top, 'Песня или исполнитель');
            noteEl = div('bs-kar__note', top, 'Песни с YouTube');
            var main = div('bs-kar__main', html), cb = div('bs-kar__cats', main), mid = div('bs-kar__mid', main);
            KAR_CATS.forEach(function (c) {
                if (c.sep) return div('bs-kar__sep', cb);
                var e = div('bs-kar__cat', cb, c.name);
                e.bsId = c.id;
                cats.push(c); catEls.push(e);
            });
            var head = div('bs-kar__head', mid);
            headT = div('bs-kar__ht', head); headH = div('bs-kar__hh', head);
            abcBox = div('bs-kar__abc hide', mid);
            rowsBox = div('bs-kar__rows', mid);
            for (var i = 0; i < KAR_N; i++) {
                var r = div('bs-kar__row hide', rowsBox);
                r.bsN = div('bs-kar__n', r);
                r.bsImg = document.createElement('img'); r.bsImg.className = 'bs-kar__img'; r.bsImg.setAttribute('alt', ''); r.appendChild(r.bsImg);
                var t = div('bs-kar__t', r);
                r.bsS = div('bs-kar__s', t); r.bsA = div('bs-kar__a', t);
                r.bsD = div('bs-kar__d', r); r.bsQ = div('bs-kar__qm', r);
                rows.push(r);
            }
            qBox = div('bs-kar__q', main);
            var qh = div('bs-kar__qh', qBox, 'Очередь');
            qCnt = div('bs-kar__qn hide', qh);
            qList = div('bs-kar__ql', qBox);
            var qb = div('bs-kar__qb', qBox);
            btnSing = div('bs-kar__b bs-kar__b--main', qb, '▶ Петь');
            btnClear = div('bs-kar__b', qb, 'Очистить');
            hint = div('bs-kar__hint', html);
            for (var j = 0; j < cats.length; j++) if (cats[j].id === cat) catAt = j;
            K.screen = self;
            headT.textContent = 'Загружаем песни…';
            karData(function (x) {
                if (dead) return;
                d = x;
                if (!d) { headT.textContent = 'Песни не загрузились'; headH.textContent = '· проверьте интернет и откройте «Караоке» ещё раз'; return; }
                setCat(cat);
                self.paintQueue();
            });
            self.paintQueue();
        }
        /* список: номера песен (или исполнители в «Исполнители А–Я») */
        function setCat(id, keepPos) {
            cat = K.cat = id; artist = ''; query = id === 'find' ? query : '';
            if (!d) return;
            if (id === 'fav' || id === 'rec') list = idsToList(karIds(id === 'fav' ? KAR_FAV : KAR_REC));
            else if (id === 'art') list = d.arts;
            else if (id === 'find') list = find(query);
            else list = d.c[id] || [];
            if (!keepPos) { off = 0; at = 0; }
            if (at > list.length - 1) at = Math.max(0, list.length - 1);   // сняли последнюю из «Мои песни» — фокус на живой строке
            if (off > at) off = at;
            if (!list.length && area === 'rows') area = 'cats';
            letters = [];
            if (id === 'art') { for (var i = 0; i < list.length; i++) if (!i || list[i].l !== list[i - 1].l) letters.push({ l: list[i].l, i: i }); }
            paintHead(); paintAbc(); paintRows(); paint();
        }
        function idsToList(ids) { var o = []; for (var i = 0; i < ids.length; i++) if (d.by.hasOwnProperty(ids[i])) o.push(d.by[ids[i]]); return o; }
        function find(q) {
            var w = karLow(q).split(/\s+/), o = [], i, x, t, j, ok;
            for (i = 0; i < d.s.length && o.length < 300; i++) {
                x = d.s[i]; if (!x) continue;
                t = karLow(x.s + ' ' + x.a); ok = true;
                for (j = 0; j < w.length && ok; j++) if (w[j] && t.indexOf(w[j]) < 0) ok = false;
                if (ok) o.push(i);
            }
            return o;
        }
        function catName(id) { for (var i = 0; i < cats.length; i++) if (cats[i].id === id) return cats[i].name; return ''; }
        function paintHead() {
            if (artist) { headT.textContent = artist; headH.textContent = '· ' + karSongs(list.length) + ' · «Назад» — к исполнителям'; }
            else if (cat === 'find') { headT.textContent = '«' + query + '»'; headH.textContent = list.length ? '· найдено: ' + karSongs(list.length) : '· ничего не нашли'; }
            else if (cat === 'art') { headT.textContent = 'Исполнители'; headH.textContent = '· ' + list.length + ' · ОК — песни исполнителя'; }
            else {
                headT.textContent = catName(cat);
                headH.textContent = list.length ? '· ' + karSongs(list.length) : cat === 'fav' ? '· удержите ОК на песне → «В Мои песни»' : cat === 'rec' ? '· здесь будут спетые песни' : '· пока пусто';
            }
            hint.textContent = cat === 'art' && !artist ? 'ОК — песни исполнителя' : 'ОК — в очередь · удержать ОК — петь сразу, в «Мои песни», все песни исполнителя';
        }
        function paintAbc() {
            var on = cat === 'art' && !artist && letters.length > 1;
            flipCls(abcBox, 'hide', !on);
            abcBox.innerHTML = ''; abcIn = null;
            if (!on) return;
            abcIn = div('bs-kar__abcin', abcBox);
            for (var i = 0; i < letters.length; i++) div('bs-kar__l', abcIn, letters[i].l);
            abcShift();
        }
        /** Строка букв — одна; едет (только transform) так, чтобы буква в фокусе была видна. Буква — 2.1em с полем. */
        function abcShift() {
            if (!abcIn) return;
            var fs = parseFloat((window.getComputedStyle ? getComputedStyle(abcIn.firstChild || abcIn).fontSize : '') || '') || 0;
            var w = abcBox.clientWidth, n = fs > 0 && w > 0 ? Math.max(5, Math.floor((w - 0.2 * fs) / (1.826 * fs))) : 15;   // буква 1.55em + .276em
            var x = Math.max(0, Math.min(abcAt - Math.floor(n / 2), letters.length - n)) * 1.826, v = x ? 'translate3d(-' + x + 'em,0,0)' : '';
            if (x) v = 'translate3d(-' + Math.round(x * fs) + 'px,0,0)';   // em буквы ≠ em строки: сдвиг в пикселях
            abcIn.style.webkitTransform = v; abcIn.style.transform = v;
        }
        function vis() { return cat === 'art' && !artist && letters.length > 1 ? KAR_N - 1 : KAR_N; }
        function paintRows() {
            var q = karIds(KAR_Q), i, r, v, x, n = vis();
            for (i = 0; i < KAR_N; i++) {
                r = rows[i]; v = i < n ? list[off + i] : undefined;
                if (v === undefined) { flipCls(r, 'hide', true); continue; }
                flipCls(r, 'hide', false);
                if (cat === 'art' && !artist) {
                    if (!v || !v.n) { flipCls(r, 'hide', true); continue; }
                    flipCls(r, 'bs-kar__row--art', true);
                    r.bsN.textContent = v.l; r.bsS.textContent = v.a; r.bsA.textContent = karSongs(v.n.length); r.bsD.textContent = ''; r.bsQ.textContent = '›';
                    flipCls(r.bsQ, 'bs-kar__qm--in', false);
                    continue;
                }
                flipCls(r, 'bs-kar__row--art', false);
                x = typeof v === 'number' ? d.s[v] : null;
                if (!x) { flipCls(r, 'hide', true); continue; }
                r.bsN.textContent = String(off + i + 1);
                var src = 'https://i.ytimg.com/vi/' + x.id + '/mqdefault.jpg';
                if (r.bsImg.getAttribute('src') !== src) r.bsImg.setAttribute('src', src);
                r.bsS.textContent = x.s; r.bsA.textContent = x.a || ' '; r.bsD.textContent = karDur(x.d);
                var inq = q.indexOf(x.id) >= 0;
                r.bsQ.textContent = inq ? '✓' : '+';
                flipCls(r.bsQ, 'bs-kar__qm--in', inq);
            }
        }
        this.paintQueue = function () {
            if (dead) return;
            var q = karIds(KAR_Q), i, x, it, now = K.now && d && d.by.hasOwnProperty(K.now) ? d.s[d.by[K.now]] : null;
            qList.innerHTML = '';
            qCnt.textContent = String(q.length);
            flipCls(qCnt, 'hide', !q.length);
            if (now) { div('bs-kar__ql-l', qList, 'Сейчас поёт'); qItem(now, true); }
            if (!d) return;
            if (q.length) div('bs-kar__ql-l', qList, now ? 'Дальше' : 'Споём');
            for (i = 0; i < q.length && i < (now ? 3 : 4); i++) { x = d.by.hasOwnProperty(q[i]) ? d.s[d.by[q[i]]] : null; if (x) qItem(x, false); }
            if (q.length > (now ? 3 : 4)) div('bs-kar__ql-more', qList, 'и ещё ' + karSongs(q.length - (now ? 3 : 4)));
            if (!q.length && !now) div('bs-kar__ql-e', qList, 'ОК на песне — и она здесь. Потом «▶ Петь».');
            paintRows();
            function qItem(s, cur) {
                it = div('bs-kar__qi' + (cur ? ' bs-kar__qi--now' : ''), qList);
                var im = document.createElement('img'); im.className = 'bs-kar__qimg'; im.setAttribute('alt', ''); im.src = 'https://i.ytimg.com/vi/' + s.id + '/mqdefault.jpg'; it.appendChild(im);
                var t = div('bs-kar__qt', it); div('bs-kar__qs', t, s.s); div('bs-kar__qa', t, s.a || ' ');
            }
        };
        function flipCls(el, c, on) { if (!el) return; var has = (' ' + el.className + ' ').indexOf(' ' + c + ' ') >= 0; if (has === !!on) return; el.className = on ? el.className + ' ' + c : (' ' + el.className + ' ').replace(' ' + c + ' ', ' ').replace(/^\s+|\s+$/g, ''); }
        /* фокус: свой (без Navigator) — одна строка с классом focus */
        var fEl = null;
        function focusEl() {
            if (area === 'search') return searchEl;
            if (area === 'cats') return catEls[catAt];
            if (area === 'abc') return abcIn ? abcIn.children[abcAt] : null;
            if (area === 'btns') return btnAt ? btnClear : btnSing;
            return rows[at - off];
        }
        function paint() {
            var el = focusEl();
            if (fEl && fEl !== el) flipCls(fEl, 'focus', false);
            fEl = el;
            if (el) flipCls(el, 'focus', true);
            for (var i = 0; i < catEls.length; i++) flipCls(catEls[i], 'bs-kar__cat--on', cats[i].id === cat || (cat === 'find' && false));
        }
        function rowsAt(n) {                                   // фокус на песню n: список едет так, чтобы она была видна
            if (n < 0 || n >= list.length) return;
            at = n;
            if (at < off) off = at; else if (at >= off + vis()) off = at - vis() + 1;
            paintRows();
        }
        function move(dir) {
            if (area === 'search') {
                if (dir === 'down') area = list.length && cat !== 'art' ? 'rows' : 'cats';
                else if (dir === 'right') area = 'btns';
            } else if (area === 'cats') {
                if (dir === 'up') { if (catAt) { catAt--; setCat(cats[catAt].id); } else area = 'search'; }
                else if (dir === 'down') { if (catAt < cats.length - 1) { catAt++; setCat(cats[catAt].id); } }
                else if (dir === 'right') area = list.length ? (letters.length > 1 && cat === 'art' ? 'abc' : 'rows') : 'btns';
                if (area === 'rows') rowsAt(at);
                if (area === 'abc') { abcAt = 0; abcShift(); }
            } else if (area === 'abc') {
                if (dir === 'left') { if (abcAt) abcAt--; else area = 'cats'; }
                else if (dir === 'right') { if (abcAt < letters.length - 1) abcAt++; }
                else if (dir === 'down') { area = 'rows'; rowsAt(at); }
                else if (dir === 'up') area = 'search';
                abcShift();
            } else if (area === 'rows') {
                if (dir === 'up') { if (at > 0) rowsAt(at - 1); else area = cat === 'art' && !artist && letters.length > 1 ? 'abc' : 'search'; }
                else if (dir === 'down') { if (at < list.length - 1) rowsAt(at + 1); }
                else if (dir === 'left') area = 'cats';
                else if (dir === 'right') area = 'btns';
            } else if (area === 'btns') {
                if (dir === 'left') area = list.length ? 'rows' : 'cats';
                else if (dir === 'up' && btnAt) btnAt = 0;
                else if (dir === 'up') area = 'search';
                else if (dir === 'down' && !btnAt) btnAt = 1;
                else if (dir === 'right' && !btnAt) btnAt = 1;
                if (area === 'rows') rowsAt(at);
            }
            paint();
        }
        function curSong() { var v = list[at]; return d && typeof v === 'number' && d.s[v] ? d.s[v] : null; }
        function toggleQueue(x) {
            var q = karIds(KAR_Q), i = q.indexOf(x.id);
            if (i >= 0) q.splice(i, 1); else q.push(x.id);
            karSave(KAR_Q, q);
            self.paintQueue();
            try { Lampa.Noty.show(i >= 0 ? 'Убрали из очереди' : 'В очереди: ' + q.length + ' · «▶ Петь» справа'); } catch (e) {}
        }
        function sing(first) {
            var q = karIds(KAR_Q);
            if (!d) { try { Lampa.Noty.show('Песни ещё загружаются, подождите'); } catch (e) {} return; }   // тестер 2.4.47: была ошибка JS
            if (first) { if (q.indexOf(first) >= 0) q.splice(q.indexOf(first), 1); q.unshift(first); karSave(KAR_Q, q); }
            if (!q.length) { try { Lampa.Noty.show('Очередь пуста: ОК на песне добавляет её'); } catch (e) {} return; }
            karPlay(d, q);
        }
        function enter() {
            if (area === 'search') return ask();
            if (area === 'cats') { area = list.length ? (cat === 'art' && letters.length > 1 ? 'abc' : 'rows') : area; if (area === 'rows') rowsAt(at); return paint(); }
            if (area === 'abc') { var L = letters[abcAt]; if (L) { area = 'rows'; off = Math.min(L.i, Math.max(0, list.length - vis())); rowsAt(L.i); } return paint(); }
            if (area === 'btns') {
                if (!btnAt) return sing();
                karSave(KAR_Q, []); self.paintQueue();
                try { Lampa.Noty.show('Очередь очищена'); } catch (e) {}
                return;
            }
            if (cat === 'art' && !artist) { var A = list[at]; if (A) openArtist(A.a); return; }
            var x = curSong();
            if (x) toggleQueue(x);
        }
        function artOf(a) { for (var i = 0; d && i < d.arts.length; i++) if (d.arts[i].a === a) return d.arts[i]; return null; }
        function openArtist(a) {
            var n = artOf(a);
            if (!n) return;
            artBack = { cat: cat, at: at, off: off, area: area };
            artist = a; list = n.n.slice(0); off = 0; at = 0; area = 'rows';
            paintHead(); paintAbc(); paintRows(); paint();
        }
        function long() {
            var x = area === 'rows' ? curSong() : null;
            if (!x || (cat === 'art' && !artist)) return enter();
            var q = karIds(KAR_Q), fav = karIds(KAR_FAV), items = [{ title: '▶ Петь сейчас', v: 'now' }, { title: q.indexOf(x.id) >= 0 ? 'Убрать из очереди' : '＋ В очередь', v: 'q' },
                { title: fav.indexOf(x.id) >= 0 ? 'Убрать из «Мои песни»' : '★ В «Мои песни»', v: 'fav' }];
            if (x.a && !artist && artOf(x.a)) items.push({ title: '♫ Все песни: ' + karEsc(x.a), v: 'art' });
            Lampa.Select.show({
                title: x.s + (x.a ? ' — ' + x.a : ''),                // заголовок ядро ставит как текст (.text), пункты — как HTML
                items: items,
                onBack: function () { Lampa.Controller.toggle('content'); },
                onSelect: function (it) {
                    Lampa.Controller.toggle('content');
                    if (it.v === 'now') sing(x.id);
                    else if (it.v === 'q') toggleQueue(x);
                    else if (it.v === 'art') openArtist(x.a);
                    else {
                        var f = karIds(KAR_FAV), i = f.indexOf(x.id);
                        if (i >= 0) f.splice(i, 1); else f.unshift(x.id);
                        karSave(KAR_FAV, f);
                        try { Lampa.Noty.show(i >= 0 ? 'Убрали из «Мои песни»' : 'Добавили в «Мои песни»'); } catch (e) {}
                        if (cat === 'fav') setCat('fav', true);
                    }
                }
            });
        }
        function ask() {
            try {
                Lampa.Input.edit({ free: true, title: 'Песня или исполнитель', nosave: true, value: query }, function (v) {
                    Lampa.Controller.toggle('content');
                    v = String(v || '').replace(/^\s+|\s+$/g, '').slice(0, 60);
                    if (!v || !d) return;
                    query = v; searchEl.textContent = v;
                    setCat('find');
                    area = list.length ? 'rows' : 'search';
                    if (area === 'rows') rowsAt(0);
                    paint();
                });
            } catch (e) { log('караоке поиск', e && e.message); }
        }
        function back() {
            if (artist) {
                var b = artBack; artist = '';
                if (b && b.cat === 'art') { list = d.arts; off = b.off; at = b.at; area = b.area; paintHead(); paintAbc(); paintRows(); paint(); }
                else if (b) { setCat(b.cat); off = b.off; at = b.at; area = b.area; rowsAt(at); paint(); }   // назад в тот же раздел, на ту же песню
                else setCat(cat);
                return;
            }
            if (area !== 'cats') { area = 'cats'; return paint(); }
            Lampa.Activity.backward();
        }
        this.start = function () {
            if (dead) return;
            var C = Lampa.Controller;
            C.add('content', {
                link: self,
                toggle: function () { paint(); },
                up: function () { move('up'); }, down: function () { move('down'); },
                left: function () { move('left'); }, right: function () { move('right'); },
                enter: enter, long: long, back: back
            });
            C.toggle('content');
        };
        this.pause = function () {};
        this.stop = function () {};
        this.destroy = function () { dead = true; if (K.screen === self) K.screen = null; if (html.parentNode) html.parentNode.removeChild(html); };
        // для проверок (tests/run.cjs, браузер)
        this.bs = { move: move, enter: enter, long: long, back: back, state: function () { return { area: area, cat: cat, at: at, off: off, n: list.length, artist: artist }; } };
    }
    function karCss() {
        if (document.getElementById('bs-kar-css')) return;
        var NIGHT = '#0B1326', DUSK = '#17213D', EVE = '#26345A', SCR = '#F3F5FA', FOG = '#A9B3CB', DIM = '#7E89A6', RED = '#FF5A5F';
        var flex = 'display:-webkit-box;display:-webkit-flex;display:flex', mid = '-webkit-box-align:center;-webkit-align-items:center;align-items:center';
        var grow = '-webkit-box-flex:1;-webkit-flex:1;flex:1;min-width:0', ell = 'white-space:nowrap;overflow:hidden;text-overflow:ellipsis';
        var c = '.bs-kar{position:relative;height:100%;box-sizing:border-box;padding:1.3em 3.6em 0 3.6em;color:' + SCR + ';background:' + NIGHT + ';overflow:hidden;font-size:1.09em}' +
            '.bs-kar__top{' + flex + ';' + mid + ';height:2.9em}' +
            '.bs-kar__logo{' + flex + ';' + mid + ';font-size:1.7em;font-weight:800;margin-right:1.2em}' +
            '.bs-kar__mic{width:1.25em;height:1.25em;border-radius:50%;background:' + RED + ';' + flex + ';' + mid + ';-webkit-box-pack:center;-webkit-justify-content:center;justify-content:center;margin-right:.45em}' +
            '.bs-kar__mic svg{width:.7em;height:.7em;color:#fff}' +
            '.bs-kar__search{' + grow + ';height:2.3em;line-height:2.3em;border-radius:1.15em;background:#1A2340;padding:0 1.1em;font-size:1.15em;color:' + FOG + ';' + ell + '}' +
            '.bs-kar__search.focus{background:' + SCR + ';color:' + NIGHT + ';box-shadow:0 0 0 .2em #fff}' +
            '.bs-kar__note{margin-left:1.2em;font-size:1.15em;color:' + FOG + ';white-space:nowrap}' +
            '.bs-kar__main{' + flex + ';margin-top:1em;height:29.9em}' +
            '.bs-kar__cats{width:13.2em;margin-right:1.3em}' +
            '.bs-kar__cat{height:2.3em;line-height:2.3em;border-radius:.65em;padding:0 .85em;font-size:1.15em;font-weight:600;color:#C9D1E6;' + ell + ';margin-bottom:.25em}' +
            '.bs-kar__cat--on{background:' + EVE + ';color:#fff;box-shadow:inset .2em 0 0 ' + RED + '}' +
            '.bs-kar__cat.focus{background:' + SCR + ';color:' + NIGHT + ';box-shadow:0 0 0 .2em #fff}' +
            '.bs-kar__sep{height:.08em;background:#1E2848;margin:.35em .7em .5em}' +
            '.bs-kar__mid{' + grow + ';margin-right:1.3em}' +
            '.bs-kar__head{' + ell + ';margin-bottom:.45em;height:1.8em;line-height:1.8em}' +
            '.bs-kar__ht{display:inline;font-size:1.35em;font-weight:800;margin-right:.4em}' +
            '.bs-kar__hh{display:inline;font-size:1.15em;color:' + FOG + '}' +
            '.bs-kar__abc{overflow:hidden;height:2.2em;margin-bottom:.35em;white-space:nowrap}.bs-kar__abcin{white-space:nowrap;padding:.2em 0 0 .2em}' +
            '.bs-kar__l{display:inline-block;width:1.55em;height:1.6em;line-height:1.6em;text-align:center;border-radius:.4em;background:#141C35;font-size:1.15em;font-weight:700;color:#C9D1E6;margin-right:.276em}' +
            '.bs-kar__l.focus{background:' + SCR + ';color:' + NIGHT + ';box-shadow:0 0 0 .2em #fff}' +
            '.bs-kar__row{' + flex + ';' + mid + ';height:3.15em;border-radius:.65em;background:#121A31;margin-bottom:.3em;padding:0 .8em 0 .4em}' +
            '.bs-kar__row.focus{background:' + SCR + ';color:' + NIGHT + ';box-shadow:0 0 0 .2em #fff}' +
            '.bs-kar__n{width:1.9em;text-align:right;font-size:1.15em;color:' + DIM + ';margin-right:.6em}' +
            '.bs-kar__img{width:4.1em;height:2.3em;object-fit:cover;border-radius:.35em;margin-right:.75em;background:#1A2340}' +
            '.bs-kar__row--art .bs-kar__img{display:none}' +
            '.bs-kar__t{' + grow + '}' +
            '.bs-kar__s{font-size:1.2em;font-weight:700;' + ell + ';line-height:1.25}' +
            '.bs-kar__a{font-size:1.15em;color:' + FOG + ';' + ell + ';line-height:1.25}' +
            '.bs-kar__d{font-size:1.15em;color:' + FOG + ';margin:0 .8em}' +
            '.bs-kar__qm{width:2em;height:2em;line-height:1.8em;text-align:center;border-radius:50%;border:.12em solid #3A4870;font-size:1.2em;color:#C9D1E6;box-sizing:border-box}' +
            '.bs-kar__qm--in{background:#1F6B4A;border-color:#1F6B4A;color:#fff}' +
            '.bs-kar__row.focus .bs-kar__n,.bs-kar__row.focus .bs-kar__a,.bs-kar__row.focus .bs-kar__d{color:#3C4766}' +
            '.bs-kar__row.focus .bs-kar__qm{border-color:' + NIGHT + ';color:' + NIGHT + '}.bs-kar__row.focus .bs-kar__qm--in{color:#fff}' +
            '.bs-kar__q{width:19em;border-radius:.9em;background:#121A31;padding:.9em;box-sizing:border-box;position:relative;height:100%}' +
            '.bs-kar__qh{font-size:1.35em;font-weight:800;' + flex + ';' + mid + '}' +
            '.bs-kar__qn{font-size:.85em;background:' + RED + ';border-radius:.7em;padding:0 .45em;margin-left:.45em;line-height:1.4}' +
            '.bs-kar__ql-l{font-size:1.15em;color:' + DIM + ';text-transform:uppercase;letter-spacing:.05em;margin:.6em 0 .2em}' +
            '.bs-kar__qi{' + flex + ';' + mid + ';padding:.3em;border-radius:.5em}' +
            '.bs-kar__qi--now{background:#1A2547;box-shadow:inset .16em 0 0 ' + RED + '}' +
            '.bs-kar__qimg{width:4.5em;height:2.55em;object-fit:cover;border-radius:.35em;margin-right:.6em}' +
            '.bs-kar__qt{' + grow + '}.bs-kar__qs{font-size:1.15em;font-weight:700;' + ell + '}.bs-kar__qa{font-size:1.15em;color:' + FOG + ';' + ell + '}' +
            '.bs-kar__ql-more,.bs-kar__ql-e{font-size:1.15em;color:' + FOG + ';margin-top:.5em}' +
            '.bs-kar__qb{position:absolute;left:.9em;right:.9em;bottom:.9em;' + flex + ';' + mid + '}' +
            '.bs-kar__b{height:2.3em;line-height:2.3em;border-radius:1.15em;background:' + EVE + ';font-size:1.15em;font-weight:700;padding:0 .9em;text-align:center}' +
            '.bs-kar__b--main{' + grow + ';background:' + RED + ';margin-right:.5em}' +
            '.bs-kar__b.focus{background:' + SCR + ';color:' + NIGHT + ';box-shadow:0 0 0 .2em #fff}' +
            '.bs-kar__hint{margin-top:.7em;font-size:1.15em;color:' + DIM + ';' + ell + '}' +
            '.bs-kar .hide{display:none}' +
            '.bs-kar-next{position:fixed;right:3.5%;top:5%;z-index:9999;max-width:34%;background:rgba(18,26,49,.94);border-radius:.9em;padding:.8em 1.1em;color:' + SCR + ';box-shadow:0 .6em 2em rgba(0,0,0,.5)}' +
            '.bs-kar-next__l{font-size:1.15em;color:' + FOG + '}.bs-kar-next__t{font-size:1.35em;font-weight:800;' + ell + '}';
        var st = document.createElement('style');
        st.id = 'bs-kar-css';
        st.textContent = c;
        (document.head || document.body).appendChild(st);
    }
