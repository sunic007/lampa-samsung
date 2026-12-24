/* BSSeason — сезонное оформление Lampa (владелец 2026-12-11).
 *  1. Время года по дате: лёгкий эффект поверх экрана (зима — снегопад, весна — лепестки, лето — огоньки, осень — листья).
 *  2. Зимой — снег оседает шапкой на верхнем крае карточек «Топ-10» и осыпается с края (только CSS, выключатель).
 *  3. Заставка (скринсейвер Lampa) с погодой за окном: снег, дождь, гроза, туман, облака, солнце, ночь — по данным
 *     бесплатного API для места ТВ (город из настроек или по IP); не удалось — тема по времени года.
 * Ничего из этого не трогает остальной интерфейс: свой слой, свои классы, выключатели в «Sunic Apps → Интерфейс».
 * ES5 (старые Tizen). Анимируются только transform и opacity (правило 25). На слабых ТВ (BSDevice.weak) эффектов нет. */
var BSSeason = (function () {
    'use strict';
    function lsGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
    function lsSet(k, v) { try { window.localStorage.setItem(k, v); } catch (e) {} }
    function dev(f) { try { return !!window.BSDevice[f](); } catch (e) { return false; } }
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function hasCls(el, c) { return !!el && (' ' + (el.className || '') + ' ').indexOf(' ' + c + ' ') >= 0; }
    function bodyCls(c, on) {
        var b = document.body;
        if (!b || hasCls(b, c) === !!on) return;
        b.className = on ? (b.className ? b.className + ' ' : '') + c : (' ' + b.className + ' ').replace(' ' + c + ' ', ' ').replace(/^ +| +$/g, '');
    }

    /* ---------- сезонное оформление (владелец 2026-12-11) ----------
     * Lampa сама берёт время года по дате и рисует лёгкий эффект за содержимым экрана: зима — снег, весна — лепестки, лето — тёплые
     * огоньки (плывут вверх), осень — листья. Не мешать смотреть: слой — фон под содержимым (под окном Lampa,
     * на главной «Стрима» — сразу за её фоном, seasonPlace), на рабочих экранах спрятан, не ловит пульт и мышь (pointer-events:none), частицы мелкие и полупрозрачные; во время видео,
     * на слабых ТВ (BSDevice.weak, «Плавный режим»), при выключенной анимации Lampa и prefers-reduced-motion — выключен.
     * Дёшево для ТВ (правило 25): частицы стоят неподвижно на трёх «листах» высотой в два экрана, двигаются только листы
     * (transform, бесконечно, разная скорость — глубина): 3 слоя композиции (на главных со своим фоном 2), ни одного пересчёта раскладки и JS на кадр.
     * Настройка «Сезонное оформление» (Sunic Apps → Интерфейс): по дате / выключено / любое время года вручную. */
    /* ---------- телевизор — без зимней темы (владелец 2026-12-24: «убери зимнюю тему вообще для ТВ, он не нужен вообще») ----------
     * На ТВ (BSDevice.tv: Samsung .wgt, ТВ-браузеры и MSX на ТВ, Android-приставки без сенсора) нет ни нашего сезонного слоя
     * и шапок на «Топ-10» (что бы ни стояло в bs_season), ни их пунктов в настройках, ни новогодних плагинов ядра: Lampa
     * с 12-20 по 01-07 грузит с CUB /plugin/snow (снег на холсте поверх всего, колпак на логотипе, пролёт Санты со звуком,
     * пасхалки) и с 01-01 по 01-05 /plugin/new-year (кнопка в шапке и заставка). Три слоя защиты: 1) флаги, которыми эти
     * плагины сами проверяют повторный запуск (window.lampa_snow, window.new_year), ставим ещё до ядра — модуль грузится
     * раньше loader.js; 2) как только появился Lampa.Utils (ядро выполнилось, до ServiceEvents.init ещё секунды загрузки),
     * обёртка putScriptOfMirrors выкидывает эти два адреса — 110 КБ не качаем; 3) если плагин всё же успел (Android: ядро
     * поднялось раньше модулей) — его элементы спрятаны CSS. Погода на заставке — не зимняя тема, остаётся. Хеллоуин,
     * «Чёрная пятница», 8 марта — как были. */
    var CUB_WINTER = /\/plugin\/(?:snow|new-year)(?:[?#]|$)/;
    function noWinter() { return dev('tv'); }
    /** Обёртка загрузчика скриптов ядра: новогодние плагины CUB — мимо. true — стоит (или уже стояла). */
    function coreGuard() {
        var U = window.Lampa && window.Lampa.Utils, orig = U && U.putScriptOfMirrors;
        if (typeof orig !== 'function') return false;
        if (orig.__bsNoWinter) return true;
        var wrap = function (items) {
            var args = Array.prototype.slice.call(arguments), keep = [], i;
            if (Object.prototype.toString.call(items) === '[object Array]') {
                for (i = 0; i < items.length; i++) if (!CUB_WINTER.test(String(items[i] || ''))) keep.push(items[i]);
                if (keep.length < items.length) { console.log('BS season', 'ТВ: новогодние плагины CUB не грузим'); args[0] = keep; }
            }
            return orig.apply(this, args);
        };
        wrap.__bsNoWinter = true; wrap.__orig = orig;
        U.putScriptOfMirrors = wrap;
        return true;
    }
    function tvCss() {
        try { if (document.getElementById('bs-season-tv')) return; } catch (e) {}
        var st = document.createElement('style');
        st.id = 'bs-season-tv';
        st.textContent = '.head__logo-cap,.snow-effects,.snow-particles,.santa-gifts,.snow-brick,.snow-holes,.snow-paint,.new-year,.new-year__button{display:none!important}';
        (document.head || document.body).appendChild(st);
    }
    (function tvNoWinter() {
        try {
            if (!noWinter()) return;
            if (!window.lampa_snow) window.lampa_snow = { bs_off: true };
            window.new_year = true;
            if (typeof setInterval !== 'function') return;
            var n = 0, timer = setInterval(function () {
                var stop = ++n > 1200 || window.appready;
                try { if (!stop && coreGuard()) stop = true; } catch (e) { stop = true; }
                if (stop) clearInterval(timer);
            }, 50);
        } catch (e) {}
    })();

    var SEASONS = { winter: 'Зима — снегопад', spring: 'Весна — лепестки', summer: 'Лето — тёплые огоньки', autumn: 'Осень — листья' };
    var SEASON = { el: null, kind: '', play: false, timer: 0, css: null, place: 0, far: true };
    /** Время года по месяцу (северное полушарие): декабрь–февраль — зима, март–май — весна, июнь–август — лето, иначе осень. */
    function seasonOf(d) {
        var m = (d || new Date()).getMonth();
        return m === 11 || m < 2 ? 'winter' : m < 5 ? 'spring' : m < 8 ? 'summer' : 'autumn';
    }
    /** Что показывать сейчас: '' — ничего. */
    function seasonWant() {
        var v = lsGet('bs_season') || 'auto';
        if (v === 'off' || noWinter()) return '';
        // «Авто» на слабом ТВ и при выключенной анимации Lampa — без эффекта; сезон, выбранный вручную, — показываем и там
        // (владелец 2026-12-11: на «Офис тв» — слабый, анимация выключена — снега не было вовсе)
        if (!SEASONS[v]) {
            if (dev('weak')) return '';
            try { if (Lampa.Storage.field('animation') === false) return ''; } catch (e) {}
        }
        try { if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return ''; } catch (e) {}
        return SEASONS[v] ? v : seasonOf(new Date());
    }
    /** Детерминированные «случайные» числа: один и тот же рисунок на каждом запуске (и в тестах). */
    function seasonRnd(seed) { var x = seed; return function () { x = (x * 9301 + 49297) % 233280; return x / 233280; }; }
    var SEASON_LEAF = ['#e8792b', '#d9482b', '#f2b233', '#b5541f'], SEASON_PETAL = ['#ffc1d6', '#ffe0ea', '#fbd3e3'];
    /** Путь снежинки: шесть лучей, на каждом по две веточки (считаем один раз). */
    var SEASON_FLAKE = '';
    function seasonFlake() {
        if (SEASON_FLAKE) return SEASON_FLAKE;
        var d = '', k, an, c, sn, bx, by, j, b;
        function p(x, y) { return x.toFixed(1) + ' ' + y.toFixed(1); }
        for (k = 0; k < 6; k++) {
            an = (k * 60 - 90) * Math.PI / 180; c = Math.cos(an); sn = Math.sin(an);
            d += 'M12 12L' + p(12 + 10 * c, 12 + 10 * sn);
            for (j = 0; j < 2; j++) {
                bx = 12 + (j ? 7.2 : 4.4) * c; by = 12 + (j ? 7.2 : 4.4) * sn; b = j ? 2.4 : 3;
                d += 'M' + p(bx, by) + 'L' + p(bx + b * Math.cos(an - 0.8), by + b * Math.sin(an - 0.8)) +
                    'M' + p(bx, by) + 'L' + p(bx + b * Math.cos(an + 0.8), by + b * Math.sin(an + 0.8));
            }
        }
        return (SEASON_FLAKE = d);
    }
    /** Одна частица (HTML) в точке x, y (в % листа). */
    function seasonBit(kind, x, y, r) {
        var pos = 'left:' + x.toFixed(1) + '%;top:' + y.toFixed(1) + '%;', a = Math.round(r() * 360), s, c;
        if (kind === 'winter') {
            // владелец 2026-12-11: «точки — непонятно, что снег» — настоящие снежинки (шесть лучей с веточками) и пушистые хлопья
            if (r() < 0.45) {
                s = (0.9 + r() * 0.9).toFixed(2);
                return '<svg class="bs-ssn__p" viewBox="0 0 24 24" style="' + pos + 'width:' + s + 'em;height:' + s + 'em;opacity:' + (0.7 + r() * 0.25).toFixed(2) +
                    ';-webkit-transform:rotate(' + a + 'deg);transform:rotate(' + a + 'deg)"><g fill="none" stroke-linecap="round">' +
                    '<path d="' + seasonFlake() + '" stroke="rgba(70,110,170,.45)" stroke-width="3.2"/><path d="' + seasonFlake() + '" stroke="#fff" stroke-width="1.5"/></g></svg>';
            }
            s = (0.38 + r() * 0.42).toFixed(2);
            return '<i class="bs-ssn__p" style="' + pos + 'width:' + s + 'em;height:' + s + 'em;opacity:' + (0.65 + r() * 0.3).toFixed(2) +
                ';border-radius:50%;background:radial-gradient(circle,#fff 0,#fff 38%,rgba(235,244,255,.55) 62%,rgba(235,244,255,0) 72%)"></i>';
        }
        if (kind === 'summer') {
            s = (0.22 + r() * 0.2).toFixed(2);
            return '<i class="bs-ssn__p" style="' + pos + 'width:' + s + 'em;height:' + s + 'em;opacity:' + (0.45 + r() * 0.35).toFixed(2) + ';border-radius:50%;' +
                'background:radial-gradient(circle,#fff3c4 0,#ffd66e 45%,rgba(255,214,110,0) 72%);-webkit-transform:scale(2.2);transform:scale(2.2)"></i>';
        }
        s = (kind === 'autumn' ? 0.8 + r() * 0.5 : 0.6 + r() * 0.35).toFixed(2);
        c = kind === 'autumn' ? SEASON_LEAF[Math.floor(r() * SEASON_LEAF.length)] : SEASON_PETAL[Math.floor(r() * SEASON_PETAL.length)];
        var path = kind === 'autumn' ? 'M12 2l2 5 4-2-1 5 4 1-4 3 2 3-5-1-1 5-1-5-5 1 2-3-4-3 4-1-1-5 4 2z' : 'M12 1C18 6 18 15 12 23C6 15 6 6 12 1Z';
        return '<svg class="bs-ssn__p" viewBox="0 0 24 24" style="' + pos + 'width:' + s + 'em;height:' + s + 'em;opacity:' + (0.55 + r() * 0.25).toFixed(2) +
            ';-webkit-transform:rotate(' + a + 'deg);transform:rotate(' + a + 'deg)"><path d="' + path + '" fill="' + c + '"/></svg>';
    }
    var SEASON_COUNT = { winter: 13, spring: 5, summer: 5, autumn: 5 };       // частиц на один экран одного листа (×3 листа)
    /** Лист: высотой в два экрана, нижняя половина повторяет верхнюю — сдвиг на экран незаметен (бесконечный цикл). */
    function seasonSheet(kind, n, count) {
        var r = seasonRnd(n * 7919 + kind.length * 131), half = '', i, x, y;
        for (i = 0; i < (count || SEASON_COUNT[kind]); i++) {
            x = r() * 96 + 2; y = r() * 48;
            half += seasonBit(kind, x, y, seasonRnd(Math.floor(r() * 100000)));
        }
        // та же половина ещё раз — на 50% ниже
        return '<div class="bs-ssn__s bs-ssn__s' + n + '">' + half + half.replace(/top:([0-9.]+)%/g, function (m, t) { return 'top:' + (+t + 50).toFixed(1) + '%'; }) + '</div>';
    }
    /* Холст вместо DOM-листов (владелец 2026-12-12: «назад» из видео — чёрный экран, тормозит). Три DOM-листа зимой —
     * слои композитора 2496×2678 (наклон 12° раздувает их): +86 МБ памяти видеокарты, ровно в момент закрытия плеера,
     * и на слабой видеокарте карточка оставалась без содержимого. Холст хранит одну картинку в половинном разрешении:
     * память слоя = размер холста (~5 МБ на лист), ветер — сдвигом листа вбок вместо поворота (лист не больше экрана + 12%).
     * Старые движки без canvas/Path2D — прежние DOM-листы. */
    var SEASON_Q = 0.5;
    function seasonCanvasOk() {
        try { var c = document.createElement('canvas'); return !!(window.Path2D && c.getContext && c.getContext('2d')); } catch (e) { return false; }
    }
    /** Нарисовать частицу на холсте: (x, y) — левый верхний угол в пикселях холста, em — размер em в пикселях холста. */
    function seasonPaint(ctx, kind, x, y, r, em) {
        var a = r() * 360, s, op, g, rad;
        function shape(size, fill) {
            ctx.save(); ctx.globalAlpha = op;
            ctx.translate(x + size / 2, y + size / 2); ctx.rotate(Math.round(a) * Math.PI / 180); ctx.scale(size / 24, size / 24); ctx.translate(-12, -12);
            fill();
            ctx.restore();
        }
        function dot(size, k, stops) {
            rad = size / 2 * k * Math.SQRT2;   // как CSS radial-gradient(circle) — радиус до дальнего угла
            g = ctx.createRadialGradient(x + size / 2, y + size / 2, 0, x + size / 2, y + size / 2, rad);
            for (var i = 0; i < stops.length; i += 2) g.addColorStop(stops[i], stops[i + 1]);
            ctx.globalAlpha = op; ctx.fillStyle = g;
            ctx.fillRect(x + size / 2 - rad, y + size / 2 - rad, rad * 2, rad * 2);
            ctx.globalAlpha = 1;
        }
        if (kind === 'winter') {
            if (r() < 0.45) {
                s = (0.9 + r() * 0.9) * em; op = 0.7 + r() * 0.25;
                return shape(s, function () {
                    var f = new window.Path2D(seasonFlake());
                    ctx.lineCap = 'round';
                    ctx.strokeStyle = 'rgba(70,110,170,.45)'; ctx.lineWidth = 3.2; ctx.stroke(f);
                    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke(f);
                });
            }
            s = (0.38 + r() * 0.42) * em; op = 0.65 + r() * 0.3;
            return dot(s, 1, [0, '#fff', 0.38, '#fff', 0.62, 'rgba(235,244,255,.55)', 0.72, 'rgba(235,244,255,0)']);
        }
        if (kind === 'summer') {
            s = (0.22 + r() * 0.2) * em; op = 0.45 + r() * 0.35;
            return dot(s, 2.2, [0, '#fff3c4', 0.45, '#ffd66e', 0.72, 'rgba(255,214,110,0)']);
        }
        s = (kind === 'autumn' ? 0.8 + r() * 0.5 : 0.6 + r() * 0.35) * em;
        var c = kind === 'autumn' ? SEASON_LEAF[Math.floor(r() * SEASON_LEAF.length)] : SEASON_PETAL[Math.floor(r() * SEASON_PETAL.length)];
        var path = kind === 'autumn' ? 'M12 2l2 5 4-2-1 5 4 1-4 3 2 3-5-1-1 5-1-5-5 1 2-3-4-3 4-1-1-5 4 2z' : 'M12 1C18 6 18 15 12 23C6 15 6 6 12 1Z';
        op = 0.55 + r() * 0.25;
        shape(s, function () { ctx.fillStyle = c; ctx.fill(new window.Path2D(path)); });
    }
    /** Неподвижный иней в верхних углах и дымка внизу (зима) — на маленьком холсте (¼ разрешения: градиенты растягиваются без потерь),
     * а не на :before/:after слоя (тогда весь слой во весь экран рисуется отдельной текстурой, +8 МБ). */
    function seasonFrost(cv, W, H) {
        var q = 0.25, w = cv.width = Math.max(1, Math.round(W * q)), h = cv.height = Math.max(1, Math.round(H * q)), ctx = cv.getContext('2d'), g, k, top = h * 0.38;
        for (k = 0; k < 2; k++) {
            ctx.save();
            ctx.translate(k ? w : 0, 0); ctx.scale(w, top);
            g = ctx.createRadialGradient(0, 0, 0, 0, 0, Math.SQRT2 * 0.45);
            g.addColorStop(0, 'rgba(214,232,255,.24)'); g.addColorStop(1, 'rgba(214,232,255,0)');
            ctx.fillStyle = g; ctx.fillRect(k ? -1 : 0, 0, 1, 1);
            ctx.restore();
        }
        g = ctx.createLinearGradient(0, h, 0, h * 0.84);
        g.addColorStop(0, 'rgba(230,240,255,.18)'); g.addColorStop(1, 'rgba(230,240,255,0)');
        ctx.fillStyle = g; ctx.fillRect(0, h * 0.84, w, h * 0.16);
    }
    /** Лист-холст n: высотой в два экрана; зимой шире экрана на D (ветер), нижняя половина = верхняя, сдвинутая на D влево. */
    function seasonCanvas(cv, kind, n, W, H, em) {
        var D = kind === 'winter' ? Math.round(W * 0.12) : 0, q = SEASON_Q;
        cv.width = Math.max(1, Math.round((W + D) * q)); cv.height = Math.max(1, Math.round(H * 2 * q));
        var ctx = cv.getContext('2d'), r = seasonRnd(n * 7919 + kind.length * 131), span = W + 2 * D, cnt = Math.round(SEASON_COUNT[kind] * span / W), i, x, y, seed;
        em = em * q * (kind === 'winter' && n === 3 ? 0.7 : 1);
        for (i = 0; i < cnt; i++) {
            x = (r() * 0.96 + 0.02) * span * q; y = r() * 0.48 * H * 2 * q; seed = Math.floor(r() * 100000);
            seasonPaint(ctx, kind, x, y, seasonRnd(seed), em);
            seasonPaint(ctx, kind, x - D * q, y + H * q, seasonRnd(seed), em);
        }
    }
    function seasonCss() {
        if (SEASON.css && SEASON.css.parentNode) return;
        var k = '@-webkit-keyframes bs-ssn-down{from{-webkit-transform:translate3d(0,-50%,0)}to{-webkit-transform:translate3d(0,0,0)}}' +
            '@keyframes bs-ssn-down{from{transform:translate3d(0,-50%,0)}to{transform:translate3d(0,0,0)}}' +
            '@-webkit-keyframes bs-ssn-up{from{-webkit-transform:translate3d(0,0,0)}to{-webkit-transform:translate3d(0,-50%,0)}}' +
            '@keyframes bs-ssn-up{from{transform:translate3d(0,0,0)}to{transform:translate3d(0,-50%,0)}}';
        var css = k +
            // слой — фон, а не стекло (дизайн-аудит 2026-12-14, №01): у body он под всем окном Lampa (.wrap — z-index 10), на главной «Стрима»
            // — внутри экрана сразу за его фоном и кадром афиши (.bs-sh__ground — z-index −1), под текстом, рядами и меню (seasonPlace)
            '.bs-ssn{position:fixed;left:0;top:0;right:0;bottom:0;z-index:9;pointer-events:none;overflow:hidden}' +
            // (там предок .wrap__content — will-change:transform, fixed считается от него: левый край и ширину окна ставит seasonPlace)
            // (так же — главные «Кинозал», «Подборки», «Витрина»: у них свой сплошной фон .bs-home__ground, src/bsstyle.js)
            '.bs-sh>.bs-ssn,.bs-home>.bs-ssn{position:absolute;z-index:0}' +
            '.bs-ssn__s{position:absolute;left:0;top:0;width:100%;height:200%;-webkit-animation:bs-ssn-down 24s linear infinite;animation:bs-ssn-down 24s linear infinite;will-change:transform}' +
            '.bs-ssn__s2{-webkit-animation-duration:34s;animation-duration:34s;left:1.5%}' +
            '.bs-ssn__s3{-webkit-animation-duration:48s;animation-duration:48s;left:-1%}' +
            '.bs-ssn--spring .bs-ssn__s1,.bs-ssn--autumn .bs-ssn__s1{-webkit-animation-duration:30s;animation-duration:30s}' +
            '.bs-ssn--summer .bs-ssn__s{-webkit-animation-name:bs-ssn-up;animation-name:bs-ssn-up;-webkit-animation-duration:40s;animation-duration:40s}' +
            '.bs-ssn--summer .bs-ssn__s2{-webkit-animation-duration:55s;animation-duration:55s}' +
            '.bs-ssn--summer .bs-ssn__s3{-webkit-animation-duration:70s;animation-duration:70s}' +
            '.bs-ssn__p{position:absolute;display:block}' +
            // зима: снег идёт наискосок (ветер: весь лист повёрнут на 12°, шва при повторе нет), ближний слой быстрее; иней в верхних углах и снежная дымка внизу — неподвижные,
            // очень прозрачные (текст и постеры читаются), без filter
            '.bs-ssn__r{position:absolute;left:0;top:0;width:100%;height:100%}' +
            '.bs-ssn--winter .bs-ssn__r{left:-15%;top:-12%;width:130%;height:124%;-webkit-transform:rotate(12deg);transform:rotate(12deg)}' +
            '.bs-ssn--winter .bs-ssn__s1{-webkit-animation-duration:20s;animation-duration:20s}' +
            '.bs-ssn--winter .bs-ssn__s2{-webkit-animation-duration:30s;animation-duration:30s;opacity:.85}' +
            '.bs-ssn--winter .bs-ssn__s3{-webkit-animation-duration:44s;animation-duration:44s;opacity:.6;font-size:.7em}' +
            '.bs-ssn--winter:before{content:"";position:absolute;left:0;top:0;right:0;height:38%;background:radial-gradient(ellipse at 0 0,rgba(214,232,255,.24),rgba(214,232,255,0) 45%),radial-gradient(ellipse at 100% 0,rgba(214,232,255,.24),rgba(214,232,255,0) 45%)}' +
            '.bs-ssn--winter:after{content:"";position:absolute;left:0;right:0;bottom:0;height:16%;background:linear-gradient(to top,rgba(230,240,255,.18),rgba(230,240,255,0))}' +
            // холст: ветер — сдвиг листа вбок (10,714% листа шириной 112% = 12% экрана ≈ tg 12° × высота 16:9), без поворота
            '@-webkit-keyframes bs-ssn-wind{from{-webkit-transform:translate3d(10.714%,-50%,0)}to{-webkit-transform:translate3d(0,0,0)}}' +
            '@keyframes bs-ssn-wind{from{transform:translate3d(10.714%,-50%,0)}to{transform:translate3d(0,0,0)}}' +
            '.bs-ssn--cv .bs-ssn__s{display:block}' +
            '.bs-ssn--cv.bs-ssn--winter .bs-ssn__s{left:-12%;width:112%;-webkit-animation-name:bs-ssn-wind;animation-name:bs-ssn-wind}' +
            '.bs-ssn--cv.bs-ssn--winter .bs-ssn__s3{font-size:1em}' +
            '.bs-ssn--cv:before,.bs-ssn--cv:after{display:none}.bs-ssn__f{position:absolute;left:0;top:0;width:100%;height:100%;display:block;will-change:transform}' +
            // спрятан: настройки, меню выбора, видео, поиск Lampa, рабочие экраны (SEASON_WORK) — где бы слой ни стоял
            'body.settings--open .bs-ssn,body.selectbox--open .bs-ssn,body.search--open .bs-ssn,body.bs-ssn-off .bs-ssn,body.bs-ssn-work .bs-ssn{display:none}' +
            '@media (prefers-reduced-motion:reduce){.bs-ssn{display:none}.bs-cap{display:none!important}.bs-ssn__s,.bs-cap i{-webkit-animation:none!important;animation:none!important}}';
        css += capsCss();
        var st = SEASON.css = document.createElement('style');
        st.id = 'bs-season-css';
        st.textContent = css;
        (document.head || document.body).appendChild(st);
    }
    /** Поставить / убрать слой по seasonWant(). Тот же сезон — ничего не трогаем. */
    function seasonApply() {
        var want = seasonWant(), el = SEASON.el;
        // видео идёт — слой прячем классом (не пересоздаём ~160 узлов на каждом старте плеера и смене серии, ревью 2.4.42), шапки стоят
        bodyCls('bs-ssn-off', SEASON.play);
        capsLook(SEASON.play ? '' : want);
        if (want === SEASON.kind && (!want || (el && el.parentNode))) return;
        if (el && el.parentNode) el.parentNode.removeChild(el);
        SEASON.el = null; SEASON.kind = want;
        if (!want || !document.body) return;
        seasonCss();
        el = SEASON.el = document.createElement('div');
        el.className = 'bs-ssn bs-ssn--' + want;
        el.setAttribute('aria-hidden', 'true');
        var far = SEASON.far = seasonFar();
        if (seasonCanvasOk()) {
            el.className += ' bs-ssn--cv';
            el.innerHTML = '<canvas class="bs-ssn__s bs-ssn__s1"></canvas><canvas class="bs-ssn__s bs-ssn__s2"></canvas>' + (far ? '<canvas class="bs-ssn__s bs-ssn__s3"></canvas>' : '');
            document.body.appendChild(el);
            try {
                var W = el.clientWidth || window.innerWidth, H = el.clientHeight || window.innerHeight,
                    em = parseFloat(window.getComputedStyle(el).fontSize) || 16, cvs = el.getElementsByTagName('canvas'), i;
                if (!(W > 0 && H > 0)) throw 0;   // размер окна ещё неизвестен — холсты 1×1 остались бы навсегда: прежние листы (в %)
                for (i = 0; i < cvs.length; i++) seasonCanvas(cvs[i], want, i + 1, W, H, em);
                if (want === 'winter') { var f = document.createElement('canvas'); f.className = 'bs-ssn__f'; el.insertBefore(f, el.firstChild); seasonFrost(f, W, H); }
                seasonPlace();
                return;
            } catch (e) {
                el.className = 'bs-ssn bs-ssn--' + want;   // холст не смог — прежние листы
            }
        }
        el.innerHTML = '<div class="bs-ssn__r">' + seasonSheet(want, 1) + seasonSheet(want, 2) + (far ? seasonSheet(want, 3) : '') + '</div>';
        if (!el.parentNode) document.body.appendChild(el);
        seasonPlace();
    }
    /** Третий, дальний лист (мелкие бледные снежинки) — только в классической Lampa. На главных со своим фоном («Стрим»,
     *  «Кинозал», «Подборки», «Витрина») слой под текстом афиши: над листами снега браузер держит текст отдельными слоями
     *  (+3–5 МБ на 1920×1080, tests/season-layers.mjs) — без дальнего листа память слоёв в пределе. */
    function seasonFar() {
        if (hasCls(document.body, 'bs-stream')) return false;
        try { if (window.BSStyle && typeof window.BSStyle.current === 'function') return window.BSStyle.current() === 'lampa'; } catch (e) {}
        return true;
    }
    /* Рабочие экраны — без снега (дизайн-аудит 2026-12-14, №01: снежинки ложились на буквы клавиатуры, названия, фокус):
     * поиск «Стрима», «Караоке» (и его поиск), «Хронология», «Источник», «Все серии». Настройки, меню выбора, поиск Lampa и
     * видео — классами body в CSS (seasonCss). */
    // + «Турецкие сериалы» (src/bsturk.js): сплошной чёрный фон .bs-tk в обоих видах — снег за ним невидим, но анимировался бы
    var SEASON_WORK = { bs_stream_search: 1, bs_karaoke: 1, bs_youtube: 1, bs_chrono: 1, bs_stream_source: 1, bs_stream_episodes: 1, bs_turk: 1, bs_turk_grid: 1 };
    // и карточка фильма «Стрима»: свой сплошной фон — снег за ней невидим, но анимировался бы (ревью 2026-12-14)
    var SEASON_WORK_STREAM = { full: 1 };
    /** Место слоя под активный экран: главная со своим сплошным фоном («Стрим» .bs-sh, «Кинозал» / «Подборки» / «Витрина» .bs-home)
     *  — внутрь неё сразу за фоном, иначе — в body (под окном Lampa). Рабочий экран — класс bs-ssn-work. Вид сменили на ходу
     *  (листов снега не столько, сколько нужно виду) — слой заново. Вызывается при смене экрана, не на каждую клавишу. */
    function seasonPlace() {
        var el = SEASON.el, comp = '', act, g, sh, stream;
        if (!document.body) return;
        stream = hasCls(document.body, 'bs-stream');
        if (el && SEASON.far !== seasonFar()) { SEASON.kind = '-'; seasonApply(); return; }     // seasonApply сам вызовет seasonPlace
        try { comp = (Lampa.Activity.active() || {}).component || ''; } catch (e) {}
        bodyCls('bs-ssn-work', SEASON_WORK[comp] === 1 || (stream && SEASON_WORK_STREAM[comp] === 1));
        if (!el) return;
        act = document.querySelector ? document.querySelector('.activity--active') : null;
        g = act && act.querySelector ? act.querySelector('.bs-sh>.bs-sh__ground,.bs-home>.bs-home__ground') : null;
        sh = g ? g.parentNode : null;
        if (sh) {
            if (el.parentNode !== sh || el.previousSibling !== g) sh.insertBefore(el, g.nextSibling);
            // во всё окно, как у body: холсты нарисованы под размер окна — без растяжения
            var rc = sh.getBoundingClientRect(), x = -Math.round(rc.left) + 'px', w = (window.innerWidth || document.documentElement.clientWidth) + 'px';
            if (el.style.left !== x) el.style.left = x;
            if (el.style.width !== w) { el.style.width = w; el.style.right = 'auto'; }
            // .bs-home ниже шапки: снег по высоте окна, от его верха
            var home = hasCls(sh, 'bs-home'), y = home ? -Math.round(rc.top) + 'px' : '', hh = home ? (window.innerHeight || document.documentElement.clientHeight) + 'px' : '';
            if (el.style.top !== y) el.style.top = y;
            if (el.style.height !== hh) { el.style.height = hh; el.style.bottom = home ? 'auto' : ''; }
        } else if (el.parentNode !== document.body) {
            el.style.left = el.style.width = el.style.right = el.style.top = el.style.height = el.style.bottom = '';
            document.body.appendChild(el);
        }
    }
    function seasonPlaceSoon() {
        clearTimeout(SEASON.place);
        try { seasonPlace(); } catch (e) {}
        // запасной повтор: экран мог сразу после start поменять свой фон (главная убрала афишу — plain(), вид перестроил главную)
        SEASON.place = setTimeout(function () { try { seasonPlace(); } catch (e) {} }, 700);
    }

    /* ---------- снег копится на карточках «Топ-10» (владелец 2026-12-11) ----------
     * Над каждой из первых 5 карточек ряда (столько видно на экране) по очереди падают 4 снежинки: долетают до верхнего края постера, ложатся
     * и сливаются со снежной шапкой — шапка растёт ступенькой после каждой. Выросла — оседает, по бокам постера
     * стекают капли, с края осыпаются комочки, шапка тает; цикл 32 с, у каждой карточки свой сдвиг. Видимая высота
     * падения — ~1,7 em: выше ряд обрезает сама Lampa (overflow у ряда; раскладку не трогаем).
     * Элементы: один блок .bs-cap в .card__view (вставляет capsTick раз в 1,5 с, пока включено), внутри 8 частей,
     * анимируются только transform и opacity, ни одного JS на кадр. Шапка и капли — над постером и сбоку от него,
     * постер и название ряда не закрывают. Выключатель «Снег на карточках»; на слабых ТВ всё сезонное выключено. */
    var CAP_SVG = "data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 24' preserveAspectRatio='none'%3E" +
        "%3Cpath d='M0 24L0 15C0 7 7 3 14 6C19 -1 32 -1 38 5C45 -2 58 -1 63 5C70 -1 83 0 87 6C95 3 100 9 100 15L100 24Z' " +
        "fill='%23f6f9ff' stroke='%23a9c3e6' stroke-opacity='.6' stroke-width='.8'/%3E%3C/svg%3E";
    var CAP_N = 5, CAP_P = 32, CAP_LAND = [10, 24, 38, 52], CAP_STEP = 5.3;
    var CAP = { timer: 0 };
    function capsOn() { return lsGet('bs_season_caps') !== 'false'; }
    function capsLook(want) {
        var on = want === 'winter' && capsOn() && !dev('weak') && !noWinter();   // слабый ТВ — без шапок и при «Зиме», выбранной вручную (ревью 2.4.42)
        bodyCls('bs-ssn-caps', on);
        if (on && !CAP.timer) { capsTick(); CAP.timer = setInterval(function () { try { capsTick(); } catch (e) {} }, 1500); }
        if (!on && CAP.timer) { clearInterval(CAP.timer); CAP.timer = 0; }
    }
    /** Блок снега для карточки i (0…5). */
    function capHtml(i) {
        var r = seasonRnd(41 + i * 17), f = '', k, x, s;
        for (k = 0; k < CAP_LAND.length; k++) {
            x = (12 + r() * 70).toFixed(1); s = (0.34 + r() * 0.16).toFixed(2);
            f += '<i class="bs-cap__f bs-cap__f' + k + '" style="left:' + x + '%;width:' + s + 'em;height:' + s + 'em"></i>';
        }
        return '<div class="bs-cap bs-cap--' + i + '" aria-hidden="true"><i class="bs-cap__h"></i>' + f +
            '<i class="bs-cap__d bs-cap__d--l"></i><i class="bs-cap__d bs-cap__d--r"></i><i class="bs-cap__c"></i></div>';
    }
    /** Вставить снег на первые 5 карточек «Топ-10» на экране (уже вставленный не трогаем). */
    function capsTick() {
        if (document.hidden || !document.body || !hasCls(document.body, 'bs-ssn-caps') || !hasCls(document.body, 'bs-stream') || !document.querySelectorAll) return;
        var cards = document.querySelectorAll('.activity--active .bs-st-card:not(.bs-gh__card)'), i, v, d;
        // первая карточка — без шапки: над ней название ряда, шапка залезала под текст (тестер 2.4.42); снег — на 2-й…6-й
        for (i = 1; i < cards.length && i <= CAP_N; i++) {
            v = cards[i].querySelector('.card__view');
            if (!v || v.querySelector('.bs-cap')) continue;
            d = document.createElement('div');
            d.innerHTML = capHtml(i);
            if (d.firstChild) v.appendChild(d.firstChild);
        }
    }
    function capsCss() {
        var B = 'body.bs-ssn-caps ', s = '', k, i, dl;
        // снежинка k: появляется у верхней границы видимого, падает ~1,9 с, лежит на шапке и тает в ней
        function fall(name, k, h) {
            var L = CAP_LAND[k], y = -(0.12 + k * 0.12).toFixed(2);
            return kf(name, '0%,' + (L - 7) + '%{transform:translate3d(0,-' + h + 'em,0);opacity:0}' + (L - 6) + '%{transform:translate3d(.12em,-' + (h - 0.1).toFixed(2) + 'em,0);opacity:.95}' +
                (L - 3) + '%{transform:translate3d(-.1em,-' + (h / 2).toFixed(2) + 'em,0);opacity:1}' + L + '%{transform:translate3d(0,' + y + 'em,0);opacity:1}' +
                (L + 4) + '%{transform:translate3d(0,' + y + 'em,0);opacity:1}' + (L + 6) + '%,100%{transform:translate3d(0,' + y + 'em,0);opacity:0}');
        }
        // первая карточка стоит под названием ряда — снежинка падает с меньшей высоты, по названию не пролетает
        for (k = 0; k < CAP_LAND.length; k++) s += fall('bs-cap-f' + k, k, 1.8);
        // шапка: ступенька после каждой снежинки, потом оседает и тает
        s += kf('bs-cap-h', '0%,' + CAP_LAND[0] + '%{transform:scaleY(.02);opacity:0}' + (CAP_LAND[0] + 1.5) + '%,' + CAP_LAND[1] + '%{transform:scaleY(.28);opacity:1}' +
            (CAP_LAND[1] + 1.5) + '%,' + CAP_LAND[2] + '%{transform:scaleY(.52)}' + (CAP_LAND[2] + 1.5) + '%,' + CAP_LAND[3] + '%{transform:scaleY(.76)}' +
            (CAP_LAND[3] + 1.5) + '%,64%{transform:translateY(0) scaleY(1);opacity:1}72%{transform:translateY(.05em) scaleY(.94)}' +
            '86%{transform:translateY(.12em) scaleY(.55);opacity:.9}95%{transform:translateY(.15em) scaleY(.2);opacity:0}100%{transform:scaleY(.02);opacity:0}');
        // капли по бокам постера: вытягиваются вниз, срываются
        s += kf('bs-cap-d', '0%,62%{transform:translate3d(0,0,0) scaleY(0);opacity:0}66%{transform:translate3d(0,0,0) scaleY(.35);opacity:1}' +
            '78%{transform:translate3d(0,0,0) scaleY(1);opacity:1}84%{transform:translate3d(0,1.4em,0) scaleY(.5);opacity:0}100%{opacity:0}');
        // комочки осыпаются с правого края в просвет между карточками
        s += kf('bs-cap-c', '0%,70%{transform:translate3d(0,0,0);opacity:0}73%{opacity:1}92%{transform:translate3d(.15em,2.8em,0);opacity:0}100%{opacity:0}');
        s += '.bs-cap{display:none}' + B + '.bs-cap{display:block;position:absolute;left:-.18em;right:-.18em;bottom:100%;height:2.2em;margin-bottom:-.12em;z-index:3;pointer-events:none}' +
            B + '.bs-cap i{position:absolute;display:block}' +
            B + '.bs-cap__h{left:0;right:0;bottom:0;height:1.15em;background:url("' + CAP_SVG + '") no-repeat 0 100%;background-size:100% 100%;' +
            '-webkit-transform-origin:50% 100%;transform-origin:50% 100%;opacity:0;' + an('bs-cap-h ' + CAP_P + 's ease-out infinite') + '}' +
            B + '.bs-cap__f{bottom:0;margin-left:-.2em;border-radius:50%;opacity:0;background:radial-gradient(circle,#fff 0,#fff 40%,rgba(235,244,255,.6) 64%,rgba(235,244,255,0) 74%)}' +
            B + '.bs-cap__d{bottom:-.55em;width:.24em;height:.62em;border-radius:.12em .12em .14em .14em;background:radial-gradient(ellipse at 50% 72%,#fff 0,#f2f7ff 45%,rgba(214,232,255,.85) 100%);' +
            '-webkit-transform-origin:50% 0;transform-origin:50% 0;opacity:0;' + an('bs-cap-d ' + CAP_P + 's ease-in infinite') + '}' +
            B + '.bs-cap__d--l{left:-.1em}' + B + '.bs-cap__d--r{right:-.1em;-webkit-animation-delay:-1.2s;animation-delay:-1.2s}' +
            B + '.bs-cap__c{right:-.05em;bottom:-.1em;width:.2em;height:.2em;border-radius:50%;background:#fff;opacity:0;box-shadow:-.3em .45em 0 -.02em #f2f7ff,.1em .9em 0 -.04em #fff;' +
            an('bs-cap-c ' + CAP_P + 's linear infinite') + '}';
        for (k = 0; k < CAP_LAND.length; k++) {
            s += B + '.bs-cap__f' + k + '{' + an('bs-cap-f' + k + ' ' + CAP_P + 's linear infinite') + '}';
        }
        // у каждой карточки свой сдвиг цикла (все части блока — одинаковый, чтобы снежинка и шапка совпадали)
        for (i = 2; i <= CAP_N; i++) {
            dl = -((i - 1) * CAP_STEP).toFixed(1) + 's';
            s += B + '.bs-cap--' + i + ' .bs-cap__h,' + B + '.bs-cap--' + i + ' .bs-cap__f,' + B + '.bs-cap--' + i + ' .bs-cap__d--l,' + B + '.bs-cap--' + i + ' .bs-cap__c{-webkit-animation-delay:' + dl + ';animation-delay:' + dl + '}' +
                B + '.bs-cap--' + i + ' .bs-cap__d--r{-webkit-animation-delay:' + (-((i - 1) * CAP_STEP) - 1.2).toFixed(1) + 's;animation-delay:' + (-((i - 1) * CAP_STEP) - 1.2).toFixed(1) + 's}';
        }
        return s;
    }

    /* ---------- погода для заставки ----------
     * Место: город из настроек (bs_weather_city) → координаты Open-Meteo Geocoding; без города — по IP (get.geojs.io,
     * запасной ipwho.is). Погода: Open-Meteo (без ключа), запасной wttr.in (он же сам находит место по IP и по городу).
     * Ответ храним 30 мин (на заставке — до 3 ч), место по IP — сутки: заставка открывается сразу, без ожидания сети.
     * Ничего не вышло — заставка по времени года. Запросы — XMLHttpRequest с таймаутом (ES5, старые Tizen). */
    var WX_TTL = 30 * 60000, WX_STALE = 3 * 3600000, LOC_TTL = 24 * 3600000, WX_WAIT = 8000;
    var WX = { busy: false, wait: [], timer: 0 };
    function getJson(url, done) {
        var x, fin = false, t = 0;
        function end(v) { if (fin) return; fin = true; clearTimeout(t); try { done(v); } catch (e) {} }
        try {
            x = new XMLHttpRequest();
            x.open('GET', url, true);
            x.onload = function () { var v = null; if (x.status >= 200 && x.status < 300) { try { v = JSON.parse(x.responseText); } catch (e) {} } end(v); };
            x.onerror = function () { end(null); };
            x.onabort = function () { end(null); };
            t = setTimeout(function () { try { x.abort(); } catch (e) {} end(null); }, WX_WAIT);
            x.send();
        } catch (e) { end(null); }
    }
    function readJson(k) { try { return JSON.parse(lsGet(k) || 'null'); } catch (e) { return null; } }
    function num(v) { var n = parseFloat(v); return isFinite(n) ? n : null; }
    /** WMO-код Open-Meteo → вид погоды. */
    function wmoKind(c) {
        c = +c;
        if (c <= 1) return 'clear';
        if (c === 2) return 'partly';
        if (c === 3) return 'cloudy';
        if (c === 45 || c === 48) return 'fog';
        if (c >= 51 && c <= 57) return 'drizzle';
        if ((c >= 61 && c <= 67) || (c >= 80 && c <= 82)) return 'rain';
        if ((c >= 71 && c <= 77) || c === 85 || c === 86) return 'snow';
        if (c >= 95) return 'thunder';
        return 'cloudy';
    }
    /** Код погоды wttr.in (WWO) → вид погоды. */
    var WWO = { 113: 'clear', 116: 'partly', 119: 'cloudy', 122: 'cloudy', 143: 'fog', 248: 'fog', 260: 'fog', 263: 'drizzle', 266: 'drizzle', 281: 'drizzle', 284: 'drizzle',
        200: 'thunder', 386: 'thunder', 389: 'thunder', 392: 'thunder', 395: 'thunder' };
    function wwoKind(c) {
        c = +c;
        if (WWO[c]) return WWO[c];
        if (c === 176 || (c >= 293 && c <= 314) || (c >= 353 && c <= 359)) return 'rain';
        if (c === 179 || c === 182 || c === 185 || c === 227 || c === 230 || (c >= 317 && c <= 338) || c === 350 || (c >= 362 && c <= 377)) return 'snow';
        return 'cloudy';
    }
    var WX_TEXT = { clear: 'Ясно', partly: 'Переменная облачность', cloudy: 'Пасмурно', fog: 'Туман', drizzle: 'Морось', rain: 'Дождь', snow: 'Снег', thunder: 'Гроза' };
    /** Место ТВ: {lat, lon, city} или {city} (только для wttr.in) или null. */
    function wxPlace(done) {
        var city = String(lsGet('bs_weather_city') || '').replace(/^\s+|\s+$/g, ''), c = readJson('bs_wx_loc');
        if (c && c.at && Date.now() - c.at < (c.ttl || LOC_TTL) && (c.q || '') === city && (c.lat != null || c.city)) return done(c);
        // short — сеть не ответила (место неполное): помним 10 мин, а не сутки (ревью 2.4.42)
        function keep(p, short) { if (p) { p.q = city; p.at = Date.now(); if (short) p.ttl = 600000; lsSet('bs_wx_loc', JSON.stringify(p)); } done(p); }
        if (city) {
            return getJson('https://geocoding-api.open-meteo.com/v1/search?count=1&language=ru&name=' + encodeURIComponent(city), function (r) {
                var g = r && r.results && r.results[0];
                if (g && num(g.latitude) != null && num(g.longitude) != null) keep({ lat: num(g.latitude), lon: num(g.longitude), city: g.name || city });
                else keep({ city: city }, !r);                      // координат нет — wttr.in найдёт по названию
            });
        }
        // по IP город приходит латиницей («Tashkent») — русское название у Open-Meteo Geocoding (рядом с теми же координатами)
        function ru(p) {
            if (!p.city) return keep(p);
            getJson('https://geocoding-api.open-meteo.com/v1/search?count=5&language=ru&name=' + encodeURIComponent(p.city), function (r) {
                var l = (r && r.results) || [], i;
                for (i = 0; i < l.length; i++) {
                    if (Math.abs(num(l[i].latitude) - p.lat) < 0.6 && Math.abs(num(l[i].longitude) - p.lon) < 0.6 && l[i].name) { p.city = l[i].name; break; }
                }
                keep(p, !r);
            });
        }
        getJson('https://get.geojs.io/v1/ip/geo.json', function (r) {
            if (r && num(r.latitude) != null && num(r.longitude) != null) return ru({ lat: num(r.latitude), lon: num(r.longitude), city: r.city || '' });
            getJson('https://ipwho.is/', function (w) {
                if (w && w.success !== false && num(w.latitude) != null && num(w.longitude) != null) ru({ lat: num(w.latitude), lon: num(w.longitude), city: w.city || '' });
                else done(null);                                   // wttr.in без места сам найдёт по IP
            });
        });
    }
    function wxOpenMeteo(p, done) {
        getJson('https://api.open-meteo.com/v1/forecast?latitude=' + p.lat + '&longitude=' + p.lon +
            '&current=temperature_2m,apparent_temperature,weather_code,is_day,wind_speed_10m&wind_speed_unit=ms&timezone=auto', function (r) {
            var c = r && r.current;
            if (!c || num(c.temperature_2m) == null || c.weather_code == null) return done(null);
            done({ kind: wmoKind(c.weather_code), temp: num(c.temperature_2m), feels: num(c.apparent_temperature), wind: num(c.wind_speed_10m),
                day: c.is_day !== 0, city: p.city || '', src: 'open-meteo' });
        });
    }
    function wxWttr(p, done) {
        var where = p ? (p.lat != null ? p.lat + ',' + p.lon : p.city) : '';
        getJson('https://wttr.in/' + encodeURIComponent(where || '') + '?format=j1&lang=ru', function (r) {
            var c = r && r.current_condition && r.current_condition[0];
            if (!c || num(c.temp_C) == null) return done(null);
            var a = r.nearest_area && r.nearest_area[0], h = new Date().getHours(), city = (p && p.city) || '';
            if (!city && a && a.areaName && a.areaName[0]) city = a.areaName[0].value || '';
            done({ kind: wwoKind(c.weatherCode), temp: num(c.temp_C), feels: num(c.FeelsLikeC),
                wind: num(c.windspeedKmph) == null ? null : Math.round(num(c.windspeedKmph) / 3.6), day: h >= 7 && h < 19, city: city, src: 'wttr' });
        });
    }
    /** Погода сейчас (кэш 30 мин); done(данные) или done(null). Запросы не дублируются. */
    function wxGet(done, force) {
        var c = readJson('bs_wx');
        if (!force && c && c.at && Date.now() - c.at < WX_TTL) return done(c);
        WX.wait.push(done);
        if (WX.busy) return;
        WX.busy = true;
        var city = lsGet('bs_weather_city') || '';
        function fin(w) {
            WX.busy = false;
            // пока шёл запрос, город сменили — ответ про старое место не храним, спрашиваем снова (ревью 2.4.42)
            if ((lsGet('bs_weather_city') || '') !== city) { var l0 = WX.wait; WX.wait = []; wxGet(function (x) { for (var j = 0; j < l0.length; j++) { try { l0[j](x); } catch (e) {} } }, true); return; }
            if (w) { w.at = Date.now(); lsSet('bs_wx', JSON.stringify(w)); }
            var l = WX.wait; WX.wait = [];
            for (var i = 0; i < l.length; i++) { try { l[i](w || null); } catch (e) {} }
        }
        wxPlace(function (p) {
            if (p && p.lat != null) wxOpenMeteo(p, function (w) { if (w) fin(w); else wxWttr(p, fin); });
            else wxWttr(p, fin);
        });
    }
    /** Что показать на заставке: погода не старше 3 ч или null. */
    function wxCached() { var c = readJson('bs_wx'); return c && c.at && Date.now() - c.at < WX_STALE && WX_TEXT[c.kind] ? c : null; }

    /* ---------- заставка ----------
     * Свой тип заставки Lampa (Screensaver.class_list.bs_weather), как Ambient Mode в Google TV (владелец 2026-12-11: «не
     * красиво, нужно именно от самого Google, самому ничего не надо», «как в Google TV — живые фото с погодой»): на весь
     * экран — лента живых фото Google (та же страница Chromecast, что у заставки «ChromeCast» ядра), поверх в правом нижнем
     * углу — часы, дата и погода значком погоды Google. Своё небо не рисуем. Страница Google сама пишет внизу справа часы
     * (12 ч) и «Change your backgrounds…» — рамку делаем выше экрана, эта строка уходит за нижний край; на её месте — наше.
     * Google не открылся — тёмный фон с теми же часами и погодой. */
    var SC = 'bs-wx', G_HOME = 'https://clients3.google.com/cast/chromecast/home', G_ICON = 'https://ssl.gstatic.com/onebox/weather/64/';
    // значки погоды Google (те же, что в поиске Google); ночью «ясно» — без значка (у Google нет ночного)
    var WX_ICON = { clear: 'sunny', partly: 'partly_cloudy', cloudy: 'cloudy', fog: 'fog', drizzle: 'rain_light', rain: 'rain', snow: 'snow', thunder: 'thunderstorms' };
    function two(n) { return (n < 10 ? '0' : '') + n; }
    var MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
    var DAYS = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'];
    function deg(t) { if (t == null) return ''; t = Math.round(t); return (t > 0 ? '+' : t < 0 ? '−' : '') + Math.abs(t) + '°'; }
    /** Значок погоды Google для w или ''. */
    function wxIcon(w) {
        if (!w || !WX_ICON[w.kind] || (w.kind === 'clear' && w.day === false)) return '';
        return G_ICON + WX_ICON[w.kind] + '.png';
    }
    function wxInfo(w) {
        if (!w) return '';
        var ic = wxIcon(w), sub = [WX_TEXT[w.kind]];
        if (w.city) sub.push(w.city);
        return '<div class="' + SC + '__wx">' + (ic ? '<img class="' + SC + '__ic" alt="" src="' + esc(ic) + '">' : '') +
            '<span class="' + SC + '__t">' + esc(deg(w.temp)) + '</span></div><div class="' + SC + '__sub">' + esc(sub.join(' · ')) + '</div>';
    }
    function kf(n, body) { return '@-webkit-keyframes ' + n + '{' + body.replace(/transform:/g, '-webkit-transform:') + '}@keyframes ' + n + '{' + body + '}'; }
    function an(v) { return '-webkit-animation:' + v + ';animation:' + v; }
    function wxCss() {
        if (WX.css && WX.css.parentNode) return;
        var sh = 'text-shadow:0 .05em .4em rgba(0,0,0,.55)';
        var css = '.' + SC + '{position:absolute;left:0;top:0;right:0;bottom:0;overflow:hidden;background:#0b0d12;color:#fff;font-family:inherit}' +
            '.' + SC + '__g{position:absolute;left:0;top:0;width:100%;height:118%;border:0;pointer-events:none}' +
            // затемнение в углу с часами — текст читается на любом фото (как в Google TV)
            '.' + SC + '__shade{position:absolute;right:0;bottom:0;width:60%;height:45%;background:radial-gradient(ellipse at 100% 100%,rgba(0,0,0,.55),rgba(0,0,0,0) 70%)}' +
            '.' + SC + '__info{position:absolute;right:5%;bottom:7%;text-align:right;' + sh + '}' +
            '.' + SC + '__time{font-size:6em;font-weight:300;line-height:1;letter-spacing:-.02em}' +
            '.' + SC + '__date{font-size:1.6em;opacity:.9;margin-top:.25em}' +
            '.' + SC + '__wx{margin-top:.6em;font-size:2.4em;font-weight:400;line-height:1}' +
            '.' + SC + '__ic{width:1.25em;height:1.25em;vertical-align:middle;margin-right:.25em}' +
            '.' + SC + '__t{vertical-align:middle}' +
            '.' + SC + '__sub{font-size:1.45em;opacity:.9;margin-top:.3em}';
        var st = WX.css = document.createElement('style');
        st.id = 'bs-wx-css';
        st.textContent = css;
        (document.head || document.body).appendChild(st);
    }
    /** Заставка Lampa: new Saver(params); create(); render() → элемент; destroy(). */
    function Saver() { this.el = null; this.box = null; this.clock = 0; this.dead = false; }
    Saver.prototype.create = function () {
        var self = this, c = readJson('bs_wx');
        wxCss();
        this.el = document.createElement('div');
        this.el.className = SC;
        this.el.setAttribute('data-wx', 'google');
        var fr = document.createElement('iframe');
        fr.className = SC + '__g';
        fr.setAttribute('scrolling', 'no');
        fr.setAttribute('tabindex', '-1');
        fr.src = G_HOME;
        this.el.appendChild(fr);
        this.el.appendChild(document.createElement('div')).className = SC + '__shade';
        this.box = this.el.appendChild(document.createElement('div'));
        this.box.className = SC + '__info';
        this.draw(wxCached());
        this.clock = setInterval(function () { self.tick(); }, 15000);
        if (!c || !c.at || Date.now() - c.at >= WX_TTL) wxGet(function (w) { if (!self.dead && w) self.draw(w); });
    };
    Saver.prototype.draw = function (w) {
        if (!this.box) return;
        this.el.setAttribute('data-wx', w ? w.kind : 'google');
        this.box.innerHTML = '<div class="' + SC + '__time"></div><div class="' + SC + '__date"></div>' + wxInfo(w);
        var im = this.box.querySelector ? this.box.querySelector('.' + SC + '__ic') : null;
        if (im) im.onerror = function () { if (im.parentNode) im.parentNode.removeChild(im); };
        this.tick();
    };
    Saver.prototype.tick = function () {
        if (!this.box || !this.box.querySelector) return;
        var d = new Date(), t = this.box.querySelector('.' + SC + '__time'), dt = this.box.querySelector('.' + SC + '__date');
        if (t) t.textContent = two(d.getHours()) + ':' + two(d.getMinutes());
        if (dt) dt.textContent = DAYS[d.getDay()] + ', ' + d.getDate() + ' ' + MONTHS[d.getMonth()];
    };
    Saver.prototype.render = function () { return this.el; };
    Saver.prototype.destroy = function () {
        this.dead = true;
        clearInterval(this.clock);
        if (this.el && this.el.parentNode) this.el.parentNode.removeChild(this.el);
        this.el = this.box = null;
    };
    function saverOn() { return lsGet('bs_ss_weather') !== 'false'; }
    /** Погода вместо заставки ядра — только если тип заставки не выбран или стоит по умолчанию («Aerial»): выбранный человеком
     *  CUB или тип другого плагина не подменяем (ревью 2.4.42). */
    function saverTakes() {
        if (!saverOn()) return false;
        var t = '';
        try { t = lsGet('screensaver_type') || ''; } catch (e) {}
        // «Природа» в браузере ставит сам loader.js (bs_ss_web: видео Aerial там не грузится) — человек её не выбирал (тестер 2.4.42)
        return !t || t === 'aerial' || (t === 'nature' && lsGet('bs_ss_web') === '1' && lsGet('bs_ss_pick') !== '1');
    }
    /** Заставка вообще может показаться: включена в Lampa и будет нашей — только тогда погоду грузим заранее. */
    function saverUse() {
        try { if (Lampa.Storage.field('screensaver') === false) return false; } catch (e) {}
        return saverTakes();
    }
    /** Свой тип заставки в Lampa; по таймеру (без явного типа) и с включённой настройкой — погода. */
    function saverInstall() {
        var S = Lampa.Screensaver;
        if (!S || !S.class_list || S.bsWeather) return;
        S.class_list.bs_weather = Saver;
        var show = S.show;
        S.bsWeather = true;
        S.show = function (type, params) {
            if (typeof type !== 'string' && saverTakes()) type = 'bs_weather';
            return show.call(this, type, params);
        };
    }

    /* ---------- настройки и запуск ---------- */
    function addSettings() {
        var api = Lampa.SettingsApi, C = 'bs_update';
        if (!api || typeof api.addParam !== 'function') return;
        // ТВ — без зимней темы: пунктов сезона и снега на карточках нет (погода на заставке — есть)
        if (!noWinter()) api.addParam({
            component: C,
            param: { name: 'bs_season', type: 'select', values: { auto: 'По дате (само)', off: 'Выключено', winter: SEASONS.winter, spring: SEASONS.spring, summer: SEASONS.summer, autumn: SEASONS.autumn }, 'default': 'auto' },
            field: { name: 'Сезонное оформление', description: 'Снегопад зимой, лепестки весной, огоньки летом, листья осенью. Во время просмотра выключено; на слабых телевизорах — только если время года выбрано вручную' },
            onChange: function (v) { lsSet('bs_season', String(v || 'auto')); SEASON.kind = '-'; seasonApply(); }
        });
        if (!noWinter()) api.addParam({
            component: C,
            param: { name: 'bs_season_caps', type: 'trigger', 'default': true },
            field: { name: 'Снег на карточках', description: 'Зимой снег оседает на карточках «Топ-10» и осыпается с краёв' },
            onChange: function (v) { lsSet('bs_season_caps', String(v === true || v === 'true')); capsLook(SEASON.kind); }
        });
        api.addParam({
            component: C,
            param: { name: 'bs_ss_weather', type: 'trigger', 'default': true },
            field: { name: 'Погода на заставке', description: 'Заставка показывает погоду за окном: снег, дождь, солнце, облака. Место — город ниже или по интернету (IP). Если в Lampa выбран другой тип заставки (не «Aerial»), остаётся он' },
            onChange: function (v) { lsSet('bs_ss_weather', String(v === true || v === 'true')); }
        });
        api.addParam({
            component: C,
            param: { name: 'bs_weather_city', type: 'input', values: '', placeholder: 'Например: Ташкент', 'default': '' },
            field: { name: 'Город для погоды', description: 'Пусто — определить по интернету' },
            onChange: function (v) {
                lsSet('bs_weather_city', String(v || ''));
                try { window.localStorage.removeItem('bs_wx'); } catch (e) {}
                setTimeout(function () { try { wxGet(function () {}, true); } catch (e) {} }, 0);
            }
        });
    }
    function start() {
        try { addSettings(); } catch (e) { console.log('BS season settings', e && e.message); }
        if (noWinter()) { try { tvCss(); coreGuard(); } catch (e) {} }
        try { saverInstall(); } catch (e) { console.log('BS season saver', e && e.message); }
        seasonApply();
        try {
            Lampa.Player.listener.follow('start', function () { if (SEASON.play) return; SEASON.play = true; seasonApply(); });
            Lampa.Player.listener.follow('destroy', function () { if (!SEASON.play) return; SEASON.play = false; seasonApply(); });
        } catch (e) {}
        try { Lampa.Storage.listener.follow('change', function (e) { if (e && e.name === 'animation') setTimeout(seasonApply, 0); }); } catch (e) {}
        // Apply changes immediately, including old Tizen's MediaQueryList API.
        try {
            var motion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
            if (motion && motion.addEventListener) motion.addEventListener('change', seasonApply);
            else if (motion && motion.addListener) motion.addListener(seasonApply);
        } catch (e) {}
        // смена экрана: слой — под содержимое нового экрана или спрятать (рабочий экран)
        try { Lampa.Listener.follow('activity', function (e) { if (e && (e.type === 'start' || e.type === 'archive' || e.type === 'destroy')) seasonPlaceSoon(); }); } catch (e) {}
        // холст не тянется сам, как листы в %: окно сменило размер (браузер, MSX) — перерисовать (на ТВ размер не меняется)
        var rsz = 0;
        try { window.addEventListener('resize', function () { clearTimeout(rsz); rsz = setTimeout(function () { try { if (SEASON.el && hasCls(SEASON.el, 'bs-ssn--cv')) { SEASON.kind = '-'; seasonApply(); } } catch (e) {} }, 500); }); } catch (e) {}
        // ТВ стоит включённым неделями: раз в час — не сменился ли сезон; погоду — заранее (заставка открывается сразу)
        SEASON.timer = setInterval(function () { try { if (!document.hidden) seasonApply(); } catch (e) {} }, 3600000);
        // погоду заранее — только если заставка с погодой может показаться (иначе запросов о месте ТВ не шлём, ревью 2.4.42)
        setTimeout(function () { try { if (saverUse()) wxGet(function () {}); } catch (e) {} }, 30000);
        WX.timer = setInterval(function () { try { if (!document.hidden && saverUse()) wxGet(function () {}); } catch (e) {} }, WX_TTL);
    }

    return { start: start, _coreGuard: coreGuard, _seasonOf: seasonOf, _seasonWant: seasonWant, _seasonApply: seasonApply, _seasonPlace: seasonPlace, place: seasonPlaceSoon, _season: SEASON, _seasonSheet: seasonSheet, _seasonFlake: seasonFlake,
        _capsCss: capsCss, _capsTick: capsTick, _cap: CAP, _wmo: wmoKind, _wwo: wwoKind, _wxGet: wxGet, _wxPlace: wxPlace, _wxIcon: wxIcon, _wxInfo: wxInfo, _Saver: Saver, _saverInstall: saverInstall, _wx: WX };
})();
