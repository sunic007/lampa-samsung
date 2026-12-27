/*
 * Дополнительные функции для телевизора.
 *
 *  1. Быстрый старт (bs_fast_start, вкл.): на плеере Tizen поток .m3u8 сразу уходит в AVPlay.
 *     Без этого Lampa сначала сама качает плейлист запросом страницы (с Origin: null) —
 *     CDN часто отказывает или молчит, и старт затягивается до 10 с таймаута.
 *     Цена: список качеств из плейлиста не строится, звуковые дорожки AVPlay отдаёт сам.
 *  2. Пропуск рекламы (bs_noads, выкл.): Lampa считает сборку личной и рекламу не запускает
 *     (штатная метка personal1.lampa). Реклама — часть сервиса byskaz, поэтому по умолчанию
 *     выключено. Применяется после перезапуска Lampa.
 *  3. Таймер сна (bs_sleep, кнопка «Сон» в плеере): через 30/60/90 минут или после текущей серии/фильма —
 *     пауза, и если за минуту не нажать кнопку, приложение закрывается.
 *  4. Цветные кнопки пульта в плеере: красная — другой источник (закрыть плеер),
 *     зелёная — качество, жёлтая — озвучка, синяя — субтитры.
 */
var BSFeatures = (function () {
    function lsGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
    function lsSet(k, v) { try { window.localStorage.setItem(k, v); } catch (e) {} }
    function on(k, def) { var v = lsGet(k); return v === null ? def : v === 'true'; }
    function noty(t, time) { try { Lampa.Noty.show(t, { time: time || 5000 }); } catch (e) {} }
    function playerOpen() { try { return !!Lampa.Player.opened(); } catch (e) { return false; } }
    /** Устройство — bsdevice.js (нет модуля — «нет»). */
    function dev(f) { try { return !!window.BSDevice[f](); } catch (e) { return false; } }

    /* ---------- 2. Пропуск рекламы и свежие плагины: ставится сразу, до запуска Lampa ----------
     * Реклама. Lampa не показывает рекламу личным сборкам: при старте она запрашивает рядом с
     * собой файл-метку ./personal1.lampa (Personal.confirm) — метка влияет только на рекламу.
     * Метка лежит в пакете; пока «Пропускать рекламу» выключено, мы прячем её от Lampa, и
     * реклама идёт как обычно. Блокировать рекламные запросы по сети нельзя: рекламная
     * библиотека тогда ждёт свой таймаут, и старт фильма затягивается (замер: 24 с против 4,5 с).
     *
     * Плагины byskaz/Skaz: у них есть Last-Modified, но нет Cache-Control, и телевизор вправе
     * держать старую копию ~10% её «возраста» (файл, не менявшийся полгода, — недели две).
     * Добавляем метку дня — обновлённый плагин приходит не позже чем через сутки (меняется в 05:00 по Ташкенту, ночью).
     * С меткой часа (1.4.5) ТВ каждый час заново качал все ~13 плагинов по одному. «Проверить и обновить» в настройках
     * меняет метку сразу (bs_plugins_salt) — свежие плагины без ожидания. */

    var FRESH_HOSTS = /^https?:\/\/([a-z0-9-]+\.)*(byskaz\.ru|skaz\.tv|skaz\.team|skaztv\.online|skaztv\.top)\//i;
    /** Адрес плагина byskaz/Skaz с меткой дня или '' (не наш хост / метка уже есть / сама Lampa). */
    function freshUrl(url) {
        url = String(url || '');
        if (!FRESH_HOSTS.test(url) || /[?&]_bs=/.test(url) || /\/app\.min\.js/.test(url)) return '';
        var salt = lsGet('bs_plugins_salt'), hash = '', h = url.indexOf('#');
        if (h >= 0) { hash = url.slice(h); url = url.slice(0, h); }
        return url + (url.indexOf('?') < 0 ? '?' : '&') + '_bs=' + Math.floor(Date.now() / 86400000) + (salt ? '-' + salt : '') + hash;
    }

    /* Видеобиблиотеки. На file:// Lampa берёт hls/dash/qrcode с сервера (~1,1 МБ; с меткой дня — заново каждый день),
     * хотя они лежат в пакете побайтно такими же (md5; не менялись с пакета 1.7.38 — тест «библиотеки: … (md5)»).
     * Берём из пакета, когда:
     *  - сама Lampa из пакета (bsSource 'local'/'bundled') — файлы одной сборки;
     *  - Lampa с сервера или своя копия, и её версия не новее той, с которой сверен наш выпуск (BS_RELEASE_CORE в
     *    loader.js). Вышла Lampa новее — библиотеки снова идут с сервера, пока не выйдет наш выпуск с ней.
     * BS_RELEASE_CORE говорит только о выпуске модулей (с каким ядром он сверен), а не о файлах vender/ в установленном
     * .wgt: пакет на ТВ может быть старее. Что файлы во всех пакетах одни и те же, держит тест с закреплёнными md5
     * («библиотеки: hls/dash/qrcode в пакете те же…» в tests/run.cjs) — он падает, если update_bundled.py принёс другие;
     * тогда сюда нужна проверка версии пакета. Сервер сверяет tools/vender_check.py (lampa-watch).
     *  - Lampa новее, но её номер есть в списке сверенных (2.4.93, аудит скорости 2026-12-27: Skaz выпускает ядро чаще
     *    нас, и выигрыш 2.4.88 был выключен у всех). lampa-watch каждый час сверяет hls/dash/qrcode сервера с src/vender
     *    по md5 (tools/vender_check.py --record) и пишет номер ядра в version.json "vender_ok"; отличаются — номер оттуда
     *    убирает. ТВ берёт список из version.json (BSUpdate._manifest: GitHub, затем копии на CDN) не чаще раза в 6 ч,
     *    после запуска, и держит в bs_vender_ok — срабатывает со следующего запуска. Номера нет — с сервера, как раньше.
     * Выключатель: localStorage bs_vender_local = 'false'. Файл из пакета не загрузился — тот же файл с сервера. */
    function verNum(v) { var m = /(\d+)\.(\d+)\.(\d+)/.exec(String(v || '')); return m ? +m[1] * 1e6 + +m[2] * 1e3 + +m[3] : 0; }
    var VER_RE = /^\d{1,3}\.\d{1,3}\.\d{1,3}$/;
    function venderOk(run) {
        var l = String(lsGet('bs_vender_ok') || '').split(','), i;
        for (i = 0; i < l.length; i++) if (VER_RE.test(l[i]) && verNum(l[i]) === run) return true;
        return false;
    }
    function venderKnownCore() {
        if (!on('bs_vender_local', true)) return false;
        var rel = verNum(typeof BS_RELEASE_CORE !== 'undefined' ? BS_RELEASE_CORE : ''), run = 0;
        try { run = verNum(window.Lampa.Manifest.app_version); } catch (e) {}
        return run > 0 && ((rel > 0 && run <= rel) || venderOk(run));
    }
    var VENDER_OK_EVERY = 6 * 3600 * 1000;
    /** Список ядер со сверенными библиотеками из version.json → bs_vender_ok. Ответа нет — список прежний.
     *  Добавлять номера может только сам GitHub (src 0); копии на CDN бывают старее — по ним только убираем (как hold
     *  в update.js). Проверка обновлений выключена (bs_gh_update=false) — не спрашиваем. */
    function venderRefresh() {
        var U = window.BSUpdate, at = +lsGet('bs_vender_ok_at') || 0, now = Date.now();
        if (!U || typeof U._manifest !== 'function' || lsGet('bs_gh_update') === 'false') return;
        if (at && now - at < VENDER_OK_EVERY && now >= at) return;
        U._manifest(function (m, src) {
            if (!m) return;
            var l = Object.prototype.toString.call(m.vender_ok) === '[object Array]' ? m.vender_ok : [], out = [], i;
            var had = ',' + String(lsGet('bs_vender_ok') || '') + ',';
            for (i = 0; i < l.length && out.length < 40; i++) {
                if (typeof l[i] === 'string' && VER_RE.test(l[i]) && (src === 0 || had.indexOf(',' + l[i] + ',') >= 0)) out.push(l[i]);
            }
            lsSet('bs_vender_ok', out.join(','));
            lsSet('bs_vender_ok_at', String(Date.now()));
        });
    }
    function localVender(url) {
        var m = /^https?:\/\/lampa\.byskaz\.ru\/lampa-main\/vender\/((hls|dash|qrcode)\/[a-z]+\.js)/.exec(String(url || ''));
        if (!m) return '';
        var src = typeof bsSource !== 'undefined' ? bsSource : '';
        return src === 'local' || src === 'bundled' || ((src === 'cache' || src === 'server') && venderKnownCore()) ? 'vender/' + m[1] : '';
    }
    /* ---------- плагины Skaz — после главной (2.4.89, владелец: «купил или авторизовался в Сказ — пусть через Сказ») ----------
     * lampainit.js byskaz делает два дела: (1) ставит window.lampa_settings — это нужно до запуска Lampa, остаётся как было
     * (loader.js ждёт его, bsInitWait); (2) как только появилась Lampa, грузит plugins/privateinit.js, а тот — всю цепочку
     * Skaz: стиль меню, радио, подборки, каталог, bundle.js, прокси TMDB, kp.js, tv.js (377 КБ) и из него onlines.js
     * (324 КБ). Замер (Chromium, UA Tizen, CPU ×6): privateinit 683–839 мс, tv.js 200–257 мс, onlines 108–275 мс работы
     * главного потока — ровно когда строится главная. Откладываем одно место — сам <script> privateinit.js (держим
     * узел, который ядро отдало в appendChild, и вставляем его позже: адрес и обработчики — те же, загрузка одна):
     *  (а) главная готова: через SK_AFTER после 'app ready', пульт молчит SK_IDLE, бесплатные источники (BSSources)
     *      уже подключились; листают дольше — всё равно через SK_MAX; 'ready' не пришёл — через SK_HARD (у ядра на
     *      этом <script> свой сторож на 60 с — успеваем раньше);
     *  (б) сразу — открыли настройки Lampa или левое меню (там пункты и раздел Skaz), наши «Телеканалы» (TV Skaz),
     *      либо позвали BSFeatures.skazNow(); открыли карточку — как только подключатся бесплатные источники.
     * Как раньше, сразу при запуске (skazDeferOk): человек пользуется Skaz (вход в CUB/Skaz, свой плагин Skaz, главный
     * источник — Skaz, недавно смотрел через Skaz); Lampa открывается не с главной (ссылка, последний экран плагина,
     * сборка «только IPTV»); главная строится не из cub/tmdb (источник kp даёт kp.js); тема Skaz (interface_mod);
     * раздел плагина стоит вкладкой в «Мои сервисы»; старый Tizen без document.currentScript; метка bs_skaz_defer = 'false'.
     * Плагины Skaz позднюю загрузку умеют (window.appready), кроме тех, что ждут только событие 'app ready' (радио,
     * season-episode, сам privateinit): им отдаём это событие сами (skazReplayHook; чей обработчик — по
     * document.currentScript, хосты FRESH_HOSTS). Без срока: цепочка вставлена после 'app ready', значит, каждый её
     * скрипт, когда бы ни пришёл (медленная сеть — и через минуту), настоящего события уже не увидит. */
    var SKAZ_INIT = /^https?:\/\/([a-z0-9-]+\.)*byskaz\.ru\/plugins\/privateinit\.js/i,
        SKAZ_OWN = /^(https?:)?\/\/([a-z0-9-]+\.)*(skaz\.tv|skaztv\.online|skaztv\.top|skaz\.team)\//i;
    var SK_AFTER = 3000, SK_IDLE = 1500, SK_STEP = 500, SK_MAX = 20000, SK_HARD = 45000, SK_USE_LIFE = 7 * 24 * 3600 * 1000;
    // экраны ядра, с которых Lampa может открыться при «начинать с последнего» без плагинов Skaz
    var SK_CORE_START = ['main', 'full', 'category', 'category_full', 'actor', 'favorite', 'torrents', 'mytorrents', 'relise', 'timetable', 'subscribes', 'company', 'feed',
        'bookmarks', 'episodes', 'myperson', 'ai_facts', 'ai_recommendations', 'discuss', 'recomend', 'watch_history', 'friend', 'achievements'],
        SK_COMP = /skaz|radiovera|porborki/i;      // экраны плагинов Skaz (tvskaz, lampacskaz, skazcard, радио, подборки)
    var skz = null;      // {state: 'held' | 'fired', node, parent, heldAt, readyAt, lastKey, timer, keys, want, why, firedAt, replay, seen}
    function lsFilled(k) { var v = lsGet(k); return !!v && v !== '""' && v !== 'null' && v !== 'false'; }
    /** Человек пользуется Skaz — то же, что skazUser() в bssources.js (вход в CUB или Skaz, свой плагин Skaz в
     *  «Расширениях»), плюс: Skaz выбран главным источником или через него недавно смотрели (bs_srv_lastuse, skazauto.js). */
    function skazUser() {
        if (lsFilled('account_email') || lsFilled('skaz_account_key')) return true;
        var list = null, i, p, url, t;
        try { list = JSON.parse(lsGet('plugins') || '[]'); } catch (e) { list = null; }
        if (Object.prototype.toString.call(list) === '[object Array]') {
            for (i = 0; i < list.length; i++) {
                p = list[i]; url = typeof p === 'string' ? p : p && (p.url || p.link);
                if (url && SKAZ_OWN.test(String(url)) && (typeof p === 'string' || p.status === undefined || +p.status)) return true;
            }
        }
        if (lsGet('bs_src_main') === 'skaz' && lsGet('bs_src_main_by') !== 'auto') return true;
        try { if (window.BSSources && typeof window.BSSources.mainId === 'function' && window.BSSources.mainId() === 'skaz') return true; } catch (e) {}
        t = parseInt(lsGet('bs_srv_lastuse'), 10) || 0;
        return t > 0 && Date.now() - t < SK_USE_LIFE;
    }
    /** Откладывать ли цепочку Skaz в этом запуске (причины «нет» — в описании выше). */
    function skazDeferOk() {
        var v, act = null;
        if (lsGet('bs_skaz_defer') === 'false') return false;
        try { if (!('currentScript' in document)) return false; } catch (e) { return false; }
        if (skazUser()) return false;
        try { if (window.start_deep_link || (window.lampa_settings && window.lampa_settings.iptv)) return false; } catch (e) { return false; }
        v = lsGet('source');
        if (v && v !== 'cub' && v !== 'tmdb') return false;
        v = lsGet('theme_select');
        if (v && v !== 'default') return false;
        if (/sec_[at]_/.test(String(lsGet('bs_svc_mine') || ''))) return false;
        if (lsGet('start_page') === 'last') {
            try { act = JSON.parse(lsGet('activity') || 'null'); } catch (e) { return false; }
            if (act && act.component && SK_CORE_START.indexOf(String(act.component)) < 0 && !/^bs/.test(String(act.component))) return false;
            if (act && act.source && act.source !== 'cub' && act.source !== 'tmdb') return false;
        }
        return true;
    }
    function skazSrcBusy() { try { return !!(window.BSSources && typeof window.BSSources.pending === 'function' && window.BSSources.pending()); } catch (e) { return false; } }
    /** Из appendChild: это <script> privateinit.js и его надо придержать — true (узел не вставлен, вставим в skazFire). */
    function skazHold(n, parent) {
        if (skz || !SKAZ_INIT.test(String(n.getAttribute('src') || '')) || !skazDeferOk()) return false;
        var d = skz = { state: 'held', node: n, parent: parent, heldAt: Date.now(), readyAt: 0, lastKey: 0, timer: null, keys: null, want: false, why: '', firedAt: 0 };
        d.keys = function () { d.lastKey = Date.now(); };
        try { window.addEventListener('keydown', d.keys, true); } catch (e) {}
        d.timer = setTimeout(skazTick, SK_STEP);
        console.log('BS skaz', 'плагины Skaz — после главной');
        return true;
    }
    function skazTick() {
        var d = skz, now = Date.now();
        if (!d || d.state !== 'held') return;
        d.timer = null;
        if (now - d.heldAt >= SK_HARD) return skazFire('срок');
        if (!d.readyAt && window.appready) { d.readyAt = now; try { skazWatch(); } catch (e) {} }
        if (d.readyAt) {
            if (now - d.readyAt >= SK_MAX) return skazFire('срок после запуска');
            if (!skazSrcBusy() && (d.want || (now - d.readyAt >= SK_AFTER && now - d.lastKey >= SK_IDLE))) return skazFire(d.want ? d.why : 'главная готова');
        }
        d.timer = setTimeout(skazTick, SK_STEP);
    }
    /** Вставить придержанный <script> (один раз). true — вставили сейчас. */
    function skazFire(why) {
        var d = skz;
        if (!d || d.state !== 'held') return false;
        d.state = 'fired';
        d.firedAt = Date.now();
        if (d.timer) { clearTimeout(d.timer); d.timer = null; }
        try { window.removeEventListener('keydown', d.keys, true); } catch (e) {}
        console.log('BS skaz', 'подключаю плагины Skaz:', why);
        try { if (window.appready) { d.replay = true; d.seen = []; skazReplayHook(); } } catch (e) {}
        var n = d.node, parent = d.parent;
        d.node = d.parent = d.keys = null;
        // через текущий appendChild (наш перехват и чужие): skz уже есть — второй раз не придержим, метка дня (freshUrl) ставится как раньше
        try { Node.prototype.appendChild.call(parent, n); } catch (e) { console.log('BS skaz', e && e.message); }
        return true;
    }
    /** Нужны сейчас (настройки, меню, «Телеканалы»): true — цепочка была придержана и пошла грузиться. */
    function skazNow(why) { return skazFire(why || 'по требованию'); }
    /** Нужны скоро (открыта карточка): без ожидания тишины пульта, но после бесплатных источников. */
    function skazSoon(why) { var d = skz; if (d && d.state === 'held' && !d.want) { d.want = true; d.why = why || 'карточка'; } }
    /** После запуска Lampa: что из открытого требует плагины Skaz сразу. */
    function skazWatch() {
        try { Lampa.Settings.listener.follow('open', function () { skazNow('настройки'); }); } catch (e) {}
        try { Lampa.Controller.listener.follow('toggle', function (e) { if (e && e.name === 'menu') skazNow('меню'); }); } catch (e) {}
        try {
            Lampa.Listener.follow('activity', function (e) {
                if (!e || e.type !== 'start' || !skz || skz.state !== 'held') return;
                var c = String(e.component || '');
                if (c === 'full') skazSoon('карточка');
                else if (SK_COMP.test(c)) skazNow('экран ' + c);
            });
        } catch (e) {}
    }
    /** Скрипт, который сейчас выполняется, — плагин byskaz/Skaz. */
    function skazScript() {
        try { var s = document.currentScript; return !!(s && FRESH_HOSTS.test(String(s.src || s.getAttribute('src') || ''))); } catch (e) { return false; }
    }
    /** Цепочку вставили после 'app ready' (d.replay): обработчикам этого события из плагинов Skaz отдаём его сами — один раз
     *  каждому (d.seen), без срока. Цепочку не откладывали или вставили до 'app ready' — обёртки нет вовсе. Не снимаем её
     *  (как hookFollow в bssources.js): для чужих скриптов и других событий она прозрачна. */
    function skazReplayHook() {
        var L = Lampa.Listener, F = L && L.follow;
        if (typeof F !== 'function' || F.__bsSkaz) return;
        var wrap = function (name, fn) {
            try {
                var d = skz;
                if (name === 'app' && typeof fn === 'function' && d && d.replay && d.seen.indexOf(fn) < 0 && skazScript()) {
                    d.seen.push(fn);
                    setTimeout(function () { try { fn({ type: 'ready' }); } catch (e) { console.log('BS skaz ready', e && e.message); } }, 0);
                }
            } catch (e) {}
            return F.apply(this, arguments);
        };
        wrap.__bsSkaz = true;
        L.follow = wrap;
    }

    /** Файл из пакета не загрузился (нет в старом пакете, не прочитался) — один раз тот же адрес с сервера. Ядро получает
     * ровно один ответ (onload или onerror): у него на этом <script> свой сторож на 60 с (putScriptAsync зовёт s.onerror()),
     * а библиотеки идут очередью по одной — молчащий сервер не должен её держать. Поэтому у запасной загрузки свой срок,
     * а повторный onerror (сторож ядра) во время неё сразу отдаёт ядру ошибку. */
    var VENDER_WAIT_MS = 20000;
    function venderFallback(n, url, parent, append) {
        var load = n.onload, error = n.onerror, started = false, done = false, timer = null, srv = null;
        function fin(ok) {
            if (done) return;
            done = true;
            if (timer) { try { clearTimeout(timer); } catch (e) {} timer = null; }
            var f = ok ? load : error;
            // итог отдан — обработчики снимаем с обоих <script> и ссылки на функции ядра не держим (узлы остаются в DOM)
            load = error = null;
            try { n.onload = n.onerror = null; if (srv) srv.onload = srv.onerror = null; } catch (e) {}
            srv = null;
            try { if (typeof f === 'function') f.call(n); } catch (e) {}
        }
        n.onload = function () { fin(true); };
        n.onerror = function () {
            if (done) return;
            if (started) return fin(false);                       // сторож ядра: запасная загрузка так и не ответила
            started = true;
            try {
                var s = srv = document.createElement('script');
                s.onload = function () { fin(true); };
                s.onerror = function () { fin(false); };
                s.async = true; s.__bsSrv = true;
                s.setAttribute('src', url);
                timer = setTimeout(function () { timer = null; fin(false); }, VENDER_WAIT_MS);
                append.call(parent, s);
            } catch (e) { fin(false); }
        };
    }

    /* dash.js (653 КБ) нужен только для .mpd, а Lampa грузит и разбирает его при каждом запуске. Когда библиотеки идут
     * из пакета (см. выше), при запуске его пропускаем (ядру отвечаем «загружено» — его очередь идёт дальше), а перед
     * первым .mpd читаем из пакета сразу, до плеера ядра (PlayerVideo.url проверяет typeof dashjs): путь .mpd тот же,
     * что и раньше, вызов остаётся синхронным.
     * Файл из пакета не прочитался — без dash.js ядро отдало бы .mpd браузеру, и видео не пошло бы. Поэтому этот вызов
     * PlayerVideo.url откладываем, пока библиотека не придёт с сервера (не дольше DASH_WAIT_MS; потом — как без неё).
     * За это время открыли другое видео или закрыли плеер — отложенный запуск отменяется (закрытие плеера меняет
     * dashSeq: иначе плеер, открытый заново до своего url — IPTV с замком на канале, — получил бы брошенное видео). Сервер не дал библиотеку
     * или не уложился в срок — следующий .mpd пробует заново.
     * Выключатель: localStorage bs_dash_defer = 'false'. */
    var dashDeferred = false, dashSeq = 0, dashScript = null, dashCbs = [], DASH_WAIT_MS = 10000;
    function dashSkip(url) { return /\/vender\/dash\/dash\.js/.test(String(url || '')) && on('bs_dash_defer', true) && !!localVender(url); }
    /** Сразу, из пакета. true — dashjs есть. */
    function dashNow() {
        if (typeof dashjs !== 'undefined') return true;
        try {
            var x = new XMLHttpRequest();
            x.open('GET', 'vender/dash/dash.js', false);
            x.send(null);
            var code = String(x.responseText || '');
            if ((x.status === 200 || x.status === 0) && code.length > 100000) {
                var s = document.createElement('script');
                s.type = 'text/javascript';
                s.text = code;
                document.body.appendChild(s);
                if (s.parentNode) s.parentNode.removeChild(s);
            }
        } catch (e) { console.log('BS dash', e && e.message); }
        return typeof dashjs !== 'undefined';
    }
    function dashEnd(f) {
        if (f !== dashScript) return;
        dashScript = null;
        f.onload = f.onerror = null;
        var list = dashCbs, i;
        dashCbs = [];
        for (i = 0; i < list.length; i++) { try { list[i](); } catch (e) {} }
    }
    /** С сервера. cb — один раз: библиотека пришла, сервер отказал или вышел срок (тогда эта попытка брошена). */
    function dashFetch(cb) {
        var done = false, timer = null, f = dashScript;
        function once() {
            if (done) return;
            done = true;
            if (timer) { try { clearTimeout(timer); } catch (e) {} timer = null; }
            cb();
        }
        dashCbs.push(once);
        if (!f) {
            try {
                f = dashScript = document.createElement('script');
                f.async = true; f.__bsSrv = true;
                f.onload = function () { dashEnd(f); };
                f.onerror = function () { dashEnd(f); };
                f.setAttribute('src', (typeof BS_SERVER !== 'undefined' ? BS_SERVER : 'http://lampa.byskaz.ru/lampa-main/') + 'vender/dash/dash.js');
                document.body.appendChild(f);
            } catch (e) { if (f) dashEnd(f); else { dashCbs = []; once(); } return; }
        }
        if (!done) timer = setTimeout(function () { timer = null; if (f === dashScript) dashEnd(f); else once(); }, DASH_WAIT_MS);
    }
    function installDash() {
        var PV = Lampa.PlayerVideo, orig = PV.url;
        if (!orig || PV.__bsDash) return;
        PV.__bsDash = true;
        try { Lampa.Player.listener.follow('destroy', function () { dashSeq++; }); } catch (e) {}
        var wrap = function (src) {
            var my = ++dashSeq, self = this, args = arguments, wait = false;
            try { wait = dashDeferred && /\.mpd/.test(String(src)) && !dashNow(); } catch (e) { wait = false; }
            if (!wait) return orig.apply(this, arguments);
            try {
                dashFetch(function () { if (my === dashSeq && playerOpen()) orig.apply(self, args); });
            } catch (e) { return orig.apply(this, arguments); }
        };
        if (orig.__bs) wrap.__bs = true;
        PV.url = wrap;
    }

    /* Глобальные перехваты: ставим один раз (файл могут загрузить повторно — двойная обёртка), только если есть что
     * перехватывать, и наша часть никогда не ломает сам вызов: ошибка в ней — вызов идёт как есть. */
    (function installNetHooks() {
        var XP = typeof XMLHttpRequest !== 'undefined' && XMLHttpRequest.prototype, XO = XP && XP.open;
        if (typeof XO === 'function' && !XO.__bs) {
            XP.open = function (m, u) {
                try {
                    if (/personal1\.lampa(\?|#|$)/.test(String(u)) && !on('bs_noads', false)) {
                        arguments[1] = String(u).replace('personal1.lampa', 'bs-ads-on.lampa');   // такого файла нет — реклама включена
                    }
                } catch (e) {}
                return XO.apply(this, arguments);
            };
            XP.open.__bs = true;
        }
        var NP = typeof Node !== 'undefined' && Node.prototype, AC = NP && NP.appendChild;
        if (typeof AC === 'function' && !AC.__bs) {
            NP.appendChild = function (n) {
                try {
                    if (n && n.tagName === 'SCRIPT' && n.src) {
                        if (skazHold(n, this)) return n;       // privateinit.js byskaz — после главной (см. skazHold)
                        var url = n.getAttribute('src'), local = n.__bsSrv ? '' : localVender(url);
                        if (local && dashSkip(url)) {
                            dashDeferred = true;
                            setTimeout(function () { try { if (typeof n.onload === 'function') n.onload(); } catch (e) {} }, 0);
                            return n;
                        }
                        if (local) { venderFallback(n, url, this, NP.appendChild); n.setAttribute('src', local); }
                        var bust = freshUrl(n.getAttribute('src'));
                        if (bust) n.setAttribute('src', bust);
                    }
                } catch (e) {}
                return AC.apply(this, arguments);
            };
            NP.appendChild.__bs = true;
        }
    })();

    /* Фон Lampa на телевизоре по умолчанию выключен (2.4.85). Размытый фон — три полноэкранных canvas (~25 МБ) и
     * перерисовка через секунду на каждой карточке. Замер (Chromium, UA Tizen, CPU ×6, 16 кнопок на главной):
     * классический вид 12,1 → 4,0 с работы главного потока, отрисовка 7,8 → 0,7 с; «Стрим» (свой фон, ядро и так
     * прячет под opacity:0) 9,7 → 8,1 с. Разово (bs_bg_tv1): только если человек сам фон не настраивал — в
     * localStorage нет 'background'; включал («true») — не трогаем. Настройка Lampa «Фон» остаётся — вернуть можно.
     * Пишем до старта Lampa, строкой, как «Плавный режим»; Lampa уже запущена (плагин Android) — через Storage.set. */
    function bgTvDefault() {
        if (lsGet('bs_bg_tv1') || !dev('tv')) return false;
        lsSet('bs_bg_tv1', '1');
        if (lsGet('background') !== null) return false;
        try { if (window.Lampa && Lampa.Storage && typeof Lampa.Storage.set === 'function') { Lampa.Storage.set('background', 'false'); return true; } } catch (e) {}
        lsSet('background', 'false');
        return true;
    }
    try { bgTvDefault(); } catch (e) {}

    /* ---------- 1. Быстрый старт ---------- */

    function installFastStart() {
        var PV = Lampa.PlayerVideo, orig = PV.url;
        if (!orig || orig.__bs) return;
        var fast = function (src, change_quality) {
            if (on('bs_fast_start', true) && dev('tvPlayer') && /\.m3u8/i.test(String(src)) && !change_quality) {
                // url() решает «качать плейлист самим» по typeof Hls — на время вызова прячем hls.js,
                // и поток уходит прямо в AVPlay (тот же путь, что при смене качества).
                var H = window.Hls;
                try { window.Hls = undefined; return orig.apply(this, arguments); }
                finally { window.Hls = H; }
            }
            return orig.apply(this, arguments);
        };
        fast.__bs = true;
        PV.url = fast;
    }

    /* ---------- 3. Таймер сна ---------- */

    var sleepAt = 0, sleepTimer = null, sleepEpisode = false, exitTimer = null;

    function sleepCancel() {
        sleepAt = 0; sleepEpisode = false;
        clearInterval(sleepTimer); sleepTimer = null;
        clearTimeout(exitTimer); exitTimer = null;
    }

    function sleepSet(mode) {
        sleepCancel();
        sleepButton();
        if (mode === 'episode') { sleepEpisode = true; sleepButton(); noty('Сон: ' + sleepLabel() + ' — ' + sleepWhat()); sleepHint(); return; }
        var min = parseInt(mode, 10);
        if (!min) { noty('Сон выключен'); return; }
        sleepAt = Date.now() + min * 60000;
        sleepTimer = setInterval(function () {
            var left = sleepAt - Date.now();
            if (left <= 60000 && left > 59000) noty('Сон через 1 минуту');
            if (left <= 0) { clearInterval(sleepTimer); sleepTimer = null; sleepFire(); }
            else if (left % 60000 < 1000) sleepButton();
        }, 1000);
        sleepButton();
        noty('Сон: через ' + min + ' мин — ' + sleepWhat());
        sleepHint();
    }

    /* Выключить сам ТВ приложение не может: remotepower — только с партнёрским сертификатом Samsung, сетевой пульт ТВ
     * слушает лишь другие устройства (проверено на двух ТВ, пропуск с телефона Lampa не пускает). Поэтому «Сон»
     * закрывает Lampa, а один раз подсказываем «Автовыключение» самого ТВ — тогда он выключится сам. */
    function sleepWhat() { return dev('samsungApp') ? 'потом закрою Lampa' : 'потом остановлю видео'; }
    function sleepHint() {
        if (lsGet('bs_sleep_hint') || !dev('samsung')) return;
        lsSet('bs_sleep_hint', '1');
        setTimeout(function () { noty('Чтобы ТВ выключался сам: Общие → Экономия энергии → Автовыключение', 10000); }, 3500);
    }
    function tvOff() {
        try { tizen.application.getCurrentApplication().exit(); } catch (e) { try { Lampa.Player.close(); } catch (e2) {} }
    }

    /* Кнопка «Сон» в панели плеера: нажатие — по кругу: после этой серии/фильма → 30 → 60 → 90 мин → выкл. */
    function sleepMode() { return sleepEpisode ? 'episode' : sleepAt ? 'timer' : '0'; }
    function sleepNext() {
        var m = sleepMode(), next;
        if (m === 'episode') next = '30';
        else if (m === 'timer') {
            var left = (sleepAt - Date.now()) / 60000;
            next = left > 60 ? '0' : left > 30 ? '90' : '60';
        } else next = 'episode';
        sleepSet(next);
    }
    function sleepButton() {
        try {
            var panel = Lampa.PlayerPanel.render();
            if (!panel) return;
            var el = panel.find('.bs-btn-sleep');
            var text = sleepEpisode ? 'Сон: после этой' : sleepAt ? 'Сон: ' + Math.max(1, Math.ceil((sleepAt - Date.now()) / 60000)) + ' мин' : 'Сон';
            if (!el.length) {
                var box = panel.find('.player-panel__right').first();
                if (!box.length) return;
                var btn = $('<div class="player-panel__box-buttons"><div class="button selector bs-panel-btn bs-btn-sleep" style="padding:0 .8em;width:auto;font-size:.9em"></div></div>');
                btn.find('.selector').on('hover:enter', sleepNext);
                box.prepend(btn);
                el = btn.find('.selector');
            }
            el.text(text);
        } catch (e) {}
    }

    function sleepFire() {
        sleepAt = 0; sleepEpisode = false;
        try { if (playerOpen()) Lampa.PlayerVideo.pause(); } catch (e) {}
        sleepButton();
        noty('Сон: нажмите любую кнопку, иначе ' + (dev('samsungApp') ? 'Lampa закроется' : 'видео остановится') + ' через минуту', 15000);
        // минута до выключения — звук плавно тише (bsvolume.js); отменили или выключаем — громкость как была,
        // чтобы утром ТВ не включился еле слышным
        var unfade = function () {};
        try { if (window.BSVolume) unfade = BSVolume.fade(50000); } catch (e) {}
        var cancel = function () {
            document.removeEventListener('keydown', cancel, true);
            document.removeEventListener('touchstart', cancel, true);
            document.removeEventListener('mousedown', cancel, true);
            if (exitTimer) { clearTimeout(exitTimer); exitTimer = null; unfade(); noty('Сон отменён'); }
        };
        document.addEventListener('keydown', cancel, true);
        document.addEventListener('touchstart', cancel, true);
        document.addEventListener('mousedown', cancel, true);
        exitTimer = setTimeout(function () {
            exitTimer = null;
            document.removeEventListener('keydown', cancel, true);
            document.removeEventListener('touchstart', cancel, true);
            document.removeEventListener('mousedown', cancel, true);
            unfade();
            tvOff();
        }, 60000);
    }

    function sleepLabel() {
        if (sleepEpisode) return 'после этой серии или фильма';
        if (sleepAt) return 'через ' + Math.max(1, Math.round((sleepAt - Date.now()) / 60000)) + ' мин';
        return 'выключен';
    }

    /* ---------- 4. Цветные кнопки ---------- */

    var KEYS = { 403: 'red', 404: 'green', 405: 'yellow', 406: 'blue' };

    function registerColorKeys() {
        try {
            if (typeof tizen === 'undefined' || !tizen.tvinputdevice) return;
            ['ColorF0Red', 'ColorF1Green', 'ColorF2Yellow', 'ColorF3Blue'].forEach(function (k) {
                try { tizen.tvinputdevice.registerKey(k); } catch (e) {}
            });
        } catch (e) {}
    }

    function panelButton(name) {
        var el = document.querySelector('.player-panel__' + name);
        if (!el || /\bhide\b/.test(el.className)) return false;
        try { Lampa.PlayerPanel.show(true); } catch (e) {}
        $(el).trigger('hover:enter');
        return true;
    }

    function voiceMenu() { try { return !!(window.BSPlayer && BSPlayer.voiceMenu && BSPlayer.voiceMenu()); } catch (e) { return false; } }

    function onColorKey(e) {
        var color = KEYS[e.keyCode];
        if (!color || !playerOpen()) return;
        // открыто меню (главы, качество, дорожки) поверх плеера — красная закрыла бы плеер, а меню осталось бы висеть
        try { if (!/^player/.test(Lampa.Controller.enabled().name)) return; } catch (err) {}
        var done = false;
        if (color === 'red') { noty('Выберите другой источник'); try { if (window.BSSources && BSSources.stay) BSSources.stay(); } catch (err) {} try { Lampa.Player.close(); } catch (err) {} done = true; }
        if (color === 'green') done = panelButton('quality') || (noty('Других качеств нет'), true);
        // источник даёт несколько озвучек (студий) — их список (bsplayer.js, в нём же «Аудиодорожки…»); иначе, как раньше, дорожки видео
        if (color === 'yellow') done = voiceMenu() || panelButton('tracks') || (noty('Других озвучек нет'), true);
        if (color === 'blue') done = panelButton('subs') || (noty('Субтитров нет'), true);
        if (done) { e.preventDefault(); e.stopPropagation(); }
    }

    /* ---------- настройки и запуск ---------- */

    /* «Плавный режим» (2.3.75): выключает фон Lampa (через секунду на каждой карточке — загрузка постера, размытие на
     * canvas и перерисовка трёх полноэкранных слоёв: на слабом ТВ это рывок, когда снова жмёшь пульт) и анимации.
     * Пишем настройки самой Lampa (background, animation) — она применяет их сразу; прежние значения запоминаем
     * (bs_smooth_prev) и возвращаем, когда режим выключили. По умолчанию выключен. */
    var SMOOTH_KEYS = ['background', 'animation'];
    function smoothSet(onNow) {
        var S = Lampa.Storage, prev = {}, i, k;
        if (onNow) {
            try { prev = JSON.parse(lsGet('bs_smooth_prev') || 'null') || null; } catch (e) { prev = null; }
            if (!prev) {                                            // уже включали — прежние значения не затираем
                prev = {};
                for (i = 0; i < SMOOTH_KEYS.length; i++) { k = SMOOTH_KEYS[i]; prev[k] = S.field(k) === false ? false : true; }
                lsSet('bs_smooth_prev', JSON.stringify(prev));
            }
            for (i = 0; i < SMOOTH_KEYS.length; i++) S.set(SMOOTH_KEYS[i], 'false');   // строкой: false Lampa читает как «нет значения»
        } else {
            try { prev = JSON.parse(lsGet('bs_smooth_prev') || '{}') || {}; } catch (e) { prev = {}; }
            for (i = 0; i < SMOOTH_KEYS.length; i++) { k = SMOOTH_KEYS[i]; S.set(k, prev[k] === false ? 'false' : 'true'); }
            try { window.localStorage.removeItem('bs_smooth_prev'); } catch (e) {}
        }
    }
    function addSettings() {
        var C = 'bs_update', api = Lampa.SettingsApi;
        api.addParam({
            component: C,
            param: { name: 'bs_smooth', type: 'trigger', 'default': false },
            field: { name: 'Плавный режим', description: 'Без размытого фона и анимаций: меню и карточки листаются плавнее на слабых телевизорах' },
            onChange: function (v) {
                var onNow = v === true || v === 'true';
                lsSet('bs_smooth', String(onNow));
                try { smoothSet(onNow); } catch (e) {}
                noty(onNow ? 'Плавный режим включён' : 'Плавный режим выключен: фон и анимации — как раньше', 3000);
            }
        });
        api.addParam({ component: C, param: { name: 'bs_feat_title', type: 'title' }, field: { name: 'Плеер' } });
        if (dev('tvPlayer')) api.addParam({
            component: C,
            param: { name: 'bs_fast_start', type: 'trigger', 'default': true },
            field: { name: 'Быстрый старт видео', description: 'Поток сразу уходит в плеер Tizen, без предварительной загрузки плейлиста. Если пропали качества в меню — выключите.' },
            onChange: function (v) { lsSet('bs_fast_start', String(v === true || v === 'true')); }
        });
        api.addParam({
            component: C,
            param: { name: 'bs_noads', type: 'trigger', 'default': false },
            field: { name: 'Без рекламы перед фильмом', description: 'Lampa перезапустится' },
            onChange: function (v) {
                lsSet('bs_noads', String(v === true || v === 'true'));
                noty('Перезапускаю Lampa…', 2000);
                setTimeout(function () { location.reload(); }, 1500);
            }
        });
        api.addParam({
            component: C,
            param: { name: 'bs_sleep', type: 'select', values: { '0': 'Выключен', '30': '30 минут', '60': '1 час', '90': '1,5 часа', 'episode': 'После серии или фильма' }, 'default': '0' },
            field: { name: 'Таймер сна', description: 'Сейчас: выключен' },
            onRender: function (item) { item.find('.settings-param__descr').text('Сейчас: ' + sleepLabel()); },
            onChange: function (v) { sleepSet(v); try { Lampa.Storage.set('bs_sleep', '0'); } catch (e) {} }
        });
        if (dev('tv')) api.addParam({
            component: C,
            param: { name: 'bs_keys_info', type: 'static' },
            field: { name: 'Цветные кнопки в плеере', description: 'Красная — другой источник, зелёная — качество, жёлтая — озвучка, синяя — субтитры' }
        });
        api.addParam({
            component: C, param: { name: 'bs_iptv_lists', type: 'button' },
            field: { name: 'IPTV: открытые плейлисты', description: tvOn() ? 'Списки каналов для «Телеканалов» — выбрать и добавить' : 'Каналы для расширения IPTV — выбрать и добавить' },
            onChange: iptvChoose
        });
    }

    /* ---------- IPTV: открытые плейлисты ----------
     * Расширение IPTV (cub.red/plugin/iptv) приходит без плейлистов. Свои оно хранит в iptv_playlist_custom —
     * {id, custom, url, name}, так же, как его кнопка «Добавить плейлист». Здесь — выбор из открытых каталогов
     * бесплатных каналов: iptv-org (страны, языки, темы) и Free-TV (только официальные бесплатные трансляции).
     * Наши записи — с id «sunic-iptv-…»: повторное нажатие убирает только их, чужие плейлисты не трогаем.
     *
     * Адреса каталогов берём со своего зеркала (sunic.stream/iptv/<ключ>.m3u): сервер отдаёт их из кеша за один
     * запрос, github.com из наших стран открывается медленно и иногда не открывается вовсе. Зеркало — не точка
     * отказа: не ответило — качаем оригинал (правило «запас в обе стороны»).
     *
     * Качает и разбирает список расширение IPTV само. На телевизоре это заметно: скачать 137–537 КБ и разобрать
     * их на главном потоке — несколько секунд тишины после нажатия. Поэтому наши списки мы разбираем сами (пока
     * телевизор свободен) и кладём готовое в базу расширения — оно открывает плейлист мгновенно. */
    var IPTV_ORG = 'https://iptv-org.github.io/iptv/';
    var IPTV_MIRROR = 'https://sunic.stream/iptv/';
    // [ключ, название, зеркало, подпись на плитке, оригинал (запасной адрес)]
    var IPTV_LISTS = [
        ['uz', 'Узбекистан', IPTV_MIRROR + 'uz.m3u', 'Каналы страны', IPTV_ORG + 'countries/uz.m3u'],
        ['rus', 'На русском', IPTV_MIRROR + 'rus.m3u', 'Все страны', IPTV_ORG + 'languages/rus.m3u'],
        ['ru', 'Россия', IPTV_MIRROR + 'ru.m3u', 'Каналы страны', IPTV_ORG + 'countries/ru.m3u'],
        ['kz', 'Казахстан', IPTV_MIRROR + 'kz.m3u', 'Каналы страны', IPTV_ORG + 'countries/kz.m3u'],
        ['tr', 'Турция', IPTV_MIRROR + 'tr.m3u', 'Каналы страны', IPTV_ORG + 'countries/tr.m3u'],
        ['movies', 'Фильмы', IPTV_MIRROR + 'movies.m3u', 'Весь мир', IPTV_ORG + 'categories/movies.m3u'],
        ['series', 'Сериалы', IPTV_MIRROR + 'series.m3u', 'Весь мир', IPTV_ORG + 'categories/series.m3u'],
        ['kids', 'Детские', IPTV_MIRROR + 'kids.m3u', 'Весь мир', IPTV_ORG + 'categories/kids.m3u'],
        ['animation', 'Мультфильмы', IPTV_MIRROR + 'animation.m3u', 'Весь мир', IPTV_ORG + 'categories/animation.m3u'],
        ['documentary', 'Документальные', IPTV_MIRROR + 'documentary.m3u', 'Весь мир', IPTV_ORG + 'categories/documentary.m3u'],
        ['sports', 'Спорт', IPTV_MIRROR + 'sports.m3u', 'Весь мир', IPTV_ORG + 'categories/sports.m3u'],
        ['music', 'Музыка', IPTV_MIRROR + 'music.m3u', 'Весь мир', IPTV_ORG + 'categories/music.m3u'],
        ['news', 'Новости', IPTV_MIRROR + 'news.m3u', 'Весь мир', IPTV_ORG + 'categories/news.m3u'],
        ['freetv', 'Free-TV', IPTV_MIRROR + 'freetv.m3u', 'Официальные бесплатные, весь мир', 'https://raw.githubusercontent.com/Free-TV/IPTV/master/playlist.m3u8']
    ];
    /* По умолчанию кладём два списка: свой (Узбекистан) и русский — человек открывает IPTV и сразу видит каналы.
     * Остальные 12 — кнопкой в настройках: лишнее не качает трафик и не засоряет список. */
    var IPTV_DEFAULT = ['uz', 'rus'];
    var IPTV_DAY = 24 * 3600 * 1000;
    /* Браузер по https (сайт sunic.stream/lampa): канал с адресом http:// страница не загрузит (браузер запрещает
     * незащищённое видео на защищённой странице), а такие — почти половина iptv-org. Там берём списки без них
     * (зеркало /iptv/s/…) и при разборе тоже выкидываем http-каналы: в списке только то, что включится. ТВ, MSX и
     * страница по http — все каналы, как раньше. */
    function iptvSecure() { try { return window.location.protocol === 'https:' && !window.tizen; } catch (e) { return false; } }
    function iptvUrl(it, orig) { return orig ? it[4] : iptvSecure() ? IPTV_MIRROR + 's/' + it[0] + '.m3u' : it[2]; }
    /** Адреса наших плейлистов — под эту страницу (https/http) и источник (зеркало/оригинал); меняем только наши. */
    function iptvUrlsFix() {
        var list = iptvList(), i, at, it, url, changed = false, orig = lsGet('bs_iptv_src') === 'orig';
        for (i = 0; i < list.length; i++) {
            if (!list[i] || !/^sunic-iptv-/.test(String(list[i].id))) continue;
            at = iptvByKey(String(list[i].id).replace(/^sunic-iptv-/, ''));
            it = at >= 0 ? IPTV_LISTS[at] : null;
            url = it ? iptvUrl(it, orig) : '';
            if (url && list[i].url !== url) { list[i].url = url; changed = true; }
        }
        if (changed) try { Lampa.Storage.set('iptv_playlist_custom', list); } catch (e) {}
        return changed;
    }
    function iptvList() {
        var l = [];
        try { l = Lampa.Storage.get('iptv_playlist_custom', '[]'); } catch (e) {}
        return Object.prototype.toString.call(l) === '[object Array]' ? l : [];
    }
    function iptvHas(list, key) { for (var i = 0; i < list.length; i++) if (list[i] && list[i].id === 'sunic-iptv-' + key) return i; return -1; }
    /** Добавить или убрать плейлист key в списке расширения IPTV. → true — добавлен, false — убран. */
    function iptvToggle(key) {
        var it = null, i, list = iptvList();
        for (i = 0; i < IPTV_LISTS.length; i++) if (IPTV_LISTS[i][0] === key) it = IPTV_LISTS[i];
        if (!it) return false;
        var at = iptvHas(list, key), added = at < 0;
        if (added) list.push({ id: 'sunic-iptv-' + key, custom: true, url: iptvUrl(it, lsGet('bs_iptv_src') === 'orig'), name: it[1] });
        else list.splice(at, 1);
        try { Lampa.Storage.set('iptv_playlist_custom', list); } catch (e) {}
        if (added) iptvFresh();
        return added;
    }
    /* Расширение IPTV качает плейлист один раз и хранит его («Обновление: никогда» по умолчанию) — а открытые списки
     * меняются каждый день. Нашим плейлистам ставим «каждый день» в его параметрах (база cub_iptv или Storage).
     * Один раз (метка sunic): если человек потом сам выберет другое в IPTV — не перебиваем. */
    function iptvFix(p) {
        p = p && typeof p === 'object' ? p : {};
        if (p.sunic) return null;
        p.update = 'day'; p.sunic = 1;
        if (!p.update_time) p.update_time = Date.now();             // не 0: расширение считает 0 просроченным и качает плейлист при каждом открытии
        return p;
    }
    function iptvFresh() {
        var mine = [], l = iptvList(), i;
        for (i = 0; i < l.length; i++) if (l[i] && /^sunic-iptv-/.test(l[i].id)) mine.push(l[i].id);
        if (!mine.length) return;
        for (i = 0; i < mine.length; i++) {
            try { var k = 'iptv_playlist_params_' + mine[i], p = iptvFix(Lampa.Storage.get(k, '{}')); if (p) Lampa.Storage.set(k, p); } catch (e) {}
        }
        iptvSeed();
        try {
            var Base = window.indexedDB || window.webkitIndexedDB;
            if (!Base) return;
            // без номера версии: открываем базу расширения как есть и сразу закрываем — не мешаем ему обновлять её схему
            var req = Base.open('lampa_cub_iptv');
            req.onsuccess = function () {
                var db = req.result;
                try {
                    if (!db.objectStoreNames.contains('params')) return db.close();
                    var tx = db.transaction(['params'], 'readwrite'), st = tx.objectStore('params');
                    mine.forEach(function (id) {
                        var g = st.get(id);
                        g.onsuccess = function () {
                            var p = iptvFix(g.result && g.result.value);
                            if (p) st.put({ key: id, value: p, time: Date.now() });
                        };
                    });
                    tx.oncomplete = tx.onerror = tx.onabort = function () { db.close(); };
                } catch (e) { try { db.close(); } catch (e2) {} }
            };
        } catch (e) {}
    }
    function iptvInstalled() {
        try {
            var p = Lampa.Storage.get('plugins', '[]');
            for (var i = 0; i < p.length; i++) if (/\/plugin\/iptv\b/.test(String((p[i] && (p[i].url || p[i].link)) || p[i]))) return true;
        } catch (e) {}
        return false;
    }

    /* ---------- IPTV: зеркало каталогов ----------
     * Решение — на сессию (ключ bs_iptv_src): «mirror» — качаем с нашего сервера, «orig» — с github. Переписываем
     * адреса только у наших плейлистов (id sunic-iptv-…), чужие не трогаем. */

    function iptvSourceSet(src) {
        if (lsGet('bs_iptv_src') === src) return;                  // уже так — не дёргаем Storage зря
        var list = iptvList(), i, at, it;
        for (i = 0; i < list.length; i++) {
            if (!list[i] || !/^sunic-iptv-/.test(String(list[i].id))) continue;
            at = iptvByKey(String(list[i].id).replace(/^sunic-iptv-/, ''));
            it = at >= 0 ? IPTV_LISTS[at] : null;
            if (it) list[i].url = iptvUrl(it, src === 'orig');
        }
        try { Lampa.Storage.set('iptv_playlist_custom', list); } catch (e) {}
        lsSet('bs_iptv_src', src);
    }
    /* Наш сервер отвечает? Проверяем раз в 6 часов (bs_iptv_probe — время проверки; старое «1» — давно): ответил —
     * возвращаемся на зеркало, нет — повторяем через 30–90 с (у каждого ТВ своё время) и только тогда переходим на
     * оригиналы. Иначе один короткий сбой зеркала разом уводил бы все ТВ на github — и навсегда. */
    var IPTV_PROBE_EVERY = 6 * 3600 * 1000;
    function iptvProbe(retry) {
        var last = +lsGet('bs_iptv_probe') || 0;
        if (!retry && last && Date.now() - last < IPTV_PROBE_EVERY && last <= Date.now()) return;
        var req;
        try { req = new Lampa.Reguest(); } catch (e) { return; }
        var done = false;
        var finish = function (ok) {
            if (done) return;
            done = true;
            if (!ok && !retry) { setTimeout(function () { iptvProbe(true); }, 30000 + Math.floor(Math.random() * 60000)); return; }
            lsSet('bs_iptv_probe', String(Date.now()));
            iptvSourceSet(ok ? 'mirror' : 'orig');
        };
        try {
            req.timeout(8000);
            req.silent(IPTV_MIRROR + 'uz.m3u', function () { finish(true); }, function () { finish(false); }, false, { dataType: 'text' });
            setTimeout(function () { finish(false); }, 12000);     // запрос завис — не ждём вечно
        } catch (e) { finish(false); }
    }
    /** Ссылка для скачивания: зеркало, а не ответило — оригинал (в том числе чужие зеркала cub.red/cub.best). */
    function iptvFetchText(url, ok, fail) {
        var req;
        try {
            req = new Lampa.Reguest();
            req.timeout(25000);
            req.silent(url, function (t) { ok(String(t == null ? '' : t)); }, function () { fail(); }, false, { dataType: 'text' });
        } catch (e) { fail(); }
    }

    /* ---------- IPTV: разбор m3u и подсадка списка в базу расширения ----------
     * Повторяем ровно то, что делает Parser расширения: имя — после последней запятой, tvg-rec → «догоняющее ТВ»,
     * #EXTGRP задаёт раздел, хвост «|User-Agent=…» отрезаем, играем только http/https. Результат — объект записи
     * расширения: {name:'', playlist:{menu, channels}, secuses:true}. */

    function iptvValidUrl(u) { return /^https?:\/\/\S+$/i.test(String(u || '')); }
    // RegExp на каждое имя — один раз (без флага g: у общего RegExp с g exec начинал бы с lastIndex прошлой строки)
    var IPTV_ATTR_RE = {};
    function iptvAttr(line, name) {
        var re = IPTV_ATTR_RE[name] || (IPTV_ATTR_RE[name] = new RegExp(name + '="(.*?)"', 'i'));
        var m = re.exec(line);
        return m && m[1] ? m[1] : '';
    }
    function iptvCatchup(line) {
        var t = iptvAttr(line, 'catchup'), d = iptvAttr(line, 'catchup-days'), r;
        if (!d) { r = /tvg-rec="(\d+)"/i.exec(line); if (r) d = r[1]; }
        if (!t && d) t = 'default';
        return { type: t, days: d, source: iptvAttr(line, 'catchup-source') };
    }
    function iptvParseInit(text) {
        return { lines: String(text == null ? '' : text).split('\n'), i: 1, head: '', out: [], cur: null, secure: iptvSecure() };
    }
    /** Одна строка для парсера. После каждой — st.i++; строки можно давать кусками (см. iptvParseRun). */
    function iptvParseLine(st) {
        var line = String(st.lines[st.i] || '').replace(/\r$/, '').replace(/^\s+|\s+$/g, '');
        var u, g, name;
        if (line.indexOf('#EXTINF:') === 0) {
            name = (line.split(',').pop() || '').replace(/^\s+|\s+$/g, '');
            st.cur = {
                id: iptvAttr(line, 'tvg-id'),
                name: name,
                logo: iptvAttr(line, 'tvg-logo'),
                group: iptvAttr(line, 'group-title'),
                url: undefined,
                raw: line,
                catchup: iptvCatchup(line),
                timeshift: iptvAttr(line, 'timeshift')
            };
        } else if (line.indexOf('#EXTGRP:') === 0) {
            g = line.slice(8).replace(/"/g, '').replace(/^\s+|\s+$/g, '');
            if (g && st.cur) { st.cur.group = g; st.cur.raw += '\n' + line; }
        } else if (line.charAt(0) !== '#') {
            u = line.split('|')[0];                                // хвост |User-Agent=… расширение отрезает
            if (u && iptvValidUrl(u)) { if (st.cur && !(st.secure && /^http:\/\//i.test(u))) { st.cur.url = u; st.out.push(st.cur); } st.cur = null; }
            else if (st.cur) st.cur.raw += '\n' + line;            // не ссылка — служебная строка внутри канала
        } else if (st.cur) {
            st.cur.raw += '\n' + line;
        }
        st.i++;
    }
    /** Итог разбора — ровно то, что кладём в базу: {name, playlist:{menu, channels}, secuses:true}. */
    function iptvParseFinish(st) {
        if (st.cur) st.out.push(st.cur);                           // последний #EXTINF без ссылки — у расширения он тоже в списке
        if (!st.out.length) return null;
        var channels = [], menu = [{ name: '', count: st.out.length }], i, j, ch, it, name, at;
        for (i = 0; i < st.out.length; i++) {
            it = st.out[i];
            name = String(it.name || '').replace(/ \((\+\d+)\)/g, ' $1').replace(/\s+(\s|ⓢ|ⓖ|ⓥ|ⓞ|Ⓢ|Ⓖ|Ⓥ|Ⓞ)/g, ' ').replace(/^\s+|\s+$/g, '');
            ch = { id: it.id || null, name: name, logo: /^http/i.test(it.logo || '') ? it.logo : '', group: it.group || '', url: it.url || undefined,
                catchup: { type: it.catchup.type || '', days: it.catchup.days || '', source: it.catchup.source || '' }, timeshift: it.timeshift || '' };
            channels.push(ch);
            at = -1;
            for (j = 0; j < menu.length; j++) if (menu[j].name === ch.group) { at = j; break; }
            if (at >= 0) menu[at].count++; else menu.push({ name: ch.group, count: 1 });
        }
        return { name: '', playlist: { menu: menu, channels: channels }, secuses: true };
    }
    function iptvParse(text) {
        var st = iptvParseInit(text);
        if (!/^#EXTM3U/i.test(String(st.lines[0] || ''))) return null;      // не m3u — не подсылаем
        var head = String(st.lines[0] || '');
        if (head.indexOf('catchup') < 0) st.noCatchup = true;
        while (st.i < st.lines.length) iptvParseLine(st);
        return iptvParseFinish(st);
    }
    /** То же, но кусками (iptvParseRun): подсадка идёт в фоне, пока человек листает главную, — разбор целиком
     *  (тысячи строк) занимал поток ТВ на заметное время, и пульт «подвисал». done(запись | null). */
    function iptvParseAsync(text, done) {
        var st = iptvParseInit(text);
        if (!/^#EXTM3U/i.test(String(st.lines[0] || ''))) return done(null);
        if (String(st.lines[0] || '').indexOf('catchup') < 0) st.noCatchup = true;
        iptvParseRun(st, 0, done);
    }
    /** Разбор кусками: столько строк за такт (по умолчанию 500 — на ТВ это несколько десятков мс), между тактами
     *  отдаём поток ТВ (setTimeout 0). */
    function iptvParseRun(st, step, done) {
        var end = st.i + (step || 500);
        while (st.i < st.lines.length && st.i < end) iptvParseLine(st);
        if (st.i < st.lines.length) return setTimeout(function () { iptvParseRun(st, step, done); }, 0);
        done(iptvParseFinish(st));
    }

    /* Подсадка: разбираем наш список и кладём готовое в базу расширения, чтобы открытие было мгновенным.
     * Своё не трогаем: есть свежая запись (моложе 20,4 ч) — расширение её и возьмёт, ничего не делаем.
     * Не получилось — молча уходим: расширение скачает и разберёт список само, как раньше. */

    function iptvSeedOne(it, cb) {
        if (!it || !it.length) return cb();
        var key = it[0], id = 'sunic-iptv-' + key, url = iptvUrl(it, lsGet('bs_iptv_src') === 'orig');
        var Base = window.indexedDB || window.webkitIndexedDB;
        if (!Base) return cb();
        var req;
        try { req = Base.open('lampa_cub_iptv'); } catch (e) { return cb(); }
        req.onerror = function () { cb(); };
        req.onsuccess = function () {
            var db = req.result;
            try {
                if (!db.objectStoreNames.contains('playlist') || !db.objectStoreNames.contains('params')) return cb(db.close());
                var tx = db.transaction(['playlist', 'params'], 'readonly'), op = tx.objectStore('playlist').get(id), oq = tx.objectStore('params').get(id);
                var fresh = false;
                var check = function () {
                    if (!(op.ready && oq.ready)) return;
                    try {
                        var rec = op.result, par = oq.result;
                        fresh = !!(rec && rec.value && par && par.value && par.value.update_time &&
                            Date.now() - par.value.update_time < IPTV_DAY * 0.85 &&   // расширение само переиспользует такую запись
                            !!par.value.secure === iptvSecure());                        // собрана для этой же страницы (https без http-каналов)
                    } catch (e) {}
                    if (fresh) return cb(db.close());
                    db.close();
                    iptvFetchText(url, function (text) {
                        iptvParseAsync(text, function (rec2) {
                            if (!rec2) return cb();
                            iptvSeedWrite(id, rec2, cb);
                        });
                    }, function () { cb(); });
                };
                op.ready = oq.ready = false;
                op.onsuccess = oq.onsuccess = function () { this.ready = true; check(); };
                op.onerror = oq.onerror = function () { this.ready = true; check(); };
            } catch (e) { cb(); try { db.close(); } catch (e2) {} }
        };
    }
    function iptvSeedWrite(id, rec, cb) {
        var Base = window.indexedDB || window.webkitIndexedDB;
        if (!Base) return cb();
        var req;
        try { req = Base.open('lampa_cub_iptv'); } catch (e) { return cb(); }
        req.onerror = function () { cb(); };
        req.onsuccess = function () {
            var db = req.result;
            try {
                if (!db.objectStoreNames.contains('playlist') || !db.objectStoreNames.contains('params')) return cb(db.close());
                var tx = db.transaction(['playlist', 'params'], 'readwrite'), now = Date.now();
                tx.objectStore('playlist').put({ key: id, value: rec, time: now });
                tx.objectStore('params').put({ key: id, value: { update: 'day', update_time: now, sunic: 1, secure: iptvSecure() ? 1 : 0 }, time: now });
                tx.oncomplete = function () { try { db.close(); } catch (e) {} iptvAltOff(); cb(); };
                tx.onerror = tx.onabort = function () { try { db.close(); } catch (e) {} cb(); };
            } catch (e) { cb(); try { db.close(); } catch (e2) {} }
        };
    }
    var iptvSeedQueue = null, iptvSeeded = false;
    function iptvSeed() {
        if (iptvSeeded) return;
        var list = iptvList(), mine = [], i;
        for (i = 0; i < list.length; i++) if (list[i] && /^sunic-iptv-/.test(String(list[i].id))) mine.push(list[i]);
        if (!mine.length) return;
        iptvSeeded = true;
        iptvSeedQueue = mine;
        iptvSeedNext();
    }
    /** По одному списку за раз и с паузой 3–12 с: сервер не заваливаем — обновление «каждый день» само докачает остальное. */
    function iptvSeedNext() {
        var it = iptvSeedQueue && iptvSeedQueue.shift();
        if (!it) { iptvSeedQueue = null; return; }
        iptvSeedOne(IPTV_LISTS[iptvByKey(String(it.id).replace(/^sunic-iptv-/, ''))], function () {
            setTimeout(iptvSeedNext, 3000 + Math.round(Math.random() * 9000));
        });
    }

    /* ---------- IPTV: запасные адреса канала ----------
     * Один и тот же канал в разных списках играет по разным адресам: если поток не отвечает, сторож пробует
     * другой адрес того же канала, прежде чем закрыть плеер. Индекс «название → адреса» собираем из записей
     * расширения один раз за сессию (первый канал). */

    var IPTV_ALT = null, iptvAltDone = false;
    function iptvNormName(n) {
        return String(n || '').toLowerCase().replace(/[\u00A9\u00AE\u2122]/g, '').replace(/^\s+|\s+$/g, '').replace(/\s+/g, ' ');
    }
    function iptvAltOff() { IPTV_ALT = null; iptvAltDone = false; }         // после перезаписи списков индекс пересоберём
    function iptvAltWarm() {
        if (iptvAltDone) return;
        iptvAltDone = true;
        var list = iptvList(), ids = [], i, map = {};
        for (i = 0; i < list.length; i++) if (list[i] && /^sunic-iptv-/.test(String(list[i].id))) ids.push(list[i].id);
        if (ids.length < 2) { IPTV_ALT = map; return; }                    // один список — запасных адресов нет
        var Base = window.indexedDB || window.webkitIndexedDB;
        if (!Base) { IPTV_ALT = map; return; }
        var req;
        try { req = Base.open('lampa_cub_iptv'); } catch (e) { IPTV_ALT = map; return; }
        req.onerror = function () { IPTV_ALT = map; };
        req.onsuccess = function () {
            var db = req.result;
            try {
                if (!db.objectStoreNames.contains('playlist')) { db.close(); IPTV_ALT = map; return; }
                var tx = db.transaction('playlist', 'readonly'), st = tx.objectStore('playlist'), left = ids.length;
                var addAll = function () {
                    if (--left > 0) return;
                    IPTV_ALT = map;
                    try { db.close(); } catch (e) {}
                };
                ids.forEach(function (id) {
                    var g = st.get(id);
                    g.onsuccess = function () {
                        try {
                            var rec = g.result && g.result.value, ch = rec && rec.playlist && rec.playlist.channels;
                            if (ch) for (var j = 0; j < ch.length; j++) {
                                var k = iptvNormName(ch[j].name), u = ch[j].url;
                                if (!k || !u || !/^https?:\/\//i.test(u)) continue;
                                if (!map[k]) map[k] = [];
                                if (map[k].indexOf(u) < 0) map[k].push(u);
                                if (map[k].length > 4) map[k].length = 4;          // хватит пары-трёх попыток
                            }
                        } catch (e) {}
                        addAll();
                    };
                    g.onerror = addAll;
                });
            } catch (e) { try { db.close(); } catch (e2) {} IPTV_ALT = map; }
        };
    }
    /** Другой адрес того же канала (по названию), кроме уже перебранных; такого нет — null. */
    function iptvAlt(name, url, tried) {
        if (!IPTV_ALT) return null;
        var a = IPTV_ALT[iptvNormName(name)], i;
        if (!a || a.length < 2) return null;
        for (i = 0; i < a.length; i++) if (a[i] !== url && (!tried || tried.indexOf(a[i]) < 0)) return a[i];
        return null;
    }
    function iptvAltIndex(map) { IPTV_ALT = map; iptvAltDone = true; }        // готовый индекс (в тестах)
    // окно для сторожа плеера (playerguard.js): с 2.3.33 до 2.4.63 его никто не создавал — запасные адреса не пробовались
    try { window.BSIptv = { warm: iptvAltWarm, alt: iptvAlt }; } catch (e) {}
    /* По умолчанию (один раз, метка bs_iptv_auto): ставим расширение IPTV и кладём в него два списка — Узбекистан
     * и русский (IPTV_DEFAULT): человек открывает IPTV и сразу видит каналы, без настроек. Остальные списки — кнопкой
     * в настройках. Убрал расширение или плейлист сам — больше не возвращаем. */
    function iptvAuto() {
        if (lsGet('bs_iptv_auto')) return;
        var l = iptvList(), i, had = false;
        for (i = 0; i < l.length; i++) if (l[i] && /^sunic-iptv-/.test(l[i].id)) had = true;
        if (!had) {
            for (i = 0; i < IPTV_DEFAULT.length; i++) {
                var at = iptvByKey(IPTV_DEFAULT[i]);
                if (at >= 0) l.push({ id: 'sunic-iptv-' + IPTV_DEFAULT[i], custom: true, url: iptvUrl(IPTV_LISTS[at], lsGet('bs_iptv_src') === 'orig'), name: IPTV_LISTS[at][1] });
            }
            try { Lampa.Storage.set('iptv_playlist_custom', l); } catch (e) {}
        }
        // как в привычных IPTV-плеерах: открыл — сразу каналы (на русском), сменить список — «Назад» в IPTV
        try {
            var book = Lampa.Storage.get('iptv_pilot_book', '{}');
            if (book && typeof book === 'object' && !book.playlist) { book.playlist = 'sunic-iptv-rus'; Lampa.Storage.set('iptv_pilot_book', book); }
        } catch (e) {}
        iptvFresh();
        if (!iptvInstalled() && !tvOn()) {                         // есть свои «Телеканалы» — расширение IPTV не ставим
            var dom = 'cub.red';
            try { dom = Lampa.Manifest.cub_domain || dom; } catch (e) {}
            try { Lampa.Plugins.add({ url: 'https://' + dom + '/plugin/iptv', status: 1, name: 'IPTV', author: '@lampa' }); } catch (e) { return; }
        }
        lsSet('bs_iptv_auto', '1');
    }
    /* «Телеканалы» (bstv.js) — свой IPTV-плеер; где он есть (bstv.js загружен), расширение IPTV новым
     * не ставим, а у кого стоит — прячем его пункт «IPTV» из меню (как «Редактировать меню»: menu_hide), «Телеканалы»
     * ставим на его место. Один раз (метка bs_iptv_menu_off): вернёт человек «IPTV» в меню сам — не прячем снова.
     * Само расширение и его данные не трогаем: свои плейлисты человека видны и в «Телеканалах». */
    function tvOn() { try { return !!window.BSTv; } catch (e) { return false; } }      // «Телеканалы» есть везде, где загружен bstv.js (с 2.3.63)
    function iptvMenuOff() {
        if (!tvOn() || lsGet('bs_iptv_menu_off')) return;
        try {
            var hide = Lampa.Storage.get('menu_hide', '[]'), sort = Lampa.Storage.get('menu_sort', '[]'), tv;
            hide = Object.prototype.toString.call(hide) === '[object Array]' ? hide.slice() : [];
            if (hide.indexOf('IPTV') < 0) { hide.push('IPTV'); Lampa.Storage.set('menu_hide', hide); }
            if (Object.prototype.toString.call(sort) === '[object Array]' && sort.indexOf('IPTV') >= 0) {
                sort = sort.slice();
                tv = sort.indexOf('Телеканалы');
                if (tv >= 0) sort.splice(tv, 1);
                sort.splice(sort.indexOf('IPTV'), 0, 'Телеканалы');
                Lampa.Storage.set('menu_sort', sort);
            }
            $('.menu .menu__item').each(function () { if ($(this).find('.menu__text').text().replace(/^\s+|\s+$/g, '') === 'IPTV') $(this).addClass('hidden'); });
        } catch (e) { return; }
        lsSet('bs_iptv_menu_off', '1');
    }
    /* Расширение IPTV — после запуска, а не до него. Ядро на этапе «Loading plugins» ждёт все плагины человека, и
     * расширение IPTV (208 КБ с cub, замер на «Офис тв»: 0,9 с загрузки + разбор) держит первый экран. Где есть свои
     * «Телеканалы» (bstv.js), оно для запуска не нужно: играют они через плеер ядра (Lampa.Player.iptv). Поэтому на
     * время запуска убираем его адрес из списка, который ядро собрало для загрузки (Plugins.awaits() — тот же массив,
     * что читает Plugins.load), а через 3 с после готовности приложения грузим его тем же Plugins.load: те же параметры
     * адреса, отметка «подключено», копия в кэше, сообщение об ошибке — всё как у ядра. Список плагинов в памяти
     * (Storage 'plugins', синхронизация CUB) не трогаем вовсе. Само расширение позднюю загрузку умеет (так его ставят
     * из «Расширений»): при window.appready сразу добавляет свой пункт меню, а ядро само применяет к нему «скрыть» и
     * порядок (Editor.observe). Как раньше, вместе со всеми, оно грузится, если: своих «Телеканалов» нет; Lampa
     * открывается с экрана IPTV (последний экран / сборка «только IPTV») — экран должен быть уже известен; включён ряд
     * IPTV на главной; пункт «IPTV» стоит вкладкой в «Мои сервисы»; кроме него грузить нечего; у ядра нет Plugins.awaits; метка bs_iptv_defer = 'false'. */
    var IPTV_PLUGIN = /\/plugin\/iptv(?:[?#]|$)/,   // только расширение CUB (…/plugin/iptv), не чужие iptv.js
        IPTV_DEFER_AFTER = 3000, IPTV_DEFER_MAX = 30000;
    var iptvHeld = null, iptvHeldDone = false;
    function iptvDeferOk() {
        if (!tvOn() || lsGet('bs_iptv_defer') === 'false') return false;
        // пункт «IPTV» выбран вкладкой в «Мои сервисы» (sec_t_ + secHash('IPTV'), 20-data-services.js) — вкладке нужен пункт меню сразу
        if (String(lsGet('bs_svc_mine') || '').indexOf('sec_t_yjpyv2') >= 0) return false;
        try {
            if (window.lampa_settings && window.lampa_settings.iptv) return false;
            if (window.start_deep_link && window.start_deep_link.component === 'iptv') return false;
            var act = Lampa.Storage.get('activity', 'false'), main = Lampa.Storage.get('iptv_view_in_main', 'true'),
                hist = Lampa.Storage.get('iptv_play_history_main_board', '[]');
            if (act && act.component === 'iptv') return false;
            // ряд «недавние каналы» на главной: у расширения включён по умолчанию (значения в хранилище нет) — нужен при
            // первой отрисовке, если в нём есть каналы (ревью Fable 2026-12-15)
            if (main !== false && main !== 'false' && hist && hist.length) return false;
        } catch (e) { return false; }
        return true;
    }
    /** Перед загрузкой плагинов ядром: убрать расширение IPTV из списка ожидания (на месте). true — убрали. */
    function iptvDeferHold() {
        var P = Lampa.Plugins, aw = P.awaits(), i, rest = [], held = [];
        if (iptvHeld || Object.prototype.toString.call(aw) !== '[object Array]' || !iptvDeferOk()) return false;
        for (i = 0; i < aw.length; i++) (IPTV_PLUGIN.test(String(aw[i])) ? held : rest).push(aw[i]);
        if (!held.length || !rest.length) return false;      // нечего откладывать / пустой список ядро не дождётся
        iptvHeld = { all: aw.slice(), urls: held };
        aw.length = 0;
        for (i = 0; i < rest.length; i++) aw.push(rest[i]);
        return true;
    }
    /** После запуска: загрузить отложенное расширение штатным Plugins.load ядра и вернуть список ожидания как был. */
    function iptvDeferLoad() {
        if (!iptvHeld || iptvHeldDone) return;
        iptvHeldDone = true;
        var P = Lampa.Plugins, aw = P.awaits(), load = P.load.__orig || P.load, i;
        try {
            aw.length = 0;
            for (i = 0; i < iptvHeld.urls.length; i++) aw.push(iptvHeld.urls[i]);
            load.call(P, function () {});               // список читается сразу, сама загрузка идёт фоном
        } catch (e) { console.log('BS iptv defer', e && e.message); }
        aw.length = 0;
        for (i = 0; i < iptvHeld.all.length; i++) aw.push(iptvHeld.all[i]);
    }
    /** Обёртка Plugins.load ядра. true — стоит (или уже стояла); false — у этой сборки ядра нет нужного. */
    function iptvDeferWrap() {
        var P = window.Lampa && Lampa.Plugins, orig = P && P.load;
        if (!P || typeof orig !== 'function' || typeof P.awaits !== 'function') return false;
        if (orig.__bs) return true;
        var wrap = function () {
            var held = false;
            try { held = iptvDeferHold(); } catch (e) { held = false; }
            if (held) {
                try {
                    Lampa.Listener.follow('app', function (e) { if (e && e.type === 'ready') setTimeout(iptvDeferLoad, IPTV_DEFER_AFTER); });
                } catch (e) {}
                setTimeout(iptvDeferLoad, IPTV_DEFER_MAX);     // страховка: «ready» не пришёл — расширение всё равно будет
            }
            return orig.apply(this, arguments);
        };
        wrap.__bs = true; wrap.__orig = orig;
        P.load = wrap;
        return true;
    }
    /* Модуль загружается раньше ядра, а start() зовут уже после запуска — поэтому ждём Lampa.Plugins сами: от появления
     * Lampa до «Loading plugins» проходит несколько секунд (зеркала, чёрный список, аккаунт). Не успели — всё как раньше. */
    (function iptvDeferWatch() {
        try {
            if (typeof setInterval !== 'function') return;
            var n = 0, timer = setInterval(function () {
                var stop = ++n > 1200 || window.appready;
                try { if (!stop && window.Lampa && Lampa.Plugins) { iptvDeferWrap(); stop = true; } } catch (e) { stop = true; }
                if (stop) clearInterval(timer);
            }, 50);
        } catch (e) {}
    })();
    /* ---------- IPTV: вид ----------
     * Экраны расширения IPTV сделаны под ссылки провайдеров: адреса m3u, «Метод загрузки CUB», совет зайти на cub.best,
     * разделы и названия каналов по-английски с пометками «[Not 24/7]». Для наших плейлистов приводим в порядок:
     * плитки с названием и подписью в нашем порядке, разделы по-русски, названия каналов без служебных пометок.
     * Только вид: данные и поведение расширения не трогаем. */
    var IPTV_GROUPS = { animation: 'Мультфильмы', auto: 'Авто', business: 'Бизнес', classic: 'Классика', comedy: 'Комедии',
        cooking: 'Кулинария', culture: 'Культура', documentary: 'Документальные', education: 'Образование',
        entertainment: 'Развлечения', family: 'Семейные', general: 'Общие', interactive: 'Интерактив', kids: 'Детские',
        legislative: 'Парламент', lifestyle: 'Стиль жизни', movies: 'Фильмы', music: 'Музыка', news: 'Новости',
        outdoor: 'Природа и отдых', 'public': 'Общественные', relax: 'Релакс', religious: 'Религия', science: 'Наука',
        series: 'Сериалы', shop: 'Магазины', sports: 'Спорт', travel: 'Путешествия', weather: 'Погода', undefined: 'Разное' };
    function iptvGroup(t) {
        var parts = String(t || '').split(';'), out = [], i, k, hit = false;
        for (i = 0; i < parts.length; i++) {
            k = parts[i].replace(/^\s+|\s+$/g, '');
            if (IPTV_GROUPS.hasOwnProperty(k.toLowerCase())) { k = IPTV_GROUPS[k.toLowerCase()]; hit = true; }
            if (k) out.push(k);
        }
        return hit ? out.join(' · ') : t;
    }
    function iptvChannel(t) {
        return String(t || '').replace(/\s*\[(Not 24\/7|Geo-blocked)\]/gi, '').replace(/\s*\((\d{3,4}[pi]|\d+K)\)/gi, '').replace(/^\s+|\s+$/g, '') || t;
    }
    function iptvByUrl(url) {
        for (var i = 0; i < IPTV_LISTS.length; i++) if (IPTV_LISTS[i][2] === url || IPTV_LISTS[i][4] === url || IPTV_MIRROR + 's/' + IPTV_LISTS[i][0] + '.m3u' === url) return i;
        return -1;
    }
    function iptvByKey(key) {
        for (var i = 0; i < IPTV_LISTS.length; i++) if (IPTV_LISTS[i][0] === key) return i;
        return -1;
    }
    function iptvText(el, f) {
        if (!el) return;
        var t = el.textContent, n = f(t);
        if (n !== t) el.textContent = n;
    }
    function iptvConst(v) { return function () { return v; }; }
    /** Порядок плиток: наши — как в IPTV_LISTS, чужие следом, «+ Свой плейлист» в конце. → true, если переставили. */
    function iptvSort(q) {
        var list = [], i, parent = q.length ? q[0].parentNode : null, moved = false;
        for (i = 0; i < q.length; i++) {
            if (q[i].parentNode !== parent) return false;
            list.push({ el: q[i], k: q[i].className.indexOf('bs-iptv-add') >= 0 ? 1000 : +(q[i].getAttribute('data-bs-at') || 500), i: i });
        }
        list.sort(function (a, b) { return a.k - b.k || a.i - b.i; });
        for (i = 0; i < list.length; i++) if (list[i].el !== q[i]) moved = true;
        if (moved) for (i = 0; i < list.length; i++) parent.appendChild(list[i].el);
        return moved;
    }
    function iptvTidy(root) {
        var i, q, el, u, at;
        q = root.querySelectorAll('.iptv-playlist-item');
        for (i = 0; i < q.length; i++) {
            el = q[i];
            if (!el.querySelector('.iptv-playlist-item__body')) {
                if (el.className.indexOf('bs-iptv-add') < 0) el.className += ' bs-iptv-add';
                continue;
            }
            u = el.querySelector('.iptv-playlist-item__url');
            at = u ? iptvByUrl(u.getAttribute('data-bs-url') || u.textContent) : -1;
            if (at < 0) continue;
            if (!u.getAttribute('data-bs-url')) u.setAttribute('data-bs-url', u.textContent);
            el.setAttribute('data-bs-at', at);
            iptvText(u, iptvConst(IPTV_LISTS[at][3]));
            iptvText(el.querySelector('.iptv-playlist-item__name-text'), iptvConst(IPTV_LISTS[at][1]));
            iptvText(el.querySelector('.iptv-playlist-item__name-ico span'), iptvConst(IPTV_LISTS[at][1].charAt(0)));
            if (el.className.indexOf('bs-iptv-own') < 0) el.className += ' bs-iptv-own bs-iptv-c' + (at % 6);
        }
        // переставили — фокус пульта на первую плитку (расширение ставит его на первую по своему порядку)
        if (q.length && iptvSort(q)) {
            try {
                var first = root.querySelector('.iptv-playlist-item'), sc = root.querySelector('.iptv-list__items .scroll');
                if (first && sc) Lampa.Controller.collectionFocus(first, sc);
            } catch (e) {}
        }
        q = root.querySelectorAll('.iptv-menu__list-item > div');
        for (i = 0; i < q.length; i++) {
            // «Комедии;Семейные;Фильмы — 1 канал»: такие сборные разделы только засоряют меню, каналы есть во «Все каналы»
            if (q[i].textContent.indexOf(';') >= 0) { el = q[i].parentNode; el.className = el.className.replace(/\bselector\b/, '') + ' hide'; }
            else iptvText(q[i], iptvGroup);
        }
        el = root.querySelector('.iptv-menu__title');
        if (el) {
            try { at = iptvByKey(String(Lampa.Storage.get('iptv_pilot_book', '{}').playlist || '').replace(/^sunic-iptv-/, '')); } catch (e) { at = -1; }
            if (at >= 0) iptvText(el, iptvConst(IPTV_LISTS[at][1]));
        }
        // мышь и касание (браузер, телефон): к выбору списка ведёт только «Назад» — о нём не догадаться. Рядом с названием
        // списка — кнопка «Сменить список» (на ТВ не нужна: «Назад» на пульте)
        el = root.querySelector('.iptv-menu__head');
        if (el && el.parentNode && !el.parentNode.querySelector('.bs-iptv-switch') && !iptvRemote()) {
            var sw = document.createElement('div');
            sw.className = 'bs-iptv-switch';
            sw.textContent = 'Сменить список';
            sw.onclick = function (ev) { try { ev.stopPropagation(); Lampa.Controller.back(); } catch (x) {} };
            el.parentNode.insertBefore(sw, el.nextSibling);           // под названием: само название не сжимается
        }
        q = root.querySelectorAll('.iptv-details__play span:last-child, .iptv-hud-menu-info__group');
        for (i = 0; i < q.length; i++) iptvText(q[i], iptvGroup);
        q = root.querySelectorAll('.iptv-channel__name, .iptv-details__title, .iptv-hud-menu-info__name');
        for (i = 0; i < q.length; i++) iptvText(q[i], iptvChannel);
        // логотип не пришёл за 4 с (часть картинок каталога недоступна) — пустая плитка; пусть расширение покажет букву и название
        q = root.querySelectorAll('img.iptv-channel__ico');
        for (i = 0; i < q.length; i++) {
            if (q[i].getAttribute('data-bs-wait')) continue;
            q[i].setAttribute('data-bs-wait', '1');
            setTimeout((function (img) {
                return function () {
                    try {
                        var f = img.onerror;
                        if (!img.parentNode || img.naturalWidth || !f || img.parentNode.querySelector('.iptv-channel__simb')) return;
                        img.onerror = img.onload = null;                // поздняя ошибка картинки не добавит название второй раз
                        img.removeAttribute('src');
                        img.style.display = 'none';
                        f.call(img);
                    } catch (e) {}
                };
            })(q[i]), 4000);
        }
    }
    function iptvRemote() { try { return !!(Lampa.Platform.tv && Lampa.Platform.tv()); } catch (e) { return false; } }
    function iptvTilesOn() {
        try { return Lampa.Activity.active().component === 'iptv' && !!document.querySelector('.activity--active .iptv-list__items'); } catch (e) { return false; }
    }
    function iptvWords() {
        try {
            Lampa.Lang.add({
                iptv_select_playlist: { ru: 'ТВ-каналы', en: 'TV channels', uk: 'ТБ-канали' },
                iptv_select_playlist_text: { ru: 'Бесплатные каналы из открытых источников. Списки обновляются каждый день.',
                    en: 'Free channels from open sources. Lists update every day.', uk: 'Безкоштовні канали з відкритих джерел. Списки оновлюються щодня.' },
                iptv_playlist_add_new: { ru: '+ Свой плейлист', en: '+ Own playlist', uk: '+ Свій плейлист' }
            });
        } catch (e) {}
    }
    var IPTV_CSS = '.iptv-list__ico{display:none}.iptv-list__title{font-size:2.2em;font-weight:600;margin-bottom:.4em}' +
        '.iptv-menu .iptv-menu__head .iptv-menu__title{font-size:1.9em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
        '.bs-iptv-switch{display:inline-block;margin:-.4em 0 1em;padding:.45em 1.1em;border-radius:2em;font-size:.95em;white-space:nowrap;cursor:pointer;' +
        'background:rgba(255,255,255,.12)}.bs-iptv-switch:hover{background:rgba(255,255,255,.22)}' +
        '.iptv-list__text{opacity:.6;margin-bottom:1.2em}.iptv-list__items{width:92%}.iptv-list__items .scroll{height:28em}' +
        '.iptv-list__items .scroll__body{display:-webkit-box;display:-webkit-flex;display:flex;-webkit-flex-wrap:wrap;flex-wrap:wrap}' +
        '.iptv-list__items .iptv-playlist-item{width:30%;width:calc(33.333% - 2em);box-sizing:border-box;margin:1em;padding:1.3em 1.4em;border-radius:1em}' +
        '.iptv-playlist-item.bs-iptv-own .iptv-playlist-item__body{-webkit-box-orient:vertical;-webkit-flex-direction:column;flex-direction:column;' +
        '-webkit-box-align:start;-webkit-align-items:flex-start;align-items:flex-start}' +
        '.iptv-playlist-item.bs-iptv-own .iptv-playlist-item__name{width:100%}' +
        '.iptv-playlist-item.bs-iptv-own .iptv-playlist-item__name-text{font-size:1.35em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
        '.iptv-playlist-item.bs-iptv-own .iptv-playlist-item__url{width:100%;padding:0;margin-top:.7em;text-align:left;opacity:.55;white-space:normal}' +
        '.iptv-playlist-item.bs-iptv-own .iptv-playlist-item__footer{display:none}' +
        '.iptv-playlist-item.bs-iptv-own .iptv-playlist-item__name-ico{color:#fff;border-radius:.6em;min-width:2.6em;padding:.45em .5em}' +
        '.bs-iptv-c0 .iptv-playlist-item__name-ico{background:#2f7cf6}.bs-iptv-c1 .iptv-playlist-item__name-ico{background:#e5484d}' +
        '.bs-iptv-c2 .iptv-playlist-item__name-ico{background:#12a594}.bs-iptv-c3 .iptv-playlist-item__name-ico{background:#f59e0b}' +
        '.bs-iptv-c4 .iptv-playlist-item__name-ico{background:#8e4ec6}.bs-iptv-c5 .iptv-playlist-item__name-ico{background:#e54666}' +
        '.iptv-playlist-item.bs-iptv-add{background:none;border:.15em dashed rgba(255,255,255,.3);' +
        'display:-webkit-box;display:-webkit-flex;display:flex;-webkit-box-align:center;-webkit-align-items:center;align-items:center;' +
        '-webkit-box-pack:center;-webkit-justify-content:center;justify-content:center}' +
        '.iptv-playlist-item.bs-iptv-add .iptv-playlist-item__title{padding:0;font-size:1.2em;opacity:.7}';
    var iptvObs = null, iptvObsAct = null;
    function iptvLook() {
        try {
            var st = document.createElement('style');
            st.textContent = IPTV_CSS;
            document.head.appendChild(st);
            Lampa.Listener.follow('activity', function (e) {
                if (!e || e.type !== 'init' || e.component !== 'iptv' || !e.object || !e.object.activity) return;
                iptvWords();                                            // до создания экрана: тексты он берёт при создании
                var root = e.object.activity.render(true), wait = false;
                if (!root || !window.MutationObserver) return;
                if (iptvObs) { try { iptvObs.disconnect(); } catch (er) {} }   // прошлый экран IPTV — его наблюдатель не нужен
                iptvObs = new MutationObserver(function () {
                    if (wait) return;
                    wait = true;
                    setTimeout(function () { wait = false; try { iptvTidy(root); } catch (er) {} }, 30);
                });
                iptvObs.observe(root, { childList: true, subtree: true, characterData: true });
                iptvObsAct = e.object.activity;
            });
            // экран IPTV закрыли — наблюдатель снимаем (раньше оставался и держал в памяти закрытый экран)
            Lampa.Listener.follow('activity', function (e) {
                if (!e || e.type !== 'destroy' || !iptvObs || !e.object || e.object.activity !== iptvObsAct) return;
                try { iptvObs.disconnect(); } catch (er) {}
                iptvObs = iptvObsAct = null;
            });
        } catch (e) {}
    }
    function iptvChoose() {
        var list = iptvList(), ctrl = 'settings_component';
        try { ctrl = Lampa.Controller.enabled().name; } catch (e) {}
        var items = IPTV_LISTS.map(function (it) { return { title: (iptvHas(list, it[0]) >= 0 ? '✓ ' : '') + it[1], key: it[0] }; });
        Lampa.Select.show({
            title: 'IPTV: открытые плейлисты',
            items: items,
            onSelect: function (a) {
                var added = iptvToggle(a.key);
                noty(added ? 'Добавлен: ' + a.title.replace(/^✓ /, '') + (tvOn() ? ' — откройте «Телеканалы»' : iptvInstalled() ? ' — откройте IPTV' : ' — установите расширение IPTV (Настройки → Расширения)')
                    : 'Убран: ' + a.title.replace(/^✓ /, ''), 5000);
                iptvChoose();                                           // список снова, с новыми отметками
            },
            onBack: function () { try { Lampa.Controller.toggle(ctrl); } catch (e) {} }
        });
    }

    /* Сколько людей пользуется Sunic Apps — цифры на главной sunic.stream (владелец, 2026-10-22). При запуске и раз
     * в 10 минут, пока Lampa открыта, — анонимный сигнал на sunic.stream/stat.php: случайный номер этого устройства
     * (создаётся здесь, bs_uid) и его тип. Ни IP, ни того, что смотрят, сервер не хранит. Картинкой — без CORS, на любом
     * ТВ; по http (у старых ТВ нет нужного TLS), со страницы по https — по https. Не ответил — не важно, повторов нет. */
    function statKind() {
        if (dev('samsungApp')) return 'samsung';
        if (window.BS_ANDROID) return 'android';
        return dev('tv') ? 'tv' : 'web';
    }
    function statPing() {
        var id = lsGet('bs_uid');
        if (!/^[a-f0-9]{16}$/.test(id || '')) {
            id = '';
            for (var i = 0; i < 16; i++) id += '0123456789abcdef'.charAt(Math.floor(Math.random() * 16));
            lsSet('bs_uid', id);
        }
        var proto = 'http:';
        try { if (window.location.protocol === 'https:') proto = 'https:'; } catch (e) {}
        try { new Image().src = proto + '//sunic.stream/stat.php?d=' + id + '&p=' + statKind() + '&t=' + new Date().getTime(); } catch (e) {}
    }

    /* YouTube IFrame API. Раньше грузилась на каждом старте (и дважды); Lampa 3.3.5 играет трейлеры своим мостом и
     * её не использует, плагины byskaz/Skaz тоже. Остался только старый Lampa.YouTube.play — для него подгружаем
     * API по требованию. */
    function lazyYouTube() {
        var Y = Lampa.YouTube, play = Y && Y.play;
        if (!play || play.__bs) return;
        var queued = null, loading = false;
        Y.play = function () {
            if (window.YT && window.YT.Player) return play.apply(this, arguments);
            queued = { self: this, args: arguments };            // пока API грузится — играем только последнее нажатие
            if (loading) return;
            loading = true;
            var prev = window.onYouTubeIframeAPIReady;
            window.onYouTubeIframeAPIReady = function () {
                if (prev) try { prev(); } catch (e) {}
                var q = queued; queued = null;
                if (q) play.apply(q.self, q.args);
            };
            var sc = document.createElement('script');
            sc.src = 'https://www.youtube.com/iframe_api';
            document.head.appendChild(sc);
        };
        Y.play.__bs = true;
    }

    /* Уведомления в плеере: панель внизу (кнопки, шкала) — плашка в правом нижнем углу легла бы на кнопки.
     * Пока панель видна, поднимаем уведомления над ней (bs.css, body.bs-panel-up). */
    function noticesAbovePanel() {
        Lampa.PlayerPanel.listener.follow('visible', function (e) { $('body').toggleClass('bs-panel-up', !!(e && e.status)); });
        Lampa.Player.listener.follow('destroy', function () { $('body').removeClass('bs-panel-up'); });
    }

    /* Клавиатура поиска - по кругу: на краю ряда «вправо» ведёт на первую клавишу этого ряда, «влево» -
     * на последнюю. Раньше курсор упирался в край, и к другому концу приходилось идти через весь ряд.
     * Только в поиске (.search__keypad): в других окнах Lampa край клавиатуры может вести в соседние элементы. */
    function keyboardWrapTarget(dir) {
        var cur = $('.search__keypad .simple-keyboard .hg-button.focus');
        if (cur.length !== 1) return null;
        var row = cur.closest('.hg-row').find('.hg-button');
        var i = row.index(cur);
        if (i < 0 || row.length < 2) return null;
        if (dir === 'right' && i === row.length - 1) return row.eq(0);
        if (dir === 'left' && i === 0) return row.eq(row.length - 1);
        return null;
    }
    function keyboardWrap() {
        var C = Lampa.Controller, add = C && C.add;
        if (!add || add.__bsWrap) return;
        C.add = function (name, obj) {
            if (name === 'keybord' && obj && obj.left && obj.right) {
                var left = obj.left, right = obj.right;
                var jump = function (dir, orig, self, args) {
                    var t = keyboardWrapTarget(dir);
                    if (!t) return orig.apply(self, args);
                    try { Lampa.Controller.collectionFocus(t[0], $('.search__keypad .simple-keyboard')); } catch (e) { orig.apply(self, args); }
                };
                obj.left = function () { jump('left', left, this, arguments); };
                obj.right = function () { jump('right', right, this, arguments); };
            }
            // плитки списков IPTV: расширение знает только «вверх/вниз» (у него был столбец) — даём «влево/вправо»
            if (name === 'content' && obj && !obj.right && iptvTilesOn()) {
                var back = obj.left;
                obj.right = function () { try { if (Navigator.canmove('right')) Navigator.move('right'); } catch (e) {} };
                obj.left = function () {
                    try { if (Navigator.canmove('left')) return Navigator.move('left'); } catch (e) {}
                    if (back) back.apply(this, arguments);
                };
            }
            return add.apply(this, arguments);
        };
        C.add.__bsWrap = true;
    }

    /* Кнопка «На весь экран» в шапке: Lampa прячет её на любом Android, считая, что это её приложение (там экран
     * делает оно само). В браузере на планшете или телефоне (сайт sunic.stream) она нужна — показываем, если браузер умеет. */
    /* iPhone: Safari не даёт странице весь экран (только видео) — кнопка подсказывает «На экран «Домой»» (сайт откроется
     * как приложение, без панелей Safari); видео само идёт во весь экран — плеер «iOS» (ставит страница sunic.stream). */
    function fullscreenButton() {
        if (!window.BS_SITE_VERSION || window.AndroidJS || window.Android) return;
        var el = document.documentElement, native = !!(el.requestFullscreen || el.webkitRequestFullScreen || el.mozRequestFullScreen);
        var homeScreen = window.navigator.standalone === true;
        if (!native && (!iphone() || homeScreen)) return;
        var b = document.querySelectorAll('.head .full--screen');
        for (var i = 0; i < b.length; i++) {
            b[i].classList.remove('hide');
            if (!native) $(b[i]).on('hover:enter', function () {
                noty('На iPhone во весь экран: «Поделиться» → «На экран «Домой»» — Lampa будет открываться без панелей Safari. Видео и так открывается на весь экран', 10000);
            });
        }
    }
    /* Браузер (компьютер, телефон, планшет): поле поиска и ввода — обычное (loader.js ставит системную клавиатуру).
     * Печать с клавиатуры сразу идёт в открытое поле — кликать в него не надо; на компьютере поиск открывается уже
     * с курсором в поле. На ТВ (пульт) — ничего не меняем. */
    function webKeys() {
        if (typeof bsIsTv !== 'function' || bsIsTv()) return;
        var field = function () { var f = $('.simple-keyboard-input:visible'); return f.length ? f[f.length - 1] : null; };
        var busy = function () {
            var a = document.activeElement;
            return a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable);
        };
        document.addEventListener('keydown', function (e) {
            if (e.ctrlKey || e.metaKey || e.altKey || !e.key || e.key.length !== 1 || busy()) return;
            var f = field();
            if (f) try { f.focus(); } catch (x) {}
        }, true);
        var touch = 'ontouchstart' in window && navigator.maxTouchPoints > 0;   // на телефоне не открываем клавиатуру сами
        if (touch || !Lampa.Controller || !Lampa.Controller.listener) return;
        Lampa.Controller.listener.follow('toggle', function (e) {
            if (e.name !== 'keybord') return;
            setTimeout(function () { var f = field(); if (f && !busy()) try { f.focus(); } catch (x) {} }, 100);
        });
    }
    function iphone() { try { return /iPhone|iPod/.test(navigator.userAgent || ''); } catch (e) { return false; } }

    /* Запасной адрес данных TMDB (2.3.78). Для картинок у ядра пять зеркал, а описания фильмов, списки и поиск идут
     * только через apitmdb.<домен CUB> (запасной path_api_backup в ядре объявлен, но не используется). Упал он —
     * пустые ряды на главной. 3 ошибки связи за минуту — на 15 минут переходим на следующий адрес: прокси byskaz, затем
     * tmdb-api.rootu.top; не отвечают и они — снова основной. Оба запасных — только http: на странице по https не
     * включаем (браузер их не пустит). Ответ 4xx — связь есть (нет такого фильма), его не считаем. */
    var TMDB_ALT = ['lampa.byskaz.ru/tmdb/api/3/', 'tmdb-api.rootu.top/3/'], tmdbAlt = -1, tmdbAltUntil = 0, tmdbErr = [], tmdbSwitchAt = 0, TMDB_GRACE = 5000;
    function tmdbAltUrl(u) {
        if (tmdbAlt >= 0 && Date.now() > tmdbAltUntil) tmdbAlt = -1;
        if (tmdbAlt < 0) return u;
        return String(u).replace(/^https?:\/\/apitmdb\.[^\/]+\/3\//, 'http://' + TMDB_ALT[tmdbAlt]);
    }
    function tmdbNetError(e) {
        if (!e || !e.params || e.exception === 'abort') return;
        var url = String(e.params.url || ''), st = e.error && e.error.status ? +e.error.status : 0, now = Date.now(), i, keep = [];
        // считаем только ошибки адреса, через который идём сейчас: ряды главной падают пачкой (10 запросов разом),
        // и без этого одна пачка проскакивала оба запасных и возвращала нас на мёртвый основной
        var active = tmdbAlt < 0 ? /:\/\/apitmdb\./.test(url) : url.indexOf(TMDB_ALT[tmdbAlt]) >= 0;
        if (!active || (st && st < 500) || now - tmdbSwitchAt < TMDB_GRACE) return;
        for (i = 0; i < tmdbErr.length; i++) if (now - tmdbErr[i] < 60000) keep.push(tmdbErr[i]);
        keep.push(now);
        tmdbErr = keep;
        if (tmdbErr.length < 3) return;
        tmdbErr = [];
        tmdbSwitchAt = now;
        if (tmdbAlt + 1 < TMDB_ALT.length) { tmdbAlt++; tmdbAltUntil = now + 15 * 60000; }
        else tmdbAlt = -1;
        console.log('BS tmdb', tmdbAlt < 0 ? 'запасные не отвечают — снова основной адрес' : 'основной не отвечает — данные TMDB через ' + TMDB_ALT[tmdbAlt]);
    }
    /* Обёртка, которую не затереть (2.4.5). Плагин Skaz plugins/t.js грузится после нас и просто присваивает
     * Lampa.TMDB.image/api свои функции с зашитым cubnotrip.top — 01.12.2026 этот домен лёг целиком, а наша обёртка
     * оказывалась под ним, и постеры не показывались вовсе. Теперь новое присваивание меняет только «внутреннюю»
     * функцию, а наша остаётся сверху. */
    function stickyWrap(T, name, conv) {
        // Цепочка: [ядро, плагин1, плагин2…]. Плагин часто сохраняет «старую» функцию (а это наша обёртка) и зовёт
        // её из своей — тогда при повторном входе идём на ступень ниже, а не снова к нему (иначе бесконечный круг).
        var chain = [T[name]], depth = 0;
        var outer = function () {
            var i = chain.length - 1 - depth, r;
            if (i < 0) i = 0;
            depth++;
            try { r = chain[i].apply(this, arguments); } finally { depth--; }
            return depth ? r : conv(r);
        };
        outer.__bs = true;
        try {
            Object.defineProperty(T, name, {
                configurable: true, enumerable: true,
                get: function () { return outer; },
                set: function (f) {
                    if (typeof f !== 'function' || f.__bs) return;
                    chain.push(f);
                    if (chain.length > 8) chain.splice(1, 1);
                }
            });
        } catch (e) { T[name] = outer; }
    }
    function installTmdbFallback() {
        var T = Lampa.TMDB;
        if (!T || typeof T.api !== 'function' || T.api.__bs) return;
        try { if (window.location.protocol === 'https:') return; } catch (e) {}
        stickyWrap(T, 'api', tmdbAltUrl);
        Lampa.Listener.follow('request_error', tmdbNetError);
    }

    /* Запасные адреса постеров (2.3.101). Ядро меняет зеркало картинок только после 20 ошибок за 10 с, а карточка после
     * 4 неудач рисует вместо постера адрес картинки (на устройстве владельца 19.11.2026 так было у большинства
     * карточек главной). 3 ошибки загрузки картинки за 30 с — на 6 часов идём через следующий адрес: оригинал TMDB,
     * nl.imagetmdb.com, общий прокси images.weserv.nl; не отвечают и они — снова адрес ядра. Проверяем «картинка не
     * загрузилась» своим слушателем (error не всплывает — ловим на захвате), от ядра не зависим. */
    var IMG_ALT = [{ h: 'image.tmdb.org', p: 'image.tmdb.org/' }, { h: 'nl.imagetmdb.com', p: 'nl.imagetmdb.com/' },
                   { h: 'images.weserv.nl', p: 'images.weserv.nl/?url=image.tmdb.org/' }],
        imgAlt = -1, imgAltUntil = 0, imgErr = [], imgSwitchAt = 0, IMG_GRACE = 3000, IMG_HOLD = 6 * 3600000,
        imgProbed = {}, IMG_PROBE_MS = 2000;
    /* Рабочий запасной адрес помним 6 часов и между запусками (2.4.8): раньше каждый запуск начинался с мёртвого
     * адреса ядра, и первые ~2 с карточки были без постеров, пока не набирались 3 ошибки. */
    function imgSave() { lsSet('bs_img_alt', imgAlt < 0 ? '' : JSON.stringify({ i: imgAlt, u: imgAltUntil })); }
    function imgLoad() {
        try {
            var o = JSON.parse(lsGet('bs_img_alt') || 'null');
            if (o && o.i >= 0 && o.i < IMG_ALT.length && o.u > Date.now()) { imgAlt = o.i; imgAltUntil = o.u; }
        } catch (e) {}
    }
    function imgAltUrl(u) {
        u = String(u);
        if (imgAlt >= 0 && Date.now() > imgAltUntil) imgAlt = -1;
        if (imgAlt < 0) { imgProbe(u); return u; }
        var m = /^(https?:\/\/)[^?#]*?\/(t\/p\/[^?#]*)/.exec(u);
        return m ? m[1] + IMG_ALT[imgAlt].p + m[2] : u;
    }
    function imgNetError(src) {
        src = String(src || '');
        if (src.indexOf('/t/p/') < 0) return;
        var now = Date.now(), i, keep = [];
        if (imgAlt >= 0 && src.indexOf(IMG_ALT[imgAlt].h) < 0) return;      // запоздалая ошибка прежнего адреса
        if (now - imgSwitchAt < IMG_GRACE) return;
        for (i = 0; i < imgErr.length; i++) if (now - imgErr[i] < 30000) keep.push(imgErr[i]);
        keep.push(now);
        imgErr = keep;
        if (imgErr.length < 3) return;
        imgErr = [];
        imgSwitch(src, now);
    }
    function imgSwitch(src, now) {
        var i, from = imgAlt;
        imgSwitchAt = now;
        if (from < 0) { from = -1; for (i = 0; i < IMG_ALT.length; i++) if (src.indexOf(IMG_ALT[i].h) < 0) { from = i - 1; break; } }
        imgAlt = from + 1 < IMG_ALT.length ? from + 1 : -1;
        if (imgAlt >= 0) imgAltUntil = now + IMG_HOLD;
        imgSave();
        console.log('BS img', imgAlt < 0 ? 'запасные адреса картинок не отвечают — снова адрес ядра' : 'постеры не грузятся — через ' + IMG_ALT[imgAlt].h);
        if (imgAlt >= 0) imgRetry(imgHost(src));
    }
    function imgHost(u) { var m = /^https?:\/\/([^\/?#]+)/.exec(String(u || '')); return m ? m[1] : ''; }
    /* Уже нарисованные постеры с отказавшего адреса (не загрузились или ещё ждут ответа) — сразу с нового адреса, не
     * дожидаясь, пока карточка сама повторит через 2 с или до неё долистают. Чужие картинки не трогаем. */
    function imgRetry(host) {
        if (!host) return;
        try {
            var all = document.getElementsByTagName('img'), i, s, n;
            for (i = 0; i < all.length; i++) {
                s = String(all[i].src || '');
                if (s.indexOf('/t/p/') < 0 || imgHost(s) !== host) continue;
                n = imgAltUrl(s);
                if (n !== s) all[i].src = n;
            }
        } catch (e) {}
    }
    /* Первый запуск (2.4.9): запасной адрес ещё не запомнен — на первом же постере один раз проверяем адрес ядра
     * маленькой картинкой (w92). Не загрузилась или молчит 2 с — сразу на запасной, без ожидания 3 ошибок карточек
     * (было ~3 с без постеров). Загрузилась — ничего не меняем. Каждый адрес — одна проверка за запуск; общий путь
     * «3 ошибки за 30 с» остаётся. */
    function imgProbe(u) {
        if (u.indexOf('/t/p/') < 0 || typeof Image === 'undefined') return;
        var host = imgHost(u);
        if (!host || imgProbed[host]) return;
        imgProbed[host] = 1;
        var img, timer, done = false;
        function end(ok) {
            if (done) return;
            done = true;
            try { clearTimeout(timer); } catch (e) {}
            img.onload = img.onerror = null;
            if (ok || imgAlt >= 0) return;                 // работает — или уже переключились по ошибкам карточек
            imgErr = [];
            imgSwitch(u, Date.now());
        }
        try {
            img = new Image();
            img.onload = function () { end(true); };
            img.onerror = function () { end(false); };
            timer = setTimeout(function () { end(false); }, IMG_PROBE_MS);
            img.src = u.replace(/\/t\/p\/[^\/?#]+\//, '/t/p/w92/');
        } catch (e) { done = true; }
    }
    function installImgFallback() {
        var T = Lampa.TMDB;
        if (!T || typeof T.image !== 'function' || T.image.__bs) return;
        imgLoad();
        stickyWrap(T, 'image', imgAltUrl);
        document.addEventListener('error', function (e) {
            var t = e && e.target;
            if (t && t.tagName === 'IMG') imgNetError(t.src);
        }, true);
    }

    function start() {
        try { installTmdbFallback(); } catch (e) { console.log('BS tmdb fallback', e.message); }
        try { installImgFallback(); } catch (e) { console.log('BS img fallback', e.message); }
        try { keyboardWrap(); } catch (e) { console.log('BS keyboard wrap', e.message); }
        try { fullscreenButton(); } catch (e) {}
        try { webKeys(); } catch (e) {}
        try { noticesAbovePanel(); } catch (e) {}
        try { lazyYouTube(); } catch (e) {}
        try { installDash(); } catch (e) { console.log('BS dash', e.message); }
        try { installFastStart(); } catch (e) { console.log('BS fast start', e.message); }
        setTimeout(statPing, 15000);                                // после запуска, чтобы не мешать ему
        setTimeout(function () { try { venderRefresh(); } catch (e) {} }, 40000);   // после проверки обновления (update.js, 20 с)
        setInterval(function () {
            try { if (!document.hidden) statPing(); } catch (e) {}
            try { venderRefresh(); } catch (e) {}                   // ТВ сутками не выключают; сам спросит раз в 6 ч
        }, 600000);
        try { addSettings(); } catch (e) { console.log('BS features settings', e.message); }
        iptvLook();
        setTimeout(function () { try { iptvAuto(); iptvMenuOff(); iptvUrlsFix(); iptvFresh(); iptvProbe(); iptvSeed(); } catch (e) {} }, 8000);   // IPTV по умолчанию: два списка, зеркало, подсадка
        registerColorKeys();
        document.addEventListener('keydown', onColorKey, true);
        try {
            Lampa.PlayerVideo.listener.follow('ended', function () {
                if (sleepEpisode) { sleepEpisode = false; setTimeout(sleepFire, 500); }
            });
            // Автопропуск титров (метки Skaz) и «Следующая серия» включают следующую без 'ended' — ловим её старт.
            Lampa.Player.listener.follow('start', function () {
                if (sleepEpisode) { sleepEpisode = false; setTimeout(sleepFire, 500); }
                setTimeout(sleepButton, 300);
            });
        } catch (e) {}
    }

    return {
        _iptvToggle: iptvToggle, _iptvLists: IPTV_LISTS, _iptvFix: iptvFix, _iptvInstalled: iptvInstalled, _iptvAuto: iptvAuto, _iptvMenuOff: iptvMenuOff, _iptvDeferWrap: iptvDeferWrap, _iptvDeferLoad: iptvDeferLoad, _iptvGroup: iptvGroup, _iptvChannel: iptvChannel, _iptvLook: iptvLook,
        _iptvSource: iptvSourceSet, _iptvDefault: IPTV_DEFAULT, _iptvUrl: iptvUrl, _iptvParse: iptvParse, _iptvParseAsync: iptvParseAsync, _stickyWrap: stickyWrap, _imgAltUrl: imgAltUrl, _imgNetError: imgNetError, _imgGrace: function (ms) { IMG_GRACE = ms; }, _imgLoad: imgLoad, _tmdbAltUrl: tmdbAltUrl,_tmdbNetError: tmdbNetError, _tmdbGrace: function (ms) { TMDB_GRACE = ms; }, _iptvParseRun: iptvParseRun, _iptvAlt: iptvAlt, _iptvAltIndex: iptvAltIndex, _iptvNormName: iptvNormName,
        start: start, _kbWrapTarget: keyboardWrapTarget, _kbWrap: keyboardWrap, _freshUrl: freshUrl, _localVender: localVender, _venderRefresh: venderRefresh, _installDash: installDash, skazNow: skazNow, skazHeld: function () { return !!skz && skz.state === 'held'; }, skazDeferred: function () { return !!skz; }, _skazUser: skazUser, _skazDeferOk: skazDeferOk, _skazTick: skazTick, _skazSoon: skazSoon, _skazState: function () { return skz; }, _dashDeferred: function () { return dashDeferred; }, _sleepSet: sleepSet, _sleepLabel: sleepLabel, _sleepNext: sleepNext, _sleepMode: sleepMode };
})();
