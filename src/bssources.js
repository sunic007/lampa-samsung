/*
 * Сторонние онлайн-источники на выбор (плагины Lampa).
 *
 *  Skaz — основной источник, как и раньше. Бесплатные Z01 и Online Mod включены по умолчанию, остальные человек
 *  включает сам в «Онлайн-источниках». Подключаются только адреса из списка ниже (не произвольные ссылки); у каждого
 *  плагина есть запасные адреса (alt) — основной хост не открылся, берём зеркало. Включённый плагин грузится сразу;
 *  выключенный перестаёт грузиться после перезапуска Lampa (код уже загружен, выгрузить его нельзя).
 *
 *  Главная кнопка «Смотреть» на карточке открывает главный источник (по умолчанию Skaz, выбирается здесь же);
 *  вторая — родное меню Lampa со всеми источниками, трейлерами и Shots (bsmenu.js). Чтобы найти кнопку нужного
 *  плагина, у каждого описан её признак (match): у Z01 тот же класс lampac--button, что у Skaz.
 *
 *  Общие ключи. Skaz, Z01 и Online Mod — переделки одного плагина и пишут в одни и те же настройки
 *  (последний источник, «продолжить»). Без защиты чужой плагин сбивал бы выбор Skaz. Поэтому у каждого плагина свой
 *  набор этих ключей: перед входом в его экран текущий набор сохраняется (bs_src_snap_<кто>), а свой — возвращается;
 *  на остальных экранах (карточка, главная) действуют ключи Skaz.
 *
 *  Клубничку (18+) сами не подключаем: у Skaz свой переключатель «Клубничка — Скрыть из меню / Показывать в меню»
 *  (SISI_fix, раздел «ТВ by Skaz»). Своя загрузка в 1.7.57 его перекрывала — «Скрыть» не действовало.
 */
var BSSources = (function () {
    'use strict';

    // BUG-031: catalogue identity and provider IDs have separate namespaces.
    var identitySeq = 0, identitySession = null;
    function identityCopy(o) { return JSON.parse(JSON.stringify(o || {})); }
    function identityNorm(t) { return String(t || '').toLowerCase().replace(/ё/g, 'е').replace(/[^a-z0-9а-я]+/g, ' ').replace(/^\s+|\s+$/g, ''); }
    function identityOf(c) {
        c = c || {};
        var ext = c.external_ids || {}, kp = /^KP_(\d+)$/i.exec(String(c.id || ''));
        var result = { id: c.id, tmdb: String(c.tmdb_id || ext.tmdb_id || ((c.source === 'tmdb' || c.source === 'cub') ? c.id : '') || ''),
            imdb: String(c.imdb_id || ext.imdb_id || '').toLowerCase(), kp: String(c.kinopoisk_id || c.kp_id || ext.kinopoisk_id || (kp && kp[1]) || ''),
            title: identityNorm(c.title || c.name), original: identityNorm(c.original_title || c.original_name),
            year: parseInt(c.release_date || c.first_air_date || c.year, 10) || 0,
            type: c.media_type || c.type || (c.original_name || c.first_air_date || c.number_of_seasons ? 'tv' : c.release_date || c.original_title ? 'movie' : ''),
            runtime: +(c.runtime || c.duration || (c.episode_run_time || [])[0]) || 0,
            season: c.season === undefined ? c.season_number : c.season, episode: c.episode === undefined ? c.episode_number : c.episode };
        if (!/^[1-9]\d*$/.test(result.tmdb)) result.tmdb = '';
        if (!/^[1-9]\d*$/.test(result.kp)) result.kp = '';
        if (!/^tt\d+$/.test(result.imdb)) result.imdb = '';
        if (result.type === 'film') result.type = 'movie';
        if (result.type === 'series' || result.type === 'serial') result.type = 'tv';
        if (result.type !== 'movie' && result.type !== 'tv') result.type = '';
        return result;
    }
    function identityMatch(selected, candidate) {
        var a = identityOf(selected), b = identityOf(candidate), conflict = false;
        ['tmdb', 'imdb', 'kp'].forEach(function (k) { if (a[k] && b[k] && a[k] !== b[k]) conflict = true; });
        if (conflict || (a.type && b.type && a.type !== b.type)) return false;
        if (a.year && b.year && Math.abs(a.year - b.year) > 1) return false;
        if (a.season != null && b.season != null && +a.season !== +b.season || a.episode != null && b.episode != null && +a.episode !== +b.episode) return false;
        if (a.runtime && b.runtime && Math.abs(a.runtime - b.runtime) > Math.max(3, a.runtime * 0.1)) return false;
        var title = a.title && (a.title === b.title || a.title === b.original) || a.original && (a.original === b.title || a.original === b.original);
        return !((a.title || a.original) && (b.title || b.original) && !title);
    }
    function identityPick(card, list) {
        var found = -1;
        for (var i = 0; i < list.length; i++) if (identityMatch(card, list[i])) {
            for (var j = 0; j < i; j++) if (identityMatch(card, list[j]) && !identityMatch(list[j], list[i])) return -1;
            if (found < 0) found = i;
        }
        return found;
    }
    /** Явный конфликт: общий вид идентификатора (TMDB / IMDb / Кинопоиск) с разным значением, разный тип или год дальше
     *  ±1. Названия, длину и серию не сверяем: плагины пишут туда «Серия 1», «Дюна (2021) 1080p HDRezka», имя озвучки.
     *  Нет данных — конфликта нет. Совпал хоть один идентификатор — это тот же фильм. idsOnly — только идентификаторы. */
    function identityConflict(selected, candidate, idsOnly) {
        if (!candidate || typeof candidate !== 'object') return false;
        var a = identityOf(selected), b = identityOf(candidate), same = false, bad = false;
        ['tmdb', 'imdb', 'kp'].forEach(function (k) { if (a[k] && b[k]) { if (a[k] === b[k]) same = true; else bad = true; } });
        if (bad) return true;
        if (same || idsOnly) return false;
        if (a.type && b.type && a.type !== b.type) return true;
        return !!(a.year && b.year && Math.abs(a.year - b.year) > 1);
    }
    function identityBegin(card) {
        // прежний поиск сменён новым: проверяем только новый, прежнему держать нечего
        var prev = identitySession;
        if (prev) { if (!prev.cancelled) { prev.cancelled = true; prev.cancelAt = Date.now(); } prev.released = true; }
        var copy = identityCopy(card);
        function freeze(o) { if (!o || typeof o !== 'object') return; Object.keys(o).forEach(function (k) { freeze(o[k]); }); if (Object.freeze) Object.freeze(o); }
        freeze(copy);
        identitySession = { id: ++identitySeq, card: copy, cancelled: false, until: Date.now() + 75000 };
        return identitySession;
    }
    function identityAlive(session, current, now) { return !!session && session === current && !session.cancelled && (now === undefined || session.started || now <= session.until); }
    /** Поиск кончился сам (видео пошло, заставку сняли, заставка не нужна): дальше Player.play не проверяем. */
    function identityEnd() { if (identitySession && !identitySession.cancelled) identitySession.ended = true; }
    /** Отмена поиска: ссылка, запрошенная до неё, видео не включит — пока человек сам не нажал ОК или мышью (blockLate,
     *  своих слушателей не ставим), не дольше минуты (как stalePlay). Поиск уже кончился сам — держать нечего. */
    function identityCancel() {
        var s = identitySession;
        if (!s || s.cancelled) return;
        s.cancelled = true; s.cancelAt = Date.now();
        if (s.ended) s.released = true;
    }
    /* Player.play при поиске источника. Не пускаем только: запуск после отмены (см. identityCancel) и — пока поиск идёт —
     * запуск с карточкой (data.movie / data.card) явно другого фильма. Остальное идёт как есть, данные плеера не трогаем:
     * у ссылки без карточки, с названием «Серия 1» или «Дюна (2021) 1080p HDRezka» конфликта нет; повторный запуск при
     * открытом плеере (озвучка, качество, следующая серия) не держим. Запросы ядра и плагинов не оборачиваем. */
    function identityHooks() {
        var P = Lampa.Player, play = P.play;
        if (play.__bsIdentity) return;
        P.play = function (data) {
            var session = identitySession, card = data && (data.movie || data.card);
            if (session && session.cancelled) {
                if (!session.released && Date.now() - session.cancelAt < 60000) return;
            }
            else if (session && !session.ended && identityConflict(session.card, card)) {
                log('запуск другого фильма — не включаю', (card.title || card.name || '') + ' ' + (card.id || ''));
                if (search) search.identityConflict = true;
                if (veil && search) sLater(function () { if (identityAlive(session, identitySession)) fallback('fake'); }, 0);
                return;
            }
            return play.apply(this, arguments);
        };
        P.play.__bsIdentity = true;
    }
    function identityFailure() {
        var card = veil ? identityCopy(veil.card) : null;
        identityCancel(); searchStop(); search = null; veilOff();
        try { cancelled = { id: card ? card.id : 0, at: Date.now() }; blockLate(); } catch (e) {}   // запоздалая ссылка — до ОК человека
        try {
            Lampa.Select.show({ title: 'Не удалось найти подходящий источник для этого фильма.', items: [
                { title: 'Повторить поиск', action: 'retry' }, { title: 'Выбрать источник', action: 'source' }, { title: 'Назад', action: 'back' }
            ], onSelect: function (item) {
                Lampa.Select.close();
                if (item.action === 'retry' && card) {
                    try { var a = Lampa.Activity.active(); playOn($(a.activity.render()), card); } catch (e) {}
                }
                else if (item.action === 'source') { identitySession = null; try { if (window.BSFix) BSFix.openSources(); } catch (e) {} }
                else leaveSource();
            }, onBack: function () { Lampa.Select.close(); } });
        } catch (e) { notyOut('Не удалось найти подходящий источник для этого фильма.'); }
    }

    function lsGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
    function lsSet(k, v) { try { window.localStorage.setItem(k, v); } catch (e) {} }
    function on(k, def) { var v = lsGet(k); return v === null ? def : v === 'true'; }
    // Noty вставляет HTML, а в тексте — имена источников (подпись кнопки чужого плагина): экранируем
    function esc(t) { return String(t === undefined || t === null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
    function noty(t) { if (veil) return veilSay(t); try { Lampa.Noty.show(esc(t), { time: 5000 }); } catch (e) {} }
    function notyOut(t) { try { Lampa.Noty.show(esc(t), { time: 6000 }); } catch (e) {} }   // мимо заставки
    function log(a, b) { try { console.log('BS sources', a, b === undefined ? '' : b); } catch (e) {} }
    function sub(btn) { return String(btn.attr('data-subtitle') || btn.data('subtitle') || ''); }
    function hasCls(c) { return function (btn) { return btn.hasClass(c); }; }

    /* Серверы Lampac (обычный online.js Lampac): у всех компонент lampac, кнопка lampac--button с подписью «Lampac v1.7.1»
     * и общий флаг window.lampac_plugin — второй такой скрипт молча не запускается. Поэтому: включить можно один (only);
     * кнопка и экран наши, только когда работает скрипт нашего источника (claimed) — иначе это свой Lampac человека, и
     * всё как раньше ('x:подпись'); свой Lampac у человека уже есть — наш не грузим (foreign). У Skaz компонент
     * lampacskaz и флаг onlyskaz_plugin, у Z01 — lampac_z и lampac_z_plugin: им серверы Lampac не мешают. */
    var claimed = {};    // only → id источника, чей скрипт работает
    var attempt = {};    // only → id источника, чей скрипт мы начали грузить (флага до того не было)
    /** Работает скрипт именно источника s? Скрипт мог выполниться и позже нашего срока ожидания (load) — узнаём тут. */
    function owned(s) {
        if (!s || !s.only) return false;
        if (!claimed[s.only] && attempt[s.only] === s.id) claim(s);
        return claimed[s.only] === s.id;
    }
    function lampacBtn(id, subtitle) {
        var pattern = subtitle || /^Lampac\b/i;
        return function (b) { return owned(byId(id)) && b.hasClass('lampac--button') && pattern.test($.trim(sub(b))); };
    }

    /* Плагины на выбор. comp — компонент Lampa, который открывает плагин (по нему знаем, чей сейчас экран). group —
     * плагины с одинаковым компонентом и кнопкой: включить можно только один из группы. only — тоже «только один», но
     * каждый остаётся сам собой (своё имя, свои отметки): общий у них лишь флаг запуска flag (window[flag]). */
    /* Порядок балансеров внутри плагина — по сквозной проверке 2026-12-05 (C:/tztmp/playaudit: 48 названий, каждый
     * балансер до самого видео). bal — кого пробовать первым, когда вариант по умолчанию не включился; skip — кто в
     * проверке не включил ничего (список показывает, ссылку не даёт): на них срок не тратим. item — пункт списка,
     * который под заставкой жмём сами (autoTry); у Z01 и Skaz свой автоподбор — им item не нужен. */
    var OM_BAL = ['collaps', 'filmix', 'cdnvideohub'], OM_SKIP = ['kodik', 'rezka2', 'hdrezka', 'anilibria', 'anilibria2', 'anilibria.top'];
    /* VK Видео и Rutube (vkmovie, rutubemovie) ищут по названию среди роликов, которые залили люди. Сквозная проверка
     * 2026-12-06 (63 новых названия): оба «найденных» там видео — не тот фильм («Свободное падение» → документальный
     * «Свободное падение: Дело против Boeing»; «Мстители: Доктор Дум» → ролик «…фильм 2026» на 137 мин при 165). Поэтому
     * они — последние из рабочих (LOOSE): после проверенных и всех остальных; пункт там берём только с названием фильма
     * (looseOk), а длину сверяем строже (fakeVideo strict). */
    var LOOSE = ['vkmovie', 'rutubemovie', 'vk', 'rutube', 'vk video', 'vkvideo'];
    var SHOWY_BAL = ['fxapi', 'hdvb', 'kodik', 'veoveo'], SHOWY_SKIP = ['cdnvideohub', 'vibix', 'filmixrezka'];
    var LAMPAC_BAL = ['hdvb', 'veoveo', 'spectre', 'kinobase'],
        LAMPAC_SKIP = ['collaps', 'zetflix', 'cdnvideohub', 'kinogo', 'vibix', 'kodik', 'vidlink', 'vidsrc', 'videasy', 'movpi', 'smashystream', 'uakino', 'geosaitebi', 'pizdatoehd', 'kinoflix'];
    var LIST = [
        /* plain: откат на http разрешён и там, где https уже открывался. https://z01.online/live — загрузчик в 5 строк: сам
         * код Z01 он берёт по http (http://ru.z01.online/online.js), и запросы плагина идут по http (s1–s3.z01.online) —
         * запрет отката (пентест 2026-11-05) здесь ничего не защищает. А 2026-11-22 z01.online сменил сертификат на
         * Let's Encrypt нового поколения (YE2 → Root YE → X2 → X1, только ECDSA) — как у skaz.tv, до которого приложение на
         * домашнем ТВ владельца не достучалось: на таких ТВ Z01, «запомнивший» https, не загрузился бы больше никогда. */
        { id: 'z01', key: 'bs_src_z01', name: 'Z01', url: 'http://z01.online/live', comp: ['lampac_z'], on: true, https: true, plain: true,
          note: 'Есть реклама',
          match: function (b) { return /^Z01\b/i.test(sub(b)); } },
        // запасной адрес — зеркало автора на surge.sh: GitHub закрыт у человека — Online Mod всё равно грузится
        { id: 'online_mod', key: 'bs_src_online_mod', name: 'Online Mod', url: 'http://nb557.github.io/plugins/online_mod.js', comp: ['online_mod'], group: 'online_mod', on: true, https: true, ready: '.online.selector', item: '.online.selector', bal: OM_BAL, skip: OM_SKIP,
          // третье — тот же файл автора через jsDelivr (raw.githubusercontent.com отдаёт text/plain + nosniff: как скрипт
          // браузер его не выполнит)
          alt: ['https://nb557.surge.sh/online_mod.js', 'http://nb557.surge.sh/online_mod.js', 'https://cdn.jsdelivr.net/gh/nb557/plugins@main/online_mod.js'],
          note: 'Без рекламы', match: hasCls('view--online_mod') },
        { id: 'vod_llpp', key: 'bs_src_vod_llpp', name: 'VOD (llpp.in)', url: 'http://llpp.in/v/vod.js', comp: ['online_mod'], group: 'online_mod', https: true, ready: '.online.selector', item: '.online.selector', bal: OM_BAL, skip: OM_SKIP,
          note: 'Вместо Online Mod', match: hasCls('view--online_mod') },
        // Showy (showy.online) с 2026-11 без входа через @showybot ничего не показывает — вместо него его версия без
        // регистрации (smotret24, два зеркала; только http). Ключ прежний: кто включал Showy, получит эту.
        { id: 'showy', key: 'bs_src_showy', name: 'Showy без регистрации', url: 'http://smotret24.ru/online.js', alt: ['http://smotret24.com/online.js'],
          comp: ['smotret24', 'smotret24_ru', 'smotret24_com'], on: true, note: 'Без входа, до 1080p · есть реклама', match: hasCls('smotret24--button'), ready: '.online-prestige.selector', item: '.online-prestige--full.selector', bal: SHOWY_BAL, skip: SHOWY_SKIP },
        // MODS's: бесплатно Lumex (1080p) и Filmix (720p), остальное — платная подписка у самого плагина
        { id: 'modss', key: 'bs_src_modss', name: "MODS's", url: 'http://lampa.stream/modss', alt: ['http://modss.tv'], comp: ['modss_online', 'modss', 'mods'], https: true,
          note: 'Бесплатно Lumex и Filmix, остальное — платно', match: function (b) { return /mods/i.test(sub(b)) || b.hasClass('view--modss') || b.hasClass('view--modss_online') || b.hasClass('modss--button'); } },
        // Открытые серверы Lampac (владелец, 2026-12-05): без входа, много балансеров (Collaps, Zetflix, HDVB, Kinobase,
        // Vibix, Filmix…). Сервер частный — может пропасть, а его online.js шлёт серверу почту CUB и номер устройства и
        // выполняет код сервера (RCH) — как Z01 и Showy (тот же online.js Lampac). Только https: адрес сервера зашит в скрипт.
        // С 2026-12-05 akter-black включён по умолчанию (владелец: «не надо их отключать… он автоматом должен»): в сквозной
        // проверке с перебором балансеров он включил 81% (HDVB, VeoVeo, VK) — запас на случай, когда Z01 и Online Mod не ответят;
        // нового против них не добавил. maxvol
        // не показал ничего («Поиск не дал результатов» на всё) — выключен; включить можно в настройках. Вариант и серию под
        // заставкой жмём сами (autoTry).
        { id: 'lampac_akter', key: 'bs_src_lampac_akter', name: 'Lampac (akter-black)', url: 'https://lam.akter-black.com/online.js', comp: ['lampac'], only: 'lampac', flag: 'lampac_plugin', on: true,
          note: 'Без входа · много балансеров · сервер частный', match: lampacBtn('lampac_akter'), ready: '.online-prestige.selector', item: '.online-prestige--full.selector', bal: LAMPAC_BAL, skip: LAMPAC_SKIP },
        // Сквозная проверка 2026-12-05: api.ortified.ws на любой фильм отвечает 422 — Lordfilm не показал ничего (0 из 80).
        // Оставлен включённым (оживёт — заработает сам), но в поиске «Смотреть» стоит после работающих.
        // Lordfilm (github.com/lenorio/lenorio, 2.3.79): проверен в браузере — фильм и сериал, видео за доли секунды.
        // Закреплён на коммите, а не @main: автор не подменит код на ТВ незаметно; новую версию берём, проверив её
        // (sources-scan покажет изменения). Запасные — другие сети jsDelivr.
        { id: 'lordfilm', key: 'bs_src_lordfilm', name: 'Lordfilm', url: 'https://cdn.jsdelivr.net/gh/lenorio/lenorio@79710d2b24b5633265e9905684700e5bd4bf5724/plugins/lordfilm.js',
          alt: ['https://fastly.jsdelivr.net/gh/lenorio/lenorio@79710d2b24b5633265e9905684700e5bd4bf5724/plugins/lordfilm.js',
              'https://gcore.jsdelivr.net/gh/lenorio/lenorio@79710d2b24b5633265e9905684700e5bd4bf5724/plugins/lordfilm.js'],
          comp: ['lordfilm'], on: true, note: 'Без входа и рекламы', match: hasCls('view--lordfilm'), ready: '.lordfilm-item.selector', item: '.lordfilm-item.selector' },
        { id: 'lampac_maxvol', key: 'bs_src_lampac_maxvol', name: 'Lampac (maxvol)', url: 'https://lam.maxvol.pro/online.js', comp: ['lampac'], only: 'lampac', flag: 'lampac_plugin',
          note: 'Без входа · много балансеров · сервер частный, отвечает медленно', match: lampacBtn('lampac_maxvol'), ready: '.online-prestige.selector', item: '.online-prestige--full.selector', bal: LAMPAC_BAL, skip: LAMPAC_SKIP },
        // mitsu («Lumio», сервер Lampac): сквозная проверка 2026-12-06 — один, без остальных источников, включил 50+ из 63
        // новых названий (Zetflix, Phantom, VeoVeo…), вход не нужен, сертификат с цепочкой RSA. Тот же online.js Lampac, что у
        // akter-black (шлёт серверу почту CUB и номер устройства, выполняет код сервера) — поэтому выключен: это запас на
        // случай, когда akter-black пропадёт; включается в настройках вместо него (only: 'lampac' — работает один из трёх).
        { id: 'lampac_mitsu', key: 'bs_src_lampac_mitsu', name: 'Lampac (mitsu)', url: 'https://beta.mitsu.tv/api/online.js', comp: ['lampac'], only: 'lampac', flag: 'lampac_plugin',
          note: 'Без входа · много балансеров · сервер частный', match: lampacBtn('lampac_mitsu'), ready: '.online-prestige.selector', item: '.online-prestige--full.selector', bal: LAMPAC_BAL, skip: LAMPAC_SKIP },
        // gorsovet26 (проверка 2026-12-06): Lampac v1.9.2 по https, сервер частный, без входа. Сквозная проверка через
        // «Смотреть» этой сборки: 5 из 5 названий включились сами (Дюна 2021, Король Лев 1994, Шерлок S1E1, Зимородок S1E1,
        // Слово пацана S1E1) — 6-17 с до видео. Тот же online.js Lampac, что у akter-black и mitsu (шлёт серверу почту CUB
        // и номер устройства, выполняет код сервера) — поэтому выключен по умолчанию: запас на случай, когда akter-black
        // или mitsu пропадут; включается в настройках вместо них (only: 'lampac' — работает один сервер).
        { id: 'lampac_g26', key: 'bs_src_lampac_g26', name: 'Lampac (gorsovet26)', url: 'https://lampa.gorsovet26.ru/online.js', comp: ['lampac'], only: 'lampac', flag: 'lampac_plugin',
          note: 'Без входа · много балансеров · сервер частный', match: lampacBtn('lampac_g26'), ready: '.online-prestige.selector', item: '.online-prestige--full.selector', bal: LAMPAC_BAL, skip: LAMPAC_SKIP },
        { id: 'lampac_3set', key: 'bs_src_lampac_3set', name: 'Lampac (3set)', url: 'https://kino.3set.online/online.js', comp: ['lampac'], only: 'lampac', flag: 'lampac_plugin',
          note: 'Без входа · сервер частный', match: lampacBtn('lampac_3set', /^3set\b/i), ready: '.online-prestige.selector', item: '.online-prestige--full.selector', bal: ['hdvb', 'phantom'], skip: LAMPAC_SKIP },
        { id: 'lampac_ip', key: 'bs_src_lampac_ip', name: 'Lampac (88.218.62.180:9118)', url: 'http://88.218.62.180:9118/online.js', comp: ['lampac'], only: 'lampac', flag: 'lampac_plugin',
          note: 'Без входа · сервер частный · только http', match: lampacBtn('lampac_ip'), ready: '.online-prestige.selector', item: '.online-prestige--full.selector', bal: ['alloha', 'kinobase', 'showyeng', 'hdvb'], skip: LAMPAC_SKIP,
          avail: function () { return !pageHttps(); } },          // на https-странице браузер не загрузит http-скрипт,
        // Модуль приложения: дополнительный источник только у сериалов из его таблицы, после основных бесплатных.
        { id: 'turkru', key: 'bs_src_turkru', name: 'Турецкие сериалы', own: true, comp: ['bs_turkru'], on: true,
          note: 'Турецкие сериалы в русской озвучке · без входа', match: hasCls('view--bs_turkru'), ready: '.bs-turkru__row.selector', item: '.bs-turkru__ep.selector',
          avail: function () { return !!(window.BSTurkRu && window.BSTurkRu.allowed()); } },
        // arkmv («Онлайн Stream», http://arkmv.ru/vod) убран в 2.3.78: адрес плагина отвечает 404, каталоги пишут «не работает»
    ];
    var SKAZ_COMP = ['lampacskaz'];

    function byId(id) { for (var i = 0; i < LIST.length; i++) if (LIST[i].id === id) return LIST[i]; return null; }
    /** «Только один из них»: имя группы (group) или набора (only), иначе ''. */
    function excl(s) { return s.group || s.only || ''; }
    // бесплатные Z01 и Online Mod включены по умолчанию — «Смотреть» ищет фильм во всех источниках по очереди
    function enabled(s) { return on(s.key, !!s.on) && (!s.avail || s.avail()); }

    /** Чья это кнопка на карточке: id плагина из списка, 'skaz' или ''. */
    function owner(btn) {
        for (var i = 0; i < LIST.length; i++) if (LIST[i].match(btn)) return LIST[i].id;
        var s = sub(btn), text = $.trim(btn.text());
        if (/skaz/i.test(s) || btn.hasClass('lampac--button') || /^(Онлайн|Online)$/i.test(text)) return 'skaz';
        return '';
    }
    /* Нет доступа (Skaz без подписки, платный балансер): источник сказал «нет доступа» — помним DENIED_LIFE и в поиске
     * «Смотреть» ставим его последним, а главным берём первый бесплатный: без подписки человек сразу попадает туда, где
     * видео есть, а не ждёт отказа платного каждый раз. Выбрал главный в настройках сам — отметку снимаем. */
    var DENIED_LIFE = 7 * 86400000;
    function denied(id, now) {
        var t = parseInt(lsGet('bs_src_denied_' + id) || '0', 10) || 0;
        return (t > 0 && (now || Date.now()) - t < DENIED_LIFE) || (id === 'skaz' && skazQuiet(now));
    }
    function markDenied(id) { if (id && id.indexOf('x:') !== 0) lsSet('bs_src_denied_' + id, String(Date.now())); }
    function clearDenied(id) { try { window.localStorage.removeItem('bs_src_denied_' + id); } catch (e) {} }
    /* Skaz сказал «нет доступа». Сам ответ бывает ложным: один балансер, сбой сервера Skaz — на «Офис тв» 2026-12-10 подписка
     * работала, а Skaz неделю стоял последним. Поэтому переспрашиваем сервер Skaz с теми же email и uid, что шлёт его плагин:
     * accsdb или blocked — подписки правда нет, помним DENIED_LIFE; список видео — доступ есть; нет ответа — не помним. */
    var SKAZ_CHECK = ['online3.skaz.tv', 'online5.skaz.tv'], SKAZ_CHECK_WAIT = 10000, SKAZ_QUIET = 2 * 3600000, SKAZ_RETRY = 30000, skazChecking = 0;
    /** Ответ сервера Skaz: 'denied' — accsdb/blocked, 'ok' — список видео, '' — непонятно (ошибка, не JSON, другой объект). */
    function skazAnswer(text) {
        var j = null;
        try { j = JSON.parse(text); } catch (e) { return ''; }
        if (Object.prototype.toString.call(j) === '[object Array]') return 'ok';
        return j && (j.accsdb || j.blocked) ? 'denied' : '';
    }
    /** Перепроверка не дала ответа и через SKAZ_RETRY (оба сервера молчат, https-страница не пускает http) — SKAZ_QUIET не начинаем с Skaz,
     *  чтобы человек без подписки не ждал его отказа на каждом «Смотреть»; отказом на 7 дней это не считаем. */
    function skazQuiet(now) { var t = parseInt(lsGet('bs_src_skaz_quiet') || '0', 10) || 0; return t > 0 && (now || Date.now()) - t < SKAZ_QUIET; }
    function skazRecheck(done) {
        if (skazChecking && Date.now() - skazChecking < SKAZ_RETRY + 5 * (SKAZ_CHECK_WAIT + 2000)) return;
        skazChecking = Date.now();
        var email = '', uid = '', was = denied('skaz'), proto = pageHttps() ? 'https://' : 'http://';
        try { email = String(Lampa.Storage.get('account_email', '') || ''); uid = String(Lampa.Storage.get('lampac_unic_id', '') || ''); } catch (e) {}
        email = email || lsGet('account_email') || ''; uid = uid || lsGet('lampac_unic_id') || '';
        var q = '/lite/events?id=550&title=Fight%20Club&original_title=Fight%20Club&serial=0&year=1999' +
            (email ? '&account_email=' + encodeURIComponent(email) : '') + (uid ? '&uid=' + encodeURIComponent(uid) : '');
        function finish(r) {
            skazChecking = 0;
            if (r === 'denied') { markDenied('skaz'); lsDel('bs_src_skaz_quiet'); }
            else if (r === 'ok') { clearDenied('skaz'); lsDel('bs_src_skaz_quiet'); }
            else lsSet('bs_src_skaz_quiet', String(Date.now()));
            log('Skaz: перепроверка', r === 'denied' ? 'подписки нет' : r === 'ok' ? 'доступ есть' : 'без ответа — отказ не помним');
            if (r === 'denied' && !was) noty('Skaz — по подписке, её нет. «Смотреть» начинает с бесплатного источника');
            if (done) done(r);
        }
        var again = false;
        (function ask(i) {
            // сервер Skaz бывает медленным (Офис тв 2026-12-10: первый раз оба молчали 10 с, через минуту — ответ за 0,2 с)
            if (i >= SKAZ_CHECK.length) {
                if (again || typeof XMLHttpRequest === 'undefined') return finish('');
                again = true;
                try { setTimeout(function () { ask(0); }, SKAZ_RETRY); } catch (e) { finish(''); }
                return;
            }
            var x, over = false, dog = 0;
            function next() { if (over) return; over = true; clearTimeout(dog); try { x.abort(); } catch (e) {} ask(i + 1); }
            try { x = new XMLHttpRequest(); x.open('GET', proto + SKAZ_CHECK[i] + q, true); x.timeout = SKAZ_CHECK_WAIT; } catch (e) { return ask(i + 1); }
            x.onload = function () {
                if (over) return;
                var r = x.status === 200 ? skazAnswer(x.responseText) : '';
                if (!r) return next();
                over = true; clearTimeout(dog);
                finish(r);
            };
            x.onerror = next; x.ontimeout = next; x.onabort = next;
            try { x.send(); } catch (e) { return next(); }
            if (!over) dog = setTimeout(next, SKAZ_CHECK_WAIT + 2000);   // старые движки не знают x.timeout
        })(0);
    }
    /* Skaz — по подписке Skaz (владелец, 2026-12-01): без входа «Смотреть» по умолчанию идёт не через Skaz, а через
     * бесплатный источник. Пользователь Skaz — тот, кого узнаёт сам плагин Skaz: SkazUI.loggedIn() в skaz.tv/onlines.js
     * = непустой account_email (вход в CUB или активация устройства Skaz, там же пишется skaz_account_key), — или тот,
     * кто сам добавил плагин Skaz в «Расширения» Lampa (ключ plugins; плагины Skaz, что грузит byskaz, туда не пишутся). */
    var SKAZ_PLUGIN = /^(https?:)?\/\/([a-z0-9-]+\.)*(skaz\.tv|skaztv\.online|skaztv\.top|skaz\.team)\//i;
    function lsFilled(k) { var v = lsGet(k); return !!v && v !== '""' && v !== 'null' && v !== 'false'; }
    function ownSkazPlugin() {
        var list = null;
        try { list = JSON.parse(lsGet('plugins') || '[]'); } catch (e) { return false; }
        if (Object.prototype.toString.call(list) !== '[object Array]') return false;
        for (var i = 0; i < list.length; i++) {
            var p = list[i], url = typeof p === 'string' ? p : p && (p.url || p.link);
            if (url && SKAZ_PLUGIN.test(String(url)) && (typeof p === 'string' || p.status === undefined || +p.status)) return true;
        }
        return false;
    }
    function skazUser() { return lsFilled('account_email') || lsFilled('skaz_account_key') || ownSkazPlugin(); }
    /* Ложные «нет доступа» прежних версий (до 2.4.30). Серверы Lampac (Z01, Showy, akter) на ненайденный фильм отвечают
     * accsdb — мы помнили это 7 дней как «нет доступа» и навсегда меняли главный источник: после одного такого названия
     * «Смотреть» начинал с Online Mod, а Z01 шёл последним. Один раз снимаем эти отметки у бесплатных источников (у
     * серверов без входа настоящего «нет доступа» не бывает) и главный источник, сменённый тогда автоматически. Кто его сменил, прежние версии не записывали, поэтому сбрасываем только тот, что
     * выбрал бы сам старый автомат: первый включённый бесплатный источник без отметки отказа (обычно Online Mod при
     * отказе Z01) — и только если был отказ у Z01 или, у пользователя Skaz, у Skaz. Любой другой главный источник
     * (например Showy при отказе Z01) человек выбрал сам, пусть и давно, — не трогаем; выбранный после этой версии
     * (bs_src_main_by = user) — тоже. Отметку отказа Skaz (он по подписке, отказ может быть настоящим) снимаем, только
     * когда сбрасываем главный источник: иначе Skaz сразу уступил бы место тому же источнику; настоящий отказ вернётся
     * при первой же попытке. */
    var MIG_KEY = 'bs_src_mig', MIG_VER = '4';
    function lsDel(k) { try { window.localStorage.removeItem(k); } catch (e) {} }
    function migrate() {
        var was = lsGet(MIG_KEY);
        if (was === MIG_VER) return false;
        var changed = was === '2' || was === '3' ? false : migrate2();
        /* 3 (2.4.33): ложный отказ Skaz до этой версии сам делал главным бесплатный источник навсегда (Офис тв, 2026-12-10:
         * подписка есть, а главный — Lampac). У пользователя Skaz снимаем и отметку, и такой автоматический выбор; настоящий
         * отказ вернётся через перепроверку сервера Skaz. Выбранное человеком (bs_src_main_by = user) не трогаем. */
        if (was !== '3' && lsGet('bs_src_main_by') === 'auto' && lsGet('bs_src_denied_skaz') && skazUser()) {
            var main3 = lsGet('bs_src_main') || '';
            lsDel('bs_src_denied_skaz'); lsDel('bs_src_main_by');
            try { Lampa.Storage.set('bs_src_main', ''); } catch (e) {}
            lsDel('bs_src_main');
            changed = true;
            log('главный источник «' + main3 + '» был выбран из-за отказа Skaz — снова Skaz', mainId());
        }
        /* 4 (аудит 2026-12-14 A2): один «жёсткий» отказ бесплатного главного источника навсегда делал главным следующий
         * (bs_src_main_by = auto), и вход в Skaz потом не делал главным Skaz. Теперь отказ живёт 7 дней (mainId обходит
         * источник с отметкой), а прежнюю запись автомата снимаем. Выбранное человеком (user) не трогаем. */
        if (lsGet('bs_src_main_by') === 'auto') {
            var main4 = lsGet('bs_src_main') || '';
            lsDel('bs_src_main_by');
            try { Lampa.Storage.set('bs_src_main', ''); } catch (e) {}
            lsDel('bs_src_main');
            changed = true;
            log('главный источник «' + main4 + '» выбрал автомат — снова по умолчанию', mainId());
        }
        lsSet(MIG_KEY, MIG_VER);
        return changed;
    }
    function migrate2() {
        var hadZ = !!lsGet('bs_src_denied_z01'), hadSk = !!lsGet('bs_src_denied_skaz'), main = lsGet('bs_src_main') || '', i, changed = false;
        var pick = '';                                           // что выбрал бы старый автомат: первый включённый без отметки отказа
        for (i = 0; i < LIST.length && !pick; i++) if (enabled(LIST[i]) && !lsGet('bs_src_denied_' + LIST[i].id)) pick = LIST[i].id;
        for (i = 0; i < LIST.length; i++) if (lsGet('bs_src_denied_' + LIST[i].id)) { lsDel('bs_src_denied_' + LIST[i].id); changed = true; }
        var auto = !!main && main !== 'skaz' && main === pick && lsGet('bs_src_main_by') !== 'user' && (hadZ || (hadSk && skazUser()));
        if (auto) {
            if (hadSk) lsDel('bs_src_denied_skaz');
            try { Lampa.Storage.set('bs_src_main', ''); } catch (e) {}
            lsDel('bs_src_main');                                // ключа быть не должно: mainId() берёт источник по умолчанию
            changed = true;
            log('главный источник «' + main + '» был выбран из-за ложного «нет доступа» — снова по умолчанию', mainId());
        }
        return changed;
    }
    /** Первый включённый бесплатный источник с доступом — по порядку LIST (Z01, Online Mod, Lordfilm, Showy…) или ''. */
    function firstFree() {
        for (var i = 0; i < LIST.length; i++) if (!LIST[i].own && enabled(LIST[i]) && !denied(LIST[i].id)) return LIST[i].id;
        return '';
    }
    /** Главный источник: выбранный человеком (bs_src_main), если он включён и доступен; не выбирал — Skaz у пользователя
     *  Skaz, иначе первый бесплатный. Нет доступа — Skaz (у пользователя Skaz), потом первый доступный бесплатный. */
    function mainId() {
        // выбор автомата прежних версий (bs_src_main_by = auto) главным не считаем — правило 22, аудит 2026-12-14 A2
        var sk = skazUser(), id = (lsGet('bs_src_main_by') !== 'auto' && lsGet('bs_src_main')) || (sk ? 'skaz' : firstFree() || 'skaz'), s = byId(id);
        if (id !== 'skaz' && !(s && enabled(s) && !s.own)) id = sk ? 'skaz' : firstFree() || 'skaz';
        if (!denied(id)) return id;
        if (id !== 'skaz' && sk && !denied('skaz')) return 'skaz';   // подписка Skaz есть — он раньше бесплатных
        return firstFree() || id;
    }
    function isMain(btn) {
        var who = owner(btn), main = mainId();
        if (main !== 'skaz' && who === main) return true;
        // плагины одной группы рисуют одинаковую кнопку — главный из группы узнаём по группе
        var m = byId(main), w = byId(who);
        if (m && w && m.group && m.group === w.group) return true;
        return main === 'skaz' && who === 'skaz';
    }
    /** Кнопка Skaz наверняка — по подписи «by Skaz»; класс lampac--button бывает и у других плагинов на Lampac. */
    function skazSure(btn) { return /skaz/i.test(sub(btn)); }
    /**
     * Кнопка для «Смотреть» среди кнопок карточки (массив jQuery). Сначала точная кнопка Skaz, потом похожая.
     * fallback — плагин главного источника так и не добавил кнопку (не загрузился): тогда следующий по порядку поиска.
     */
    function pick(btns, fallback) {
        var main = mainId(), i, loose = null;
        // главным человек выбрал торренты — «Смотреть» Sunic Apps (классический вид) открывает их список раздач
        if (torrentMain() && torrentBtn(btns)) return torrentBtn(btns);
        for (i = 0; i < btns.length; i++) {
            if (main === 'skaz' ? isMain(btns[i]) && skazSure(btns[i]) : isMain(btns[i])) return btns[i];
            if (!loose && isMain(btns[i])) loose = btns[i];
        }
        if (loose) return loose;
        if (!fallback) return null;
        // главный — Skaz, а его кнопки нет (страница по https: Skaz работает только по http) — первый другой источник
        if (main === 'skaz') {
            for (i = 0; i < btns.length; i++) { var w = owner(btns[i]); if (w && w !== 'skaz') return btns[i]; }
            return null;
        }
        // главный не загрузился — следующий по порядку поиска (без входа в Skaz он последний: правило 22, аудит A1)
        var c = candidates(btns);
        if (c.length) return c[0].btn;
        for (i = 0; i < btns.length; i++) if (skazSure(btns[i])) return btns[i];
        for (i = 0; i < btns.length; i++) if (owner(btns[i]) === 'skaz') return btns[i];
        return null;
    }

    /** Включить через источник key (id из списка, 'skaz' или 'x:подпись'; нет его кнопки или key пуст — первый по порядку
     *  поиска, как «Смотреть»): поиск по источникам, заставка, ОК на кнопке плагина. body — карточка. true — нажали. */
    function playOn(body, card, key) {
        var btns = [];
        if (!body || !card || !card.id) return false;
        body.find('.buttons--container > .full-start__button').each(function () { btns.push($(this)); });
        /* Торренты выбраны для этого названия (экран «Источник») или главным (настройки) — сразу список раздач ядра, без
         * заставки и перебора. Выбранный для названия онлайн-источник главнее главного (как у остальных). Торренты потом
         * выключили (кнопки ядра нет или она спрятана) — выбор не в счёт: ищем по онлайн-источникам. */
        var tb = torrentBtn(btns);
        if (tb && (key === TORRENTS || (!key && torrentMain()))) { log('торренты', key ? 'выбраны для этого названия' : 'главный источник'); return torrentOpen(tb, card); }
        if (key === TORRENTS) key = '';
        var list = candidates(btns, card), hit = null, i;
        if (key) for (i = 0; i < list.length && !hit; i++) if (sameSource(list[i].key, key)) hit = list[i];
        // плагины ещё грузятся (источники после главной), а кнопки нужного (выбранного или главного) нет — ждём его, а не
        // запасной: false — «Стрим» спросит снова (seriesGo/filmPlay, пока pending)
        if (!hit && deferWaitFor(list, key)) return false;
        // источник, где под этим названием другое видео (подделка, тёзка — bs_src_fake), сам первым не берём
        if (!hit) for (i = 0; i < list.length && !hit; i++) if (!isFake(card.id, list[i].key)) hit = list[i];
        if (!hit) hit = list[0];
        if (!hit) return false;
        startSearch(card.id, hit.key);
        // источник назвал человек (экран «Источник» или тот, где он смотрел этот сериал) — см. veilStep finishOther
        if (search && key && sameSource(hit.key, key)) search.chosen = hit.key;
        veilOn(card);
        hit.btn.trigger('hover:enter');
        return true;
    }
    /** Источники для экрана «Источник» «Стрима»: [{key, name, on, loaded, denied, skazLogin}] по порядку поиска (rule 22),
     *  без сетевых запросов — только то, что известно: включён ли, загрузился ли плагин (есть кнопка на карточке —
     *  btns), помнится ли «нет доступа» (7 дней), нужен ли вход в Skaz. */
    function sourcesInfo(btns) {
        var out = [], seen = {}, have = {}, ids = order(), cands = candidates(btns || []), i;
        for (i = 0; i < cands.length; i++) have[cands[i].key] = cands[i].btn;
        var add = function (key) {
            if (seen[key]) return;
            seen[key] = 1;
            var s = byId(key), btn = null;
            for (var k in have) if (have.hasOwnProperty(k) && sameSource(k, key)) btn = have[k];
            if (s && s.own && !btn) return;                       // свой источник — только у сериалов из его таблицы
            out.push({ key: key, name: key.indexOf('x:') === 0 ? key.slice(2) : nameOf(key), on: key === 'skaz' || key.indexOf('x:') === 0 || !!(s && enabled(s)),
                loaded: !!btn, denied: denied(key), skazLogin: key === 'skaz' && !skazUser() });
        };
        for (i = 0; i < ids.length; i++) add(ids[i]);
        for (i = 0; i < cands.length; i++) add(cands[i].key);
        // торренты включены (кнопка ядра на карточке видна) — последней строкой: выбор для этого названия, как у остальных
        if (torrentBtn(btns || [])) out.push({ key: TORRENTS, name: nameOf(TORRENTS), on: true, loaded: true, denied: false, skazLogin: false });
        return out;
    }

    /* ---------- торренты — последний источник (владелец 2026-12-16: «если пользователи добавляют источники типа
     * торрента, оно должно в автоподборе стоять, а не отдельной кнопкой») ----------
     * Торренты включены в Lampa — парсер включил сам человек или плагин (torr.to и т. п.): тогда ядро показывает на карточке
     * кнопку .view--torrent (без hide). Где ядро торренты прячет (сборка без торрентов, lampa_settings.torrents_use = false,
     * кнопка с hide), их нет и у нас. Своего поиска раздач нет: открываем экран ядра — его же кнопкой карточки (ОК ядра),
     * сериал ядро ищет само. Раздачу человек выбирает сам — сами ничего не включаем.
     *  — экран «Источник» «Стрима»: строка «Торренты» последней (sourcesInfo), выбор — для названия (bs_stream_src);
     *  — настройки «Главный источник для «Смотреть»»: «Торренты» (bs_src_main = torrents, bs_src_main_by = user) —
     *    «Смотреть» сразу открывает список раздач (playOn, pick). mainId() остаётся онлайн-источником: им начинается
     *    автоподбор, если торренты выключат;
     *  — автоподбор: торренты всегда последние — только когда ни один онлайн-источник не нашёл или не включил видео
     *    (giveUp, список кончился), и только если автоподбор включён и поиск не отменён «Назад». Главный источник при этом
     *    не трогаем: выбор человека главнее (правило 22; прежние версии меняли bs_src_main сами — это вредило). */
    var TORRENTS = 'torrents';
    function torrentsOn() {
        try { if (window.lampa_settings && window.lampa_settings.torrents_use === false) return false; } catch (e) {}
        var v = null;
        try { v = typeof Lampa.Storage.field === 'function' ? Lampa.Storage.field('parser_use') : Lampa.Storage.get('parser_use', false); } catch (e) { v = lsGet('parser_use'); }
        return v === true || v === 'true';
    }
    /** Главным для «Смотреть» человек выбрал торренты, и они включены. */
    function torrentMain() { return lsGet('bs_src_main') === TORRENTS && lsGet('bs_src_main_by') !== 'auto' && torrentsOn(); }
    function isTorrent(btn) { try { return !!(btn && btn.hasClass('view--torrent')); } catch (e) { return false; } }
    /** Кнопка торрентов ядра среди кнопок карточки — только видимая (ядро прячет её, когда торренты выключены). */
    function torrentBtn(btns) {
        for (var i = 0; i < (btns || []).length; i++) if (isTorrent(btns[i]) && !btns[i].hasClass('hide')) return btns[i];
        return null;
    }
    /** Открыть список раздач ядра (его обработчик ОК на кнопке; $.trigger до addEventListener ядра не доходит). */
    function torrentOpen(btn, card) {
        if (!btn) return false;
        var B = window.BSStream, el = btn.jquery ? btn[0] : btn;
        try { if (B && card && typeof B.episodeDrop === 'function') B.episodeDrop(card); } catch (e) {}   // серию «Стрима» не навязываем
        try { if (B && typeof B.watchDone === 'function') B.watchDone(); } catch (e) {}
        try { if (el && el.dispatchEvent && Lampa.Utils && typeof Lampa.Utils.trigger === 'function') { Lampa.Utils.trigger(el, 'hover:enter'); return true; } } catch (e) {}
        try { btn.trigger('hover:enter'); return true; } catch (e) { return false; }
    }
    /** Перебор кончился на карточке (btns — её кнопки), онлайн не нашлось: торренты, если включены. true — открыли. */
    function torrentLast(s, btns) {
        var tb = torrentBtn(btns), card = veil && veil.card;
        if (!tb || !autoOn() || search !== s || wasCancelled(s.id)) return false;
        search = null;
        veilOff();
        log('поиск: онлайн не нашлось — торренты', triedSay(s));
        notyOut(s.fallback ? 'Онлайн не включилось — показываем торренты' : 'Онлайн не нашлось — показываем торренты');
        return torrentOpen(tb, card);
    }

    /* ---------- свой набор общих ключей у каждого плагина ---------- */

    var SHARED = ['online_balanser', 'active_balanser', 'online_last_balanser', 'online_watched_last'];
    function compOwner(comp) {
        comp = String(comp || '');
        if (SKAZ_COMP.indexOf(comp) >= 0) return 'skaz';
        for (var i = 0; i < LIST.length; i++) {
            if (LIST[i].comp.indexOf(comp) < 0) continue;
            // сервер Lampac: экран наш, только если работает скрипт этого источника (иначе это свой Lampac человека)
            if (LIST[i].only) { if (owned(LIST[i])) return LIST[i].id; continue; }
            return LIST[i].group || LIST[i].id;
        }
        return '';
    }
    function storeGet(k) { try { return Lampa.Storage.get(k, ''); } catch (e) { return lsGet(k) || ''; } }
    function storeSet(k, v) { try { Lampa.Storage.set(k, v); } catch (e) { lsSet(k, typeof v === 'string' ? v : JSON.stringify(v)); } }

    /** Экран плагина next открывается — сохранить ключи прежнего хозяина, вернуть свои. */
    function swapTo(next) {
        var cur = lsGet('bs_src_owner') || 'skaz';
        if (!next || next === cur) return false;
        var snap = {}, saved = null, i;
        for (i = 0; i < SHARED.length; i++) snap[SHARED[i]] = storeGet(SHARED[i]);
        var json = JSON.stringify(snap);
        lsSet('bs_src_snap_' + cur, json);
        // память переполнена — снимок не записался: ключи не меняем, иначе выбор прежнего хозяина потерян
        if (lsGet('bs_src_snap_' + cur) !== json) { log('снимок ключей не записался — остаюсь на', cur); return false; }
        try { saved = JSON.parse(lsGet('bs_src_snap_' + next) || 'null'); } catch (e) { saved = null; }
        // впервые — с чистого листа: чужой выбор (например, источник Skaz) новому плагину не достаётся
        for (i = 0; i < SHARED.length; i++) storeSet(SHARED[i], saved && saved[SHARED[i]] !== undefined ? saved[SHARED[i]] : '');
        lsSet('bs_src_owner', next);
        return true;
    }
    /** Общий ключ k (например, online_watched_last) плагина src: хозяин ключей сейчас он — из памяти Lampa, иначе из его
     *  снимка (bs_src_snap_<кто>). Снимка ещё нет — null. На карточке хозяин — Skaz, и «Продолжить» читало чужую память. */
    function sharedOf(src, k) {
        var s = byId(src), who = src === 'skaz' ? 'skaz' : s ? s.group || s.id : '';
        for (var i = 0; !who && i < LIST.length; i++) if (LIST[i].group === src) who = src;   // src — уже имя группы (compOwner)
        if (!who || SHARED.indexOf(k) < 0) return null;
        if ((lsGet('bs_src_owner') || 'skaz') === who) return storeGet(k);
        var snap = null;
        try { snap = JSON.parse(lsGet('bs_src_snap_' + who) || 'null'); } catch (e) { snap = null; }
        return snap && snap[k] !== undefined ? snap[k] : null;
    }
    /** Значения общего ключа k у всех плагинов: сначала действующее, потом из снимков (по порядку поиска). */
    function sharedAll(k) {
        var out = [storeGet(k)], cur = lsGet('bs_src_owner') || 'skaz', ids = ['skaz'].concat(LIST.map(function (x) { return x.group || x.id; })), seen = {};
        for (var i = 0; i < ids.length; i++) {
            if (ids[i] === cur || seen[ids[i]]) continue;
            seen[ids[i]] = 1;
            var v = sharedOf(ids[i], k);
            if (v) out.push(v);
        }
        return out;
    }
    function onActivity(e) {
        if (pf && !pfAlive(pf)) pfStop();                        // ушли с карточки — проверка заранее кончается сразу
        // запомненная карточка закрылась — её событие (и DOM) не держим
        try { if (e && e.type === 'destroy' && lastFull && e.object === lastFull.object) lastFull = null; } catch (x) {}
        // карточка или экран источника открылись — отложенные плагины нужны сейчас (ссылка с ТВ, бот, «Продолжить»)
        try { if (e && e.type === 'init' && (e.component === 'full' || compOwner(e.component))) deferFire('карточка'); } catch (x) {}
        if (!e || (e.type !== 'init' && e.type !== 'archive')) return;
        if (e.type === 'init' && e.component === 'full' && identitySession && !identitySession.ended && !identitySession.cancelled) {
            var nextCard = e.object && (e.object.movie || e.object.card), nextId = nextCard ? nextCard.id : e.object && e.object.id;
            if (nextId && nextId != identitySession.card.id) { identityCancel(); try { cancelled = { id: identitySession.card.id, at: Date.now() }; blockLate(); } catch (x) {} searchStop(); search = null; veilOff(); }
        }
        try { if (e.type === 'init') lateScreen(e); } catch (x) {}
        // вне экранов сторонних плагинов ключи — Skaz: их читают «продолжить» и автопереход (bscontinue, bsfix)
        swapTo(compOwner(e.component) || 'skaz');
        // экран источника открывают и без нашей заставки (кнопка плагина) — о тёзке узнаём и тут (см. twinLook)
        try { if (e.type === 'init' && compOwner(e.component) && e.object && e.object.movie) twinLook(e.object.movie); } catch (x) {}
    }

    /* ---------- подключение ---------- */

    function loaded(url) {
        try {
            var list = Lampa.Plugins && Lampa.Plugins.get ? Lampa.Plugins.get() : [];
            for (var i = 0; i < list.length; i++) if (list[i] && list[i].url === url) return true;   // человек уже добавил сам
        } catch (e) {}
        return false;
    }
    /* Состояние загрузки плагина: 'busy' — идёт, 'ok' — подключён, число — когда все адреса не открылись.
     * Не открылся (сеть пропала на минуту) — пробуем снова при следующем запросе, но не чаще RETRY_MS. */
    var done = {}, RETRY_MS = 60000;
    /* Сначала https (исполняемый скрипт по открытому http можно подменить по дороге); у кого его нет (s.https false) —
     * как было, http. https не открылся (старый TLS на ТВ, кривой сертификат у хоста) — тогда http, с отметкой в журнале:
     * у каждого адреса есть запасной. Страница по https (браузер) — http браузер всё равно не пустит, его не пробуем. */
    function pageHttps() { try { return window.location.protocol === 'https:'; } catch (e) { return false; } }
    function urlFor(s) { return s.https ? s.url.replace(/^http:\/\//, 'https://') : s.url; }
    /** Адреса плагина по порядку: https основного, его http (если https не открылся), затем зеркала (alt).
     *  Страница по https — http-адреса браузер не пустит, их не пробуем. */
    function urlsFor(s) {
        var list = [urlFor(s)], https = pageHttps(), i;
        if (list[0] !== s.url) list.push(s.url);
        for (i = 0; s.alt && i < s.alt.length; i++) list.push(s.alt[i]);
        // https у этого плагина уже открывался на этом ТВ — на http больше не откатываемся: иначе тот, кто на пути
        // (чужой Wi-Fi), мог бы заблокировать 443 и подсунуть свой код по http (пентест 2026-11-05)
        var tls = https || (!s.plain && lsGet('bs_src_tls_' + s.id) === '1');
        var out = list.filter(function (u, k) { return list.indexOf(u) === k && (k === 0 || !tls || /^https:/.test(u)); });
        /* Скорость: какой адрес открылся в прошлый раз — с него и начинаем (bs_src_url_<id> = «время|адрес»): основной
         * хост закрыт у человека — не ждём его при каждом запуске. Только адрес из разрешённых сейчас (out), http никогда
         * не встаёт перед https; помним URL_LIFE (потом основной пробуем снова), не открылся — забываем (load). */
        var saved = '', rec = String(lsGet('bs_src_url_' + s.id) || '').split('|'), at = parseInt(rec[0], 10);
        if (rec.length === 2 && isFinite(at) && Date.now() >= at && Date.now() - at < URL_LIFE && out.indexOf(rec[1]) >= 0) saved = rec[1];
        if (saved) {
            var pos = out.indexOf(saved);
            // plain (Z01): https на этом ТВ не открывается, а http открылся — с него и начинаем (URL_LIFE, потом https снова)
            if (pos > 0 && (!/^http:/.test(saved) || /^http:/.test(out[0]) || (s.plain && !https))) out.unshift(out.splice(pos, 1)[0]);
        }
        return out.length ? out : list.slice(0, 1);
    }
    /* L1: Lampa ждёт скрипт 60 с — «чёрная дыра» https задерживала запасной адрес на минуту. Ждём сами LOAD_MS и идём
     * дальше; поздний ответ брошенного адреса не считаем (fin). */
    var LOAD_MS = 12000, URL_LIFE = 3 * 86400000, HEDGE_MS = 3000, PROBE_GRACE = 2500;
    function rememberUrl(s, url) {
        var key = 'bs_src_url_' + s.id, old = String(lsGet(key) || '').split('|'), at = parseInt(old[0], 10);
        if (old.length === 2 && old[1] === url && isFinite(at) && Date.now() - at < URL_LIFE) return;
        lsSet(key, Date.now() + '|' + url);
    }
    /* Скорость: адрес молчит, а запасной жив — не ждём все LOAD_MS. Два скрипта одного плагина разом грузить нельзя
     * (две кнопки), поэтому через HEDGE_MS спрашиваем хосты коротким запросом (HEAD, no-cors: ответ не читаем, важно
     * только, что хост ответил) — этот адрес и запасные. Запасной ответил, а этот за PROBE_GRACE после того — нет:
     * бросаем его и грузим с ответившего (bad(адрес)). Этот ответил — он просто медленный, ждём прежний срок.
     * Нет fetch (старый Tizen) или никто не ответил — как раньше. */
    function put(url, ok, bad, s, remaining) {
        var fin = false, t = null, hedge = null, grace = null;
        var end = function (good, alternate) { if (fin) return; fin = true; if (t !== null) clearTimeout(t); if (hedge !== null) clearTimeout(hedge); if (grace !== null) clearTimeout(grace); if (good) ok(); else bad(alternate); };
        if (typeof setTimeout === 'function') t = setTimeout(function () { log('не ответил за ' + LOAD_MS / 1000 + ' с', url); end(false); }, LOAD_MS);
        if (typeof window.fetch === 'function' && remaining && remaining.length && typeof setTimeout === 'function') hedge = setTimeout(function () {
            if (fin) return;
            var current = false, alternate = false, alternateUrl = '', probed = [url].concat(remaining), j;
            function maybeSwitch() {
                if (fin || current || !alternate || grace !== null) return;
                grace = setTimeout(function () { if (!fin && !current && alternate && !(s && registered(s))) end(false, alternateUrl); }, PROBE_GRACE);
            }
            for (j = 0; j < probed.length; j++) (function (probeUrl) {
                try {
                    var req = window.fetch(probeUrl, { method: 'HEAD', mode: 'no-cors', cache: 'no-store' });
                    if (req && typeof req.then === 'function') req.then(function () {
                        if (fin) return;
                        if (probeUrl === url) { current = true; if (grace !== null) { clearTimeout(grace); grace = null; } }
                        else { alternate = true; if (!alternateUrl) alternateUrl = probeUrl; maybeSwitch(); }
                    }, function () {});
                } catch (e) {}
            })(probed[j]);
        }, HEDGE_MS);
        try { Lampa.Utils.putScriptAsync([url], null, function () { end(false); }, function () { end(true); }, false); } catch (e) { log('не подключён', url + ' ' + e.message); end(false); }
    }
    /** Плагин уже зарегистрировал свой компонент (поздний <script> брошенного адреса всё же выполнился)? */
    function registered(s) {
        try {
            var C = Lampa.Component;
            if (!C || typeof C.get !== 'function') return false;
            for (var i = 0; i < s.comp.length; i++) if (C.get(s.comp[i])) return true;
        } catch (e) {}
        return false;
    }
    function flagSet(s) { try { return !!(s.flag && window[s.flag]); } catch (e) { return false; } }
    /** Скрипт источника s работает (его флаг стоит) — кнопка и экран с этого момента его. */
    function claim(s) { if (s.only && flagSet(s) && !claimed[s.only]) claimed[s.only] = s.id; }
    /* Включённые плагины из «Расширений» Lampa (ключ plugins и Lampa.Plugins.get()): адреса. */
    function userPlugins() {
        var out = [], lists = [], i, k;
        try { lists.push(JSON.parse(lsGet('plugins') || '[]')); } catch (e) {}
        try { if (Lampa.Plugins && Lampa.Plugins.get) lists.push(Lampa.Plugins.get()); } catch (e) {}
        for (k = 0; k < lists.length; k++) {
            if (Object.prototype.toString.call(lists[k]) !== '[object Array]') continue;
            for (i = 0; i < lists[k].length; i++) {
                var p = lists[k][i], url = typeof p === 'string' ? p : p && (p.url || p.link);
                if (url && (typeof p === 'string' || p.status === undefined || +p.status)) out.push(String(url));
            }
        }
        return out;
    }
    function hostOf(u) { var m = /^(?:https?:)?\/\/([^\/:?#]+)/i.exec(String(u)); return m ? m[1].toLowerCase() : ''; }
    /** Адрес из «Расширений» — плагин из нашего списка (тот же хост или его поддомен: ru.z01.online, smotret24.ru)? */
    function knownHost(u) {
        var h = hostOf(u), i, k;
        for (i = 0; h && i < LIST.length; i++) {
            if (LIST[i].own) continue;
            var all = [LIST[i].url].concat(LIST[i].alt || []);
            for (k = 0; k < all.length; k++) { var x = hostOf(all[k]); if (h === x || h.slice(-x.length - 1) === '.' + x) return LIST[i]; }
        }
        return null;
    }
    /** У человека свой Lampac (или другой плагин с тем же флагом запуска): его скрипт уже работает, либо в «Расширениях»
     *  стоит чужой …/online.js. Наш сервер тогда не грузим: запустится только один из двух, и чужой плагин человека
     *  (в том числе Lampac от Skaz, если такой появится) мы бы молча выключили. */
    function foreign(s) {
        if (!s.flag || claimed[s.only]) return false;
        if (flagSet(s)) return true;
        var list = userPlugins();
        for (var i = 0; i < list.length; i++) if (/\/online\.js(\?|#|$)/i.test(list[i]) && !knownHost(list[i])) return true;
        return false;
    }
    /** Почему источник s сейчас не подключить: '' — можно; иначе текст для человека. */
    function blocked(s) {
        if (!s.only || owned(s)) return '';
        if (claimed[s.only] && claimed[s.only] !== s.id) return s.name + ' включится после перезапуска Lampa';
        if (foreign(s)) return 'У вас уже есть свой плагин Lampac — «' + s.name + '» не подключён, чтобы не мешать ему';
        return '';
    }
    /** Подключить плагин s (один раз); cb() — когда загружен или все адреса не открылись. */
    function load(s, cb) {
        if (s.own) { if (cb) cb(); return; }                      // свой источник — модуль приложения, грузить нечего
        var urls = urlsFor(s), end = function () { if (cb) cb(); }, i;
        var st = done[s.id];
        if (st === 'busy' || st === 'ok') return end();
        if (typeof st === 'number' && Date.now() - st < RETRY_MS) return end();
        for (i = 0; i < urls.length; i++) if (loaded(urls[i])) { claim(s); return end(); }
        if (loaded(s.url)) { claim(s); return end(); }
        if (owned(s)) { done[s.id] = 'ok'; return end(); }        // его скрипт выполнился позже срока прошлой попытки
        var why = blocked(s);
        if (why) { log('не подключаю ' + s.id, why); return end(); }
        if (s.only) attempt[s.only] = s.id;
        if (typeof st === 'number') log('повтор', s.id);
        done[s.id] = 'busy';
        (function next(k) {
            // прежний адрес всё-таки выполнился позже нашего срока — второй раз плагин не грузим (две кнопки)
            if (k > 0 && registered(s)) { done[s.id] = 'ok'; claim(s); log('подключился с опозданием', urls[k - 1]); return end(); }
            if (k >= urls.length) { done[s.id] = Date.now(); return end(); }
            if (k > 0) log('не открылся ' + urls[k - 1] + ' — пробую', urls[k]);
            put(urls[k], function () {
                done[s.id] = 'ok';
                claim(s);
                log('подключён', urls[k]);
                if (/^https:/.test(urls[k])) lsSet('bs_src_tls_' + s.id, '1');       // запомнить: https здесь работает
                rememberUrl(s, urls[k]);
                end();
            }, function (alternate) {
                try { window.localStorage.removeItem('bs_src_url_' + s.id); } catch (e) { lsSet('bs_src_url_' + s.id, ''); }
                if (k + 1 >= urls.length) log('не подключён', urls[k]);
                // запасной, что ответил на проверку, — следующим; остальные адреса остаются в очереди за ним (правило 16)
                var jump = alternate ? urls.indexOf(alternate) : -1;
                if (jump > k + 1) { urls.splice(jump, 1); urls.splice(k + 1, 0, alternate); }
                next(k + 1);
            }, s, urls.slice(k + 1));
        })(0);
    }
    /** Подключить все включённые; cb() — когда каждый загружен или все его адреса не открылись. */
    function loadAll(cb) {
        var groups = {}, left = 1, fin = function () { if (--left === 0 && cb) cb(); };
        for (var i = 0; i < LIST.length; i++) {
            var s = LIST[i];
            if (!enabled(s) || (excl(s) && groups[excl(s)])) continue;   // из группы — только первый включённый
            if (excl(s)) groups[excl(s)] = true;
            left++;
            load(s, fin);
        }
        fin();
    }

    /* ---------- источники — после главной (2.4.85) ----------
     * Плагины бесплатных источников (Z01, Online Mod, Showy, Lampac, Lordfilm — ~660 КБ, smotret24 и ru.z01 без
     * кэша: качаются на каждом запуске) раньше грузились сразу при запуске — вместе с постерами главной. Замер (Chromium,
     * UA Tizen, CPU ×6, задержка 20 с): на 11 запросов меньше на старте, скриптов −150…−770 мс. Теперь — что раньше:
     *  (а) главная готова: через DEFER_AFTER после запуска модулей, когда пульт молчит DEFER_IDLE (листают дольше —
     *      всё равно через DEFER_MAX);
     *  (б) открылась карточка ('full'), экран источника или плеер (бот «включи», «Продолжить», ссылка с ТВ);
     *  (в) нажали «Смотреть» (playOn).
     * Сразу, как раньше: Lampa открылась на карточке/плеере или по ссылке (start_deep_link), метка bs_src_defer = 'false',
     * у движка нет document.currentScript (старый Tizen — см. ниже). Грузим один раз (load помнит done).
     * Карточка открылась раньше плагина: Z01, Showy и Lampac сами ставят кнопку на открытую карточку, Online Mod и Lordfilm —
     * только по событию 'full' complite, которое уже было. Поэтому, пока грузим, ловим их Listener.follow('full') (чей —
     * по document.currentScript, тот же хост, что в LIST) и отдаём им последнее событие открытой карточки, если кнопки
     * этого источника на ней ещё нет. «Смотреть» тем временем ждёт (pending): bsmenu.js и «Стрим» не берут запасной
     * источник, пока главный ещё грузится, — с уведомлением «Подключаю источники…». */
    var DEFER_AFTER = 3000, DEFER_IDLE = 1500, DEFER_STEP = 500, DEFER_MAX = 20000, DEFER_GRACE = 12000, DEFER_CATCH = 30000;
    var defer = null;     // {state: 'wait' | 'busy' | 'done', start, firedAt, doneAt, lastKey, timer, keys, said}
    var settledCbs = [], settleTimer = null;   // ждут, когда загрузка отложенных плагинов кончится (settled)
    var lastFull = null;  // последнее событие 'full' complite (открытая карточка) — для плагинов, пришедших позже
    function deferOff() {
        if (lsGet('bs_src_defer') === 'false') return true;
        try { return !('currentScript' in document); } catch (e) { return true; }
    }
    /** Lampa уже на карточке, экране источника или в плеере, или открыта по ссылке — плагины нужны сейчас. */
    function deferNow() {
        try { if (window.start_deep_link) return true; } catch (e) {}
        try { var a = Lampa.Activity.active(); if (a && (a.component === 'full' || compOwner(a.component))) return true; } catch (e) {}
        return playerOpen();
    }
    /** При запуске модуля: true — отложили; false — грузим сразу (как раньше). */
    function deferStart() {
        if (defer) return defer.state === 'wait';
        if (deferOff() || deferNow()) { loadAll(); return false; }
        var d = defer = { state: 'wait', start: Date.now(), firedAt: 0, doneAt: 0, lastKey: 0, timer: null, said: false };
        d.keys = function () { d.lastKey = Date.now(); };
        try { window.addEventListener('keydown', d.keys, true); } catch (e) {}
        d.timer = setTimeout(deferTick, DEFER_AFTER);
        try { hookFollow(); } catch (e) {}
        return true;
    }
    function deferTick() {
        var d = defer;
        if (!d || d.state !== 'wait') return;
        var now = Date.now();
        if (now - d.start >= DEFER_MAX || now - d.lastKey >= DEFER_IDLE) return deferFire('главная готова');
        d.timer = setTimeout(deferTick, DEFER_STEP);
    }
    /** Начать загрузку отложенных плагинов (один раз). true — начали сейчас. */
    function deferFire(why) {
        var d = defer;
        if (!d || d.state !== 'wait') return false;
        clearTimeout(d.timer);
        d.timer = null;
        try { window.removeEventListener('keydown', d.keys, true); } catch (e) {}
        d.state = 'busy';
        d.firedAt = Date.now();
        log('подключаю источники:', why);
        loadAll(function () { d.state = 'done'; d.doneAt = Date.now(); settleCheck(); });
        // окно, в котором ловим обработчики плагинов, кончилось — открытую тогда карточку больше не держим
        setTimeout(function () { lastFull = null; }, DEFER_CATCH);
        return true;
    }
    /** Загрузка кончилась (каждый плагин загружен или не открылся) и плагины успели зарегистрироваться — зовём ждущих. */
    function settleCheck() {
        clearTimeout(settleTimer);
        settleTimer = null;
        if (deferPending()) { settleTimer = setTimeout(settleCheck, 250); return; }
        var q = settledCbs;
        settledCbs = [];
        for (var i = 0; i < q.length; i++) { try { q[i](); } catch (e) { log('settled', e && e.message); } }
    }
    /** cb() — когда отложенные плагины источников загрузились или не открылись (сразу, если ждать нечего). Плагины ещё
     *  не начинали грузиться — начинаем: кто ждёт, тому они нужны. Потом — обычный порядок источников (правило 22). */
    function settled(cb) {
        if (typeof cb !== 'function') return;
        if (!deferPending()) { cb(); return; }
        settledCbs.push(cb);
        // ещё не грузили — начинаем (settleCheck позовёт загрузка); уже загружено, а опрос стоит (главный сменили на плагин
        // без экрана) — опрашиваем снова: deferPending сам станет false не позже DEFER_GRACE, ждущий не повиснет
        if (!deferFire('ждут источники') && defer && defer.state === 'done' && settleTimer === null) settleCheck();
    }
    /** Плагины ещё грузятся (или ещё не начинали): «Смотреть» ждёт главный источник, а не берёт запасной. После загрузки
     *  скрипта-загрузчика (Z01: z01.online/live грузит ru.z01.online — 234 КБ без кэша, замер до 3+ с) ещё до DEFER_GRACE
     *  ждём, пока главный источник не зарегистрирует свой экран. Только главный: Lordfilm регистрирует экран лишь по
     *  нажатию — ждать остальных бессмысленно, а кнопка главного — то, чего ждут «Смотреть» и «Продолжить». */
    function deferPending() {
        var d = defer;
        if (!d) return false;
        if (d.state !== 'done') return true;
        if (Date.now() - d.doneAt > DEFER_GRACE) return false;
        var m = byId(mainId());
        return !!(m && !m.own && done[m.id] === 'ok' && enabled(m) && !registered(m));
    }
    /** «Смотреть», а плагины ещё не все: нужного источника (key, иначе главного) нет среди кнопок — начать загрузку, если
     *  не начали, сказать один раз и ждать. true — ждать. */
    function deferWaitFor(list, key) {
        if (!deferPending()) return false;
        var want = key || mainId(), s = byId(want), i;
        // ждём только отложенный плагин из списка: Skaz, свои плагины человека, свой модуль и не открывшийся — не ждём
        if (!s || s.own || !enabled(s) || typeof done[s.id] === 'number') return false;
        for (i = 0; i < list.length; i++) if (sameSource(list[i].key, want)) return false;
        deferFire('Смотреть');
        if (defer && !defer.said) { defer.said = true; noty('Подключаю источники…'); }
        return true;
    }
    /** Источник по скрипту, который сейчас выполняется (document.currentScript), или null. */
    function scriptOwner() {
        var cs = null, src = '';
        try { cs = document.currentScript; } catch (e) {}
        try { src = cs ? cs.src || cs.getAttribute('src') || '' : ''; } catch (e) {}
        return src ? knownHost(src) : null;
    }
    /** Ещё ловим обработчики плагинов (до загрузки и DEFER_CATCH после её начала); потом карточку не помним (не держим её DOM). */
    function deferCatching() { return !!defer && (defer.state === 'wait' || Date.now() - defer.firedAt < DEFER_CATCH); }
    function hookFollow() {
        var L = Lampa.Listener, F = L && L.follow;
        if (typeof F !== 'function' || F.__bsDefer) return;
        var wrap = function (name, fn) {
            try {
                var d = defer;
                if (name === 'full' && typeof fn === 'function' && deferCatching() && d.state !== 'wait') {
                    var s = scriptOwner();
                    if (s) setTimeout(function () { deferReplay(s, fn); }, 0);   // после того, как скрипт плагина выполнится целиком
                }
            } catch (e) {}
            return F.apply(this, arguments);
        };
        wrap.__bsDefer = true;
        L.follow = wrap;
    }
    /** Отдать обработчику fn плагина s событие уже открытой карточки — если она ещё открыта и кнопки s на ней нет. */
    function deferReplay(s, fn) {
        var e = lastFull, body = null, has = false;
        if (!deferCatching()) lastFull = null;
        if (!e || !e.object || !lastFull) return false;
        try { if (Lampa.Activity.active() !== e.object) return false; } catch (x) { return false; }
        try { body = e.body || e.object.activity.render(); } catch (x) { body = null; }
        if (!body || !body.find) return false;
        try { body.find('.full-start__button').each(function () { if (!has && s.match && s.match($(this))) has = true; }); } catch (x) {}
        if (has) return false;
        try { fn(e); log('кнопка на открытой карточке', s.id); return true; } catch (x) { log('кнопка ' + s.id, x && x.message); return false; }
    }

    /* ---------- настройки ---------- */

    function addSettings() {
        if (!Lampa.SettingsApi) return;
        var api = Lampa.SettingsApi, C = 'bs_update', names = { skaz: 'Skaz' }, i;
        for (i = 0; i < LIST.length; i++) if (!LIST[i].own) names[LIST[i].id] = LIST[i].name;
        // «Торренты» — только пока включены; включили или выключили парсер — список меняется сам (ядро держит этот объект)
        var tor = function () { if (torrentsOn()) names[TORRENTS] = nameOf(TORRENTS); else delete names[TORRENTS]; };
        tor();
        try { Lampa.Storage.listener.follow('change', function (e) { if (e && e.name === 'parser_use') tor(); }); } catch (e) {}
        api.addParam({
            // по умолчанию показываем тот, что работает сейчас (без входа в Skaz — бесплатный), а не всегда «Skaz»
            component: C, param: { name: 'bs_src_main', type: 'select', values: names, 'default': torrentMain() ? TORRENTS : mainId() },
            field: { name: 'Главный источник для «Смотреть»', description: 'Первая кнопка на карточке' },
            onChange: function (v) { lsSet('bs_src_main', String(v || 'skaz')); lsSet('bs_src_main_by', 'user'); clearDenied(String(v || 'skaz')); }
        });
        LIST.forEach(function (s) {
            if (s.avail && !s.avail()) return;                    // не для этого устройства — и настройки нет (правило 17)
            api.addParam({
                component: C, param: { name: s.key, type: 'trigger', 'default': !!s.on },
                field: { name: 'Источник ' + s.name, description: s.note },   // «выключится после перезапуска» — в уведомлении при выключении
                onChange: function (v) {
                    var want = v === true || v === 'true';
                    lsSet(s.key, String(want));
                    if (s.own) return;                            // свой источник выключается сразу
                    if (!want) return noty(s.name + ' отключится после перезапуска Lampa');
                    if (excl(s)) LIST.forEach(function (o) {                 // один плагин из группы — второй выключаем
                        if (o !== s && excl(o) === excl(s) && enabled(o)) {
                            lsSet(o.key, 'false');
                            try { Lampa.Storage.set(o.key, false); } catch (e) {}
                            noty(o.name + ' выключен — включён ' + s.name);
                        }
                    });
                    var why = blocked(s);
                    if (why) noty(why);
                    load(s);
                }
            });
        });
    }

    /** Включить плагин из списка и сделать его главным для «Смотреть» (bsmenu.js: выбор без входа в CUB).
     *  cb() — когда плагин загружен (или уже был). */
    function useMain(id, cb) {
        var s = byId(id);
        if (!s) return false;
        lsSet(s.key, 'true');
        lsSet('bs_src_main', id);
        lsSet('bs_src_main_by', 'user');
        try { Lampa.Storage.set(s.key, true); Lampa.Storage.set('bs_src_main', id); } catch (e) {}
        load(s, cb);
        return true;
    }

    /* ---------- поиск по всем источникам ----------
     * «Смотреть» (bsmenu.js) начинает поиск с главного источника. Источник сдался — нет фильма, нет доступа (Skaz без
     * CUB), сервер не отвечает и свои балансеры кончились (bsfix.js зовёт giveUp) — назад на карточку и кнопка
     * следующего включённого источника. Только в течение поиска, начатого «Смотреть» (не при ручном выборе). */
    var SEARCH_LIFE = 180000;
    var search = null;   // {id: фильм, tried: [id источника], until}
    /* Отложенные шаги поиска (вернуться на карточку и нажать следующий источник, «плеер закрылся — следующий балансер»…):
     * каждый сверяет, тот ли ещё поиск, но после «Назад» на заставке не должен и висеть — BUG-008: отмена снимает всё
     * сразу (searchStop), а не «таймер сработает и сам поймёт». */
    var searchTimers = [];
    function sLater(fn, ms) {
        var id = setTimeout(function () {
            var i = searchTimers.indexOf(id);
            if (i >= 0) searchTimers.splice(i, 1);
            fn();
        }, ms);
        searchTimers.push(id);
        return id;
    }
    function searchStop() { for (var i = 0; i < searchTimers.length; i++) clearTimeout(searchTimers[i]); searchTimers = []; }
    function order() {
        var main = mainId(), ids = [main], sk = skazUser();
        if (main !== 'skaz' && sk) ids.push('skaz');
        var groups = {};
        LIST.forEach(function (s) {
            if (!enabled(s) || (excl(s) && groups[excl(s)])) return;
            if (excl(s)) groups[excl(s)] = true;
            if (ids.indexOf(s.id) < 0) ids.push(s.id);
        });
        if (ids.indexOf('skaz') < 0) ids.push('skaz');            // без входа в Skaz — он последним, после бесплатных
        return sortDenied(ids, Date.now());
    }
    /** Источники без доступа — в конец (порядок остальных не меняется). */
    function sortDenied(ids, now) {
        var ok = [], no = [];
        ids.forEach(function (id) { (denied(id, now) ? no : ok).push(id); });
        return ok.concat(no);
    }
    /** Один и тот же источник: id совпадают или это плагины одной группы (одинаковая кнопка — Online Mod / VOD). */
    function sameSource(a, b) { var x = byId(a), y = byId(b); return a === b || !!(x && y && x.group && x.group === y.group); }
    function nameOf(id) { var s = byId(id); return s ? s.name : id === TORRENTS ? 'Торренты' : 'Skaz'; }
    function activeMovieId() { if (veil && identityAlive(identitySession, identitySession)) return identitySession.card.id; try { var a = Lampa.Activity.active(); return (a.movie || a.card || {}).id || 0; } catch (e) { return 0; } }

    /* Источники, которые человек добавил сам (свои плагины в «Расширениях»), тоже участвуют: на карточке — любая кнопка
     * онлайн-источника. Известные — по порядку order(), свои — за ними, как стоят на карточке. Ключ кнопки: id из списка
     * или «x:подпись» для своих. Торренты, трейлеры, Shots, «Подписаться» и наши «Смотреть»/«Источники» — не источники. */
    function looksOnline(b) {
        if (b.hasClass('bs-watch') || b.hasClass('button--play') || b.hasClass('view--torrent') || b.hasClass('view--trailer')) return false;
        var t = sub(b) + ' ' + $.trim(b.text());
        if (/нарезк|shots|трейлер|trailer|торрент|torrent|подписа|subscribe|закладк/i.test(t)) return false;
        return b.hasClass('view--online') || b.hasClass('lampac--button') || /онлайн|online/i.test(t);
    }
    function keyOf(b) {
        var o = owner(b), s = $.trim(sub(b));
        if (o === 'skaz' && s && !skazSure(b)) return 'x:' + s;    // свой плагин на Lampac (класс как у Skaz, подпись своя)
        if (o) return o;
        s = s || $.trim(b.text());
        return s ? 'x:' + s : '';
    }
    function labelOf(k) { return k.indexOf('x:') === 0 ? k.slice(2) : nameOf(k); }
    /** Кнопки источников на карточке по порядку поиска: [{key, btn}]. card — чья карточка (нет — открытая): есть свежая
     *  проверка заранее (pfRec) — источники, чей хост тогда молчал, идут последними (не убраны), остальные — как были. */
    function candidates(btns, card) {
        var known = [], own = [], late = [], ids = order(), rec = pfRec(card || activeCard()), i;
        for (i = 0; i < btns.length; i++) {
            var b = btns[i], k = keyOf(b);
            if (!k || !looksOnline(b) && !byId(k) && k !== 'skaz') continue;
            if (k === 'skaz' || byId(k)) {
                var at = -1;
                for (var j = 0; j < ids.length; j++) if (sameSource(ids[j], k)) { at = j; break; }
                if (at >= 0) known.push({ key: ids[at], btn: b, at: at });
            } else own.push({ key: k, btn: b });
        }
        known.sort(function (a, b) { return a.at - b.at; });
        if (rec && rec.dead.length) {
            known = known.filter(function (c) { if (rec.dead.indexOf(c.key) < 0) return true; late.push(c); return false; });
        }
        return known.concat(own, late);
    }

    /* ---------- проверка источников заранее (владелец 2026-12-16, вариант А) ----------
     * Карточка открылась — пока человек читает описание, по очереди (один запрос, пауза PF_PAUSE) спрашиваем хосты
     * включённых онлайн-источников коротким запросом без названия: HEAD, no-cors, адрес — тот же скрипт плагина, что ТВ
     * уже грузит при запуске (urlsFor). Ответ не читаем — важно, ответил ли хост за PF_STEP. Итог — на сутки по карточке
     * (bs_src_pf, ключ twinKey: m550 / t1399; до PF_MAX записей): {t, ok: [id], dead: [id]}. «Смотреть» (candidates)
     * ставит молчавших последними — не ждём мёртвый сервер первым. Главный источник, порядок в настройках, отметки
     * «нет доступа» не трогаем. Только на сильных ТВ (не BSDevice.weak / «Плавный режим»), выключатель bs_src_prefetch.
     * Ушли с карточки, включили видео, начали «Смотреть» — стоп сразу, таймеры сняты, новых запросов нет.
     * Это проверка «хост жив», а не «фильм есть»: спросить источник о фильме — значит отправить название, а этого
     * мы до «Смотреть» не делаем. Skaz (свой хост ядра), свои плагины человека и модуль приложения (turkru) не проверяем. */
    var PF_KEY = 'bs_src_pf', PF_LIFE = 86400000, PF_MAX = 200, PF_DELAY = 1500, PF_STEP = 8000, PF_PAUSE = 300, PF_HOST = 600000;
    var pf = null;        // идущая проверка: {key, id, ids, i, ok, dead, timer, dog}
    var pfHost = {};      // id источника → {ok, at}: этот хост уже спрашивали за PF_HOST — второй раз не спрашиваем
    function activeCard() { try { var a = Lampa.Activity.active(); return a && a.component === 'full' ? a.card || a.movie || null : null; } catch (e) { return null; } }
    function pfAll() {
        var m = null;
        try { m = JSON.parse(lsGet(PF_KEY) || 'null'); } catch (e) {}
        return m && typeof m === 'object' && !isArr(m) ? m : {};
    }
    function isArr(a) { return Object.prototype.toString.call(a) === '[object Array]'; }
    /** Свежая (до суток) запись проверки для карточки или null. */
    function pfRec(card) {
        if (!card || !(card.id > 0)) return null;
        var r = pfAll()[twinKey(card)], age = r ? Date.now() - (+r.t || 0) : -1;
        return r && isArr(r.ok) && isArr(r.dead) && age >= 0 && age < PF_LIFE ? r : null;
    }
    function pfSave(key, ok, dead) {
        var all = pfAll(), out = {};
        all[key] = { t: Date.now(), ok: ok, dead: dead };
        Object.keys(all).sort(function (a, b) { return (+(all[b] || {}).t || 0) - (+(all[a] || {}).t || 0); }).slice(0, PF_MAX)
            .forEach(function (k) { out[k] = all[k]; });
        lsSet(PF_KEY, JSON.stringify(out));
    }
    function pfOff() {
        if (lsGet('bs_src_prefetch') === 'false') return true;
        try { var v = Lampa.Storage.get('bs_src_prefetch', ''); return v === false || v === 'false'; } catch (e) { return false; }
    }
    /** Слабый ТВ — как lite() «Стрима»: BSDevice.weak, без него — «Плавный режим». */
    function pfWeak() {
        try { if (window.BSDevice && typeof window.BSDevice.weak === 'function') return !!window.BSDevice.weak(); } catch (e) {}
        return lsGet('bs_smooth') === 'true';
    }
    /** Кого проверять: включённые источники из списка по порядку поиска, кроме Skaz, своих плагинов, модуля приложения и
     *  тех, кто «нет доступа» (они и так последние). Торренты в списке не бывают. */
    function pfWho() {
        return order().filter(function (id) { var s = byId(id); return !!(s && !s.own && enabled(s) && !denied(id)); });
    }
    function pfStop() {
        if (pf) { clearTimeout(pf.timer); clearTimeout(pf.dog); }
        pf = null;
    }
    function pfAlive(job) {
        if (pf !== job || pfOff() || pfWeak() || veil || playerOpen()) return false;
        if (search && search.id == job.id && Date.now() <= search.until) return false;
        var c = activeCard();
        return !!c && c.id == job.id;
    }
    /** Карточка открылась: проверить источники, если можно и нужно. true — проверка запланирована. */
    function pfStart(card) {
        if (!card || !(card.id > 0) || pfOff() || pfWeak() || typeof window.fetch !== 'function') return false;
        var key = twinKey(card);
        if ((pf && pf.key === key) || pfRec(card) || veil) return false;
        if (search && search.id == card.id && Date.now() <= search.until) return false;
        var ids = pfWho();
        if (!ids.length) return false;
        pfStop();
        var job = pf = { key: key, id: card.id, ids: ids, i: 0, ok: [], dead: [], timer: null, dog: null };
        job.timer = setTimeout(function () { pfNext(job); }, PF_DELAY);       // сначала карточка дорисуется
        return true;
    }
    function pfNext(job) {
        job.timer = null;
        if (!pfAlive(job)) { if (pf === job) pfStop(); return; }
        if (job.i >= job.ids.length) { pf = null; pfSave(job.key, job.ok, job.dead); return; }
        var id = job.ids[job.i++];
        pfProbe(job, byId(id), function (good) {
            if (pf !== job) return;                                      // ушли — ответ не нужен
            (good ? job.ok : job.dead).push(id);
            if (!pfAlive(job)) return pfStop();
            job.timer = setTimeout(function () { pfNext(job); }, PF_PAUSE);
        });
    }
    /** Ответил ли хост источника s (тот адрес плагина, что ТВ грузит). Плагин не загрузился ни с одного адреса — нет. */
    function pfProbe(job, s, cb) {
        var memo = pfHost[s.id], now = Date.now(), fin = false;
        if (memo && now - memo.at >= 0 && now - memo.at < PF_HOST) return cb(memo.ok);
        if (typeof done[s.id] === 'number') return cb(false);
        var end = function (ok) {
            if (fin) return;
            fin = true;
            clearTimeout(job.dog);
            job.dog = null;
            if (pf === job) pfHost[s.id] = { ok: ok, at: Date.now() };
            cb(ok);
        };
        job.dog = setTimeout(function () { end(false); }, PF_STEP);
        try {
            var req = window.fetch(urlsFor(s)[0], { method: 'HEAD', mode: 'no-cors', cache: 'no-store' });
            if (req && typeof req.then === 'function') req.then(function () { end(true); }, function () { end(false); });
            else end(false);
        } catch (e) { end(false); }
    }
    function triedHas(k) {
        for (var i = 0; i < search.tried.length; i++) if (sameSource(search.tried[i], k)) return true;
        return false;
    }

    /** Видео не пошло, а свои источники плагина кончились (bsfix.js, playerguard.js): не «выберите вручную», а
     *  следующий плагин — как при поиске «Смотреть». Поиска не было (выбрали источник сами) или он устарел — начинаем
     *  с текущего. true — идём к следующему; false — некуда (не карточка, нет фильма). */
    /* Переход к следующему плагину из плеера — только под заставкой «Подбираю, где посмотреть» (veil): человек не
     * видит, как экраны открываются и закрываются (2.3.93 делал это на виду — пугало). Без заставки — как в 2.3.94:
     * «выберите вручную». */
    function fallback(why) {
        if (!veil) return false;
        // об этом же отказе мы уже узнали сами (плеер закрылся) и уже идём дальше
        if (lastFail.at && Date.now() - lastFail.at < 2500) return lastFail.ok;
        var id = activeMovieId(), comp = '';
        if (!id) return false;
        try { if (Lampa.Player.opened()) return false; } catch (e) {}   // пока закрывали, включили другое видео — не мешаем
        try { comp = Lampa.Activity.active().component; } catch (e) {}
        var who = compOwner(comp);
        if (!who) return false;                                  // не экран онлайн-источника
        if (!search || search.id != id || Date.now() > search.until) startSearch(id, who);
        search.until = Date.now() + SEARCH_LIFE;
        search.fallback = true;
        if (run && run.comp === comp) return runFail(why || 'noanswer');   // сначала другой балансер этого плагина
        return giveUp(comp, why || 'noanswer');
    }
    /* ---------- заставка «Подбираю, где посмотреть» ----------
     * «Смотреть» на фильме (или на начатом сериале — плагин сам включит его серию): поверх всего (и плеера) — постер и
     * «Подбираю, где посмотреть…»; под ней поиск по источникам идёт как обычно (экраны плагинов, плеер, переход к
     * следующему), но человек этого не видит, а пульт ловим мы: «Назад» — отмена, остальное — ничего. Снимаем, когда
     * видео пошло (и это не подделка), когда источник показал список и сам ничего не включает (выбрать вручную) —
     * STEP_WAIT, и не дольше VEIL_MAX. Подделка — видео гораздо короче фильма по TMDB (заглушка, реклама под чужим
     * названием): источник помним для этого фильма (bs_src_fake, 7 дней) и ищем дальше. */
    var VEIL_MAX = 75000, STEP_WAIT = 30000, FAKE_LIFE = 7 * 86400000, BACK_KEYS = [8, 27, 10009, 461, 4];
    var veil = null;     // {el, card, all, step, keys, playing}
    function isTv(card) { return !!(card && (card.original_name || card.number_of_seasons || card.first_air_date)); }
    /** Ставить ли заставку: фильм — всегда; сериал — только начатый (иначе плагин ждёт выбора серии). */
    function veilWanted(card) {
        if (!card || !card.id || lsGet('bs_auto_source') === 'false') return false;
        if (!isTv(card) || streamEp(card)) return true;
        try { return (window.BSContinue && BSContinue._load ? BSContinue._load() : []).some(function (r) { return r && r.card && r.card.id == card.id; }); }
        catch (e) { return false; }
    }
    /** Серию выбрал «Стрим» (кнопка «Смотреть»/«Продолжить» карточки, «Все серии», экран «Источник»): плагин включит её сам
     *  (bsstream.js episodeSeed) — его экран человек не видит; не вышло — не старый экран, а «Все серии» (streamFail). */
    function streamEp(card) {
        try { var B = window.BSStream; return !!(card && B && typeof B.wantsEpisode === 'function' && B.wantsEpisode(card.id)); } catch (e) { return false; }
    }
    function streamFail(t) {
        var v = veil, B = window.BSStream;
        if (!v || !v.stream || !B || typeof B.playFailed !== 'function') return false;
        veilOff();
        search = null;
        try { if (Lampa.Player.opened()) Lampa.Player.close(); } catch (e) {}
        try { B.playFailed(v.card, t); } catch (e) { log('Стрим', e.message); return false; }
        return true;
    }
    /* Серию выбрал «Стрим», а источник сам её не включил ('manual': не Lampac — ждёт выбора; или серии в нём нет). Когда
     * перебрали всё, «Все серии» не помогут: их ОК запускает тот же перебор, и человек не включит серию никогда. Поэтому
     * круг не начинаем: экран такого источника без заставки и подсказка — серию человек выберет в нём сам. */
    function streamManual(name, miss, twin) {
        var v = veil, B = window.BSStream;
        search = null;
        try { if (v && B && typeof B.episodeDrop === 'function') B.episodeDrop(v.card); } catch (e) {}   // серию больше не навязываем
        veilOff();
        // тёзка: часть источников пропущена — там под этим названием другой сериал; человеку говорим, почему выбор за ним
        notyOut(missSay(miss, name) || (twin ? 'В других источниках ' + twinSay(twin, true) + ' — выберите серию в «' + name + '»' : 'Выберите серию в «' + name + '»'));
    }
    /* Нужной серии в источнике нет (bsfix.js episodeGuard: в списке источника не тот сезон или серия ещё не вышла) —
     * владелец 2026-12-05: «новые сезоны не показываются, вроде есть, но ошибка», «открываются другие серии». Чужую
     * серию не включаем. Сезон в источнике есть, а серия ещё не вышла: до 2.4.30 перебор кончали на этом списке («озвучка
     * у всех одна; замер: 45–75 с перебора и чужой экран с 1 сезоном»). Замер 2026-12-06 («Ты тот, кого я люблю», 2 сезон
     * 12 серия): новую серию первой выкладывает одна студия в одном источнике (CDNVideoHub в Online Mod, озвучка
     * «Одноголосый»), у остальных — до 11-й. Поэтому помним, до какой серии есть (search.ask), и добираем остальные
     * источники, но недолго (ASK_MORE); не нашли — на карточке, а не на чужом экране, спрашиваем «включить последнюю
     * вышедшую?» (askFinal). Источник человек выбрал сам — как раньше, спрашиваем на его списке. Сезона нет — идём дальше
     * и помним это (search.miss): в конце человек увидит, чего именно нет. */
    var ASK_MORE = 20000;
    function askNote(who, w, last) {
        if (!search || !(last > 0)) return;
        var a = search.ask;
        if (!a) a = search.ask = { s: w.s | 0, e: w.e | 0, last: 0, who: '', at: Date.now() };
        if (last > a.last) { a.last = last; a.who = who || ''; }
    }
    /** Серия ещё не вышла в озвучке ни в одном источнике: мы на карточке — спрашиваем, включить ли последнюю вышедшую. */
    function askFinal(s) {
        var a = s.ask, v = veil, B = window.BSStream, card = v && v.card, back = function () { try { Lampa.Controller.toggle('content'); } catch (e) {} };
        runStop();
        search = null;
        try { if (card && B && typeof B.episodeDrop === 'function') B.episodeDrop(card); } catch (e) {}
        veilOff();
        // found — серия нашлась в одном из источников, но не открылась: тогда не «ещё не вышла», а «не открылась»
        var say = s.found ? 'Серия ' + a.e + ' (сезон ' + a.s + ') не открылась — есть серии до ' + a.last + '-й' : 'Серии ' + a.e + ' (сезон ' + a.s + ') в озвучке ещё нет — есть до ' + a.last + '-й';
        log('поиск: ' + (s.found ? 'серия не открылась' : 'серия ещё не вышла'), 'S' + a.s + ' E' + a.e + ', есть до ' + a.last + (a.who ? ' (' + a.who + ')' : ''));
        if (!card || !B || typeof B.playEpisode !== 'function' || !Lampa.Select || typeof Lampa.Select.show !== 'function') { notyOut(say + '. Выберите другую серию'); return true; }
        try {
            Lampa.Select.show({
                title: s.found ? 'Серия ' + a.e + ' не открылась' : 'Серия ' + a.e + ' ещё не вышла в озвучке',
                items: [{ title: 'Включить серию ' + a.last, play: true }, { title: 'Выбрать серию самому' }],
                onBack: back,
                onSelect: function (x) {
                    back();
                    if (!x || !x.play) return;
                    setTimeout(function () {
                        try {
                            var act = Lampa.Activity.active();
                            if (act.component === 'full' && (act.card || act.movie || {}).id == card.id) B.playEpisode($(act.activity.render()), card, a.s, a.last, a.who);
                        } catch (e) { log('серия', e.message); }
                    }, 100);
                }
            });
        } catch (e) { log('серия', e.message); notyOut(say + '. Выберите другую серию'); }
        return true;
    }
    /** То же, когда вышел общий срок заставки, а мы ещё на экране источника: сначала назад на карточку. */
    function askBack() {
        var s = search, n = 0;
        if (!s || !s.ask || !veil || playerOpen()) return false;
        var onCard = function () { try { var a = Lampa.Activity.active(); return a.component === 'full' && (a.card || a.movie || {}).id == s.id; } catch (e) { return false; } };
        if (onCard()) return askFinal(s);
        runStop();
        try { Lampa.Activity.backward(); } catch (e) {}
        (function wait() {
            sLater(function () {
                if (search !== s) return;
                if (onCard()) return askFinal(s);
                if (++n < 12) return wait();
                search = null; veilOff();
            }, 300);
        })();
        return true;
    }
    function missSay(m, name) {
        if (!m || !(m.s > 0)) return '';
        if (m.hole) return 'Серии ' + m.e + ' (сезон ' + m.s + ') в источниках нет' + (name ? ' — выберите серию в «' + name + '»' : ' — выберите другую серию');
        return 'Сезона ' + m.s + ' в источниках пока нет' + (name ? ' — выберите серию в «' + name + '»' : ' — выберите другую серию');
    }
    /** Зовёт bsfix.js: на экране comp нет серии info {s, e, hasSeason, last}. 'ask' — перебор кончен, остались на этом
     *  списке (спросить про последнюю вышедшую); true — идём к следующему источнику; false — поиска нет. */
    function episodeMiss(comp, info) {
        if (!veil || !veil.stream || veil.playing || !search || !info) return false;
        // «ещё не вышла» — только когда нужная серия новее последней в списке. Серии нет в начале или середине списка
        // (проверка 2026-12-06, «Дораэмон»: у VeoVeo серии 101–192, нужна 1-я — спрашивали «включить серию 192?») — её
        // нет в этом источнике: ищем в других
        if (info.hasSeason && info.last > 0 && info.e > info.last) {
            var own = compOwner(comp) || search.current || '';
            if (!(search.chosen && sameSource(search.chosen, own))) {
                askNote(own, { s: info.s | 0, e: info.e | 0 }, info.last | 0);
                if (giveUp(comp, 'noepisode')) return true;
            }
            var v = veil, B = window.BSStream;
            search = null;
            try { if (B && typeof B.episodeDrop === 'function') B.episodeDrop(v.card); } catch (e) {}   // серию больше не навязываем
            veilOff();
            return 'ask';
        }
        if (!search.miss) search.miss = { who: compOwner(comp) || search.current || '', s: info.s | 0, e: info.e | 0, hole: !!(info.hasSeason && info.last > 0) };
        return giveUp(comp, 'noepisode');
    }
    /** Зовёт bsfix.js, пока сам ищет серию у соседних балансеров плагина: чего не было — помним для итога поиска. */
    function missSeen(comp, info) {
        if (!veil || !veil.stream || veil.playing || !search || !info || search.miss) return;
        search.miss = { who: compOwner(comp) || search.current || '', s: info.s | 0, e: info.e | 0, hole: !!(info.hasSeason && info.last > 0) };
    }
    /** Перебор кончился на карточке (btns — её кнопки): открыть экран последнего источника, что ждал выбора. */
    function streamManualOpen(key, btns, miss, twin) {
        if (!key || !veil || !veil.stream) return false;
        var all = candidates(btns), hit = null;
        for (var i = 0; i < all.length && !hit; i++) if (sameSource(all[i].key, key)) hit = all[i];
        if (!hit) return false;
        streamManual(labelOf(hit.key), miss, twin);
        hit.btn.trigger('hover:enter');
        return true;
    }
    /** Вышло время заставки, а мы на экране источника и до него уже были ждавшие выбора — остаёмся на этом экране. */
    function streamManualStay() {
        if (!veil || !veil.stream || veil.playing || !search || !search.manual) return false;
        var who = '';
        try { who = compOwner(Lampa.Activity.active().component); } catch (e) {}
        if (!who) return false;
        streamManual(labelOf(who), search.miss, search.twin);
        return true;
    }
    function veilCss() {
        if (document.getElementById('bs-veil-css')) return;
        var st = document.createElement('style');
        st.id = 'bs-veil-css';
        st.textContent = '.bs-veil{position:fixed;left:0;top:0;right:0;bottom:0;z-index:100000;background:#0b0d10;display:flex;align-items:center;justify-content:center;color:#fff}' +
            '.bs-veil__box{text-align:center;max-width:70%}.bs-veil__img{width:12em;border-radius:.6em;margin-bottom:1.5em;box-shadow:0 1em 3em rgba(0,0,0,.6)}' +
            '.bs-veil__title{font-size:1.8em;font-weight:600;margin-bottom:.6em}.bs-veil__text{font-size:1.3em;opacity:.85}' +
            '.bs-veil__hint{margin-top:1.4em;font-size:1em;opacity:.5}' +
            // «Отмена» — кнопка «Стрима», а не кнопка браузера: текст как у «Подбираю…» (≥28 px на 1920, ≥19 на 1280),
            // отступ от полоски, кольцо фокуса .24em (≥4 px). Пульт: «вниз» — фокус, ОК — отмена (veilOn keys)
            '.bs-veil__cancel{display:inline-block;margin:1.3em 0 0;padding:.5em 1.7em;border:0;outline:0;border-radius:2em;font:inherit;font-size:1.3em;line-height:1.3;' +
            'color:#fff;background:rgba(255,255,255,.14);cursor:pointer;-webkit-appearance:none;appearance:none}' +
            '.bs-veil__cancel:hover{background:rgba(255,255,255,.24)}' +
            '.bs-veil__cancel.focus,.bs-veil__cancel.focus:hover{background:#fff;color:#0B1326;box-shadow:0 0 0 .14em #0B1326,0 0 0 .38em #fff}' +
            // крутилка (Chromium 47 понимает и без -webkit-, префикс — для совсем старых), шаг поиска и секунды
            '.bs-veil__spin{width:2.6em;height:2.6em;margin:0 auto 1.2em;border-radius:50%;border:.28em solid rgba(255,255,255,.18);' +
            'border-top-color:#fff;-webkit-animation:bsVeilSpin .9s linear infinite;animation:bsVeilSpin .9s linear infinite}' +
            '@-webkit-keyframes bsVeilSpin{to{-webkit-transform:rotate(360deg)}}@keyframes bsVeilSpin{to{transform:rotate(360deg)}}' +
            '.bs-veil__step{margin-top:.8em;font-size:1.05em;opacity:.7}' +
            '.bs-veil__bar{width:16em;height:.3em;margin:1em auto 0;border-radius:.2em;background:rgba(255,255,255,.15);overflow:hidden}' +
            '.bs-veil__fill{height:100%;width:100%;background:#fff;-webkit-transform-origin:left;transform-origin:left;-webkit-transform:scaleX(0);transform:scaleX(0);-webkit-transition:-webkit-transform .4s;transition:transform .4s}';
        document.head.appendChild(st);
    }
    /** Постер через Lampa.TMDB.image — как у карточек: прокси Lampa и наш запасной адрес картинок (bsfeatures.js). */
    function posterUrl(path) {
        try { var u = Lampa.TMDB.image('t/p/w300' + path); if (u) return u; } catch (e) {}
        return 'https://image.tmdb.org/t/p/w300' + path;
    }
    function veilOn(card) {
        veilOff();
        var ep = null, selected = card;
        try { ep = window.BSStream && window.BSStream._state.ep; } catch (e) {}
        if (ep && card && ep.id == card.id) {
            selected = identityCopy(card);
            selected.season = ep.s; selected.episode = ep.e;
        }
        card = identityBegin(selected).card;
        if (!veilWanted(card)) { identityEnd(); return false; }
        try {
            veilCss();
            var el = $('<div class="bs-veil"><div class="bs-veil__box"><div class="bs-veil__title"></div><div class="bs-veil__spin"></div>' +
                '<div class="bs-veil__text"></div><div class="bs-veil__step"></div><div class="bs-veil__bar"><div class="bs-veil__fill"></div></div>' +
                '<button type="button" class="bs-veil__cancel">Отмена</button><div class="bs-veil__hint">Назад — отменить</div></div></div>');
            el.find('.bs-veil__title').text((card.title || card.name || '') + ' · ' + (identityOf(card).year || '') + ' · ' + (isTv(card) ? 'Сериал' : 'Фильм'));
            var cancelButton = el.find('.bs-veil__cancel');
            if (typeof cancelButton.on === 'function') cancelButton.on('click', veilCancel);
            el.find('.bs-veil__text').text('Подбираю, где посмотреть…');
            if (card.poster_path) el.find('.bs-veil__box').prepend($('<img class="bs-veil__img">').attr('src', posterUrl(card.poster_path)));
            $('body').append(el);
            var down = {};
            var keys = function (e) {
                if (!veil) return;
                var k = e.keyCode || e.which;
                e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation();
                if (e.type === 'keydown') down[k] = 1; else if (e.type === 'keyup') delete down[k];
                if (e.type !== 'keydown' || e.repeat) return;
                if (BACK_KEYS.indexOf(k) >= 0) return veilCancel();
                // «Отмена» с пульта: «вниз» — фокус на кнопку, «вверх» — снять, ОК на ней — отмена. Без фокуса ОК молчит:
                // второе нажатие ОК после «Смотреть» не должно отменять поиск
                if (k === 40 || k === 38) { veil.cancelFocus = k === 40; try { cancelButton.toggleClass('focus', veil.cancelFocus); } catch (x) {} }
                else if (OK_KEYS[k] && veil.cancelFocus) veilCancel();
            };
            ['keydown', 'keyup', 'keypress'].forEach(function (t) { window.addEventListener(t, keys, true); });
            veil = { el: el, card: card, stream: streamEp(card), keys: keys, down: down, playing: false, step: 0, firstAt: 0, at: Date.now(), all: setTimeout(function () { veilGiveUp('Не нашёл быстро — выберите вручную'); }, VEIL_MAX) };
            veil.seen = veilWhere(card.id, true) === 1;          // карточка уже на экране — следим, не ушли ли с неё (veilTick)
            veil.tick = setInterval(veilTick, 1000);
            // «Смотреть» с афиши «Стрима»: метка нажатия — только на эту, первую заставку (BSStream.watchVeil)
            try { var B = window.BSStream; if (B && typeof B.watchVeil === 'function') B.watchVeil(card.id); } catch (e) {}
            veilStep();
            veilTick();
            return true;
        } catch (e) { log('заставка', e.message); veilOff(); identityEnd(); return false; }
    }
    function veilSay(t) {
        try { if (veil) veil.el.find('.bs-veil__text').text(String(t)); } catch (e) {}
        // журнал «Статистики для сисадмина» (bsplayer.js): какой источник и вариант пробовали, что не открылось
        try { var P = window.BSPlayer; if (veil && P && P.note) P.note('src', String(t)); } catch (e) {}
    }
    /** «Источник 2 из 5 · Z01 · 12 с» и полоска: какой по счёту источник проверяем (search.tried) из включённых (order),
     *  секунды — с начала поиска; полоска — доля пройденных источников. */
    function veilProgress(now) {
        if (!search) return null;
        var total = order().length, n = Math.min(search.tried.length, total) || 1;
        if (n > total) total = n;
        return { n: n, total: total, name: labelOf(search.current || ''), sec: Math.round(((now || Date.now()) - (veil ? veil.at : Date.now())) / 1000) };
    }
    /** Что на экране относительно поиска для фильма id: 1 — своё (карточка этого фильма, экран источника, плеер ядра),
     *  -1 — чужой экран (другая карточка, любой другой экран), 0 — узнать нельзя. Окно (Modal), «Выбор» и клавиатура
     *  экран не меняют — это по-прежнему «своё». Экран источника — свой всегда (фильм у плагина может быть записан
     *  по-своему: ложная остановка хуже), экран незнакомого плагина с этим же фильмом — тоже: его открыла кнопка
     *  источника. screen — плеер не в счёт (нужен сам экран). */
    function veilWhere(id, screen) {
        try {
            if (!screen && playerOpen()) return 1;
            var a = Lampa.Activity.active(), m;
            if (!a || !a.component) return 0;
            m = a.movie || a.card;
            if (m && m.id && m.id == id) return 1;
            if (a.component === 'full') return a.id == id ? 1 : (a.id || (m && m.id)) ? -1 : 0;
            if (compOwner(a.component)) return 1;
            return -1;
        } catch (e) { return 0; }
    }
    /* С карточки ушли без «Назад» на заставке (пульт ловим мы, но экран может сменить и не человек: ссылка из бота,
     * уведомление, чужой плагин — Activity.push поверх карточки, она при этом остаётся в стопке экранов) — на экране два
     * такта подряд не карточка этого фильма, не экран источника для него и не плеер. Искать не для кого: всё
     * останавливаем молча, как при отмене, — иначе заставка висела над чужим экраном до общего срока, а найденное видео
     * включалось бы там. Следим с того мига, как карточку или экран источника увидели (афиша «Стрима» поднимает
     * заставку раньше, чем откроется карточка). Чужой экран не закрываем. */
    function veilLeft() {
        identityCancel();
        log('поиск: с карточки ушли — останавливаю');
        try { cancelled = { id: veil && veil.card ? veil.card.id : 0, at: Date.now() }; blockLate(); } catch (e) {}
        veilOff();
        search = null;
        searchStop();
        lastFail = { at: 0, ok: false };
        try { if (window.BSFix && BSFix.stopLoading) BSFix.stopLoading(); } catch (e) {}
    }
    function veilTick() {
        if (!veil) return;
        var w = veilWhere(veil.card.id);
        if (w === 1 && !veil.seen) veil.seen = veilWhere(veil.card.id, true) === 1;
        if (w === -1 && veil.seen) { if ((veil.gone = (veil.gone || 0) + 1) >= 2) return veilLeft(); }
        else veil.gone = 0;
        var p = veilProgress();
        try {
            veil.el.find('.bs-veil__step').text(p ? 'Источник ' + p.n + ' из ' + p.total + (p.name ? ' · ' + p.name : '') + ' · ' + p.sec + ' с' : '');
            veil.el.find('.bs-veil__fill').css({ '-webkit-transform': 'scaleX(' + (p ? p.n / (p.total + 1) : 0) + ')', transform: 'scaleX(' + (p ? p.n / (p.total + 1) : 0) + ')' });
        } catch (e) {}
    }
    function veilOff() {
        var v = veil;
        veil = null;
        if (v && v.errWait) { clearTimeout(v.errWait); v.errWait = 0; }
        runStop();
        if (readyPoll !== null) { clearInterval(readyPoll); readyPoll = null; }
        if (!v) return;
        identityEnd();                                           // BUG-031: проверка Player.play — только пока идёт поиск под заставкой
        clearTimeout(v.all); clearTimeout(v.step); clearTimeout(v.ext); clearInterval(v.tick);
        ['keydown', 'keyup', 'keypress'].forEach(function (t) { window.removeEventListener(t, v.keys, true); });
        try { v.el.remove(); } catch (e) {}
        if (v.after) notyOut(v.after);                           // важное, что было сказано под заставкой (главный источник сменён)
        // кнопку зажали под заставкой — её отпускание Lampa не должна принять за нажатие (OK — «Enter» на экране)
        var held = v.down || {};
        if (Object.keys(held).length) {
            var swallow = function (e) {
                var k = e.keyCode || e.which;
                if (!held[k]) return;
                e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation();
                if (e.type === 'keyup') delete held[k];
                if (!Object.keys(held).length) end();
            };
            var end = function () { clearTimeout(tm); ['keydown', 'keyup'].forEach(function (t) { window.removeEventListener(t, swallow, true); }); };
            var tm = setTimeout(end, 3000);
            ['keydown', 'keyup'].forEach(function (t) { window.addEventListener(t, swallow, true); });
        }
    }
    /* Плагины, что сами фильм не включают (не Lampac: Online Mod, Lordfilm, Showy, свои), — список показали и ждут
     * выбора: заставку снимаем через STEP_OTHER, а не через 30 с впустую. */
    var STEP_OTHER = 8000, AUTOPLAY = ['skaz', 'z01'], readyPoll = null;
    // READY_FAST чуть меньше шага опроса: два опроса подряд дают 249–251 мс по Date.now() — при 250 каждый второй раз
    // ждали бы лишний опрос; опоздавшие опросы «подряд» (слабый ТВ) идут через считаные миллисекунды и не проходят
    var READY_TICK = 250, READY_FAST = 200, READY_SLOW = 800, STEP_FLOOR = 1200;
    /** Узел ещё в документе. Узнать нельзя — считаем, что да (прежний список «ещё на экране»: ждём полный срок). */
    function inDoc(node) { try { return document.documentElement.contains(node); } catch (e) { return true; } }
    function stepWait() {
        var w = '';
        try { w = compOwner(Lampa.Activity.active().component); } catch (e) {}
        if (!w && search) w = search.current || '';
        return w && AUTOPLAY.indexOf(w) < 0 ? STEP_OTHER : STEP_WAIT;
    }
    /** Новый шаг поиска (открыли источник, закрыли плеер): если STEP_WAIT ничего не играет — источник ждёт выбора. */
    function veilStep(nextId, floor) {
        if (!veil) return;
        clearTimeout(veil.step);
        if (readyPoll !== null) { clearInterval(readyPoll); readyPoll = null; }
        var wait = stepWait(), notBefore = Date.now() + (floor > 0 ? floor : 0);
        var finishOther = function () {
            if (!veil || veil.playing) return;
            // владелец 2026-12-05: «он автоматом должен» — список есть: сами жмём первый вариант (нужную серию), см. autoTry
            if (autoTry()) return;
            var name = '', comp = '';
            try { comp = Lampa.Activity.active().component; } catch (e) {}
            // фильм: известный источник за срок шага не показал ни одного варианта — не оставляем человека на пустом
            // экране «выберите, что включить», а ищем дальше
            if (!veil.stream && search && autoOn() && !playerOpen()) {
                var srcE = byId(compOwner(comp)), shownE = 0;
                try { if (srcE && srcE.item) shownE = $(Lampa.Activity.active().activity.render()).find(srcE.item).length; } catch (e) {}
                if (srcE && srcE.item && AUTOPLAY.indexOf(srcE.id) < 0 && !shownE && giveUp(comp, 'noanswer')) return;
            }
            // серию выбрал «Стрим»: источник её сам не включил (не Lampac или серии нет) — следующий источник, не его список
            if (veil.stream) {
                /* Источник выбрал сам человек (владелец 2026-12-05, проверка: выбрал Online Mod, Lordfilm или Showy —
                 * «не включает серию сам», и включался Z01). Он показал свой список — остаёмся в нём: серию человек
                 * выберет там, где хотел смотреть. Списка нет (пусто, ошибка) — как раньше, следующий источник. */
                var own = compOwner(comp), src = byId(own), shown = 0;
                try { if (src && src.ready) shown = $(Lampa.Activity.active().activity.render()).find(src.ready).length; } catch (e) {}
                if (search && search.chosen && own && sameSource(search.chosen, own) && shown > 0) {
                    var w = null, say = 'Выберите серию в «' + labelOf(search.chosen) + '»';
                    try { w = window.BSStream._state.ep; } catch (e) {}
                    if (w && w.id == veil.card.id && w.s > 0 && w.e > 0) say += ': сезон ' + w.s + ', серия ' + w.e;
                    var v0 = veil, B0 = window.BSStream;
                    search = null;
                    try { if (B0 && typeof B0.episodeDrop === 'function') B0.episodeDrop(v0.card); } catch (e) {}
                    veilOff();
                    return notyOut(say);
                }
                // списка у источника нет вовсе (не ответил) — это не «ждёт выбора серии»: потом в его пустой экран не возвращаемся
                if (!giveUp(comp, src && src.ready && shown === 0 ? 'noanswer' : 'manual')) streamFail('Не получилось включить серию сразу — выберите серию или источник');
                return;
            }
            // Z01/Skaz за свой срок ничего не включили (список есть, плеера нет) — не оставляем человека в их списке, пока
            // есть другие источники; источник выбрал сам человек — остаёмся
            if (search && autoOn() && !playerOpen()) {
                var ownA = compOwner(comp);
                if (ownA && AUTOPLAY.indexOf(ownA) >= 0 && !(search.chosen && sameSource(search.chosen, ownA))) { search.fallback = true; if (giveUp(comp, 'nolink')) return; }
            }
            try { name = labelOf(compOwner(comp) || (search && search.current) || ''); } catch (e) {}
            search = null;                                       // дальше сами не переключаем: заставки нет — всё было бы на виду
            veilOff();
            notyOut(name ? 'Выберите, что включить в «' + name + '»' : 'Выберите источник');
        };
        // nextId — поиск сейчас откроет этот источник (giveUp): на экране ещё карточка, а смотреть надо уже его список
        var source = null;
        try { source = typeof nextId === 'string' && nextId ? byId(nextId) : wait === STEP_OTHER ? byId(compOwner(Lampa.Activity.active().component) || (search && search.current) || '') : null; } catch (e) {}
        veil.step = setTimeout(function () {
            if (!veil || veil.playing) return;
            // срок шага вышел — опрос списка этого шага больше не нужен (иначе он кончил бы шаг второй раз)
            if (readyPoll !== null) { clearInterval(readyPoll); readyPoll = null; }
            finishOther();
        }, wait);
        /* Скорость (замер 2026-12-05: Online Mod показал список, а заставка висела ещё 8 с): у плагинов с признаком
         * списка (ready) смотрим в разметке их экрана раз в READY_TICK. Слоя «Загрузка» нет, плеер закрыт, список не
         * меняется — источник ждёт выбора, шаг кончаем сразу. Признака нет — как раньше, по сроку. Срок шага (wait)
         * не трогаем: списка нет — всё как раньше. На экране пока не этот источник — ждём его.
         * 2026-12-28 (было: «виден 3 опроса по 0,4 с» = 1,2 с на каждый шаг, что бы ни было на экране):
         *   — варианты (item) на экране, и список тот же (те же узлы, то же число) два опроса подряд — кончаем шаг.
         *     Плагины рисуют список одним куском, пункты появляются последними;
         *   — вариантов нет, есть только признак (папки «похожие»; у Lampac — строка «вы смотрели», пока он ждёт серии
         *     TMDB, пункты придут вторым шагом) — прежний срок READY_SLOW: на полусобранный список не бросаемся;
         *   — считаем время, а не опросы: на слабом ТВ опоздавшие опросы идут подряд, «два раза видел» — не «стоит»;
         *   — после смены балансера, сезона, озвучки (run.hold) прежний список мог остаться: раньше срока HOLD_MS верим
         *     только списку из новых узлов (узел прежнего первого пункта из документа убран — holdOn); иначе ждём срок;
         *   — floor: раньше этого срока шаг не кончаем (вызовы, где важна прежняя пауза 1,2 с, — STEP_FLOOR). */
        if (source && source.ready && AUTOPLAY.indexOf(source.id) < 0) {
            var pollingVeil = veil, seen = 0, since = 0, sig = '', first = null, last = null;
            var expectedOwner = compOwner(source.comp[0]);
            readyPoll = setInterval(function () {
                var opened = false;
                try { opened = !!Lampa.Player.opened(); } catch (e) {}
                if (veil !== pollingVeil || !veil || veil.playing || opened) { clearInterval(readyPoll); readyPoll = null; return; }
                var activeOwner = '', comp = '';
                try { comp = Lampa.Activity.active().component; activeOwner = compOwner(comp); } catch (e) {}
                if (activeOwner !== expectedOwner) { seen = 0; return; }
                var count = 0, n = 0, its = null, list = null, loading = 0, now = Date.now();
                try {
                    var root = $(Lampa.Activity.active().activity.render());
                    list = root.find(source.ready); count = list.length;
                    its = source.item === source.ready ? list : source.item ? root.find(source.item) : null;
                    n = its ? its.length : 0;
                } catch (e) { count = 0; }
                try { loading = $('.loading-layer').length; } catch (e) {}
                if (!count || loading) { seen = 0; return; }
                // тот же ли список, что в прошлый опрос: число пунктов и сами узлы (первый и последний); узлов нет — текст первого
                var shown = n ? its : list, f = null, l = null, s = count + '|' + n;
                try { f = shown[0]; l = shown[shown.length - 1]; } catch (e) {}
                if (!f || typeof f !== 'object') { f = l = null; try { s += '|' + textOf(shown.eq(0)); } catch (e) {} }
                // now < since — часы ТВ перевели назад (сверка времени после включения): считаем заново. Зависнуть шаг не
                // может и при переводе вперёд-назад: его всегда кончает срок шага (veil.step, 8 с) — он на setTimeout
                if (!seen || s !== sig || f !== first || l !== last || now < since) { sig = s; first = f; last = l; since = now; seen = 1; }
                else seen++;
                // только что сменили балансер, сезон или озвучку: до срока — только заведомо новый список
                var fresh = false;
                // (срок дальше HOLD_MS — часы перевели назад, он не настоящий: не ждём его)
                if (run && run.hold && now < run.hold && run.hold - now <= HOLD_MS && run.comp === comp) {
                    try { fresh = !!run.mark && n > 0 && its[0] !== run.mark && !inDoc(run.mark); } catch (e) { fresh = false; }
                    if (!fresh) return;
                }
                if (seen < 2 || now - since < (n ? READY_FAST : READY_SLOW) || (now < notBefore && notBefore - now <= STEP_FLOOR)) return;
                if (fresh) { run.hold = 0; run.mark = null; }
                clearInterval(readyPoll); readyPoll = null; clearTimeout(veil.step); finishOther();
            }, READY_TICK);
        }
    }
    function veilGiveUp(t) {
        if (!veil || askBack() || streamManualStay() || streamFail('Не получилось включить серию — выберите серию или источник')) return;
        if (search && search.identityConflict) return identityFailure();
        veilOff();
        search = null;
        try { if (Lampa.Player.opened()) Lampa.Player.close(); } catch (e) {}
        notyOut(t);
    }
    /** «Назад» на заставке: всё остановить и вернуться на карточку. */
    var cancelled = { id: 0, at: 0 };
    /** «Назад» на заставке был только что для этого фильма — экран источника, открывшийся позже, сам не включает. */
    function wasCancelled(id) { return !!id && cancelled.id == id && Date.now() - cancelled.at < 20000; }
    /** После «Назад» на заставке ссылка, запрошенная до отмены, ещё приходит — источник зовёт Player.play, ядро показывает
     *  рекламу (её «Назад» ничего не делает) и плеер поверх карточки или поиска: пульт «не работает» (владелец 2026-12-02).
     *  Такой запуск не пропускаем (bsfix.js hookPlay), пока человек сам не нажал ОК или мышью: это уже его выбор. */
    /** Коды ОК пульта — как у ядра (Keypad isEnter + 65376 у клавиатуры Lampa): 13, 29443, 117, 65385, 65376. */
    var OK_KEYS = { 13: 1, 29443: 1, 117: 1, 65385: 1, 65376: 1 };
    function blockLate() {
        cancelled.block = true;
        var off = function (e) {
            if (e && e.type === 'keydown' && !OK_KEYS[e.keyCode || e.which]) return;
            cancelled.block = false;
            if (identitySession && identitySession.cancelled) identitySession.released = true;
            window.removeEventListener('keydown', off, true);
            window.removeEventListener('click', off, true);
        };
        window.addEventListener('keydown', off, true);
        window.addEventListener('click', off, true);
    }
    /** Запуск видео — запоздалый, после отмены «Назад» (заставки нет, экрана источника на экране нет, ОК не нажимали). */
    function stalePlay() {
        if (!cancelled.block || veil || Date.now() - cancelled.at > 60000) return false;
        // с экрана источника ещё не ушли (или он открылся уже после отмены и мы его закрываем) — ссылка туда тоже запоздалая
        if (cancelled.leave) return true;
        try { return !compOwner(Lampa.Activity.active().component); } catch (e) { return false; }
    }
    /* BUG-008: «Назад» останавливает всё сразу. Раньше с экрана источника уходили через 0,3 с: за это время плагин
     * успевал показать «В «…» нет видео — пробую «…»» (bsfix.js сверяет только «экран ещё открыт»), а пришедшая ссылка
     * включала плеер (stalePlay не считал её запоздалой, пока на экране источник). Теперь: отложенные шаги поиска
     * снимаем (searchStop), с экрана источника уходим тут же (плеер открыт — после его закрытия, как раньше), и пока
     * не ушли — любой запуск видео запоздалый (cancelled.leave). */
    var LATE_SCREEN = 8000;
    /** С экрана источника — назад на карточку. only — уйти только с этого экрана (объект Activity.active()): если на
     *  экране уже другой (его открыл человек или кто-то ещё), не трогаем. */
    function leaveSource(only) {
        try {
            var a = Lampa.Activity.active();
            if (only && a !== only && !(only.activity && a.activity === only.activity)) return false;
            if (compOwner(a.component)) { Lampa.Activity.backward(); return true; }
        } catch (e) {}
        return false;
    }
    function sourceNow() { try { var a = Lampa.Activity.active(); return a && compOwner(a.component) ? a : null; } catch (e) { return null; } }
    function veilCancel() {
        identityCancel();
        var c = { id: veil && veil.card ? veil.card.id : 0, at: Date.now(), leave: true }, wasOpen = playerOpen();
        var under = wasOpen ? sourceNow() : null;                // экран источника под плеером: с него уйдём после закрытия плеера
        cancelled = c;
        try { blockLate(); } catch (e) {}
        veilOff();
        search = null;
        searchStop();
        lastFail = { at: 0, ok: false };
        // заставка проглотила «Назад», отмена «Загрузки» Lampa не сработала — слой убираем сами, иначе висит над карточкой
        try { if (window.BSFix && BSFix.stopLoading) BSFix.stopLoading(); } catch (e) {}
        try { if (wasOpen) Lampa.Player.close(); } catch (e) {}
        if (!wasOpen) leaveSource();
        setTimeout(function () {
            if (cancelled !== c || veil || search) return;        // уже нажали «Смотреть» снова — новый поиск не трогаем
            // только тот экран, что был под плеером: экран, открытый за эти 0,3 с (человеком, ботом), — не наш
            if (under) leaveSource(under);
            c.leave = false;
            // «Смотреть» нажали на афише «Стрима» — и карточку, открытую ради этой кнопки, закрывает он (сразу главная)
            try { var B = window.BSStream; if (B && typeof B.watchCancelled === 'function') B.watchCancelled(c.id); } catch (e) {}
        }, 300);
    }
    /** Экран источника для фильма id сейчас откроют нарочно (бот «Смотреть», bstg.js): после недавней отмены его не
     *  закрываем и видео с него не держим. Действует 90 с — столько бот ждёт карточку. */
    var wantedFor = { id: 0, until: 0 };
    function wanted(id) { wantedFor = { id: id, until: Date.now() + 90000 }; }
    function isWanted(id) {
        if (!id) return false;
        if (wantedFor.id == id && Date.now() < wantedFor.until) return true;
        try { var b = window.BS_BOT_PLAY; return !!(b && b.id == id && Date.now() < b.until); } catch (e) { return false; }
    }
    /** Экран источника открылся уже после отмены (плагин открывает его не сразу по ОК, а после своего запроса): человек
     *  его не просил (ОК после отмены не нажимал — cancelled.block) — закрываем и видео с него не включаем. Только экран
     *  того же фильма, что отменили: фильм экрана неизвестен (нет movie или id 0) или другой — не наш, не трогаем.
     *  Открыли нарочно (isWanted: бот «Смотреть») — тоже не трогаем и запрет на запуск видео снимаем. Закрываем именно
     *  этот экран: поверх него уже другой — оставляем. */
    function lateScreen(e) {
        var c = cancelled, id = 0, scr = e.object || null;
        if (!c.block || c.late || veil || search || Date.now() - c.at > LATE_SCREEN || !compOwner(e.component)) return;
        try { id = (e.object && e.object.movie && e.object.movie.id) || 0; } catch (x) { id = 0; }
        if (!id || !c.id || id != c.id) return;
        if (isWanted(id)) { c.block = false; if (identitySession) identitySession.released = true; return; }
        c.leave = c.late = true;
        setTimeout(function () {
            c.leave = false;
            if (cancelled !== c || !c.block || veil || search) return;
            log('экран источника открылся после отмены — закрываю');
            try { if (window.BSFix && BSFix.stopLoading) BSFix.stopLoading(); } catch (x) {}
            leaveSource(scr);
        }, 300);
    }
    function onPlayer(type) {
        if (type === 'start') pfStop();
        if (type === 'start') { if (readyPoll !== null) { clearInterval(readyPoll); readyPoll = null; } try { var B = window.BSStream; if (B && typeof B.watchDone === 'function') B.watchDone(); } catch (e) {} }
        // запуск в обход перехвата Player.play (чужой плагин заменил обёртку) — всё равно не даём плееру остаться
        if (type === 'destroy') cardBack();
        if (type === 'start' && stalePlay()) { log('запоздалый запуск после отмены — закрываю плеер'); setTimeout(function () { try { if (Lampa.Player.opened()) Lampa.Player.close(); } catch (e) {} }, 0); return; }
        if (!veil) return;
        if (type === 'start') {
            veil.playing = true; veil.firstAt = 0; clearTimeout(veil.step);
            if (run) { clearTimeout(run.timer); clearInterval(run.poll); run.started = Date.now(); }
            var v = veil;
            // внешний плеер Android: видео в другом приложении, времени Lampa не получит — заставку просто убираем
            clearTimeout(v.ext);
            v.ext = setTimeout(function () { try { if (veil === v && v.playing && !v.firstAt && Lampa.Platform.is('android')) veilOff(); } catch (e) {} }, 6000);
        }
        else if (type === 'destroy') {
            veil.playing = false; veil.firstAt = 0;
            // вариант включили мы, а видео не пошло (сторож закрыл плеер): тот же пункт второй раз не жмём — следующий
            // балансер этого плагина или следующий источник (сторож попросит о том же через fallback — см. lastFail)
            if (run && run.started) {
                /* BUG-008: сторож плеера просит о том же раньше нас (fallback через 0,6 с после закрытия, мы — через 0,7 с):
                 * отказ считали дважды, и второй «следующий балансер» сменял первый без проверки. Отказ уже учтён
                 * (failSeq вырос) — второй раз не идём. */
                var r0 = run, v0 = veil, f0 = failSeq;
                run.started = 0; clearTimeout(veil.step);
                if (readyPoll !== null) { clearInterval(readyPoll); readyPoll = null; }
                sLater(function () { if (run === r0 && veil === v0 && failSeq === f0 && !v0.playing && !playerOpen()) runFail('noanswer'); }, 700);
                return;
            }
            // не пошло — сторож закрыл, ищем дальше. Список уже на экране: прежняя пауза — сторож просит о том же
            // отказе через 0,6 с (fallback), раньше него пункт не жмём
            veilStep(undefined, STEP_FLOOR);
        }
    }
    /** Видео идёт под заставкой: длина известна — судим (played); не известна 8 с хода — снимаем заставку без суда. */
    function onTime(e) {
        if (!veil || !veil.playing) return;
        var t = e && typeof e.current === 'number' ? e.current : NaN, d = e && e.duration;
        try { if (isNaN(t)) t = Lampa.PlayerVideo.video().currentTime; } catch (x) {}
        try { if (!(d > 0) || !isFinite(d)) d = Lampa.PlayerVideo.video().duration; } catch (x) {}
        if (!(t > 0.5)) return;
        if (!veil.firstAt) veil.firstAt = Date.now();
        if ((d > 0 && isFinite(d)) || Date.now() - veil.firstAt > 8000) played(d > 0 && isFinite(d) ? d : -1);
    }

    /* ---------- сам включает первый рабочий вариант ----------
     * Владелец 2026-12-05: «Зачем мне настройки заходить… Он автоматом должен. Если там есть источник, работает,
     * показывать… нажимаешь — не может извлечь файл. Ошибка». Сквозная проверка (48 названий, каждый источник до самого
     * видео): источник показывает список, а пункт не включается — «Не удалось извлечь ссылку», ссылка 4xx/5xx, пустой
     * плейлист; соседний балансер того же плагина при этом играет. Раньше Online Mod, Showy, Lordfilm и серверы Lampac
     * под заставкой только показывали список («выберите, что включить») — на ошибку человек натыкался сам.
     * Теперь под заставкой «Подбираю, где посмотреть» эти плагины ведём сами, как человек с пультом:
     *   список → (сериал: сезон через фильтр плагина) → ОК на первом варианте / нужной серии → ждём плеер LINK_WAIT;
     *   плагин ответил ошибкой (bsfix.js передаёт текст уведомления — linkError), ссылка не пришла, поток мёртвый или не
     *   пошёл (сторож плеера, bsprobe.js) → следующий балансер этого плагина (его меню «Источник», порядок — по итогам
     *   проверки: s.bal), не больше BAL_MAX; кончились → следующий источник (giveUp). Общий срок прежний — VEIL_MAX.
     * Меню плагина не показываем: Lampa.Filter по ОК на кнопке зовёт Lampa.Select.show(пункты) — на время вызова
     * подменяем show и зовём обработчики пунктов сами (menus). Автосмена выключена (bs_auto_source) — всё как раньше. */
    var AUTO_ERR_WAIT = 4000, LINK_WAIT = 12000, BAL_MAX = 3, CLICK_MAX = 3, HOLD_MS = 1200, LINK_ERR = /не удалось|недоступ|не найден|нет ссылки|ошибка|сбой|error|failed/i;
    var run = null;       // {comp, id, clicks, bal, tried: {балансер: 1}, timer, poll, sig, at, started, season, hold, mark}
    var lastFail = { at: 0, ok: false }, failSeq = 0;
    function runStop() { if (run) { clearTimeout(run.timer); clearInterval(run.poll); } run = null; }
    /** Сейчас сменим (или только что сменили) балансер, сезон, озвучку — на экране ещё может быть прежний список: HOLD_MS
     *  его не трогаем. els — пункты прежнего списка, взятые ДО смены: узел первого из них запоминаем (run.mark). Плагин
     *  убрал его из документа и нарисовал другие узлы — список новый, срок можно не досиживать (опрос в veilStep).
     *  Прежний список был пуст или узлов не видно — метки нет: ждём весь срок, как раньше. */
    function holdOn(els) {
        if (!run) return;
        run.hold = Date.now() + HOLD_MS; run.mark = null;
        try { if (els && els.length && els[0] && typeof els[0] === 'object') run.mark = els[0]; } catch (e) {}
    }
    function autoOn() { return lsGet('bs_auto_source') !== 'false'; }
    function playerOpen() { try { return !!Lampa.Player.opened(); } catch (e) { return false; } }
    function screenNow() { try { var a = Lampa.Activity.active(); return { comp: a.component, root: $(a.activity.render()) }; } catch (e) { return null; } }
    /** Серия, которую выбрал «Стрим» для карточки под заставкой: {s, e} или null. */
    function wantEp() {
        try { var w = window.BSStream._state.ep; if (veil && w && w.id == veil.card.id && w.s > 0 && w.e > 0) return { s: w.s | 0, e: w.e | 0 }; } catch (e) {}
        return null;
    }
    function num(t) { var m = /\d+/.exec(String(t === undefined || t === null ? '' : t)); return m ? parseInt(m[0], 10) : 0; }
    function textOf(el) { try { var t = el.text(); return typeof t === 'string' ? t.replace(/\s+/g, ' ').replace(/^ | $/g, '') : ''; } catch (e) { return ''; } }
    /** Номер серии пункта списка: у Lampac — свой значок номера, у остальных — «Серия 5», «5 серия», «05 …» в тексте. */
    function epOf(el) {
        var n = 0;
        try { var b = el.find('.online-prestige__episode-number'); if (b && b.length) n = num(textOf(b)); } catch (e) {}
        if (n) return n;
        var t = textOf(el), m = /(?:серия|эпизод|episode)\s*(\d+)|(\d+)\s*(?:серия|эпизод|episode)/i.exec(t) || /^(\d+)(?!\d|\s*сезон)/.exec(t);
        return m ? parseInt(m[1] || m[2], 10) : 0;
    }
    /** Номер сезона в тексте пункта («S3 / Серия 12», «(3 сезон) - 12 серия») или 0. */
    function seasonOf(el) {
        var m = /(?:^|[^a-zа-я0-9])s(\d+)(?![0-9a-zа-я])|(\d+)\s*сезон|сезон\s*(\d+)/i.exec(textOf(el));
        return m ? parseInt(m[1] || m[2] || m[3], 10) : 0;
    }
    /* ---------- сквозной номер серии (владелец 2026-12-06: «Ты тот, кого я люблю», 2 сезон — «не включается») ----------
     * Замер на настоящих источниках: у части балансеров сезонов нет вовсе — серии идут подряд с начала сериала (Z01/LordFilm:
     * «1 сезон», серии 1–26, а по TMDB это 15 серий 1-го сезона и 11 — второго); так же считают сайты с озвучкой («23 серия»).
     * Мы искали «сезон 2» и говорили «Сезона 2 в источниках пока нет». Теперь: в источнике один сезон (или сезон не
     * назван), а номера в списке идут дальше, чем серий в сезонах до нужного по TMDB, — нужная серия стоит под сквозным
     * номером (серий в прежних сезонах + номер серии). Включаем её, только если такой номер в списке есть и у списка
     * есть явные признаки сквозного счёта (contList). */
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
    /** Сколько серий вышло всего: сквозной номер последней вышедшей по TMDB. 0 — неизвестно (заявленные серии не в счёт:
     *  сезон на 39 серий, из которых вышло 12, сделал бы «вышедшим» любой длинный список). */
    function airedAbs(card) {
        var l = card && card.last_episode_to_air;
        return l ? absEp(card, l.season_number, l.episode_number) : 0;
    }
    /* Сквозной ли счёт у списка — только по явным признакам (проверка кода 2026-12-06: по одному «номера ушли дальше 1-го
     * сезона» включали чужую серию — список «1 сезон 1–16» при 15 сериях по TMDB это лишняя серия или перемонтаж, а не
     * 2 сезон 1 серия):
     *   — счёт TMDB известен: серий в прежних сезонах (prev) и сколько вышло всего (air);
     *   — список кончается там же, где вышедшее: не дальше air + 1 (источник бывает на серию впереди TMDB) и не раньше
     *     air − CONT_LAG (перемонтаж 1-го сезона «1–24» при 20 вышедших и короткий список при 27 вышедших — мимо);
     *   — в нужном сезоне по списку уже не меньше CONT_MIN серий (одна-две «лишних» — не признак);
     *   — номера идут с 1-й серии подряд (без CONT_GAP и больше пропусков) либо все дальше прежних сезонов («Одноголосый:
     *     серия 27» при 15 сериях 1-го сезона).
     * Сомневаемся — счёт обычный: «сезона нет», соседний балансер, следующий источник — как до 2.4.31. */
    var CONT_LAG = 2, CONT_MIN = 3, CONT_GAP = 2;
    function listStat(eps) {
        var st = { min: 0, max: 0, n: 0, has: {} }, i, x;
        for (i = 0; i < (eps || []).length; i++) {
            x = eps[i] | 0;
            if (!(x > 0) || st.has[x]) continue;
            st.has[x] = 1; st.n++;
            if (x > st.max) st.max = x;
            if (!st.min || x < st.min) st.min = x;
        }
        return st;
    }
    /** named — сезон в списке назван нужным («2 сезон: серии 16–27»): тогда номера должны начинаться ровно с prev + 1. */
    function contList(card, prev, st, named) {
        var air = airedAbs(card);
        if (!(prev > 0) || !(air > 0) || !st.max) return false;
        if (st.max > air + 1 || st.max < air - CONT_LAG) return false;
        if (named) return st.min === prev + 1 && st.n >= st.max - prev - CONT_GAP;
        if (st.max - prev < CONT_MIN) return false;
        return st.min > prev || (st.min === 1 && st.n >= st.max - CONT_GAP);
    }
    /** Под каким номером серия (s, e) стоит в списке источника. shown — сезон списка (0 — не назван), eps — номера его
     *  серий. → {ep: номер в списке (0 — серии нет), off: сдвиг номеров (0 — счёт как у TMDB), last: последняя серия
     *  сезона s в списке, в счёте сезона (0 — сезона s в списке нет)}. */
    function mapEp(card, s, e, shown, eps) {
        var r = { ep: 0, off: 0, last: 0 }, st = listStat(eps), has = st.has, max = st.max;
        s |= 0; e |= 0; shown |= 0;
        if (!max || !(s > 0) || !(e > 0)) return r;
        var a = s > 1 ? absEp(card, s, e) : 0, prev = a ? a - e : 0, cnt = seasonCount(card, s);
        var cont = function () { r.off = prev; r.last = max - prev; if (cnt > 0 && r.last > cnt) r.last = cnt; if (has[a] && !(cnt > 0 && e > cnt && seasonCount(card, s + 1) > 0)) r.ep = a; return r; };
        if (shown === s) {
            // «2 сезон: серии 16–27» — сезон назван, а номера сквозные (сверяем первым: 16-я такого списка — это 1-я серия)
            if (contList(card, prev, st, true)) return cont();
            if (has[e]) r.ep = e;
            r.last = max;
            return r;
        }
        // один сезон на весь сериал, серии подряд с начала
        if (shown <= 1 && contList(card, prev, st, false)) return cont();
        return r;
    }
    /** Обратно: серия под номером n в списке со сквозным счётом — какая это серия по TMDB: {s, e}; счёт списка обычный
     *  (или не разобрать — признаки те же, что в mapEp) — null. Плееру и «Продолжить» отдаём счёт TMDB: по нему человек
     *  выбирал серию. Номер дальше, чем знает TMDB (источник на серию впереди), — следующая серия последнего сезона. */
    function unmapEp(card, shown, eps, n) {
        var st = listStat(eps), s, c, left, prev = 0;
        shown |= 0; n |= 0;
        if (!(n > 0) || !st.max) return null;
        if (shown > 1) {
            prev = absEp(card, shown, 1) - 1;
            return contList(card, prev, st, true) && n > prev ? { s: shown, e: n - prev } : null;
        }
        for (s = 1, left = n; (c = seasonCount(card, s)) > 0 && left > c && seasonCount(card, s + 1) > 0; s++) { left -= c; prev += c; }
        if (!(s > 1) || !(seasonCount(card, s) > 0)) return null;
        return contList(card, prev, st, false) ? { s: s, e: left } : null;
    }
    function menus(fn) {
        var S = Lampa.Select, orig = S && S.show, close = S && S.close, calls = [];
        if (typeof orig !== 'function') return null;
        S.show = function (p) { calls.push(p); };
        // меню мы не открывали — закрывать нечего: настоящий Select.close тут падает (нет активного меню), и обработчик
        // плагина обрывался на полпути (серверы Lampac: балансер менялся, а мы считали, что нет)
        if (typeof close === 'function') S.close = function () {};
        try { return fn(calls); } catch (e) { log('меню плагина', e.message); return null; }
        finally { S.show = orig; if (typeof close === 'function') S.close = close; try { Lampa.Controller.toggle('content'); } catch (e) {} }
    }
    /** Открыть сезон s фильтром плагина. 'ok' — переключили (список перерисуется), 'same' — уже он, 'miss' — такого
     *  сезона в источнике нет, 'single' — его нет, а сезон в источнике всего один (первый), 'none' — фильтра сезонов нет. */
    function pickSeason(root, s) {
        var btn = root.find('.filter--filter');
        if (!btn || !btn.length || typeof btn.eq !== 'function') return 'none';
        return menus(function (calls) {
            btn.eq(0).trigger('hover:enter');
            var p = calls[0], g = null, it = null, i;
            if (!p || !p.items || typeof p.onSelect !== 'function') return 'none';
            for (i = 0; i < p.items.length && !g; i++) {
                var x = p.items[i];
                if (x && x.items && x.items.length && /сезон|season/i.test(String(x.title || '') + ' ' + String(x.stype || ''))) g = x;
            }
            if (!g) return 'none';
            for (i = 0; i < g.items.length && !it; i++) if (num(g.items[i] && g.items[i].title) === s) it = g.items[i];
            // в источнике один сезон — первый: серии там могут идти подряд с начала сериала (сквозной номер, см. mapEp)
            if (!it) return g.items.length === 1 && num(g.items[0] && g.items[0].title) === 1 && s > 1 ? 'single' : 'miss';
            if (it.selected) return 'same';
            calls.length = 0;
            p.onSelect(g);
            var p2 = calls[0];
            if (!p2 || !p2.items || typeof p2.onSelect !== 'function') return 'none';
            for (i = 0, it = null; i < p2.items.length && !it; i++) if (num(p2.items[i] && p2.items[i].title) === s) it = p2.items[i];
            if (!it) return 'miss';
            try { p2.onSelect(it); } catch (e) { log('меню плагина', e.message); }
            return 'ok';
        }) || 'none';
    }
    /** Следующая озвучка фильтром плагина (серии нет в выбранной озвучке — в другой она может быть: новую серию первой
     *  выкладывает одна студия). tried — {название: 1}, уже смотрели. true — переключили (список перерисуется). */
    var VOICE_MAX = 3;
    /** to — название озвучки, которую надо вернуть (перебор кончился ничем: в плагине остаётся выбор человека, а не
     *  последняя из просмотренных). tried.__first — озвучка, выбранная до перебора, tried.__cur — выбранная нами. */
    function pickVoice(root, tried, to) {
        var btn = root.find('.filter--filter');
        if (!btn || !btn.length || typeof btn.eq !== 'function') return false;
        return !!menus(function (calls) {
            btn.eq(0).trigger('hover:enter');
            var p = calls[0], g = null, it = null, i, n = 0;
            if (!p || !p.items || typeof p.onSelect !== 'function') return false;
            for (i = 0; i < p.items.length && !g; i++) {
                var x = p.items[i];
                if (x && x.items && x.items.length > 1 && /перевод|озвуч|voice/i.test(String(x.title || '') + ' ' + String(x.stype || ''))) g = x;
            }
            if (!g) return false;
            if (to) {
                for (i = 0; i < g.items.length && !it; i++) if (balClean(g.items[i] && g.items[i].title) === to) it = g.items[i];
                if (!it || it.selected) return false;
            } else {
                for (i = 0; i < g.items.length; i++) {
                    var t = balClean(g.items[i] && g.items[i].title);
                    if (g.items[i] && g.items[i].selected && t) { tried[t] = 1; if (!tried.__first) tried.__first = t; }
                }
                for (i in tried) if (tried.hasOwnProperty(i) && i.indexOf('__') !== 0) n++;
                if (n > VOICE_MAX) return false;
                for (i = 0; i < g.items.length && !it; i++) {
                    var name = balClean(g.items[i] && g.items[i].title);
                    if (name && !tried[name] && !/субтитр|subtitle|^sub$|оригинал/i.test(name)) it = g.items[i];   // субтитры — не озвучка
                }
                if (!it) return false;
                tried[balClean(it.title)] = 1;
            }
            calls.length = 0;
            p.onSelect(g);
            var p2 = calls[0], hit = null;
            if (!p2 || !p2.items || typeof p2.onSelect !== 'function') return false;
            for (i = 0; i < p2.items.length && !hit; i++) if (balClean(p2.items[i] && p2.items[i].title) === balClean(it.title)) hit = p2.items[i];
            if (!hit) return false;
            log('поиск: озвучка' + (to ? ' (возвращаю прежнюю)' : ''), String(it.title).slice(0, 40));
            tried.__cur = to ? '' : balClean(it.title); tried.__say = to ? '' : $.trim(String(it.title));
            try { p2.onSelect(hit); } catch (e) { log('меню плагина', e.message); }
            return true;
        });
    }
    /** Перебор озвучек кончился ничем — возвращаем ту, что была выбрана у человека (плагин запоминает выбор). */
    function voiceBack(root) {
        var v = run && run.voices;
        if (!v || !v.__first || !v.__cur || v.__cur === v.__first) return false;
        return pickVoice(root, v, v.__first);
    }
    /** Серии списка на экране: {season (0 — не назван), eps: [номера], real: это настоящий список плагина}. Плагины Lampac
     *  дорисовывают в конец списка серии из TMDB, которых в источнике ещё нет (те же пункты, только без ссылки): настоящий
     *  список знает bsfix.js (перехват draw) — по нему и судим; нет его — номера из текста пунктов. */
    function listNow(els) {
        var L = null, eps = [], season = 0, i;
        try { if (window.BSFix && typeof window.BSFix.listed === 'function') L = window.BSFix.listed(); } catch (e) {}
        if (L && L.eps && L.eps.length) return { season: L.season | 0, eps: L.eps, real: true };
        for (i = 0; i < els.length; i++) { var el = els.eq(i), n = epOf(el); if (n > 0) eps.push(n); if (!season) season = seasonOf(el); }
        return { season: season, eps: eps, real: false };
    }
    /** Сезон в источнике есть, а серия ещё не вышла ни в одной озвучке: поиск кончаем на этом списке и спрашиваем, включить
     *  ли последнюю вышедшую (как bsfix.js askLast у Z01 и Skaz). el — её пункт в списке. */
    function askLastEl(el, name, w, last, mapped, list, shown) {
        var v = veil, B = window.BSStream, back = function () { try { Lampa.Controller.toggle('content'); } catch (e) {} };
        runStop();
        search = null;
        try { if (v && B && typeof B.episodeDrop === 'function') B.episodeDrop(v.card); } catch (e) {}
        veilOff();
        var say = 'Серии ' + w.e + ' (сезон ' + w.s + ') в «' + name + '» ещё нет — есть до ' + last + '-й. Выберите серию';
        log('поиск: серия ещё не вышла', 'S' + w.s + ' E' + w.e + ', есть до ' + last);
        if (!el || !Lampa.Select || typeof Lampa.Select.show !== 'function') { notyOut(say); return true; }
        try {
            Lampa.Select.show({
                title: 'Серия ' + w.e + ' ещё не вышла в озвучке',
                items: [{ title: 'Включить серию ' + last, play: true }, { title: 'Выбрать серию самому' }],
                onBack: back,
                onSelect: function (a) {
                    back();
                    if (!a || !a.play) return;
                    setTimeout(function () {
                        try {
                            if (playerOpen() || (el[0] && !document.documentElement.contains(el[0]))) return;
                            if (mapped && window.BSFix && window.BSFix.mappedPick) window.BSFix.mappedPick(null, mapped, list, el[0], shown);
                            el.trigger('hover:enter');
                        } catch (e) { log('серия', e.message); }
                    }, 100);
                }
            });
        } catch (e) { log('серия', e.message); notyOut(say); }
        return true;
    }
    function balClean(x) { return String(x || '').replace(/<[^>]+>/g, '').toLowerCase().replace(/[^a-zа-я0-9. ()_-]/g, '').replace(/^\s+|\s+$/g, ''); }
    /** Балансер этого экрана уже пробовали — знает bsfix.js (patchBalancers: пустые он перебирает сам, без нас). BUG-008:
     *  вариант не включился — мы снова брали «лучший по проверке», который секунды назад ответил «пусто»: лишний запрос
     *  и срок на него, а нетронутые балансеры оставались без попытки. */
    function fixTried(name) {
        try { return !!(name && window.BSFix && typeof window.BSFix.balTried === 'function' && window.BSFix.balTried(name)); } catch (e) { return false; }
    }
    function balName(it) { return balClean(it && (it.source || it.balanser || it.title)); }
    /** Место балансера в списке имён list: по ключу плагина или по подписи в меню. -1 — нет. */
    function balAt(list, it) { var a = list.indexOf(balName(it)); return a >= 0 ? a : list.indexOf(balClean(it && it.title)); }
    function isLoose(name) { return !!name && LOOSE.indexOf(balClean(name)) >= 0; }
    /** Пункт балансера «по названию» (VK Видео, Rutube) — тот ли фильм: в подписи есть название карточки (русское или
     *  оригинальное) целыми словами, нет слов «трейлер», «обзор», «документальный»…, а год, если назван, — год фильма.
     *  Название из одного короткого слова («Оно», «Она») так не проверить — тогда нужен и год в подписи. */
    var LOOSE_BAD = /трейлер|тизер|обзор|разбор|реакци|документальн|интервью|фильм о фильме|как снимали|саундтрек|пересказ|краткое содержание|за \d+ минут|все части|нарезк|момент|смешн|клип|trailer|teaser|review|recap|behind the scenes|shorts/i;
    function looseOk(card, text) {
        var t = ' ' + normTitle(String(text || '').replace(/<[^>]*>/g, ' ')) + ' ', y = yearOf(card), names = [], i, hit = '';
        if (!card || LOOSE_BAD.test(String(text || ''))) return false;
        [card.title, card.name, card.original_title, card.original_name].forEach(function (n) { n = normTitle(n); if (n && names.indexOf(n) < 0) names.push(n); });
        for (i = 0; i < names.length && !hit; i++) if (t.indexOf(' ' + names[i] + ' ') >= 0) hit = names[i];
        if (!hit) return false;
        // фильм ещё не вышел (дата выхода впереди) — в VK и Rutube под его названием только подделки
        var rd = /^(\d{4})-(\d\d)-(\d\d)/.exec(String(card.release_date || card.first_air_date || ''));
        if (rd && ((+rd[1] - 1970) * 365.25 + (+rd[2] - 1) * 30.44 + (+rd[3])) * 86400000 > Date.now()) return false;
        var first = t.indexOf(' ' + hit + ' ') === 0;                // подпись начинается с названия
        // год — первый после названия (дальше в подписи бывает дата загрузки ролика): тот же; соседний — только когда
        // подпись начинается с названия («Время преступления: Свободное падение (2024)» при фильме «Свободное падение»
        // 2025 года — другой фильм)
        var ym = / (19[3-9]\d|20[0-4]\d) /.exec(t.slice(t.indexOf(' ' + hit + ' ') + hit.length + 1)), yr = ym ? +ym[1] : 0;
        if (yr && !(y && (yr === y || (first && Math.abs(yr - y) === 1)))) return false;
        return yr > 0 || hit.length >= 6 || hit.indexOf(' ') > 0;
    }
    /** Следующий балансер плагина через его меню «Источник»: сначала проверенные (src.bal), потом остальные, как стоят в
     *  меню, последними — те, что в проверке ничего не включили (src.skip). onlyBad — менять, только если сейчас выбран
     *  балансер из src.skip (первый шаг: не тратим срок на заведомо нерабочий). */
    function nextBalancer(root, src, onlyBad) {
        if (!run || run.bal >= BAL_MAX) return false;
        var btn = root.find('.filter--sort');
        if (!btn || !btn.length || typeof btn.eq !== 'function') return false;
        return !!menus(function (calls) {
            btn.eq(0).trigger('hover:enter');
            var p = calls[0], list = [], pref = src.bal || [], skip = src.skip || [], i, bad = false;
            if (!p || !p.items || typeof p.onSelect !== 'function') return false;
            for (i = 0; i < p.items.length; i++) {
                var it = p.items[i], name = balName(it);
                if (!name) continue;
                if (it.selected) { run.tried[name] = 1; run.cur = name; bad = balAt(skip, it) >= 0; continue; }
                if (it.ghost || run.tried[name]) continue;
                if (fixTried(name)) { run.tried[name] = 1; continue; }
                var at = balAt(pref, it);
                list.push({ it: it, name: name, at: balAt(skip, it) >= 0 ? 5000 + i : balAt(LOOSE, it) >= 0 ? 3000 + i : at < 0 ? 1000 + i : at });
            }
            if (!list.length) return false;
            list.sort(function (a, b) { return a.at - b.at; });
            if (onlyBad && (!bad || list[0].at >= 5000)) return false;
            run.tried[list[0].name] = 1; run.cur = list[0].name; run.bal++; run.clicks = 0; run.season = false; run.voices = null;
            var was = null;
            try { if (src.item) was = root.find(src.item); } catch (e) {}
            holdOn(was);
            log('поиск: балансер', list[0].name);
            try { p.onSelect(list[0].it); } catch (e) { log('меню плагина', e.message); }
            return true;
        });
    }
    /** Какой балансер выбран в плагине сейчас — из его меню «Источник» (run.cur). Плагин меняет балансер и сам (серверы
     *  Lampac — по обратному отсчёту), поэтому запомненному имени не верим: читаем перед каждым нажатием, иначе ролики
     *  VK Видео и Rutube жали бы без сверки названия, а длину видео сверяли бы нестрого. */
    function balNow(root) {
        var btn = null;
        try { btn = root.find('.filter--sort'); } catch (e) {}
        if (!run || !btn || !btn.length || typeof btn.eq !== 'function') return;
        menus(function (calls) {
            btn.eq(0).trigger('hover:enter');
            var p = calls[0], i, name;
            if (!p || !p.items) return;
            for (i = 0; i < p.items.length; i++) if (p.items[i] && p.items[i].selected && (name = balName(p.items[i]))) {
                if (run.cur && run.cur !== name) log('поиск: плагин сам сменил балансер', run.cur + ' → ' + name);
                run.cur = name; run.tried[name] = 1;
                return;
            }
        });
    }
    /** Список источника на экране: сами жмём первый вариант (фильм) или нужную серию. true — шаг поиска продолжается
     *  (ждём ссылку, новый список или следующий балансер); false — сами не можем, дальше как раньше. */
    /** Данные пункта списка плагина (json / movie / card), если плагин их положил; иначе null. */
    function itemCard(el) {
        var d = null;
        try { d = typeof el.data === 'function' ? el.data('json') || el.data('movie') || el.data('card') : null; } catch (e) {}
        if (typeof d === 'string') { try { d = JSON.parse(d); } catch (e) { d = null; } }
        return d && typeof d === 'object' ? d : null;
    }
    function autoTry() {
        if (!veil || veil.playing || !search || !autoOn() || playerOpen()) return false;
        var sc = screenNow(), who = sc ? compOwner(sc.comp) : '', src = byId(who);
        if (!src || !src.item || AUTOPLAY.indexOf(src.id) >= 0) return false;
        var els = null;
        try { els = sc.root.find(src.item); } catch (e) {}
        if (!els || typeof els.eq !== 'function') return false;
        if (!run || run.comp !== sc.comp || run.id !== veil.card.id) { runStop(); run = { comp: sc.comp, id: veil.card.id, clicks: 0, bal: 0, tried: {} }; }
        /* Только что сменили балансер или сезон — на экране ещё мог остаться прежний список: ждём новый. Опрос veilStep
         * сам сюда раньше срока не зовёт; зовут другие (опрос после нашего нажатия — linkWait, giveUp('denied') его не
         * снимает). Срок не обнуляем — новый шаг досиживает остаток: по метке holdOn или по сроку (раньше обнуляли, и шаг
         * кончался через один опрос). Срок дальше HOLD_MS — часы ТВ перевели назад: такой срок не настоящий, снимаем. */
        if (run.hold && Date.now() < run.hold) {
            if (run.hold - Date.now() > HOLD_MS) run.hold = 0;
            else { veilStep(); return true; }
        }
        // выбранный в плагине балансер в проверке не включил ничего (у серверов Lampac — первый в их списке) — сразу лучший
        if (!run.checked) { run.checked = true; if (nextBalancer(sc.root, src, true)) { veilStep(); return true; } }
        // за срок шага балансер не показал ни одного варианта (не отвечает) — следующий балансер, а не следующий источник
        if (!els.length) {
            if (src.bal && nextBalancer(sc.root, src)) { veilSay('В «' + src.name + '» пробую другой вариант'); veilStep(); return true; }
            return false;
        }
        balNow(sc.root);
        var w = wantEp(), idx = 0, i, loose = isLoose(run.cur), mp = null;
        if (isTv(veil.card) && !w) return false;                 // серию выбирает человек
        // BUG-031: пункт с данными явно другого фильма (другой id, тип, год) не жмём; данных у пункта нет — как раньше, первый
        var candidates0 = [];
        if (!w) {
            for (i = 0; i < els.length; i++) candidates0.push(itemCard(els.eq(i)));
            for (idx = 0; idx < els.length && identityConflict(veil.card, candidates0[idx]); idx++) {}
            if (idx >= els.length) { log('поиск: в списке только другие фильмы'); search.identityConflict = true; return runFail('fake'); }
        }
        // VK Видео, Rutube: первый пункт — не обязательно этот фильм; берём первый с его названием, нет такого — дальше
        if (loose && !w) {
            idx = -1;
            for (i = 0; i < els.length && idx < 0; i++) if (looseOk(veil.card, textOf(els.eq(i))) && !identityConflict(veil.card, candidates0[i])) idx = i;
            if (idx < 0) { log('поиск: в «' + run.cur + '» нет ролика с названием фильма'); return runFail('fake'); }
        }
        if (w) {
            if (!run.season) {
                run.staleSeason = 0;
                var ps = pickSeason(sc.root, w.s);
                run.season = ps;
                if (ps === 'ok') { holdOn(els); veilStep(); return true; }
                if (ps === 'miss') return runFail('noepisode');
            }
            var L = listNow(els), known = {}, picked = run.season === 'ok' || run.season === 'same';
            // При расхождении доверяем реальному списку только для доказанного сквозного счёта.
            var stale = picked && L.real && L.season && L.season !== w.s;
            var shown = run.season === 'single' ? 1 : L.season || (w.s === 1 ? 1 : 0);
            if (picked && !stale) shown = w.s;
            mp = mapEp(veil.card, w.s, w.e, shown, L.eps);
            if (stale && !mp.off) {
                if (++run.staleSeason > 2) return runFail('noepisode');
                veilStep(undefined, STEP_FLOOR);                 // ждём перерисовку списка плагином — прежняя пауза
                return true;
            }
            run.staleSeason = 0;
            for (i = 0; i < L.eps.length; i++) known[L.eps[i]] = 1;
            var find = function (e, s) {
                for (var k = 0; k < els.length; k++) {
                    var el = els.eq(k), sn = seasonOf(el);
                    if (epOf(el) !== e || (L.real && !known[e])) continue;   // пункт из TMDB без ссылки (серии в источнике ещё нет)
                    // фильтра сезонов нет, а нужен не первый сезон — берём только пункт, где сезон назван (иначе включили бы
                    // серию с тем же номером из чужого сезона); s = 0 — сезон не сверяем (сквозной номер)
                    if ((!s || (sn ? sn === s : run.season !== 'none' && run.season !== 'single' || w.s === 1)) && (!loose || looseOk(veil.card, textOf(el)))) return k;
                }
                return -1;
            };
            idx = mp.off ? -1 : find(w.e, w.s);
            if (mp.ep && mp.off && !loose) {
                idx = find(mp.ep, 0);
                if (idx >= 0) log('поиск: сквозной номер', 'S' + w.s + ' E' + w.e + ' → серия ' + mp.ep);
            }
            if (idx < 0) {
                // сезон в списке есть, серии нет: смотрим другие озвучки; нет ни в одной и она новее последней — «ещё не вышла»
                var have = mp.last > 0 && (picked || shown === w.s || mp.off > 0);
                if (have && mp.last > (run.last || 0)) run.last = mp.last;
                if ((have || run.voices) && !loose) {
                    run.voices = run.voices || {};
                    // после смены озвучки плагин мог открыть другой сезон — сезон сверяем заново
                    if (pickVoice(sc.root, run.voices)) { run.season = false; holdOn(els); veilSay('В «' + src.name + '» смотрю другую озвучку'); veilStep(); return true; }
                    if (run.last > 0 && w.e > run.last) {
                        // источник человек выбрал сам — остаёмся в его списке и спрашиваем здесь (озвучка — та, где серия нашлась)
                        if (search.chosen && sameSource(search.chosen, src.id)) {
                            var li = have ? find(mp.off + mp.last, mp.off ? 0 : w.s) : -1;
                            return askLastEl(li >= 0 ? els.eq(li) : null, labelOf(who), w, have ? mp.last : run.last, mp.off ? mp.off + mp.last : 0, L, shown);
                        }
                        askNote(who, w, run.last);
                    }
                }
                voiceBack(sc.root);
                return runFail('noepisode');
            }
            search.miss = null; search.found = true;             // серия в источниках есть — «нет» и «ещё не вышла» в конце уже неправда
        }
        if (run.clicks >= CLICK_MAX) return runFail('nolink');
        // серия: номер уже сверен выше (в т. ч. сквозной) — здесь только чужие идентификаторы
        if (w && identityConflict(veil.card, itemCard(els.eq(idx)), true)) { search.identityConflict = true; return runFail('fake'); }
        run.clicks++;
        run.sig = els.length + '|' + textOf(els.eq(0));
        run.at = Date.now();
        log('поиск: сам включаю', labelOf(who) + ' — ' + textOf(els.eq(idx)).slice(0, 60));
        var vo = w && run.voices && run.voices.__cur ? run.voices.__say || run.voices.__cur : '';
        veilSay('Включаю из «' + labelOf(who) + '»' + (vo ? ' в озвучке «' + vo.slice(0, 30) + '»' : '') + '…');
        // серию нашли под сквозным номером — bsfix.js отдаст плееру и «Продолжить» счёт TMDB (trueEpisode)
        try { if (w && mp && mp.off > 0 && mp.ep > 0 && window.BSFix && typeof window.BSFix.mappedPick === 'function') window.BSFix.mappedPick(null, mp.ep, L, els.eq(idx)[0], shown); } catch (e) {}
        clearTimeout(veil.step);
        linkWait();
        els.eq(idx).trigger('hover:enter');
        return true;
    }
    /** После нашего ОК: ждём плеер LINK_WAIT; пункт оказался «папкой» (результат поиска, выбор перевода) и плагин
     *  нарисовал другой список — жмём в нём. */
    function linkWait() {
        var r = run, v = veil, stable = 0;
        clearTimeout(r.timer); clearInterval(r.poll);
        r.timer = setTimeout(function () {
            if (run !== r || veil !== v || v.playing || playerOpen()) return;
            log('поиск: ссылка не пришла за ' + LINK_WAIT / 1000 + ' с');
            runFail('nolink');
        }, LINK_WAIT);
        r.poll = setInterval(function () {
            if (run !== r || veil !== v || v.playing || playerOpen()) { clearInterval(r.poll); return; }
            var sc = screenNow(), src = sc && byId(compOwner(sc.comp)), els = null, loading = 0;
            if (!sc || sc.comp !== r.comp || !src) return;
            try { els = sc.root.find(src.item); loading = $('.loading-layer').length; } catch (e) {}
            if (!els || !els.length || loading || typeof els.eq !== 'function') { stable = 0; return; }
            stable = els.length + '|' + textOf(els.eq(0)) !== r.sig ? stable + 1 : 0;
            if (stable >= 2) { clearInterval(r.poll); clearTimeout(r.timer); if (!autoTry()) runFail('nolink'); }
        }, 400);
    }
    /** Вариант не включился (why: 'nolink' — ссылки нет или плагин ответил ошибкой, 'noanswer' — поток не пошёл, 'fake',
     *  'noepisode'): следующий балансер этого плагина, кончились — следующий источник. true — поиск идёт дальше. */
    function runFail(why) {
        var r = run, sc = screenNow(), ok = false;
        if (!r || !veil || !sc) return false;
        failSeq++;
        clearTimeout(r.timer); clearInterval(r.poll);
        r.at = 0;
        try { if (window.BSFix && BSFix.stopLoading) BSFix.stopLoading(); } catch (e) {}
        var src = byId(compOwner(sc.comp));
        // источник человек выбрал сам, а серии в нём нет — остаёмся в его списке (finishOther скажет, что выбрать)
        if (why === 'noepisode' && search && search.chosen && src && sameSource(search.chosen, src.id)) { runStop(); return false; }
        if (search && why !== 'noepisode') search.fallback = true;   // фильм в источнике есть — он не включился
        var late = !!(search && search.ask && Date.now() - search.ask.at > ASK_MORE);   // «ещё не вышла»: срок добора вышел
        if (!late && sc.comp === r.comp && src && nextBalancer(sc.root, src)) {
            veilSay('В «' + src.name + '» не открылось — пробую другой вариант');
            veilStep();
            ok = true;
        } else {
            runStop();
            ok = giveUp(sc.comp, why);
        }
        lastFail = { at: Date.now(), ok: ok };
        return ok;
    }
    /** Зовёт bsfix.js: плагин показал уведомление t. Под заставкой, после нашего ОК и до плеера ошибка («Не удалось
     *  извлечь ссылку», «Файл недоступен», «Источник не найден») — это отказ варианта: не ждём LINK_WAIT. */
    function linkError(t) {
        if (!veil || veil.playing || playerOpen()) return false;
        if (!LINK_ERR.test(String(t === undefined || t === null ? '' : t))) return false;
        /* Z01 и Skaz вариант выбирают сами. Проверка «Смотреть» 2026-12-05 («Унесённые призраками»): Z01 сказал «Не удалось
         * извлечь ссылку» и молчал до конца срока — человек оставался в его списке. Даём ему AUTO_ERR_WAIT на свою смену
         * балансера; плеера так и нет — следующий источник. */
        if (!run) {
            var sc0 = screenNow(), own0 = sc0 ? compOwner(sc0.comp) : '', v0 = veil, s0 = search;
            if (!own0 || AUTOPLAY.indexOf(own0) < 0 || !search || !autoOn() || veil.errWait) return false;
            log('поиск: источник ответил ошибкой', String(t).replace(/<[^>]*>/g, ' ').slice(0, 80));
            veil.errWait = setTimeout(function () {
                if (veil !== v0) return;
                v0.errWait = 0;
                var sc1 = screenNow();
                if (search !== s0 || v0.playing || playerOpen() || !sc1 || sc1.comp !== sc0.comp) return;
                search.fallback = true;
                giveUp(sc1.comp, 'nolink');
            }, AUTO_ERR_WAIT);
            return true;
        }
        if (!run.at || Date.now() - run.at > LINK_WAIT + 3000) return false;
        log('поиск: источник ответил ошибкой', String(t).replace(/<[^>]*>/g, ' ').slice(0, 80));
        var r = run;
        sLater(function () { if (run === r && veil && !veil.playing && !playerOpen()) runFail('nolink'); }, 0);
        return true;
    }

    /* ---------- тёзка: другой фильм или сериал с тем же названием и годом ----------
     * Владелец 2026-12-05: «в турецких сериалах открываются русские». Замер: «Восьмидесятые» (Seksenler, Турция, 2012,
     * без номера Кинопоиска) — источник Z01/Filmix ищет по русскому названию и году и отдаёт российские «Восьмидесятые»
     * (2012): 6 сезонов по 12–20 серий вместо 10 турецких. По списку источника отличить нельзя — название и год те же;
     * знает о тёзке только TMDB. Поэтому для открытой карточки один раз спрашиваем TMDB, нет ли у неё тёзки (то же
     * название, год ±1, другой id); есть — помним его сезоны (серий в каждом) и длину. Дальше список источника
     * сверяет bsfix.js (twinList: серий в сезоне — как у тёзки, а не как у нас), а длину фильма — fakeVideo. Источник с
     * тёзкой для этой карточки — «подделка» (bs_src_fake): серию оттуда сами не включаем, ищем дальше. */
    var twins = {}, TWIN_MAX = 40;
    function normTitle(t) { return String(t || '').toLowerCase().replace(/ё/g, 'е').replace(/[^a-z0-9а-я]+/g, ' ').replace(/^ +| +$/g, ''); }
    function yearOf(c) { var m = /^(\d{4})/.exec(String((c && (c.first_air_date || c.release_date)) || '')); return m ? +m[1] : 0; }
    function twinKey(card) { return (isTv(card) ? 't' : 'm') + card.id; }
    function tmdbGet(path, ok, fail) {
        try {
            if (!Lampa.TMDB || typeof Lampa.Reguest !== 'function') return fail();
            var net = new Lampa.Reguest();
            if (typeof net.timeout === 'function') net.timeout(8000);
            net.silent(Lampa.TMDB.api(path + (path.indexOf('?') < 0 ? '?' : '&') + 'api_key=' + Lampa.TMDB.key() + '&language=ru'), ok, fail);
        } catch (e) { fail(); }
    }
    /** Спросить TMDB о тёзке карточки (один раз на карточку, в памяти до TWIN_MAX карточек). */
    function twinLook(card) {
        if (!card || !(card.id > 0) || (card.source && card.source !== 'tmdb' && card.source !== 'cub')) return;
        var key = twinKey(card), tv = isTv(card), title = tv ? card.name : card.title, y = yearOf(card);
        if (twins[key] || !title || !y) return;
        var keys = Object.keys(twins);
        if (keys.length >= TWIN_MAX) delete twins[keys[0]];
        var rec = twins[key] = { twin: null, others: [], done: false };
        var end = function () { rec.done = true; };
        tmdbGet('search/' + (tv ? 'tv' : 'movie') + '?query=' + encodeURIComponent(title), function (json) {
            var list = (json && json.results) || [], want = normTitle(title), hit = null;
            for (var i = 0; i < list.length && !hit; i++) {
                var r = list[i];
                if (r && r.id != card.id && normTitle(tv ? r.name : r.title) === want && Math.abs(yearOf(r) - y) <= 1) hit = r;
            }
            // фильм: тёзки любого года — ремейки («Дюна» 1984 и 2021, «Король Лев» 1994 и 2019); длину берём у первых трёх
            if (!tv) {
                var same = [];
                for (i = 0; i < list.length && same.length < 3; i++) if (list[i] && list[i].id != card.id && normTitle(list[i].title) === want && yearOf(list[i])) same.push(list[i]);
                same.forEach(function (o) {
                    var it = { id: o.id, year: yearOf(o), runtime: 0 };
                    rec.others.push(it);
                    tmdbGet('movie/' + o.id, function (d) {
                        it.runtime = +(d && d.runtime) || 0;
                        if (hit && o.id === hit.id) rec.twin = { id: o.id, name: o.original_title || '', year: it.year, country: (d && d.origin_country && d.origin_country[0]) || '', seasons: {}, runtime: it.runtime };
                    }, function () {});
                });
                if (same.length) log('тёзки фильма', card.id + ': ' + same.map(function (o) { return o.id + ' ' + yearOf(o); }).join(', '));
                return end();
            }
            if (!hit) return end();
            tmdbGet('tv/' + hit.id, function (d) {
                d = d || {};
                var seasons = {}, all = d.seasons || [];
                for (var i = 0; i < all.length; i++) if (all[i] && all[i].season_number > 0) seasons[all[i].season_number] = all[i].episode_count | 0;
                var cc = (d.origin_country && d.origin_country[0]) || (hit.origin_country && hit.origin_country[0]) || '';
                rec.twin = { id: hit.id, name: hit.original_name || '', year: yearOf(hit), country: cc, seasons: seasons, runtime: 0 };
                log('тёзка', card.id + ' и ' + hit.id + ' ' + rec.twin.name + ' ' + rec.twin.year);
                end();
            }, end);
        }, end);
    }
    function othersOf(card) { var r = card && card.id > 0 ? twins[twinKey(card)] : null; return (r && r.others) || []; }
    function twinOf(card) { var r = card && card.id > 0 ? twins[twinKey(card)] : null; return r ? r.twin : null; }
    /** Список серий источника — тёзки? В сезоне season источник показал count серий: столько (±1) у тёзки, а у нашего
     *  сериала по TMDB — заметно иначе (от 3 серий). Тёзка или null (не знаем, не сериал, всё сходится). */
    function twinList(card, season, count) {
        var t = twinOf(card), mine = 0, list = (card && card.seasons) || [];
        season = season | 0 || 1;
        if (!t || !isTv(card) || !(count > 0)) return null;
        for (var i = 0; i < list.length; i++) if (list[i] && list[i].season_number == season) mine = list[i].episode_count | 0;
        var theirs = t.seasons[season] | 0;
        if (!(mine > 0) || !(theirs > 0)) return null;
        return Math.abs(count - theirs) <= 1 && Math.abs(count - mine) >= 3 ? t : null;
    }
    var COUNTRY = { RU: 'Россия', US: 'США', TR: 'Турция', KR: 'Южная Корея', JP: 'Япония', GB: 'Великобритания', UA: 'Украина', KZ: 'Казахстан',
        UZ: 'Узбекистан', FR: 'Франция', DE: 'Германия', IN: 'Индия', CN: 'Китай', ES: 'Испания', IT: 'Италия' };
    function twinSay(t, tv) {
        var c = (t && COUNTRY[t.country]) || '', y = (t && t.year) || '';
        return 'под этим названием другой ' + (tv ? 'сериал' : 'фильм') + (c || y ? ' (' + [c, y].filter(Boolean).join(', ') + ')' : '');
    }
    /** Зовёт bsfix.js: список на экране comp — тёзки t. Источник помним для этой карточки; идёт поиск под заставкой —
     *  true: идём к следующему источнику. Иначе false (подсказку покажет bsfix.js). */
    function wrongTitle(comp, t) {
        var id = activeMovieId(), who = compOwner(comp) || (search && search.current) || '';
        if (id && who) markFake(id, who);
        log('тёзка в источнике', who + ' ' + id);
        if (!veil || veil.playing || !search) return false;
        search.twin = t;
        veilSay('В «' + labelOf(who) + '» ' + twinSay(t, isTv(veil.card)) + ' — ищу дальше');
        return giveUp(comp, 'fake');
    }

    function fakes() { var m = null; try { m = JSON.parse(lsGet('bs_src_fake') || 'null'); } catch (e) {} return m && typeof m === 'object' ? m : {}; }
    function isFake(movie, src) {
        var m = fakes(), now = Date.now(), pre = movie + ':';
        for (var k in m) if (m.hasOwnProperty(k) && k.indexOf(pre) === 0 && now - m[k] < FAKE_LIFE && sameSource(k.slice(pre.length), src)) return true;
        return false;
    }
    function markFake(movie, src) {
        if (!movie || !src) return;
        var m = fakes(), now = Date.now(), out = {};
        m[movie + ':' + src] = now;
        Object.keys(m).filter(function (k) { return now - m[k] < FAKE_LIFE; }).slice(-100).forEach(function (k) { out[k] = m[k]; });
        lsSet('bs_src_fake', JSON.stringify(out));
    }
    /** Год в имени файла потока (…/Dune.2021.BDRip…) — не год фильма (±1)? Смотрим части пути, похожие на имя (с буквами:
     *  папка «/2023/12/» — дата загрузки, не год фильма); год — отдельное число 1930–2049, не часть слова или другого
     *  числа. Годов нет или хоть один подходит — false. */
    function yearMismatch(card, url) {
        var y = yearOf(card), path = String(url || '').split(' or ')[0].replace(/^[a-z]+:\/\/[^\/]+/i, '').split(/[?#]/)[0], found = 0, m;
        if (!y || !path) return false;
        try { path = decodeURIComponent(path); } catch (e) {}
        var parts = path.split('/');
        for (var i = 0; i < parts.length; i++) {
            if (parts[i].replace(/\.(mp4|m3u8|mkv|avi|mpd|ts)$/i, '').replace(/[^a-zа-я]/gi, '').length < 3) continue;
            var re = /(^|[^0-9a-zа-я])(19[3-9]\d|20[0-4]\d)(?![0-9a-zа-я])/gi;
            while ((m = re.exec(parts[i]))) { if (Math.abs(+m[2] - y) <= 1) return false; found++; re.lastIndex = m.index + m[1].length + 4; }
        }
        return found > 0;
    }
    /** Подделка ли. Фильм по TMDB (runtime, минуты), видео (dur, секунды), url потока:
     *  — в имени файла год другого фильма (ремейк, старая экранизация);
     *  — у фильма есть тёзки (то же название, любой год — twinLook): видео длиной с тёзку (±3 мин), а от нашего — дальше
     *    10 мин; или просто дальше max(12 мин, 15 %) от нашего — источник, что ищет по названию, отдал другой фильм
     *    (проверка 2026-12-05, Z01/Filmix: «Дюна» 1984 → 2021, «Король Лев» 1994 → 2019, «Оно» 2017 → 1990);
     *  — тёзок нет: фильм от 40 мин, а видео короче половины или 10 мин (заглушка, реклама) либо почти вдвое длиннее.
     *    Строже нельзя: расширенные версии длиннее на треть, и это тот же фильм.
     *  Сериалы, неизвестная длина, прямой эфир (Infinity) — по длине не судим. */
    function fakeVideo(card, dur, url, strict) {
        var rt = +(card && card.runtime) || 0, sec = rt * 60;
        if (isTv(card)) return false;
        if (yearMismatch(card, url)) return true;
        if (!(dur > 0) || !isFinite(dur)) return false;
        // ролик из VK Видео или Rutube (strict): чужое под названием фильма там обычное дело — длина должна сходиться
        // с TMDB: не дальше 8 мин или 8 % (титры, другая версия перевода)
        if (strict && rt >= 40 && Math.abs(dur - sec) > Math.max(480, sec * 0.08)) return true;
        var others = othersOf(card), i;
        for (i = 0; i < others.length; i++) {
            var o = others[i].runtime * 60;
            if (o >= 1200 && sec >= 1200 && Math.abs(dur - o) <= 180 && Math.abs(dur - sec) >= 600) return true;
        }
        if (rt < 40) return false;
        if (others.length && Math.abs(dur - sec) > Math.max(720, sec * 0.15)) return true;
        return dur < 600 || dur < sec * 0.5 || dur > sec * 1.8 + 600;   // много длиннее — тоже другой фильм
    }
    /** Сторож плеера: видео пошло (dur — длина в секундах, если знает). 'fake' — подделка: плеер закрываем сами и
     *  ищем дальше; иначе заставку снимаем и отметку «нет доступа» у источника стираем. */
    var playUrl = '';     // адрес потока последнего запуска плеера (год в имени файла — fakeVideo)
    function played(dur) {
        // длина ещё не известна (сторож плеера зовёт на первой секунде) — решит onTime; -1 — «так и не узнали»
        if (veil && !(dur > 0) && dur !== -1) return '';
        var w = '';
        try { w = compOwner(Lampa.Activity.active().component); } catch (e) {}
        if (veil && fakeVideo(veil.card, dur, playUrl, !!(run && isLoose(run.cur)))) {
            var v = veil, who = w || (search && search.current) || '';
            markFake(v.card.id, who);
            log('подделка', who + ' ' + Math.round(dur) + ' с при ' + v.card.runtime + ' мин' + (yearMismatch(v.card, playUrl) ? ', в имени файла другой год' : ''));
            veilSay('В «' + labelOf(who) + '» под этим названием другое видео — ищу дальше');
            v.playing = false;
            // сторож уже сказал bsfix «видео пошло» (на первой картинке) — подделка не в счёт, иначе 3 часа без поиска
            try { if (window.BSFix && BSFix.unplayed) BSFix.unplayed(); } catch (e) {}
            try { Lampa.Player.close(); } catch (e) {}
            sLater(function () { if (veil === v && !fallback('fake')) veilGiveUp('Рабочий источник не найден — выберите вручную'); }, 900);
            return 'fake';
        }
        if (w) clearDenied(w);
        if (veil) {
            // фильм включили мы под заставкой, и он идёт: экран источника под плеером человек не открывал и не видел —
            // после плеера вернём его сразу на карточку (cardBack). Сериал — нет: там список серий
            autoDone = w && !isTv(veil.card) ? { id: veil.card.id, scr: sourceNow() } : null;
            veilOff();
            if (w) notyOut('Нашёл в «' + labelOf(w) + '»');
        }
        return '';
    }
    /* «Назад» из плеера (аудит 2026-12-19, владелец разрешил смену поведения): «Смотреть» → фильм идёт → «Назад» вёл на
     * список источника, которого человек не видел (он был под заставкой), и до главной было три нажатия вместо двух.
     * Теперь после плеера — сразу карточка. Только когда: фильм (не сериал — там выбирают серию), видео пошло (played —
     * не подделка), включили его мы под заставкой (вариант, выбранный вручную со списка, — список остаётся: там же
     * выбирают другой), на экране всё тот же экран источника, плеер закрыт и новой заставки нет. Плеер закрыл не
     * человек, а сторож после сбоя («выберите вручную») — он зовёт stay(): список нужен. */
    var autoDone = null;  // {id, scr} — фильм, что идёт после нашего автозапуска, и экран источника под плеером
    var autoGen = 0;      // stay() и новый поиск отменяют и отложенный шаг cardBack (ревью Codex 2026-12-19)
    function stay() { autoDone = null; autoGen++; }
    /** Экран под плеером — всё тот же экран источника этого фильма (не сериал) */
    function sameMovieScreen(d) {
        try {
            var a = sourceNow(), c = a && (a.movie || a.card);
            return !!(a && (a === d.scr || (d.scr.activity && a.activity === d.scr.activity)) && c && c.id === d.id && !isTv(c));
        } catch (e) { return false; }
    }
    function cardBack() {
        var d = autoDone, gen = autoGen;
        autoDone = null;
        if (!d || !d.scr || veil) return;
        setTimeout(function () {
            if (gen !== autoGen || veil || autoDone) return;
            // плеер уже снова открыт: переключение внутри плеера (плейлист), а не закрытие — метку возвращаем, только
            // если под плеером всё тот же экран этого фильма
            if (playerOpen()) { if (sameMovieScreen(d)) autoDone = d; return; }
            if (leaveSource(d.scr)) log('после плеера — на карточку (фильм шёл)');
        }, 0);
    }

    /** «Смотреть» нажали: поиск по источникам для этого фильма, первый — first (ключ кнопки). */
    function startSearch(movieId, first) {
        cancelled = { id: 0, at: 0 };
        autoDone = null; autoGen++;
        pfStop();                                                // проверка заранее не спорит с поиском за сеть
        searchStop();                                            // шаги прежнего поиска (отменённого, оконченного) — не наши
        lastFail = { at: 0, ok: false };
        first = first || mainId();
        search = movieId ? { id: movieId, tried: [first], current: first, until: Date.now() + SEARCH_LIFE } : null;
    }
    var WHY = { empty: 'нет', denied: 'нет доступа', noconnect: 'нет связи', fake: 'другое видео', noepisode: 'нет серии', manual: 'сам не включает', noanswer: 'не отвечает', nolink: 'видео не открылось' };
    /** «. Пробовал: Z01 — нет; Online Mod — видео не открылось» — для последнего сообщения поиска. */
    function triedSay(s) { var l = (s && s.log) || []; return l.length ? '. Пробовал: ' + l.slice(-6).join('; ') : ''; }
    /** Экран источника comp сдался (why: 'empty' | 'denied' | 'noanswer' | 'nolink' …). true — идём к следующему источнику. */
    function giveUp(comp, why) {
        // «нет доступа» помним и без поиска «Смотреть» (источник открыли сами) — в следующий раз он последний
        var mainWas = mainId(), fresh = !!search && Date.now() <= search.until && search.id == activeMovieId();
        /* «Нет доступа» ответил один балансер, а не весь источник (замер 2026-12-06, akter-black: Kinogo, Vibix, VideoHUB,
         * Filmix — «Вы не авторизовались в telegram», а Spectre, VeoVeo, Collaps у него же открыты; первым плагин берёт
         * того, кто раньше ответил, — отказ отвечает раньше всех, и источник уходил из поиска на 7 дней). У плагинов с
         * очередью балансеров сначала пробуем соседний; отказали BAL_MAX подряд — тогда «нет доступа». */
        if (why === 'denied' && fresh && veil && !veil.playing && autoOn() && !playerOpen()) {
            var sc0 = screenNow(), src0 = sc0 && sc0.comp === comp ? byId(compOwner(comp)) : null;
            if (src0 && src0.bal && src0.item) {
                if (!run || run.comp !== comp || run.id !== veil.card.id) { runStop(); run = { comp: comp, id: veil.card.id, clicks: 0, bal: 0, tried: {} }; }
                run.checked = true;
                if (nextBalancer(sc0.root, src0)) { veilSay('В «' + src0.name + '» пробую другой вариант'); veilStep(); return true; }
            }
        }
        var ownerNow = compOwner(comp) || (fresh ? search.current : '');
        if (why === 'denied' && sameSource(ownerNow, 'skaz')) skazRecheck();   // Skaz: отметку ставит только перепроверка
        else if (why === 'denied') markDenied(ownerNow);
        var closed = why === 'denied' || why === 'noconnect';    // для поиска «нет связи» — как «нет доступа»
        if (!fresh) return false;
        var who = compOwner(comp) || search.current;
        if (!triedHas(who)) search.tried.push(who);
        if (why === 'manual' || why === 'noepisode') search.manual = who;   // ждал выбора серии — см. streamManual
        var cur = labelOf(who), id = search.id, s = search;
        // Skaz — по подписке Skaz (к входу в CUB не относится): нет подписки — он пишет «Нет доступа». Человек должен
        // просто смотреть: идём к бесплатному источнику и делаем его главным, чтобы в следующий раз без этого крюка
        // главный меняем навсегда только при настоящем «нет доступа» (accsdb/blocked); временный сбой связи (noconnect) —
        // нет: иначе один сбой Z01 делал главным Online Mod (браузер, 2026-11-17)
        var isSkaz = sameSource(who, 'skaz');
        // Skaz главным навсегда не меняем: ложный отказ (Офис тв, 2026-12-10) отключал его на неделю при живой подписке;
        // при подтверждённом отказе mainId() сама берёт бесплатный источник, пока живёт отметка
        var skazOff = why === 'denied' && sameSource(who, mainWas) && !isSkaz;   // главный без доступа — на 7 дней идёт следующий (отметка), выбор не меняем
        if (why === 'denied' && !isSkaz) markDenied(who);          // кнопка без экрана (search.current)
        noty(skazOff ? 'В «' + cur + '» нет доступа. Включаю бесплатный источник' :
            why === 'denied' && isSkaz ? 'Skaz не дал видео — ищу в других источниках' :
            (why === 'noconnect' ? 'С «' + cur + '» нет связи' : closed ? 'В «' + cur + '» нет доступа' : why === 'fake' ? 'В «' + cur + '» под этим названием другое видео' : why === 'noepisode' ? 'В «' + cur + '» этой серии нет' : why === 'manual' ? '«' + cur + '» не включает серию сам' : why === 'noanswer' ? '«' + cur + '» не отвечает' : why === 'nolink' ? 'В «' + cur + '» видео не открылось' : 'В «' + cur + '» нет') +
            ' — ищу в других источниках');
        log('поиск: ' + who + ' сдался', why);
        (search.log = search.log || []).push(cur + ' — ' + (WHY[why] || 'нет'));
        try { Lampa.Activity.backward(); } catch (e) {}
        var tries = 0;
        (function press() {
            if (search !== s) return;
            // карточку так и не увидели (браузер, 2026-11-17: плеер закрывался в тот же миг — «назад» Lampa не сделала,
            // поиск молча стоял под заставкой) — не стоим: заставку снимаем, выбрать вручную
            if (++tries > 20) { if (veil) veilGiveUp('Рабочий источник не найден — выберите вручную'); return; }
            sLater(function () {
                if (search !== s) return;                            // отменили (Назад на заставке) или начали новый поиск
                var list = null, btns = [];
                try {
                    var a = Lampa.Activity.active();
                    // всё ещё на экране источника — «назад» ещё раз (каждые 1,5 с)
                    if (a.component !== 'full' && compOwner(a.component) && tries % 5 === 0) { try { Lampa.Activity.backward(); } catch (x) {} }
                    if (a.component !== 'full' || (a.card || a.movie || {}).id != id) return press();
                    $(a.activity.render()).find('.buttons--container > .full-start__button').each(function () { btns.push($(this)); });
                    list = candidates(btns).filter(function (c) { return !triedHas(c.key); });
                    list = list.filter(function (c) { return !isFake(id, c.key); }).concat(list.filter(function (c) { return isFake(id, c.key); }));
                } catch (e) { return press(); }
                if (s.ask && veil && (!list.length || (!s.found && Date.now() - s.ask.at > ASK_MORE))) return askFinal(s);
                if (!list.length) {
                    var fb = s.fallback;
                    if (streamManualOpen(s.manual, btns, s.miss, s.twin)) return;
                    // онлайн не нашлось нигде — торренты, если включены (последними, главный источник не трогаем)
                    if (torrentLast(s, btns)) return;
                    if (streamFail(s.miss && !fb ? missSay(s.miss, '') : fb ? 'Рабочий источник не найден — выберите серию или источник' : 'Серии нет ни в одном источнике — попробуйте позже')) return;
                    // BUG-031: источники предлагали только другой фильм — говорим об этом вместо «нет нигде»
                    if (veil && s.identityConflict) return identityFailure();
                    search = null;
                    veilOff();
                    // видео не пошло нигде (fallback) — фильм есть, просто не играет: выбрать вручную
                    // одно честное сообщение: что пробовали и чем кончилось (владелец 2026-12-05)
                    return notyOut((fb ? 'Рабочий источник не найден — выберите вручную' : 'Фильма нет ни в одном источнике — попробуйте позже или другой фильм') + triedSay(s));
                }
                veilStep(list[0].key);
                s.tried.push(list[0].key);
                s.current = list[0].key;
                // главный ответил «нет доступа»: его отметка живёт 7 дней (mainId его обходит), сам выбор не меняем —
                // иначе один отказ навсегда менял главный источник (аудит 2026-12-14 A2, правило 22)
                if (skazOff && byId(list[0].key) && veil) veilSay('Ищу в «' + labelOf(list[0].key) + '»');
                else noty('Ищу в «' + labelOf(list[0].key) + '»');
                veilTick();
                list[0].btn.trigger('hover:enter');
            }, 300);
        })();
        return true;
    }

    /* Списки Lampac (Skaz, Z01): варианты с пометкой «Заблокировано» (правообладатель закрыл в этой стране) не
     * откроются — убираем их из ответа, прежде чем плагин нарисует список. Тогда «Смотреть» не упирается в них, а
     * если заблокировано всё — список пуст, и поиск переходит к следующему источнику. Дешёвая проверка первой:
     * разбираем HTML, только если в ответе есть и пункты, и это слово. */
    function dropBlocked(html) {
        if (typeof html !== 'string' || html.indexOf('videos__item') < 0 || html.indexOf('Заблокировано') < 0) return null;
        var doc = null, items, i, n = 0;
        try { doc = new DOMParser().parseFromString(html, 'text/html'); } catch (e) {}
        if (!doc || !doc.body) return null;
        items = doc.querySelectorAll('.videos__item');
        for (i = 0; i < items.length; i++) {
            if (/заблокировано/i.test(items[i].textContent || '') && items[i].parentNode) { items[i].parentNode.removeChild(items[i]); n++; }
        }
        if (!n) return null;
        log('убраны заблокированные', n + ' из ' + items.length);
        return doc.body.innerHTML;
    }
    function hookBlocked() {
        // Lampa переименовывает опечатки (lampa-source #411): request_secuses → request_success; слушаем оба имени
        ['request_secuses', 'request_success'].forEach(function (ev) { Lampa.Listener.follow(ev, onReply); });
        function onReply(e) {
            if (!e || !e.params) return;
            var out = dropBlocked(e.data);
            if (out === null) return;
            if (typeof e.abort === 'function') { var send = e.abort(); if (typeof send === 'function') send(out); return; }
            ['complite', 'complete'].forEach(function (k) {             // старое и новое имя (#411)
                var orig = e.params[k];
                if (typeof orig === 'function') e.params[k] = function () {
                    var a = Array.prototype.slice.call(arguments);
                    a[0] = out;
                    return orig.apply(this, a);
                };
            });
        }
    }

    function start() {
        try { identityHooks(); } catch (e) { log('identity', e.message); }
        try { migrate(); } catch (e) { log('перенос настроек', e.message); }
        // отказ Skaz помним 7 дней — а человек мог за это время войти или оплатить: при запуске переспрашиваем сервер
        try { if (lsGet('bs_src_denied_skaz') && skazUser()) skazRecheck(); } catch (e) { log('Skaz', e.message); }
        try { addSettings(); } catch (e) { log('настройки', e.message); }
        try { Lampa.Listener.follow('activity', onActivity); } catch (e) {}
        try { hookBlocked(); } catch (e) { log('заблокированные', e.message); }
        // карточка открылась — заранее узнаём, нет ли у неё тёзки (ответ нужен до списка источника)
        try { Lampa.Listener.follow('full', function (e) { try { if (e && (e.type === 'complite' || e.type === 'complete')) lastFull = deferCatching() ? e : null; if (e && (e.type === 'complite' || e.type === 'complete') && e.data && e.data.movie) { twinLook(e.data.movie); pfStart(e.data.movie); } } catch (x) {} }); } catch (e) {}
        // Lampa не кладёт в событие его имя (start — данные видео, destroy — {}): у каждого свой обработчик
        try { Lampa.Player.listener.follow('start', function (d) { playUrl = d && typeof d.url === 'string' ? d.url : ''; deferFire('плеер'); onPlayer('start'); }); Lampa.Player.listener.follow('destroy', function () { onPlayer('destroy'); }); } catch (e) {}
        // видео пошло — следим сами, не только через сторож плеера (его можно выключить)
        try { Lampa.PlayerVideo.listener.follow('timeupdate', onTime); } catch (e) {}
        try { deferStart(); } catch (e) { log('подключение', e.message); if (!defer) try { loadAll(); } catch (x) {} }
    }

    return { _identityOf: identityOf, _identityMatch: identityMatch, _identityPick: identityPick, _identityConflict: identityConflict, _identityEnd: identityEnd, _identityBegin: identityBegin, _identityAlive: identityAlive, _identityCancel: identityCancel, identity: function () { return identitySession; }, _skazRecheck: skazRecheck, start: start, owner: owner, mainId: mainId, isMain: isMain, pick: pick, list: LIST, useMain: useMain,
        isTorrent: isTorrent, torrentOpen: function (btn) { return torrentOpen(btn, null); }, torrentMain: torrentMain, _torrentsOn: torrentsOn,
        startSearch: startSearch, giveUp: giveUp, fallback: fallback, playOn: playOn, sourcesInfo: sourcesInfo, nameOf: nameOf, _streamEp: streamEp, _streamFail: streamFail,
        /** Видео пошло: этот источник доступен (купили подписку) — отметку «нет доступа» снимаем. */
        played: played, stay: stay, _veilProgress: veilProgress, wasCancelled: wasCancelled, wanted: wanted, stalePlay: stalePlay, _blockLate: blockLate, _lateBlocked: function () { return !!cancelled.block; }, step: function () { veilStep(undefined, STEP_FLOOR); }, linkError: linkError, balTried: function (n) { return !!(run && run.tried && run.tried[String(n || '').toLowerCase()]); }, _run: function () { return run; }, _epOf: epOf, _seasonOf: seasonOf, absEp: absEp, mapEp: mapEp, unmapEp: unmapEp, _pickVoice: pickVoice, episodeMiss: episodeMiss, missSeen: missSeen, _missSay: missSay, twinList: twinList, wrongTitle: wrongTitle, twinSay: twinSay, sharedOf: sharedOf, sharedAll: sharedAll, _twinLook: twinLook, _twinOf: twinOf, _yearMismatch: yearMismatch, veilOn: veilOn, veilOff: veilOff, _onPlayer: onPlayer, veilWanted: veilWanted, _veil: function () { return veil; }, _isFake: isFake, _fakeVideo: fakeVideo, _looseOk: looseOk, _isLoose: isLoose, _migrate: migrate, _urlsFor: urlsFor, here: function () { if (!veil) return false; try { return !!compOwner(Lampa.Activity.active().component); } catch (e) { return false; } }, _denied: denied, _sortDenied: sortDenied, order: order, _search: function () { return search; }, _candidates: candidates, _looksOnline: looksOnline, _pfStart: pfStart, _pfStop: pfStop, _pfRec: pfRec,
        _skazUser: skazUser, _posterUrl: posterUrl, _swapTo: swapTo, _compOwner: compOwner, _onActivity: onActivity, _loadAll: loadAll, _load: load, _dropBlocked: dropBlocked,
        /** Отложенные плагины источников ещё грузятся (или не начинали) — «Смотреть» ждёт главный (bsmenu.js, «Стрим»). */
        pending: deferPending, settled: settled, _deferStart: deferStart, _deferTick: deferTick, _deferFire: deferFire, _deferReplay: deferReplay, _deferWaitFor: deferWaitFor,
        _defer: function () { return defer; }, _lastFull: function (e) { if (arguments.length) lastFull = e; return lastFull; } };
})();

/* «Дополнительные плагины» (владелец 2026-12-16: «пусть сам пользователь решит»): плагины других авторов, которые люди
 * просили. Каждый — свой переключатель в «Sunic Apps → Дополнительные плагины» (ключ bs_cand_<id>), по умолчанию
 * ВЫКЛЮЧЕН и сам никогда не включается. Выключен — ни одного запроса. Включён — его адрес грузится один раз за запуск
 * (как плагин из «Расширений» Lampa); уже стоит в «Расширениях» — второй раз не грузим. В «Смотреть», автоподбор и
 * порядок источников (BSSources) они НЕ входят — это ручные плагины: у каждого своя кнопка или свой раздел.
 * Риск: чужой плагин выполняется на странице Lampa с полным доступом ко всему (настройки, ключи, сеть) — поэтому только
 * по выбору человека, с честной надписью. Адрес — только тот, что дали (правило 16: зеркал не выдумываем).
 * Не добавлены (2026-12-16): online_mod.js (уже встроен — «Online Mod»), lampa.stream/modss (встроен — «MODS's»; отсюда
 * отвечает 403 Cloudflare), showy.online/m.js и smotret24.ru/online.js (встроен «Showy без регистрации»), free.js (не
 * источник — только флаги dmca). */
var BSCandidates = (function () {
    'use strict';
    function lsGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
    function lsSet(k, v) { try { window.localStorage.setItem(k, v); } catch (e) {} }
    function log(a, b) { try { console.log('BS plugins', a, b === undefined ? '' : b); } catch (e) {} }
    function noty(t) { try { Lampa.Noty.show(t, { time: 5000 }); } catch (e) {} }
    // kind: online — свой онлайн-кинотеатр (своя кнопка), iptv — телеканалы, torrent — торренты, nas — домашний NAS
    var LIST = [
        { id: 'cinemabywolf', kind: 'online', name: 'CinemaByWolf', url: 'https://bywolf88.github.io/lampa-plugins/cinemabywolf.js',
          note: 'Онлайн-кинотеатр со своей кнопкой на карточке. В «Смотреть» не входит' },
        { id: 'bylampa_cinema', kind: 'online', name: 'Cinema (bylampa)', url: 'https://bylampa.github.io/cinema.js',
          warn: 'код плагина намеренно запутан — что он делает, проверить нельзя. Включайте, только если доверяете автору',
          note: 'Онлайн-кинотеатр со своей кнопкой на карточке' },
        { id: 'diesel', kind: 'iptv', name: 'Diesel (телеканалы)', url: 'https://andreyurl54.github.io/diesel5/diesel.js',
          note: 'Для IPTV: проверка скорости, телепрограмма, скрытие каналов, родительский контроль' },
        { id: 'bylampa_tv', kind: 'iptv', name: 'TV (bylampa)', url: 'https://bylampa.github.io/tv.js',
          note: 'Телеканалы по своему плейлисту, с архивом передач' },
        { id: 'rootu_tv', kind: 'iptv', name: 'my_iptv (rootu)', url: 'https://plugin.rootu.top/tv.js',
          note: 'Телеканалы по своему плейлисту. Код сжат — прочитать его трудно' },
        { id: 'numparser', kind: 'torrent', name: 'NUMParser (jac-red)', url: 'https://num.jac-red.ru/plugin/nmprs.js',
          note: 'Только для торрентов: поиск раздач через jac-red. Нужен TorrServer' },
        { id: 'synology', kind: 'nas', name: 'Synology NAS', url: 'https://and7ey.github.io/lampa/synology_nas.js',
          note: 'Для тех, у кого есть Synology: фильмы с вашего NAS в домашней сети' }
    ];
    var done = {};
    function key(c) { return 'bs_cand_' + c.id; }
    function on(c) { return lsGet(key(c)) === 'true'; }
    function strip(u) { return String(u || '').replace(/^https?:/i, '').toLowerCase(); }
    /** Человек уже добавил этот адрес в «Расширения» Lampa (http или https — всё равно)? */
    function userHas(c) {
        var lists = [], i, k, want = strip(c.url);
        try { lists.push(JSON.parse(lsGet('plugins') || '[]')); } catch (e) {}
        try { if (Lampa.Plugins && Lampa.Plugins.get) lists.push(Lampa.Plugins.get()); } catch (e) {}
        for (k = 0; k < lists.length; k++) {
            if (Object.prototype.toString.call(lists[k]) !== '[object Array]') continue;
            for (i = 0; i < lists[k].length; i++) {
                var p = lists[k][i], url = typeof p === 'string' ? p : p && (p.url || p.link);
                if (url && strip(url) === want) return true;
            }
        }
        return false;
    }
    /** Подключить плагин c — один раз за запуск. */
    function load(c) {
        if (done[c.id]) return;
        done[c.id] = true;
        if (userHas(c)) { log('уже в «Расширениях»', c.url); return; }
        try {
            Lampa.Utils.putScriptAsync([c.url], null, function () { log('не подключён', c.url); }, function () { log('подключён', c.url); }, false);
        } catch (e) { log('не подключён', c.url + ' ' + e.message); }
    }
    function loadAll() { for (var i = 0; i < LIST.length; i++) if (on(LIST[i])) load(LIST[i]); }
    function describe(c) { return (c.warn ? 'Внимание: ' + c.warn + '. ' : '') + c.note; }
    function addSettings() {
        var api = Lampa.SettingsApi;
        if (!api || !api.addParam) return;
        api.addParam({
            component: 'bs_update', param: { name: 'bs_cand_info', type: 'static' },
            field: { name: 'Плагины других авторов', description: 'Мы их не проверяем и не отвечаем за их работу. Включённый плагин получает полный доступ к Lampa на этом ТВ. Выключенный не загружается' }
        });
        LIST.forEach(function (c) {
            api.addParam({
                component: 'bs_update', param: { name: key(c), type: 'trigger', 'default': false },
                field: { name: c.name, description: describe(c) },
                onChange: function (v) {
                    var want = v === true || v === 'true';
                    lsSet(key(c), String(want));
                    if (!want) return noty(c.name + ' отключится после перезапуска Lampa');
                    load(c);
                }
            });
        });
    }
    function start() {
        try { addSettings(); } catch (e) { log('настройки', e.message); }
        try { loadAll(); } catch (e) { log('подключение', e.message); }
    }
    return { list: LIST, start: start, _load: load, _loadAll: loadAll, _describe: describe };
})();
