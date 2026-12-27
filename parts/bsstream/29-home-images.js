//!part Загрузка картинок на главной «Стрима».
    // Одна очередь на все главные, в том числе при переходе между вкладками. У отрывка два img.
    var artPending = [], artRunning = [], artHomes = [], artFrame = false, artAfterAbort = false;
    /*  Сколько картинок очередь грузит сразу. Было 2: адреса картинок TMDB и зеркала отвечают первым байтом через 0,5–1 с
     *  (замер 2026-12-27 из Ташкента), а постер весит 10–40 КБ — время уходит на ожидание ответа, не на канал. Афиша с
     *  логотипом занимали оба места, постеры первого ряда шли по два: 5 видимых — 2,7 с после главной при ответе 0,7 с.
     *  4 места + 2 запроса вне очереди (см. ниже) = 6 — предел соединений браузера на один адрес (HTTP/1.1): сверх него
     *  браузер ставил бы запросы в свою очередь без нашего приоритета «сначала видимое». tests/poster-timing.mjs --check.
     *  Слабый ТВ (lite: BSDevice.weak / «Плавный режим») оставляет прежние 2 места — всего не больше 4 запросов (ревью Codex). */
    var ART_SLOTS = 4, ART_SLOTS_LITE = 2;
    function artSlots() { return typeof lite === 'function' && lite() ? ART_SLOTS_LITE : ART_SLOTS; }
    function artWake() {
        if (artFrame) return;
        artFrame = true;
        frame(function () {
            artFrame = false;
            if (!S.on || document.hidden) return;
            // После снятия src даём браузеру полный кадр отменить запрос. Иначе повтор
            // того же URL из callback тайм-аута может присоединиться к зависшей загрузке.
            if (artAfterAbort) {
                artAfterAbort = false;
                artWake();
                return;
            }
            var used = 0, j, slots = artSlots();
            artPending.sort(function (a, b) { return a.priority - b.priority; });
            artRunning.forEach(function (job) { used += job.images.length; });
            // Каждая плитка уступает афише один раз. После перезапуска даём ей догрузиться.
            if (used >= slots && artPending.length && artPending[0].priority < 0) {
                for (var i = artRunning.length - 1; i >= 0; i--) {
                    j = artRunning[i];
                    if (j.priority < 0 || j.preempted) continue;
                    j.preempted = true;
                    artDrop(j);
                    j.cancel();
                    artPending.push(j);
                    // artDrop разбудит очередь в следующем кадре, когда браузер отменит старый запрос.
                    return;
                }
            }
            // Задание «когда очередь свободна» (idle: логотипы сервисов заранее) уступает любому обычному сразу и каждый раз:
            // медленный логотип не держит место постеров. Его загрузку обрываем, оно возвращается в конец очереди.
            if (artPending.length && !artPending[0].idle) {
                for (var k = artRunning.length - 1; k >= 0; k--) {
                    j = artRunning[k];
                    if (!j.idle) continue;
                    artDrop(j);
                    j.cancel();
                    artPending.push(j);
                    return;                                          // artDrop разбудит очередь в следующем кадре
                }
            }
            // Ещё два запроса возможны вне очереди: фон ядра у Shots и показ готового кадра как CSS-фона.
            while (artPending.length && used + artPending[0].images.length <= slots) {
                // idle — по одному, только в пустую очередь и только пока открыта главная: на карточке фильма и других экранах
                // чужих запросов не добавляем (бюджет картинок карточки, --stream-only «лёгкая карточка»)
                if (artPending[0].idle && (used || !artIdleOk())) break;
                j = artPending.shift();
                used += j.images.length;
                artRunning.push(j);
                j.begin();
            }
        });
    }
    function artIdleOk() {
        try { var a = Lampa.Activity.active(); return !!a && a.component === 'main'; } catch (e) { return false; }
    }
    function artRemove(list, j) {
        var i = list.indexOf(j);
        if (i >= 0) list.splice(i, 1);
    }
    function artDrop(j) {
        if (!j) return;
        artRemove(artPending, j);
        artRemove(artRunning, j);
        if (j.finish) j.finish();
        artWake();
    }
    function artQueue(images, start, priority, retry, done, cancel) {
        var j = { images: images, priority: priority };
        j.cancel = function () {
            if (cancel) cancel();
            images.forEach(function (im) {
                if (!im.complete || !im.naturalWidth) im.removeAttribute('src');
            });
        };
        j.begin = function () {
            var left = images.slice();
            var end = function (timedOut) {
                artDrop(j);
                if (timedOut) {
                    j.cancel();
                    artAfterAbort = true;
                }
                if (done) done(timedOut);
            };
            // У обычного постера ядро само сообщает об отказе через 15 с и повторяет через 2 с.
            // Даём закончить всю цепочку. Для пары Shots, логотипа и афиши достаточно 9 с.
            var timeout = retry && images.length === 1 ? 25000 : 9000;
            var timer = setTimeout(function () { end(true); }, timeout);
            var ended = function (ev) {
                // После сетевой ошибки ядро повторяет этот же постер с зеркала или подставляет локальную заглушку.
                // До её загрузки запрос всё ещё принадлежит карточке.
                if (retry && ev.type === 'error' && fn(ev.target, 'onerror') &&
                    !/img_broken\.svg(?:$|[?#])/.test(ev.target.getAttribute('src') || '')) return;
                artRemove(left, ev.target);
                if (!left.length) end(false);
            };
            j.finish = function () {
                clearTimeout(timer);
                images.forEach(function (im) {
                    im.removeEventListener('load', ended);
                    im.removeEventListener('error', ended);
                });
                j.finish = null;
            };
            images.forEach(function (im) {
                im.addEventListener('load', ended);
                im.addEventListener('error', ended);
            });
            try { start(); } catch (e) { end(true); log('картинка', e && e.message); }
        };
        artPending.push(j);
        artWake();
        return j;
    }
    /** Логотип и кадр афиши имеют приоритет перед очередной плиткой. До начала задания decode() не вызывается. */
    function artImage(im, start, reset) {
        if (!fn(im, 'addEventListener') || !S.on) return start();
        artDrop(im.bsArtJob);
        im.bsArtJob = artQueue([im], start, -1, false, function (timedOut) {
            im.bsArtJob = null;
            if (timedOut && fn(im, 'onerror')) im.onerror();
        });
        im.bsArtJob.suspend = function () {
            im.onload = im.onerror = null;
            if (reset) reset();
            im.removeAttribute('src');
        };
    }
    function artFree(im) {
        if (im && im.bsArtJob) { artDrop(im.bsArtJob); im.bsArtJob = null; }
    }
    function artOff() {
        artHomes.slice().forEach(function (screen) { screen.stop(); });
        artPending.concat(artRunning).forEach(function (j) { artDrop(j); if (j.suspend) j.suspend(); });
    }
    /** Ширина кадра в фокусе (масштаб D). У слабого ТВ выбираем меньшую копию; постеры и сторонние адреса сохраняем. */
    function artPath(path, width, weak) {
        if (!/\/t\/p\/w780\//.test(path)) return path;
        var need = width * 1.1;
        var size = weak || need <= 300 ? 300 : need <= 500 ? 500 : 780;
        return path.replace('/t/p/w780/', '/t/p/w' + size + '/');
    }
    /*  Постер главной (аудит скорости 2026-12-27, пункт 4): ядро берёт копию из настройки poster_size (по умолчанию w300), а
     *  на экране постер 176 px при 1920 и 117 px при 1280. Берём наименьшую копию TMDB для постеров (w92/w154/w185) не меньше
     *  ширины на экране × devicePixelRatio: w185 — на 55 % меньше байт, декодированная картинка 540 → 206 КБ. Меняем только
     *  w300 по умолчанию и только в меньшую сторону: w200/w500, выбранные человеком, и телефоны с dpr 2–3 (нужно > 300)
     *  остаются как были. Адрес зеркала (TMDB.image) сохраняется — меняется только размер в пути. Увеличение карточки в фокусе
     *  (×1.1) не учитываем — решение: при 1920 w185 растягивается до 194 px (~5 % только у карточки в фокусе), зато экономия;
     *  с запасом ×1.1 вышла бы w342 — больше прежней w300. */
    function posterPath(path, width) {
        if (!width || !/\/t\/p\/w300\//.test(path)) return path;
        var need = width * (window.devicePixelRatio || 1);
        var size = need <= 92 ? 92 : need <= 154 ? 154 : need <= 185 ? 185 : 0;
        return size ? path.replace('/t/p/w300/', '/t/p/w' + size + '/') : path;
    }
    /** Ширина копии TMDB в адресе картинки (…/t/p/w300/… → 300); 0 — адрес не такой. */
    function artSize(url) { var m = /\/t\/p\/w(\d+)\//.exec(url || ''); return m ? +m[1] : 0; }
    function homeArt(comp) {
        var previous = [], paused = false, dead = false, scheduled = false, weak = lite(), wideWidth = 0, viewport = 0, grow = false, posterBox = {}, posterEpoch = 0, frameNo = 0;
        // screen('tv') верно и для браузера на компьютере; на desktop-главной фокус от колеса не двигается —
        // окно «рядом с фокусом» оставило бы дальние ряды без картинок (BUG-030, 2026-12-18)
        var tv = fn(Lampa.Platform, 'screen') && Lampa.Platform.screen('tv') && !desktopHome(), retryScroll;
        var maker = Lampa.Maker, poster = maker && fn(maker, 'map') && (maker.map('Card') || {}).Card;
        var episode = maker && fn(maker, 'map') && (maker.map('Episode') || {}).Card;
        // Ядро сообщает о видимости при прокрутке. На ТВ дополнительно учитываем окно пульта.
        function clear(card) {
            card.timedOut = false;
            if (!card.job) return;
            artDrop(card.job);
            card.job.cancel();
            card.job = null;
        }
        /*  Окно браузера стало шире без перезагрузки (QA 2.4.68 BUG-004: 1280 → 1920, кадры 16:9 остались w300 при ширине
         *  324–356 px). Загруженному кадру нужна копия крупнее — снимаем отметку «готов»: очередь перезапросит его один раз,
         *  когда его ряд рядом с фокусом (прежняя картинка видна, пока грузится новая). Хватает — не трогаем; окно стало уже —
         *  тоже. У ТВ размер окна не меняется; слабый ТВ всегда берёт w300 (сюда не доходит). Одно чтение раскладки — в кадре
         *  после resize (getPosterPath меряет ширину карточки один раз на размер окна). Постеры (posterPath) — так же: 1280 →
         *  1920 даёт w154 → w185. */
        function upgrade() {
            (comp.items || []).forEach(function (row) {
                (row.bsArt || []).forEach(function (card) {
                    if (!card.sized || !card.done) return;
                    var have = artSize(card.images[0].getAttribute('src')), want = 0;
                    if (!have) return;
                    try { want = artSize(card.item.getPosterPath()); } catch (e) { want = 0; }
                    if (want > have) { card.done = false; card.up = true; }
                });
            });
        }
        /*  Копию крупнее грузим в отдельную картинку (не в саму карточку): пришла — ставим её адрес карточке, она встаёт из
         *  памяти браузера без пустого кадра. Загрузку отменили (ряд ушёл от фокуса) или она не удалась — у карточки остаётся
         *  прежняя картинка: её src не снимаем, заглушка ядра img_broken.svg не появляется (ревью 2.4.68, BUG-004). Отменённую
         *  повторим, когда ряд снова рядом; неудачную — только после следующего resize. */
        function upgradeJob(card, priority) {
            var probe = new Image(), url = '';
            if (!fn(probe, 'addEventListener') || !fn(probe, 'removeAttribute')) { card.up = false; card.done = true; return null; }
            return artQueue([probe], function () {
                try { url = card.item.getPosterPath(); } catch (e) { url = ''; }
                if (!url) throw new Error('нет адреса');
                probe.src = url;
            }, priority, false, function (timedOut) {
                card.job = null;
                card.up = false;
                card.done = true;
                if (!timedOut && url && probe.naturalWidth > 0 && !dead && S.on) card.images[0].src = url;
                probe = null;
            });
        }
        function sync() {
            scheduled = false;
            frameNo++;
            if (grow) { grow = false; if (!dead && !weak && S.on) upgrade(); }
            if (retryScroll) {
                retryScroll.removeEventListener('scroll', wake, true);
                retryScroll = null;
            }
            var rows = comp.items || [], i = comp.active || 0;
            var near = [];
            if (!dead && !paused && !document.hidden) {
                near = tv ? rows.slice(Math.max(0, i - 1), i + (comp.bsRowWindow ? 3 : 2)) : rows.slice();
            }
            previous.forEach(function (row) { if (near.indexOf(row) < 0) (row.bsArt || []).forEach(clear); });
            previous = near;
            near.forEach(function (row) {
                var ahead = rows[i] === row ? 0 : rows[i + 1] === row ? 10 : 20;
                (row.bsArt || []).forEach(function (card) {
                    if (card.done) return;
                    var at = row.items.indexOf(card.item);
                    var distance = Math.abs(at - (row.active || 0));
                    if (!card.visible || at < 0 || (tv && distance > 7)) return clear(card);
                    if (tv && card.timedOut) return;
                    var priority = ahead + distance;
                    if (card.job) {
                        card.job.priority = priority;
                        return;
                    }
                    if (card.up) { card.job = upgradeJob(card, priority); return; }
                    card.job = artQueue(card.images, card.load, priority, true, function (timedOut) {
                        card.job = null;
                        card.done = !timedOut;
                        card.timedOut = timedOut;
                        // В уже видимом ряду ядро не шлёт visible второй раз.
                        if (timedOut && !tv && !retryScroll && fn(comp.html, 'addEventListener')) {
                            retryScroll = comp.html;
                            retryScroll.addEventListener('scroll', wake, true);
                        }
                    }, function () {
                        clearTimeout(card.item.img_timer);
                        clearTimeout(card.item.img_timer_next);
                    });
                });
            });
        }
        function wake() {
            if (!scheduled && !dead) { scheduled = true; frame(sync); }
        }
        function card(item, row) {
            // Карточки плагинов со своим onlyVisible оставляем им. Обычный постер и обе картинки Shots
            // запускает родной onVisible, включая его повторы, запасные адреса и отметку загрузки.
            var cs = item.components, loader, rec;
            if (!isArr(cs) || !fn(item, 'use')) return;
            for (var i = 0; i < cs.length; i++) {
                if (fn(cs[i], 'onlyVisible')) return;
                if (cs[i] === poster || cs[i] === episode) loader = cs[i];
            }
            if (!loader) return;
            // Shots посылает visible во время create, до добавления в ряд. Ставим перехват сразу
            // после создания img ядром, до обработчиков плагина. Действие очереди начнётся в кадре.
            item.use({
                onCreate: function () {
                    var imgs, original = item.getPosterPath, sized = false;
                    if (item.img && fn(item, 'getPosterPath')) imgs = [item.img];
                    else if (item.img_episode && item.img_poster) imgs = [item.img_episode, item.img_poster];
                    if (!imgs || !fn(imgs[0], 'addEventListener')) return;
                    imgs.forEach(function (im) {
                        if (/(?:^|\/)img_load\.svg$/.test(im.getAttribute('src') || '')) im.removeAttribute('src');
                    });
                    if (fn(item, 'getPosterPath') && item.params && item.params.style && item.params.style.name === 'wide') {
                        sized = true;
                        item.getPosterPath = function () {
                            var path = original.apply(this, arguments);
                            if (dead || !S.on) return path;
                            if (weak) return artPath(path, 0, true);
                            // Все штатные широкие карточки этого экрана имеют ширину 14,2 em.
                            // При переходе в следующий ряд не нужна новая синхронная раскладка.
                            if (!wideWidth || viewport !== window.innerWidth) {
                                viewport = window.innerWidth;
                                wideWidth = item.img.offsetWidth;
                            }
                            return artPath(path, wideWidth || viewport / 6, false);
                        };
                    } else if (fn(item, 'getPosterPath') && item.data && item.data.poster_path && !(item.params && item.params.style &&
                            item.params.style.name === 'collection')) {
                        // Ширина постера — одно чтение раскладки на вид карточки и размер окна (чтение на каждый ряд — +3–5 мс на
                        // нажатие при CPU ×6 в budget deep6). Вид: «Топ-10» (bs-st-card, постер 7.7em рядом с цифрой) или
                        // обычный; на ТВ — общий для всех рядов главной, на телефоне и компьютере — на ряд (ряды «Топ-10» на
                        // телефоне крупнее). Ширина 0 (ещё не в раскладке) — адрес ядра без изменений и новое чтение не раньше
                        // следующего кадра очереди. resume/resize (размер интерфейса) — мерим заново (posterEpoch).
                        sized = true;
                        item.getPosterPath = function () {
                            var path = original.apply(this, arguments);
                            if (dead || !S.on) return path;
                            var html = item.html, kind = html && /(?:^|\s)bs-st-card(?:\s|$)/.test(html.className || '') ? 'st' : 'n';
                            var holder = tv ? posterBox : (row.bsPosterBox || (row.bsPosterBox = {})), box = holder[kind];
                            if (!box || box.epoch !== posterEpoch || box.vp !== window.innerWidth || (!box.w && box.frame !== frameNo)) {
                                box = holder[kind] = { epoch: posterEpoch, vp: window.innerWidth, frame: frameNo, w: item.img.offsetWidth || 0 };
                            }
                            return posterPath(path, box.w);
                        };
                    }
                    rec = { item: item, images: imgs, job: null, visible: false, sized: sized, load: function () { loader.onVisible.call(item); } };
                    (row.bsArt || (row.bsArt = [])).push(rec);
                },
                onlyVisible: function () {
                    // После смены вида ядро может ещё держать этот экземпляр в истории.
                    cs.forEach(function (c) { if (c !== loader && fn(c, 'onVisible')) c.onVisible.call(item); });
                    if (!rec || dead || !S.on) return loader.onVisible.call(item);
                    rec.visible = true;
                    wake();
                },
                onDestroy: function () { if (rec) { clear(rec); artRemove(row.bsArt, rec); } }
            }, cs.indexOf(loader) + 1);
        }
        function visibility() {
            if (!document.hidden) { wake(); artWake(); return; }
            sync();
            // Афиша, логотип и предзагрузка вкладки могут быть ещё вне DOM.
            artRunning.slice().forEach(function (j) {
                if (!j.suspend || j.idle) return;                    // idle (логотипы сервисов) не трогаем: его suspend — только для artOff, иначе новая главная ставила их в очередь второй раз (ревью 2.4.69)
                artDrop(j);
                j.suspend();
                artPending.unshift(j);
            });
        }
        if (fn(document, 'addEventListener')) document.addEventListener('visibilitychange', visibility);
        var screen = {
            card: card, wake: wake,
            resize: function () { wideWidth = 0; posterEpoch++; grow = true; wake(); },
            resume: function () { paused = false; wideWidth = 0; posterEpoch++; wake(); artWake(); },   // artWake: отложенные idle-задания
            pause: function () { paused = true; sync(); },
            stop: function () {
                dead = true; sync();
                artRemove(artHomes, screen);
                if (fn(document, 'removeEventListener')) document.removeEventListener('visibilitychange', visibility);
            }
        };
        artHomes.push(screen);
        return screen;
    }
