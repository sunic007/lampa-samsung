/*
 * «Продолжить с места» — как у Netflix: один ОК, и фильм или серия идут дальше с того же места, из того же источника,
 * в той же озвучке.
 *
 *  Память. Во время просмотра через источники Skaz (BSFix.current() — видео пошло из плагина) запоминаем карточку,
 *  сезон, серию, позицию и длительность: bs_resume, до MAX записей, свежие сверху. Досмотренный фильм (>92 %)
 *  из списка уходит; досмотренная серия помечается done — продолжать будем со следующей.
 *  Запуск. Открываем карточку (как Lampa), на ней — кнопку Skaz (тот же обработчик, что у пульта). Сериал: плагин сам
 *  ставит источник, сезон и озвучку из своей памяти (online_watched_last) и умеет сразу включить серию
 *  (lampac_continue_episode в объекте экрана) — мы этот номер добавляем при открытии экрана источников. Фильм: когда
 *  плагин нарисует список, выбираем то, что он сам предлагает продолжить (uiPickResume), — как автоподбор в bsfix.js.
 *  Позицию внутри видео восстанавливает сама Lampa (таймлайн). Lampa.Timeline — главный источник: при запуске берём
 *  то место, что свежее (наше или Lampa/CUB), досмотренную в Lampa серию считаем досмотренной; нет timeline у
 *  плеера — пишем место в Lampa сами (Timeline.update). Нет API (старая Lampa) — только наша память.
 *
 *  Ряды на главной (Lampa.ContentRows ядра 3.x): «Продолжить с места» и «Новые серии ваших сериалов» — см.
 *  «ряды на главной» ниже. (1.7.0–1.7.11 был свой ряд «Продолжить с места» в обход API — дублировал родной ряд Lampa,
 *  убран в 1.7.12; теперь в нём и фильмы, ОК продолжает с места.) Продолжение — ещё и плитками панели ТВ (bshub.js).
 *  Панель ТВ (Smart Hub) — bshub.js: берёт отсюда hubItems(); нажатие плитки (bs_resume в action_data) ловит noteResume.
 *  Новые серии: для досмотренных до конца сериалов раз в 12 часов спрашиваем TMDB о последней вышедшей серии; вышла
 *  новая — метка «Новая серия» на карточке и тихое уведомление при запуске (один раз на серию).
 */
var BSContinue = (function () {
    var MAX = 20, DONE = 0.92, KEY = 'bs_resume';

    function lsGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
    function lsSet(k, v) { try { window.localStorage.setItem(k, v); } catch (e) {} }
    function on(k, def) { var v = lsGet(k); return v === null ? def : v === 'true'; }
    function log(a, b) { try { console.log('BS continue', a, b === undefined ? '' : b); } catch (e) {} }
    function esc(t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
    function quiet(t, time) {
        try { if (window.BSSkaz && BSSkaz.toast) return BSSkaz.toast(t, time || 6000); } catch (e) {}
        try { Lampa.Noty.show(esc(t), { time: time || 6000 }); } catch (e) {}
    }

    /* ---------- память ---------- */

    function load(reportError) {
        var list = [];
        try { list = JSON.parse(window.localStorage.getItem(KEY) || '[]') || []; } catch (e) { if (reportError) throw e; }
        return Object.prototype.toString.call(list) === '[object Array]' ? list.filter(function (r) { return r && r.card && r.card.id; }) : [];
    }
    function save(list) { lsSet(KEY, JSON.stringify(list.slice(0, MAX))); }
    function keyOf(card) { return String(card.source || 'tmdb') + ':' + card.id; }
    /* У TMDB фильм и сериал могут иметь один и тот же номер: запись помнит тип (mt: 'tv' | 'movie') и находится только
     * для карточки того же типа. Старые записи без типа находятся, как раньше, по номеру (запись своего типа — первой). */
    function kind(card) { return isTv(card) ? 'tv' : 'movie'; }
    function find(list, card) {
        var k = keyOf(card), t = kind(card), loose = -1;
        for (var i = 0; i < list.length; i++) {
            if (keyOf(list[i].card) !== k) continue;
            if (list[i].mt === t) return i;
            if (!list[i].mt && loose < 0) loose = i;
        }
        return loose;
    }

    var CARD_FIELDS = ['id', 'title', 'name', 'original_title', 'original_name', 'poster_path', 'backdrop_path', 'release_date',
        'first_air_date', 'number_of_seasons', 'source', 'img', 'poster', 'vote_average', 'original_language'];
    function slim(card) {
        var o = {};
        for (var i = 0; i < CARD_FIELDS.length; i++) if (card[CARD_FIELDS[i]] !== undefined && card[CARD_FIELDS[i]] !== null) o[CARD_FIELDS[i]] = card[CARD_FIELDS[i]];
        return o;
    }
    function isTv(card) { return !!(card.name || card.original_name || card.number_of_seasons || card.first_air_date); }

    /** Записать позицию. card — карточка Lampa; s/e — сезон и серия (у фильма 0); pos/dur — секунды; meta — откуда
     *  играло: {src — плагин (id bssources.js), voice — озвучка, q — качество}; нет — прежнее из записи. */
    var META = ['src', 'voice', 'q'];
    function record(card, s, e, pos, dur, now, meta) {
        if (!card || !(card.id > 0) || !(dur > 120) || !(pos >= 0)) return null;
        now = now || Date.now();
        var list = load(), i = find(list, card), done = pos / dur >= DONE;
        var old = i >= 0 ? list[i] : null;
        if (i >= 0) list.splice(i, 1);
        if (!isTv(card) && done) { save(list); return null; }         // фильм досмотрен — продолжать нечего
        if (pos < 30 && !done && !(old && old.s === (s | 0) && old.e === (e | 0))) {
            // включили и сразу закрыли новую серию/фильм — прежнюю запись не теряем
            if (old) list.unshift(old);
            save(list);
            return old;
        }
        var r = { card: slim(card), mt: kind(card), s: s | 0, e: e | 0, pos: Math.floor(pos), dur: Math.floor(dur), at: now, done: done };
        if (old && old.news) r.news = old.news;
        if (old && old.checked) r.checked = old.checked;
        for (var k = 0; k < META.length; k++) {
            var mv = meta && meta[META[k]] ? meta[META[k]] : old && old[META[k]];
            // качество — только проверенное по кадру этого запуска (realQ): знаем, откуда играет сейчас (meta.src), а кадра
            // не видели — прежнюю метку не переносим (она от другого запуска, возможно другого источника)
            if (META[k] === 'q' && meta && meta.src && !meta.q) mv = '';
            if (mv) r[META[k]] = String(mv).slice(0, 40);
        }
        list.unshift(r);
        save(list);
        return r;
    }

    /** Подпись: «S2 E5 · осталось 23 мин», «S2 E6 — следующая», «осталось 1 ч 05 мин». */
    function label(r) {
        if (r.news) return 'Новая серия S' + r.news.s + ' E' + r.news.e;
        var left = Math.max(0, r.dur - r.pos), m = Math.round(left / 60), t;
        t = m >= 60 ? Math.floor(m / 60) + ' ч ' + (m % 60 < 10 ? '0' : '') + (m % 60) + ' мин' : Math.max(1, m) + ' мин';
        if (!r.s && !r.e) return 'осталось ' + t;
        if (r.done) return 'S' + r.s + ' E' + (r.e + 1) + ' — следующая';
        return 'S' + r.s + ' E' + r.e + ' · осталось ' + t;
    }

    /* ---------- таймлайн Lampa (Lampa.Timeline) ---------- */
    /* Lampa хранит своё место просмотра (file_view, синхронизация CUB). Наша запись — запасная: решаем по той, что
     * свежее (штамп updated есть в Lampa 3.x; нет штампа — по тому, где позиция дальше). В Lampa пишем только когда
     * плагин не передал плееру timeline (иначе Lampa пишет сама) — простым объектом, без функций (handler из view()
     * в $.param не попадает). Старые сборки Lampa без Timeline.view/update — всё как раньше, только наша память. */

    /** Хеш и привязка таймлайна Lampa — как в Timeline.watched/watchedEpisode. null — API нет или карточка без названия. */
    function lampaKey(card, s, e) {
        try {
            var T = Lampa.Timeline;
            if (!card || !T || typeof T.view !== 'function' || !Lampa.Utils || typeof Lampa.Utils.hash !== 'function') return null;
            s = s | 0; e = e | 0;
            var tv = s > 0 && e > 0, name = tv ? (card.original_name || card.original_title) : (card.original_title || card.original_name);
            if (!name) return null;
            var hash = Lampa.Utils.hash(tv ? [s, s > 10 ? ':' : '', e, name].join('') : name);
            var meta = null;
            if (typeof T.link === 'function') { try { meta = T.link(card, s, e) || null; } catch (x) { meta = null; } }
            return { hash: hash, meta: meta };
        } catch (x) { return null; }
    }

    /** Место из Lampa: {time, percent, duration, updated} — только числа (handler и прочее не берём). null — нет. */
    function lampaView(card, s, e) {
        var k = lampaKey(card, s, e);
        if (!k) return null;
        try {
            var v = k.meta ? Lampa.Timeline.view(k.hash, k.meta) : Lampa.Timeline.view(k.hash);
            if (!v) return null;
            return { time: +v.time || 0, percent: +v.percent || 0, duration: +v.duration || 0, updated: +v.updated || 0 };
        } catch (x) { return null; }
    }

    /** Ядро 3.5.4 штампует свои отметки серий не точным временем, а «начало минуты + сезон·1000 + серия» (секунды
     *  теряются; 3.5.3 и фильмы — точные мс). Такой штамп узнаём по остатку от минуты. s, e — сезон и серия записи. */
    function minuteStamp(updated, s, e) {
        s = s | 0; e = e | 0;
        return e > 0 && s >= 0 && s * 1000 + e < 60000 && updated % 60000 === s * 1000 + e;
    }

    /** Чья запись главнее: ours — {pos, dur, at[, s, e]}, tl — {time, percent, duration, updated}. 'ours' | 'lampa' | ''.
     *  s, e — сезон и серия, если их нет в ours. Штамп Lampa округлён до минуты (ядро 3.5.4) и наша запись в той же
     *  минуте — по времени не решить: оставляем место Lampa (его пишет сам плеер ядра и синхронизация CUB; ошибёмся —
     *  потеряем меньше минуты, а затерев — свежее место, возможно с другого устройства). */
    function pickLater(ours, tl, s, e) {
        var tlTime = tl ? (+tl.time || 0) || (tl.percent > 0 && (tl.duration || (ours && ours.dur)) ? Math.round(tl.percent / 100 * (tl.duration || ours.dur)) : 0) : 0;
        var has = !!(tl && (tlTime > 0 || tl.percent > 0));
        if (!ours || !(ours.pos > 0)) return has ? 'lampa' : '';
        if (!has) return 'ours';
        if (tl.updated > 0 && ours.at > 0) {
            if (minuteStamp(tl.updated, s === undefined ? ours.s : s, e === undefined ? ours.e : e) &&
                Math.floor(ours.at / 60000) === Math.floor(tl.updated / 60000)) return 'lampa';
            return ours.at > tl.updated ? 'ours' : 'lampa';
        }
        return ours.pos > tlTime ? 'ours' : 'lampa';
    }

    /** Поправить timeline плеера нашей записью, если она свежее: Lampa сама перемотает на time и запишет место
     *  (и в CUB). Только не досмотренное и с разницей больше 30 с. Вернёт true, если поправили. */
    function mergeTimeline(tl, rec) {
        if (!tl || !rec || rec.done || !(rec.dur > 120) || !(rec.pos > 30) || rec.pos / rec.dur >= 0.9) return false;
        if (pickLater(rec, tl) !== 'ours' || Math.abs(rec.pos - (+tl.time || 0)) <= 30) return false;
        tl.time = rec.pos;
        tl.percent = Math.round(rec.pos / rec.dur * 100);
        if (!(tl.duration > 0)) tl.duration = rec.dur;
        return true;
    }

    /** Записать место в таймлайн Lampa официальным Timeline.update — простыми полями. */
    function lampaSave(k, pos, dur) {
        try {
            var T = Lampa.Timeline;
            if (!k || !T || typeof T.update !== 'function' || !(dur > 0) || !(pos >= 0)) return false;
            var p = { hash: k.hash, percent: Math.min(100, Math.round(pos / dur * 100)), time: Math.round(pos), duration: Math.round(dur) };
            if (k.meta && k.meta.card) {
                p.card = String(k.meta.card);
                if (k.meta.season !== undefined) p.season = k.meta.season | 0;
                if (k.meta.episode !== undefined) p.episode = k.meta.episode | 0;
            }
            T.update(p);
            return true;
        } catch (x) { log('timeline', x.message); return false; }
    }

    /* ---------- что сейчас играет ---------- */

    var cur = null;     // {card, s, e, pos, dur}

    /* «История» Lampa (и её ряд «Продолжить просмотр») пополняется, когда человек сам нажимает файл в источнике. Фильм
     * из Telegram («▶️ Смотреть») и автопереход включают файл без нажатия — и в истории его не было. Нет в истории —
     * добавляем так же, как источник (Favorite.add с лимитом 100). */
    function toHistory(card) {
        try {
            var list = Lampa.Favorite.get({ type: 'history' }) || [];
            for (var i = 0; i < list.length; i++) if (list[i] && list[i].id === card.id && isTv(list[i]) === isTv(card)) return;   // id фильмов и сериалов TMDB пересекаются
            Lampa.Favorite.add('history', card, 100);
        } catch (e) {}
    }
    function activeCard() {
        try {
            var a = Lampa.Activity.active() || {};
            var c = a.movie || a.card || (a.object && (a.object.movie || a.object.card)) || null;
            return c && c.id > 0 ? c : null;
        } catch (e) { return null; }
    }

    /** Откуда играет (для «Продолжить» и строки источника на карточке «Стрима»): плагин — по экрану под плеером
     *  (bssources.js), озвучка — выбор плагина (getChoice). Качество: qc — метка источника у адреса, что играет («1080p»,
     *  «4K») — это его обещание, людям её не показываем; q ставит onTime по настоящему кадру (realQ). Аудит 2026-12-19
     *  (BUG-005): под метками «1080» и «4K» шло видео 1280×533 — строка источника на карточке обещала то, чего нет.
     *  Не знаем — нет поля. */
    function playMeta(data, lp) {
        var m = {};
        try {
            var a = Lampa.Activity.active(), o = window.BSSources && typeof BSSources._compOwner === 'function' ? BSSources._compOwner(a && a.component) : '';
            if (o) m.src = o;
        } catch (e) {}
        try {
            var ch = lp && lp.comp && typeof lp.comp.getChoice === 'function' ? lp.comp.getChoice() : null;
            if (ch && typeof ch.voice_name === 'string' && ch.voice_name) m.voice = ch.voice_name;
        } catch (e) {}
        try {
            var qs = data && data.quality, url = data && data.url;
            if (qs && typeof qs === 'object' && typeof url === 'string') {
                for (var k in qs) {
                    if (!Object.prototype.hasOwnProperty.call(qs, k)) continue;
                    var u = qs[k] && typeof qs[k] === 'object' ? qs[k].url : qs[k];
                    if (u === url && /^(\d{3,4}p|[248]K)$/i.test(k)) { m.qc = k; break; }
                }
            }
        } catch (e) {}
        return m;
    }

    /** Качество по настоящему кадру: ширина видео (у кино 2,39:1 высота меньше «своей»: 1920×800 — это 1080p), те же
     *  границы, что у сторожа плеера (playerguard.js playingQuality). Ширины нет (плеер её не отдаёт) — ''. */
    function realQ() {
        var w = 0, h = 0, v = null;
        try { v = Lampa.PlayerVideo.video(); w = +(v && v.videoWidth) || 0; h = +(v && v.videoHeight) || 0; } catch (e) {}
        if (!(w > 0)) { try { v = document.querySelector('video'); w = +(v && v.videoWidth) || 0; h = +(v && v.videoHeight) || 0; } catch (e) {} }
        if (!(w > 0)) return '';
        // ступень — по большей из оценок: ширина (кино 2,39:1 — 1920×800 это 1080p) и высота (анаморф 1440×1080 — 1080p,
        // DVD 720×480 — 480p; ревью Codex 2026-12-19)
        var T = ['360p', '480p', '720p', '1080p', '1440p', '4K'];
        var bw = w >= 3200 ? 5 : w >= 2200 ? 4 : w >= 1700 ? 3 : w >= 1100 ? 2 : w >= 700 ? 1 : 0;
        var bh = h >= 2000 ? 5 : h >= 1300 ? 4 : h >= 1000 ? 3 : h >= 700 ? 2 : h >= 460 ? 1 : 0;
        return T[Math.max(bw, bh)];
    }
    function onStart(data) {
        // следующая серия в том же плеере — 'destroy' не было, сохраняем прежнюю
        if (cur && cur.dur > 120) {
            record(cur.card, cur.s, cur.e, cur.pos, cur.dur, 0, cur.meta);
            if (cur.lk && cur.pos > 30) lampaSave(cur.lk, cur.pos, cur.dur);
        }
        cur = null;
        try {
            // история Lampa — для фильма из любого источника (Telegram и автопереход включают файл без нажатия)
            // не фильм карточки: трейлер YouTube, каналы (IPTV, «Телеканалы») поверх открытой карточки
            var other = data && (data.iptv || data.bstv || /youtube\.com|youtu\.be/i.test(String(data.url || '')));
            var hc = (data && (data.card || data.movie)) || (other ? null : activeCard());
            if (hc && hc.id > 0) toHistory(hc);
        } catch (e) {}
        try {
            // только видео из источников Skaz: продолжить можно только через них
            var lp = window.BSFix && BSFix.current && BSFix.current();
            if (!lp) return;
            var card = (data && (data.card || data.movie)) || activeCard();
            if (!card || !(card.id > 0)) return;
            cur = { card: card, s: (data && data.season) | 0, e: (data && data.episode) | 0, pos: 0, dur: 0, saved: 0, lsaved: 0, lk: null, meta: playMeta(data, lp) };
            if (data && data.timeline) {
                // место ставит Lampa по timeline — наша запись свежее и дальше? подсказываем ей
                if (mergeTimeline(data.timeline, last(card, cur.s, cur.e))) log('место из нашей памяти', data.timeline.time);
            } else cur.lk = lampaKey(card, cur.s, cur.e);          // плагин не дал timeline — место в Lampa пишем сами
        } catch (e) { cur = null; }
    }

    function onTime(e) {
        if (!cur || !e) return;
        var d = typeof e.duration === 'number' ? e.duration : 0, c = typeof e.current === 'number' ? e.current : 0;
        if (d > 0 && isFinite(d)) cur.dur = d;
        if (c > 0) cur.pos = c;
        // качество — по кадру: пока не узнали — на каждом такте, дальше — перед записью (авто-поток меняет качество на ходу)
        if (cur.meta && (!cur.meta.q || Date.now() - cur.saved > 15000)) { var rq = realQ(); if (rq) cur.meta.q = rq; }
        if (Date.now() - cur.saved > 15000 && cur.dur > 120 && cur.pos > 30) { cur.saved = Date.now(); record(cur.card, cur.s, cur.e, cur.pos, cur.dur, 0, cur.meta); }
        if (cur.lk && Date.now() - cur.lsaved > 60000 && cur.dur > 120 && cur.pos > 30) { cur.lsaved = Date.now(); lampaSave(cur.lk, cur.pos, cur.dur); }
    }

    function onStop() {
        if (cur && cur.dur > 120) {
            record(cur.card, cur.s, cur.e, cur.pos, cur.dur, 0, cur.meta);
            if (cur.lk && cur.pos > 30) lampaSave(cur.lk, cur.pos, cur.dur);
        }
        cur = null;
        setTimeout(function () { try { if (window.BSHub) BSHub.push(); } catch (e) {} }, 3000);
    }

    /* ---------- запуск с места ---------- */

    var pending = null;   // {id, tv, episode, until} — экран источников открыт, ждём список
    var want = null;      // {id, until} — открывается карточка, которую надо продолжить

    /* Карточку Lampa подменяет полными данными TMDB ещё до 'complite' — метку в ней не донести. Поэтому «продолжить»
     * помним здесь: из resume() и из плитки панели ТВ (bs_resume в action_data → объект экрана Lampa). */
    function noteResume(o) {
        if (o && o.component === 'full' && o.card && o.card.bs_resume) {
            want = { id: o.card.id, until: Date.now() + 90000 };
            delete o.card.bs_resume;
        }
    }

    /** Продолжить: открыть карточку и источники Skaz; дальше — handleFull и onDraw. */
    function resume(r) {
        if (!r || !r.card) return;
        var card = slim(r.card);
        want = { id: card.id, until: Date.now() + 90000 };
        try {
            Lampa.Activity.push({ url: '', component: 'full', id: card.id, method: isTv(card) ? 'tv' : 'movie', card: card, source: card.source || 'tmdb' });
        } catch (e) { log('push', e.message); }
    }

    /** Номер серии, которую включить: из памяти плагина (там источник/озвучка/сезон), +1, если мы видели её досмотренной. */
    /* Память плагинов «что смотрели последним» (online_watched_last) у каждого плагина своя (bssources.js: общие ключи,
     * снимки bs_src_snap_<кто>); на карточке действуют ключи Skaz. Смотрели через Z01 — его запись лежит в снимке:
     * читаем память того источника, где смотрели (src), иначе «Продолжить» брало чужую серию или не знало сезона
     * (проверка 2026-12-05; так было и в 2.4.24). Источник не известен — действующая память, потом снимки. */
    function watchedMaps(src) {
        var S = window.BSSources, own = null, out = [];
        try { if (src && S && typeof S.sharedOf === 'function') own = S.sharedOf(src, 'online_watched_last'); } catch (e) {}
        if (typeof own === 'string' && own) { try { own = JSON.parse(own); } catch (e) { own = null; } }
        if (own && typeof own === 'object') return [own];
        try { if (!src && S && typeof S.sharedAll === 'function') out = S.sharedAll('online_watched_last'); } catch (e) { out = []; }
        if (!out.length) { try { out = [Lampa.Storage.cache('online_watched_last', 5000, {}) || {}]; } catch (e) { out = []; } }
        return out.map(function (m) { if (typeof m === 'string' && m) { try { return JSON.parse(m); } catch (e) { return null; } } return m; }).filter(function (m) { return m && typeof m === 'object'; });
    }
    function watchedLast(card, src) {
        try {
            var id = Lampa.Utils.hash(card.number_of_seasons || card.original_name ? card.original_name : card.original_title), maps = watchedMaps(src);
            for (var i = 0; i < maps.length; i++) if (maps[i][id]) return maps[i][id];
        } catch (e) {}
        return null;
    }
    function targetEpisode(card, r) {
        var w = watchedLast(card, r && r.src);
        var s = w && parseInt(w.season, 10) || (r && r.s) || 0, ep = w && parseInt(w.episode, 10) || (r && r.e) || 0;
        // у нас серия не досмотрена, а в Lampa (в т. ч. с другого устройства через CUB) — досмотрена и свежее: следующая
        if (r && !r.done && r.s === s && r.e === ep) {
            var tl = lampaView(card, s, ep);
            if (tl && tl.percent >= DONE * 100 && pickLater(r, tl) === 'lampa') r = { s: r.s, e: r.e, done: true, news: r.news };
        }
        if (r && r.done && r.s === s && r.e === ep) ep++;
        if (r && r.news && r.done && r.news.s === s) ep = Math.max(ep, r.e + 1);
        return { season: s, episode: ep, known: !!w };
    }

    function handleFull(e) {
        var obj = e && e.object, card = (obj && obj.card) || (e && e.data && e.data.movie);
        if (!want || !card || card.id != want.id || Date.now() > want.until) return;
        want = null;                                             // назад на карточку — снова не запускаем
        var r = null, list = load(), i = find(list, card);
        if (i >= 0) r = list[i];
        var tv = isTv(card), t = tv ? targetEpisode(card, r) : null;
        // номер серии — только когда плагин помнит сезон (иначе включилась бы серия из другого сезона)
        pending = { id: card.id, tv: tv, episode: t && t.known ? t.episode : 0, until: Date.now() + 60000 };
        var tries = 0;
        var say = function () { quiet(tv && pending && pending.episode ? 'Продолжаю: сезон ' + t.season + ', серия ' + t.episode : 'Продолжаю с места', 3000); };
        var curAct = function () { try { return Lampa.Activity.active(); } catch (e) { return null; } };
        var pressing = pending, origin = curAct(), waited = false;
        (function press() {
            if (!pending || pending !== pressing || pending.id !== card.id) return;
            if (curAct() !== origin) { pending = null; return; }
            /* Источник — тот, где смотрели (r.src), нет его — по порядку поиска «Смотреть» (правило 22), под заставкой
             * (bssources.js playOn). Раньше жали первую кнопку .lampac--button — это Skaz, даже если смотрели через
             * Z01 или Skaz без подписки (проверка 2026-12-05). playOn нет (старый bssources) — как было. */
            var S = window.BSSources, can = !!(S && typeof S.playOn === 'function' && e.body), ok = false;
            // плагины источников грузятся после главной (bssources.js): «Продолжить» сразу после запуска ждёт, пока загрузка
            // кончится (settled), и только потом выбирает источник — тот, где смотрели, иначе по правилу 22; попытки не тратим
            try { if (can && typeof S.pending === 'function' && typeof S.settled === 'function' && S.pending()) { if (!waited) { waited = true; S.settled(function () { waited = false; press(); }); } return; } } catch (x) {}
            // кнопка источника, где смотрели, появляется на карточке не сразу (плагин грузится) — ждём её до 2 с
            try {
                if (can && r && r.src && tries < 8 && typeof S.sourcesInfo === 'function') {
                    var btns = [], there = false;
                    e.body.find('.buttons--container > .full-start__button').each(function () { btns.push($(this)); });
                    S.sourcesInfo(btns).forEach(function (x) { if (x.key === r.src && x.loaded) there = true; });
                    if (!there) { tries++; return setTimeout(press, 250); }
                }
            } catch (x) { log('продолжить', x.message); }
            try { ok = can && !!S.playOn(e.body, card, (r && r.src) || ''); } catch (x) { log('продолжить', x.message); }
            if (ok) return say();
            if (can && ++tries < 12) return setTimeout(press, 250);   // кнопки источников ещё не появились на карточке
            var btn = e.body && e.body.find('.lampac--button').first();
            if (!btn || !btn.length) {
                if (++tries < 12) return setTimeout(press, 250);
                pending = null;
                return quiet('Источники не загрузились — выберите вручную');
            }
            say();
            btn.trigger('hover:enter');
        })();
    }

    /* Экран источников открывается через Activity.push из плагина — сериалу добавляем номер серии, которую плагин
     * сам включит после отрисовки списка (lampac_continue_episode). Свой номер плагина заменяем: он не знает, что
     * серия досмотрена, и включил бы её заново.
     * «Онлайн» / «Смотреть» на начатом (bs_online_resume, вкл.): так же — сериал сразу со своей серии (досмотрена —
     * следующая), фильм — с места (onDraw). Не начатое — экран источников как обычно. */
    function autoResume(o) {
        // задание другого фильма или просроченное — не наше: экран не-Lampac (Online Mod, Lordfilm) его не забирает,
        // и оно минуту не давало включиться следующему фильму (браузер, 2026-11-17: после «Дюны» — «Монте-Кристо»)
        if (pending && (Date.now() > pending.until || !o.movie || pending.id != o.movie.id)) pending = null;
        if (pending || o.lampac_continue_episode || !o.movie || !(o.movie.id > 0)) return;
        if (streamEpisode(o.movie)) return;                 // «Эпизоды» «Стрима»: серию выбрал человек — её ставит bsstream.js
        try { if (window.BSSources && BSSources.wasCancelled && BSSources.wasCancelled(o.movie.id)) return; } catch (e) {}   // «Назад» на заставке
        var list = load(), i = find(list, o.movie), bot = window.BS_BOT_PLAY;
        // «▶️ Смотреть» из бота на сериале, который ещё не смотрели: сразу 1-я серия, а не список серий
        // (плагин помнит сериал сам — смотрели через другой источник, устройство или больше 20 фильмов назад — его серия)
        if (i < 0 && isTv(o.movie) && bot && bot.id == o.movie.id && Date.now() < bot.until && !skazAsksContinue() && !targetEpisode(o.movie, null).known) {
            window.BS_BOT_PLAY = null;
            o.lampac_continue_episode = 1;
            quiet('Включаю: сезон 1, серия 1', 3000);
            log('из бота — сериал с 1-й серии', o.movie.id);
            return;
        }
        if (i < 0) {
            // фильм ещё не смотрели — «Смотреть» сразу включает русскую озвучку (bs_ru_auto), если в Skaz не выбрано иное
            if (!isTv(o.movie) && on('bs_ru_auto', true) && !skazWantsOriginal()) {
                pending = { id: o.movie.id, tv: false, episode: 0, until: Date.now() + 60000, ru: true, depth: 0 };
                quiet('Включаю русскую озвучку', 3000);
                log('фильм — сразу по-русски', o.movie.id);
            }
            return;
        }
        if (!on('bs_online_resume', true)) return;
        var r = list[i];
        if (isTv(o.movie) && skazAsksContinue()) return;    // Skaz уже спросил «Продолжить?» — его ответ, в том числе «Нет», не перебиваем
        if (isTv(o.movie)) {
            var t = targetEpisode(o.movie, r);
            if (!t.known || !t.episode) return;                 // плагин не помнит источник/сезон — пусть выбирают
            o.lampac_continue_episode = t.episode;
            quiet('Продолжаю: сезон ' + t.season + ', серия ' + t.episode, 3000);
        } else {
            pending = { id: o.movie.id, tv: false, episode: 0, until: Date.now() + 60000 };
            quiet('Продолжаю с места', 3000);
        }
        log('онлайн — сразу с места', o.movie.id);
    }

    /* Skaz — один из источников, не главный по умолчанию в логике: автозапуск — на экране любого онлайн-источника из
     * списка (Skaz и bssources.js: Z01, Vod, Online Mod, Showy…). Плагины на Lampac понимают lampac_continue_episode и
     * рисуют список через uiDraw (onDraw); остальным эти поля просто не мешают. */
    /** В «Эпизодах» «Стрима» (bsstream.js) выбрали серию этого сериала — своё продолжение и подсказку не ставим. */
    function streamEpisode(m) {
        try {
            var B = window.BSStream, w = B && typeof B.on === 'function' && B.on() && B._state && B._state.ep;
            return !!(w && m && w.id == m.id);
        } catch (e) { return false; }
    }
    function lampacScreen(o) {
        if (!o || !o.component || o.component === 'bs_turkru') return false;
        if (o.component === 'lampacskaz') return true;
        var list = window.BSSources && window.BSSources.list || [];
        for (var i = 0; i < list.length; i++) if ((list[i].comp || []).indexOf(o.component) >= 0) return true;
        return false;
    }

    function hookPush() {
        var A = Lampa.Activity, push = A.push;
        if (!push || push.__bsCont) return;
        A.push = function (o) {
            if (pending && !lampacScreen(o)) pending = null;
            try { noteResume(o); } catch (e) {}
            try {
                if (lampacScreen(o) && pending && pending.tv && pending.episode && Date.now() < pending.until &&
                    o.movie && o.movie.id == pending.id) {
                    o.lampac_continue_episode = pending.episode;
                    pending = null;
                } else if (lampacScreen(o)) autoResume(o);
            } catch (e) {}
            return push.apply(this, arguments);
        };
        A.push.__bsCont = true;
        var backward = A.backward;
        if (backward) A.backward = function () { pending = null; return backward.apply(this, arguments); };
    }

    /** Насколько вариант — русская озвучка: дубляж 3, многоголосый/профессиональный 2, прочая русская 1,
     *  не русская (украинская, оригинал, субтитры, казахская, узбекская, турецкая…) −1. */
    var NOT_RU = /укр|ukr|україн|оригинал|original|англ|\beng\b|english|субтит|\bsub|казах|qaz|узбек|uzb|o'zbek|турец|türk|\btr\b|грузин|армян|белорус/i;
    var NOT_RU_BUT_ORIG = /укр|ukr|україн|англ|\beng\b|english|субтит|\bsub|казах|qaz|узбек|uzb|o'zbek|турец|türk|грузин|армян|белорус/i;
    /** ruOrig — фильм снят на русском (original_language 'ru'): «Оригинал» у него и есть русская дорожка (проверка
     *  2026-12-05: русские фильмы сами не включались — «Русской озвучки нет»). */
    function ruScore(it, ruOrig) {
        var t = [it.translate, it.voice_name, it.title, it.text, it.details, it.info].filter(function (x) { return typeof x === 'string'; }).join(' ');
        if (ruOrig && /оригинал|original/i.test(t) && !NOT_RU_BUT_ORIG.test(t)) return 2;
        if (NOT_RU.test(t)) return -1;
        if (/дубл|dub/i.test(t)) return 3;
        if (/многоголос|профессион|mvo/i.test(t)) return 2;
        return 1;
    }
    /** Skaz (onlines.js) запоминает тип перевода (skaz_voice_pref) — выбрали оригинал или субтитры: по-русски не включаем. */
    function skazWantsOriginal() {
        try {
            if (Lampa.Storage.get('skaz_voice_auto', true) === false) return false;
            var p = Lampa.Storage.get('skaz_voice_pref', '');
            return p === 'orig' || p === 'sub';
        } catch (e) { return false; }
    }
    /** Классический вид Skaz с «Предлагать продолжение» сам спрашивает «Продолжить?» перед экраном источников. */
    function skazAsksContinue() {
        try { return Lampa.Storage.get('skaz_ui_mode', 'modern') === 'classic' && Lampa.Storage.field('lampac_continue_play') === true; }
        catch (e) { return false; }
    }

    function pickRu(list, ruOrig) {
        var best = null, bs = 0;
        for (var i = 0; i < list.length; i++) { var sc = ruScore(list[i], ruOrig); if (sc > bs) { bs = sc; best = list[i]; } }
        return best;
    }

    /* Включить вариант it из списка плагина. Раньше — всегда через 600 мс после списка (замер 2026-12-05: это почти
     * половина времени от ОК на «Смотреть» до запуска плеера). Список фильма плагин рисует сразу (без запросов), ждать
     * нечего: включаем, как только экран источника активен (список из памяти плагина приходит раньше, чем Lampa
     * покажет экран) — проверка каждые ENTER_STEP, не дольше прежних ENTER_MAX. Свой фоновый запрос ссылки плагина
     * (prefetchFileUrl, через 350 мс) отменяем: ссылку сейчас запросит сам onEnter, второй такой же запрос не нужен. */
    var ENTER_FIRST = 30, ENTER_STEP = 50, ENTER_MAX = 600;
    function enterSoon(params, it, comp) {
        var waited = ENTER_FIRST;
        var ready = function () {
            if (!comp) return true;
            try { return Lampa.Activity.active().activity.component === comp; } catch (e) { return true; }
        };
        var go = function () {
            if (!ready() && waited + ENTER_STEP <= ENTER_MAX) { waited += ENTER_STEP; return setTimeout(go, ENTER_STEP); }
            try { if (comp && typeof comp.prefetchFileUrl === 'function') comp.prefetchFileUrl(null); } catch (e) {}
            try { params.onEnter(it, $('<div></div>')); } catch (e) { log('onEnter', e.message); }
        };
        setTimeout(go, ENTER_FIRST);
    }

    /** Зовёт bsfix.js, когда плагин нарисовал список. Фильм: включить то, что плагин предлагает продолжить,
     *  а не начатый — русскую озвучку (папка озвучки — зайти в неё, не глубже двух раз). */
    function onDraw(items, params, comp) {
        if (!pending || pending.tv || Date.now() > pending.until) return;
        var card = activeCard();
        if (!card || card.id != pending.id || !params || typeof params.onEnter !== 'function') return;
        // 3D (SBS/OU) сами не включаем, пока есть обычная версия (bsprobe.js prefer2D)
        var flat = window.BSProbe && BSProbe.prefer2D ? BSProbe.prefer2D : function (l) { return l; };
        var all = flat((items || []).filter(function (it) { return it; }));
        var playable = flat(all.filter(function (it) { return it.method !== 'link'; }));
        var hit = null, enter = function (it) { enterSoon(params, it, comp); };
        if (pending.ru) {
            var ruOrig = card.original_language === 'ru';
            hit = pickRu(playable, ruOrig);
            if (!hit && !playable.length && pending.depth < 2) {      // озвучки — папками: в русскую
                var folder = pickRu(all.filter(function (it) { return it.method === 'link' && !it.similar; }), ruOrig);
                if (folder) { pending.depth++; pending.until = Date.now() + 60000; return enter(folder); }
            }
            pending = null;
            if (!hit) return quiet('Русской озвучки нет — выберите вручную', 4000);
            log('русская озвучка', [hit.translate, hit.voice_name, hit.title].filter(Boolean).join(' / '));
            return enter(hit);
        }
        if (!playable.length) return;                            // папки озвучек — выбор за человеком
        try { if (comp && typeof comp.uiPickResume === 'function') hit = comp.uiPickResume(playable); } catch (e) {}
        if (!hit || playable.indexOf(hit) < 0) hit = playable[0];
        pending = null;
        enter(hit);
    }

    /* Запуск плиткой панели ТВ: Lampa кладёт объект экрана в start_deep_link до готовности (наша обёртка push ещё не
     * стоит) — ловим его, пока Lampa запускается. */
    (function early() {
        var t0 = Date.now(), timer = setInterval(function () {
            try { if (window.start_deep_link) noteResume(window.start_deep_link); } catch (e) {}
            if (window.appready || Date.now() - t0 > 120000) clearInterval(timer);
        }, 250);                                                // start_deep_link Lampa не стирает — 4 раза в секунду хватает
    })();

    /* ---------- для панели ТВ (bshub.js) ---------- */

    /** Записи для ряда Smart Hub: карточка (с меткой bs_resume — нажатие плитки продолжит) и подпись. */
    function hubItems() {
        if (!on('bs_continue_row', true)) return [];
        var list = load();
        // вышла новая серия — такие сериалы первыми
        list = list.filter(function (r) { return r.news; }).concat(list.filter(function (r) { return !r.news; }));
        return list.slice(0, 8).map(function (r) {
            var c = slim(r.card);
            c.bs_resume = 1;
            return { card: c, subtitle: label(r) };
        });
    }

    /* ---------- ряды на главной Lampa (Lampa.ContentRows, ядро 3.x) ---------- */
    /* Два ряда наверху главной: «Продолжить с места» (наши записи bs_resume — фильмы и сериалы, ОК продолжает, как плитка
     * панели ТВ) и «Новые серии ваших сериалов» (досмотренный сериал, у которого вышла серия, — r.news из checkNews; и
     * сериалы из закладок и подписок, о которых звонил колокольчик, — BSTelegram.homeNews). Только сохранённые данные:
     * ни одного запроса при запуске (постеры грузит сама Lampa, как у любой карточки). Нет записей — ряда нет. По умолчанию
     * ВЫКЛЮЧЕНО (владелец 2026-12-01: главная как у Lampa); включить — «Sunic Apps → Интерфейс → Ряды на главной» (bs_home_rows). Нет ContentRows (старая Lampa) — ничего не делаем.
     * Название не «Продолжить просмотр»: так называется родной ряд Lampa (только сериалы из истории) — он идёт следом.
     * Ряды регистрируем как можно раньше (early ниже): главная строится до appready, позже — ряд появился бы только со
     * второго открытия главной. */
    var ROW_CONT = 'Продолжить с места', ROW_NEWS = 'Новые серии ваших сериалов', ROWS_MAX = 20;
    function epKey(s, e) { return (s | 0) * 10000 + (e | 0); }

    /** Карточка для ряда: поля карточки TMDB, подпись bs_label (вместо года) и ОК — своё (enter). */
    function rowCard(card, label, enter) {
        var c = slim(card);
        if (!c.title && c.name) c.title = c.name;              // Lampa пишет под постером card.title
        c.bs_label = label;
        c.params = { emit: {
            onlyEnter: enter,
            onCreate: function () {
                try {
                    var h = this.html && (this.html[0] || this.html), age = h && h.querySelector ? h.querySelector('.card__age') : null;
                    if (!h || !h.querySelector) return;
                    if (!age) { age = document.createElement('div'); age.className = 'card__age'; h.appendChild(age); }
                    age.textContent = label;
                } catch (e) {}
            }
        } };
        return c;
    }
    function openCard(card) {
        var c = slim(card);
        try { Lampa.Activity.push({ url: '', component: 'full', id: c.id, method: isTv(c) ? 'tv' : 'movie', card: c, source: c.source || 'tmdb' }); } catch (e) { log('push', e.message); }
    }
    /** Новые серии: [{card, s, e}] — наши записи с r.news (новую серию ещё не начали), потом колокольчик bstg. */
    function newsList() {
        var out = [], have = {};
        var add = function (card, s, e) {
            if (!card || !(card.id > 0) || have[card.id] || out.length >= ROWS_MAX) return;
            have[card.id] = 1;
            out.push({ card: card, s: s, e: e });
        };
        load().forEach(function (r) {
            if (!r.news || !isTv(r.card) || epKey(r.s, r.e) >= epKey(r.news.s, r.news.e)) return;
            var tl = lampaView(r.card, r.news.s, r.news.e);
            if (tl && (tl.percent > 0 || tl.time > 0)) return;  // новую серию уже начали в Lampa (CUB)
            add(r.card, r.news.s, r.news.e);
        });
        try { if (window.BSTelegram && typeof BSTelegram.homeNews === 'function') (BSTelegram.homeNews() || []).forEach(function (x) { if (x) add(x.card, x.s | 0, x.e | 0); }); } catch (e) { log('новые серии', e.message); }
        return out;
    }
    function homeNews() {
        return newsList().map(function (x) {
            return rowCard(x.card, 'Новая серия S' + x.s + ' E' + x.e, function () { openCard(x.card); });
        });
    }
    function homeContinue(skip, reportError) {
        skip = skip || {};
        return load(reportError).filter(function (r) { return !skip[r.card.id] || !isTv(r.card); }).slice(0, ROWS_MAX).map(function (r) {
            return rowCard(r.card, label(r), function () { resume(r); });
        });
    }
    function rowCall(build) {
        return function (params, screen) {
            if (!on('bs_home_rows', false) || screen !== 'main') return;
            var list = [];
            try { list = build(); } catch (e) { log('ряд', e.message); }
            if (!list.length) return;
            return function (call) { call({ results: list, title: list.title }); };
        };
    }
    var rowsAdded = false;
    /** Зарегистрировать ряды в Lampa.ContentRows. true — есть (или уже были), false — API нет. */
    function homeRows() {
        if (rowsAdded) return true;
        var CR = window.Lampa && Lampa.ContentRows;
        if (!CR || typeof CR.add !== 'function') return false;
        var cont = function () {
            // «Стрим» (bsstream.js) показывает эти же записи своим рядом «Продолжить просмотр» — второй такой ряд не нужен
            try { if (window.BSStream && typeof BSStream.on === 'function' && BSStream.on()) return []; } catch (e) {}
            var skip = {};
            newsList().forEach(function (x) { skip[x.card.id] = 1; });   // сериал с новой серией — в своём ряду
            var l = homeContinue(skip); l.title = ROW_CONT; return l;
        };
        var news = function () { var l = homeNews(); l.title = ROW_NEWS; return l; };
        // Lampa вставляет ряды по очереди регистрации: новые серии на 0, затем «Продолжить» на 0 — выше них;
        // «Продолжить» пуст — новые серии всё равно первые
        CR.add({ name: 'bs_home_news', title: ROW_NEWS, index: 0, screen: ['main'], call: rowCall(news) });
        CR.add({ name: 'bs_home_continue', title: ROW_CONT, index: 0, screen: ['main'], call: rowCall(cont) });
        rowsAdded = true;
        return true;
    }
    /* Когда регистрировать: после рядов самой Lampa (она добавляет свои в startApp; ряды идут по очереди регистрации,
     * и наш index 0 должен вставляться последним, иначе её ряд с index 1 встал бы между нашими) и до того, как
     * строится главная (Activity.init откладывает её на 500 мс после appready). Поэтому — на событии Lampa 'app' ready
     * (оно идёт сразу за window.appready = true); Lampa уже готова — сразу. */
    (function early() {
        var t0 = Date.now(), heard = false, timer = setInterval(function () {
            var stop = false;
            try {
                if (window.appready) stop = homeRows() || true;
                else if (!heard && window.Lampa && Lampa.Listener && typeof Lampa.Listener.follow === 'function') {
                    heard = true;
                    Lampa.Listener.follow('app', function (e) { if (e && e.type === 'ready') { try { homeRows(); } catch (x) {} } });
                }
            } catch (e) { stop = true; }
            if (stop || Date.now() - t0 > 120000) clearInterval(timer);
        }, 100);
    })();

    /* ---------- новые серии ---------- */

    /** Вышла ли серия новее досмотренной: last — {season_number, episode_number, air_date} из TMDB. */
    function newer(r, last, now) {
        if (!r || !r.done || !last) return null;
        var s = last.season_number | 0, e = last.episode_number | 0;
        if (!s || !e || s * 10000 + e <= r.s * 10000 + r.e) return null;
        var air = Date.parse(last.air_date || '');
        if (!(air > 0) || (now || Date.now()) - air > 21 * 86400000) return null;   // давно вышла — это не «новая»
        return { s: s, e: e };
    }

    function checkNews() {
        if (!on('bs_continue_row', true) || !Lampa.TMDB || !Lampa.Reguest) return;
        var list = load().filter(function (r) { return isTv(r.card) && r.done && (r.card.source || 'tmdb') === 'tmdb' && Date.now() - (r.checked || 0) > 12 * 3600000; }).slice(0, 10);
        (function next() {
            var r = list.shift();
            if (!r) return;
            var url = Lampa.TMDB.api('tv/' + r.card.id + '?api_key=' + Lampa.TMDB.key() + '&language=ru');
            new Lampa.Reguest().silent(url, function (json) {
                var all = load(), i = find(all, r.card);
                if (i >= 0) {
                    var n = newer(all[i], json && json.last_episode_to_air);
                    all[i].checked = Date.now();
                    var was = all[i].news;
                    if (n) all[i].news = n; else delete all[i].news;
                    save(all);
                    var noted = lsGet('bs_news_noted') || '';
                    var tag = r.card.id + ':' + (n && n.s) + ':' + (n && n.e);
                    if (n && (!was || was.e !== n.e || was.s !== n.s) && noted.indexOf('|' + tag + '|') < 0) {
                        lsSet('bs_news_noted', ('|' + tag + '|' + noted).slice(0, 2000));
                        quiet('Вышла новая серия: ' + (r.card.name || r.card.title) + ', S' + n.s + ' E' + n.e, 8000);
                    }
                }
                setTimeout(next, 1500);
            }, function () { setTimeout(next, 1500); });
        })();
    }

    /* ---------- настройки и запуск ---------- */

    function addSettings() {
        if (!Lampa.SettingsApi) return;
        Lampa.SettingsApi.addParam({ component: 'bs_update', param: { name: 'bs_cont_title', type: 'title' }, field: { name: 'Просмотр' } });
        Lampa.SettingsApi.addParam({
            component: 'bs_update',
            param: { name: 'bs_continue_row', type: 'trigger', 'default': true },
            field: { name: 'Новые серии при запуске', description: 'Скажет, если у начатого сериала вышла серия' },
            onChange: function (v) { lsSet('bs_continue_row', String(v === true || v === 'true')); }
        });
        Lampa.SettingsApi.addParam({
            component: 'bs_update',
            param: { name: 'bs_home_rows', type: 'trigger', 'default': false },
            field: { name: 'Ряды на главной', description: '«Продолжить с места» и новые серии ваших сериалов — первыми на главной' },
            onChange: function (v) { lsSet('bs_home_rows', String(v === true || v === 'true')); }
        });
        Lampa.SettingsApi.addParam({
            component: 'bs_update',
            param: { name: 'bs_ru_auto', type: 'trigger', 'default': true },
            field: { name: 'Фильм — сразу по-русски', description: 'В русской озвучке, без выбора' },
            onChange: function (v) { lsSet('bs_ru_auto', String(v === true || v === 'true')); }
        });
        Lampa.SettingsApi.addParam({
            component: 'bs_update',
            param: { name: 'bs_online_resume', type: 'trigger', 'default': true },
            field: { name: '«Смотреть» — сразу с места', description: 'С того места, где остановились' },
            onChange: function (v) { lsSet('bs_online_resume', String(v === true || v === 'true')); }
        });
    }

    function start() {
        try { addSettings(); } catch (e) {}
        try { hookPush(); } catch (e) { log('hook', e.message); }
        try { homeRows(); } catch (e) { log('ряды', e.message); }
        try {
            Lampa.Player.listener.follow('start', onStart);
            Lampa.Player.listener.follow('destroy', onStop);
            Lampa.PlayerVideo.listener.follow('timeupdate', onTime);
            Lampa.Listener.follow('full', function (e) { if (e && (e.type === 'complite' || e.type === 'complete')) handleFull(e); });
        } catch (e) { log('listen', e.message); }
        setTimeout(checkNews, 20000);
        // приложение живёт днями — «Новая серия» проверяем и дальше (каждую карточку не чаще раза в 12 ч, см. checkNews)
        setInterval(function () { if (!document.hidden) checkNews(); }, 6 * 3600000);
    }

    /* ---------- главная кнопка сериала на карточке «Стрима» (bsstream.js) ---------- */

    /** Серия после s/e: по сезонам карточки TMDB (card.seasons: episode_count) — последняя серия сезона → 1-я следующего
     *  сезона; сезонов в карточке нет — просто e + 1. Карточка знает последнюю вышедшую серию (last_episode_to_air) и
     *  следующая — позже неё: null (такой серии ещё нет). */
    function nextEp(card, s, e) {
        var n = nextRaw(card, s, e), L = card && card.last_episode_to_air;
        var ls = L ? L.season_number | 0 : 0, le = L ? L.episode_number | 0 : 0;
        if (ls > 0 && le > 0 && epKey(n.s, n.e) > epKey(ls, le)) return null;
        return n;
    }
    function nextRaw(card, s, e) {
        var ss = card && Object.prototype.toString.call(card.seasons) === '[object Array]' ? card.seasons : null, i;
        if (ss) {
            var cnt = 0;
            for (i = 0; i < ss.length; i++) if (ss[i] && (ss[i].season_number | 0) === s) cnt = ss[i].episode_count | 0;
            if (cnt > 0 && e >= cnt) {
                var n = 0;
                for (i = 0; i < ss.length; i++) {
                    var sn = ss[i] ? ss[i].season_number | 0 : 0;
                    if (sn > s && (ss[i].episode_count | 0) > 0 && (!n || sn < n)) n = sn;
                }
                if (n) return { s: n, e: 1 };
            }
        }
        return { s: s, e: e + 1 };
    }
    /** Что делает главная кнопка сериала: mode 'new' (ещё не смотрели: 1 сезон, 1 серия), 'cont' (продолжить серию s/e с
     *  места: pos, dur, left — секунды, pct — %), 'next' (серия s/e досмотрена — следующая). src/voice/q — откуда играло
     *  (если знаем). Место — наша запись или таймлайн Lampa, что свежее (как при продолжении). null — не сериал. */
    function plan(card) {
        if (!card || !(card.id > 0) || !isTv(card)) return null;
        var list = load(), i = find(list, card), r = i >= 0 ? list[i] : null;
        if (!r || !(r.s > 0) || !(r.e > 0)) return lampaPlan(card) || { mode: 'new', s: 1, e: 1 };
        var out = { s: r.s, e: r.e, pos: r.pos | 0, dur: r.dur | 0, at: +r.at || 0 }, done = !!r.done;
        for (var k = 0; k < META.length; k++) if (r[META[k]]) out[META[k]] = r[META[k]];
        var tl = lampaView(card, r.s, r.e);
        if (tl && pickLater(r, tl) === 'lampa') {
            if (tl.percent >= DONE * 100) done = true;
            else {
                if (tl.duration > 0) out.dur = Math.round(tl.duration);
                out.pos = Math.round(tl.time || (tl.percent > 0 && out.dur ? tl.percent / 100 * out.dur : 0));
                done = false;
            }
        }
        return planEnd(card, out, done);
    }
    /** Досмотрена — следующая серия; её ещё нет (nextEp: null) — последняя с начала (end: true, кнопка «Смотреть»). */
    function planEnd(card, out, done) {
        if (done) {
            var n = nextEp(card, out.s, out.e);
            out.pos = 0; out.dur = 0;
            if (n) { out.mode = 'next'; out.s = n.s; out.e = n.e; return out; }
            out.end = true;
        }
        out.mode = 'cont';
        out.left = Math.max(0, out.dur - out.pos);
        out.pct = out.dur > 0 ? Math.min(100, Math.round(out.pos / out.dur * 100)) : 0;
        return out;
    }
    /* Нашей записи о сериале нет (вытеснена: их MAX; смотрели не через нас; плагин не передал сезон и серию) — место из
     * памяти самой Lampa, иначе главная кнопка звала бы начатый сериал с 1-й серии. Сначала серия из памяти источников
     * (online_watched_last — одно чтение), затем таймлайн: с последнего сезона карточки назад до первой серии с
     * просмотром, не больше LP_MAX чтений (карточка открывается на слабом ТВ; ответ помним LP_MS — план спрашивают
     * несколько раз подряд). Нет ничего — null. */
    var LP_MAX = 120, LP_MS = 5000, lpMemo = null;
    function lampaLast(card) {
        var tl = null, s = 0, e = 0, left = LP_MAX, i;
        try {
            var w = watchedLast(card, '');                           // у любого плагина: смотрели не обязательно через Skaz
            s = w ? parseInt(w.season, 10) || 0 : 0; e = w ? parseInt(w.episode, 10) || 0 : 0;
        } catch (x) { s = e = 0; }
        if (s > 0 && e > 0) { tl = lampaView(card, s, e); left--; if (tl && tl.percent > 0) return { s: s, e: e, tl: tl }; }
        if (!lampaKey(card, 1, 1)) return null;                      // таймлайна нет (старая Lampa) — искать нечего
        var ss = [], L = card.last_episode_to_air, ls = L ? L.season_number | 0 : 0, le = L ? L.episode_number | 0 : 0;
        if (Object.prototype.toString.call(card.seasons) === '[object Array]') {
            for (i = 0; i < card.seasons.length; i++) {
                var x = card.seasons[i], sn = x ? x.season_number | 0 : 0, cnt = x ? x.episode_count | 0 : 0;
                if (sn > 0 && cnt > 0 && !(ls > 0 && sn > ls)) ss.push({ s: sn, n: ls > 0 && le > 0 && sn === ls ? Math.min(cnt, le) : cnt });
            }
            ss.sort(function (a, b) { return b.s - a.s; });
        }
        if (!ss.length) ss.push({ s: 1, n: 24 });                    // сезонов в карточке нет — как Timeline.watched ядра
        for (i = 0; i < ss.length && left > 0; i++) {
            for (e = ss[i].n; e > 0 && left > 0; e--, left--) {
                tl = lampaView(card, ss[i].s, e);
                if (tl && tl.percent > 0) return { s: ss[i].s, e: e, tl: tl };
            }
        }
        return null;
    }
    function lampaPlan(card) {
        var k = keyOf(card), now = Date.now(), hit;
        if (lpMemo && lpMemo.k === k && now - lpMemo.at >= 0 && now - lpMemo.at < LP_MS) hit = lpMemo.hit;
        else { hit = lampaLast(card); lpMemo = { k: k, at: now, hit: hit }; }
        if (!hit) return null;
        var tl = hit.tl, done = tl.percent >= DONE * 100, dur = Math.round(tl.duration || 0);
        var pos = done ? 0 : Math.round(tl.time || (dur ? tl.percent / 100 * dur : 0));
        return planEnd(card, { s: hit.s, e: hit.e, pos: pos, dur: done ? 0 : dur, at: tl.updated || 0 }, done);
    }

    /** Запись о прошлом просмотре этой карточки (и серии): {pos, dur, at} или null. */
    function last(card, s, e) {
        if (!card || !(card.id > 0)) return null;
        var list = load(), i = find(list, card);
        if (i < 0) return null;
        var r = list[i];
        return (r.s | 0) === (s | 0) && (r.e | 0) === (e | 0) ? r : null;
    }

    return { start: start, onDraw: onDraw, plan: plan, _nextEp: nextEp, _playMeta: playMeta, _realQ: realQ, homeRows: homeRows, _homeContinue: homeContinue, _homeNews: homeNews, _ruScore: ruScore, _targetEpisode: targetEpisode, _handleFull: handleFull, _want: function (w) { want = w; }, _pickRu: pickRu, resume: resume, last: last, _record: record, _load: load, _label: label, _newer: newer, hubItems: hubItems, _targetEpisode: targetEpisode, _autoResume: autoResume, _sourceScreen: lampacScreen,
        _pickLater: pickLater, _mergeTimeline: mergeTimeline, _lampaKey: lampaKey, _lampaView: lampaView, _lampaSave: lampaSave, _onStart: onStart, _onTime: onTime, _onStop: onStop };
})();
