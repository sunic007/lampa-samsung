/*
 * Свой бесплатный источник: турецкие сериалы в русской озвучке (владелец 2026-12-06: «чем больше источников, тем
 * пользователи рады»). Плеер сети сайтов с турецкими сериалами (militorys.net и зеркала): страница плеера отдаёт весь
 * список серий сериала с озвучками, ссылку на поток HLS — отдельный запрос. Входа, ключей и Referer не нужно.
 *
 *  Где работает: приложение на ТВ Samsung (.wgt) и приложение Lampa на Android. Сайт плеера не отдаёт заголовков CORS,
 *  а части потока отдаёт только своему сайту: в обычном браузере и в Media Station X ни страницу не прочитать, ни видео
 *  не включить — там источника нет вовсе (ни кнопки, ни настройки; правило 17, allowed()).
 *
 *  Какой сериал: по номеру TMDB. Поиска по названию у плеера нет — таблицу «номер TMDB → номер сериала у плеера» раз в
 *  день собирает tools/turkru_build.py (workflow turkru-build.yml) и кладёт в ветку turkru-data (map.json, ~15 КБ). ТВ
 *  берёт её с raw.githubusercontent, jsDelivr (три сети) или sunic.stream/gh — что ответит (правило 16); помнит 12 часов,
 *  старая годится, пока нет новой. Сериала в таблице нет — кнопки источника на карточке нет.
 *
 *  Какая серия (никогда не чужая). У плеера сезонов нет: серии идут подряд с начала сериала (2 сезон 12 серия при 15
 *  сериях первого сезона — «27»). Номер считаем сами: серий в прежних сезонах по TMDB + номер серии. Счёт плеера
 *  считаем проверенным, только если он сходится с TMDB: один «сезон», номера с 1, последний номер — сколько серий вышло
 *  по TMDB (±1: серию выложили раньше, чем её отметил TMDB, или на день позже); либо серий меньше, но длина серий та же,
 *  что у TMDB (источник отстал, а не перемонтирован по 45 минут). Не сошлось — серии показываем в счёте плеера и только
 *  для ручного выбора: поиск «Смотреть» их не включает и идёт к следующему источнику.
 *
 *  Как подключён к «Смотреть»: запись в списке источников (bssources.js LIST, own) — кнопка на карточке, свой экран
 *  bs_turkru со списком серий. Под заставкой «Подбираю, где посмотреть» нужную серию жмёт bssources.js autoTry — как у
 *  остальных источников: строка серии называет сезон и серию по TMDB («2 сезон, серия 12»), счёт плеера в тексте строки
 *  не участвует. Плееру, истории и «Продолжить» уходит счёт TMDB.
 *
 *  Озвучка: студийные (AlisaDirilis, DiziDenizi, Turok1990…) — первыми, выбранная человеком — раньше всех; «Онлайн
 *  озвучка» (запись с экрана, качество низкое) — когда студийной ещё нет; субтитры, оригинал, украинская и узбекская
 *  озвучки — только по выбору человека (поиск «Смотреть» их не включает: источник — про русскую озвучку).
 */
var BSTurkRu = (function () {
    'use strict';

    var KEY = 'bs_src_turkru', COMP = 'bs_turkru', CACHE = 'bs_turkru_map', VOICE = 'bs_turkru_voice', HOST = 'bs_turkru_host', CSS_ID = 'bs-turkru-css', NAME = 'Турецкие сериалы';
    // таблица «TMDB → плеер» (tools/turkru_build.py, раз в день — ветка turkru-data); адреса по очереди (правило 16)
    var DATA = ['https://raw.githubusercontent.com/sunic007/lampa-samsung/turkru-data/', 'https://cdn.jsdelivr.net/gh/sunic007/lampa-samsung@turkru-data/',
        'https://fastly.jsdelivr.net/gh/sunic007/lampa-samsung@turkru-data/', 'https://gcore.jsdelivr.net/gh/sunic007/lampa-samsung@turkru-data/',
        'https://sunic.stream/gh/sunic007/lampa-samsung@turkru-data/'];
    /* Адреса плеера по очереди: основной (сертификат RSA — открывается и на старых ТВ), постоянный адрес, который сам
     * переводит на действующее зеркало, и само зеркало. Сеть меняет зеркала — свежий список приходит в таблице (h). */
    var HOSTS = ['militorys.net', 'tuser.online', 'faversary.top'], HOSTS_MAX = 6;
    var MAP_TTL = 12 * 3600000, MAP_RETRY = 30 * 60000, MAP_MAX = 5000, NET_MS = 9000, RAW_MS = 4000, PAGE_MS = 3500, PAGE_ALL = 7000, LINK_MS = 4500, LINK_ALL = 10000, VOICE_TRIES = 3;

    function lsGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
    function lsSet(k, v) { try { window.localStorage.setItem(k, v); } catch (e) {} }
    function log(a, b) { try { console.log('BS turkru', a, b === undefined ? '' : b); } catch (e) {} }
    function now() { return Date.now(); }
    function fn(o, k) { return !!o && typeof o[k] === 'function'; }
    function isArr(x) { return Object.prototype.toString.call(x) === '[object Array]'; }

    /* ---------- где работает ---------- */

    function androidApp() { try { return !!window.Lampa && fn(Lampa.Platform, 'is') && !!Lampa.Platform.is('android'); } catch (e) { return false; } }
    /** Устройство годится: приложение на ТВ Samsung или приложение Lampa на Android (см. шапку). */
    function allowed() {
        try { if (window.BSDevice && fn(BSDevice, 'samsungApp') && BSDevice.samsungApp()) return true; } catch (e) {}
        return androidApp();
    }
    function enabled() { return lsGet(KEY) !== 'false'; }
    function isTv(card) { return !!(card && (card.original_name || card.number_of_seasons || card.first_air_date)); }

    /* ---------- сеть ---------- */

    /** GET как текст: ok(текст, конечный адрес) или fail(). В приложении Android — запрос самого приложения (без CORS). */
    var net = function (url, ms, ok, fail) {
        var done = false, timer = 0, x = null, r = null;
        var end = function (good, text, final) { if (done) return; done = true; clearTimeout(timer); if (good) ok(text, final || url); else fail(); };
        timer = setTimeout(function () {
            if (done) return;
            done = true;    // clear/abort может синхронно вызвать обработчик запроса
            try { if (fn(r, 'clear')) r.clear(); else if (x) x.abort(); } catch (e) {}
            fail();
        }, ms);
        try {
            if (androidApp() && fn(Lampa, 'Reguest')) {
                r = new Lampa.Reguest();
                r['native'](url, function (t) { end(typeof t === 'string' && t.length > 0, t); }, function () { end(false); }, false, { dataType: 'text', timeout: ms });
                return;
            }
            x = new XMLHttpRequest();
            x.open('GET', url, true);
            x.onreadystatechange = function () {
                if (x.readyState !== 4) return;
                var t = '';
                try { t = x.responseText || ''; } catch (e) {}
                end(x.status >= 200 && x.status < 300 && t.length > 0, t, x.responseURL);
            };
            x.onerror = function () { end(false); };
            x.send();
        } catch (e) { end(false); }
    };
    function hostOf(u) { var m = /^https?:\/\/([^\/?#:]+)/i.exec(String(u || '')); return m ? m[1].toLowerCase() : ''; }
    function hostOk(h) { return typeof h === 'string' && h.length < 64 && /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(h); }

    /* ---------- таблица «TMDB → плеер» ---------- */

    var map = null, mapBusy = false, mapWait = [], mapFailAt = 0;
    /* Номер сериала у плеера двух видов: свой номер плеера (число — адрес /tag/1610) или номер Кинопоиска (строка
     * 'v4504852' — адрес /van/4504852); какой из них стоит на странице сериала, тот и в таблице. */
    function refOk(v) { return typeof v === 'number' ? v > 0 && v === Math.floor(v) && v < 100000000 : typeof v === 'string' && /^v\d{1,9}$/.test(v); }
    function refPath(v) { return typeof v === 'number' ? 'tag/' + v : 'van/' + String(v).slice(1); }
    /** Проверенная таблица из ответа или памяти: {t, b, h: [адреса плеера], m: {id TMDB: номер у плеера}} или null. */
    function mapClean(j, t) {
        if (!j || typeof j !== 'object' || !j.m || typeof j.m !== 'object' || isArr(j.m)) return null;
        var m = {}, n = 0, k, h = [], i;
        for (k in j.m) {
            if (!Object.prototype.hasOwnProperty.call(j.m, k) || !/^\d{1,9}$/.test(k)) continue;
            var v = j.m[k];
            if (!refOk(v)) continue;
            m[k] = v;
            if (++n >= MAP_MAX) break;
        }
        if (!n) return null;
        for (i = 0; isArr(j.h) && i < j.h.length && h.length < HOSTS_MAX; i++) if (hostOk(j.h[i]) && h.indexOf(j.h[i]) < 0) h.push(j.h[i]);
        return { t: t || +j.t || 0, b: String(j.b || '').slice(0, 20), h: h, m: m };
    }
    function mapDisk() {
        try { var j = JSON.parse(lsGet(CACHE) || 'null'); return mapClean(j, j && +j.t); } catch (e) { return null; }
    }
    function mapNow() { if (!map) map = mapDisk(); return map; }
    /** Таблица готова (свежая или хоть какая-то): cb(таблица | null). В сеть — не чаще MAP_RETRY после неудачи. */
    function mapLoad(cb) {
        var m = mapNow(), fresh = !!m && now() - m.t < MAP_TTL && now() >= m.t;
        if (fresh || (mapFailAt && now() - mapFailAt < MAP_RETRY)) return cb && cb(m);
        if (cb) mapWait.push(cb);
        if (mapBusy) return;
        mapBusy = true;
        var i = 0, end = function (got) {
            mapBusy = false;
            if (got) { map = got; mapFailAt = 0; try { lsSet(CACHE, JSON.stringify(got)); } catch (e) {} } else mapFailAt = now();
            var w = mapWait; mapWait = [];
            for (var k = 0; k < w.length; k++) { try { w[k](map); } catch (e) { log('таблица', e && e.message); } }
        };
        (function next() {
            if (i >= DATA.length) { log('таблица не загрузилась — ' + (map ? 'работаю по прежней' : 'источника пока нет')); return end(null); }
            var u = DATA[i++] + 'map.json';
            net(u, /^https:\/\/raw\.githubusercontent\.com\//.test(u) ? RAW_MS : NET_MS, function (t) {
                var got = null;
                try { got = mapClean(JSON.parse(t), now()); } catch (e) {}
                if (got) { log('таблица', got.b + ' — сериалов ' + Object.keys(got.m).length); end(got); } else next();
            }, next);
        })();
    }
    /** Номер сериала у плеера для карточки (0 — нет: не сериал, нет в таблице, источник выключен или не для устройства). */
    function tagOf(card) {
        var m = mapNow();
        if (!m || !card || !(card.id > 0) || !isTv(card) || !allowed() || !enabled()) return 0;
        if (card.source && card.source !== 'tmdb' && card.source !== 'cub') return 0;
        if (isArr(card.origin_country) && card.origin_country.length && card.origin_country.indexOf('TR') < 0 && card.original_language !== 'tr') return 0;
        return m.m[String(card.id)] || 0;
    }
    /** Адреса плеера по порядку: из таблицы, потом встроенные; тот, что ответил в прошлый раз (HOST), — первым: под
     *  заставкой «Смотреть» у источника на список серий несколько секунд, на молчащий адрес их не тратим. */
    function hosts() {
        var m = mapNow(), out = [], i, last = lsGet(HOST);
        for (i = 0; m && i < m.h.length; i++) out.push(m.h[i]);
        for (i = 0; i < HOSTS.length; i++) if (out.indexOf(HOSTS[i]) < 0) out.push(HOSTS[i]);
        i = last ? out.indexOf(last) : -1;
        if (i > 0) { out.splice(i, 1); out.unshift(last); }
        return out;
    }

    /* ---------- страница плеера ---------- */

    /** Вид озвучки: 'dub' — студийная русская, 'live' — «Онлайн озвучка» (запись с экрана), 'sub' — субтитры,
     *  'orig' — оригинал, 'other' — украинская и узбекская озвучки. */
    function voiceKind(tag, name) {
        tag = String(tag || '').toLowerCase(); name = String(name || '');
        if (/^sub_|_sub_|_sub$|^rusnet$/.test(tag) || /субтитр|subtitle/i.test(name)) return 'sub';
        if (tag === 'orig' || /^оригинал|^original/i.test(name) || /на турецком/i.test(name)) return 'orig';
        if (/^(ua|uz|kz|az)_|_(ua|uz)$/.test(tag) || /^(UA|UZ|KZ|AZ)\s|укр|узб/i.test(name)) return 'other';
        if (tag === 'onl_ozv' || /онлайн.{0,3}озвуч/i.test(name)) return 'live';
        return 'dub';
    }
    /** Список серий из страницы плеера (playerData.playlistConfig.setting — JSON в строке): {seasons: {сезон: {серия:
     *  [{id, name, tag, kind, end}]}}, n: серий} или null (страница не та, список не разобрать). end — конец титров, с. */
    function parsePage(html) {
        html = String(html || '');
        var m = /setting:\s*"/.exec(html);
        if (!m) return null;
        var i = m.index + m[0].length, j = i, raw, data, out = { seasons: {}, n: 0 }, s, e, k;
        while (j < html.length) {
            var ch = html.charAt(j);
            if (ch === '\\') { j += 2; continue; }
            if (ch === '"' || ch === '\n') break;
            j++;
        }
        if (html.charAt(j) !== '"') return null;
        try { raw = JSON.parse('"' + html.slice(i, j) + '"'); data = JSON.parse(raw); } catch (x) { return null; }
        if (!data || typeof data !== 'object' || isArr(data)) return null;
        for (s in data) {
            if (!Object.prototype.hasOwnProperty.call(data, s) || !/^\d{1,3}$/.test(s) || !data[s] || typeof data[s] !== 'object') continue;
            for (e in data[s]) {
                if (!Object.prototype.hasOwnProperty.call(data[s], e) || !/^\d{1,4}$/.test(e) || !isArr(data[s][e])) continue;
                var voices = [];
                for (k = 0; k < data[s][e].length; k++) {
                    var v = data[s][e][k];
                    if (!v || !/^\d{1,12}$/.test(String(v.video_id))) continue;
                    var name = String(v.voice_name || '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').replace(/^ | $/g, '').slice(0, 60);
                    voices.push({ id: String(v.video_id), name: name || 'Озвучка', tag: String(v.voice_tag || '').slice(0, 40), kind: voiceKind(v.voice_tag, name), end: creditsEnd(v.skip) });
                }
                if (!voices.length) continue;
                (out.seasons[+s] = out.seasons[+s] || {})[+e] = voices;
                out.n++;
            }
        }
        return out.n ? out : null;
    }
    /** Конец титров из меток плеера ([[], [начало, конец, 'i' — заставка], [начало, конец, 'e' — титры]]) — длина серии, с. */
    function creditsEnd(skip) {
        var end = 0, i;
        for (i = 0; isArr(skip) && i < skip.length; i++) {
            var x = skip[i];
            if (isArr(x) && x[2] === 'e' && +x[1] > end) end = +x[1];
        }
        return end > 0 && end < 6 * 3600 ? end : 0;
    }

    /* ---------- счёт серий: плеер ↔ TMDB ---------- */

    function seasonCount(card, n) {
        var l = (card && card.seasons) || [], i;
        for (i = 0; i < l.length; i++) if (l[i] && (l[i].season_number | 0) === n) return l[i].episode_count | 0;
        return 0;
    }
    /** Сквозной номер серии e сезона s: серий в сезонах 1…s-1 по TMDB + e. 0 — счёт неизвестен. */
    function absEp(card, s, e) {
        var sum = 0, i, n;
        s |= 0; e |= 0;
        if (!(s > 0) || !(e > 0)) return 0;
        for (i = 1; i < s; i++) { n = seasonCount(card, i); if (!(n > 0)) return 0; sum += n; }
        return sum + e;
    }
    /** Сколько серий вышло по TMDB (сквозной номер последней вышедшей). 0 — неизвестно. */
    function airedAbs(card) {
        var l = card && card.last_episode_to_air;
        return l ? absEp(card, l.season_number, l.episode_number) : 0;
    }
    /** Серия под сквозным номером n — какая по TMDB: {s, e} или null (за пределами известных сезонов). */
    function tmdbEp(card, n) {
        var s = 1, left = n | 0, c;
        if (!(left > 0)) return null;
        for (;;) {
            c = seasonCount(card, s);
            if (!(c > 0)) return null;
            if (left <= c) return { s: s, e: left };
            left -= c; s++;
            if (s > 60) return null;
        }
    }
    function runtimeOf(card) {
        var r = 0, l = card && card.episode_run_time;
        if (isArr(l) && l.length) r = +l[0] || 0;
        if (!(r > 0) && card && card.last_episode_to_air) r = +card.last_episode_to_air.runtime || 0;
        return r > 0 ? r * 60 : 0;
    }
    function median(a) { a = a.slice().sort(function (x, y) { return x - y; }); return a.length ? a[Math.floor(a.length / 2)] : 0; }
    /** Счёт плеера сходится с TMDB? '' — да (серии можно включать по счёту TMDB); иначе причина словами (журнал). */
    function verify(card, list) {
        var keys = Object.keys(list.seasons), eps, nums = [], k, max = 0, ends = [];
        if (keys.length !== 1) return 'в плеере сезонов: ' + keys.length;
        if (keys[0] !== '1') return 'список начинается не с первого сезона';
        eps = list.seasons[keys[0]];
        for (k in eps) if (Object.prototype.hasOwnProperty.call(eps, k)) { nums.push(+k); if (+k > max) max = +k; if (eps[k][0] && eps[k][0].end) ends.push(eps[k][0].end); }
        if (!eps[1]) return 'номера не с первой серии';
        if (nums.length < max * 0.9) return 'в номерах пропуски (' + nums.length + ' из ' + max + ')';
        var air = airedAbs(card);
        if (!(air > 0)) return 'TMDB не знает, сколько серий вышло';
        if (Math.abs(max - air) <= 1) return '';
        if (max > air) return 'серий ' + max + ', по TMDB вышло ' + air;
        // серий меньше, чем вышло: источник отстал или серии перемонтированы — судим по длине серии
        var rt = runtimeOf(card), med = median(ends);
        if (rt > 0 && ends.length >= 3 && med > rt * 0.75 && med < rt * 1.25) return '';
        return 'серий ' + max + ', по TMDB вышло ' + air + (rt && med ? ', длина ' + Math.round(med / 60) + ' мин при ' + Math.round(rt / 60) : ', длину не сверить');
    }
    var RANK = { dub: 0, live: 1, sub: 2, orig: 3, other: 4 };
    /** Озвучки серии по порядку включения: выбранная человеком (pref — её метка), студийные — у какой серий больше,
     *  «Онлайн озвучка»; потом то, что включается только руками (субтитры, оригинал, не русские). */
    function sortVoices(voices, pref, counts) {
        return voices.slice().sort(function (a, b) {
            var pa = a.tag === pref && RANK[a.kind] < 2 ? -1 : RANK[a.kind], pb = b.tag === pref && RANK[b.kind] < 2 ? -1 : RANK[b.kind];
            if (pa !== pb) return pa - pb;
            return (counts[b.tag] || 0) - (counts[a.tag] || 0);
        });
    }
    /** Строки экрана: [{n: номер у плеера, s, e: по TMDB (0 — счёт не сверен), voices: по порядку, auto: поиск «Смотреть»
     *  может включить (счёт сверен и есть русская озвучка)}], и итог сверки: {rows, why, voices: [{tag, name, n}]}. */
    function model(card, list, pref) {
        var why = verify(card, list), rows = [], counts = Object.create(null), names = Object.create(null), s, e, k, choices = [];
        for (s in list.seasons) for (e in list.seasons[s]) for (k = 0; k < list.seasons[s][e].length; k++) {
            var v = list.seasons[s][e][k];
            counts[v.tag] = (counts[v.tag] || 0) + 1;
            if (!names[v.tag]) { names[v.tag] = v.name; choices.push({ tag: v.tag, name: v.name, kind: v.kind }); }
        }
        var seasons = Object.keys(list.seasons).map(Number).sort(function (a, b) { return a - b; });
        seasons.forEach(function (sn) {
            Object.keys(list.seasons[sn]).map(Number).sort(function (a, b) { return a - b; }).forEach(function (n) {
                var vs = sortVoices(list.seasons[sn][n], pref, counts), t = why ? null : tmdbEp(card, n);
                var manual = vs.filter(function (v) { return pref && v.tag === pref; })[0] || vs[0];
                rows.push({ n: n, src: sn, s: t ? t.s : 0, e: t ? t.e : 0, voices: vs, manual: manual, auto: !!t && RANK[vs[0].kind] < 2 });
            });
        });
        choices.forEach(function (x) { x.n = counts[x.tag]; });
        choices.sort(function (a, b) { return RANK[a.kind] - RANK[b.kind] || b.n - a.n; });
        return { rows: rows, why: why, voices: choices, many: seasons.length > 1 };
    }

    // Первому адресу даём полный таймаут. Между оставшимися делим фактический остаток общего срока.
    function hostTimeout(limit, until, index, count) {
        var left = until - now();
        return Math.min(limit, index === 0 ? left : Math.floor(left / (count - index)));
    }
    /** Страница плеера сериала tag: ok({list, host}) или fail(). Адреса — по очереди. */
    function pageLoad(tag, ok, fail) {
        var hs = hosts(), i = 0, until = now() + PAGE_ALL;
        (function next() {
            if (i >= hs.length) return fail();
            var ms = hostTimeout(PAGE_MS, until, i, hs.length), h = hs[i++];
            if (ms <= 0) return fail();
            net('https://' + h + '/' + refPath(tag), ms, function (t, final) {
                var list = parsePage(t), fh = hostOf(final);
                if (!list) { log('страница не разобрана', h); return next(); }
                if (lsGet(HOST) !== h) lsSet(HOST, h);
                ok({ list: list, host: hostOk(fh) && hs.indexOf(fh) >= 0 ? fh : h });
            }, function () { log('не ответил', h); next(); });
        })();
    }
    /** Ссылка на поток озвучки id: ok(адрес, запасной адрес) или fail(). Сначала адрес, с которого пришла страница. */
    function linkLoad(id, first, ok, fail) {
        var hs = hosts(), i = 0, until = now() + LINK_ALL;
        if (first && hs.indexOf(first) > 0) { hs.splice(hs.indexOf(first), 1); hs.unshift(first); } else if (first && hs.indexOf(first) < 0) hs.unshift(first);
        (function next() {
            if (i >= hs.length) return fail();
            var ms = hostTimeout(LINK_MS, until, i, hs.length), h = hs[i++];
            if (ms <= 0) return fail();
            net('https://' + h + '/player/responce.php?video_id=' + encodeURIComponent(id), ms, function (t) {
                var j = null, src = '', rsv = '';
                try { j = JSON.parse(t); } catch (e) {}
                src = j && typeof j.src === 'string' ? j.src : '';
                if (!/^https?:\/\/[^\s"'<>]+\.m3u8(\?[^\s"'<>]*)?$/i.test(src)) return next();
                var rh = j && typeof j.reserve === 'string' ? hostOf(j.reserve) : '', sh = hostOf(src);
                if (hostOk(rh) && sh && rh !== sh) rsv = src.replace(sh, rh);
                ok(src, rsv);
            }, next);
        })();
    }

    /* ---------- экран со списком серий ---------- */

    function div(cls, parent, text) {
        var d = document.createElement('div');
        d.className = cls;
        if (text !== undefined) d.textContent = text;
        if (parent) parent.appendChild(d);
        return d;
    }
    function prefs() { try { var j = JSON.parse(lsGet(VOICE) || '{}'); return j && typeof j === 'object' && !isArr(j) ? j : {}; } catch (e) { return {}; } }
    function prefSet(tag, voice) {
        var p = prefs(), keys;
        p[String(tag)] = String(voice).slice(0, 40);
        keys = Object.keys(p);
        if (keys.length > 60) delete p[keys[0]];
        lsSet(VOICE, JSON.stringify(p));
    }
    /** Серия, которую ждёт «Смотреть» «Стрима» для этой карточки: {s, e} или null. */
    function wanted(card) {
        try { var w = window.BSStream._state.ep; if (w && card && w.id == card.id && w.s > 0 && w.e > 0) return { s: w.s | 0, e: w.e | 0 }; } catch (e) {}
        return null;
    }
    function underVeil() { try { return !!(window.BSSources && fn(BSSources, '_veil') && BSSources._veil()); } catch (e) { return false; } }
    function giveUp(why) {
        try { if (window.BSSources && fn(BSSources, 'giveUp') && underVeil()) return !!BSSources.giveUp(COMP, why); } catch (e) { log('поиск', e && e.message); }
        return false;
    }
    function rowText(r) { return r.s ? r.s + ' сезон, серия ' + r.e : 'Серия ' + r.n; }
    function hashOf(card, s, e) {
        return Lampa.Utils.hash([s, s > 10 ? ':' : '', e, card.original_name || card.original_title || ''].join(''));
    }

    function Screen(object) {
        var self = this, card = object.movie || object.card || {}, tag = refOk(object.bs_tag) ? object.bs_tag : 0;
        var html = div('bs-turkru'), head = div('bs-turkru__head', html), body = div('bs-turkru__body'), scroll = null;
        var dead = false, mdl = null, sourceList = null, host = '', last = null, busy = false, els = [], voiceBtn = null, msg = null;
        div('bs-turkru__title', head, card.name || card.title || NAME);
        var sub = div('bs-turkru__sub', head, 'Русская озвучка');

        function say(t) { if (!msg) msg = div('bs-turkru__msg', body); msg.textContent = t; }
        function loaded() { try { self.activity.loader(false); self.activity.toggle(); } catch (e) {} }
        try {
            scroll = new Lampa.Scroll({ mask: true, over: true });
            scroll.append(body);
            scroll.minus($(head));
            $(html).append(scroll.render());
        } catch (e) { scroll = null; html.appendChild(body); }

        this.create = function () {
            try { self.activity.loader(true); } catch (e) {}
            if (!tag) tag = tagOf(card);
            if (!tag) { say('Этого сериала в источнике нет.'); setTimeout(function () { if (!dead) { loaded(); giveUp('empty'); } }, 0); return this.render(); }
            pageLoad(tag, function (res) {
                if (dead) return;
                host = res.host;
                sourceList = res.list;
                mdl = model(card, sourceList, prefs()[String(tag)] || '');
                if (mdl.why) log('счёт серий не сверен — только ручной выбор', mdl.why);
                try { draw(); } catch (e) { log('список', e && e.message); }
                loaded();
            }, function () {
                if (dead) return;
                say('Источник не отвечает. Попробуйте позже или выберите другой источник.');
                loaded();
                giveUp('noconnect');
            });
            return this.render();
        };
        function draw() {
            var w = wanted(card), searching = underVeil(), focus = null, C = Lampa.Controller, i;
            body.innerHTML = ''; els = []; msg = null; last = null;
            sub.textContent = mdl.why ? 'Счёт серий здесь свой — выберите серию сами' : 'Русская озвучка · серий: ' + mdl.rows.length;
            if (mdl.voices.length > 1) {
                voiceBtn = div('bs-turkru__voice selector', body);
                voiceName();
                $(voiceBtn).on('hover:enter', voiceMenu).on('hover:focus', function () { last = voiceBtn; if (scroll) scroll.update($(voiceBtn), true); });
            }
            for (i = 0; i < mdl.rows.length; i++) {
                var r = mdl.rows[i], el = div('bs-turkru__row selector' + (r.auto ? ' bs-turkru__ep' : ' bs-turkru__alt'), body);
                div('bs-turkru__name', el, (mdl.many ? r.src + ' сезон у источника, ' : '') + rowText(r));
                // озвучка и счёт плеера — в атрибуте (рисует CSS): в текст строки не попадают, номер серии по тексту один
                el.setAttribute('data-note', (r.s && r.n !== r.e ? 'серия ' + r.n + ' подряд · ' : '') + (searching ? r.voices[0] : r.manual).name);
                bind(el, r);
                els.push(el);
                if (w && r.s === w.s && r.e === w.e) focus = el;
            }
            if (!focus && els.length) focus = lastSeen() || els[els.length - 1];
            last = focus;
            try { if (C.enabled().name === 'content') C.toggle('content'); } catch (e) {}
        }
        function lastSeen() {
            var hit = null, i;
            try {
                for (i = 0; i < mdl.rows.length; i++) {
                    var r = mdl.rows[i];
                    if (!r.s) continue;
                    var v = Lampa.Timeline.view(hashOf(card, r.s, r.e));
                    if (v && v.percent > 0) hit = v.percent >= 90 && els[i + 1] ? els[i + 1] : els[i];
                }
            } catch (e) {}
            return hit;
        }
        function voiceName() {
            var p = prefs()[String(tag)] || '', name = '', i;
            for (i = 0; i < mdl.voices.length; i++) if (mdl.voices[i].tag === p) name = mdl.voices[i].name;
            voiceBtn.textContent = 'Озвучка: ' + (name || 'лучшая из доступных');
        }
        function voiceMenu() {
            var items = mdl.voices.map(function (v) {
                var subtitle = 'серий: ' + v.n + (v.kind === 'live' ? ' · запись с экрана, качество ниже' : '');
                // Select по умолчанию подставляет title в HTML-шаблон. Заполняем готовый узел текстом.
                var row = Lampa.Template.get('selectbox_item', { title: '', subtitle: '' });
                row.find('.selectbox-item__title').text(v.name);
                row.find('.selectbox-item__subtitle').text(subtitle);
                return { html: row, subtitle: subtitle, tag: v.tag };
            });
            var back = function () { try { Lampa.Controller.toggle('content'); } catch (e) {} };
            try {
                Lampa.Select.show({ title: 'Озвучка', items: items, onBack: back, onSelect: function (a) {
                    prefSet(tag, a.tag);
                    mdl = model(card, sourceList, a.tag);
                    draw();
                    back();
                } });
            } catch (e) { log('озвучка', e && e.message); }
        }
        function bind(el, r) {
            $(el).on('hover:focus', function () { last = el; if (scroll) scroll.update($(el), true); })
                .on('hover:enter', function () { play(r); });
        }
        function title(r) { return (card.name || card.title || '') + ' — ' + rowText(r); }
        /** Данные плеера для серии r с готовой ссылкой. */
        function item(r, v, src, rsv) {
            var d = { title: title(r), url: src, voice_name: v.name, card: card };
            if (rsv) d.url_reserve = rsv;
            if (r.s) { d.season = r.s; d.episode = r.e; }
            try { d.timeline = Lampa.Timeline.view(r.s ? hashOf(card, r.s, r.e) : Lampa.Utils.hash('turkru' + tag + ':' + r.src + ':' + r.n)); } catch (e) {}
            return d;
        }
        /** Ссылка серии: озвучки по порядку (не больше VOICE_TRIES). ok(озвучка, адрес, запасной) | fail(). */
        function resolve(r, manual, ok, fail) {
            var i = 0, voices = r.voices;
            if (manual && r.manual !== voices[0]) {
                voices = [r.manual].concat(voices.filter(function (v) { return v !== r.manual; }));
            }
            (function next() {
                if (dead || i >= voices.length || i >= VOICE_TRIES) return fail();
                var v = voices[i++];
                // поиск «Смотреть» включает только русскую озвучку; субтитры и оригинал — когда серию выбрал человек
                if (!manual && RANK[v.kind] > 1) return fail();
                linkLoad(v.id, host, function (src, rsv) { ok(v, src, rsv); }, next);
            })();
        }
        function play(r) {
            if (busy || dead) return;
            var manual = !underVeil(), w = wanted(card);
            if (!manual && (!r.auto || !w || r.s !== w.s || r.e !== w.e)) { giveUp('noepisode'); return; }
            busy = true;
            resolve(r, manual, function (v, src, rsv) {
                busy = false;
                if (dead) return;
                var d = item(r, v, src, rsv), list = [d], at = mdl.rows.indexOf(r), i;
                // следующие серии — в плейлист плеера: ссылку каждой берём, когда до неё дойдёт очередь
                for (i = at + 1; i < mdl.rows.length && list.length < 400; i++) if (mdl.rows[i].auto === r.auto) list.push(lazy(mdl.rows[i], manual));
                log('включаю', rowText(r) + ' · ' + v.name);
                try { if (card.id) Lampa.Favorite.add('history', card, 100); } catch (e) {}
                try { Lampa.Player.play(d); if (list.length > 1) Lampa.Player.playlist(list); } catch (e) { log('плеер', e && e.message); }
            }, function () {
                busy = false;
                if (dead) return;
                // текст с «не удалось» под заставкой читает поиск (bssources.js linkError) — идёт к следующему источнику
                try { Lampa.Noty.show('Не удалось получить ссылку на серию — попробуйте другую озвучку или источник'); } catch (e) {}
            });
        }
        function lazy(r, manual) {
            var d = item(r, manual ? r.manual : r.voices[0], '', '');
            d.url = function (call) {
                resolve(r, manual, function (v, src, rsv) { d.url = src; d.voice_name = v.name; if (rsv) d.url_reserve = rsv; call(); },
                    function () { d.url = ''; try { Lampa.Noty.show('Не удалось получить ссылку на серию'); } catch (e) {} call(); });
            };
            return d;
        }

        this.start = function () {
            if (dead) return;
            var C = Lampa.Controller;
            var box = scroll ? scroll.render() : $(html);
            C.add('content', {
                link: self,
                toggle: function () {
                    C.collectionSet(box);
                    var t = last && document.body.contains(last) ? last : (els[0] || voiceBtn || false);
                    C.collectionFocus(t, box);
                },
                up: function () { if (Navigator.canmove('up')) Navigator.move('up'); else C.toggle('head'); },
                down: function () { if (Navigator.canmove('down')) Navigator.move('down'); },
                left: function () { if (Navigator.canmove('left')) Navigator.move('left'); else C.toggle('menu'); },
                right: function () { if (Navigator.canmove('right')) Navigator.move('right'); },
                back: function () { Lampa.Activity.backward(); }
            });
            C.toggle('content');
        };
        this.pause = function () {};
        this.stop = function () {};
        this.render = function (js) { return js ? html : $(html); };
        this.destroy = function () {
            dead = true;
            try { if (scroll) scroll.destroy(); } catch (e) {}
            if (html.parentNode) html.parentNode.removeChild(html);
            els = []; mdl = null; last = null;
        };
    }

    /* ---------- кнопка на карточке ---------- */

    var ICON = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" xmlns="http://www.w3.org/2000/svg"><rect x="2.5" y="4.5" width="19" height="13" rx="2" stroke="currentColor" stroke-width="2"/><path d="M10 8.5v5l4.5-2.5L10 8.5z" fill="currentColor"/><path d="M8 20.5h8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
    function open(card, tag) {
        Lampa.Activity.push({ url: '', title: NAME, component: COMP, movie: card, card: card, bs_tag: tag, page: 1 });
    }
    function addButton(body, card, tag) {
        var cont = body.find('.buttons--container').first();
        if (!cont.length || cont.find('.view--bs_turkru').length) return false;
        var b = document.createElement('div'), span = document.createElement('span');
        b.className = 'full-start__button selector view--online view--bs_turkru';
        b.setAttribute('data-subtitle', NAME + ' · русская озвучка');
        b.innerHTML = ICON;
        span.textContent = NAME;
        b.appendChild(span);
        $(b).on('hover:enter', function () { open(card, tag); });
        cont.append(b);
        return true;
    }
    function onFull(e) {
        if (!e || (e.type !== 'complite' && e.type !== 'complete') || !allowed() || !enabled()) return;
        var card = (e.data && e.data.movie) || {}, body = e.body || (e.object && e.object.activity && fn(e.object.activity, 'render') ? e.object.activity.render() : null);
        if (!body || !(card.id > 0) || !isTv(card)) return;
        var put = function () {
            var tag = tagOf(card);
            if (!tag) return;
            try { if (document.body.contains(body[0])) addButton(body, card, tag); } catch (x) { log('кнопка', x && x.message); }
        };
        put();
        // таблица ещё не загружена или устарела — кнопка появится, когда придёт (поиск «Смотреть» перечитывает кнопки на каждом шаге)
        mapLoad(put);
    }

    function addCss() {
        if (document.getElementById(CSS_ID)) return;
        var s = document.createElement('style');
        s.id = CSS_ID;
        // текст ≥ 28 px при 1920 и ≥ 19 px при 1280 (1.5vw), рамка фокуса 4 px, поля — безопасная зона 5 % (правило 25)
        s.textContent = '.bs-turkru{padding:0 5vw;box-sizing:border-box}' +
            '.bs-turkru__head{padding:1.2vw 0 1vw}.bs-turkru__title{font-size:2.2vw;font-weight:600;line-height:1.2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
            '.bs-turkru__sub{font-size:1.5vw;opacity:.7;margin-top:.4vw}' +
            '.bs-turkru__body{padding:.4vw .4vw 6vw}.bs-turkru__msg{font-size:1.6vw;padding:3vw 0;opacity:.85}' +
            '.bs-turkru__row,.bs-turkru__voice{font-size:1.5vw;line-height:1.3;padding:.9vw 1.2vw;margin:0 0 .6vw;border-radius:.6vw;background:rgba(255,255,255,.07);border:4px solid transparent;box-sizing:border-box;display:flex;justify-content:space-between;align-items:center}' +
            '.bs-turkru__voice{display:inline-block;margin-bottom:1vw;background:rgba(255,255,255,.14)}' +
            '.bs-turkru__row:after{content:attr(data-note);opacity:.65;margin-left:2vw;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:55%}' +
            '.bs-turkru__alt{opacity:.8}' +
            '.bs-turkru__row.focus,.bs-turkru__voice.focus{background:#fff;color:#000;border-color:#fff;opacity:1}';
        (document.head || document.getElementsByTagName('head')[0] || document.body).appendChild(s);
    }

    var started = false;
    function start() {
        if (started) return;
        started = true;
        if (!allowed()) return log('не для этого устройства — источник скрыт');
        try {
            if (!Lampa.Component || !fn(Lampa.Component, 'add') || !Lampa.Listener || !fn(Lampa.Listener, 'follow')) return log('нет API ядра');
            Lampa.Component.add(COMP, Screen);
            addCss();
            Lampa.Listener.follow('full', onFull);
            if (enabled()) mapLoad();                                  // таблица — заранее: карточка откроется уже с кнопкой
        } catch (e) { log('запуск', e && e.message); }
    }

    return { start: start, allowed: allowed, enabled: enabled, tagOf: tagOf, KEY: KEY, COMP: COMP, DATA: DATA, HOSTS: HOSTS,
        _parse: parsePage, _voiceKind: voiceKind, _verify: verify, _model: model, _tmdbEp: tmdbEp, _absEp: absEp, _airedAbs: airedAbs, _mapClean: mapClean, _mapLoad: mapLoad,
        _pageLoad: pageLoad, _linkLoad: linkLoad, _hosts: hosts, _onFull: onFull, _Screen: Screen, _sortVoices: sortVoices,
        _setNet: function (f) { net = f; }, _reset: function () { map = null; mapBusy = false; mapWait = []; mapFailAt = 0; started = false; } };
})();
