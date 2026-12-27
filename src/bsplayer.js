/*
 * Дополнения плеера: метки пропуска и главы Skaz, ночной режим, память звуковой дорожки.
 *
 *  Метки пропуска. Сервис Skaz (report.php?segments=…) отдаёт заставку, титры, «в предыдущих
 *  сериях» и рекламу в начале ролика. Народные метки привязаны к точной длительности файла
 *  (±2 с), поэтому запрашиваем, когда плеер уже знает длительность. Показ — родной механизм
 *  Lampa: кнопка «Пропустить», отметки на шкале, автопропуск и «Следующая серия» на титрах;
 *  режим (сами/кнопкой) — в меню плеера Lampa «Сегменты». Модуль меток в Lampa наружу не
 *  выведен и читает их только при старте, поэтому вызываем ровно его обработчик старта.
 *  У Skaz меток нет или он молчит — спрашиваем открытые базы TheIntroDB и IntroDB (openMarks, ниже).
 *  Главы (от ИИ CUB, раздаёт Skaz) — кнопка «Главы» в панели плеера, если они есть.
 *  Ночной режим — затемнение картинки поверх видео (30/50/70 %), кнопка в панели плеера.
 *  Звуковая дорожка — выбранная в серии дорожка (по названию) ставится в следующих сериях.
 */
var BSPlayer = (function () {
    var ENDPOINTS = ['https://skaz.team/report.php', 'https://list.skaz.tv/report.php', 'https://skaztv.online/report.php'];
    var TIMEOUT = 4000;
    var cache = {}, cacheKeys = [], CACHE_MAX = 50;   // ключ запроса -> ответ сервера; старые уходят, память не растёт
    var s = null;               // текущий сеанс: {card, season, episode, duration, asked, chapters}

    function lsGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
    function lsSet(k, v) { try { window.localStorage.setItem(k, v); } catch (e) {} }
    function on(k, def) { var v = lsGet(k); return v === null ? def : v === 'true'; }
    // Lampa.Noty вставляет текст как HTML, а названия звуковых дорожек приходят из плейлиста потока — экранируем
    function playerOpenCls(on) {
        var b = document.body;
        if (!b) return;
        var has = (' ' + b.className + ' ').indexOf(' bs-player-open ') >= 0;
        if (on && !has) b.className += ' bs-player-open';
        else if (!on && has) b.className = (' ' + b.className + ' ').replace(' bs-player-open ', ' ').replace(/^ +| +$/g, '');
    }
    function noty(t, time) { try { Lampa.Noty.show(String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'), { time: time || 4000 }); } catch (e) {} }
    function log() { try { console.log.apply(console, ['BSPlayer'].concat([].slice.call(arguments))); } catch (e) {} }

    /* ---------- что сейчас играет ---------- */

    function currentCard(data) {
        var c = (data && (data.card || data.movie)) || null;
        if (!c) {
            try {
                var act = Lampa.Activity.active() || {};
                c = act.movie || act.card || (act.object && (act.object.movie || act.object.card)) || null;
            } catch (e) {}
        }
        if (!c || !(c.id > 0)) return null;
        var src = String(c.source || 'tmdb');
        if (src !== 'tmdb' && src !== 'cub') return null;      // id других каталогов — не TMDB
        var imdb = c.imdb_id || (c.external_ids && c.external_ids.imdb_id) || '';   // для IntroDB, если карточка его знает
        return { id: c.id, tv: !!(c.name || c.number_of_seasons || c.first_air_date), source: src, imdb: String(imdb) };
    }

    function fmtTime(sec) {
        sec = Math.max(0, Math.floor(sec));
        var h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), x = sec % 60;
        return (h ? h + ':' + (m < 10 ? '0' : '') : '') + m + ':' + (x < 10 ? '0' : '') + x;
    }

    /* ---------- запрос меток и глав ---------- */

    function request(query, cb) {
        if (cache[query]) return cb(cache[query]);
        var i = 0;
        (function next() {
            if (i >= ENDPOINTS.length) return cb(null);
            var xhr = new XMLHttpRequest(), done = false;
            var fin = function (data) {
                if (done) return; done = true;
                if (data) {
                    if (!(query in cache)) { cacheKeys.push(query); if (cacheKeys.length > CACHE_MAX) delete cache[cacheKeys.shift()]; }
                    cache[query] = data; cb(data);
                } else next();
            };
            try {
                xhr.open('GET', ENDPOINTS[i++] + '?' + query + '&t=' + Date.now(), true);
                xhr.timeout = TIMEOUT;
                xhr.onload = function () {
                    var d = null;
                    try { if (xhr.status === 200) d = JSON.parse(xhr.responseText); } catch (e) {}
                    fin(d && typeof d === 'object' ? d : null);
                };
                xhr.onerror = xhr.ontimeout = function () { fin(null); };
                xhr.send();
            } catch (e) { fin(null); }
        })();
    }

    /** Режим Lampa для типа меток (меню плеера «Сегменты»): auto — пропуск сам, user — кнопкой, none. */
    function segMode(type) { try { return Lampa.Storage.get('player_segments_' + type, 'auto'); } catch (e) { return 'auto'; } }

    /** Метки Skaz -> формат Lampa: {skip:[{start,end}], ad:[{start,end}]}.
     *  Непроверенные (trusted: false — народные, могут быть от другой версии файла: на ТВ «Гангстерленд» 1×01
     *  перемотал минуту фильма на 5:38) при автопропуске не отдаём: Lampa перематывала бы без спроса.
     *  Если в «Сегментах» выбран пропуск кнопкой — отдаём все: решает зритель. */
    function toLampa(list, duration) {
        var out = { skip: [], ad: [], dropped: 0 };
        for (var i = 0; i < (list || []).length; i++) {
            var m = list[i], st = +m.start, en = +m.end;
            var type = m.kind === 'ad' ? 'ad' : 'skip';
            if (m.trusted === false && segMode(type) === 'auto') { out.dropped++; continue; }
            if (duration) en = Math.min(en, duration);       // сначала обрезать по длине файла…
            if (!(st >= 0) || !(en > st + 1)) continue;      // …потом отбросить пустые и лежащие за концом
            (m.kind === 'ad' ? out.ad : out.skip).push({ start: st, end: en, kind: m.kind });
        }
        return out;
    }

    /** Вызвать ровно обработчик меток Lampa (тот, что на старте читает data.segments). */
    function feedLampa(segments) {
        try {
            var list = (Lampa.Player.listener._listeners || {}).start || [];
            for (var i = 0; i < list.length; i++) {
                var src = String(list[i]);
                if (src.indexOf('data.segments') >= 0 && src.length < 300) { list[i]({ segments: segments }); return true; }
            }
        } catch (e) { log('feed', e.message); }
        return false;
    }

    /** Отдать метки (формат Skaz: [{kind,start,end,trusted}]) механизму Lampa и сказать, какие. */
    function showMarks(list, from) {
        var seg = toLampa(list, s.duration);
        var n = seg.skip.length + seg.ad.length;
        if (n && on('bs_segments', true) && feedLampa({ skip: seg.skip, ad: seg.ad })) {
            // метка титров в конце — Lampa сама покажет «Следующая серия», отсчёт bswatch.js не нужен
            s.endMark = seg.skip.some(function (x) { return x.kind === 'credits' || x.start >= s.duration * 0.7; });
            var kinds = [];
            for (var i = 0; i < seg.skip.length; i++) kinds.push({ intro: 'заставка', credits: 'титры', recap: '«ранее»' }[seg.skip[i].kind] || 'фрагмент');
            if (seg.ad.length) kinds.push('реклама');
            noty('Метки пропуска: ' + kinds.join(', '));
        }
        log('метки', from, n, seg.dropped ? '(непроверенных не взято: ' + seg.dropped + ')' : '');
    }

    function ask() {
        if (!s || s.asked || !s.card || !(s.duration > 60)) return;
        s.asked = true;
        var session = s;
        var query = 'segments=' + encodeURIComponent(s.card.id) + '&season=' + (s.season | 0) + '&episode=' + (s.episode | 0) +
            '&duration=' + Math.floor(s.duration) + '&chapters=1&type=' + ((s.season | 0) > 0 || s.card.tv ? 'tv' : 'movie');
        request(query, function (d) {
            if (session !== s) return;
            var raw = d && d.segments;
            if (raw && raw.length) showMarks(raw, 'Skaz');
            else if (on('bs_segments', true)) {
                // у Skaz меток нет или он не ответил — открытые базы (запрос в фоне, плеер не ждёт)
                openMarks(session, function (list, from) { if (session === s && list.length) showMarks(list, from); });
            }
            if (!d) return;
            s.chapters = parseChapters(d.chapters);
            if (s.chapters.length) addPanelButton('chapters', 'Главы', showChapters);
            log('глав', s.chapters.length);
        });
    }

    /* ---------- метки из открытых баз, когда у Skaz их нет ----------
     * Порядок: Skaz (выше) → TheIntroDB → IntroDB. Наружу уходят только id карточки (TMDB, для IntroDB — IMDb), сезон,
     * серия и длина файла; ничего о человеке. Один запрос на серию: ответ (и «меток нет») запоминаем в bs_skip_*.
     * Ответы проверены curl 2026-12-01:
     *  TheIntroDB (без ключа; ~30 запросов за 10 с и 5000 в день с одного IP; CORS отвечает любому Origin):
     *   GET https://api.theintrodb.org/v4/media?tmdb_id=1396&season=1&episode=1&duration_ms=3482000&details=true →
     *   200 {"tvdb_id":81189,"type":"tv","season":1,"episode":1,"group_duration_ms":3500000,
     *        "intro":[{"start_ms":228632,"end_ms":246528,"confidence":0.85,"submission_count":31}],
     *        "credits":[{"start_ms":3432873,"end_ms":null,"confidence":0.85,"submission_count":16}]}
     *   Фильм — без season/episode: {"type":"movie","group_duration_ms":8887968,"intro":[{"start_ms":null,"end_ms":38000,…}]}.
     *   start_ms null — с начала файла, end_ms null — до конца. Списки бывают intro, recap, credits, preview.
     *   Без details=true нет confidence/submission_count/group_duration_ms. Нет данных: 404
     *   {"error":"media not found for provided season/episode","code":"episode_not_found"} (ещё media_not_found, no_submissions).
     *  IntroDB (по IMDb id — только если он есть в карточке):
     *   GET https://api.introdb.app/segments?imdb_id=tt0903747&season=1&episode=1 (фильм: &is_movie=true) →
     *   200 {"imdb_id":"tt0903747","media_type":"tv","is_movie":false,"season":1,"episode":1,"intro":null,"recap":null,
     *        "outro":{"start_sec":3431,"end_sec":3500,"start_ms":3431000,"end_ms":3500000,"confidence":1,"submission_count":1,
     *        "updated_at":"…"},"post_credits":null,"no_intro":true,"no_recap":true,"no_outro":false}
     *   Неизвестное — тоже 200 со всеми null. CORS разрешён только сайту introdb.app: в браузере запрос не пройдёт,
     *   ошибка молча.
     * Aniskip не берём: нужен id MyAnimeList, а надёжного перевода TMDB → MAL без ещё одного чужого сервера нет.
     * Доверие: метка с одним подтверждением или снятая с файла заметно другой длины — trusted:false: при автопропуске
     * её не берём, кнопкой — да (toLampa). Заставка позже max(10 мин, 40 % файла) и титры раньше половины — мусор. */
    var SKIP_TIMEOUT = 4000, SKIP_MAX = 60, SKIP_DAY = 86400000;

    function getJson(url, cb) {
        var xhr, done = false;
        var fin = function (st, d) { if (done) return; done = true; try { cb(st, d); } catch (e) { log('метки из баз', e.message); } };
        try {
            xhr = new XMLHttpRequest();
            xhr.open('GET', url, true);
            xhr.timeout = SKIP_TIMEOUT;
            xhr.onload = function () {
                var d = null;
                try { d = JSON.parse(xhr.responseText); } catch (e) {}
                fin(xhr.status | 0, d && typeof d === 'object' ? d : null);
            };
            xhr.onerror = xhr.ontimeout = function () { fin(0, null); };
            xhr.send();
        } catch (e) { fin(0, null); }
    }

    /** Одна метка из базы -> формат Skaz, или null, если похожа на мусор. */
    function dbMark(kind, st, en, n, conf, dur, sameFile) {
        st = st === null || st === undefined ? 0 : +st;
        en = en === null || en === undefined ? dur : +en;
        if (!(st >= 0) || !(en > st)) return null;
        var head = kind === 'intro' || kind === 'recap';
        if (head ? st > Math.max(600, dur * 0.4) || en - st > (kind === 'recap' ? 600 : 300) : st < dur * 0.5) return null;
        return { kind: kind, start: Math.round(st * 10) / 10, end: Math.round(en * 10) / 10, trusted: sameFile && n >= 2 && !(conf < 0.5) };
    }

    var SKIP_DBS = [
        { name: 'TheIntroDB',
            url: function (x) {
                return 'https://api.theintrodb.org/v4/media?tmdb_id=' + encodeURIComponent(x.card.id) +
                    (x.tv ? '&season=' + x.season + '&episode=' + x.episode : '') + '&duration_ms=' + Math.round(x.duration * 1000) + '&details=true';
            },
            parse: function (d, dur) {
                var out = [], kinds = ['intro', 'recap', 'credits', 'preview'];
                var g = +d.group_duration_ms / 1000, same = !(g > 0) || !otherVideo(g, dur);
                for (var k = 0; k < kinds.length; k++) {
                    var list = d[kinds[k]];
                    for (var i = 0; list && i < list.length; i++) {
                        var m = list[i] || {};
                        if (m.end_ms === 0) continue;
                        var mk = dbMark(kinds[k], m.start_ms === null || m.start_ms === undefined ? null : m.start_ms / 1000,
                            m.end_ms === null || m.end_ms === undefined ? null : m.end_ms / 1000, m.submission_count | 0, m.confidence, dur, same);
                        if (mk) out.push(mk);
                    }
                }
                return out;
            } },
        { name: 'IntroDB',
            url: function (x) {
                if (!/^tt\d{7,9}$/.test(x.card.imdb || '')) return '';
                return 'https://api.introdb.app/segments?imdb_id=' + x.card.imdb + (x.tv ? '&season=' + x.season + '&episode=' + x.episode : '&is_movie=true');
            },
            parse: function (d, dur) {
                var out = [], map = { intro: 'intro', recap: 'recap', outro: 'credits' };
                for (var f in map) {
                    var m = d[f];
                    if (!map.hasOwnProperty(f) || !m || typeof m !== 'object') continue;
                    var mk = dbMark(map[f], m.start_sec, m.end_sec, m.submission_count | 0, m.confidence, dur, true);
                    if (mk) out.push(mk);
                }
                return out;
            } }
    ];

    /* Кеш на серию: bs_skip_<id>_<сезон>_<серия> = {at, ttl, d (длина файла), m (метки), from}. Ключей не больше SKIP_MAX. */
    function skipKey(x) { return 'bs_skip_' + x.card.id + '_' + x.season + '_' + x.episode; }
    function skipCacheGet(key, dur) {
        var c = null;
        try { c = JSON.parse(lsGet(key) || 'null'); } catch (e) {}
        if (!c || !(Date.now() - c.at < c.ttl) || otherVideo(c.d, dur)) return null;
        return c;
    }
    function skipCacheSet(key, dur, list, from, ttl) {
        lsSet(key, JSON.stringify({ at: Date.now(), ttl: ttl, d: Math.round(dur), m: list, from: from }));
        var idx = [];
        try { idx = JSON.parse(lsGet('bs_skip_index') || '[]') || []; } catch (e) {}
        var i = idx.indexOf(key);
        if (i >= 0) idx.splice(i, 1);
        idx.push(key);
        while (idx.length > SKIP_MAX) { var old = idx.shift(); try { window.localStorage.removeItem(old); } catch (e) {} }
        lsSet('bs_skip_index', JSON.stringify(idx));
    }

    /** Метки из открытых баз для сеанса sess: cb(список в формате Skaz, имя базы). Молча, без исключений. */
    function openMarks(sess, cb) {
        var tv = (sess.season | 0) > 0 || sess.card.tv;
        var x = { card: sess.card, tv: tv, season: sess.season | 0, episode: sess.episode | 0, duration: sess.duration };
        if (tv && !(x.season > 0 && x.episode > 0)) return;          // серия неизвестна — спрашивать нечего
        if (!tv) { x.season = 0; x.episode = 0; }
        var key = skipKey(x), c = skipCacheGet(key, x.duration);
        if (c) return cb(c.m || [], c.from + ' (кеш)');
        var i = 0, failed = false;
        (function next() {
            if (i >= SKIP_DBS.length) {
                // «меток нет» помним 3 дня; если базы не ответили — час (не долбим их, но и не теряем надолго)
                skipCacheSet(key, x.duration, [], '', failed ? 3600000 : 3 * SKIP_DAY);
                return cb([], '');
            }
            var db = SKIP_DBS[i++], url = db.url(x);
            if (!url) return next();
            getJson(url, function (st, d) {
                var list = st === 200 && d ? db.parse(d, x.duration) : [];
                if (!(st === 200 || st === 404)) failed = true;
                if (list.length) { skipCacheSet(key, x.duration, list, db.name, 30 * SKIP_DAY); return cb(list, db.name); }
                next();
            });
        })();
    }

    /* Шаблоны Lampa (Template.get → Select) вставляют {title} как HTML, а названия глав — чужой текст
     * (разметка CUB/пользователей через сервер Skaz). Без экранирования <img onerror=…> в названии выполнился бы. */
    function esc(t) {
        return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    function parseChapters(arr) {
        var out = [];
        for (var i = 0; i < (arr || []).length; i++) {
            var o = arr[i], st = +(o.start_sec !== undefined ? o.start_sec : o.start), title = String(o.title || '').replace(/^\s+|\s+$/g, '');
            if (st >= 0 && title) out.push({ start: st, title: esc(title.slice(0, 80)), descr: esc(String(o.description || '').slice(0, 160)) });
        }
        out.sort(function (a, b) { return a.start - b.start; });
        return out;
    }

    function showChapters() {
        if (!s || !s.chapters.length) return noty('Глав нет');
        var cur = 0, dur = s.duration || 0;
        try { cur = Lampa.PlayerVideo.video().currentTime || 0; } catch (e) {}
        // Только главы, которые есть в этом файле (разметка — на фильм, а файл бывает урезан).
        var list = s.chapters.filter(function (c) { return !dur || c.start < dur - 5; });
        if (!list.length) return noty('Глав нет');
        var items = list.map(function (c, i) {
            var next = list[i + 1];
            return { title: fmtTime(c.start) + ' — ' + c.title, subtitle: c.descr, start: c.start,
                     selected: cur >= c.start && (!next || cur < next.start) };
        });
        var ctrl = Lampa.Controller.enabled().name;
        Lampa.Select.show({
            title: 'Главы',
            items: items,
            onBack: function () { Lampa.Controller.toggle(ctrl); },
            onSelect: function (a) { Lampa.Controller.toggle(ctrl); try { Lampa.PlayerVideo.to(a.start); } catch (e) {} }
        });
    }

    /* ---------- кнопки в панели плеера ---------- */

    function addPanelButton(id, title, action, size) {
        try {
            var panel = Lampa.PlayerPanel.render();
            if (!panel || panel.find('.bs-btn-' + id).length) return;
            var box = panel.find('.player-panel__right').first();
            if (!box.length) return;
            var btn = $('<div class="player-panel__box-buttons"><div class="button selector bs-panel-btn bs-btn-' + id + '" style="padding:0 .8em;width:auto;font-size:' + (size || '.9em') + '">' + title + '</div></div>');
            btn.find('.selector').on('hover:enter', action);
            box.prepend(btn);
        } catch (e) { log('button', e.message); }
    }

    function removePanelButton(id) {
        try { Lampa.PlayerPanel.render().find('.bs-btn-' + id).parent().remove(); } catch (e) {}
    }

    /* ---------- «День» и «Ночь» — две кнопки панели ----------
     * «День»: ярче на 10/20/30 % по кругу (контраст и сочность — мягче, чтобы не пересвечивало) — для светлой комнаты.
 * «Ночь»: затемнение 30/50/70 % по кругу.
     * Вместе не включаются: одно включили — другое выключили. Качество видео не меняется — только отображение.
     * «День» — фильтр изображения у <video> встроенного плеера Lampa. Плеер ТВ (AVPlay) рисует видео мимо страницы,
     * прямо на экран: поверх можно только затемнить, сделать ярче нельзя (у Samsung для приложений такого нет) — там
     * подсказка про режим изображения ТВ. Хранится в bs_picture ('off' | 'd10'…'d30' | 'n30'…'n70'). */

    var NIGHT = [0, 30, 50, 70], DAY = [0, 10, 20, 30];
    function dayFilter(p) { var k = p / 100; return 'brightness(' + (1 + k) + ') contrast(' + (1 + k * 0.4).toFixed(2) + ') saturate(' + (1 + k * 0.7).toFixed(2) + ')'; }
    function picture() {
        var v = lsGet('bs_picture');
        if (!v) { var n = parseInt(lsGet('bs_night') || '0', 10); v = n ? 'n' + n : 'off'; }   // старая «Ночь»
        if (v === 'day') v = 'd20';                                                              // было вкл/выкл
        return /^(off|d10|d20|d30|n30|n50|n70)$/.test(v) ? v : 'off';
    }
    function nightLevel() { var p = picture(); return p.charAt(0) === 'n' ? parseInt(p.slice(1), 10) : 0; }
    function dayLevel() { var p = picture(); return p.charAt(0) === 'd' ? parseInt(p.slice(1), 10) : 0; }
    /** Устройство — bsdevice.js (нет модуля — «нет»). */
    function dev(f) { try { return !!window.BSDevice[f](); } catch (e) { return false; } }

    function nightApply() {
        try {
            var host = Lampa.PlayerVideo.render();
            var el = host.find('.bs-night');
            if (!el.length) {
                // сразу после картинки, без z-index: субтитры, загрузка и значки паузы идут дальше и остаются яркими
                el = $('<div class="bs-night" style="position:absolute;left:0;top:0;right:0;bottom:0;background:#000;pointer-events:none;-webkit-transition:opacity .3s;transition:opacity .3s"></div>');
                var display = host.find('.player-video__display').first();
                if (display.length) display.after(el); else host.append(el);
            }
            el.css('opacity', nightLevel() / 100);
            dayApply();
            var panel = Lampa.PlayerPanel.render();
            panel.find('.bs-btn-night').text(nightLevel() ? 'Ночь ' + nightLevel() + '%' : 'Ночь');
            panel.find('.bs-btn-day').text(dayLevel() ? 'День +' + dayLevel() + '%' : 'День');
        } catch (e) { log('night', e.message); }
    }

    /** «День» — фильтр у <video> встроенного плеера (видео пересоздаётся при смене качества и плеера — ставим заново). */
    function dayApply() {
        try {
            var v = Lampa.PlayerVideo.render().find('video');
            var f = dayLevel() ? dayFilter(dayLevel()) : '';
            v.each(function () { if (this.style.filter !== f) { this.style.webkitFilter = f; this.style.filter = f; } });
        } catch (e) {}
    }

    function nightNext() {
        var lv = NIGHT[(NIGHT.indexOf(nightLevel()) + 1) % NIGHT.length];
        lsSet('bs_picture', lv ? 'n' + lv : 'off');
        nightApply();
        noty(lv ? 'Ночь: затемнение ' + lv + '%' : 'Ночь выключена', 2000);
    }

    function dayNext() {
        var lv = DAY[(DAY.indexOf(dayLevel()) + 1) % DAY.length];
        lsSet('bs_picture', lv ? 'd' + lv : 'off');
        nightApply();
        if (lv && dev('tvPlayer')) noty('Ярче — в настройках ТВ: Изображение → «Яркий»', 6000);
        else noty(lv ? 'День: ярче на ' + lv + '%' : 'День выключен', 2000);
    }

    /* ---------- память звуковой дорожки ----------
     * У AVPlay дорожки — {index, language, extra}, а «enabled» только на запись; какая выбрана,
     * говорит webapis.avplay.getCurrentStreamInfo(). Во встроенном плеере — родные audioTracks.
     * Внутри одного сеанса Lampa сама переносит номер дорожки между сериями; мы добавляем
     * память между сеансами: номер и язык дорожки на сериал. */

    function trackLang(t) { return String((t && (t.language || t.lang || t.label || t.name)) || '').toLowerCase(); }
    function seriesKey() { return s && s.card && (s.season | 0) > 0 ? 'bs_track_' + s.card.id : null; }

    function currentTrack(tracks) {
        try {
            if (typeof webapis !== 'undefined' && webapis.avplay && webapis.avplay.getCurrentStreamInfo) {
                var info = webapis.avplay.getCurrentStreamInfo() || [];
                for (var i = 0; i < info.length; i++) if (info[i].type === 'AUDIO') {
                    var idx = parseInt(info[i].index, 10);
                    for (var j = 0; j < tracks.length; j++) if (tracks[j].index === idx) return tracks[j];
                }
            }
        } catch (e) {}
        for (var k = 0; k < tracks.length; k++) if (tracks[k].selected === true || tracks[k].enabled === true) return tracks[k];
        return null;
    }

    function onTracks(e) {
        var tracks = e && e.tracks;
        if (!s || !tracks || tracks.length < 2) return;
        s.tracks = tracks;
        var key = seriesKey(), saved = null;
        if (!key || !on('bs_track_memory', true)) return;
        try { saved = JSON.parse(lsGet(key) || 'null'); } catch (err) {}
        if (!saved) return;
        setTimeout(function () {                       // после выбора дорожки самой Lampa
            if (!s || s.tracks !== tracks) return;
            var cur = currentTrack(tracks), hit = null, i;
            for (i = 0; i < tracks.length && !hit; i++) if (tracks[i].index === saved.index && trackLang(tracks[i]) === saved.lang) hit = tracks[i];
            for (i = 0; i < tracks.length && !hit; i++) if (trackLang(tracks[i]) === saved.lang) hit = tracks[i];
            if (hit && hit !== cur) {
                try {
                    for (var k = 0; k < tracks.length; k++) tracks[k].selected = false;
                    hit.selected = true;
                    hit.enabled = true;
                    noty('Озвучка как в прошлый раз: ' + (saved.lang || '№' + saved.index), 3000);   // noty экранирует сам
                } catch (err) {}
            }
        }, 1500);
    }

    function rememberTrack() {
        var key = seriesKey();
        if (!key || !s.tracks || s.tracks.length < 2) return;
        var t = currentTrack(s.tracks);
        if (!t) return;
        var val = JSON.stringify({ index: t.index !== undefined ? t.index : s.tracks.indexOf(t), lang: trackLang(t) });
        if (lsGet(key) === val) return;                          // та же дорожка — не пишем каждые 15 с
        lsSet(key, val);
        trimTracks(key);
    }

    /* Память дорожек — по ключу на сериал, иначе за годы набралось бы сотни записей в localStorage.
     * Держим последние TRACKS_MAX сериалов: список ключей по свежести в bs_track_index. */
    var TRACKS_MAX = 100;
    function trimTracks(key) {
        var list = [];
        try { list = JSON.parse(lsGet('bs_track_index') || '[]') || []; } catch (e) {}
        var i = list.indexOf(key);
        if (i >= 0) list.splice(i, 1);
        list.push(key);
        while (list.length > TRACKS_MAX) { var old = list.shift(); try { window.localStorage.removeItem(old); } catch (e) {} }
        lsSet('bs_track_index', JSON.stringify(list));
    }

    /* ---------- «Озвучка» в плеере (задача №31) ----------
     * Чтобы сравнить озвучки (студии перевода), приходилось выходить из плеера к списку серий. Теперь — кнопка «Озвучка»
     * на панели (и жёлтая кнопка пульта, и пункт в шестерёнке): список озвучек, которые этот же источник даёт для этой
     * серии, текущая отмечена; выбрали — та же серия с того же места в новой озвучке, плеер не закрывается.
     *
     * Только источники семейства Lampac (Skaz, Z01, серверы Lampac — экраны lampac*): озвучки у них — кнопки
     * .videos__button на странице списка серий, её разбирает bsprobe.js (walk — до серии, fileOf — ссылка). У фильма
     * кнопок нет — варианты перевода идут записями списка. У остальных плагинов кнопки нет, жёлтая — как раньше, дорожки.
     * Источник с RCH (нужно своё подключение) в фоне не спросить: узнаём по ответу, кнопку убираем, жёлтая — дорожки.
     *
     * Подмена потока — как смена качества (событие 'quality' панели: так же сторож меняет источник в плеере): ядро
     * возвращает на место по своей отметке времени, мы подстраховываем (seek). Сторож (playerguard.js) на 'quality'
     * сам даёт новому потоку время. Новая озвучка не пошла за VOICE_START — возвращаем прежнюю.
     * Запросы — только по нажатию, по одному; список помним 10 минут; плеер закрыли — ответы не нужны (поколение vgen).
     * Следующие серии плейлиста плеера: их ссылки — от прежней озвучки, поэтому переводим их на новую (ссылка добывается
     * в момент перехода; нет серии в этой озвучке — прежняя ссылка и подсказка). Выбор плагина (voice_name) сохраняем —
     * список серий под плеером и «Продолжить» идут за новой озвучкой; список перерисовываем после выхода из плеера.
     *
     * Кнопка — одна, своя у Lampa («Аудиодорожки», .player-panel__tracks; владелец 2026-12-25: отдельная «Озвучка» рядом
     * с ней лишняя). Её разметку и обработчик ядра не трогаем, цепляемся с двух сторон:
     *  1) свой обработчик hover:enter на той же кнопке (voicePress). Ядро повесило свой при запуске, раньше нас, —
     *     обработчики одного элемента идут в порядке добавления, так что наш всегда после него;
     *  2) меню дорожек ядро показывает через Lampa.Select.show — его перехватываем там же, где шестерёнку (hookGear):
     *     узнаём по названию Lang 'player_tracks', не показываем, а запоминаем (voiceCatch) и вставляем его пункты в своё
     *     меню под студиями. Выбор дорожки делает само ядро (его же пункты и его onSelect) — своей логики дорожек нет.
     * Дорожек 0–1 — ядро меню не открывает и кнопку прячет: для источника Lampac показываем её сами (voiceButton).
     * Нажатие не дошло до нас (меню с тем же названием показал кто-то ещё) — через 0 мс показываем меню как есть.
     * Ядро поменяет название, класс кнопки или способ показа — перехват просто не сработает: меню дорожек ядра
     * откроется как раньше, плеер не ломается. */
    var vs = null, vgen = 0, vcache = {}, vlast = null, vrefresh = null, vplay = null;
    var VOICE_TITLE = 'Выбор студии';   // без «озвуч» / «перевод» в названии — см. voiceShow (Showy пересортировывает такие меню)
    var VOICE_LIFE = 10 * 60000, VOICE_BUDGET = 7000, VOICE_START = 15000;

    function trim(t) { return String(t === undefined || t === null ? '' : t).replace(/\s+/g, ' ').replace(/^ | $/g, ''); }
    function vProbe() { var P = window.BSProbe; return P && typeof P.walk === 'function' && typeof P.fileOf === 'function' ? P : null; }
    function ctrlName() { try { return String(Lampa.Controller.enabled().name || ''); } catch (e) { return ''; } }
    function qUrl(v) { return String((v && typeof v === 'object' ? v.url : v) || '').split(' or ')[0].replace(/^\s+|\s+$/g, ''); }

    /** Что играет и можно ли у него спросить озвучки: {comp, lp, starts, base, key, season, episode} | null. */
    function voiceSource() {
        if (!on('bs_voice_btn', true)) return null;
        var P = vProbe(), lp = null, c = null, act = null, starts = [], base = '', id = 0;
        try { lp = window.BSFix && BSFix.current && BSFix.current(); } catch (e) {}
        c = lp && lp.comp;
        if (!P || !c || typeof c.requestParams !== 'function' || typeof c.getChoice !== 'function' || typeof c.saveChoice !== 'function') return null;
        try { act = Lampa.Activity.active(); } catch (e) {}
        if (!act || !act.activity || act.activity.component !== c || !/^lampac/i.test(String(act.component || ''))) return null;
        id = (act.movie || act.card || {}).id || 0;
        // страница, которую плагин показал последней (сезон и озвучка выбраны) — запомнил bsfix.js; запасной путь — от
        // начала источника (список источников Skaz), как гонка источников
        if (typeof c.__bsReqUrl === 'string' && /^https?:\/\//i.test(c.__bsReqUrl)) { starts.push(c.__bsReqUrl); base = c.__bsReqUrl; }
        try {
            var list = (P.sources && P.sources()) || [];
            for (var i = 0; i < list.length; i++) if (list[i] && list[i].key === lp.balanser && list[i].url) {
                var root = c.requestParams(list[i].url);
                if (root && starts.indexOf(root) < 0) starts.push(root);
                base = base || list[i].url;
            }
        } catch (e) {}
        if (!starts.length || !id) return null;
        return { comp: c, lp: lp, starts: starts, base: base, season: lp.season | 0, episode: lp.episode | 0,
            key: id + '|' + lp.balanser + '|' + (lp.season | 0), nets: [], busy: false, none: false, seek: null, pending: null, lazy: 0 };
    }

    function voiceBegin() {
        voiceEnd();
        var el = tracksEl();
        try { if (el) el.off('hover:enter.bsvoice'); } catch (e) {}
        try { vs = voiceSource(); } catch (e) { log('озвучка', e.message); vs = null; }
        if (!vs || !el) { vs = null; return; }
        try { el.on('hover:enter.bsvoice', voicePress); } catch (e) { log('озвучка', e.message); vs = null; return; }
        voiceButton();
    }
    /** Плеер закрыли или включили другое: запросы отменяем, поздние ответы не нужны. */
    function voiceEnd() {
        vgen++;
        if (!vs) return;
        for (var i = 0; i < vs.nets.length; i++) { try { vs.nets[i].clear(); } catch (e) {} }
        if (vs.pending) clearTimeout(vs.pending.timer);
        clearTimeout(vs.timer);
        clearTimeout(vs.coreTimer);
        vs = null;
        voiceTip(false);
    }
    /** Кнопка дорожек Lampa на панели плеера (jQuery) | null. */
    function tracksEl() { try { var el = Lampa.PlayerPanel.render().find('.player-panel__tracks'); return el && el.length ? el : null; } catch (e) { return null; } }
    function tracksTitle() { try { return String(Lampa.Lang.translate('player_tracks') || ''); } catch (e) { return ''; } }
    /** У видео одна дорожка — ядро кнопку прячет; студии источника мы ещё не спрашивали (запрос только по нажатию) — показываем. */
    function voiceButton() {
        var el = tracksEl();
        try { if (vs && !vs.none && el && el.hasClass('hide')) { el.removeClass('hide'); vs.unhid = true; } } catch (e) {}
        voiceTip(!!vs && !vs.none);
    }
    /** Подсказка под кнопкой: у источника со студиями — «Озвучка», иначе — как у ядра («Аудиодорожки»). */
    function voiceTip(ours) {
        var el = tracksEl(), t = ours ? 'Озвучка' : tracksTitle();
        try { if (el && t) el.find('.tooltip').text(t); } catch (e) {}
    }
    /** Ядро показывает меню дорожек — забираем его себе (см. выше). true — забрали. */
    function voiceCatch(p, self, show) {
        if (!vs || vs.none || !p || p.__bs || !p.items || !p.items.length || !playerOpen()) return false;
        var title = tracksTitle(), sess = vs;
        if (!title || p.title !== title) return false;
        clearTimeout(sess.coreTimer);
        sess.caught = p;
        sess.coreTimer = setTimeout(function () {
            if (sess.caught !== p) return;
            sess.caught = null;
            if (vs === sess && playerOpen()) show.call(self, p);
        }, 0);
        return true;
    }
    /** Нажали кнопку дорожек (ОК, мышь, палец, жёлтая кнопка, пункт шестерёнки): обработчик ядра уже отработал. */
    function voicePress() {
        if (!vs || vs.none) return;
        clearTimeout(vs.coreTimer);
        vs.core = vs.caught || null;
        vs.caught = null;
        voiceOpen();
    }
    /** Меню дорожек ядра — как есть (студий нет или список не пришёл). true — показали. */
    function voiceCore() {
        var p = vs && vs.core, o = {}, k;
        if (!p || !/^player/.test(ctrlName())) return false;
        for (k in p) if (p.hasOwnProperty(k)) o[k] = p[k];
        o.__bs = true;
        try { Lampa.Select.show(o); } catch (e) { return false; }
        return true;
    }
    /** Жёлтая кнопка пульта: то же, что нажать кнопку дорожек. false — озвучки у этого видео не спросить. */
    function voiceKey() {
        var el = tracksEl();
        if (!vs || vs.none || !el) return false;
        voiceButton();
        try { Lampa.PlayerPanel.show(true); } catch (e) {}
        try { el.trigger('hover:enter'); } catch (e) { return false; }
        return true;
    }
    function voiceOff(text) {
        if (!vs) return;
        vs.none = true;            // дальше кнопка — целиком как у ядра
        voiceTip(false);
        // у видео есть дорожки — показываем их меню, как показало бы ядро; открыто другое меню (пока ждали ответ) — ничего
        if (voiceCore()) return;
        // дорожек нет: кнопку показали мы — прячем обратно, как у ядра
        var el = tracksEl();
        try { if (vs.unhid && !vs.core && el) el.addClass('hide'); } catch (e) {}
        noty(text, 4000);
    }

    /** Название озвучки, что играет: наш прошлый выбор в этом сезоне, иначе выбор плагина. '' — не знаем (тогда active). */
    function voiceNow() {
        if (vs && vlast && vlast.key === vs.key) return vlast.name;
        try { return trim((vs.comp.getChoice() || {}).voice_name); } catch (e) { return ''; }
    }
    /** Озвучки со страницы источника: [{title, url, index, item}] — кнопки (сериал) или записи списка (фильм). */
    function voiceList(page, episode, P) {
        var out = [], b = (page && page.buttons) || [], i, seen = {};
        for (i = 0; i < b.length; i++) {
            var t = trim(b[i].text);
            if (!t || !b[i].url || P.isSeasonLabel(t)) continue;
            out.push({ title: t, url: b[i].url, index: i, active: !!b[i].active });
        }
        if (out.length || episode) return out;
        var it = (page && page.items) || [];
        for (i = 0; i < it.length; i++) {
            if (!it[i] || (it[i].method !== 'play' && it[i].method !== 'call') || !it[i].url) continue;
            var n = trim(it[i].translate || it[i].voice_name || it[i].text || it[i].title);
            if (!n || seen[n]) continue;
            seen[n] = true;
            out.push({ title: n, item: it[i], index: -1, active: false });
        }
        return out;
    }
    function voiceCurrent(list, P) {
        var now = voiceNow(), i;
        for (i = 0; now && i < list.length; i++) if (list[i].title === now) return i;
        for (i = 0; now && i < list.length; i++) if (P.sameVoice(list[i].title, now)) return i;
        for (i = 0; !now && i < list.length; i++) if (list[i].active) return i;
        // фильм: запись, которую включили (её подпись запомнил bsfix.js)
        var text = vs && vs.lp ? trim(vs.lp.voice || vs.lp.text) : '';
        for (i = 0; text && i < list.length; i++) if (list[i].item && (list[i].title === text || trim(list[i].item.text) === text)) return i;
        return -1;
    }

    /** Кнопка «Озвучка», жёлтая кнопка пульта, пункт шестерёнки. false — озвучек у этого видео не спросить. */
    function voiceOpen() {
        if (!vs || vs.none) return false;
        var P = vProbe(), sess = vs, c = vcache[vs.key];
        if (!P) return false;
        if (vs.busy) { noty('Ищем озвучки…', 2000); return true; }
        if (c && Date.now() - c.at < VOICE_LIFE) { voiceShow(c); return true; }
        var gen = ++vgen, tryAt = 0, ctrl = ctrlName(), ended = false;
        vs.busy = true;
        // подсказка — только если список не пришёл сразу (обычно 0,2–0,5 с): иначе она висит поверх открытого меню
        var hint = setTimeout(function () { if (!ended) noty('Ищем озвучки…', 3000); }, 600);
        var done = function (list, page) {
            if (ended) return;
            ended = true;
            clearTimeout(hint);
            clearTimeout(sess.timer);
            if (vs !== sess || gen !== vgen) return;
            vs.busy = false;
            if (list === 'skip') return voiceOff('У этого источника озвучку можно сменить только в списке серий');
            if (!list) { noty('Список озвучек не получен — попробуйте ещё раз', 4000); voiceCore(); return; }
            if (list.length < 2) return voiceOff('Других озвучек у источника нет');
            c = vcache[vs.key] = { at: Date.now(), list: list, base: page.url };
            for (var k in vcache) if (vcache.hasOwnProperty(k) && Date.now() - vcache[k].at > VOICE_LIFE) delete vcache[k];
            // пока искали, человек открыл другое меню (качество, шестерёнка) — не перебиваем: список готов к следующему нажатию
            if (ctrlName() !== ctrl && !/^player/.test(ctrlName())) return;
            voiceShow(c);
        };
        var next = function () {
            var start = sess.starts[tryAt++];
            P.walk(start, sess.base || start, { season: sess.season, episode: sess.episode, voice: voiceNow() }, Date.now() + VOICE_BUDGET, sess.nets, function (v, d) {
                if (vs !== sess || gen !== vgen) return;
                if (v === 'skip') return done('skip');
                var list = d && d.page ? voiceList(d.page, sess.episode, P) : [];
                if ((v !== 'item' || list.length < 2) && tryAt < sess.starts.length) return next();   // страница не та — от начала источника
                if (v === 'noanswer' && !list.length) return done(null);
                done(list, d || {});
            });
        };
        sess.timer = setTimeout(function () { voiceCancel(sess); done(null); }, VOICE_BUDGET + 1500);
        next();
        return true;
    }
    function voiceCancel(sess) {
        for (var i = 0; i < sess.nets.length; i++) { try { sess.nets[i].clear(); } catch (e) {} }
        sess.nets.length = 0;
    }

    function voiceShow(c) {
        var P = vProbe(), cur = voiceCurrent(c.list, P), ctrl = /^player/.test(ctrlName()) ? ctrlName() : 'player';
        var items = c.list.map(function (v, i) { return { title: esc(v.title.slice(0, 80)), selected: i === cur, voice: i }; });
        // дорожки самого видео — пункты ядра как есть (подпись, отметка, свой onSelect): выбор делает ядро
        var core = vs && vs.core, tr = core && core.items && core.items.length > 1 ? core.items : [];
        if (tr.length) { items.unshift({ title: 'Студии перевода', separator: true }); items.push({ title: 'Дорожки в этом видео', separator: true }); items = items.concat(tr); }
        /* Заголовок — «Выбор студии», без «озвуч» / «перевод». Плагин Showy (smotret24, online.js:
         * isVoiceMenu / wrappedShow) оборачивает Lampa.Select.show для всех и любое меню, в названии которого есть «озвуч»
         * или «перевод», пересортировывает как свой список озвучек (проверка в браузере 2026-12-24: порядок расходился с
         * источником, дорожки видео уехали бы в середину). Наше меню — в порядке источника. */
        Lampa.Select.show({
            title: VOICE_TITLE,
            items: items,
            // подписи разделов у ядра мельче стандарта ТВ (15 px на 1280, 23 px на 1920) — здесь 19,8 и 29,6 px
            onFullDraw: function (scroll) { try { scroll.render().find('.settings-param-title > span').css('font-size', '1.56em'); } catch (e) {} },
            onBack: function () { Lampa.Controller.toggle(ctrl); },
            onSelect: function (a) {
                Lampa.Controller.toggle(ctrl);
                // дорожка видео (пункт ядра без своего onSelect) — отдаём меню ядра: оно отмечает выбранную и включает её
                if (typeof a.voice !== 'number') { if (tr.indexOf(a) >= 0 && core.onSelect) core.onSelect(a); return; }
                if (a.voice === cur || !c.list[a.voice]) return;
                voicePick(c, c.list[a.voice], cur >= 0 ? c.list[cur] : null);
            }
        });
    }

    /** Ссылка той же серии в озвучке v: cb(итог, {url, quality}) — 'ok' | 'missing' | 'other' | 'nolink' | 'skip' | 'noanswer'. */
    function voiceLink(sess, c, v, season, episode, cb) {
        var P = vProbe(), deadline = Date.now() + VOICE_BUDGET;
        if (!P) return cb('nolink');
        if (v.item) return P.fileOf(v.item, c.base, deadline, sess.nets, cb);
        P.walk(v.url, c.base || sess.base, { season: season, episode: episode, voice: v.title }, deadline, sess.nets, function (r, d) {
            if (r !== 'item') return cb(r);
            // сервер отдал список другой озвучки (отмечена не та) — не включаем молча не то, что выбрали
            var b = (d.page && d.page.buttons) || [], act = null;
            for (var i = 0; i < b.length; i++) if (b[i].active && !P.isSeasonLabel(trim(b[i].text))) act = b[i];
            if (act && !P.sameVoice(trim(act.text), v.title) && trim(act.text) !== v.title) return cb('other');
            P.fileOf(d.item, d.url, deadline, sess.nets, cb);
        });
    }

    function voicePick(c, v, from) {
        if (!vs || vs.busy) return;
        // прежняя смена ещё не подтверждена (время не пошло) — ждём: иначе «прежней» для возврата стала бы непроверенная
        // озвучка, а её таймер возврата был бы снят (ревью 2026-12-24 №3)
        if (vs.pending) { noty('Подождите, озвучка ещё включается', 3000); return; }
        // ядро ждёт ссылку серии из плейлиста — смена озвучки сейчас включила бы серию в прежней (№1)
        if (vs.lazy > 0) { noty('Подождите, включается другая серия', 3000); return; }
        var sess = vs, gen = ++vgen, ended = false;
        vs.busy = true;
        noty('Включаю озвучку «' + v.title + '»…', 4000);
        var end = function (r, f) {
            if (ended) return;
            ended = true;
            clearTimeout(sess.timer);
            if (vs !== sess || gen !== vgen) return;
            vs.busy = false;
            if (r === 'ok' && f && f.url) { try { if (voiceSwap(c, v, from, f)) return; } catch (e) { log('озвучка', e.message); } }
            noty(r === 'missing' ? 'В озвучке «' + v.title + '» этой серии нет — остаёмся на текущей' : 'Не удалось включить озвучку «' + v.title + '», остаёмся на текущей', 6000);
        };
        sess.timer = setTimeout(function () { voiceCancel(sess); end('noanswer'); }, VOICE_BUDGET + 500);
        voiceLink(sess, c, v, sess.season, sess.episode, end);
    }

    /** Качество для новой ссылки: то же, что играло (подпись), иначе — по умолчанию плагина. {url, name, map}. */
    function voiceQuality(comp, f, work) {
        var d = { url: f.url, quality: f.quality && typeof f.quality === 'object' ? f.quality : null }, k, name = '', was = '';
        try { comp.setDefaultQuality(d); } catch (e) {}
        var url = qUrl(d.url), map = d.quality, has = false;
        if (map) {
            for (k in map) if (map.hasOwnProperty(k)) has = true;
            if (work && work.quality && typeof work.quality === 'object') for (k in work.quality) if (work.quality.hasOwnProperty(k) && qUrl(work.quality[k]) === qUrl(work.url)) was = k;
            was = was || String((work && work.quality_switched) || '');
            if (was && map.hasOwnProperty(was) && qUrl(map[was])) url = qUrl(map[was]);
            for (k in map) if (map.hasOwnProperty(k) && qUrl(map[k]) === url) name = k;
        }
        return { url: url, name: name || 'auto', map: has ? map : null };
    }

    function choiceGet(comp) { try { var ch = comp.getChoice() || {}; return { voice_name: ch.voice_name, voice_url: ch.voice_url, voice: ch.voice }; } catch (e) { return null; } }
    /* Как сам плагин при выборе озвучки в фильтре: voice_name, voice_url (по нему он ищет первым делом) и номер кнопки. */
    function choiceSet(comp, o) {
        try {
            var ch = comp.getChoice();
            if (!ch) return;
            ch.voice_name = o.voice_name || '';
            if (o.voice_url === undefined) delete ch.voice_url; else ch.voice_url = o.voice_url;
            if (typeof o.voice === 'number' && o.voice >= 0) ch.voice = o.voice;
            comp.saveChoice(ch);
        } catch (e) { log('озвучка: выбор', e.message); }
    }

    function setStream(q, work) {
        if (work) work.quality = q.map;
        try {
            if (q.map) Lampa.PlayerPanel.quality(q.map, q.url);
            else $('.player-panel__quality').addClass('hide');           // качества были от прежней озвучки
        } catch (e) {}
        Lampa.PlayerPanel.listener.send('quality', { name: q.name, url: q.url });
    }

    /** Подменить поток в открытом плеере. true — подменили. */
    function voiceSwap(c, v, from, f) {
        var work = null, pos = 0, sess = vs;
        try { work = Lampa.Player.playdata(); } catch (e) {}
        try { pos = Lampa.PlayerVideo.video().currentTime || 0; } catch (e) {}
        if (!work || !work.url) return false;
        var q = voiceQuality(vs.comp, f, work);
        if (!/^https?:\/\//i.test(q.url)) return false;
        // всё, что вернём, если новая не пойдёт: поток, выбор плагина, озвучка плейлиста и перерисовка списка — от прежней
        var old = { url: work.url, map: work.quality || null, name: work.quality_switched || 'auto', choice: v.item ? null : choiceGet(vs.comp), last: vlast, title: from ? from.title : '',
            play: voicePlayNow(), refresh: vrefresh };
        setStream(q, work);
        voiceButton();             // подмена потока: ядро могло спрятать кнопку дорожек до новых сведений о видео
        if (!v.item) choiceSet(vs.comp, { voice_name: v.title, voice_url: v.url, voice: v.index });
        vlast = { key: vs.key, name: v.title };
        vs.seek = pos > 5 ? { to: pos, until: Date.now() + 60000 } : null;
        voicePlaylist(c, v);
        if (!v.item) vrefresh = { comp: vs.comp, url: v.url };
        noty('Озвучка: ' + v.title, 4000);
        log('озвучка сменена', v.title);
        // новая озвучка не пошла — возвращаем прежнюю (один таймер, без опроса)
        if (vs.pending) clearTimeout(vs.pending.timer);
        vs.pending = { old: old, title: v.title, pos: pos, last: -1, ok: 0 };
        var wait = function () {
            if (vs !== sess || !sess.pending) return;
            var paused = false;
            try { paused = Lampa.PlayerVideo.video().paused === true; } catch (e) {}
            if (paused && !sess.pending.again) { sess.pending.again = true; sess.pending.timer = setTimeout(wait, VOICE_START); return; }
            voiceBack();
        };
        vs.pending.timer = setTimeout(wait, VOICE_START);
        return true;
    }
    function voiceBack() {
        var p = vs && vs.pending, work = null;
        if (!p) return;
        vs.pending = null;
        try { work = Lampa.Player.playdata(); } catch (e) {}
        if (!work) return;
        noty('Озвучка «' + p.title + '» не запустилась — вернул прежнюю', 6000);
        log('озвучка не пошла — назад');
        vlast = p.old.last;
        if (p.old.choice) choiceSet(vs.comp, p.old.choice);
        vrefresh = p.old.refresh;
        if (p.old.play) voicePlaylist(p.old.play.c, p.old.play.v); else voicePlaylist(null, null);
        vs.seek = p.pos > 5 ? { to: p.pos, until: Date.now() + 60000 } : null;
        try { setStream({ url: p.old.url, name: p.old.name, map: p.old.map }, work); } catch (e) { log('озвучка: назад', e.message); }
        voiceButton();
    }
    /** Время пошло — новая озвучка играет; и возврат на место, если ядро не вернуло само. */
    function voiceTime(e) {
        if (!vs || !e) return;
        var t = typeof e.current === 'number' ? e.current : NaN, sk = vs.seek, p = vs.pending;
        if (isNaN(t)) return;
        if (sk) {
            if (Date.now() > sk.until || t >= sk.to - 5) vs.seek = null;
            else if ((e.duration || 0) > sk.to) { vs.seek = null; try { Lampa.PlayerVideo.to(sk.to); } catch (err) {} return; }
        }
        if (p) {
            // «пошло» — время дважды сдвинулось понемногу (прыжок на место после подмены — ещё не воспроизведение)
            if (p.last >= 0 && t > p.last && t - p.last < 3) p.ok++;
            p.last = t;
            if (p.ok >= 2) { clearTimeout(p.timer); vs.pending = null; }
        }
    }

    /* Следующие серии в плейлисте плеера — в новой озвучке: ссылку добываем при переходе (ядро умеет ссылку-функцию).
     * v = null — вернуть ссылки как были. Плеер закрыли, пока искали, — не отвечаем (иначе ядро открыло бы плеер снова). */
    function voicePlaylist(c, v) {
        var list = [], i, work = null;
        try { list = Lampa.PlayerPlaylist.get() || []; } catch (e) {}
        try { work = Lampa.Player.playdata(); } catch (e) {}
        for (i = 0; i < list.length; i++) {
            var it = list[i];
            // запись того, что играет, — тот же объект, что у плеера (плагин кладёт его и в плейлист): его ссылку не трогаем,
            // по ней сторож перезапускает поток
            if (!it || typeof it !== 'object' || it === work) continue;
            if (it.__bsVoice) { it.url = it.__bsVoice.orig; it.__bsVoice = null; }
            if (!v || v.item || !vs || !(it.episode > 0)) continue;
            voiceLazy(it, c, v);
        }
        // фильм (v.item) плейлист не трогает — озвучка плейлиста остаётся прежней
        if (!v || !v.item) vplay = v && vs ? { key: vs.key, c: c, v: v } : null;
    }
    /** Озвучка, на которую сейчас переведён плейлист плеера ({c, v}), — только если наши ссылки в нём и правда стоят
     *  (плеер открыли заново из списка плагина — плейлист уже свой, прежнюю запись не берём). */
    function voicePlayNow() {
        var list = [], i;
        if (!vplay || !vs || vplay.key !== vs.key) return null;
        try { list = Lampa.PlayerPlaylist.get() || []; } catch (e) {}
        for (i = 0; i < list.length; i++) if (list[i] && list[i].__bsVoice) return vplay;
        return null;
    }
    function voiceLazy(it, c, v) {
        var orig = it.url, comp = vs.comp, mark = { orig: orig };
        var getter = function (call) {
            var sess = vs, ended = false, timer = 0;
            var old = function () {
                if (it.__bsVoice === mark) it.__bsVoice = null;
                it.url = orig;
                if (typeof orig === 'function') return orig.call(it, call);
                call();
            };
            var end = function (r, f) {
                if (ended) return;
                ended = true;
                clearTimeout(timer);
                if (sess) sess.lazy--;
                if (vs !== sess) return;                                 // плеер закрыли — серию не включаем
                // пока искали, озвучку плейлиста сменили или вернули (метка записи — уже не наша): ответ устарел,
                // серию в прежней озвучке не включаем. Но ядру ответить надо: оно ждёт ссылку (wait_for_loading_url в app.js
                // снимается только в destroy плеера) и до закрытия плеера не включило бы ни одной серии — отдаём ссылку
                // нынешней озвучки (ревью 2026-12-24 №1). Сверяем по своей метке, а не по ссылке: функцию-ссылку оборачивают и другие модули
                if (it.__bsVoice !== mark) {
                    if (typeof it.url === 'function') return it.url(call);
                    return call();
                }
                if (r === 'ok' && f && f.url) {
                    var q = voiceQuality(comp, f, null);
                    if (/^https?:\/\//i.test(q.url)) { it.__bsVoice = null; it.url = q.url; it.quality = q.map; return call(); }
                }
                noty('В озвучке «' + v.title + '» ' + (r === 'missing' ? 'этой серии нет' : 'серия не открылась') + ' — включаю прежнюю озвучку', 6000);
                if (vlast && sess && vlast.key === sess.key) vlast = null;
                old();
            };
            if (!sess || !vProbe()) return old();
            sess.lazy++;
            timer = setTimeout(function () { end('noanswer'); }, VOICE_BUDGET + 500);
            voiceLink(sess, c, v, it.season || sess.season, it.episode, end);
        };
        it.__bsVoice = mark;
        it.url = getter;
    }

    /* Вышли из плеера после смены озвучки: список серий под плеером — всё ещё прежней озвучки (нажали бы серию —
     * включилась бы она). Перерисовываем его: тем же запросом, что плагин (reset + request страницы озвучки), иначе —
     * перезагрузкой экрана (выбор озвучки сохранён). Идёт переход на следующий сезон (bswatch.js) — не мешаем. */
    function voiceAfter() {
        var r = vrefresh;
        vrefresh = null;
        if (!r) return;
        setTimeout(function () {
            try {
                var act = Lampa.Activity.active();
                // плеер снова открыт (следующая серия из плейлиста) — перерисуем, когда из него выйдут
                if (playerOpen()) { if (!vrefresh) vrefresh = r; return; }
                if (!act || !act.activity || act.activity.component !== r.comp || act.lampac_continue_episode) return;
                if (typeof r.comp.reset === 'function' && typeof r.comp.request === 'function' && typeof r.comp.__bsReqUrl === 'string') { r.comp.reset(); r.comp.request(r.url); }
                else Lampa.Activity.replace();
            } catch (e) { log('озвучка: список', e.message); }
        }, 1500);
    }

    /* ---------- сеанс ---------- */

    function begin(data) {
        s = { card: currentCard(data), season: data && data.season, episode: data && data.episode, duration: 0, asked: false, chapters: [], tracks: null };
        removePanelButton('chapters');
        addPanelButton('night', 'Ночь', nightNext);
        addPanelButton('day', 'День', dayNext);
        // Значок источника (рядом с «Ночь»): с какого источника Skaz идёт видео; нажатие — закрыть плеер и выбрать
        // другой источник. Имя из страницы плагина — чужой текст, экранируем. С 1.7.9 по умолчанию скрыт: рабочий
        // источник подбирается сам (автоподбор, проверка источников), другой вручную — красная кнопка пульта.
        removePanelButton('src');
        try {
            var cur = window.BSFix && BSFix.current && BSFix.current();
            if (on('bs_src_badge', false) && cur && cur.name && Date.now() - cur.time < 180000) {
                addPanelButton('src', '&#9654; ' + esc(cur.name.slice(0, 24)), function () { BSFix.openSources(); });
            }
        } catch (e) {}
        nightApply();
        voiceBegin();
        log('сеанс', s.card && s.card.id, 's' + (s.season | 0) + 'e' + (s.episode | 0));
    }

    /* Скорость канала. AVPlay сам меряет, как быстро скачивается поток (CURRENT_BANDWIDTH, бит/с).
     * Раз в 15 с во время просмотра — в копилку, медиана последних замеров — в bs_bw: по ней bsfix.js при следующем
     * запуске не даст стартовать в качестве, которое каналу не по силам.
     * Осторожно: когда буфер полон, плеер качает ровно со скоростью видео — у MP4 (Filmix и др.) это и есть «замер»
     * (эмулятор: 720p → ~2 Мбит/с на канале 200+ Мбит/с). Такой замер о канале ничего не говорит, а принятый всерьёз
     * опускал бы качество раз за разом (720 → 360 → …). Поэтому замер ниже битрейта текущего качества с запасом
     * берём, только если видео в этом сеансе останавливалось на подгрузку — тогда канал правда не тянет. */
    var bwSamples = [], bwLastAt = 0;
    function sampleBandwidth() {
        if (Date.now() - bwLastAt < 15000) return;
        bwLastAt = Date.now();
        var av = window.webapis && webapis.avplay, v = 0;
        try { if (av && av.getState && av.getState() === 'PLAYING') v = parseInt(av.getStreamingProperty('CURRENT_BANDWIDTH'), 10) || 0; } catch (e) { return; }
        if (!bwUsable(v, window.BSFix && BSFix.playingBitrate ? BSFix.playingBitrate() : 0, window.BSGuard && BSGuard.stalls ? BSGuard.stalls() : 0)) return;
        bwSamples.push(v);
        if (bwSamples.length > 12) bwSamples.shift();
        var sorted = bwSamples.slice().sort(function (a, b) { return a - b; });
        lsSet('bs_bw', JSON.stringify({ bps: sorted[Math.floor(sorted.length / 2)], n: sorted.length, at: Date.now(), v: 2 }));
    }
    /** Годится ли замер v (бит/с) при битрейте текущего качества nominal и числе остановок stalls. */
    function bwUsable(v, nominal, stalls) {
        if (v < 100000 || v > 2000000000) return false;          // не похоже на правду (меньше 0,1 или больше 2000 Мбит/с)
        if (stalls > 0) return true;                              // видео вставало — замер честный
        return !nominal || v >= nominal * 1.5;                    // иначе — только если явно быстрее самого видео
    }

    var dayCheckAt = 0;
    function otherVideo(prev, d) { return !!prev && Math.abs(d - prev) > Math.max(30, prev * 0.05); }
    function onTime(e) {
        if (!s) return;
        try { voiceTime(e); } catch (err) {}
        try { sampleBandwidth(); } catch (err) {}
        // видео пересоздаётся при смене качества и плеера — «День» ставим заново (раз в 2 с хватает)
        if (Date.now() - dayCheckAt > 2000) { dayCheckAt = Date.now(); dayApply(); }
        var d = e && typeof e.duration === 'number' ? e.duration : 0;
        if (d > 60 && Math.abs(d - s.duration) > 2) {           // длительность пришла или сменилось качество
            // другое качество того же видео отличается на секунды — метки не спрашиваем заново (второй запрос, второе
            // уведомление); заново — только если это явно другое видео (разница больше 5% и 30 с)
            if (otherVideo(s.duration, d)) { s.asked = false; }
            s.duration = d;
            ask();
        }
    }

    /* ---------- какие кнопки показывать в плеере ----------
     * Кнопок на панели много, кому-то лишние. Каждый выбирает сам («Sunic Apps → Плеер → Кнопки в плеере»), выбор —
     * на этом устройстве (bs_pbtn_hide). Прячем стилем, а не классом hide: свой hide Lampa сама снимает (дорожки,
     * субтитры), и кнопка вернулась бы. Значок настроек плеера не прячется: через него и качество, и дорожки. */
    var PANEL_BTNS = [
        ['sleep', 'Сон (таймер)', '.bs-btn-sleep'], ['day', 'День (ярче)', '.bs-btn-day'], ['night', 'Ночь (темнее)', '.bs-btn-night'],
        ['quality', 'Качество', '.player-panel__quality'], ['tracks', 'Озвучка и звуковые дорожки', '.player-panel__tracks'],
        ['subs', 'Субтитры', '.player-panel__subs'], ['flow', 'Поток', '.player-panel__flow'], ['pip', 'Картинка в картинке', '.player-panel__pip'],
        ['volume', 'Громкость', '.player-panel__volume'], ['fullscreen', 'Во весь экран', '.player-panel__fullscreen']
    ];
    var PANEL_HIDE_DEFAULT = ['sleep', 'day', 'night'];   // свои кнопки — в шестерёнке плеера, на панель — по желанию
    function hiddenBtns() {
        var l = null, raw = lsGet('bs_pbtn_hide');
        if (raw === null) return PANEL_HIDE_DEFAULT.slice();
        try { l = JSON.parse(raw || '[]'); } catch (e) {}
        return Object.prototype.toString.call(l) === '[object Array]' ? l : [];
    }
    function panelCss(hidden) {
        var rules = [];
        for (var i = 0; i < PANEL_BTNS.length; i++) if (hidden.indexOf(PANEL_BTNS[i][0]) >= 0) rules.push('.player-panel ' + PANEL_BTNS[i][2] + '{display:none!important}');
        return rules.join('');
    }
    function applyPanelBtns() {
        try {
            var st = document.getElementById('bs-pbtn-style');
            if (!st) { st = document.createElement('style'); st.id = 'bs-pbtn-style'; document.head.appendChild(st); }
            st.textContent = panelCss(hiddenBtns());
        } catch (e) {}
    }
    function togglePanelBtn(key) {
        var h = hiddenBtns(), i = h.indexOf(key);
        if (i >= 0) h.splice(i, 1); else h.push(key);
        lsSet('bs_pbtn_hide', JSON.stringify(h));
        applyPanelBtns();
        return i < 0;                                           // true — спрятали
    }
    function choosePanelBtns() {
        var h = hiddenBtns();
        Lampa.Select.show({
            title: 'Кнопки на панели плеера',
            items: [{ title: '✓ — кнопка на панели, без ✓ — только здесь, в шестерёнке', separator: true }].concat(
                PANEL_BTNS.map(function (b) { return { title: (h.indexOf(b[0]) < 0 ? '✓ ' : '    ') + b[1], key: b[0] }; })),
            onSelect: function (a) { if (a.key) togglePanelBtn(a.key); choosePanelBtns(); },
            onBack: gearAgain
        });
    }

    /* ---------- шестерёнка плеера: «Сон», «День», «Ночь» и выбор кнопок панели ----------
     * Меню шестерёнки Lampa строит сама (размер, скорость, «Поделиться», метки, субтитры) и показывает через
     * Lampa.Select. Узнаём его по пунктам size/speed и дописываем свои — так они под рукой, даже когда их кнопок на
     * панели нет. Нажали — сделали и открыли шестерёнку заново: видно новое значение. */
    function playerOpen() { try { return !!Lampa.Player.opened(); } catch (e) { return false; } }
    function gearOpen() { try { var el = Lampa.PlayerPanel.render().find('.player-panel__settings'); if (el.length) el.trigger('hover:enter'); } catch (e) {} }
    function gearAgain() { setTimeout(gearOpen, 50); }
    function sleepText() { try { return window.BSFeatures && BSFeatures._sleepLabel ? BSFeatures._sleepLabel() : ''; } catch (e) { return ''; } }
    function gearItems() {
        return [
            { title: 'Sunic Apps', separator: true },
            { title: 'Сон', subtitle: 'Выключить: ' + (sleepText() || 'выключен'), bs: 'sleep' },
            { title: 'День — ярче', subtitle: dayLevel() ? 'ярче на ' + dayLevel() + '%' : 'выключен', bs: 'day' },
            { title: 'Ночь — темнее', subtitle: nightLevel() ? 'затемнение ' + nightLevel() + '%' : 'выключена', bs: 'night' },
            { title: 'Кнопки на панели', subtitle: 'Вынести «Сон», «День», «Ночь» и другие на панель или убрать', bs: 'btns' },
            { title: 'Статистика для сисадмина', subtitle: psOn() ? 'Включена — нажмите, чтобы выключить' : 'Выключена — поверх видео: где задержка', bs: 'stats' }
        ].concat(psOn() ? [
            { title: 'Статистика: страница ' + (psPageNow() + 1) + ' из ' + PS_PAGES.length, subtitle: PS_PAGES[psPageNow()].name + ' — нажмите, чтобы листать', bs: 'stats_page' },
            { title: 'Статистика: отчёт QR-кодом', subtitle: 'Сводка и события для сисадмина — сфотографировать телефоном, без интернета', bs: 'stats_qr' }
        ] : []);
    }
    function isGearMenu(p) {
        if (!p || !p.items || !p.items.length || p.__bs) return false;
        var size = false, speed = false;
        for (var i = 0; i < p.items.length; i++) { if (p.items[i].method === 'size') size = true; if (p.items[i].method === 'speed') speed = true; }
        return size && speed && playerOpen();
    }
    function gearAction(key) {
        if (key === 'btns') return choosePanelBtns();
        if (key === 'stats_qr') { try { return psQr(); } catch (e) { log('статистика: отчёт', e.message); return; } }
        try {
            if (key === 'sleep' && window.BSFeatures && BSFeatures._sleepNext) BSFeatures._sleepNext();
            if (key === 'day') dayNext();
            if (key === 'night') nightNext();
            if (key === 'stats') psToggle(!psOn());
            if (key === 'stats_page') psNextPage();
        } catch (e) { log('шестерёнка', e.message); }
        gearAgain();
    }
    function hookGear() {
        var S = Lampa.Select, show = S && S.show;
        if (!show || show.__bs) return;
        S.show = function (p) {
            try {
                if (voiceCatch(p, this, show)) return;
                if (isGearMenu(p)) {
                    var o = {}, k, onSel = p.onSelect;
                    for (k in p) if (p.hasOwnProperty(k)) o[k] = p[k];
                    o.__bs = true;
                    o.items = p.items.concat(gearItems());
                    o.onSelect = function (a) { if (a && a.bs) return gearAction(a.bs); if (onSel) return onSel.apply(this, arguments); };
                    return show.call(this, o);
                }
            } catch (e) { log('шестерёнка', e.message); }
            return show.apply(this, arguments);
        };
        S.show.__bs = true;
    }

    /* ---------- «Статистика для сисадмина» (как у YouTube) ----------
     * Владелец 2026-12-24: поверх видео видно, где задержка — поиск источника, сервер видео (CDN), сеть, буфер,
     * декодирование, само приложение. Включается в шестерёнке плеера (и в «Sunic Apps → Плеер»), ключ bs_pstats,
     * по умолчанию выключено. Три страницы (bs_pstats_page, листаются пунктом шестерёнки — пульт окно не ловит):
     * 1 «Задержка», 2 «События и ошибки», 3 «Устройство и дорожки». «Отчёт QR-кодом» — сводка для сисадмина без
     * отправки по сети: телефоном с экрана.
     * Метки времени запуска, остановки, журнал событий и счётчики собираем всегда — это несколько чисел и до 15 строк на
     * сеанс из событий ядра (Lampa.PlayerVideo.listener), hls.js (перехват trigger), сторожа (playerguard.js log) и
     * заставки поиска (bssources.js veilSay); своих обработчиков на видео не вешаем. Окно, таймер (раз в секунду, один)
     * и наблюдатель долгих задач — только пока включено и открыт плеер. Адрес потока не показываем нигде: только сервер
     * (host) и http/https — без пути, параметров и токенов; в журнале адреса заменяются сервером (psClean).
     * Сторож считает остановки только у плеера ТВ (onbufferingstart AVPlay), поэтому свой счёт — по 'waiting'/'playing'
     * ядра: их шлют и встроенный плеер, и обёртка AVPlay. */
    var ps = null;                                   // замеры текущего сеанса плеера
    var psBox = null, psVals = null, psRowsEl = null, psHeadEl = null, psPage = 0, psTimer = 0, psObs = null, psLong = [], psHls = null, psHlsErr = null, psAv = null, psAvAt = 0;
    var psLog = [], psAbrAt = 0, psCnt = null, psDev = null, psDevAt = 0, psSubs = null, psRes = null, psResAt = 0;
    /* Своя пауза после возврата в приложение (Smart Hub): Lampa восстанавливает AVPlay (tizen_lifecycle), вызовы AVPlay в это
     * время запрещены. Сторож (playerguard.js) держит такую же паузу, но его может не быть (bs_guard=false, ТВ-каналы) —
     * поэтому своя, той же длины, что у сторожа (cfg.RESUME_GRACE, 25 с). */
    var PS_RESUME_GRACE = 25000, psResumeUntil = 0;
    function psResumed(now) { psResumeUntil = now + PS_RESUME_GRACE; }
    var PS_LOG_MAX = 15, PS_LOG_SHOW = 10, PS_AV_EVERY = 5000, PS_DEV_EVERY = 30000, PS_QR_BYTES = 700;
    var PS_PAGES = [
        { name: 'Задержка', rows: [['player', 'Плеер'], ['source', 'Источник'], ['start', 'Запуск'], ['buffer', 'Буфер'], ['net', 'Сеть'], ['frames', 'Кадры'], ['app', 'Приложение'], ['verdict', 'Где задержка']] },
        { name: 'События и ошибки', rows: [['errors', 'Ошибки'], ['quality', 'Качество'], ['log', 'События']] },
        { name: 'Устройство и дорожки', rows: [['device', 'ТВ'], ['versions', 'Версии'], ['link', 'Подключение'], ['audio', 'Звук'], ['voice', 'Озвучка'], ['subs', 'Субтитры'], ['verdict', 'Где задержка']] }
    ];
    var PS_KIND = { tizen: 'Tizen (AVPlay)', hls: 'встроенный + hls.js', dash: 'встроенный + dash.js', html5: 'встроенный (html5)' };
    function psOn() { return lsGet('bs_pstats') === 'true'; }
    function psPageNow() { var p = parseInt(lsGet('bs_pstats_page'), 10) || 0; return p >= 0 && p < PS_PAGES.length ? p : 0; }
    /** Сервер потока без пути и параметров: «cdn.example.net (https)». blob: — поток собирает hls.js/dash.js в памяти. */
    function psHost(u) {
        u = String(u || '');
        if (/^blob:/i.test(u)) return 'blob (поток в памяти)';
        var m = /^([a-z][a-z0-9+.\-]*):\/\/(?:[^\/?#@]*@)?(\[[^\]\/?#]+\]|[^\/:?#]+)/i.exec(u);
        return m ? m[2].toLowerCase() + ' (' + m[1].toLowerCase() + ')' : '';
    }
    function psBareHost(u) { var m = /^[a-z][a-z0-9+.\-]*:\/\/(?:[^\/?#@]*@)?(\[[^\]\/?#]+\]|[^\/:?#]+)/i.exec(String(u || '')); return m ? m[1].toLowerCase() : ''; }
    /** Через прокси ли поток: сервер с «proxy»/«cors» в имени, путь /proxy… (Lampac /proxy/, /proxyimg/) или второй адрес
     *  внутри пути (cors.byskaz.ru/http…, …/https://…, http%3A%2F%2F…). {via, to} — сервер прокси и, если виден, сервер видео. */
    function psProxy(u) {
        u = String(u || '');
        var via = psBareHost(u);
        if (!via) return null;
        var rest = u.replace(/^[a-z][a-z0-9+.\-]*:\/\/[^\/?#]*/i, ''), inner = '';
        try { inner = decodeURIComponent(rest); } catch (e) { inner = rest; }
        var m = /(https?):\/*([^\/:?#\s]+\.[a-z0-9\-]+)/i.exec(inner);
        var to = m ? m[2].toLowerCase() : '';
        if (to || /(^|[.\-])(proxy|cors)/i.test(via) || /^\/(proxy|cors)/i.test(rest)) return { via: via, to: to && to !== via ? to : '' };
        return null;
    }
    /** Текст для журнала и отчёта: адреса — только сервером, без почты и длинных ключей. */
    function psClean(t) {
        return String(t === undefined || t === null ? '' : t)
            .replace(/[a-z][a-z0-9+.\-]*:\/\/[^\s'"<>]*/gi, function (u) { return psBareHost(u) || '…'; })
            // адрес без протокола: //cdn.example/v.m3u8?token=…
            .replace(/(^|[\s(\[«"'=])\/\/((?:[a-z0-9\-]+\.)+[a-z0-9\-]+)(?::\d+)?[^\s'"<>»)]*/gi, function (x, p, h) { return p + h.toLowerCase(); })
            // явные поля ключей и входа: token=…, sig=…, password: …, Bearer …, Basic …
            .replace(/\b(access_token|refresh_token|api_key|apikey|token|key|sig|signature|auth|password|passwd|pass|secret)(\s*[=:]\s*)[^\s&'"<>,;]+/gi, '$1$2…')
            .replace(/\b(Bearer|Basic)\s+[A-Za-z0-9._~+\/=\-]+/gi, '$1 …')
            // голый сервер с путём или параметрами: cdn.example.net/hls/v.m3u8?sig=1 → cdn.example.net
            .replace(/(^|[^a-z0-9@.\-])((?:[a-z0-9\-]+\.)+[a-z]{2,})(?::\d+)?[\/?][^\s'"<>»)]*/gi, function (x, p, h) { return p + h.toLowerCase(); })
            .replace(/[^\s@'"<>]+@[^\s@'"<>]+\.[a-z]{2,}/gi, '…')
            .replace(/[A-Za-z0-9_\-]{24,}/g, function (x) { return /\d/.test(x) && /[a-z]/i.test(x) ? '…' : x; })   // ключи и токены (буквы с цифрами)
            .replace(/\s+/g, ' ').replace(/^ | $/g, '');
    }
    function psNum(x, d) { return x.toFixed(d).replace('.', ','); }
    function psSec(ms) { return typeof ms === 'number' && ms >= 0 ? psNum(ms / 1000, 1) + ' с' : '—'; }
    function psMbit(bps) { return bps > 0 ? psNum(bps / 1e6, 1) + ' Мбит/с' : '—'; }
    function psClock(t) { var d = new Date(t), h = d.getHours(), mi = d.getMinutes(); return (h < 10 ? '0' : '') + h + ':' + (mi < 10 ? '0' : '') + mi; }
    function psCur() { try { var v = Lampa.PlayerVideo.video(); return v && typeof v.currentTime === 'number' ? v.currentTime : -1; } catch (e) { return -1; } }

    /* ---- журнал событий и счётчики ----
     * Счётчики — на один «запуск»: от нажатия «Смотреть» (заставка поиска) или старта плеера без неё. Новый запуск —
     * счётчики с нуля, журнал (кольцо на 15 строк) показывает только события этого запуска. */
    function psRunNow() {
        try { var B = window.BSSources, v = B && B._veil ? B._veil() : null; if (v && v.at) return v.at; } catch (e) {}
        return ps ? ps.watch || ps.start : 0;
    }
    function psCntFresh(run) { return { run: run, http: {}, retries: 0, switches: 0, guard: 0, errors: 0, qsw: 0, qlast: null, up: 0 }; }
    function psRunCheck() {
        var r = psRunNow();
        if (!psCnt) psCnt = psCntFresh(r);
        else if (r && r !== psCnt.run) psCnt = psCntFresh(r);
    }
    var PS_GUARD_QUIET = /^(сторож: )?(сеанс|видео пошло|torrent|Телеканалы|YouTube|не подключился|канал идёт ровно|возврат)/;
    /** Событие в журнал. kind: src (поиск источника), guard (сторож), hls, err (ошибка плеера), q (качество), stall, play.
     *  code — HTTP-код, если известен (в счётчик ошибок по кодам). */
    function psNote(kind, text, code, at) {
        psRunCheck();
        text = psClean(text).slice(0, 90);
        if (!text) return;
        var now = at || Date.now(), last = psLog[psLog.length - 1];
        if (code === undefined || code === null) { var cm = /(мёртвая|HTTP|код|status)\D{0,12}([45]\d\d)\b/i.exec(text); if (cm) code = +cm[2]; }
        if (at) for (var j = 0; j < psLog.length; j++) if (psLog[j].t === at && psLog[j].text === text) return;
        if (last && last.text === text && !at) { last.n++; last.t = now; }
        else {
            var e = { t: now, kind: kind, text: text, n: 1 }, i = psLog.length;
            while (i > 0 && psLog[i - 1].t > now) i--;          // событие задним числом (нажатие «Смотреть») — на своё место
            psLog.splice(i, 0, e);
            if (psLog.length > PS_LOG_MAX) psLog.shift();
        }
        if (code >= 400 && code < 600) psCnt.http[code] = (psCnt.http[code] || 0) + 1;
        if (kind === 'src' && /другой вариант|другую озвучку|ищу дальше|Ищу в /i.test(text)) psCnt.switches++;
        if (kind === 'guard' && !PS_GUARD_QUIET.test(text)) psCnt.guard++;
        if (kind === 'err') psCnt.errors++;
    }
    function psEvents(run) {
        var out = [];
        for (var i = 0; i < psLog.length; i++) if (!run || psLog[i].t >= run - 500) out.push(psLog[i]);
        return out;
    }
    function psEventText(e, run) { return (run ? '+' + psNum(Math.max(0, e.t - run) / 1000, 1) : psClock(e.t)) + ' ' + e.text + (e.n > 1 ? ' ×' + e.n : ''); }
    /** Смена качества: 1080→720, когда и почему (вручную / сеть / авто). */
    function psQuality(h, now) {
        if (!ps || !(h > 0)) return;
        if (!ps.qH) { ps.qH = h; return; }
        if (h === ps.qH) return;
        psRunCheck();
        var why = ps.manualAt && now - ps.manualAt < 15000 ? 'вручную' : (ps.stallAt && now - ps.stallAt < 30000) ? 'сеть' :
            psAbrAt && now - psAbrAt < 60000 && h > ps.qH ? 'по буферу' : 'авто';
        psCnt.qsw++;
        psCnt.qlast = { from: ps.qH, to: h, t: now, why: why };
        psNote('q', 'качество ' + ps.qH + '→' + h + ' (' + why + ')');
        ps.qH = h;
    }

    /* Начало сеанса (Player 'start'): когда нажали «Смотреть» — заставка поиска (bssources.js, veil.at), когда источник
     * отдал ссылку — BSFix.current().time; сам старт плеера — сейчас. Первая картинка — первое время больше 0,2 с. */
    function psBegin(data) {
        var now = Date.now(), veil = null, lp = null;
        try { var B = window.BSSources; veil = B && B._veil ? B._veil() : null; } catch (e) {}
        try { var F = window.BSFix; lp = F && F.current ? F.current() : null; } catch (e) {}
        ps = { start: now, watch: veil && veil.at > 0 && veil.at <= now ? veil.at : 0, link: lp && lp.time > 0 && lp.time <= now ? lp.time : 0, frame: 0,
            name: lp && lp.name ? String(lp.name) : '', bal: lp && lp.balanser ? String(lp.balanser) : '', voice: lp && lp.voice ? String(lp.voice) : '',
            url: data && typeof data.url === 'string' ? data.url : '',
            stalls: 0, stallMs: 0, lastStall: 0, stallAt: 0, waitAt: 0, waitT: -1, lastT: -1, pct: -1, frag: null, fragHost: '', plTtfb: -1, qH: 0, manualAt: 0 };
        if (ps.link && ps.watch && ps.link < ps.watch) ps.link = 0;   // ссылка от прошлого запуска — не наша
        psAv = null; psAvAt = 0; psSubs = null; psRes = null; psResAt = 0;
        psRunCheck();
        if (ps.watch) psNote('src', 'нажали «Смотреть»', null, ps.watch);
        var px = psProxy(ps.url);
        psNote('play', 'старт плеера: ' + (ps.name || 'источник —') + (ps.bal && ps.bal !== ps.name ? ' / ' + ps.bal : '') + ' · ' + (psBareHost(ps.url) || '—') + (px ? ' (через прокси)' : ''));
        if (psOn()) psShow();
    }
    function psWait() {
        if (!ps || !ps.frame || ps.waitAt) return;
        ps.waitAt = Date.now(); ps.waitT = psCur(); ps.pct = -1;
        // перемотка: время ушло от последнего показанного — это не остановка на подгрузку
        ps.seek = ps.waitT >= 0 && ps.lastT >= 0 && Math.abs(ps.waitT - ps.lastT) > 3;
    }
    function psResume(t) {
        if (!ps || !ps.waitAt) return;
        var d = Date.now() - ps.waitAt;
        if (typeof t === 'number' && t >= 0 && ps.waitT >= 0 && Math.abs(t - ps.waitT) > 3) ps.seek = true;
        if (!ps.seek && d >= 300) { ps.stalls++; ps.stallMs += d; ps.lastStall = d; ps.stallAt = Date.now(); psNote('stall', 'остановка на подгрузку ' + psSec(d)); }
        ps.waitAt = 0; ps.seek = false; ps.pct = -1;
    }
    function psTime(e) {
        if (!ps) return;
        var t = e && typeof e.current === 'number' ? e.current : psCur();
        if (!(t >= 0)) return;
        if (!ps.frame && t > 0.2) { ps.frame = Date.now(); psNote('play', 'первая картинка через ' + psSec(ps.frame - ps.start) + ' после старта плеера'); }
        // 'playing' после подгрузки приходит не всегда (см. сторож) — время пошло дальше, значит, подгрузка кончилась
        if (ps.waitAt && ps.lastT >= 0 && (t > ps.lastT + 0.2 || Math.abs(t - ps.waitT) > 3)) psResume(t);
        ps.lastT = t;
    }
    function psProgress(e) { if (ps && ps.waitAt && e && typeof e.percent === 'number' && e.percent > 0) ps.pct = e.percent; }
    function psError(e) {
        var er = e && e.error, code = er && typeof er === 'object' ? er.code : null;
        var text = er && typeof er === 'object' ? (er.message || er.code || '') : er;
        // Ядро шлёт в 'error' и НЕ фатальные ошибки hls.js («details [fragLoadError] fatal [false]»). Их уже записал перехват
        // trigger (строка «hls.js …», счётчик «повторов») — вторую запись и «ошибку плеера» не добавляем: одна ошибка — один счётчик.
        var hm = !(e && e.fatal) && typeof text === 'string' ? /^details \[([^\]]*)\] fatal \[false\]/.exec(text) : null;
        if (hm && psHlsErr && psHlsErr.details === hm[1] && Date.now() - psHlsErr.t < 3000) return;
        psNote('err', 'ошибка плеера' + (code !== null && code !== undefined ? ' [' + code + ']' : '') + ': ' + psClean(text).slice(0, 60) + (e && e.fatal ? ' (fatal)' : ''),
            typeof code === 'number' && code >= 400 ? code : null);
    }
    function psSubsEvent(e) { if (e && e.subs && typeof e.subs.length === 'number') psSubs = e.subs; }
    function psStats(st) {
        st = st || {};
        var ld = st.loading || {}, t0 = ld.start || st.trequest || 0, t1 = ld.end || st.tload || 0, tf = ld.first || st.tfirst || 0;
        return { ms: t1 > t0 && t0 ? t1 - t0 : -1, ttfb: tf > t0 && t0 ? tf - t0 : -1, bytes: st.loaded || st.total || 0 };
    }
    /* hls.js: последний скачанный кусок видео (время, первый байт, размер, сервер), плейлист, смены качества и ошибки.
     * Поля у hls.js 1.x — frag.stats.loading, у старых — stats.trequest/tfirst/tload; берём что есть. Зовётся из перехвата
     * trigger (hookHls), раз на кусок/событие. */
    function psHlsEvent(h, ev, d) {
        if (ev === 'hlsMediaAttached' || ev === 'hlsManifestLoading') psHls = h;
        if (!ps || !d) return;
        if (ev === 'hlsFragLoaded' && d.frag && (!d.frag.type || d.frag.type === 'main')) {
            psHls = h;
            ps.frag = psStats(d.frag.stats || d.stats);
            ps.fragHost = psHost(d.frag.url);
        } else if (ev === 'hlsManifestLoaded' || ev === 'hlsLevelLoaded') {
            var p = psStats(d.stats || (d.details && d.details.stats));
            if (p.ttfb >= 0) ps.plTtfb = p.ttfb;
        } else if (ev === 'hlsLevelSwitched' && typeof d.level === 'number') {
            var lv = h.levels && h.levels[d.level];
            if (lv && lv.height) psQuality(lv.height, Date.now());
        } else if (ev === 'hlsError') {
            psRunCheck();
            var code = (d.response && d.response.code) || (d.networkDetails && d.networkDetails.status) || 0;
            if (!d.fatal) psCnt.retries++;
            psHlsErr = { t: Date.now(), details: String(d.details || '') };
            psNote('hls', 'hls.js ' + (d.details || d.type || 'ошибка') + psHlsWhere(h, d) + (code ? ' HTTP ' + code : '') + (d.fatal ? ' (fatal)' : ''), code || null);
        }
    }
    /** Где ошибка hls.js: тип куска (main/audio/subtitle), уровень качества, сервер — без адреса. */
    function psHlsWhere(h, d) {
        var f = d.frag, out = [], lvl = f && typeof f.level === 'number' ? f.level : (typeof d.level === 'number' ? d.level : -1);
        if (f && f.type) out.push(String(f.type));
        else if (d.context && d.context.type) out.push(String(d.context.type));
        if (lvl >= 0) {
            var lv = null; try { lv = h && h.levels && h.levels[lvl]; } catch (e) {}
            out.push('ур. ' + lvl + (lv && lv.height ? ' ' + lv.height + 'p' : ''));
        }
        var host = psBareHost((f && f.url) || d.url || (d.context && d.context.url) || '');
        if (host) out.push(host);
        return out.length ? ' (' + out.join(', ') + ')' : '';
    }
    function psKind(v) {
        if (!v) return '';
        if (String(v.tagName || '').toUpperCase() === 'OBJECT' || /avplayer/i.test(String(v.type || ''))) return 'tizen';
        if (psHls && psHls.media && psHls.media === v) return 'hls';
        if (ps && /\.mpd(\?|#|$)/i.test(ps.url)) return 'dash';
        return 'html5';
    }
    /** Плеер ТВ: скорость канала, кадр, кодек, битрейт, язык звука. Только когда AVPlay играет или на паузе и Lampa не
     *  восстанавливает его после Smart Hub (тогда вызовы AVPlay запрещены — playerguard.js inGrace). Каждый вызов —
     *  в try: не на всех Tizen есть. */
    function psAvInfo() {
        var av = window.webapis && window.webapis.avplay, o = {};
        if (!av || Date.now() < psResumeUntil) return o;
        try { var G = window.BSGuard; if (G && G._inGrace && G._state && G._inGrace(G._state(), Date.now())) return o; } catch (e) {}
        try { var st = av.getState ? av.getState() : ''; if (st !== 'PLAYING' && st !== 'PAUSED') return o; } catch (e) { return o; }
        try { if (av.getStreamingProperty) o.bw = parseInt(av.getStreamingProperty('CURRENT_BANDWIDTH'), 10) || 0; } catch (e) {}
        try {
            var info = av.getCurrentStreamInfo ? av.getCurrentStreamInfo() : null;
            for (var i = 0; info && i < info.length; i++) {
                var x = null;
                try { x = JSON.parse(info[i].extra_info || '{}') || {}; } catch (e) { x = {}; }
                if (info[i] && info[i].type === 'VIDEO') {
                    o.w = parseInt(x.Width, 10) || 0; o.h = parseInt(x.Height, 10) || 0;
                    o.codec = String(x.fourCC || '').slice(0, 12); o.br = parseInt(x.Bit_rate, 10) || 0;
                } else if (info[i] && info[i].type === 'AUDIO') {
                    o.audio = String(x.language || x.Language || '').slice(0, 12) + (x.fourCC ? ' ' + String(x.fourCC).slice(0, 8) : '');
                }
            }
        } catch (e) {}
        return o;
    }
    function psHlsBw(h) {
        try { if (h.bandwidthEstimate > 0) return h.bandwidthEstimate; } catch (e) {}
        try { var b = h.abrController.bwEstimator.getEstimate(); if (b > 0) return b; } catch (e) {}
        return 0;
    }
    /** Сколько секунд видео уже скачано впереди. -1 — плеер не говорит (AVPlay). */
    function psAhead(v) {
        try {
            var b = v.buffered, t = v.currentTime;
            if (!b || typeof b.length !== 'number') return -1;
            for (var i = 0; i < b.length; i++) if (b.start(i) <= t + 0.3 && b.end(i) >= t) return b.end(i) - t;
            return 0;
        } catch (e) { return -1; }
    }
    function psFrames(v) {
        try {
            if (v.getVideoPlaybackQuality) { var q = v.getVideoPlaybackQuality(); return { dropped: q.droppedVideoFrames | 0, total: q.totalVideoFrames | 0 }; }
            if (typeof v.webkitDroppedFrameCount === 'number') return { dropped: v.webkitDroppedFrameCount | 0, total: (v.webkitDecodedFrameCount | 0) + (v.webkitDroppedFrameCount | 0) };
        } catch (e) {}
        return null;
    }
    /** Первый байт ответа сервера видео у встроенного плеера без hls.js: последняя запись Resource Timing с этого сервера
     *  (responseStart − requestStart). Чужой сервер без Timing-Allow-Origin даёт 0 — тогда «—». Раз в 5 с. */
    function psResTtfb(host, now) {
        if (psRes !== null && now - psResAt < PS_AV_EVERY) return psRes;
        psResAt = now; psRes = -1;
        try {
            var list = window.performance && performance.getEntriesByType ? performance.getEntriesByType('resource') : [];
            for (var i = list.length - 1, n = 0; i >= 0 && n < 60; i--, n++) {
                if (psBareHost(list[i].name) !== host) continue;
                var d = list[i].responseStart - list[i].requestStart;
                if (d > 0) { psRes = d; break; }
            }
        } catch (e) {}
        return psRes;
    }
    function psLongMax(now) {
        if (!psObs) return -1;
        var mx = 0;
        for (var i = psLong.length - 1; i >= 0 && now - psLong[i].t < 10000; i--) if (psLong[i].d > mx) mx = psLong[i].d;
        return mx;
    }
    /* ---- устройство: модель, Tizen, версии, Wi-Fi/кабель. tizen.systeminfo асинхронный — спрашиваем при показе окна и не
     * чаще раза в 30 с; ответ приходит в psDev. SSID и адреса не показываем. ---- */
    function psDevice(now) {
        if (psDev && now - psDevAt < PS_DEV_EVERY) return psDev;
        var d = psDev || {};
        psDev = d; psDevAt = now;
        var W = window.webapis, T = window.tizen, SI = T && T.systeminfo;
        try { if (W && W.productinfo) d.model = String(W.productinfo.getRealModel() || W.productinfo.getModel() || '').slice(0, 24); } catch (e) {}
        try { if (SI) d.tizen = String(SI.getCapability('http://tizen.org/feature/platform.version') || '').slice(0, 10); } catch (e) {}
        try { d.app = String(window.BS_PACKAGE_VERSION || ''); } catch (e) {}
        try { d.core = String(Lampa.Manifest.app_version || ''); } catch (e) {}
        try {
            if (SI && SI.getPropertyValue) {
                SI.getPropertyValue('NETWORK', function (n) {
                    d.link = String((n && n.networkType) || '').toUpperCase();
                    if (d.link === 'WIFI') {
                        try { SI.getPropertyValue('WIFI_NETWORK', function (w) { d.wifi = w && typeof w.signalStrength === 'number' ? Math.round(w.signalStrength * 100) : -1; }, function () {}); } catch (e) {}
                    } else d.wifi = -1;
                }, function () {});
            } else {
                var c = navigator.connection;
                if (c) d.link = c.type ? String(c.type).toUpperCase() : c.effectiveType ? 'качество связи ~' + String(c.effectiveType).toUpperCase() : '';
            }
        } catch (e) {}
        return d;
    }
    function psAudio(kind) {
        try {
            if (kind === 'tizen') return psAv && psAv.audio ? psAv.audio : '';
            if (kind === 'hls' && psHls && psHls.audioTracks && psHls.audioTracks[psHls.audioTrack]) { var a = psHls.audioTracks[psHls.audioTrack]; return String(a.name || a.lang || '').slice(0, 40); }
            var tr = s && s.tracks;
            for (var i = 0; tr && i < tr.length; i++) if (tr[i].selected === true || tr[i].enabled === true) return String(tr[i].label || tr[i].name || tr[i].language || '').slice(0, 40);
        } catch (e) {}
        return '';
    }
    function psSubsNow() {
        if (!psSubs) return '';
        for (var i = 0; i < psSubs.length; i++) { var x = psSubs[i]; if (x && (x.selected === true || x.mode === 'showing')) return String(x.label || x.language || x.name || 'вкл').slice(0, 40); }
        return psSubs.length ? 'выкл (есть ' + psSubs.length + ')' : '';
    }
    /** Все замеры сейчас. Чего плеер не говорит — -1 / пусто (в окне «—»). Ни один отказ API не роняет остальное. */
    function psCollect(now) {
        var m = { kind: '', w: 0, h: 0, codec: '', br: 0, bw: 0, buf: -1, frames: null, heap: -1, longMax: psLongMax(now),
            search: -1, link: -1, toFrame: -1, total: -1, waiting: -1, stalls: 0, stallMs: 0, lastStall: 0, recent: false, pct: -1,
            name: '', bal: '', host: '', proxy: null, fragHost: '', frag: null, ttfb: -1, plTtfb: -1, audio: '', voice: '', subs: '', cnt: null, events: [], run: 0 };
        var v = null;
        try { v = Lampa.PlayerVideo.video(); } catch (e) {}
        m.kind = psKind(v);
        if (m.kind === 'tizen') {
            if (!psAv || now - psAvAt >= PS_AV_EVERY) { psAv = psAvInfo(); psAvAt = now; if (psAv.h) psQuality(psAv.h, now); }
            m.w = psAv.w || 0; m.h = psAv.h || 0; m.codec = psAv.codec || ''; m.br = psAv.br || 0; m.bw = psAv.bw || 0;
        } else if (v) {
            try { m.w = v.videoWidth | 0; m.h = v.videoHeight | 0; } catch (e) {}
            m.buf = psAhead(v);
            m.frames = psFrames(v);
            if (m.kind === 'hls' && psHls) {
                m.bw = psHlsBw(psHls);
                try { var lv = psHls.levels && psHls.levels[psHls.currentLevel]; if (lv) { m.br = lv.bitrate || 0; m.codec = String(lv.videoCodec || '').slice(0, 12); } } catch (e) {}
            } else if (m.h) psQuality(m.h, now);
        }
        if (!m.br) try { var F = window.BSFix; if (F && F.playingBitrate) m.br = F.playingBitrate() || 0; } catch (e) {}
        try { if (window.performance && performance.memory && performance.memory.usedJSHeapSize) m.heap = performance.memory.usedJSHeapSize; } catch (e) {}
        m.audio = psClean(psAudio(m.kind)); m.subs = psClean(psSubsNow()); m.codec = psClean(m.codec);   // имена дорожек и кодека — с чужих серверов
        psRunCheck();
        m.cnt = psCnt; m.run = psCnt.run; m.events = psEvents(m.run);
        if (ps) {
            var from = ps.watch || ps.link || ps.start, got = ps.link || ps.start;
            if (ps.watch) m.search = got - ps.watch;
            if (ps.link) m.link = ps.start - ps.link;
            if (ps.frame) { m.toFrame = ps.frame - ps.start; m.total = ps.frame - from; } else m.waiting = now - ps.start;
            m.stalls = ps.stalls; m.stallMs = ps.stallMs; m.lastStall = ps.lastStall; m.pct = ps.pct;
            m.recent = !!((ps.stallAt && now - ps.stallAt < 60000) || (ps.waitAt && now - ps.waitAt > 1000));
            if (ps.waitAt && !ps.seek) m.stallNow = now - ps.waitAt;
            m.name = psClean(ps.name).slice(0, 40); m.bal = psClean(ps.bal).slice(0, 40); m.voice = psClean(ps.voice).slice(0, 40); m.frag = ps.frag; m.fragHost = ps.fragHost; m.plTtfb = ps.plTtfb;
            var u = ps.url;
            try { var pd = Lampa.Player.playdata(); if (pd && typeof pd.url === 'string') u = pd.url; } catch (e) {}
            m.host = psHost(u); m.proxy = psProxy(u);
            if (m.frag && m.frag.ttfb >= 0) m.ttfb = m.frag.ttfb;
            else if (m.kind === 'html5' || m.kind === 'dash') m.ttfb = psResTtfb(psBareHost(u), now);
        }
        return m;
    }
    /* Где задержка — простые правила по порядку, в строке не больше двух причин:
     *  1. пропущено больше 5% кадров (из 300 и больше) — декодирование: ТВ не успевает;
     *  2. видео вставало на подгрузку последнюю минуту (или стоит сейчас дольше 1 с) и впереди меньше 5 с (или не знаем):
     *     скорость известна и меньше битрейта × 1,2 — сеть; иначе — сервер видео (CDN);
     *  3. долгая задача JS больше 200 мс за последние 10 с — приложение;
     *  4. запуск: картинки ещё нет дольше 8 с — сервер видео не отдаёт первый кусок; поиск источника дольше 5 с; от старта
     *     плеера до картинки дольше 5 с — сервер видео (первый кусок); от ссылки до старта плеера дольше 3 с — приложение.
     *  Ничего — «задержек не видно». */
    function psVerdict(m) {
        var r = [];
        if (m.frames && m.frames.total >= 300 && m.frames.dropped / m.frames.total > 0.05) r.push('декодирование — ТВ не успевает (качество ниже или плеер Tizen)');
        if (m.recent && (m.buf < 0 || m.buf < 5)) r.push(m.bw > 0 && m.br > 0 && m.bw < m.br * 1.2 ? 'сеть — скорость ниже битрейта видео' : 'сервер видео (CDN) отдаёт медленно');
        if (m.longMax > 200) r.push('приложение — долгая задача JS ' + Math.round(m.longMax) + ' мс');
        if (m.toFrame < 0 && m.waiting > 8000) r.push('сервер видео не отдаёт первый кусок');
        if (m.search > 5000) r.push('поиск источника (' + psSec(m.search) + ')');
        if (m.toFrame > 5000) r.push('сервер видео — долгий первый кусок (' + psSec(m.toFrame) + ')');
        if (m.link > 3000) r.push('приложение — долгий запуск плеера (' + psSec(m.link) + ')');
        return r.length ? r.slice(0, 2).join('; ') : 'задержек не видно';
    }
    /** Запас канала: скорость / битрейт видео. Меньше 1,2× — мало (видео будет вставать). */
    function psHeadroom(m) { return m.bw > 0 && m.br > 0 ? m.bw / m.br : -1; }
    function psHttpText(c) {
        var k, l = [];
        for (k in c.http) if (c.http.hasOwnProperty(k)) l.push(k + '×' + c.http[k]);
        return l.length ? l.join(', ') : 'нет';
    }
    function psSourceText(m) {
        var part = [m.name || '—'];
        if (m.bal && m.bal !== m.name) part.push('балансер ' + m.bal);
        part.push(m.host || '—');
        part.push(m.proxy ? 'через прокси ' + m.proxy.via + (m.proxy.to ? ' → ' + m.proxy.to : '') : m.host ? 'напрямую' : '—');
        if (m.fragHost && m.fragHost !== m.host) part.push('куски: ' + m.fragHost);
        return part.join(' · ');
    }
    /** Текст строк окна по замерам (все страницы сразу — дёшево, строки короткие). warn — строки, которые выделить цветом. */
    function psText(m) {
        var o = { warn: {} }, part, hr = psHeadroom(m), c = m.cnt || psCntFresh(0), d = psDev || {};
        part = [PS_KIND[m.kind] || '—'];
        if (m.w && m.h) part.push(m.w + '×' + m.h + (m.codec ? ' ' + m.codec : ''));
        if (m.br) part.push('битрейт ' + psMbit(m.br));
        try { part.push('экран ' + Math.round(window.innerWidth * (window.devicePixelRatio || 1)) + '×' + Math.round(window.innerHeight * (window.devicePixelRatio || 1))); } catch (e) {}
        o.player = part.join(' · ');
        o.source = psSourceText(m);
        o.start = 'поиск ' + psSec(m.search) + ' · ссылка→плеер ' + psSec(m.link) + ' · до кадра ' +
            (m.toFrame >= 0 ? psSec(m.toFrame) : m.waiting >= 0 ? 'ждём ' + psSec(m.waiting) : '—') + ' · всего ' + psSec(m.total);
        part = ['впереди ' + (m.buf >= 0 ? psSec(m.buf * 1000) : '—')];
        if (m.stallNow >= 0) part.push('подгрузка ' + psSec(m.stallNow) + (m.pct > 0 ? ' (' + Math.round(m.pct) + '%)' : ''));
        part.push('остановок ' + m.stalls + (m.stalls ? ' (' + psSec(m.stallMs) + '), последняя ' + psSec(m.lastStall) : ''));
        o.buffer = part.join(' · ');
        part = ['сеть ' + psMbit(m.bw), 'фильм ' + psMbit(m.br), 'запас ' + (hr > 0 ? psNum(hr, 1) + '×' + (hr < 1.2 ? ' — мало' : '') : '—')];
        if (m.frag) part.push('кусок ' + (m.frag.bytes ? psNum(m.frag.bytes / 1048576, 1) + ' МБ' : '—') + ' за ' + psSec(m.frag.ms));
        part.push('ответ сервера ' + (m.ttfb >= 0 ? Math.round(m.ttfb) + ' мс' : '—') + (m.plTtfb >= 0 ? ', плейлист ' + Math.round(m.plTtfb) + ' мс' : ''));
        o.net = part.join(' · ');
        if (hr > 0 && hr < 1.2) o.warn.net = true;
        o.frames = m.frames && m.frames.total > 0 ? 'пропущено ' + m.frames.dropped + ' из ' + m.frames.total + ' (' + psNum(m.frames.dropped * 100 / m.frames.total, 1) + '%)' : '—';
        o.app = 'память JS ' + (m.heap > 0 ? Math.round(m.heap / 1048576) + ' МБ' : '—') + ' · долгая задача ' + (m.longMax >= 0 ? Math.round(m.longMax) + ' мс за 10 с' : '—');
        o.verdict = psVerdict(m);
        o.errors = 'HTTP ' + psHttpText(c) + ' · повторов ' + c.retries + ' · смен источника/варианта ' + c.switches + ' · сторож ' + c.guard + ' · ошибок плеера ' + c.errors;
        o.quality = 'смен ' + c.qsw + (c.qlast ? ' · последняя ' + c.qlast.from + '→' + c.qlast.to + ' в ' + psClock(c.qlast.t) + ' (' + c.qlast.why + ')' : '') +
            (c.up ? ' · шагов вверх ' + c.up : '');
        o.log = [];
        var ev = m.events || [], from = Math.max(0, ev.length - PS_LOG_SHOW);
        for (var i = from; i < ev.length; i++) o.log.push(psEventText(ev[i], m.run));
        o.device = (d.model || '—') + ' · Tizen ' + (d.tizen || '—');
        o.versions = 'Sunic Apps ' + (d.app || '—') + ' · ядро Lampa ' + (d.core || '—');
        o.link = !d.link ? '—' : d.link === 'WIFI' ? 'Wi-Fi' + (d.wifi >= 0 ? ', сигнал ' + d.wifi + '%' : '') : d.link === 'ETHERNET' ? 'кабель (Ethernet)' : d.link;
        if (d.link === 'WIFI' && d.wifi >= 0 && d.wifi < 40) o.warn.link = true;
        o.audio = m.audio || '—';
        o.voice = m.voice || '—';
        o.subs = m.subs || '—';
        return o;
    }
    /** Сводка для сисадмина (QR-код): простой текст, без адресов, почты и ключей, не длиннее PS_QR_BYTES байт UTF-8 —
     *  чтобы QR читался телефоном с экрана. Не влезло — сначала убираем старые события, потом обрезаем. */
    function psBytes(t) { try { return unescape(encodeURIComponent(t)).length; } catch (e) { return t.length * 2; } }
    function psReport(m) {
        var o = psText(m), d = psDev || {}, c = m.cnt || psCntFresh(0), hr = psHeadroom(m), x = [];
        var http = psHttpText(c);
        var head = [
            'Sunic Apps ' + (d.app || '—') + ', Lampa ' + (d.core || '—') + ', ' + (d.model || '—') + ', Tizen ' + (d.tizen || '—') + ', ' + o.link,
            'Задержка: ' + o.verdict,
            'Плеер: ' + (PS_KIND[m.kind] || '—') + (m.w && m.h ? ' ' + m.w + 'x' + m.h : '') + (m.codec ? ' ' + m.codec : ''),
            'Источник: ' + (m.name || '—') + (m.bal && m.bal !== m.name ? '/' + m.bal : '') + ', ' + (psBareHost('x://' + String(m.host).split(' ')[0]) || '—') +
                (m.proxy ? ', прокси ' + m.proxy.via : ', напрямую'),
            'Старт: поиск ' + psSec(m.search) + ', до кадра ' + psSec(m.toFrame) + ', всего ' + psSec(m.total),
            'Буфер ' + (m.buf >= 0 ? psSec(m.buf * 1000) : '—') + ', остановок ' + m.stalls + (m.stalls ? ' (' + psSec(m.stallMs) + ')' : ''),
            'Сеть ' + psMbit(m.bw) + ', фильм ' + psMbit(m.br) + ', запас ' + (hr > 0 ? psNum(hr, 1) + 'x' : '—') + ', ответ ' + (m.ttfb >= 0 ? Math.round(m.ttfb) + ' мс' : '—'),
            'Ошибки: HTTP ' + http + ', повторов ' + c.retries + ', смен ист. ' + c.switches + ', сторож ' + c.guard + ', плеер ' + c.errors +
                (c.qsw ? ', качество ' + c.qsw + 'x' + (c.qlast ? ' ' + c.qlast.from + '>' + c.qlast.to : '') : '') + (c.up ? ', вверх ' + c.up : '')
        ];
        for (var i = 0; i < head.length; i++) x.push(psClean(head[i]).slice(0, 110));
        var ev = o.log.slice(), text;
        for (var j = 0; j < ev.length; j++) ev[j] = psClean(ev[j]).slice(0, 60);
        for (;;) {
            text = x.join('\n') + (ev.length ? '\nСобытия:\n' + ev.join('\n') : '');
            if (psBytes(text) <= PS_QR_BYTES || !ev.length) break;
            ev.shift();                                          // сначала уходят старые события
        }
        while (psBytes(text) > PS_QR_BYTES) text = text.slice(0, text.length - 10);
        return text;
    }
    /** QR-код с уровнем коррекции L (влезает больше текста, чем у Lampa.Utils.qrcode с H); нет библиотеки — как у Lampa. */
    function psQrDraw(text, el, fail) {
        try {
            if (typeof window.qrcode === 'function') {
                var qr = window.qrcode(0, 'L');
                qr.addData(unescape(encodeURIComponent(text)), 'Byte');
                qr.make();
                el.innerHTML = qr.createSvgTag({ cellSize: 6, margin: 4 });
                return;
            }
        } catch (e) {}
        try { Lampa.Utils.qrcode(text, el, fail); } catch (e) { fail(); }
    }
    function psLongStart() {
        // eslint-disable-next-line compat/compat -- проверено typeof ниже, на старых ТВ просто нет
        var PO = window.PerformanceObserver;
        if (psObs || typeof PO !== 'function') return;
        try {
            if (PO.supportedEntryTypes && PO.supportedEntryTypes.indexOf('longtask') < 0) return;
            psObs = new PO(function (list) {
                var e = list.getEntries(), now = Date.now();
                for (var i = 0; i < e.length; i++) psLong.push({ t: now, d: e[i].duration });
                if (psLong.length > 40) psLong.splice(0, psLong.length - 40);
            });
            psObs.observe({ entryTypes: ['longtask'] });
        } catch (e) { psObs = null; }
    }
    function psSet(el, tx) { if (el && el.__t !== tx) { el.__t = tx; el.textContent = tx; } }
    function psWarn(row, on) {
        if (!row || row.__w === !!on) return;
        row.__w = !!on;
        row.className = row.className.replace(/ bs-pstats__row--warn/g, '') + (on ? ' bs-pstats__row--warn' : '');
    }
    function psTick() {
        if (!playerOpen()) return psHide();
        if (!psVals || document.hidden || (psBox && psBox.__qr)) return;
        var now = Date.now();
        if (psPage === 2) psDevice(now);
        var o = psText(psCollect(now)), rows = PS_PAGES[psPage].rows;
        for (var i = 0; i < rows.length; i++) {
            var k = rows[i][0];
            if (k === 'log') {
                for (var j = 0; j < PS_LOG_SHOW; j++) {
                    var lt = o.log[j] || (j || o.log.length ? '' : '—'), lr = psRowsEl['log' + j];
                    psSet(psVals['log' + j], lt);
                    if (lr && lr.__e !== !lt) { lr.__e = !lt; lr.style.display = lt ? '' : 'none'; }   // пустые строки места не занимают
                }
                continue;
            }
            psSet(psVals[k], o[k] || '—');                       // только изменившиеся строки, без перестройки окна
            psWarn(psRowsEl[k], o.warn[k]);
        }
    }
    function psRow(box, key, label) {
        var row = document.createElement('div'), k = document.createElement('span'), v = document.createElement('span');
        row.className = 'bs-pstats__row bs-pstats__row--' + key;
        k.className = 'bs-pstats__k'; k.textContent = label ? label + ':' : '';
        v.className = 'bs-pstats__v'; v.textContent = '—';
        row.appendChild(k); row.appendChild(v); box.appendChild(row);
        psVals[key] = v; psRowsEl[key] = row;
    }
    /** Строки окна для страницы psPage (окно создаётся заново при смене страницы — это редкое действие из шестерёнки). */
    function psBuild() {
        var box = document.createElement('div'), head = document.createElement('div'), pg = PS_PAGES[psPage];
        box.className = 'bs-pstats bs-pstats--p' + (psPage + 1); box.id = 'bs-pstats';
        head.className = 'bs-pstats__head'; head.textContent = 'Статистика для сисадмина · ' + (psPage + 1) + '/' + PS_PAGES.length + ' ' + pg.name;
        box.appendChild(head);
        psVals = {}; psRowsEl = {}; psHeadEl = head;
        for (var i = 0; i < pg.rows.length; i++) {
            if (pg.rows[i][0] === 'log') {
                var lh = document.createElement('div');
                lh.className = 'bs-pstats__row bs-pstats__k'; lh.textContent = 'События (время от «Смотреть»):';
                box.appendChild(lh);
                for (var j = 0; j < PS_LOG_SHOW; j++) psRow(box, 'log' + j, '');
                continue;
            }
            psRow(box, pg.rows[i][0], pg.rows[i][1]);
        }
        return box;
    }
    /** Показать окно (плеер открыт и статистика включена). Второй раз не создаёт ни окна, ни таймера. */
    function psShow() {
        if (!playerOpen() || !document.body) return;
        var p = psPageNow();
        if (psBox && psPage !== p) { if (psBox.parentNode) psBox.parentNode.removeChild(psBox); psBox = null; }
        psPage = p;
        if (!psBox) { psBox = psBuild(); document.body.appendChild(psBox); }
        if (psPage === 2) psDevice(Date.now());
        psLongStart();
        if (!psTimer) psTimer = setInterval(psTick, 1000);
        psTick();
    }
    function psHide() {
        if (psTimer) clearInterval(psTimer);
        psTimer = 0;
        if (psObs) { try { psObs.disconnect(); } catch (e) {} }
        psObs = null; psLong = [];
        if (psBox && psBox.parentNode) psBox.parentNode.removeChild(psBox);
        psBox = null; psVals = null; psRowsEl = null; psHeadEl = null;
    }
    function psToggle(v) {
        lsSet('bs_pstats', String(!!v));
        if (v) psShow(); else psHide();
    }
    function psNextPage() {
        lsSet('bs_pstats_page', String((psPageNow() + 1) % PS_PAGES.length));
        if (psOn()) psShow();
    }
    /** «Отчёт QR-кодом»: сводка и последние события — QR (телефоном с экрана) и тот же текст рядом. Ничего не отправляет.
     *  Окно статистики на это время прячем (оно над всеми слоями плеера). Назад — закрыть, пульт снова у плеера. */
    function psQr() {
        var ctrl = 'player';
        try { ctrl = Lampa.Controller.enabled().name || 'player'; } catch (e) {}
        if (ctrl === 'select') ctrl = 'player';               // пункт выбран в шестерёнке — назад в плеер, а не в закрытое меню
        var now = Date.now();
        psDevice(now);
        var text = psReport(psCollect(now));
        var body = $('<div class="bs-pstats-qr"><div class="bs-pstats-qr__code"></div><div class="bs-pstats-qr__text"></div></div>');
        body.find('.bs-pstats-qr__text').text(text);
        psQrDraw(text, body.find('.bs-pstats-qr__code')[0], function () { body.find('.bs-pstats-qr__code').text('QR не построился — сфотографируйте текст'); });
        if (psBox) { psBox.__qr = true; psBox.style.display = 'none'; }
        var close = function () {
            try { Lampa.Modal.close(); } catch (e) {}
            if (psBox) { psBox.__qr = false; psBox.style.display = ''; }
            try { Lampa.Controller.toggle(ctrl); } catch (e) {}
        };
        try { Lampa.Modal.open({ title: 'Отчёт для сисадмина — наведите камеру телефона', html: body, size: 'large', onBack: close }); }
        catch (e) { close(); noty(text.slice(0, 200), 9000); }
    }
    function psEnd() { psHide(); ps = null; psHls = null; psHlsErr = null; psAv = null; psSubs = null; }

    function addSettings() {
        var C = 'bs_update', api = Lampa.SettingsApi;
        api.addParam({
            component: C, param: { name: 'bs_segments', type: 'trigger', 'default': true },
            field: { name: 'Пропуск заставки и титров', description: 'Где у источника есть метки' },
            onChange: function (v) { lsSet('bs_segments', String(v === true || v === 'true')); }
        });
        if (dev('tvPlayer')) api.addParam({
            component: C, param: { name: 'bs_buffer', type: 'select', values: { balanced: 'Сбалансировано — 4 с / 8 с', fast: 'Быстрый старт — 2 с / 6 с', reliable: 'Надёжно — 8 с / 15 с', auto: 'Как у Samsung — 10 с' }, 'default': lsGet('bs_buffer') || 'balanced' },
            field: { name: 'Буфер плеера ТВ', description: 'При плохом интернете — «Надёжно»' },
            onChange: function (v) { lsSet('bs_buffer', v); noty('Буфер применится к следующему видео', 2500); }
        });
        api.addParam({
            component: C, param: { name: 'bs_src_badge', type: 'trigger', 'default': false },
            field: { name: 'Название источника в плеере', description: 'Кнопка рядом с «Ночь»: из какого источника идёт видео, нажатие — выбрать другой. Источник подбирается сам, другой вручную — красная кнопка пульта.' },
            onChange: function (v) { lsSet('bs_src_badge', String(v === true || v === 'true')); }
        });
        api.addParam({
            component: C, param: { name: 'bs_track_memory', type: 'trigger', 'default': true },
            field: { name: 'Помнить дорожку сериала', description: 'Та же озвучка в следующих сериях' },
            onChange: function (v) { lsSet('bs_track_memory', String(v === true || v === 'true')); }
        });
        api.addParam({
            component: C, param: { name: 'bs_voice_btn', type: 'trigger', 'default': true },
            field: { name: 'Озвучка в плеере', description: 'Кнопка «Аудиодорожки» в плеере и жёлтая кнопка пульта: другая студия перевода, не выходя из плеера. Работает с источниками Skaz, Z01 и Lampac' },
            onChange: function (v) { lsSet('bs_voice_btn', String(v === true || v === 'true')); }
        });
        api.addParam({
            component: C, param: { name: 'bs_pstats', type: 'trigger', 'default': false },
            field: { name: 'Статистика для сисадмина', description: 'Поверх видео, как у YouTube: плеер, источник, время запуска, буфер, сеть, кадры и где задержка. Включается и в шестерёнке плеера' },
            onChange: function (v) { psToggle(v === true || v === 'true'); }
        });
    }

    /* Звуковая дорожка, которую встроенный плеер (hls.js) не может разобрать. Бывает AC3/E-AC3, записанная в плейлисте
     * источника как AAC (mp4a.40.2): hls.js на каждый кусок пишет «Found no media», через полминуты сдаётся (fatal) —
     * картинка ломается, звук идёт. Две такие ошибки подряд на новой дорожке — возвращаем прежнюю, которая играла,
     * и говорим, в чём дело. Hls — глобальный класс hls.js, грузится вместе с Lampa; ловим через trigger, без своих
     * обработчиков в чужом объекте. */
    var HLS_BAD_AUDIO = 2;
    function audioGuard(h, ev, d) {
        var g = h.__bsAudio || (h.__bsAudio = { good: -1, bad: 0, cur: -1, back: false });
        if (ev === 'hlsAudioTrackSwitching' && d && typeof d.id === 'number') {
            if (d.id !== g.cur) { g.cur = d.id; g.bad = 0; }
        } else if (ev === 'hlsFragBuffered' && d && d.frag && d.frag.type === 'audio') {
            // дорожка самого куска: кусок прежней дорожки, докачанный после переключения, не делает новую «хорошей»
            var lv = typeof d.frag.level === 'number' ? d.frag.level : h.audioTrack;
            if (lv === h.audioTrack) { g.good = g.cur = lv; g.bad = 0; }
        } else if (ev === 'hlsError' && d && d.details === 'fragParsingError' && d.frag && d.frag.type === 'audio') {
            if (++g.bad < HLS_BAD_AUDIO || g.back || g.good < 0 || g.good === h.audioTrack) return;
            var name = '', tr = h.audioTracks && h.audioTracks[h.audioTrack];
            if (tr) name = tr.name || tr.lang || '';
            g.back = true;
            log('дорожка не разбирается — возвращаю прежнюю', name);
            try { h.audioTrack = g.good; } catch (e) { return; }
            noty('Дорожка ' + (name ? '«' + name + '» ' : '') + 'не воспроизводится встроенным плеером — вернул прежнюю. ' +
                'Нужна именно она — выберите в настройках плеер Tizen', 9000);
            setTimeout(function () { g.back = false; }, 15000);
        }
    }
    /* Тайм-аут xhr ядра — только плейлистам (владелец 2026-12-27: HDVB во внутреннем плеере — раз в ~10 с ошибка hls.js,
     * куски перекачиваются, качество скачет, остановки при сети в 5 раз быстрее фильма). Ядро (app.js createProgram)
     * даёт hls.js xhrSetup с xhr.timeout = hls_manifest_timeout || 10000 на КАЖДЫЙ запрос: кусок 4 МБ обязан скачаться
     * целиком за 10 с, иначе обрыв (у самого hls.js на кусок 120 с, на первый байт 10 с). Ядро не правим — его меняют
     * обновления: перед loadSource оборачиваем config.xhrSetup экземпляра, и после ядра снимаем тайм-аут со всего, что
     * не плейлист (куски, ключи, субтитры — у них свои правила hls.js). Плейлист, который не отвечает, рвётся через 10 с,
     * как раньше. Выключатель: localStorage bs_hls_seg_timeout = 'false' — как в ядре. Проверка: tests/hls-timeout.mjs. */
    function hlsUrlIn(url, list) {
        if (!list || typeof list.length !== 'number') return false;
        for (var i = 0; i < list.length; i++) {
            var it = list[i]; if (!it) continue;
            var u = it.url, j;
            if (u && typeof u === 'object' && typeof u.length === 'number') { for (j = 0; j < u.length; j++) if (u[j] === url) return true; }
            else if (u === url) return true;
            if (it.uri === url) return true;
        }
        return false;
    }
    function hlsIsPlaylist(h, url) {
        url = String(url || '');
        if (!url) return true;                                  // не знаем, что это, — как в ядре
        if (/\.m3u8?$/i.test(url.split(/[?#]/)[0])) return true;
        if (!h) return false;
        if (h.url === url) return true;                         // главный плейлист (адрес без .m3u8, через прокси)
        try { return hlsUrlIn(url, h.levels) || hlsUrlIn(url, h.audioTracks) || hlsUrlIn(url, h.subtitleTracks); } catch (e) { return false; }
    }
    function hlsNoCap(xhr) {
        try { xhr.timeout = 0; } catch (e) {}
        try { xhr.ontimeout = null; } catch (e) {}
    }
    function hlsSegCfg(h) {
        var c = h && h.config, x = c && c.xhrSetup;
        if (typeof x !== 'function') return false;
        // выключает только строка 'false'; любое другое значение (и отсутствие) — правка работает
        if (lsGet('bs_hls_seg_timeout') === 'false') { if (x.__bsSeg) c.xhrSetup = x.__bsSeg; return false; }
        if (x.__bsSeg) return true;
        // только xhrSetup ядра (он ставит xhr.timeout = …); чужие xhrSetup (плагины со своими заголовками и т. п.) не трогаем
        var src = ''; try { src = Function.prototype.toString.call(x); } catch (e) {}
        if (!/\.timeout\s*=/.test(src)) return false;
        var f = function (xhr, url) {
            var r = x.apply(this, arguments);
            if (!xhr || hlsIsPlaylist(h, url)) return r;
            if (r && typeof r.then === 'function') return r.then(function (v) { hlsNoCap(xhr); return v; });
            hlsNoCap(xhr);
            return r;
        };
        f.__bsSeg = x;
        c.xhrSetup = f;
        return true;
    }
    function hlsSegTimeout(H) {
        var P = H && H.prototype, orig = P && P.loadSource;
        if (typeof orig !== 'function') return false;
        if (orig.__bsSeg) return true;
        var w = function () {
            try { hlsSegCfg(this); } catch (e) {}
            return orig.apply(this, arguments);
        };
        w.__bsSeg = true;
        P.loadSource = w;
        return true;
    }
    /* Шаг качества вверх по буферу (владелец 2026-12-28, «Ёлки 1914» через VeoVeo: 402p до конца, хотя сервер отдавал
     * ~1,9 Мбит/с, верхнее качество ~1,7 Мбит/с, буфер 37 с, остановок нет). hls.js идёт вверх, только если битрейт
     * ≤ abrBandWidthUpFactor (0,7) × оценка сети; CDN, который отдаёт поток почти со скоростью фильма, такой оценки не
     * даёт никогда. dash.js в этом случае решает по буферу (BOLA) — делаем так же: буфер впереди ≥ 25 с, 2 мин без
     * остановок, уровень ниже верхнего разрешённого (hls.maxAutoLevel — учитывает autoLevelCapping/capLevelToPlayerSize/
     * HDCP; уровень с другим CODECS или с ошибками загрузки пропускаем) — на один уровень вверх, не чаще раза в 30 с.
     * Ставим hls.loadLevel (следующий скачиваемый кусок), а не nextLevel/currentLevel: те сбрасывают уже скачанный буфер
     * (nextLevelSwitch → flushMainBuffer). Держим уровень вручную только до первого скачанного куска этого уровня, потом
     * loadLevel = -1: в авто hls.js для уже скачанного уровня берёт множитель 0,95, а не 0,7 (findBestLevel: уровень
     * ≤ lastLoadedFragLevel), то есть остаётся на нём, если сеть тянет, — и снова работают его аварийный шаг вниз
     * (_abandonRulesCheck) и поиск другого уровня при ошибках загрузки (в ручном режиме их нет). Штраф — 10 мин без
     * шагов (вторая неудача в просмотре — 20, дальше 40): остановка, буфер < 10 с (пока ждём первый кусок — запас на 2
     * куска, abrHoldDown) или hls.js опустил ниже нашего шага в течение минуты после шага; ошибка загрузки, пока держим
     * уровень. Выбор качества в меню ядра (hls.currentLevel = i, виден по сбросу всего буфера видео) — шаги выключены. Перемотка — назад в авто без штрафа (сдвиг < 2 с — это hls.js перепрыгнул дырку, не перемотка).
     * Качество, выбранное человеком, не трогаем. Прямой эфир — без шагов. Только hls.js (внутренний плеер); AVPlay не
     * трогаем. Выключатель: localStorage bs_hls_abr_up = 'false'. Проверка: tests/hls-abr-up.mjs. */
    var ABR_UP = { up: 25, down: 10, quiet: 120000, every: 30000, hold: 60000, penalty: 600000, tick: 1000 };
    var abrUserAt = 0;
    var ABR_LOAD_ERR = /^(frag|level|key)Load(Error|TimeOut)$/;
    /** Решение (чистая функция). st: { buf, playing, seeking, cur, max, manual, ours, recent, atEnd, live, startAt, lastStall,
     *  lastStep, offUntil }; max — уровень, на который можно шагнуть (-1 — некуда), ours — уровень, который держим сейчас
     *  вручную, recent — наш шаг был меньше минуты назад. Ответ: 'up' — на уровень вверх, 'auto' — назад в авто со штрафом,
     *  'user' — человек выбрал качество сам, '' — ничего. */
    function abrUpDecide(st, now, cfg) {
        cfg = cfg || ABR_UP;
        if (!st) return '';
        if (st.manual !== -1 && st.manual !== st.ours) return 'user';
        var down = st.ours >= 0 && st.down > cfg.down ? st.down : cfg.down;
        if ((st.ours >= 0 || st.recent) && !st.seeking && !st.atEnd && st.buf < down) return 'auto';
        if (now < st.offUntil || !st.playing || st.seeking || st.live) return '';
        if (st.buf < cfg.up || now - Math.max(st.startAt, st.lastStall) < cfg.quiet || now - st.lastStep < cfg.every) return '';
        if (!(st.cur >= 0) || !(st.max > st.cur)) return '';
        return 'up';
    }
    /** Порог буфера, пока ждём первый кусок нашего уровня: кусок ещё качается, в ручном режиме hls.js его не бросит —
     *  нужен запас на 2 куска, но не меньше 10 с и не выше половины «буфера для шага»: пока кусок качается, буфер и так
     *  тает почти на длину куска, и при длинных кусках (16 с) шаг иначе сразу откатывался бы. */
    function abrHoldDown(td) {
        var x = Math.min((td > 0 ? td : 0) * 2, ABR_UP.up / 2);
        return x > ABR_UP.down ? x : ABR_UP.down;
    }
    /** Следующий уровень выше cur (не выше max): тот же CODECS, без ошибок загрузки; -1 — некуда. */
    function abrNext(lv, cur, max) {
        var base = lv && lv[cur] && lv[cur].codecSet;
        for (var j = cur + 1; lv && j <= max && j < lv.length; j++) {
            var l = lv[j];
            if (l && (!base || !l.codecSet || l.codecSet === base) && !(l.loadError > 0)) return j;
        }
        return -1;
    }
    function abrFwd(v) {
        try {
            var bf = v.buffered, t = v.currentTime;
            for (var i = 0; i < bf.length; i++) if (bf.start(i) <= t + 0.3 && bf.end(i) >= t) return bf.end(i) - t;
        } catch (e) {}
        return 0;
    }
    function abrRelease(h) { try { if (!h.autoLevelEnabled) h.loadLevel = -1; } catch (e) {} }
    /** Штраф: 10 мин, со второй неудачи в том же просмотре — 20, потом 40 (шаг → откат раз в 10 мин без конца не нужен). */
    function abrPenalty(g, now) {
        g.fails = (g.fails || 0) + 1;
        g.offUntil = now + ABR_UP.penalty * Math.pow(2, Math.min(g.fails - 1, 2));
        g.stepTo = -1;
    }
    function abrAuto(h, g, now, why, penalty) {
        g.ours = -1;
        if (penalty) abrPenalty(g, now);
        abrRelease(h);
        log('качество: назад в авто —', why);
    }
    function abrRecent(g, now) { return g.stepTo >= 0 && now - g.lastStep < ABR_UP.hold; }
    function abrStall(h, g) {
        var now = Date.now();
        g.lastStall = now;
        if (g.ours >= 0 || abrRecent(g, now)) abrAuto(h, g, now, 'остановка после шага вверх, шаги на паузе', true);
    }
    function abrTick(h) {
        var g = h.__bsAbr, v = g && g.media;
        if (!g || !v || h.media !== v) { abrStop(h); return; }
        if (lsGet('bs_hls_abr_up') === 'false') { if (g.ours >= 0) abrAuto(h, g, Date.now(), 'выключено', false); return; }
        if (g.offUntil === Infinity) return;
        var lv = h.levels, now = Date.now(), cur = -1, max = -1, manual = -1, auto = true;
        if (!lv || lv.length < 2) return;
        try { cur = h.loadLevel; max = h.maxAutoLevel; auto = h.autoLevelEnabled; manual = auto ? -1 : h.manualLevel; } catch (e) { return; }
        if (typeof manual !== 'number') manual = -1;
        var buf = abrFwd(v), playing = !v.paused && !v.ended && v.readyState >= 3, dur = v.duration, d = lv[cur] && lv[cur].details;
        g.lastT = v.currentTime;
        // остановка без события waiting (старые движки): играем, а буфера нет
        if (g.started && !v.paused && !v.ended && !v.seeking && buf < 0.5 && v.readyState < 3) abrStall(h, g);
        if (playing) g.started = true;
        // человек выбрал качество в меню плеера после начала просмотра (в том числе тот же уровень, что держим мы)
        if (abrUserAt > g.startAt && manual !== -1) { g.ours = -1; g.offUntil = Infinity; log('качество выбрано вручную — шаги вверх выключены'); return; }
        // hls.js в авто опустил ниже нашего шага вскоре после него — сеть не тянет: штраф (уровень выбирает hls.js)
        if (auto && g.ours < 0 && abrRecent(g, now) && cur >= 0 && cur < g.stepTo) {
            abrPenalty(g, now);
            log('качество: hls.js опустил после шага вверх — шаги на паузе');
            return;
        }
        var to = cur >= 0 ? abrNext(lv, cur, max) : -1;
        var hd = g.ours >= 0 && lv[g.ours] && lv[g.ours].details, held = abrHoldDown(hd ? hd.averagetargetduration || hd.targetduration : 0);
        var act = abrUpDecide({ buf: buf, playing: playing, seeking: v.seeking, cur: cur, max: to, manual: manual, ours: g.ours, down: held,
            recent: abrRecent(g, now), atEnd: isFinite(dur) && dur > 0 && dur - v.currentTime - buf < 1, live: !isFinite(dur) || !!(d && d.live),
            startAt: g.startAt, lastStall: g.lastStall, lastStep: g.lastStep, offUntil: g.offUntil }, now, ABR_UP);
        if (act === 'user') { g.ours = -1; g.offUntil = Infinity; log('качество выбрано вручную — шаги вверх выключены'); }
        else if (act === 'auto') abrAuto(h, g, now, 'буфер ' + buf.toFixed(1) + ' с после шага вверх, шаги на паузе', true);
        else if (act === 'up') {
            var a = lv[cur] || {}, b = lv[to] || {}, from = a.height ? a.height + 'p' : 'ур. ' + cur, dest = b.height ? b.height + 'p' : 'ур. ' + to;
            try { h.loadLevel = to; } catch (e) { return; }
            g.ours = g.stepTo = to; g.lastStep = now; g.steps++;
            psAbrAt = now;
            log('качество: шаг вверх по буферу', from + '→' + dest, 'буфер ' + Math.round(buf) + ' с');
            if (ps) { psRunCheck(); psCnt.up++; psNote('q', 'шаг вверх по буферу ' + from + '→' + dest + ' (буфер ' + Math.round(buf) + ' с)'); }
        }
    }
    /** Снять таймер и слушатели. Уровень, который держим вручную, отпускаем в авто (кроме hls.destroy): ядро отключает и
     *  снова подключает видео (заставка на паузе), и без этого hls.js остался бы на нём до конца фильма. */
    function abrStop(h, destroying) {
        var g = h && h.__bsAbr;
        if (!g) return;
        clearInterval(g.timer); g.timer = 0;
        if (g.ours >= 0 && !destroying) abrRelease(h);
        g.ours = -1;
        if (g.media) { try { g.media.removeEventListener('waiting', g.onWait); g.media.removeEventListener('seeking', g.onSeek); } catch (e) {} }
        g.media = null; g.onWait = g.onSeek = null;
        h.__bsAbr = null;
    }
    function abrStart(h, v) {
        abrStop(h);
        if (!v || typeof v.addEventListener !== 'function' || lsGet('bs_hls_abr_up') === 'false') return;
        var g = h.__bsAbr = { media: v, ours: -1, stepTo: -1, fails: 0, fullAt: 0, startAt: Date.now(), lastStall: 0, lastStep: 0, offUntil: 0, steps: 0, started: false, lastT: -1, timer: 0 };
        g.onWait = function () { if (!v.seeking && g.started && abrFwd(v) < 0.5) abrStall(h, g); };
        // перемотка: буфер с нуля — не остановка сети; наш уровень отпускаем без штрафа, тишину считаем заново.
        // Сдвиг меньше 2 с — это hls.js перепрыгнул дырку в буфере (gap-controller), не человек
        g.onSeek = function () {
            if (g.lastT >= 0 && Math.abs(v.currentTime - g.lastT) < 2) return;
            g.started = false; g.startAt = Date.now(); g.stepTo = -1;        // после перемотки пустой буфер — не вина шага
            if (g.ours >= 0) abrAuto(h, g, Date.now(), 'перемотка', false);
        };
        v.addEventListener('waiting', g.onWait);
        v.addEventListener('seeking', g.onSeek);
        g.timer = setInterval(function () { try { abrTick(h); } catch (e) { abrStop(h); } }, ABR_UP.tick);
    }
    function abrUpEvent(h, ev, d) {
        if (ev === 'hlsMediaAttached') { abrStart(h, (d && d.media) || h.media); return; }
        if (ev === 'hlsMediaDetaching' || ev === 'hlsDestroying') { abrStop(h, ev === 'hlsDestroying'); return; }
        var g = h.__bsAbr;
        if (!g) return;
        if (ev === 'hlsManifestLoading') { g.ours = g.stepTo = -1; g.lastStep = g.lastStall = g.offUntil = 0; g.steps = g.fails = 0; g.startAt = Date.now(); g.started = false; }
        else if (ev === 'hlsFragLoaded' && g.ours >= 0 && d && d.frag && (!d.frag.type || d.frag.type === 'main') && d.frag.level === g.ours) {
            // кусок нашего уровня скачан — дальше авто (если человек сам не выбрал это качество в меню)
            if (abrUserAt > g.lastStep) { g.ours = -1; g.offUntil = Infinity; return; }
            g.ours = -1; abrRelease(h);
        }
        else if (ev === 'hlsBufferFlushing' && g.ours >= 0 && d && d.startOffset === 0 && d.endOffset === Infinity && d.type !== 'audio' &&
            !(g.fullAt && Date.now() - g.fullAt < 2000)) {
            // весь буфер видео сброшен, пока держим уровень, — это hls.currentLevel = i из меню качества ядра (immediateLevelSwitch;
            // наш loadLevel буфер не сбрасывает, события 'quality' у уровней hls.js ядро не шлёт). После bufferFullError
            // hls.js сбрасывает так же сам — его пропускаем
            g.ours = -1; g.stepTo = -1;
            var man = -1; try { man = h.autoLevelEnabled ? -1 : h.manualLevel; } catch (e) {}
            if (man !== -1) { g.offUntil = Infinity; log('качество выбрано вручную — шаги вверх выключены'); }
        }
        else if (ev === 'hlsError' && d && d.details === 'bufferFullError') g.fullAt = Date.now();
        else if (ev === 'hlsError' && d && d.details === 'bufferStalledError') abrStall(h, g);
        else if (ev === 'hlsError' && d && g.ours >= 0 && ABR_LOAD_ERR.test(String(d.details || '')))
            abrAuto(h, g, Date.now(), 'ошибка загрузки ' + d.details + ' на нашем уровне, шаги на паузе', true);
    }
    function hookHls() {
        var H = window.Hls;
        if (!H || !H.prototype) return;
        try { hlsSegTimeout(H); } catch (e) {}
        if (typeof H.prototype.trigger !== 'function' || H.prototype.trigger.__bs) return;
        var orig = H.prototype.trigger;
        H.prototype.trigger = function (ev, d) {
            try { audioGuard(this, ev, d); } catch (e) {}
            try { psHlsEvent(this, ev, d); } catch (e) {}
            try { abrUpEvent(this, ev, d); } catch (e) {}
            return orig.apply(this, arguments);
        };
        H.prototype.trigger.__bs = true;
    }

    /* Панель IPTV-плеера Lampa (TV Skaz, расширение IPTV): стрелки ▲▼ у номера канала — только картинка, мышью и
     * пальцем не нажимались. Нажатие — как стрелка пульта (соседний канал в панели), через секунду он включается, как
     * по OK; нажал несколько раз подряд — включится последний. */
    var iptvArrowTimer = 0;
    function iptvArrowDir(t) {
        for (; t && t !== document; t = t.parentNode) {
            var c = typeof t.className === 'string' ? t.className : '';
            if (c.indexOf('player-panel-iptv__arrow-up') >= 0) return -1;
            if (c.indexOf('player-panel-iptv__arrow-down') >= 0) return 1;
        }
        return 0;
    }
    function iptvArrows() {
        var css = document.createElement('style');
        // ТВ-плеер Lampa (TV Skaz, IPTV): пока видна панель канала, Lampa затемняла всё видео (до 80%) — первые секунды
        // канал казался тёмным. Оставляем тень только внизу, под названием канала
        css.textContent = '.player-panel-iptv__arrow-up,.player-panel-iptv__arrow-down{cursor:pointer}' +
            '.player.iptv .player-video__overlay{background:linear-gradient(to top,rgba(0,0,0,.8),rgba(0,0,0,.35) 22%,transparent 45%)!important}';
        document.head.appendChild(css);
        document.addEventListener('click', function (e) {
            var dir = iptvArrowDir(e.target);
            if (!dir) return;
            try { if (dir < 0) Lampa.PlayerIPTV.prevChannel(); else Lampa.PlayerIPTV.nextChannel(); } catch (x) { return; }
            clearTimeout(iptvArrowTimer);
            iptvArrowTimer = setTimeout(function () { try { Lampa.PlayerIPTV.play(); } catch (x) {} }, 1000);
        }, true);
    }

    /* Ошибка видео: Lampa показывает помехи и «details [manifestLoadError] fatal [true]» — человеку это ничего не говорит.
     * Пишем по-русски, что случилось и что нажать; вместо помех — спокойный тёмный фон. Техническая строка остаётся
     * в подсказке (title) — для «Сообщить о проблеме». */
    function errorText(raw, iptv) {
        raw = String(raw || '');
        var decode = /decod|codec|bufferAppend|MEDIA_ERR_DECODE|code \[3\]|декодир/i.test(raw);   // «Не удалось декодировать видео» — player_error_one
        if (decode) return { main: 'Это видео не открывается в этом плеере', hint: iptv ? '▲ ▼ — другой канал' : 'Назад — другой источник или плеер (Настройки → Плеер)' };
        return iptv ? { main: 'Канал сейчас не показывает', hint: 'Источник канала не отвечает. ▲ ▼ — другой канал' }
            : { main: 'Видео не загрузилось', hint: 'Источник не отдал видео. Назад — выбрать другой источник' };
    }
    /* YouTube (караоке, «Новый год», трейлеры): мост Lampa (youtube.html на сервере byskaz) делает плеер вдвое больше
     * своей рамки и уменьшает (прячет надписи YouTube). YouTube видел «экран» 3840 и брал 4K: первый кусок 16 МБ,
     * песня начиналась через 8–13 с («Офис тв», 2026-12-12). Рамку делаем вдвое меньше и растягиваем обратно —
     * на экране то же, YouTube видит 1920 и берёт до 1080p: кусок 2,6 МБ, звук через ~7 с. Только transform, без перерисовки. */
    function ytCss() {
        return '.player-video__youtube-bridge-frame{width:50%!important;height:50%!important;transform:scale(2);transform-origin:0 0}';
    }
    function ytHalf() {
        var css = document.createElement('style');
        css.id = 'bs-yt-half';
        css.textContent = ytCss();
        document.head.appendChild(css);
    }
    function friendlyError() {
        var css = document.createElement('style');
        css.textContent = '.player-video__noise-canvas{display:none!important}.player-video__noise{background:#0d0e10}' +
            '.bs-err-hint{opacity:.7;font-size:.8em;margin-top:.5em}';
        document.head.appendChild(css);
        Lampa.PlayerVideo.listener.follow('error', function (e) {
            if (!e || !e.fatal) return;
            setTimeout(function () {
                var box = $('.player-video__noise-text');
                if (!box.length) return;
                var t = errorText(e.error, $('.player').hasClass('iptv'));
                box.attr('title', String(e.error || '')).empty().append($('<div>').text(t.main)).append($('<div class="bs-err-hint">').text(t.hint));
            }, 0);
        });
    }

    // Browser shortcuts run before Lampa's TV keypad (where F means Stop).
    function desktopPlayerReady() {
        try {
            if (window.BSDevice && window.BSDevice.tv()) return false;
            return Lampa.Platform.is('browser') && Lampa.Player.opened();
        } catch (e) { return false; }
    }
    function playerEditing(target) {
        while (target) {
            if (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName || '') || target.isContentEditable) return true;
            target = target.parentNode;
        }
        return false;
    }
    function desktopPlayerKey(e) {
        if (!desktopPlayerReady()) return;
        // заставка «Подбираю…» (bssources.js) поверх плеера: клавиши её — Esc отменяет поиск, а не только закрывает плеер
        try { if (window.BSSources && window.BSSources._veil && window.BSSources._veil()) return; } catch (x) {}
        var code = e.keyCode || e.which;
        if (playerEditing(e.target)) {
            return;
        }
        if (e.ctrlKey || e.altKey || e.metaKey || e.isComposing || e.keyCode === 229) return;
        var name = (Lampa.Controller.enabled() || {}).name;
        if (name !== 'player' && name !== 'player_panel') return;
        if ([32, 37, 38, 39, 40, 77, 70, 27].indexOf(code) < 0) return;
        e.preventDefault(); e.stopImmediatePropagation();
        if (e.repeat && (code === 32 || code === 77 || code === 70 || code === 27)) return;
        var video = Lampa.PlayerVideo.video();
        if (code === 32) Lampa.PlayerVideo.playpause();
        else if (code === 37 || code === 39) Lampa.PlayerVideo.rewind(code === 39);
        else if (code === 38 || code === 40) Lampa.PlayerVideo.volume((video.volume || 0) + (code === 38 ? 0.05 : -0.05));
        else if (code === 77) video.muted = !video.muted;
        else if (code === 70) Lampa.Utils.toggleFullscreen();
        else if (code === 27) Lampa.Player.close();
    }
    function desktopPlayerDoubleClick(e) {
        if (!desktopPlayerReady() || playerEditing(e.target)) return;
        var node = e.target;
        while (node && !/(^|\s)player-video(?:\s|$)/.test(node.className || '')) {
            if (/(^|\s)(selector|player-panel)(\s|$)/.test(node.className || '')) return;
            node = node.parentNode;
        }
        if (!node) return;
        e.preventDefault(); e.stopImmediatePropagation();
        Lampa.Utils.toggleFullscreen();
    }
    var desktopKeysBound = false;
    function desktopPlayerEditingKey(e) {
        // Bubble phase: input's own listeners run before blocking the window TV keypad.
        if (desktopPlayerReady() && playerEditing(e.target)) e.stopPropagation();
    }
    function desktopPlayerKeys() {
        if (desktopKeysBound) return;
        desktopKeysBound = true;
        window.addEventListener('keydown', desktopPlayerKey, true);
        document.addEventListener('keydown', desktopPlayerEditingKey, false);
        document.addEventListener('keyup', desktopPlayerEditingKey, false);
        window.addEventListener('dblclick', desktopPlayerDoubleClick, true);
    }

    function start() {
        desktopPlayerKeys();
        // баннер концерта 13.11.2026 убран (2.4.x): его счётчик на ТВ больше не нужен
        try { window.localStorage.removeItem('bs_promo'); } catch (e) {}
        try { iptvArrows(); } catch (e) {}
        try { friendlyError(); } catch (e) {}
        try { ytHalf(); } catch (e) {}
        try {
            Lampa.Player.listener.follow('start', function () { try { hookHls(); } catch (e) {} });
            Lampa.Player.listener.follow('start', begin);
            Lampa.Player.listener.follow('destroy', function () { rememberTrack(); s = null; voiceEnd(); voiceAfter(); });
            // пока открыт плеер — сообщения («Источник не найден», «Озвучка: …») вверху по центру, а не внизу поверх кнопок
            // панели плеера (владелец 2026-12-24: «в баре плеера, если хочешь зайти в кнопки, иногда перекрывает надпись»); bs.css
            Lampa.Player.listener.follow('start', function () { playerOpenCls(true); });
            Lampa.Player.listener.follow('destroy', function () { playerOpenCls(false); });
            // «Статистика для сисадмина»: метки запуска и остановки — всегда (дёшево), окно — если включено
            Lampa.Player.listener.follow('start', function (d) { try { psBegin(d); } catch (e) {} });
            Lampa.Player.listener.follow('destroy', function () { try { psEnd(); } catch (e) {} });
            var v = Lampa.PlayerVideo.listener;
            v.follow('timeupdate', function (e) { try { psTime(e); } catch (err) {} });
            v.follow('waiting', function () { try { psWait(); } catch (err) {} });
            v.follow('playing', function () { try { psResume(); } catch (err) {} });
            v.follow('progress', function (e) { try { psProgress(e); } catch (err) {} });
            v.follow('error', function (e) { try { psError(e); } catch (err) {} });
            v.follow('subs', function (e) { try { psSubsEvent(e); } catch (err) {} });
            try { Lampa.PlayerPanel.listener.follow('quality', function () { abrUserAt = Date.now(); if (ps) ps.manualAt = abrUserAt; }); } catch (e) {}
            try { document.addEventListener('visibilitychange', function () { if (!document.hidden) psResumed(Date.now()); }); } catch (e) {}
            v.follow('timeupdate', onTime);
            v.follow('tracks', onTracks);
            setInterval(function () { if (s) rememberTrack(); }, 15000);
        } catch (e) { log('не подключился', e.message); }
        try { hookHls(); } catch (e) {}
        applyPanelBtns();
        try { hookGear(); } catch (e) {}
        try { addSettings(); } catch (e) {}
    }

    function hasEndMark() { return !!(s && s.endMark); }

    return { start: start, hasEndMark: hasEndMark, voiceMenu: voiceKey,
        _voice: { hook: hookGear, begin: voiceBegin, end: voiceEnd, state: function () { return vs; }, time: voiceTime, list: voiceList, after: voiceAfter, cache: function () { return vcache; }, reset: function () { vcache = {}; vlast = null; vrefresh = null; vplay = null; } }, _toLampa: toLampa, _parseChapters: parseChapters, _feedLampa: feedLampa, _state: function () { return s; }, _session: function (o) { s = o; }, _ask: ask, _trimTracks: trimTracks, _night: nightNext, _bwUsable: bwUsable, _audioGuard: audioGuard, _panelCss: panelCss, _togglePanelBtn: togglePanelBtn, _hiddenBtns: hiddenBtns, _isGearMenu: isGearMenu, _gearItems: gearItems, _iptvArrowDir: iptvArrowDir, _errorText: errorText, _otherVideo: otherVideo, _ytCss: ytCss, _hlsSeg: { hook: hlsSegTimeout, cfg: hlsSegCfg, isPlaylist: hlsIsPlaylist, hookHls: hookHls },
        _abrUp: { cfg: ABR_UP, decide: abrUpDecide, next: abrNext, holdDown: abrHoldDown, user: function () { abrUserAt = Date.now(); }, event: abrUpEvent, tick: abrTick, stop: abrStop, state: function (h) { return h && h.__bsAbr ? h.__bsAbr : null; } },
        _ps: { host: psHost, verdict: psVerdict, text: psText, collect: psCollect, begin: psBegin, end: psEnd, show: psShow, hide: psHide, toggle: psToggle, on: psOn,
            wait: psWait, resume: psResume, time: psTime, hls: psHlsEvent, avInfo: psAvInfo, state: function () { return ps; }, timer: function () { return psTimer; }, box: function () { return psBox; }, tick: psTick,
            note: psNote, clean: psClean, proxy: psProxy, report: psReport, bytes: psBytes, next: psNextPage, qr: psQr, error: psError, device: psDevice, cnt: function () { return psCnt; }, resumed: psResumed, RESUME_GRACE: PS_RESUME_GRACE, log: function () { return psLog; }, QR_BYTES: PS_QR_BYTES },
        /** Событие для «Статистики для сисадмина» (сторож, поиск источника). Адреса в тексте заменяются сервером. */
        note: function (kind, text, code) { try { psNote(kind, text, code); } catch (e) {} } };
})();
