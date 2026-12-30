console.log('Start load');

/*
 * Сначала маленький assembly.json с сервера byskaz (версия и hash сборки). Если hash совпадает со встроенной
 * копией (app.js) — Lampa запускается из пакета: та же сборка, но без скачивания 2 МБ по HTTP на каждом старте.
 * Иначе (на сервере новая сборка) — app.min.js с сервера, обновления приходят сами.
 * Встроенная копия включается и тогда, когда сервер недоступен.
 * Всё, что происходит, показывается пользователю: строка статуса при запуске,
 * уведомление после запуска и раздел «Настройки → Sunic Apps → Обновление».
 */
var BS_SERVER = 'http://lampa.byskaz.ru/lampa-main/';
var BS_PACKAGE_VERSION = 'dev';   // версия пакета .wgt — pack.py подставляет её из config.xml
if (window.BS_REMOTE_VERSION) BS_PACKAGE_VERSION = window.BS_REMOTE_VERSION;   // модули пришли с GitHub (update.js)
var BS_BUNDLED_VERSION = '3.5.8'; // версия встроенной копии app.js — update_bundled.py
var BS_BUNDLED_HASH = '73c1c4090725b89ccae5b9d453bc0414'; // hash из assembly.json этой копии — update_bundled.py
// версия ядра этого выпуска (как в строке выше, до подмены на версию пакета): с ней сверены hls/dash/qrcode в пакете — bsfeatures.js
var BS_RELEASE_CORE = BS_BUNDLED_VERSION;
// loader.js пришёл с GitHub, а пакет на ТВ старее: app.js в пакете — та сборка, что записана в update.js пакета
if (window.BS_REMOTE_VERSION && window.BS_PKG_APP && window.BS_PKG_APP.hash) {
    BS_BUNDLED_HASH = window.BS_PKG_APP.hash;
    BS_BUNDLED_VERSION = window.BS_PKG_APP.version || BS_BUNDLED_VERSION;
}

var bsRemote = null;      // assembly.json с сервера: {app_version, hash, time}
var bsSource = '';        // 'server' | 'local' (из пакета, та же сборка что на сервере) | 'cache' (своя копия серверной сборки, IndexedDB) | 'bundled' (сервер недоступен)
var bsStarted = false;

/* Версия функций с GitHub: update.js ставит bs_upd_try и снимает, когда Lampa поднялась; не снятый — следующий запуск
 * считает версию плохой, и ТВ сутки работает на модулях своего пакета (старых). Ушли из Lampa или выключили ТВ, пока
 * она грузилась, — это не сбой версии: метку снимаем. Но не больше двух раз подряд (bs_upd_intr), иначе версия, на
 * которой Lampa висит (человек не дождался и вышел), никогда не уйдёт. */
var BS_UPD_FORGIVE = 2;

/* «Кеш и данные → Очистить кеш и данные» в Lampa (и «Сбросить» в окне ошибок плагинов) делают localStorage.clear() —
 * стиралась и запись, какая версия функций скачана (bs_upd…): следующий запуск шёл на старых модулях пакета, пока
 * проверка не найдёт новую версию снова («Lampa вернулась на прошлую версию»). Записи обновления — не данные человека:
 * их переживаем, остальное стирается как обычно. */
// Telegram-бот (токен, чат, люди, подписки, ключи ИИ, имя и номер ТВ) — тоже: иначе бот отключался, и всё настраивать
// заново с телефона. Остальное («кеш и данные» — полный сброс) стирается как раньше.
// С пакета со службой Tizen сами токен и ключи ИИ лежат в её файле (service/service.js) — очистка localStorage их не
// трогает; здесь остаются метки «секрет в службе» (bs_tg_svc, bs_ai_svc) — их тоже бережём, иначе бот «отключится».
// Номер ТВ (bs_uid — корзина поэтапной выкатки) и «Получать новые версии первым» (bs_beta) — тоже: иначе очистка меняла
// ТВ группу выкатки и снимала у владельца раннюю версию.
var BS_KEEP_ON_CLEAR = /^bs_(upd|tg_|subs$|gemini_|ai_|tv_name$|tv_id$|uid$|beta$)/;
function bsKeepUpdatesOnClear(S) {
    var clear = S && S.clear;
    if (!clear || clear.__bs) return;
    S.clear = function () {
        var keep = {}, k, i;
        try { for (i = 0; i < this.length; i++) { k = this.key(i); if (k && BS_KEEP_ON_CLEAR.test(k)) keep[k] = this.getItem(k); } } catch (e) {}
        var r = clear.apply(this, arguments);
        for (k in keep) if (keep.hasOwnProperty(k)) { try { this.setItem(k, keep[k]); } catch (e) {} }
        return r;
    };
    S.clear.__bs = true;
}
try { bsKeepUpdatesOnClear(window.Storage && window.Storage.prototype); } catch (e) {}

/* «Очистить кеш» (без данных) в Lampa пишет '' во все ключи, где есть 'online_', 'file_view_', 'storage_', — под это
 * попадали наши настройки bs_online_resume и bs_src_online_mod, а '' у нас читается как «выкл.»: функции тихо
 * выключались. Lampa сначала шлёт событие clear, потом чистит (в том же вызове) — запоминаем наши bs_* и сразу после
 * возвращаем те, что она обнулила. */
function bsKeepOursOnCacheClear(S) {
    if (!S || !S.listener || !S.listener.follow) return;
    S.listener.follow('clear', function (e) {
        if (e && e.full) return;                                   // «кеш и данные» — стирается всё (кроме bs_upd*)
        var ls = window.localStorage, keep = {}, k, i;
        try { for (i = 0; i < ls.length; i++) { k = ls.key(i); if (k && k.indexOf('bs_') === 0) keep[k] = ls.getItem(k); } } catch (x) {}
        setTimeout(function () {
            for (var n in keep) if (keep.hasOwnProperty(n) && keep[n] !== '') { try { if (ls.getItem(n) === '') ls.setItem(n, keep[n]); } catch (x) {} }
        }, 0);
    });
}
function bsStartInterrupted() {
    try {
        var ls = window.localStorage, v = window.BS_REMOTE_VERSION;
        if (window.appready || !v || ls.getItem('bs_upd_try') !== v) return;
        var n = parseInt(ls.getItem('bs_upd_intr'), 10) || 0;
        if (n >= BS_UPD_FORGIVE) return;
        ls.setItem('bs_upd_intr', String(n + 1));
        ls.removeItem('bs_upd_try');
    } catch (e) {}
}
document.addEventListener('visibilitychange', function () { if (document.hidden) bsStartInterrupted(); });
window.addEventListener('pagehide', bsStartInterrupted);

/* Настройки по умолчанию: постоянное левое меню и плагин «ТВ by Skaz».
 * Ставим один раз, до запуска Lampa; если пользователь потом выключит — не трогаем. */
try {
    if (!window.localStorage.getItem('bs_menu_default')) {
        window.localStorage.setItem('menu_always', 'true');
        window.localStorage.setItem('bs_menu_default', '1');
    }
    // Плеер Tizen (AVPlay) вместо встроенного браузерного: он надёжно играет HLS/4K на Samsung.
    if (!window.localStorage.getItem('bs_player_default')) {
        window.localStorage.setItem('player', 'tizen');
        window.localStorage.setItem('player_iptv', 'tizen');
        window.localStorage.setItem('bs_player_default', '1');
    }
    // ТВ by Skaz: privateinit.js подключает плагин tv.js только при входе в CUB или
    // если включён skaz_enable. Включаем его по умолчанию, чтобы SkazTV был сразу.
    if (!window.localStorage.getItem('bs_skaz_default')) {
        window.localStorage.setItem('skaz_enable', 'true');
        window.localStorage.setItem('bs_skaz_default', '1');
    }
} catch (e) {}

/* Первый запуск без перезагрузки. lampainit.js byskaz при первом запуске (нет lampac_initiale) записывает свои
 * настройки по умолчанию и делает window.location.reload() — Lampa на ТВ поднимается дважды, и первый запуск самый
 * долгий. Пишем те же значения сами до старта Lampa (как Lampa.Storage.set: строки, объекты — JSON) и ставим
 * lampac_initiale — lampainit видит, что всё готово, и не перезагружает. Список — из lampainit.js (2026-10);
 * поменяет byskaz свои умолчания — у новых установок будут прежние, на работу это не влияет. */
try {
    if (!window.localStorage.getItem('lampac_initiale')) {
        var bsLs = window.localStorage, bsInit = {
            theme_select: 'default', source: 'cub', full_btn_priority: '1768041904', proxy_tmdb: 'true',
            poster_size: 'w300', online_mod_rezka2_mirror: 'http://cors.byskaz.ru/http://kvk.zone',
            keyboard_type: 'integrate', parser_use: 'false',
            menu_hide: '["Лента","Торренты","Персоны","Расписание","Подписки","Источник"]',
            lme_pubtorr_firstrun: 'true', porborki_kp: '1', porborki_kach: '1', porborki_okko: '1', porborki_mult14: '1',
            noskaz2: '1', jackett_url: 'jac.red', jackett_key: '', parser_torrent_type: 'jackett',
            video_quality_default: '2160', iptv_use_db: 'storage', iptv_favotite_save: 'name'
        };
        if (!bsLs.getItem('language')) { bsLs.setItem('language', 'ru'); bsLs.setItem('tmdb_lang', 'ru'); }
        for (var bsK in bsInit) if (bsInit.hasOwnProperty(bsK)) bsLs.setItem(bsK, bsInit[bsK]);
        bsLs.setItem('lampac_initiale', 'true');
    }
} catch (e) {}

/* Быстрый выбор серверов Skaz идёт параллельно с проверкой связи; Lampa стартует после него. */
var bsSrvReady = false, bsSrvWaiting = null;
try {
    BSSkaz.prepare(function () {
        bsSrvReady = true;
        if (bsSrvWaiting) { var go = bsSrvWaiting; bsSrvWaiting = null; go(); }
    });
} catch (e) { bsSrvReady = true; }

/* ---------- строка статуса на экране загрузки ---------- */

/* Обычный запуск — только оригинальный экран загрузки Lampa, своих надписей не добавляем. Наша карточка (update.js,
 * BSBoot) — только при обновлении («Обновляю Sunic Apps до …») и при ошибке; при обновлении уходит, как только Lampa
 * показала свой экран загрузки (.lp-step). */
var bsLampaOwn = false;

/** Файлы стилей страницы ещё не пришли (index.html: метка bs-css-wait на html; у старой страницы её нет). */
function bsCssWaiting() {
    try { return /(^|\s)bs-css-wait(\s|$)/.test(document.documentElement.className); } catch (e) { return false; }
}

/** «Загрузка…» из index.html (#bs-pre: видна, пока не пришли файлы стилей) — убрать: дальше экран Lampa или карточка.
 *  Стили ещё не пришли — оставляем: карточка без стилей скрыта (index.html), экран был бы пустым; придут — надпись
 *  прячет сама страница. */
function bsPreHide() {
    if (bsCssWaiting()) return;
    try { var p = document.getElementById('bs-pre'); if (p && p.parentNode) p.parentNode.removeChild(p); } catch (e) {}
}

/** Одна карточка загрузки (update.js, BSBoot): title — что делаем, detail — подробности, part — см. BSBoot.set. */
function bsStatus(text, detail, part) {
    bsPreHide();
    bsRetryDrop();                                            // новая надпись — прежнее «Повторить» уже не к месту
    if (window.BSBoot) return BSBoot.set(text, detail, part);
    var el = document.getElementById('bs-status');            // update.js не загрузился — простая строка, как раньше
    if (!el) {
        el = document.createElement('div');
        el.id = 'bs-status';
        el.style.cssText = 'position:fixed;left:0;right:0;bottom:9%;z-index:1000;text-align:center;' +
            'font-family:sans-serif;font-size:1.5em;color:rgba(255,255,255,.85);text-shadow:0 1px 3px rgba(0,0,0,.6);padding:0 5%';
        document.body.appendChild(el);
    }
    // подробность с заглавной буквы — отдельное предложение, со строчной — через тире
    el.textContent = text + (detail ? (/^[A-ZА-ЯЁ]/.test(detail) ? '. ' : ' — ') + detail : '');
}

/* Ошибки до готовности Lampa — выводим на экран, чтобы было видно, почему запуск встал. */
var bsErrors = [];

/* Ошибка скрипта до запуска — тёмная карточка над карточкой загрузки (стиль .bs-boot-err в bs.css), как и всё остальное,
 * а не красные строки поверх картинки. Видно, какой файл и строка: экран можно сфотографировать для поддержки. */
function bsError(text) {
    if (window.appready || bsErrors.indexOf(text) >= 0) return;
    bsErrors.push(text);
    var el = document.getElementById('bs-error');
    if (!el) {
        el = document.createElement('div');
        el.id = 'bs-error';
        el.className = 'bs-boot-err';
        el.innerHTML = '<div class="bs-boot-err__title">Ошибка плагина</div><div class="bs-boot-err__text"></div>';
        document.body.appendChild(el);
    }
    el.lastChild.textContent = bsErrors.slice(-3).join('\n');
}

/* Уведомления, которые показывает сама Lampa и плагины: ошибку — красной точкой, даже если стиль не указан, а длинное
 * «При загрузке приложения, часть плагинов не удалось загрузить (полные адреса)» — коротко, по именам файлов. */
var BS_NOTY_ERROR = /(ошибк|не удалось|не загрузил|недоступ|не отвечает|не работает|нет связи|error|failed)/i;
var BS_PLUGINS_FAIL = /^(При загрузке приложения, часть плагинов не удалось загрузить|When loading the application, some plugins could not be loaded) \((.*)\)$/;
function bsPluginName(u) {
    var m = /^[a-z]+:\/\/([^\/?#]+)(?:\/([^?#]*))?/i.exec(String(u).replace(/^\s+|\s+$/g, ''));
    if (!m) return String(u).slice(0, 30);
    var file = (m[2] || '').split('/').pop().replace(/\.js$/i, '');
    return file || m[1];
}
function bsNotyText(text, params) {
    if (params !== undefined && params !== null && typeof params !== 'object') return { text: text, params: params };  // новая Lampa поменяла вызов — не трогаем
    params = params || {};
    var t = String(text === undefined || text === null ? '' : text), m = BS_PLUGINS_FAIL.exec(t);
    if (m) {
        t = 'Не загрузились плагины: ' + m[2].split(/,\s*/).map(bsPluginName).join(', ');
        params.style = 'error';
    } else if (!params.style && BS_NOTY_ERROR.test(t.replace(/<[^>]*>/g, ''))) params.style = 'error';
    return { text: t, params: params };
}
function bsNotyPolish() {
    try {
        var N = window.Lampa && Lampa.Noty;
        if (!N || !N.show || N.show.__bs) return;
        var show = N.show;
        N.show = function (text, params) {
            var r;
            try { r = bsNotyText(text, params); } catch (e) { r = { text: text, params: params }; }   // наша правка не должна ломать уведомления Lampa
            return show.apply(this, [r.text, r.params].concat([].slice.call(arguments, 2)));
        };
        N.show.__bs = true;
    } catch (e) {}
}

window.addEventListener('error', function (e) {
    // Ошибки скриптов с других доменов браузер отдаёт без текста («Script error.») —
    // по ним ничего не понять, а на экране они пугают. Показываем только осмысленные.
    if (!e.message || /^Script error\.?$/i.test(e.message)) return;
    var where = e.filename ? ' (' + String(e.filename).split('/').pop().split('?')[0] + ':' + e.lineno + ')' : '';
    bsError((e.message || 'неизвестная ошибка') + where);
});

// У каждого этапа запуска Lampa таймаут 16 с: при плохой связи с её серверами запуск
// может идти 1.5–2 минуты. Только после 150 с считаем, что загрузка действительно встала.
function bsStallCheck() {
    // пока человек выбирает вид (bslook.js держит запуск), Lampa и не должна запускаться — это время не в счёт
    if (bsLookSince) { setTimeout(bsStallCheck, 5000); return; }
    if (bsLookHeld > bsLookCounted) { var more = bsLookHeld - bsLookCounted; bsLookCounted = bsLookHeld; setTimeout(bsStallCheck, more); return; }
    if (!window.appready) {
        bsStatus('Lampa не запустилась за 2,5 минуты', (bsStage ? 'Этап: ' + (BS_STAGES[bsStage] || bsStage) + '. ' : '') +
            'Сфотографируйте экран и ' + bsRetryHint(), false);
        bsRetryOffer();
        clearInterval(bsStageTimer);
    }
}
setTimeout(bsStallCheck, 150000);

/* Запуск сорвался (ни одна копия Lampa не поднялась или встала на 2,5 минуты) — на карточке кнопка «Повторить»:
 * мышью, пальцем или OK пульта — перезагрузка страницы. Кнопка и слушатель OK живут, только пока приложение не показано
 * (ни appready, ни show_app — дальше OK принадлежит Lampa) и пока кнопка на экране: новая надпись (bsStatus) или
 * спрятанная карточка (bsHideStatus) убирают и то и другое. Перезагрузка — одна на нажатие: автоповтор зажатой OK и
 * первая секунда после появления кнопки не считаются (иначе зажатая кнопка перезагружала бы страницу по кругу). */
var bsRetryOn = false, bsRetryKey = null, bsRetryAt = 0;
function bsRetryLive() {
    return bsRetryOn && !window.appready && !window.show_app && !!document.getElementById('bs-retry');
}
function bsRetryDrop() {
    if (!bsRetryOn) return;
    bsRetryOn = false;
    try { if (bsRetryKey) document.removeEventListener('keydown', bsRetryKey); } catch (e) {}
    bsRetryKey = null;
    try { var b = document.getElementById('bs-retry'); if (b && b.parentNode) b.parentNode.removeChild(b); } catch (e) {}
}
function bsRetryOffer() {
    if (bsRetryOn || window.appready || window.show_app) return;
    try {
        var host = document.querySelector('.bs-boot') || document.getElementById('bs-status');
        if (!host) return;                                        // кнопку показать негде — и OK не перехватываем
        var go = function () {
            var live = bsRetryLive();
            bsRetryDrop();
            if (live) { try { window.location.reload(); } catch (e) {} }
        };
        var b = document.createElement('div');
        b.id = 'bs-retry';
        b.textContent = 'Повторить';
        b.style.cssText = 'display:inline-block;margin-top:.8em;padding:.45em 1.6em;border-radius:.5em;background:#fff;' +
            'color:#1d1f20;font-size:1.25em;font-weight:600;text-shadow:none;cursor:pointer';
        b.onclick = go;
        host.appendChild(b);
        bsRetryOn = true;
        bsRetryAt = Date.now();
        bsRetryKey = function (e) {
            if (!bsRetryLive()) return bsRetryDrop();
            if (!e || e.keyCode !== 13 || e.repeat || Date.now() - bsRetryAt < 1000) return;
            go();
        };
        document.addEventListener('keydown', bsRetryKey);
    } catch (e) {}
}
/** Что нажать: «(OK на пульте)» — только там, где пульт есть (ТВ и приставки), в браузере и на телефоне — без скобок. */
function bsRetryHint() {
    var tv = false;
    try { tv = window.BSDevice && typeof window.BSDevice.tv === 'function' ? !!window.BSDevice.tv() : !!window.tizen; } catch (e) { tv = false; }
    return 'нажмите «Повторить»' + (tv ? ' (OK на пульте)' : '') + '.';
}

function bsHideStatus() {
    bsPreHide();
    bsRetryDrop();
    if (window.BSBoot) BSBoot.hide();
    var el = document.getElementById('bs-status');
    if (!el) return;
    el.style.opacity = '0';
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 500);
}

function bsNoty(text, time) {
    try { Lampa.Noty.show(text, { time: time || 6000 }); } catch (e) { console.log('BS', text); }
}


/* ---------- загрузка ---------- */

/* Скрипт Lampa: ошибка, «загрузился, но это не Lampa» (страница-заглушка провайдера или Wi-Fi с авторизацией
 * отдаёт HTML с кодом 200) и зависшая загрузка (30 с) — всё считается ошибкой, иначе до запасной копии не дойти. */
function createScript(src,error){
    console.log('Load script:' + src);

    var done = false;
    var fail = function () { if (done || window.Lampa) return; done = true; clearTimeout(timer); if (error) error(); };
    var timer = setTimeout(fail, 30000);
    var script         = document.createElement('script');
        script.onerror = fail;
        script.onload  = function () { clearTimeout(timer); if (!window.Lampa) setTimeout(fail, 1500); else done = true; };
        script.src     = src;
        script.type    = 'text/javascript';

    document.getElementsByTagName("body")[0].appendChild(script);
}

/* lampainit.js byskaz грузится не блокирующим тегом (index.html): Lampa должна стартовать после него — он ставит
 * window.lampa_settings до запуска. Ждём, пока он выполнится или не загрузится, но не дольше BS_INIT_WAIT. */
var BS_INIT_WAIT = 8000;
function bsInitWait() {
    if (window.BS_INIT_DONE || !window.BS_INIT_AT) return false;      // готов, сорвался или старая страница (тег был обычным)
    if (Date.now() - window.BS_INIT_AT >= BS_INIT_WAIT) { console.log('lampainit.js не ответил за 8 с — запускаю без него'); return false; }
    return true;
}

/* ---------- своя копия ядра Lampa (IndexedDB) ---------- */

/* Пакет на ТВ почти всегда старше сборки Lampa на сервере byskaz (новая — раз в 1–3 дня, а .wgt переустанавливают
 * редко). Тогда на КАЖДОМ запуске app.min.js (2,3 МБ, 0,8 МБ по сети) качался заново: в адресе случайное число, и
 * сервер кешировать не разрешает. Теперь серверная сборка один раз сохраняется в IndexedDB вместе со стилями:
 * тот же hash на сервере — Lampa запускается из своей копии; сервер не ответил за BS_CORE_NO_SERVER с — тоже из неё
 * (она новее пакета), а не через 15 с из пакета. Копия годится, только если в её тексте есть её hash (как проверяет
 * update_bundled.py) и после запуска есть window.Lampa; иначе она стирается и всё идёт как раньше: сервер → пакет.
 * Новая сборка на сервере (bsUpdateCheck) сразу скачивается своей копией — перезапуск поднимет её без загрузки. */
var BS_CORE_DB = 'bs_core', BS_CORE_MIN = 500000, BS_CORE_NO_SERVER = 3, BS_VERIFY = 'https://sunic.stream/lampa/verify.php?h=';
var bsCore = null, bsCoreRead = false, bsCoreWaiting = null, bsCoreNoServer = false, bsCoreSaving = '', bsCoreUnsaved = '';

/* Копия годится, только если при сохранении её sha256 совпал с тем, что независимо посчитал наш хостинг
 * (verify.php качает ту же сборку другой сетью): подменённый по дороге (http) файл в копию не попадёт.
 * Копии без sha256 (2.3.73–2.3.81) — не годятся, перезапишутся проверенной. */
function bsCoreOk(r) {
    return !!(r && typeof r.hash === 'string' && /^[0-9a-f]{16,64}$/.test(r.hash) && typeof r.js === 'string' &&
        r.js.length > BS_CORE_MIN && r.js.indexOf(r.hash) >= 0 && typeof r.sha === 'string' && /^[0-9a-f]{64}$/.test(r.sha));
}
function bsCoreReady(r) {
    if (bsCoreRead) return;
    bsCoreRead = true;
    bsCore = bsCoreOk(r) ? r : null;
    if (bsCoreWaiting) { var go = bsCoreWaiting; bsCoreWaiting = null; go(); }
}
/** База своей копии: cb(db | null). Не открылась за 1,5 с — null (запуск не ждёт). */
function bsCoreDb(cb) {
    var idb = null, done = false;
    var fin = function (db) {
        if (done) { try { if (db) db.close(); } catch (e) {} return; }
        done = true;
        cb(db);
    };
    try { idb = window.indexedDB; } catch (e) {}
    if (!idb) return cb(null);
    try {
        var rq = idb.open(BS_CORE_DB, 1);
        rq.onupgradeneeded = function () { try { rq.result.createObjectStore('core'); } catch (e) {} };
        rq.onsuccess = function () { fin(rq.result); };
        rq.onerror = rq.onblocked = function () { fin(null); };
    } catch (e) { return fin(null); }
    setTimeout(function () { fin(null); }, 1500);
}
/** Одна транзакция: op(хранилище) возвращает запрос; cb(его результат | null). */
function bsCoreTx(mode, op, cb) {
    bsCoreDb(function (db) {
        if (!db) return cb && cb(null);
        var out = null, ok = false;
        var fin = function () { try { db.close(); } catch (e) {} if (cb) { var c = cb; cb = null; c(out, ok); } };
        try {
            var tx = db.transaction('core', mode), rq = op(tx.objectStore('core'));
            if (rq) rq.onsuccess = function () { out = rq.result; };
            tx.oncomplete = function () { ok = true; fin(); };
            tx.onerror = tx.onabort = function () { out = null; fin(); };       // нет места, база закрыта — не сохранили
        } catch (e) { fin(); }
    });
}
function bsCoreDrop() { bsCoreTx('readwrite', function (st) { return st['delete']('app'); }); }

function bsLocalFirst() { try { return window.localStorage.getItem('bs_local_first') !== 'false'; } catch (e) { return true; } }
/** Подходит ли своя копия для этого запуска. */
function bsCoreFits() {
    if (!bsCore) return false;
    if (bsRemote && bsRemote.hash) return bsCore.hash === bsRemote.hash;
    // сервер молчит: копия — только если она новее Lampa из пакета (поставили свежий .wgt — пакет новее старой копии)
    return bsCoreNoServer && bsVerNum(bsCore.version) > bsVerNum(BS_BUNDLED_VERSION);
}
/** Запустить Lampa из своей копии. false — копия не запустилась (она стёрта), запуск идёт дальше как раньше. */
function bsCoreRun() {
    var c = bsCore;
    bsSource = 'cache';
    console.log('Load script: своя копия Lampa ' + (c.version || '') + ' ' + c.hash);
    if (c.css) bsCssKeep(c.css);
    try {
        var s = document.createElement('script');
        s.type = 'text/javascript';
        s.text = c.js;
        document.getElementsByTagName('body')[0].appendChild(s);
        if (s.parentNode) s.parentNode.removeChild(s);          // код уже выполнен — 2 МБ текста в памяти не держим
    } catch (e) {}
    c.js = null; c.css = null;
    if (window.Lampa) return true;
    console.log('BS core: своя копия не запустилась — стираю');
    bsCore = null;
    bsCoreDrop();
    bsSource = '';
    return false;
}
/** GET: cb(текст | null); bin — cb(Uint8Array | null). */
function bsCoreGet(url, cb, bin, timeout) {
    var x = new XMLHttpRequest(), done = false;
    var fin = function (t) { if (!done) { done = true; cb(t); } };
    try {
        x.open('GET', url, true);
        x.timeout = timeout || 120000;
        if (bin) x.responseType = 'arraybuffer';
        x.onload = function () {
            if (x.status !== 200) return fin(null);
            if (bin) return fin(x.response ? new Uint8Array(x.response) : null);
            fin(typeof x.responseText === 'string' ? x.responseText : null);
        };
        x.onerror = x.ontimeout = function () { fin(null); };
        x.send(null);
    } catch (e) { fin(null); }
}
/** Проверенная сборка a (assembly.json сервера): sha256 независимо от нас (хостинг качает её другой сетью) → файл с
 * byskaz → sha256 здесь → совпало — cb(rec) и запись своей копией. Иначе cb(null, почему, подмена). timeout — на каждый
 * запрос. Старый ТВ без Uint8Array/TextDecoder — cb(null, 'старый ТВ'). */
function bsCoreCan() { return typeof Uint8Array !== 'undefined' && typeof Int32Array !== 'undefined' && typeof window.TextDecoder !== 'undefined'; }
/* total — общий срок на всё (сверка, ядро, стили): не уложились — cb(null, …) сразу, а начатая загрузка доходит фоном и
 * сохраняется своей копией (следующий запуск поднимет её без сети). */
function bsCoreFetch(a, cb, timeout, total, saved) {
    if (!bsCoreCan()) return cb(null, 'старый ТВ');
    var h = a.hash, out = cb;
    cb = function (rec, why, attack) { if (out) { var c = out; out = null; c(rec, why, attack); } };
    if (total) setTimeout(function () { cb(null, 'сервер не уложился в ' + Math.round(total / 1000) + ' с'); }, total);
    bsCoreGet(BS_VERIFY + h, function (vt) {
        var v = null;
        try { v = JSON.parse(vt || 'null'); } catch (e) {}
        if (!v || !v.ok || v.hash !== h || !/^[0-9a-f]{64}$/.test(String(v.sha256))) return cb(null, 'сверка недоступна');
        bsCoreGet(BS_SERVER + 'app.min.js?h=' + h, function (bytes) {
            if (!bytes || bytes.length <= BS_CORE_MIN) return cb(null, 'файл не скачался');
            if (bytes.length !== v.size) return cb(null, 'размер не совпал со сверкой', true);
            bsSha256(bytes, function (sha) {
                if (sha !== v.sha256) return cb(null, 'sha256 не совпал со сверкой — файл подменён по дороге?', true);
                var js = '';
                try { js = new window.TextDecoder('utf-8').decode(bytes); } catch (e) {}
                if (js.indexOf(h) < 0) return cb(null, 'в файле нет hash сборки', true);
                bsCoreGet(BS_SERVER + 'css/app.css?v' + (a.css_version || a.app_version || h), function (css) {
                    css = css && css.length > 10000 && css.indexOf('{') >= 0 ? css : null;
                    var save = { hash: h, sha: sha, version: String(a.app_version || ''), js: js, css: css, at: Date.now() };
                    bsCoreTx('readwrite', function (st) { return st.put(save, 'app'); }, function (r, ok) {
                        console.log('BS core: сборка Lampa ' + save.version + ' ' + h + ' проверена' + (ok ? ' и сохранена' : ', но не сохранена (нет места)'));
                        if (saved) saved(!!ok);
                    });
                    // запуску — свой объект: bsCoreRun обнуляет в нём текст, а запись в базу идёт со своим
                    cb({ hash: h, sha: sha, version: save.version, js: js, css: css, at: save.at });
                }, false, timeout);
            });
        }, true, timeout);
    }, false, timeout);
}
/** Сборка с этим hash не прошла сверку (подмена по дороге?): запоминаем, сутки её не качаем и не ставим. */
var BS_CORE_SKIP_MS = 86400000;
function bsCoreMismatch(hash) {
    try {
        window.localStorage.setItem('bs_core_mismatch', String(Date.now()));
        window.localStorage.setItem('bs_core_skip', hash + '|' + Date.now());
    } catch (e) {}
}
function bsCoreSkipped(hash) {
    var v = null;
    try { v = window.localStorage.getItem('bs_core_skip'); } catch (e) {}
    if (!v) return false;
    var p = v.split('|');
    return p[0] === hash && Date.now() - (parseInt(p[1], 10) || 0) < BS_CORE_SKIP_MS;
}
/** Сохранить сборку a своей копией заранее (фоном), если её ещё нет: перезапуск поднимет её без загрузки.
 * done(true) — проверенная копия этой сборки есть (или это сборка пакета): перезапуск ради неё безопасен и без сети. */
function bsCoreKeep(a, done) {
    var fin = function (ok) { if (done) { var d = done; done = null; d(ok); } };
    if (!a || !a.hash || BS_HTTPS_PAGE) return fin(false);
    if (a.hash === BS_BUNDLED_HASH || (bsCore && bsCore.hash === a.hash)) return fin(true);   // пакет или уже есть
    // не сохранилась (нет IndexedDB, нет места): до конца работы эту сборку больше не качаем — раньше несохранённая
    // запись оставалась в памяти и считалась копией: «обновится при следующем запуске» без копии, на каждом запуске
    if (bsCoreSaving === a.hash || bsCoreUnsaved === a.hash || bsCoreSkipped(a.hash)) return fin(false);    // уже качается / не сохранить / сутки назад не сошлась
    bsCoreSaving = a.hash;
    var got = null;
    bsCoreFetch(a, function (rec, why, attack) {
        if (!rec) {
            bsCoreSaving = '';
            if (attack) bsCoreMismatch(a.hash);
            console.log('BS core: копию не сохраняю — ' + why);
            return fin(false);
        }
        got = rec;
    }, 0, 0, function (ok) {
        bsCoreSaving = '';
        if (!ok) bsCoreUnsaved = a.hash;
        else if (got && bsSource !== 'cache') bsCore = got;                 // запущенную копию не подменяем
        got = null;
        fin(ok);
    });
}

/* SHA-256 (ES5, без crypto.subtle: на ТВ страница пакета не «защищённая», subtle там нет). Считает кусками по 4096
 * блоков с паузой — 2 МБ на слабом ТВ не занимают поток целиком. cb(hex). */
var BS_SHA_K = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98,
    0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6,
    0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3,
    0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e,
    0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116,
    0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814,
    0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
function bsSha256(b, cb) {
    var len = b.length, words = ((len + 9 + 63) >> 6) << 4, m = new Int32Array(words), i;
    for (i = 0; i < len; i++) m[i >> 2] |= b[i] << (24 - (i & 3) * 8);
    m[len >> 2] |= 0x80 << (24 - (len & 3) * 8);
    m[words - 1] = (len * 8) | 0;
    m[words - 2] = Math.floor(len / 0x20000000);
    var H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19], w = new Int32Array(64), K = BS_SHA_K;
    (function step(off) {
        var end = Math.min(words, off + 4096 * 16), a, bb, c, d, e, f, g, h, j, t1, t2, x, y;
        for (; off < end; off += 16) {
            for (j = 0; j < 16; j++) w[j] = m[off + j];
            for (j = 16; j < 64; j++) {
                x = w[j - 15]; y = w[j - 2];
                w[j] = (((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3)) + w[j - 16] +
                    (((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10)) + w[j - 7] | 0;
            }
            a = H[0]; bb = H[1]; c = H[2]; d = H[3]; e = H[4]; f = H[5]; g = H[6]; h = H[7];
            for (j = 0; j < 64; j++) {
                t1 = h + (((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7))) + ((e & f) ^ (~e & g)) + K[j] + w[j] | 0;
                t2 = (((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10))) + ((a & bb) ^ (a & c) ^ (bb & c)) | 0;
                h = g; g = f; f = e; e = d + t1 | 0; d = c; c = bb; bb = a; a = t1 + t2 | 0;
            }
            H[0] = H[0] + a | 0; H[1] = H[1] + bb | 0; H[2] = H[2] + c | 0; H[3] = H[3] + d | 0;
            H[4] = H[4] + e | 0; H[5] = H[5] + f | 0; H[6] = H[6] + g | 0; H[7] = H[7] + h | 0;
        }
        if (off < words) return setTimeout(function () { step(off); }, 0);
        var hex = '';
        for (j = 0; j < 8; j++) hex += ('00000000' + (H[j] >>> 0).toString(16)).slice(-8);
        cb(hex);
    })(0);
}

/* Стили Lampa — один раз. index.html уже разобрал css/app.css из пакета, а Lampa при запуске всё равно качала те же
 * стили с byskaz (без кеша) и разбирала второй раз: она ищет ссылку ровно с href="css/app.css". Сборка из пакета —
 * её стили уже на странице: ставим ту же ссылку с другим написанием адреса (из кеша браузера), старую убираем, когда
 * новая готова, — Lampa своей ссылки не находит и ничего не качает. css — стили своей копии ядра: кладём их <style>
 * (в body, как Lampa), ссылку пакета убираем. done() — можно запускать Lampa (не позже чем через 1,5 с). */
function bsCssKeep(css, done) {
    var fin = function () { if (done) { var d = done; done = null; d(); } };
    try {
        var old = document.querySelector('link[href="css/app.css"]');
        if (!old || !old.parentNode) return fin();
        if (typeof css === 'string') {
            var st = document.createElement('style');
            st.type = 'text/css';
            st.appendChild(document.createTextNode(css.replace(/\.\.\//g, './')));
            document.body.appendChild(st);
            old.parentNode.removeChild(old);
            return fin();
        }
        var l = document.createElement('link');
        l.rel = 'stylesheet';
        l.href = './css/app.css';
        l.onload = function () { if (old.parentNode) old.parentNode.removeChild(old); fin(); };
        // не загрузилась — убираем её, старая остаётся: Lampa скачает стили, как раньше
        l.onerror = function () { if (l.parentNode) l.parentNode.removeChild(l); fin(); };
        old.parentNode.insertBefore(l, old.nextSibling);
        setTimeout(function () { if (done && l.parentNode) l.parentNode.removeChild(l); fin(); }, 1500);
    } catch (e) { fin(); }
}

/* Свою копию читаем сразу, параллельно с проверкой сервера. Не прочиталась за 2 с — запуск без неё. */
try {
    bsCoreTx('readonly', function (st) { return st.get('app'); }, bsCoreReady);
    setTimeout(function () { bsCoreReady(null); }, 2000);
} catch (e) { bsCoreReady(null); }

function startAppWithDeepLink(){
    if (bsStarted) return;
    if (bsLookGate(startAppWithDeepLink)) return;
    if (!bsSrvReady) {
        bsSrvWaiting = startAppWithDeepLink;
        return;
    }
    // lampainit.js ещё грузится: смотрим часто — раньше шаг был 200 мс, и Lampa стартовала позже, чем могла
    if (bsInitWait()) { setTimeout(startAppWithDeepLink, 25); return; }
    if (!bsCoreRead) { bsCoreWaiting = startAppWithDeepLink; return; }     // своя копия ядра ещё читается (≤ 2 с)
    bsStarted = true;
    var localFirst = true;
    try { localFirst = window.localStorage.getItem('bs_local_first') !== 'false'; } catch (e) {}
    if (localFirst && bsRemote && bsRemote.hash === BS_BUNDLED_HASH) {
        bsSource = 'local';
        if (bsCore) { bsCore = null; bsCoreDrop(); }                 // сервер = пакет: старая копия больше не нужна
        bsCssKeep(null, function () {
            createScript('app.js', function () {
                console.log('Local copy error');
                bsServerCore(function () { loadFromLocal(); });     // та же сборка с сервера — тоже только после сверки
            });
        });
        return;
    }
    // своя копия той же сборки, что на сервере (или сервер молчит, а копия новее пакета) — без 2 МБ по сети
    if (localFirst && bsCoreFits() && bsCoreRun()) return;
    bsServerCore(function () { loadFromLocal(); });
}

/* «Как показывать Lampa?» (bslook.js) при первом запуске — ПЕРВОЕ, что видит человек: экран уже нарисован при загрузке
 * модуля, а Lampa не запускаем, пока он не выберет, — иначе главная успевала построиться и экран выскакивал поверх неё
 * через ~2 с (а после выбора вид менялся на глазах). Проверка сервера и чтение своей копии ядра идут как обычно, ждёт
 * только сам запуск. true — ждём: BSLook позовёт go() (выбор, «Назад» или его страховка по времени). Нет BSLook или он
 * не спрашивает — false сразу, обычный запуск не задерживается ни на такт. */
var bsLookSince = 0, bsLookHeld = 0, bsLookCounted = 0;
function bsLookGate(go) {
    var held = false;
    try { held = !!(window.BSLook && typeof BSLook.hold === 'function' && BSLook.hold(go)); } catch (e) { held = false; }
    if (held) { if (!bsLookSince) bsLookSince = Date.now(); }
    else if (bsLookSince) { bsLookHeld += Date.now() - bsLookSince; bsLookSince = 0; }
    if (held) return true;
    // Второе условие запуска ядра — файлы стилей страницы (index.html: в head с media="print", первый кадр не держат):
    // ядро строит экран и меряет его со стилями. Ещё не пришли — ждём: страница позовёт go(), когда придут (или через
    // 15 с — тогда без них, как при ошибке файла). У старой страницы в установленном пакете bsCssWait нет — не ждём.
    try { return typeof window.bsCssWait === 'function' && window.bsCssWait(go) === true; } catch (e) { return false; }
}

/* Ядро с сервера byskaz идёт по открытому http (https у byskaz нет) — подменить его может кто угодно на пути
 * (чужой Wi-Fi, провайдер). Поэтому запускаем его только после сверки: sha256 совпал с тем, что независимо
 * посчитал наш хостинг (verify.php, https). Не совпал или сверка недоступна — Lampa из пакета (её сверили при
 * выпуске). Проверенная сборка тут же сохраняется своей копией: следующий запуск — без загрузки.
 * Без сверки (старым <script> по http) — только старый ТВ без TextDecoder: посчитать sha256 он не может, а сервер
 * ответил сборкой с hash. Всё остальное — пакет: assembly.json без hash (подменённый или новый формат byskaz),
 * сервер молчит (копия не новее пакета — ждать его ещё 30 с незачем), https-страница. fail() — запуск из пакета. */
var BS_CORE_DEADLINE = 20000;      // сверка + загрузка ядра с сервера целиком; дольше — пакет (раньше до 3 × 30 с)
function bsServerCore(fail) {
    if (!bsRemote || !/^[0-9a-f]{16,64}$/.test(String(bsRemote.hash || '')) || BS_HTTPS_PAGE) {
        console.log('BS core: нет проверенных данных о сборке на сервере — Lampa из пакета');
        return fail();
    }
    bsSource = 'server';
    if (bsCoreCan()) {
        bsCoreFetch(bsRemote, function (rec, why, attack) {
            if (window.Lampa) return;                                 // Lampa уже поднялась другим путём
            if (rec) { bsCore = rec; if (bsCoreRun()) return; }
            console.log('BS core: сборка с сервера не запущена — ' + (why || 'не поднялась') + '; Lampa из пакета');
            if (attack) bsCoreMismatch(bsRemote.hash);
            fail();
        }, BS_CORE_DEADLINE, BS_CORE_DEADLINE);
        return;
    }
    createScript(BS_SERVER + 'app.min.js?v' + Math.random(), function () {
        console.log('Server app.min.js failed — bundled copy');
        fail();
    });
}

function bsDropOldCopy(){
    // Раньше тут копия app.min.js (2+ МБ) писалась в localStorage и забивала его почти целиком,
    // ломая сохранение настроек Lampa. Запасная копия теперь свежая и лежит в пакете (app.js).
    try { window.localStorage.removeItem('app.js') } catch (e) {}
}

/** Запуск копии Lampa из пакета. source: 'bundled' (сервер недоступен — по умолчанию) или 'local' (сервер не нужен). */
function loadFromLocal(source){
	if(window.appready || bsSource === 'bundled') return

    // Сервер ответил новой сборкой, а скачать её не вышло — запоминаем, иначе автообновление через 15 с увидит
    // «новую версию», перезапустит, загрузка снова сорвётся — и так по кругу каждые полминуты.
    if (bsRemote && bsRemote.hash) { try { window.localStorage.setItem('bs_failed_hash', bsRemote.hash + '|' + Date.now()); } catch (e) {} }
    bsSource = source === 'local' ? 'local' : 'bundled';

    bsCssKeep(null, function () {                                   // стили этой сборки уже на странице
        createScript('app.js', function(){
            console.log('Load local error');
            bsStatus('Не удалось запустить Lampa', 'Проверьте интернет и ' + bsRetryHint(), false);
            bsRetryOffer();
        });
    });
}

// Страница по https (браузер, sunic.stream), а сервер byskaz — только http: браузер не пустит запрос к нему, ждать 15 с
// и писать «Нет связи с сервером» незачем — сразу запускаем копию из пакета.
var BS_HTTPS_PAGE = false;
try { BS_HTTPS_PAGE = window.location.protocol === 'https:' && BS_SERVER.indexOf('http:') === 0; } catch (e) {}

var timeLeft = 15;
var timerId  = setInterval(countdown, 1000);

function checkConnection(url, successCb, errorCb, timeout) {
    var xhr = new XMLHttpRequest();
    var executed = false;

    xhr.open('GET', url, true);
    xhr.timeout = timeout || 3000;
    xhr.onload = function () {
        if (executed) {
            return;
        }
        executed = true;
        if (xhr.status == '200') {
            successCb && successCb(xhr);
        } else {
            errorCb && errorCb(xhr);
        }
    };
    xhr.onerror = function () {
        if (executed) {
            return;
        }
        executed = true;
        errorCb && errorCb(xhr);
    };
    xhr.ontimeout = function () {
        if (executed) {
            return;
        }
        executed = true;
        errorCb && errorCb(xhr);
    };
    xhr.send(null);
}

function parseAssembly(xhr) {
    try { return JSON.parse(xhr.responseText); } catch (e) { return null; }
}


var checking = false;

function countdown() {
    if (BS_HTTPS_PAGE) {
        clearInterval(timerId);
        timeLeft = -1;
        if (!bsStarted && !bsLookGate(countdown)) { bsStarted = true; loadFromLocal('local'); }
        return;
    }
    // сервер молчит BS_CORE_NO_SERVER с, а своя копия ядра есть — запускаем её, а не ждём 15 с
    if (!bsStarted && bsCore && timeLeft <= 15 - BS_CORE_NO_SERVER && bsLocalFirst()) {
        clearInterval(timerId);
        timeLeft = -1;
        bsCoreNoServer = true;
        startAppWithDeepLink();
        bsDropOldCopy();
        return;
    }
    // сервер молчит уже 6 с (своей копии ядра нет — первый запуск): на заставке пишем, чего ждём; надпись уйдёт с экраном загрузки Lampa
    if (timeLeft === 9 && !bsStarted && !bsLookSince) bsStatus('Сервер Lampa не отвечает', 'Через несколько секунд запустится встроенная версия.');
    if (checking && timeLeft > 0) { timeLeft--; return; }

    if (timeLeft <= 0) {
        clearInterval(timerId);

        // Сервер обновлений за 15 с так и не ответил — сеть плохая или её нет. Качать 2 МБ Lampa по такой сети незачем:
        // запускаем проверенную копию из пакета. Окажется на сервере новее — автообновление перейдёт на неё само,
        // когда связь появится (первая проверка через 15 с).
        if (!bsStarted && !bsLookGate(countdown)) {
            bsStarted = true;
            loadFromLocal();
        }

        bsDropOldCopy();
    }
    else {
        // Проверяем связь маленьким файлом, а не всем app.min.js (2 МБ не успевали за таймаут).
        checking = true;
        checkConnection(
            BS_SERVER + 'assembly.json?v' + Math.random(),
            function (xhr) {
                checking = false;
                if (timeLeft < 0) return; // уже стартовали по таймауту
                clearInterval(timerId);

                bsRemote = parseAssembly(xhr);
                if (bsRemote && !bsRemote.hash) bsRemote = null;
                startAppWithDeepLink();

                bsDropOldCopy();
            },
            function () {
                checking = false;
                console.log('No Network');
            });
    }

    timeLeft--;
}

/* ---------- после запуска: уведомление и раздел «Обновление» ---------- */

function bsRunningVersion() {
    try { if (Lampa.Manifest && Lampa.Manifest.app_version) return String(Lampa.Manifest.app_version); } catch (e) {}
    if (bsSource === 'cache' && bsCore) return bsCore.version || '?';
    return bsSource === 'bundled' || bsSource === 'local' ? BS_BUNDLED_VERSION : (bsRemote && bsRemote.app_version) || '?';
}

/* «Lampa обновлена: A → B» — один раз на настоящую смену версии. Версию запоминаем (bs_version), только когда она
 * известна (не '?') и запись удалась: иначе при полном localStorage «запущена»/«обновлена» выходило на каждом запуске.
 * Версия стала меньше (сервер откатил сборку) или та же в другой записи — молча запоминаем, без «обновлена». */
function bsAnnounce() {
    var cur = String(bsRunningVersion()).replace(/^\s+|\s+$/g, '');
    var last = null, saved = false;
    try { last = window.localStorage.getItem('bs_version'); } catch (e) {}

    if (bsSource === 'bundled') {
        bsNoty('Нет связи с сервером — встроенная Lampa ' + cur, 6000);
        return;
    }
    if (!bsVerNum(cur)) { console.log('BS', 'версия Lampa неизвестна (' + cur + ') — не запоминаю'); return; }

    try {
        window.localStorage.setItem('bs_version', cur);
        saved = window.localStorage.getItem('bs_version') === cur;
        window.localStorage.setItem('bs_checked', String(Date.now()));
    } catch (e) {}
    if (!saved) { console.log('BS', 'версия Lampa ' + cur + ' не записалась (localStorage) — без уведомления'); return; }

    if (!bsVerNum(last)) bsNoty('Lampa ' + cur + ' запущена', 5000);
    else if (bsVerNum(cur) > bsVerNum(last)) bsNoty('Lampa обновлена: ' + last + ' → ' + cur, 6000);
    else if (last !== cur) console.log('BS', 'Lampa ' + last + ' → ' + cur + ' (не новее) — без уведомления');
}

/** Запрос assembly.json. onResult(assembly) или onResult(null), если сервер недоступен. */
/* «Проверить и обновить»: новая версия функций пакета на GitHub — сразу запомнить её (bs_upd) для update.js, чтобы
 * перезагрузка тут же подняла новую версию. Раньше проверка шла параллельно с перезагрузкой, не успевала, и после
 * перезагрузки Lampa писала «обновится при следующем запуске». cb(версия | ''). */
/** Проверка новой версии функций на GitHub. cb(версия, info): info.notes - «что нового» из version.json,
 *  info.apply() - запомнить версию к перезагрузке. Сама проверка ничего не меняет: обновление ставится
 *  только после «Обновить сейчас» в окне (а без нажатия - как обычно, при следующем запуске). */
function bsGhCheck(cb) {
    var done = false, fin = function (v, info) { if (!done) { done = true; cb(v || '', info || null); } };
    var ls = window.localStorage;
    // update.js: версия годится, только когда все её файлы уже есть на CDN (проверка — до 30 с)
    if (!window.BSUpdate || !BSUpdate.check) return fin('');
    BSUpdate.check(function (v, m) {
        if (!v) return fin('');
        fin(v, {
            notes: bsNotes(m && m.notes),
            apply: function () {
                // согласились обновить - даём версии ещё шанс, даже если раньше на ней не поднялась
                try {
                    if (String(ls.getItem('bs_upd_bad') || '').split('|')[0] === v) ls.removeItem('bs_upd_bad');
                    ls.removeItem('bs_upd_skip');
                } catch (e) {}
            }
        });
    });
    setTimeout(function () { fin(''); }, 30000);
}

/** «Что нового» из version.json: только строки, не больше 6 пунктов - это идёт в окно на ТВ. */
function bsNotes(n) {
    if (!n || typeof n !== 'object') return null;
    var items = (Object.prototype.toString.call(n.items) === '[object Array]' ? n.items : []).slice(0, 6).map(function (i) { return String(i).slice(0, 240); });
    return { title: String(n.title || '').slice(0, 120), items: items };
}
function bsEsc(s) {
    return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
}
/** Окно «Вышло обновление»: что нового и кнопки «Обновить сейчас» / «Позже». Раньше кнопка сразу перезагружала Lampa,
 *  и человек не успевал понять, что обновляется, - а мог и смотреть что-то. */
function bsUpdateDialog(gh, info, lampaV, onYes) {
    // текст ≥ 28 px при 1920 и ≥ 19 при 1280 при «маленьком» размере (правило 25; у окна ядра без размера — 20,5 px)
    var html = '<div class="bs-upd" style="line-height:1.5;font-size:1.39em">';
    if (gh) {
        html += '<p><b>Sunic Apps: ' + bsEsc(window.BS_REMOTE_VERSION || BS_PACKAGE_VERSION) + ' → ' + bsEsc(gh) + '</b>' +
            (info && info.notes && info.notes.title ? ' — ' + bsEsc(info.notes.title) : '') + '</p>';
        if (info && info.notes && info.notes.items.length) {
            html += '<ul style="margin:.3em 0 .8em 1.2em;padding:0">' + info.notes.items.map(function (i) {
                return '<li style="margin-bottom:.4em">' + bsEsc(i) + '</li>';
            }).join('') + '</ul>';
        }
    }
    if (lampaV) html += '<p><b>Lampa: ' + bsEsc(bsRunningVersion()) + ' → ' + bsEsc(lampaV) + '</b> (сервер byskaz)</p>';
    html += '<p style="opacity:.7">После обновления Lampa перезапустится — это несколько секунд.</p></div>';
    var ctrl = 'settings_component';
    try { ctrl = Lampa.Controller.enabled().name; } catch (e) {}
    var close = function () { try { Lampa.Modal.close(); Lampa.Controller.toggle(ctrl); } catch (e) {} };
    var body = $(html);
    Lampa.Modal.open({
        title: 'Вышло обновление',
        html: body,
        size: 'medium',
        buttons_position: 'outside',
        buttons: [
            { name: 'Обновить сейчас', onSelect: function () { close(); onYes(); } },
            { name: 'Позже', onSelect: function () { close(); bsNoty('Обновится при следующем запуске', 4000); } }
        ],
        onBack: close
    });
    // Кнопки снаружи (buttons_position 'outside'): ядро ставит фокус в текст окна, а там нечего выбрать — ни одна кнопка
    // не подсвечена, пока не нажмёшь «вниз» (аудит B 2026-12-14). Сразу ставим фокус на «Обновить сейчас» так же, как ядро
    // по «вниз» (collectionSet подвала + collectionFocus); «вверх» и «Назад» работают как раньше. Кнопки — тем же размером, что текст.
    try {
        var foot = body.closest('.modal').find('.modal__footer');
        foot.find('.modal__button').css('font-size', '1.39em');
        if (foot.find('.selector').length) {
            Lampa.Controller.collectionSet(foot);
            Lampa.Controller.collectionFocus(foot.find('.selector')[0], foot);
        }
    } catch (e) {}
}

/** Последняя вышедшая версия Sunic Apps (version.json на GitHub, затем jsDelivr) — чтобы честно сказать «у вас
 *  последняя» или «GitHub не ответил». BSUpdate.check (update.js в пакете) этого не различает: и нет связи, и нет
 *  новой версии у него — пустой ответ. cb(версия | ''). */
// последний — свой хостинг (правило «запасной адрес в обе стороны»): GitHub и jsDelivr бывают закрыты
var BS_LATEST_URLS = ['https://raw.githubusercontent.com/sunic007/lampa-samsung/main/version.json',
    'https://cdn.jsdelivr.net/gh/sunic007/lampa-samsung@main/version.json',
    'https://sunic.stream/gh/sunic007/lampa-samsung@main/version.json'];
function bsLatestVersion(cb, urls) {
    urls = (urls || BS_LATEST_URLS).slice();
    var url = urls.shift();
    if (!url) return cb('');
    checkConnection(url + '?t=' + Date.now(), function (xhr) {
        var v = '';
        try { v = String(JSON.parse(xhr.responseText).version || ''); } catch (e) {}
        if (/^\d+\.\d+\.\d+$/.test(v)) cb(v); else bsLatestVersion(cb, urls);
    }, function () { bsLatestVersion(cb, urls); }, 8000);
}
function bsFnRunning() { return window.BS_REMOTE_VERSION || window.BS_SITE_VERSION || BS_PACKAGE_VERSION; }

/** Итог «Проверить и обновить», когда обновлять нечего: что именно стоит и почему так считаем. */
function bsNoUpdateText(latest, lampaOk, fnRunning, lampaRunning, ghOff) {
    var fnBehind = latest && bsVerNum(latest) > bsVerNum(fnRunning);
    if (!latest && !lampaOk) return 'Не удалось проверить: сервер обновлений не ответил — проверьте интернет';
    // сайт sunic.stream (браузер, MSX) обновляется сам — переключателя там нет, просить его включить нельзя
    if (fnBehind && typeof window !== 'undefined' && window.BS_SITE_VERSION) return 'Вышла новая версия Sunic Apps ' + latest + ' — сайт обновится сам в течение нескольких минут';
    if (fnBehind && ghOff) return 'Вышла новая версия Sunic Apps ' + latest + ' — включите «Автообновление Sunic Apps» в разделе «Обновление» → «Дополнительно»';
    if (fnBehind) return 'Вышла новая версия Sunic Apps ' + latest + ' — файлы ещё выкладываются, она установится сама в течение часа';
    if (!latest) return 'Lampa ' + lampaRunning + ' — последняя. Sunic Apps ' + fnRunning + ': GitHub не ответил, проверю позже';
    return 'Обновлений нет — у вас последняя версия: Sunic Apps ' + fnRunning + ' · Lampa ' + lampaRunning;
}

function bsCheckNow(onResult) {
    checkConnection(BS_SERVER + 'assembly.json?v' + Math.random(), function (xhr) {
        var a = parseAssembly(xhr);
        try { window.localStorage.setItem('bs_checked', String(Date.now())); } catch (e) {}
        onResult(a && a.hash ? a : null);
    }, function () { onResult(null); });
}

/* ---------- автообновление во время работы ----------
 * Телевизор не перезапускает приложение: по кнопке Home Tizen держит его в памяти и при
 * следующем открытии просто показывает ту же страницу (prelaunch + reload="disable").
 * Поэтому проверяем сервер каждые 30 минут и при каждом возврате в приложение и сравниваем
 * hash сборки (byskaz может обновить сборку, не меняя номер версии). */
var BS_UPDATE_EVERY = 30 * 60 * 1000, BS_UPDATE_ON_RESUME = 5 * 60 * 1000;
var bsRunningHash = null, bsLastUpdateCheck = 0, bsUpdatePending = null;

function bsAutoUpdateOn() {
    try { return window.localStorage.getItem('bs_autoupdate') !== 'false'; } catch (e) { return true; }
}

function bsPlayerOpen() {
    try { return !!(Lampa.Player && Lampa.Player.opened()); } catch (e) { return false; }
}

function bsHasUpdate(a) {
    return !!(a && a.hash && bsRunningHash && a.hash !== bsRunningHash);
}

/* Обновления не ставятся на глазах (до 1.7.63 Lampa перезапускалась посреди меню, на каждую сборку byskaz).
 * Готовое — новая сборка Lampa (byskaz) и новая версия функций (GitHub, все файлы на CDN) — ставится одним
 * перезапуском, когда Lampa уходит в фон (Home, другое приложение), или при следующем запуске. Во время видео — никогда. */
/* «Lampa X обновится при следующем запуске» — один раз на сборку (bs_core_told — её hash), а не на каждом запуске:
 * ТВ, который не может хранить свою копию ядра (нет IndexedDB, старый ТВ без сверки) и после включения стартует из
 * пакета (сеть ещё не поднялась), видел это обещание каждый раз. Та же версия, только пересобранная (byskaz меняет
 * hash, не меняя номер), — молча: «3.5.0 обновится», когда 3.5.0 и работает, только путает. */
function bsApplyUpdate(a) {
    var told = !!bsUpdatePending, key = String(a.hash || a.app_version || ''), seen = false;
    bsUpdatePending = a;
    if (document.hidden) return bsReloadForUpdate();
    if (told) return;
    try { seen = !!key && window.localStorage.getItem('bs_core_told') === key; } catch (e) {}
    if (seen || !bsVerNum(a.app_version) || bsVerNum(a.app_version) === bsVerNum(bsRunningVersion())) {
        console.log('BS', 'новая сборка Lampa ' + (a.app_version || '') + ' встанет при следующем запуске — без уведомления');
        return;
    }
    try { window.localStorage.setItem('bs_core_told', key); } catch (e) {}
    bsNoty('Lampa ' + a.app_version + ' обновится при следующем запуске', 6000);
}
function bsVerNum(v) { var m = /(\d+)\.(\d+)\.(\d+)/.exec(String(v || '')); return m ? +m[1] * 1e6 + +m[2] * 1e3 + +m[3] : 0; }
/** Новая версия функций уже проверена и ждёт перезапуска (update.js записал bs_upd с ok). */
function bsFnPending() {
    try {
        var u = JSON.parse(window.localStorage.getItem('bs_upd') || 'null'), pkg = '';
        try { pkg = tizen.application.getCurrentApplication().appInfo.version; } catch (e) {}
        return u && u.ok && bsVerNum(u.v) > bsVerNum(window.BS_REMOTE_VERSION || pkg) ? u.v : '';
    } catch (e) { return ''; }
}
/* Новая версия Sunic Apps — сначала окно «Вышло обновление»: коротко, что нового (из version.json), и «Обновить
 * сейчас» / «Позже» («Позже» — встанет при следующем запуске). Окно — один раз на версию (bs_upd_asked); во время
 * видео, в другом окне или когда Lampa скрыта — не показываем, ждём выхода из плеера или следующей проверки.
 * Молча (уход Lampa в фон) версия функций ставится только после того, как окно было показано. */
var bsOfferWaiting = null;
function bsUpdateAsked(v) { try { return !!v && window.localStorage.getItem('bs_upd_asked') === v; } catch (e) { return false; } }
function bsOfferUpdate(v, info) {
    if (!v || bsUpdateAsked(v)) return;
    var busy = document.hidden || bsPlayerOpen();
    // открыто меню (Select — класс на body; сам .selectbox есть всегда) или окно (.modal есть, только пока открыто)
    try { busy = busy || /^(modal|select)$/.test(Lampa.Controller.enabled().name) || $('body').hasClass('selectbox--open') || !!$('.modal').length; } catch (e) {}
    if (busy) { bsOfferWaiting = { v: v, info: info }; return; }
    bsOfferWaiting = null;
    try { window.localStorage.setItem('bs_upd_asked', v); } catch (e) {}
    bsUpdateDialog(v, info, '', function () {
        if (info && info.apply) info.apply();
        bsNoty('Обновляю — Lampa перезапустится', 3000);
        setTimeout(function () { location.reload(); }, 2000);
    });
}
function bsOfferLater() {
    var w = bsOfferWaiting;
    if (w) setTimeout(function () { bsOfferUpdate(w.v, w.info); }, 3000);
}

/** Lampa скрыта: применить всё готовое одним перезапуском. Не чаще раза в 10 минут — защита от кругов. */
function bsReloadForUpdate() {
    var fn = bsFnPending();
    if (!(bsUpdatePending || (fn && bsUpdateAsked(fn))) || bsPlayerOpen()) return false;
    var last = 0;
    try { last = parseInt(window.localStorage.getItem('bs_upd_reload_at') || '0', 10) || 0; } catch (e) {}
    if (Date.now() - last < 10 * 60 * 1000) return false;
    try { window.localStorage.setItem('bs_upd_reload_at', String(Date.now())); } catch (e) {}
    location.reload();
    return true;
}

function bsUpdateCheck() {
    bsLastUpdateCheck = Date.now();
    // функции пакета (Sunic Apps) — своя настройка «Обновлять с GitHub» (внутри check): есть готовая — окно «что нового»
    try { bsGhCheck(function (v, info) { if (v) bsOfferUpdate(v, info); }); } catch (e) {}
    if (!bsAutoUpdateOn() || BS_HTTPS_PAGE) return;
    bsCheckNow(function (a) {
        if (!a) return;
        if (!bsRunningHash) { bsRunningHash = a.hash; return; }   // запущены без данных о сборке — запоминаем текущую
        if (!bsHasUpdate(a) || bsRecentlyFailed(a.hash) || bsCoreSkipped(a.hash)) return;
        if (!bsCoreCan()) return bsApplyUpdate(a);                // старый ТВ: ядро с сервера и так без сверки — как раньше
        // новую сборку — сначала своей проверенной копией; перезапуск — только когда она сохранена. Иначе каждые
        // 30 мин «Домой» перезапускал Lampa, качал 2,3 МБ, сверка не сходилась — и снова пакет.
        bsCoreKeep(a, function (ok) { if (ok) bsApplyUpdate(a); });
    });
}

/** Эту сборку уже пробовали скачать и не смогли (меньше 30 минут назад) — автоматически не перезапускаемся ради неё. */
function bsRecentlyFailed(hash) {
    var v = null;
    try { v = window.localStorage.getItem('bs_failed_hash'); } catch (e) {}
    if (!v) return false;
    var p = v.split('|');
    return p[0] === hash && Date.now() - (parseInt(p[1], 10) || 0) < 30 * 60 * 1000;
}

function bsStartAutoUpdate() {
    bsRunningHash = bsSource === 'bundled' || bsSource === 'local' ? BS_BUNDLED_HASH : bsSource === 'cache' && bsCore ? bsCore.hash : (bsRemote && bsRemote.hash) || null;
    // запущены с сервера — эту сборку своей копией, чтобы следующий запуск её не качал (через 30 с, фоном)
    if (bsSource === 'server' && bsRemote && bsAutoUpdateOn()) setTimeout(function () { bsCoreKeep(bsRemote); }, 30000);
    setInterval(function () { if (!document.hidden) bsUpdateCheck(); }, BS_UPDATE_EVERY);
    try { Lampa.Player.listener.follow('destroy', bsOfferLater); } catch (e) {}   // окно обновления — после видео
    document.addEventListener('visibilitychange', function () {
        if (document.hidden) { bsReloadForUpdate(); return; }               // ушли из Lampa — ставим готовое
        bsOfferLater();
        // Tizen по Home держит Lampa в памяти, «следующий запуск» бывает через недели: при возврате смотрим и сборку
        // Lampa, и version.json (bsGhCheck → BSUpdate.check). Это единственная проверка при возврате — раньше рядом был
        // второй обработчик со своим BSUpdate.check, и обе шли разом (до ~76 HEAD-запросов).
        if (Date.now() - bsLastUpdateCheck > BS_UPDATE_ON_RESUME) bsUpdateCheck();
    });
    window.addEventListener('online', function () { setTimeout(bsUpdateCheck, 3000); });
    // Работаем из встроенной копии — сразу пробуем сервер: как только он ответит, перейдём на него.
    setTimeout(bsUpdateCheck, bsSource === 'bundled' ? 15000 : 60000);
}

/* Клавиатура: своя экранная клавиатура Lampa вместо системной Samsung (просили: «Samsung неудобная»). Один раз —
 * до запуска Lampa (она читает keyboard_type при старте); вернули «Системную» в настройках — больше не трогаем.
 * bs_kb_lampa2: 1.7.44 на день переключала на системную — возвращаем экранную и тем, у кого она успела сработать.
 * Прятать клавиатуру после набора - bstg.js (searchKeypad).
 * Это только для ТВ (пульт). В браузере компьютера, телефона, планшета экранная Lampa не принимает обычную
 * клавиатуру — там один раз (bs_kb_web) ставим системную: печатает и клавиатура, и экранная телефона. */
function bsIsTv() {
    var ua = navigator.userAgent || '', touch = 'ontouchstart' in window && navigator.maxTouchPoints > 0;
    if (/android/i.test(ua) && !touch) return true;   // приставка Android: пульт, экрана касаний нет
    return !!window.tizen || /tizen|web0s|webos|smart-?tv|netcast|maple|hbbtv|bravia|vidaa|philips|nettv|whaletv|googletv|google tv|android tv|mibox|mitv|aft[a-z]|crkey|large screen/i.test(ua);
}
(function () {
    try {
        var ls = window.localStorage;
        if (!bsIsTv()) {
            if (ls.getItem('bs_kb_web') !== '1') {
                ls.setItem('keyboard_type', 'integrate');
                ls.setItem('bs_kb_web', '1');
                ls.setItem('bs_kb_lampa2', '1');
            }
            // Планшет в альбомной ориентации (ширина от 1280) Lampa принимает за телевизор: интерфейс под пульт, листать
            // пальцем нельзя. Один раз (bs_touch_web) — управление «Касание», как на телефоне; выбрал другое — не трогаем.
            // Компьютер с сенсорным экраном (Windows) — не трогаем: там мышь.
            if (ls.getItem('bs_touch_web') !== '1') {
                if ('ontouchstart' in window && navigator.maxTouchPoints > 0 && !/windows nt/i.test(navigator.userAgent || '') && !ls.getItem('navigation_type')) {
                    ls.setItem('navigation_type', 'touch');
                    ls.setItem('is_true_mobile', 'true');
                }
                ls.setItem('bs_touch_web', '1');
            }
            // Заставка «Aerial» (по умолчанию) — видео Apple с sylvan.apple.com: его сертификат выдан внутренним центром
            // Apple, браузеры ему не доверяют — видео не грузится, на экране только колесо загрузки. В браузере один раз
            // (bs_ss_web) — «Природа» (картинки picsum.photos); выбрал потом другое — не трогаем.
            if (ls.getItem('bs_ss_web') !== '1') {
                var ss = ls.getItem('screensaver_type');
                if (!ss || ss === 'aerial') ls.setItem('screensaver_type', 'nature');
                ls.setItem('bs_ss_web', '1');
            }
            return;
        }
        if (ls.getItem('bs_kb_lampa2') !== '1') {
            if (ls.getItem('bs_kb_lampa') !== '1' || ls.getItem('bs_kb_system') === '1') ls.setItem('keyboard_type', 'lampa');
            ls.setItem('bs_kb_lampa', '1');
            ls.setItem('bs_kb_lampa2', '1');
        }
    } catch (e) {}
})();

/* Все наши настройки — в одном своём разделе «Sunic Apps» (BS_ROOT), внутри — подразделы (BS_SECTIONS). В разделы
 * самой Lampa ничего не кладём: новая Lampa может их переименовать или переделать, а наш раздел от неё не зависит, и
 * сразу видно, где Lampa, а где наши функции. Модули регистрируют пункты в 'bs_update'; здесь они собираются и после
 * запуска модулей (bsFlushSettings) выкладываются по BS_SETTINGS_LAYOUT — по смыслу, с заголовками групп ('#…'), а не
 * в порядке загрузки модулей. Не из раскладки — остаются в «Обновление» (версия, обновления). BS_SETTINGS_HIDDEN — в меню
 * не показываются, работают по сохранённым значениям. BS_SETTINGS_NEEDS — пункт виден, только когда включено то, без
 * чего он не работает. */
var BS_ROOT = 'bs_apps';
var BS_SECTIONS = [                                            // [раздел, название, подсказка]
    ['bs_player', 'Плеер', 'Надёжность воспроизведения, продолжение, сон, громкость'],
    ['bs_online', 'Онлайн-источники', 'Источники фильмов и серверы Skaz'],
    ['bs_telegram', 'Telegram-бот', 'Управление Lampa с телефона'],
    ['bs_iface', 'Интерфейс', 'Кнопки на карточке, строки и меню'],
    ['bs_extra', 'Дополнительные плагины', 'Плагины других авторов — включаете сами'],
    ['bs_update', 'Обновление', 'Версии и автообновление']
];
var BS_SETTINGS_LAYOUT = [
    ['bs_player', ['#Надёжность воспроизведения', 'bs_player_auto', 'bs_guard', 'bs_bw_quality', 'bs_buffer',
        '#Во время просмотра', 'bs_resume_ask', 'bs_noads', 'bs_segments', 'bs_track_memory', 'bs_voice_btn', 'bs_pstats', 'bs_next_countdown', 'bs_next_season', 'bs_still', 'bs_sleep', 'bs_vol_memory', 'bs_vol_night']],
    ['bs_iface', ['bs_smooth', 'bs_watch_btn', 'bs_chrono_btn', 'bs_chrono_row', 'bs_online_resume', 'bs_ru_auto', 'bs_menu_turk', 'bs_menu_kids', 'bs_continue_row', 'bs_home_rows', 'bs_home_style', 'bs_stream_accent', 'bs_look_btn', 'bs_season', 'bs_season_caps', 'bs_ss_weather', 'bs_weather_city', 'bs_iptv_lists']],
    ['bs_telegram', ['#Свой бот (бесплатно)', 'bs_tg_phone', 'bs_tg_join', 'bs_tg_help', 'bs_tg_token', 'bs_tg_link', 'bs_tv_name', 'bs_tg_off',
        '#Бот', 'bs_tg_on', 'bs_tg_shots', 'bs_search_qr', 'bs_tg_check',
        '#Люди и доступ', 'bs_tg_approve', 'bs_tg_guest_play', 'bs_tg_invite_reset']],
    ['bs_online', ['#Источники', 'bs_auto_source', 'bs_race', 'bs_torrents', 'bs_srv_title', 'bs_srv_now', 'bs_srv_auto', 'bs_srv_pick',
        '#Источники на выбор', 'bs_src_main', 'bs_src_z01', 'bs_src_online_mod', 'bs_src_vod_llpp', 'bs_src_turkru', 'bs_src_lordfilm', 'bs_src_showy', 'bs_src_modss', 'bs_src_lampac_akter', 'bs_src_lampac_maxvol', 'bs_src_lampac_mitsu', 'bs_src_lampac_g26', 'bs_src_lampac_3set', 'bs_src_lampac_ip']],
    // чужие плагины (bssources.js BSCandidates): все выключены, включает только человек
    ['bs_extra', ['bs_cand_info', 'bs_cand_cinemabywolf', 'bs_cand_bylampa_cinema', '#Телеканалы', 'bs_cand_diesel', 'bs_cand_bylampa_tv', 'bs_cand_rootu_tv',
        '#Другое', 'bs_cand_numparser', 'bs_cand_synology']]
];
// заголовки старой общей вкладки; подсказка про цветные кнопки (на Smart Remote их нет); «Быстрый старт» (техническое,
// всегда вкл.); журнал запросов (отладка — есть журнал на компьютере); «Название источника» (выкл., просили скрыть)
// «Таймер сна» — то же, что кнопка «Сон» в плеере; «Сейчас» у серверов Skaz — технический список
var BS_SETTINGS_HIDDEN = ['bs_feat_title', 'bs_cont_title', 'bs_keys_info', 'bs_fast_start', 'bs_diag', 'bs_src_badge', 'bs_sleep', 'bs_srv_now'];
var BS_SETTINGS_NEEDS = {
    bs_player_auto: { on: 'bs_guard' },                      // запасной плеер включает сторож
    bs_race: { on: 'bs_auto_source' },
};

/* Пункты Lampa и плагинов, которые прячем, пока они не нужны (проверено по коду и журналу ТВ, 2026-10-13):
 *  — «Тип плеера» и «Обработка .m3u8» выбирает автовыбор плеера — вручную менять бессмысленно;
 *  — торренты: «Парсер», «TorrServer», плеер для торрентов — на ТВ не используются (онлайн-источники),
 *    вернуть — «Торренты» в «Онлайн-источниках». Выключили автоматику — пункты снова видны;
 *  — «Родительский контроль» Клубнички (sisi_pin_manage): PIN и Telegram хранит сервер Skaz, он отвечает ошибкой,
 *    и пункт ничего не делает. Прячем всегда; защита от 18+ — родительский контроль Lampa и детский профиль CUB. */
function bsLsOn(k, def) { var v = null; try { v = window.localStorage.getItem(k); } catch (e) {} return v === null ? def : v === 'true'; }
var BS_SETTINGS_HIDE_IF = [
    { sel: '[data-name="player"], [data-name="player_hls_method"]', when: function () { return bsLsOn('bs_player_auto', true); } },
    { sel: '[data-name="player_torrent"], .settings-folder[data-component="parser"], .settings-folder[data-component="server"]',
        // парсер ядра уже включён (plugin torr.to и т. п. ставит parser_use сам) — папки видны: иначе не дойти до «Другой
        // торрент-сервер» ядра 3.5.4 и сервера TorrServer
        when: function () { return !bsLsOn('bs_torrents', false) && !bsLsOn('parser_use', false); } },
    { sel: '[data-name="sisi_pin_manage"]', when: function () { return true; } }
];
function bsSettingsHideLampa(body) {
    var root = body && body.find ? body : $('body');
    for (var i = 0; i < BS_SETTINGS_HIDE_IF.length; i++) {
        try { root.find(BS_SETTINGS_HIDE_IF[i].sel).toggleClass('hide', !!BS_SETTINGS_HIDE_IF[i].when()); } catch (e) {}
    }
}

var bsSettingsPending = {}, bsSettingsFlushed = false;

function bsSettingsPlace(name) {
    for (var i = 0; i < BS_SETTINGS_LAYOUT.length; i++) if (BS_SETTINGS_LAYOUT[i][1].indexOf(name) >= 0) return BS_SETTINGS_LAYOUT[i][0];
    return '';
}

/** Условие пункта выполнено? Триггеры по умолчанию включены (значение 'false' — выключен). */
function bsSettingsNeedOk(name) {
    var n = BS_SETTINGS_NEEDS[name], v;
    if (!n) return true;
    try { v = window.localStorage.getItem(n.on || n.name); } catch (e) { v = null; }
    if (n.on) return v !== 'false';
    return (v || n.not) !== n.not;
}
function bsSettingsRefresh() {
    for (var name in BS_SETTINGS_NEEDS) if (BS_SETTINGS_NEEDS.hasOwnProperty(name)) {
        try { $('.settings-param[data-name="' + name + '"]').toggleClass('hide', !bsSettingsNeedOk(name)); } catch (e) {}
    }
    bsSettingsHideLampa(null);
}

/** Пункт в его раздел: зависимый — со скрытием, а тот, от кого зависят, — с обновлением видимости. */
function bsSettingsAdd(add, api, data, to) {
    var copy = {}, k, name = data.param.name;
    for (k in data) if (data.hasOwnProperty(k)) copy[k] = data[k];
    copy.component = to;
    var render = data.onRender, change = data.onChange;
    copy.onRender = function (item) {
        if (render) render.apply(this, arguments);
        if (BS_SETTINGS_NEEDS[name] && !bsSettingsNeedOk(name)) item.addClass('hide');
    };
    copy.onChange = function () {
        var r = change ? change.apply(this, arguments) : undefined;
        setTimeout(bsSettingsRefresh, 0);                      // значение уже записано — показать/спрятать зависимые
        return r;
    };
    return add.call(api, copy);
}

function bsRouteSettings() {
    var api = Lampa.SettingsApi, add = api.addParam;
    if (!add || add.__bsRoute) return;
    // В главном списке настроек — одна папка «Sunic Apps»; подразделы — только шаблоны (не addComponent), их открывают кнопки
    api.addComponent({
        component: BS_ROOT,
        name: 'Sunic Apps',
        icon: '<svg width="36" height="36" viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">' +
            '<rect x="4" y="4" width="12" height="12" rx="3" stroke="currentColor" stroke-width="3"/>' +
            '<rect x="20" y="4" width="12" height="12" rx="3" stroke="currentColor" stroke-width="3"/>' +
            '<rect x="4" y="20" width="12" height="12" rx="3" stroke="currentColor" stroke-width="3"/>' +
            '<rect x="20" y="20" width="12" height="12" rx="3" fill="currentColor"/></svg>'
    });
    BS_SECTIONS.forEach(function (s) {
        Lampa.Template.add('settings_' + s[0], '<div></div>');
        add.call(api, { component: BS_ROOT, param: { name: 'bs_go_' + s[0], type: 'button' }, field: { name: s[1], description: s[2] },
            onChange: function () { bsOpenSection(s[0]); } });
    });
    try { bsPinRegister(); } catch (e) { console.log('BS pin', e); }
    api.addParam = function (data) {
        var name = data && data.component === 'bs_update' && data.param ? data.param.name : '';
        if (name && BS_SETTINGS_HIDDEN.indexOf(name) >= 0) return;
        var to = name ? bsSettingsPlace(name) : '';
        if (!to) return add.apply(api, arguments);
        if (bsSettingsFlushed) return bsSettingsAdd(add, api, data, to);   // зарегистрирован позже — сразу
        bsSettingsPending[name] = data;
    };
    api.addParam.__bsRoute = true;
    api.addParam.__bsOrig = add;
    try {
        Lampa.Settings.listener.follow('open', function (e) {
            if (e && e.body && e.body.find) bsSettingsHideLampa(e.body);
            if (e && e.name === 'main' && e.body && e.body.find) bsSettingsRootUp(e.body);
            bsSectionBack(e);
        });
    } catch (e) {}
    bsSettingsLayerClose();
}

/* Мышь и касание (браузер, телефон): щелчок мимо панели настроек Lampa считает «Назад» на один уровень. Из нашего
 * подраздела «Назад» ведёт в «Sunic Apps», потом в общие настройки — закрыть панель удавалось только с третьего
 * щелчка, казалось, что окно зависло. Щелчок мимо панели закрывает настройки сразу; «Назад» пультом — как было. */
function bsSettingsLayerClose() {
    try {
        document.addEventListener('click', function (ev) {
            var t = ev.target;
            if (!t || !t.className || String(t.className).indexOf('settings__layer') < 0) return;
            var name = '';
            try { name = Lampa.Controller.enabled().name; } catch (e) {}
            if (name !== 'settings_component') return;          // главный список — Lampa сама закроет
            ev.stopPropagation();
            try { Lampa.Controller.toggle('settings'); Lampa.Controller.back(); } catch (e) {}
        }, true);
    } catch (e) {}
}

/* ПИН родительского контроля Lampa перед «Telegram-бот» и «Онлайн-источники» (Lampa.ParentalControl.add/personal):
 * пункты появляются в списке Lampa «Где спрашивать ПИН», отмечены по умолчанию один раз — дальше решает человек.
 * Спрашивает сама Lampa и только при включённом родительском контроле (и по её «Как часто спрашивать»).
 * Нет API (старая сборка Lampa) или ошибка — раздел открывается как раньше. */
var BS_SECTIONS_PIN = { bs_telegram: 'Telegram-бот (Sunic Apps)', bs_online: 'Онлайн-источники (Sunic Apps)' };
function bsPinApi() {
    var P = window.Lampa && Lampa.ParentalControl;
    return P && typeof P.add === 'function' && typeof P.personal === 'function' ? P : null;
}
function bsPinRegister() {
    var P = bsPinApi();
    if (!P) return false;
    for (var name in BS_SECTIONS_PIN) if (BS_SECTIONS_PIN.hasOwnProperty(name)) {
        var once = 'bs_pin_init_' + name, first = true;
        try { first = window.localStorage.getItem(once) !== '1'; } catch (e) {}
        try {
            P.add('bs_pin_' + name, { title: BS_SECTIONS_PIN[name], 'default': first });
            if (first) window.localStorage.setItem(once, '1');
        } catch (e) { console.log('BS pin', name, e); }
    }
    return true;
}
function bsOpenSection(name) {
    var P = BS_SECTIONS_PIN.hasOwnProperty(name) ? bsPinApi() : null;
    if (P) {
        try {
            // как Lampa для своих «Настроек»: ПИН верный — открыть, нет — вернуть пульт в «Sunic Apps»
            P.personal('bs_pin_' + name, function () { Lampa.Settings.create(name); }, false, true);
            return;
        } catch (e) { console.log('BS pin', name, e); }
    }
    Lampa.Settings.create(name);
}

/** «Sunic Apps» в главном списке настроек — сразу под «Синхронизацией» (Lampa добавляет свои папки плагинов в конец).
 *  Нет «Синхронизации» (другая сборка Lampa) — первым. */
function bsSettingsRootUp(body) {
    try {
        var me = body.find('.settings-folder[data-component="' + BS_ROOT + '"]');
        if (!me.length) return;
        var sync = body.find('.settings-folder[data-component="account"]');
        if (sync.length) { if (sync.next()[0] !== me[0]) me.insertAfter(sync); }
        else { var first = body.find('.settings-folder').first(); if (first[0] !== me[0]) me.insertBefore(first); }
    } catch (e) {}
}

/** «Назад» из подраздела — в «Sunic Apps» на ту же кнопку, а не в главный список. Lampa хранит params открытого раздела
 * (и пересоздаёт его с новыми при обновлении) — поэтому ставим onBack при каждом открытии. */
function bsSectionBack(e) {
    if (!e || !e.params || e.params.onBack) return;
    for (var i = 0; i < BS_SECTIONS.length; i++) {
        if (BS_SECTIONS[i][0] !== e.name) continue;
        e.params.onBack = (function (idx) {
            return function () { Lampa.Settings.create(BS_ROOT, { last_index: idx }); };
        })(i);
        return;
    }
}

/* Пункт или заголовок группы показывается, только когда подходит к состоянию (window.BS_SETTINGS_WHEN[имя или '#заголовок']
 * — функция модуля → true/false): например, «Отключить» — только когда подключено. Проверяется при каждом открытии раздела. */
function bsWhen(key) {
    var f = window.BS_SETTINGS_WHEN && window.BS_SETTINGS_WHEN[key];
    if (typeof f !== 'function') return null;
    return function (item) { var show = true; try { show = !!f(); } catch (e) {} try { item.toggleClass('hide', !show); } catch (e) {} };
}
function bsWhenWrap(data, when) {
    var o = {}, k, was = data.onRender;
    for (k in data) if (data.hasOwnProperty(k)) o[k] = data[k];
    o.onRender = function (item) { if (was) was.apply(this, arguments); when(item); };
    return o;
}

/** После запуска модулей: пункты — по разделам в порядке раскладки, с заголовками групп. */
function bsFlushSettings() {
    var api = Lampa.SettingsApi, add = api.addParam && api.addParam.__bsOrig;
    if (!add || bsSettingsFlushed) return;
    bsSettingsFlushed = true;
    for (var i = 0; i < BS_SETTINGS_LAYOUT.length; i++) {
        var to = BS_SETTINGS_LAYOUT[i][0], list = BS_SETTINGS_LAYOUT[i][1], title = '';
        for (var j = 0; j < list.length; j++) {
            var name = list[j];
            if (name.charAt(0) === '#') { title = name.slice(1); continue; }
            var data = bsSettingsPending[name];
            if (!data) continue;
            if (title) {                                       // заголовок — только если в группе есть пункты
                add.call(api, { component: to, param: { name: 'bs_hdr_' + to + '_' + j, type: 'title' }, field: { name: title }, onRender: bsWhen('#' + title) });
                title = '';
            }
            if (bsWhen(name)) data = bsWhenWrap(data, bsWhen(name));
            bsSettingsAdd(add, api, data, to);
            delete bsSettingsPending[name];
        }
    }
}

function bsAddSettings() {
    if (!window.Lampa || !Lampa.SettingsApi) return;
    try { bsRouteSettings(); } catch (e) { console.log('BS settings route', e); }
    var C = 'bs_update';

    Lampa.SettingsApi.addParam({
        component: C,
        param: { name: 'bs_torrents', type: 'trigger', 'default': false },
        field: { name: 'Торренты', description: 'Показать «Парсер» и «TorrServer»' },
        onChange: function (v) { try { window.localStorage.setItem('bs_torrents', String(v === true || v === 'true')); } catch (e) {} }
    });

    /* Раздел «Обновление» — коротко, для обычного человека: какая версия, «Проверить и обновить», помощь.
     * Откуда что обновляется (сервер byskaz, плагины Skaz, GitHub) — в README, не на экране. */
    var pkgVer = '';
    try { pkgVer = tizen.application.getCurrentApplication().appInfo.version; } catch (e) {}
    var fnVer = window.BS_REMOTE_VERSION || pkgVer || window.BS_SITE_VERSION || BS_PACKAGE_VERSION;
    var title = function (name, text) { Lampa.SettingsApi.addParam({ component: C, param: { name: name, type: 'title' }, field: { name: text } }); };

    Lampa.SettingsApi.addParam({
        component: C,
        param: { name: 'bs_info_version', type: 'static' },
        field: { name: (/^\d+\.\d+\.\d+$/.test(String(fnVer)) ? 'Sunic Apps ' + fnVer + ' · ' : '') + 'Lampa ' + bsRunningVersion(), description: 'Обновляется само' }
    });
    Lampa.SettingsApi.addParam({
        component: C,
        param: { name: 'bs_check_now', type: 'button' },
        field: { name: 'Проверить и обновить', description: 'Покажет, что нового' },
        onChange: function () {
            // «Проверяю…» держится до ответа (GitHub с ТВ бывает отвечает 10–15 с — раньше надпись гасла через 3 с, и
            // казалось, что проверка пропала). Три проверки сразу, итог — когда ответили все или через 20 с.
            bsNoty('Проверяю обновление…', 25000);
            var r = { left: 3 }, done = false;
            var finish = function () {
                if (done) return;
                done = true;
                var gh = r.gh || '', info = r.info, a = r.a, lampaNew = !!(a && bsHasUpdate(a));
                // обновлять нечего — не перезагружаем (плагины Skaz и так обновляются сами при запуске)
                if (!gh && !lampaNew) return bsNoty(bsNoUpdateText(r.latest || '', !!a, bsFnRunning(), bsRunningVersion(), (function () { try { return window.localStorage.getItem('bs_gh_update') === 'false'; } catch (e) { return false; } })()), 8000);
                // есть что обновить - сначала показываем, что именно, и спрашиваем
                try { $('.noty').removeClass('noty--visible'); } catch (e) {}
                bsUpdateDialog(gh, info, lampaNew ? (a.app_version || '') : '', function () {
                    if (info) info.apply();
                    // плагины byskaz/Skaz кэшируются на сутки — при обновлении берём и свежие плагины
                    try { window.localStorage.setItem('bs_plugins_salt', String(Date.now() % 100000)); } catch (e) {}
                    bsNoty('Обновляю — Lampa перезапустится', 3000);
                    setTimeout(function () { location.reload(); }, 2000);
                });
            };
            var got = function () { if (--r.left <= 0) finish(); };
            bsGhCheck(function (gh, info) { r.gh = gh; r.info = info; got(); });
            bsCheckNow(function (a) { r.a = a; got(); });
            bsLatestVersion(function (v) { r.latest = v; got(); });
            setTimeout(finish, 20000);
        }
    });

    Lampa.SettingsApi.addParam({
        component: C,
        param: { name: 'bs_report', type: 'button' },
        field: { name: 'Сообщить о проблеме', description: 'Отчёт уйдёт разработчику' },
        onChange: function () { try { BSReport.open(); } catch (e) { bsNoty('Напишите в группу t.me/sunicapps', 6000); } }
    });

    Lampa.SettingsApi.addParam({
        component: C,
        param: { name: 'bs_support', type: 'button' },
        field: { name: 'Поддержать проект', description: 'GitHub Sponsors' },
        onChange: bsSupportQr
    });
    // автообновление — только в приложении на ТВ: страница sunic.stream (браузер, MSX) и так всегда последней версии
    if (!BS_HTTPS_PAGE && !window.BS_SITE_VERSION) {
        title('bs_t_more', 'Дополнительно');
        Lampa.SettingsApi.addParam({
            component: C,
            param: { name: 'bs_autoupdate', type: 'trigger', 'default': true },
            field: { name: 'Автообновление Lampa' },
            onChange: function (v) { try { window.localStorage.setItem('bs_autoupdate', String(v === true || v === 'true')); } catch (e) {} }
        });
        Lampa.SettingsApi.addParam({
            component: C,
            param: { name: 'bs_gh_update', type: 'trigger', 'default': true },
            field: { name: 'Автообновление Sunic Apps' },
            onChange: function (v) { try { window.localStorage.setItem('bs_gh_update', String(v === true || v === 'true')); } catch (e) {} }
        });
        // поэтапная выкатка (update.js): этот ТВ получает новую версию сразу, до остальных — для проверки владельцем
        Lampa.SettingsApi.addParam({
            component: C,
            param: { name: 'bs_beta', type: 'trigger', 'default': false },
            field: { name: 'Получать новые версии первым', description: 'Для проверки: новая версия приходит на этот ТВ раньше, чем ко всем' },
            onChange: function (v) { try { window.localStorage.setItem('bs_beta', String(v === true || v === 'true')); } catch (e) {} }
        });
    }
    // условие API TMDB: указать источник данных о фильмах (бот и строки пакета берут их у TMDB)
    Lampa.SettingsApi.addParam({
        component: C,
        param: { name: 'bs_info_tmdb', type: 'static' },
        field: { name: 'Данные о фильмах: TMDB', description: 'Этот продукт использует API TMDB, но не одобрен и не сертифицирован TMDB.' }
    });
}

/* Поддержка проекта: на ТВ ссылку не откроешь — показываем QR-код для телефона. */
var BS_SPONSORS_URL = 'https://github.com/sponsors/sunic007';
function bsSupportQr() {
    var body = $('<div style="display:flex;align-items:center;padding:.5em 0">' +
        '<div class="bs-support__qr" style="width:12em;height:12em;background:#fff;padding:.6em;border-radius:.6em;flex:none;margin-right:1.5em"></div>' +
        '<div style="line-height:1.5"><p>Lampa для Samsung и TV Installer — бесплатные. ' +
        'Если они вам полезны, поддержать развитие можно на GitHub Sponsors.</p>' +
        '<p>Наведите камеру телефона на QR-код.</p>' +
        '<p style="opacity:.7">' + BS_SPONSORS_URL + '</p></div></div>');
    try { Lampa.Utils.qrcode(BS_SPONSORS_URL, body.find('.bs-support__qr')[0]); } catch (e) {}
    var ctrl = 'settings_component';
    try { ctrl = Lampa.Controller.enabled().name; } catch (e) {}
    Lampa.Modal.open({
        title: 'Поддержать проект',
        html: body,
        size: 'medium',
        onBack: function () { try { Lampa.Modal.close(); Lampa.Controller.toggle(ctrl); } catch (e) {} }
    });
}

/* Этап загрузки Lampa. lampainit.js прячет её строку статуса — показываем её сами,
 * чтобы было видно, на чём Lampa ждёт, если загрузка встала. */
var BS_STAGES = {
    'Prepare ready': 'подготовка',
    'Open cache database': 'открываю базу данных',
    'Storage load reserve': 'читаю сохранённые настройки',
    'Mirrors initialization': 'ищу рабочий сервер CUB',
    'Plugins initialization': 'готовлю плагины',
    'Proxy initialization': 'проверяю регион и прокси',
    'Account initialization': 'вход в аккаунт',
    'Plugins, proxy and account initialization': 'готовлю плагины, прокси и аккаунт',   // ядро 3.5.4: один этап вместо трёх
    'Loading plugins': 'загружаю плагины',
    'Loading language': 'загружаю язык'
};
var bsStage = '';

var bsStageTimer = setInterval(function () {
    bsNotyPolish();
    if (window.appready) { clearInterval(bsStageTimer); return; }
    var el = document.querySelector('.lp-status'), st = document.querySelector('.lp-step');
    var raw = el ? el.textContent : '';
    if (raw && raw !== bsStage) bsStage = raw;    // этап — для сообщения «не запустилась»
    if (st || bsLampaOwn) {                                         // Lampa показала свой экран загрузки — дальше только он
        if (!bsLampaOwn) { bsLampaOwn = true; bsHideStatus(); }
        return;
    }
}, 500);

/* Модули, без которых версия функций не годится: упал их start() — версия с GitHub считается плохой (bs_upd_try
 * остаётся, следующий запуск — на модулях пакета, как при «Lampa не поднялась»). Раньше хватало того, что поднялась
 * сама Lampa: например, удалённый bsplayer.js падал в start() на старом ТВ — и такие ТВ жили без функций плеера. */
var BS_START_VITAL = ['BS features', 'BS player', 'BS fix', 'BS sources', 'BS autoupdate'];
function bsStartFailed(fails) {
    window.BS_START_FAILS = fails;
    if (!fails.length) return false;
    console.log('BS start', 'не запустились: ' + fails.join(', '));
    var v = window.BS_REMOTE_VERSION, vital = false;
    for (var i = 0; i < fails.length; i++) if (BS_START_VITAL.indexOf(fails[i]) >= 0) vital = true;
    if (!vital || !v) return false;
    // update.js снимает bs_upd_try, как только Lampa поднялась (раз в 2 с) — ставим и сейчас, и после него
    var keep = function () { try { window.localStorage.setItem('bs_upd_try', v); } catch (e) {} };
    keep();
    setTimeout(keep, 2500);
    return true;
}

/* Соединение с адресом постеров — перед самой загрузкой главной (ядро готово), а не при старте страницы: простаивающее
 * соединение Chromium закрывает через ~10 с, а постеры на ТВ приходят через 7–10 с. Адрес — тот, с которого ядро
 * реально грузит картинки: 1) запомненный запасной bs_img_alt (bsfeatures.js IMG_ALT; пишется ровно тогда, когда зеркало
 * мёртво), 2) при proxy_tmdb (по умолчанию включён) зеркало ядра tmdb_img_mirror, пусто — первое зеркало ядра imagetmdb.com,
 * 3) image.tmdb.org — прокси выключен или запасной №0. Схема — как у ядра (Utils.protocol: на https-странице https, иначе
 * localStorage protocol, по умолчанию https). Без crossorigin: постеры — обычные <img>, анонимное соединение — другой пул.
 * Один раз за запуск, один адрес. */
var bsPreconnected = false;
function bsPreconnect() {
    if (bsPreconnected) return;
    bsPreconnected = true;
    try {
        var ls = window.localStorage, h = '', o, alt = ['image.tmdb.org', 'nl.imagetmdb.com', 'images.weserv.nl'], pr, l;
        var raw = function (k) { var v = ls.getItem(k); return v == null ? '' : String(v).replace(/^"|"$/g, ''); };
        if ((o = JSON.parse(ls.getItem('bs_img_alt') || 'null')) && o.u > Date.now() && alt[o.i]) h = alt[o.i];
        else if (raw('proxy_tmdb') === 'true') h = (raw('tmdb_img_mirror').split('/')[0]) || 'imagetmdb.com';
        else h = alt[0];
        if (!/^[a-z0-9-]+(\.[a-z0-9-]+)*$/i.test(h)) return;
        pr = window.location.protocol === 'https:' ? 'https' : (raw('protocol') || 'https');
        if (pr !== 'http' && pr !== 'https') pr = 'https';
        l = document.createElement('link');
        l.rel = 'preconnect'; l.href = pr + '://' + h;
        document.head.appendChild(l);
    } catch (e) {}
}

var bsReadyTimer = setInterval(function () {
    if (!window.appready || !window.Lampa) return;
    clearInterval(bsReadyTimer);
    try { window.localStorage.removeItem('bs_upd_intr'); } catch (e) {}      // поднялась — счёт прерванных запусков с нуля
    try { bsKeepOursOnCacheClear(Lampa.Storage); } catch (e) {}
    bsPreconnect();
    bsHideStatus();
    var err = document.getElementById('bs-error');
    if (err && err.parentNode) err.parentNode.removeChild(err);
    // Модули — по одному за такт, в прежнем порядке: между ними ТВ рисует первые ряды главной и принимает пульт.
    // Раньше все стартовали одним куском ровно тогда, когда Lampa рисовала главную, — первые секунды листания дёргались.
    var steps = [
        ['BS settings', function () { bsAddSettings(); }],
        ['BS servers', function () { BSSkaz.start(); }],
        ['BS guard', function () { BSGuard.start(); }],
        ['BS features', function () { BSFeatures.start(); }],
        ['BS player', function () { BSPlayer.start(); }],
        ['BS rch', function () { BSRch.start(); }],
        ['BS fix', function () { BSFix.start(); }],
        ['BS sources', function () { BSSources.start(); }],
        ['BS plugins', function () { if (window.BSCandidates) BSCandidates.start(); }],   // «Дополнительные плагины» — только включённые человеком
        ['BS menu', function () { BSMenu.start(); }],
        ['BS continue', function () { BSContinue.start(); }],
        ['BS stream', function () { BSStream.start(); }],                 // «Стрим (как Netflix)»: настройка цвета; вид включает BSStyle
        ['BS style', function () { BSStyle.start(); }],                   // «Стиль главной» (по умолчанию — как в Lampa)
        ['BS chrono', function () { BSChrono.start(); }],                 // «Хронология» на карточке фильма
        ['BS turk', function () { BSTurk.start(); }],                     // «Турецкие сериалы» — свой экран раздела
        ['BS turkru', function () { BSTurkRu.start(); }],                 // свой источник: турецкие сериалы в русской озвучке (ТВ Samsung и Android)
        ['BS watch', function () { BSWatch.start(); }],
        ['BS hub', function () { BSHub.start(); }],
        ['BS telegram', function () { BSTelegram.start(); }],
        ['BS volume', function () { BSVolume.start(); }],
        ['BS tv', function () { BSTv.start(); }],                         // «Телеканалы» — везде (с 2.3.63)
        ['BS season', function () { BSSeason.start(); }],                 // сезонное оформление, снег на «Топ-10», погода на заставке
        ['BS look', function () { BSLook.start(); }],                     // «Как показывать Lampa?» — один раз, выбор вида
        ['BS settings flush', function () { bsFlushSettings(); }],
        ['BS autoupdate', function () { bsStartAutoUpdate(); }]
    ];
    var fails = [];
    (function next(i) {
        if (i >= steps.length) { bsStartFailed(fails); setTimeout(bsAnnounce, 2500); return; }
        try { steps[i][1](); } catch (e) { console.log(steps[i][0], e); fails.push(steps[i][0]); }
        setTimeout(function () { next(i + 1); }, 0);
    })(0);
}, 300);

countdown();
