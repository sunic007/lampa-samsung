/*
 * Исправления чужого кода (плагин онлайн-источников Skaz), без правки самих файлов: обёртки вокруг
 * компонентов, которые Lampa создаёт через Lampa.Component.create.
 *
 *  1. Качество объектом. Серверы Skaz отдают качества и строкой ({"1080p": "http://…"}), и объектом
 *     ({"1080p": {url: "http://…"}}) — Lampa понимает оба (PlayerPanel.setQualitys: qa.url). А
 *     setDefaultQuality в onlines.js зовёт data.quality[q].indexOf(…) и на объекте падает:
 *     «data.quality[q].indexOf is not a function» вместо фильма (KinoPub, 2026-10). На Android с внешним
 *     плеером этого не видно. Перед setDefaultQuality приводим значения к строкам-адресам.
 */
var BSFix = (function () {
    /** {q: строка | {url}} → {q: строка}; значения без адреса выбрасываем. Возвращает тот же объект. */
    function normQuality(qs) {
        if (!qs || typeof qs !== 'object') return qs;
        for (var q in qs) {
            if (!Object.prototype.hasOwnProperty.call(qs, q)) continue;
            var v = qs[q];
            if (typeof v === 'string') continue;
            if (v && typeof v === 'object' && typeof v.url === 'string' && v.url) qs[q] = v.url;
            else delete qs[q];
        }
        return qs;
    }

    var SKAZ_SRV = /^(https?:\/\/)(online|onlinecf)(\d+)(\.skaz\.tv\/)/i;
    /** Тот же адрес на следующем сервере Skaz из 3/4/5/7 или ''. */
    function otherServer(url) {
        var m = SKAZ_SRV.exec(String(url || ''));
        if (!m) return '';
        var list = ['3', '4', '5', '7'], i = list.indexOf(m[3]);
        return m[1] + m[2] + list[(i + 1) % list.length] + m[4] + String(url).slice(m[0].length);
    }

    /* Запасные адреса для ссылки на видео (по очереди).
     * HDRezka-премиум (rhsprem) и обычная Rezka у Skaz принимают одинаковые параметры серии (id, t — озвучка, s, e,
     * voice). 2026-10: rhsprem/movie — 503 на всех серверах (и в APK), online3 перед этим молчит до 23 с; rezka/movie —
     * ссылка за 0,1–0,3 с, но только на online3 (остальные 503). Поэтому для rhsprem: rezka на том же сервере, затем
     * rezka на online3. Для прочих источников — тот же запрос на следующем сервере. */
    function fallbacks(url) {
        url = String(url || '');
        if (url.indexOf('/lite/rhsprem/movie') > 0) {
            var rz = url.replace('/lite/rhsprem/movie', '/lite/rezka/movie');
            var on3 = rz.replace(SKAZ_SRV, function (all, pr, fam, n, rest) { return pr + fam + '3' + rest; });
            return on3 !== rz ? [rz, on3] : [rz];
        }
        var o = otherServer(url);
        return o ? [o] : [];
    }
    function fallbackUrl(url) { return fallbacks(url)[0] || ''; }
    // HDRezka-премиум отказала — серии сразу берём из Rezka, без 20 с ожидания на каждой
    // Запоминается и после выключения ТВ (localStorage); через 6 часов снова пробуем HDRezka — вдруг Skaz починил.
    var RHS_DOWN_MS = 6 * 3600000, HEDGE_MS = 6000, rhsDownUntil = 0;
    try { rhsDownUntil = parseInt(window.localStorage.getItem('bs_rhs_down') || '0', 10) || 0; } catch (e) {}
    function rhsDown() { rhsDownUntil = Date.now() + RHS_DOWN_MS; try { window.localStorage.setItem('bs_rhs_down', String(rhsDownUntil)); } catch (e) {} }
    function cloneFile(f) {
        var o = {}; for (var k in f) if (Object.prototype.hasOwnProperty.call(f, k)) o[k] = f[k];
        return o;
    }

    /* ---------- журнал запросов к серверам Skaz ---------- */
    // Отдельно — ссылки на видео (их немного, и их не должен вытеснять опрос lifeevents раз в секунду);
    // повторы одного и того же запроса подряд сворачиваются в одну строку «×N».
    var DIAG_MAX = 60, LINKS_MAX = 12, diag = [], links = [], t0 = Date.now();
    function mask(t) {
        return String(t).replace(/(account_email|email|token|uid|cub_id|nws_id|unic_id|profile_id)((?:%22|\\?["'])?\s*(?:[=:]|%3A|%3D)\s*(?:%22|\\?["'])?)(?:(?!%22)[^&"'\s,}\\])*/gi, '$1$2…');
    }
    function stamp() { return ((Date.now() - t0) / 1000).toFixed(0) + 's '; }
    function diagAdd(line, key) {
        var last = diag[diag.length - 1];
        if (key && last && last.key === key) { last.n++; last.text = stamp() + mask(line); return; }
        diag.push({ key: key || '', n: 1, text: stamp() + mask(line) });
        if (diag.length > DIAG_MAX) diag.shift();
    }
    /* Вход Skaz по QR («Активировать по QR» / «Войти по QR-коду» — окно и запросы делает плагин Skaz: skaz.tv/lampa/
     * start.php, потом poll.php раз в 3 с). На любой сбой плагин пишет одно «Нет связи с сервером» — и обрыв связи, и свой
     * таймаут 10 с, и ответ не в JSON, и 5xx (владелец 2026-12-05: на домашнем ТВ так, в браузере и с ПК запрос проходит).
     * Пишем исход запроса отдельным коротким списком (опрос lifeevents его не вытеснит). В ответе — код входа, токен, а
     * после подтверждения почта и ключ: из ответа берём только ok / error / state, из адреса — только длину unic. */
    var ACT = /skaz\.tv\/lampa\/(start|poll)\.php/i, ACTS_MAX = 8, acts = [];
    function actAdd(line, key) {
        var last = acts[acts.length - 1];
        if (last && last.key === key) { last.n++; last.text = stamp() + line; return; }
        acts.push({ key: key, n: 1, text: stamp() + line });
        if (acts.length > ACTS_MAX) acts.shift();
    }
    /** Адрес для журнала: без параметров; у start.php — есть ли номер устройства (сам номер не пишем). */
    function actName(u) {
        var m = /^(https?):\/\/([^?#]*)/i.exec(String(u)) || [], name = (m[1] === 'http' ? 'http://' : '') + (m[2] || '');
        var q = /[?&]unic=([^&#]*)/.exec(String(u));
        if (!q) return name;
        return name + ' (unic ' + (q[1] ? q[1].length + ' симв.' + (/^[a-z0-9]+$/i.test(q[1]) ? '' : ', не a-z0-9') : 'пустой') + ')';
    }
    function actAnswer(text) {
        var j = null, out = [], keys = ['ok', 'error', 'state'];
        try { j = JSON.parse(text); } catch (e) {}
        if (!j || typeof j !== 'object') return 'не JSON: ' + (mask(String(text || '').slice(0, 300).replace(/\s+/g, ' ').slice(0, 60)) || 'пусто');
        for (var i = 0; i < keys.length; i++) if (keys[i] in j) out.push(keys[i] + '=' + String(j[keys[i]]).slice(0, 30));
        return out.join(' ') || 'JSON без ok/error/state';
    }
    function actWatch(x, u) {
        var t = Date.now(), name = actName(u);
        var done = function (kind) {
            return function () {
                var ans = '';
                if (kind === 'ok') { try { ans = ' → ' + actAnswer(x.responseText); } catch (e) { ans = ' → ответ не прочитан'; } }
                actAdd(kind + ' ' + x.status + ' ' + (Date.now() - t) + 'мс ' + name + ans, kind + x.status + name + ans);
            };
        };
        try {
            x.addEventListener('load', done('ok'));
            x.addEventListener('error', done('ОШИБКА'));
            x.addEventListener('timeout', done('ТАЙМАУТ'));
            x.addEventListener('abort', done('прервано'));     // так кончается и таймаут самого плагина (10 с)
        } catch (e) {}
    }
    /* Запасной адрес входа по QR (владелец 2026-12-05: на домашнем ТВ «Нет связи с сервером», хотя браузер ТВ тот же
     * адрес открывает). https://skaz.tv отдаёт сертификат Let's Encrypt нового поколения (YE1 → Root YE → X2 → X1, только
     * ECDSA) — старый движок приложения до него не достучится. list.skaz.tv — тот же сервер входа (код, выданный одним
     * адресом, виден опросу на другом) с цепочкой Google Trust Services, которую знают и старые ТВ. Запрос плагина
     * ($.ajax на https://skaz.tv/lampa/start.php | poll.php) кончился без ответа (status 0: сеть, TLS, таймаут) — тот
     * же запрос один раз на втором адресе, плагин получает его итог. Ответ сервера (JSON, 5xx, не JSON) и отмена —
     * не повод: отдаём как есть. Удачный запасной адрес помним (сеанс и 7 дней), чтобы не ждать таймаут на каждом
     * опросе; перестал отвечать он — так же один раз пробуем основной. Только https. */
    var ACT_AJAX = /^https:\/\/(skaz\.tv|list\.skaz\.tv)(\/lampa\/(start|poll)\.php(?:[?#].*)?)$/i;
    var ACT_MAIN = 'skaz.tv', ACT_ALT = 'list.skaz.tv', ACT_KEY = 'bs_skaz_act_host', ACT_KEEP_MS = 7 * 86400000, ACT_RETRY_MS = 8000;
    var actHost = '';
    try { var actSaved = JSON.parse(window.localStorage.getItem(ACT_KEY) || 'null'); if (actSaved && actSaved.h === ACT_ALT && Date.now() - actSaved.t < ACT_KEEP_MS && Date.now() >= actSaved.t) actHost = ACT_ALT; } catch (e) {}
    function actRemember(host) {
        actHost = host === ACT_ALT ? ACT_ALT : '';
        try {
            if (actHost) window.localStorage.setItem(ACT_KEY, JSON.stringify({ h: actHost, t: Date.now() }));
            else window.localStorage.removeItem(ACT_KEY);
        } catch (e) {}
    }
    function actCopy(o, url, timeout, ok, err) {
        var c = {}; for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) c[k] = o[k];
        c.url = url; c.success = ok; c.error = err;
        if (timeout) c.timeout = timeout;
        delete c.complete;
        return c;
    }
    function hookAjax(jq) {
        if (!jq) jq = typeof jQuery !== 'undefined' ? jQuery : typeof $ !== 'undefined' ? $ : null;
        var orig = jq && jq.ajax;
        if (typeof orig !== 'function' || orig.__bsAct) return;
        var wrapped = function (o) {
            var m = o && typeof o === 'object' && typeof o.url === 'string' && arguments.length === 1 ? ACT_AJAX.exec(o.url) : null;
            if (!m) return orig.apply(this, arguments);
            var self = this, ctx = o.context || o, cur = null, dfd = null;
            var first = actHost || ACT_MAIN, second = first === ACT_MAIN ? ACT_ALT : ACT_MAIN, file = m[3] + '.php';
            try { if (typeof jq.Deferred === 'function') dfd = jq.Deferred(); } catch (e) {}
            var call = function (fn, args) { if (typeof fn === 'function') try { fn.apply(ctx, args); } catch (e) { log('вход по QR', e.message); } };
            var finish = function (good, args, xhr, ts) {
                call(good ? o.success : o.error, args);
                call(o.complete, [xhr, ts]);
                if (dfd) try { (good ? dfd.resolveWith : dfd.rejectWith).call(dfd, ctx, args); } catch (e) {}
            };
            var go = function (host, retry) {
                return orig.call(self, actCopy(o, 'https://' + host + m[2], retry ? Math.min(o.timeout > 0 ? o.timeout : ACT_RETRY_MS, ACT_RETRY_MS) : 0, function (data, ts, xhr) {
                    // ответил не тот адрес, с которого начинали: запасной — запоминаем, основной — память больше не нужна
                    if (retry || (host === ACT_MAIN && actHost)) actRemember(host);
                    finish(true, [data, ts, xhr], xhr, ts);
                }, function (xhr, ts, err) {
                    var dead = !!xhr && xhr.status === 0 && (ts === 'error' || ts === 'timeout');
                    if (retry || !dead) return finish(false, [xhr, ts, err], xhr, ts);
                    actAdd('нет связи с ' + host + ' (' + ts + ') → ' + second + ': повтор ' + file, 'retry' + host + file + ts);
                    try { cur = go(second, true); } catch (e) { finish(false, [xhr, ts, err], xhr, ts); }
                }));
            };
            cur = go(first, false);
            var out = { abort: function () { try { if (cur && cur.abort) cur.abort.apply(cur, arguments); } catch (e) {} return out; } };
            try { return dfd ? dfd.promise(out) : out; } catch (e) { return out; }
        };
        wrapped.__bsAct = true;
        jq.ajax = wrapped;
    }
    function linkAdd(line) {
        links.push(stamp() + mask(line));
        if (links.length > LINKS_MAX) links.shift();
    }
    function shortUrl(u) {
        return String(u).replace(/^https?:\/\//, '').replace(/[?&](title|original_title|original_language|similar|source|serial|year|rjson|kinopoisk_id|imdb_id|clarification|cub_id|account_email|uid|token)=[^&]*/g, '').slice(0, 150);
    }
    /** Что вернул сервер на запрос ссылки — коротко. */
    function linkResult(json) {
        if (!json) return 'НЕТ ОТВЕТА (ошибка/таймаут или rch без подключения)';
        if (json.url) return 'ссылка есть: ' + String(json.url).slice(0, 60);
        try { return 'без ссылки: ' + JSON.stringify(json).slice(0, 140); } catch (e) { return 'без ссылки'; }
    }
    /* ---------- реклама ядра перед фильмом (преролл) — убрана, решение владельца 2026-12-05 ----------
     * Ядро (Preroll.show в app.js, 3.4.9 и 3.5.0 одинаково) перед фильмом показывает заставку «Реклама»: 3,8 с жёстких
     * таймеров + загрузка ролика, потом кино (замер: Player.play → 'start' 5,3 с вместо 0,01 с). Рекламу оно берёт из
     * двух мест, оба закрываем — тогда ядро само сразу зовёт запуск кино (ни таймеров, ни рекламного SDK, ни сети):
     *  1) свой список — XHR «…/vast?preroll» при запуске и раз в час. Запрос в сеть не пускаем и сразу отвечаем ошибкой:
     *     ядро перебирает зеркала (их несколько, без сети — мгновенно) и остаётся с пустым списком. Перехват стоит с
     *     загрузки этого файла — раньше старта ядра. Аккаунт, премиум и настройки человека не трогаем.
     *     С 3.5.8 ядро шлёт этот запрос через NativeRequest: при старте app.js запоминает (bind) open/send прототипа и
     *     ждёт ответа только через addEventListener. На .wgt и сайте bsfix.js грузится раньше app.js (update.js), поэтому
     *     ядро запоминает уже наш перехват. Ошибку оно не слышит (зовём только onerror) и просто ничего не ждёт: настоящий
     *     запрос не отправлен — его таймаут не идёт, перебора зеркал нет, список пустой. Плагин Android (sunic.js) грузится
     *     после ядра — там ядро держит исходные open/send, и этот перехват список не закрывает: до 3.5.8 тоже — список
     *     грузился при старте, до плагина; с 3.5.8 мимо нас идёт и ежечасный повтор (итог тот же: список у ядра есть);
     *  2) реклама от плагина источника — поля vast_* в данных плеера (Z01, Skaz, Online Mod): убираем их в noAds()
     *     перед Player.play / Player.iptv и у серии из плейлиста плеера.
     * Баннеры («…/vast?banner») — другое, их не трогаем. */
    var AD_LIST = /\/vast\?preroll\b/i, AD_KEYS = ['vast_url', 'vast_msg', 'vast_region', 'vast_platform', 'vast_screen'];
    var AD_BURST = 20, AD_BURST_MS = 60000, AD_SLOW_MS = 30000, adSeen = [];
    /** Запрос списка рекламы: вместо сети — «ошибка». Ядро, которое на ошибку повторяет без конца, притормаживаем. */
    function adRefuse(x) {
        var now = Date.now();
        while (adSeen.length && now - adSeen[0] > AD_BURST_MS) adSeen.shift();
        adSeen.push(now);
        setTimeout(function () { try { if (typeof x.onerror === 'function') x.onerror(); } catch (e) {} }, adSeen.length > AD_BURST ? AD_SLOW_MS : 0);
    }
    /** Данные плеера без рекламы плагина. Остальное в объекте не трогаем. */
    function noAds(d) {
        if (!d || typeof d !== 'object') return d;
        for (var i = 0; i < AD_KEYS.length; i++) if (AD_KEYS[i] in d) try { delete d[AD_KEYS[i]]; } catch (e) {}
        return d;
    }

    (function hookXhr() {
        var XO = XMLHttpRequest.prototype.open, XS = XMLHttpRequest.prototype.send;
        XMLHttpRequest.prototype.open = function (m, u) {
            this.__bsd = /skaz\.tv\/(lite|lifeevents|rch)\b/i.test(String(u)) ? String(u) : '';
            this.__bsad = AD_LIST.test(String(u));
            this.__bsact = ACT.test(String(u)) ? String(u) : '';
            return XO.apply(this, arguments);
        };
        XMLHttpRequest.prototype.send = function () {
            var x = this, u = x.__bsd, t = Date.now();
            if (x.__bsad) return adRefuse(x);
            if (x.__bsact) try { actWatch(x, x.__bsact); } catch (e) {}
            if (u) {
                var short = shortUrl(u), key = short.replace(/\?.*$/, '');
                var done = function (kind) {
                    return function () {
                        // начало ответа для журнала: режем до разбора (ответ бывает в сотни КБ — не гоняем regexp по всему)
                        var head = ''; if (kind === 'ok') try { head = String(x.responseText || '').slice(0, 400).replace(/\s+/g, ' ').slice(0, 90); } catch (e) {}
                        diagAdd(kind + ' ' + x.status + ' ' + (Date.now() - t) + 'мс ' + short + (kind === 'ok' ? ' → ' + head : ''), kind + key);
                    };
                };
                try {
                    x.addEventListener('load', done('ok'));
                    x.addEventListener('error', done('ОШИБКА'));
                    x.addEventListener('timeout', done('ТАЙМАУТ'));
                    x.addEventListener('abort', done('прервано'));
                } catch (e) {}
            }
            return XS.apply(this, arguments);
        };
    })();

    /** Журнал запросов к Skaz текстом — для окна ниже и для отчёта о проблеме (bsreport.js). */
    function diagText() {
        var rch = window.BSRch ? BSRch.stats : null, bw = null;
        try { bw = JSON.parse(lsGetFix('bs_bw') || 'null'); } catch (e) {}
        var act = acts.length ? 'ВХОД SKAZ ПО QR (новые сверху):\n' + acts.slice().reverse().map(function (d) { return d.text + (d.n > 1 ? '  ×' + d.n : ''); }).join('\n') + '\n\n' : '';
        var text = act + 'ССЫЛКИ НА ВИДЕО (новые сверху):\n' + (links.length ? links.slice().reverse().join('\n') : '— ещё не запрашивались') +
            (bw && bw.bps ? '\n\nСкорость канала (замер плеера): ~' + Math.round(bw.bps / 1e6) + ' Мбит/с, замеров ' + bw.n : '') +
            (rch ? '\n\nRCH: подключений ' + rch.connects + ', удачных ' + rch.ok + ', сбоев ' + rch.fails + (rch.last ? ' (' + rch.last + ')' : '') : '') +
            '\n\nВСЕ ЗАПРОСЫ К SKAZ (новые сверху):\n' +
            (diag.length ? diag.slice().reverse().map(function (d) { return d.text + (d.n > 1 ? '  ×' + d.n : ''); }).join('\n') : '— не было');
        return text;
    }
    function showDiag() {
        var text = diagText();
        var body = $('<div style="font-family:monospace;font-size:.7em;line-height:1.3;white-space:pre-wrap;word-break:break-all;padding:0 1em;max-width:100%;box-sizing:border-box"></div>').text(text);
        var ctrl = Lampa.Controller.enabled().name;
        Lampa.Modal.open({
            title: 'Запросы источников — новые сверху', html: body, size: 'large',
            onBack: function () { Lampa.Modal.close(); Lampa.Controller.toggle(ctrl); }
        });
    }

    /* Качество под скорость канала. Lampa у byskaz стартует в 2160p, а источники Skaz отдают каждое качество отдельной
     * ссылкой — без автоподстройки: на медленном канале 4K грузится долго и потом встаёт. Если известна скорость канала
     * (bs_bw — замеры AVPlay во время прошлых просмотров, не старше недели) и выбранное качество в неё не помещается,
     * стартуем в ближайшем посильном. Скорость неизвестна или её хватает — ничего не меняем.
     * Битрейты — типичные для источников Skaz (замер 2026-10: 1080p HLS ≈ 4,5–6 Мбит/с, 720p ≈ 3 Мбит/с; запас 30% на колебания канала). */
    var NOMINAL = { 2160: 16e6, 1440: 10e6, 1080: 5e6, 720: 3.5e6, 480: 1.6e6, 360: 0.9e6 };
    function qualityNum(label) {
        var t = String(label || '');
        if (/4k|uhd/i.test(t)) return 2160;
        var m = /(\d{3,4})/.exec(t);
        return m ? parseInt(m[1], 10) : 0;
    }
    function nominal(n) {
        var best = 0;
        for (var k in NOMINAL) if (n >= +k) best = Math.max(best, NOMINAL[k]);
        return best || NOMINAL[360];
    }
    function urlOf(v) { return v && typeof v === 'object' ? v.url : v; }
    /** Ключ качества для старта или '' (менять не нужно). quality — {метка: адрес}, current — выбранный адрес. */
    function pickQuality(quality, current, bps) {
        if (!quality || !bps) return '';
        var budget = bps * 0.7, cur = '', list = [];
        for (var k in quality) if (Object.prototype.hasOwnProperty.call(quality, k)) {
            var n = qualityNum(k);
            if (!n) continue;
            list.push({ k: k, n: n });
            if (urlOf(quality[k]) === current) cur = k;
        }
        if (!cur || nominal(qualityNum(cur)) <= budget) return '';
        list.sort(function (a, b) { return b.n - a.n; });
        for (var i = 0; i < list.length; i++) if (list[i].n < qualityNum(cur) && nominal(list[i].n) <= budget) return list[i].k;
        var lowest = list[list.length - 1];
        return lowest && lowest.k !== cur ? lowest.k : '';
    }
    function knownBandwidth() {
        if (lsGetFix('bs_bw_quality') === 'false') return 0;
        // v:2 — замеры с отсевом «полного буфера» (1.6.12); старые (1.6.11) могли быть занижены у MP4. Меньше 3 замеров — мало.
        try { var b = JSON.parse(lsGetFix('bs_bw') || 'null'); return b && b.v === 2 && b.n >= 3 && b.bps && Date.now() - b.at < 7 * 86400000 ? b.bps : 0; } catch (e) { return 0; }
    }
    /** Номинальный битрейт качества, которое сейчас играет (0 — не знаем). */
    function playingBitrate() {
        try {
            var d = Lampa.Player.playdata();
            if (!d || !d.quality) return 0;
            for (var q in d.quality) if (urlOf(d.quality[q]) === d.url && qualityNum(q)) return nominal(qualityNum(q));
        } catch (e) {}
        return 0;
    }
    /* Подменять адрес надо в момент запуска: Lampa сама ставит ссылку «качества по умолчанию» (video_quality_default,
     * у byskaz 2160) поверх data.url. На время этого (синхронного) вызова Storage.field отвечает выбранным
     * качеством — настройка пользователя не меняется. Пути запуска два: Player.play (из плагина) и выбор
     * в плейлисте плеера (следующая серия, в т. ч. автоматически) — он зовёт внутренний play в обход Player.play. */
    var qNoteAt = 0;
    function affordable(data, fn) {
        var undo = null;
        try {
            var bps = knownBandwidth(), P = Lampa.Player;
            if (bps && data && data.quality && typeof data.quality === 'object') {
                var cur = (P.getUrlQuality && P.getUrlQuality(data.quality, false)) || data.url;
                var k = pickQuality(data.quality, cur, bps);
                if (k) {
                    var from = '', S = Lampa.Storage, field = S.field, want = qualityNum(k);
                    for (var q in data.quality) if (urlOf(data.quality[q]) === cur) from = q;
                    data.url = urlOf(data.quality[k]);
                    S.field = function (name) { return name === 'video_quality_default' ? want : field.apply(this, arguments); };
                    undo = function () { S.field = field; };
                    var mb = Math.round(bps / 1e6);
                    linkAdd('качество ' + from + ' → ' + k + ' (канал ~' + mb + ' Мбит/с)');
                    if (Date.now() - qNoteAt > 30 * 60000) { qNoteAt = Date.now(); quiet('Включаю ' + k + ' — интернет ~' + mb + ' Мбит/с'); }
                }
            }
        } catch (e) {}
        try { return fn(); } finally { if (undo) undo(); }
    }
    /* M8: перехват, который можно поставить заново. Чужой плагин может заменить нашу обёртку своей (как Skaz с
     * TMDB.image) — тогда на 'start' плеера и смене экрана (recheck) оборачиваем то, что стоит сейчас. Плагин обычно
     * зовёт сохранённую «старую» функцию, а это наша прежняя обёртка: повторный вход в тот же перехват (busy) идёт мимо
     * нашей логики прямо к сохранённой функции — наша логика один раз, и круга нет. Метки других обёрток копируем. */
    var hookBusy = {};
    function wrapFn(T, name, mark, body, key) {
        var prev = T && T[name];
        if (typeof prev !== 'function' || prev[mark]) return false;
        var w = function () {
            if (key && hookBusy[key]) return prev.apply(this, arguments);
            if (key) hookBusy[key] = 1;
            try { return body.call(this, prev, arguments); } finally { if (key) hookBusy[key] = 0; }
        };
        for (var k in prev) if (Object.prototype.hasOwnProperty.call(prev, k)) w[k] = prev[k];
        w[mark] = true;
        T[name] = w;
        return true;
    }
    /* Серия из списка со сквозным счётом («1 сезон, 26 серия», см. bssources.js mapEp) — плееру, «Продолжить» и подписке
     * на новые серии отдаём счёт TMDB (2 сезон, 11 серия): по нему человек выбирал серию и по нему её искать снова.
     * Только когда серию под сквозным номером включили мы сами (episodeGuard, walkNext, bssources.js autoTry —
     * mappedPick): список, из которого человек выбирает серию сам, не трогаем — там номера такие, какие он видит
     * (проверка кода 2026-12-06: переводили каждый запуск плеера, и история у обычных списков сбивалась). Вместе с
     * серией переводим её плейлист и следующие серии из него (PlayerPlaylist 'select'): иначе автопереход записал бы
     * «1 сезон 27 серия». */
    var mapPlay = null;                                          // список и сезон, по которым перевели номер для плеера
    function mappedPick(comp, episode, list, row, shown) {
        try {
            var c = comp || Lampa.Activity.active().activity.component;
            if (!c) return;
            list = c.__bsList || list;
            if (!list) return;
            c.__bsMapped = { episode: episode | 0, list: list, row: row, shown: shown === undefined ? list.season | 0 : shown };
            // У Online Mod есть только строки на экране. Смена фокуса и ОК в меню качества не выбирают другую серию.
            if (row && row.parentNode) $(row.parentNode).off('hover:enter.bsMapped').on('hover:enter.bsMapped', '.selector', function () {
                var pick = c.__bsMapped;
                if (pick && pick.row && this !== pick.row && this.parentNode === pick.row.parentNode) c.__bsMapped = null;
            });
        } catch (e) {}
    }
    // Online Mod передаёт плееру «S1 / Серия 27», иногда с качеством и озвучкой, без числовых полей.
    function itemNumber(d, m) {
        if (!d) return 0;
        var season = m.shown || 1;
        if (d.episode > 0) return (d.season | 0) === season || (!d.season && !m.list.season) ? d.episode | 0 : 0;
        var title = /^S(\d+)\s*\/\s*Серия\s+(\d+)(?=$|[\s/])/i.exec(d.title || '');
        return title && +title[1] === season ? +title[2] : 0;
    }
    function trueItem(d, m) {
        var n = itemNumber(d, m);
        if (!n || d.__bsTrue || m.eps.indexOf(n) < 0) return false;
        var u = window.BSSources.unmapEp(m.movie, m.shown, m.eps, n);
        if (!u) return false;
        d.season = u.s; d.episode = u.e; d.__bsTrue = true;
        return true;
    }
    function trueEpisode(d) {
        mapPlay = null;
        try {
            var a = Lampa.Activity.active(), c = a && a.activity && a.activity.component, pick = c && c.__bsMapped;
            if (!pick) return;
            c.__bsMapped = null;
            var L = pick.list, m = { movie: a.movie, shown: pick.shown, eps: L.eps, comp: c, list: c.__bsList || L, row: pick.row }, i;
            if (!m.movie || (pick.row && !document.documentElement.contains(pick.row)) || pick.episode !== itemNumber(d, m)) return;
            if (!trueItem(d, m)) return;
            log('серия', 'в списке E' + pick.episode + ' — по TMDB S' + d.season + ' E' + d.episode);
            mapPlay = m;
            if (d.playlist && d.playlist.length) for (i = 0; i < d.playlist.length; i++) if (d.playlist[i] !== d) trueItem(d.playlist[i], m);
        } catch (e) {}
    }
    /** Следующая серия из плейлиста плеера — пока на экране источника тот же список. */
    function trueNext(item) {
        try {
            var m = mapPlay;
            if (!m || !item || item.__bsTrue) return;
            if (!onScreen(m.comp) || (m.row ? !document.documentElement.contains(m.row) : m.comp.__bsList !== m.list)) { mapPlay = null; return; }
            trueItem(item, m);
        } catch (e) {}
    }
    function hookPlay() {
        wrapFn(Lampa.Player, 'play', '__bs', function (play, args) {
            var self = this;
            // запоздалый запуск после «Назад» на заставке «Смотреть» (bssources.js) — не включаем
            try { if (window.BSSources && BSSources.stalePlay && BSSources.stalePlay()) { log('play', 'запоздалый запуск после отмены — пропущен'); stopLoading(); return; } } catch (e) {}
            noAds(args[0]);
            trueEpisode(args[0]);
            return affordable(args[0], function () { return play.apply(self, args); });
        }, 'play');
        // ТВ-каналы: ядро показывает рекламу, только если плагин дал vast_url
        wrapFn(Lampa.Player, 'iptv', '__bsAd', function (iptv, args) { noAds(args[0]); return iptv.apply(this, args); });
        // Плейлист: адрес серии бывает строкой (запуск сразу) или функцией, которая добудет его и вызовет колбэк.
        wrapFn(Lampa.PlayerPlaylist && Lampa.PlayerPlaylist.listener, 'send', '__bs', function (send, args) {
                var self = this, type = args[0], e = args[1];
                if (type !== 'select' || !e || !e.item) return send.apply(self, args);
                var item = noAds(e.item), getUrl = item.url;
                trueNext(item);
                try { nextInList(item); } catch (x) { log('next', x.message); }
                if (typeof getUrl === 'function' && !getUrl.__bs) {
                    item.url = function (cb) {
                        var me = this;
                        return getUrl.call(me, function () { var a = arguments, t = this; return affordable(item, function () { return cb.apply(t, a); }); });
                    };
                    item.url.__bs = true;
                    return send.apply(self, args);
                }
                return affordable(item, function () { return send.apply(self, args); });
        }, 'send');
    }

    /* Online Mod и другие плагины со своими балансерами (не Lampac): открывается последний балансер; пусто — «Видео не
     * найдено», и дальше сам не ищет. Пусто — сами пробуем следующий балансер (сначала те, что чаще находят), пусто во
     * всех — следующий источник (поиск по всем источникам, bssources.js). Недоступный в этой сборке балансер бросает
     * ошибку сразу — пропускаем. Автосмена выключена (bs_auto_source) — не трогаем. */
    var BAL_WAIT = 1200, BAL_WAIT_VEIL = 300;
    /** Идёт поиск «Смотреть» под заставкой (bssources.js) и на экране — источник: человек экран плагина не видит. */
    function underVeil() {
        try { return !!(window.BSSources && typeof window.BSSources.here === 'function' && window.BSSources.here()); } catch (e) { return false; }
    }
    /* Порядок — по сквозной проверке 2026-12-05 (48 названий до самого видео): Collaps 85%, Filmix 66%, CDNVideoHub 43%;
     * Kodik, HDrezka и остальные не включили ничего, а балансеров, которых в сборке плагина уже нет (lumex2, kinobase,
     * cdnmovies, zetflix), плагин «пробовал» с ошибкой скрипта — поиск под заставкой тратил на них весь срок. Под
     * заставкой берём только первые BAL_VEIL (рабочие), потом — следующий источник; без заставки — весь список. */
    var BAL_VEIL = 4;
    var BAL_ORDER = ['collaps', 'filmix', 'cdnvideohub', 'collaps-dash', 'kodik', 'lumex', 'lumex2', 'rezka2', 'kinobase', 'cdnmovies', 'zetflix', 'fancdn',
        'fancdn2', 'fanserials', 'videoseed', 'vibix', 'redheadsound', 'alloha', 'kinopub', 'animelib', 'anilibria', 'anilibria2'];
    /** Балансер name на открытом экране плагина уже пробовали (ответил «пусто» или был выбран) — поиск «Смотреть»
     *  (bssources.js nextBalancer) не берёт его второй раз: BUG-008, лишний запрос к балансеру, который только что был пуст. */
    function balTried(name) {
        try {
            var tr = Lampa.Activity.active().activity.component.__bsBalTried, k;
            name = String(name || '').toLowerCase();
            if (!tr || !name) return false;
            for (k in tr) if (tr.hasOwnProperty(k) && tr[k] && String(k).toLowerCase() === name) return true;
        } catch (e) {}
        return false;
    }
    function patchBalancers(c) {
        if (!c || c.__bsBal || typeof c.changeBalanser !== 'function' || typeof c.empty !== 'function' || typeof c.setDefaultQuality === 'function') return c;
        c.__bsBal = true;
        var tried = {}, cur = '', change = c.changeBalanser, gaveUp = false;
        c.__bsBalTried = tried;                                  // для поиска «Смотреть» (balTried)
        c.changeBalanser = function (name) { cur = name; tried[name] = true; return change.apply(this, arguments); };
        var nextBal = function (self) {
            if (!onScreen(self) || playerOpen() || lsGetFix('bs_auto_source') === 'false') return;
            if (!cur) { try { cur = String(Lampa.Storage.get('online_mod_balanser', '') || ''); } catch (e) {} tried[cur] = true; }
            for (var i = 0, n = underVeil() ? BAL_VEIL : BAL_ORDER.length; i < n; i++) {
                var b = BAL_ORDER[i];
                // балансер уже пробовал поиск под заставкой (bssources.js: вариант включился, а видео не пошло) — не по второму разу
                try { if (!tried[b] && window.BSSources && typeof window.BSSources.balTried === 'function' && window.BSSources.balTried(b)) tried[b] = true; } catch (e) {}
                if (tried[b]) continue;
                tried[b] = true;
                var was = cur;                                       // changeBalanser тут же перепишет cur на новый
                try { self.changeBalanser(b); quiet('В «' + (was || 'этом') + '» нет видео — пробую «' + b + '»'); try { if (window.BSSources && BSSources.step) BSSources.step(); } catch (x) {} return; }
                catch (e) {}                                     // этого балансера в сборке нет
            }
            if (gaveUp) return;
            gaveUp = true;
            try { if (window.BSSources && window.BSSources.giveUp) window.BSSources.giveUp(Lampa.Activity.active().component, 'empty'); } catch (e) {}
        };
        // emptyForQuery плагина сам зовёт empty — обе обёртки ставили по таймеру, и следующий балансер тут же сменялся
        // ещё одним (каждый второй пропускался без проверки): в счёт идёт только последняя просьба (seq)
        var seq = 0;
        ['empty', 'emptyForQuery'].forEach(function (m) {
            var orig = c[m];
            if (typeof orig !== 'function') return;
            c[m] = function () {
                var r = orig.apply(this, arguments), self = this, mine = ++seq;
                // под заставкой «Подбираю…» подсказку о смене балансера никто не читает — не стоим (BAL_WAIT_VEIL)
                setTimeout(function () { if (mine === seq) nextBal(self); }, underVeil() ? BAL_WAIT_VEIL : BAL_WAIT);
                return r;
            };
        });
        return c;
    }

    /** Ответ источника {accsdb, msg} — «такого фильма нет», а не «нет доступа»: в тексте — «не найдено», а слов про вход,
     *  подписку, блокировку и учётную запись («Аккаунт не найден», «Устройство не найдено», «user not found») нет. Без текста или с blocked — не знаем: считаем отказом в доступе, как раньше. */
    var NF_TEXT = /не удалось найти|не найден|ничего не нашл|не дал результат|нет результат|not found|no results/i, NF_AUTH = /авториз|войдите|вход|подписк|доступ|оплат|premium|telegram|заблокир|token|токен|аккаунт|пользовател|устройств|регистр|account|user|device|uid|логин|парол/i;
    function notFound(er) {
        if (!er || !er.accsdb || er.blocked) return false;
        var t = String(er.msg === undefined || er.msg === null ? '' : er.msg).replace(/<[^>]*>/g, ' ');
        return NF_TEXT.test(t) && !NF_AUTH.test(t);
    }

    function patch(c) {
        if (c && !c.__bsFix && typeof c.setDefaultQuality !== 'function') return patchBalancers(c);
        if (!c || c.__bsFix || typeof c.setDefaultQuality !== 'function') return c;
        c.__bsFix = true;
        var sdq = c.setDefaultQuality;
        c.setDefaultQuality = function (data) {
            if (data) {
                normQuality(data.quality);
                if (data.url && typeof data.url === 'object' && typeof data.url.url === 'string') data.url = data.url.url;
            }
            return sdq.apply(this, arguments);
        };
        /* «Повторить» до того, как пришёл список источников: у выбранного источника ещё нет адреса, и
         * requestParams падает на url.indexOf — красный экран ошибки Lampa. Ловим: через 1,5 с ещё раз
         * (список обычно успевает прийти), не вышло — перезагружаем экран источников, как сам плагин. */
        if (typeof c.find === 'function') {
            var find = c.find, findFails = 0;
            c.find = function () {
                var self = this;
                try { var r = find.apply(this, arguments); findFails = 0; return r; }
                catch (e) {
                    findFails++;
                    linkAdd('поиск источника упал: ' + (e && e.message));
                    if (findFails === 1) setTimeout(function () { if (onScreen(self)) try { self.find(); } catch (x) {} }, 1500);
                    else if (findFails === 2 && onScreen(self)) { try { Lampa.Activity.replace(); } catch (x) {} }
                }
            };
        }
        /* Skaz (onlines.js, uiOptionRow) отдаёт в проверку источников строки «Сезон/Озвучка» — объекты, а не имена
         * источников: name.toLowerCase is not a function, ошибка со стеком на весь экран. В проверку — только имена. */
        if (typeof c.probeSources === 'function') {
            var probeSources = c.probeSources;
            c.probeSources = function (names) {
                var list = names && names.filter ? names.filter(function (n) { return typeof n === 'string'; }) : [];
                if (!list.length) return;
                try { return probeSources.apply(this, [list].concat([].slice.call(arguments, 1))); }
                catch (e) { linkAdd('проверка источников упала: ' + (e && e.message)); }
            };
        }
        /* Поиск по всем источникам (bssources.js): экран сдался — нет доступа (Skaz без CUB), нет фильма, балансеры не
         * отвечают — после паузы просим следующий источник. Пауза — чтобы плагин успел сам перейти на свой следующий
         * балансер: любой новый шаг плагина (отрисовка, новая ошибка) отменяет нашу просьбу. */
        var surrender = function (self, why, delay, full) {
            var stamp = self.__bsStep = (self.__bsStep || 0) + 1;
            setTimeout(function () {
                if (self.__bsStep !== stamp || !onScreen(self) || playerOpen() || self.__bsItems > 0) return;
                // короткий срок (QUICK_MS) брали, потому что отсчёта не было, — а плагин показал его чуть позже: источники
                // у него ещё есть. Обычный путь: остаток обычного срока, под заставкой отсчёт не ждём (ревью 2.4.25)
                if (full && (countdown(self) || classicCountdown(self))) {
                    surrender(self, why, full - delay);
                    if (underVeil()) skipCountdown(self);
                    return;
                }
                var comp = '';
                try { comp = Lampa.Activity.active().component; } catch (e) {}
                try { if (window.BSSources && BSSources.giveUp) BSSources.giveUp(comp, why); } catch (e) { log('поиск', e.message); }
            }, delay);
        };
        /* Под заставкой «Подбираю, где посмотреть» (замер 2026-12-05: первый источник Z01 не ответил — список на 6,7 с
         * вместо 0,7 с). Источник плагина не ответил — Skaz и Z01 (новый вид) показывают отсчёт «через 6 с — следующий
         * источник» и только потом переключаются; человек отсчёта не видит и отменить его не может, а ждёт все 6 с на
         * каждый такой источник. Делаем то же, что сделает таймер плагина (switchSource на его же nextSource), сразу:
         * switchSource сам гасит этот таймер (uiLoading → clearInterval). Отсчёта нет вовсе (ни нового, ни
         * классического .timeout) — источники плагина кончились, сам он дальше не пойдёт: следующий плагин через
         * QUICK_MS, а не через 16 с. Без заставки и в классическом виде плагина — всё как раньше. */
        var QUICK_MS = 2500, SKIP_MS = 300;
        // ищем в разметке самого экрана плагина (render), а не «активного» экрана: источник может отказать раньше, чем
        // Lampa сделает экран активным
        var shown = function (self, sel) {
            try { if (typeof self.render === 'function' && $(self.render()).find(sel).length > 0) return true; } catch (e) {}
            try { return $('.activity--active').find(sel).length > 0; } catch (e) { return false; }
        };
        var countdown = function (self) { return shown(self, '.mo-info__timer, .skaz-note__timer'); };
        var classicCountdown = function (self) { return shown(self, '.online-empty .timeout'); };
        var skipCountdown = function (self) {
            if (typeof self.nextSource !== 'function' || typeof self.switchSource !== 'function' || !countdown(self)) return false;
            var stamp = self.__bsStep;
            setTimeout(function () {
                // новый шаг плагина, ушли с экрана, заставку сняли, видео пошло или отсчёт уже кончился — не вмешиваемся
                if (self.__bsStep !== stamp || !onScreen(self) || playerOpen() || !underVeil() || !countdown(self)) return;
                var next = '';
                try { next = self.nextSource(); } catch (e) {}
                if (!next) return;
                linkAdd('под заставкой: отсчёт плагина не ждём — сразу «' + next + '»');
                try { self.switchSource(next); } catch (e) { log('следующий источник', e.message); }
            }, SKIP_MS);
            return true;
        };
        ['noConnectToServer', 'doesNotAnswer', 'empty'].forEach(function (m) {
            if (typeof c[m] !== 'function') return;
            var orig = c[m];
            c[m] = function (er) {
                var r = orig.apply(this, arguments);
                this.__bsItems = 0;
                // «нет доступа» наверняка — только accsdb/blocked; noConnectToServer бывает и просто сбоем связи
                // (noconnect: как «нет доступа» в поиске, но 7 дней не помним)
                /* accsdb — не всегда «нет доступа» (сквозная проверка 2026-12-06): серверы Lampac (Z01, Showy, akter) тем же
                 * accsdb отвечают, когда фильма у них просто нет — {accsdb:true, msg:'Не удалось найти онлайн для сериала'}.
                 * Мы считали это отказом в доступе: источник на 7 дней уходил в конец поиска, а главным навсегда становился
                 * следующий — после одного ненайденного названия Z01 «пропадал». Такой ответ — «нет фильма» (notFound). */
                var nf = notFound(er);
                var hard = !!(er && (er.accsdb || er.blocked)) && !nf, denied = hard || (m === 'noConnectToServer' && !nf);
                var wait = denied || nf ? 2500 : m === 'empty' ? 9000 : 16000, veiled = m === 'doesNotAnswer' && !denied && !nf && underVeil();
                var full = 0;
                if (veiled && onScreen(this) && !countdown(this) && !classicCountdown(this)) { full = wait; wait = QUICK_MS; }
                surrender(this, hard ? 'denied' : nf ? 'empty' : denied ? 'noconnect' : m === 'empty' ? 'empty' : 'noanswer', wait, full);
                if (veiled) skipCountdown(this);
                return r;
            };
        });
        if (typeof c.destroy === 'function') {
            var destroy = c.destroy;
            c.destroy = function () {
                if (lastPlay && lastPlay.comp === c) lastPlay = null;
                if (auto && auto.comp === c) auto = null;
                if (mapPlay && mapPlay.comp === c) mapPlay = null;
                c.__bsMapped = null;
                cancelWalk(c);
                return destroy.apply(this, arguments);
            };
        }
        /* Плагин сам переключается, когда источник пуст, — пусть берёт проверенный рабочий и обходит мёртвые. */
        if (typeof c.nextSource === 'function') {
            var ns = c.nextSource;
            c.nextSource = function () {
                var n = ns.apply(this, arguments), P = probe();
                if (!P) return n;
                try {
                    var cur = [Lampa.Storage.get('online_balanser', ''), Lampa.Storage.get('active_balanser', '')];
                    if (auto && auto.comp === this) cur = cur.concat(auto.tried);
                    var pref = P.preferred(this, cur);
                    if (pref) return pref;
                    if (n && P.bad(P.state(n))) return P.first(this, cur) || n;
                } catch (e) {}
                return n;
            };
        }
        if (typeof c.uiDraw === 'function') {
            var draw = c.uiDraw;
            c.uiDraw = function (items, params) {
                var r = draw.apply(this, arguments);
                // список нарисован — источник не сдался (поиск по источникам ждёт; новая отрисовка отменяет просьбу)
                this.__bsStep = (this.__bsStep || 0) + 1;
                this.__bsItems = (items || []).filter(function (it) { return it && !(it.method === 'link' && it.similar); }).length;
                try { autoPick(items, params, this); } catch (e) { log('autoPick', e.message); }
                try { if (window.BSContinue) BSContinue.onDraw(items, params, this); } catch (e) { log('resume', e.message); }
                return r;
            };
        }
        /* Не та серия (владелец 2026-12-05, турецкие сериалы: «открываются другие серии», «новых сезонов нет»). Плагин
         * (Skaz, Z01) включает серию по одному номеру (lampac_continue_episode) — в том сезоне, что показал источник.
         * Нужного сезона в источнике нет (сезоны там идут иначе или новый ещё не добавлен) — плагин остаётся на своём
         * сезоне и включал серию с тем же номером из него: вместо 3 сезона 5 серии — 1 сезон 5 серия. Перед
         * отрисовкой списка сверяем сезон и серию (episodeGuard): не те — номер у плагина забираем, серию ищем у
         * других источников этого плагина (гонка bsprobe.js), не нашли — честно говорим, чего нет (episodeMissed). */
        if (typeof c.draw === 'function') {
            var drawAll = c.draw;
            var trackEnter = function (enter) {
                var select = function (it) {
                    var pick = c.__bsMapped;
                    if (pick && it && it.episode > 0 && pick.episode !== itemNumber(it, pick)) c.__bsMapped = null;
                    return enter.apply(this, arguments);
                };
                select.__bsComponent = c;
                return select;
            };
            c.draw = function (items, params) {
                var miss = null, twin = null, list = null, walk = this.__bsWant;
                try { list = listOf(items, params); } catch (e) {}
                var sig = listSig(list);
                if (list && params && typeof params.onEnter === 'function' && params.onEnter.__bsComponent !== c) params.onEnter = trackEnter(params.onEnter);
                if (walk && Date.now() - walk.at < WALK_LIFE) {
                    clearTimeout(walk.settle);
                    walk.settle = 0;
                    if (sig && sig === walk.fromList) {
                        // TMDB может дорисовать прежний балансер, а сосед — показать те же серии. Рисуем оба.
                        // Назначенный ОК принадлежит уже подтверждённому списку соседа.
                        if (!walk.enter && !previousBalancer(walk)) settleWalk(this, walk, list, items, params);
                        return drawAll.apply(this, arguments);
                    }
                    clearTimeout(walk.enter);
                    walk.enter = 0;
                } else if (walk) cancelWalk(this);
                if (this.__bsMapped && sig !== listSig(this.__bsList)) this.__bsMapped = null;
                this.__bsList = list;
                try { twin = twinGuard(this, items, params); } catch (e) { log('тёзка', e.message); }
                try { if (!twin) miss = episodeGuard(this, items, params); } catch (e) { log('серия', e.message); }
                var r = drawAll.apply(this, arguments);
                try { if (twin) twinFound(this, twin); else if (miss) episodeMissed(this, miss); } catch (e) { log('серия', e.message); }
                return r;
            };
        }
        /* Адрес списка, который плагин запросил последним (сезон и озвучка в нём уже выбраны): с него кнопка «Озвучка»
         * в плеере (bsplayer.js) берёт озвучки этой серии — один запрос вместо прохода от начала источника. */
        if (typeof c.request === 'function') {
            var request = c.request;
            c.request = function (url) {
                if (typeof url === 'string' && url) this.__bsReqUrl = url;
                return request.apply(this, arguments);
            };
        }
        if (typeof c.getFileUrl === 'function') {
            var gfu = c.getFileUrl;
            /* Плагин зовёт getFileUrl(item, cb, true) уже с флагом «RCH пробовали»: ответ {rch:true} сразу
             * превращается в «Не удалось извлечь ссылку», подключение даже не начинается. Первый вызов отдаём
             * с false — плагин подключит RCH и сам повторит запрос (этот внутренний повтор приходит с нашим же
             * обработчиком — cb.__bsCb — и идёт мимо нас). Зависнуть подключение не может — таймаут в bsrch.js. */
            c.getFileUrl = function (file, call, waiting) {
                var self = this;
                // Внутренний повтор плагина (после RCH) приходит с нашим же обработчиком — его пропускаем мимо.
                if (!file || typeof call !== 'function' || call.__bsCb) return gfu.apply(this, arguments);
                if (!file.__bsAlts && file.url && String(file.url).indexOf('/lite/rhsprem/movie') > 0 && Date.now() < rhsDownUntil) {
                    var direct = fallbacks(file.url);
                    linkAdd('HDRezka недавно не отвечала — сразу Rezka');
                    file = cloneFile(file); file.url = direct[0]; file.__bsAlts = direct.slice(1);
                }
                var t = Date.now();
                // поколение на момент выбора: отмена «Загрузки» или уход с экрана его сменят. Новый запрос его НЕ меняет:
                // плагин Skaz для плейлиста плеера ТВ спрашивает ссылки всех серий сразу — включённая не должна отброситься
                var gen = selGen;
                if (file.url) linkAdd('→ ' + shortUrl(file.url));
                /* HDRezka-премиум, когда сломана, не отказывает, а молчит до таймаута Lampa (20 с, замер на эмуляторе
                 * 2026-10-11). Не ждём: через HEDGE_MS параллельно спрашиваем Rezka, берём ответ, пришедший первым. */
                var hedge = null, hedged = false, settled = false, pending = 1;
                var finish = function (json, extra) {
                    if (settled) return;
                    if (!(json && json.url) && --pending > 0) return;   // другой запрос ещё может ответить
                    settled = true; if (hedge) clearTimeout(hedge);
                    // отменили, ушли с экрана или выбрали другую серию — поздний ответ старого выбора не запускаем
                    if (gen !== selGen) {
                        log('поздний ответ прежнего выбора — пропускаю', shortUrl(file.url || ''));
                        // плагин ждал этот ответ, чтобы убрать «Загрузку»: не дождётся — убираем сами (только слой того выбора)
                        stopLoading(gen);
                        return;
                    }
                    call(json, extra);
                };
                if (!file.__bsRetry && file.url && String(file.url).indexOf('/lite/rhsprem/movie') > 0) {
                    hedge = setTimeout(function () {
                        hedge = null;
                        if (settled || gen !== selGen || Date.now() - lastCancel < 3000) return;
                        var alts = fallbacks(file.url);
                        if (!alts.length) return;
                        rhsDown(); pending++; hedged = true;
                        linkAdd('HDRezka молчит ' + HEDGE_MS / 1000 + ' с — параллельно Rezka');
                        var f3 = cloneFile(file); f3.url = alts[0]; f3.__bsAlts = alts.slice(1); f3.__bsRetry = true;
                        self.getFileUrl(f3, finish, waiting);
                    }, HEDGE_MS);
                }
                var cb = function (json, extra) {
                    if (file.url) linkAdd('← ' + (Date.now() - t) + 'мс ' + linkResult(json));
                    if (settled) return;
                    if (json && json.url) remember(self, file);
                    if (pending > 1 && !(json && json.url)) return finish(json, extra);   // запасной уже в пути
                    if (hedge) { clearTimeout(hedge); hedge = null; }
                    if (!json && !hedged && file.url && Date.now() - lastCancel > 3000) {
                        if (String(file.url).indexOf('/lite/rhsprem/movie') > 0) rhsDown();
                        var alts = file.__bsAlts || fallbacks(file.url);
                        if (alts.length) {
                            linkAdd('повтор через ' + alts[0].replace(/^https?:\/\/([^/]+)\/lite\/([a-z0-9]+).*/i, '$1 ($2)'));
                            var f2 = cloneFile(file);
                            f2.url = alts[0]; f2.__bsAlts = alts.slice(1); f2.__bsRetry = true;
                            return self.getFileUrl(f2, finish, waiting);
                        }
                    }
                    finish(json, extra);
                };
                cb.__bsCb = true;
                return gfu.call(this, file, cb, file.__bsRetry ? waiting : false);
            };
        }
        return c;
    }

    // «Назад» на «Загрузке» — человек сам отменил; повтор через другой сервер тогда не нужен
    var lastCancel = 0;
    /* Поколение выбора: растёт при отмене «Загрузки» и при уходе с экрана (не при новом запросе — см. выше).
     * Поздний ответ прежнего выбора (медленный запрос, запасной Rezka) не запускает старое видео. */
    var selGen = 0;
    function dropSelection() { selGen++; }
    /* Второй Loading.start без stop: Lampa заводит новый слой «Загрузка», а прежний (уже на экране) теряет — stop убирает
     * только последний, прежний висит навсегда, в том числе поверх фильма, и пульт остаётся у слоя загрузки. Так было при
     * параллельном запросе Rezka (HDRezka молчит 6 с — второй getFileUrl плагина, ТВ 2026-10-11). Перед новым start
     * убираем прежний слой. */
    var loadingOn = false, loadGen = -1, slowTimer = null, SLOW_MS = 5000;
    /* Убрать «Загрузку», если она на экране (gen — только если её поставили при этом поколении выбора). Lampa.Loading.stop
     * без слоя нельзя: он переключает пульт на запомненный при start контроллер. true — убрали. */
    function stopLoading(gen) {
        if (!loadingOn || (gen !== undefined && gen !== loadGen)) return false;
        try { Lampa.Loading.stop(); } catch (e) { loadingOn = false; }
        return true;
    }
    /* Источник молчит дольше 5 с — под «Загрузка» подсказка, что это ждём источник и как отменить: пульт на это время у
     * слоя загрузки (стрелки и «Назад» отменяют, OK — нет), и казалось, что ТВ завис. */
    function slowHint() {
        try {
            var tv = Lampa.Platform && Lampa.Platform.tv && Lampa.Platform.tv();
            var how = tv ? 'Назад — отменить' : 'нажмите, чтобы отменить';
            var box = $('.loading-layer .loading-layer__text').last();
            if (!box.length || box.find('.bs-load-hint').length) return;
            box.append($('<span class="bs-load-hint"></span>').text('Источник отвечает долго · ' + how));
        } catch (e) {}
    }
    var rawStop = null;     // stop до наших обёрток: им снимаем потерянный прежний слой, как раньше
    function hookLoading() {
        var L = Lampa.Loading;
        if (!rawStop && L && typeof L.stop === 'function') rawStop = L.stop;
        wrapFn(L, 'start', '__bs', function (st, a) {
            var args = [].slice.call(a), onCancel = args[0];
            if (typeof onCancel === 'function') args[0] = function () { lastCancel = Date.now(); dropSelection(); return onCancel.apply(this, arguments); };
            if (loadingOn) { try { rawStop.call(L); } catch (e) {} }
            loadingOn = true; loadGen = selGen;
            clearTimeout(slowTimer);
            slowTimer = setTimeout(function () { if (loadingOn) slowHint(); }, SLOW_MS);
            return st.apply(this, args);
        }, 'loadStart');
        wrapFn(L, 'stop', '__bsStop', function (sp, args) { loadingOn = false; clearTimeout(slowTimer); return sp.apply(this, args); });
    }

    /* ---------- источник текущего видео и автоподбор рабочего ----------
     * Что играет — запоминаем при выдаче ссылки (компонент, сезон, серия, имя источника). Сторож плеера, когда видео
     * так и не пошло, зовёт autoNext(): следующий источник плагина (nextSource — его же рейтинг), переключение
     * (switchSource), а когда новый источник нарисует список (uiDraw) — сами выбираем ту же серию (или фильм). Не больше
     * AUTO_MAX источников подряд; найти серию не удалось — оставляем список и подсказываем. */
    var lastPlay = null, auto = null, AUTO_MAX = 3;
    function log(a, b) { try { console.log('BS fix', a, b || ''); } catch (e) {} }
    function esc(t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
    /* Простой текст: BSSkaz.toast экранирует сам (имена источников приходят с чужих серверов), запасной путь — здесь. */
    function quiet(t) {
        try { if (window.BSSkaz && BSSkaz.toast) return BSSkaz.toast(t, 6000); } catch (e) {}
        try { Lampa.Noty.show(esc(t)); } catch (e) {}
    }

    function sourceName() {
        try {
            // кнопка «Источник» на панели плагина (data-skaz-focus=source); --active у неё — только пока открыто меню
            var t = ($('.activity--active .skaz-chip[data-skaz-focus="source"] .skaz-chip__label').last().text() || $('.skaz-chip[data-skaz-focus="source"] .skaz-chip__label').last().text()).replace(/\s+/g, ' ').replace(/^\s|\s$/g, '');
            if (t) return t;
        } catch (e) {}
        try { return String(Lampa.Storage.get('online_balanser', '') || ''); } catch (e) { return ''; }
    }

    function onScreen(c) {
        try { return Lampa.Activity.active().activity.component === c; } catch (e) { return false; }
    }

    function remember(comp, file) {
        lastPlay = { comp: comp, season: file.season, episode: file.episode, text: file.text || file.title || '',
            voice: typeof file.voice_name === 'string' ? file.voice_name : typeof file.translate === 'string' ? file.translate : '',   // «Озвучка» в плеере (bsplayer.js)
            name: sourceName(), balanser: (function () { try { return Lampa.Storage.get('online_balanser', ''); } catch (e) { return ''; } })(),
            time: Date.now(), bound: false };
    }

    /* Следующая серия из плейлиста плеера (автопереход или кнопка «Следующая»). Источник тот же, что у прошлой серии, —
     * «что играет» переносим на неё (иначе через 90 с после первой серии current() пуст: сторож не может сменить
     * источник в плеере и пишет «выберите другой»). У плеера ТВ (не встроенного) плагин Skaz кладёт в плейлист ссылки
     * всех серий сразу, при запуске первой, — к третьей-четвёртой серии ссылка бывает уже просрочена (fromList): тогда
     * свежую ссылку можно взять и у того же источника (findInPlayer его не исключает). Ссылку-функцию плагин добудет
     * сам через getFileUrl — там remember() перезапишет всё сам. */
    function nextInList(item) {
        if (!lastPlay || !item || (!item.season && !item.episode)) return;
        lastPlay.season = item.season; lastPlay.episode = item.episode;
        lastPlay.text = item.title || lastPlay.text;
        lastPlay.time = Date.now(); lastPlay.bound = false;
        lastPlay.fromList = typeof item.url === 'string';
    }
    /* «Что играет» действительно только для видео, плеер которого стартовал сразу после выдачи ссылки
     * (bound при 'start' плеера; до него — 90 с свежести). Иначе чужое видео, не запустившееся через час,
     * переключило бы источник у прошлого сериала. После закрытия плеера остаётся до следующего старта. */
    function onPlayerStart() {
        if (lastPlay) lastPlay.bound = Date.now() - lastPlay.time < 90000;
    }
    function current() {
        return lastPlay && (lastPlay.bound || Date.now() - lastPlay.time < 90000) ? lastPlay : null;
    }
    /** Видео реально пошло — подбор закончен. Зовёт сторож плеера. */
    /* Видео этого фильма уже шло (сторож: первая картинка) — в другой плагин его не уводим: поток встал посреди
     * просмотра — «выберите вручную», а не чужой экран без места, где остановились. 3 часа на фильм. */
    var watched = { id: 0, at: 0 };
    function movieNow() { try { var a = Lampa.Activity.active(); return (a.movie || a.card || {}).id || 0; } catch (e) { return 0; } }
    function played() { auto = null; watched = { id: movieNow(), at: Date.now() }; }
    /* Сторож зовёт played() на первой картинке, а длина видео тогда ещё не известна: «подделку» (заглушка короче фильма)
     * заставка признаёт позже (bssources.js). Такое «пошло» не считается — иначе следующий плагин, если и он не
     * сработает, упрётся в отметку и поиск встанет на 3 часа. */
    function unplayed() { watched = { id: 0, at: 0 }; }

    function autoNext() {
        if (lsGetFix('bs_auto_source') === 'false') return false;
        var lp = current(), c = lp && lp.comp;
        if (!c || typeof c.nextSource !== 'function' || typeof c.switchSource !== 'function' || !onScreen(c)) return false;
        if (!auto || auto.comp !== c || auto.season !== lp.season || auto.episode !== lp.episode)
            auto = { comp: c, tried: [], switches: 0, season: lp.season, episode: lp.episode };
        if (lp.balanser && auto.tried.indexOf(lp.balanser) < 0) auto.tried.push(lp.balanser);
        var P = probe();
        try { if (P) P.remember(lp.balanser, 'failed'); } catch (e) {}
        if (auto.switches >= AUTO_MAX) return giveUpAuto();
        var from = lp.name || lp.balanser;
        /* Гонка: та же серия у нескольких источников сразу, в фоне (bsprobe.js) — к первому, у кого поток жив. */
        if (P && typeof c.requestParams === 'function') {
            var voice = '';
            try { voice = (c.getChoice() || {}).voice_name || ''; } catch (e) {}
            var a = auto;
            a.racing = true;
            quiet('«' + from + '» не работает — ищу другой источник');
            P.race(c, a.tried.concat([lp.balanser]), { season: lp.season | 0, episode: lp.episode | 0, voice: voice }, function (win, results) {
                a.racing = false;
                if (auto !== a || !onScreen(c) || playerOpen()) return;          // ушли с экрана или уже смотрят другое
                results.forEach(function (r) { if (P.bad(r.verdict) && a.tried.indexOf(r.name) < 0) a.tried.push(r.name); });
                var next = win ? win.name : '';
                if (!next) { try { next = c.nextSource(); } catch (e) {} }
                switchTo(c, lp, next, win ? (win.verdict === 'ok' ? 'поток проверен' : 'ссылка есть') : 'пробую', win && win.title);
            });
            return true;
        }
        var nx = '';
        try { nx = c.nextSource(); } catch (e) {}
        quiet('«' + from + '» не работает — ищу другой источник');
        return switchTo(c, lp, nx, '');
    }

    function playerOpen() { try { return !!Lampa.Player.opened(); } catch (e) { return false; } }
    /* Свои источники плагина кончились: следующий плагин (Z01 → Online Mod → Lordfilm → Showy, bssources.js), а не
     * «выберите вручную». Плеер открыт — ждём, пока закроют (сторож закрывает сам). Плагинов не осталось — подсказка. */
    function giveUpAuto() {
        auto = null;
        if (!playerOpen() && otherPlugin('noanswer')) return true;
        quiet('Рабочий источник не найден — выберите вручную');
        return false;
    }
    function otherPlugin(why) {
        if (watched.id && watched.id == movieNow() && Date.now() - watched.at < 3 * 3600000) return false;
        try { return !!(window.BSSources && BSSources.fallback && lsGetFix('bs_auto_source') !== 'false' && BSSources.fallback(why)); }
        catch (e) { log('другой плагин', e.message); return false; }
    }

    /* Новый источник должен открыться на том же сезоне. У плагина для этого своя «память сезона»
     * (seasonMemory — номер сезона, z01_season_last): при открытии любого источника он выбирает сезон с этим
     * номером. Озвучку переносим, как сам плагин при смене источника (voice_name). */
    function prepSwitch(c, season, next) {
        try { if (season && typeof c.seasonMemory === 'function') c.seasonMemory(season); } catch (e) { log('season', e.message); }
        try {
            if (typeof c.getChoice === 'function' && typeof c.saveChoice === 'function') {
                var from = c.getChoice(), to = c.getChoice(next);
                if (from && from.voice_name && !to.voice_name) { to.voice_name = from.voice_name; c.saveChoice(to, next); }
            }
        } catch (e) { log('voice', e.message); }
    }

    function switchTo(c, lp, next, why, title) {
        if (!auto || auto.comp !== c) return false;
        if (!next || auto.tried.indexOf(next) >= 0) return giveUpAuto();
        auto.tried.push(next);
        auto.switches++;
        auto.target = next;
        auto.waiting = Date.now();
        if (why) quiet('Переключаю на «' + (title || next) + '» — ' + why);
        prepSwitch(c, auto.season, next);
        setTimeout(function () {
            if (!auto || auto.comp !== c || !onScreen(c)) return;   // человек ушёл с экрана — не переключаем
            try { c.switchSource(next); } catch (e) { auto = null; }
        }, 500);
        return true;
    }

    /* ---------- следующий сезон (bswatch.js, после последней серии сезона) ----------
     * Плеер уже закрыт, на экране список серий плагина. Есть этот сезон в списке сезонов источника — переключаем сезон
     * так же, как пульт (uiSwitch), и просим плагин сразу включить первую серию (lampac_continue_episode в объекте
     * экрана — как «Продолжить» у плагина). Нет — гонка других источников за первой серией этого сезона (bsprobe.js),
     * у победителя — тот же сезон и озвучка (prepSwitch). Не нашли — память сезона плагина возвращаем на прежний.
     * cb({name, title, same}) | cb(null). false — сделать нельзя (нет экрана плагина или его функций). */
    function nextSeason(season, from, cb, episode) {
        var lp = current(), c = lp && lp.comp, obj = null;
        episode = episode > 0 ? episode : 1;
        if (!c || !onScreen(c) || typeof c.seasonMemory !== 'function') return false;
        try { obj = Lampa.Activity.active(); } catch (e) {}
        c.seasonMemory(season);
        // следующая серия того же сезона: в этом источнике её нет (иначе плеер включил бы её сам) — только другие
        var idx = season === from ? -1 : typeof c.seasonIndexByMemory === 'function' ? c.seasonIndexByMemory() : -1;
        if (idx >= 0 && typeof c.uiSwitch === 'function') {
            if (obj) obj.lampac_continue_episode = episode;
            log('сезон ' + season + ' — в том же источнике', lp.balanser);
            try { c.uiSwitch('season', idx); } catch (e) { log('сезон', e.message); }
            cb({ name: lp.balanser, title: lp.name || lp.balanser, same: true });
            return true;
        }
        var P = probe();
        if (!P || typeof c.requestParams !== 'function' || typeof c.switchSource !== 'function') { if (from) c.seasonMemory(from); return false; }
        var voice = '';
        try { voice = (c.getChoice() || {}).voice_name || ''; } catch (e) {}
        quiet('В «' + (lp.name || lp.balanser) + '» ' + (season === from ? 'серии ' + episode : 'сезона ' + season) + ' нет — ищу в других источниках…');
        P.race(c, [lp.balanser], { season: season, episode: episode, voice: voice }, function (win) {
            if (!win || !onScreen(c) || playerOpen()) { if (from) c.seasonMemory(from); return cb(null); }
            prepSwitch(c, season, win.name);
            if (obj) obj.lampac_continue_episode = episode;
            log('сезон ' + season + ' — в другом источнике', win.name);
            setTimeout(function () { try { c.switchSource(win.name); } catch (e) { log('сезон', e.message); } }, 300);
            cb({ name: win.name, title: win.title || win.name, same: false });
        });
        return true;
    }

    /* ---------- серия в других источниках (bswatch.js, пока идёт последняя серия списка) ----------
     * TMDB говорит «ещё не вышла», а с озвучкой она уже есть: источники и есть правда о том, что вышло. Тихая гонка
     * за серией (season, episode) без переключения: cb({name, title}) | cb(null). Тот же сезон — без текущего источника
     * (в его списке её нет). false — проверить нельзя. */
    function findEpisode(season, episode, cb) {
        var lp = current(), c = lp && lp.comp, P = probe();
        if (!c || !P || typeof c.requestParams !== 'function') return false;
        var voice = '';
        try { voice = (c.getChoice() || {}).voice_name || ''; } catch (e) {}
        P.race(c, season === (lp.season | 0) ? [lp.balanser] : [], { season: season, episode: episode, voice: voice, peek: true }, function (win) {
            cb(win ? { name: win.name, title: win.title || win.name } : null);
        });
        return true;
    }

    /* ---------- смена источника не выходя из плеера ----------
     * Сторож плеера (playerguard.js): видео не пошло или встало насовсем — findInPlayer() в фоне ищет ту же серию у
     * других источников (гонка bsprobe.js) и отдаёт ссылку на проверенный поток; сторож подменяет поток в открытом
     * плеере (как смену качества) и пишет, на какой источник переключил. Список под плеером (плагин) переключаем на
     * этот источник, когда человек выйдет из плеера: переключать его при открытом плеере нельзя — плагин перерисует
     * экран и заберёт пульт у плеера. cb({name, title, url, verdict}) | cb(null) — рабочего нет. false — искать не
     * можем (выключено, нет проверки источников, это не онлайн-источник): тогда по-старому, через закрытие плеера. */
    var inPlayer = null;   // {comp, name, season}: на что переключить список после выхода из плеера
    function findInPlayer(cb) {
        if (lsGetFix('bs_auto_source') === 'false') return false;
        var P = probe(), lp = current(), c = lp && lp.comp;
        if (!P || !c || typeof c.requestParams !== 'function' || typeof c.switchSource !== 'function' || !onScreen(c)) return false;
        if (!auto || auto.comp !== c || auto.season !== lp.season || auto.episode !== lp.episode)
            auto = { comp: c, tried: [], switches: 0, season: lp.season, episode: lp.episode };
        // ссылка из плейлиста (могла просрочиться) — сам источник не виноват: свежую ссылку можно взять и у него
        var stale = !!lp.fromList;
        lp.fromList = false;
        if (!stale) {
            if (lp.balanser && auto.tried.indexOf(lp.balanser) < 0) auto.tried.push(lp.balanser);
            try { P.remember(lp.balanser, 'failed'); } catch (e) {}
        }
        if (auto.switches >= AUTO_MAX) { auto = null; cb(null); return true; }
        var voice = '', a = auto;
        try { voice = (c.getChoice() || {}).voice_name || ''; } catch (e) {}
        a.racing = true;
        P.race(c, a.tried.slice(), { season: lp.season | 0, episode: lp.episode | 0, voice: voice }, function (win, results) {
            a.racing = false;
            if (auto !== a || !playerOpen()) return;                          // плеер закрыли, пока искали
            results.forEach(function (r) { if (P.bad(r.verdict) && a.tried.indexOf(r.name) < 0) a.tried.push(r.name); });
            if (!win || !win.url || a.tried.indexOf(win.name) >= 0) { auto = null; return cb(null); }
            a.tried.push(win.name);
            a.switches++;
            // дальше «что играет» — новый источник: его и пометим упавшим, если и он не пойдёт
            lp.balanser = win.name; lp.name = win.title || win.name; lp.time = Date.now(); lp.bound = true;
            inPlayer = { comp: c, name: win.name, season: a.season };
            log('в плеере', win.name + ' ' + win.verdict);
            cb({ name: win.name, title: win.title || win.name, url: win.url, verdict: win.verdict });
        });
        return true;
    }
    /** Вышли из плеера после смены источника в нём — список под плеером тоже на рабочий источник (серию не включаем). */
    function afterPlayer() {
        mapPlay = null;
        try { Lampa.Activity.active().activity.component.__bsMapped = null; } catch (e) {}
        var p = inPlayer;
        inPlayer = null;
        if (!p || !onScreen(p.comp)) return;
        if (auto && auto.comp === p.comp) auto.waiting = 0;              // autoPick не должен снова включить серию
        prepSwitch(p.comp, p.season, p.name);
        setTimeout(function () {
            try { if (onScreen(p.comp) && !playerOpen() && Lampa.Storage.get('online_balanser', '') !== p.name) p.comp.switchSource(p.name); }
            catch (e) { log('после плеера', e.message); }
        }, 600);
    }

    function autoPick(items, params, comp) {
        if (!auto || !auto.waiting || Date.now() - auto.waiting > 90000) return;
        // только тот экран и тот источник, на который переключились сами (не другой фильм, не ручной выбор)
        if (comp && auto.comp !== comp) return;
        try { if (auto.target && Lampa.Storage.get('online_balanser', '') !== auto.target) return; } catch (e) {}
        if (!params || typeof params.onEnter !== 'function' || !items || !items.length) return;
        var playable = items.filter(function (it) { return it && it.method !== 'link'; });
        try { if (window.BSProbe && BSProbe.prefer2D) playable = BSProbe.prefer2D(playable); } catch (e) {}   // 3D — только вручную
        var hit = null;
        if (auto.episode) {
            hit = playable.filter(function (it) { return it.episode == auto.episode && (!auto.season || !it.season || it.season == auto.season); })[0];
        } else hit = playable[0];
        if (!hit) {
            if (playable.length) { auto.waiting = 0; quiet('Переключился на «' + sourceName() + '» — выберите серию'); }
            return;
        }
        auto.waiting = 0;
        setTimeout(function () { try { params.onEnter(hit, $('<div></div>')); } catch (e) { log('onEnter', e.message); } }, 400);
    }

    /* ---------- та ли серия в списке источника (см. patch: c.draw) ---------- */
    /** Какую серию плагин сейчас включит сам: {s, e, obj} или null. Сезон — выбранный в «Стриме» (BSStream._state.ep),
     *  иначе память сезона плагина (с ней он и открывал список). */
    function wantedEpisode(comp) {
        var a = null;
        try { a = Lampa.Activity.active(); } catch (e) {}
        if (!a || !a.activity || a.activity.component !== comp || !a.movie) return null;
        var ep = parseInt(a.lampac_continue_episode, 10) || 0, s = 0;
        if (!(ep > 0)) return null;
        try { var w = window.BSStream && BSStream._state && BSStream._state.ep; if (w && w.id == a.movie.id && w.e == ep) s = parseInt(w.s, 10) || 0; } catch (e) {}
        if (!s) { try { s = typeof comp.seasonMemory === 'function' ? parseInt(comp.seasonMemory(), 10) || 0 : 0; } catch (e) {} }
        return s > 0 ? { s: s, e: ep, obj: a } : null;
    }
    /** Список серий (items) перед отрисовкой: нужной серии нужного сезона в нём нет — номер у плагина забираем (чужую
     *  серию не включит) и говорим, чего нет: {s, e, hasSeason, last, obj}. Всё на месте, папки, «похожие», фильм — null. */
    function episodeGuard(comp, items, params) {
        if (!items || !items.length || (params && params.similars)) return null;
        // walk — серию ищем сами у соседнего балансера (walkNext): включаем её тоже сами, номер плагину не отдаём
        var walk = comp.__bsWant && Date.now() - comp.__bsWant.at < WALK_LIFE ? comp.__bsWant : null;
        if (walk && previousBalancer(walk)) return null;
        var w = walk ? { s: walk.s, e: walk.e, obj: walk.obj } : wantedEpisode(comp);
        if (!w) return null;
        var eps = episodeItems(items);
        if (!eps.length) return null;                            // папки сезонов и озвучек — серий ещё нет
        // сезон в списке не назван — считаем нужным (как было); у соседнего балансера (walk) — только если нужен первый
        var shown = parseInt(eps[0].season, 10) || 0, hasSeason = shown ? shown === w.s : !walk || w.s === 1, last = 0, lastItem = null, i;
        if (!shown && !walk) shown = w.s;
        var take = function (it, n) {
            if (walk) enterSoon(comp, walk, it, params, n, shown);
            else if (n) { mappedPick(comp, n, null, null, shown); w.obj.lampac_continue_episode = n; }
            return null;
        };
        for (i = 0; i < eps.length; i++) {
            var n = parseInt(eps[i].episode, 10);
            if (n > last) { last = n; lastItem = eps[i]; }
        }
        /* Сквозной номер (bssources.js mapEp): в источнике один сезон на весь сериал, серии идут подряд с начала («1 сезон»,
         * серии 1–26 при 15 сериях 1-го сезона по TMDB) — нужная серия стоит под номером «серий в прежних сезонах + её
         * номер». Есть такая в списке — включаем её; нет — последняя вышедшая считается в счёте нужного сезона. */
        var mp = null, nums = [], mapped = false;
        for (i = 0; i < eps.length; i++) nums.push(parseInt(eps[i].episode, 10) || 0);
        try { if (window.BSSources && typeof BSSources.mapEp === 'function') mp = BSSources.mapEp(w.obj.movie, w.s, w.e, shown, nums); } catch (e) { log('серия', e.message); }
        if (mp && mp.off > 0 && mp.ep > 0) {
            log('серия', 'S' + w.s + ' E' + w.e + ' — в списке под сквозным номером ' + mp.ep);
            for (i = 0; i < eps.length; i++) if (parseInt(eps[i].episode, 10) === mp.ep) return take(eps[i], mp.ep);
        }
        if (mp && mp.off > 0 && mp.last > 0) {
            hasSeason = true; last = mp.last; lastItem = null; mapped = true;
            for (i = 0; i < eps.length; i++) if (parseInt(eps[i].episode, 10) === mp.off + mp.last) lastItem = eps[i];
        } else if (hasSeason) {
            for (i = 0; i < eps.length; i++) if (parseInt(eps[i].episode, 10) === w.e) return take(eps[i], 0);
        }
        if (walk) cancelWalk(comp);
        try { delete w.obj.lampac_continue_episode; } catch (e) { w.obj.lampac_continue_episode = 0; }
        log('серия', 'S' + w.s + ' E' + w.e + ' — в списке ' + (hasSeason ? 'серии до ' + last : 'сезон ' + shown));
        return { s: w.s, e: w.e, hasSeason: hasSeason, shown: shown, last: last, obj: w.obj, mapped: mapped,
            lastItem: hasSeason ? lastItem : null, enter: params && typeof params.onEnter === 'function' ? params.onEnter : null };
    }
    /** Сами включаем пункт списка плагина — когда он дорисует список (как autoPick). */
    function enterSoon(comp, walk, it, params, mapped, shown) {
        if (!params || typeof params.onEnter !== 'function') return;
        clearTimeout(walk.switchTimer);
        walk.enter = setTimeout(function () {
            if (comp.__bsWant !== walk) return;
            cancelWalk(comp);
            if (!onScreen(comp) || playerOpen()) return;
            try { if (mapped) mappedPick(comp, mapped, null, null, shown); params.onEnter(it, $('<div></div>')); } catch (e) { log('серия', e.message); }
        }, 400);
    }
    /** Настоящий список серий плагина: {season, eps: [номера]} или null (папки, «похожие», фильм). Плагины Lampac
     *  дорисовывают на экране серии из TMDB, которых в источнике нет, — по экрану настоящие от них не отличить. */
    function listOf(items, params) {
        if (!items || !items.length || (params && params.similars)) return null;
        var eps = episodeItems(items), nums = [], i;
        if (!eps.length) return null;
        for (i = 0; i < eps.length; i++) nums.push(parseInt(eps[i].episode, 10));
        return { season: parseInt(eps[0].season, 10) || 0, eps: nums, method: eps[0].method || '' };
    }
    // У HDVB и Filmix бывают одни и те же номера, но у одного пункты запрашивают ссылку (call), у другого играют сразу (play).
    function listSig(list) { return list ? list.season + ':' + list.method + ':' + list.eps.join() : ''; }
    /** Список серий, который плагин нарисовал на открытом сейчас экране (для bssources.js autoTry). */
    function listed() {
        try { var c = Lampa.Activity.active().activity.component; return (c && c.__bsList) || null; } catch (e) { return null; }
    }
    /* Сезона в выбранном балансере нет, а гонки по источникам у плагина нет (Z01: список балансеров он держит у себя) —
     * идём по его же очереди (nextSource): у соседнего балансера сезон может быть или серии идут сквозным номером
     * (замер 2026-12-06: Z01/VeoVeo — 1 сезон, 7 серий; Z01/LordFilm — серии 1–26). Не больше WALK_MAX на серию.
     * Балансер за WALK_WAIT не показал списка (пуст, не отвечает) — не ждём его весь срок шага: следующий или итог.
     * Серию у соседа включаем сами (comp.__bsWant → episodeGuard → enterSoon), номер плагину не отдаём: прежний список он
     * дорисовывает позже (ждёт серии TMDB) и включил бы серию с этим номером из него. */
    var WALK_MAX = 3, WALK_WAIT = 7000, WALK_SETTLE = 1200, WALK_LIFE = 30000;
    // Плагин может сам выбрать другого соседа после ошибки. Ждём только пока он на прежнем балансере.
    function previousBalancer(walk) {
        try { return walk.from && walk.from === String(Lampa.Storage.get('online_balanser', '') || ''); } catch (e) { return false; }
    }
    function settleWalk(comp, walk, list, items, params) {
        walk.settle = setTimeout(function () {
            walk.settle = 0;
            if (comp.__bsWant !== walk || Date.now() - walk.at >= WALK_LIFE || !onScreen(comp) || playerOpen()) return;
            comp.__bsList = list;
            try {
                var miss = episodeGuard(comp, items, params);
                if (miss) episodeMissed(comp, miss, true);
            } catch (e) { log('серия', e.message); }
        }, WALK_SETTLE);
    }
    /** Человек нажал кнопку пульта, пока мы ждём список соседнего балансера, — он выбирает сам: серию за него не включаем. */
    var walkKeysOn = false;
    function cancelWalk(c) {
        var w = c.__bsWant;
        if (!w) return;
        clearTimeout(w.enter);
        clearTimeout(w.settle);
        clearTimeout(w.switchTimer);
        clearTimeout(w.watchdog);
        c.__bsWant = null;
    }
    function walkKeys() {
        if (walkKeysOn) return;
        try {
            Lampa.Keypad.listener.follow('keydown', function () {
                try { var c = Lampa.Activity.active().activity.component; if (c) cancelWalk(c); } catch (e) {}
            });
            walkKeysOn = true;
        } catch (e) {}
    }
    function walkNext(comp, m) {
        if (m.hasSeason || lsGetFix('bs_auto_source') === 'false' || typeof comp.nextSource !== 'function' || typeof comp.switchSource !== 'function') return false;
        var key = m.s + ':' + m.e, wk = comp.__bsWalk, n = '', cur = '';
        try { cur = String(Lampa.Storage.get('online_balanser', '') || ''); } catch (e) {}
        if (!wk || wk.key !== key) wk = comp.__bsWalk = { key: key, seen: [] };
        if (cur && wk.seen.indexOf(cur) < 0) wk.seen.push(cur);
        if (wk.seen.length > WALK_MAX) return false;
        try { n = String(comp.nextSource() || ''); } catch (e) { n = ''; }
        if (!n || wk.seen.indexOf(n) >= 0) return false;
        wk.seen.push(n);
        prepSwitch(comp, m.s, n);
        var want = comp.__bsWant = { s: m.s, e: m.e, obj: m.obj, at: Date.now(), bal: n, from: cur, fromList: listSig(comp.__bsList) };
        walkKeys();
        log('серия S' + m.s + ' E' + m.e + ' — смотрю в соседнем балансере', n);
        if (!underVeil()) quiet('В «' + (sourceName() || cur) + '» сезона ' + m.s + ' нет — смотрю в соседнем источнике…');
        try { if (window.BSSources && BSSources.step) BSSources.step(); } catch (e) {}
        // поиск под заставкой помнит, чего не было (если балансер ответит ошибкой, итог всё равно скажет про сезон)
        try { if (window.BSSources && typeof BSSources.missSeen === 'function') BSSources.missSeen(Lampa.Activity.active().component, { s: m.s, e: m.e, hasSeason: false, last: m.last }); } catch (e) {}
        want.switchTimer = setTimeout(function () { try { if (comp.__bsWant === want && onScreen(comp) && !playerOpen()) comp.switchSource(n); } catch (e) { log('серия', e.message); } }, 300);
        // сосед за срок не показал серий (пуст, не отвечает, одни папки) — want ещё наш: следующий или итог с сообщением.
        // Если список появился перед самым тайм-аутом, даём его проверке или назначенному ОК отработать.
        want.watchdog = setTimeout(function check() {
            if (comp.__bsWant !== want || !onScreen(comp) || playerOpen()) return;
            if ((want.enter || want.settle) && Date.now() - want.at < WALK_LIFE) { want.watchdog = setTimeout(check, 400); return; }
            log('серия: балансер не показал серий', n);
            cancelWalk(comp);
            comp.__bsMissKey = key;
            episodeMissed(comp, m);
        }, 300 + WALK_WAIT);
        return true;
    }
    /** Серии в списке (не папки сезонов и озвучек, не «похожие»). */
    function episodeItems(items) {
        return (items || []).filter(function (it) { return it && it.method !== 'link' && !it.similar && parseInt(it.episode, 10) > 0; });
    }
    /* Тёзка (bssources.js twinLook): у карточки есть другой сериал с тем же названием и годом, и источник, что ищет по
     * названию, отдал его (серий в сезоне — как у тёзки, а не как у нашего). Серию оттуда сами не включаем. */
    function twinGuard(comp, items, params) {
        var S = window.BSSources, a = null;
        if (!items || !items.length || (params && params.similars) || !S || typeof S.twinList !== 'function') return null;
        try { a = Lampa.Activity.active(); } catch (e) {}
        if (!a || !a.activity || a.activity.component !== comp || !a.movie) return null;
        var eps = episodeItems(items);
        if (!eps.length) return null;
        var t = S.twinList(a.movie, parseInt(eps[0].season, 10) || 1, eps.length);
        if (!t) return null;
        try { delete a.lampac_continue_episode; } catch (e) { a.lampac_continue_episode = 0; }
        return t;
    }
    function twinFound(comp, t) {
        cancelWalk(comp);
        if (comp.__bsTwin) return;
        comp.__bsTwin = true;
        setTimeout(function () {                                 // не из отрисовки плагина: поиск уйдёт с экрана
            if (!onScreen(comp) || playerOpen()) return;
            var done = false, S = window.BSSources, say = '';
            try { done = !!(S && typeof S.wrongTitle === 'function' && S.wrongTitle(Lampa.Activity.active().component, t)); } catch (e) { log('тёзка', e.message); }
            if (done) return;
            try { say = S.twinSay(t, true); } catch (e) { say = 'под этим названием другой сериал'; }
            quiet('В «' + sourceName() + '» ' + say + ' — выберите другой источник');
        }, 60);
    }
    function missText(m, name) {
        var where = name ? ' в «' + name + '»' : '';
        // серия старше последней в списке — «ещё нет»; её нет в начале или середине списка — в этом источнике её просто нет
        if (m.hasSeason && m.last > 0 && m.e < m.last) return 'Серии ' + m.e + ' (сезон ' + m.s + ')' + where + ' нет — выберите другую серию или другой источник';
        return m.hasSeason ? 'Серии ' + m.e + ' (сезон ' + m.s + ')' + where + ' ещё нет — есть до ' + m.last + '-й. Выберите серию'
            : 'Сезона ' + m.s + where + ' нет — выберите серию';
    }
    /** Серия ещё не вышла в озвучке, а сезон в источнике есть: спрашиваем, включить ли последнюю вышедшую (владелец
     *  2026-12-05: человеку — понятное сообщение, а не чужая серия и не минута поиска). Нечем спросить — подсказка. */
    function askLast(comp, m) {
        var list = comp.__bsList, back = function () { try { Lampa.Controller.toggle('content'); } catch (e) {} };
        if (!m.lastItem || !m.enter || !(m.last > 0) || !Lampa.Select || typeof Lampa.Select.show !== 'function') return quiet(missText(m, sourceName()));
        try {
            Lampa.Select.show({
                title: 'Серия ' + m.e + ' ещё не вышла в озвучке',
                items: [{ title: 'Включить серию ' + m.last, play: true }, { title: 'Выбрать серию самому' }],
                onBack: back,
                onSelect: function (a) {
                    back();
                    if (!a || !a.play) return;
                    setTimeout(function () {
                        if (!onScreen(comp) || comp.__bsList !== list || playerOpen()) return;
                        try { if (m.mapped) mappedPick(comp, m.lastItem.episode, list, null, m.shown); m.enter(m.lastItem, $('<div></div>')); } catch (e) { log('серия', e.message); }
                    }, 100);
                }
            });
        } catch (e) { log('серия', e.message); quiet(missText(m, sourceName())); }
    }
    /** Нужной серии в списке нет. Один раз на серию — гонка за ней у других источников плагина; нет и там — следующий
     *  плагин (поиск «Смотреть» под заставкой, bssources.js) или понятная подсказка на этом экране. */
    function episodeMissed(comp, m, afterDraw) {
        var key = m.s + ':' + m.e, P = probe(), bal = '', voice = '';
        var tell = function () {
            if (!onScreen(comp) || playerOpen()) return;         // ушли с экрана или человек уже включил серию сам
            if (walkNext(comp, m)) return;
            var name = sourceName(), res = false;
            try { if (window.BSSources && typeof BSSources.episodeMiss === 'function') res = BSSources.episodeMiss(Lampa.Activity.active().component, { s: m.s, e: m.e, hasSeason: m.hasSeason, last: m.last, name: name }); }
            catch (e) { log('серия', e.message); }
            if (res === 'ask' || (!res && m.hasSeason && m.last > 0 && m.e > m.last)) return askLast(comp, m);
            if (!res) quiet(missText(m, name));
        };
        if (comp.__bsMissKey === key || !P || typeof comp.requestParams !== 'function' || typeof comp.switchSource !== 'function' ||
            lsGetFix('bs_auto_source') === 'false') {
            comp.__bsMissKey = key;
            if (afterDraw) tell(); else setTimeout(tell, 60);   // не из отрисовки плагина: поиск уйдёт с экрана
            return;
        }
        comp.__bsMissKey = key;
        try { bal = String(Lampa.Storage.get('online_balanser', '') || ''); } catch (e) {}
        try { voice = (comp.getChoice() || {}).voice_name || ''; } catch (e) {}
        try { if (window.BSSources && BSSources.step) BSSources.step(); } catch (e) {}    // гонка — новый шаг поиска под заставкой
        var raced = false;
        try {
            P.race(comp, bal ? [bal] : [], { season: m.s, episode: m.e, voice: voice }, function (win) {
                raced = true;
                if (!onScreen(comp) || playerOpen()) return;
                if (!win || !win.name) return tell();
                prepSwitch(comp, m.s, win.name);
                m.obj.lampac_continue_episode = m.e;
                log('серия S' + m.s + ' E' + m.e + ' — в другом источнике', win.name);
                try { if (window.BSSources && BSSources.step) BSSources.step(); } catch (e) {}
                setTimeout(function () { try { if (onScreen(comp)) comp.switchSource(win.name); } catch (e) { log('серия', e.message); tell(); } }, 300);
            });
        } catch (e) { log('серия', e.message); if (!raced) tell(); }
    }

    function openSources() {
        var lp = current();
        if (!lp || !lp.comp) return;
        try { Lampa.Player.close(); } catch (e) {}
        setTimeout(function () { try { if (lp && lp.comp && lp.comp.uiSourceMenu) lp.comp.uiSourceMenu(); } catch (e) {} }, 700);
    }

    function lsGetFix(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
    function probe() { var P = window.BSProbe; return P && P.enabled() ? P : null; }

    function addSettings() {
        if (!Lampa.SettingsApi) return;
        Lampa.SettingsApi.addParam({
            component: 'bs_update',
            param: { name: 'bs_diag', type: 'button' },
            field: { name: 'Журнал запросов источников', description: 'Последние запросы к серверам Skaz: время, ответ. Сфотографируйте экран, если источник не работает.' },
            onChange: showDiag
        });
        Lampa.SettingsApi.addParam({
            component: 'bs_update',
            param: { name: 'bs_bw_quality', type: 'trigger', 'default': true },
            field: { name: 'Качество под скорость интернета', description: 'Медленный интернет — качество пониже' },
            onChange: function (v) { try { window.localStorage.setItem('bs_bw_quality', String(v === true || v === 'true')); } catch (e) {} }
        });
        Lampa.SettingsApi.addParam({
            component: 'bs_update',
            param: { name: 'bs_auto_source', type: 'trigger', 'default': true },
            field: { name: 'Автоподбор источника', description: 'Не запустилось — попробует другой' },
            onChange: function (v) { try { window.localStorage.setItem('bs_auto_source', String(v === true || v === 'true')); } catch (e) {} }
        });
        Lampa.SettingsApi.addParam({
            component: 'bs_update',
            param: { name: 'bs_race', type: 'trigger', 'default': true },
            field: { name: 'Проверять источники заранее', description: 'Рабочий источник находится быстрее' },
            onChange: function (v) { try { window.localStorage.setItem('bs_race', String(v === true || v === 'true')); } catch (e) {} }
        });
    }

    /* Сырые ошибки на весь экран — одной строкой (Samsung и Android). Lampa показывает упавший скрипт уведомлением
     * «Message: … In: … Stack: …», ошибку сети — со всей HTML-страницей ответа (502/503 источника). Подробности —
     * в журнал (console → «Сообщить о проблеме», bsreport.js). null — текст оставить как есть. */
    var NOTY_MAX = 220, NOTY_ERR = /(ошибк|не удалось|не загрузил|недоступ|не отвечает|не работает|нет связи|error|failed)/i;
    var SCRIPT_ERR = 'Сбой в источнике — выберите другой источник';
    /** Упавший скрипт относится к запуску видео: идёт подбор после «Смотреть» (заставка, поиск), открыт плеер, на экране
     *  экран источника или с него только что включали видео. Иначе это сбой экрана Lampa, человек источник не выбирал:
     *  «Сбой в источнике» над главной или поиском — неправда (2026-12-18: ошибка ядра на пустой полке «Моё»). */
    function sourceContext() {
        if (playerOpen()) return true;
        try { var S = window.BSSources; if (S && ((S._veil && S._veil()) || (S._search && S._search()))) return true; } catch (e) {}
        try { if (current()) return true; } catch (e) {}
        try { var c = Lampa.Activity.active().activity.component; if (c && (c.__bsFix || typeof c.setDefaultQuality === 'function')) return true; } catch (e) {}
        return false;
    }
    function shortError(t) {
        t = String(t === undefined || t === null ? '' : t);
        var plain = t.replace(/<br\s*\/?>/gi, '\n').replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]*>/g, ' ')
            .replace(/&nbsp;/g, ' ').replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n').replace(/^\s+|\s+$/g, '');
        if (/(^|\n)\s*Message:/.test(plain) && /(^|\n)\s*(Stack|In):/.test(plain)) {
            linkAdd('ошибка скрипта: ' + plain.replace(/\n/g, ' | ').slice(0, 300));
            try { console.warn('[bs] ошибка скрипта:', plain.replace(/\n/g, ' | ').slice(0, 1500)); } catch (e) {}
            return SCRIPT_ERR;
        }
        var page = /<(html|!doctype|head|body)\b/i.test(t);
        if (!page && !(plain.length > NOTY_MAX && NOTY_ERR.test(plain))) return null;   // обычные длинные тексты не режем
        try { console.warn('[bs] длинное уведомление:', plain.replace(/\n/g, ' | ').slice(0, 1500)); } catch (e) {}
        var head = /^([^:\n]{3,60}):/.exec(plain);                // «Ошибка сети: <страница>» → «Ошибка сети»
        if (head) return head[1] + ' — источник не ответил';
        var first = plain.split('\n')[0];
        return first.length > NOTY_MAX ? first.slice(0, NOTY_MAX - 1) + '…' : first;
    }
    function hookNoty() {
        wrapFn(Lampa.Noty, 'show', '__bsShort', function (show, args) {
            var a = [].slice.call(args), s = null, text = a[0], params = a[1];
            // под заставкой «Подбираю» вариант включали мы сами: ошибка плагина («Не удалось извлечь ссылку», «Файл
            // недоступен») — отказ варианта, поиск сразу идёт дальше (bssources.js linkError), а не ждёт срока
            try { if (window.BSSources && typeof window.BSSources.linkError === 'function') window.BSSources.linkError(String(text === undefined || text === null ? '' : text).replace(/<[^>]*>/g, ' ')); } catch (e) {}
            try { s = shortError(text); } catch (e) {}
            // не при запуске видео — молчим: подробности уже в журнале (shortError), а источник тут ни при чём
            if (s === SCRIPT_ERR && !sourceContext()) return;
            if (s) {
                a[0] = s;
                if (params === undefined || params === null || typeof params === 'object') {
                    var p = {};
                    for (var q in params || {}) if (Object.prototype.hasOwnProperty.call(params, q)) p[q] = params[q];
                    p.style = 'error';
                    a[1] = p;
                }
            }
            return show.apply(this, a);
        }, 'noty');
    }
    // Component.create без busy: patch() повторно ничего не делает, а вложенное создание компонента должно пройти через нас.
    function hookCreate() {
        return wrapFn(Lampa.Component, 'create', '__bs', function (create, args) { var c = create.apply(this, args); emptyWheel(c); return patch(c); });
    }
    /* Ошибка ядра: пустой экран строк (Main, например пустая полка «Моё») и колесо мыши — Items.onDown берёт
     * items[-1].toggle() → «Cannot read properties of undefined (reading 'toggle')» и уведомление об ошибке на каждый
     * щелчок колеса. Пока строк нет, колесо листает сам экран (как без onWheel), строки появились — как в ядре. */
    function emptyWheel(c) {
        try {
            if (!c || c.__bsEmptyWheel || typeof c.use !== 'function' || !c.scroll) return;
            c.__bsEmptyWheel = true;
            c.use({ onEmpty: function () {
                var self = this, sc = self.scroll, wheel = sc && sc.onWheel;
                if (typeof wheel !== 'function' || wheel.__bsEmpty) return;
                sc.onWheel = function (step) {
                    if (self.items && self.items.length) return wheel.apply(this, arguments);
                    try { if (typeof sc.wheel === 'function') sc.wheel(step); } catch (e) {}
                };
                sc.onWheel.__bsEmpty = true;
            } });
        } catch (e) {}
    }
    /** M8: наши перехваты на месте? Нет — ставим заново поверх того, что стоит сейчас. */
    function recheck() {
        try { hookNoty(); } catch (e) {}
        try { hookLoading(); } catch (e) {}
        try { hookPlay(); } catch (e) {}
        try { if (hookCreate()) log('перехват', 'Component.create поставлен заново'); } catch (e) {}
    }

    function start() {
        try { hookNoty(); } catch (e) {}
        try { addSettings(); } catch (e) {}
        try { hookAjax(); } catch (e) {}
        try { hookLoading(); } catch (e) {}
        try { hookPlay(); } catch (e) {}
        try { Lampa.Player.listener.follow('start', onPlayerStart); } catch (e) {}
        try { Lampa.Player.listener.follow('start', recheck); } catch (e) {}
        try { Lampa.Player.listener.follow('destroy', afterPlayer); } catch (e) {}
        // новый экран или закрытый экран — выбор на прежнем больше не в силе; заодно проверяем наши перехваты (M8)
        try { Lampa.Listener.follow('activity', function (e) { if (e && (e.type === 'init' || e.type === 'destroy')) dropSelection(); recheck(); }); } catch (e) {}
        try {
            if (!hookCreate()) return;
        } catch (e) { console.log('BS fix', e); }
        // экран, открытый до установки обёртки
        try { patch(Lampa.Activity.active().activity.component); } catch (e) {}
    }

    return { start: start, _notFound: notFound, _hookAjax: hookAjax, _episodeGuard: episodeGuard, _missText: missText, listed: listed, balTried: balTried, mappedPick: mappedPick, show: showDiag, diagText: diagText, nextSeason: nextSeason, findEpisode: findEpisode, note: linkAdd, _hookLoading: hookLoading, stopLoading: stopLoading, _dropSelection: dropSelection, current: current, played: played, unplayed: unplayed, autoNext: autoNext, otherPlugin: otherPlugin, findInPlayer: findInPlayer, _afterPlayer: afterPlayer, openSources: openSources, _autoPick: autoPick, playingBitrate: playingBitrate, _pickQuality: pickQuality, _hookPlay: hookPlay, _hookNoty: hookNoty, _recheck: recheck, _remember: remember, _state: function () { return { lastPlay: lastPlay, auto: auto }; }, _normQuality: normQuality, _patch: patch, _otherServer: otherServer, _fallbackUrl: fallbackUrl, _fallbacks: fallbacks, _mask: mask, _shortError: shortError };
})();
