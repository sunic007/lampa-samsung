/*
 * Автообновление с GitHub (sunic007/lampa-samsung): свои модули (bs*.js, loader.js, bs.css) берутся с jsDelivr по
 * тегу версии, если на GitHub она новее пакета. Сама Lampa (app.js), библиотеки и config.xml — из пакета; изменения
 * config.xml (разрешения, служба) по-прежнему требуют установки .wgt.
 *
 * Как: index.html грузит только этот файл, он вписывает теги <script> по порядку — из пакета или с CDN.
 * Когда Lampa поднялась (window.appready) — смотрим version.json на GitHub; новее — запоминаем, применится при
 * следующем запуске (посреди фильма ничего не перезагружаем).
 * Защита: файл с CDN не загрузился (нет сети) — перезапуск с пакетом, эту версию час не трогаем; с новой версией
 * Lampa не поднялась (bs_upd_try остался с прошлого запуска) — версия помечается плохой, работает пакет. Файл с CDN
 * завис (ни загрузки, ни ошибки) — через STALL_MS без движения то же, что ошибка: следующее зеркало.
 *
 * Поэтапная выкатка (после 2.3.93, который сломался у владельца и сам ушёл на все ТВ). В version.json на main:
 *   "version"/"files" — проверенная версия: её берут все, в том числе ТВ со старым update.js из пакета (этот файл
 *       приходит только с .wgt), Android и сайт;
 *   "next": {"version", "files", "pct"} — новая версия: её берёт только этот update.js, и только pct% ТВ (корзина:
 *       hash(bs_uid + версия) % 100, у каждой версии свои первые ТВ) и ТВ с «Получать новые версии первым» (bs_beta,
 *       ТВ владельца);
 *   "hold": ["2.3.96"] — аварийная остановка: эту версию не ставим, а кто уже на ней — возвращается на "version"
 *       (при следующем запуске; если она не новее пакета — на пакет).
 * Поля правит tools/rollout.py (100% — next становится version).
 */
(function () {
    // pack.py вписывает сюда hash и версию app.js из пакета (loader.js с GitHub про них не знает)
    var BS_PKG_APP = null;
    window.BS_PKG_APP = BS_PKG_APP;
    var REPO = 'sunic007/lampa-samsung';
    function isArr(a) { return Object.prototype.toString.call(a) === '[object Array]'; }
    var MANIFEST = 'https://raw.githubusercontent.com/' + REPO + '/main/version.json';
    // Зеркала jsDelivr (разные сети одного CDN). Свежий тег основной иногда отдаёт с 503 — тогда следующее зеркало, а не
    // час на пакете. raw.githubusercontent не годится: text/plain + nosniff, такой скрипт ТВ не выполнит.
    // последний — свой хостинг (sunic.stream/gh/ — те же адреса): выручает, когда у человека закрыты GitHub и jsDelivr
    var MIRRORS = ['https://cdn.jsdelivr.net/gh/', 'https://fastly.jsdelivr.net/gh/', 'https://gcore.jsdelivr.net/gh/', 'https://sunic.stream/gh/'];
    /* bs_upd_mirror «номер|время»: один сбой jsDelivr уводил ТВ на запасное зеркало (вплоть до sunic.stream) до
     * следующего выпуска. Теперь запасное — на MIRROR_KEEP, потом снова с зеркала, где check() нашёл файлы (обычно
     * основной jsDelivr). Старая запись без времени — тоже устарела. */
    var MIRROR_KEEP = 6 * 3600000;
    var mirror = (function () {
        var raw = get('bs_upd_mirror');
        if (raw === null) return 0;
        var p = String(raw).split('|'), i = +p[0], at = +(p[1] || 0);
        if (/^\d+$/.test(p[0]) && i < MIRRORS.length && at && Date.now() - at < MIRROR_KEEP) return i;
        set('bs_upd_mirror', null);
        return 0;
    })();
    var CDN = MIRRORS[mirror] + REPO + '@v';
    // порядок важен: loader.js — последним (запускает остальное)
    var LOCAL = ['bsdevice.js', 'bsreport.js', 'skazauto.js', 'playerguard.js', 'bsfeatures.js', 'bsplayer.js', 'bsrch.js', 'bsprobe.js', 'bsfix.js', 'bssources.js', 'bsmenu.js',
        'bscontinue.js', 'bsstream.js', 'bsstyle.js', 'bschrono.js', 'bsturk.js', 'bsturkru.js', 'bswatch.js', 'bshub.js', 'bstg.js', 'bsvolume.js', 'bstv.js', 'bsseason.js', 'bslook.js', 'loader.js'];

    function get(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
    function set(k, v) { try { if (v === null) window.localStorage.removeItem(k); else window.localStorage.setItem(k, v); } catch (e) {} }
    function num(v) { var m = /(\d+)\.(\d+)\.(\d+)/.exec(String(v || '')); return m ? +m[1] * 1e6 + +m[2] * 1e3 + +m[3] : 0; }
    function okName(f) { return /^[\w.-]+\.js$/.test(f); }
    function okVer(v) { return /^\d+\.\d+\.\d+$/.test(String(v)); }
    function okFiles(l) { return isArr(l) && l.length > 0 && l.every(okName); }
    function holdList() { var h = null; try { h = JSON.parse(get('bs_upd_hold') || 'null'); } catch (e) {} return isArr(h) ? h : []; }
    /* Список остановленных версий (hold) по ответу version.json. Копии с jsDelivr @main и sunic.stream/gh бывают на
     * часы старше и без hold — раньше такой ответ стирал список, и следующий запуск снова грузил остановленную версию.
     * Теперь список сокращает только GitHub (fresh); зеркала только добавляют, а их «нет в списке» верим через
     * HOLD_KEEP после последнего подтверждения. bs_upd_hold — сам список (его читает запуск), bs_upd_hold_at —
     * {версия: когда последний раз видели в hold}. */
    var HOLD_KEEP = 3 * 86400000;
    function holdMerge(list, fresh) {
        var at = null, now = Date.now(), next = {}, out = [], k, i, old = holdList();
        try { at = JSON.parse(get('bs_upd_hold_at') || 'null'); } catch (e) {}
        if (!at || typeof at !== 'object' || isArr(at)) at = {};
        for (i = 0; i < old.length; i++) if (okVer(old[i]) && !at.hasOwnProperty(old[i])) at[old[i]] = now;   // записи до 2.4.7 — без времени
        for (i = 0; i < list.length; i++) next[list[i]] = now;
        if (!fresh) for (k in at) if (at.hasOwnProperty(k) && okVer(k) && !next.hasOwnProperty(k) && now - (+at[k] || 0) < HOLD_KEEP) next[k] = +at[k];
        for (k in next) if (next.hasOwnProperty(k)) out.push(k);
        set('bs_upd_hold', JSON.stringify(out));
        set('bs_upd_hold_at', JSON.stringify(next));
        return out;
    }
    /** Корзина ТВ 0..99 для версии v: тот же номер ТВ (bs_uid, его ставит и bsfeatures), у разных версий — разные ТВ первыми. */
    function bucket(v) {
        var id = get('bs_uid');
        if (!/^[a-f0-9]{16}$/.test(id || '')) {
            id = '';
            for (var i = 0; i < 16; i++) id += '0123456789abcdef'.charAt(Math.floor(Math.random() * 16));
            set('bs_uid', id);
        }
        var s = id + '|' + v, h = 2166136261;
        for (var j = 0; j < s.length; j++) {               // FNV-1a без Math.imul (его нет в ES5)
            h ^= s.charCodeAt(j);
            h = (h + (h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24)) >>> 0;
        }
        return h % 100;
    }
    /** Какую версию ставить этому ТВ по version.json m: {v, files} или null (ничего). */
    function target(m, held) {
        var hold = held || (isArr(m.hold) ? m.hold : []), nx = m.next;
        if (nx && typeof nx === 'object' && okVer(nx.version) && okFiles(nx.files) && hold.indexOf(nx.version) < 0 &&
            (get('bs_beta') === 'true' || bucket(nx.version) < (typeof nx.pct === 'number' ? nx.pct : 0))) return { v: nx.version, files: nx.files, notes: nx.notes };
        if (hold.indexOf(m.version) < 0) return { v: m.version, files: m.files, notes: m.notes };
        return null;
    }

    var pkg = '';
    try { pkg = tizen.application.getCurrentApplication().appInfo.version; } catch (e) {}
    var upd = null;
    try { upd = JSON.parse(get('bs_upd') || 'null'); } catch (e) {}
    // зеркало, на котором check() нашёл все файлы версии; сбой по дороге (bs_upd_mirror) — важнее
    if (get('bs_upd_mirror') === null && upd && upd.m > 0 && upd.m < MIRRORS.length) { mirror = upd.m; CDN = MIRRORS[mirror] + REPO + '@v'; }
    // «v|время»: версия, на которой Lampa не поднялась, через сутки получает ещё попытку
    var badRaw = String(get('bs_upd_bad') || ''), badAt = +(badRaw.split('|')[1] || 0);
    var bad = badRaw && (!badAt || Date.now() - badAt < 86400000) ? badRaw.split('|')[0] : '', skipUntil = +(get('bs_upd_skip') || 0);
    var remote = get('bs_gh_update') !== 'false' && !!upd && /^\d+\.\d+\.\d+$/.test(String(upd.v)) && num(upd.v) > num(pkg) && upd.v !== bad && Date.now() > skipUntil &&
        isArr(upd.files) && upd.files.length > 0 && upd.files.every(okName) &&   // битый bs_upd — не падаем, грузим своё
        holdList().indexOf(upd.v) < 0;                                          // версию остановили (hold) — пакет
    if (remote && get('bs_upd_try') === upd.v) {            // прошлый запуск с этой версией до готовности не дошёл
        set('bs_upd_bad', upd.v + '|' + Date.now());
        bad = upd.v;
        remote = false;
    }
    var base = remote ? CDN + upd.v + '/src/' : '';
    var files = remote ? upd.files : LOCAL;
    if (remote) { set('bs_upd_try', upd.v); window.BS_REMOTE_VERSION = upd.v; }

    window.bsUpdFail = function () {                        // файл с CDN не пришёл: следующее зеркало, все не ответили — час на пакете
        if (!remote || window.bsUpdFailed) return;
        window.bsUpdFailed = true;
        set('bs_upd_try', null);                            // это сбой сети, а не плохая версия
        if (mirror + 1 < MIRRORS.length) set('bs_upd_mirror', (mirror + 1) + '|' + Date.now());
        else { set('bs_upd_mirror', null); set('bs_upd_skip', String(Date.now() + 3600000)); }
        try { window.location.reload(); } catch (e) {}
    };
    /* Один экран загрузки на всё — карточка внизу (стили в bs.css): обновление функций, выбор сервера, шаги Lampa.
     * Раньше было три надписи сразу: своя у Lampa, строка загрузчика и строка обновления. Свою Lampa теперь не
     * показывает (.lp-step/.lp-status скрыты в bs.css), loader.js читает её шаги и пишет сюда же. */
    var boot = null;
    function bootEl() {
        if (boot) return boot;
        if (!document.body) return null;
        var el = document.createElement('div');
        el.className = 'bs-boot';
        el.innerHTML = '<div class="bs-boot__title"><span class="bs-boot__spin"></span><span class="bs-boot__text"></span></div>' +
            '<div class="bs-boot__detail"></div><div class="bs-boot__bar is-wait"><div class="bs-boot__fill"></div></div>';
        document.body.appendChild(el);
        boot = { el: el, text: el.querySelector('.bs-boot__text'), detail: el.querySelector('.bs-boot__detail'),
            bar: el.querySelector('.bs-boot__bar'), fill: el.querySelector('.bs-boot__fill') };
        return boot;
    }
    window.BSBoot = {
        /** title — что делаем; detail — подробности; part — доля 0..1 (полоска), без неё — «ждём», false — ошибка. */
        set: function (title, detail, part) {
            var b = bootEl();
            if (!b) return;
            b.el.className = 'bs-boot' + (part === false ? ' is-stop' : '');
            if (title !== null && title !== undefined) b.text.textContent = title;
            b.detail.textContent = detail || '';
            var known = typeof part === 'number' && part >= 0;
            b.bar.className = 'bs-boot__bar' + (known ? '' : ' is-wait');
            b.fill.style.width = known ? Math.round(Math.min(1, part) * 100) + '%' : '';
        },
        hide: function () {
            if (!boot) return;
            var el = boot.el;
            boot = null;
            el.className += ' is-gone';
            setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 500);
        }
    };
    // загрузка новой версии функций с CDN: сколько файлов пришло — полоской
    var statStart = Date.now(), statLoaded = 0, statTimer = null, statOn = false;
    function statShow() {
        if (!remote || statOn) return;
        statOn = true;
        statDraw();
        statTimer = setInterval(statDraw, 1000);
    }
    function statDraw() {
        if (!statOn) return;
        // «Обновляю» — только при первом запуске новой версии; дальше это обычный запуск
        if (get('bs_upd_ran') === upd.v) return;                        // обычный запуск — без карточки, только экран Lampa
        var sec = Math.round((Date.now() - statStart) / 1000);
        window.BSBoot.set('Обновляю Sunic Apps до ' + upd.v, 'загружено ' + statLoaded + ' из ' + files.length + ' · ' + sec + ' с', statLoaded / files.length);
    }
    function statHide() { statOn = false; clearInterval(statTimer); }
    // 75 с без нового файла: скрипт с CDN не показывает, сколько байт пришло, а на ~100 кбит/с bstg.js (~380 КБ) идёт
    // дольше 30 с — раньше ТВ на медленной сети прыгал по зеркалам и уходил на час на пакет
    var lastFileAt = Date.now(), STALL_MS = 75000;
    window.bsUpdLoaded = function () { statLoaded++; lastFileAt = Date.now(); statDraw(); if (statLoaded >= files.length) statHide(); };

    var html = remote ? '<link rel="stylesheet" href="' + base + 'bs.css">' : '';
    for (var i = 0; i < files.length; i++) html += '<script src="' + base + files[i] + '"' + (remote ? ' onload="bsUpdLoaded()" onerror="bsUpdFail()"' : '') + '><\/script>';
    document.write(html);
    try { statShow(); } catch (e) {}                        // статистика — украшение: её сбой не должен ломать обновление

    /* Все файлы версии v отдаёт зеркало i? Свежий тег CDN несколько минут отвечает 503 — такую версию не запоминаем,
     * иначе следующий запуск ушёл бы в перезагрузки по зеркалам и потом на час на пакет (так было до 1.7.63). */
    function verifyOn(i, v, list, cb) {
        var names = list.concat(['bs.css']), left = names.length, done = false;
        var fin = function (ok) { if (done) return; if (!ok) { done = true; return cb(false); } if (--left === 0) { done = true; cb(true); } };
        for (var n = 0; n < names.length; n++) (function (f) {
            try {
                var x = new XMLHttpRequest();
                x.open('HEAD', MIRRORS[i] + REPO + '@v' + v + '/src/' + f, true);
                x.timeout = 15000;
                x.onload = function () { fin(x.status === 200); };
                x.onerror = x.ontimeout = function () { fin(false); };
                x.send();
            } catch (e) { fin(false); }
        })(names[n]);
    }
    /** cb(номер зеркала, где есть все файлы, или -1). */
    function verify(v, list, cb) {
        (function next(i) {
            if (i >= MIRRORS.length) return cb(-1);
            verifyOn(i, v, list, function (ok) { if (ok) cb(i); else next(i + 1); });
        })(0);
    }

    /**
     * Есть ли новая версия функций. Готова (все файлы на CDN) — запоминается в bs_upd и встанет при следующем
     * запуске или когда Lampa уйдёт в фон (loader.js). cb(версия | '', manifest) — версия, только если готова.
     */
    /* version.json: GitHub, а если он в этой стране или сети закрыт — с jsDelivr (те же три сети, ветка main).
     * cb(manifest | null, номер источника: 0 — сам GitHub, дальше — копии на CDN, бывают старее). */
    var MANIFESTS = [MANIFEST].concat(MIRRORS.map(function (m) { return m + REPO + '@main/version.json'; }));
    function manifest(cb) {
        (function next(i) {
            if (i >= MANIFESTS.length) return cb(null);
            var x = new XMLHttpRequest(), done = false;
            var fin = function (m) { if (done) return; done = true; if (m) cb(m, i); else next(i + 1); };
            try {
                x.open('GET', MANIFESTS[i] + '?t=' + Date.now(), true);
                x.timeout = 15000;
                x.onload = function () {
                    var m = null;
                    try { m = JSON.parse(x.responseText); } catch (e) {}
                    fin(x.status === 200 && m && /^\d+\.\d+\.\d+$/.test(String(m.version)) && isArr(m.files) && m.files.length && m.files.every(okName) ? m : null);
                };
                x.onerror = x.ontimeout = function () { fin(null); };
                x.send();
            } catch (e) { fin(null); }
        })(0);
    }
    function check(cb) {
        var fin = function (v, m) { if (!cb) return; var c = cb; cb = null; c(v || '', m || null); };
        if (get('bs_gh_update') === 'false') return fin('');
        try {
            manifest(function (m, src) {
                if (!m) return fin('');
                var hold = holdMerge(isArr(m.hold) ? m.hold.filter(okVer) : [], src === 0);
                var now = window.BS_REMOTE_VERSION || pkg, tg = target(m, hold);
                var back = !!window.BS_REMOTE_VERSION && hold.indexOf(window.BS_REMOTE_VERSION) >= 0;   // работаем на остановленной
                if (back && (!tg || num(tg.v) <= num(pkg))) {                          // некуда — следующий запуск с пакета
                    // не только список hold: сама запись версии стёрта и версия помечена плохой — запуск уйдёт на пакет,
                    // даже если список hold потом потеряется (очистка, старый ответ)
                    if (upd && upd.v === window.BS_REMOTE_VERSION) { upd = null; set('bs_upd', null); }
                    set('bs_upd_bad', window.BS_REMOTE_VERSION + '|' + Date.now());
                    try { Lampa.Noty.show('Sunic Apps вернётся к версии из пакета при следующем запуске', { time: 5000 }); } catch (e) {}
                    return fin('');
                }
                if (!tg || tg.v === bad || (!back && num(tg.v) <= num(now)) || tg.v === now) return fin('');
                var tm = { version: tg.v, files: tg.files, notes: tg.notes };             // «что нового» — той версии, что ставим
                if (upd && upd.v === tg.v && upd.ok) return fin(tg.v, tm);              // уже проверена
                verify(tg.v, tg.files, function (i) {
                    if (i < 0) return fin('');                                            // CDN ещё не готов — в следующий раз
                    var was = upd && upd.v;
                    upd = { v: tg.v, files: tg.files, m: i, ok: 1 };
                    set('bs_upd', JSON.stringify(upd));
                    set('bs_upd_mirror', null);
                    if (was !== tg.v) {
                        try { console.log('BS update', 'на GitHub ' + m.version + ', этому ТВ ' + tg.v + ' (зеркало ' + i + '), сейчас ' + now); } catch (e) {}
                        try { Lampa.Noty.show(back ? 'Sunic Apps вернётся к версии ' + tg.v + ' при следующем запуске' : 'Обновление Sunic Apps ' + tg.v + ' готово — встанет при следующем запуске', { time: 5000 }); } catch (e) {}
                    }
                    fin(tg.v, tm);
                });
            });
        } catch (e) { fin(''); }
    }
    var waits = 0, t = setInterval(function () {
        if (window.appready) {
            clearInterval(t); statHide(); set('bs_upd_try', null); if (remote) set('bs_upd_ran', upd.v); setTimeout(check, 20000);
            setTimeout(function () { window.BSBoot.hide(); }, 3000);         // страховка: карточку прячет loader.js, но не должна остаться
        }
        // файл с CDN завис: ни onload, ни onerror (сеть «висит») — без этого ТВ стоял бы на загрузке вечно
        else if (remote && statLoaded < files.length && Date.now() - lastFileAt > STALL_MS) {
            clearInterval(t);
            try { console.log('BS update', 'файл с CDN не пришёл за ' + STALL_MS / 1000 + ' с — другое зеркало'); } catch (e) {}
            window.bsUpdFail();
        }
        // не поднялась и за 3 минуты — не бросаем: в ждущем режиме ТВ Lampa стартует и дольше (сеть придержана); поднимется
        // позже — try всё равно снимем, иначе хорошая версия попала бы в «плохие» на сутки. Не поднимется — try останется.
        else if (++waits === 90) { try { console.log('BS update', 'Lampa поднимается дольше 3 минут — жду'); } catch (e) {} }
    }, 2000);
    window.BSUpdate = { local: LOCAL, check: check, _num: num, _base: base, _mirror: mirror, _verify: verify, _manifest: manifest, _bucket: bucket, _target: target, _remote: remote, _holdMerge: holdMerge };
})();
