//!part Часть 76 файла src/bsstream.js (2026-12-16): экран «YouTube» с переводом голосом — на ТВ Samsung (.wgt) и в Lampa на Android; с 2.4.70 у всех, localStorage bs_yt = 'false' выключает.
//!part Правьте здесь, не в src/bsstream.js; затем соберите: python tools/join.py (сверка: --check).
//!part Общие имена (S, помощники, константы) — в 00-core.js. Строки //!part в склейку не попадают.
    /* ---------- «YouTube» с переводом ----------
     * Владелец 2026-12-16: раздел «YouTube» в «Стриме» — искать и смотреть ролики и эфиры с переводом голосом без TizenBrew и
     * режима разработчика. Раздел есть на ТВ Samsung и в Lampa на Android (ytAvail); где его нет или стоит bs_yt = 'false' —
     * нет ни вкладки, ни запросов, ни элементов, ни слушателей.
     * Два способа перевода (ytMode): 'live' — на ТВ Samsung, как описано ниже; 'link' — в Lampa на Android (звук ролика там
     * не прочитать: CORS), видео играет мост YouTube ядра, Gemini смотрит ролик по ссылке — 77-youtube-link.js.
     * bs_yt_mode = 'link' включает его и на ТВ Samsung (для пробы). На Android запросы каталога идут через native ядра.
     * Каталог: гостевой поиск YouTube (страница youtube.com/tv даёт контекст, youtubei/v1/search — карточки lockupViewModel).
     * Видео: youtubei/v1/player (клиент IOS_PRODUCER) → HLS в плеер Lampa. Перевод: отдельная звуковая дорожка HLS →
     * decodeAudioData → PCM 16 кГц кусками по 0,1 с → Gemini Live Translate (WebSocket) → PCM 24 кГц → WebAudio поверх видео,
     * громкость оригинала на это время приглушается. Проба на «Офис тв» (Tizen 6.5): _tools/ytdub (ytdub-probe.js).
     * Ключ Gemini — только с телефона по QR (sunic.stream/voice/pair.html, запечатан секретом из QR, идёт через ntfy);
     * в журнал ключ не пишется никогда. Всё, что пришло от YouTube, — недоверенное: только textContent, id — YT_ID,
     * картинки — только https с i.ytimg.com / yt3.ggpht.com. */
    var C_YT = 'bs_youtube', YT_FLAG = 'bs_yt', YT_KEY = 'bs_yt_key', YT_LANG = 'bs_yt_lang', YT_HIST = 'bs_yt_hist', YT_CTX = 'bs_yt_ctx', YT_QS = 'bs_yt_qs', YT_Q = 'bs_yt_q', YT_RETRY = [0, 1000, 2000, 4000, 8000, 15000];   // bs_yt_q = 'auto' — все качества; иначе только HD (720p и выше)
    var YT_MODE = 'bs_yt_mode', YT_DEVKEY = 'bs_yt_devkey', YT_NET_SAID = 30000;
    // страница youtube.com/tv отдаёт контекст ТВ-клиента; на Android запрос идёт не из браузера ТВ — представляемся ТВ Samsung
    var YT_TV_UA = 'Mozilla/5.0 (SMART-TV; LINUX; Tizen 6.5) AppleWebKit/537.36 (KHTML, like Gecko) 85.0.4183.93/6.5 TV Safari/537.36';
    var YT_DUCK = 'bs_yt_duck', YT_GAIN = 'bs_yt_gain', YT_VOICE = 'bs_yt_voice', YT_USE = 'bs_yt_use', YT_AUTO = 'bs_yt_auto', YT_SKIP = 'bs_yt_nokey', YT_ADDED = 'bs_yt_added';
    var YT_ID = /^[\w-]{11}$/, YT_CTX_TTL = 6 * 3600000, YT_FIND_TTL = 15 * 60000, YT_NET_MS = 20000, YT_HIST_MAX = 100, YT_ROW_MAX = 30;
    var YT_IOS = 'com.google.ios.youtubeproducer/0.147.945 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)';
    var YT_MODELS = ['models/gemini-4-live-translate', 'models/gemini-3.5-live-translate-preview'];   // первая — та, что в документации Google сейчас; пробная 3.5 — запасная
    var YT_LANGS = ['uz', 'ru', 'en'], YT_LANG_NAME = { uz: 'узбекский', ru: 'русский', en: 'английский' };
    // Запас голоса YT_VBUF (владелец 2026-12-16: «буфер на 5 сек, чтоб перевод не зависал»): Gemini отдаёт голос в темпе речи,
    // по 0,25 с; без запаса задержка сети в треть секунды рвала фразу. Чтобы голос не отстал от картинки, звук ролика
    // уходит в Gemini на те же 5 с раньше: опережение YT_LEAD = 2,5 (ответ Gemini) + запас.
    // Подстройка (владелец: «балансер… система должна понимать и подстраивать перевод»): запас — у сеанса (s.buf).
    // «Авто»: начинаем с 5 с; очередь опустела посреди речи (связь не успевает) — запас +2 с, до 10; в прямом эфире
    // запас не больше того, что эфир успел отдать впереди плеера. Вручную: 3, 5 или 8 с.
    var YT_VBUF = 5, YT_ANS = 2.5, YT_LEAD = YT_ANS + YT_VBUF, YT_CHUNK = 0.1, YT_BUF = 'bs_yt_buf', YT_BUFS = ['auto', '3', '5', '8'], YT_BUF_MAX = 10;
    var YT_DUCKS = ['10', 'off', '30'], YT_DUCK_NAME = { '10': '10%', off: 'не приглушать', '30': '30%' };
    var YT_GAINS = ['50', '100', '150', '200'];
    var YT_VOICES = ['', 'Puck', 'Charon', 'Kore', 'Fenrir', 'Aoede', 'Leda', 'Orus', 'Zephyr'];
    var YT_TOKENS_S = 25, YT_USD_IN = 3.5, YT_USD_OUT = 21;      // оценка расхода: 25 токенов на секунду звука; $ за 1 млн токенов
    var YT_RELAYS = ['https://ntfy.sh/', 'https://ntfy.envs.net/', 'https://ntfy.adminforge.de/', 'https://ntfy.hostux.net/'];   // как RELAYS в bstg.js
    var YT_PAIR_PAGE = 'https://sunic.stream/voice/pair.html', YT_PAIR_MIN = 15, YT_PAIR_MS = 2500;
    // «Главная» и «Эфиры» — ряды из гостевого поиска по теме (гостевая лента YouTube пуста по замыслу YouTube)
    var YT_HOME = [{ name: 'Новости', q: 'world news today' }, { name: 'Наука и техника', q: 'science technology explained' },
        { name: 'Природа и путешествия', q: 'nature travel documentary 4k' }, { name: 'Детям', q: 'kids cartoons educational' },
        { name: 'Музыка', q: 'music video' }, { name: 'Спорт', q: 'sports highlights' }];
    var YT_LIVE = [{ name: 'Новости в эфире', q: 'news live' }, { name: 'Природа и города в эфире', q: 'live cam nature city' },
        { name: 'Космос в эфире', q: 'space live stream' }, { name: 'Музыка в эфире', q: 'music live radio' },
        { name: 'Спорт в эфире', q: 'sport live' }, { name: 'Эфиры на русском', q: 'прямой эфир' }];

    function yt() { return S.yt || (S.yt = { ctx: null, ctxWait: null, ctxH: null, cache: {}, q: [], run: 0, act: [], ses: null, ac: null, bus: null, pair: null, hist: null, opening: null, sayEl: null, sayT: 0, menuT: 0, menu: false, screen: null }); }
    /** Раздел есть, когда приложение .wgt на ТВ Samsung или Lampa на Android (BS_ANDROID ставит lampa-android), и есть
     *  WebAudio. Браузер и MSX — нет (каталогу нужен запрос мимо CORS). С 2.4.70 включён у всех (владелец 2026-12-16:
     *  «Показать „YouTube“ всем»); bs_yt = 'false' — выключатель. */
    function ytAvail() {
        var app = false;
        if (lsGet(YT_FLAG) === 'false') return false;
        try { app = window.BSDevice && fn(window.BSDevice, 'samsungApp') ? !!window.BSDevice.samsungApp() : typeof tizen !== 'undefined' && !!tizen.application; } catch (e) { app = false; }
        if (!app && window.BS_ANDROID) app = true;
        return app && !!(window.AudioContext || window.webkitAudioContext);
    }
    /** Способ перевода: 'live' — звук ролика в Gemini Live (ТВ Samsung); 'link' — Gemini смотрит ролик по ссылке
     *  (Android; на ТВ Samsung — bs_yt_mode = 'link', для пробы). */
    function ytMode() { return lsGet(YT_MODE) === 'link' || window.BS_ANDROID ? 'link' : 'live'; }
    /** Один раз: «YouTube» — в мои сервисы (вкладка главной). Раздела нет (не ТВ Samsung, выключатель) — ничего. */
    function ytMineOnce() {
        if (lsGet(YT_ADDED) || !ytAvail()) return;
        lsSet(YT_ADDED, '1');
        var mine = svcMine();
        if (mine.indexOf('sec_youtube') < 0) { mine.push('sec_youtube'); svcSave(mine); }
    }
    function ytOpen() {
        var a = null;
        if (!ytAvail()) { try { Lampa.Noty.show('Раздела «YouTube» на этом ТВ нет'); } catch (e) {} return; }
        try { a = Lampa.Activity.active(); } catch (e) {}
        if (a && a.component === C_YT) return;
        // флаг поставили уже после запуска — экран ещё не зарегистрирован (registerAll, 30-home.js)
        try { if (fn(Lampa.Component, 'get') && !Lampa.Component.get(C_YT)) Lampa.Component.add(C_YT, YoutubeScreen); } catch (e) {}
        Lampa.Activity.push({ url: '', title: 'YouTube', component: C_YT, page: 1 });
    }

    /* --- разбор (чистые функции, tests/run.cjs) --- */
    /** id ролика из ссылки или сам id; не похоже — null. */
    function ytParseId(text) {
        text = String(text || '').replace(/^\s+|\s+$/g, '');
        var m = /(?:[?&]v=|youtu\.be\/|\/live\/|\/shorts\/|\/embed\/)([\w-]{11})(?![\w-])/.exec(text);
        if (m) return m[1];
        return YT_ID.test(text) ? text : null;
    }
    /** Адрес из плейлиста: только https; относительный — от адреса самого плейлиста. */
    function ytAbs(u, base) {
        u = String(u || '').replace(/^\s+|\s+$/g, '');
        if (!u) return '';
        if (/^https:\/\//i.test(u)) return u;
        if (/^[a-z][a-z0-9+.-]*:/i.test(u) || u.indexOf('//') === 0) return '';          // http:, data:, //хост — не берём
        base = String(base || '').replace(/[?#].*$/, '');
        var m = /^(https:\/\/[^\/]+)(\/.*)?$/i.exec(base);
        if (!m) return '';
        return u.charAt(0) === '/' ? m[1] + u : m[1] + String(m[2] || '/').replace(/[^\/]*$/, '') + u;
    }
    /** Главный плейлист HLS → адрес отдельной звуковой дорожки (#EXT-X-MEDIA TYPE=AUDIO … URI="…") или ''. */
    function ytAudioUri(master, base) {
        var lines = String(master || '').split('\n'), i, m, u;
        for (i = 0; i < lines.length; i++) {
            if (lines[i].indexOf('#EXT-X-MEDIA') !== 0 || !/TYPE=AUDIO/.test(lines[i])) continue;
            m = /URI="([^"]+)"/.exec(lines[i]);
            u = m ? ytAbs(m[1], base) : '';
            if (u) return u;
        }
        return '';
    }
    /** Главный плейлист → свой для плеера: одна звуковая группа (та, где больше качеств) и, при hd, только 720p и выше
     *  (нет таких — все качества группы). YouTube делит качества на две группы по звуку, и родной плеер Samsung берёт
     *  первую — в ней только 144p и 240p. Адреса — полные, только https. '' — разобрать не удалось. */
    function ytMasterPick(master, base, hd) {
        var lines = String(master || '').split('\n'), head = [], vars = [], groups = {}, best = '', i, l, m, u, h, k, out = [];
        if (lines.length > 400) return '';
        for (i = 0; i < lines.length; i++) { m = /^#EXT-X-STREAM-INF.*AUDIO="([\w-]{1,40})"/.exec(lines[i]); if (m) groups[m[1]] = (groups[m[1]] || 0) + 1; }
        for (k in groups) if (groups.hasOwnProperty(k) && (!best || groups[k] > groups[best])) best = k;
        if (!best) return '';
        for (i = 0; i < lines.length; i++) {
            l = String(lines[i]).replace(/\s+$/, '');
            if (!l) continue;
            if (l.indexOf('#EXT-X-STREAM-INF') === 0) {
                u = ytAbs(String(lines[i + 1] || '').replace(/\s+$/, ''), base); i++;
                if (!u || l.indexOf('AUDIO="' + best + '"') < 0) continue;
                h = +(/RESOLUTION=\d+x(\d+)/.exec(l) || [0, 0])[1] || 0;
                vars.push({ h: h, inf: l, url: u });
                continue;
            }
            if (l.indexOf('#EXT-X-MEDIA') === 0) {
                if (/TYPE=AUDIO/.test(l) && l.indexOf('GROUP-ID="' + best + '"') < 0) continue;
                m = /URI="([^"]+)"/.exec(l);
                if (m) { u = ytAbs(m[1], base); if (!u) continue; l = l.replace(m[0], 'URI="' + u + '"'); }
                head.push(l); continue;
            }
            if (l.charAt(0) === '#') head.push(l);
        }
        if (hd) { for (i = 0; i < vars.length; i++) if (vars[i].h >= 720) out.push(vars[i]); }
        if (!out.length) out = vars;
        if (!out.length || head[0] !== '#EXTM3U') return '';
        for (i = 0; i < out.length; i++) { head.push(out[i].inf); head.push(out[i].url); }
        return head.join('\n') + '\n';
    }
    /** Встроенный плеер Lampa (hls.js) вместо родного Samsung — только пока идёт наше видео: настройку человека не
     *  трогаем, подменяем ответ Storage.field на время сеанса. С родным плеером YouTube идёт в 144p–240p. */
    function ytInnerCan() { try { return !!(window.Hls && Hls.isSupported() && window.URL && URL.createObjectURL && window.Blob); } catch (e) { return false; } }
    function ytInnerOn() {
        var Y = yt(), St = window.Lampa && Lampa.Storage;
        if (!St || !fn(St, 'field')) return false;
        if (!Y.fieldMine || St.field !== Y.fieldMine) {
            Y.fieldOrig = St.field;
            Y.fieldMine = St.field = function (n) {
                if (yt().inner) { if (n === 'player') return 'inner'; if (n === 'player_hls_method') return 'hlsjs'; }
                return Y.fieldOrig.apply(this, arguments);
            };
        }
        Y.inner = true;
        return true;
    }
    function ytInnerOff() {
        var Y = yt(), St = window.Lampa && Lampa.Storage;
        Y.inner = false;
        if (Y.fieldMine && St && St.field === Y.fieldMine) { St.field = Y.fieldOrig; Y.fieldMine = Y.fieldOrig = null; }
        if (Y.blob) { try { URL.revokeObjectURL(Y.blob); } catch (e) {} Y.blob = ''; }
    }
    /** Плейлист звука → [{seq, url, dur}]: номер первого куска — #EXT-X-MEDIA-SEQUENCE (эфир), длина — #EXTINF. */
    function ytPlaylist(text, base) {
        var lines = String(text || '').split('\n'), seq = 0, dur = 0, out = [], i, l, m, u;
        for (i = 0; i < lines.length && out.length < 20000; i++) {
            l = lines[i].replace(/^\s+|\s+$/g, '');
            if (!l) continue;
            if ((m = /^#EXT-X-MEDIA-SEQUENCE:(\d+)/.exec(l))) seq = +m[1];
            else if ((m = /^#EXTINF:([\d.]+)/.exec(l))) dur = +m[1] || 0;
            else if (l.charAt(0) !== '#') { u = ytAbs(l, base); if (u) out.push({ seq: seq, url: u, dur: dur }); seq++; }
        }
        return out;
    }
    /** Шкала времени кусков. Запись — подряд с нуля. Эфир — по номеру куска: ноль — первый увиденный кусок (st.seq0),
     *  длина куска — st.segDur; следующий список эфира ложится на ту же шкалу. */
    function ytSegTimes(list, live, st) {
        var i, t = 0;
        if (!live) { for (i = 0; i < list.length; i++) { list[i].start = t; t += list[i].dur; list[i].end = t; } return list; }
        if (list.length && st.seq0 == null) { st.seq0 = list[0].seq; st.segDur = list[0].dur || 5; }
        for (i = 0; i < list.length; i++) { list[i].start = (list[i].seq - st.seq0) * st.segDur; list[i].end = list[i].start + list[i].dur; }
        return list;
    }
    function ytClean(v, max) { return String(v === null || v === undefined ? '' : v).replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').replace(/\s+/g, ' ').replace(/^\s|\s$/g, '').slice(0, max); }
    function ytStr(v) { return typeof v === 'string' ? v : v && typeof v.content === 'string' ? v.content : v && typeof v.simpleText === 'string' ? v.simpleText : ''; }
    /** Картинка — только https с серверов картинок YouTube. */
    function ytThumbOk(u) { return typeof u === 'string' && u.length < 600 && /^https:\/\/(i\.ytimg\.com|yt3\.ggpht\.com)\/[^\s"'<>\\]*$/.test(u); }
    function ytThumb(it) { return it && ytThumbOk(it.im) ? it.im : it && YT_ID.test(it.id || '') ? 'https://i.ytimg.com/vi/' + it.id + '/mqdefault.jpg' : ''; }
    /** «1:02:33» → секунды; не время — 0. */
    function ytDurSec(t) {
        var m = /^(\d{1,3}):(\d{2})(?::(\d{2}))?$/.exec(String(t || '').replace(/\s/g, ''));
        if (!m) return 0;
        return m[3] ? +m[1] * 3600 + +m[2] * 60 + +m[3] : +m[1] * 60 + +m[2];
    }
    function ytClock(sec) {
        sec = Math.max(0, Math.round(+sec || 0));
        var h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60;
        return (h ? h + ':' + (m < 10 ? '0' : '') : '') + m + ':' + (s < 10 ? '0' : '') + s;
    }
    /** Обход ответа YouTube без рекурсии и с пределом узлов; cb(узел) === true — внутрь узла не идём. */
    function ytWalk(root, max, cb) {
        var st = [root], n = 0, x, k, i, keys, has = Object.prototype.hasOwnProperty;
        while (st.length && n < max) {
            x = st.pop();
            if (!x || typeof x !== 'object') continue;
            n++;
            if (isArr(x)) { for (i = x.length - 1; i >= 0; i--) if (x[i] && typeof x[i] === 'object') st.push(x[i]); continue; }
            if (cb(x) === true) continue;
            keys = [];
            for (k in x) if (has.call(x, k) && x[k] && typeof x[k] === 'object') keys.push(k);
            for (i = keys.length - 1; i >= 0; i--) st.push(x[keys[i]]);
        }
    }
    /** lockupViewModel → карточка { id, t название, c канал, m подпись, d секунды, l эфир, im картинка } или null.
     *  Форма ответа у YouTube меняется — берём защитно: id — contentId либо любой вложенный videoId. */
    function ytCard(l) {
        var id = '', im = '', bw = 0, dur = 0, live = false, title = '', ch = '', meta = [], md, rows, i, j, parts, t;
        if (!l || typeof l !== 'object') return null;
        if (typeof l.contentType === 'string' && l.contentType.indexOf('VIDEO') < 0 && l.contentType.indexOf('MUSIC') < 0) return null;     // плейлист, канал, подборка
        if (typeof l.contentId === 'string' && YT_ID.test(l.contentId)) id = l.contentId;
        if (!id) ytWalk(l, 600, function (x) { if (!id && typeof x.videoId === 'string' && YT_ID.test(x.videoId)) id = x.videoId; return !!id; });
        if (!id) return null;
        ytWalk(l.contentImage, 300, function (x) {
            var s, k, b;
            if (x.image && isArr(x.image.sources)) {
                s = x.image.sources;
                for (k = 0; k < s.length; k++) {                    // самая маленькая не уже 300 px (показ ~320 px), иначе самая широкая
                    if (!s[k] || !ytThumbOk(s[k].url)) continue;
                    b = +s[k].width || 0;
                    if (!im || (bw < 300 && b > bw) || (b >= 300 && b < bw)) { im = s[k].url; bw = b; }
                }
            }
            b = x.thumbnailBadgeViewModel;
            if (b && typeof b === 'object') {
                t = ytClean(ytStr(b.text), 20);
                if (ytDurSec(t)) dur = ytDurSec(t);
                else if (/LIVE/.test(String(b.badgeStyle || '')) || /live|эфир|трансляц|jonli|canl|vivo|direct/i.test(t)) live = true;
            }
        });
        md = l.metadata && l.metadata.lockupMetadataViewModel;
        title = ytClean(md ? ytStr(md.title) : '', 140);
        rows = md && md.metadata && md.metadata.contentMetadataViewModel && md.metadata.contentMetadataViewModel.metadataRows;
        for (i = 0; isArr(rows) && i < rows.length; i++) {
            parts = rows[i] && rows[i].metadataParts;
            for (j = 0; isArr(parts) && j < parts.length; j++) {
                t = ytClean(parts[j] && ytStr(parts[j].text), 60);
                if (!t) continue;
                if (!ch) ch = t; else if (meta.length < 2) meta.push(t);
            }
        }
        if (!title) return null;
        return { id: id, t: title, c: ch, m: meta.join(' · '), d: live ? 0 : dur, l: live && !dur, im: im };
    }
    /** Ответ поиска → карточки по порядку, без повторов. */
    function ytCards(d, max) {
        var out = [], seen = {};
        max = max || 60;
        ytWalk(d, 200000, function (x) {
            var c;
            if (!x.lockupViewModel || typeof x.lockupViewModel !== 'object') return false;
            c = out.length < max ? ytCard(x.lockupViewModel) : null;
            if (c && !seen.hasOwnProperty(c.id)) { seen[c.id] = 1; out.push(c); }
            return true;
        });
        return out;
    }
    /** Подпись карточки: «Канал · 9:18» или «Канал · эфир». */
    function ytMeta(it) { var a = []; if (it.c) a.push(it.c); if (it.l) a.push('эфир'); else if (it.d) a.push(ytClock(it.d)); return a.join(' · ') || ' '; }

    /* --- сеть --- */
    /** Запрос; cb(ошибка | null, ответ, код) — ровно один раз. Возвращает { stop } — отменить (cb('отмена')). */
    function ytXhr(method, url, body, type, ms, cb) {
        var x = null, done = false, t = 0;
        function fin(err, res, status) {
            if (done) return;
            done = true; clearTimeout(t);
            try { if (x) { x.onload = x.onerror = null; if (err) x.abort(); } } catch (e) {}
            cb(err, res, status || 0);
        }
        try {
            x = new XMLHttpRequest();
            x.open(method, url, true);
            if (body) x.setRequestHeader('Content-Type', 'application/json');
            if (type) x.responseType = type;
            x.onload = function () { var ok = x.status === 200; fin(ok ? null : 'HTTP ' + x.status, ok ? x.response : null, x.status); };
            x.onerror = function () { fin('нет связи'); };
            t = setTimeout(function () { fin('нет ответа'); }, ms || YT_NET_MS);
            x.send(body || null);
        } catch (e) { fin('нет связи'); }
        return { stop: function () { fin('отмена'); } };
    }
    /** Каталог на Android: XMLHttpRequest к youtube.com закрыт CORS — запрос идёт через native ядра (Lampa.Reguest). */
    function ytNative() { return !!window.BS_ANDROID && ytMode() === 'link' && !!(window.Lampa && typeof Lampa.Reguest === 'function'); }
    /** Текстовый запрос каталога: на Android — через ytNat, иначе ytXhr. Тот же договор: cb(ошибка, текст, код), { stop }. */
    function ytNet(method, url, body, ms, cb) { return ytNative() ? ytNat(method, url, body, ms, cb) : ytXhr(method, url, body, '', ms, cb); }
    /** Запрос через ядро: new Lampa.Reguest().native(url, ок, ошибка, тело, { dataType: 'text', headers, timeout }).
     *  У ядра метод — по наличию тела (есть тело — POST), отмены нет: «отмена» — clear() и свой флаг; свой сторож времени. */
    function ytNat(method, url, body, ms, cb) {
        var done = false, t = 0, net = null, h = { 'User-Agent': YT_TV_UA, 'Accept-Language': 'en-US,en;q=0.8' };
        function fin(err, res, status) {
            if (done) return;
            done = true; clearTimeout(t);
            if (err) { try { if (net) net.clear(); } catch (e) {} }
            cb(err, res, status || 0);
        }
        ms = ms || YT_NET_MS;
        t = setTimeout(function () { fin('нет ответа'); }, ms + 2000);
        if (method === 'POST' && body) h['Content-Type'] = 'application/json';
        try {
            net = new Lampa.Reguest();
            net['native'](url, function (res) {
                var txt = typeof res === 'string' ? res : res && typeof res === 'object' ? JSON.stringify(res) : '';
                if (!txt) return fin('YouTube ответил пусто');
                fin(null, txt, 200);
            }, function (e) {
                var st = e && typeof e === 'object' ? +e.status || +e.code || 0 : 0;
                fin(st ? 'HTTP ' + st : 'нет связи', null, st);
            }, method === 'POST' && body ? body : undefined, { dataType: 'text', headers: h, timeout: ms });
        } catch (e) { fin('нет связи'); }
        return { stop: function () { fin('отмена'); } };
    }
    /** Каталог не пришёл на Android — понятная плашка (не чаще раза в 30 с), только пока экран открыт. */
    function ytNetSay(err) {
        var Y = yt();
        if (!ytNative() || !Y.screen || err === 'отмена' || Date.now() - (Y.netSaid || 0) < YT_NET_SAID) return;
        Y.netSaid = Date.now();
        ytSay('YouTube не ответил на этом устройстве (' + ytClean(err, 40) + '). ОК на ряду — загрузить снова.');
    }
    function ytCtxOk(c) { return !!c && typeof c === 'object' && !isArr(c) && !!c.client && typeof c.client === 'object' && typeof c.client.clientName === 'string'; }
    function ytCtxDrop() { yt().ctx = null; try { window.localStorage.removeItem(YT_CTX); } catch (e) {} }
    /** Гостевой контекст YouTube: память и localStorage (6 ч), иначе со страницы youtube.com/tv. cb(ошибка, контекст). */
    function ytCtx(cb) {
        var Y = yt(), c = null;
        if (Y.ctx && Date.now() - Y.ctx.t < YT_CTX_TTL && Date.now() >= Y.ctx.t) return cb(null, Y.ctx.c);
        try { c = JSON.parse(lsGet(YT_CTX) || 'null'); } catch (e) { c = null; }
        if (c && ytCtxOk(c.c) && Date.now() - (+c.t || 0) < YT_CTX_TTL && Date.now() >= (+c.t || 0)) { Y.ctx = { t: +c.t, c: c.c }; return cb(null, c.c); }
        if (Y.ctxWait) { Y.ctxWait.push(cb); return; }
        Y.ctxWait = [cb];
        Y.ctxH = ytNet('GET', 'https://www.youtube.com/tv', null, YT_NET_MS, function (err, html) {
            var l = Y.ctxWait || [], i, m, ctx = null, s;
            Y.ctxWait = null; Y.ctxH = null;
            if (!err) {
                m = /"INNERTUBE_CONTEXT":(\{.*?\}),"INNERTUBE_CONTEXT_CLIENT_NAME"/.exec(String(html || ''));
                try { ctx = m ? JSON.parse(m[1]) : null; } catch (e) { ctx = null; }
                if (!ytCtxOk(ctx)) { ctx = null; err = 'YouTube ответил непонятно'; }
            }
            if (ctx) {
                Y.ctx = { t: Date.now(), c: ctx };
                try { s = JSON.stringify(Y.ctx); if (s.length < 20000) lsSet(YT_CTX, s); } catch (e) {}
            }
            if (!ctx) ytNetSay(err || 'нет связи');
            for (i = 0; i < l.length; i++) { try { l[i](ctx ? null : err || 'нет связи', ctx); } catch (e) { log('yt', e && e.message); } }
        });
    }
    /** Поиск: не больше двух запросов разом, остальные ждут. owner = { dead } — чей запрос: owner.dead — ответ не нужен.
     *  cb(ошибка, карточки). Ответ на запрос помнится 15 минут. */
    function ytSearch(q, owner, cb) {
        var Y = yt(), c = Y.cache.hasOwnProperty('q:' + q) ? Y.cache['q:' + q] : null;
        if (c && Date.now() - c.t < YT_FIND_TTL && Date.now() >= c.t) return cb(null, c.c);
        Y.q.push({ q: q, owner: owner, cb: cb });
        ytQueue();
    }
    function ytQueue() {
        var Y = yt(), j;
        while (Y.run < 2 && Y.q.length) {
            j = Y.q.shift();
            if (j.owner && j.owner.dead) continue;
            Y.run++;
            ytSearchRun(j, false);
        }
    }
    function ytSearchRun(j, again) {
        var Y = yt(), rec = { owner: j.owner, h: null }, over = false;
        function fin(err, cards) {
            var i = Y.act.indexOf(rec);
            if (over) return;
            over = true;
            if (i >= 0) Y.act.splice(i, 1);
            Y.run--;
            if (!(j.owner && j.owner.dead)) { try { j.cb(err, cards || []); } catch (e) { log('yt', e && e.message); } }
            ytQueue();
        }
        Y.act.push(rec);
        ytCtx(function (err, ctx) {
            if (over) return;
            if (j.owner && j.owner.dead) return fin('отмена');
            if (err) return fin(err);
            rec.h = ytNet('POST', 'https://www.youtube.com/youtubei/v1/search?prettyPrint=false', JSON.stringify({ context: ctx, query: j.q }), YT_NET_MS, function (e2, text, status) {
                var d = null, cards, k, n = 0, old = '';
                rec.h = null;
                if (over) return;
                if ((status === 400 || status === 403) && !again) {   // контекст устарел — взять заново и повторить один раз
                    ytCtxDrop();
                    over = true; k = Y.act.indexOf(rec); if (k >= 0) Y.act.splice(k, 1);
                    if (j.owner && j.owner.dead) { Y.run--; return ytQueue(); }
                    return ytSearchRun(j, true);
                }
                if (e2) { ytNetSay(e2); return fin(e2); }
                try { d = JSON.parse(text); } catch (e) { d = null; }
                if (!d || typeof d !== 'object') return fin('YouTube ответил непонятно');
                cards = ytCards(d, 60);
                for (k in Y.cache) if (Y.cache.hasOwnProperty(k)) { n++; if (!old || Y.cache[k].t < Y.cache[old].t) old = k; }
                if (n >= 30 && old) delete Y.cache[old];             // память — не больше 30 запросов
                Y.cache['q:' + j.q] = { t: Date.now(), c: cards };
                fin(null, cards);
            });
        });
    }
    /** Запросы этого владельца больше не нужны: идущие — отменить, ждущие — убрать. */
    function ytDrop(owner) {
        var Y = yt(), a = Y.act.slice(), i;
        if (!owner) return;
        owner.dead = true;
        for (i = Y.q.length - 1; i >= 0; i--) if (Y.q[i].owner === owner) Y.q.splice(i, 1);
        for (i = 0; i < a.length; i++) if (a[i].owner === owner && a[i].h) a[i].h.stop();
    }
    /** Поток ролика: youtubei/v1/player (клиент IOS_PRODUCER) → { hls, title, channel, live }. Возвращает { stop }. */
    function ytStream(id, cb) {
        return ytXhr('POST', 'https://www.youtube.com/youtubei/v1/player?prettyPrint=false', JSON.stringify({
            context: { client: { clientName: 'IOS_PRODUCER', clientVersion: '0.147.945', hl: 'en', userAgent: YT_IOS, deviceMake: 'Apple', deviceModel: 'iPhone16,2', osName: 'iPhone', osVersion: '18.3.2.22D82' } },
            videoId: id, contentCheckOk: true, racyCheckOk: true
        }), '', YT_NET_MS, function (err, text) {
            var d = null, ps, hls, vd;
            if (err) return cb(err === 'отмена' ? err : 'YouTube: ' + err);
            try { d = JSON.parse(text); } catch (e) { d = null; }
            if (!d || typeof d !== 'object') return cb('YouTube ответил непонятно');
            ps = d.playabilityStatus || {};
            if (ps.status !== 'OK') return cb('YouTube: ' + (ytClean(ps.reason || ps.status, 140) || 'видео недоступно'));
            hls = d.streamingData && d.streamingData.hlsManifestUrl;
            if (typeof hls !== 'string' || !/^https:\/\/[^\s"'<>]+$/.test(hls)) return cb('YouTube не дал поток для этого видео');
            vd = d.videoDetails || {};
            cb(null, { hls: hls, title: ytClean(vd.title, 140) || id, channel: ytClean(vd.author, 60), live: !!vd.isLive });
        });
    }

    /* --- настройки перевода и история --- */
    /** Ключ Gemini лежит в localStorage запечатанным под этот телевизор (номер устройства + номер приложения Tizen):
     *  в резервной копии CUB и на другом телевизоре это набор букв, а не ключ. Плагины на этом же ТВ прочитать его
     *  могут — от них защищает только служба, а соединение с Google открывает страница. Нет шифра или номеров
     *  устройства — ключ лежит как есть (как раньше). Старый открытый ключ запечатываем при первом чтении. */
    function ytDev() {
        var a = '', b = '';
        try { a = String(window.webapis.productinfo.getDuid() || ''); } catch (e) {}
        try { b = String(window.tizen.systeminfo.getCapability('http://tizen.org/system/tizenid') || ''); } catch (e2) {}
        if (a.length + b.length >= 8) return a + '|' + b;
        return window.BS_ANDROID ? ytInstallId() : '';
    }
    /** Android: номеров устройства у страницы нет — свой случайный номер установки (bs_yt_devkey, в отчёт не идёт).
     *  Защита СЛАБЕЕ, чем на ТВ Samsung: номер лежит в том же localStorage, что и запечатанный ключ, — копия всего
     *  localStorage (резервная копия CUB, если она берёт всё) откроет ключ. От случайного взгляда на bs_yt_key защищает,
     *  от того, кто скопировал всё хранилище, — нет. Не сохранился — печати нет, ключ лежит как есть (как раньше). */
    function ytInstallId() {
        var id = lsGet(YT_DEVKEY) || '', C = window.BSTelegram && window.BSTelegram.crypt, r = null, i, a = 'abcdefghijklmnopqrstuvwxyz0123456789';
        if (/^[a-z0-9]{24,64}$/.test(id)) return 'android|' + id;
        try { r = C && fn(C, 'rnd') ? C.rnd(24) : null; } catch (e) { r = null; }
        id = '';
        for (i = 0; i < 24; i++) id += a.charAt((r && r.length > i ? r[i] : Math.floor(Math.random() * 256)) % a.length);
        lsSet(YT_DEVKEY, id);
        return lsGet(YT_DEVKEY) === id ? 'android|' + id : '';
    }
    /* Ключ и его шифр — только здесь, в замыкании: ни в yt() (он виден через BSStream._yt.st()), ни в экспорте —
     * иначе любой чужой плагин на странице прочитал бы ключ человека. Запросы с ключом делают только 76/77. */
    var ytKB, ytKR = null, ytKV = '';
    function ytKeyBox() {
        var B = window.BSTelegram, c = B && B.crypt, dev;
        if (ytKB !== undefined) return ytKB;
        dev = c && fn(c, 'key') && fn(c, 'seal') && fn(c, 'open') ? ytDev() : '';
        ytKB = dev ? { c: c, k: c.key('bs-yt-key-v1|' + dev) } : null;
        return ytKB;
    }
    function ytKeyPut(key) {
        var box = ytKeyBox(), raw = key;
        try { if (box) raw = JSON.stringify(box.c.seal(box.k, key)); } catch (e) { raw = key; }
        lsSet(YT_KEY, raw);
        ytKR = raw; ytKV = key;
    }
    function ytKeyGet() {
        var raw = lsGet(YT_KEY) || '', box, val = '', o = null;
        if (!raw) return '';
        if (ytKR === raw) return ytKV;
        if (raw.charAt(0) === '{') {
            box = ytKeyBox();
            try { o = JSON.parse(raw); val = box ? box.c.open(box.k, o) : ''; } catch (e) { val = ''; }
            val = typeof val === 'string' && /^[\w.-]{20,200}$/.test(val) ? val : '';   // чужой телевизор, испорчено — ключа нет
            ytKR = raw; ytKV = val;
            return val;
        }
        if (!/^[\w.-]{20,200}$/.test(raw)) return '';
        ytKeyPut(raw);                                               // лежал открытым — запечатать
        return raw;
    }
    function ytHasKey() { return !!ytKeyGet(); }
    function ytLang() { var l = lsGet(YT_LANG); return YT_LANGS.indexOf(l) >= 0 ? l : 'uz'; }
    function ytOpt(key, list, def) { var v = lsGet(key); return v !== null && list.indexOf(v) >= 0 ? v : def; }
    function ytBufMode() { return ytOpt(YT_BUF, YT_BUFS, 'auto'); }
    function ytBufOf(s) { return s && s.buf > 0 ? s.buf : YT_VBUF; }
    function ytLeadOf(s) { return YT_ANS + ytBufOf(s); }
    function ytBufText(s) { var m = ytBufMode(); return m === 'auto' ? 'авто' + (s && s.translating ? ' (сейчас ' + Math.round(ytBufOf(s)) + ' с)' : '') : m + ' с'; }
    function ytDuckMode() { return ytOpt(YT_DUCK, YT_DUCKS, '10'); }
    function ytGain() { return +ytOpt(YT_GAIN, YT_GAINS, '200') / 100; }     // 200% — громкость голоса из пробы на ТВ
    function ytVoice() { return ytOpt(YT_VOICE, YT_VOICES, ''); }
    function ytAuto() { return lsGet(YT_AUTO) !== 'false'; }
    function ytNext(key, list, cur) { var v = list[(list.indexOf(cur) + 1) % list.length]; lsSet(key, v); return v; }
    /** Расход за сегодня: секунды отправленного звука и секунды голоса перевода. */
    function ytUse() {
        var u = null;
        try { u = JSON.parse(lsGet(YT_USE) || 'null'); } catch (e) { u = null; }
        if (!u || typeof u !== 'object' || u.d !== today()) return { d: today(), i: 0, o: 0, k: 0, q: 0, t: 0 };
        // i, o — секунды звука туда и голоса обратно (live); k — секунды видео, переведённые по ссылке, q — запросы, t — токены (link)
        return { d: u.d, i: Math.max(0, +u.i || 0), o: Math.max(0, +u.o || 0), k: Math.max(0, +u.k || 0), q: Math.max(0, +u.q || 0), t: Math.max(0, +u.t || 0) };
    }
    function ytUseAdd(i, o) { var u = ytUse(); if (!(i > 0) && !(o > 0)) return; u.i = Math.round((u.i + (+i || 0)) * 10) / 10; u.o = Math.round((u.o + (+o || 0)) * 10) / 10; lsSet(YT_USE, JSON.stringify(u)); }
    function ytUseText(u) {
        u = u || ytUse();
        if (ytMode() === 'link') return '≈ ' + Math.round((+u.k || 0) / 60) + ' мин видео переведено сегодня';   // цены этих моделей неизвестны — без $
        var usd = (u.i * YT_TOKENS_S * YT_USD_IN + u.o * YT_TOKENS_S * YT_USD_OUT) / 1e6;
        return '≈ ' + Math.round(u.i / 60) + ' мин · ≈$' + usd.toFixed(2) + ' сегодня';
    }
    /** Ключ из сообщения с телефона: без пробелов; чужой сервис (Groq gsk_, OpenRouter sk-or-) — 'other'; не похоже — ''. */
    function ytKeyFrom(text) {
        var k = String(text === null || text === undefined ? '' : text).replace(/\s+/g, '');
        if (/^gsk_|^sk-or-/.test(k)) return 'other';
        return /^[\w.-]{20,200}$/.test(k) ? k : '';       // ключи Google бывают с точками («AQ.…»), не только «AIza…»
    }
    /** История: [{ id, t, c, im, p позиция, d длина, l эфир, w когда }], новые первыми, не больше 100. */
    function ytHist() {
        var Y = yt(), v = null, o = [], i, x, seen = {};
        if (Y.hist) return Y.hist;
        try { v = JSON.parse(lsGet(YT_HIST) || '[]'); } catch (e) { v = null; }
        for (i = 0; isArr(v) && i < v.length && o.length < YT_HIST_MAX; i++) {
            x = v[i];
            if (!x || typeof x !== 'object' || !YT_ID.test(x.id || '') || seen.hasOwnProperty(x.id)) continue;
            seen[x.id] = 1;
            o.push({ id: x.id, t: ytClean(x.t, 140) || x.id, c: ytClean(x.c, 60), im: ytThumbOk(x.im) ? x.im : '', p: Math.max(0, +x.p || 0), d: Math.max(0, +x.d || 0), l: !!x.l, w: +x.w || 0 });
        }
        Y.hist = o;
        return o;
    }
    function ytHistSave() { var Y = yt(); if (Y.hist) lsSet(YT_HIST, JSON.stringify(Y.hist.slice(0, YT_HIST_MAX))); }
    function ytHistGet(id) { var h = ytHist(), i; for (i = 0; i < h.length; i++) if (h[i].id === id) return h[i]; return null; }
    /** Посмотрели: запись — в начало истории (позиция прежняя, пока плеер не сообщит новую). */
    function ytHistPut(it) {
        var h = ytHist(), old = ytHistGet(it.id), x;
        if (!YT_ID.test(it.id || '')) return null;
        if (old) h.splice(h.indexOf(old), 1);
        x = { id: it.id, t: ytClean(it.t, 140) || it.id, c: ytClean(it.c, 60), im: ytThumbOk(it.im) ? it.im : '', p: old ? old.p : 0, d: old ? old.d : Math.max(0, +it.d || 0), l: !!it.l, w: Date.now() };
        h.unshift(x);
        if (h.length > YT_HIST_MAX) h.length = YT_HIST_MAX;
        ytHistSave();
        return x;
    }
    function ytHistDel(id) { var h = ytHist(), x = ytHistGet(id); if (x) { h.splice(h.indexOf(x), 1); ytHistSave(); } }
    /** Запись, которую можно продолжить: не эфир, посмотрели больше 30 с и меньше 95%. */
    function ytResumeAt(x) { return x && !x.l && x.p > 30 && (!x.d || x.p < x.d * 0.95) ? x.p : 0; }
    function ytQs() { var v = null; try { v = JSON.parse(lsGet(YT_QS) || '[]'); } catch (e) { v = null; } return isArr(v) ? v.filter(function (x) { return typeof x === 'string' && !!x; }).slice(0, 6).map(function (x) { return ytClean(x, 100); }) : []; }
    function ytQsAdd(q) {
        var t = ytClean(q, 100), r;
        if (t.replace(/\s/g, '').length < 2) return;
        r = ytQs().filter(function (x) { return x.toLowerCase() !== t.toLowerCase(); });
        r.unshift(t);
        lsSet(YT_QS, JSON.stringify(r.slice(0, 6)));
    }

    /* --- плашка поверх видео и экрана: только текст --- */
    function ytEm() { var w = window.innerWidth || 0, h = window.innerHeight || 0; return w > 0 && h > 0 ? Math.round(Math.min(w / 120, h / 67.5) * 100) / 100 : 16; }
    function ytSay(text, keep) {
        var Y = yt(), el = Y.sayEl;
        ytCss();
        if (!el) el = Y.sayEl = div('bs-yt-say');
        el.style.fontSize = Math.round(ytEm() * 18) / 10 + 'px';   // 1.8em экрана: 28,8 px при 1920, 19,2 px при 1280
        if (el.textContent !== text) el.textContent = text;
        if (!el.parentNode && document.body) document.body.appendChild(el);
        clearTimeout(Y.sayT); Y.sayT = 0;
        if (!keep) Y.sayT = setTimeout(ytSayHide, 6000);
    }
    function ytSayHide() { var Y = yt(), el = Y.sayEl; clearTimeout(Y.sayT); Y.sayT = 0; if (el && el.parentNode) el.parentNode.removeChild(el); }

    /* --- перевод: голос (WebAudio) --- */
    function ytVideo() { try { return Lampa.PlayerVideo.video(); } catch (e) { return null; } }
    function ytBus() {
        var Y = yt(), gain, lim;
        if (Y.bus) return Y.bus;
        try {
            gain = Y.ac.createGain(); lim = Y.ac.createDynamicsCompressor();
            gain.gain.value = ytGain();
            lim.threshold.value = -6; lim.knee.value = 6; lim.ratio.value = 12; lim.attack.value = 0.003; lim.release.value = 0.15;
            gain.connect(lim); lim.connect(Y.ac.destination);
            Y.bus = gain; Y.busGain = gain;
        } catch (e) { Y.bus = Y.ac.destination; Y.busGain = null; }
        return Y.bus;
    }
    /** Оригинал тише, пока говорит перевод: 10% или 30%; «не приглушать» — не трогаем. */
    function ytDuck(s) {
        var mode = ytDuckMode(), v, lv, org;
        if (s.duck || mode === 'off') return;
        v = ytVideo(); if (!v) return;
        // мост YouTube ядра громкость только принимает (volume без чтения) — прежняя громкость из настройки плеера
        org = typeof v.volume === 'number' ? v.volume : s.link ? ytPlayerVol() : null;
        if (org === null) return;                                   // плеер Samsung (AVPlay): громкости у него нет
        lv = mode === '30' ? 0.3 : 0.1;
        try { s.duck = { original: org, level: lv }; v.volume = lv; } catch (e) { s.duck = null; }
        if (!s.link) { try { if (Lampa.PlayerVideo.volume) Lampa.PlayerVideo.volume(lv); } catch (e2) {} }   // по ссылке — не пишем в настройку плеера
    }
    function ytPlayerVol() { var v = NaN; try { v = parseFloat(Lampa.Storage.get('player_volume', '1')); } catch (e) {} return v >= 0 && v <= 1 ? v : 1; }
    function ytUnduck(s) {
        var d = s.duck, v;
        clearTimeout(s.duckTimer); s.duckTimer = 0; clearTimeout(s.duckIn); s.duckIn = 0;
        if (!d) return;
        s.duck = null; v = ytVideo();
        try { if (v) v.volume = d.original; } catch (e) {}
        if (!s.link) { try { if (Lampa.PlayerVideo.volume) Lampa.PlayerVideo.volume(d.original); } catch (e2) {} }
    }
    /** Пауза видео: очередь голоса не выбрасываем (в ней до YT_LEAD секунд уже готового перевода), а останавливаем
     *  звуковой контекст; видео пошло — голос продолжает с того же места. Нет suspend — как раньше, очередь сбрасываем. */
    function ytHold(s, on) {
        var ac = yt().ac;
        if (on) {
            if (s.held) return;                                     // suspend и resume — не сразу: по state не судим
            if (ac && ac.suspend && ac.state !== 'closed') { try { ac.suspend(); s.held = true; ytUnduck(s); return; } catch (e) {} }
            ytVoiceOff(s); return;
        }
        if (!s.held) return;
        s.held = false;
        try { if (ac && ac.resume) ac.resume(); } catch (e2) {}
        if (s.voices.length) ytDuck(s);
    }
    function ytVoiceOff(s) {
        var l = s.voices, i;
        s.voices = []; s.voiceEnd = 0;
        for (i = 0; i < l.length; i++) { l[i].onended = null; try { l[i].stop(); } catch (e) {} try { l[i].disconnect(); } catch (e2) {} }
        ytUnduck(s);
    }
    /** Кусок голоса перевода (PCM 24 кГц): ставим встык за предыдущим; отстали — чуть быстрее, сильно отстали — с чистого листа. */
    function ytVoiceIn(s, pcm) {
        var Y = yt(), ac = Y.ac, now, backlog, speed, ab, out, i, node, at, buf;
        if (Y.ses !== s || !ac || !pcm.length) return;
        if ((s.pausedNow && !s.held) || ac.state === 'closed') return;   // пауза: очередь стоит (контекст приостановлен), голос копим
        now = ac.currentTime; backlog = s.voiceEnd - now;
        buf = ytBufOf(s);
        if (backlog > buf + 15) { ytVoiceOff(s); backlog = 0; }
        // очередь опустела, хотя голос шёл (не начало и не перемотка): связь не успевает — в «авто» запас больше
        if (backlog <= 0 && s.voiceEnd > 0 && !s.pausedNow) {
            s.dry = (s.dry || 0) + 1;
            if (s.bufAuto && buf < YT_BUF_MAX) { buf = s.buf = Math.min(YT_BUF_MAX, buf + 2); log('yt: голос прервался — запас ' + buf + ' с'); }
        }
        // запас держим около buf: накопилось лишнее — чуть быстрее (иначе голос отстаёт от картинки), запас тает — чуть медленнее
        speed = backlog > buf + 6 ? 1.2 : backlog > buf + 3 ? 1.1 : backlog > buf + 1 ? 1.05 : backlog > 0 && backlog < buf / 2 ? 0.94 : 1;
        try {
            ab = ac.createBuffer(1, pcm.length, 24000); out = ab.getChannelData(0);
            for (i = 0; i < pcm.length; i++) out[i] = pcm[i] / 32768;
            node = ac.createBufferSource(); node.buffer = ab; node.connect(ytBus());
            at = backlog > 0 ? s.voiceEnd : now + buf;           // очередь пуста (начало, после перемотки, обрыв) — сначала копим запас
            node.playbackRate.value = speed; node.start(at);
            s.voiceEnd = at + ab.duration / speed; s.voiceSeconds += ab.duration;
            s.voices.push(node);
            node.onended = function () { var k = s.voices.indexOf(node); if (k >= 0) s.voices.splice(k, 1); try { node.disconnect(); } catch (e) {} };
            // оригинал приглушаем, когда голос зазвучит, а не когда пришёл; таймер один — куски идут каждые 0,25 с
            if (s.duck || s.duckIn) { if (s.duck) ytDuck(s); }
            else if (at - now > 0.5) s.duckIn = setTimeout(function () { s.duckIn = 0; if (yt().ses === s && s.voices.length && !s.pausedNow) ytDuck(s); }, (at - now) * 1000);
            else ytDuck(s);
            clearTimeout(s.duckTimer);
            s.duckTimer = setTimeout(function () { if (yt().ses === s) ytUnduck(s); }, (s.voiceEnd - now) * 1000 + 6000);
            if (!s.played) { s.played = 1; ytSay('Перевод идёт: ' + YT_LANG_NAME[s.language] + '. Настройки — кнопка «Перевод» в плеере (на пульте: зелёная — выключить, жёлтая — язык).'); }
        } catch (e) { log('yt: голос', e && e.message); }
    }

    /* --- перевод: Gemini Live Translate (WebSocket) --- */
    function ytSockOff(s) {
        var ws = s.socket;
        s.socket = null; s.ready = false; s.sleep = false;
        clearTimeout(s.retryT); clearTimeout(s.setupT); s.retryT = s.setupT = 0;
        if (ws) { ws.onopen = ws.onclose = ws.onerror = ws.onmessage = null; try { ws.close(); } catch (e) {} }
    }
    /** Связь оборвалась (не отказ Google): та же модель и голос, паузы 0–1–2–4–8–15 с, до минуты; потом — стоп. */
    function ytRetry(s) {
        var now = Date.now(), wait;
        if (yt().ses !== s || !s.translating) return;
        ytSockOff(s);
        if (s.readyAt && now - s.readyAt > 30000) s.retryN = 0;      // до обрыва работало — считаем заново
        s.readyAt = 0;
        if (s.retryN >= 8) { ytFail(s, 'Связь с Google прервана.'); return; }
        wait = YT_RETRY[Math.min(s.retryN, YT_RETRY.length - 1)]; s.retryN++;
        if (!wait) { ytConnect(s); return; }
        ytSay('Перевод: связь прервалась, подключаемся снова…', true);
        s.retryT = setTimeout(function () { s.retryT = 0; if (yt().ses === s && s.translating) ytConnect(s); }, wait);
    }
    /** Видео на паузе, а связь закрылась: Google сам рвёт сеанс через 120 с без звука от нас (код 1008, без goAway).
     *  Не переподключаемся по кругу, пока видео стоит, — поднимем связь, когда оно пойдёт (ytTick). */
    function ytSleep(s) { ytSockOff(s); s.sleep = true; s.retryN = 0; log('yt: пауза — связь с Gemini отпущена'); }
    function ytFail(s, text) { log('yt: перевод остановлен', text); ytTransOff(s, text); }
    function ytConnect(s) {
        var key = ytKeyGet(), now = Date.now(), ws, ready = false, voice = s.voiceOff ? '' : ytVoice();
        if (!key) { ytSay('Перевод не подключён. Откройте «YouTube» и нажмите «Перевод» вверху.'); return; }
        ytSockOff(s);
        s.reconnects = s.reconnects.filter(function (t) { return now - t < 60000; });
        if (s.reconnects.length >= 12) { ytFail(s, 'Связь с Google прервана.'); return; }
        s.reconnects.push(now);
        try { ws = new WebSocket('wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent?key=' + encodeURIComponent(key)); }
        catch (e) { ytFail(s, 'Не удалось открыть соединение с Google.'); return; }
        s.socket = ws; ws.binaryType = 'arraybuffer';
        s.setupT = setTimeout(function () { s.setupT = 0; if (s.socket === ws && !ready) { log('yt: Gemini не ответил'); ytRetry(s); } }, 12000);
        /** Соединение не поднялось: сначала без выбранного голоса (его могли не принять), потом следующая модель. */
        function next() {
            if (voice) { s.voiceOff = true; s.reconnects.pop(); ytConnect(s); return true; }
            if (s.modelIndex < YT_MODELS.length - 1) { s.modelIndex++; s.voiceOff = false; s.reconnects.pop(); ytConnect(s); return true; }
            return false;
        }
        ws.onopen = function () {
            var gc = { responseModalities: ['AUDIO'], translationConfig: { targetLanguageCode: s.language, echoTargetLanguage: false } };
            if (s.socket !== ws) return;
            if (voice) gc.speechConfig = { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } };
            try { ws.send(JSON.stringify({ setup: { model: YT_MODELS[s.modelIndex], generationConfig: gc } })); } catch (e) {}
        };
        ws.onerror = ws.onclose = function (ev) {
            var why = ev && typeof ev.reason === 'string' ? ev.reason.slice(0, 300) : '', code = ev && +ev.code || 0, said;
            if (s.socket !== ws) return;
            said = !!why || code === 1007 || code === 1008 || code === 1011;      // закрыл сам Google, а не сеть
            log('yt: соединение закрыто', (ev && ev.code) + ' ' + ytClean(why, 120));
            if (/quota|exceeded|resource.?exhausted|billing/i.test(why)) return ytFail(s, 'Google ограничил квоту. Проверьте проект в Google AI Studio.');
            if (/api.?key|unauthenticated|not valid/i.test(why)) return ytFail(s, 'Google не принял ключ Gemini.');
            if (/permission|denied|not allowed|unsupported.*location/i.test(why)) return ytFail(s, 'Google не разрешил доступ к модели перевода.');
            if (ready && s.pausedNow) { ytSleep(s); return; }
            if (ready || !said) { ytRetry(s); return; }
            if (next()) return;
            ytFail(s, 'Связь с Google прервана.' + (why ? ' Ответ: ' + ytClean(why, 120) : ''));
        };
        ws.onmessage = function (event) {
            var m, sc, parts, i, d, raw, bytes, j, msg;
            if (s.socket !== ws) return;
            try {
                m = JSON.parse(typeof event.data === 'string' ? event.data : new TextDecoder().decode(event.data));
                if (m.error) {
                    msg = ytClean(m.error.message || m.error.status || 'ошибка', 140);
                    if (!ready && voice && /voice/i.test(msg) && next()) return;
                    ytFail(s, 'Google: ' + msg); return;
                }
                if (m.goAway && ready) { if (s.pausedNow) ytSleep(s); else ytConnect(s); return; }
                if (m.setupComplete && !ready) {
                    ready = true; s.ready = true; s.readyAt = Date.now(); s.streamPos = null;
                    clearTimeout(s.setupT); s.setupT = 0;
                    log('yt: Gemini готов', YT_MODELS[s.modelIndex] + ' ' + s.language);
                    if (!s.played) ytSay('Перевод подключён: ' + YT_LANG_NAME[s.language] + '. Голос начнётся через несколько секунд — копим запас, чтобы он не прерывался.');
                }
                sc = m.serverContent; parts = (sc && sc.modelTurn && sc.modelTurn.parts) || [];
                for (i = 0; i < parts.length; i++) {
                    d = parts[i].inlineData;
                    if (!d || typeof d.data !== 'string' || !/^audio\/pcm/i.test(d.mimeType || '') || d.data.length > 1280000) continue;
                    raw = atob(d.data); if (!raw.length || raw.length % 2) continue;
                    bytes = new Uint8Array(raw.length);
                    for (j = 0; j < raw.length; j++) bytes[j] = raw.charCodeAt(j);
                    s.received++;
                    ytVoiceIn(s, new Int16Array(bytes.buffer));
                }
            } catch (e) { /* один плохой кадр не должен рвать сеанс */ }
        };
    }
    function ytSendPcm(s, pcm) {
        var bytes = new Uint8Array(pcm.buffer), i;
        for (i = 0; i < bytes.length; i += 3200) {                  // 3200 байт = 0,1 с (16 кГц, 16 бит, моно)
            s.socket.send(JSON.stringify({ realtimeInput: { audio: { mimeType: 'audio/pcm;rate=16000', data: btoa(String.fromCharCode.apply(null, bytes.subarray(i, i + 3200))) } } }));
        }
    }

    /* --- перевод: звук ролика (отдельная дорожка HLS) --- */
    function ytListLoad(s, cb) {
        if (s.listH) return;
        s.listH = ytXhr('GET', s.audioUrl, null, '', YT_NET_MS, function (err, text) {
            var list;
            s.listH = null; s.listAt = Date.now();
            if (yt().ses !== s) return;
            if (err) { s.listErrors++; if (cb) cb(err); return; }
            list = ytPlaylist(text, s.audioUrl);
            if (!list.length) { if (cb) cb('пустой плейлист'); return; }
            s.segs = ytSegTimes(list, s.live, s);
            if (cb) cb(null);
        });
    }
    function ytSegAt(s, t) {
        var i, g;
        for (i = 0; i < s.segs.length; i++) { g = s.segs[i]; if (t >= g.start - 0.001 && t < g.end - 0.001) return g; }
        return null;
    }
    function ytSegLoad(s, seg) {
        var epoch = s.epoch, t0 = Date.now(), ac = yt().ac;
        if (s.loading !== null || (s.next && s.next.seq === seg.seq) || (s.decoded && s.decoded.seq === seg.seq) || !ac) return;
        s.loading = seg.seq;
        function done(item) {
            if (yt().ses !== s || s.epoch !== epoch) return;
            s.loading = null;
            if (item) s.next = item; else { s.skipped++; s.badSeq = seg.seq; }
        }
        s.segH = ytXhr('GET', seg.url, null, 'arraybuffer', YT_NET_MS, function (err, buf) {
            s.segH = null;
            if (yt().ses !== s || s.epoch !== epoch) return;
            if (err || !buf) return done(null);
            s.bytes += buf.byteLength;
            try {
                ac.decodeAudioData(buf, function (ab) {
                    s.decodeMs = Date.now() - t0;
                    done({ seq: seg.seq, start: seg.start, end: Math.min(seg.end, seg.start + ab.duration), segEnd: seg.end, audio: ab });
                }, function () { done(null); });
            } catch (e) { done(null); }
        });
    }
    /** Время плеера на шкале звука. Эфир: плеер начинает примерно за 3 куска до конца списка, дальше идём по его часам. */
    function ytMediaNow(s) {
        var v = ytVideo(), t, last;
        if (!v) return null;
        t = +v.currentTime || 0;
        if (!s.live) return t;
        if (s.liveAnchor == null) {
            if (!s.segs.length || t <= 0) return null;
            last = s.segs[s.segs.length - 1];
            s.liveAnchor = Math.max(0, last.end - 3 * s.segDur) - t;
        }
        return s.liveAnchor + t;
    }
    function ytPumpReset(s) { s.streamPos = null; s.decoded = null; s.next = null; s.epoch++; s.loading = null; if (s.segH) { s.segH.stop(); s.segH = null; } }
    /** Встать на время плеера. Кусок под этим временем уже готов или качается — оставляем его (иначе медленная
     *  загрузка перезапускалась бы каждую секунду и перевод не начался бы никогда); нет — с чистого листа.
     *  Перемотка (прыжок больше 6 с) — старый голос замолкает. */
    function ytPumpTo(s, now) {
        var p = Math.max(now - 0.2, 0), seg = ytSegAt(s, p), q = seg ? seg.seq : null, prev = s.streamPos;
        if (s.jumped) { s.jumped = false; if (prev != null) { log('yt: перемотка — голос заново', Math.round(now)); ytVoiceOff(s); ytHold(s, false); } }   // отставание подачи голос не сбрасывает
        if (q !== null && ((s.decoded && s.decoded.seq === q) || (s.next && s.next.seq === q) || s.loading === q)) {
            if (s.decoded && s.decoded.seq !== q) s.decoded = null;
            s.streamPos = p; return;
        }
        ytPumpReset(s); s.streamPos = p;
    }
    /** Отправка звука в Gemini с опережением YT_LEAD: за один шаг — не больше 1,2 с звука кусками по YT_CHUNK. */
    function ytPump(s) {
        var now, target, room, budget = 1.2, d, seg, from, to, count, audio, rate, step, width, channels, pcm, c, i, k, j, pos, val, used, p, nx;
        if (yt().ses !== s || !s.translating || !s.ready || !s.socket || s.socket.readyState !== 1 || s.pausedNow) return;
        now = ytMediaNow(s); if (now == null) return;
        if (s.live && s.segs.length) {                              // эфир: впереди плеера звука столько, сколько эфир успел отдать
            room = Math.max(1, Math.floor((s.segs[s.segs.length - 1].end - now - 1 - YT_ANS) * 2) / 2);
            if (ytBufOf(s) > room) { s.buf = room; log('yt: эфир — запас ' + room + ' с'); }
        }
        target = now + ytLeadOf(s);
        if (s.jumped || s.streamPos == null || s.streamPos < now - 1 || s.streamPos > target + 6) ytPumpTo(s, now);   // начало, перемотка, отставание
        while (budget > 0 && s.streamPos < target) {
            d = s.decoded;
            if (!d || s.streamPos >= d.end - 1 / 16000 || s.streamPos < d.start - 0.05) {
                // звук куска после декодирования бывает короче, чем в плейлисте: идём к началу следующего куска,
                // иначе подача застревала на этом месте на несколько секунд (на ТВ — каждые 10–15 с)
                if (d && s.streamPos >= d.end - 1 / 16000 && d.segEnd > s.streamPos) s.streamPos = d.segEnd;
                s.decoded = null;
                if (s.next && s.streamPos >= s.next.start - 0.05 && s.streamPos < s.next.end) { s.decoded = s.next; s.next = null; continue; }
                seg = ytSegAt(s, s.streamPos);
                if (!seg) { if (s.live && Date.now() - s.listAt > 2500) ytListLoad(s); return; }
                if (s.badSeq === seg.seq) { s.streamPos = seg.end; s.badSeq = null; continue; }
                if (s.next && s.next.seq !== seg.seq) s.next = null;
                ytSegLoad(s, seg); return;
            }
            from = Math.max(s.streamPos, d.start); to = Math.min(from + YT_CHUNK, d.end, target);
            count = Math.floor((to - from) * 16000);
            if (count <= 0) { if (to >= d.end - 1 / 16000) { s.streamPos = d.end; s.decoded = null; continue; } return; }
            audio = d.audio; rate = audio.sampleRate; step = rate / 16000; width = Math.max(1, Math.round(step));
            channels = []; pcm = new Int16Array(count);
            for (c = 0; c < audio.numberOfChannels; c++) channels.push(audio.getChannelData(c));
            for (i = 0; i < count; i++) {
                pos = Math.floor((from - d.start) * rate + i * step); val = 0; used = 0;
                for (k = 0; k < width; k++) {
                    p = pos + k; if (p >= audio.length) break;
                    for (j = 0; j < channels.length; j++) val += channels[j][p];
                    used += channels.length;
                }
                pcm[i] = used ? Math.round(Math.max(-1, Math.min(1, val / used)) * 32767) : 0;
            }
            try { ytSendPcm(s, pcm); } catch (e) { log('yt: отправка', e && e.message); return; }
            s.sent++; s.sentSeconds += count / 16000; s.streamPos = from + count / 16000; budget -= count / 16000;
        }
        if (s.decoded && !s.next && s.loading === null && s.decoded.end - s.streamPos < 4) {   // следующий кусок — заранее
            nx = ytSegAt(s, s.decoded.end + 0.01);
            if (nx) ytSegLoad(s, nx); else if (s.live && Date.now() - s.listAt > 2500) ytListLoad(s);
        }
    }
    /** 5 раз в секунду: пауза (время плеера не идёт) — голос молчит; позиция — в историю; расход — в память. */
    function ytTick(s) {
        var v, t, nowMs = Date.now(), paused, dur;
        if (yt().ses !== s) return;
        v = ytVideo();
        if (!v) { if (nowMs - s.created > 15000) ytEnd('Плеер закрыт.'); return; }
        t = +v.currentTime || 0;
        if (s.lastT >= 0 && Math.abs(t - s.lastT) > 2) s.jumped = true;   // перемотка: время плеера прыгнуло
        if (t !== s.lastT) { s.lastT = t; s.lastTAt = nowMs; }
        paused = s.link ? ylPaused(s, v, nowMs) : nowMs - s.lastTAt > 900;
        if (paused !== s.pausedNow) {
            s.pausedNow = paused;
            if (s.translating) { if (s.link) ylHold(s, paused); else ytHold(s, paused); }
            if (!paused && s.sleep && s.translating) { ytSay('Перевод: подключаемся снова…', true); ytConnect(s); }   // после долгой паузы
        }
        if (s.resume && !paused && t > 0) ytResume(s, t);            // «Продолжить просмотр»: видео пошло — на своё место, один раз
        if (!s.live && t > 0 && nowMs - s.histAt > 5000) {
            s.histAt = nowMs; dur = +v.duration;
            if (s.rec) { s.rec.p = Math.round(t); if (dur > 0 && isFinite(dur)) s.rec.d = Math.round(dur); s.histDirty = true; }
        }
        if (nowMs - s.saveAt > 15000) ytSesSave(s);
        if (s.live && s.audioUrl && nowMs - s.listAt > 4000) ytListLoad(s);
        if (s.live && s.liveAnchor == null && !paused && t > 0) ytMediaNow(s);   // привязка эфира — сразу, пока плеер у края
        // плеер сам возвращает громкость (смена качества, буферизация) — пока голос звучит, держим приглушение
        if (s.duck && !s.held && typeof v.volume === 'number' && Math.abs(v.volume - s.duck.level) > 0.01) { try { v.volume = s.duck.level; } catch (e) {} }
        if (s.translating) { if (s.link) ylTick(s, v); else ytPump(s); }
    }
    function ytResume(s, t) {
        var to = s.resume;
        s.resume = 0;
        if (to > t + 10) { try { if (fn(Lampa.PlayerVideo, 'to')) Lampa.PlayerVideo.to(to); } catch (e) {} }
    }
    function ytSesSave(s) {
        s.saveAt = Date.now();
        if (s.histDirty) { s.histDirty = false; ytHistSave(); }
        ytUseAdd(s.sentSeconds - s.useIn, s.voiceSeconds - s.useOut);
        s.useIn = s.sentSeconds; s.useOut = s.voiceSeconds;
        if (s.lk) ylUseSave(s);
    }

    /* --- перевод: управление --- */
    function ytTransOn(s) {
        var Y = yt(), AC;
        if (s && s.link) return ylOn(s);                           // по ссылке — 77-youtube-link.js
        if (!s || s.translating) return;
        if (!s.audioUrl) { ytSay(s.audioWait ? 'Звуковая дорожка ещё загружается — попробуйте через пару секунд.' : 'У этого видео нет отдельной звуковой дорожки — перевод недоступен.'); return; }
        if (!ytHasKey()) { ytSay('Перевод не подключён. Откройте «YouTube» и нажмите «Перевод» вверху.'); return; }
        try {
            AC = window.AudioContext || window.webkitAudioContext;
            if (!Y.ac) { Y.ac = new AC(); Y.bus = null; Y.busGain = null; }
            if (Y.ac.resume) Y.ac.resume();
        } catch (e) { ytSay('Звук перевода на этом телевизоре недоступен.'); return; }
        s.translating = true; s.language = ytLang(); s.modelIndex = 0; s.voiceOff = false; s.reconnects = []; s.retryN = 0; s.readyAt = 0; s.played = 0;
        s.bufAuto = ytBufMode() === 'auto'; s.buf = s.bufAuto ? YT_VBUF : +ytBufMode(); s.dry = 0;
        ytSay('Перевод: подключаемся…', true);
        ytConnect(s);
    }
    function ytTransOff(s, text) {
        if (!s) return;
        if (s.link) return ylOff(s, text);
        s.translating = false; s.held = false; ytSockOff(s); ytVoiceOff(s);
        ytPumpReset(s);
        ytSay(text || 'Перевод выключен. Включить — кнопка «Перевод» в плеере или зелёная на пульте.');
    }
    /** Язык, голос сменили на ходу — переподключиться с новыми. */
    function ytTransRestart(s, text) {
        if (s && s.link) return ylRestart(s, text);
        if (!s || !s.translating) { if (text) ytSay(text); return; }
        ytVoiceOff(s); s.language = ytLang(); s.played = 0; s.reconnects = []; s.voiceOff = false; s.modelIndex = 0;
        ytSay(text + '…', true);
        ytConnect(s);
    }
    /** Конец сеанса: всё остановить и отпустить — таймер, запросы, соединение, голос, громкость, слушатели, звуковой контекст. */
    function ytEnd(text) {
        var Y = yt(), s = Y.ses, ac = Y.ac;
        Y.menu = false;                                             // ядро закрывает Select без onBack
        if (!s) return;
        Y.ses = null;
        clearInterval(s.timer); clearTimeout(Y.menuT); Y.menuT = 0;
        if (s.masterH) s.masterH.stop();
        if (s.listH) s.listH.stop();
        if (s.segH) s.segH.stop();
        s.masterH = s.listH = s.segH = null;
        ytSockOff(s); ytVoiceOff(s);
        s.decoded = null; s.next = null; s.segs = [];
        ytSesSave(s); ytHistSave();
        ylEnd(s);
        try { window.removeEventListener('keydown', ytKey, true); } catch (e) {}
        try { Lampa.Player.listener.remove('destroy', ytOnDestroy); } catch (e2) {}
        ytPanelOff();
        Y.ac = null; Y.bus = null; Y.busGain = null;
        ytInnerOff();
        if (ac) { try { ac.close(); } catch (e3) {} }
        if (text) ytSay(text); else ytSayHide();
        log('yt: сеанс закрыт', text || '');
        if (Y.screen) Y.screen.refresh();
    }
    function ytOnDestroy() { ytEnd(); }
    /** Кнопка «Перевод» в панели плеера — пока идёт наше видео: настройки и включение без цветных кнопок пульта. */
    function ytPanelOff() {
        var l, i;
        try { l = document.querySelectorAll('.bs-btn-yt'); for (i = l.length - 1; i >= 0; i--) if (l[i].parentNode && l[i].parentNode.parentNode) l[i].parentNode.parentNode.removeChild(l[i].parentNode); } catch (e) {}
    }
    function ytPanelOn() {
        var p, box, wrap, btn;
        try {
            if (!window.$ || !Lampa.PlayerPanel || !fn(Lampa.PlayerPanel, 'render')) return;
            p = Lampa.PlayerPanel.render(); p = p && p[0] ? p[0] : p;
            box = p && p.querySelector ? p.querySelector('.player-panel__right') : null;
            if (!box || box.querySelector('.bs-btn-yt')) return;
            wrap = document.createElement('div'); wrap.className = 'player-panel__box-buttons';
            btn = document.createElement('div'); btn.className = 'button selector bs-panel-btn bs-btn-yt';
            btn.style.cssText = 'padding:0 .8em;width:auto;font-size:1.1em';   // ≥24 px при 1920
            btn.textContent = 'Перевод';
            wrap.appendChild(btn); box.insertBefore(wrap, box.firstChild);
            window.$(btn).on('hover:enter', function () { if (yt().ses) ytMenu(false); });
        } catch (e) { log('yt: кнопка плеера', e && e.message); }
    }
    function ytSession(info, card, o) {
        var Y = yt(), s;
        ytEnd();
        s = { created: Date.now(), id: card.id, live: !!info.live, link: !!info.link, lk: null, hls: info.hls, audioUrl: '', audioWait: true, segs: [], seq0: null, segDur: 5, liveAnchor: null,
            listAt: 0, listErrors: 0, listH: null, segH: null, masterH: null, translating: false, ready: false, socket: null, reconnects: [], modelIndex: 0, voiceOff: false, language: ytLang(),
            streamPos: null, decoded: null, next: null, loading: null, epoch: 0, badSeq: null, sent: 0, sentSeconds: 0, received: 0, skipped: 0, bytes: 0, decodeMs: 0,
            voices: [], voiceEnd: 0, voiceSeconds: 0, played: 0, duck: null, duckTimer: 0, lastT: -1, lastTAt: Date.now(), pausedNow: false,
            resume: info.live ? 0 : +o.pos || 0, rec: o.rec || null, histAt: Date.now(), histDirty: false, saveAt: Date.now(), useIn: 0, useOut: 0, timer: 0 };
        Y.ses = s;
        try { window.addEventListener('keydown', ytKey, true); } catch (e) {}
        try { Lampa.Player.listener.follow('destroy', ytOnDestroy); } catch (e2) {}
        ytPanelOn();
        s.timer = setInterval(function () { ytTick(s); }, 200);
        if (s.link) {                                               // по ссылке: потока и звуковой дорожки нет — сразу перевод
            s.audioWait = false;
            if (ytHasKey() && ytAuto()) ytTransOn(s);
            else if (ytHasKey() && !s.live) ytSay('Видео идёт без перевода. Включить — кнопка «Перевод» в плеере или зелёная на пульте.');
            return s;
        }
        function onMaster(err, master) {
            s.masterH = null;
            if (yt().ses !== s) return;
            s.audioWait = false;
            if (!err) s.audioUrl = ytAudioUri(master, info.hls);
            if (err || !s.audioUrl) { if (ytHasKey() && ytAuto()) ytSay(err ? 'Не удалось прочитать поток — видео идёт без перевода.' : 'У этого видео нет отдельной звуковой дорожки — перевод недоступен.'); return; }
            s.audioWait = true;
            ytListLoad(s, function (e) {
                s.audioWait = false;
                if (e) { s.audioUrl = ''; if (ytHasKey() && ytAuto()) ytSay('Звуковая дорожка недоступна — видео идёт без перевода.'); return; }
                if (ytHasKey() && ytAuto()) ytTransOn(s);
                else if (ytHasKey()) ytSay('Видео идёт без перевода. Включить — кнопка «Перевод» в плеере или зелёная на пульте.');
            });
        }
        if (typeof info.master === 'string') onMaster('', info.master);          // плейлист уже прочитан при запуске
        else s.masterH = ytXhr('GET', info.hls, null, '', YT_NET_MS, onMaster);
        return s;
    }
    /** ОК на карточке: поток → плеер Lampa → сеанс перевода. Новое нажатие отменяет прежний запрос. */
    function ytPlay(card, o) {
        var Y = yt(), id = card && card.id, my;
        o = o || {};
        if (!YT_ID.test(id || '') || !ytAvail()) return;
        ytPlayCancel();
        if (ytMode() === 'link') return ytPlayLink(card, o);
        my = Y.opening = { dead: false, h: null };
        ytSay('YouTube: получаем видео…', true);
        my.h = ytStream(id, function (err, info) {
            if (my.dead || Y.opening !== my) return;
            if (err) { Y.opening = null; ytSay(err); return; }
            // главный плейлист нужен и плееру (свой список качеств), и переводу (звуковая дорожка) — берём один раз
            my.h = ytXhr('GET', info.hls, null, '', YT_NET_MS, function (e2, master) {
                var url = info.hls, pick = '', data;
                if (my.dead || Y.opening !== my) return;
                Y.opening = null;
                ytSayHide();
                ytEnd();                                               // прежний сеанс закрываем до подмены плеера
                if (!e2 && typeof master === 'string') {
                    info.master = master;
                    if (ytInnerCan()) pick = ytMasterPick(master, info.hls, lsGet(YT_Q) !== 'auto');
                }
                data = { url: url, title: card.t || info.title, bs_yt: id };
                if (pick && ytInnerOn()) {
                    try { Y.blob = URL.createObjectURL(new Blob([pick], { type: 'application/vnd.apple.mpegurl' })); data.url = Y.blob + '#.m3u8'; data.hls_type = 'hlsjs'; }
                    catch (e3) { ytInnerOff(); data.url = url; }
                }
                try {
                    Lampa.Player.play(data);
                    if (fn(Lampa.Player, 'playlist')) Lampa.Player.playlist([]);
                } catch (e) { ytInnerOff(); log('yt: плеер', e && e.message); ytSay('Не удалось включить видео'); return; }
                o.rec = ytHistPut({ id: id, t: card.t || info.title, c: card.c || info.channel, im: card.im, d: card.d, l: info.live });
                ytSession(info, card, o);
            });
        });
    }
    /** По ссылке: видео играет плеер YouTube ядра (мост youtube.html, как «Караоке»); потока у нас нет, youtubei/v1/player
     *  не спрашиваем. Эфир узнаём по карточке (значок LIVE) или по истории. */
    function ytPlayLink(card, o) {
        var id = card.id, data = { url: 'https://www.youtube.com/watch?v=' + id, youtube: true, title: card.t || id, bs_yt: id };
        ytSayHide();
        ytEnd();
        try {
            Lampa.Player.play(data);
            if (fn(Lampa.Player, 'playlist')) Lampa.Player.playlist([]);
        } catch (e) { log('yt: плеер', e && e.message); ytSay('Не удалось включить видео'); return; }
        o.rec = ytHistPut({ id: id, t: card.t, c: card.c, im: card.im, d: card.d, l: !!card.l });
        ytSession({ link: true, live: !!card.l }, card, o);
    }
    function ytPlayCancel() { var Y = yt(), p = Y.opening; Y.opening = null; if (p) { p.dead = true; if (p.h) p.h.stop(); ytSayHide(); } }
    /** Цветные кнопки, пока идёт наше видео: зелёная — перевод вкл/выкл, жёлтая — язык, красная — стоп, синяя — настройки. */
    function ytKey(e) {
        var Y = yt(), s = Y.ses, c = e && e.keyCode, open = false;
        if (!s || !e || (c !== 403 && c !== 404 && c !== 405 && c !== 406)) return;
        try { open = !!Lampa.Player.opened(); } catch (x) { open = false; }
        if (!open) return;
        try { e.preventDefault(); e.stopImmediatePropagation(); } catch (x2) {}
        if (e.repeat) return;                                       // удержание кнопки — не наше и не чужое
        if (Y.menu) return;                                         // открыты настройки перевода — там выбирают пультом
        if (c === 404) { if (s.translating) ytTransOff(s); else ytTransOn(s); }
        else if (c === 403) { if (s.translating) ytTransOff(s, 'Перевод остановлен. Включить — кнопка «Перевод» в плеере или зелёная на пульте.'); }
        else if (c === 405) { ytNext(YT_LANG, YT_LANGS, ytLang()); ytTransRestart(s, 'Язык перевода: ' + YT_LANG_NAME[ytLang()]); }
        else ytMenu(false);
    }
    /** Настройки перевода (синяя кнопка в плеере, «Перевод» на экране): ОК на строке — следующее значение. Подписи — свои
     *  постоянные строки (в Lampa.Select они идут как HTML — чужого текста здесь нет). */
    function ytMenu(full, onPair, at) {
        var Y = yt(), prev = 'content', items = [], s = Y.ses, has = ytHasKey(), i, link = s ? !!s.link : ytMode() === 'link';
        try { prev = Lampa.Controller.enabled().name || 'content'; } catch (e) {}
        if (prev === 'select') return;
        function back() {
            var b;
            Y.menu = false;
            try { Lampa.Controller.toggle(prev); } catch (e) {}
            try { b = prev === 'player_panel' ? document.querySelector('.bs-btn-yt') : null; if (b) Lampa.Controller.collectionFocus(b, Lampa.PlayerPanel.render()); } catch (e2) {}
        }
        function again(v) { back(); clearTimeout(Y.menuT); Y.menuT = setTimeout(function () { Y.menuT = 0; ytMenu(full, onPair, v); }, 60); }
        if (at !== 'forget') Y.forgetAsk = false;
        if (s && !full) items.push({ title: !has ? 'Перевод не подключён — раздел «YouTube», кнопка «Перевод»' : s.translating ? 'Перевод: включён — выключить' : 'Перевод: выключен — включить', v: 'on' });
        items.push({ title: 'Язык перевода: ' + YT_LANG_NAME[ytLang()], v: 'lang' });
        items.push({ title: 'Голос: ' + (ytVoice() || 'обычный'), v: 'voice' });
        items.push({ title: 'Громкость перевода: ' + ytOpt(YT_GAIN, YT_GAINS, '200') + '%', v: 'gain' });
        if (!link) items.push({ title: 'Запас голоса (плавность): ' + ytBufText(s), v: 'buf' });   // по ссылке запаса нет: фраза ждёт своего времени
        items.push({ title: 'Громкость оригинала во время перевода: ' + YT_DUCK_NAME[ytDuckMode()], v: 'duck' });
        if (!link) items.push({ title: 'Качество видео: ' + (lsGet(YT_Q) === 'auto' ? 'авто (при слабом интернете)' : 'HD') + (s ? ' — со следующего видео' : ''), v: 'q' });   // качество выбирает плеер YouTube
        if (full) {
            items.push({ title: 'Перевод при запуске видео: ' + (ytAuto() ? 'включён' : 'выключен'), v: 'auto' });
            items.push({ title: has ? 'Ключ Gemini подключён — сменить с телефона' : 'Подключить перевод с телефона (QR-код)', v: 'pair' });
            if (has) items.push({ title: Y.forgetAsk ? 'Точно отключить? ОК ещё раз — ключ будет удалён с телевизора' : 'Отключить перевод на этом телевизоре', v: 'forget' });
        }
        for (i = 0; i < items.length; i++) if (items[i].v === at) items[i].selected = true;   // после ОК фокус остаётся на той же строке
        Y.menu = true;
        try {
            Lampa.Select.show({
                title: 'Перевод' + (has ? ' · ' + ytUseText() : ''), items: items, onBack: back,
                onSelect: function (a) {
                    if (a.v === 'on') { if (has) { if (s.translating) ytTransOff(s); else ytTransOn(s); } }
                    else if (a.v === 'lang') { ytNext(YT_LANG, YT_LANGS, ytLang()); if (s) ytTransRestart(s, 'Язык перевода: ' + YT_LANG_NAME[ytLang()]); }
                    else if (a.v === 'voice') { ytNext(YT_VOICE, YT_VOICES, ytVoice()); if (s) ytTransRestart(s, 'Голос перевода: ' + (ytVoice() || 'обычный')); }
                    else if (a.v === 'buf') { ytNext(YT_BUF, YT_BUFS, ytBufMode()); if (s) ytTransRestart(s, 'Запас голоса: ' + ytBufText(null)); }
                    else if (a.v === 'gain') { ytNext(YT_GAIN, YT_GAINS, ytOpt(YT_GAIN, YT_GAINS, '200')); try { if (Y.busGain) Y.busGain.gain.value = ytGain(); } catch (e) {} }
                    else if (a.v === 'duck') { ytNext(YT_DUCK, YT_DUCKS, ytDuckMode()); if (s) ytUnduck(s); }
                    else if (a.v === 'q') lsSet(YT_Q, lsGet(YT_Q) === 'auto' ? 'hd' : 'auto');
                    else if (a.v === 'auto') lsSet(YT_AUTO, ytAuto() ? 'false' : 'true');
                    else if (a.v === 'pair') { back(); if (onPair) onPair(); return; }
                    else if (a.v === 'forget' && !Y.forgetAsk) { Y.forgetAsk = true; return again('forget'); }
                    else if (a.v === 'forget') { Y.forgetAsk = false; try { window.localStorage.removeItem(YT_KEY); } catch (e) {} try { window.localStorage.removeItem(YT_SKIP); } catch (e2) {} if (s && s.translating) ytTransOff(s, 'Перевод отключён.'); }
                    if (Y.screen) Y.screen.chip();
                    again(a.v);
                }
            });
        } catch (e) { Y.menu = false; log('yt: меню', e && e.message); }
    }

    /* --- ключ Gemini с телефона по QR (как в Sunic Voice): ТВ придумывает тему ntfy и секрет, QR ведёт на страницу
     * sunic.stream/voice/pair.html#<тема>.<секрет>; телефон запечатывает ключ секретом и шлёт в тему; ТВ по очереди
     * опрашивает серверы раз в 2,5 с, 15 минут, и открывает сообщение. Шифр — Crypt из bstg.js (BSTelegram.crypt). --- */
    var ytPK = null;                                                  // ключ шифра пары — в замыкании, не в yt().pair
    function ytCrypt() { var B = window.BSTelegram, c = B && B.crypt; return c && fn(c, 'key') && fn(c, 'open') && fn(c, 'secret') && fn(c, 'rnd') ? c : null; }
    function ytPairStop() {
        var Y = yt(), p = Y.pair;
        Y.pair = null; ytPK = null;
        if (p) { clearInterval(p.timer); if (p.h) p.h.stop(); p.h = null; }
    }
    /** cbs: note(текст) — подсказка под QR, done() — ключ сохранён, old() — код устарел. Ответ: адрес для QR или ''. */
    function ytPairStart(cbs) {
        var Y = yt(), C = ytCrypt(), a = 'abcdefghijkmnpqrstuvwxyz23456789', r, topic = 'svoice-', i, secret, p;
        ytPairStop();
        if (!C) return '';
        try {
            r = C.rnd(16); secret = C.secret();
            for (i = 0; i < r.length; i++) topic += a.charAt(r[i] % a.length);
            ytPK = C.key('svoice-pair-v1|' + secret);
            p = Y.pair = { topic: topic, since: {}, ri: 0, until: Date.now() + YT_PAIR_MIN * 60000, h: null, cbs: cbs || {}, timer: 0 };
        } catch (e) { Y.pair = null; ytPK = null; return ''; }
        p.timer = setInterval(ytPairPoll, YT_PAIR_MS);
        ytPairPoll();
        return YT_PAIR_PAGE + '#' + topic + '.' + secret;
    }
    function ytPairPoll() {
        var Y = yt(), my = Y.pair, C = ytCrypt(), relay;
        if (!my || my.h || !C) return;
        if (Date.now() > my.until) { ytPairStop(); if (my.cbs.old) my.cbs.old(); return; }
        relay = YT_RELAYS[my.ri % YT_RELAYS.length]; my.ri++;
        my.h = ytXhr('GET', relay + my.topic + '/json?poll=1&since=' + encodeURIComponent(my.since[relay] || '15m'), null, '', 10000, function (err, text) {
            var lines, i, m, sealed, key, opened;
            my.h = null;
            if (Y.pair !== my || err) return;
            lines = String(text || '').split('\n');
            for (i = 0; i < lines.length && i < 50; i++) {
                m = null; try { m = JSON.parse(lines[i]); } catch (e) { continue; }
                if (!m || m.event !== 'message' || typeof m.message !== 'string' || m.message.length > 4000) continue;
                if (typeof m.id === 'string' && /^[\w-]{1,40}$/.test(m.id)) my.since[relay] = m.id;
                sealed = null; try { sealed = JSON.parse(m.message); } catch (e2) { continue; }
                opened = ytPK ? C.open(ytPK, sealed) : null;                      // чужое или изменённое сообщение — пусто
                if (opened === null || opened === undefined || opened === false || opened === '') continue;
                key = ytKeyFrom(opened);
                if (!key) { if (my.cbs.note) my.cbs.note('Это не похоже на ключ Gemini. Скопируйте ключ из Google AI Studio целиком и отправьте ещё раз.'); continue; }
                if (key === 'other') { if (my.cbs.note) my.cbs.note('Это ключ другого сервиса. Нужен ключ Gemini из Google AI Studio (начинается на AIza…).'); continue; }
                ytKeyPut(key);
                log('yt: ключ Gemini получен');                       // сам ключ и его части в журнал не пишем
                ytPairStop();
                if (my.cbs.done) my.cbs.done();
                return;
            }
        });
    }

    /* --- экран --- */
    function YoutubeScreen(object) {
        var self = this, Y = yt(), html = div('bs-yt'), dead = false, net = { dead: false }, find = null;
        var TABS = [{ id: 'home', name: 'Главная' }, { id: 'live', name: 'Эфиры' }, { id: 'hist', name: 'История' }, { id: 'find', name: 'Поиск' }];
        var N_ROWS = 2, N_COLS = 5, FIND_COLS = 3, FIND_MS = 900;
        var lateT = 0, tab = 'home', tabAt = 0, tabEls = [], chipEl, kbBox, KB = null, kEl = null, mainEl, noteEl, hintEl, slots = [], topics = {}, rows = [], rAt = 0, rOff = 0;
        var area = 'rows', fEl = null, query = '', asked = '', findT = 0, loadT = 0, imgT = 0, keysOn = false;
        var pairEl = null, pairQr = null, pairNote = null, pairBtns = [], pAt = 0, pairBack = 'tabs';
        this.create = function () { try { build(); } catch (e) { log('yt:', e && e.message); } return this.render(); };
        this.render = function (js) { return js ? html : $(html); };
        function flip(el, c, on) { if (!el) return; var has = (' ' + el.className + ' ').indexOf(' ' + c + ' ') >= 0; if (has === !!on) return; el.className = on ? el.className + ' ' + c : (' ' + el.className + ' ').replace(' ' + c + ' ', ' ').replace(/^\s+|\s+$/g, ''); }
        function txt(el, t) { if (el.textContent !== t) el.textContent = t; }
        function alive(el) { return el && document.body.contains(el) ? el : null; }
        function cols() { return tab === 'find' ? FIND_COLS : N_COLS; }
        function build() {
            var top, tb, body, i, hk;
            ytCss();
            html.style.fontSize = ytEm() + 'px';                    // размер — от экрана (1em = ширина / 120), а не от «Размера интерфейса»
            top = div('bs-yt__top', html);
            div('bs-yt__name', top, 'YouTube');
            tb = div('bs-yt__tabs', top);
            for (i = 0; i < TABS.length; i++) tabEls.push(div('bs-yt__tab', tb, TABS[i].name));
            chipEl = div('bs-yt__chip', top);
            body = div('bs-yt__body', html);
            kbBox = div('bs-ss__kb bs-yt__kb', body);
            mainEl = div('bs-yt__main', body);
            noteEl = div('bs-yt__note hide', mainEl);
            for (i = 0; i < N_ROWS; i++) slots.push(slot());
            hintEl = div('bs-yt__hint', html);
            hk = function (cls, t) { var k = div('bs-yt__hk', hintEl); div('bs-yt__dot ' + cls, k); div('bs-yt__hl', k, t); };
            hk('bs-yt__dot--g', 'перевод вкл / выкл'); hk('bs-yt__dot--y', 'язык'); hk('bs-yt__dot--b', 'настройки перевода');
            hintEl.bsT = div('bs-yt__ht', hintEl);
            KB = ssKeyboard(kbBox, {
                label: 'Поиск на YouTube',
                type: function (c) { if (query.length >= Q_MAX) { try { Lampa.Noty.show('В запросе не больше ' + Q_MAX + ' букв'); } catch (e) {} return; } query += c; changed(); },
                del: function () { if (query) { query = query.slice(0, -1); changed(); } },
                clear: function () { if (query) { query = ''; changed(); } },
                heard: function (t) { if (dead || tab !== 'find') return; query = String(t || '').slice(0, Q_MAX); changed(); },
                relaid: function () { if (area === 'kb' && !alive(kEl)) { kEl = KB.first(); paint(); } }
            });
            KB.keys();
            topics.home = topicRows(YT_HOME, false);
            topics.live = topicRows(YT_LIVE, true);
            Y.screen = self;
            setTab('home');
            if (!ytHasKey() && lsGet(YT_SKIP) !== '1') pairOpen();   // первый вход без ключа: «Подключите перевод»
        }
        function slot() {
            var s = div('bs-yt__row hide', mainEl), h = div('bs-yt__rh', s), i, c;
            s.bsT = div('bs-yt__rt', h); s.bsS = div('bs-yt__st hide', h);
            s.bsStrip = div('bs-yt__strip', s); s.bsC = []; s.bsRow = null;
            for (i = 0; i < N_COLS; i++) {
                c = div('bs-yt__c hide', s.bsStrip);
                c.bsImg = document.createElement('img'); c.bsImg.className = 'bs-yt__img'; c.bsImg.setAttribute('alt', ''); c.appendChild(c.bsImg);
                c.bsP = div('bs-yt__pr', c); c.bsT = div('bs-yt__ct', c); c.bsM = div('bs-yt__cm', c); c.bsKey = '';
                s.bsC.push(c);
            }
            placeCards(s);
            return s;
        }
        /** Место ряда и карточки — по номеру в списке, сдвигом; меняем только то, что изменилось. */
        function shift(el, x, y) {
            var k = x + '|' + y, v;
            if (el.bsAt === k) return;
            el.bsAt = k; v = 'translate(' + x + 'em,' + y + 'em)';
            el.style.webkitTransform = v; el.style.transform = v;
        }
        /** Ряд, приехавший с другого края: на нажатии — только место и фокус, содержимое — следующим кадром
         *  (текст с новыми буквами на ТВ раскладывается ~9 мс; вместе с нажатием кадр выходил за 16 мс). */
        function late(s, r) {
            s.bsRow = r || null; s.bsLate = true;
            flip(s, 'bs-yt__row--wait', true);
            if (!lateT) lateT = setTimeout(lateRun, 0);
        }
        function lateRun() {
            var i, s;
            lateT = 0;
            if (dead) return;
            for (i = 0; i < slots.length; i++) { s = slots[i]; if (s.bsLate) { s.bsLate = false; paintSlot(s, s.bsRow); flip(s, 'bs-yt__row--wait', false); } }
            paint();
        }
        function place() { var i; for (i = 0; i < slots.length; i++) shift(slots[i], 0, i * 24.7); }
        function placeCards(s) { var i; for (i = 0; i < s.bsC.length; i++) shift(s.bsC[i], i * 21.76, 0); }
        function topicRows(list, live) { var o = [], i; for (i = 0; i < list.length; i++) o.push({ name: list[i].name, q: list[i].q, live: live, items: [], st: 'idle', at: 0, off: 0 }); return o; }
        function chunkRows(items, n, name, hist) {
            var o = [], i;
            for (i = 0; i < items.length; i += n) o.push({ name: i ? '' : name, q: '', items: items.slice(i, i + n), st: 'ok', at: 0, off: 0, hist: !!hist });
            return o;
        }
        function homeRows() {
            var h = ytHist(), c = [], i;
            for (i = 0; i < h.length && c.length < 10; i++) if (ytResumeAt(h[i])) c.push(h[i]);
            return (c.length ? [{ name: 'Продолжить просмотр', q: '', items: c, st: 'ok', at: 0, off: 0, hist: true, cont: true }] : []).concat(topics.home);
        }
        function findRows() {
            var r = ytQs(), o = [], i;
            if (find && find.rows) return find.rows;
            for (i = 0; i < r.length; i++) o.push({ q: r[i] });
            return o.length ? chunkRows(o, FIND_COLS, 'Недавние запросы') : [];
        }
        function tabRows() { return tab === 'home' ? homeRows() : tab === 'live' ? topics.live : tab === 'hist' ? chunkRows(ytHist(), N_COLS, 'Вы смотрели', true) : findRows(); }
        function noteText() {
            if (rows.length) return '';
            if (tab === 'hist') return 'Здесь появятся видео, которые вы смотрели.';
            if (tab === 'find') return 'Наберите запрос — видео появятся здесь. Можно на русском, английском или узбекском.';
            return '';
        }
        function setTab(id) {
            var i;
            tab = id;
            for (i = 0; i < TABS.length; i++) if (TABS[i].id === id) tabAt = i;
            flip(html, 'bs-yt--find', id === 'find');
            setRows(tabRows(), true);
        }
        /** Новый список рядов: фокус — на прежнем ряду, если он остался (история изменилась, пока смотрели). */
        function setRows(list, reset) {
            var cur = rows[rAt], i;
            rows = list;
            i = reset ? 0 : rows.indexOf(cur);
            rAt = i >= 0 ? i : Math.min(rAt, Math.max(0, rows.length - 1));
            if (!reset && i < 0 && cur && rows[rAt] && rows[rAt].items) {   // ряд собран заново (убрали из истории) — карточка на том же месте
                rows[rAt].at = Math.max(0, Math.min(cur.at || 0, rows[rAt].items.length - 1)); rows[rAt].off = Math.max(0, Math.min(cur.off || 0, rows[rAt].at));
            }
            if (reset) rOff = 0;
            if (rAt < rOff) rOff = rAt; else if (rAt >= rOff + N_ROWS) rOff = rAt - N_ROWS + 1;
            if (rOff > Math.max(0, rows.length - N_ROWS)) rOff = Math.max(0, rows.length - N_ROWS);
            for (i = 0; i < rows.length; i++) clampRow(rows[i]);
            if (area === 'rows' && !rows.length) area = tab === 'find' ? 'kb' : 'tabs';
            paintAll();
            loadSoon(0);
        }
        function clampRow(r) {
            var n = r.items.length, k = cols();
            if (r.at > n - 1) r.at = Math.max(0, n - 1);
            if (r.off > r.at) r.off = r.at;
            if (r.at >= r.off + k) r.off = r.at - k + 1;
            if (r.off > Math.max(0, n - k)) r.off = Math.max(0, n - k);
        }
        function rowState(r) { return r.st === 'load' || r.st === 'idle' ? 'Загружаем…' : r.st === 'err' ? 'Не загрузилось · ОК — повторить' : !r.items.length ? 'Ничего не нашлось' : ''; }
        function paintSlot(s, r) {
            var i, st, n = cols();
            s.bsRow = r || null;
            flip(s, 'hide', !r);
            if (!r) { for (i = 0; i < N_COLS; i++) paintCard(s.bsC[i], null, null); return; }
            st = rowState(r);
            txt(s.bsT, r.name || '');
            flip(s.bsS, 'hide', !st); txt(s.bsS, st);
            for (i = 0; i < N_COLS; i++) paintCard(s.bsC[i], r.st === 'ok' && i < n ? r.items[r.off + i] : null, r);
        }
        /** Карточка: ключ того, что на ней написано; совпал — не трогаем (сдвиг ряда на одну карточку меняет одну). Всё — textContent. */
        function paintCard(c, it, r) {
            var key, pct;
            if (!it) { flip(c, 'hide', true); if (c.bsKey) { c.bsKey = ''; imgSet(c.bsImg, ''); } return; }
            flip(c, 'hide', false);
            key = it.q && !it.id ? 'q' + it.q : it.id + '|' + (r && r.hist ? it.p + '|' + it.d : '');
            if (c.bsKey === key) return;
            c.bsKey = key;
            flip(c, 'bs-yt__c--q', !it.id);
            if (!it.id) { txt(c.bsT, it.q); txt(c.bsM, 'Недавний запрос'); imgSet(c.bsImg, ''); c.bsP.style.width = '0'; return; }
            txt(c.bsT, it.t); txt(c.bsM, ytMeta(it));
            pct = r && r.hist && it.d > 0 && !it.l ? Math.max(0, Math.min(100, Math.round(it.p / it.d * 100))) : 0;
            c.bsP.style.width = pct ? pct + '%' : '0';
            imgSet(c.bsImg, ytThumb(it));
        }
        /* Картинки: только у видимых карточек (их не больше 10), не раньше чем пульт остановился, не больше 4 загрузок разом. */
        function imgSet(im, url) {
            if (im.bsUrl === url) return;
            im.bsUrl = url; im.bsBusy = false; im.bsDone = !url;
            im.onload = im.onerror = null;
            try { if (im.removeAttribute) im.removeAttribute('src'); } catch (e) {}
            flip(im, 'bs-yt__img--on', false);
            if (url) { clearTimeout(imgT); imgT = setTimeout(imgPump, lite() ? 350 : 160); }
        }
        function imgPump() {
            var all = [], i, j, busy = 0;
            imgT = 0;
            if (dead) return;
            for (i = 0; i < slots.length; i++) for (j = 0; j < slots[i].bsC.length; j++) all.push(slots[i].bsC[j].bsImg);
            for (i = 0; i < all.length; i++) if (all[i].bsBusy) busy++;
            for (i = 0; i < all.length && busy < 4; i++) if (all[i].bsUrl && !all[i].bsDone && !all[i].bsBusy) { imgGo(all[i]); busy++; }
        }
        function imgGo(im) {
            var u = im.bsUrl;
            im.bsBusy = true;
            im.onload = im.onerror = function (e) {
                if (im.bsUrl !== u) return;
                im.bsBusy = false; im.bsDone = true; im.onload = im.onerror = null;
                if (e && e.type === 'load') flip(im, 'bs-yt__img--on', true);
                if (!dead) imgPump();
            };
            im.setAttribute('src', u);
        }
        function paintAll() {
            var i, n = noteText();
            place();
            for (i = 0; i < slots.length; i++) if (slots[i].bsLate) { slots[i].bsLate = false; flip(slots[i], 'bs-yt__row--wait', false); }
            for (i = 0; i < tabEls.length; i++) flip(tabEls[i], 'bs-yt__tab--on', TABS[i].id === tab);
            self.chip();
            flip(noteEl, 'hide', !n); txt(noteEl, n);
            for (i = 0; i < N_ROWS; i++) paintSlot(slots[i], rows[rOff + i]);
            paint();
        }
        function slotOf(r) { for (var i = 0; i < slots.length; i++) if (slots[i].bsRow === r) return slots[i]; return null; }
        this.chip = function () {
            if (dead || !chipEl) return;
            txt(chipEl, 'Перевод: ' + (!ytHasKey() ? 'не подключён' : !ytAuto() ? 'выключен' : YT_LANG_NAME[ytLang()]));
        };
        /* ряды грузятся, когда показаны и пульт остановился; разом — не больше двух запросов (ytQueue) */
        function loadSoon(ms) { clearTimeout(loadT); loadT = setTimeout(loadVisible, ms === undefined ? 250 : ms); }
        function loadVisible() {
            var i, r;
            loadT = 0;
            if (dead) return;
            for (i = 0; i < N_ROWS; i++) { r = rows[rOff + i]; if (r && r.q && r.st === 'idle') rowLoad(r); }
        }
        function rowLoad(r) {
            var s;
            r.st = 'load';
            s = slotOf(r); if (s) paintSlot(s, r);
            ytSearch(r.q, net, function (err, cards) {
                var o = [], i, c;
                if (dead) return;
                for (i = 0; !err && i < cards.length && o.length < YT_ROW_MAX; i++) {
                    c = cards[i];
                    if (r.live ? c.l : !c.l && (!c.d || c.d > 60)) o.push(c);      // «Главная» — записи длиннее минуты, «Эфиры» — только эфиры
                }
                r.items = o; r.st = err ? 'err' : 'ok'; r.at = 0; r.off = 0;
                s = slotOf(r);
                if (s) { paintSlot(s, r); paint(); }
            });
        }
        /* фокус — свой (без Navigator): один элемент с классом focus */
        function focusEl() {
            var r, s;
            if (area === 'pair') return pairBtns[pAt] || null;
            if (area === 'tabs') return tabAt < TABS.length ? tabEls[tabAt] : chipEl;
            if (area === 'kb') return alive(kEl) || (kEl = KB.first());
            r = rows[rAt]; s = r ? slotOf(r) : null;
            if (!s) return null;
            return r.st === 'ok' && r.items.length ? s.bsC[r.at - r.off] : s.bsS;
        }
        function paint() {
            var el = focusEl(), r = rows[rAt], it = area === 'rows' && r && r.st === 'ok' ? r.items[r.at] : null, h;
            if (fEl && fEl !== el) flip(fEl, 'focus', false);
            fEl = el;
            if (el) flip(el, 'focus', true);
            h = area === 'pair' ? '«Назад» — закрыть' : area === 'kb' ? 'Видео ищутся, когда вы остановились · вправо — к найденному' :
                area === 'tabs' ? (tabAt < TABS.length ? 'ОК — открыть вкладку' : 'ОК — язык, голос и громкость перевода') :
                it && it.id ? (ytResumeAt(ytHistGet(it.id)) ? 'ОК — продолжить просмотр · удержать ОК — с начала или убрать' : 'ОК — смотреть') : it ? 'ОК — искать снова' : '«Назад» — к вкладкам';
            if (hintEl && hintEl.bsT) txt(hintEl.bsT, h);
        }
        /** Фокус на карточку n ряда: ряд едет так, чтобы она была видна; сдвиг на одну — крайняя карточка переходит на другой край. */
        function cardAt(r, n) {
            var s = slotOf(r), o = r.off, k = cols(), c;
            if (n < 0 || n >= r.items.length) return;
            r.at = n;
            if (n < r.off) r.off = n; else if (n >= r.off + k) r.off = n - k + 1;
            if (s && k === N_COLS && r.off === o + 1) { c = s.bsC.shift(); s.bsC.push(c); placeCards(s); }
            else if (s && k === N_COLS && r.off === o - 1) { c = s.bsC.pop(); s.bsC.unshift(c); placeCards(s); }
            if (s && r.off !== o && !s.bsLate) paintSlot(s, r);
        }
        /** Фокус на ряд n: видны два ряда; сдвиг на один — ушедший ряд переходит на другой край и получает новое содержимое. */
        function rowAt(n, col) {
            var o = rOff, r, s;
            if (n < 0 || n >= rows.length) return;
            rAt = n;
            if (n < rOff) rOff = n; else if (n >= rOff + N_ROWS) rOff = n - N_ROWS + 1;
            if (rOff === o + 1) { s = slots.shift(); slots.push(s); place(); late(s, rows[rOff + N_ROWS - 1]); }
            else if (rOff === o - 1) { s = slots.pop(); slots.unshift(s); place(); late(s, rows[rOff]); }
            else if (rOff !== o) paintAll();
            r = rows[rAt];
            if (col !== undefined && r.st === 'ok' && r.items.length) cardAt(r, Math.min(r.off + col, r.items.length - 1));   // тот же столбец
            if (rOff !== o) loadSoon();
        }
        function toRows() { if (!rows.length) return false; area = 'rows'; rowAt(rAt); return true; }
        function move(dir) {
            var r, k, col;
            if (yt().opening) return;                               // «получаем видео…» — фокус стоит на карточке
            if (area === 'pair') {
                if (dir === 'left' && pAt > 0) pAt--; else if (dir === 'right' && pAt < pairBtns.length - 1) pAt++;
            } else if (area === 'tabs') {
                if (dir === 'left') { if (tabAt > 0) tabAt--; }
                else if (dir === 'right') { if (tabAt < TABS.length) tabAt++; }
                else if (dir === 'down') {
                    if (tabAt < TABS.length && TABS[tabAt].id !== tab) setTab(TABS[tabAt].id);   // ушли вниз с другой вкладки — она и открывается
                    else if (tabAt >= TABS.length) tabAt = tabIndex();
                    if (tab === 'find') { area = 'kb'; kEl = alive(kEl) || KB.first(); } else toRows();
                }
            } else if (area === 'kb') {
                k = KB.nav(alive(kEl) || KB.first(), dir);
                if (k === 'res') { findNow(); toRows(); }
                else if (k === null && dir === 'up') { area = 'tabs'; tabAt = tabIndex(); }
                else if (k && k !== 'menu') kEl = k;
            } else {
                r = rows[rAt];
                if (!r) { area = 'tabs'; tabAt = tabIndex(); return paint(); }
                col = r.st === 'ok' ? r.at - r.off : 0;
                if (dir === 'left') { if (r.st === 'ok' && r.at > 0) cardAt(r, r.at - 1); else if (tab === 'find') area = 'kb'; }
                else if (dir === 'right') { if (r.st === 'ok') cardAt(r, r.at + 1); }
                else if (dir === 'up') { if (rAt > 0) rowAt(rAt - 1, col); else { area = 'tabs'; tabAt = tabIndex(); } }
                else if (dir === 'down') rowAt(rAt + 1, col);
            }
            paint();
        }
        function tabIndex() { for (var i = 0; i < TABS.length; i++) if (TABS[i].id === tab) return i; return 0; }
        /* поиск: запрос уходит, когда набор остановился (FIND_MS) или фокус ушёл вправо; прежний запрос отменяется */
        function changed() {
            KB.show(query);
            clearTimeout(findT);
            findT = setTimeout(findNow, FIND_MS);
        }
        function findNow() {
            var q = ytClean(query, Q_MAX), my;
            clearTimeout(findT); findT = 0;
            if (dead || tab !== 'find' || q === asked) return;
            asked = q;
            if (find) ytDrop(find.owner);
            find = null;
            if (q.replace(/\s/g, '').length < 2) return setRows(findRows(), true);
            my = find = { owner: { dead: false }, rows: [{ name: '«' + q + '»', q: '', items: [], st: 'load', at: 0, off: 0 }] };
            setRows(my.rows, true);
            ytSearch(q, my.owner, function (err, cards) {
                if (dead || find !== my) return;
                if (err) my.rows[0].st = 'err';
                else my.rows = cards.length ? chunkRows(cards, FIND_COLS, '«' + q + '»') : [{ name: '«' + q + '»', q: '', items: [], st: 'ok', at: 0, off: 0 }];
                if (tab === 'find') setRows(my.rows, true);
            });
        }
        function play(it, fromStart) {
            var h = ytHistGet(it.id);
            if (tab === 'find') ytQsAdd(asked);
            ytPlay(it, { pos: fromStart ? 0 : ytResumeAt(h) });
        }
        function enter() {
            var r, it, kk;
            if (area === 'pair') { kk = pairBtns[pAt]; if (kk && kk.bsAct) kk.bsAct(); return; }
            if (area === 'tabs') {
                if (tabAt >= TABS.length) return ytMenu(true, pairOpen);
                if (TABS[tabAt].id !== tab) setTab(TABS[tabAt].id);
                if (tab === 'find') { area = 'kb'; kEl = alive(kEl) || KB.first(); } else toRows();
                return paint();
            }
            if (area === 'kb') { kk = alive(kEl) || KB.first(); if (kk && kk.bsAct) kk.bsAct(kk); return paint(); }
            r = rows[rAt];
            if (!r) return;
            if (r.st === 'err') { if (r.q) rowLoad(r); else { asked = ''; findNow(); } return paint(); }
            it = r.st === 'ok' ? r.items[r.at] : null;
            if (!it) return;
            if (!it.id) { query = String(it.q || '').slice(0, Q_MAX); KB.show(query); findNow(); return paint(); }
            play(it, false);
        }
        function long() {
            var r = rows[rAt], it = area === 'rows' && r && r.st === 'ok' ? r.items[r.at] : null, items;
            if (!it || !it.id) return enter();
            items = [{ title: '▶ Смотреть с начала', v: 'start' }];
            if (ytResumeAt(ytHistGet(it.id))) items.unshift({ title: '▶ Продолжить просмотр', v: 'go' });
            if (ytHistGet(it.id)) items.push({ title: '✕ Убрать из истории', v: 'del' });
            try {
                Lampa.Select.show({
                    title: it.t,                                    // заголовок ядро ставит как текст (.text), пункты — как HTML: в пунктах чужого текста нет
                    items: items,
                    onBack: function () { Lampa.Controller.toggle('content'); },
                    onSelect: function (a) {
                        Lampa.Controller.toggle('content');
                        if (a.v === 'del') { ytHistDel(it.id); self.refresh(); }
                        else play(it, a.v === 'start');
                    }
                });
            } catch (e) { log('yt:', e && e.message); }
        }
        function back() {
            if (area === 'pair') return pairClose(false);
            ytPlayCancel();
            if (area !== 'tabs') { area = 'tabs'; tabAt = tabIndex(); return paint(); }
            Lampa.Activity.backward();
        }
        /** История изменилась (посмотрели, убрали): «История» и ряд «Продолжить просмотр» — заново. */
        this.refresh = function () {
            if (dead) return;
            if (tab === 'hist' || tab === 'home') setRows(tabRows(), false); else paintAll();
        };
        /* --- «Подключите перевод»: QR и выбор «Смотреть без перевода» --- */
        function pairOpen() {
            var box, tx, bb, i, ps;
            if (pairEl || dead) return;
            pairEl = div('bs-yt__pair', html); box = div('bs-yt__pbox', pairEl);
            pairQr = div('bs-yt__qr', box); tx = div('bs-yt__ptx', box);
            div('bs-yt__ph', tx, 'Подключите перевод');
            ps = ['Видео будут звучать на узбекском, русском или английском: переводит Gemini (Google) по вашему ключу. Google может брать плату за перевод — расход за день виден в настройках перевода.',
                '1. Наведите камеру телефона на QR-код.', '2. Вставьте свой ключ Gemini из Google AI Studio и нажмите «Отправить».', '3. Телевизор сам сохранит ключ — набирать его пультом не нужно.'];
            for (i = 0; i < ps.length; i++) div('bs-yt__pp', tx, ps[i]);
            pairNote = div('bs-yt__pn', tx);
            bb = div('bs-yt__pb', tx);
            pairBtns = [div('bs-yt__b', bb, ytHasKey() ? 'Закрыть' : 'Смотреть без перевода'), div('bs-yt__b', bb, 'Новый код')];
            pairBtns[0].bsAct = function () { pairClose(true); };
            pairBtns[1].bsAct = pairRun;
            pairBack = area; area = 'pair'; pAt = 0;
            pairRun();
            paint();
        }
        function pairRun() {
            var url = ytPairStart({
                note: function (t) { if (pairNote) txt(pairNote, t); },
                old: function () { if (pairNote) txt(pairNote, 'QR-код устарел. Нажмите «Новый код».'); if (pairQr) pairQr.innerHTML = ''; },
                done: function () { try { Lampa.Noty.show('Перевод подключён'); } catch (e) {} pairClose(false); }
            });
            pairQr.innerHTML = '';
            if (!url) { txt(pairNote, 'QR-код на этом телевизоре сейчас недоступен. Можно смотреть без перевода.'); return; }
            try { Lampa.Utils.qrcode(url, pairQr); } catch (e) { log('yt: qr', e && e.message); }
            txt(pairNote, 'Ждём ключ с телефона… Код действует ' + YT_PAIR_MIN + ' минут.');
        }
        function pairClose(skip) {
            ytPairStop();
            if (skip && !ytHasKey()) lsSet(YT_SKIP, '1');
            if (pairEl && pairEl.parentNode) pairEl.parentNode.removeChild(pairEl);
            pairEl = pairQr = pairNote = null; pairBtns = [];
            if (area === 'pair') area = pairBack === 'rows' && !rows.length ? 'tabs' : pairBack;
            if (area === 'rows' && !toRows()) area = 'tabs';
            self.chip();
            paint();
        }
        /** Цветные кнопки на экране (в плеере — ytKey): зелёная — перевод при запуске, жёлтая — язык, синяя — настройки. */
        function onKey(e) {
            var c = e && e.keyCode, en = '', open = false;
            if (dead || !e || (c !== 404 && c !== 405 && c !== 406)) return;
            try { en = Lampa.Controller.enabled().name; open = !!Lampa.Player.opened(); } catch (x) {}
            if (en !== 'content' || open) return;
            try { e.preventDefault(); e.stopImmediatePropagation(); } catch (x2) {}   // иначе ядро откроет «Нравится», «Позже», «Историю»
            if (e.repeat || area === 'pair') return;
            if (c === 404) { if (!ytHasKey()) return pairOpen(); lsSet(YT_AUTO, ytAuto() ? 'false' : 'true'); }
            else if (c === 405) ytNext(YT_LANG, YT_LANGS, ytLang());
            else return ytMenu(true, pairOpen);
            self.chip();
        }
        function keys(on) {
            if (on === keysOn) return;
            keysOn = on;
            try { if (on) window.addEventListener('keydown', onKey, true); else window.removeEventListener('keydown', onKey, true); } catch (e) {}
        }
        /** Экран Lampa начинается правее края (полоса меню): левый отступ уменьшаем на этот сдвиг — поля слева и справа равны. */
        function edge() {
            var l = 0;
            try { l = Math.round(html.getBoundingClientRect().left) || 0; } catch (e) {}
            html.style.paddingLeft = l > 0 && l < 200 ? 'calc(6.4em - ' + l + 'px)' : '';
        }
        this.start = function () {
            if (dead) return;
            var C = Lampa.Controller;
            C.add('content', {
                link: self,
                toggle: function () { html.style.fontSize = ytEm() + 'px'; edge(); paint(); },
                up: function () { move('up'); }, down: function () { move('down'); },
                left: function () { move('left'); }, right: function () { move('right'); },
                enter: enter, long: long, back: back
            });
            C.toggle('content');
            ytUnder(true);
            keys(true);
        };
        this.pause = function () { ytUnder(false); keys(false); };
        this.stop = function () {};
        this.destroy = function () {
            dead = true;
            clearTimeout(findT); clearTimeout(loadT); clearTimeout(imgT); clearTimeout(lateT);
            keys(false);
            if (KB) KB.stop();
            ytDrop(net); if (find) ytDrop(find.owner);
            if (Y.ctxH) Y.ctxH.stop();
            ytPlayCancel(); ytPairStop();
            for (var i = 0; i < slots.length; i++) for (var j = 0; j < slots[i].bsC.length; j++) { slots[i].bsC[j].bsImg.onload = slots[i].bsC[j].bsImg.onerror = null; }
            ytUnder(false);
            if (Y.screen === self) Y.screen = null;
            if (html.parentNode) html.parentNode.removeChild(html);
        };
        // для проверок (tests/run.cjs, браузер)
        this.bs = { move: move, enter: enter, long: long, back: back, tab: setTab, pair: pairOpen, find: function (q) { query = q; changed(); findNow(); },
            state: function () { var r = rows[rAt]; return { area: area, tab: tab, tabAt: tabAt, rAt: rAt, rOff: rOff, rows: rows.length, at: r ? r.at : -1, off: r ? r.off : -1, st: r ? r.st : '', query: query, pair: !!pairEl }; } };
    }
    /** Пока открыт «YouTube», экраны Lampa под ним не рисуются (как у «Караоке»): экран непрозрачный. */
    function ytUnder(on) { try { document.body.classList[on ? 'add' : 'remove']('bs-yt-on'); } catch (e) {} }
    function ytCss() {
        if (document.getElementById('bs-yt-css')) return;
        var NIGHT = '#0B1326', DUSK = '#17213D', EVE = '#26345A', SCR = '#F3F5FA', FOG = '#A9B3CB', SUN = '#FFB547', SEL = '#606E93';
        var flex = 'display:-webkit-box;display:-webkit-flex;display:flex', mid = '-webkit-box-align:center;-webkit-align-items:center;align-items:center';
        var grow = '-webkit-box-flex:1;-webkit-flex:1;flex:1;min-width:0', ell = 'white-space:nowrap;overflow:hidden;text-overflow:ellipsis';
        // Размеры — в em экрана: 1em = ширина / 120 (16 px при 1920, 10,67 px при 1280), задаётся в ytEm. Текст — не мельче
        // 1.8em: 28,8 px при 1920 и 19,2 px при 1280 (правило 25). Поля — 5% экрана (6.4em по бокам с запасом на рамку).
        // Фокус: светлая заливка и кромка 4 px #74829D внутри (как «Караоке»), у карточки — светлая рамка .4em вокруг кадра
        // (6,4 px при 1920, 4,3 px при 1280; #F3F5FA на #0B1326 — 16 : 1). Ничего не анимируется.
        var RING = 'box-shadow:inset 0 0 0 4px #74829D';
        var c = '.bs-yt{position:relative;height:100%;box-sizing:border-box;padding:3.4em 6.4em 0;color:' + SCR + ';background:' + NIGHT + ';overflow:hidden;line-height:1.25}' +
            '.bs-yt .hide{display:none}' +
            '.bs-yt__top{' + flex + ';' + mid + ';height:4.4em}' +
            '.bs-yt__name{font-size:2.4em;font-weight:800;margin-right:1em;white-space:nowrap}' +
            '.bs-yt__tabs{' + grow + ';white-space:nowrap}' +
            '.bs-yt__tab{display:inline-block;height:1.9em;line-height:1.9em;padding:0 .8em;margin-right:.25em;border-radius:.95em;font-size:1.8em;font-weight:600;color:' + FOG + '}' +
            '.bs-yt__tab--on{color:' + SCR + ';font-weight:800;background:' + SEL + '}' +
            '.bs-yt__chip{height:1.9em;line-height:1.9em;padding:0 .9em;border-radius:.95em;font-size:1.8em;font-weight:600;background:' + EVE + ';white-space:nowrap}' +
            '.bs-yt__tab.focus,.bs-yt__chip.focus,.bs-yt__b.focus,.bs-yt__st.focus{background:' + SCR + ';color:' + NIGHT + ';' + RING + '}' +
            '.bs-yt__body{' + flex + ';margin-top:1.2em;height:49.4em}' +
            '.bs-yt__kb{display:none;font-size:1.26em}.bs-yt--find .bs-yt__kb{display:block}' +
            '.bs-yt__main{' + grow + ';position:relative}' +
            '.bs-yt__note{font-size:1.8em;color:' + FOG + ';padding-top:1em;max-width:32em}' +
            // ряды и карточки стоят на месте, порядок — сдвигом (transform): перестановка в DOM стоила 5–12 мс раскладки на ТВ
            '.bs-yt__row{position:absolute;left:0;right:0;top:0;height:23.3em}' +
            '.bs-yt__rh{' + flex + ';' + mid + ';height:3.6em;white-space:nowrap}' +
            '.bs-yt__rt{font-size:2em;font-weight:800;margin-right:.6em;' + ell + '}' +
            '.bs-yt__st{font-size:1.8em;color:' + FOG + ';height:1.7em;line-height:1.7em;padding:0 .6em;border-radius:.85em}' +
            '.bs-yt__strip{position:relative;height:19.7em}.bs-yt__row--wait{visibility:hidden}' +
            '.bs-yt__c{position:absolute;left:0;top:.4em;width:20.16em}' +
            // кадр: подложка (и рамка фокуса) — :before карточки; картинка проявляется, когда загрузилась
            '.bs-yt__c:before{content:"";position:absolute;left:0;top:0;width:20.16em;height:11.34em;border-radius:.6em;background:' + DUSK + '}' +
            '.bs-yt__img{display:block;position:relative;width:20.16em;height:11.34em;border-radius:.6em;object-fit:cover;opacity:0}' +
            '.bs-yt__img--on{opacity:1}' +
            '.bs-yt__c.focus:before{box-shadow:0 0 0 .4em ' + SCR + '}' +
            '.bs-yt__pr{position:absolute;left:0;top:11.04em;height:.3em;width:0;background:' + SUN + ';border-radius:0 0 0 .6em}' +
            '.bs-yt__ct{font-size:1.8em;font-weight:600;line-height:1.22;height:2.44em;margin-top:.33em;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;word-wrap:break-word;color:#DCE1EE}' +
            '.bs-yt__cm{font-size:1.8em;line-height:1.22;height:1.22em;margin-top:.12em;color:' + FOG + ';' + ell + '}' +
            '.bs-yt__c.focus .bs-yt__ct{color:#fff}' +
            '.bs-yt__c--q .bs-yt__img{visibility:hidden}.bs-yt__c--q .bs-yt__ct{position:absolute;left:.5em;right:.5em;top:.9em;margin:0;color:' + SCR + '}' +
            '.bs-yt__c--q .bs-yt__cm{margin-top:2.89em}' +
            '.bs-yt__hint{' + flex + ';' + mid + ';height:3em;white-space:nowrap;color:' + FOG + '}' +
            '.bs-yt__hk{' + flex + ';' + mid + ';margin-right:1.6em}' +
            '.bs-yt__dot{width:1.2em;height:1.2em;border-radius:50%;margin-right:.6em}' +
            '.bs-yt__dot--g{background:#3DBE6B}.bs-yt__dot--y{background:#F2C83B}.bs-yt__dot--b{background:#4F8DFF}' +
            '.bs-yt__hl{font-size:1.8em}' +
            '.bs-yt__ht{' + grow + ';font-size:1.8em;text-align:right;' + ell + '}' +
            // «Подключите перевод» — поверх экрана, непрозрачно
            '.bs-yt__pair{position:absolute;left:0;top:0;right:0;bottom:0;background:' + NIGHT + ';' + flex + ';' + mid + ';-webkit-box-pack:center;-webkit-justify-content:center;justify-content:center;padding:3.4em 6.4em;box-sizing:border-box;z-index:2}' +
            '.bs-yt__pbox{' + flex + ';' + mid + ';max-width:100em}' +
            '.bs-yt__qr{width:26em;height:26em;background:#fff;border-radius:1em;margin-right:3.5em;-webkit-flex-shrink:0;flex-shrink:0;overflow:hidden}.bs-yt__qr svg{width:100%;height:100%;display:block}' +
            '.bs-yt__ptx{' + grow + '}' +
            '.bs-yt__ph{font-size:3em;font-weight:800;margin-bottom:.5em}' +
            '.bs-yt__pp{font-size:1.8em;line-height:1.35;margin-bottom:.5em;color:#DCE1EE}' +
            '.bs-yt__pn{font-size:1.8em;line-height:1.35;margin:.8em 0 1em;color:' + SUN + ';min-height:1.35em}' +
            '.bs-yt__pb{' + flex + ';' + mid + '}' +
            '.bs-yt__b{height:2.1em;line-height:2.1em;padding:0 1.1em;margin-right:.6em;border-radius:1.05em;font-size:1.8em;font-weight:700;background:' + EVE + ';white-space:nowrap}' +
            'body.bs-yt-on .activity:not(.activity--active),body.bs-yt-on .bs-tn{visibility:hidden}' +
            // границы пересчёта: смена текста карточки не пересчитывает страницу; без paint — рамка фокуса выходит за карточку
            '.bs-yt__top,.bs-yt__hint{contain:layout style}.bs-yt__row{contain:size layout style}.bs-yt__c{contain:layout style}' +
            // плашка состояния перевода поверх видео: в безопасной зоне; размер текста ставит ytSay (1.8em экрана)
            '.bs-yt-say{position:fixed;left:5%;top:6%;max-width:60%;z-index:9999;background:rgba(23,33,61,.96);color:' + SCR + ';border-left:.22em solid ' + SCR + ';border-radius:.4em;padding:.5em .9em;line-height:1.35;pointer-events:none;box-shadow:0 .3em 1em rgba(0,0,0,.5)}';
        var st = document.createElement('style');
        st.id = 'bs-yt-css';
        st.textContent = c;
        (document.head || document.body).appendChild(st);
    }
