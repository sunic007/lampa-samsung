/*
 * Сторож плеера: если видео зависло, пробует другое качество, а потом закрывает плеер,
 * чтобы можно было выбрать другой источник. Работает с плеером Tizen (AVPlay) и встроенным:
 * оба отдают события времени через Lampa.PlayerVideo.listener.
 *
 * Зависание — видео не стартовало за START_LIMIT или время не двигалось дольше PLAY_LIMIT
 * (пауза и перемотка пользователя не считаются), либо после ошибки плеера видео не пошло
 * за ERROR_GRACE (разовые ошибки сети, после которых плеер восстанавливается, не считаются).
 * Шаг 0: видео уже шло — перезапуск того же потока с того же места (лечит оборванное соединение).
 * Шаг 1: следующее качество вниз от текущего (как ручная смена качества — позиция сохраняется).
 * Обрыв сети: пока сети нет, простой не считаем; вернулась — продолжаем с того же места.
 * Шаг 2: качеств больше нет — уведомление и закрытие плеера через CLOSE_DELAY; если видео
 *        за это время пошло, закрытие отменяется.
 * ТВ-каналы: переподключение к тому же адресу, затем другой адрес того же канала (BSIptv: тот же канал в наших
 * списках играет по нескольким ссылкам) и только потом закрытие. Торренты не трогаем: им нужна раскачка.
 * Возврат из Smart Hub: Lampa 3.3.7 сама восстанавливает AVPlay (tizen_lifecycle: suspend() при уходе, restoreAsync()
 * при возврате и до 15 с ждёт PLAYING; пока идёт восстановление, вызовы AVPlay запрещены). Её флаги наружу не видны —
 * поэтому после возврата RESUME_GRACE (25 с, дольше её 15 с) сторож поток не перезапускает: иначе смена потока
 * посреди restoreAsync. Не восстановилось (ошибка или время вышло) — после паузы действуем как обычно.
 *
 * Запасной плеер для HLS. Плеер ТВ (AVPlay) на части серверов не играет поток .m3u8: список качеств получает,
 * куски видео — нет (Q60B, Tizen 6.5: Alloha/vkvideo.cloud — CONNECTION_FAILED, KinoPub/cdntogo.net — висит),
 * а встроенный плеер Lampa с программной обработкой (hls.js) тот же поток играет за 3 с. Поэтому: AVPlay не
 * запустил .m3u8 — та же серия сразу во встроенном плеере (hls.js), а сервер видео запоминается на HLS_LEARN —
 * с него потоки сразу идут во встроенный. «Автовыбор плеера» (bs_player_auto, включён): так — всегда, какой бы
 *  «Тип плеера» ни стоял в меню; выключен — ручная настройка, запасной плеер — только от плеера ТВ.
 *  Настройки плеера меняются только на этот просмотр и потом
 * возвращаются (bs_player_forced хранит прежние, если приложение закрыли посреди просмотра).
 */
var BSGuard = (function () {
    var cfg = { NUDGE: 8000, RESTART_AGAIN: 10 * 60000, BUFFER_GRACE: 60000, START_LIMIT: 25000, ONLINE_START: 15000, PLAY_LIMIT: 20000, ERROR_GRACE: 6000, START_ERROR_GRACE: 2000, CLOSE_DELAY: 4000, VEIL_CLOSE: 300, TICK: 1000, RESUME_GRACE: 25000 };
    var s = null;          // текущий сеанс просмотра
    var timer = null;
    var HLS_START_LIMIT = 10000, HLS_QUIET = 6000, HLS_HINT = 3000, HLS_LEARN = 30 * 24 * 3600 * 1000, LEARN_KEY = 'bs_hls_inner', FORCED_KEY = 'bs_player_forced';

    function lsGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
    function lsSet(k, v) { try { window.localStorage.setItem(k, v); } catch (e) {} }
    function enabled() { return lsGet('bs_guard') !== 'false'; }

    // Noty вставляет текст как HTML, а названия качеств приходят с серверов источников
    function noty(t, time) { try { Lampa.Noty.show(String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'), { time: time || 5000 }); } catch (e) {} }
    function log() {
        var a = [].slice.call(arguments);
        try { console.log.apply(console, ['BSGuard'].concat(a)); } catch (e) {}
        // журнал «Статистики для сисадмина» (bsplayer.js): адреса там заменяются сервером
        try { var P = window.BSPlayer; if (P && P.note) P.note('guard', 'сторож: ' + a.join(' ')); } catch (e) {}
    }

    function playerOpen() {
        try { return !!Lampa.Player.opened(); } catch (e) { return false; }
    }

    /* ---------- качества ---------- */

    function qualityNum(name) {
        var m = /(\d{3,4})/.exec(String(name));
        if (m) return parseInt(m[1], 10);
        if (/4k|uhd/i.test(name)) return 2160;
        if (/2k/i.test(name)) return 1440;
        if (/fhd|full/i.test(name)) return 1080;
        if (/hd/i.test(name)) return 720;
        if (/sd/i.test(name)) return 480;
        return 0;
    }

    function urlOf(q) {
        if (typeof q === 'string') return q;
        if (q && typeof q === 'object' && typeof q.url === 'string' && !q.call) return q.url;
        return '';   // качества с отложенным получением ссылки (call) пропускаем
    }

    /** Качества текущего видео от лучшего к худшему: [{name, url, n}]. */
    function qualities(work) {
        var list = [], q = work && work.quality;
        if (!q || typeof q !== 'object') return list;
        for (var name in q) if (q.hasOwnProperty(name)) {
            var u = urlOf(q[name]);
            if (u) list.push({ name: name, url: u, n: qualityNum(name) });
        }
        list.sort(function (a, b) { return b.n - a.n; });
        return list;
    }

    /** Следующее качество ниже текущего, которое ещё не пробовали. */
    /** Качество, которое играет сейчас: по ширине кадра (2,39:1 у кино — высота меньше «своей»). 0 — не знаем. */
    function playingQuality() {
        var w = 0;
        try { var el = document.querySelector('video'); w = el && el.videoWidth || 0; } catch (e) {}
        if (!(w > 0)) return 0;
        return w >= 3200 ? 2160 : w >= 2200 ? 1440 : w >= 1700 ? 1080 : w >= 1100 ? 720 : w >= 760 ? 480 : 360;
    }
    function nextQuality(work) {
        var list = qualities(work), cur = work.url, curN = null;
        for (var i = 0; i < list.length; i++) if (list[i].url === cur) curN = list[i].n;
        if (curN === null && work.quality_switched) curN = qualityNum(work.quality_switched);
        // Поток HLS «авто»: его общего плейлиста нет в списке качеств — без этого брали первое, то есть самое высокое
        // (опыт 2026-10-21: «Переключаю качество на 2160p» после сбоя). Качество — по ширине кадра; не знаем — 1080p.
        if (curN === null) curN = playingQuality() || 1080;
        for (var j = 0; j < list.length; j++) {
            var q = list[j];
            if (s.tried.indexOf(q.url) >= 0 || q.url === cur) continue;
            if (curN === null || q.n < curN) return q;
        }
        // ниже ничего нет — любое непробованное
        for (var k = 0; k < list.length; k++) if (s.tried.indexOf(list[k].url) < 0 && list[k].url !== cur) return list[k];
        return null;
    }

    /* ---------- запасной плеер для HLS ---------- */

    function isHls(u) { return /\.m3u8(\?|#|$)|\/hls\//i.test(String(u || '')); }
    /** Сервер видео без поддомена: 4c-2f-63-r505.vkvideo.cloud → vkvideo.cloud. */
    function hostKey(u) {
        var m = /^https?:\/\/([^\/:?#]+)/i.exec(String(u || ''));
        if (!m) return '';
        return /^[\d.]+$/.test(m[1]) ? m[1] : m[1].split('.').slice(-2).join('.');   // IP — целиком
    }
    function learnedMap() { try { return JSON.parse(lsGet(LEARN_KEY) || '{}') || {}; } catch (e) { return {}; } }
    function learned(u) { var t = learnedMap()[hostKey(u)]; return !!t && Date.now() - t < HLS_LEARN; }
    function learn(u) {
        var m = learnedMap(), h = hostKey(u), now = Date.now(), k;
        if (!h) return;
        for (k in m) if (m.hasOwnProperty(k) && now - m[k] > HLS_LEARN) delete m[k];
        m[h] = now;
        lsSet(LEARN_KEY, JSON.stringify(m));
    }
    function field(k) { try { return Lampa.Storage.field(k); } catch (e) { return null; } }

    /* ---------- та же ссылка по http ---------- */

    /* Серверы видео Filmix (их ссылки дают Z01, Showy, Online Mod, серверы Lampac) отдают один и тот же файл и по https,
     * и по http (проверено 2026-12-06: ответ 206 на обе). Z01 и Showy дают https, Online Mod — http. Старый ТВ может не
     * принять сертификат сервера (нет новых корней, нет нужных шифров) — тогда https-ссылка не запускается ни в одном
     * источнике, хотя видео есть. Поэтому: https-ссылка такого сервера не пошла вообще (ошибка плеера или плеер ТВ так
     * и не начал загрузку) — один раз пробуем её же по http. Пошла — запоминаем сервер на PLAIN_LIFE и дальше берём http
     * сразу (beforeStart); http перестал запускаться — забываем. Только для этих серверов и не на https-странице.
     * Запоминаем, только если первая картинка пришла именно от http-ссылки (s.plainUrl — адрес в плеере): пошло другое
     * качество или другой источник — сервер «только http» не помечаем (иначе 14 дней зря ходили бы к нему без https). */
    var PLAIN_HOSTS = ['werkecdn.me', 'cdnsqu.com'], PLAIN_KEY = 'bs_tls_plain', PLAIN_LIFE = 14 * 24 * 3600 * 1000;
    function pageHttps() { try { return window.location.protocol === 'https:'; } catch (e) { return false; } }
    function plainHost(u) { return /^https:\/\//i.test(String(u || '')) && PLAIN_HOSTS.indexOf(hostKey(u)) >= 0 && !pageHttps(); }
    function toPlain(u) { return String(u).replace(/^https:/i, 'http:'); }
    function plainMap() { try { return JSON.parse(lsGet(PLAIN_KEY) || '{}') || {}; } catch (e) { return {}; } }
    function plainKnown(u) { var t = plainMap()[hostKey(u)]; return !!t && Date.now() - t < PLAIN_LIFE; }
    function plainSet(host, on) {
        var m = plainMap(), now = Date.now(), k;
        for (k in m) if (m.hasOwnProperty(k) && now - m[k] > PLAIN_LIFE) delete m[k];
        if (on) m[host] = now; else delete m[host];
        lsSet(PLAIN_KEY, JSON.stringify(m));
    }
    /** Перед запуском: сервер известен как «только http на этом ТВ» — ссылку и её качества сразу берём по http. */
    function plainBefore(data) {
        var k, q = data.quality, done = false;
        if (typeof data.url === 'string' && plainHost(data.url) && plainKnown(data.url)) { data.url = toPlain(data.url); done = true; }
        if (q && typeof q === 'object') for (k in q) if (q.hasOwnProperty(k)) {
            if (typeof q[k] === 'string' && plainHost(q[k]) && plainKnown(q[k])) { q[k] = toPlain(q[k]); done = true; }
            else if (q[k] && typeof q[k].url === 'string' && plainHost(q[k].url) && plainKnown(q[k].url)) { q[k].url = toPlain(q[k].url); done = true; }
        }
        return done;
    }
    /** https-ссылка не пошла — та же по http, один раз за сеанс. true — попробовали. */
    function plainRetry(work, why) {
        if (!s || s.everPlayed || s.plainTried || s.plainFrom || !work || typeof work.url !== 'string' || !plainHost(work.url)) return false;
        if (/^не отвечает/.test(why)) return false;                 // ссылка мёртвая (проверка потока) — http не поможет
        if (why !== 'выдал ошибку' && !(s.avplay && !s.avSignal)) return false;   // загрузка шла — дело не в соединении
        var u = toPlain(work.url);
        s.plainTried = true; s.plainHost = hostKey(u); s.plainUrl = u;
        s.tried.push(u);
        s.steps--;                                                  // это не шаг: «одно качество ниже» остаётся в запасе
        log('https-ссылка не пошла — та же по http', s.plainHost);
        switchTo({ name: work.quality_switched || 'auto', url: u });
        return true;
    }
    /** Сейчас в плеере та самая http-ссылка, которую пробовали вместо https (Lampa при смене потока пишет адрес в playdata). */
    function plainPlaying() {
        var w = null;
        if (!s || !s.plainHost || !s.plainUrl) return false;
        try { w = Lampa.Player.playdata(); } catch (e) {}
        return !!w && w.url === s.plainUrl;
    }
    function plainForget() { if (s) { s.plainHost = ''; s.plainUrl = ''; } }
    function onTizen() { try { return !!Lampa.Platform.is('tizen'); } catch (e) { return false; } }
    function onTizenPlayer() { return onTizen() && field('player') === 'tizen'; }
    function autoPlayer() { return lsGet('bs_player_auto') !== 'false'; }

    /** На этот просмотр — такой плеер (Lampa выбирает его сразу после 'start' и при смене качества).
     *  Тихо (без 'change': синхронизация аккаунта, экран настроек); прежние значения — в FORCED_KEY. */
    function forcePlayer(player, hls) {
        if (field('player') === player && field('player_hls_method') === hls) return true;
        if (!lsGet(FORCED_KEY)) lsSet(FORCED_KEY, JSON.stringify({ player: field('player'), hls: field('player_hls_method') }));
        try { Lampa.Storage.set('player', player, true); Lampa.Storage.set('player_hls_method', hls, true); } catch (e) { return false; }
        return true;
    }
    /** Встроенный плеер с hls.js — только вместо плеера ТВ. */
    function forceInner() { return onTizenPlayer() && forcePlayer('inner', 'hlsjs'); }
    function restorePlayer() {
        var o = null;
        try { o = JSON.parse(lsGet(FORCED_KEY) || 'null'); } catch (e) {}
        if (!o) return;
        try { window.localStorage.removeItem(FORCED_KEY); } catch (e) {}
        try { Lampa.Storage.set('player', o.player || 'tizen', true); Lampa.Storage.set('player_hls_method', o.hls || 'application', true); } catch (e) {}
        log('плеер — снова', o.player);
    }

    /** AVPlay не запустил .m3u8 — та же серия во встроенном плеере (hls.js), сервер видео запомнить.
     *  Не закрывая плеер: как смена качества — Lampa убирает видео и создаёт новое, выбирая тип плеера заново. */
    function fallbackInner(work) {
        if (!forceInner()) return false;
        learn(work.url);
        log('HLS: плеер ТВ не справился — встроенный', hostKey(work.url));
        noty('Переключаю на плеер Lampa', 4000);
        s.avplay = false;
        switchTo({ name: work.quality_switched || 'auto', url: work.url });
        return true;
    }

    /** Перед запуском. Автовыбор: плеер ТВ, а для сервера, который ему не по силам, — сразу встроенный (hls.js).
     *  Без автовыбора — ручная настройка, кроме уже известных таких серверов при плеере ТВ. */
    function beforeStart(data) {
        restorePlayer();                        // прошлый просмотр мог оставить свой плеер
        if (!enabled() || !data || !onTizen() || isChannel(data) || isTorrent(data) || data.bs_yt) return;   // «YouTube» выбирает плеер сам, на время видео
        try { if (plainBefore(data)) log('сервер', hostKey(data.url), '— сразу по http'); } catch (e) {}
        var hard = isHls(data.url) && learned(data.url);
        if (autoPlayer()) {
            if (hard) { if (forcePlayer('inner', 'hlsjs')) log('автовыбор: встроенный (сервер', hostKey(data.url) + ')'); }
            else forcePlayer('tizen', 'application');
            return;
        }
        if (hard && forceInner()) log('HLS: сервер', hostKey(data.url), '— сразу встроенный плеер');
    }
    function isYoutube(data) { return !!(data.youtube || /^https?:\/\/([\w-]+\.)?(youtube\.com|youtu\.be|youtube-nocookie\.com)\//i.test(String(data.url || ''))); }
    function isTorrent(data) { return !!(data.torrent_hash || /\/stream\/|torrserver|:8090\//i.test(String(data.url || ''))); }

    /* ---------- сеанс ---------- */

    function begin(data) {
        stop();
        if (!enabled() || !data) return;
        if (isTorrent(data)) { log('torrent — не следим'); return; }
        // «Телеканалы» (bstv.js) переключают каналы сами, мимо playdata — сторож чинил бы первый канал и закрывал плеер
        if (data.bstv) { log('Телеканалы — следят сами'); return; }
        // «YouTube» с переводом (bsstream, 76-youtube.js): поток YouTube один, источников и качеств у нас нет
        if (data.bs_yt) { log('YouTube с переводом — не следим'); return; }
        // YouTube играет свой плеер (мост youtube.html): источников и качеств у нас нет — «Источник не отвечает» ему бессмыслен (тестировщик 2.4.59)
        if (isYoutube(data)) { log('YouTube — не следим'); return; }
        s = {
            iptv: isChannel(data),
            startedAt: Date.now(),
            lastProgressAt: Date.now(),
            lastTime: -1,
            played: false,          // этот поток (после перезапуска/смены качества — заново)
            everPlayed: false,      // видео в этом сеансе хоть раз шло
            paused: false,
            tried: [String(data.url || '')],
            plainTried: false, plainHost: '', plainUrl: '',   // https-ссылку уже пробовали по http (plainRetry): сервер и сама http-ссылка
            plainFrom: /^http:/i.test(String(data.url || '')) && plainKnown(data.url) ? hostKey(data.url) : '',   // запуск по запомненному http
            steps: 0,
            errorAt: 0,
            restarted: false,
            resumeAt: 0,
            bufPct: -1, bufSince: 0, // идёт подгрузка буфера (растёт %) — не зависание
            offline: false,
            stalls: 0,              // остановки на подгрузку после того, как видео пошло
            closing: null,
            graceUntil: 0,          // вернулись из Smart Hub — Lampa восстанавливает AVPlay, поток не трогаем до этого
            avplay: onTizenPlayer(),             // играет плеер ТВ (AVPlay)
            avSignal: false,                     // AVPlay сообщил о загрузке данных (буферизация, проценты)
            hls: isHls(data.url)
        };
        timer = setInterval(tick, cfg.TICK);
        log('сеанс', s.iptv ? 'канал' : 'фильм', s.avplay ? 'плеер ТВ' : 'встроенный', s.hls ? 'HLS' : 'файл', String(data.url).slice(0, 80));
        // индекс запасных адресов канала — через 4 с: чтение списков из IndexedDB не мешает старту плеера (ревью 2.4.63)
        if (s.iptv) setTimeout(function () { try { if (s && window.BSIptv && window.BSIptv.warm) window.BSIptv.warm(); } catch (e) {} }, 4000);
        quickCheck(data.url);
    }

    /* Ссылка онлайн-источника мёртвая (поток ответил 404/410/5xx — bsprobe.js) — не ждём START_LIMIT, переключаем
     * сразу. «Не знаем» (403, нет ответа) — ждём, как раньше: решает плеер. Видео успело пойти — проверку забываем. */
    function quickCheck(url) {
        var sess = s;
        try {
            var P = window.BSProbe;
            // и у плагинов без своего автоподбора (Online Mod, Lordfilm, Showy, серверы Lampac), когда «Смотреть» ведёт
            // поиск под заставкой: мёртвая ссылка — сразу следующий вариант, а не 15 с ожидания
            if (!P || !P.enabled() || !(autoAvailable() || canOther()) || !url || typeof url !== 'string') return;
            P.check(url, function (v, status) {
                if (s !== sess || !s || s.everPlayed || s.closing || v !== 'dead') return;
                log('ссылка мёртвая', status);
                escalate('не отвечает (поток ' + status + ')');
            });
        } catch (e) {}
    }

    /* ТВ-канал, а не фильм. Плагин Skaz помечает iptv: true и обычные фильмы и серии (журнал с ТВ, 2026-10-13) —
     * сторож считал их каналами и только переподключался: без смены качества, запасного плеера и другого источника.
     * Фильм/серия из онлайн-источника — есть ссылка от источника (BSFix.current) или данные карточки. */
    function isChannel(data) {
        if (!data || !data.iptv) return false;
        if (data.timeline || data.card || data.season || data.episode) return false;
        try { if (window.BSFix && BSFix.current && BSFix.current()) return false; } catch (e) {}
        return true;
    }

    function stop() {
        if (timer) clearInterval(timer);
        timer = null;
        if (s && s.closing) clearTimeout(s.closing);
        s = null;
    }

    /* Видео шло и встало (круг крутится). Перемотка на то же место заставляет плеер (hls.js, плеер ТВ) заново
     * запросить кусок — чаще всего этого хватает, без перезапуска потока. Не помогло — дальше как раньше (PLAY_LIMIT). */
    /** На паузе ли видео на самом деле. После перемотки hls.js шлёт 'pause', а видео не на паузе — опыт 2026-10-21:
     *  сторож считал фильм на паузе и не перезапускал зависший поток 1,5 минуты. Не узнать — верим сигналу. */
    function reallyPaused() {
        try { var v = Lampa.PlayerVideo.video(); if (v && typeof v.paused === 'boolean') return v.paused; } catch (e) {}
        return true;
    }
    function nudgeEcho() { return !!(s && s.nudgeAt && Date.now() - s.nudgeAt < 15000); }
    function nudge() {
        var t = s.lastTime;
        if (!(t > 1)) return;
        // прямой эфир не HLS (длина бесконечна): ядро 3.5.3 играет «сырой» MPEG-TS через mpegts.js, а перемотка в нём сбрасывает буфер —
        // короткая заминка стала бы зависанием. Такой поток не подталкиваем: встал надолго — переподключение по PLAY_LIMIT
        try { var v = Lampa.PlayerVideo.video(); if (v && typeof v.duration === 'number' && !isFinite(v.duration) && !isHls(s.cur || s.tried[0])) { log('прямой эфир — без подталкивания'); return; } } catch (e) {}
        log('видео встало — подталкиваю на', t.toFixed(1));
        s.nudgeT = t; s.nudgeAt = Date.now();
        try { Lampa.PlayerVideo.to(t + 0.1); } catch (e) {}
    }
    function progress() {
        if (!s) return;
        s.nudged = false;
        s.lastProgressAt = Date.now();
        s.errorAt = 0;                        // видео идёт — прошлая ошибка была разовой
        if (s.closing) {
            clearTimeout(s.closing);
            s.closing = null;
            noty('Видео пошло — остаёмся в плеере');
        }
    }

    function onTime(e) {
        if (!s || !e) return;
        var t = typeof e.current === 'number' ? e.current : NaN;
        if (isNaN(t)) {                       // AVPlay иногда шлёт timeupdate без данных
            try { t = Lampa.PlayerVideo.video().currentTime; } catch (err) {}
        }
        if (typeof t !== 'number' || isNaN(t)) return;
        // После перезапуска потока возвращаемся на место, где остановились.
        if (s.resumeAt > 5 && t < s.resumeAt - 5 && (e.duration || 0) > s.resumeAt) {
            var to = s.resumeAt; s.resumeAt = 0;
            try { Lampa.PlayerVideo.to(to); } catch (err) {}
            return;
        }
        // после подталкивания плеер на миг сообщает время 0 или то же место — это не «пошло» (опыт 2026-10-21:
        // так сторож подталкивал по кругу и не доходил до перезапуска). Пошло — когда ушло дальше места остановки.
        if (s.nudgeAt && t < s.nudgeT + 1 && Date.now() - s.nudgeAt < 15000) return;
        s.nudgeAt = 0;
        if (t > s.lastTime + 0.2 || t < s.lastTime - 2) {
            s.bufPct = -1; s.bufSince = 0;
            if (s.lastTime >= 0 || t > 0.2) {
                var fake = false, sess = s;
                if (!s.everPlayed) {
                    // заставка «Подбираю»: подделка (видео гораздо короче фильма) — BSSources сам закроет плеер (s станет
                    // null) и поищет дальше: дальше этот сеанс не трогаем
                    try { fake = !!(window.BSSources && BSSources.played && BSSources.played(e.duration) === 'fake'); } catch (err) {}
                    if (fake || s !== sess || !s) return;
                    try { if (window.BSFix && BSFix.played) BSFix.played(); } catch (err) {}   // автоподбор нашёл рабочий
                    if (plainPlaying()) { plainSet(s.plainHost, true); log('по http пошло — сервер запомнен', s.plainHost); }
                    plainForget();
                    log('видео пошло через', ((Date.now() - s.startedAt) / 1000).toFixed(1), 'с,', s.avplay ? 'плеер ТВ' : 'встроенный', s.hls ? 'HLS' : 'файл', s.avSignal ? '(был сигнал загрузки)' : '');
                }
                s.played = true; s.everPlayed = true; s.watched = true;   // watched подмена потока не сбрасывает
            }
            s.lastTime = t;
            progress();
            spinnerOff();
            // Канал после переподключения или запасного адреса ровно идёт минуту — беда позади: следующий сбой снова
            // начинается с переподключения, а не сразу с закрытия плеера (аудит 2026-12-14 B1)
            if (s.iptv && s.steps && s.played) {
                if (!s.okSince) s.okSince = Date.now();
                else if (Date.now() - s.okSince > IPTV_OK) {
                    s.steps = 0; s.okSince = 0; s.restarted = false;
                    s.tried = [s.chan ? s.chan.url : s.tried[0]];
                    if (s.cur && s.tried.indexOf(s.cur) < 0) s.tried.push(s.cur);   // рабочий запасной адрес — тоже «свой»
                    log('канал идёт ровно — счётчик шагов с нуля');
                }
            }
        }
    }
    /* Lampa показывает круг по 'waiting' и прячет по 'playing'. После подгрузки посреди фильма 'playing' иногда не
     * приходит (hls.js, плеер ТВ) — видео идёт, а круг крутится, будто всё зависло. Время пошло — круг прячем. */
    function spinnerOff() {
        try { var el = document.querySelector('.player-video.video--load'); if (el) el.className = el.className.replace(/\s*\bvideo--load\b/g, ''); } catch (e) {}
    }

    /* Подгрузка буфера. Картинка стоит, но AVPlay сообщает «буфер 10%… 40%… 70%» — данные идут, поток жив.
     * Перезапуск в этот момент выбросил бы почти набранный буфер, и на медленной линии (4K, «Надёжно: 15 с»)
     * видео не пошло бы никогда. Пока процент растёт, простой не считаем — но не дольше BUFFER_GRACE подряд. */
    function onBuffer(e) {
        if (!s || s.paused || s.closing || !e) return;
        var p = parseFloat(e.down);
        if (!isNaN(p) && p > 0) s.avSignal = true;
        if (isNaN(p) || p <= 0 || p <= s.bufPct) return;
        s.bufPct = p;
        if (!s.bufSince) s.bufSince = Date.now();
        if (Date.now() - s.bufSince < cfg.BUFFER_GRACE) s.lastProgressAt = Date.now();
    }

    function tick() {
        if (!s) return;
        if (!playerOpen()) return stop();
        if (s.paused && !reallyPaused()) s.paused = false;   // сигнал «пауза» без паузы (перемотка в hls.js) — не верим
        if (s.paused || s.ended || document.hidden || s.closing) return;
        if (s.searching) return;              // ищем другой источник (sourceInPlayer)
        if (inGrace(s, Date.now())) return;   // Lampa восстанавливает плеер после Smart Hub
        // Нет сети — ничего не переключаем, ждём её возвращения (см. 'online').
        if (navigator.onLine === false || s.offline) { s.lastProgressAt = Date.now(); return; }
        // Ошибка плеера: ждём ERROR_GRACE — плеер (hls.js, AVPlay) часто восстанавливается сам. Ошибка соединения или
        // подготовки до первой картинки сама не проходит: переключаем через START_ERROR_GRACE.
        if (s.errorAt && Date.now() - s.errorAt > (s.everPlayed ? cfg.ERROR_GRACE : cfg.START_ERROR_GRACE)) { s.errorAt = 0; return escalate('выдал ошибку'); }
        var hlsWait = s.avplay && s.hls && !s.everPlayed;
        // Картинки нет — сразу сказать, что происходит, иначе кажется, что всё зависло
        if (hlsWait && !s.hinted && Date.now() - s.lastProgressAt > HLS_HINT) {
            s.hinted = true;
            noty('Подключаюсь к потоку…', HLS_START_LIMIT - HLS_HINT);
        }
        if (s.played && !s.avplay && !s.nudged && Date.now() - s.lastProgressAt > cfg.NUDGE) { s.nudged = true; nudge(); }
        // онлайн-источник с запасными: ждать первой картинки 15 с, а не 25 — дальше подбор другого (торренты — как было)
        if (s.online === undefined) s.online = !s.iptv && canOther();   // только под заставкой «Подбираю» (есть куда перейти)
        var limit = s.played ? cfg.PLAY_LIMIT : hlsWait ? (s.avSignal ? HLS_START_LIMIT : HLS_QUIET) : s.online ? cfg.ONLINE_START : cfg.START_LIMIT;
        if (Date.now() - s.lastProgressAt > limit) escalate(s.played ? 'остановился' : 'не запускается');
    }

    /** Идёт пауза после возврата из Smart Hub? Время вышло — снимаем. */
    function inGrace(st, now) {
        if (!st || !st.graceUntil) return false;
        if (now < st.graceUntil) return true;
        st.graceUntil = 0;
        return false;
    }
    /** Вернулись в приложение: отсчёт простоя с нуля и пауза RESUME_GRACE (восстановление AVPlay силами Lampa). */
    function onVisible(now) {
        if (!s) return;
        s.lastProgressAt = now;
        s.graceUntil = now + cfg.RESUME_GRACE;
        log('возврат в приложение — пауза сторожа', cfg.RESUME_GRACE / 1000, 'с');
    }

    /** Другой канал в том же плеере: перебранные адреса, шаги и отсчёт — заново, а чинить будем его, а не первый канал. */
    function chanSwitch(ch) {
        if (!s || !s.iptv || !ch || !ch.url) return;
        var url = String(ch.url);
        if (s.chan ? s.chan.url === url : s.tried[0] === url) return;      // тот же канал (первое событие ядра при старте)
        s.chan = { title: String(ch.name || ch.title || ''), url: url };
        s.tried = [url]; s.steps = 0; s.played = false; s.restarted = false; s.hinted = false; s.okSince = 0; s.cur = url;
        s.startedAt = s.lastProgressAt = Date.now(); s.lastTime = -1;
        // «Канал не работает — выберите другой»: человек как раз выбрал другой — закрытие отменяем (аудит B3)
        if (s.closing) { clearTimeout(s.closing); s.closing = null; }
        s.errorAt = 0;
        log('канал переключён', url.slice(0, 80));
    }

    function escalate(why) {
        if (!s || s.closing) return;
        var work = null;
        try { work = Lampa.Player.playdata(); } catch (e) {}
        s.steps++;
        log('зависание:', why, 'шаг', s.steps);

        if (s.iptv) {
            // канал переключили внутри плеера (s.chan) — playdata ядро не обновляет: там всё ещё первый канал сеанса
            var chUrl = s.chan ? s.chan.url : work && work.url, chName = s.chan ? s.chan.title : work && work.title;
            if (s.steps === 1 && chUrl) {
                noty('Канал не отвечает — переподключаюсь');
                // канал шёл на запасном адресе — переподключаемся к нему, а не к первому (ревью: основной мог быть мёртв)
                switchTo({ name: (work && work.quality_switched) || 'auto', url: s.cur || chUrl });
                return;
            }
            // Переподключение не помогло — пробуем другой адрес того же канала (индекс BSIptv из наших списков)
            if (chUrl && s.steps <= 3) {
                var alt = null;
                try { alt = window.BSIptv && window.BSIptv.alt ? window.BSIptv.alt(chName, chUrl, s.tried) : null; } catch (e) {}
                if (alt) {
                    noty('Канал не отвечает — пробую другой источник', 6000);
                    log('канал: другой адрес', String(alt).slice(0, 80));
                    switchTo({ name: (work && work.quality_switched) || 'auto', url: alt });
                    return;
                }
            }
            return giveUp('Канал не работает — выберите другой');
        }

        // Плеер ТВ не запустил поток .m3u8 — та же серия во встроенном плеере (hls.js), до смены источника
        if (!s.everPlayed && s.avplay && s.hls && !/^не отвечает/.test(why) && work && work.url && fallbackInner(work)) return;

        // https-ссылка сервера, который отдаёт тот же файл по http, не пошла — один раз по http (старый ТВ и сертификат)
        if (!s.everPlayed && plainRetry(work, why)) return;
        // http-ссылка тоже не пошла: что бы ни заиграло дальше (качество ниже, другой источник) — сервер не запоминаем
        if (!s.everPlayed && s.plainHost) { log('по http тоже не пошло', s.plainHost); plainForget(); }
        // запомненный http сам не запустился — забываем: в следующий раз снова https
        if (!s.everPlayed && s.plainFrom) { plainSet(s.plainFrom, false); s.plainFrom = ''; }

        // Видео ни разу не пошло, а это онлайн-источник с автоподбором — перебор качеств (по 25 с на каждое)
        // только тянет время: сразу другой источник — прямо в плеере, а если так нельзя — через закрытие плеера.
        if (!s.everPlayed && autoAvailable()) {
            if (sourceInPlayer()) return;
            return giveUp('Источник не работает — ищу другой', function () { try { BSFix.autoNext(); } catch (e) {} });
        }
        // то же у плагина без своего автоподбора (Online Mod, Lordfilm, Showy): одно качество ниже (4K, который ТВ не
        // тянет), не пошло — следующий плагин
        if (!s.everPlayed && !s.iptv && canOther()) {
            // ссылка мёртвая наверняка (проверка потока) — качество ниже не спасёт: сразу дальше
            var lower = s.steps <= 1 && work && !/^не отвечает/.test(why) ? nextQuality(work) : null;
            if (lower) { noty('Переключаю качество на ' + lower.name, 6000); s.tried.push(lower.url); switchTo(lower); return; }
            return giveUp('Источник не работает — ищу в других источниках', otherPlugin);
        }

        // Шаг 0: видео шло и встало — сначала тот же поток с того же места.
        if ((!s.restarted || Date.now() - s.restartedAt > cfg.RESTART_AGAIN) && s.played && s.lastTime > 5 && work && work.url) return restartSame(why === 'выдал ошибку' ? 'Ошибка потока' : 'Поток ' + why);

        var next = work ? nextQuality(work) : null;
        if (next && s.steps <= 3) {
            noty('Переключаю качество на ' + next.name, 6000);
            s.tried.push(next.url);
            switchTo(next);
            return;
        }
        // онлайн-источник: другой источник с той же серией — в плеере; нельзя — после закрытия плеера (bsfix.js)
        var auto = autoAvailable();
        if (auto && sourceInPlayer()) return;
        // плагин без своего автоподбора (Online Mod, Lordfilm, Showy) — следующий плагин
        var other = !auto && !s.iptv && !s.everPlayed && canOther();   // видео уже шло и встало — плагин не меняем (canOther)
        giveUp(auto ? 'Источник не отвечает — ищу другой' : other ? 'Источник не отвечает — ищу в других источниках' : 'Источник не отвечает — выберите другой',
            auto ? function () { try { BSFix.autoNext(); } catch (e) {} } : other ? otherPlugin : null);
    }

    function fmtPos(sec) { sec = Math.floor(sec); var m = Math.floor(sec / 60), x = sec % 60; return Math.floor(m / 60) + ':' + ('0' + m % 60).slice(-2) + ':' + ('0' + x).slice(-2); }

    function restartSame(reason) {
        var work = null;
        try { work = Lampa.Player.playdata(); } catch (e) {}
        if (!s || !work || !work.url) return;
        var pos = s.lastTime;
        s.restarted = true; s.restartedAt = Date.now();
        // канал переключили в плеере — playdata всё ещё первый канал сеанса (аудит B2); у канала нет «места»
        if (s.iptv) {
            noty(reason + ' — переподключаюсь…', 5000);
            switchTo({ name: work.quality_switched || 'auto', url: s.cur || (s.chan ? s.chan.url : work.url) });
            return;
        }
        noty(reason + ' — перезапускаю с ' + fmtPos(pos) + '…', 5000);
        switchTo({ name: work.quality_switched || 'auto', url: work.url });
        s.resumeAt = pos;
    }

    function switchTo(q) {
        s.errorAt = 0;
        s.okSince = 0;
        s.cur = q.url;                        // что играет сейчас (канал: запасной адрес, если перешли на него)
        s.lastProgressAt = Date.now();
        s.lastTime = -1;
        s.played = false;
        try { Lampa.PlayerPanel.listener.send('quality', { name: q.name, url: q.url }); }
        catch (e) { log('смена качества не удалась', e.message); giveUp('Не удалось сменить качество'); }
    }

    /* Другой источник, не выходя из плеера: пока ищем (до ~15 с), сторож ждёт; нашли — подменяем поток (с того же
     * места, если видео уже шло) и пишем, на какой источник; не нашли — закрываем плеер с подсказкой. */
    var SEARCH_WAIT = 20000;
    var IPTV_OK = 60000;     // канал ровно идёт столько — прошлые шаги починки забываем
    function sourceInPlayer() {
        if (!window.BSFix || typeof BSFix.findInPlayer !== 'function') return false;
        var sess = s, cur = null, from = '', was = '';
        try { cur = BSFix.current(); from = cur && cur.name; was = cur && cur.balanser; } catch (e) {}
        var started = false, answered = false;
        try {
            started = BSFix.findInPlayer(function (res) {
                answered = true;
                if (s !== sess || !s) return;                      // плеер закрыли или включили другое
                s.searching = false;
                s.graceUntil = 0;
                if (!res) return canOther() ? giveUp('Здесь рабочего нет — ищу в других источниках', otherPlugin) : giveUp('Рабочий источник не найден — выберите вручную');
                var pos = s.everPlayed && s.lastTime > 5 ? s.lastTime : 0;
                noty((res.name === was ? 'Ссылка на серию устарела — взял новую у «' + res.title + '»' : 'Переключаю на «' + res.title + '»') + (res.verdict === 'ok' ? ' — поток проверен' : ''), 7000);
                log('другой источник в плеере:', res.name, res.verdict);
                // новый поток — как новый запуск: свои качества и счётчики
                s.tried = [res.url]; s.steps = 0; s.restarted = false; s.everPlayed = false; s.startedAt = Date.now();
                plainForget();                                    // http-попытка была у прежнего источника
                s.hls = isHls(res.url); s.avSignal = false; s.hinted = false; s.stalls = 0;
                try { var w = Lampa.Player.playdata(); if (w) w.quality = null; } catch (e) {}
                try { $('.player-panel__quality').addClass('hide'); } catch (e) {}   // качества были от прежнего источника
                switchTo({ name: 'auto', url: res.url });
                if (pos) s.resumeAt = pos;
                quickCheck(res.url);
            });
        } catch (e) { log('поиск источника', e.message); }
        if (!started) return false;
        if (!answered && s === sess && s) {                       // ответ придёт позже — пока ищем, сторож не дёргается
            s.searching = true;
            s.graceUntil = Date.now() + SEARCH_WAIT;
            noty((from ? '«' + from + '»' : 'Источник') + ' не работает — ищу другой, не выходя из плеера…', 8000);
            // гонка не ответила вовсе — не ждать вечно
            setTimeout(function () { if (s === sess && s && s.searching) { s.searching = false; canOther() ? giveUp('Здесь рабочего нет — ищу в других источниках', otherPlugin) : giveUp('Рабочий источник не найден — выберите вручную'); } }, SEARCH_WAIT);
        }
        return true;
    }

    /** После закрытия плеера — следующий плагин (bssources.js через bsfix.js); false — его нет. */
    function otherPlugin() {
        var ok = false;
        try { ok = !!(window.BSFix && BSFix.otherPlugin && BSFix.otherPlugin('noanswer')); } catch (e) {}
        if (!ok) noty('Рабочий источник не найден — выберите вручную', 6000);   // ушли с экрана, пока закрывали, и т. п.
        return ok;
    }
    function canOther() { if (s && s.watched) return false; try { return !!(window.BSSources && BSSources.fallback && BSSources.here && BSSources.here()) && window.localStorage.getItem('bs_auto_source') !== 'false'; } catch (e) { return false; } }
    function autoAvailable() {
        try { return !!(window.BSFix && BSFix.current && BSFix.current()) && window.localStorage.getItem('bs_auto_source') !== 'false'; } catch (e) { return false; }
    }

    function giveUp(text, after) {
        if (s.closing) return;               // закрытие уже назначено — второй таймер не нужен
        // под заставкой «Подбираю» плеер человек не видит и читать нечего: закрываем сразу, поиск идёт дальше
        var veiled = !!after && !s.everPlayed && canOther();
        if (!veiled) noty(text, 7000);
        s.closing = setTimeout(function () {
            if (!s) return;
            s.closing = null;
            // плеер закрываем мы после сбоя, а не человек: список источника под ним нужен — выбрать другой (bssources.js cardBack)
            try { if (window.BSSources && BSSources.stay) BSSources.stay(); } catch (e) {}
            try { Lampa.Player.close(); } catch (e) { log('close', e.message); }
            stop();
            if (after) setTimeout(after, 600);
        }, veiled ? cfg.VEIL_CLOSE : cfg.CLOSE_DELAY);
    }

    /* ---------- подключение к Lampa ---------- */

    function addSettings() {
        if (!Lampa.SettingsApi) return;
        var samsungApp = false;                                   // плеер ТВ (AVPlay) есть только в приложении Samsung
        try { samsungApp = !!window.BSDevice && BSDevice.samsungApp(); } catch (e) {}
        if (samsungApp) Lampa.SettingsApi.addParam({
            component: 'bs_update',
            param: { name: 'bs_player_auto', type: 'trigger', 'default': true },
            field: {
                name: 'Автовыбор плеера',
                description: 'Если плеер ТВ не тянет видео — плеер Lampa'
            },
            onChange: function (v) { lsSet('bs_player_auto', String(v === true || v === 'true')); }
        });
        Lampa.SettingsApi.addParam({
            component: 'bs_update',
            param: { name: 'bs_guard', type: 'trigger', 'default': true },
            field: {
                name: 'Сторож плеера',
                description: 'Видео зависло — перезапустит или сменит источник'
            },
            onChange: function (v) { lsSet('bs_guard', String(v === true || v === 'true')); if (!(v === true || v === 'true')) stop(); }
        });
    }

    function start() {
        try {
            Lampa.Player.listener.follow('start', function (data) { try { hookAvplay(); } catch (e) {} beforeStart(data); begin(data); });
            Lampa.Player.listener.follow('destroy', function () {
                // не дождался: плеер ТВ так и не запустил .m3u8 — с этого сервера в следующий раз сразу встроенный
                if (s && s.avplay && s.hls && !s.everPlayed && !s.closing && Date.now() - s.startedAt > 5000) {
                    var w = null; try { w = Lampa.Player.playdata(); } catch (e) {}
                    if (w && w.url) { learn(w.url); log('HLS: закрыли, не дождавшись, — сервер', hostKey(w.url), 'запомнен'); }
                }
                stop(); restorePlayer();
            });
            var v = Lampa.PlayerVideo.listener;
            v.follow('timeupdate', onTime);
            v.follow('progress', onBuffer);
            // сигналы «играю» и «перемотал» сразу после нашего подталкивания — от самой перемотки, не движение фильма
            v.follow('play', function () { if (s) { s.paused = false; s.ended = false; if (!nudgeEcho()) progress(); } });
            v.follow('pause', function () { if (s) s.paused = true; });
            v.follow('rewind', function () { if (s) { s.ended = false; if (!nudgeEcho()) progress(); } });
            // досмотрели до конца: время больше не идёт — это не зависание (иначе через PLAY_LIMIT перезапуск)
            v.follow('ended', function () { if (s) { s.ended = true; s.lastProgressAt = Date.now(); } });
            v.follow('error', function (e) {
                if (s && !s.closing && !s.errorAt && (!e || e.fatal !== false)) s.errorAt = Date.now();
                // hls.js: «буфер на миг опустел, догружаю» (fatal false) — Lampa пишет это на экран на 10 с
                // («details [bufferStalledError] fatal [false]»), хотя видео идёт. Такие — не показывать.
                if (e && e.fatal === false && /buffer(Stalled|Nudge|Full|SeekOver)Error/.test(String(e.error || ''))) {
                    setTimeout(function () { try { $('.player-info__error').addClass('hide'); } catch (x) {} }, 0);
                }
            });
            window.addEventListener('offline', function () { if (s) { s.offline = true; noty('Нет сети — жду, видео продолжится само', 5000); } });
            window.addEventListener('online', function () {
                if (!s || !s.offline) return;
                s.offline = false; s.lastProgressAt = Date.now();
                setTimeout(function () {
                    // Сеть вернулась: если видео стоит — тот же поток с того же места (флаг шага 0 не тратим).
                    // Lampa ещё восстанавливает AVPlay после Smart Hub — не мешаем, дальше решит tick после паузы
                    if (s && !s.paused && !inGrace(s, Date.now()) && Date.now() - s.lastProgressAt > 2500 && s.lastTime > 0) {
                        var was = s.restarted; restartSame('Сеть вернулась'); s.restarted = was;
                    }
                }, 3000);
            });
            // Пока приложение свёрнуто, простой не считаем: при возврате отсчёт с нуля и пауза на восстановление AVPlay.
            document.addEventListener('visibilitychange', function () {
                if (s && !document.hidden) onVisible(Date.now());
            });
            // ТВ-канал переключили в плеере (стрелки, номер): ядро меняет только адрес видео — сеанс сторожа начинаем для нового канала
            try { Lampa.PlayerIPTV.listener.follow('play', function (e) { chanSwitch(e && e.channel); }); } catch (e) {}
            Lampa.PlayerPanel.listener.follow('quality', function (e) {
                if (!s || !e) return;          // смена качества пользователем — даём новому потоку время
                if (s.tried.indexOf(e.url) < 0) s.tried.push(e.url);
                s.lastProgressAt = Date.now(); s.lastTime = -1; s.played = false; s.errorAt = 0;
                if (s.iptv) s.hinted = false;   // новый адрес канала — можно снова сказать «подключаюсь»
                // ручная смена качества пользователем — шаг 0 снова доступен для нового потока
            });
        } catch (e) { log('не подключился', e.message); }
        try { hookAvplay(); } catch (e) {}
        try { addSettings(); } catch (e) {}
        try { if (!playerOpen()) restorePlayer(); } catch (e) {}    // закрыли приложение посреди просмотра
    }

    /* Ошибки AVPlay до сторожа не доходят: Lampa пересылает их в обработчик 'error', а он читает video.error,
     * которого у обёртки AVPlay нет, — и молчит. Без этого сторож ждал полный START_LIMIT (25 с) после
     * PLAYER_ERROR_CONNECTION_FAILED, пришедшего через 3 с (проверено на эмуляторе ТВ). Берём ошибку у самого AVPlay. */
    function avError(what) {
        if (s && !s.closing && !s.errorAt) { s.errorAt = Date.now(); log('AVPlay: ' + what); }
    }
    /* M8: hookAvplay зовётся и на каждом 'start' плеера — чужой скрипт мог заменить наши обёртки. Плагин, сохранивший нашу
     * прежнюю обёртку и зовущий её из своей, второй раз в нашу логику не попадёт (avBusy): счёт остановок не удвоится. */
    var avBusy = { l: 0, p: 0 };
    function hookAvplay() {
        var av = window.webapis && window.webapis.avplay;
        if (!av) return;
        var setListener = av.setListener, prepareAsync = av.prepareAsync;
        if (typeof setListener !== 'function' || setListener.__bsGuard) setListener = null;
        if (typeof prepareAsync !== 'function' || prepareAsync.__bsGuard) prepareAsync = null;      // уже обёрнут — второй раз не оборачиваем
        if (setListener) av.setListener = function (l) {
            if (avBusy.l) return setListener.apply(av, arguments);
            avBusy.l = 1;
            try { return listen.apply(this, arguments); } finally { avBusy.l = 0; }
        };
        function listen(l) {
            if (l && typeof l === 'object') {
                var copy = {}, k;
                for (k in l) copy[k] = l[k];
                var onerror = l.onerror;
                copy.onerror = function (type) { avError(type); if (onerror) return onerror.apply(this, arguments); };
                var onbs = l.onbufferingstart;
                copy.onbufferingstart = function () { if (s) { s.avSignal = true; if (s.everPlayed) s.stalls++; } if (onbs) return onbs.apply(this, arguments); };
                var onbp = l.onbufferingprogress;
                copy.onbufferingprogress = function () { if (s) s.avSignal = true; if (onbp) return onbp.apply(this, arguments); };
                return setListener.call(av, copy);
            }
            return setListener.apply(av, arguments);
        }
        if (setListener) av.setListener.__bsGuard = true;
        // play() не перехватываем: PLAYER_ERROR_INVALID_STATE бывает и у рабочих каналов (Lampa зовёт play() до конца
        // подготовки, поток потом идёт сам — проверено на ТВ, TV Skaz 1.7.59). Ошибкой её считать нельзя.
        if (prepareAsync) {
            av.prepareAsync = function (ok, fail) {
                if (avBusy.p) return prepareAsync.apply(av, arguments);
                avBusy.p = 1;
                try {
                    return prepareAsync.call(av, ok, function (e) { avError('prepare ' + (e && (e.name || e.message) || '')); if (fail) return fail.apply(this, arguments); });
                } finally { avBusy.p = 0; }
            };
            av.prepareAsync.__bsGuard = true;
        }
    }

    return { start: start, cfg: cfg, _hls: { isHls: isHls, hostKey: hostKey, learned: learned, learn: learn }, stalls: function () { return s ? s.stalls : 0; }, _state: function () { return s; }, _inGrace: inGrace, _hookAvplay: hookAvplay, _plain: { host: plainHost, known: plainKnown, before: plainBefore } };
})();
