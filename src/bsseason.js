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
     * Lampa сама берёт время года по дате и рисует лёгкий эффект поверх экрана: зима — снег, весна — лепестки, лето — тёплые
     * огоньки (плывут вверх), осень — листья. Не мешать смотреть: слой ниже меню сверху, шапки, настроек, окон и плеера
     * (z-index 14 < 15), не ловит пульт и мышь (pointer-events:none), частицы мелкие и полупрозрачные; во время видео,
     * на слабых ТВ (BSDevice.weak, «Плавный режим»), при выключенной анимации Lampa и prefers-reduced-motion — выключен.
     * Дёшево для ТВ (правило 25): частицы стоят неподвижно на трёх «листах» высотой в два экрана, двигаются только листы
     * (transform, бесконечно, разная скорость — глубина): 3 слоя композиции, ни одного пересчёта раскладки и JS на кадр.
     * Настройка «Сезонное оформление» (Sunic Apps → Интерфейс): по дате / выключено / любое время года вручную. */
    var SEASONS = { winter: 'Зима — снегопад', spring: 'Весна — лепестки', summer: 'Лето — тёплые огоньки', autumn: 'Осень — листья' };
    var SEASON = { el: null, kind: '', play: false, timer: 0, css: null };
    /** Время года по месяцу (северное полушарие): декабрь–февраль — зима, март–май — весна, июнь–август — лето, иначе осень. */
    function seasonOf(d) {
        var m = (d || new Date()).getMonth();
        return m === 11 || m < 2 ? 'winter' : m < 5 ? 'spring' : m < 8 ? 'summer' : 'autumn';
    }
    /** Что показывать сейчас: '' — ничего. */
    function seasonWant() {
        var v = lsGet('bs_season') || 'auto';
        if (v === 'off') return '';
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
    function seasonCss() {
        if (SEASON.css && SEASON.css.parentNode) return;
        var k = '@-webkit-keyframes bs-ssn-down{from{-webkit-transform:translate3d(0,-50%,0)}to{-webkit-transform:translate3d(0,0,0)}}' +
            '@keyframes bs-ssn-down{from{transform:translate3d(0,-50%,0)}to{transform:translate3d(0,0,0)}}' +
            '@-webkit-keyframes bs-ssn-up{from{-webkit-transform:translate3d(0,0,0)}to{-webkit-transform:translate3d(0,-50%,0)}}' +
            '@keyframes bs-ssn-up{from{transform:translate3d(0,0,0)}to{transform:translate3d(0,-50%,0)}}';
        var css = k +
            '.bs-ssn{position:fixed;left:0;top:0;right:0;bottom:0;z-index:14;pointer-events:none;overflow:hidden}' +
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
            'body.settings--open>.bs-ssn,body.selectbox--open>.bs-ssn,body.bs-ssn-off>.bs-ssn{display:none}' +
            '@media (prefers-reduced-motion:reduce){.bs-ssn{display:none}}';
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
        el.innerHTML = '<div class="bs-ssn__r">' + seasonSheet(want, 1) + seasonSheet(want, 2) + seasonSheet(want, 3) + '</div>';
        document.body.appendChild(el);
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
        var on = want === 'winter' && capsOn() && !dev('weak');   // слабый ТВ — без шапок и при «Зиме», выбранной вручную (ревью 2.4.42)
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
        for (i = 0; i < cards.length && i < CAP_N; i++) {
            v = cards[i].querySelector('.card__view');
            if (!v || v.querySelector('.bs-cap')) continue;
            d = document.createElement('div');
            d.innerHTML = capHtml(i);
            if (d.firstChild) v.appendChild(d.firstChild);
        }
    }
    function capsCss() {
        var B = 'body.bs-ssn-caps ', s = '', k, L, i, y, dl;
        // снежинка k: появляется у верхней границы видимого, падает ~1,9 с, лежит на шапке и тает в ней
        function fall(name, k, h) {
            var L = CAP_LAND[k], y = -(0.12 + k * 0.12).toFixed(2);
            return kf(name, '0%,' + (L - 7) + '%{transform:translate3d(0,-' + h + 'em,0);opacity:0}' + (L - 6) + '%{transform:translate3d(.12em,-' + (h - 0.1).toFixed(2) + 'em,0);opacity:.95}' +
                (L - 3) + '%{transform:translate3d(-.1em,-' + (h / 2).toFixed(2) + 'em,0);opacity:1}' + L + '%{transform:translate3d(0,' + y + 'em,0);opacity:1}' +
                (L + 4) + '%{transform:translate3d(0,' + y + 'em,0);opacity:1}' + (L + 6) + '%,100%{transform:translate3d(0,' + y + 'em,0);opacity:0}');
        }
        // первая карточка стоит под названием ряда — снежинка падает с меньшей высоты, по названию не пролетает
        for (k = 0; k < CAP_LAND.length; k++) s += fall('bs-cap-f' + k, k, 1.8) + fall('bs-cap-g' + k, k, 0.32);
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
            B + '.bs-cap--0 .bs-cap__h{height:.62em}' + B + '.bs-cap__d--l{left:-.1em}' + B + '.bs-cap__d--r{right:-.1em;-webkit-animation-delay:-1.2s;animation-delay:-1.2s}' +
            B + '.bs-cap__c{right:-.05em;bottom:-.1em;width:.2em;height:.2em;border-radius:50%;background:#fff;opacity:0;box-shadow:-.3em .45em 0 -.02em #f2f7ff,.1em .9em 0 -.04em #fff;' +
            an('bs-cap-c ' + CAP_P + 's linear infinite') + '}';
        for (k = 0; k < CAP_LAND.length; k++) {
            s += B + '.bs-cap__f' + k + '{' + an('bs-cap-f' + k + ' ' + CAP_P + 's linear infinite') + '}' +
                B + '.bs-cap--0 .bs-cap__f' + k + '{-webkit-animation-name:bs-cap-g' + k + ';animation-name:bs-cap-g' + k + '}';
        }
        // у каждой карточки свой сдвиг цикла (все части блока — одинаковый, чтобы снежинка и шапка совпадали)
        for (i = 1; i < CAP_N; i++) {
            dl = -(i * CAP_STEP).toFixed(1) + 's';
            s += B + '.bs-cap--' + i + ' .bs-cap__h,' + B + '.bs-cap--' + i + ' .bs-cap__f,' + B + '.bs-cap--' + i + ' .bs-cap__d--l,' + B + '.bs-cap--' + i + ' .bs-cap__c{-webkit-animation-delay:' + dl + ';animation-delay:' + dl + '}' +
                B + '.bs-cap--' + i + ' .bs-cap__d--r{-webkit-animation-delay:' + (-(i * CAP_STEP) - 1.2).toFixed(1) + 's;animation-delay:' + (-(i * CAP_STEP) - 1.2).toFixed(1) + 's}';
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
     * Свой тип заставки Lampa (Screensaver.class_list.bs_weather): небо и погода на весь экран, часы, дата, погода
     * текстом. Включена «Погода на заставке» — Lampa по таймеру показывает её вместо выбранной (выбор и время не трогаем). */
    var SC = 'bs-wx';
    function wxCloud() {
        return '<svg viewBox="0 0 200 90" preserveAspectRatio="none"><path d="M30 80C10 80 4 62 18 54C12 36 34 26 48 36C54 14 86 8 98 28C110 10 146 14 148 38C170 32 190 46 182 62C196 70 188 82 172 80Z" fill="currentColor"/></svg>';
    }
    function wxRain(n, count) {
        var r = seasonRnd(n * 131 + count), half = '', i;
        for (i = 0; i < count; i++) half += '<i style="left:' + (r() * 100).toFixed(1) + '%;top:' + (r() * 48).toFixed(1) + '%;height:' + (1.4 + r() * 1.6).toFixed(2) + 'em;opacity:' + (0.35 + r() * 0.4).toFixed(2) + '"></i>';
        return '<div class="' + SC + '__rain ' + SC + '__rain' + n + '">' + half + half.replace(/top:([0-9.]+)%/g, function (m, t) { return 'top:' + (+t + 50).toFixed(1) + '%'; }) + '</div>';
    }
    function wxLayer(kind, a, b, c) {
        return '<div class="bs-ssn bs-ssn--' + kind + ' ' + SC + '__fx"><div class="bs-ssn__r">' + seasonSheet(kind, 1, a) + seasonSheet(kind, 2, b) + (c ? seasonSheet(kind, 3, c) : '') + '</div></div>';
    }
    /** Небо и эффекты для погоды w (или по времени года, если w нет). */
    function wxScene(w) {
        var kind = w ? w.kind : '', night = w ? !w.day : false, sky, fx = '', i, r, st = '';
        if (!w) {
            var s = seasonOf(new Date());
            kind = s === 'winter' ? 'snow' : s === 'autumn' ? 'cloudy' : s === 'spring' ? 'partly' : 'clear';
            sky = 'season-' + s;
        } else sky = kind + (night ? '-night' : '');
        var grey = kind === 'cloudy' || kind === 'rain' || kind === 'drizzle' || kind === 'thunder' || kind === 'snow' || kind === 'fog';
        if ((kind === 'clear' || kind === 'partly') && !night) fx += '<div class="' + SC + '__sun"></div>';
        if (night && (kind === 'clear' || kind === 'partly')) {
            r = seasonRnd(77);
            for (i = 0; i < 70; i++) {
                var z = (0.12 + r() * 0.16).toFixed(2);
                st += '<i style="left:' + (r() * 100).toFixed(1) + '%;top:' + (r() * 62).toFixed(1) + '%;opacity:' + (0.35 + r() * 0.6).toFixed(2) + ';width:' + z + 'em;height:' + z + 'em"></i>';
            }
            fx += '<div class="' + SC + '__stars">' + st + '</div><div class="' + SC + '__moon"></div>';
        }
        if (kind === 'partly' || grey) {
            var n = kind === 'partly' ? 3 : kind === 'snow' ? 3 : 5;
            for (i = 0; i < n; i++) fx += '<div class="' + SC + '__cloud ' + SC + '__cloud' + (i + 1) + '">' + wxCloud() + '</div>';
        }
        if (kind === 'fog') fx += '<div class="' + SC + '__fog"></div><div class="' + SC + '__fog ' + SC + '__fog--b"></div>';
        if (kind === 'rain' || kind === 'drizzle' || kind === 'thunder') fx += '<div class="' + SC + '__tilt">' + wxRain(1, kind === 'drizzle' ? 26 : 46) + wxRain(2, kind === 'drizzle' ? 18 : 34) + '</div>';
        if (kind === 'thunder') fx += '<div class="' + SC + '__flash"></div>';
        if (kind === 'snow') fx += wxLayer('winter', 22, 20, 18);
        if (!w && sky === 'season-spring') fx += wxLayer('spring', 9, 8);
        if (!w && sky === 'season-autumn') fx += wxLayer('autumn', 9, 8);
        return { sky: sky, fx: fx };
    }
    function two(n) { return (n < 10 ? '0' : '') + n; }
    var MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
    var DAYS = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'];
    function deg(t) { if (t == null) return ''; t = Math.round(t); return (t > 0 ? '+' : t < 0 ? '−' : '') + Math.abs(t) + '°'; }
    function wxInfo(w) {
        if (!w) return '';
        var line = deg(w.temp) + ' · ' + WX_TEXT[w.kind] + (w.city ? ' · ' + w.city : ''), sub = [];
        if (w.feels != null && Math.round(w.feels) !== Math.round(w.temp)) sub.push('ощущается как ' + deg(w.feels));
        if (w.wind != null) sub.push('ветер ' + Math.round(w.wind) + ' м/с');
        return '<div class="' + SC + '__wx">' + esc(line) + '</div>' + (sub.length ? '<div class="' + SC + '__sub">' + esc(sub.join(', ')) + '</div>' : '');
    }
    function kf(n, body) { return '@-webkit-keyframes ' + n + '{' + body.replace(/transform:/g, '-webkit-transform:') + '}@keyframes ' + n + '{' + body + '}'; }
    function an(v) { return '-webkit-animation:' + v + ';animation:' + v; }
    function wxCss() {
        if (document.getElementById && document.getElementById('bs-wx-css')) return;
        var P = '.' + SC, css = kf('bs-wx-drift', 'from{transform:translate3d(-40em,0,0)}to{transform:translate3d(140em,0,0)}') +
            kf('bs-wx-rain', 'from{transform:translate3d(0,-50%,0)}to{transform:translate3d(0,0,0)}') +
            kf('bs-wx-pulse', '0%,100%{opacity:.8}50%{opacity:1}') +
            kf('bs-wx-flash', '0%,90%,93.5%,96%,100%{opacity:0}91%{opacity:.55}95%{opacity:.35}') +
            kf('bs-wx-fog', 'from{transform:translate3d(-25%,0,0)}to{transform:translate3d(0,0,0)}') +
            kf('bs-wx-float', '0%,100%{transform:translate3d(0,0,0)}25%{transform:translate3d(3em,-1.5em,0)}50%{transform:translate3d(6em,0,0)}75%{transform:translate3d(3em,1.2em,0)}') +
            P + '{position:absolute;left:0;top:0;right:0;bottom:0;overflow:hidden;color:#fff;background:#1b2433}' +
            P + '--clear{background:linear-gradient(to bottom,#1f6fc4 0%,#5aa7e6 55%,#bfe0f6 100%)}' +
            P + '--partly{background:linear-gradient(to bottom,#2d74bd 0%,#79acd9 60%,#c9dced 100%)}' +
            P + '--clear-night,' + P + '--partly-night{background:linear-gradient(to bottom,#060b1d 0%,#111d3f 60%,#26345e 100%)}' +
            P + '--cloudy{background:linear-gradient(to bottom,#59636f 0%,#8a949f 60%,#b5bcc4 100%)}' +
            P + '--cloudy-night,' + P + '--rain-night,' + P + '--drizzle-night,' + P + '--fog-night{background:linear-gradient(to bottom,#12171f 0%,#242c38 60%,#38424f 100%)}' +
            P + '--fog{background:linear-gradient(to bottom,#8d959c 0%,#b8bec3 55%,#d5d9dc 100%)}' +
            P + '--rain,' + P + '--drizzle{background:linear-gradient(to bottom,#323a46 0%,#4e5966 60%,#6f7a86 100%)}' +
            P + '--thunder,' + P + '--thunder-night{background:linear-gradient(to bottom,#14161f 0%,#272b39 60%,#3b4152 100%)}' +
            P + '--snow{background:linear-gradient(to bottom,#4c5f7a 0%,#7d91ab 60%,#c3cfdd 100%)}' +
            P + '--snow-night{background:linear-gradient(to bottom,#151d2e 0%,#2b3a55 60%,#55667f 100%)}' +
            P + '--season-winter{background:linear-gradient(to bottom,#1d2a44 0%,#3b5272 60%,#8098b4 100%)}' +
            P + '--season-spring{background:linear-gradient(to bottom,#3a7cc2 0%,#8fbbe3 60%,#f1dbe6 100%)}' +
            P + '--season-summer{background:linear-gradient(to bottom,#1f6fc4 0%,#5aa7e6 55%,#ffe3a8 100%)}' +
            P + '--season-autumn{background:linear-gradient(to bottom,#3b3a48 0%,#7a6052 60%,#c08a55 100%)}' +
            P + '__sun{position:absolute;right:4%;top:-6%;width:22em;height:22em;border-radius:50%;' +
            'background:radial-gradient(circle,#fffbe6 0,#fff2b0 16%,rgba(255,226,120,.5) 32%,rgba(255,214,110,0) 68%);' + an('bs-wx-pulse 7s ease-in-out infinite') + '}' +
            P + '__moon{position:absolute;right:14%;top:12%;width:6em;height:6em;border-radius:50%;background:radial-gradient(circle at 38% 38%,#fffef5 0,#ecebdd 55%,#c9c8b8 100%);box-shadow:0 0 3em 1em rgba(236,235,221,.18)}' +
            P + '__stars{position:absolute;left:0;top:0;right:0;bottom:0;' + an('bs-wx-pulse 5s ease-in-out infinite') + '}' + P + '__stars i{position:absolute;display:block;border-radius:50%;background:#fff}' +
            P + '__cloud{position:absolute;left:0;width:34em;height:13em;color:rgba(255,255,255,.85);will-change:transform;' + an('bs-wx-drift 160s linear infinite') + '}' +
            P + '__cloud svg{display:block;width:100%;height:100%}' +
            P + '__cloud1{top:6%;-webkit-animation-delay:-20s;animation-delay:-20s}' +
            P + '__cloud2{top:20%;width:26em;height:10em;opacity:.8;-webkit-animation-duration:210s;animation-duration:210s;-webkit-animation-delay:-120s;animation-delay:-120s}' +
            P + '__cloud3{top:2%;width:42em;height:15em;opacity:.7;-webkit-animation-duration:260s;animation-duration:260s;-webkit-animation-delay:-200s;animation-delay:-200s}' +
            P + '__cloud4{top:30%;width:30em;height:11em;opacity:.6;-webkit-animation-duration:190s;animation-duration:190s;-webkit-animation-delay:-60s;animation-delay:-60s}' +
            P + '__cloud5{top:12%;width:38em;height:14em;opacity:.65;-webkit-animation-duration:240s;animation-duration:240s;-webkit-animation-delay:-160s;animation-delay:-160s}' +
            P + '--cloudy ' + P + '__cloud,' + P + '--snow ' + P + '__cloud,' + P + '--fog ' + P + '__cloud,' + P + '--season-winter ' + P + '__cloud{color:rgba(225,230,236,.75)}' +
            P + '--rain ' + P + '__cloud,' + P + '--drizzle ' + P + '__cloud,' + P + '--thunder ' + P + '__cloud,' + P + '--thunder-night ' + P + '__cloud,' +
            P + '--cloudy-night ' + P + '__cloud,' + P + '--rain-night ' + P + '__cloud,' + P + '--snow-night ' + P + '__cloud,' + P + '--season-autumn ' + P + '__cloud{color:rgba(90,100,115,.75)}' +
            P + '__tilt{position:absolute;left:-15%;top:-12%;width:130%;height:124%;-webkit-transform:rotate(10deg);transform:rotate(10deg)}' +
            P + '__rain{position:absolute;left:0;top:0;width:100%;height:200%;will-change:transform;' + an('bs-wx-rain 1.6s linear infinite') + '}' +
            P + '__rain2{-webkit-animation-duration:2.4s;animation-duration:2.4s;opacity:.6}' +
            P + '__rain i{position:absolute;display:block;width:.12em;border-radius:.1em;background:linear-gradient(to bottom,rgba(210,225,245,0),rgba(210,225,245,.85))}' +
            P + '--drizzle ' + P + '__rain,' + P + '--drizzle-night ' + P + '__rain{-webkit-animation-duration:3s;animation-duration:3s}' +
            P + '__flash{position:absolute;left:0;top:0;right:0;bottom:0;background:#e9efff;opacity:0;' + an('bs-wx-flash 11s linear infinite') + '}' +
            P + '__fog{position:absolute;left:0;top:30%;width:200%;height:45%;background:linear-gradient(to bottom,rgba(255,255,255,0),rgba(255,255,255,.45) 50%,rgba(255,255,255,0));' + an('bs-wx-fog 70s linear infinite alternate') + '}' +
            P + '__fog--b{top:55%;opacity:.7;-webkit-animation-duration:95s;animation-duration:95s}' +
            P + ' ' + P + '__fx{position:absolute;z-index:auto;font-size:1.3em}' +
            P + '__shade{position:absolute;left:0;right:0;bottom:0;height:60%;background:linear-gradient(to top,rgba(0,0,0,.55),rgba(0,0,0,0))}' +
            P + '__info{position:absolute;left:6%;bottom:9%;text-shadow:0 .1em .4em rgba(0,0,0,.45);' + an('bs-wx-float 240s ease-in-out infinite') + '}' +
            P + '__time{font-size:7em;font-weight:300;line-height:1}' +
            P + '__date{font-size:1.9em;margin-top:.3em;opacity:.9}' +
            P + '__wx{font-size:2.6em;font-weight:600;margin-top:.7em}' +
            P + '__sub{font-size:1.6em;margin-top:.3em;opacity:.85}';
        var st = document.createElement('style');
        st.id = 'bs-wx-css';
        st.textContent = css;
        (document.head || document.body).appendChild(st);
    }
    /** Заставка Lampa: new Saver(params); create(); render() → элемент; destroy(). */
    function Saver() { this.el = null; this.clock = 0; this.dead = false; }
    Saver.prototype.create = function () {
        var self = this, c = readJson('bs_wx');
        seasonCss(); wxCss();
        this.el = document.createElement('div');
        this.draw(wxCached());
        this.clock = setInterval(function () { self.tick(); }, 15000);
        if (!c || !c.at || Date.now() - c.at >= WX_TTL) wxGet(function (w) { if (!self.dead && w) self.draw(w); });
    };
    Saver.prototype.draw = function (w) {
        var sc = wxScene(w);
        if (dev('weak')) sc.fx = '';                            // слабый ТВ — небо и текст без движения (ревью 2.4.42)
        this.el.className = SC + ' ' + SC + '--' + sc.sky;
        this.el.setAttribute('data-wx', w ? w.kind : 'season');
        this.el.innerHTML = sc.fx + '<div class="' + SC + '__shade"></div><div class="' + SC + '__info"><div class="' + SC + '__time"></div><div class="' + SC + '__date"></div>' + wxInfo(w) + '</div>';
        this.tick();
    };
    Saver.prototype.tick = function () {
        if (!this.el || !this.el.querySelector) return;
        var d = new Date(), t = this.el.querySelector('.' + SC + '__time'), dt = this.el.querySelector('.' + SC + '__date');
        if (t) t.textContent = two(d.getHours()) + ':' + two(d.getMinutes());
        if (dt) dt.textContent = DAYS[d.getDay()] + ', ' + d.getDate() + ' ' + MONTHS[d.getMonth()];
    };
    Saver.prototype.render = function () { return this.el; };
    Saver.prototype.destroy = function () {
        this.dead = true;
        clearInterval(this.clock);
        if (this.el && this.el.parentNode) this.el.parentNode.removeChild(this.el);
        this.el = null;
    };
    function saverOn() { return lsGet('bs_ss_weather') !== 'false'; }
    /** Погода вместо заставки ядра — только если тип заставки не выбран или стоит по умолчанию («Aerial»): выбранный человеком
     *  CUB или тип другого плагина не подменяем (ревью 2.4.42). */
    function saverTakes() {
        if (!saverOn()) return false;
        var t = '';
        try { t = lsGet('screensaver_type') || ''; } catch (e) {}
        return !t || t === 'aerial';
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
        api.addParam({
            component: C,
            param: { name: 'bs_season', type: 'select', values: { auto: 'По дате (само)', off: 'Выключено', winter: SEASONS.winter, spring: SEASONS.spring, summer: SEASONS.summer, autumn: SEASONS.autumn }, 'default': 'auto' },
            field: { name: 'Сезонное оформление', description: 'Снегопад зимой, лепестки весной, огоньки летом, листья осенью. Во время просмотра выключено; на слабых телевизорах — только если время года выбрано вручную' },
            onChange: function (v) { lsSet('bs_season', String(v || 'auto')); SEASON.kind = '-'; seasonApply(); }
        });
        api.addParam({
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
            param: { name: 'bs_weather_city', type: 'input', values: '', placeholder: 'Ташкент', 'default': '' },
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
        try { saverInstall(); } catch (e) { console.log('BS season saver', e && e.message); }
        seasonApply();
        try {
            Lampa.Player.listener.follow('start', function () { if (SEASON.play) return; SEASON.play = true; seasonApply(); });
            Lampa.Player.listener.follow('destroy', function () { if (!SEASON.play) return; SEASON.play = false; seasonApply(); });
        } catch (e) {}
        try { Lampa.Storage.listener.follow('change', function (e) { if (e && e.name === 'animation') setTimeout(seasonApply, 0); }); } catch (e) {}
        // ТВ стоит включённым неделями: раз в час — не сменился ли сезон; погоду — заранее (заставка открывается сразу)
        SEASON.timer = setInterval(function () { try { if (!document.hidden) seasonApply(); } catch (e) {} }, 3600000);
        // погоду заранее — только если заставка с погодой может показаться (иначе запросов о месте ТВ не шлём, ревью 2.4.42)
        setTimeout(function () { try { if (saverUse()) wxGet(function () {}); } catch (e) {} }, 30000);
        WX.timer = setInterval(function () { try { if (!document.hidden && saverUse()) wxGet(function () {}); } catch (e) {} }, WX_TTL);
    }

    return { start: start, _seasonOf: seasonOf, _seasonWant: seasonWant, _seasonApply: seasonApply, _season: SEASON, _seasonSheet: seasonSheet, _seasonFlake: seasonFlake,
        _capsCss: capsCss, _capsTick: capsTick, _cap: CAP, _wmo: wmoKind, _wwo: wwoKind, _wxGet: wxGet, _wxPlace: wxPlace, _wxScene: wxScene, _Saver: Saver, _saverInstall: saverInstall, _wx: WX };
})();
