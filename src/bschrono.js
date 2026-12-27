/*
 * «Хронология» — как связаны фильмы одной истории. На карточке фильма рядом со «Смотреть» — кнопка «Хронология»
 * (только если у фильма есть связанные фильмы). Она открывает экран «Хронология · как связаны фильмы»: вся серия на
 * одной линии по порядку (части 1 → 2 → 3…, стрелка), над линией пунктиром — приквелы и истории героев, под линией —
 * ответвления (спин-оффы). Текущий фильм — «Вы здесь» (крупнее, в рамке), просмотренные — ✓, ещё не вышедшие — бледные
 * «выйдет в 2027». Переключатель «По сюжету / По выходу» — только когда порядок по сюжету отличается от порядка выхода.
 * Пульт: ←→ по линии, ↑↓ на ответвления, ОК — карточка фильма, Назад — обратно на карточку с фокусом на «Хронологии».
 * Настройка: «Sunic Apps → Интерфейс → Кнопка «Хронология»» (bs_chrono_btn, по умолчанию включена).
 *
 *  Откуда данные:
 *   — готовый индекс франшиз (tools/chrono_build.py, раз в неделю — workflow chrono-build.yml, ветка chrono-data):
 *     index.json — какие фильмы в какой франшизе (один раз в неделю с зеркал, в памяти и localStorage 7 дней),
 *     f{k}.json — схемы франшиз (линия, «по сюжету», приквелы, ответвления, названия, кадры). Зеркала (rule 16):
 *     raw.githubusercontent → jsDelivr (cdn, fastly, gcore) → sunic.stream/gh; рабочее помним; все молчат — полчаса
 *     не спрашиваем;
 *   — при открытии карточки решаем только по своим данным: фильм в индексе или у него есть коллекция TMDB
 *     (belongs_to_collection — уже в данных карточки Lampa). Запросов к TMDB и Wikidata нет;
 *   — по нажатию: фильм из индекса — схема сразу из файла франшизы (общий кеш для всех её фильмов, «Вы здесь» считает
 *     экран). Нет в индексе, но есть коллекция — коллекция TMDB, Wikidata (P4947 → серия P179 с номером P1545, франшиза
 *     P8345; после любой ошибки — полчаса тишины, «связей нет» — сутки) и сведения TMDB о фильмах вне коллекции
 *     (ключевые слова prequel / spin off, не больше DET_MAX); на всё — не дольше DEADLINE.
 *  Кеш схем — bs_chrono_cache: до CACHE_MAX записей и CACHE_CHARS символов, 7 дней; читается один раз за запуск.
 *  Запасные адреса TMDB: адрес ядра Lampa (Lampa.TMDB.api), api.themoviedb.org, прокси byskaz (только на http); рабочий
 *  помним. Wikidata — query.wikidata.org, потом QLever. Ничего не ответило — кнопки нет или «не удалось», без ошибок.
 *  Кадры на экране грузятся только рядом с фокусом (±IMG_NEAR колонок), далёкие убираются.
 *  Все названия из TMDB и Wikidata выводятся через textContent. Анимации — только transform и opacity, без blur.
 *
 *  Всё здесь — свой код (MIT). Данные: TMDB (этот продукт использует API TMDB, но не одобрен и не сертифицирован TMDB)
 *  и Wikidata (CC0).
 */
var BSChrono = (function () {
    var KEY_BTN = 'bs_chrono_btn', KEY_MODE = 'bs_chrono_mode', CACHE = 'bs_chrono_cache', COMP = 'bs_chrono', CSS_ID = 'bs-chrono-css';
    var TTL = 7 * 86400000, NEG_TTL = 86400000, CACHE_MAX = 40, CACHE_CHARS = 150000;
    var NET_MS = 8000, RAW_MS = 3000, DEADLINE = 8000, DET_MAX = 12, DET_PAR = 4, NODES_MAX = 60, SHORT_MIN = 40;
    var WD_URLS = ['https://query.wikidata.org/sparql?format=json&query=', 'https://qlever.dev/api/wikidata?query='];
    var WD_COOL = 30 * 60000, KEY_WD_COOL = 'bs_chrono_wdcool';
    // готовый индекс франшиз (tools/chrono_build.py, раз в неделю — ветка chrono-data); адреса по очереди (rule 16)
    var IDX_KEY = 'bs_chrono_idx', IDX_FAIL = 'bs_chrono_idxfail', KEY_MIRROR = 'bs_chrono_mirror', IDX_TTL = 7 * 86400000, IDX_COOL = 30 * 60000, IDX_LS_MAX = 150000;
    var DATA = ['https://raw.githubusercontent.com/sunic007/lampa-samsung/chrono-data/', 'https://cdn.jsdelivr.net/gh/sunic007/lampa-samsung@chrono-data/',
        'https://fastly.jsdelivr.net/gh/sunic007/lampa-samsung@chrono-data/', 'https://gcore.jsdelivr.net/gh/sunic007/lampa-samsung@chrono-data/',
        'https://sunic.stream/gh/sunic007/lampa-samsung@chrono-data/'];
    var IMG_NEAR = 2, IMG_FAR = 6, SAFE = 0.05;                                    // кадры — на видимых колонках и ещё 2 по краям; дальше 6 — убираем
    // here — полоса просмотра; hereText — метка «Вы здесь» (аудит дизайна 16: #D93A3A на тёмном узле ~3.5:1, #FF8A80 — ~7:1)
    var COLORS = { pre: '#7AA7FF', spin: '#F2A93B', here: '#D93A3A', hereText: '#FF8A80' };
    var ICON = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" xmlns="http://www.w3.org/2000/svg">' +
        '<path d="M2 12h20" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' +
        '<circle cx="5" cy="12" r="2.6" fill="currentColor"/><circle cx="12" cy="12" r="2.6" fill="currentColor"/>' +
        '<circle cx="19" cy="12" r="2.6" fill="currentColor"/><path d="M12 9V4M12 15v5" stroke="currentColor" stroke-width="1.6" stroke-dasharray="2 2"/></svg>';
    // «Главная» в шапке экрана в «Стриме» — тот же домик, что на карточке (bsstream.js ICONS.home)
    var HOME_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="M3 11.5L12 4l9 7.5"/><path d="M5.5 10v10h5v-6h3v6h5V10"/></svg>';

    function lsGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
    function lsSet(k, v) { try { window.localStorage.setItem(k, v); } catch (e) {} }
    function lsDel(k) { try { window.localStorage.removeItem(k); } catch (e) {} }
    function log(a, b) { try { console.log('BS chrono', a, b === undefined ? '' : b); } catch (e) {} }
    function isArr(a) { return Object.prototype.toString.call(a) === '[object Array]'; }
    function fn(o, k) { return !!o && typeof o[k] === 'function'; }
    function own(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
    function now() { return Date.now(); }
    function enabled() { return lsGet(KEY_BTN) !== 'false'; }
    function isTv(c) { return !!(c && (c.name || c.original_name || c.first_air_date || c.number_of_seasons || c.media_type === 'tv')); }
    /** id фильма TMDB: у карточек из TMDB и CUB он тот же; у других источников — нет (кнопку не ставим). */
    function tmdbId(m) {
        if (!m || isTv(m)) return 0;
        var src = String(m.source || 'tmdb');
        if (src !== 'tmdb' && src !== 'cub') return 0;
        var id = parseInt(m.id, 10);
        return id > 0 ? id : 0;
    }
    function today() {
        var d = new Date(), m = d.getMonth() + 1, dd = d.getDate();
        return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (dd < 10 ? '0' : '') + dd;
    }
    /** Ещё не вышел: даты нет или она позже сегодняшней. */
    function soonOf(n, day) { return !n.d || n.d > day; }
    function okDate(s) { s = String(s || '').slice(0, 10); return /^\d{4}-\d\d-\d\d$/.test(s) ? s : (/^\d{4}$/.test(s) ? s + '-12-31' : ''); }
    function okPath(p) { return typeof p === 'string' && /^\/[\w.\-]+$/.test(p) ? p : ''; }
    function str(s, max) { return String(s === undefined || s === null ? '' : s).replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '').slice(0, max || 200); }

    /* ---------- кеш: память, потом localStorage ---------- */

    var mem = {}, disk = null, diskSize = 0;
    /** Записи localStorage — один раз за запуск в память (disk); у каждой — её длина в символах (n). */
    function diskLoad() {
        if (disk) return disk;
        var o = null;
        try { o = JSON.parse(lsGet(CACHE) || 'null'); } catch (e) { o = null; }
        disk = {};
        diskSize = 0;
        if (o && typeof o === 'object' && !isArr(o)) Object.keys(o).forEach(function (k) {
            var e = o[k];
            if (!e || typeof e !== 'object' || !(e.x > now())) return;
            e.n = e.n > 0 ? e.n : JSON.stringify(e.v === undefined ? null : e.v).length + k.length + 20;
            disk[k] = e;
            diskSize += e.n;
        });
        return disk;
    }
    function cacheGet(k) {
        var e = own(mem, k) ? mem[k] : diskLoad()[k];
        if (!e || typeof e !== 'object' || !(e.x > now())) return undefined;
        mem[k] = e;
        return e.v;
    }
    /** Запись: в память всегда; в localStorage — если влезает. Лишнее — самые старые, по сумме длин (без пересчёта). */
    function cachePut(k, v, ttl) {
        var e = { x: now() + (ttl || TTL), v: v };
        mem[k] = e;
        var d = diskLoad();
        e.n = JSON.stringify(v === undefined ? null : v).length + k.length + 20;
        if (d[k]) { diskSize -= d[k].n; delete d[k]; }
        if (e.n > CACHE_CHARS) return save();                         // одна запись больше предела — только в памяти
        d[k] = e;
        diskSize += e.n;
        var keys = Object.keys(d).sort(function (a, b) { return d[a].x - d[b].x; });   // старые первыми
        for (var i = 0; i < keys.length && (diskSize > CACHE_CHARS || keys.length - i > CACHE_MAX); i++) { diskSize -= d[keys[i]].n; delete d[keys[i]]; }
        save();
        function save() {
            try { if (Object.keys(d).length) lsSet(CACHE, JSON.stringify(d)); else lsDel(CACHE); } catch (x) {}
        }
    }

    /* ---------- сеть: список адресов по очереди ---------- */

    var net = function (url, hdr, ok, fail) {
        var x, done = false, timer = 0;
        var end = function (good, j) { if (done) return; done = true; clearTimeout(timer); if (good) ok(j); else fail(); };
        try {
            x = new XMLHttpRequest();
            x.open('GET', url, true);
            if (hdr) x.setRequestHeader('Accept', hdr);
            x.onreadystatechange = function () {
                if (x.readyState !== 4) return;
                var j = null;
                if (x.status >= 200 && x.status < 300) { try { j = JSON.parse(x.responseText); } catch (e) { j = null; } }
                end(!!j, j);
            };
            x.onerror = function () { end(false); };
            // raw.githubusercontent из некоторых сетей «висит» — его ждём недолго, дальше зеркала jsDelivr
            timer = setTimeout(function () { try { x.abort(); } catch (e) {} end(false); }, /^https:\/\/raw\.githubusercontent\.com\//.test(url) ? RAW_MS : NET_MS);
            x.send();
        } catch (e) { end(false); }
    };
    /** Первый ответивший адрес: ok(json, номер адреса) или fail(), ровно один раз. */
    function first(urls, hdr, ok, fail) {
        var i = 0;
        (function next() {
            if (i >= urls.length) return fail();
            var n = i, u = urls[i++];
            net(u, hdr, function (j) { try { ok(j, n); } catch (e) { log('ответ', e && e.message); } }, next);
        })();
    }
    function tmdbKey() { try { return Lampa.TMDB.key(); } catch (e) { return ''; } }
    /** Адреса TMDB для пути (path — без api_key и языка). */
    function tmdbUrls(path) {
        var q = path + (path.indexOf('?') < 0 ? '?' : '&') + 'api_key=' + tmdbKey() + '&language=ru', out = [], seen = {};
        var add = function (u) { if (u && !seen[u]) { seen[u] = 1; out.push(u); } };
        try { if (window.Lampa && Lampa.TMDB && fn(Lampa.TMDB, 'api')) add(Lampa.TMDB.api(q)); } catch (e) {}
        add('https://api.themoviedb.org/3/' + q);
        var http = false;
        try { http = window.location.protocol !== 'https:'; } catch (e) {}
        if (http) add('http://lampa.byskaz.ru/tmdb/api/3/' + q);
        return out;
    }
    var tmdbBase = 0;                                                  // адрес TMDB, который ответил последним
    function tmdb(path, ok, fail) {
        var urls = tmdbUrls(path), b = tmdbBase < urls.length ? tmdbBase : 0;
        urls = urls.slice(b).concat(urls.slice(0, b));
        first(urls, '', function (j, n) { tmdbBase = (n + b) % urls.length; ok(j); }, fail);
    }

    /* ---------- готовый индекс франшиз ---------- */

    /** Рабочее зеркало — и между запусками (bs_chrono_mirror): первое нажатие после запуска не ждёт лежащий адрес. */
    function mirrorSaved() { var n = parseInt(lsGet(KEY_MIRROR), 10); return n >= 0 && n < DATA.length ? n : 0; }
    var idx = null, idxWait = null, idxFailAt = 0, dataBase = mirrorSaved();
    /** Файл индекса с первого зеркала, чей ответ годится (want; нет want — любой JSON); рабочее зеркало помним.
     *  Не годится ни один — fail(последний ответ не того вида или null). */
    function dataGet(file, ok, fail, want) {
        var b = dataBase, urls = DATA.slice(b).concat(DATA.slice(0, b)), i = 0, other = null;
        (function next() {
            if (i >= urls.length) return fail(other);
            var n = i++;
            net(urls[n] + file, '', function (j) {
                if (want && !want(j)) { if (j) other = j; return next(); }
                var nb = (n + b) % DATA.length;
                if (nb !== dataBase) { dataBase = nb; lsSet(KEY_MIRROR, String(nb)); }
                try { ok(j); } catch (e) { log('ответ', e && e.message); }
            }, next);
        })();
    }
    /** Индекс v2: { b: номер сборки, s: частей, g: { номер франшизы: [id…] } }; номер франшизы постоянный между сборками. */
    function idxBuild(o) {
        if (!o || o.v !== 2 || typeof o.b !== 'string' || !o.b || !o.g || typeof o.g !== 'object' || isArr(o.g) || !(o.s > 0)) return null;
        var map = {}, size = {};
        // фильм в нескольких франшизах (старые сборки) — ведёт в ту, где фильмов больше
        Object.keys(o.g).forEach(function (fid) {
            var ids = o.g[fid];
            if (+fid > 0 && isArr(ids)) for (var i = 0; i < ids.length; i++) {
                if (!own(map, ids[i]) || ids.length > size[ids[i]]) { map[ids[i]] = +fid; size[ids[i]] = ids.length; }
            }
        });
        return { map: map, s: o.s, b: o.b, t: String(o.t || '') };
    }
    /** Сбой индекса помним и между запусками (bs_chrono_idxfail): пока ветки нет, ТВ не дёргает 5 зеркал при каждом старте. */
    function idxCooling() { var t = Math.max(idxFailAt, +(lsGet(IDX_FAIL) || 0)); return t > 0 && now() - t < IDX_COOL; }
    function idxFailed() { idxFailAt = now(); lsSet(IDX_FAIL, String(idxFailAt)); }
    /** Индекс: память → localStorage (7 дней) → зеркала. Не ответили — полчаса не спрашиваем (cb(null)).
     *  fresh — мимо памяти и localStorage (файл франшизы из другой сборки: индекс устарел). */
    function indexReady(cb, fresh) {
        if (idx && !fresh) return cb(idx);
        if (!fresh && idxCooling()) return cb(null);
        var saved = null;
        if (!fresh) {
            try { saved = JSON.parse(lsGet(IDX_KEY) || 'null'); } catch (e) { saved = null; }
            if (saved && saved.x > now() && (idx = idxBuild(saved.d))) return cb(idx);
        }
        if (idxWait) return idxWait.push(cb);
        idxWait = [cb];
        dataGet('index.json', function (j) {
            var ix = idxBuild(j);
            if (ix) {
                idx = ix;
                lsDel(IDX_FAIL);
                var txt = JSON.stringify({ x: now() + IDX_TTL, d: j });
                if (txt.length <= IDX_LS_MAX) lsSet(IDX_KEY, txt); else lsDel(IDX_KEY);
            } else if (!fresh) idxFailed();
            done();
        }, function () { if (!fresh) idxFailed(); done(); }, function (j) { return !!idxBuild(j); });
        function done() { var w = idxWait; idxWait = null; for (var i = 0; i < w.length; i++) { try { w[i](idx); } catch (e) { log('индекс', e && e.message); } } }
    }
    function inIndex(id) { return !!idx && own(idx.map, id) ? idx.map[id] : -1; }
    /**
     * Франшиза из индекса (общая для всех её фильмов; «Вы здесь» считает экран): cb(model|null). Файл другой сборки на
     * зеркале (jsDelivr ещё отдаёт старую) — берём с другого зеркала; ни на одном нет нашей — один раз свежий индекс;
     * не совпало и тогда — null (живой путь). Франшиза без текущего фильма — тоже null: не та схема.
     */
    function franchise(fid, curId, cb, again) {
        var b = idx.b, k = 'F' + b + ':' + fid, c = cacheGet(k);
        if (c !== undefined && okModel(c)) return cb(c.nodes[curId] ? c : null);   // битая запись кеша — как нет
        dataGet('f' + (fid % idx.s) + '.json', function (j) {
            var m = fromIndex(j.f[fid]);
            if (m) cachePut(k, m);
            cb(m && m.nodes[curId] ? m : null);
        }, function (other) {
            if (!other || again) return cb(null);
            indexReady(function (ix) {
                var nf = ix && ix.b !== b ? inIndex(curId) : -1;
                if (nf < 0) return cb(null);
                franchise(nf, curId, cb, true);
            }, true);
        }, function (j) { return !!j && j.b === b && !!j.f && typeof j.f === 'object'; });
    }
    /** Схема годится для экрана: линия из узлов, «по сюжету» — те же фильмы (иначе раскладка упадёт на пустом узле). */
    function okModel(c) {
        if (!c || typeof c !== 'object' || !c.nodes || typeof c.nodes !== 'object' || !isArr(c.main) || !c.main.length) return false;
        var i;
        for (i = 0; i < c.main.length; i++) if (!c.nodes[c.main[i]]) return false;
        if (c.story === null || c.story === undefined) return true;
        if (!isArr(c.story) || c.story.length !== c.main.length) return false;
        for (i = 0; i < c.story.length; i++) if (c.main.indexOf(c.story[i]) < 0) return false;
        return true;
    }
    /** Запись индекса → схема { title, main, story, nodes } (как у merge). */
    function fromIndex(f) {
        if (!f || !isArr(f.m) || f.m.length < 1 || !f.x || typeof f.x !== 'object') return null;
        var nodes = {}, kinds = { m: 'main', p: 'pre', s: 'spin' };
        Object.keys(f.x).forEach(function (id) {
            var a = f.x[id];
            if (!isArr(a) || !(+id > 0)) return;
            // a[6] — оригинальное название (сборки с 2.4.18; '' — то же, что русское): по нему Lampa хранит просмотр
            nodes[id] = { id: +id, t: str(a[0], 120), o: a.length > 6 ? str(a[6], 120) : '', d: okDate(a[1]), b: okPath(a[2]), p: okPath(a[3]), kind: kinds[a[4]] || 'spin', at: +a[5] || +f.m[0] };
        });
        var main = f.m.filter(function (id) { return nodes[id] && nodes[id].kind === 'main'; }).map(Number);
        if (main.length < 1 || Object.keys(nodes).length < 2) return null;
        var story = isArr(f.o) && f.o.length === main.length ? f.o.map(Number) : null, seen = {};
        // «по сюжету» — ровно фильмы линии, без повторов; иначе переключателя нет
        for (var i = 0; story && i < story.length; i++) { if (main.indexOf(story[i]) < 0 || seen[story[i]]) story = null; else seen[story[i]] = 1; }
        Object.keys(nodes).forEach(function (id) { if (nodes[id].kind !== 'main' && main.indexOf(nodes[id].at) < 0) nodes[id].at = main[0]; });
        // ru — русское название франшизы, u (сборщик с 2026-12-25) / shared / nonum — вселенная или сборник (без «Часть N»): поля новых сборок, старые — без них
        return { title: str(f.n, 120), ru: str(f.ru, 120), shared: !!(f.u || f.shared || f.nonum), main: main, story: story, nodes: nodes };
    }
    /** Wikidata с ТВ — только по нажатию, для фильма не из индекса; после любой ошибки — полчаса тишины. */
    function wdCooling() { var t = +(lsGet(KEY_WD_COOL) || 0); return t > 0 && now() - t < WD_COOL; }
    function wdCool() { lsSet(KEY_WD_COOL, String(now())); }

    /* ---------- Wikidata ---------- */

    var PFX = 'PREFIX wd: <http://www.wikidata.org/entity/> PREFIX wdt: <http://www.wikidata.org/prop/direct/> ' +
        'PREFIX p: <http://www.wikidata.org/prop/> PREFIX ps: <http://www.wikidata.org/prop/statement/> ' +
        'PREFIX pq: <http://www.wikidata.org/prop/qualifier/> PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#> ';
    /** Фильмы, связанные с фильмом TMDB id: его серии (кроме списков студий) и франшизы (его и его серий) — и он сам, если
     *  он в серии. Для каждого — id TMDB, серии с номером, дата выхода, название по-русски. Одна группа без UNION: с UNION
     *  обе базы (WDQS и QLever) считают каждую ветку отдельно по всей Wikidata и не укладываются в 30 с; так — 1–2 с.
     *  Соседи только по P155/P156 (без серии и франшизы) не попадают — у таких фильмов почти всегда есть коллекция TMDB. */
    function sparql(id) {
        return PFX + 'SELECT ?t ?s ?o ?d ?l ?n WHERE { ?m wdt:P4947 "' + (parseInt(id, 10) || 0) + '" . ' +
            '?m wdt:P179|wdt:P8345|wdt:P179/wdt:P8345 ?x . FILTER NOT EXISTS { ?x wdt:P31 wd:Q13406463 } ' +
            '?f wdt:P179|wdt:P8345 ?x . ?f wdt:P4947 ?t . ' +
            'OPTIONAL { ?f p:P179 ?st . ?st ps:P179 ?s . FILTER NOT EXISTS { ?s wdt:P31 wd:Q13406463 } OPTIONAL { ?st pq:P1545 ?o } OPTIONAL { ?s rdfs:label ?n . FILTER(LANG(?n) = "ru") } } ' +
            'OPTIONAL { ?f wdt:P577 ?d } OPTIONAL { ?f rdfs:label ?l . FILTER(LANG(?l) = "ru") } } LIMIT 4000';
    }
    function qid(u) { var m = /(Q\d+)$/.exec(String(u || '')); return m ? m[1] : ''; }
    /** Ответ SPARQL → { self: есть ли фильм в Wikidata, films: { id: { s: {серия: номер|''}, d: дата, l: название } } }. */
    function parseWd(json, id) {
        var rows = json && json.results && isArr(json.results.bindings) ? json.results.bindings : null;
        if (!rows) return null;
        var films = {}, names = {}, self = false;
        for (var i = 0; i < rows.length; i++) {
            var r = rows[i] || {}, t = r.t && parseInt(r.t.value, 10);
            if (!(t > 0) || String(t) !== String(r.t.value)) continue;
            var f = films[t] || (films[t] = { s: {}, d: '', l: '' });
            if (t === +id) self = true;
            var s = r.s && qid(r.s.value);
            if (s) {
                var o = r.o && /^\d{1,3}$/.test(String(r.o.value)) ? +r.o.value : '';
                if (!own(f.s, s) || (f.s[s] === '' && o !== '')) f.s[s] = o;
            }
            var d = r.d && okDate(r.d.value);
            if (d && (!f.d || d < f.d)) f.d = d;
            if (r.l && r.l.value && !f.l) f.l = str(r.l.value, 120);
            if (s && r.n && r.n.value && !own(names, s)) names[s] = str(r.n.value, 120);
        }
        return { self: self, films: films, names: names };
    }
    function wdLoad(id, ok, fail) {
        var k = 'w' + id, c = cacheGet(k);
        if (c !== undefined) return ok(c);
        if (wdCooling()) return fail();
        var q = encodeURIComponent(sparql(id));
        first(WD_URLS.map(function (u) { return u + q; }), 'application/sparql-results+json', function (j) {
            var w = parseWd(j, id);
            if (!w) return fail();
            cachePut(k, w, Object.keys(w.films).length > 1 ? TTL : NEG_TTL);
            ok(w);
        }, function () { wdCool(); fail(); });
    }

    /* ---------- TMDB: коллекция и сведения о фильме ---------- */

    function slimPart(p) {
        if (!p || !(parseInt(p.id, 10) > 0) || p.media_type === 'tv') return null;
        return { id: parseInt(p.id, 10), t: str(p.title || p.original_title, 120), o: str(p.original_title, 120), d: okDate(p.release_date),
            b: okPath(p.backdrop_path), p: okPath(p.poster_path), r: parseInt(p.runtime, 10) > 0 ? parseInt(p.runtime, 10) : 0 };
    }
    function collName(n) {
        return str(n, 120).replace(/\s*\((Коллекция|коллекция|Collection|collection)\)\s*$/, '').replace(/^(Коллекция|Collection)\s*:?\s*/, '')
            .replace(/\s*(—|-|:)?\s*(Коллекция|коллекция|Collection)$/, '');
    }
    /** Коллекцию Lampa уже загрузила вместе с карточкой (data.collection) — берём её, без своего запроса (только в память). */
    function collSeed(cid, j) {
        if (!(cid > 0) || !j || !isArr(j.parts)) return null;
        var parts = [];
        for (var i = 0; i < j.parts.length; i++) { var p = slimPart(j.parts[i]); if (p) parts.push(p); }
        var v = { n: collName(j.name), parts: parts };
        mem['c' + cid] = { x: now() + TTL, v: v };
        return v;
    }
    function collLoad(cid, ok, fail) {
        var k = 'c' + cid, c = cacheGet(k);
        if (c !== undefined) return ok(c);
        tmdb('collection/' + cid, function (j) {
            if (!j || !isArr(j.parts)) return fail();
            var parts = [];
            for (var i = 0; i < j.parts.length; i++) { var p = slimPart(j.parts[i]); if (p) parts.push(p); }
            var v = { n: collName(j.name), parts: parts };
            cachePut(k, v, parts.length > 1 ? TTL : NEG_TTL);
            ok(v);
        }, fail);
    }
    /** Флаги ключевых слов TMDB: pre — приквел, spin — ответвление. */
    function kwFlags(m) {
        var list = m && m.keywords ? (m.keywords.keywords || m.keywords.results || []) : [], f = { pre: false, spin: false };
        if (!isArr(list)) return f;
        for (var i = 0; i < list.length; i++) {
            var n = String((list[i] && list[i].name) || '').toLowerCase();
            if (n === 'prequel') f.pre = true;
            if (n === 'spin off' || n === 'spin-off' || n === 'spinoff') f.spin = true;
        }
        return f;
    }
    function detLoad(id, cb) {
        tmdb('movie/' + id + '?append_to_response=keywords', function (j) {
            var p = slimPart(j);
            if (!p) return cb(null);
            var f = kwFlags(j);
            p.k = (f.pre ? 'p' : '') + (f.spin ? 's' : '');
            cb(p);
        }, function () { cb(null); });
    }
    /** Сведения о фильмах по списку id (по DET_PAR сразу): cb({id: part}). */
    function detAll(ids, cb) {
        var out = {}, i = 0, live = 0, left = ids.length;
        if (!left) return cb(out);
        var pump = function () {
            while (live < DET_PAR && i < ids.length) {
                (function (id) {
                    live++;
                    detLoad(id, function (p) {
                        live--; left--;
                        if (p) out[id] = p;
                        if (!left) cb(out); else pump();
                    });
                })(ids[i++]);
            }
        };
        pump();
    }

    /* ---------- схема: линия, приквелы, ответвления ---------- */

    function copy(o) { var r = {}; Object.keys(o).forEach(function (k) { r[k] = o[k]; }); return r; }
    function byDate(a, b) {
        var x = a.d || '9999', y = b.d || '9999';
        return x < y ? -1 : x > y ? 1 : a.id - b.id;
    }
    /** Главная серия Wikidata: больше всего частей коллекции, потом — с текущим фильмом, потом — больше фильмов.
     *  Открыли ответвление (big — у фильма слово «spin off»: «Изгой-один», «Миньоны») — самая большая серия франшизы,
     *  чтобы линия была та же, что из карточек основной серии. */
    function mainSeries(films, partIds, curId, big) {
        var score = {}, best = '', bs = null;
        Object.keys(films).forEach(function (id) {
            Object.keys(films[id].s).forEach(function (s) {
                var c = score[s] || (score[s] = { inP: 0, cur: 0, n: 0 });
                c.n++;
                if (partIds[id]) c.inP++;
                if (+id === curId) c.cur = 1;
            });
        });
        Object.keys(score).forEach(function (s) {
            var c = score[s];
            if (c.n < 2) return;
            if (big ? !bs || c.n > bs.n || (c.n === bs.n && c.inP > bs.inP) :
                !bs || c.inP > bs.inP || (c.inP === bs.inP && (c.cur > bs.cur || (c.cur === bs.cur && c.n > bs.n)))) { bs = c; best = s; }
        });
        return best;
    }
    /**
     * Собрать схему. in: { cur: {id,t,o,d,b,p,k}, coll: {n, parts[]}|null, wd: parseWd()|null, det: {id: part}, today }.
     * Вернёт null (связей нет) или { title, main: [id по выходу], story: [id по сюжету]|null, nodes: {id: узел} },
     * узел: { id, t, o, d, b, p, kind: 'main'|'pre'|'spin', at: id фильма на линии }. «Вы здесь» и «скоро» считает экран
     * (схема общая для всех фильмов франшизы).
     */
    function merge(inp) {
        var cur = inp.cur, coll = inp.coll, wd = inp.wd, det = inp.det || {}, miss = inp.miss || {};
        if (!cur || !(cur.id > 0)) return null;
        var nodes = {}, partIds = {}, films = wd && wd.films ? wd.films : {}, i;
        var put = function (p) {
            if (!p || !(p.id > 0)) return;
            var n = nodes[p.id] || (nodes[p.id] = { id: p.id, t: '', o: '', d: '', b: '', p: '', k: '' });
            ['t', 'o', 'd', 'b', 'p', 'k', 'r'].forEach(function (f) { if (!n[f] && p[f]) n[f] = p[f]; });
        };
        put(cur);
        if (coll && isArr(coll.parts)) for (i = 0; i < coll.parts.length; i++) { put(coll.parts[i]); partIds[coll.parts[i].id] = 1; }
        Object.keys(films).forEach(function (id) { put({ id: +id, t: films[id].l, d: films[id].d }); });
        Object.keys(det).forEach(function (id) { put(det[id]); });
        // короткометражки (пролог, мультфильм-вставка, < SHORT_MIN минут) — не части истории; id из Wikidata, которого
        // в TMDB нет (miss: сведения не пришли, хотя сеть работала), и фильм без названия — не показываем
        Object.keys(nodes).forEach(function (id) {
            var n = nodes[id];
            if (+id === cur.id) return;
            if ((n.r > 0 && n.r < SHORT_MIN) || (!partIds[id] && (miss[id] || !(n.t || n.o)))) delete nodes[id];
        });
        var ids = Object.keys(nodes).map(Number);
        if (ids.length < 2) return null;
        // основная линия
        var curSpin = /s/.test(cur.k || ''), ser = mainSeries(films, partIds, cur.id, curSpin), inSer = {}, nPart = 0, main = {};
        if (ser) Object.keys(films).forEach(function (id) { if (own(films[id].s, ser) && nodes[id]) inSer[id] = 1; });
        Object.keys(partIds).forEach(function (id) { if (nodes[id]) { nPart++; main[id] = 1; } });
        var serParts = 0, nSer = Object.keys(inSer).length, cnt = function () { return Object.keys(main).length; };
        Object.keys(inSer).forEach(function (id) { if (partIds[id]) serParts++; });
        if (ser && curSpin && !inSer[cur.id] && nSer >= 2) main = copy(inSer);   // открыли ответвление: линия — серия франшизы
        else if (ser && (serParts >= 2 || !nPart || inSer[cur.id])) {
            Object.keys(inSer).forEach(function (id) { main[id] = 1; });
            // часть коллекции, которую Wikidata знает, но не в серии (у «Форсажа» — «Хоббс и Шоу») — ответвление
            if (serParts >= 2) Object.keys(partIds).forEach(function (id) { if (own(films, id) && !inSer[id]) delete main[id]; });
        }
        // ключевое слово TMDB «spin off» — ответвление (на линии остаются хотя бы два фильма)
        var spinOff = ids.filter(function (id) { return main[id] && /s/.test(nodes[id].k || ''); });
        if (cnt() - spinOff.length >= 2) spinOff.forEach(function (id) { delete main[id]; });
        if (cnt() < 2) { main = {}; ids.forEach(function (id) { main[id] = 1; }); }   // одна цепочка без серии
        var line = ids.filter(function (id) { return main[id]; }).map(function (id) { return nodes[id]; }).sort(byDate);
        var lineIds = line.map(function (n) { return n.id; });
        // по сюжету — номера в серии Wikidata, если они есть у всех фильмов линии и не повторяются
        var story = null;
        if (ser) {
            var ords = {}, okOrd = true;
            line.forEach(function (n) {
                var f = films[n.id], o = f && own(f.s, ser) ? f.s[ser] : '';
                if (o === '' || ords[o]) okOrd = false; else ords[o] = n.id;
            });
            if (okOrd) {
                var st = line.slice().sort(function (a, b) { return films[a.id].s[ser] - films[b.id].s[ser]; }).map(function (n) { return n.id; });
                if (st.join() !== lineIds.join()) story = st;
            }
        }
        // ответвления: приквел — к самому раннему фильму линии; остальное — к последнему вышедшему до него
        var branches = ids.filter(function (id) { return !main[id]; }).map(function (id) { return nodes[id]; }).sort(byDate);
        if (branches.length > NODES_MAX - line.length) branches = branches.slice(0, Math.max(0, NODES_MAX - line.length));
        var out = {};
        line.forEach(function (n) { out[n.id] = node(n, 'main', n.id); });
        branches.forEach(function (n) {
            var pre = /p/.test(n.k || ''), at = line[0].id;
            if (!pre && n.d) for (var j = 0; j < line.length; j++) if (line[j].d && line[j].d <= n.d) at = line[j].id;
            out[n.id] = node(n, pre ? 'pre' : 'spin', at);
        });
        function node(n, kind, at) {
            var d = n.d || '';
            return { id: n.id, t: n.t || n.o || '', o: n.o || '', d: d, b: n.b || '', p: n.p || '', kind: kind, at: at };
        }
        // название: серия Wikidata, если линия шире коллекции (MCU, а не «Железный человек»); иначе коллекция TMDB
        var serName = ser && wd && wd.names ? wd.names[ser] || '' : '', wide = !coll || lineIds.some(function (id) { return !partIds[id]; });
        var title = (wide && serName) || (coll && coll.n) || serName || cur.t || '';
        return { title: title, main: lineIds, story: story, nodes: out };
    }

    /**
     * Раскладка схемы для режима ('story' | 'release'): колонки по линии; ответвления — в колонке своего фильма, если их
     * у фильма несколько с одной стороны — в следующих колонках. Вернёт { cols, order: [id линии], cells: [{id,col,row}] },
     * row: -1 над линией, 0 линия, 1 под линией.
     */
    function layout(model, mode) {
        var order = mode === 'story' && model.story ? model.story : model.main, cells = [], cols = order.length;
        var by = { '-1': {}, '1': {} };
        Object.keys(model.nodes).forEach(function (id) {
            var n = model.nodes[id];
            if (n.kind === 'main') return;
            var m = by[n.kind === 'pre' ? '-1' : '1'];
            (m[n.at] || (m[n.at] = [])).push(n);
        });
        order.forEach(function (id, i) { cells.push({ id: id, col: i, row: 0 }); });
        // ветки — в своём ряду над / под линией, у своего фильма; занято — правее. Колонок линии не занимают:
        // линия идёт без пропусков, а ряд веток может уйти правее конца линии
        [-1, 1].forEach(function (row) {
            var last = -1, m = by[String(row)];
            order.forEach(function (id, i) {
                (m[id] || []).sort(byDate).forEach(function (n) {
                    var col = Math.max(i, last + 1);
                    last = col;
                    cells.push({ id: n.id, col: col, row: row, at: i });
                    if (col + 1 > cols) cols = col + 1;
                });
            });
        });
        return { cols: cols, order: order, cells: cells };
    }

    /** Куда идёт фокус пультом: from — {id,row,col}; dir — 'left'|'right'|'up'|'down'. null — некуда (дальше шапка). */
    function step(lay, from, dir) {
        if (!from) return null;
        var c = lay.cells, i, best = null, dist = 1e9;
        if (dir === 'left' || dir === 'right') {
            var sign = dir === 'right' ? 1 : -1;
            for (i = 0; i < c.length; i++) {
                if (c[i].row !== from.row) continue;
                var dx = (c[i].col - from.col) * sign;
                if (dx > 0 && dx < dist) { dist = dx; best = c[i]; }
            }
            return best;
        }
        var want = dir === 'up' ? from.row - 1 : from.row + 1;
        if (want < -1 || want > 1) return null;
        if (want === 0 && from.at !== undefined) for (i = 0; i < c.length; i++) if (c[i].row === 0 && c[i].col === from.at) return c[i];   // с ветки — к своему фильму
        for (i = 0; i < c.length; i++) {
            if (c[i].row !== want) continue;
            var dd = Math.abs(c[i].col - from.col);
            if (dd < dist) { dist = dd; best = c[i]; }
        }
        // с линии на ответвление — только если оно рядом (до 2 колонок), иначе фокус не прыгает через полэкрана;
        // с ответвления на линию — к ближайшему фильму линии
        return from.row === 0 && dist > 2 ? null : best;
    }

    /* ---------- просмотрено ---------- */

    /** 'done' — досмотрен (≥ 85 % или в «Просмотрено»), число 1–84 — начат (процент), 0 — нет. */
    function watched(n) {
        var card = { id: n.id, title: n.t, original_title: n.o || n.t, release_date: n.d, source: 'tmdb' }, p = 0, fav = null;
        try { if (Lampa.Favorite && fn(Lampa.Favorite, 'check')) fav = Lampa.Favorite.check(card); } catch (e) { fav = null; }
        if (fav && fav.viewed) return 'done';
        try { if (Lampa.Timeline && fn(Lampa.Timeline, 'watched') && card.original_title) p = +Lampa.Timeline.watched(card) || 0; } catch (e) { p = 0; }
        if (p >= 85) return 'done';
        return p > 0 ? Math.round(p) : 0;
    }

    /** Следующий по порядку: первый не просмотренный (не ✓) вышедший фильм линии после последнего досмотренного — по сюжету,
     *  если выбран и есть, иначе по выходу; всё вышедшее досмотрено — null. */
    function nextOf(model, mode, skip) {
        var order = mode === 'story' && model.story ? model.story : model.main, day = today(), last = -1, i, n;
        // после последнего просмотренного (посмотрел «Эпизод IV» — дальше «Эпизод V», а не «Эпизод I»); дальше нечего — с начала
        for (i = 0; i < order.length; i++) if ((n = model.nodes[order[i]]) && watched(n) === 'done') last = i;
        // ничего не досмотрено — дальше фильма, с которого открыт экран (открыл B из A → B → C — «Следующий» C, а не A)
        if (last < 0 && skip != null) for (i = 0; i < order.length; i++) if (String(order[i]) === String(skip)) last = i;
        for (var k = 1; k <= order.length; k++) {
            n = model.nodes[order[(last + k) % order.length]];
            // skip — фильм, с которого открыт экран: кнопка «Следующий» на него же бессмысленна
            if (n && !soonOf(n, day) && watched(n) !== 'done' && String(n.id) !== String(skip)) return n;
        }
        return null;
    }
    /** Посмотрено из вышедших фильмов линии: { done, total }. */
    function progress(model) {
        var day = today(), o = { done: 0, total: 0 };
        model.main.forEach(function (id) {
            var n = model.nodes[id];
            if (!n || soonOf(n, day)) return;
            o.total++;
            if (watched(n) === 'done') o.done++;
        });
        return o;
    }
    /** Схема фильма, уже лежащая в кеше (индекс в памяти): без запросов; нет — null. */
    function cached(id) {
        var fid = inIndex(id), c = fid >= 0 && idx ? cacheGet('F' + idx.b + ':' + fid) : cacheGet('m' + id);
        return c && okModel(c) && c.nodes[id] ? c : null;
    }

    /* ---------- ряд «Продолжить историю» на главной «Стрима» (обзор 2026-12-24, п. 10) ----------
     *  Франшизы из индекса, где человек досмотрел фильм (история Lampa и память «Продолжить» bscontinue — по ✓ Lampa), и
     *  у которых есть вышедший не просмотренный фильм: карточка — следующий по порядку. Только свои данные: индекс и схемы
     *  франшиз из кеша; чего нет — догружаем после показа главной, отложенно, не больше STORY_FETCH файлов за запуск
     *  (дальше — кеш 7 дней). Пусто — ряда нет. Выключается в «Sunic Apps → Интерфейс» (bs_chrono_row). */
    var KEY_ROW = 'bs_chrono_row', STORY_FETCH = 3, STORY_CANDS = 80, STORY_MAX = 20, STORY_WAIT = 4000, storyRun = false, storyGot = 0;
    function storyOn() { return lsGet(KEY_ROW) !== 'false'; }
    /** Досмотренные фильмы из индекса — по одному на франшизу, свежие первыми: [{ fid, id }]. */
    function storyCands() {
        if (!idx) return [];
        var list = [], out = [], seen = {}, i;
        try { list = (Lampa.Favorite && fn(Lampa.Favorite, 'get') ? Lampa.Favorite.get({ type: 'history' }) : []) || []; } catch (e) { list = []; }
        var recs = [];
        try { recs = window.BSContinue && fn(window.BSContinue, '_load') ? window.BSContinue._load() || [] : []; } catch (e) { recs = []; }
        var done = {};
        for (i = 0; i < recs.length; i++) if (recs[i] && recs[i].card && recs[i].done) { done[recs[i].card.id] = 1; list = list.concat([recs[i].card]); }
        for (i = 0; i < list.length && i < STORY_CANDS; i++) {
            var c = list[i] || {}, id = tmdbId(c), fid = id ? inIndex(id) : -1;
            if (fid < 0 || seen[fid]) continue;
            if (!done[id] && watched({ id: id, t: str(c.title || c.original_title, 120), o: str(c.original_title, 120), d: c.release_date }) !== 'done') continue;
            seen[fid] = 1;
            out.push({ fid: fid, id: id });
        }
        return out;
    }
    /** Карточки ряда — синхронно, только из кеша (на главной сеть не ждём). */
    function storyCards() {
        if (storyOn() && !idx) indexReady(function () {});           // индекс из localStorage — сразу (сеть — как при запуске)
        if (!storyOn() || !idx) return [];
        var out = [], mode = lsGet(KEY_MODE) === 'release' ? 'release' : 'story';
        storyCands().forEach(function (c) {
            if (out.length >= STORY_MAX) return;
            var m = cacheGet('F' + idx.b + ':' + c.fid);
            if (!m || !okModel(m) || !m.nodes[c.id]) return;
            var n = nextOf(m, mode);
            if (n) out.push({ id: n.id, title: n.t, original_title: n.o || n.t, release_date: n.d, poster_path: n.p, backdrop_path: n.b, source: 'tmdb', bs_story: niceTitle(m) });
        });
        return out;
    }
    /** Недостающие схемы франшиз — после показа главной, один раз за запуск, по одной, не больше STORY_FETCH. */
    function storyWarm() {
        if (storyRun || !storyOn()) return;
        storyRun = true;
        setTimeout(function () {
            indexReady(function (ix) {
                if (!ix) return;
                var need = storyCands().filter(function (c) { var m = cacheGet('F' + ix.b + ':' + c.fid); return !m || !okModel(m) || !m.nodes[c.id]; });
                (function next() {
                    var c = need.shift();
                    if (!c || storyGot >= STORY_FETCH) return;
                    storyGot++;
                    franchise(c.fid, c.id, function () { next(); });
                })();
            });
        }, STORY_WAIT);
    }

    /* ---------- загрузка схемы ---------- */

    function curOf(m) {
        var p = slimPart({ id: tmdbId(m), title: m.title, original_title: m.original_title, release_date: m.release_date,
            backdrop_path: m.backdrop_path, poster_path: m.poster_path });
        if (!p) return null;
        var f = kwFlags(m);
        p.k = (f.pre ? 'p' : '') + (f.spin ? 's' : '');
        p.c = m.belongs_to_collection && parseInt(m.belongs_to_collection.id, 10) > 0 ? parseInt(m.belongs_to_collection.id, 10) : 0;
        return p;
    }
    /** Есть ли у фильма связанные фильмы: cb(true|false). Только свои данные: готовый индекс (раз в неделю с зеркал)
     *  или коллекция TMDB из данных карточки. Ни TMDB, ни Wikidata при открытии карточки не спрашиваем. */
    function probe(m, cb, coll) {
        var cur = curOf(m || {});
        if (!cur) return cb(false);
        var seeded = cur.c ? collSeed(cur.c, coll) : null;
        if (seeded && seeded.parts.length > 1) return cb(true);       // коллекция из одного фильма или без частей — решает индекс
        indexReady(function () { cb(inIndex(cur.id) >= 0); });
    }
    /**
     * Схема для фильма по нажатию: cb(model|null, 'net'|''). Фильм в индексе — его франшиза (один файл с зеркал, потом из
     * кеша). Нет в индексе, есть коллекция — коллекция TMDB, Wikidata (если не остывает после ошибки) и сведения о фильмах
     * вне коллекции (не больше DET_MAX); на всё — не дольше DEADLINE, что успело, то и рисуем.
     */
    function load(m, cb) {
        var cur = curOf(m || {});
        if (!cur) return cb(null, '');
        indexReady(function () {
            var fid = inIndex(cur.id);
            if (fid >= 0) return franchise(fid, cur.id, function (model) { if (model) cb(model, ''); else live(cur, cb); });
            live(cur, cb);
        });
    }
    function live(cur, cb) {
        var k = 'm' + cur.id, c = cacheGet(k);
        if (c !== undefined && (c === null || okModel(c))) return cb(c, '');
        if (!cur.c) return cb(null, '');
        var coll = null, wd = null, wait = 2, failed = 0, over = false, timer = setTimeout(function () { finish({}, true); }, DEADLINE);
        function finish(det, late) {
            if (over) return;
            over = true;
            clearTimeout(timer);
            var model = null, miss = {}, got = Object.keys(det).filter(function (x) { return x !== '__need'; }).length;
            if (got && det.__need) det.__need.forEach(function (id) { if (!det[id]) miss[id] = 1; });   // сеть работала, а фильма в TMDB нет
            delete det.__need;
            if (coll || wd) { try { model = merge({ cur: cur, coll: coll, wd: wd, det: det, miss: miss }); } catch (e) { log('схема', e && e.message); } }
            if (!failed && !late && (coll || wd)) cachePut(k, model, model ? TTL : NEG_TTL);   // не успели к сроку — схема неполная, не кешируем
            cb(model, !coll && !wd ? 'net' : '');
        }
        var fin = function () {
            if (--wait || over) return;
            if (!coll && !wd) return finish({});
            var partIds = {}, need = [];
            if (coll) coll.parts.forEach(function (p) { partIds[p.id] = 1; });
            if (wd) Object.keys(wd.films).forEach(function (id) { if (+id !== cur.id && !partIds[id]) need.push(+id); });
            // ближние по дате к этому фильму — первыми; части коллекции уже со всем нужным (кроме ключевых слов)
            var near = function (id) { var f = wd && wd.films[id], d = Date.parse((f && f.d) || '') || 4e12, c0 = Date.parse(cur.d || '') || 0; return Math.abs(d - c0); };
            need = need.sort(function (a, b) { return near(a) - near(b); }).slice(0, DET_MAX);
            detAll(need, function (det) { det.__need = need; finish(det); });
        };
        collLoad(cur.c, function (v) { coll = v; fin(); }, function () { failed++; fin(); });
        wdLoad(cur.id, function (w) { wd = w; fin(); }, function () { failed++; fin(); });
    }

    /* ---------- кнопка на карточке ---------- */

    function onFull(e) {
        if (!e || (e.type !== 'complite' && e.type !== 'complete') || !e.body || !enabled()) return;
        var m = (e.data && e.data.movie) || {};
        if (!tmdbId(m)) return;
        probe(m, function (has) {
            if (!has || !enabled()) return;
            try { addButton(e, m); } catch (x) { log('кнопка', x && x.message); }
        }, e.data && e.data.collection);
    }
    function onScreen(el) { try { return !!el && document.body.contains(el); } catch (e) { return false; } }
    function place(cont, btn) {
        var after = cont.find('> .bs-watch, > .button--priority').last();
        if (!after.length) after = cont.find('> .button--play').first();
        if (after.length) after.after(btn); else cont.prepend(btn);
    }
    function addButton(e, m) {
        var body = e.body, cont = body.find('.full-start-new__buttons').first();
        if (!cont.length) cont = body.find('.full-start__buttons').first();
        if (!cont.length || !onScreen(cont[0]) || cont.find('.bs-chrono-btn').length) return;
        var b = document.createElement('div'), span = document.createElement('span');
        b.className = 'full-start__button selector bs-chrono-btn';
        b.innerHTML = ICON;
        // схема франшизы уже в кеше (открывали «Хронологию») и что-то посмотрено — «Хронология · 3/11»; запросов нет
        var cm = cached(tmdbId(m)), pg = cm ? progress(cm) : null;
        span.textContent = 'Хронология' + (pg && pg.done ? ' · ' + pg.done + '/' + pg.total : '');
        b.appendChild(span);
        var btn = $(b), link = function () { try { if (e.link && e.link.items && e.link.items[0]) e.link.items[0].last = b; } catch (x) {} };
        btn.on('hover:focus', link).on('hover:enter', function () { link(); open(m); });
        place(cont, btn);
        try {
            if (cont.find('.focus').length && fn(Lampa.Controller, 'collectionAppend')) Lampa.Controller.collectionAppend(b);
        } catch (x) {}
    }
    /** bsmenu.js поставил свою «Смотреть» (событие 'bs_watch') — встаём сразу за ней. */
    function onWatch(e) {
        try {
            var cont = e && e.body ? e.body.find('.full-start-new__buttons').first() : null, btn = cont && cont.length ? cont.find('> .bs-chrono-btn') : null;
            if (btn && btn.length && !btn.prev().is('.bs-watch, .button--priority')) place(cont, btn.first());
        } catch (x) { log('кнопка', x && x.message); }
    }
    function open(m) {
        var card = { id: tmdbId(m), title: m.title || '', original_title: m.original_title || '', release_date: m.release_date || '',
            backdrop_path: m.backdrop_path || '', poster_path: m.poster_path || '', source: 'tmdb', keywords: m.keywords,
            belongs_to_collection: m.belongs_to_collection ? { id: m.belongs_to_collection.id } : null };
        Lampa.Activity.push({ url: '', title: 'Хронология', component: COMP, card: card, page: 1 });
    }

    /* ---------- экран «Хронология» ---------- */

    /** Общее начало названий фильмов линии до последнего «:» / «.» / «–» с пробелом («Звёздные войны:»); '' — нет. */
    function commonPrefix(t) {
        var p = t[0] || '', i, j, k = -1;
        if (t.length < 2) return '';
        for (i = 1; i < t.length; i++) while (p && t[i].indexOf(p) !== 0) p = p.slice(0, -1);
        for (j = 2; j < p.length; j++) if (/[:.–—-]/.test(p.charAt(j)) && t[0].charAt(j + 1) === ' ') k = j;
        if (k < 2) return '';
        p = t[0].slice(0, k + 1);
        for (i = 0; i < t.length; i++) if (!t[i].slice(p.length).replace(/^\s+/, '')) return '';
        return p;
    }
    function fold(s) { return String(s || '').toLowerCase().replace(/\u0451/g, '\u0435').replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, ''); }
    /** Начало названия до первого разделителя («Хоббит: Пустошь Смауга» → Хоббит / Пустошь Смауга); нет — null. */
    function headOf(t) { var m = /^(.{2,}?)(: | \u2013 | \u2014 | - )(.{2,})$/.exec(String(t || '')); return m ? { head: m[1], rest: m[3] } : null; }
    function cut(n, pre) {
        var t = String(n.t || n.o || '');
        return pre && t.indexOf(pre) === 0 && t.length > pre.length + 1 ? t.slice(pre.length).replace(/^\s+/, '') : t;
    }
    /**
     * Названия на узлах (обзор 2026-12-24, B4: «Властелин колец:…» ×3 — не различить): общее начало всей линии
     * («Звёздные войны:»); иначе начало до разделителя, если оно такое же у соседа по линии или это имя франшизы
     * («Властелин колец: Две крепости» → «Две крепости», «Форсаж: Хоббс и Шоу» → «Хоббс и Шоу»). Ответвления — без
     * начала линии и без хвоста с именем франшизы («Изгой-один: Звёздные войны. Истории» → «Изгой-один») или без начала,
     * общего с линией. Полное название — в строке внизу. Вернёт { id: название }.
     */
    function labels(model, order) {
        order = order || model.main;
        var titles = order.map(function (id) { return String((model.nodes[id] || {}).t || ''); }), pre = commonPrefix(titles), out = {}, heads = {}, ft = fold(model.title);
        var hs = titles.map(function (t) { var h = headOf(t); if (h) heads[fold(h.head)] = 1; return h; });
        order.forEach(function (id, i) {
            var n = model.nodes[id], t = cut(n, pre), h = hs[i];
            if (t === String(n.t || n.o || '') && h) {
                var f = fold(h.head), near = (i > 0 && hs[i - 1] && fold(hs[i - 1].head) === f) || (i < hs.length - 1 && hs[i + 1] && fold(hs[i + 1].head) === f);
                if (near || f === ft) t = h.rest;
            }
            out[id] = t;
        });
        Object.keys(model.nodes).forEach(function (id) {
            var n = model.nodes[id];
            if (own(out, id)) return;
            var t = cut(n, pre), base = String(pre || '').replace(/[\s:.\u2013\u2014-]+$/, ''), k = t.indexOf(': '), h;
            if (base.length > 2 && k > 1 && t.slice(k + 2).indexOf(base) >= 0) t = t.slice(0, k);
            else if (t === String(n.t || n.o || '') && (h = headOf(t)) && (heads[fold(h.head)] || fold(h.head) === ft)) t = h.rest;
            out[id] = t;
        });
        return out;
    }
    /** Название франшизы на экране (B5): русское из данных (ru), если есть; без «Collection»; латиница — общее русское
     *  начало названий линии («Godzilla Collection» → «Годзилла»); первая буква заглавная. */
    function niceTitle(model) {
        var cyr = /[\u0430-\u044f\u0451]/i, t = model.ru && cyr.test(model.ru) ? model.ru : String(model.title || '');
        t = collName(t).replace(/\s*(Colecci[o\u00f3]n|Collection|\u041a\u043e\u043b\u043b\u0435\u043a\u0446\u0438\u044f)\s*$/i, '');
        if (!cyr.test(t) && isArr(model.main) && model.main.length > 1) {
            var p = commonPrefix(model.main.map(function (id) { return String((model.nodes[id] || {}).t || ''); })).replace(/[\s:.\u2013\u2014-]+$/, '');
            if (cyr.test(p)) t = p;
        }
        return t ? t.charAt(0).toUpperCase() + t.slice(1) : '';
    }
    /** Вселенная или сборник, а не одна история (B8: «Часть 42» у MCU, «Часть 5» у Бонда): флаг данных (shared / nonum),
     *  больше 12 фильмов на линии или названия линии не продолжения друг друга (меньше половины делят слово от 4 букв
     *  с другим фильмом линии или с именем франшизы). Тогда на узлах год вместо «Часть N». */
    function shared(model, order) {
        order = order || model.main;
        if (model.shared) return true;
        if (order.length > 12) return true;
        if (order.length < 3) return false;
        var words = function (t) { return fold(t).split(/[^a-z\u0430-\u044f0-9]+/).filter(function (w) { return w.length >= 4; }); };
        var sets = order.map(function (id) { return words((model.nodes[id] || {}).t); }), tw = words(model.title), linked = 0;
        sets.forEach(function (ws, i) {
            var hit = ws.some(function (w) {
                if (tw.indexOf(w) >= 0) return true;
                for (var j = 0; j < sets.length; j++) if (j !== i && sets[j].indexOf(w) >= 0) return true;
                return false;
            });
            if (hit) linked++;
        });
        return linked < order.length / 2;
    }

    function div(cls, parent, text) {
        var d = document.createElement('div');
        if (cls) d.className = cls;
        if (text) d.textContent = text;
        if (parent) parent.appendChild(d);
        return d;
    }
    function img(path, size) { try { return path ? Lampa.Api.img(path, size) : ''; } catch (e) { return ''; } }
    function year(d) { return String(d || '').slice(0, 4); }

    // Шаг и ширина — в em экрана. В классике на ТВ видны пять частей, над ними и под ними — ответвления с низкими кадрами.
    var BASE_PX = 22;
    // br — высота узла ответвления: кадр + метка + название в две строки (аудит дизайна 15; было в одну — «Изгой-один: …»);
    // в «Стриме» кадр ответвления ниже (2.4em, рамка фокуса верхней ветви не срезается), чтобы обе ветви и линия помещались по высоте
    var LAY = { c: { pitch: 15.05, nw: 13.7, hw: 14, mh: 11.5, up: 0.35, br: 7.65, gap: 1.3 },
        s: { pitch: 13.6, nw: 11, hw: 12, mh: 12.6, up: 0.6, br: 7.85, gap: 1.5 } };
    function look() { try { return $('body').hasClass('bs-stream'); } catch (e) { return false; } }
    /** Телефон / планшет (не ТВ и есть касание; src/bsdevice.js): схема листается пальцем (родная прокрутка, как у рядов
     *  ядра на телефоне), размеры — от шрифта ядра (body: innerWidth / 84.17, не меньше 10.6 px), а не от высоты экрана ТВ.
     *  ТВ и пульт — как было. */
    function touchUi() {
        try { if (window.BSDevice && fn(BSDevice, 'tv') && BSDevice.tv()) return false; } catch (e) {}
        try {
            var b = document.body, c = ' ' + ((b && b.className) || '') + ' ';
            return c.indexOf(' true--mobile ') >= 0 || c.indexOf(' touch-device ') >= 0 || 'ontouchstart' in window || (navigator.maxTouchPoints | 0) > 0;
        } catch (e) { return false; }
    }

    function Screen(object) {
        var sl = look(), Y = sl ? LAY.s : LAY.c, tu = touchUi(), scrollT = 0, touchAt = 0, tap = null, enterAt = 0;
        var self = this, card = object.card || {}, html = div('bs-chr layer--wheight' + (sl ? ' bs-chr--s' : '') + (tu ? ' bs-chr--touch' : '')), dead = false, model = null, mode = 'story';
        // «Главная» (владелец 2026-12-28, как на карточке «Стрима» — BSStream.home): в «Стриме» — «таблетка» слева в шапке,
        // вверх с переключателя — на неё, ОК — на главную, что внизу истории экранов
        var homeEl = sl && window.BSStream && fn(BSStream, 'home') ? div('bs-chr-home selector') : null;
        var head = div('bs-chr__head', html), hbox = homeEl ? div('bs-chr__hb', head) : head;
        var kick = div('bs-chr__kick', hbox), h1 = div('bs-chr__title', hbox, card.title || '');
        if (homeEl) {
            head.insertBefore(homeEl, hbox);
            homeEl.innerHTML = HOME_ICON;
            var homeTx = document.createElement('span');
            homeTx.textContent = 'Главная';
            homeEl.appendChild(homeTx);
            $(homeEl).on('hover:enter', function () { try { BSStream.home(); } catch (e) { log('главная', e && e.message); } });
            $(html).addClass('bs-chr--home');
        }
        var tog = div('bs-chr__toggle', html), map = div('bs-chr__map', html), track = div('bs-chr__track', map), info = div('bs-chr__info', html), legend = div('bs-chr__legend', html);
        var msg = div('bs-chr__msg', map, 'Загрузка…'), lay = null, cellEls = {}, focus = null, shift = 0, btns = [];
        kick.setAttribute('aria-hidden', 'true');
        // касание: линия листается пальцем — кадры подгружаются по месту прокрутки, а не только у фокуса пульта
        if (tu && map.addEventListener) {
            map.addEventListener('scroll', function () {
                if (scrollT || dead) return;
                scrollT = setTimeout(function () { scrollT = 0; if (!dead && lay) picsAt(); }, 120);
            });
            // фокус от касания (ядро ставит его на touchstart) линию не двигает: сдвиг под пальцем отменил бы нажатие
            html.addEventListener('touchstart', function (e) {
                var p = e.touches && e.touches[0];
                touchAt = now();
                tap = p && e.touches.length === 1 ? { x: p.clientX, y: p.clientY, t: touchAt, el: e.target } : null;
            }, true);
            html.addEventListener('touchmove', function (e) {
                var p = e.touches && e.touches[0];
                if (tap && p && Math.abs(p.clientX - tap.x) + Math.abs(p.clientY - tap.y) > 12) tap = null;
            }, true);
            // первое касание после прокрутки по инерции браузер считает остановкой линии и нажатия (click) не даёт —
            // палец не двигался и ядро нажатие так и не прислало: нажимаем сами (один раз, как ОК)
            html.addEventListener('touchend', function () {
                var t = tap;
                tap = null;
                if (!t || now() - t.t > 600) return;
                setTimeout(function () {
                    if (dead || enterAt >= t.t) return;
                    var el = t.el;
                    while (el && el !== html && !(' ' + (el.className || '') + ' ').match(/ selector /)) el = el.parentNode;
                    if (el && el !== html) { enterAt = now(); $(el).trigger('hover:enter'); }
                }, 400);
            }, true);
            html.addEventListener('hover:enter', function () { enterAt = now(); }, true);
        }
        div('bs-chr__kw', kick, 'Хронология · ');                     // в шапке Lampa «Хронология» уже есть — слово только в «Стриме»
        var kd = document.createElement('span');                      // «как связаны фильмы» — уступает место «посмотрено N из M»
        kd.textContent = 'как связаны фильмы';
        kick.appendChild(kd);
        var prog = document.createElement('span'), nextEl = null, nextNode = null;
        prog.className = 'bs-chr__prog';
        kick.appendChild(prog);
        this.create = function () {
            load(card, function (m, err) {
                if (dead) return;
                if (!m) {
                    msg.textContent = err ? 'Не удалось загрузить связи фильмов. Проверьте интернет и попробуйте ещё раз.' : 'Связанных фильмов не нашли.';
                    return;
                }
                model = m;
                msg.textContent = '';
                var saved = lsGet(KEY_MODE);
                mode = model.story ? (saved === 'release' ? 'release' : 'story') : 'release';
                h1.textContent = niceTitle(model) || card.title || '';
                draw();
                toggleBox();
                legendBox();
                story();
                refresh(true);
            });
            return this.render();
        };
        /** «Посмотрено N из M» в шапке и «Следующий: …» — первый не просмотренный вышедший фильм в выбранном порядке
         *  (обзор 2026-12-24, п. 9); пересчёт — после смены порядка и при возврате на экран. */
        function story() {
            var p = progress(model), n = nextOf(model, mode, card.id), at = btns.indexOf(nextEl);
            // одна строка над названием: прогресс важнее подписи (вместе не помещались рядом с кнопками при 1920 в классике)
            prog.textContent = p.done ? 'посмотрено ' + p.done + ' из ' + p.total : '';
            kd.textContent = p.done ? '' : 'как связаны фильмы';
            nextNode = n;
            if (!nextEl) return;
            if (n) {
                nextEl.textContent = 'Следующий: ' + String(labels(model, lay ? lay.order : model.main)[n.id] || n.t || n.o || '');
                nextEl.style.display = '';
                if (at < 0) btns.unshift(nextEl);
            } else {
                nextEl.style.display = 'none';
                if (at >= 0) btns.splice(at, 1);
            }
            $(html).removeClass('bs-chr--tog1').removeClass('bs-chr--tog2').addClass(n ? (model.story ? 'bs-chr--tog2' : 'bs-chr--tog1') : 'bs-chr--tog0');
            headFit();
        }
        function toggleBox() {
            tog.innerHTML = '';
            btns = [];
            nextEl = div('bs-chr__mode bs-chr__mode--next selector', tog);
            btns.push(nextEl);
            $(nextEl).on('hover:enter', function () { if (nextNode) openFilm(nextNode); });
            if (!model.story) return;
            [['story', 'По сюжету'], ['release', 'По выходу']].forEach(function (x) {
                var b = div('bs-chr__mode selector' + (mode === x[0] ? ' bs-chr__mode--on' : ''), tog, x[1]);
                b.setAttribute('data-mode', x[0]);
                btns.push(b);
                $(b).on('hover:enter', function () {
                    if (mode === x[0]) return;
                    mode = x[0];
                    lsSet(KEY_MODE, mode);
                    $(tog).find('.bs-chr__mode').removeClass('bs-chr__mode--on');
                    $(b).addClass('bs-chr__mode--on');
                    var keep = focus ? focus.id : 0;
                    draw();
                    story();
                    focus = keep && cellEls[keep] ? cellEls[keep].cell : null;
                    refresh(false, b);
                });
            });
        }
        function legendBox() {
            legend.innerHTML = '';
            var kinds = {};
            Object.keys(model.nodes).forEach(function (id) { kinds[model.nodes[id].kind] = 1; });
            var item = function (cls, text, color) {
                var s = document.createElement('span'), b = document.createElement('b');
                s.className = 'bs-chr__lg';
                b.className = cls;
                if (color) b.style.borderColor = color;
                s.appendChild(b);
                s.appendChild(document.createTextNode(text));
                legend.appendChild(s);
                return s;
            };
            item('bs-chr__lg-line', 'основная линия');
            if (kinds.pre) item('bs-chr__lg-dash', 'приквел / история героя', COLORS.pre);
            if (kinds.spin) item('bs-chr__lg-dash', 'ветка / ответвление', COLORS.spin);
            var ok = item('bs-chr__lg-ok', 'посмотрено');
            ok.firstChild.textContent = '✓';
            var hint = document.createElement('span');
            hint.className = 'bs-chr__hint';
            hint.textContent = 'ОК — открыть фильм · ←→ — по линии' + (kinds.pre || kinds.spin ? ' · ↑↓ — ответвления' : '');
            legend.appendChild(hint);
        }
        function draw() {
            lay = layout(model, mode);
            track.innerHTML = '';
            cellEls = {};
            var hasUp = false, hasDown = false, names = labels(model, lay.order), uni = shared(model, lay.order);
            lay.cells.forEach(function (c) { if (c.row < 0) hasUp = true; if (c.row > 0) hasDown = true; });
            var top0 = hasUp ? Y.br + Y.gap + Y.up : Y.up, downTop = top0 + Y.mh + Y.gap;
            track.style.height = (downTop + (hasDown ? Y.br : -Y.gap) + 0.6) + 'em';
            track.style.width = (lay.cols * Y.pitch + 3) + 'em';
            var x0 = 1.2, lineY = top0 + 2.8, len = Math.max(1, (lay.order.length - 1) * Y.pitch + Y.nw + 0.8);
            // линия со стрелкой — по фильмам линии (ветки правее её конца — без линии)
            var ln = div('bs-chr__line', track);
            ln.style.left = x0 + 'em';
            ln.style.top = lineY + 'em';
            ln.style.width = len + 'em';
            var ar = div('bs-chr__arrow', track);
            ar.style.left = (x0 + len) + 'em';
            ar.style.top = (lineY - 0.5) + 'em';
            var dashv = function (x, y1, y2, color) {
                var d = div('bs-chr__dash', track);
                d.style.left = x + 'em';
                d.style.top = Math.min(y1, y2) + 'em';
                d.style.height = Math.abs(y2 - y1) + 'em';
                d.style.borderLeftColor = color;
            };
            var dashh = function (x1, x2, y, color) {
                var d = div('bs-chr__dashh', track);
                d.style.left = Math.min(x1, x2) + 'em';
                d.style.top = y + 'em';
                d.style.width = Math.abs(x2 - x1) + 'em';
                d.style.borderTopColor = color;
            };
            lay.cells.forEach(function (c) {
                var n = model.nodes[c.id], x = x0 + 0.4 + c.col * Y.pitch, here = isHere(n), soon = isSoon(n), w = here ? Y.hw : Y.nw;
                if (c.row !== 0) {
                    // пунктир от своего фильма линии; ветка сдвинута правее — коленом
                    var color = n.kind === 'pre' ? COLORS.pre : COLORS.spin, ax = x0 + 0.4 + c.at * Y.pitch + Y.nw / 2, bx = x + Y.nw / 2;
                    var near = c.row < 0 ? top0 - Y.up : top0 + Y.mh, far = c.row < 0 ? Y.br : downTop, mid = (near + far) / 2;
                    if (ax === bx) dashv(bx, near, far, color);
                    else { dashv(ax, near, mid, color); dashh(ax, bx, mid, color); dashv(bx, mid, far, color); }
                }
                var el = div('bs-chr__node selector' + (here ? ' bs-chr__node--here' : '') + (soon ? ' bs-chr__node--soon' : '') +
                    (c.row ? ' bs-chr__node--br bs-chr__node--' + n.kind : ''), track);
                el.style.left = (x - (w - Y.nw) / 2) + 'em';
                el.style.top = (c.row < 0 ? 0 : c.row > 0 ? downTop : top0 - (here ? Y.up : 0)) + 'em';
                el.setAttribute('data-id', n.id);
                var th = div('bs-chr__thumb', el);
                div('bs-chr__ph', th, n.t || '');
                var tx = div('bs-chr__text', el), num = lay.order.indexOf(n.id) + 1;
                // вселенная (uni) — без «Часть N»: на узле год (B8)
                var tag = n.kind === 'pre' && c.row ? 'Приквел' : n.kind === 'spin' && c.row ? 'Ответвление' : uni ? '' : 'Часть ' + num;
                var when = soon ? (year(n.d) ? 'выйдет в ' + year(n.d) : 'скоро') : year(n.d);
                // аудит дизайна 15–16: метка узла короткая и целиком в одну строку — «Ветка · 2008», «Вы здесь» отдельно;
                // «Часть N» у текущего фильма — строкой ниже, с годом; полные слова — в строке внизу (details)
                var bw = soon ? (year(n.d) ? String(year(n.d)) : 'скоро') : year(n.d);
                var lbl = here ? 'Вы здесь' + (c.row && bw ? ' · ' + bw : '') : c.row ? (n.kind === 'spin' ? 'Ветка' : tag) + (bw ? ' · ' + bw : '') : tag || when;
                var tg = div('bs-chr__tag', tx, lbl);
                if (here) tg.style.color = COLORS.hereText; else if (c.row) tg.style.color = COLORS[n.kind];
                div('bs-chr__name', tx, names[n.id] || String(n.t || n.o || ''));
                if (!c.row) div('bs-chr__sub', tx, here ? [tag, when].filter(Boolean).join(' · ') : tag ? when : '');
                cellEls[n.id] = { el: el, cell: c, th: th, n: n, im: null, tag: here ? ['Вы здесь', tag].filter(Boolean).join(' · ') : tag, when: when, soon: soon };
                mark(cellEls[n.id]);
                $(el).on('hover:focus', function () { focus = c; follow(); details(); })
                    .on('hover:enter', function () { openFilm(n); });
            });
        }
        /** ✓ досмотрен или полоска начатого — поверх кадра. Тот же результат — DOM не трогаем: при возврате на экран
         *  (досмотрели фильм и нажали «Назад», B6) отметки перечитываются у всех узлов, меняются только изменившиеся. */
        function mark(ce) {
            var wv = ce.soon ? 0 : watched(ce.n);
            if (wv === ce.wv) return;
            ce.wv = wv;
            if (ce.mk) { if (ce.mk.parentNode) ce.mk.parentNode.removeChild(ce.mk); ce.mk = null; }
            if (wv === 'done') { ce.mk = div('bs-chr__check', ce.th, '✓'); $(ce.el).addClass('bs-chr__node--done'); return; }
            $(ce.el).removeClass('bs-chr__node--done');
            if (wv > 0) { ce.mk = div('bs-chr__bar', ce.th); div('', ce.mk).style.width = Math.min(100, wv) + '%'; }
        }
        function remark() { Object.keys(cellEls).forEach(function (id) { mark(cellEls[id]); }); }
        /** Строка внизу: полное название фильма в фокусе, год, место в истории. */
        function details() {
            var ce = focus && cellEls[focus.id];
            info.textContent = ce ? [String(ce.n.t || ce.n.o || ''), ce.when, ce.tag].filter(Boolean).join(' · ') : '';
        }
        /** Фокус всегда виден: дорожка сдвигается по горизонтали (только transform). */
        function follow() {
            if (!focus || !cellEls[focus.id]) return;
            var el = cellEls[focus.id].el, em = parseFloat(window.getComputedStyle ? getComputedStyle(track).fontSize : 16) || 16;
            var base = track.offsetLeft || 0, left = base + el.offsetLeft, right = left + el.offsetWidth, view = map.offsetWidth || 1200, pad = 3 * em;
            var col = Y.pitch * em, first, last;
            if (tu) {
                // касание: родная прокрутка области схемы; фокус (пульт / клавиатура на планшете) — в видимой части
                var sx = map.scrollLeft || 0;
                if (now() - touchAt < 1500) return picsAt();
                if (right - sx > view - pad) sx = right - view + pad;
                if (left - sx < pad) sx = left - pad;
                sx = Math.max(0, sx);
                if (sx !== (map.scrollLeft || 0)) map.scrollLeft = sx;
                return picsAt();
            }
            if (sl) {
                // поле — безопасная зона 5 % ширины и запас на рост узла в фокусе (1.1) с рамкой
                pad = Math.max(pad, SAFE * (window.innerWidth || view) + 0.8 * em);
                var max = Math.max(0, base + track.offsetWidth - view);
                if (right - shift > view - pad) shift = right - view + pad;
                if (left - shift < pad) shift = left - pad;
                shift = Math.max(0, Math.min(max, shift));
                first = Math.floor(shift / col);
                last = Math.ceil((shift + view) / col);
            } else {
                // Сдвигаем на целую колонку: начальный фильм и последний всегда с целой рамкой.
                var count = Math.max(1, Math.floor((view - base - (Y.hw + 2.4) * em) / col) + 1);
                first = Math.max(0, Math.min(Math.round(shift / col), focus.col, lay.cols - count));
                first = Math.max(first, focus.col - count + 1);
                last = first + count - 1;
                shift = first * col;
            }
            track.style.webkitTransform = track.style.transform = 'translateX(' + (-shift) + 'px)';
            pics(first, last);
        }
        /** Касание: видимые колонки — по месту прокрутки области схемы (map.scrollLeft). */
        function picsAt() {
            var em = parseFloat(window.getComputedStyle ? getComputedStyle(track).fontSize : 16) || 16, col = Y.pitch * em;
            var sx = (map.scrollLeft || 0) - (track.offsetLeft || 0), view = map.offsetWidth || 400;
            pics(Math.max(0, Math.floor(sx / col)), Math.ceil((sx + view) / col));
        }
        /** Кадры — на видимых колонках и ещё IMG_NEAR по краям; ушедшие дальше IMG_FAR — убираем: память ТВ. Кадр — под ✓ и
         *  полоской просмотра; загрузился — надпись-заглушка под ним прячется (сквозь притушенный кадр не видна). */
        function pics(from, to) {
            var near = sl || tu ? IMG_NEAR : 1, far = sl || tu ? IMG_FAR : 1;
            Object.keys(cellEls).forEach(function (id) {
                var ce = cellEls[id], c = ce.cell.col, d = c < from ? from - c : c > to ? c - to : 0, n = ce.n, pic = n.b || n.p;
                if (d <= near && !ce.im && pic) {
                    var im = document.createElement('img'), th = ce.th;
                    im.className = 'bs-chr__img';
                    im.onload = function () { $(im).addClass('bs-chr__img--on'); $(th).addClass('bs-chr__thumb--pic'); };
                    im.onerror = function () { if (im.parentNode) im.parentNode.removeChild(im); };
                    im.src = img(pic, n.b ? 'w300' : 'w200');
                    th.insertBefore(im, th.firstChild);
                    ce.im = im;
                } else if (d > far && ce.im) {
                    ce.im.onload = ce.im.onerror = null;
                    try { ce.im.removeAttribute('src'); } catch (e) {}
                    if (ce.im.parentNode) ce.im.parentNode.removeChild(ce.im);
                    $(ce.th).removeClass('bs-chr__thumb--pic');
                    ce.im = null;
                }
            });
        }
        function isHere(n) { return String(n.id) === String(card.id); }
        function isSoon(n) { return soonOf(n, today()); }
        function hereCell() {
            for (var i = 0; lay && i < lay.cells.length; i++) if (isHere(model.nodes[lay.cells[i].id])) return lay.cells[i];
            return lay && lay.cells[0];
        }
        function target() {
            if (focus && cellEls[focus.id] && document.body.contains(cellEls[focus.id].el)) return cellEls[focus.id].el;
            var c = hereCell();
            return c && cellEls[c.id] ? cellEls[c.id].el : false;
        }
        /** Шрифт привязан к высоте экрана; подписи сохраняют размер даже в схеме с двумя ветвями. */
        function fit() {
            try {
                if (tu) {
                    // касание: шрифт ядра (body), область схемы — по высоте дорожки, экран листается по вертикали сам
                    html.style.fontSize = '';
                    track.style.top = '0px';
                    // дорожка ещё пуста (загрузка) или ошибка — не 0px, иначе надпись «Загрузка…»/ошибка обрезана
                    map.style.height = track.offsetHeight > 0 ? track.offsetHeight + 'px' : '12em';
                    return;
                }
                var h = window.innerHeight || 720, base = BASE_PX * h / 1080;
                html.style.fontSize = base.toFixed(2) + 'px';
                track.style.top = '0px';
                track.style.top = Math.max(0, Math.round((map.offsetHeight - track.offsetHeight) / 2)) + 'px';
                headFit();
            } catch (e) {}
        }
        /** Шапка кончается перед рядом кнопок справа (ширина «Следующий: …» зависит от названия и шрифта): по замеру. */
        function headFit() {
            try {
                if (tu) { head.style.right = ''; return; }
                var t = tog.getBoundingClientRect(), r = html.getBoundingClientRect();
                if (t.width > 0 && r.width > 0) head.style.right = Math.ceil(r.right - t.left + 16) + 'px';
            } catch (e) {}
        }
        function refresh(first, el) {
            if (dead) return;
            fit();
            try {
                var C = Lampa.Controller, a = Lampa.Activity.active(), en = fn(C, 'enabled') ? C.enabled() : null;
                if (!a || a.activity.component !== self || !en || en.name !== 'content') return;     // пульт сейчас не у экрана
                if (first && !focus) focus = hereCell();
                C.collectionSet(html);
                C.collectionFocus(el || target(), html);
                follow();
                details();
            } catch (e) {}
        }
        function openFilm(n) {
            if (isHere(n)) {
                var all = [];
                try { all = Lampa.Activity.all() || []; } catch (e) {}
                var prev = all.length > 1 ? all[all.length - 2] : null;
                if (prev && prev.component === 'full' && String((prev.card && prev.card.id) || prev.id) === String(n.id)) return Lampa.Activity.backward();
            }
            var c = { id: n.id, title: n.t, original_title: n.o || n.t, release_date: n.d, poster_path: n.p, backdrop_path: n.b, source: 'tmdb' };
            Lampa.Activity.push({ url: '', component: 'full', id: n.id, method: 'movie', card: c, source: 'tmdb' });
        }
        function onToggle() { var f = $(tog).find('.focus'); return f.length ? f[0] : null; }
        /** Переключатель в фокусе — выбранный, иначе первый видимый («Следующий» бывает спрятан). */
        function togTarget() {
            var on = $(tog).find('.bs-chr__mode--on')[0];
            if (on) return on;
            for (var i = 0; i < btns.length; i++) if (btns[i].style.display !== 'none') return btns[i];
            return null;
        }
        function move(dir) {
            var C = Lampa.Controller, t = onToggle();
            if (homeEl && $(homeEl).hasClass('focus')) {               // «Главная»: выше и левее — ничего, вниз / вправо — к переключателю
                if (dir === 'down' || dir === 'right') { var d = togTarget() || target(); if (d) C.collectionFocus(d, html); }
                return;
            }
            if (t) {
                var i = btns.indexOf(t);
                if (dir === 'left' && i > 0) return C.collectionFocus(btns[i - 1], html);
                if (dir === 'right' && i < btns.length - 1) return C.collectionFocus(btns[i + 1], html);
                if (dir === 'down') { var f = target(); if (f) C.collectionFocus(f, html); }
                if (dir === 'up' && homeEl) C.collectionFocus(homeEl, html);
                return;
            }
            if (!lay || !focus) {                                       // ещё грузится или ошибка — к меню и шапке
                if (dir === 'left') { try { C.toggle('menu'); } catch (e) {} }
                else if (dir === 'up' && homeEl) C.collectionFocus(homeEl, html);
                else if (dir === 'up') { try { C.toggle('head'); } catch (e) {} }
                return;
            }
            var nx = step(lay, focus, dir);
            if (nx && cellEls[nx.id]) return C.collectionFocus(cellEls[nx.id].el, html);
            if (dir === 'up' && togTarget()) C.collectionFocus(togTarget(), html);
            else if (dir === 'up' && homeEl) C.collectionFocus(homeEl, html);
            else if (dir === 'up') { try { C.toggle('head'); } catch (e) {} }
            else if (dir === 'left') { try { C.toggle('menu'); } catch (e) {} }
        }
        this.start = function () {
            if (dead) return;
            var C = Lampa.Controller;
            if (model && lay) { remark(); story(); }
            C.add('content', {
                link: self,
                // схема из кеша рисуется ещё до показа экрана (высота 0) — размер и середину считаем, когда он на экране
                toggle: function () { fit(); C.collectionSet(html); var t = target(); if (t) C.collectionFocus(t, html); follow(); },
                up: function () { move('up'); },
                down: function () { move('down'); },
                left: function () { move('left'); },
                right: function () { move('right'); },
                back: function () { Lampa.Activity.backward(); }
            });
            C.toggle('content');
        };
        this.pause = function () {};
        this.stop = function () {};
        this.render = function (js) { return js ? html : $(html); };
        this.destroy = function () { dead = true; if (html.parentNode) html.parentNode.removeChild(html); };
    }

    /* ---------- стили ---------- */

    function css() {
        var tr = function (p, v) { return '-webkit-' + p + ':' + v + ';' + p + ':' + v; };
        return [
            '.bs-chr{position:relative;overflow:hidden;background:#0B0B0C;color:#fff;font-size:' + BASE_PX + 'px}',
            '.bs-chr__head{position:absolute;left:2.6em;top:1em;right:18em}',
            '.bs-chr__kick{font-size:1.34em;font-weight:800;letter-spacing:.12em;color:#9A9A9A;text-transform:uppercase;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
            '.bs-chr__kw{display:none}',
            'body.bs-stream .bs-chr__kw{display:inline}',
            '.bs-chr__title{margin-top:.15em;font-size:1.8em;font-weight:800;line-height:1.15;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
            '.bs-chr__toggle{position:absolute;right:2.6em;top:1.5em;white-space:nowrap}',
            '.bs-chr__mode{display:inline-block;margin-left:.5em;padding:.45em 1em;border-radius:1.4em;background:rgba(255,255,255,.12);color:#DDD;font-size:1.34em;font-weight:600;' + tr('transition', 'transform .15s') + '}',
            '.bs-chr__mode--on{background:#fff;color:#000;font-weight:800}',
            // «Следующий: …» — первым в ряду переключателя; длинное название — с многоточием (полностью — на карточке)
            '.bs-chr__mode--next{max-width:15em;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;vertical-align:top;margin-left:0}',
            // шапка уступает место ряду кнопок справа: только «Следующий» / «Следующий» + «По сюжету · По выходу»
            '.bs-chr.bs-chr--tog1 .bs-chr__head{right:30em}',
            '.bs-chr.bs-chr--tog2 .bs-chr__head{right:46em}',
            '.bs-chr__mode.focus{box-shadow:0 0 0 2px #0B0B0C,0 0 0 6px #fff;' + tr('transform', 'scale(1.06)') + '}',
            '.bs-chr__map{position:absolute;left:0;right:0;top:5.4em;bottom:11.4em;overflow:hidden}',
            '.bs-chr__track{position:absolute;left:1.4em;top:0;' + tr('transition', 'transform .25s ease-out') + '}',
            '.bs-chr__msg{position:absolute;left:2em;top:2em;color:#BDBDBD;font-size:1.34em}',
            '.bs-chr__line{position:absolute;height:.22em;background:#444}',
            '.bs-chr__arrow{position:absolute;width:0;height:0;border-top:.6em solid transparent;border-bottom:.6em solid transparent;border-left:.9em solid #444;margin-top:-.1em}',
            '.bs-chr__dash{position:absolute;z-index:0;width:0;border-left:.15em dashed #7AA7FF}',
            '.bs-chr__dashh{position:absolute;z-index:0;height:0;border-top:.15em dashed #7AA7FF}',
            '.bs-chr__node{position:absolute;z-index:1;width:' + LAY.c.nw + 'em;border-radius:.45em;overflow:hidden;background:#1C1C1C;' + tr('transition', 'transform .15s') + '}',
            // «Вы здесь» — не рамкой (белая рамка — только у фокуса, иначе на экране два «выбранных», обзор 2026-12-24 B3)
            '.bs-chr__node--here{width:' + LAY.c.hw + 'em}',
            // будущий фильм: тусклый только кадр, текст читается (аудит дизайна 17)
            '.bs-chr__node--soon .bs-chr__img--on{opacity:.55}',
            '.bs-chr__node--soon.focus .bs-chr__img--on{opacity:1}',
            '.bs-chr__node.focus{opacity:1;box-shadow:0 0 0 2px #0B0B0C,0 0 0 6px #fff;' + tr('transform', 'scale(1.06)') + ';z-index:2}',
            '.bs-chr__thumb{position:relative;height:5.6em;background:#2A2A2A;overflow:hidden}',
            '.bs-chr__node--here .bs-chr__thumb{height:6.2em}',
            '.bs-chr__node--br .bs-chr__thumb{height:3.4em}',
            '.bs-chr__ph{position:absolute;left:.5em;right:.5em;top:.4em;color:#888;font-size:1.34em;font-weight:700;line-height:1.2;overflow:hidden;max-height:2.4em}',
            '.bs-chr__node--br .bs-chr__ph{max-height:1.2em;white-space:nowrap;text-overflow:ellipsis}',
            '.bs-chr__img{position:absolute;left:0;top:0;width:100%;height:100%;object-fit:cover;opacity:0;' + tr('transition', 'opacity .2s') + '}',
            '.bs-chr__img--on{opacity:1}',
            '.bs-chr__thumb--pic .bs-chr__ph{display:none}',
            '.bs-chr__node--done .bs-chr__img--on{opacity:.65}',
            '.bs-chr__check{position:absolute;z-index:1;left:.35em;bottom:.35em;width:1.3em;height:1.3em;line-height:1.3em;text-align:center;border-radius:50%;background:#46D369;color:#000;font-size:.91em;font-weight:800}',
            '.bs-chr__bar{position:absolute;z-index:1;left:0;right:0;bottom:0;height:.25em;background:rgba(255,255,255,.25)}',
            '.bs-chr__bar>div{height:100%;background:' + COLORS.here + '}',
            '.bs-chr__text{padding:.35em .5em .4em}',
            '.bs-chr__tag{font-size:1.34em;line-height:1.2;font-weight:800;color:#9A9A9A;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
            '.bs-chr__name{font-size:1.4em;font-weight:800;line-height:1.15;height:2.3em;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}',
            '.bs-chr__sub{font-size:1.34em;line-height:1.2;color:#A3A3A3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
            '.bs-chr__info{position:absolute;left:2.6em;right:2.6em;bottom:2.4em;font-size:1.1em;font-weight:700;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
            '.bs-chr__legend{position:absolute;left:2.6em;right:2.6em;bottom:.8em;font-size:.91em;color:#C8C8C8;white-space:nowrap;overflow:hidden}',
            '.bs-chr__lg{display:inline-block;margin-right:1.6em;vertical-align:middle}',
            '.bs-chr__lg b{display:inline-block;width:1.6em;margin-right:.5em;vertical-align:middle}',
            '.bs-chr__lg-line{height:.25em;background:#888}',
            '.bs-chr__lg-dash{height:0;border-top:.18em dashed #7AA7FF}',
            '.bs-chr__lg-ok{width:auto!important;color:#46D369;font-weight:800}',
            '.bs-chr__hint{float:right;color:#9A9A9A}',
            '.bs-chr:not(.bs-chr--s) .bs-chr__toggle{right:5vw}',
            '.bs-chr:not(.bs-chr--s) .bs-chr__head{right:23em}',
            // схема ниже до строки с названием (было bottom 11.4em): ответвления в две строки помещаются по высоте (аудит 15)
            '.bs-chr:not(.bs-chr--s) .bs-chr__map{top:5em;bottom:8.5em}',
            '.bs-chr:not(.bs-chr--s) .bs-chr__thumb{height:4.05em}',
            '.bs-chr:not(.bs-chr--s) .bs-chr__node--here .bs-chr__thumb{height:4.4em}',
            '.bs-chr:not(.bs-chr--s) .bs-chr__node--br .bs-chr__thumb{height:2.05em}',
            '.bs-chr:not(.bs-chr--s) .bs-chr__node--br .bs-chr__tag{font-weight:600;letter-spacing:-.025em}',
            '.bs-chr:not(.bs-chr--s) .bs-chr__info{left:1.9em;right:5vw;bottom:4.55em;font-size:1.4em;line-height:1.25;white-space:normal;word-wrap:break-word;padding:.08em 0}',
            '.bs-chr:not(.bs-chr--s) .bs-chr__legend{left:2em;right:5vw;bottom:5.55vh;font-size:1.34em;line-height:1.2}',
            '.bs-chr:not(.bs-chr--s) .bs-chr__lg{margin-right:1.1em}',
            // «Как в Lampa»: «Вы здесь» — красная полоса по верху узла (цвет полосы просмотра) и красная метка
            '.bs-chr:not(.bs-chr--s) .bs-chr__node--here:before{content:"";position:absolute;z-index:2;left:0;top:0;right:0;height:.3em;background:' + COLORS.here + ';pointer-events:none}',
            '.bs-chr:not(.bs-chr--s) .bs-chr__hint{float:none;display:block;margin-top:.18em}',
            '.bs-chrono-btn svg{width:1.4em;height:1.4em}',
            // «Стрим»: сразу за «Смотреть» (там порядок кнопок задаёт CSS)
            'body.bs-stream .bs-sf .full-start-new__buttons>.bs-chrono-btn{-webkit-box-ordinal-group:1;-webkit-order:0;order:0}',
            // «Стрим» показывает подписи кнопок всегда (макет «Chrono-Row»); «Как в Lampa» — подпись в фокусе, как у родных
            'body.bs-stream .bs-sf .full-start-new__buttons .bs-chrono-btn span{display:inline}'
        ].concat(streamCss(tr), touchCss()).join('\n');
    }
    /** Телефон и планшет (bs-chr--touch, оба вида; на ТВ класса нет): поля и шрифт — как у ядра Lampa на телефоне
     *  (src/css/app.css: поля экрана 1.5em, шрифт — от body ядра, внизу место под панель «Назад / Главная» — как у серий
     *  «Стрима» в phoneCss 80-settings-css-export.js), экран — колонкой, листается по вертикали; схема листается пальцем
     *  по горизонтали (родная прокрутка); подсказка про пульт не нужна. Последним — поверх правил ТВ и «Стрима». */
    function touchCss() {
        var X = 'body .bs-chr.bs-chr--touch ';
        return [
            'body .bs-chr.bs-chr--touch{font-size:1em;overflow-x:hidden;overflow-y:auto;-webkit-overflow-scrolling:touch}',
            X + '.bs-chr__head{position:relative;left:auto;right:auto;top:auto;padding:1.5em 1.5em .5em}',
            X + '.bs-chr__kick{white-space:normal}',
            X + '.bs-chr__title{white-space:normal}',
            X + '.bs-chr-home{height:auto;min-height:44px}',                       // «Главная»: цель касания 44 px
            X + '.bs-chr__toggle{position:relative;right:auto;top:auto;padding:.5em 1.5em 0;white-space:normal}',
            X + '.bs-chr__mode{margin:0 .75em .75em 0}',
            X + '.bs-chr__map{position:relative;left:auto;right:auto;top:auto;bottom:auto;overflow-x:auto;overflow-y:hidden;-webkit-overflow-scrolling:touch}',
            X + '.bs-chr__track{left:.5em;-webkit-transition:none;transition:none;-webkit-transform:none!important;transform:none!important}',
            X + '.bs-chr__info{position:relative;left:auto;right:auto;bottom:auto;padding:.5em 1.5em 0;white-space:normal}',
            X + '.bs-chr__legend{position:relative;left:auto;right:auto;bottom:auto;padding:.75em 1.5em 7em;white-space:normal}',
            X + '.bs-chr__lg{margin:0 1.1em .4em 0}',
            X + '.bs-chr__hint{display:none}',
            // альбомная ориентация: панель ядра справа (body.true--mobile.orientation--landscape .navigation-bar) — поле под неё
            'body.orientation--landscape .bs-chr.bs-chr--touch{padding-right:7em}',
            'body.orientation--landscape .bs-chr.bs-chr--touch .bs-chr__legend{padding-bottom:1.5em}'
        ];
    }
    /** Вид «Стрима» (вид D, parts/bsstream/80-settings-css-export.js): фон — ночь, узлы — сумерки, кадр — вечер, текст — экран /
     *  туман, полоса просмотра — солнце. Переключатель «По сюжету / По выходу» — «таблетки»: выбранная — вечер, жирный текст и
     *  черта снизу; в фокусе — белая заливка слоем ::before (прозрачностью) и рост 1.1. Узел в фокусе — рост 1.1 и светлая рамка
     *  снаружи слоем ::after с тёмным ободком, без свечения; «Вы здесь» без фокуса — тонкая серо-синяя обводка. Текст — не
     *  меньше 1.3em; шапка и строки внизу — в безопасной зоне (5 %). Движутся только transform и opacity (.16 с); слабый ТВ
     *  (bs-stream-lite) — без переходов. Всё — внутри .bs-chr--s: вид «Как в Лампе» не меняется. */
    function streamCss(tr) {
        var NIGHT = '#0B1326', DUSK = '#17213D', EVE = '#26345A', SCR = '#F3F5FA', FOG = '#A9B3CB', SUN = '#FFB547';
        var BTN = 'rgba(38,52,90,.8)', EASE = 'cubic-bezier(.2,.8,.2,1)', R = '.7em', X = '.bs-chr--s ', LITE = 'body.bs-stream-lite .bs-chr--s ';
        var move = tr('transition', 'transform .16s ' + EASE), fade = tr('transition', 'opacity .16s ' + EASE);
        return [
            '.bs-chr.bs-chr--s{background:' + NIGHT + ';color:' + SCR + '}',
            // шапка — как заголовок экранов «Стрима» («Фильмы»), ниже края на 5 %
            X + '.bs-chr__head{top:2.5em;left:5vw}',
            X + '.bs-chr__kick{font-size:1.3em;font-weight:700;letter-spacing:.02em;text-transform:none;color:' + FOG + '}',
            X + '.bs-chr__title{margin-top:.1em;font-size:2.05em;color:' + SCR + '}',
            X + '.bs-chr__toggle{top:2.7em;right:5vw}',
            // дорожка от безопасной зоны 5 % (B7: фокус был в 38–50 px от края при 1920); сдвиг к фокусу держит то же поле (follow)
            X + '.bs-chr__track{left:5vw}',
            X + '.bs-chr__mode{position:relative;z-index:0;margin-left:1.2em;padding:.5em 1.1em;border-radius:999px;background:' + BTN + ';color:' + FOG + ';font-size:1.3em;font-weight:600;' + move + '}',
            X + '.bs-chr__mode:before{content:"";position:absolute;left:0;top:0;right:0;bottom:0;z-index:-1;border-radius:inherit;pointer-events:none;background:' + SCR + ';opacity:0;' + fade + '}',
            X + '.bs-chr__mode--on{background:' + EVE + ';color:' + SCR + ';font-weight:800}',
            X + '.bs-chr__mode--on:after{content:"";position:absolute;left:30%;right:30%;bottom:.12em;height:.16em;border-radius:.08em;background:' + SCR + '}',
            X + '.bs-chr__mode.focus{color:' + NIGHT + ';box-shadow:none;' + tr('transform', 'scale(1.1)') + '}',
            X + '.bs-chr__mode.focus:before{opacity:1}',
            X + '.bs-chr__mode--on.focus:after{opacity:0}',
            // «Главная» (как на карточке «Стрима»): «таблетка» слева в шапке, шрифт 1.3em (28,6 / 19 px), в фокусе — белая заливка
            // слоем ::before с кольцом 4 px и рост 1.1 вправо (transform-origin слева); шапка — строкой: кнопка, справа подпись и название
            '.bs-chr--s.bs-chr--home .bs-chr__head{display:-webkit-box;display:-webkit-flex;display:flex;-webkit-box-align:start;-webkit-align-items:flex-start;align-items:flex-start}',
            X + '.bs-chr__hb{min-width:0;-webkit-box-flex:1;-webkit-flex:1 1 auto;flex:1 1 auto}',
            X + '.bs-chr-home{position:relative;z-index:0;display:-webkit-box;display:-webkit-flex;display:flex;-webkit-box-align:center;-webkit-align-items:center;align-items:center;' +
                '-webkit-flex-shrink:0;flex-shrink:0;margin:.15em 1.2em 0 0;height:2.15em;padding:0 .85em 0 .7em;box-sizing:border-box;border-radius:999px;background:' + BTN + ';color:rgba(243,245,250,.8);' +
                'font-size:1.3em;font-weight:700;line-height:1;white-space:nowrap;' + tr('transform-origin', '0 50%') + ';' + move + '}',
            X + '.bs-chr-home:before{content:"";position:absolute;left:0;top:0;right:0;bottom:0;z-index:-1;border-radius:inherit;pointer-events:none;box-sizing:border-box;border:4px solid #74829D;background:' + SCR + ';opacity:0;' + fade + '}',
            X + '.bs-chr-home.focus{color:' + NIGHT + ';box-shadow:none;' + tr('transform', 'scale(1.1)') + '}',
            X + '.bs-chr-home.focus:before{opacity:1}',
            X + '.bs-chr-home svg{width:1.2em;height:1.2em;-webkit-flex-shrink:0;flex-shrink:0}',
            X + '.bs-chr-home span{margin-left:.45em}',
            X + '.bs-chr__map{top:6.6em;bottom:8.3em}',
            X + '.bs-chr__msg{left:2em;top:1.5em;color:' + FOG + ';font-size:1.3em}',
            X + '.bs-chr__line{height:.25em;background:' + EVE + '}',
            X + '.bs-chr__arrow{border-left-color:' + EVE + '}',
            // узел: без overflow — рамка фокуса снаружи; кадр скруглён сверху сам
            X + '.bs-chr__node{width:' + LAY.s.nw + 'em;border-radius:' + R + ';overflow:visible;background:' + DUSK + ';' + move + '}',
            X + '.bs-chr__node--here{width:' + LAY.s.hw + 'em;box-shadow:0 0 0 .12em #5A6A96}',
            X + '.bs-chr__node:after{content:"";position:absolute;left:-4px;top:-4px;right:-4px;bottom:-4px;border:4px solid ' + SCR + ';border-radius:.92em;' +
                'box-shadow:0 0 0 .14em rgba(11,19,38,.9);pointer-events:none;opacity:0;' + fade + '}',
            X + '.bs-chr__node.focus{box-shadow:none;' + tr('transform', 'scale(1.1)') + '}',
            X + '.bs-chr__node.focus:after{opacity:1}',
            X + '.bs-chr__thumb{border-radius:' + R + ' ' + R + ' 0 0;background:' + EVE + '}',
            X + '.bs-chr__node--br .bs-chr__thumb{height:2.4em}',
            X + '.bs-chr__ph{color:' + FOG + ';font-size:1.3em}',
            X + '.bs-chr__check{font-size:1.3em;color:' + NIGHT + '}',
            X + '.bs-chr__bar{height:.3em;background:rgba(11,19,38,.75)}',
            X + '.bs-chr__bar>div{background:' + SUN + '}',
            X + '.bs-chr__text{padding:.4em .55em .45em}',
            X + '.bs-chr__tag{font-size:1.3em;font-weight:700;color:' + FOG + '}',
            X + '.bs-chr__name{font-size:1.3em;color:' + SCR + '}',
            X + '.bs-chr__sub{font-size:1.3em;color:' + FOG + '}',
            // строки внизу (в своём шрифте 1.3em): название в фокусе; под ним — условные знаки и подсказка пульта (две строки)
            X + '.bs-chr__info{left:5vw;right:5vw;bottom:5.1em;font-size:1.3em;line-height:1.25;color:' + SCR + '}',
            X + '.bs-chr__legend{left:5vw;right:5vw;bottom:1.95em;font-size:1.3em;line-height:1.3;color:' + FOG + '}',
            X + '.bs-chr__lg-line{background:' + FOG + '}',
            X + '.bs-chr__hint{float:none;display:block;margin-top:.2em;color:' + FOG + '}',
            'body.bs-stream-lite .bs-chr--s .bs-chr__mode,' + LITE + '.bs-chr__mode:before,' + LITE + '.bs-chr__node,' + LITE + '.bs-chr__node:after,' + LITE + '.bs-chr-home,' + LITE + '.bs-chr-home:before{-webkit-transition:none;transition:none}'
        ];
    }
    function addCss() {
        if (document.getElementById(CSS_ID)) return;
        var s = document.createElement('style');
        s.id = CSS_ID;
        s.type = 'text/css';
        s.appendChild(document.createTextNode(css()));
        (document.head || document.getElementsByTagName('head')[0] || document.body).appendChild(s);
    }

    /* ---------- запуск ---------- */

    var started = false;
    function addSettings() {
        if (!Lampa.SettingsApi || !fn(Lampa.SettingsApi, 'addParam')) return;
        Lampa.SettingsApi.addParam({
            component: 'bs_update',
            param: { name: KEY_BTN, type: 'trigger', 'default': true },
            field: { name: 'Кнопка «Хронология»', description: 'На карточке фильма: все части по порядку, приквелы и ответвления' },
            onChange: function (v) { lsSet(KEY_BTN, String(v === true || v === 'true')); }
        });
        Lampa.SettingsApi.addParam({
            component: 'bs_update',
            param: { name: KEY_ROW, type: 'trigger', 'default': true },
            field: { name: 'Ряд «Продолжить историю»', description: 'На главной «Стрима»: следующий фильм серии, которую вы смотрите' },
            onChange: function (v) { lsSet(KEY_ROW, String(v === true || v === 'true')); }
        });
    }
    function start() {
        if (started) return;
        started = true;
        try { addSettings(); } catch (e) { log('настройка', e && e.message); }
        try {
            if (!Lampa.Component || !fn(Lampa.Component, 'add') || !Lampa.Listener || !fn(Lampa.Listener, 'follow')) return log('нет API ядра');
            Lampa.Component.add(COMP, Screen);
            addCss();
            Lampa.Listener.follow('full', onFull);
            Lampa.Listener.follow('bs_watch', onWatch);
            if (enabled()) indexReady(function () {});                 // индекс — заранее, с зеркал (раз в неделю)
        } catch (e) { log('запуск', e && e.message); }
    }

    return { start: start, probe: probe, load: load, open: open, storyCards: storyCards, storyWarm: storyWarm, _nextOf: nextOf, _progress: progress,
        _sparql: sparql, _commonPrefix: commonPrefix, _labels: labels, _niceTitle: niceTitle, _shared: shared, _soon: soonOf, _fromIndex: fromIndex, _idxBuild: idxBuild, _indexReady: indexReady, DATA: DATA, _parseWd: parseWd, _merge: merge, _layout: layout, _step: step, _watched: watched, _kwFlags: kwFlags,
        _collName: collName, _tmdbUrls: tmdbUrls, _cacheGet: cacheGet, _cachePut: cachePut, _onFull: onFull, _curOf: curOf,
        _setNet: function (f) { net = f; }, _mem: function () { mem = {}; disk = null; idx = null; idxFailAt = 0; dataBase = mirrorSaved(); storyRun = false; storyGot = 0; }, _idx: function () { return idx; }, WD_URLS: WD_URLS };
})();
