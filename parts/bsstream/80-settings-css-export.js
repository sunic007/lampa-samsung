//!part Часть 9 из 9 файла src/bsstream.js (строки 3610–4219 при разделении): настройки, start, css, pagesCss, hookSearch(), return {…}, })();.
//!part Правьте здесь, не в src/bsstream.js; затем соберите: python tools/join.py (сверка: --check).
//!part Общие имена (S, помощники, константы) — в 00-core.js. Строки //!part в склейку не попадают.
    /* ---------- настройки ---------- */

    /** «Стрим» в списке стилей (bsstyle.js): ТВ с «Получать новые версии первым» (bs_beta) или он уже выбран. */
    function offered() {
        var v = lsGet('bs_home_style');
        if (v && v.charAt(0) === '"') v = v.slice(1, -1);
        return true;        // «Стрим» теперь предлагаем всем (выбор вида, bslook.js); раньше: bs_beta или уже выбран
    }
    function addSettings() {
        if (!window.Lampa || !Lampa.SettingsApi || !offered()) return;    // цвет акцента — только там, где есть сам «Стрим»
        Lampa.SettingsApi.addParam({
            component: 'bs_update',
            param: { name: KEY_ACCENT, type: 'select', values: ACCENTS, 'default': 'red' },
            field: { name: 'Цвет акцента «Стрима»', description: 'Для стиля главной «Стрим (как Netflix)»' },
            onChange: function (v) { lsSet(KEY_ACCENT, ACCENTS.hasOwnProperty(v) ? v : 'red'); if (S.on) addCss(); }
        });
        // «Профиль» — первым в разделе «Sunic Apps» (вместо пункта полосы «Профиль»), только в «Стриме» и если у Lampa он есть
        Lampa.SettingsApi.addParam({
            component: APPS,
            param: { name: 'bs_stream_profile', type: 'button' },
            field: { name: 'Профиль', description: 'Сменить профиль Lampa' },
            onRender: function (item) { try { item.toggleClass('hide', !(S.on && $('.head .open--profile').length)); } catch (e) {} },
            onChange: function () { step('профиль', profile); }
        });
    }
    // BSStyle переключает оформление синхронно после BSStream.disable().
    // Правила «Подборок» живут в его таблице стилей и удаляются вместе с ней.
    function collectionFocusCss() {
        var sheet = document.getElementById('bs-style-css');
        if (!sheet || sheet.bsCollectionFocus || !hasCls(document.body, 'bs-style-podborki')) return;
        sheet.appendChild(document.createTextNode('.bs-home--podborki .items-line .card.focus{z-index:1}' +
            '@media(max-width:1600px){.bs-home--podborki .card.focus .card__view:after{border-width:4px}}' +
            // Под афишей помещаются постер ×1,2, три строки названия и год.
            '.bs-home--podborki .bs-hero{max-height:11em}'));
        sheet.bsCollectionFocus = true;
    }
    function start() {
        try { addSettings(); } catch (e) { log('настройки', e && e.message); }
        try { svcForget(); } catch (e) { log('сервис', e && e.message); }
        if (fn(S2(), 'current') && S2().current() === 'podborki') frame(collectionFocusCss);
    }

    /* ---------- оформление: только transform и opacity, без blur и backdrop-filter (слабые ТВ) ---------- */
    function css(A) {
        var tr = function (p, v) { return '-webkit-' + p + ':' + v + ';' + p + ':' + v; };
        var flex = 'display:-webkit-box;display:-webkit-flex;display:flex', row = flex + ';-webkit-box-align:center;-webkit-align-items:center;align-items:center';
        var grad = function (dir, wdir, stops) { return 'background:-webkit-linear-gradient(' + wdir + ',' + stops + ');background:linear-gradient(' + dir + ',' + stops + ')'; };
        var clamp = function (n) { return 'overflow:hidden;display:-webkit-box;-webkit-line-clamp:' + n + ';-webkit-box-orient:vertical'; };
        var SB = 'body.bs-stream:not(.settings--open) ';
        var TK = 'body.bs-stream.bs-turk-on:not(.settings--open) .selectbox__';
        /* Вид D (владелец 2026-12-03, _docs/mockups/buttons-live-D.gif) — как в Google TV (androidx.tv.material3): фон — ночь,
         * поверхности — сумерки / вечер, текст — экран / туман. Кнопка — «таблетка»: без фокуса вечер .8 и текст .8, в фокусе
         * белая, тёмный текст, рост 1.1 и матовая кромка внутри заливки. Карточка — скругление 8dp, в фокусе рост 1.1 и светлая рамка
         * (4 px при 1280, 5 px при 1920), без свечения. Солнце — ТОЛЬКО прогресс и значок «новый». Движется только
         * transform и opacity (.16 с): белая заливка и рамка — слой (::before / ::after), проявляется прозрачностью. Цвет
         * подписи меняется шагом (переход цвета 0 с с задержкой — без промежуточных кадров) в тот момент, когда заливка проявилась
         * на ~30 %: в фокус — через 12 мс, из фокуса — через 34 мс (заливка гаснет той же кривой). До шага читается прежний цвет
         * подписи, после — новый: подпись видна весь переход (_docs/review-2.4.20/3-motion.md, п. 5; замер контраста —
         * browser-smoke --card-buttons-only). Анимацию фокуса ядра (advanced--animation: прыжок 1.1 → .9 → 1) у своих кнопок и
         * карточек отключаем — она спорила бы с ростом.
         * Слабый ТВ (bs-stream-lite) — без переходов. */
        var NIGHT = '#0B1326', DUSK = '#17213D', EVE = '#26345A', SCR = '#F3F5FA', FOG = '#A9B3CB', SUN = '#FFB547';
        var EASE = 'cubic-bezier(.2,.8,.2,1)', NA = function (a) { return 'rgba(11,19,38,' + a + ')'; };
        // кнопка и вкладка без фокуса на кадре афиши: сплошной «вечер» + светлая кромка (владелец 2026-12-04: полупрозрачные
        // тёмные плашки терялись на пёстром кадре); кромка — внутренняя тень, размеры не меняет; SEL — выбранная вкладка
        // кромка .5 + тень кадра под вкладками (.8) и под текстом (.9): край плашки не слабее 3 : 1 к любому кадру (на белом
        // кадре под тенью .8 фон не ярче #3C4251, кромка на «вечере» — #8D95AA: 3.3 : 1)
        // SEL к фону строки вкладок (DUSK #17213D): 3.14 : 1 (тестер 2.4.25: прежний #4F5B7A — 2.35 : 1, меньше 3 : 1 для
        // не-текста); белый текст на SEL — 4.6 : 1; от белой вкладки в фокусе отличается ясно
        var SEL = '#606E93';
        // «Смотреть» на «Всё» — наш синий (белый текст 8 : 1); у вкладки сервиса — его плитка (ALL_SVC: tile)
        var MAINB = '#2B4A8F';
        var BTN = 'rgba(38,52,90,.8)', BTX = 'rgba(243,245,250,.8)', INK = '#46506A', PILL = '1.5em', CARD_R = '.7em';
        // тёмный ободок снаружи светлой рамки (сплошной, без размытия — не свечение): рамка читается и на светлом кадре
        // (_docs/review-2.4.20/5-frames-colour.md, F3); .14em — 2 px при 1280, 3 px при 1920
        var HALO = '0 0 0 .14em rgba(11,19,38,.9)';
        var rowRing = '.bs-sh .card .card__view:after,.bs-sh .card.focus .card__view:after,.bs-sh .card.hover .card__view:after';
        var MOVE = 'transform .16s ' + EASE, STEP = 'color 0s linear .034s', STEP_IN = 'color 0s linear .012s';
        var sels = function (sel, sfx) { return sel.split(',').map(function (s) { return s + sfx; }).join(','); };
        var lite = function (sel, sfx) { return sel.split(',').map(function (s) { return (/^body\./.test(s) ? s.replace(/^body/, 'body.bs-stream-lite') : 'body.bs-stream-lite ' + s) + (sfx || ''); }).join(','); };
        var trans = function (v) { return '-webkit-transition:' + v.replace(/transform/g, '-webkit-transform') + ';transition:' + v; };
        // кнопка: sel — элементы (через запятую); белая заливка — слой ::before; scale — рост в фокусе (0 — без роста)
        var focusFill = function (sel, scale) {
            scale = scale === undefined ? 1.1 : scale;
            return [sels(sel, '') + '{position:relative;z-index:0;' + trans(MOVE + ',' + STEP) + '}',
                sels(sel, ':before') + '{content:"";position:absolute;left:0;top:0;right:0;bottom:0;z-index:-1;border-radius:inherit;pointer-events:none;' +
                    'border:4px solid #74829D;background:' + SCR + ';box-shadow:none;opacity:0;' + tr('transition', 'opacity .16s ' + EASE) + '}',
                sels(sel, '.focus') + '{color:' + NIGHT + ';' + trans(MOVE + ',' + STEP_IN) + (scale ? ';' + tr('transform', 'scale(' + scale + ')') : '') + '}',
                sels(sel, '.focus:before') + '{opacity:1}',
                lite(sel) + ',' + lite(sel, '.focus') + ',' + lite(sel, ':before') + '{' + tr('transition', 'none') + '}'];
        };
        // рамка карточки: fs — шрифт элемента (рамка .22em от основы Lampa), снаружи по краю
        var cardBorder = function (fs) {
            var w = Math.round(22 / fs) / 100;
            return 'content:"";position:absolute;left:-' + w + 'em;top:-' + w + 'em;right:-' + w + 'em;bottom:-' + w + 'em;border:' + w + 'em solid ' + SCR + ';border-radius:' + (Math.round(92 / fs) / 100) + 'em;' +
                'background:none;box-shadow:' + HALO + ';pointer-events:none;opacity:0;' + tr('transition', 'opacity .16s ' + EASE);
        };
        // карточка / плитка: светлая рамка — слой pe (':before' / ':after'), рост scale
        var focusCard = function (sel, fs, scale, pe) {
            pe = pe || ':before';
            return [sels(sel, '') + '{position:relative;' + trans(MOVE) + '}',
                sels(sel, pe) + '{' + cardBorder(fs) + '}',
                sels(sel, '.focus') + '{' + tr('transform', 'scale(' + scale + ')') + '}',
                sels(sel, '.focus' + pe) + '{opacity:1}',
                lite(sel) + ',' + lite(sel, pe) + '{' + tr('transition', 'none') + '}'];
        };
        var out = [
            /* полоса слева — меню Lampa */
            'body.bs-stream-rail .wrap__left--hidden{visibility:visible}',
            'body.bs-stream .wrap__left{z-index:20}',
            'body.bs-stream-rail:not(.bs-stream-all) .menu .menu__item:not(.bs-sn),body.bs-stream-rail:not(.bs-stream-all) .menu__split{display:none}',
            'body.bs-stream .menu .menu__list{' + flex + ';-webkit-box-orient:vertical;-webkit-flex-direction:column;flex-direction:column}',
            'body.bs-stream .menu .menu__item{-webkit-box-ordinal-group:51;-webkit-order:50;order:50;background:transparent;color:' + FOG + '}',
            'body.bs-stream-rail:not(.bs-stream-all) .menu{padding-top:6em}',
            'body.bs-stream .menu .menu__item{border-radius:' + PILL + '}',
            'body.bs-stream .menu .menu__item.focus,body.bs-stream .menu .menu__item.hover{background:transparent;color:' + NIGHT + ';' + tr('transform', 'none') + '}',
            'body.bs-stream .menu .menu__item.hover:not(.focus){color:' + SCR + '}',
            'body.bs-stream .menu .menu__item.focus .menu__text{font-weight:700}',
            'body.bs-stream .menu .menu__item.focus .menu__ico [stroke]{stroke:' + NIGHT + '}',
            'body.bs-stream .menu .menu__item.hover:not(.focus) .menu__ico [stroke]{stroke:#fff}',
            'body.bs-stream .menu .menu__item.focus .menu__ico path[fill]:not([fill="none"]){fill:' + NIGHT + '}',
            'body.bs-stream .menu .menu__item.hover:not(.focus) .menu__ico path[fill]:not([fill="none"]){fill:#fff}',
            'body.bs-stream .menu .menu__item.focus .menu__ico img{-webkit-filter:invert(1);filter:invert(1)}',
            'body.bs-stream .menu .bs-sn--on{color:' + SCR + '}',
            'body.bs-stream .menu .bs-sn--on:after{content:"";position:absolute;left:.25em;top:30%;bottom:30%;width:.22em;border-radius:.11em;background:' + SCR + '}',
            'body.bs-stream .menu .bs-sn--on.focus:after{background:' + NIGHT + '}',
            'body.bs-stream .menu .menu__item[data-action^="bs_stream_"] .menu__ico svg{width:1.6em;height:1.6em}',
            'body.bs-stream.menu--open .wrap__left:before{content:"";position:fixed;left:0;top:0;bottom:0;width:60em;z-index:-1;pointer-events:none;' + grad('90deg', 'left', NA('.98') + ' 0%,' + NA('.98') + ' 42%,' + NA('.7') + ' 68%,' + NA(0) + ' 100%') + '}',
            // ПК и телефон (bs-tn-web; ТВ — как было): подложка всего меню — на всё окно. Под списком (24em) почти сплошная, правее —
            // тень .9 до края: текст главной и вкладки сервисов под меню не читаются (было: к 60em подложка гасла до 0 — правее
            // меню текст и вкладки оставались яркими; проверка 2026-12-18)
            'body.bs-stream.bs-tn-web.menu--open .wrap__left:before{width:100vw;' + grad('90deg', 'left', NA('.98') + ' 0,' + NA('.98') + ' 26em,' + NA('.9') + ' 36em,' + NA('.9') + ' 100%') + '}',
            'body.bs-stream.menu--open .wrap__content{' + tr('transform', 'none') + '!important}',
            'body.bs-stream.menu--open .wrap__left .menu__text{color:inherit;white-space:nowrap}',
            // «Продолжить просмотр» жирным — целиком (QA 2.4.17); :not(.light--version) — иначе правило Lampa (15em) той же силы
            'body.bs-stream.menu--always.menu--open:not(.light--version) .wrap__left>.scroll{width:24em}'
        ];
        for (var i = 0; i < RAIL.length; i++) out.push('body.bs-stream .menu .bs-sn-' + i + '{-webkit-box-ordinal-group:' + (i + 1) + ';-webkit-order:' + i + ';order:' + i + '}');
        out = out.concat([
            /* главная без шапки Lampa (на ТВ, с полосой: в ней всё, что было в шапке), фон — свой */
            'body.bs-stream-rail.bs-stream-nohead .head{display:none}',
            'body.bs-stream-rail.bs-stream-nohead .wrap__content,body.bs-stream-rail.bs-stream-nohead .wrap__left{padding-top:0}',
            'body.bs-stream-home .background{opacity:0}',
            // экраны без шапки (главная, карточка, поиск, эпизоды, «Мой список») — свой фон, цветной фон Lampa не просвечивает в полосе
            'body.bs-stream-nohead .background{opacity:0}',
            'body.bs-stream{background:' + NIGHT + '}',
            '.bs-sh{position:relative;z-index:0;color:' + SCR + '}',
            '.bs-sh__ground{position:absolute;top:0;left:-6em;right:0;bottom:0;z-index:-1;overflow:hidden;background:' + NIGHT + '}',
            // два слоя кадра — свои слои видеокарты (translateZ), новый проявляется поверх старого (bs-top), только opacity
            '.bs-sh__img{position:absolute;top:0;right:0;width:76%;height:78%;background-size:cover;background-position:50% 20%;background-repeat:no-repeat;opacity:0;' + tr('transform', 'translateZ(0)') + '}',
            '.bs-sh__img.bs-on{opacity:1;' + tr('transition', 'opacity .4s ease-out') + '}',
            '.bs-sh__img.bs-top{z-index:1}',
            // смена вкладки: кадр новой главной встаёт сразу, без перехода — заготовку над ним снимаем сразу (tabGhostDrop)
            'body .bs-sh__img.bs-on.bs-now,body.bs-stream-lite .bs-sh__img.bs-on.bs-now{' + tr('transition', 'none') + '}',
            /* заготовка новой вкладки (#bs-tab-ghost, задача 21): прежний кадр афиши через 0,3 с ожидания притухает; пустые места
             * текста и карточек; переходы — только opacity */
            '.bs-gh{position:absolute;left:0;top:0;width:100%;height:100%}',
            '#bs-tab-ghost .bs-sh__img.bs-on{opacity:1;' + tr('transition', 'none') + '}',
            '#bs-tab-ghost.bs-gh--wait .bs-sh__img.bs-on:not(.bs-gh__new){opacity:.35;' + tr('transition', 'opacity .25s linear .3s') + '}',
            'body.bs-stream-lite #bs-tab-ghost.bs-gh--wait .bs-sh__img.bs-on:not(.bs-gh__new),body.no--animation #bs-tab-ghost.bs-gh--wait .bs-sh__img.bs-on:not(.bs-gh__new){opacity:1;' + tr('transition', 'none') + '}',
            // кадр афиши новой вкладки проявляется в заготовке (анимация, а не переход: начинается с первого же кадра слоя)
            '@-webkit-keyframes bs-gh-in{from{opacity:0}to{opacity:1}}',
            '@keyframes bs-gh-in{from{opacity:0}to{opacity:1}}',
            '#bs-tab-ghost .bs-gh__new{-webkit-animation:bs-gh-in .25s linear both;animation:bs-gh-in .25s linear both}',
            'body.bs-stream-lite #bs-tab-ghost .bs-gh__new,body.no--animation #bs-tab-ghost .bs-gh__new{-webkit-animation:none;animation:none}',
            '.bs-gh__bar{display:block;max-width:100%;border-radius:.3em;background:rgba(243,245,250,.13)}',
            '.bs-gh__bar--name{height:3.2em}',
            '.bs-gh__bar--line{height:1em;margin:.2em 0}',
            '.bs-gh__bar--title{height:1.75em}',
            '.bs-gh .bs-sh__btn.bs-gh__btn{background:rgba(243,245,250,.13);border-color:transparent;-webkit-box-shadow:none;box-shadow:none}',
            // заготовку сняли — текст афиши новой главной проявляется (только opacity)
            '.bs-sh__info--in{-webkit-animation:bs-gh-in .2s linear both;animation:bs-gh-in .2s linear both}',
            'body.bs-stream-lite .bs-sh__info--in,body.no--animation .bs-sh__info--in{-webkit-animation:none;animation:none}',
            '.bs-gh .bs-sh__descr.bs-gh__sk{display:block}',
            '.bs-gh__cards{' + flex + ';overflow:hidden;padding-left:1.8em}',
            '.bs-gh .bs-gh__card{-webkit-flex-shrink:0;flex-shrink:0}',
            '.bs-gh .bs-gh__card .card__view{background:rgba(243,245,250,.09)}',
            '.bs-gh .bs-gh__card .card__view:after,.bs-gh .bs-gh__card .card__view:before{display:none}',
            'body.bs-stream-lite .bs-sh__img.bs-on{' + tr('transition', 'opacity .16s') + '}',
            // «Облегчённая версия» ядра (light--version, lightVer() в 00-core.js): кадра афиши нет — нет и его слоёв и теней над ним
            // (большие слои с градиентами — память и отрисовка слабого ТВ); фон — сплошная «ночь», текст на ней читается
            'body.light--version .bs-sh__img,body.light--version .bs-sh__shade{display:none}',
            'body.light--version .bs-sh__info{text-shadow:none}',
            // логотипа нет — название текстом в две строки: в афише с кнопками при 3.3em оно доставало до вкладок сервисов и
            // садилось на строку «№ 1» (снимки C:/tztmp/light-shots); 2.6em — две строки в блоке 7.2em с запасом (≥ 28 px при 1920)
            'body.light--version .bs-sh--bill .bs-sh__name{font-size:2.6em;line-height:1.08}',
            // тень слева под текстом — плотная (владелец 2026-12-04: «логотип сливается с фоном» — серый логотип «Кольца власти»
            // лежал на лицах кадра): «ночь» не слабее .9 до трети кадра (колонка текста), дальше — быстро в прозрачность
            // строка сведений шире колонки описания (до ~55 % экрана, тестер 2.4.22) — и за её концом тень плотная (.88 до 45 % кадра):
            // белый текст ≥ 4,5 : 1 и на светлом кадре (browser-smoke --svc-tabs-only)
            '.bs-sh__shade{position:absolute;z-index:2;top:0;right:0;width:76%;height:78%;' + grad('90deg', 'left', NIGHT + ' 0%,' + NA('.95') + ' 18%,' + NA('.9') + ' 31%,' + NA('.88') + ' 45%,' + NA('.5') + ' 56%,' + NA(0) + ' 70%') + '}',
            '.bs-sh__shade:after{content:"";position:absolute;left:0;right:0;bottom:0;height:55%;' + grad('0deg', 'bottom', NIGHT + ' 0%,' + NA('.6') + ' 45%,' + NA(0) + ' 100%') + '}',
            // тень сверху — под вкладками сервисов и «Сериалы · Фильмы»: плашки вкладок лежат на тёмном, какой бы ни был кадр
            '.bs-sh__shade:before{content:"";position:absolute;left:0;right:0;top:0;height:32%;' + grad('180deg', 'top', NA('.86') + ' 0%,' + NA('.8') + ' 56%,' + NA(0) + ' 100%') + '}',
            '.bs-sh--np .bs-sh__shade:before{display:none}',
            '.bs-sh--np .bs-sh__img,.bs-sh--np .bs-sh__shade{height:62%}',
            // владелец 2026-12-04 («на ТВ большая пустота над рядами»): название — рядом с логотипом, текст афиши стал ниже — панель
            // на 4em ниже (ряды под ней выше), запас под текст в рядах тоже; вид с кнопками прежний: его сдвиги на 4em больше
            '.bs-sh__panel{position:relative;z-index:2;height:16em}',
            '.bs-sh__info{position:absolute;left:2.4em;bottom:.4em;width:36em;' + tr('transition', 'transform .35s,opacity .3s') + ';text-shadow:0 .06em .5em rgba(0,0,0,.6)}',
            '.bs-sh__info--empty{opacity:0}',
            '.bs-sh--bill .bs-sh__info{' + tr('transform', 'translateY(14.6em)') + '}',
            // ряды: блок текста постоянной высоты (самый высокий набор строк) — название стоит на месте, а не прыгает на 80–170 px,
            // когда у соседней карточки нет значка «ТОП 10» или описание в одну строку; свободное место — под описанием
            '.bs-sh--rows .bs-sh__info{min-height:13.6em}',
            '.bs-sh--svc .bs-sh--rows .bs-sh__info{min-height:13.6em}',
            '.bs-sh__logo{position:relative;height:7.2em;' + flex + ';-webkit-box-align:end;-webkit-align-items:flex-end;align-items:flex-end;' + tr('transform-origin', '0 100%') + ';' + tr('transition', 'transform .35s') + '}',
            '.bs-sh--rows .bs-sh__logo{' + tr('transform', 'scale(.66)') + '}',
            // название текстом — сразу; логотип — поверх него (снизу слева), проявляется; блок той же высоты — ничего не прыгает
            '.bs-sh__logoimg{position:absolute;left:0;bottom:0;max-height:100%;max-width:24em;display:block;opacity:0;' + tr('transition', 'opacity .2s') + '}',
            '.bs-sh__name{font-size:3.3em;font-weight:800;line-height:1.02;letter-spacing:-.01em;' + clamp(2) + ';' + tr('transition', 'opacity .2s') + '}',
            '.bs-sh__logo--img .bs-sh__logoimg{opacity:1}',
            // тёмный контур у картинки-логотипа (афиша и карточка): тёмно-серый логотип читается и на тёмном, светлый — на светлом;
            // фильтр постоянный, без перехода; на слабом ТВ (bs-stream-lite) — без фильтра, там хватает плотной тени слева
            '.bs-sh__logoimg{-webkit-filter:drop-shadow(0 0 .25em rgba(11,19,38,.9));filter:drop-shadow(0 0 .25em rgba(11,19,38,.9))}',
            'body.bs-stream-lite .bs-sh__logoimg{-webkit-filter:none;filter:none}',
            '.bs-sh__logo--img .bs-sh__name{opacity:0}',
            '.bs-sh__logo--now .bs-sh__logoimg,.bs-sh__logo--now .bs-sh__name,body.bs-stream-lite .bs-sh__logoimg,body.bs-stream-lite .bs-sh__name{' + tr('transition', 'none') + '}',
            '.bs-sh--rows .bs-sh__logo .bs-sh__name{font-size:3.6em}',
            // владелец 2026-12-04 (вариант 1): логотип-картинка — один в блоке постоянной высоты (прижат к низу слева), а название
            // текстом — первым в строке сведений под ним: всегда с одного места, не прыгает от ширины логотипа
            '.bs-sh__logo--img .bs-sh__logoimg{position:static;max-height:100%;max-width:20em;-webkit-flex-shrink:0;flex-shrink:0}',
            // широкий логотип (6 : 1 и шире) — шире, до колонки текста (36em): иначе буквы в нём ~22 px (тестер 2.4.22 №21)
            '.bs-sh__logoimg.bs-sh__logoimg--wide,.bs-sh__logo--img .bs-sh__logoimg.bs-sh__logoimg--wide{max-width:27em}',
            '.bs-sh__logoimg.bs-sh__logoimg--xwide,.bs-sh__logo--img .bs-sh__logoimg.bs-sh__logoimg--xwide{max-width:34em}',
            '.bs-sh__logo--img .bs-sh__name{display:none}',
            '.bs-sh__meta .bs-sh__mname{display:none;font-weight:700;color:' + SCR + '}',
            // владелец 2026-12-04: название в строке выделено — светлая рамка-капсула; отступ внутри, чтобы рамка не липла к буквам на ТВ;
            // длинное название — с многоточием (целиком оно на логотипе), чтобы рейтинг, год и тип всегда были видны
            '.bs-sh__logo--img~.bs-sh__meta .bs-sh__mname{display:inline-block;vertical-align:middle;max-width:18em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:.14em .75em;line-height:1.2;border:.1em solid rgba(243,245,250,.6);border-radius:.55em;background:rgba(243,245,250,.1)}',
            // в рядах блок с логотипом уменьшен меньше, чем блок с названием текстом (.8 против .66): под логотипом теперь строка
            // названия, и сам логотип стал мелким — 68 px из 1080 (тестер 2.4.22); так он 93 px, строка под ним — 29 px
            '.bs-sh--rows .bs-sh__logo.bs-sh__logo--img{' + tr('transform', 'scale(.8)') + '}',
            '.bs-sh--rows .bs-sh__logo--img .bs-sh__logoimg{max-height:100%}',
            '.bs-sh__badge{' + row + ';margin-top:.9em;font-weight:700;font-size:1.39em}',
            '.bs-sh__top{display:inline-block;border:.08em solid ' + FOG + ';color:' + SCR + ';font-size:1em;font-weight:800;line-height:1;padding:.2em .3em;margin-right:.6em;text-align:center;border-radius:.2em}',
            '.bs-sh__topsp{display:none}',
            // design2: строка сведений без точек и капса — отступами; рейтинг — светлым и жирным, остальное — «туман»
            // одна строка: пункты без пробелов между собой не переносятся по одному, а с плашкой сервиса строка длиннее — хвост (жанр) уходит в «…»
            // строка шире колонки описания (тестер 2.4.22: обрезалась у 48 % экрана, справа ~900 px пусто): 33.6em строки = 42em Lampa —
            // кончается у ~55 % ширины экрана (1054 из 1920, 703 из 1280); многоточие — только в самом конце
            '.bs-sh__meta{width:30.2em;margin-top:.7em;color:' + FOG + ';font-size:1.39em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
            '.bs-sh__meta span{margin-right:1em}',
            // над рядами (малая афиша) строка длиннее: название капсулой, плашка сервиса, рейтинг, год, тип, жанр — в 30em рейтинг
            // и год уходили в «…» («84% рейти…», тестер 2.4.68, 1280). Строка шире (справа свободно), а у сервиса капсула названия
            // короче — рейтинг виден при любом названии
            '.bs-sh--rows .bs-sh__meta{width:40em}',
            '.bs-sh--svc .bs-sh__logo--img~.bs-sh__meta .bs-sh__mname{max-width:14em}',
            '.bs-sh__match{color:' + SCR + ';font-weight:700}',
            '.bs-sh__soon{color:' + A + ';font-weight:700}',
            '.bs-sh__label{margin-top:.5em;color:' + SCR + ';font-weight:700;font-size:1.39em}',
            '.bs-sh__descr{margin-top:.6em;color:' + SCR + ';line-height:1.4;font-size:1.39em;' + clamp(2) + '}',
            '.bs-sh--bill .bs-sh__descr{-webkit-line-clamp:3}',
            /* Афиша (вид с кнопками) — одной высоты, какой бы ни был текст (2.4.24, тестер: пустая полоса 75–125 px под вкладками):
             * блок текста прижат к низу, поэтому описание держит место всех своих строк (min-height = строк × 1.4em), а
             * место логотипа зависит от того, что над текстом: капсула «Сериалы · Фильмы» под вкладками (.bs-tabs--sub) и строка
             * «ТОП 10» (.bs-sh__info--rank) — логотип ниже; ни того ни другого — выше, до вкладок. Только в виде с кнопками
             * (.bs-sh--bill): в рядах блок свой (min-height 13.6em). Меню сверху — свои числа (15-topnav.js). */
            '.bs-sh--bill .bs-sh__descr{min-height:4.2em}',
            '.bs-sh--svc .bs-sh--bill .bs-sh__badge:not(.hide)~.bs-sh__descr{min-height:2.8em}',
            // под капсулой: описание — 2 строки; «ТОП 10» — в одну строку (плашка «ТОП 10» и «№ 1 …» рядом), отступ меньше
            '.bs-sh--bill .bs-tabs--sub~.bs-sh__info .bs-sh__descr{-webkit-line-clamp:2;min-height:2.8em}',
            '.bs-tabs--sub~.bs-sh__info .bs-sh__badge{margin-top:.45em}',
            '.bs-tabs--sub~.bs-sh__info .bs-sh__top br{display:none}',
            '.bs-tabs--sub~.bs-sh__info .bs-sh__topsp{display:inline}',
            '.bs-sh--svc .bs-sh--bill .bs-tabs--sub~.bs-sh__info .bs-sh__logo{height:8.5em}',
            '.bs-sh--svc .bs-sh--bill .bs-tabs--sub~.bs-sh__info--rank .bs-sh__logo{height:6em}',
            '.bs-sh--svc .bs-sh--bill .bs-tabs:not(.bs-tabs--sub)~.bs-sh__info .bs-sh__logo,.bs-sh--home .bs-sh--bill .bs-tabs:not(.bs-tabs--sub)~.bs-sh__info .bs-sh__logo{height:9.5em}',
            '.bs-sh--svc .bs-sh--bill .bs-tabs:not(.bs-tabs--sub)~.bs-sh__info--rank .bs-sh__logo{height:7.4em}',
            '.bs-sh--home .bs-sh--bill .bs-tabs:not(.bs-tabs--sub)~.bs-sh__info--rank .bs-sh__logo{height:5.7em}',   // описание — 3 строки (у сервиса — 2)
            '.bs-sh__btns{display:none;margin-top:1.3em}',
            '.bs-sh--bill .bs-sh__btns{' + flex + '}',
            '.bs-sh__btn{' + row + ';height:2.95em;padding:0 1.2em 0 1em;margin-right:1.5em;border-radius:' + PILL + ';background:' + EVE + ';color:' + BTX + ';font-weight:700;font-size:1.25em;text-shadow:none}',
            /* владелец 2026-12-04 (как Prime Video + Apple TV): «Смотреть» — шире, закрашена цветом сервиса (плитка сервиса — тёмный
             * его цвет, белый текст ≥ 4,5 : 1; на «Всё» — наш синий); в фокусе — белая, как всё. Остальное — круглые значки
             * (диаметр = высота «Смотреть») с подписью под ними ≥ 28 px при 1920 */
            '.bs-sh__btn--main{padding:0 2em 0 1.6em;background:' + MAINB + ';color:' + SCR + '}',
            // владелец 2026-12-10 («чтобы не нарушать симметричность — подпись при наведении»): подпись кнопки-круга видна только
            // у кнопки в фокусе и не держит ширину — круги стоят на равном шаге; подпись по центру под кругом (только opacity)
            '.bs-sh__ib{position:relative;display:inline-block;vertical-align:top;margin-right:1.2em;text-align:center}',
            '.bs-sh__btn.bs-sh__btn--ic{width:2.95em;padding:0;margin:0 auto;' + tr('justify-content', 'center') + ';-webkit-box-pack:center;' + tr('transform-origin', '50% 50%') + '}',
            '.bs-sh__btn.bs-sh__btn--ic span{display:none}',
            '.bs-sh__btn.bs-sh__btn--ic svg{margin:0;width:1.35em;height:1.35em}',
            '.bs-sh__ibl{position:absolute;left:50%;top:100%;margin-top:.35em;font-size:1.28em;font-weight:600;line-height:1.2;color:' + FOG + ';white-space:nowrap;text-shadow:0 1px 3px rgba(0,0,0,.6);opacity:0;' + tr('transform', 'translateX(-50%)') + ';' + tr('transition', 'opacity .15s') + '}',
            '.bs-sh__ib .bs-sh__btn.focus+.bs-sh__ibl{color:' + SCR + ';opacity:1}',
            // первая кнопка растёт от левого края — не выходит за край текста
            '.bs-sh__btn:first-child{' + tr('transform-origin', '0 50%') + '}',
            '.bs-sh__btn svg{width:1.3em;height:1.3em;margin-right:.6em}',
            '.bs-sh__btn--main{font-weight:800}',
            /* ряды: ряд в фокусе сразу под панелью; афиша — прокрутка ниже (transform) */
            '.bs-sh>.scroll{position:relative;z-index:1;' + tr('transition', 'transform .35s') + '}',
            // 10.4 em: постеры первого ряда под афишей кончаются у границы безопасной зоны (1026 из 1080), а не у самого края
            // экрана (при 11.6 em — 1053: тестер 2.4.22); до кнопок афиши остаётся 1.7 em
            '.bs-sh>.scroll.bs-sc--bill{' + tr('transform', 'translateY(14.4em)') + '}',
            '.bs-sh>.scroll>.scroll__content{padding-top:.8em}',
            // без маски (mask-image над движущимися рядами — не compositor-only: смешивание всего экрана с маской в каждом
            // кадре; https://web.dev/articles/simplify-paint-complexity-and-reduce-paint-areas ): низ уходит в чёрный
            // неподвижной полосой градиента поверх рядов (фон там и так чёрный)
            '.bs-sh>.scroll.scroll--mask{-webkit-mask-image:none;mask-image:none}',
            '.bs-sh>.scroll:after{content:"";position:absolute;left:0;right:0;bottom:0;height:10%;z-index:2;pointer-events:none;' + grad('180deg', 'top', NA(0) + ' 0%,' + NIGHT + ' 100%') + '}',
            '.bs-sh .items-line{padding-bottom:1.4em}',
            '.bs-sh .items-line__head{margin-bottom:.7em;padding-left:2.4em}',
            '.bs-sh .items-line__title{font-size:1.5em;font-weight:700;color:' + SCR + '}',
            '.bs-sh .items-line__body>.scroll>.scroll__content{padding-left:1.8em;padding-right:3em}',
            // последняя карточка ряда в фокусе (рост и рамка) — не ближе 5% к правому краю (рамка была у x = 1897 из 1920):
            // пустой блок в конце ряда — ядро считает конец ряда по ширине его содержимого (поле прокрутки и отступ карточки
            // на него не влияют)
            '.bs-sh .items-line__body>.scroll>.scroll__content>.scroll__body:after{content:"";display:block;-webkit-flex-shrink:0;flex-shrink:0;width:3.6em;height:1px}',
            // прокрутка ряда (design2): 260 мс; кнопка пульта зажата (bs-keyrep) — 120 мс linear, не отстаёт от фокуса
            '.bs-sh .items-line__body>.scroll>.scroll__content>.scroll__body{' + tr('transition', 'transform .26s cubic-bezier(.25,.1,.25,1)') + '}',
            'body.bs-keyrep .bs-sh .items-line__body>.scroll>.scroll__content>.scroll__body,body.bs-keyrep .bs-sf__simrow{' + tr('transition', 'transform .12s linear') + '}',
            'body.bs-stream-lite .bs-sh .items-line__body>.scroll>.scroll__content>.scroll__body{' + tr('transition', 'transform .12s linear') + '}',
            // внизу — обычный отступ: после последнего ряда нет пустого экрана (11j); что карточка в фокусе
            // последнего ряда целиком на экране, проверяет browser-smoke --focus-only
            '.bs-sh>.scroll>.scroll__content>.scroll__body{padding-bottom:2em}',
            '.bs-sh .card__title,.bs-sh .card__age,.bs-sh .card--wide .card__promo-text{display:none}',
            // отступ между кадрами 1,8em (ядро даёт 1em): кадр ×1.06 с кольцом фокуса не ближе ~16 px к соседу при 1920 (design2)
            '.bs-sh .card--wide{width:14.2em;margin-right:2.3em}',
            // design2: название ПОД кадром (не на картинке: на ярком кадре не читалось) — слой ядра .card__promo опущен под
            // кадр (top:100%), без затемнения; под кадром место (margin-bottom) — ряд не налезает на следующий
            '.bs-sh .card--wide .card__view{margin-bottom:2.7em}',
            '.bs-sh .card--wide .card__promo{top:100%;bottom:auto;left:0;right:0;padding:.55em .1em 0;background:none;border-radius:0;text-shadow:none}',
            // название — одной строкой, длинное — «…»; 1,3em ≈ 30 px при 1920 (правило 25)
            '.bs-sh .card--wide .card__promo-title{font-size:1.3em;font-weight:600;line-height:1.25;color:' + SCR + ';white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:block}',
            // ряд прокручен — карточки обрезаются у края содержимого, а не уходят под значки полосы. Прямоугольная обрезка
            // (overflow) вместо clip-path: clip-path над движущимся рядом на старых Chromium/WebKit — маска в каждом кадре.
            // Сверху и снизу — запас под увеличенную карточку и рамку фокуса; слева край на .6em — первая карточка в фокусе
            // (с рамкой и ростом) целиком видна правее полосы
            '.bs-sh .items-line__body>.scroll{overflow:hidden;margin:-1.6em 0 -1.6em .6em;padding:1.6em 0}',
            /* постер не загрузился — заглушка с названием вместо адреса картинки Lampa */
            '.bs-sh .card__img-broken{display:none}',
            '.bs-sh .full-episode__img{-webkit-transition:none;transition:none}',
            '.bs-ph{display:none;position:absolute;left:0;top:0;right:0;bottom:0;border-radius:inherit;overflow:hidden;' + grad('135deg', '315deg', EVE + ' 0%,' + DUSK + ' 100%') + '}',
            '.bs-sh .card__img:not([src])+.bs-ph,.bs-img-fail .bs-ph{display:block}',
            '.bs-img-fail .card__img{visibility:hidden}',
            '.bs-ph svg,.bs-ph--wide:before{position:absolute;left:50%;top:38%;width:2.6em;height:2.6em;margin:-1.3em 0 0 -1.3em;color:#5A6A96}',
            '.bs-ph--wide:before{content:"";background:center/contain no-repeat url("data:image/svg+xml,' + encodeURIComponent(ICONS.film.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ').replace('currentColor', '#5A6A96')) + '")}',
            '.bs-ph__t{position:absolute;left:.7em;right:.7em;bottom:2.6em;color:#fff;font-weight:800;font-size:1.05em;line-height:1.2;' + clamp(3) + '}',
            '.bs-sh .card--wide .bs-ph__t{display:none}',
            '.bs-sh .card .card__view,.bs-sh .card .card__img{border-radius:' + CARD_R + '}',
            /* вкладки «Всё · сервисы · ＋ Мои сервисы» (задача 16): текст 1.32em ≈ 29 px при 1920 (≈ 19,5 при 1280), рамка фокуса
             * .22em ≈ 4,8 px; видны на афише и когда в фокусе; в рядах — прячутся (только opacity) */
            // место строки — до границы безопасной зоны справа (5 % ширины: 4.3em от края экрана — 98 px при 1920, 65 при 1280);
            // 7+ сервисов — лента .bs-tabs__in в одну строку едет за фокусом (tabsScroll, только transform) в окне .bs-tabs__vp,
            // лишнее обрезано окном; капсула «Сериалы · Фильмы» — второй строкой под ним, вне окна (владелец 2026-12-05)
            '.bs-tabs{position:absolute;left:2.4em;right:4.3em;top:1.1em;text-align:left;z-index:3;white-space:nowrap;' + tr('transition', 'opacity .25s') + '}',
            '.bs-tabs__vp{position:relative;overflow:hidden;white-space:nowrap}',
            // за краем окна есть ещё вкладки — край уходит в тень: 5 % окна (поле tabsScroll — 6.5 %: вкладка в фокусе не в тени),
            // к самому краю почти сплошная «ночь» — полоса ленты не обрывается резким краем; вкладка, которую режет край, —
            // прозрачная (bs-tab--cut): обрезанного слова нет (тестер 2.4.24: «Disn», «Ив»). Слои постоянные, меняется только opacity
            '.bs-tabs__vp:before,.bs-tabs__vp:after{content:"";position:absolute;top:0;bottom:0;width:5%;z-index:1;pointer-events:none;opacity:0;' + tr('transition', 'opacity .2s') + '}',
            '.bs-tabs__vp:before{left:0;' + grad('90deg', 'left', NA('.97') + ' 0%,' + NA('.85') + ' 35%,' + NA(0) + ' 100%') + '}',
            '.bs-tabs__vp:after{right:0;' + grad('270deg', 'right', NA('.97') + ' 0%,' + NA('.85') + ' 35%,' + NA(0) + ' 100%') + '}',
            '.bs-tabs--more-l:before,.bs-tabs--more-r:after{opacity:1}',
            '.bs-tabs__row .bs-tab--cut{opacity:0}',
            'body.bs-stream-lite .bs-tabs__vp:before,body.bs-stream-lite .bs-tabs__vp:after,.bs-gh .bs-tabs__vp:before,.bs-gh .bs-tabs__vp:after{' + tr('transition', 'none') + '}',
            '.bs-tabs__in{position:relative;display:inline-block;vertical-align:top;white-space:nowrap;' + trans('transform .2s cubic-bezier(.2,.8,.2,1)') + '}',
            'body.bs-stream-lite .bs-tabs__in,body.no--animation .bs-tabs__in,.bs-gh .bs-tabs__in{' + tr('transition', 'none') + '}',
            // Phone-only native scrolling, with safe-area insets and room for focus scaling.
            '.bs-tabs.bs-tabs--touch,body.bs-stream .bs-sh.bs-sh--touch .bs-tabs.bs-tabs--touch{left:4vw;right:4vw;left:calc(4vw + env(safe-area-inset-left,0px));right:calc(4vw + env(safe-area-inset-right,0px))}',
            'body.bs-stream .bs-tabs--touch .bs-tabs__vp,body.bs-stream .bs-tn--touch .bs-tn__row{overflow-x:auto;overflow-y:hidden;-webkit-overflow-scrolling:touch;scrollbar-width:none}',
            '.bs-tabs--touch .bs-tabs__vp::-webkit-scrollbar,.bs-tn--touch .bs-tn__row::-webkit-scrollbar{display:none}',
            '.bs-tabs--touch .bs-tabs__in{-webkit-transform:none!important;transform:none!important;padding:8px;box-sizing:content-box}',
            '.bs-tabs--touch .bs-tabs__row .bs-tab--cut{opacity:1}',
            '.bs-tabs--touch .bs-tabs__vp:before,.bs-tabs--touch .bs-tabs__vp:after{display:none}',
            'body.bs-stream .bs-tn--touch .bs-tn__row{margin-left:4vw;margin-right:4vw;margin-left:calc(4vw + env(safe-area-inset-left,0px));margin-right:calc(4vw + env(safe-area-inset-right,0px));padding:calc(5vh + 3px) 8px 8px}',
            '.bs-tn--touch .bs-tn__row>*{-webkit-flex-shrink:0;flex-shrink:0}',
            // BUG-036 (телефон): под строкой меню — непрозрачная «ночь», высотой со строку (пункты 48px выше 4.9em bs-tn-short:
            // низ фона был на 52px, пунктов — на 93px)
            'html body.bs-stream-top.bs-tn-on .bs-tn.bs-tn--touch{height:auto;background:#0B1326}',
            '.bs-sh--rows:not(.bs-sh--tabs) .bs-tabs{opacity:0}',
            // «сегменты» (владелец 2026-12-04, вариант 1 из шести): сервисы — одна общая капсула (фон «сумерки»), выбранный в ней
            // закрашен; «Сериалы · Фильмы» — отдельная капсула с кромкой справа на той же строке
            // (владелец 2026-12-04: как на макете — обе капсулы тёмные, без обводки. Стандарт §C «край ≥ 3 : 1» здесь не
            // применяем: вкладки узнаются по тексту (≥ 4,5 : 1), выбранная — по заливке, фокус — белая плашка)
            '.bs-tabs__row,.bs-tabs__sub{display:inline-block;vertical-align:middle;white-space:nowrap;border-radius:' + PILL + ';padding:.25em;background:' + DUSK + '}',
            // «Сериалы · Фильмы» — своей строкой под вкладками (окно ленты — блок), по левому краю, зазор .35em
            '.bs-tabs__sub{margin-top:.35em}',
            // design2: вкладки — текст; выбранная подчёркнута, «＋ Мои сервисы» — в пунктирной рамке; фокус — белая плашка и
            // кольцо (focusRing ниже), без роста
            '.bs-tab{display:inline-block;vertical-align:middle;margin:0 .15em 0 0;padding:.28em .85em;border-radius:' + PILL + ';font-size:1.39em;font-weight:600;line-height:1.25;color:' + FOG + ';background:transparent;max-width:12.7em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',   // длинное имя раздела плагина — не на полэкрана (тестировщик 2.4.59)
            // (владелец 2026-12-04: «чуть меньше, чем наверху» — 1.26em ≈ 28,7 px при 1920, меню — ≈ 29,4; меньше 28 нельзя — стандарт §B)
            '.bs-tab:last-child{margin-right:0}',
            '.bs-tab:first-child{' + tr('transform-origin', '0 50%') + '}',
            // владелец 2026-12-04: вкладки прозрачные (только кромка), выбранная — закрашена, без черты снизу; в фокусе — белая
            // заливка (focusFill)
            '.bs-tab--on{color:' + SCR + ';font-weight:800;background:' + SEL + '}',
            '.bs-tab--add{color:' + BTX + '}',
            '.bs-tab.focus{color:' + NIGHT + '}',
            '.bs-tab--sub{margin:0 .15em 0 0}',
            // плашка сервиса — в строке сведений (была цветной строкой над логотипом: синий «Prime Video» на синем кадре не
            // читался, а со значком «ТОП 10» строка наезжала на «Сериалы · Фильмы»); фон — цвет плитки сервиса, текст белый
            // высота и ось — как у рамки названия рядом (тестер 2.4.22: 41 px против 46): 1.2 + 2 × .17 + 2 × .07 = 1.68em, по середине строки
            '.bs-sh__svc{display:inline-block;vertical-align:middle;padding:.17em .6em;border-radius:' + PILL + ';border:.07em solid transparent;color:' + SCR + ';font-weight:700;line-height:1.2;text-shadow:none}',
            '.bs-sh--svc .bs-sh__badge:not(.hide)~.bs-sh__descr{-webkit-line-clamp:2}',
            '.bs-sh--svc .bs-sh__logo{height:6.4em}',
            '.bs-sh--svc .bs-sh__img,.bs-sh--svc .bs-sh__shade{height:84%}',
            /* ряд «Ваши сервисы»: плитки-названия (без логотипов и картинок) */
            '.bs-sh .bs-svt .card__img,.bs-sh .bs-svt .bs-ph,.bs-sh .bs-svt .card__promo,.bs-sh .bs-svt .card__vote,.bs-sh .bs-svt .card__icons,.bs-sh .bs-svt .card__marker{display:none}',
            '.bs-sh .bs-svt .card__view{background:' + EVE + '}',
            '.bs-sh .bs-svt--add .card__view{background:' + DUSK + '}',
            '.bs-svt__n{position:absolute;left:.4em;right:.4em;top:50%;' + tr('transform', 'translateY(-50%)') + ';text-align:center;color:' + SCR + ';font-size:1.5em;font-weight:800;line-height:1.15;' + clamp(2) + '}',
            '.bs-svt--add .bs-svt__n{color:' + FOG + ';font-size:1.3em;font-weight:700}',
            // «Новый год»: клип (кадр YouTube) или канал (логотип по центру), подпись внизу на затемнении
            '.bs-svt__img{position:absolute;left:0;top:0;width:100%;height:100%;object-fit:cover;border-radius:inherit}',
            '.bs-svt--ch .bs-svt__img{left:20%;top:12%;width:60%;height:56%;object-fit:contain}',
            '.bs-svt--img .bs-svt__n{top:auto;bottom:0;left:0;right:0;' + tr('transform', 'none') + ';padding:1.4em .5em .3em;text-align:left;font-size:1em;font-weight:700;line-height:1.15;max-height:2.3em;box-sizing:content-box;' +
                'background:linear-gradient(to top,rgba(0,0,0,.85),rgba(0,0,0,0));border-radius:0 0 .6em .6em}',
            /* окно «Мои сервисы», вариант A (владелец 2026-12-05): «клавиши» цвета сервиса — градиент, блик сверху, «губа» снизу,
             * мягкая тень; логотип белый (у Иви своя плашка); не отмеченная — под тёмным слоем и с пустым кружком, отмеченная —
             * белый кружок с галочкой. Шрифт окна — от экрана (svcPick: 1em = 16 px при 1920, 10.7 px при 1280), размеры — в em;
             * самый мелкий текст 1.8em (28.8 / 19.2 px). Поле — 7em слева и справа (безопасная зона 5 % — 6em; плитка в фокусе
             * с ростом 1.08 и рамкой остаётся в ней). */
            '.bs-svp{position:fixed;left:0;top:0;right:0;bottom:0;z-index:60;overflow:hidden;background-color:' + NIGHT + ';background-image:radial-gradient(ellipse at 50% -20%,#1C2747 0%,' + NIGHT + ' 60%);color:' + SCR + ';font-size:16px;line-height:1.2;text-align:left}',
            // окно непрозрачное во весь экран: Lampa под ним не рисуем (svcPickShow — слои главной в кадрах нажатий)
            'body.bs-svp-on #app,body.bs-svp-on .bs-tn{visibility:hidden}',
            '.bs-svp__box{position:absolute;left:7em;top:3.375em;width:106em}',
            '.bs-svp__title{font-size:3.5em;font-weight:800;line-height:1.143;letter-spacing:-.02em}',
            '.bs-svp__sub{font-size:1.875em;line-height:1.333;color:' + FOG + '}',
            '.bs-svp__sec{margin:.45em 0 .4em;font-size:2em;line-height:1.375;font-weight:800}',
            '.bs-svp__secn{display:inline;margin-left:.42em;font-size:.9em;font-weight:600;color:#8E98B0}',
            '.bs-svp__grid{white-space:normal}',
            '.bs-svp__t{position:relative;display:inline-block;vertical-align:top;margin:0 1.3333em 1.25em 0;border-radius:1em;background-color:#1B2338;' +
                'box-shadow:0 .5em 1.25em rgba(0,0,0,.55),inset 0 2px 0 rgba(255,255,255,.22),inset 0 -.25em 0 rgba(0,0,0,.28)}',
            '.bs-svp__t--svc{width:14em;height:7.625em}',
            '.bs-svp__t--coll{width:20.1333em;height:6.875em}',
            '.bs-svp__t--sec{width:14em;height:7.5em}',
            '.bs-svp__t--svc:nth-child(7n),.bs-svp__t--sec:nth-child(7n),.bs-svp__t--coll:nth-child(5n){margin-right:0}',
            '.bs-svp__t--coll,.bs-svp__t--sec{background-image:linear-gradient(165deg,#26304A,#161D30 60%,#10162A)}',
            // не отмеченная — под тёмным слоем (:after; :before — рамка фокуса); в фокусе слой слабее
            '.bs-svp__t:after{content:"";position:absolute;left:0;top:0;right:0;bottom:0;border-radius:inherit;pointer-events:none;background:rgba(11,16,32,.58)}',
            '.bs-svp__t--coll:after,.bs-svp__t--sec:after{background:rgba(11,16,32,.35)}',
            '.bs-svp__t--on:after{opacity:0}',
            '.bs-svp__t.focus:not(.bs-svp__t--on):after{opacity:.45}',
            '.bs-svp__n,.bs-svp__lg,.bs-svp__ic{position:absolute;z-index:2}',
            '.bs-svp__lg{left:50%;top:50%;max-width:58%;max-height:40%;' + tr('transform', 'translate(-50%,-50%)') + ';' + tr('filter', 'brightness(0) invert(1)') + ';opacity:0}',
            '.bs-svp__lg--wide{max-width:62%}',
            '.bs-svp__lg--plate{' + tr('filter', 'none') + ';max-height:56%}',
            '.bs-svp__t--lg .bs-svp__lg{opacity:1}',
            '.bs-svp__t--lg:not(.bs-svp__t--on):not(.focus) .bs-svp__lg{opacity:.8}',
            '.bs-svp__t--lg .bs-svp__n,.bs-svp__t--wait .bs-svp__n{opacity:0}',
            '.bs-svp__t--svc .bs-svp__n{left:.16em;right:.16em;top:50%;' + tr('transform', 'translateY(-50%)') + ';text-align:center;font-size:1.9em;font-weight:800;line-height:1.15;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
            '.bs-svp__ic svg,.bs-svp__ic img{display:block;width:100%;height:100%}',
            '.bs-svp__t--coll .bs-svp__ic{left:1.4em;top:50%;width:3.25em;height:3.25em;margin-top:-1.625em}',
            '.bs-svp__t--coll .bs-svp__n{left:2.99em;right:1.92em;top:50%;' + tr('transform', 'translateY(-50%)') + ';font-size:1.875em;font-weight:800;line-height:1.12}',
            '.bs-svp__t--sec .bs-svp__ic{left:50%;top:1.05em;width:3em;height:3em;margin-left:-1.5em}',
            '.bs-svp__t--sec .bs-svp__n{left:.1em;right:.1em;bottom:.47em;text-align:center;font-size:1.8em;font-weight:800;line-height:1.11;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
            // больше 7 разделов (плагины Lampa, владелец 2026-12-13) — плитки разделов ниже: значок слева, название справа; окно без прокрутки
            '.bs-svp--many .bs-svp__sub{display:none}',
            '.bs-svp--many .bs-svp__sec{margin:.3em 0 .25em}',
            '.bs-svp--many .bs-svp__t--sec{width:20.1333em;height:4.5em;margin-bottom:.9em}',
            '.bs-svp--many .bs-svp__t--sec:nth-child(7n){margin-right:1.3333em}',
            '.bs-svp--many .bs-svp__t--sec:nth-child(5n){margin-right:0}',
            '.bs-svp--many .bs-svp__t--sec .bs-svp__ic{left:.8em;top:50%;width:2.2em;height:2.2em;margin:-1.1em 0 0}',
            // название — до двух строк («Мультфильмы (cub)»), длинное слово — многоточием
            '.bs-svp--many .bs-svp__t--sec .bs-svp__n{left:1.84em;right:1.56em;bottom:auto;top:50%;' + tr('transform', 'translateY(-50%)') + ';text-align:left;white-space:normal;line-height:1.05;max-height:2.1em;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2}',
            '.bs-svp--many .bs-svp__t--sec .bs-svp__ok{top:50%;margin-top:-1.0625em}',
            '.bs-svp__t--coll:not(.bs-svp__t--on) .bs-svp__n,.bs-svp__t--sec:not(.bs-svp__t--on) .bs-svp__n{color:#B4BDD0}',
            '.bs-svp__t--coll:not(.bs-svp__t--on) .bs-svp__ic,.bs-svp__t--sec:not(.bs-svp__t--on) .bs-svp__ic{opacity:.75}',
            '.bs-svp__ok{position:absolute;z-index:3;right:.55em;top:.55em;width:2.25em;height:2.25em;box-sizing:border-box;border-radius:50%;border:.1875em solid rgba(255,255,255,.55);color:transparent}',
            '.bs-svp__ok svg{display:block;width:100%;height:100%}',
            '.bs-svp__t--coll .bs-svp__ok,.bs-svp__t--sec .bs-svp__ok{width:2.125em;height:2.125em;right:.5em;top:.5em}',
            '.bs-svp__t--on .bs-svp__ok{background:#fff;border-color:#fff;color:' + NIGHT + ';box-shadow:0 .2em .5em rgba(0,0,0,.4)}',
            // низ: «Выбрано: N» · «Готово» (белая; в фокусе рост и белое кольцо через тёмный зазор) · подсказка
            '.bs-svp__bar{position:relative;height:4.375em;margin-top:.35em}',
            '.bs-svp__cnt,.bs-svp__hint{position:absolute;top:0;line-height:2.43em;font-size:1.8em;color:' + FOG + ';white-space:nowrap}',
            '.bs-svp__cnt{left:0}',
            '.bs-svp__hint{right:0}',
            '.bs-svp__key{display:inline-block;min-width:1.44em;padding:0 .33em;margin:0 .3em 0 .78em;line-height:1.33em;border-radius:.28em;background:#222B44;color:#fff;font-weight:700;text-align:center}',
            '.bs-svp__done{position:absolute;left:50%;top:0;width:10.353em;height:2.059em;margin-left:-5.176em;line-height:2.059em;text-align:center;border-radius:1.03em;' +
                // без фокуса — тёмная «таблетка» с тонким контуром (тестер 2.4.25: белая читалась как второй фокус); белая — только в фокусе
                'background-color:#222B44;color:' + SCR + ';font-size:2.125em;font-weight:800;' +
                'box-shadow:inset 0 0 0 .06em rgba(169,179,203,.55);' + trans(MOVE) + '}',
            '.bs-svp__done.focus{' + tr('transform', 'scale(1.1)') + ';background-color:#E9EDF5;background-image:linear-gradient(180deg,#FFFFFF,#DCE2EE);color:' + NIGHT +
                ';box-shadow:0 0 0 .1em ' + NIGHT + ',0 0 0 .28em ' + SCR + ',0 .19em .47em rgba(0,0,0,.5)}',
            // слабый ТВ: без размытой тени и переходов
            'body.bs-stream-lite .bs-svp__t{box-shadow:inset 0 2px 0 rgba(255,255,255,.22),inset 0 -.25em 0 rgba(0,0,0,.28)}',
            /* фокус в окне — без переходов (владелец 2026-12-06, 2.4.28: «в «Мои сервисы» управление с пультом лагает»). Рост
             * плитки, рамка и слой ставятся сразу: переход transform у плитки без своего слоя — это слой на время перехода (создать,
             * перерисовать окно, собрать слои) и снова при его конце, у двух плиток на каждое нажатие; при CPU ×6 главный поток
             * был занят ~80 мс на нажатие, без переходов ~20 (browser-smoke --svc-lag-only). Вид тот же, что после перехода. */
            '.bs-svp .bs-svp__t,.bs-svp .bs-svp__t:before,.bs-svp .bs-svp__t:after,.bs-svp .bs-svp__lg,.bs-svp .bs-svp__done{' + tr('transition', 'none') + '}',
            // и без раскладки на нажатие: transform none ↔ scale() — смена блока-контейнера, раскладка плитки; scale(1) ↔ scale(1.08) — нет
            '.bs-svp__t{' + tr('transform', 'scale(1)') + '}',
            /* телефон (svcPick: .bs-svp--phone, 1em ≈ 10 px при 390; визуальная проверка 2026-12-18: окно ТВ сжималось до подписей
             * 8–10 px): плитки — сеткой во всю ширину (3 в ряд при 390, подборки — 2), окно прокручивается, «Готово» — во всю
             * ширину, подсказки пульта не нужны */
            '.bs-svp.bs-svp--phone{overflow-y:auto;-webkit-overflow-scrolling:touch}',
            '.bs-svp--phone .bs-svp__box{position:relative;left:auto;top:auto;width:auto;margin:0 1.6em;padding:1.6em 0 2.4em}',
            '.bs-svp--phone .bs-svp__title{font-size:3em}',
            '.bs-svp--phone .bs-svp__sub{font-size:1.7em}',
            '.bs-svp--phone .bs-svp__grid{display:-webkit-grid;display:grid;grid-template-columns:repeat(auto-fill,minmax(10.5em,1fr));grid-gap:1em}',
            '.bs-svp--phone .bs-svp__grid--coll{grid-template-columns:repeat(auto-fill,minmax(16em,1fr))}',
            'body .bs-svp--phone .bs-svp__t{display:block;width:auto;margin:0}',
            '.bs-svp--phone .bs-svp__bar{height:auto;margin-top:1.6em}',
            '.bs-svp--phone .bs-svp__cnt{position:static;display:block;text-align:center;line-height:1.6}',
            '.bs-svp--phone .bs-svp__hint{display:none}',
            // длинное слово («Мультфильмы») в узкой плитке раздела не залезает под кружок отметки
            '.bs-svp--phone .bs-svp__t--sec .bs-svp__n{overflow:hidden}.bs-svp--phone.bs-svp--many .bs-svp__t--sec .bs-svp__n{font-size:1.5em;left:2.21em;right:1.87em}',
            '.bs-svp--phone .bs-svp__done{position:relative;left:auto;display:block;width:auto;margin:.3em 0 0}',
            '.bs-sh .card.focus,.bs-sh .card.hover{' + tr('transform-origin', '50% 0') + '!important}',
            // кадр растёт вниз от верхнего края (не на заголовок ряда); первая карточка ряда — ещё и от левого края (не за край текста)
            '.bs-sh .card .card__view{' + tr('transform-origin', '50% 0') + '!important}',
            '.bs-sh .card:first-child .card__view{' + tr('transform-origin', '0 0') + '!important}',
            // тема или плагин, которые увеличивают карточку в фокусе (на ТВ владельца — до 1,2), здесь не нужны: рост задаём сами
            // (иначе карточка наезжает на название следующего ряда)
            'body .bs-sh .card.focus,body .bs-sh .card.hover{' + tr('transform', 'none') + '!important}',
            '.bs-sh .card .card__view{' + trans(MOVE) + '}',
            'body.bs-stream-lite .bs-sh .card .card__view{' + tr('transition', 'none') + '}',
            '.bs-sh .card.focus .card__view{' + tr('transform', 'scale(1.1)') + '}',
            '.bs-sh .items-line .card.focus,body.bs-stream-list .activity--active .card.focus{z-index:1}',
            // вид D: рамка фокуса — светлая, снаружи по краю кадра, слой ::after (проявляется прозрачностью), без свечения; с ростом 1.1
            // не касается соседа, номера и заголовка (browser-smoke --focus-only, --card-focus-only)
            rowRing + '{z-index:2;' + cardBorder(1) + '}',
            '.bs-sh .card.focus .card__view:after{opacity:1}',
            // Карточка Shots у ядра — отдельный компонент, кадр и подпись растут независимо.
            '.bs-sh .card-episode{margin-right:2.25em}',
            '.bs-sh .card-episode .full-episode{' + tr('transform-origin', '50% 0') + '}',
            '.bs-sh .card-episode:first-child .full-episode{' + tr('transform-origin', '0 0') + '}',
            '.bs-sh .card-episode.focus .full-episode{' + tr('transform', 'scale(1.1)') + '}',
            '.bs-sh .card-episode.focus .full-episode:after{left:-4px;right:-4px;top:-4px;bottom:-4px;border-width:4px}',
            // При смене окна рядов изображения готовы группой. Рисуем их и кромку сразу,
            // движение сохраняют скролл и выбранная карточка D.
            '.bs-sh--home .items-line img,.bs-sh--home .card .card__view:after,.bs-sh--home .card.focus .card__view:after,' +
                '.bs-sh--home .card:not(.focus) .card__view,.bs-sh--home .bs-sh__logo,.bs-sh--home .bs-tabs,' +
                '.bs-sh--home .bs-tab:before,.bs-sh--home .bs-sh__btn:before,' +
                '.bs-sh--home .bs-sh__info,body.bs-stream-home .noty,body.bs-stream-home .bs-tn{' + tr('transition', 'none') + '!important}',
            '.bs-sh--home .bs-tab,.bs-sh--home .bs-sh__btn{-webkit-transition-property:-webkit-transform!important;transition-property:transform!important}',
            '.bs-sh .card.hover:not(.focus) .card__view:after{opacity:.5}',
            'body.bs-stream-lite .bs-sh .card .card__view:after{' + tr('transition', 'none') + '}',
            /* топ 10: большая цифра с обводкой и постер */
            // владелец 2026-12-04: «1, 2, 3 слишком крупные» — цифры на четверть меньше (10.5 → 7.8em), постер той же ширины (7.7em) ближе
            // тестер 2.4.22: цифры стояли на нижнем поле карточки (1em ниже постера) — ниже безопасной зоны (1050 из 1026 при 1920);
            // теперь на линии низа постера (чуть выше: обводка цифры не за зоной), а между карточками на .6em больше — постер в фокусе
            // (×1.1 с рамкой) не касается следующей цифры
            '.bs-sh .bs-st-card{width:12.9em;padding-left:5.2em;margin-right:1.6em;position:relative;box-sizing:border-box}',
            '.bs-st-num{position:absolute;left:.02em;bottom:.15em;z-index:0;font-size:7.8em;font-weight:900;line-height:.8;color:' + NIGHT + ';letter-spacing:-.06em;-webkit-text-stroke:.025em ' + FOG + ';text-shadow:none}',
            // «10» шире — у десятой карточки место под цифры шире, «0» не под постером (как у Netflix: цифры крупные)
            '.bs-sh .bs-st-card--10{width:14.8em;padding-left:7.1em}',
            '.bs-st-num--10{font-size:5.5em;letter-spacing:-.06em;bottom:.213em}',
            '.bs-st-card .card__view{position:relative;z-index:1}',
            // «Топ 10»: постер растёт от левого края — не на свою цифру
            '.bs-sh .bs-st-card .card__view,.bs-sh .bs-st-card:first-child .card__view{' + tr('transform-origin', '0 0') + '!important}',
            '.bs-st-card.focus .bs-st-num{-webkit-text-stroke-color:' + SCR + '}',
            /* «Ещё» ядра и «Все» топа в заголовке ряда (владелец 2026-12-12): пультом — «вверх» с карточки (31-home-window.js);
             * не мельче 28 px при 1920, в фокусе — белая «таблетка» и светлая рамка 4 px за тёмным зазором 2 px (стандарт §фокус) */
            'body.bs-stream .items-line__head .items-line__more{font-size:1.25em;background:' + BTN + ';color:' + BTX + ';border-radius:' + PILL + ';-webkit-flex-shrink:0;flex-shrink:0}',
            'body.bs-stream .items-line__head .items-line__more.focus{background:' + SCR + ';color:' + NIGHT + ';box-shadow:0 0 0 2px ' + NIGHT + ',0 0 0 6px ' + SCR + '}',
            // сразу за названием ряда, а не у правого края (был за безопасной зоной: x до 1885 из 1920)
            'body.bs-stream .items-line__head .items-line__more{margin-left:.8em;margin-right:auto}',
            '.bs-top-all__t{cursor:pointer}',
            // «Ещё» первого ряда в фокусе — не под тенью меню сверху (тестер T7): тень только за строкой меню
            'html body.bs-stream-top.bs-pill-on.bs-tn-on .bs-tn{height:4.9em}',
            // «Все» не выше строки названия: ряд топа той же высоты, что и без кнопки (тестер: +17 px при 1920 сдвигали всё ниже)
            '.bs-top-all{margin-top:-.4em;margin-bottom:-.4em}',
            // палец: место нажатия «Все» не меньше 44 px в высоту (кнопка та же, поле нажатия — невидимое, вокруг неё)
            'body.touch-device .bs-top-all,body.true--mobile .bs-top-all{position:relative;z-index:3}',
            'body.touch-device .bs-top-all:before,body.true--mobile .bs-top-all:before{content:"";position:absolute;left:-10px;right:-10px;top:-14px;bottom:-14px}',
            /* весь «Топ 10» (category_full со своим источником): номер с обводкой у левого нижнего угла постера */
            '.bs-ta-card .card__view{position:relative}',
            '.bs-ta-card .bs-ph__t{display:none}',
            // номер меньше (было 5em / 3.9em): закрывал логотип-название внизу постера («ЧЕЛОВЕК-ПАУК», «AVENGERS» — повторный проход 2026-12-18)
            '.bs-ta-n{position:absolute;left:.12em;bottom:.08em;z-index:3;font-size:3.2em;font-weight:900;line-height:.8;letter-spacing:-.06em;color:' + NIGHT + ';-webkit-text-stroke:.05em ' + SCR + ';text-shadow:0 .04em .25em rgba(11,19,38,.8);pointer-events:none}',
            '.bs-ta-n--10{font-size:2.6em;letter-spacing:-.1em}',
            /* название на постере топа (только телефоны и сенсорные экраны — 30-home.js topTitle): логотип TMDB или текст на тёмном низе */
            '.bs-st-t{position:absolute;left:0;right:0;bottom:0;z-index:2;padding:30px 4% 7px 11%;pointer-events:none;' + grad('180deg', 'top', 'rgba(0,0,0,0) 0%,rgba(0,0,0,.82) 62%') + '}',
            '.bs-st-t__x{font-size:13px;font-weight:800;line-height:1.15;color:#fff;text-align:center;word-break:break-word;' + clamp(2) + '}',
            '.bs-st-t__img{display:block;margin:0 auto;max-width:100%;max-height:34px;-o-object-fit:contain;object-fit:contain}',
            '.bs-st-t--logo .bs-st-t__x{display:none}',
            '.bs-st-tv .bs-ph__t{display:none}',                         // название уже на постере — у заглушки без второго
            /* телефон (≤600 px): ряд топа как у Netflix — ~2,5 карточки на ширину (следующая выглядывает), постер 2:3, большая цифра
             * с белой обводкой заходит на левый нижний угол постера, «10» уже; название ряда ~18 px. ТВ (от 1280) не затронут. */
            '@media screen and (max-width:600px){' +
                '.bs-sh .bs-st-line .items-line__title{font-size:18px}' +
                '.bs-st-t__img{max-height:10vw}' +                        // логотип выше только на телефоне (планшет — 34 px, ревью)
                // цифра прижата правым краем к постеру и заходит на него на 10 % ширины постера (2,3vw из 23vw): у широких «4», «10»
                // не больше, чем у узкой «1», — надпись на постере справа от неё (тестер: «10» закрывала начало логотипа)
                '.bs-sh .bs-st-card{width:35vw;padding-left:12vw;margin-right:1.6vw}' +
                '.bs-sh .bs-st-card--10{width:38vw;padding-left:15vw}' +
                '.bs-sh .bs-st-num{font-size:24vw;left:auto;right:20.7vw;bottom:auto;top:14.9vw;z-index:2;white-space:nowrap;letter-spacing:-.07em;-webkit-text-stroke:3px #fff}' +
                '.bs-sh .bs-st-num--10{font-size:21vw;top:17.6vw;letter-spacing:-.13em}' +
                // «Через N дн.» (Skaz) — наверх справа: внизу его закрывала цифра и он лез на логотип
                '.bs-sh .bs-st-card .card__badge--next-episode{top:.21em;right:.21em;left:auto;bottom:auto;max-width:-webkit-calc(100% - .42em);max-width:calc(100% - .42em)}' +
                '.bs-sh .bs-st-card .card__vote{display:none}' +
            '}',
            // TV safe margins; bs-tn-web marks PC and phone layouts.
            'body.bs-stream:not(.bs-tn-web) .bs-sh__info,body.bs-stream:not(.bs-tn-web) .bs-tabs{left:5vw}',
            'body.bs-stream:not(.bs-tn-web) .bs-sh .items-line__head{padding-left:5vw}',
            'body.bs-stream:not(.bs-tn-web) .bs-sh .items-line__body>.scroll>.scroll__content{padding-left:calc(5vw - .6em + 1px)}',
            'body.bs-stream:not(.bs-tn-web) .bs-sh .full-episode__date{font-size:1.5vw;line-height:1.2;white-space:normal;overflow-wrap:break-word}',
            'body.bs-stream:not(.bs-tn-web) .head__time-date,body.bs-stream:not(.bs-tn-web) .head__time-week{font-size:1.5vw}',
            // экран фильма на ТВ: текст, кнопки и «Похожее» — от 5 % ширины (было 80–93 px при 1920 и 53–62 при 1280, по размеру
            // интерфейса; проверка 2026-12-19). 1.5em — отступ ядра у .full-start-new, 1.2em — свой отступ ряда под кольцо фокуса
            'body.bs-stream:not(.bs-tn-web) .bs-sf .full-start-new__body{padding-left:calc(5vw - 1.5em)}',
            'body.bs-stream:not(.bs-tn-web) .bs-sf__sim{margin-left:calc(5vw - 2.7em)}',
            'body.bs-stream .card__type{background:#c62828}',
            // цели касания ≥ 44 px: окно до 1024 px (телефон, планшет, узкое окно ПК) и — любой ширины — устройство с касанием без ТВ
            // (планшет 1280×800: условие по ширине его не ловило; аудит 2026-12-19). Класс bs-tn-web на ТВ не ставится.
            (function () {
                var taps =
                    'body.bs-stream.bs-tn-web .bs-tk--s .bs-tk__btn,body.bs-stream.bs-tn-web .bs-svp__t--sec,body.bs-stream.bs-tn-web .bs-kar__b,body.bs-stream.bs-tn-web .bs-tk--s .bs-tk__chip,body.bs-stream.bs-tn-web .items-line__more,body.bs-stream.bs-tn-web .bs-top-all,body.bs-stream.bs-tn-web .bs-sf .full-start__button,body.bs-stream.bs-tn-web .bs-sf-btn,body.bs-stream.bs-tn-web .bs-sf__chip,body.bs-stream.bs-tn-web .bs-sf-home,body.bs-stream.bs-tn-web .empty__footer .simple-button,body.bs-stream.bs-tn-web .head__action{min-width:44px;min-height:44px;box-sizing:border-box}' +
                    'body.bs-stream.bs-tn-web .items-line__more,body.bs-stream.bs-tn-web .bs-top-all{display:inline-flex;align-items:center;justify-content:center}' +
                    'body.bs-stream.bs-tn-web .head__menu-icon{min-width:44px;min-height:44px;display:flex;align-items:center;justify-content:center}' +
                    'body.bs-stream.bs-tn-web .bs-top-all:before{display:none}';
                return '@media screen and (max-width:1024px){' + taps + 'body.bs-stream.bs-tn-web .navigation-bar__label,body.bs-stream.bs-tn-web .card__age{font-size:12px}' + '}' +
                    '@media (hover:none),(pointer:coarse){' + taps +
                        // строка меню и вкладки сервисов — как на телефоне (там это уже так до 900 px): пункт 48 px, вкладка 44 px
                        'body.bs-stream-top.bs-tn-web .bs-tn--touch .bs-tn__i{min-width:44px;min-height:48px;box-sizing:border-box;display:-webkit-flex;display:flex;-webkit-align-items:center;align-items:center;-webkit-justify-content:center;justify-content:center}' +
                        'body.bs-stream-top.bs-tn-on.bs-tn-web .bs-tn--touch .bs-tn__row>*{-webkit-flex-shrink:0;flex-shrink:0}' +
                        'body.bs-stream-top.bs-tn-on.bs-tn-web .bs-sh.bs-sh--touch .bs-tabs{top:calc(5vh + 3px + 48px + 8px + 6px)}' +
                        'body.bs-stream.bs-tn-web .bs-tab{min-height:44px;box-sizing:border-box;padding-top:calc((44px - 1.25em)/2);padding-bottom:calc((44px - 1.25em)/2)}' +
                        'body.bs-stream.bs-tn-web .bs-sx .bs-sx__src{min-height:44px;box-sizing:border-box;-webkit-align-items:center;align-items:center}' +
                    '}';
            })(),
            // окно 601–1280 px без пульта (ПК 1280, планшет): название на постере топа — внизу; рейтинг ядра (низ справа) и «Через N дн.»
            // лежали на его плашке («8.7» под «Эшреф Тек», визуальный проход 2026-12-18). Рейтинг — вверх справа, «Через» — под «TV».
            // Класс bs-st-tv ставит только topTitle (телефоны и окна без пульта), на ТВ его нет
            '@media screen and (min-width:601px){' +
                '.bs-sh .bs-st-card .bs-st-tv .card__vote{top:.3em;bottom:auto}' +
                '.bs-sh .bs-st-card .bs-st-tv .card__badge--next-episode{top:1.7em;bottom:auto}' +
            '}',
            // «Через 4 дн.» шире узкого постера топа: было «Через …» (1920) — теперь в две строки (растёт от своего края, не на рейтинг)
            '.bs-sh .bs-st-card .card__badge--next-episode{white-space:normal;text-overflow:clip;line-height:1.1}',
            // ПК и телефон (bs-tn-web, не ТВ): на узком постере топа «Через 4 дн.» в две строки по 30 px закрывал треть постера и логотип
            // (повторный проход 2026-12-18) — мельче, одной строкой, под значком «TV»
            'body.bs-tn-web .bs-sh .bs-st-card .card__badge--next-episode{font-size:.9em;white-space:nowrap;top:2.6em;bottom:auto;left:.3em;right:auto}',
            /* Touch home: fluid viewport sizing; JS supplies bounded px values on Chrome 47.
             * This class is never applied on TV, including touch-capable TVs. */
            'body.bs-stream-touch-tabs .head__title{visibility:hidden}',
            'body.bs-stream .bs-sh.bs-sh--touch>.bs-sh__panel{height:auto;min-height:44vh;box-sizing:border-box;padding-top:calc(5vh + 108px);padding-bottom:1vh}',
            'body.bs-stream .bs-sh.bs-sh--touch .bs-sh__info{position:relative;left:auto;right:auto;bottom:auto;margin-left:4vw;margin-right:4vw;width:auto;min-height:0;-webkit-transform:none!important;transform:none!important}',
            'body.bs-stream .bs-sh.bs-sh--touch .bs-sh__logo{position:relative!important;left:auto!important;right:auto!important;top:auto!important;bottom:auto!important;margin-top:0!important;height:6.5vh!important;max-width:92vw;margin-bottom:.8vh}',
            'body.bs-stream .bs-sh.bs-sh--touch .bs-sh__logoimg{max-width:65vw;max-height:8vh}',
            'body.bs-stream .bs-sh.bs-sh--touch .bs-sh__name{font-size:3vh}',
            'body.bs-stream .bs-sh.bs-sh--touch .bs-sh__meta{width:auto;max-width:100%;font-size:calc(12px + .3vh);margin-top:.5vh}',
            'body.bs-stream .bs-sh.bs-sh--touch .bs-sh__mname{display:none}',
            'body.bs-stream .bs-sh.bs-sh--touch .bs-sh__badge{font-size:calc(12px + .3vh);margin-top:.5vh}',
            'body.bs-stream .bs-sh.bs-sh--touch .bs-sh__descr{font-size:calc(12px + .3vh);min-height:0;max-height:4.8vh;line-height:1.4;margin-top:.7vh;-webkit-line-clamp:2}',
            'body.bs-stream .bs-sh.bs-sh--touch .bs-sh__btns{margin-top:1.5vh}',
            'body.bs-stream .bs-sh.bs-sh--touch .bs-sh__btn{font-size:calc(12px + .3vh);margin-right:3vw;padding-left:3vw;padding-right:3vw}',
            'body.bs-stream .bs-sh.bs-sh--touch .bs-sh__btn--ic{width:5.5vh;min-width:44px;padding:0}',
            'body.bs-stream .bs-sh.bs-sh--touch .bs-sh__ib{margin-right:0}',
            'body.bs-stream .bs-sh.bs-sh--touch .bs-tabs{left:4vw;right:4vw;top:calc(5vh + 37px)}',
            'body.bs-stream .bs-sh.bs-sh--touch>.scroll{-webkit-transform:none!important;transform:none!important}',
            'body.bs-stream .bs-sh.bs-sh--touch .items-line__head{display:-webkit-flex;display:flex;-webkit-align-items:center;align-items:center;padding-left:4vw;padding-right:4vw}',
            'body.bs-stream .bs-sh.bs-sh--touch .items-line__title{font-size:calc(14px + .5vh);-webkit-flex:1 1 auto;flex:1 1 auto;min-width:0;white-space:normal}',
            'body.bs-stream .bs-sh.bs-sh--touch .items-line__more{position:relative;left:auto;right:auto;margin:.2em 0 .2em .8em;-webkit-flex:0 0 auto;flex:0 0 auto}',
            'body.bs-stream .bs-sh.bs-sh--touch .items-line__body>.scroll>.scroll__content{padding-left:4vw;padding-right:4vw}',
            'body.bs-stream .bs-sh.bs-sh--touch .card{width:34vw;max-width:220px;margin-right:4vw}',
            'body.bs-stream .bs-sh.bs-sh--touch .bs-st-card{padding-left:0}',
            'body.bs-stream .bs-sh.bs-sh--touch .bs-st-num{font-size:20.4vw;left:0;right:auto;top:auto;bottom:.15em;z-index:2;-webkit-text-stroke:2px #fff}',
            /* Desktop home only: one native vertical scroller, with a fixed header reserve.
             * Never resize the reserve on scroll: returning from a card keeps its position. */
            // контейнер с самого верха, место под шапку — внутренний отступ: арт hero идёт под шапку без резкой границы на 88 px (2026-12-18).
            // sticky считается от края содержимого (после padding-top 88): top:0 — под шапкой 88, -24px — под компактной 64
            'body.bs-stream .bs-sh.bs-sh--desktop{height:100%;margin-top:0;padding-top:88px;box-sizing:border-box;overflow-y:auto;overflow-x:hidden;scroll-padding-top:88px;overflow-anchor:none}',
            'body.bs-stream .bs-sh.bs-sh--desktop>.bs-sh__panel{height:auto!important;min-height:0;padding:20px 2.4em 24px}',
            'body.bs-stream .bs-sh.bs-sh--desktop .bs-sh__info{position:relative;left:auto;bottom:auto;width:36em;max-width:100%;min-height:0;transform:none!important;-webkit-transform:none!important;transition:none}',
            'body.bs-stream .bs-sh.bs-sh--desktop .bs-sh__logo{position:relative!important;top:auto!important;bottom:auto!important;height:5em!important}',
            'body.bs-stream .bs-sh.bs-sh--desktop .bs-sh__descr{min-height:0;-webkit-line-clamp:2}',
            // строка сведений на ПК: название рамкой рядом с логотипом — повтор логотипа, из-за него жанр резался до «Ф…» (1920);
            // без него и с переносом целыми пунктами сведения видны все (повторный проход 2026-12-18)
            'body.bs-stream .bs-sh.bs-sh--desktop .bs-sh__info .bs-sh__meta .bs-sh__mname{display:none}',
            'body.bs-stream .bs-sh.bs-sh--desktop .bs-sh__meta{width:auto;max-width:100%;white-space:normal;overflow:visible}',
            'body.bs-stream .bs-sh.bs-sh--desktop .bs-sh__meta>span{white-space:nowrap;display:inline-block}',
            // режим «афиша» (фокус на кнопках, вкладках, после Esc / прокрутки наверх) — та же раскладка, что у «рядов»: правила ТВ
            // для афиши (15-topnav.js: логотип справа на кадре, right:calc(40.2em - 95vw); название над текстом, absolute bottom:100%)
            // здесь не отменялись — логотип уезжал на арт (x≈710–1000 при 1280), название 36 px вставало под вкладки (проверка 2026-12-18)
            'body.bs-stream .bs-sh.bs-sh--desktop .bs-sh--bill .bs-sh__info .bs-sh__logo{left:auto!important;right:auto!important;margin-top:0!important;height:5em!important;width:auto;-webkit-box-pack:start;-webkit-justify-content:flex-start;justify-content:flex-start}',
            'body.bs-stream .bs-sh.bs-sh--desktop .bs-sh--bill .bs-sh__info .bs-sh__logo:before{display:none}',
            'body.bs-stream .bs-sh.bs-sh--desktop .bs-sh--bill .bs-sh__info .bs-sh__meta .bs-sh__mname{position:static;bottom:auto;margin-bottom:0;max-width:18em;padding:.14em .75em;border:.1em solid rgba(243,245,250,.6)!important;background:rgba(243,245,250,.1);font-size:1em;font-weight:700;line-height:1.2}',
            'body.bs-stream .bs-sh.bs-sh--desktop>.bs-tabs{position:sticky;top:0;left:auto;right:auto;margin:0;padding:12px 2.4em;background:linear-gradient(180deg,rgba(11,19,38,.85) 0%,rgba(11,19,38,.5) 60%,rgba(11,19,38,0) 100%);opacity:1;visibility:hidden;pointer-events:none}',
            'body.bs-stream .bs-sh.bs-sh--desktop.bs-desktop-up>.bs-tabs{visibility:visible;pointer-events:auto}',
            // прокрутка вниз (bs-desktop-compact): полоса фильтров непрозрачная, как и шапка; наверху арт проходит под ней
            'body.bs-stream.bs-desktop-compact .bs-sh.bs-sh--desktop>.bs-tabs{top:-24px;background:#0B1326}',
            'body.bs-stream .bs-sh.bs-sh--desktop>.scroll{height:auto!important;overflow:visible;transform:none!important;-webkit-transform:none!important;transition:none}',
            'body.bs-stream .bs-sh.bs-sh--desktop>.scroll>.scroll__content{height:auto!important;overflow:visible}',
            'body.bs-stream .bs-sh.bs-sh--desktop>.scroll>.scroll__content>.scroll__body{height:auto!important;transform:none!important;-webkit-transform:none!important;will-change:auto}',
            'body.bs-stream .bs-sh.bs-sh--desktop>.scroll:after{display:none}',
            // ПК и телефон (прокрутка окна, а не ядра): ряд ядра и каждая его карточка — свои слои (will-change:transform). Картинки,
            // пришедшие из памяти браузера, пока ряд под краем окна, Chrome в этих слоях не перерисовывал: «Новинки», «Топ 10
            // сериалов» оставались заглушками при загруженных картинках, пока что-то не перерисует ряд (визуальный проход
            // 2026-12-18; Chromium: без обоих слоёв картинки видны сразу, 4 прогона из 4; без одного из них — нет). Сдвиг ряда и рост
            // карточки — тот же transform, слой на время перехода Chrome даёт сам. ТВ (прокрутка ядра, классы не ставятся) не трогаем
            'body.bs-stream .bs-sh.bs-sh--desktop .items-line .scroll__body,body.bs-stream .bs-sh.bs-sh--touch .items-line .scroll__body,' +
                'body.bs-stream .bs-sh.bs-sh--desktop .card,body.bs-stream .bs-sh.bs-sh--touch .card{will-change:auto}',
            // арт hero на ПК прокручивается вместе с рядами: без затухания его низ (667 px) — резкая линия под «Топ 10».
            // Короче и прозрачный к низу: полностью виден до середины окна, исчезает к ~3/4 (владелец 2026-12-18)
            'body.bs-stream .bs-sh.bs-sh--desktop>.bs-sh__ground{-webkit-mask-image:linear-gradient(180deg,#fff 0,#fff 48%,transparent 74%);mask-image:linear-gradient(180deg,#fff 0,#fff 48%,transparent 74%)}',
            // зимний слой (src/bsseason.js) здесь тоже высотой с арт и едет с рядами: его дымка в нижних 16% обрывалась светлой полосой под «Топ 10» — гасим тем же затуханием
            'body.bs-stream .bs-sh.bs-sh--desktop>.bs-ssn{-webkit-mask-image:linear-gradient(180deg,#fff 0,#fff 48%,transparent 74%);mask-image:linear-gradient(180deg,#fff 0,#fff 48%,transparent 74%)}',
            // ряд постеров (2:3) на ПК — не выше трети окна: в «Новом году» первый ряд — постеры ширины ядра (291 px при 1920, 436 px
            // в высоту), их низ с рейтингом уходил за край окна (визуальная проверка 2026-12-18). Кадры 16:9 и «Топ 10» не трогаем
            'body.bs-stream .bs-sh.bs-sh--desktop .items-line .card:not(.card--wide):not(.bs-st-card){max-width:24vh}',
            '@media (min-width:1025px) and (hover:hover) and (pointer:fine){' +
                /* низ шапки .85 = верх полосы фильтров: один градиент без шва на 88 px */
                // шапка ПК — на всех экранах меню (bs-tn-pc, 15-topnav.js topMode), не только на главной: на «Фильмах» / «Сериалах» /
                // «Мультиках» / «Турецких» была шапка ТВ (9em, 205 px при 1920) и шрифт 31 px вместо 18 px (проверка 2026-12-18).
                // Поле слева — 2.4em шрифта экрана (поле .bs-tn, не строки с её 18 px): S встаёт по краю рядов и афиши (55 px при
                // 1920, 36 px при 1280; было 43 и 94)
                'body.bs-stream-top.bs-tn-on.bs-tn-pc .bs-tn{height:88px;padding:0 2.4em;box-sizing:border-box;background:linear-gradient(180deg,rgba(11,19,38,.92) 0%,rgba(11,19,38,.85) 100%);opacity:1;transform:none;-webkit-transform:none}' +
                'body.bs-stream-top.bs-tn-on.bs-tn-pc .bs-tn__row{padding:20px 0;font-size:18px}' +
                'body.bs-stream-top.bs-tn-on.bs-tn-pc.bs-desktop-compact .bs-tn{height:64px;background:#0B1326}' +
                'body.bs-stream-top.bs-tn-on.bs-tn-pc.bs-desktop-compact .bs-tn__row{padding:10px 0}' +
                // экран раздела из меню: ряды — от низа шапки 88 px (место 4.7em считалось от шапки ТВ). Шапка здесь сплошная —
                // ряды под ней не просвечивают (как в компактной шапке главной)
                'body.bs-stream-top.bs-tn-on.bs-tn-pc:not(.bs-desktop-home) .bs-tn{background:#0B1326}' +
                'html body.bs-stream-top.bs-tn-on.bs-tn-pc.bs-tn-sec .activity--active .activity__body:before{height:88px}' +
            '}',
            /* полоса просмотра, дата выхода */
            // прогресс — солнце на тёмной полосе по низу кадра (design2)
            '.bs-sp{position:absolute;left:0;right:0;bottom:0;height:.32em;border-radius:0 0 ' + CARD_R + ' ' + CARD_R + ';background:' + NA('.75') + ';z-index:3;overflow:hidden}',
            '.bs-sp>div{height:100%;background:' + SUN + '}',
            // подписи Lampa и плагинов на карточке — внутри кадра и не на рейтинге / названии: «TV» и «4K» вверху слева
            // (есть обе — вторая строкой ниже, issue #28); «Через 4 дн.» / «Завтра» (Skaz) — у постера над рейтингом, у кадра 16:9 вверху справа
            // и не мельче 28 px на 1920 (в ядре .8 em = 18 px — тестер 2.4.22); поля меньше — плашка не разрастается
            '.bs-sh .card__type,body.bs-stream-list .activity--active .card__type{left:.4em;top:.45em}',
            '.bs-sh .card__type,.bs-sh .card .card__quality,body.bs-stream-list .activity--active .card__type,body.bs-stream-list .activity--active .card__quality{font-size:1.25em;line-height:1.15;padding:.12em .35em}',
            // плашка ядра «card-watched» (тёмный блок «Эп…» поверх кадра карточки в фокусе, в кадре 16:9 обрезан) — в «Стриме»
            // не показываем: просмотр — полоса внизу кадра и строка афиши (тестер 2.4.22)
            'body.bs-stream .card .card-watched{display:none!important}',
            // .card в селекторе — сильнее .card .card__quality{bottom:2em} из bs.css при любом порядке загрузки (фото владельца 2026-12-13:
            // top + bottom растягивали «4K» в огромный жёлтый блок)
            '.bs-sh .card .card__quality{left:.4em;top:.45em;bottom:auto}',
            // issue #28 (Telegram 2026-12-23): «Фильм» / «Сериал» / «Мульт» от плагинов подписей — и у фильмов, со «4K» в одном
            // углу. Прежний сдвиг «4K» вправо (left:2.6em у .card--tv) годился только для «TV» ядра. Теперь: есть обе плашки —
            // вторая по порядку в DOM встаёт строкой ниже (top = .45 + высота плашки 1.15 + 2 × .12 + зазор .21 = 2.05 своих em),
            // по ширине слова ничего не считаем; подписи, добавленные плагином позже, — тоже (CSS, без JS на карточку)
            '.bs-sh .card .card__type~.card__quality,.bs-sh .card .card__quality~.card__type{left:.4em;top:2.05em;bottom:auto}',
            // «Сегодня» / «Через 3 дн.»: у ядра ~.72em — 14,8 px при 1920 (аудит B 2026-12-14); 1.39em от карточки — ≥ 28 / 19 px при «маленьком»
            '.bs-sh .card__badge--next-episode{font-size:1.39em;bottom:1.76em;left:.21em;right:auto;top:auto;-webkit-transform:none;transform:none;max-width:-webkit-calc(100% - .42em);max-width:calc(100% - .42em);box-sizing:border-box;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
            // у кадра 16:9 — справа под строкой «TV» / «4K» (низ строки ≈ 2.2em карточки): крупная плашка вверху наезжала на «4K»
            '.bs-sh .card--wide .card__badge--next-episode{top:1.73em;right:.23em;left:auto;bottom:auto}',
            '.bs-ssoon{position:absolute;left:.5em;top:.5em;z-index:3;background:' + NA('.78') + ';color:' + SCR + ';padding:.25em .6em;border-radius:.25em;font-weight:700;font-size:.9em}',

            /* карточка фильма: первый экран — кадр, сведения, кнопки, внизу «Похожее»; «Подробно» Lampa и ряды — ниже */
            'body.bs-stream .bs-sf .full-start-new__left,body.bs-stream .bs-sf .full-start-new__head,body.bs-stream .bs-sf .full-start-new__tagline,body.bs-stream .bs-sf .full-start-new__rate-line,body.bs-stream .bs-sf .full-start-new__details,body.bs-stream .bs-sf .full-start-new__reactions{display:none}',
            // первый экран — на всю высоту (сначала em для старых движков без vh), кадр на весь экран; сведения, кнопки и
            // «Похожее» — одним блоком у низа, «Похожее» сразу под кнопками: свободное место — сверху, на кадре, а не пустая
            // полоса между кнопками и рядом (владелец 2026-12-03, фото с ТВ: «Агенты Щ.И.Т.», «Разведка»)
            'body.bs-stream .bs-sf .full-start-new{position:relative;box-sizing:border-box;padding-bottom:1.4em;min-height:44em;min-height:-webkit-calc(100vh - 2.6em);min-height:calc(100vh - 2.6em);' +
                flex + ';-webkit-box-orient:vertical;-webkit-flex-direction:column;flex-direction:column;-webkit-box-pack:end;-webkit-justify-content:flex-end;justify-content:flex-end}',
            'body.bs-stream .bs-sf .full-start-new>*{-webkit-flex-shrink:0;flex-shrink:0}',
            'body.bs-stream .bs-sf .full-start-new__body{padding-left:2.4em}',
            'body.bs-stream .bs-sf .full-start-new__right{padding-top:2em;text-shadow:0 .06em .5em rgba(0,0,0,.7)}',
            '.bs-sf__info{max-width:40em}',
            // «Главная» наверху карточки (владелец 2026-12-28; 40-card.js homeBtn): «таблетка» над плашками «Фильм / 4K», у края
            // текста (5 % на ТВ); в DOM она в конце колонки (первый .selector ядро фокусирует само), наверх её ставит absolute,
            // место над плашками — верхнее поле карточки и padding колонки (кнопка 3em и зазор). Шрифт 1.25em — 28,6 px при 1920 / 19 при 1280, как кнопки; рост в фокусе —
            // вправо (transform-origin слева), заливка и кольцо 4 px — focusFill ниже, как у кнопок
            // кнопка — в верхнем поле карточки (padding-top 5vh у .full-start-new, край безопасной зоны), колонке остаётся добавить
            // только то, что ниже поля (ревью: с полными 3.5em «Похожее» уходило за низ экрана при длинном названии)
            'body.bs-stream .bs-sf.bs-sf--home .full-start-new__right{position:relative;padding-top:3.5em;padding-top:-webkit-calc(3.5em - 5vh);padding-top:calc(3.5em - 5vh)}',
            'body.bs-stream .bs-sf.bs-sf--home.bs-sf--no-art .full-start-new__right{padding-top:3.5em}',
            'body.bs-stream .bs-sf.bs-sf--no-art .bs-sf-home{top:0}',
            'body.bs-stream .bs-sf .bs-sf-home{position:absolute;left:0;top:-5vh;' + row + ';height:2.4em;padding:0 1.1em 0 .9em;border-radius:' + PILL + ';border:0;' +
                'font-weight:700;font-size:1.25em;line-height:1;text-shadow:none;box-shadow:none;box-sizing:border-box;white-space:nowrap;' + tr('transform-origin', '0 50%') + '}',
            // цвет — простым классом: в фокусе его меняет focusFill (.bs-sf-home.focus), правило сильнее его перебило бы
            '.bs-sf-home{background:' + BTN + ';color:' + BTX + '}',
            '.bs-sf-home svg{width:1.2em;height:1.2em;-webkit-flex-shrink:0;flex-shrink:0}',
            '.bs-sf-home span{margin-left:.5em}',
            // название — всегда текстом, крупно и жирно, не больше двух строк с многоточием; размер задан с первого кадра
            // (владелец 2026-12-28: логотип-картинка «шатал» название — убран; картинки ядра и плагинов в названии спрятаны)
            'body.bs-stream .bs-sf .full-start-new__title{font-size:4.2em;font-weight:800;line-height:1.08;letter-spacing:-.01em;margin-bottom:.1em;max-width:10em;color:#fff;' +
                clamp(2) + ';text-shadow:0 .03em .08em rgba(0,0,0,.85),0 0 .4em rgba(0,0,0,.55)}',
            'body.bs-stream .bs-sf .full-start-new__title img{display:none!important}',
            // design2: строка сведений — отступами, без точек; «Сериал», «4K», «16+» — обведённые плашки над названием
            '.bs-sf__meta{margin-top:.8em;color:' + FOG + ';font-size:1.39em}',
            '.bs-sf__meta span{margin-right:1em;display:inline-block;vertical-align:middle}',
            '.bs-sf__match{color:' + SCR + ';font-weight:700}',
            '.bs-sf__tags{margin-bottom:.6em}',
            '.bs-sf__box{display:inline-block;vertical-align:middle;margin-right:.5em;border:.08em solid #5A6A96;padding:.1em .45em;border-radius:.2em;font-size:1.39em;font-weight:700;line-height:1.3;color:' + SCR + '}',
            // шрифты карточки по правилу 25: текст ≥ 28 px при 1920 (≥ 19 при 1280), мелкое ≥ 24 (тестировщик 2026-12-03)
            '.bs-sf__descr{margin-top:.7em;color:' + SCR + ';font-size:1.39em;line-height:1.5;' + clamp(3) + '}',
            '.bs-sf__more{margin-top:.7em;color:#BCBCBC;line-height:1.6;font-size:1em}',
            '.bs-sf__more>div{' + clamp(1) + '}',
            // описание уже в шапке карточки — в «Подробно» Lampa не повторяем (остальные сведения там остаются)
            'body.bs-stream .bs-sf .full-descr__text{display:none}',
            'body.bs-stream .bs-sf .full-start-new__buttons{' + flex + ';-webkit-flex-wrap:wrap;flex-wrap:wrap;margin-top:1.2em}',
            'body.bs-stream .bs-sf .full-start-new__buttons>*{-webkit-box-ordinal-group:9;-webkit-order:8;order:8}',
            'body.bs-stream .bs-sf .full-start-new__buttons>.button--priority,body.bs-stream .bs-sf .full-start-new__buttons>.bs-watch{-webkit-box-ordinal-group:1;-webkit-order:0;order:0}',
            'body.bs-stream .bs-sf .full-start-new__buttons>.bs-sf-eps{-webkit-box-ordinal-group:2;-webkit-order:1;order:1}',
            'body.bs-stream .bs-sf .full-start-new__buttons>.bs-sf-trailer{-webkit-box-ordinal-group:3;-webkit-order:2;order:2}',
            'body.bs-stream .bs-sf .full-start-new__buttons>.button--play{-webkit-box-ordinal-group:4;-webkit-order:3;order:3}',
            // значок закладки закрашен только у карточки из «Моего списка» (класс ставит bookMark; ядро красит при любой отметке)
            'body.bs-stream .bs-sf .button--book.bs-book path{fill:transparent}',
            'body.bs-stream .bs-sf .button--book.bs-book-on path{fill:currentColor}',
            'body.bs-stream .bs-sf .full-start-new__buttons>.button--book,body.bs-stream .bs-sf .full-start-new__buttons>.bs-sf-book{-webkit-box-ordinal-group:5;-webkit-order:4;order:4}',
            // своя «В список» есть — родная закладка спрятана (её меню «Избранное» — пункт «⋯»), тестер 2.4.22 №17
            'body.bs-stream .bs-sf .full-start-new__buttons>.button--book.bs-book--own{display:none!important}',
            'body.bs-stream .bs-sf .full-start-new__buttons>.bs-sf-like{-webkit-box-ordinal-group:6;-webkit-order:5;order:5}',
            // «Реакции» и «Подписаться» — в меню «⋯» (optionsMenu); на карточке только «Избранное», «Нравится», «⋯»
            'body.bs-stream .bs-sf .full-start-new__buttons>.button--reaction,body.bs-stream .bs-sf .full-start-new__buttons>.button--subscribe{display:none!important}',
            // кнопки как в макете: 52 px при 1280×720 (3,4em от размера Lampa: ширина экрана / 84)
            // design2: 84 px при 1920 (2,95em от 1,25em: ширина / 84 × 1,25), текст 28,6 px при 1920 / 19 при 1280 (правило 25);
            // отступ .95em — кольцо фокуса (4 + 4 px при 1280, 6,6 + 6,6 при 1920) не ближе 8 px к соседней кнопке
            'body.bs-stream .bs-sf .full-start__button,.bs-sf-btn{' + row + ';height:2.95em;padding:0 1.2em;margin:0 1.5em .95em 0;border-radius:' + PILL + ';border:0;background:' + BTN + ';color:' + BTX + ';font-weight:700;font-size:1.25em;box-shadow:none;text-shadow:none;box-sizing:border-box}',
            '.bs-sf-btn svg{width:1.3em;height:1.3em}',
            '.bs-sf-btn span{margin-left:.55em}',
            'body.bs-stream .bs-sf .full-start__button.bs-watch,body.bs-stream .bs-sf .full-start__button.button--priority{font-weight:800}',
            // Вид D: в фокусе светлая «таблетка» с внутренней кромкой, рост 1.1 (focusFill ниже). Отступ 1.5em: выросшая кнопка
            // не ближе 8 px к соседней и при 1280, и при 1920 (browser-smoke --card-buttons-only). Главная кнопка — первая в ряду:
            // растёт от левого края (не выходит за край текста), поэтому отступ после неё больше — на её рост вправо
            'body.bs-stream .bs-sf .full-start-new__buttons>.bs-sf-play,body.bs-stream .bs-sf .full-start-new__buttons>.bs-watch,body.bs-stream .bs-sf .full-start-new__buttons>.button--priority,.bs-sf__chip{' + tr('transform-origin', '0 50%') + '}',
            'body.bs-stream .bs-sf .full-start-new__buttons>.bs-sf-play{margin-right:2.9em}',
            'body.bs-stream .bs-sf .full-start-new__buttons>.bs-watch,body.bs-stream .bs-sf .full-start-new__buttons>.button--priority{margin-right:2em}',
            // сериал (задача 12): главная кнопка «Смотреть / Продолжить · N сезон, M серия»; «Смотреть» Sunic Apps и «Источник и
            // озвучка» ядра спрятаны — их место заняли наша кнопка и строка источника под кнопками
            'body.bs-stream .bs-sf.bs-sf--tv .full-start-new__buttons>.bs-watch,body.bs-stream .bs-sf.bs-sf--tv .full-start-new__buttons>.button--play{display:none!important}',
            // и у фильма со своей главной кнопкой (bs-sf--play): «Источник и озвучка» теперь строкой источника под кнопкой
            'body.bs-stream .bs-sf.bs-sf--play .full-start-new__buttons>.bs-watch,body.bs-stream .bs-sf.bs-sf--play .full-start-new__buttons>.button--play{display:none!important}',
            'body.bs-stream .bs-sf .full-start-new__buttons>.bs-sf-play{-webkit-box-ordinal-group:1;-webkit-order:0;order:0;font-weight:800}',
            // «Хронология» (bschrono.js ставит её первой, после «Смотреть» bsmenu) — после своей главной кнопки, а не перед ней
            'body.bs-stream .bs-sf.bs-sf--play .full-start-new__buttons>.bs-chrono-btn{-webkit-box-ordinal-group:2;-webkit-order:1;order:1}',
            '.bs-sf-play svg,.bs-sf-eps svg{width:1.45em;height:1.45em}',
            '.bs-sf-play__t{margin-left:.55em;white-space:nowrap}',
            '.bs-sf-play__s{margin-left:.6em;font-weight:400;color:' + FOG + ';white-space:nowrap;' + trans(STEP) + '}',
            '.bs-sf-play.focus .bs-sf-play__s{color:' + INK + ';' + trans(STEP_IN) + '}',
            'body.bs-stream-lite .bs-sf-play__s{' + tr('transition', 'none') + '}',
            '.bs-sf__play{margin-top:.1em}',
            '.bs-sf__bar{width:22em;max-width:100%;height:.3em;border-radius:.15em;background:' + EVE + ';overflow:hidden;margin-bottom:.6em}',
            '.bs-sf__bar>div{height:100%;background:' + SUN + '}',
            '.bs-sf__left{color:' + FOG + ';font-size:1.39em;margin-bottom:.6em}',
            '.bs-sf__chip{display:inline-block;font-size:1.39em;line-height:1;padding:.7em 1.2em;border:0;border-radius:' + PILL + ';background:' + BTN + ';color:' + BTX + ';text-shadow:none;margin-bottom:.6em}',
            'body.bs-stream .bs-sf .full-start__button.button--play>span{display:none}',
            'body.bs-stream .bs-sf .full-start__button.button--play:after{content:"Источник и озвучка";margin-left:.55em}',
            'body.bs-stream .bs-sf .full-start__button.button--book>span,body.bs-stream .bs-sf .full-start__button.button--reaction>span,body.bs-stream .bs-sf .full-start__button.button--subscribe>span{display:none}',
            'body.bs-stream .bs-sf .full-start__button.button--book,body.bs-stream .bs-sf .full-start__button.button--reaction,body.bs-stream .bs-sf .full-start__button.button--options,body.bs-stream .bs-sf .full-start__button.button--subscribe,.bs-sf-btn--round{width:2.95em;padding:0;border-radius:50%;border:0;-webkit-box-pack:center;-webkit-justify-content:center;justify-content:center}',
            // главная кнопка всегда с подписью «Смотреть» (Lampa прячет подписи кнопок без фокуса — оставался один значок Z / Skaz)
            // («Смотреть» Sunic Apps — bs-watch; кнопку, которую человек закрепил первой в Lampa — button--priority без bs-watch,
            // например «Торренты», — не переименовываем: её подпись видна всегда)
            'body.bs-stream .bs-sf .full-start__button.bs-watch>span{display:none}',
            'body.bs-stream .bs-sf .full-start__button.bs-watch:after{content:"Смотреть";margin-left:.55em;white-space:nowrap}',
            'body.bs-stream .bs-sf .full-start__button.button--priority:not(.bs-watch)>span{display:inline;margin-left:.55em;white-space:nowrap}',
            // Меню выбора Lampa (Lampa.Select: «⋯», «Источник», «Озвучка», «Качество», сортировка, фильтр) — в стиле «Стрима»:
            // тёмная скруглённая панель справа с мягкой тенью, крупные строки (читаются с 3 м), фокус — белая плашка и чёрный текст
            // (не одним оттенком серого, как у ядра: tvOS HIG https://developer.apple.com/design/human-interface-guidelines/focus-and-selection),
            // выбранное — галочка цветом текста (на белой плашке не пропадает), чекбоксы и заголовки разделов в том же виде.
            // Только оформление: разметка и пульт ядра не тронуты. В «Настройках» (body.settings--open) остаётся вид Lampa.
            // Движение — только transform и opacity (ядро двигает панель transform 0.2 с; затемнение — opacity), без blur и теней,
            // что анимируются: слабым ТВ тяжело. Мышь и касание: ядро ставит .focus и при наведении, отдельный .hover — тоже.
            // Настройки Lampa в «Стриме» (аудит дизайна 20): разметка, порядок и пульт — ядра (наши пункты — только в «Sunic Apps»),
            // меняем лишь читаемость: панель — сумерки, текст — экран; пояснения не прозрачные (у ядра opacity .5 и 1em —
            // ~23 px при 1920), а туман 1.3em (≥ 28 px при 1920, ≥ 19 px при 1280); в фокусе — цвет текста плашки (белая у
            // «стекла» — тёмный текст). Фокус без «стекла» — вечер вместо серого #353535 ядра.
            'body.bs-stream .settings__content{background:' + DUSK + ';color:' + SCR + '}',
            // список настроек ядро делает высотой во всё окно, хотя он начинается под заголовком «Настройки» (ядро вычитает высоту
            // своей шапки, а в «Стриме» она спрятана): последний пункт («Обновление») уходил за нижний край на 26–39 px
            // (тестер 2.4.68). Запас внизу списка — на высоту заголовка и поля: пункт в фокусе виден целиком
            'body.bs-stream .settings__body .scroll__body{padding-bottom:6em}',
            'body.bs-stream .settings-param__descr{opacity:1;color:' + FOG + ';font-size:1.39em;line-height:1.35;margin-top:.5em}',
            'body.bs-stream .settings-param.focus .settings-param__descr,body.bs-stream .settings-folder.focus .settings-param__descr{color:inherit}',
            'body.bs-stream:not(.glass--style) .settings-param.focus,body.bs-stream:not(.glass--style) .settings-folder.focus{background-color:' + EVE + '}',
            // кольцо фокуса (правило 25, аудит B 2026-12-14: одна заливка «вечер» на «сумерках» — 1.3 : 1): 4 px «экран» внутри
            // края строки (у «стекла» фокус — белая плашка, ей кольцо не нужно) — и при 1280 не тоньше 4 px, контраст к «вечеру» и «сумеркам» > 10 : 1; без размеров и движения
            'body.bs-stream:not(.glass--style) .settings-param.focus,body.bs-stream:not(.glass--style) .settings-folder.focus{box-shadow:inset 0 0 0 4px ' + SCR + '}',
            // панель настроек — у правого края экрана: строка во всю её ширину, правая сторона кольца — на 1918 из 1920 (за безопасной
            // зоной, визуальный проход 2026-12-18). Строки — с полем справа и скруглением: кольцо целиком внутри
            'body.bs-stream .settings__body .settings-folder,body.bs-stream .settings__body .settings-param{margin-right:1.2em;border-radius:.6em}',
            SB + '.selectbox__content{background:' + DUSK + ';border-radius:.9em 0 0 .9em;box-shadow:-.4em 0 2.4em rgba(0,0,0,.55)}',
            '@media screen and (max-width:480px){' + SB + '.selectbox__content{border-radius:1.4em 1.4em 0 0}}',
            SB + '.selectbox__layer{background:' + NA('.6') + ';-webkit-animation:bs-sb-fade .2s;animation:bs-sb-fade .2s}',
            '@-webkit-keyframes bs-sb-fade{from{opacity:0}to{opacity:1}}@keyframes bs-sb-fade{from{opacity:0}to{opacity:1}}',
            SB + '.selectbox__head{padding:1.4em 1.8em .5em}',
            SB + '.selectbox__title{font-size:1.9em;font-weight:800;color:' + SCR + '}',
            // запас внизу: последний пункт (у «Года» — «1990-е и раньше») доезжает до экрана целиком (11d); сверху и между
            // пунктами — место под кольцо фокуса (design2: зазор и солнце, как у кнопок карточки — задача 17)
            SB + '.selectbox__body .scroll__body{padding-top:.5em;padding-bottom:2.4em}',
            // Фильтры турецкой сетки: заголовок стоит над прокруткой, последний пункт доезжает выше нижнего поля ТВ.
            '@media screen and (min-width:768px){' + TK + 'head{padding-top:5vh}' +
                TK + 'body{height:auto!important;min-height:0;overflow:hidden}' +
                TK + 'body .scroll__content{padding:5vh 0}' +
                TK + 'body .scroll__body{padding:0 0 .75em}}',
            SB + '.selectbox-item{margin:.3em 5.2em .3em 1em;padding:.95em 1.1em;border-radius:' + CARD_R + ';color:' + SCR + '}',
            SB + '.selectbox-item__title{font-size:1.45em;font-weight:600;line-height:1.3}',
            SB + '.selectbox-item__subtitle{margin-top:.25em;font-size:1.25em;color:' + FOG + ';' + trans(STEP) + '}',
            SB + '.selectbox-item.focus,' + SB + '.selectbox-item.hover{background:transparent;color:' + NIGHT + '}',
            SB + '.selectbox-item.focus .selectbox-item__subtitle,' + SB + '.selectbox-item.hover .selectbox-item__subtitle{color:' + INK + '}',
            SB + '.selectbox-item__icon svg{color:inherit}',
            SB + '.selectbox-item.selected:not(.nomark),' + SB + '.selectbox-item.picked{padding-right:3.4em}',
            SB + '.selectbox-item.selected:not(.nomark)::after,' + SB + '.selectbox-item.picked::after{right:1.5em;border-color:currentColor}',
            SB + '.selectbox-item--checkbox{padding-right:3.4em}',
            SB + '.selectbox-item__checkbox{top:50%;right:1.2em;margin-top:-.7em;border-color:' + FOG + '}',
            SB + '.selectbox-item--checked .selectbox-item__checkbox{border-color:currentColor}',
            SB + '.selectbox-item--checked .selectbox-item__checkbox::after{border-color:currentColor}',
            SB + '.selectbox .settings-param-title{padding:1.1em 1.8em .3em}',
            SB + '.selectbox .settings-param-title>span{font-size:1.25em;font-weight:700;color:' + FOG + '}',
            // Кнопки карточки (владелец 2026-12-02: «Избранное» тёмное, значка не видно). Одна схема на все кнопки — свои, ядра
            // и плагинов (.full-start__button, любые .button--* / .view--*): без фокуса полупрозрачная тёмная плашка и БЕЛЫЕ значок
            // и подпись, в фокусе БЕЛАЯ плашка и ЧЁРНЫЕ значок и подпись; значки рисуются цветом текста (currentColor).
            // Круглая рамка не перебивает фон фокуса (раньше правило круглых кнопок шло позже фокуса и красило «Избранное»,
            // «Реакции», «⋯» тёмным и в фокусе). Контраст значка и подписи не меньше 4.5:1 в любом состоянии: WCAG 2.1
            // https://www.w3.org/TR/WCAG21/#contrast-minimum и https://www.w3.org/TR/WCAG21/#non-text-contrast; фокус не одним
            // цветом, а сменой плашки и кольцом: https://www.w3.org/TR/WCAG21/#focus-visible, tvOS HIG
            // https://developer.apple.com/design/human-interface-guidelines/focus-and-selection
            // (вид D: рамки у кнопок нет — белая заливка и рост)
            'body.bs-stream .bs-sf .full-start__button svg,.bs-sf-btn svg{color:inherit}',
            // жёстко заданные цвета значков плагинов (fill/stroke в разметке): тёмный на тёмной плашке и белый на белой не видны —
            // перекрашиваем только такие значения (цветные логотипы и главную кнопку не трогаем)
            // (вид B: главная кнопка без фокуса тоже серая — правило и для неё)
            hard(HARD_DARK, ':not(.focus)', '#fff'),
            hard(HARD_LIGHT, '.focus', '#000'),
            // включено («Избранное», «Нравится»): значок закрашен, у «Нравится» ещё и точка цвета акцента — и без фокуса, и в фокусе
            '.bs-sf-btn--on{position:relative}',
            '.bs-sf-btn--on svg path{fill:currentColor}',
            '.bs-sf-btn--on.bs-sf-book svg path{fill:none}',                                // «В списке» — галочка линией, как на афише
            '.bs-sf-btn--on:after{content:"";position:absolute;top:-.05em;right:-.05em;width:.6em;height:.6em;border-radius:50%;background:' + A + ';border:.1em solid ' + SCR + ';box-sizing:border-box}',
            'body.bs-stream .bs-sf .full-start__button svg,body.bs-stream .bs-sf .full-start__button img{width:1.3em;height:1.3em;margin:0;-webkit-flex-shrink:0;flex-shrink:0}',
            'body.bs-stream .bs-sf .full-start__button>span{margin-left:.55em}',
            // «Похожее»: ряд кадров 16:9 сразу под кнопками (220×124 при 1280×720)
            // запас слева и сверху — под кольцо фокуса и рост плитки (обрезка ряда — overflow:hidden)
            '.bs-sf__sim{position:relative;margin:.3em 0 0 .95em;overflow:hidden;padding:.8em 0 1em 1.2em}',
            '.bs-sf__simtitle{font-size:1.5em;font-weight:800;margin-bottom:.5em;color:' + SCR + '}',
            '.bs-sf__simrow{white-space:nowrap;' + tr('transition', 'transform .26s cubic-bezier(.25,.1,.25,1)') + '}',
            // без overflow:hidden у плитки: кольцо фокуса — слой ::before снаружи (focusRing), затемнение — по скруглению
            '.bs-sf__tile{display:inline-block;vertical-align:top;position:relative;width:14.4em;height:8.1em;margin-right:2.3em;border-radius:' + CARD_R + ';background:' + DUSK + ' center/cover no-repeat;white-space:normal}',
            '.bs-sf__tile:first-child{' + tr('transform-origin', '0 50%') + '}',
            '.bs-sf__tile:after{content:"";position:absolute;left:0;right:0;bottom:0;height:80%;border-radius:0 0 ' + CARD_R + ' ' + CARD_R + ';' + grad('0deg', 'bottom', NA('.95') + ' 0%,' + NA('.85') + ' 45%,' + NA(0) + ' 100%') + '}',
            '.bs-sf__tilename{position:absolute;left:.6em;right:.6em;bottom:.5em;z-index:1;font-weight:700;font-size:1.39em;line-height:1.2;text-shadow:0 .06em .3em rgba(0,0,0,.8);' + clamp(2) + '}',
            // (рост и рамка плитки в фокусе — focusCard ниже)
            // кадр — на весь экран, под полосой слева и до низа (у Lampa он сдвинут вправо на 8em и поднят на 6em);
            // ниже первого экрана (прокрутка) ядро ставит .dim — кадр тусклее, ряды на тёмном
            'body.bs-stream .bs-sf .full-start__background{left:-5em;top:0;width:-webkit-calc(100% + 5em);width:calc(100% + 5em);height:100%;max-width:none;object-fit:cover;object-position:50% 20%;opacity:1!important;' + tr('mask-image', 'none') + ';' + tr('transition', 'opacity .4s') + '}',
            'body.bs-stream .bs-sf .full-start__background.dim{opacity:.25!important}',
            // затемнение слева и снизу (как в макете): текст и «Похожее» — на тёмном даже на светлом кадре
            'body.bs-stream .bs-sf:after{content:"";position:absolute;left:-5em;top:0;right:0;bottom:0;z-index:-1;pointer-events:none;' +
                'background:-webkit-linear-gradient(bottom,' + NIGHT + ' 0%,' + NA('.92') + ' 22%,' + NA('.5') + ' 38%,' + NA(0) + ' 55%),-webkit-linear-gradient(left,' + NIGHT + ' 0%,' + NA('.92') + ' 35%,' + NA('.55') + ' 58%,' + NA('.2') + ' 78%,' + NA('.1') + ' 100%);' +
                'background:linear-gradient(0deg,' + NIGHT + ' 0%,' + NA('.92') + ' 22%,' + NA('.5') + ' 38%,' + NA(0) + ' 55%),linear-gradient(90deg,' + NIGHT + ' 0%,' + NA('.92') + ' 35%,' + NA('.55') + ' 58%,' + NA('.2') + ' 78%,' + NA('.1') + ' 100%)}',
            // ниже первого экрана: ряды Lampa (актёры, рекомендации) — тёмные, заголовки как на главной
            'body.bs-stream .bs-sf .items-line__title{font-size:1.5em;font-weight:700;color:' + SCR + '}',
            // остатки вида ядра в «Стриме» (review-2.4.20, F4): карточки ядра, «Ещё», серии на карточке — светлая рамка с тёмным ободком, как у своих
            'body.bs-stream .card.focus .card__view:after,body.bs-stream .full-episode.focus:after,body.bs-stream .card-episode.focus .full-episode:after{border-color:' + SCR + ';box-shadow:' + HALO + '}',
            'body.bs-stream .card-more__box{background:' + BTN + ';color:' + BTX + ';border-radius:' + CARD_R + '}',
            'body.bs-stream .card-more.focus .card-more__box{background:' + SCR + ';color:' + NIGHT + '}',
            'body.bs-stream .card-more.focus .card-more__box:after{display:none}',
            'body.bs-stream .bs-sf .card .card__view{border-radius:' + CARD_R + '}',

            /* ⓘ «Подробнее»: чужие ряды плагинов на карточке спрятаны; окно — тёмное, крупный текст, фокус — белая рамка */
            'body.bs-stream .bs-sf .bs-sf-x{display:none!important}',
            'body.bs-stream .modal.bs-sfm .modal__content{background:' + DUSK + ';color:' + SCR + ';border-radius:.9em;box-shadow:0 1em 3em rgba(0,0,0,.6)}',
            'body.bs-stream .modal.bs-sfm .modal__title{font-size:2.2em;font-weight:800;color:' + SCR + '}',
            '.bs-sfm__body{padding:0 .6em 2em;font-size:1.35em;line-height:1.5}',
            '.bs-sfm__tag{color:' + FOG + ';font-style:italic;margin-bottom:.4em}',
            '.bs-sfm__h{font-size:1.15em;font-weight:800;color:' + SCR + ';margin:1em 0 .4em}',
            '.bs-sfm__blk>.bs-sfm__h{margin-top:0}',
            '.bs-sfm__blk{padding:.45em .7em;margin-left:-.7em;border-radius:' + CARD_R + '}',
            '.bs-sfm__blk.focus,.bs-sfm__blk.hover{background:' + EVE + '}',
            // сведения: промежуток между полями заметно больше межстрочного (аудит дизайна 19: было .08em — шли сплошным списком)
            '.bs-sfm__f{' + flex + ';padding:.35em 0}',
            '.bs-sfm__k{width:12em;padding-right:.6em;box-sizing:border-box;-webkit-flex-shrink:0;flex-shrink:0;color:' + FOG + '}',
            '.bs-sfm__v{min-width:0;-webkit-box-flex:1;-webkit-flex:1;flex:1;color:' + SCR + '}',
            '.bs-sfm__rev{margin-bottom:.4em;white-space:pre-line}',
            '.bs-sfm__like{display:block;margin-top:.3em;color:' + FOG + ';font-size:.85em}',
            '.bs-sfm__grid{' + flex + ';-webkit-flex-wrap:wrap;flex-wrap:wrap}',
            '.bs-sfm__t{width:8.2em;margin:0 .9em 1em 0;text-align:center;border-radius:.4em;padding:.3em 0}',
            '.bs-sfm__ph{width:6em;height:6em;margin:0 auto .4em;border-radius:50%;background:' + EVE + ' center/cover no-repeat;' + trans(MOVE) + '}',
            'body.bs-stream-lite .bs-sfm__ph{' + tr('transition', 'none') + '}',
            '.bs-sfm__c .bs-sfm__ph{width:6.6em;height:9.9em;border-radius:' + CARD_R + '}',
            '.bs-sfm__t.focus .bs-sfm__ph,.bs-sfm__t.hover .bs-sfm__ph{box-shadow:0 0 0 .22em ' + SCR + ';' + tr('transform', 'scale(1.1)') + '}',
            '.bs-sfm__n{font-size:.92em;font-weight:700;color:' + SCR + ';line-height:1.25;' + clamp(2) + '}',
            '.bs-sfm__s{font-size:.8em;color:' + FOG + ';line-height:1.25;' + clamp(2) + '}',

            /* «Фильмы», «Сериалы» с полосы (экран Lampa 'category'): без шапки, свой заголовок, тёмный фон, кадры 16:9 */
            'body.bs-stream-cat .background{opacity:0}',
            // экраны со своим заголовком (сетка «Все» / «Ещё», «Мой список», «Продолжить», источники и страницы): непрозрачная тень
            // меню (BUG-036, высотой 9em) закрывала заголовок под меню — сверху пустая полоса ~90 px (визуальный проход 2026-12-18).
            // Тень — только за строкой меню, как у bs-tn-short; у разделов из меню (bs-tn-sec) и со строкой вкладок (bs-sec-on) — как было
            'html body.bs-stream-top.bs-tn-on.bs-stream-cat:not(.bs-tn-sec):not(.bs-sec-on) .bs-tn,html body.bs-stream-top.bs-tn-on.bs-stream-list:not(.bs-sec-on) .bs-tn,' +
                'html body.bs-stream-top.bs-tn-on.bs-stream-src:not(.bs-sec-on) .bs-tn,html body.bs-stream-top.bs-tn-on.bs-stream-page:not(.bs-sec-on) .bs-tn{height:4.9em}',
            'body.bs-stream-cat .activity--active .activity__body{background:' + NIGHT + '}',
            // под заголовком — отступ и короткое затухание: название ряда, уехавшего вверх, не липнет к заголовку (тестер 2.4.22)
            'body.bs-stream-rail.bs-stream-cat .activity--active .activity__body:before{content:attr(data-bs-title);display:block;padding:1.1em 0 .4em 1.25em;font-size:2em;line-height:1;font-weight:800;color:' + SCR + '}',
            'body.bs-stream-rail.bs-stream-cat .activity--active .activity__body:after{content:"";position:absolute;left:0;right:0;top:5em;height:1.3em;z-index:2;pointer-events:none;' + grad('180deg', 'top', NIGHT + ' 0%,' + NA(0) + ' 100%') + '}',
            // «Еще» ряда — не мельче 28 px и не ближе 5% к правому краю (был 23 px у x = 1886 из 1920)
            'body.bs-stream-cat .activity--active .items-line__more{font-size:1.25em}',
            'body.bs-stream-cat .activity--active .items-line__head{padding-right:4.3em}',
            '.bs-sh--cat>.scroll>.scroll__content>.scroll__body{padding-bottom:4em}',
            'body.bs-stream-cat .activity--active .items-line__more{background:' + BTN + ';color:' + BTX + ';border-radius:' + PILL + '}',
            'body.bs-stream-cat .activity--active .items-line__more.focus{background:' + SCR + ';color:' + NIGHT + '}',
            'body.bs-stream-cat .activity--active .card__img-broken{display:none}',
            // сетка («Все» ряда «Топ 10», «Ещё»): её прокрутка у ядра высотой во всё окно, а начинается под меню и заголовком
            // (~8em) — последний ряд не доезжал: подпись карточки в фокусе резал нижний край (тестер 2.4.68). Запас внизу сетки
            'body.bs-stream-rail.bs-stream-cat .activity--active .scroll__body>.mapping--grid,body.bs-stream-rail.bs-stream-cat .activity--active .scroll__body>.category-full{padding-bottom:9em}',
            // «Еще» (category_full): карточка в фокусе (её «4K» слева) не обрезается краем экрана
            'body.bs-stream-cat .activity--active .category-full,body.bs-stream-cat .activity--active .mapping--grid{padding-left:2.6em;padding-right:4.3em;box-sizing:border-box}',
            // тестер 2.4.22: тема ×1.2 (ТВ владельца) растила карточку на соседние постеры и подписи, сетка шла до 1885 из 1920.
            // Как в «Моём списке»: рост темы здесь не нужен — свой ×1.05 у постера (вниз от верхнего края, название ниже на место
            // роста); между постерами 2em — рост и рамка ядра (.5em) не касаются соседа; справа сетка кончается у безопасной зоны
            'body.bs-stream-cat .activity--active .mapping--grid>.card,body.bs-stream-cat .activity--active .category-full>.card{padding-left:1em;padding-right:1em;box-sizing:border-box}',
            'body.bs-stream-cat .activity--active .mapping--grid .card.focus,body.bs-stream-cat .activity--active .mapping--grid .card.hover,' +
                'body.bs-stream-cat .activity--active .category-full .card.focus,body.bs-stream-cat .activity--active .category-full .card.hover{' + tr('transform', 'none') + '!important}',
            'body.bs-stream-cat .activity--active .mapping--grid .card .card__view,body.bs-stream-cat .activity--active .category-full .card .card__view{' + trans(MOVE) + ';' + tr('transform-origin', '50% 0') + '}',
            'body.bs-stream-lite.bs-stream-cat .activity--active .mapping--grid .card .card__view,body.bs-stream-lite.bs-stream-cat .activity--active .category-full .card .card__view{' + tr('transition', 'none') + '}',
            'body.bs-stream-cat .activity--active .mapping--grid .card.focus .card__view,body.bs-stream-cat .activity--active .category-full .card.focus .card__view{' + tr('transform', 'scale(1.05)') + '}',
            'body.bs-stream-cat .activity--active .mapping--grid .card__title,body.bs-stream-cat .activity--active .category-full .card__title{margin-top:1.1em}',
            // сетка («Все» топа, «Ещё»; визуальный проход 2026-12-18): «TV» и «4K» — внутри постера, как на главной (у ядра —
            // левее края, у карточки в фокусе торчали из рамки); «Сегодня» / «Через N дн.» — над рейтингом, а не на нём (телефон);
            // длинное слово в названии («Сверхъестественное») — переносом, а не обрезкой по краю
            'body.bs-stream-cat .activity--active .card__type{left:.4em;top:.45em}',
            'body.bs-stream-cat .activity--active .card__type,body.bs-stream-cat .activity--active .card .card__quality{font-size:1.25em;line-height:1.15;padding:.12em .35em}',
            'body.bs-stream-cat .activity--active .card .card__quality{left:.4em;top:.45em;bottom:auto}',
            'body.bs-stream-cat .activity--active .card .card__type~.card__quality,body.bs-stream-cat .activity--active .card .card__quality~.card__type{left:.4em;top:2.05em;bottom:auto}',
            'body.bs-stream-cat .activity--active .card__badge--next-episode{font-size:1.39em;bottom:1.76em;left:.21em;right:auto;top:auto;-webkit-transform:none;transform:none;max-width:-webkit-calc(100% - .42em);max-width:calc(100% - .42em);box-sizing:border-box;white-space:normal;line-height:1.1}',
            // весь «Топ 10»: внизу слева — номер, «Через N дн.» — вверх справа (слева «TV»)
            'body.bs-stream-cat .activity--active .bs-ta-card .card__badge--next-episode{top:.3em;right:.3em;left:auto;bottom:auto;max-width:-webkit-calc(100% - 3.4em);max-width:calc(100% - 3.4em)}',
            'body.bs-stream-cat .activity--active .mapping--grid .card__title,body.bs-stream-cat .activity--active .category-full .card__title{overflow-wrap:break-word;word-wrap:break-word;' + clamp(3) + '}',

            /* эпизоды */
            '.bs-se{' + flex + ';height:100%;color:' + SCR + ';background:' + NIGHT + '}',
            // фон панели — и в поле невидимого меню Lampa слева (~40 px): тень того же цвета влево, без блюра; размеров не меняет
            // (тестер 2.4.22 №18: полоса другого фона у левого края «Все серии» и «Источника»)
            '.bs-se__left{width:19em;-webkit-flex-shrink:0;flex-shrink:0;padding:3em 1.4em 0 2.4em;background:' + DUSK + ';box-sizing:border-box}',
            // панель до края экрана — только с меню сверху; с полосой слева (bs_stream_topnav=false) тень закрашивала её фон (тестер 2.4.23 J)
            'body.bs-stream-top .bs-se__left{box-shadow:-6em 0 0 ' + DUSK + '}',
            '.bs-se__title{font-size:1.9em;font-weight:800;line-height:1.1}',
            '.bs-se__sub{color:' + FOG + ';margin:.4em 0 1.4em;font-size:1.39em}',
            '.bs-se__season{' + tr('transform-origin', '0 50%') + ';padding:.7em 1.1em;border-radius:' + PILL + ';color:' + FOG + ';font-size:1.39em;font-weight:600;margin-bottom:.6em}',
            '.bs-se__season--on{color:' + SCR + ';font-weight:800;background:' + BTN + '}',
            '.bs-se__src{margin-top:1em;background:' + BTN + ';color:' + BTX + '}',
            // «Источник» (задача 12): строки источников — как сезоны «Все серии»; недоступные тусклые, причина справа
            // справа — место для роста строки в фокусе (1.05 от левого края): раньше она вылезала за край панели (тестер 2.4.22)
            '.bs-sx .bs-sx__left{width:46%;max-width:none;padding-right:4.2em}',
            '.bs-sx__src{' + flex + ';-webkit-box-pack:justify;-webkit-justify-content:space-between;justify-content:space-between;color:' + SCR + '}',
            // недоступный источник (Skaz без входа): тусклее обычных строк, но текст читается — FOG на NIGHT ≈ 9:1 (было opacity .5 ≈ 3:1)
            '.bs-sx__src--off{color:' + FOG + ';font-weight:400}',
            '.bs-sx__src--cur{box-shadow:inset 0 0 0 .1em ' + FOG + '}',
            '.bs-sx__state{margin-left:1em;font-weight:400;color:' + FOG + '}',
            '.bs-sx__state--ok{color:' + SCR + '}',
            '.bs-sx__src.focus .bs-sx__state{color:' + INK + '}',
            '.bs-sx__src.focus .bs-sx__state--ok{color:' + NIGHT + '}',
            '.bs-sx__vh{font-size:1.6em}',
            '.bs-sx__back{display:none}',
            '.bs-sx__pad{display:none;-webkit-flex-shrink:0;flex-shrink:0;width:100%}',
            '.bs-sx__note{margin-top:1em;color:' + FOG + ';line-height:1.5}',
            '.bs-se__hint{margin-top:1.6em;color:' + FOG + ';font-size:1.39em;line-height:1.4}',
            // «Все серии»: колонка слева — столбец по высоте экрана с полем снизу 5% (безопасная зона ТВ); сезоны сжимаются и
            // прокручиваются (seasonShow), «Источник ▾» и подсказка всегда видны (аудит дизайна №18: подсказка уходила под край
            // при 8+ сезонах). Поле справа и сверху у сезонов — под рост 1.05 строки в фокусе (overflow её иначе обрезал бы)
            '.bs-se--eps .bs-se__left{' + flex + ';-webkit-box-orient:vertical;-webkit-flex-direction:column;flex-direction:column;padding-bottom:5vh}',
            '.bs-se--eps .bs-se__left>*{-webkit-flex-shrink:0;flex-shrink:0}',
            '.bs-se--eps .bs-se__left>.bs-se__seasons{position:relative;-webkit-flex:0 1 auto;flex:0 1 auto;min-height:0;overflow:hidden;margin:-.4em -1.4em -.4em 0;padding:.4em 1.4em .4em 0}',
            '.bs-se__right{-webkit-box-flex:1;-webkit-flex-grow:1;flex-grow:1;overflow:hidden;padding:3em 5.4em 0 1.6em;position:relative}',   // справа — безопасная зона: строка в фокусе (рост 1.03 и рамка) не ближе 5% к краю
            '.bs-se__list{' + tr('transition', 'transform .25s') + '}',
            '.bs-se__ep{' + flex + ';padding:.8em;border-radius:' + CARD_R + ';margin-bottom:.4em;background:transparent}',
            '.bs-se__ep{margin-bottom:.7em}',
            '.bs-se__ep.focus{background:' + EVE + '}',
            // (серия в фокусе — карточка-строка: вечерний фон, светлая рамка и рост 1.03 — focusCard ниже; строка во всю ширину, рост 1.1 не поместился бы)
            '.bs-se__ep--soon{opacity:.6}',
            '.bs-se__num{width:2em;font-size:1.6em;font-weight:800;color:' + FOG + ';text-align:center;-webkit-flex-shrink:0;flex-shrink:0;-webkit-align-self:center;align-self:center}',
            '.bs-se__thumb{position:relative;width:12em;height:6.75em;-webkit-flex-shrink:0;flex-shrink:0;border-radius:.3em;background:' + DUSK + ' center/cover no-repeat;margin:0 1.2em 0 .6em;overflow:hidden}',
            '.bs-se__thumb--none{' + grad('135deg', '315deg', EVE + ' 0%,' + DUSK + ' 100%') + '}',
            '.bs-se__thumb svg{position:absolute;left:50%;top:50%;width:2.2em;height:2.2em;margin:-1.1em 0 0 -1.1em;color:#5A6A96}',
            '.bs-se__body{-webkit-box-flex:1;-webkit-flex-grow:1;flex-grow:1;min-width:0}',
            '.bs-se__top{' + flex + ';-webkit-box-pack:justify;-webkit-justify-content:space-between;justify-content:space-between}',
            // название серии — крупнее описания под ним (1.45 против 1.25 em: 33 и 28 px на 1920; было 26 px — мельче описания, тестер 2.4.22)
            '.bs-se__name{font-size:1.6em;font-weight:800;line-height:1.2;' + clamp(1) + '}',
            '.bs-se__dur{color:' + FOG + ';margin-left:1em;-webkit-flex-shrink:0;flex-shrink:0;font-size:1.39em}',
            '.bs-se__text{color:' + FOG + ';line-height:1.4;margin-top:.35em;font-size:1.39em;' + clamp(2) + '}',
            '.bs-se__note{margin-top:.35em;color:' + SCR + ';font-weight:700;font-size:1.39em}',
            '.bs-se__empty{color:' + FOG + ';padding:1em;font-size:1.39em}',

            /* поиск */
            '.bs-ss{' + flex + ';height:100%;color:' + SCR + ';background:' + NIGHT + ';padding:2.6em 0 0 2.4em;box-sizing:border-box}',
            '.bs-ss__kb{position:relative;width:31em;-webkit-flex-shrink:0;flex-shrink:0;margin-right:2em}',
            '.bs-ss__label{color:' + FOG + ';font-size:1.39em;margin-bottom:.45em}',
            '.bs-ss__q{height:2.4em;line-height:2.4em;padding:0 .8em;background:' + DUSK + ';border-bottom:.18em solid ' + SCR + ';font-size:1.39em;font-weight:600;margin-bottom:.8em}',
            '.bs-ss__qt{height:100%;overflow:hidden;white-space:nowrap}',
            '.bs-ss__q--empty .bs-ss__qt:before{content:"Начните вводить";color:#7D88A6;font-weight:400}',
            // ряды как на клавиатуре: клавиши одной ширины, 2-й и 3-й ряд сдвинуты; крупные буквы — читаются с 3 м;
            // фокус — белая клавиша, чуть крупнее (только transform)
            '.bs-ss__krow{white-space:nowrap;margin-bottom:.45em}',
            '.bs-ss__krow:nth-child(2){padding-left:4.1%}',
            '.bs-ss__krow:nth-child(3){padding-left:8.2%}',
            '.bs-ss__key{display:inline-block;vertical-align:top;width:7.2%;margin-right:1.1%;height:2.2em;line-height:2.2em;text-align:center;border-radius:1.1em;background:' + BTN + ';color:' + BTX + ';font-size:1.39em;font-weight:700;box-sizing:border-box}',
            // нижний ряд: слова 28 px (были 22 — тестер 2.4.22), ширина клавиши — по слову (flex): «Очистить» в пятую часть ряда не входит
            '.bs-ss__row{' + flex + ';white-space:nowrap;margin-top:.5em}',
            '.bs-ss__key--wide{display:block;width:auto;-webkit-box-flex:1;-webkit-flex:1 1 auto;flex:1 1 auto;margin-right:1%;padding:0 .35em;font-size:1.39em;font-weight:600;white-space:nowrap}',
            '.bs-ss__row .bs-ss__key--wide:last-child{margin-right:0}',
            '.bs-ss__voice{float:none;width:auto;' + row + ';-webkit-box-pack:center;-webkit-justify-content:center;justify-content:center;margin-top:.8em;height:2.6em}',
            '.bs-ss__voice svg{width:1.2em;height:1.2em;margin-right:.6em}',
            // результаты: вкладки сверху, под ними область с прокруткой сдвигом (.bs-ss__body); у области поля — рамка фокуса и
            // увеличение плитки у её края не обрезаются
            // справа — безопасная зона ТВ: не ближе 5% ширины к краю (с рамкой и увеличением плитки в фокусе)
            '.bs-ss__res{-webkit-box-flex:1;-webkit-flex-grow:1;flex-grow:1;min-width:0;padding-right:5.2em;' + flex + ';-webkit-box-orient:vertical;-webkit-flex-direction:column;flex-direction:column}',
            '.bs-ss__tabs{white-space:nowrap;-webkit-flex-shrink:0;flex-shrink:0;padding:.3em 0 .5em}',
            '.bs-ss__tab{display:inline-block;vertical-align:top;margin-right:1.2em;padding:.4em 1em;border-radius:' + PILL + ';font-size:1.3em;font-weight:700;color:' + FOG + ';background:transparent}',
            '.bs-ss__tab:first-child{' + tr('transform-origin', '0 50%') + '}',
            // выбранная вкладка — плашка «вечер» и белый текст, прочие — без плашки (как .bs-tab главной): раньше плашка была
            // у всех, и выбранную было не отличить (ревью 2.4.22)
            '.bs-ss__tab--on{color:' + SCR + ';background:' + EVE + '}',
            '.bs-ss__n{margin-left:.45em;font-weight:600;opacity:.75}',
            '.bs-ss__n:empty{display:none}',
            '.bs-ss__arr{margin-left:.5em;font-size:1em}',
            '.bs-ss__view{position:relative;-webkit-box-flex:1;-webkit-flex:1 1 0;flex:1 1 0;min-height:0;overflow:hidden;margin:0 -1.4em;padding:.9em 1.4em 0}',
            '.bs-ss__body{position:relative;' + tr('transition', 'transform .25s') + '}',
            '.bs-ss__title{font-size:1.3em;font-weight:800;margin-bottom:.3em}',
            '.bs-ss__src{line-height:1.4em;color:' + FOG + ';font-size:1.3em;margin-bottom:.5em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
            '.bs-ss__src:empty{display:none}',
            // без overflow:hidden: рамка фокуса плитки (scale 1.05 и тень) у края сетки не обрезается
            '.bs-ss__grid:after{content:"";display:block;clear:both}',
            // без overflow:hidden: кольцо фокуса — слой ::before снаружи (focusRing ниже); затемнение — по скруглению
            '.bs-ss__tile{float:left;position:relative;width:30.6%;margin:0 4.1% 3.4% 0;padding-bottom:17.2%;border-radius:' + CARD_R + ';background:' + DUSK + ' center/cover no-repeat}',
            '.bs-ss__grid>:nth-child(3n){margin-right:0}',
            // подпись на плитке — на плотном затемнении (контраст ≥ 4.5:1 и на светлом кадре: review-2.4.20, 5-frames-colour)
            '.bs-ss__tile:after{content:"";position:absolute;left:0;right:0;bottom:0;height:80%;border-radius:0 0 ' + CARD_R + ' ' + CARD_R + ';' + grad('0deg', 'bottom', NA('.95') + ' 0%,' + NA('.85') + ' 45%,' + NA(0) + ' 100%') + '}',
            // длинное слово переносится, а не режется сбоку; не влезло в две строки — многоточие (тестер 2.4.23 D)
            '.bs-ss__name{position:absolute;left:.45em;right:.45em;bottom:.35em;z-index:1;font-weight:800;font-size:1.3em;line-height:1.15;word-wrap:break-word;' + clamp(2) + '}',
            // год после названия: четыре «Дюны» в результатах без года не различить (тестер 2.4.22)
            '.bs-ss__yr{white-space:nowrap;font-weight:600;color:' + FOG + '}',
            // (рост и рамка плитки в фокусе — focusCard ниже)
            '.bs-ss__ai{float:left;position:relative;width:30.6%;margin:0 4.1% 3.4% 0;padding-bottom:17.2%;border-radius:' + CARD_R + ';background:' + EVE + ';box-sizing:border-box}',
            '.bs-ss__ai span{position:absolute;left:.5em;right:.5em;top:50%;' + tr('transform', 'translateY(-50%)') + ';text-align:center;font-weight:800;font-size:1.3em;line-height:1.15}',
            // набран новый запрос, ответа ещё нет — прежние плитки тусклые (и не нажимаются)
            '.bs-ss--stale .bs-ss__grid{opacity:.4}',
            '.bs-ss__recent .bs-ss__title{margin-bottom:.5em}',
            '.bs-ss__rqs{margin-bottom:1.2em}',
            '.bs-ss__rq{display:inline-block;vertical-align:top;margin:0 1em .7em 0;padding:.4em .9em;border-radius:' + PILL + ';background:' + BTN + ';color:' + BTX + ';font-size:1.25em;font-weight:600;white-space:nowrap;max-width:14em;overflow:hidden;text-overflow:ellipsis}',
            '.bs-ss__rq svg{width:1em;height:1em;vertical-align:-.12em;margin-right:.45em;color:' + FOG + '}',
            '.bs-ss__rq--clear{background:' + NA('.35') + ';color:' + FOG + '}',

            /* «Мой список»: без шапки Lampa, свой заголовок; тема не увеличивает карточку на соседнюю */
            'body.bs-stream-list .activity--active .activity__body:before{content:"' + T.list + '";display:block;padding:1.3em 0 .2em 1.25em;font-size:2em;font-weight:800;color:' + SCR + '}',
            'body.bs-stream-list.bs-stream-cont .activity--active .activity__body:before{content:"' + T.cont + '"}',
            // постер не загрузился — заглушка (название и так под карточкой); под карточкой место для рамки фокуса (тема — 1,2)
            'body.bs-stream-list .card__img-broken{display:none}',
            'body.bs-stream-list .bs-ph__t{display:none}',
            'body.bs-stream-list .activity--active .card__title{margin-top:1.1em}',
            // сетка — от линии заголовка (рамка первой карточки была у самой полосы, x = 130) и до безопасной зоны справа;
            // между карточками — место для роста и рамки той, что в фокусе (касались); подпись под названием — не мельче 28 px
            'body.bs-stream-list .activity--active .mapping--grid{padding-left:1.75em;padding-right:3.5em}',
            'body.bs-stream-list .activity--active .mapping--grid>.card{padding-left:.75em;padding-right:.75em}',
            'body.bs-stream-list .activity--active .card__age{font-size:1.25em;line-height:1.2;color:' + FOG + ';' + clamp(2) + '}',
            'body.bs-stream-list .activity--active .card.focus,body.bs-stream-list .activity--active .card.hover{' + tr('transform', 'none') + '!important}',
            'body.bs-stream-list .activity--active .card .card__view{border-radius:' + CARD_R + ';' + trans(MOVE) + ';' + tr('transform-origin', '50% 0') + '}',
            'body.bs-stream-lite.bs-stream-list .activity--active .card .card__view{' + tr('transition', 'none') + '}',
            'body.bs-stream-list .activity--active .card.focus .card__view{' + tr('transform', 'scale(1.05)') + '}',
            'body.bs-stream-list .activity--active .card.focus .card__view:after{border-color:' + SCR + '}'
        ]);
        // вид D: один фокус везде. Кнопки, вкладки, клавиши, строки меню — белая заливка слоем и рост (focusFill);
        // карточки и плитки — светлая рамка слоем и рост (focusCard). Строки списков (сезоны, источники, меню выбора Lampa) растут
        // на 1.04–1.05 (ListItem в tv.material3 — 1.05), серия (строка во всю ширину) — на 1.03
        out.push('body.bs-stream .bs-sf .full-start__button,body.bs-stream .menu .menu__item,.bs-sh .card .card__view,body.bs-stream .bs-sf .card .card__view{-webkit-animation:none!important;animation:none!important}');
        out = out.concat(
            focusFill('body.bs-stream .menu .menu__item:not(.traverse)', 0),
            focusFill('body.bs-stream .bs-sf .full-start__button,.bs-sf-btn,.bs-sf__chip'),
            focusFill('.bs-sf-home'),                           // «Главная» наверху карточки — как кнопки
            // Keep the button's hit rectangle fixed; animate only its paint layer.
            focusFill('.bs-sh__btn', 0),
            focusFill('.bs-tab'),
            focusCard('.bs-svp__t', 0.58, 1.08),                // «Мои сервисы»: рамка .38em — не тоньше 4 px и при 1280 (6 px при 1920), рост 1.08
            focusCard('.bs-sf__tile', 1, 1.1),
            focusFill('.bs-se__season', 1.05),
            focusCard('.bs-se__ep', 1, 1.03),
            focusFill('.bs-ss__key'),
            focusFill('.bs-ss__tab'),
            focusCard('.bs-ss__tile', 1, 1.1),
            focusCard('.bs-ss__ai', 1, 1.1),
            focusFill('.bs-ss__rq'),
            ['.bs-ss__rq.focus svg{color:' + NIGHT + '}'],
            focusFill(SB + '.selectbox-item', 1.04));
        // При 720p штатные .22em дают 3px. Внешняя кромка совпадает с краем слоя и после округления.
        out.push('@media(max-width:1600px){' + rowRing + ',' +
            '.bs-sf__tile:before,.bs-se__ep:before,.bs-ss__tile:before,.bs-ss__ai:before{left:-4px;top:-4px;right:-4px;bottom:-4px;border-width:4px}}');
        out.push(
            'body.bs-stream .selector:focus{outline:4px solid ' + SCR + ';outline-offset:3px}',
            '.bs-ss.bs-ss--native{-webkit-flex-direction:column;flex-direction:column}',
            '.bs-ss.bs-ss--native .bs-ss__kb{width:100%;margin-right:0;padding-right:5.2em;box-sizing:border-box}',
            '.bs-ss--native .bs-ss__q{min-height:48px;box-sizing:border-box}',
            '.bs-ss--native input.bs-ss__qt{display:block;width:100%;min-width:0;border:0;padding:0;background:transparent;color:inherit;font:inherit;box-sizing:border-box}',
            '.bs-ss--native input.bs-ss__qt:focus{outline:4px solid ' + SCR + ';outline-offset:4px}',
            '.bs-ss--native .bs-ss__keys,.bs-ss--native .bs-ss__row,.bs-ss--native .bs-ss__voice{display:none}',
            '@media screen and (max-width:900px){' +
                '.bs-ss{display:-webkit-flex;display:flex;-webkit-flex-direction:column;flex-direction:column;padding:16px;min-height:0;font-size:16px}' +
                '.bs-ss .bs-ss__kb,.bs-ss.bs-ss--native .bs-ss__kb{width:100%;margin:0 0 12px;padding-right:0;box-sizing:border-box}' +
                '.bs-ss__res{width:100%;padding:0;min-height:0;-webkit-flex:1 1 auto;flex:1 1 auto}' +
                '.bs-ss__tabs{overflow-x:auto;padding:6px 4px 12px}' +
                '.bs-ss__tab{min-height:44px;padding:12px;font-size:16px;box-sizing:border-box;margin-right:8px}' +
                '.bs-ss__tile,.bs-ss__ai{width:48%;padding-bottom:27%;margin-right:4%;min-height:100px;box-sizing:border-box}' +
                '.bs-ss__grid>:nth-child(3n){margin-right:4%}' +
                '.bs-ss__grid>:nth-child(2n){margin-right:0}' +
                '.bs-ss__name{font-size:18px}' +
                'body.bs-stream-top.bs-tn-on .bs-tn--touch .bs-tn__row{font-size:16px;padding-top:calc(5vh + 3px);overflow-x:auto;overflow-y:hidden;-webkit-overflow-scrolling:touch}' +
                // строка шире экрана — правый край гаснет: видно, что её можно листать (обрезанные «Сериалы» — повторный проход 2026-12-18)
                'body.bs-stream-top.bs-tn-on .bs-tn--touch .bs-tn__row{-webkit-mask-image:linear-gradient(90deg,#fff 0,#fff 84%,transparent 100%);mask-image:linear-gradient(90deg,#fff 0,#fff 84%,transparent 100%)}' +
                'body.bs-stream-top.bs-tn-on .bs-tn--touch .bs-tn__row>*{-webkit-flex-shrink:0;flex-shrink:0}' +
                'body.bs-stream-top .bs-tn--touch .bs-tn__i{min-width:44px;min-height:48px;box-sizing:border-box;display:-webkit-flex;display:flex;-webkit-align-items:center;align-items:center;-webkit-justify-content:center;justify-content:center}' +
                // порядок пунктов — как на ТВ и ПК: S, поиск, «Для вас»… («Моё» первым стояло левее логотипа — визуальная проверка 2026-12-18)
                // строка меню: сверху 5vh + 3px, пункт 48px, снизу 8px (правила выше) — вкладки сервисов ниже неё (были на 11px под ней,
                // «Всё» на 90–134 при низе меню 101), афиша — под вкладками (вкладка 44px + поля строки ~5px + зазор)
                'body.bs-stream-top.bs-tn-on .bs-sh.bs-sh--touch .bs-tabs{top:calc(5vh + 3px + 48px + 8px + 6px)}' +
                // Fallback until homeViewport measures the navigation; inline padding takes precedence.
                'body.bs-stream-top.bs-tn-on .bs-sh.bs-sh--touch>.bs-sh__panel{padding-top:calc(5vh + 3px + 48px + 8px + 6px + 49px + 10px)}' +
                // место под строкой меню (её низ — 5vh + 3px + 48px + 8px, фон сплошной) + 8px воздуха: заголовок экрана («Топ 10 фильмов
                // сегодня» на «Все») и первый ряд раздела («Сейчас смотрят») не уходят под строку (были на 55–76 px и 97 px при её низе 101)
                'html body.bs-stream-top.bs-tn-on.bs-tn-web .activity--active .activity__body:before{padding-top:calc(5vh + 3px + 48px + 8px + 8px)}' +
                'html body.bs-stream-top.bs-tn-on.bs-tn-web.bs-tn-sec .activity--active .activity__body:before{height:calc(5vh + 3px + 48px + 8px + 8px)}' +
                'body.bs-stream .bs-tabs__vp{overflow-x:auto}' +
                'body.bs-stream .bs-tab{min-height:44px;box-sizing:border-box}' +
            '}',
            '@media screen and (max-width:1279px){' +
                // между плитками по горизонтали — 8 px (стояли вплотную, 0 px: проверка 2026-12-19, BUG-028); при 320 px — всё ещё 2 в ряд
                '@supports(display:grid){.bs-ss__grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));grid-column-gap:8px;column-gap:8px}.bs-ss__grid:after{display:none}.bs-ss__grid>.bs-ss__tile,.bs-ss__grid>.bs-ss__ai{float:none;width:100%;min-width:140px;margin:0 0 16px!important;padding-bottom:56.25%;box-sizing:border-box}}' +
            '}',
            '@media screen and (max-width:360px){body.bs-stream .bs-sf .bs-sf-play__s{display:none}body.bs-stream .bs-sf .bs-sf-play__t{flex-shrink:0}}',
            '@media screen and (max-width:600px){' +
                '.bs-sx{flex-direction:column;height:100%;overflow-y:auto;font-size:16px;padding-top:12vh;box-sizing:border-box}' +
                '.bs-sx .bs-sx__back{display:block;min-height:44px;padding:12px;box-sizing:border-box;margin:8px 0}' +
                '.bs-sx .bs-sx__left,.bs-sx .bs-sx__right{width:100%;max-width:100%;padding:16px;box-sizing:border-box;flex-shrink:0}' +
                '.bs-sx .bs-sx__left{border-radius:18px 18px 0 0}' +
                '.bs-sx .bs-sx__src{min-height:44px;box-sizing:border-box;flex-wrap:wrap;padding:12px;max-width:100%}' +
                '.bs-sx__name,.bs-sx__state{min-width:0;max-width:100%;white-space:normal;overflow-wrap:break-word;word-wrap:break-word}' +
                '.bs-sx .bs-sx__state{margin-left:0;flex-basis:100%;margin-top:4px}' +
                '.bs-sx .bs-sx__pad{display:block}' +
                '.bs-ss__tile,.bs-ss__ai{width:100%;padding-bottom:56.25%;margin-right:0!important;min-height:150px}' +
                'body.bs-stream .bs-sf .full-start__buttons,body.bs-stream .bs-sf .full-start-new__buttons{max-width:100%;-webkit-flex-wrap:wrap;flex-wrap:wrap}' +
                'body.bs-stream .bs-sf .full-start__button{max-width:100%;margin-right:8px;padding-left:12px;padding-right:12px;min-height:48px}' +
                'body.bs-stream .bs-sf .full-start-new__buttons>.bs-sf-play,body.bs-stream .bs-sf .full-start-new__buttons>.bs-watch,body.bs-stream .bs-sf .full-start-new__buttons>.button--priority{margin-right:8px}' +
                'body.bs-stream .bs-sf .bs-sf-play{-webkit-flex-wrap:wrap;flex-wrap:wrap;height:auto;padding-top:10px;padding-bottom:10px}' +
                // «Смотреть» — своей строкой во всю ширину, «Хронология», «+», «Нравится», «⋯» — одной строкой под ней (было: «Нравится»
                // и «⋯» уезжали на вторую строку отдельно, визуальный проход 2026-12-18)
                // весь «Топ 10» на телефоне: постер ~90 px — «Через N дн.» строкой под «TV» во всю ширину (справа от «TV» ей места нет)
                'body.bs-stream-cat .activity--active .bs-ta-card .card__badge--next-episode{top:1.6em;left:.21em;right:auto;max-width:-webkit-calc(100% - .42em);max-width:calc(100% - .42em);white-space:normal}' +
                'body.bs-stream .bs-sf .full-start-new__buttons>.bs-sf-play{-webkit-box-flex:1;-webkit-flex:1 0 100%;flex:1 0 100%;margin-right:0;margin-bottom:10px;-webkit-box-pack:center;-webkit-justify-content:center;justify-content:center}' +
                'body.bs-stream .bs-sf .bs-sf-play__s{white-space:normal;min-width:0;overflow-wrap:break-word}' +
                SB + '.selectbox__content{width:100%;left:0;top:auto;bottom:0;max-height:90vh;height:auto!important;border-radius:18px 18px 0 0;padding-bottom:env(safe-area-inset-bottom,0px);-webkit-transform:translate3d(0,100%,0);transform:translate3d(0,100%,0)}' +
                'body.bs-stream.selectbox--open .selectbox__content{-webkit-transform:translate3d(0,0,0);transform:translate3d(0,0,0)}' +
                SB + '.selectbox__body{min-height:0;max-height:72vh;overflow-y:auto;height:auto!important}' +
                SB + '.selectbox-item{margin:4px 16px;min-height:48px;box-sizing:border-box}' +
                SB + '.selectbox-item__title,' + SB + '.selectbox-item__subtitle{white-space:normal;min-width:0;max-width:100%;overflow-wrap:break-word;word-wrap:break-word}' +
            '}'
        );
        out.push(
            // Categories have their own bounded scrollport. Padding a full-height
            // scroller only moved its origin; cards could still pass under the nav.
            'html body.bs-stream-top.bs-tn-on.bs-tn-sec .activity--active .activity__body{height:100%;display:-webkit-flex;display:flex;-webkit-flex-direction:column;flex-direction:column}',
            'html body.bs-stream-top.bs-tn-on.bs-tn-sec .activity--active .bs-sh--cat{height:0;min-height:0;-webkit-flex:1 1 0;flex:1 1 0;overflow:hidden}',
            'html body.bs-stream-top.bs-tn-on.bs-tn-sec .activity--active .bs-sh--cat>.scroll{max-height:100%;box-sizing:border-box}',
            'body.bs-stream-top.bs-tn-on.bs-tn-sec .bs-tn{height:auto;padding-bottom:.75em;background:' + NIGHT + '}',
            // Compact details follow their content; absent/failed art never reserves a hero.
            'body.bs-stream .bs-sf .full-start-new{min-height:0;padding-top:5vh;-webkit-box-pack:start;-webkit-justify-content:flex-start;justify-content:flex-start}',
            'body.bs-stream .bs-sf.bs-sf--no-art .full-start-new{padding-top:0}',
            'body.bs-stream .bs-sf .full-start-new__right{margin:0;padding:0;overflow:visible}',
            // Арт афиши — на весь фон, как был (вписанный в колонку давал резкий нижний край — владелец не любит обрезки фона).
            'body.bs-stream .bs-sh.bs-sh--desktop .bs-sh__info{width:42%;max-width:42%}',
            'body.bs-stream .bs-sh.bs-sh--desktop .bs-sh__btns{' + flex + '}',
            'body.bs-stream .bs-sh.bs-sh--desktop .bs-sh__logo{right:auto!important;max-width:100%;width:auto}',
            'body.bs-stream .bs-sh--home:not(.bs-sh--touch):not(.bs-sh--desktop) .bs-sh--bill .bs-sh__info{top:calc(5vh + 7em);bottom:auto;width:42%;min-height:0;-webkit-transform:none!important;transform:none!important}',
            'body.bs-stream .bs-sh--home:not(.bs-sh--touch):not(.bs-sh--desktop) .bs-sh--bill .bs-sh__info .bs-sh__logo{position:relative;left:auto;right:auto;top:auto;margin-top:0;width:100%;height:3.5em!important;-webkit-justify-content:flex-start;justify-content:flex-start}',
            'body.bs-stream .bs-sh--home:not(.bs-sh--touch):not(.bs-sh--desktop) .bs-sh--bill .bs-sh__logo:before{display:none}',
            'body.bs-stream .bs-sh--home:not(.bs-sh--touch):not(.bs-sh--desktop) .bs-sh--bill .bs-sh__mname{display:none}',
            'body.bs-stream .bs-sh:not(.bs-sh--touch) .bs-sh__logoimg{max-width:100%}',
            '.bs-ss.bs-ss--tv{padding-left:5vw;padding-right:5vw}',
            '.bs-ss--tv .bs-ss__q{border:4px solid ' + SCR + ';box-sizing:border-box}',
            '@media (max-height:500px) and (orientation:landscape){' +
                'body.bs-stream .bs-sh.bs-sh--touch>.bs-sh__panel{min-height:0!important;padding-bottom:4px}' +
                'body.bs-stream .bs-sh.bs-sh--touch .bs-sh__descr,body.bs-stream .bs-sh.bs-sh--touch .bs-sh__badge{display:none}' +
                'body.bs-stream .bs-sh.bs-sh--touch .bs-sh__info{max-width:65%;display:-webkit-flex;display:flex;-webkit-flex-wrap:wrap;flex-wrap:wrap;-webkit-align-items:center;align-items:center}' +
                'body.bs-stream .bs-sh.bs-sh--touch .bs-sh__info .bs-sh__logo{height:8vh!important;min-height:24px;max-height:32px;width:45%!important;margin:0 5% 4px 0;-webkit-justify-content:flex-start;justify-content:flex-start}' +
                'body.bs-stream .bs-sh.bs-sh--touch .bs-sh__meta{width:50%;margin:0;overflow:hidden}' +
                'body.bs-stream .bs-sh.bs-sh--touch .bs-sh__name{font-size:20px}' +
                'body.bs-stream .bs-sh.bs-sh--touch .bs-sh__btns{margin-top:4px;width:100%}' +
                'body.bs-stream .bs-sh.bs-sh--touch .bs-sh__btn--ic{width:44px;min-width:44px}' +
                'body.bs-stream .bs-sh.bs-sh--touch .bs-st-card{width:18vh!important}' +
                'body.bs-stream .bs-sh.bs-sh--touch .bs-st-num{font-size:11vh!important;bottom:0}' +
                'body.bs-stream .bs-sh.bs-sh--touch .bs-sh__img{width:50%;height:100%;background-size:contain;background-position:right top}' +
            '}'
        );
        return out.concat(pagesCss(A, tr, trans(MOVE)), phoneCss()).join('\n');
    }

    /** ТЕЛЕФОН И ПЛАНШЕТ — размеры как у ядра Lampa (владелец 2026-12-24: «бери, исходя из кода лампы, и внедряй под наш
     *  интерфейс»; S25 Ultra: «Все» с высоту заголовка, сетка «Все» сдвинута влево, фон карточки обрезан панелью).
     *  «Стрим» задан в em под ТВ (крупнее для 3 м); ядро на телефоне берёт тот же em (body: innerWidth / 84.17, не меньше
     *  10.6 px) и свои множители — здесь множители ядра для тех же элементов, на тех же порогах ширины (src/css/app.css:
     *  991 / 767 / 580 / 480 / 400 px). Только окна до 991 px и только bs-tn-web (на ТВ этого класса нет, ширина ТВ — 1280/1920):
     *  вид ТВ не меняется. Последним в списке — поверх правил «Стрима» выше. */
    function phoneCss() {
        var W = 'html body.bs-stream.bs-tn-web ';
        return [
            '@media screen and (max-width:991px){' +
                // заголовок ряда — как .items-line__title ядра (font-size 1.6em); было 1.3em в разделах и calc(14px + .5vh) на главной
                W + '.items-line__head .items-line__title{font-size:1.6em}' +
                // «Все» / «Ещё» у названия ряда — как .items-line__more ядра: шрифт ряда (1em), padding .4em 1em, скругление 2em,
                // отступ от названия 2em (справа auto — у названия, как было в «Стриме»). Было 1.25em и min-height 44 px — пилюля в 3 раза выше строки названия.
                // Цель касания ≥ 44 px остаётся — прозрачной зоной :before вокруг (видимый размер — как у ядра)
                W + '.items-line__head .items-line__more{font-size:1em;padding:.4em 1em;border-radius:2em;min-height:0;min-width:0;margin:0 auto 0 2em;position:relative;line-height:1.2}' +
                W + '.items-line__head .items-line__more:before{content:"";display:block;position:absolute;left:-4px;right:-4px;top:-webkit-calc(50% - 22px);top:calc(50% - 22px);bottom:-webkit-calc(50% - 22px);bottom:calc(50% - 22px)}' +
                // сетка «Все» / «Ещё» и сетки закладок / истории — как .mapping--grid ядра: padding 0 1em, у карточки 0 .5em 1em
                // (число столбцов — классы ядра cols--6: 6 / 5 до 767 / 4 до 580 / 3 до 480). Было 2.6em слева и 4.3em справа
                // (безопасная зона ТВ) — на телефоне сетка уезжала влево, справа пусто, столбцы уже, названия в 3 строки
                W + '.activity--active .mapping--grid,' + W + '.activity--active .category-full{padding-left:1em;padding-right:1em}' +
                W + '.activity--active .mapping--grid>.card,' + W + '.activity--active .category-full>.card{padding:0 .5em 1em .5em}' +
                // заголовок экрана над сеткой — у края постеров (1em + .5em ядра; шрифт заголовка 2em → .75em)
                'html body.bs-stream-rail.bs-stream-cat.bs-tn-web .activity--active .activity__body:before,html body.bs-stream-rail.bs-stream-page.bs-tn-web .activity--active .activity__body:before{padding-left:.75em}' +
                // ряды главной и разделов — от 1.5em, как .items-line__head ядра (padding 0 1.5em) и его карточки (1.5em от края);
                // было 2.4em (x = 25 из 412) в разделах и 4vw + .6em на главной (название и постеры не по одной линии).
                // У прокрутки ряда «Стрима» margin-left .6em (место под рамку фокуса) — поле содержимого 1.5em − .6em = .9em
                W + '.bs-sh .items-line__head{padding-left:1.5em;padding-right:1.5em}' +
                W + '.bs-sh .items-line__body>.scroll>.scroll__content{padding-left:.9em}' +
                // карточка фильма: колонка — по полям ядра (.full-start-new padding 1.5em с обеих сторон), без своего отступа
                // слева 2.4em (было: текст с x = 41, «Смотреть» до правого поля 16 px — кнопка шире колонки текста)
                W + '.bs-sf .full-start-new__body{padding-left:0}' +
                // «Похожее» — от того же края (было .95em + 1.2em)
                W + '.bs-sf__sim{margin-left:0;padding-left:0}' +
                // кнопки карточки — как .full-start__button ядра: шрифт 1.3em, высота 2.8em, padding .3em 1em, между ними .75em;
                // круглые — ширина = высота. Было 1.25em / 2.95em / отступ 1.5em и min-height 44–48 px. Своей зоны касания нет — как у
                // ядра (:before у этих кнопок — заливка фокуса focusFill с pointer-events:none; растягивать её нельзя, ревью Codex)
                W + '.bs-sf .full-start__button,' + W + '.bs-sf .bs-sf-btn{font-size:1.3em;height:2.8em;min-height:0;padding:.3em 1em;margin-right:.75em;position:relative}' +
                W + '.bs-sf .full-start__button.button--book,' + W + '.bs-sf .full-start__button.button--reaction,' + W + '.bs-sf .full-start__button.button--options,' + W + '.bs-sf .full-start__button.button--subscribe,' + W + '.bs-sf .bs-sf-btn--round{width:2.8em;min-width:0;padding:0}' +
                W + '.bs-sf .full-start-new__buttons>.bs-sf-play{height:auto;min-height:2.8em;padding:.3em 1em}' +
                // «Источник» — у ядра такой кнопки нет; ближайшая — та же .full-start__button: 1.3em, высота 2.8em, padding 0 1em
                // (было 1.39em и .7em 1.2em — 44 px)
                W + '.bs-sf .bs-sf__chip{font-size:1.3em;line-height:2.8em;height:2.8em;padding:0 1em;min-height:0;position:relative}' +
                // «Главная» наверху: высота касания 44 px (список taps) — место над плашками под неё
                W + '.bs-sf.bs-sf--home .full-start-new__right{padding-top:-webkit-calc(44px + .9em);padding-top:calc(44px + .9em)}' +
                W + '.bs-sf .bs-sf-home{top:0}' +
            '}',
            // серии на узком экране: у ядра на телефоне серии — одна колонка во всю ширину (body.true--mobile .full-episode__body
            // flex: кадр и текст строкой), у «Стрима» — две колонки ТВ (сезоны 19em слева), и на 412 px у серий не оставалось места
            // под название, а список прокручивался только фокусом пульта (overflow hidden + transform). До 767 px (порог ядра):
            // сезоны — строкой сверху (листается пальцем), серии — списком ниже, экран листается сам; размеры текста — как у
            // .full-episode ядра: название 1.3em, дата и прочее 1em, номер 2em. Подсказка «ОК на серии» — для пульта, здесь не нужна
            '@media screen and (max-width:767px){' +
                W + '.bs-se{-webkit-box-orient:vertical;-webkit-flex-direction:column;flex-direction:column;overflow-y:auto;-webkit-overflow-scrolling:touch}' +
                W + '.bs-se .bs-se__left{width:auto;padding:1.5em 1.5em .5em;box-shadow:none;-webkit-flex-shrink:0;flex-shrink:0}' +
                W + '.bs-se.bs-se--eps .bs-se__left{padding-bottom:.5em}' +
                W + '.bs-se .bs-se__title{font-size:2.6em}' +                               // как .full-start-new__title ядра до 480 px
                W + '.bs-se .bs-se__sub{font-size:1.3em;margin-bottom:.8em}' +
                W + '.bs-se.bs-se--eps .bs-se__left>.bs-se__seasons{display:-webkit-flex;display:flex;overflow-x:auto;overflow-y:hidden;margin:0 -1.5em;padding:.4em 1.5em}' +
                W + '.bs-se .bs-se__season{-webkit-flex-shrink:0;flex-shrink:0;margin:0 .5em 0 0;font-size:1.3em;padding:.3em 1em;line-height:2.2em}' +
                W + '.bs-se .bs-se__src{-webkit-align-self:flex-start;align-self:flex-start;margin-top:.6em}' +
                W + '.bs-se .bs-se__hint{display:none}' +
                W + '.bs-se .bs-se__right{overflow:visible;padding:.5em 1.5em 7em}' +    // снизу — место под панель «Назад / Главная»
                W + '.bs-se .bs-se__list{-webkit-transform:none!important;transform:none!important}' +
                W + '.bs-se .bs-se__ep{padding:.5em 0}' +
                W + '.bs-se .bs-se__num{font-size:2em;width:1.5em}' +
                W + '.bs-se .bs-se__thumb{width:12em;height:6.75em;margin:0 1em 0 .3em}' +
                W + '.bs-se .bs-se__name{font-size:1.3em;-webkit-line-clamp:2}' +
                W + '.bs-se .bs-se__dur,' + W + '.bs-se .bs-se__text,' + W + '.bs-se .bs-se__note{font-size:1em}' +
            '}',
            // карточка фильма: до 480 px ядро делает .full-start-new__right панелью (тёмный градиент, скругление 2em сверху,
            // margin -1.5em, margin-top -20vh) — она наезжает на постер ядра. В «Стриме» постера нет, кадр на весь фон, и панель
            // шириной колонки текста давала видимый край справа и «обрезанный» фон (S25 Ultra). Панель ядра здесь не нужна
            '@media screen and (max-width:480px){' +
                W + '.bs-sf .full-start-new__right{background:none;border-radius:0;margin:0}' +
            '}',
            // скрытая строка вкладок сервисов (opacity 0) не перехватывает касания (ветка fix/stream-touch, 2ed6440807)
            'body.bs-stream .bs-sh--rows:not(.bs-sh--tabs).bs-sh--touch .bs-tabs{pointer-events:none}'
        ];
    }

    /** Вид прочих экранов (2.4.19, классы ставит onActivity: bs-stream-src — источники и торренты, bs-stream-page — закладки,
     *  история, релизы, ТВ-каналы; bs-stream-cat — ещё и актёр). Пустой экран, окна (Modal), ввод PIN и подсказка снизу —
     *  во всём «Стриме», кроме открытых настроек (там вид Lampa). Только фон, скругления, жирные крупные надписи и фокус
     *  заливкой — без размытия и тяжёлых эффектов (слабые ТВ). */
    function pagesCss(A, tr, move) {
        var P = 'body.bs-stream-page .activity--active', R = 'body.bs-stream-src .activity--active', E = 'body.bs-stream .activity--active .empty';
        var NIGHT = '#0B1326', DUSK = '#17213D', EVE = '#26345A', SCR = '#F3F5FA', FOG = '#A9B3CB', INK = '#46506A', BTN = 'rgba(38,52,90,.8)', PILL = '1.5em', CARD_R = '.7em';
        // вид D: кнопки ядра и плагинов на экранах «Стрима» — «таблетки», в фокусе белые и растут на 1.1 (только transform)
        var grow = function (sel, k) { return [sel + '{' + move + '}', 'body.bs-stream-lite' + sel.replace(/^body/, '') + '{' + tr('transition', 'none') + '}', sel + '.focus{' + tr('transform', 'scale(' + (k || 1.1) + ')') + '}']; };
        var NS = 'body.bs-stream:not(.settings--open) ', F = function (sel, sfx) { return sel + '.focus' + (sfx || '') + ',' + sel + '.hover' + (sfx || ''); };
        return [
            /* заголовок экрана (как у «Фильмов»); у источников — над левой колонкой, не сдвигая список */
            'body.bs-stream-rail.bs-stream-page .activity--active .activity__body:before{content:attr(data-bs-title);display:block;padding:1.1em 0 .1em 1.25em;font-size:2em;font-weight:800;color:' + SCR + '}',
            // (на левой колонке: плагин со своим видом прячет её — Skaz — и заголовок не ложится на его текст)
            'body.bs-stream-rail.bs-stream-src .activity--active .explorer__left{position:relative}',
            'body.bs-stream-rail.bs-stream-src .activity--active .explorer__left[data-bs-title]:before{content:attr(data-bs-title);position:absolute;z-index:2;left:.75em;top:.75em;right:.5em;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-size:2em;font-weight:800;color:#fff;pointer-events:none}',
            'body.bs-stream-rail.bs-stream-src .activity--active .explorer__left[data-bs-title] .scroll__body{padding-top:4.4em}',
            'body.bs-stream-page .background,body.bs-stream-src .background,body.bs-stream-bare .background{opacity:0}',
            // списки без затухания сверху (как на главной): строка в фокусе у верхнего края не бледнеет
            P + ' .scroll--mask,' + R + ' .scroll--mask{-webkit-mask-image:-webkit-linear-gradient(top,#fff 0%,#fff 92%,rgba(255,255,255,0) 100%);mask-image:linear-gradient(to bottom,#fff 0%,#fff 92%,rgba(255,255,255,0) 100%)}',

            /* источники: строки озвучек (Online Mod, Lordfilm), торренты, кнопки фильтра */
            R + ' .online{background:' + DUSK + ';border-radius:' + CARD_R + ';padding:1em 1.4em;margin:0}',
            R + ' .online+.online{margin-top:.6em}',
            F(R + ' .online') + '{background:' + SCR + ';color:' + NIGHT + ';box-shadow:none;margin:0;padding:1em 1.4em}',
            R + ' .online__title{font-size:1.5em;font-weight:700;line-height:1.25}',
            R + ' .online__quality{margin-top:.4em;color:' + FOG + ';font-weight:600}',
            F(R + ' .online', ' .online__quality') + '{color:' + INK + '}',
            F(R + ' .online', ' svg') + '{color:' + NIGHT + '}',
            F(R + ' .online', ' svg [stroke]') + '{stroke:' + NIGHT + '}',
            F(R + ' .online', ' svg [fill]:not([fill="none"])') + '{fill:' + NIGHT + '}',
            R + ' .lordfilm-item{background:' + DUSK + ';border-radius:' + CARD_R + ';margin:0 1.5em .6em;padding:1em 1.4em}',
            F(R + ' .lordfilm-item') + '{background:' + SCR + ';color:' + NIGHT + '}',
            R + ' .lordfilm-item__title{font-size:1.4em;font-weight:700}',
            F(R + ' .lordfilm-item', ' .lordfilm-item__details') + '{color:' + INK + '}',
            F(R + ' .lordfilm-item', ' .lordfilm-item__badge') + '{background:rgba(11,19,38,.12)}',
            R + ' .torrent-item{background:' + DUSK + ';border-radius:' + CARD_R + '}',
            R + ' .torrent-item__title{font-weight:700}',
            F(R + ' .torrent-item') + '{background:' + EVE + '}',
            R + ' .torrent-item.focus:after{border:.22em solid ' + SCR + ';border-radius:1em;box-shadow:none}',
            R + ' .torrent-filter .simple-button{background:' + BTN + ';color:' + SCR + ';border-radius:2em;font-weight:600}',
            F(R + ' .torrent-filter .simple-button') + '{background:' + SCR + ';color:' + NIGHT + '}',
            R + ' .torrent-filter .simple-button>div{background:rgba(255,255,255,.14);border-radius:1em}',
            F(R + ' .torrent-filter .simple-button', '>div') + '{background:rgba(11,19,38,.12)}',
            R + ' .explorer-card__title{font-weight:800}',
            R + ' .empty-filter__title{font-weight:800}',
            // подсказка внизу («Удерживайте OK…») — тёмная полоса вместо синей
            'body.bs-stream .helper{background:' + DUSK + ';color:' + SCR + ';box-shadow:0 -.1em 0 ' + EVE + '}',
            'body.bs-stream .helper__body{font-size:1.15em;padding:.8em}',

            /* закладки, история, «Позже», релизы: ряды и сетка как в «Моём списке», без старой пары значков на постере */
            P + ' .items-line__title{font-size:1.3em;font-weight:700;color:' + SCR + '}',
            P + ' .card__view,' + P + ' .card__img{border-radius:' + CARD_R + '}',
            P + ' .card.focus .card__view:after{border-color:' + SCR + '}',
            P + ' .card__title{font-weight:600;color:' + SCR + '}',
            P + ' .card__age{color:' + FOG + '}',
            P + ' .card__icons{display:none}',
            P + ' .mapping--grid,' + P + ' .category-full{padding-left:2.6em;box-sizing:border-box}',
            F(P + ' .mapping--grid .card') + '{' + tr('transform', 'none') + '!important}',
            P + ' .mapping--grid .card .card__view{' + move + ';' + tr('transform-origin', '50% 0') + '}',
            P + ' .mapping--grid .card.focus .card__view{' + tr('transform', 'scale(1.05)') + '}',
            P + ' .mapping--grid .card__title{margin-top:1.1em}',
            P + ' .register{background:' + BTN + ';border-radius:' + CARD_R + '}',
            F(P + ' .register') + '{background:' + SCR + ';color:' + NIGHT + '}',
            P + ' .register.focus:after{display:none}',
            P + ' .register__name{font-weight:600}',
            P + ' .register__counter{font-weight:800}',
            P + ' .bookmarks-folder__layer{background:' + DUSK + ';border-radius:' + CARD_R + '}',
            P + ' .bookmarks-folder__body{border-radius:' + CARD_R + '}',
            P + ' .bookmarks-folder__title{font-weight:700;font-size:1.3em}',
            // «Ещё» ряда (category_full) и актёр — надписи как на главной
            'body.bs-stream-cat .activity--active .card__title{font-weight:600;color:' + SCR + '}',
            'body.bs-stream-cat .activity--active .card__age{color:' + FOG + '}',
            'body.bs-stream-cat .activity--active .items-line__title{font-size:1.3em;font-weight:700;color:' + SCR + '}',

            /* пустой экран и ошибка */
            E + '__img{height:8em;margin-bottom:1.6em;opacity:.35}',
            E + '__icon svg,' + E + '__icon img{width:12em!important;height:8em!important;margin-bottom:1.6em}',
            E + '__title{font-size:1.9em;font-weight:800;color:' + SCR + '}',
            E + '__descr{font-size:1.39em;color:' + FOG + '}',
            E + '__footer .simple-button{background:' + BTN + ';color:' + SCR + ';border-radius:' + PILL + ';font-weight:700}',
            F(E + '__footer .simple-button') + '{background:' + SCR + ';color:' + NIGHT + '}',

            /* окна ядра (профиль, «О приложении»…) и ввод PIN — не в настройках */
            NS + '.modal{background-color:rgba(11,19,38,.8)}',
            NS + '.modal__content{background:' + DUSK + ';border-radius:.9em;box-shadow:0 0 0 .08em ' + EVE + '}',
            NS + '.modal__title{font-weight:800;font-size:1.9em}',
            NS + '.modal__button{background:' + BTN + ';border-radius:' + PILL + ';font-weight:700}',
            F(NS + '.modal__button') + '{background:' + SCR + ';color:' + NIGHT + '}',
            NS + '.settings-input__content{background:' + DUSK + '}',
            // без своей черты снизу: в ядре 3.5.4 поле ввода — полоса со своим фоном, черта ложилась внутрь неё (в 3.5.3 поле и без неё видно)
            NS + '.settings-input__input{font-weight:700}',
            NS + '.settings-input .simple-keyboard .hg-button{background:' + EVE + ';border-radius:.5em;font-weight:600}',
            NS + '.settings-input .simple-keyboard .hg-button.focus,' + NS + '.settings-input .simple-keyboard .hg-button:hover{background:' + SCR + ';color:' + NIGHT + '}',
            // значки клавиш в 3.5.4 — svg цвета текста (на белой клавише тёмные сами); прежнее :after{filter:invert} — для картинок-значков
            // 3.5.3, их в 3.5.4 нет; для 3.5.3 клавишу в фокусе и так обращает общее правило bs.css (.hg-button.focus:after)
            NS + '.pincode{background:' + NIGHT + '}',
            NS + '.pincode__title{font-weight:800}',
            NS + '.pincode__code>div{background:' + EVE + '}',
            NS + '.pincode__code>div:before{background-color:' + SCR + '}'
        ].concat(grow(NS + '.modal__button'), grow(E + '__footer .simple-button'), grow(R + ' .torrent-filter .simple-button', 1.06));
    }

    hookSearch();

    return { start: start, enable: enable, disable: disable, on: isOn, openSearch: openSearch, openNp: openNp, openList: openList, lookSync: function () { try { lookSync(); } catch (e) {} },
        _state: S, _missing: missing, _decorate: decorate, _homeModule: homeModule, _about: about, _rating: rating, _vote: vote, _votes: function () { return { n: VOTES_N, gen: VOTES_GEN }; }, _okText: okText, _top10: top10, _soon: soon,
        _contCards: contCards, _pickLogo: pickLogo, _plainText: plainText, _logo: logo, _rowCall: rowCall, _onActivity: onActivity, _onToggle: onToggle, _onEnter: onEnter, _recentList: recentList, _recentAdd: recentAdd, _recentClear: recentClear,
        _searchSources: searchSources, _wrapSearch: wrapSearch, _ssStore: ssStore, _ssAdd: ssAdd, _ssFilter: ssFilter, _tabFor: tabFor, _tabRemember: tabRemember, _tabLast: tabLast,
        _yt: { st: yt, avail: ytAvail, open: ytOpen, parseId: ytParseId, abs: ytAbs, audioUri: ytAudioUri, masterPick: ytMasterPick, panelOn: ytPanelOn, innerOn: ytInnerOn, innerOff: ytInnerOff, playlist: ytPlaylist, segTimes: ytSegTimes, card: ytCard, cards: ytCards, thumbOk: ytThumbOk, thumb: ytThumb,
            durSec: ytDurSec, clock: ytClock, meta: ytMeta, keyFrom: ytKeyFrom, useText: ytUseText, hist: ytHist, histPut: ytHistPut, resumeAt: ytResumeAt, search: ytSearch, drop: ytDrop, play: ytPlay, end: ytEnd, key: ytKey,
            pairStart: ytPairStart, pairStop: ytPairStop, Screen: YoutubeScreen, COMP: C_YT, MODELS: YT_MODELS, LEAD: YT_LEAD, VBUF: YT_VBUF, CHUNK: YT_CHUNK,
            mode: ytMode, net: ytNet, use: ytUse, menu: ytMenu, link: { blocks: ylBlocks, lateOk: ylLateOk, retryMs: ylRetryMs, front: ylFront, prompt: ylPrompt, json: ylJson, num: ylNum, norm: ylNorm, err: ylErr, text: ylText, audio: ylAudio, pcm: ylPcm, trim: ylTrim,
                TR: YL_TR_MODELS, TTS: YL_TTS_MODELS, API: YL_API, KEEP: YL_KEEP } },
        _quiz: { points: quizPoints, places: quizPlaces, podium: quizPodium, shuffle: quizShuffle, pick: quizPick, okQ: quizOkQ, okData: quizOkData, fallback: QZ_FALLBACK, seen: quizSeen, seenAdd: quizSeenAdd,
            casesOk: quizCasesOk, phrase: quizPhrase, chimes: quizChimes, urls: quizUrls, data: quizData, open: quizOpen, force: function (v) { S.qzForce = v; }, cur: function () { return qz().screen || null; },
            retryMs: quizRetryMs, keyNew: quizKeyNew, keyFresh: quizKeyFresh, keyOld: function () { qz().keyAt = 0; }, ttsPre: quizTtsPre,
            voice: { say: quizSay, hush: quizHush, off: quizVoiceOff, busy: quizBusy, GAP: QZ_GAP, AFTER: QZ_AFTER, WAIT: QZ_WAIT,
                fake: function (t) { qz().tts[t] = { st: 'ok', url: 'blob:test-' + t, wait: [], dropped: false, pin: true, text: t, low: false }; },
                info: function () { var Z = qz(); return { busy: quizBusy(), queue: Z.queue.length, gapUntil: Z.gapUntil || 0, quietAt: Z.quietAt || 0, playing: Z.playing ? Z.playing.text : '' }; },
                tq: function () { return qz().tq.map(function (e) { return e.text; }); }, keys: function () { return Object.keys(qz().tts); },
                trace: function (on) { if (on) S.qzTrace = []; return S.qzTrace || []; } },
            voiceSt: function (t) { var Z = qz(), e = Z.tts[t]; return { off: Z.offUntil > Date.now(), st: e ? e.st : '' }; }, Screen: QuizScreen, COMP: C_QZ, COLORS: QZ_COLORS,
            net: { on: quizNetOn, parse: quizNetParse, time: quizNetTime, rate: quizNetRate, msg: quizNetMsg, name: quizNetName, bytes: quizBytes, PAGES: QZ_PAGES, GRACE: QZ_NET_GRACE, MAX: QZ_MSG_MAX, POST: QZ_POST, BACKOFF: QZ_BACKOFF, go: quizNetGo },
            mel: { list: QZ_MEL, qs: quizMelQs, mix: quizMelMix, play: quizMelPlay, stop: quizMelStop, n: quizMelN, pos: quizMelPos, dur: quizMelDur, hold: quizMelHold, Q: QZ_MEL_Q, SAY: QZ_SAY_MEL, QT: QT_VOL, audio: function () { return QA; },
                st: function () { var A = QA; return { on: !!(A && A.tg), mu: A ? A.mu.gain.value : -1, ac: A ? String(A.c.state) : '', id: A && A.tg ? A.tg.m.id : '', quiet: !!qz().quiet, mel: A ? A.mel.gain.value : -1, bed: A ? A.bed.gain.value : -1, tg: A && A.tg ? A.tg.g.gain.value : -1 }; } },
            mand: { ms: quizMandMs, say: quizMandSay, hi: quizMandHi, tune: quizMandTune, loop: quizMelLoop, play: quizMandPlay, quiet: quizQuiet, MIN: QZ_MAND_MIN, MAX: QZ_MAND_MAX, READ: QZ_MAND_READ, INTRO: QZ_MAND_INTRO,
                READ1: QZ_MAND_READ1, INTRO1: QZ_MAND_INTRO1, RULE: QZ_SAY_MRULE, DUCK: QZ_MAND_DUCK, STOP: QZ_MAND_STOP, GUARD: QZ_MAND_GUARD, STOP_SAY: QZ_SAY_MSTOP, WHO: QZ_MAND_WHO, TUNES: QZ_MAND_TUNES },
            saver: { MS: QZ_SAVER_MS, OK: QZ_SAVER_OK },
            task: { at: quizTaskAt, group: quizTaskGroup, who: quizTaskWho, text: quizTaskText, say: quizTaskSay, done: quizTaskDoneSay, hi: quizTaskHi, on: quizTaskOn, mode: quizTaskMode, next: quizTaskNext, list: QZ_TASKS, AT: QZ_TASK_AT, PTS: QZ_TASK_PTS, ALL: QZ_TASK_ALL, MAX: QZ_TASK_MAX, GUARD: QZ_TASK_GUARD, DONE_ALL: QZ_SAY_DONE_ALL,
                evening: quizEvening, poemDue: quizPoemDue, poemSeen: quizPoemSeen, POEM: QZ_POEM, SAY_MS: QZ_TASK_SAY_MS, SHOW: QZ_TASK_SHOW, DONE_GUARD: QZ_TASK_DONE_GUARD, WHO_ALL: QZ_TASK_WHO_ALL } },
        _loto: { card: lotoCard, bag: lotoBag, rows: lotoRows, full: lotoFull, wait: lotoWait, game: lotoGame, draw: lotoDraw, shout: lotoShout, guard: lotoGuard, nick: lotoNick,
            on: lotoOn, open: lotoOpen, kv: lotoKv, and: lotoAnd, NICKS: LT_NICKS, NAMES: LT_NAMES, GUARD: LT_GUARD, FIN_GUARD: LT_FIN_GUARD, FIN_MS: LT_FIN_MS, NICK_MS: LT_NICK_MS, Screen: LotoScreen, COMP: C_LT, cur: function () { return LT_CUR; } },
        _svc: { list: SERVICES, colls: COLLS, ny: NY, nyPath: nyPath, nyData: nyData, nyDataRow: nyDataRow, nyPlay: nyPlay, NY_URLS: NY_URLS, kar: { st: kar, open: karOpen, data: karData, prep: karPrep, play: karPlay, warm: karWarm, warmOff: karWarmOff, started: karStarted, time: karTime, urls: karUrls, Screen: KaraokeScreen, COMP: C_KAR, fold: karFold, findText: karFindText, guestMsg: karGuestMsg, room: karRoom, sync: karSync, guestOff: karGuestOff, guestShow: karGuestShow, resume: karGuestResume, roomRec: karRoomRec, lanOn: karLanOn, lanOff: karLanOff, lanPoll: karLanPoll, findIn: karFind, ytSongs: karYtSongs, ytAdd: karYtAdd, ytKeep: karYtKeep, ytErr: karYtErr }, kindName: KIND_NAME, migrate: svcMigrate, rowsOf: svcRowsOf, turkTools: turkTools, mine: svcMine, save: svcSave, toggle: svcToggle, tab: svcTab, path: svcPath, title: svcTitle, row: svcRow, billRow: svcBillRow, chart: { data: chartData, row: chartRow, fresh: chartFresh, ok: chartOk, URLS: CHART_URLS, KEY: CHART_KEY, TTL: CHART_TTL, OLD: CHART_OLD }, store: { get: svcStoreGet, put: svcStorePut, pack: svcStorePack, save: svcStoreSave, slim: svcSlim, TTL: SVC_TTL, SOFT: SVC_SOFT, KEEP: SVC_KEEP, BYTES: SVC_BYTES },
            pre: svcPre, preDrop: svcPreDrop, prePlan: prePlan, preKey: preKey, preTake: preTake, preState: P, flyDrop: svcFlyDrop, heroLoad: heroLoad, heroFree: heroFree, go: svcGo, goStep: svcGoStep, ghost: G, ghostWatch: tabGhostWatch, ghostTick: tabGhostTick, ghostDrop: tabGhostDrop, source: svcSource, tiles: svcTilesRow, start: svcStart, stop: svcStop, forget: svcForget, kindOf: svcKindOf, pick: svcPick, gridStep: gridStep,
            secs: SECS, secList: secList, secOpen: secOpen, isSection: svcIsSection, logoUrl: svcLogoUrl },
        wantsEpisode: wantsEpisode, playFailed: playFailed, watchCancelled: watchCancelled, watchVeil: watchVeil, watchDone: watchDone, episodeDrop: episodeDrop, playEpisode: seriesGo, _seriesGo: seriesGo, _sourceRows: sourceRows, _Source: SourceScreen, _playFrom: playFrom, _svcPill: svcPill, _planOf: planOf, _filmPlan: filmPlan, _chipText: chipText, _leftText: leftText, _srcMap: srcMap, _srcRemember: srcRemember, _titleSrc: titleSrc, _seriesPlay: seriesPlay, _trailerPick: trailerPick, _trailerNames: trailerNames, _logoImg: logoImg,
        _ghostReady: ghostReady, _ssYear: ssYear, _titleText: titleText, _bookMark: bookMark, _seBottomPad: seBottomPad, _onFull: onFull, _fullPage: fullPage, home: goHome, _homePlan: homePlan, _homeRow: homeRow, _railItems: railItems, _rail: rail, _runtime: runtime, _npSource: npSource,
        _Search: SearchScreen, _Episodes: EpisodesScreen, _css: function () { return css(accent()); }, _lite: lite, _light: lightVer, _topTitle: topTitle, RAIL: RAIL,
        _top: { state: TN, items: TOP_ITEMS, take: topTake, go: topGo, focus: topFocus, section: topSection, obj: topObj, key: topKey, look: topLook, mine: mineSource, css: topCss } };
})();
