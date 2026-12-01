/*
 * Панель Samsung Smart Hub: ряд «Lampa» при наведении на значок приложения.
 *
 *  Lampa (Tizen.init) раз в 10 минут собирает ряды (уведомления, «Продолжить», популярное) и через app control 'pick'
 *  отдаёт их службе превью пакета. С 1.7.42 службы превью в пакете нет (см. config.xml, index.html), а запущенная служба
 *  делала себя для ТВ «последним приложением»: в ряду недавних вместо значка Lampa — серая заглушка (ТВ 2022). Поэтому
 *  перехватываем tizen.application.launchAppControl и этот 'pick' не отправляем совсем; в Smart Hub остаются плитки,
 *  присланные раньше. Свои ряды (постеры или широкие кадры, турецкие сериалы) раньше собирались здесь же — с 'off'
 *  навсегда этот код не работал и убран (2.4.x); старые данные его (кадры, турецкие) стираем один раз.
 *
 *  Запуск плиткой, когда Lampa уже работает в фоне. Нажали «Домой» во время фильма — плеер остался открытым; плитка
 *  будит приложение, Lampa (deepLink) открывает карточку под плеером, и на экране снова прежний фильм. Поэтому на
 *  'appcontrol' с данными плитки сначала закрываем плеер. Слушатель ставим при загрузке файла — раньше слушателя Lampa.
 */
var BSHub = (function () {
    function lsGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
    function lsSet(k, v) { try { window.localStorage.setItem(k, v); } catch (e) {} }
    function lsDel(k) { try { window.localStorage.removeItem(k); } catch (e) {} }
    function log(a, b) { try { console.log('BS hub', a, b === undefined ? '' : b); } catch (e) {} }

    // Один раз: данные прежних рядов (кадры TMDB до 300 записей, турецкие сериалы, режим) больше не нужны — место в
    // localStorage на ТВ небольшое.
    if (lsGet('bs_hub_mode_v') !== '3') {
        ['bs_hub_art', 'bs_hub_turk', 'bs_hub_sent', 'bs_hub_mode'].forEach(lsDel);
        lsSet('bs_hub_mode_v', '3');
    }

    (function hookLaunch() {
        try {
            var app = typeof tizen !== 'undefined' && tizen.application, orig = app && app.launchAppControl;
            if (!orig || orig.__bs) return;
            app.launchAppControl = function (ctrl) {
                try {
                    var d = ctrl && ctrl.data && ctrl.data[0];
                    // ряды Lampa для панели — не отправляем: служба превью запустилась бы и стёрла значок Lampa
                    if (ctrl.operation === 'http://tizen.org/appcontrol/operation/pick' && d && d.value && d.value[0] === 'ForegroundApp') { log('ряд панели выключен'); return; }
                } catch (e) { log('hook', e.message); }
                return orig.apply(this, arguments);
            };
            app.launchAppControl.__bs = true;
        } catch (e) {}
    })();

    /* ---------- запуск плиткой, когда Lampa в фоне ---------- */

    function hasPayload() {
        try {
            var rc = tizen.application.getCurrentApplication().getRequestedAppControl();
            var data = (rc && rc.appControl && rc.appControl.data) || [];
            for (var i = 0; i < data.length; i++) if (data[i].key === 'PAYLOAD') return true;
        } catch (e) {}
        return false;
    }
    try {
        if (typeof window.addEventListener === 'function') window.addEventListener('appcontrol', function () {
            try { if (window.Lampa && Lampa.Player && Lampa.Player.opened() && hasPayload()) { log('плитка панели — закрываю плеер'); Lampa.Player.close(); } }
            catch (e) { log('appcontrol', e.message); }
        });
    } catch (e) {}

    // start (loader.js) и push (bscontinue.js после просмотра) остаются: рядов больше не отправляем — им нечего делать.
    function start() {}
    function push() {}

    return { start: start, push: push };
})();
