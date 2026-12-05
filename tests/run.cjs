// Автотесты логики модулей пакета (без телевизора и без сети): node tests/run.cjs
// Запускаются из pack.py перед каждой сборкой.
const fs = require('fs'), vm = require('vm'), path = require('path');
const SRC = path.join(__dirname, '..', 'src');
let pass = 0, fail = 0;
function t(name, cond) { if (cond) pass++; else { fail++; console.log('FAIL', name); } }
// Bot API шлётся POST (параметры в теле): для проверок склеиваем адрес и тело, как раньше было в адресе GET
const tgReq = (u, b) => String(u) + (b ? '?' + b : '');
const dec = s => { try { return decodeURIComponent(s); } catch (e) { return s; } };

function load(file, name, store) {
    store = store || {};
    const ls = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
    const w = { localStorage: ls, appready: false };
    const ctx = { window: w, XMLHttpRequest: Object.assign(function () {}, { prototype: { open() {}, send() {} } }), Node: function () {}, document: { hidden: false, addEventListener() {} },
        navigator: { userAgent: 'test', onLine: true }, location: { reload() {} }, setTimeout: () => 0, setInterval: () => 0, clearTimeout() {}, clearInterval() {},
        console, JSON, Math, Date, Infinity, String, Array, Object, Number, Promise, parseInt, parseFloat, isNaN };
    ctx.XMLHttpRequest.prototype = { open() {}, send() {}, setRequestHeader() {} }; ctx.Node.prototype = { appendChild() {} };
    w.window = w; vm.createContext(ctx);
    vm.runInContext(fs.readFileSync(path.join(SRC, file), 'utf8') + ';this.M=' + name + ';', ctx);
    return { M: ctx.M, store, w, ctx };
}

/* ---- skazauto.js: решения о переключении серверов ---- */
const S = (m, j, l) => m === null ? { ok: 0, loss: 1, median: null, jitter: null, score: Infinity } : { ok: 4, loss: l || 0, median: m, jitter: j || 0, score: m + 2 * (j || 0) + (l || 0) * 1500 };
const res = (d, o) => ({ domains: d, online: o, time: 1 });
const ON = { online3: S(80), online4: S(90), online5: S(85), online7: S(95), onlinecf3: S(120), onlinecf4: S(130), onlinecf5: S(125), onlinecf7: S(140) };
const DEAD_DIRECT = Object.assign({}, ON, { online3: S(null), online4: S(null), online5: S(null), online7: S(null) });
function decide(store, r, mode) { const x = load('skazauto.js', 'BSSkaz', store); return { r: x.M._decide(r, mode), store: x.store }; }
let x;
// сервер ТВ by Skaz (skaz_domain) — настройка самого Skaz: автовыбор его не меняет никогда
x = decide({ skaz_domain: 'skaz.tv' }, res({ 'skaz.tv': S(null), 'skaztv.top': S(60) }, ON), 'fast');
t('серверы: сервер ТВ by Skaz не трогаем — даже если не отвечает', x.store.skaz_domain === 'skaz.tv' && !('bs_srv_pending' in x.store));
x = decide({ skaz_domain: 'skaztv.online' }, res({ 'skaztv.online': S(400), 'skaztv.top': S(60) }, ON), 'full');
t('серверы: сервер ТВ by Skaz не трогаем — даже если другой быстрее', x.store.skaz_domain === 'skaztv.online' && !('bs_srv_pending' in x.store));
{
    const m = load('skazauto.js', 'BSSkaz', { skaz_domain: 'skaztv.online', bs_srv_pending: '{"domain":"skaztv.top"}' });
    m.M.prepare(() => {});
    t('серверы: старый совет перейти на skaztv.top отменяется, сервер ТВ прежний', m.store.skaz_domain === 'skaztv.online' && m.store.bs_srv_pending === '{}');
}
// серверы источников фильмов (skazonline_servers): прямые или через Cloudflare
const SLOW_DIRECT = Object.assign({}, ON, { online3: S(600), online4: S(620), online5: S(610), online7: S(640) });
x = decide({}, res({}, DEAD_DIRECT), 'fast'); t('источники: прямые мертвы до запуска -> Cloudflare', x.store.skazonline_servers === 'true');
x = decide({}, res({}, SLOW_DIRECT), 'fast'); t('источники: медленные, но живые — до запуска не трогаем', !('skazonline_servers' in x.store));
x = decide({}, res({}, SLOW_DIRECT), 'full'); t('источники: заметно медленнее -> со следующего запуска', JSON.parse(x.store.bs_srv_pending).family === 'cf' && !('skazonline_servers' in x.store));
x = decide({ bs_srv_manual: String(Date.now()) }, res({}, SLOW_DIRECT), 'full'); t('источники: выбраны вручную — советы «быстрее» не перебивают', !x.store.bs_srv_pending);
x = decide({ bs_srv_set: 'cf' }, res({}, SLOW_DIRECT), 'full'); t('источники: переключили в настройках Skaz — это ручной выбор, советы не перебивают', !JSON.parse(x.store.bs_srv_pending || '{}').family && !!x.store.bs_srv_manual);
x = decide({ bs_srv_set: 'cf' }, res({}, DEAD_DIRECT), 'fast'); t('источники: переключили в Skaz на мёртвые — всё равно спасаем', x.store.skazonline_servers === 'true');
x = decide({ bs_srv_set: 'direct' }, res({}, SLOW_DIRECT), 'full'); t('источники: сами не переключали — совет как обычно', JSON.parse(x.store.bs_srv_pending).family === 'cf');
x = decide({}, res({}, Object.assign({}, ON, { onlinecf3: S(70), onlinecf4: S(75) })), 'full'); t('источники: малая разница — не прыгаем', !x.store.bs_srv_pending && !('skazonline_servers' in x.store));
const ALL_DEAD = {}; Object.keys(ON).forEach(k => { ALL_DEAD[k] = S(null); });
x = decide({}, res({}, ALL_DEAD), 'full'); t('источники: все мертвы — ничего не меняем', !('skazonline_servers' in x.store));
function decide2(store, r) { const m = load('skazauto.js', 'BSSkaz', store); const r1 = m.M._decide(r, 'full'), r2 = m.M._decide(r, 'full'); return { r1, r2, store: m.store }; }
const LOSSY_DIRECT = Object.assign({}, ON, { online3: S(100, 0, 0.75), online4: S(100, 0, 0.75), online5: S(100, 0, 0.75), online7: S(100, 0, 0.75) });
let x2 = decide2({}, res({}, LOSSY_DIRECT));
t('источники: потери 75% — первый замер только подозрение', x2.r1 === false);
t('источники: потери 75% два замера подряд -> Cloudflare + перезапуск', x2.r2 === true && x2.store.skazonline_servers === 'true');
x2 = decide2({}, res({}, DEAD_DIRECT)); t('источники: прямые мертвы два замера -> Cloudflare', x2.store.skazonline_servers === 'true' && x2.r2 === true);
{   /* skazauto: серверы Skaz меряем только тем, кто источниками Skaz пользуется (bs_srv_lastuse) */
    const now = Date.now(), live = sc => ({ ok: 4, loss: 0, score: sc, median: sc, jitter: 0 });
    const stats = (sc, t) => JSON.stringify({ time: t, online: { online3: live(sc), online4: live(sc), online5: live(sc), online7: live(sc) } });
    let m = load('skazauto.js', 'BSSkaz', {});
    let opened = 0; m.w.XMLHttpRequest = undefined;
    t('серверы: Skaz не пользуются — фонового замера нет', m.M._used() === false && m.M._dueWatch(now) === false);
    let called = false; m.M.prepare(() => { called = true; });
    t('серверы: Skaz не пользуются — до запуска Lampa не меряем, старт сразу', called === true);
    m = load('skazauto.js', 'BSSkaz', { bs_srv_lastuse: String(now - 8 * 86400000) });
    t('серверы: пользовались больше недели назад — тоже не меряем', m.M._used() === false && m.M._dueWatch(now) === false);
    m = load('skazauto.js', 'BSSkaz', { bs_srv_lastuse: String(now - 3600000) });
    t('серверы: пользуется, замеров ещё не было — меряем', m.M._used() === true && m.M._dueWatch(now) === true);
    m = load('skazauto.js', 'BSSkaz', { bs_srv_lastuse: String(now - 3600000), bs_srv_stats: stats(900, now - 16 * 60000) });
    t('серверы: пользуется, прошлый замер не чистый и старше 15 мин — меряем', m.M._cleanLast() === false && m.M._dueWatch(now) === true);
    m = load('skazauto.js', 'BSSkaz', { bs_srv_lastuse: String(now - 3600000), bs_srv_stats: stats(120, now - 20 * 60000) });
    t('серверы: прошлый замер чистый — следующий не раньше 30 мин', m.M._cleanLast() === true && m.M._dueWatch(now) === false && m.M._dueWatch(now + 11 * 60000) === true);
    m = load('skazauto.js', 'BSSkaz', { bs_srv_lastuse: String(now - 3600000), bs_srv_auto: 'false' });
    t('серверы: автовыбор выключен — не меряем', m.M._dueWatch(now) === false);
}
{   /* bsplayer: кнопки панели плеера — каждый выбирает, какие показывать */
    const store = {};
    const P = load('bsplayer.js', 'BSPlayer', store);
    t('кнопки плеера: по умолчанию «Сон», «День», «Ночь» — в шестерёнке, кнопки Lampa на панели', P.M._hiddenBtns().join() === 'sleep,day,night' && P.M._panelCss([]) === '');
    store.bs_pbtn_hide = '[]';
    t('кнопки плеера: спрятали «Сон» — прячется только он', P.M._togglePanelBtn('sleep') === true && JSON.parse(store.bs_pbtn_hide).join() === 'sleep' && P.M._panelCss(['sleep']) === '.player-panel .bs-btn-sleep{display:none!important}');
    t('кнопки плеера: ещё раз — снова показан', P.M._togglePanelBtn('sleep') === false && JSON.parse(store.bs_pbtn_hide).indexOf('sleep') < 0);
    P.ctx.Lampa = { Player: { opened: () => true } };
    const gear = { items: [{ method: 'size' }, { method: 'speed' }, { method: 'share' }] };
    {   // экран ошибки по-человечески и стрелки ▲▼ панели IPTV
        const e1 = P.M._errorText('details [manifestLoadError] fatal [true]', true), e2 = P.M._errorText('details [bufferAppendError] fatal [true]', false),
            e3 = P.M._errorText('code [4] details [x]', false), e4 = P.M._errorText('Не удалось декодировать видео', false);
        t('ошибка видео: канал не отвечает — по-русски и что нажать', e1.main === 'Канал сейчас не показывает' && /▲ ▼/.test(e1.hint));
        t('ошибка видео: не декодируется — другой плеер; не загрузилось — другой источник', /не открывается/.test(e2.main) && /плеер/.test(e2.hint) && e3.main === 'Видео не загрузилось' && /не открывается/.test(e4.main));
        const svg = { className: { baseVal: '' }, parentNode: { className: 'player-panel-iptv__arrow-down', parentNode: null } };
        t('стрелки IPTV: ▼ под svg узнаём, ▲ тоже, чужое — нет', P.M._iptvArrowDir(svg) === 1 &&
            P.M._iptvArrowDir({ className: 'player-panel-iptv__arrow-up' }) === -1 && P.M._iptvArrowDir({ className: 'x', parentNode: null }) === 0);
    }
    t('шестерёнка: меню настроек плеера узнаём, чужие списки — нет',P.M._isGearMenu(gear) === true && P.M._isGearMenu({ items: [{ title: 'x' }] }) === false);
    const gi = P.M._gearItems().map(i => i.bs || '#').join();
    t('шестерёнка: «Сон», «День», «Ночь» и выбор кнопок панели', gi === '#,sleep,day,night,btns');
    t('кнопки плеера: кнопки Lampa тоже (качество, картинка в картинке)', /player-panel__quality/.test(P.M._panelCss(['quality'])) && /player-panel__pip/.test(P.M._panelCss(['pip'])) && !/settings/.test(P.M._panelCss(['quality', 'pip', 'tracks', 'subs', 'flow', 'volume', 'fullscreen', 'sleep', 'day', 'night'])));
}
{   /* bsplayer: дорожку, которую hls.js не разбирает (AC3 под видом AAC), — назад на прежнюю */
    const P = load('bsplayer.js', 'BSPlayer', {});
    const notes = []; P.w.Lampa = undefined;
    const h = { audioTrack: 0, audioTracks: [{ name: '01. Оригинал' }, { name: '02' }, { name: '05. Дубляж (RUS) AC3' }] };
    const g = P.M._audioGuard;
    g(h, 'hlsFragBuffered', { frag: { type: 'audio' } });                       // дорожка 0 играет
    h.audioTrack = 2; g(h, 'hlsAudioTrackSwitching', { id: 2 });               // человек выбрал AC3
    const bad = { details: 'fragParsingError', frag: { type: 'audio' }, fatal: false };
    g(h, 'hlsError', bad);
    t('дорожка: одна ошибка разбора — ещё ждём', h.audioTrack === 2);
    g(h, 'hlsError', bad);
    t('дорожка: две ошибки разбора подряд — вернули прежнюю, которая играла', h.audioTrack === 0);
    const h2 = { audioTrack: 1, audioTracks: [{}, {}] };
    g(h2, 'hlsError', bad); g(h2, 'hlsError', bad);
    t('дорожка: рабочей ещё не было — не трогаем', h2.audioTrack === 1);
    const h3 = { audioTrack: 0, audioTracks: [{}, {}] };
    g(h3, 'hlsFragBuffered', { frag: { type: 'audio' } }); h3.audioTrack = 1; g(h3, 'hlsAudioTrackSwitching', { id: 1 });
    g(h3, 'hlsError', { details: 'fragLoadError', frag: { type: 'audio' } }); g(h3, 'hlsError', { details: 'fragParsingError', frag: { type: 'main' } });
    t('дорожка: другие ошибки и ошибки видео — не повод менять звук', h3.audioTrack === 1);
}
const st = load('skazauto.js', 'BSSkaz').M._stats([100, 140, 100], 4); t('серверы: медиана/джиттер/потери', st.median === 100 && st.jitter === 40 && st.loss === 0.25);
{   /* L2: смена сервера Skaz — перезапуск Lampa не посреди поиска под заставкой и не на экране источника */
    const K = load('skazauto.js', 'BSSkaz'), q = []; let reloads = 0, veil = true, comp = 'full';
    K.ctx.setTimeout = f => { q.push(f); return q.length; }; K.ctx.location = { reload() { reloads++; } };
    K.ctx.Lampa = { Player: { opened: () => false }, Activity: { active: () => ({ component: comp }) } };
    K.w.BSSources = { _veil: () => (veil ? {} : null), _compOwner: c => (c === 'lampac_z' ? 'z01' : '') }; K.ctx.BSSources = K.w.BSSources;
    K.M._reloadWhenFree('test', 1000);
    q.shift()();
    t('L2: заставка на экране — Lampa не перезапускаем, ждём', reloads === 0 && q.length === 1);
    veil = false; comp = 'lampac_z'; q.shift()();
    t('L2: экран онлайн-источника — тоже ждём', reloads === 0 && q.length === 1);
    comp = 'full'; q.shift()();
    t('L2: человек свободен — перезапуск', reloads === 1 && K.store.bs_srv_reload_at);
}
{   /* уведомления: имена источников с чужих серверов — экранируем один раз (toast, quiet в bsfix/bscontinue, noty в bssources) */
    const shown = [], Noty = { show: t => shown.push(t) };
    const K = load('skazauto.js', 'BSSkaz'); K.w.appready = true; K.w.Lampa = { Noty }; K.ctx.Lampa = K.w.Lampa;
    K.M.toast('«<img src=x onerror=alert(1)>» & Co');
    t('toast: HTML в тексте экранирован', shown[0] === '«&lt;img src=x onerror=alert(1)&gt;» &amp; Co');
    const F = fixCtx(); F.ctx.window.BSSkaz = K.M; F.ctx.BSSkaz = K.M; shown.length = 0;
    const fc = fakeComp(F, ['b']); F.env.bal = '<b>&</b>'; fc.getFileUrl({ url: 'http://x', episode: 1 }, () => {});
    F.M.autoNext();
    t('quiet (bsfix): через toast экранирован один раз', shown.some(s => s.indexOf('&lt;b&gt;&amp;&lt;/b&gt;') >= 0) && !shown.some(s => s.indexOf('&amp;lt;') >= 0));
}

/* ---- bsplayer.js: метки и главы ---- */
const P = load('bsplayer.js', 'BSPlayer').M;
const J = o => JSON.stringify(o);
t('метки: за концом файла отбрасываются', J(P._toLampa([{ kind: 'intro', start: 0, end: 99 }, { kind: 'credits', start: 3227, end: 3300 }], 635).skip) === J([{ start: 0, end: 99, kind: 'intro' }]));
t('метки: перекрывающая конец обрезается', J(P._toLampa([{ kind: 'credits', start: 600, end: 700 }], 635).skip) === J([{ start: 600, end: 635, kind: 'credits' }]));
t('метки: реклама отдельно', P._toLampa([{ kind: 'ad', start: 0, end: 20 }, { kind: 'recap', start: 20, end: 80 }], 3000).ad.length === 1);
t('метки: мусор не проходит', (r => !r.skip.length && !r.ad.length)(P._toLampa([{ kind: 'intro', start: -5, end: 10 }, { kind: 'intro', start: 50, end: 50 }, { kind: 'x' }], 3000)));
t('метки: непроверенные при автопропуске не берём (перематывали фильм)', (r => r.skip.length === 1 && r.skip[0].start === 3509 && r.dropped === 1)(P._toLampa([{ kind: 'intro', start: 338, end: 398, trusted: false }, { kind: 'credits', start: 3509, end: 3558, trusted: true }], 3558)));
t('главы: сортировка и пустые названия', J(P._parseChapters([{ start_sec: 120, title: ' B ' }, { start_sec: 0, title: 'A' }, { start_sec: 5, title: '' }]).map(c => c.title)) === J(['A', 'B']));

t('главы: HTML в названии не выполняется', J(P._parseChapters([{ start_sec: 1, title: '<img src=x onerror=alert(1)>', description: '"x"&' }])) === J([{ start: 1, title: '&lt;img src=x onerror=alert(1)&gt;', descr: '&quot;x&quot;&amp;' }]));

/* ---- bsfeatures.js: метка кэша для плагинов ---- */
const F = load('bsfeatures.js', 'BSFeatures').M;
t('кэш: плагин byskaz получает метку', /_bs=\d+$/.test(F._freshUrl('http://lampa.byskaz.ru/plugins/p.js?v=3')));
t('кэш: саму Lampa не трогаем', F._freshUrl('http://lampa.byskaz.ru/lampa-main/app.min.js?v1') === '');
t('кэш: чужие хосты не трогаем', F._freshUrl('https://cub.best/plugin/x.js') === '');
t('кэш: метка ставится до #, а не во фрагмент', /\?_bs=[\d-]+#h$/.test(F._freshUrl('http://lampa.byskaz.ru/plugins/p.js#h')));

{
    // «Сон»: кнопка по кругу и выключение ТВ через сетевой пульт
    const store = {}, sent = [];
    let sock;
    function WS(url) { sock = this; this.url = url; this.send = d => sent.push(JSON.parse(d)); this.close = () => {}; }
    const w = { localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } } };
    const ctx = { window: w, XMLHttpRequest: Object.assign(function () {}, { prototype: { open() {}, send() {} } }), Node: function () {}, document: {}, console: { log() {} }, WebSocket: WS, btoa: x => Buffer.from(x).toString('base64'),
        setTimeout, clearTimeout, setInterval, clearInterval, Date, Math, JSON, Lampa: { Noty: { show() {} } } };
    ctx.XMLHttpRequest.prototype = { open() {} }; ctx.Node.prototype = { appendChild() {} }; w.window = w; vm.createContext(ctx);
    vm.runInContext(fs.readFileSync(path.join(SRC, 'bsfeatures.js'), 'utf8') + ';this.M=BSFeatures;', ctx);
    const SF = ctx.M;
    SF._sleepNext(); t('сон: первое нажатие — после серии/фильма', SF._sleepMode() === 'episode');
    SF._sleepNext(); t('сон: второе — 30 мин', SF._sleepMode() === 'timer' && /30/.test(SF._sleepLabel()));
    SF._sleepNext(); SF._sleepNext(); t('сон: четвёртое — 90 мин', SF._sleepMode() === 'timer' && /90/.test(SF._sleepLabel()));
    SF._sleepNext(); t('сон: по кругу — выключен', SF._sleepMode() === '0');
}
{
    // перехваты XMLHttpRequest.open и appendChild: один раз, и наша часть не ломает сам вызов
    const opened = [], appended = [];
    const w = { localStorage: { getItem: () => null, setItem() {} } };
    const ctx = { window: w, XMLHttpRequest: function () {}, Node: function () {}, document: {}, console: { log() {} }, setTimeout, clearTimeout, setInterval, clearInterval, Date, Math, JSON, Lampa: {} };
    ctx.XMLHttpRequest.prototype = { open(m, u) { opened.push(u); } }; ctx.Node.prototype = { appendChild(n) { appended.push(n); return n; } }; w.window = w; vm.createContext(ctx);
    const code = fs.readFileSync(path.join(SRC, 'bsfeatures.js'), 'utf8') + ';this.M=BSFeatures;';
    vm.runInContext(code, ctx); const open1 = ctx.XMLHttpRequest.prototype.open, ac1 = ctx.Node.prototype.appendChild;
    vm.runInContext(code, ctx);
    t('перехваты сети: файл загружен второй раз — не оборачиваем повторно', ctx.XMLHttpRequest.prototype.open === open1 && ctx.Node.prototype.appendChild === ac1 && open1.__bs);
    new ctx.XMLHttpRequest().open('GET', 'http://x/personal1.lampa?x=1');
    t('перехваты сети: без «Без рекламы» адрес personal1 подменяется, как раньше', opened[0] === 'http://x/bs-ads-on.lampa?x=1');
    const bad = { tagName: 'SCRIPT', src: 'x', getAttribute() { throw new Error('boom'); } };
    let res = null; try { res = ctx.Node.prototype.appendChild.call({}, bad); } catch (e) { res = 'throw'; }
    t('перехваты сети: ошибка в нашей части — appendChild всё равно выполнен', res === bad && appended[0] === bad);
}

{
    // громкость: память по карточке, ночной предел
    const store = {};
    const w = { localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } } };
    const ctx = { window: w, console: { log() {} }, setTimeout, clearTimeout, setInterval, clearInterval, Date, Math, JSON, Object, Lampa: {} };
    w.window = w; vm.createContext(ctx);
    vm.runInContext(fs.readFileSync(path.join(SRC, 'bsvolume.js'), 'utf8') + ';this.M=BSVolume;', ctx);
    const V = ctx.M;
    t('громкость: запомненная ставится', V._target(11, 18, 0).vol === 18);
    t('громкость: та же — не трогать', V._target(11, 11, 0) === null);
    t('громкость: не запоминали — не трогать', V._target(11, -1, 0) === null);
    t('громкость: ночью не громче предела', (r => r.vol === 15 && r.why === 'night')(V._target(11, 30, 15)));
    t('громкость: ночью тише предела — не трогать', V._target(11, -1, 15) === null);
    store.bs_vol_memory = 'false';
    t('громкость: память выключена — не ставить', V._target(11, 18, 0) === null);
    store.bs_vol_night = '20';
    t('громкость: ночь — 23:30 да, 12:00 нет', V._nightCap(new Date(2026, 9, 13, 23, 30)) === 20 && V._nightCap(new Date(2026, 9, 13, 12, 0)) === 0);
    t('громкость: сериал и фильм — разные ключи', V._cardKey({ card: { id: 5, name: 'X' } }) === 'tv:5' && V._cardKey({ movie: { id: 5, title: 'X' } }) === 'movie:5');
}

{
    // люди по каналу ТВ: запись кусками, старая версия не затирает новую
    const store = {};
    const ctx = { window: {}, console: { log() {} }, Date, Math, JSON, String, Object, Array, parseInt, setTimeout: () => 0, setInterval: () => 0, XMLHttpRequest: function () { this.open = () => {}; this.send = () => {}; this.setRequestHeader = () => {}; } };
    ctx.window = ctx; ctx.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
    vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(SRC, 'bstg.js'), 'utf8') + ';this.M=BSTelegram;', ctx);
    const U = ctx.M, rec = JSON.stringify({ name: 'Аня', want: [{ id: 5, tv: true, name: 'X'.repeat(1500) }], rev: 200 });
    const parts = [rec.slice(0, 900), rec.slice(900)];
    U._onUserPart({ t: 'u', id: '77', rev: 200, i: 1, n: 2, d: parts[1] });
    t('люди по каналу: пока не все куски — не записываем', !store.bs_tg_users);
    U._onUserPart({ t: 'u', id: '77', rev: 200, i: 0, n: 2, d: parts[0] });
    t('люди по каналу: куски собраны в запись', JSON.parse(store.bs_tg_users)['77'].name === 'Аня');
    U._onUserPart({ t: 'u', id: '77', rev: 100, i: 0, n: 1, d: JSON.stringify({ name: 'старое', rev: 100 }) });
    t('люди по каналу: старая версия новую не затирает', JSON.parse(store.bs_tg_users)['77'].name === 'Аня');
    // память бота не растёт без конца: данные TMDB о сериалах и отметки чужих чатов
    for (let i = 0; i < 150; i++) U._tvPut(i, { id: i, at: 1000 + i });
    const tc = U._tvCache();
    t('бот: данные TMDB в памяти — не больше 100, выкинуты самые старые', Object.keys(tc).length === 100 && !tc[0] && !!tc[149] && !!tc[50]);
    for (let i = 0; i < 260; i++) U._strangerOnce('c' + i);
    const sa = U._strangerAt(); Object.keys(sa).forEach(k => { sa[k] -= 11 * 60000; });
    for (let i = 0; i < 210; i++) U._strangerOnce('d' + i);
    t('бот: отметки чужих чатов старше 10 минут убираются', Object.keys(sa).filter(k => k[0] === 'c').length === 0 && Object.keys(sa).length < 260 + 210);
}

{
    // Gemini: ключ человека — во всех запросах цепочки моделей, даже когда ответ приходит позже
    const store = { bs_tg_chat: '1', bs_gemini_keys: JSON.stringify({ '2': 'GUESTKEY' }), bs_gemini_key: 'OWNERKEY', bs_tg_users: JSON.stringify({ '2': { name: 'Аня' } }) };
    const sent = [], pending = [];
    function X() { const x = this; x.h = {}; x.open = (m, u) => { x.u = u; }; x.setRequestHeader = (k, v) => { x.h[k] = v; }; x.send = () => { sent.push(x); pending.push(x); }; }
    const ctx = { window: {}, console: { log() {} }, Date, Math, JSON, String, Object, Array, parseInt, setTimeout: () => 0, setInterval: () => 0, XMLHttpRequest: X };
    ctx.window = ctx; ctx.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
    vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(SRC, 'bstg.js'), 'utf8') + ';this.M=BSTelegram;', ctx);
    const G = ctx.M;
    G._as('2', () => G._geminiRun([{ text: 'x' }], () => {}, () => {}));
    let m = pending.shift();                                        // список моделей
    m.status = 200; m.responseText = JSON.stringify({ models: [{ name: 'models/gemini-2.5-flash', supportedGenerationMethods: ['generateContent'] }, { name: 'models/gemini-2.5-flash-lite', supportedGenerationMethods: ['generateContent'] }] }); m.onload();
    let a = pending.shift(); a.status = 503; a.responseText = '{"error":{"message":"high demand"}}'; a.onload();   // ответ — уже вне контекста человека
    const b2 = pending.shift();
    t('Gemini: вторая модель — тоже с ключом человека, не владельца', a.h['x-goog-api-key'] === 'GUESTKEY' && b2 && b2.h['x-goog-api-key'] === 'GUESTKEY');
}

{
    const ctx = { window: {}, console: { log() {} }, Date, Math, JSON, String, Object, Array, parseInt, setTimeout: () => 0, setInterval: () => 0 };
    ctx.window = ctx; vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(SRC, 'bstg.js'), 'utf8') + ';this.M=BSTelegram;', ctx);
    const A = ctx.M, gm = text => ({ candidates: [{ content: { parts: [{ text }] } }] });
    const many = A._fromGeminiList(gm('{"sure":false,"items":[{"title":"Интерстеллар","original_title":"Interstellar","year":2014,"type":"movie"},{"title":"Гравитация","original_title":"Gravity","year":2013}]}'));
    t('ИИ: «про космос» — несколько фильмов', many && many.items.length === 2 && many.items[0].query === 'Interstellar 2014' && !many.sure);
    const one = A._fromGeminiList(gm('{"sure":true,"items":[{"title":"Марсианин","original_title":"The Martian","year":2015}]}'));
    t('ИИ: конкретный фильм — один, уверенно', one.items.length === 1 && one.sure);
    t('ИИ: старый ответ одним объектом тоже понимаем', A._fromGeminiList(gm('{"title":"Солдаты","original_title":"Солдаты","year":2004}')).items[0].query === 'Солдаты 2004');
    t('ИИ: пусто — null', A._fromGeminiList(gm('{"items":[]}')) === null);
    t('ИИ: Flash — без долгого обдумывания, 2.0 и Pro — как есть', JSON.parse(A._geminiBody([], 'gemini-2.5-flash')).generationConfig.thinkingConfig.thinkingBudget === 0 &&
        !JSON.parse(A._geminiBody([], 'gemini-2.0-flash')).generationConfig.thinkingConfig && !JSON.parse(A._geminiBody([], 'gemini-2.5-pro')).generationConfig.thinkingConfig &&
        !JSON.parse(A._geminiBody([], 'gemini-2.5-flash', true)).generationConfig.thinkingConfig);
}

{
    // «Подписаться» на ТВ: людей несколько — выбрать, кому; подписка и подтверждение — выбранному
    const store = { bs_tg_chat: '1', bs_tg_token: '123:abc', bs_tg_users: JSON.stringify({ '2': { name: 'Аня', subs: [], want: [] } }) };
    const urls = []; let sel = null;
    function X() { this.open = (m, u) => { this.u = u; }; this.send = b => urls.push(tgReq(this.u, b)); this.setRequestHeader = () => {}; }
    const ctx = { window: {}, console: { log() {} }, Date, Math, JSON, String, Object, Array, parseInt, setTimeout: () => 0, setInterval: () => 0, XMLHttpRequest: X,
        Lampa: { Select: { show: o => { sel = o; } }, Controller: { enabled: () => ({ name: 'full' }), toggle() {} }, Noty: { show() {} } } };
    ctx.window = ctx; ctx.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
    vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(SRC, 'bstg.js'), 'utf8') + ';this.M=BSTelegram;', ctx);
    let ownerCalled = false;
    ctx.M._tvSubscribe({ id: 99, name: 'Солдаты', first_air_date: '2004' }, () => { ownerCalled = true; });
    t('подписка на ТВ: людей несколько — «Кому подписка?» с владельцем и Мухибой', sel && sel.items.length === 2 && sel.items[1].title === 'Аня');
    sel.onSelect(sel.items[1]);
    const g = JSON.parse(store.bs_tg_users)['2'];
    t('подписка на ТВ: выбрали Аню — в её подписках, не у владельца, подтверждение в её чат',
        !ownerCalled && g.subs.length === 1 && g.subs[0].id === 99 && !store.bs_subs && urls.some(u => /sendMessage\?chat_id=2&/.test(u)) && !urls.some(u => /sendMessage\?chat_id=1&/.test(u)));
}

{
    const ctx = { window: {}, console: { log() {} }, Date, Math, JSON, String, Object, Array, parseInt, setTimeout: () => 0, setInterval: () => 0 };
    ctx.window = ctx; vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(SRC, 'bstg.js'), 'utf8') + ';this.M=BSTelegram;', ctx);
    const O = ctx.M._ongoing;
    t('кнопка подписки в плеере: идущий сериал — да, завершённый — нет', O({ status: 'Returning Series' }) && O({ status: 'Ended', next_episode_to_air: { air_date: '2026-11-01' } }) && !O({ status: 'Ended' }) && !O({ status: 'Canceled' }) && !O(null));
}

{
    const ctx = { window: {}, console: { log() {} }, Date, Math, JSON, String, Object, Array, parseInt, setTimeout: () => 0, setInterval: () => 0 };
    ctx.window = ctx; vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(SRC, 'bstg.js'), 'utf8') + ';this.M=BSTelegram;', ctx);
    const K = ctx.M;
    t('ИИ: ключ узнаём по началу — Groq, OpenRouter, Gemini', K._keyKind('gsk_abc') === 'groq' && K._keyKind('sk-or-v1-abc') === 'openrouter' && K._keyKind('AQ.Ab8') === 'gemini' && K._keyKind('AIzaSy') === 'gemini');
    const ids = ['whisper-large-v3', 'llama-3.3-70b-versatile', 'meta-llama/llama-4-scout-17b-16e-instruct', 'openai/gpt-oss-120b', 'meta-llama/llama-guard-4-12b', 'qwen/qwen3-32b'];
    t('ИИ Groq: картинка — только «зрячие» модели', K._groqPick(ids, true).join() === 'meta-llama/llama-4-scout-17b-16e-instruct');
    t('ИИ Groq: текст — сильные первыми, без whisper и guard', K._groqPick(ids, false).join() === 'llama-3.3-70b-versatile,openai/gpt-oss-120b,meta-llama/llama-4-scout-17b-16e-instruct');
    const oc = K._oaContent([{ text: 'что это' }, { inline_data: { mime_type: 'image/jpeg', data: 'AAA' } }]);
    t('ИИ: картинка в формате OpenAI', oc[0].type === 'text' && oc[1].image_url.url === 'data:image/jpeg;base64,AAA');
}

{
    const ctx = { window: {}, console: { log() {} }, Date, Math, JSON, String, Object, Array, parseInt, setTimeout: () => 0, setInterval: () => 0 };
    ctx.window = ctx; vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(SRC, 'bstg.js'), 'utf8') + ';this.M=BSTelegram;', ctx);
    const V = ctx.M._verNum;
    t('версии ТВ: 1.7.32 новее 1.7.29 и 1.7.30-debug, 1.8.0 новее 1.7.99', V('1.7.32') > V('1.7.29') && V('1.7.32') > V('1.7.30-debug') && V('1.8.0') > V('1.7.99') && V('') === 0);
}

{
    const ctx = { window: {}, console: { log() {} }, Date, Math, JSON, String, Object, Array, parseInt, setTimeout: () => 0, setInterval: () => 0 };
    ctx.window = ctx; vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(SRC, 'bstg.js'), 'utf8') + ';this.M=BSTelegram;', ctx);
    const S = ctx.M;
    t('запись: время 2:18:01 и 4:05', S._clock(8281) === '2:18:01' && S._clock(245) === '4:05');
    t('запись: подпись — фильм, год, серия, момент, ТВ', S._shotCaption({ card_title: 'Преемник: зов предков', card_year: '2025', season: 2, episode: 3, start_point: 8281 }, 'Гостиная')
        .indexOf('🎬 Запись из «Преемник: зов предков» (2025) — 2 сезон, 3 серия (с 2:18:01)\nЗаписано на ТВ «Гостиная»') === 0);
    t('запись: фильм без серии и года', S._shotCaption({ card_title: 'Марсианин', card_year: '----' }, 'ТВ').indexOf('🎬 Запись из «Марсианин»\n') === 0);
}

/* ---- bsrch.js: источники с RCH не висят бесконечно ---- */
function rchEnv() {
    let now = 0, timers = [], tid = 0;
    const clock = {
        set: (fn, ms) => { timers.push({ id: ++tid, at: now + (ms || 0), fn }); return tid; },
        clear: id => { timers = timers.filter(x => x.id !== id); },
        run: ms => { const end = now + ms; for (;;) { timers.sort((a, b) => a.at - b.at); const x = timers[0]; if (!x || x.at > end) break; timers.shift(); now = x.at; x.fn(); } now = end; }
    };
    const notes = [], comp = { calls: [], doesNotAnswer(e) { this.calls.push(e); }, uiDraw() {}, request() {} };
    const loading = { on: false };
    const w = {};
    const Lampa = {
        Noty: { show: t => notes.push(t) },
        Activity: { active: () => ({ activity: { component: comp } }) },
        Loading: { start() { loading.on = true; }, stop() { loading.on = false; } },
        Utils: { putScript() {} }, Storage: { get: () => '' }
    };
    const ctx = { window: w, Lampa, document: { head: { appendChild() {} }, createElement: () => ({}) }, console: { log() {} },
        setTimeout: clock.set, clearTimeout: clock.clear, Date: { now: () => now }, Math, Object, String, Array };
    w.window = w; vm.createContext(ctx);
    vm.runInContext(fs.readFileSync(path.join(SRC, 'bsrch.js'), 'utf8') + ';this.M=BSRch;', ctx);
    // упрощённый NativeWsClient Skaz: сокет, который мы сами «открываем» или «закрываем»
    function C() { this.handlers = {}; this.socket = null; }
    C.prototype.connect = function () { this.socket = { onclose: null, close() {} }; this.connects = (this.connects || 0) + 1; };
    C.prototype.on = function (m, h) { (this.handlers[m] = this.handlers[m] || []).push(h); };
    C.prototype._emit = function (m, a) { (this.handlers[m] || []).forEach(h => h.apply(null, a || [])); };
    C.prototype.close = function () { this.closed = true; };
    w.NativeWsClient = C;
    ctx.M.start();
    const client = () => { const c = new w.NativeWsClient(); w.nwsClient = { h: c }; return c; };
    return { M: ctx.M, w, clock, notes, comp, loading, Lampa, client };
}
let R = rchEnv(), rc = R.client(), ready = 0;
rc.on('RchRegistry', () => ready++); rc.connect(); R.clock.run(900); rc._emit('Connected', ['id']); R.clock.run(200); rc._emit('RchRegistry', ['ip']); R.clock.run(60000);
t('rch: рабочее подключение не трогаем', ready === 1 && R.comp.calls.length === 0 && !rc.closed && R.notes.length === 0);
R = rchEnv(); rc = R.client(); rc.connect(); R.clock.run(8100);
t('rch: нет Connected — одна повторная попытка', rc.connects === 2 && R.comp.calls.length === 0);
R.clock.run(8000);
t('rch: после повтора — ошибка и переход к следующему источнику', R.comp.calls.length === 1 && R.comp.calls[0].timeout === true && rc.closed && R.notes.length === 1);
rc = R.client(); rc.connect(); R.clock.run(4100);
t('rch: сразу после сбоя — короче и без повтора', rc.connects === 1 && R.comp.calls.length === 2);
R = rchEnv(); rc = R.client(); rc.connect(); rc._emit('Connected', ['id']); R.clock.run(8100);
t('rch: сервер не ответил на регистрацию — ошибка', R.comp.calls.length === 1);
R = rchEnv(); rc = R.client(); rc.connect(); R.Lampa.Loading.start(); R.clock.run(20000);
t('rch: при выборе видео снимаем «Загрузку», список не трогаем', R.loading.on === false && R.comp.calls.length === 0 && R.notes.length === 1);
R = rchEnv(); rc = R.client(); rc.connect(); R.comp.uiDraw(); R.clock.run(20000);
t('rch: плагин сам показал итог — нашу ошибку не показываем', R.comp.calls.length === 0);
R = rchEnv(); rc = R.client(); rc.connect(); R.client(); R.clock.run(20000);
t('rch: брошенный ради другого источника сокет молчит', R.comp.calls.length === 0 && R.notes.length === 0);
R = rchEnv(); rc = R.client(); rc.connect(); rc._emit('Connected', ['id']); rc.socket.onclose(); R.clock.run(1);
t('rch: обрыв до регистрации — ошибка без ожидания таймера', R.comp.calls.length === 1);
R = rchEnv(); rc = R.client(); rc.connect(); rc._emit('Connected', ['id']); rc._emit('RchRegistry', ['ip']); R.clock.run(1000);
rc.connect(); R.clock.run(20000);
t('rch: тот же клиент подключается снова (следующий фильм) и зависает — сторож снова срабатывает', R.comp.calls.length === 1);
R = rchEnv(); rc = R.client(); rc.connect(); rc._emit('Connected', ['id']); rc._emit('RchRegistry', ['ip']);
R.Lampa.Player = { opened: () => true }; rc.connect(); R.clock.run(20000);
t('rch: переподключение во время видео — не трогаем (источник посреди фильма не меняем)', R.comp.calls.length === 0);
// M8: плагин заменил Loading.start своей функцией — после перепроверки «Загрузку» снова видим
R = rchEnv(); R.Lampa.Loading.start = function () { R.loading.on = true; }; R.M._recheck();
rc = R.client(); rc.connect(); R.Lampa.Loading.start(); R.clock.run(20000);
t('rch M8: Loading.start заменён плагином — перехват снова наш, «Загрузку» снимаем', R.Lampa.Loading.start.__bsRch === true && R.loading.on === false && R.comp.calls.length === 0);
// M8: глобальное `function NativeWsClient` заменило перехват присвоения — клиент оборачиваем при загрузке
{
    R = rchEnv();
    function C2() { this.socket = null; this.handlers = {}; }
    C2.prototype.connect = function () { this.socket = { onclose: null, close() {} }; this.connects = (this.connects || 0) + 1; };
    C2.prototype._emit = function () {}; C2.prototype.close = function () { this.closed = true; };
    Object.defineProperty(R.w, 'NativeWsClient', { value: C2, writable: true, configurable: true });
    let ok = null; R.M._loadClient(v => { ok = v; });
    const c2 = new C2(); R.w.nwsClient = { h: c2 }; c2.connect(); R.clock.run(20000);
    t('rch M8: клиент без перехвата присвоения — обёрнут в loadClient, зависшее подключение не вечно', ok === true && C2.__bs === true && R.comp.calls.length === 1);
}

/* ---- bsfix.js: качество объектом не роняет плагин Skaz ---- */
const X = load('bsfix.js', 'BSFix').M;
t('качество: объект -> адрес, мусор выкинут', J(X._normQuality({ '1080p': { url: 'u1' }, '720p': 'u2', bad: { label: 'x' }, n: null })) === J({ '1080p': 'u1', '720p': 'u2' }));
const fc = { setDefaultQuality(d) { for (const q in d.quality) d.quality[q].indexOf(' or '); this.ok = true; } };
X._patch(fc); const fd = { url: { url: 'u1' }, quality: { '1080p': { url: 'u1' } } }; fc.setDefaultQuality(fd);
t('качество: обёртка setDefaultQuality', fc.ok === true && fd.url === 'u1' && fd.quality['1080p'] === 'u1');

t('ссылка: следующий сервер Skaz', X._otherServer('http://online3.skaz.tv/lite/rezka/movie?s=12') === 'http://online4.skaz.tv/lite/rezka/movie?s=12' && X._otherServer('http://onlinecf7.skaz.tv/x') === 'http://onlinecf3.skaz.tv/x' && X._otherServer('https://cdn.example/x') === '');
t('журнал: почта и токены скрыты', X._mask('a?account_email=me%40x.uz&uid=abc&s=1 {"token":"eyJ"}') === 'a?account_email=…&uid=…&s=1 {"token":"…"}');
const gc = { urls: [], setDefaultQuality() {}, getFileUrl(f, call) { this.urls.push(f.url); call(f.url.indexOf('online4') > 0 ? { url: 'v' } : false, {}); } };
X._patch(gc); let got; gc.getFileUrl({ url: 'http://online3.skaz.tv/lite/rezka/movie?e=16' }, j => { got = j; });
t('ссылка: нет ответа -> один повтор через другой сервер', gc.urls.length === 2 && /online4/.test(gc.urls[1]) && got && got.url === 'v');
const gd = { urls: [], setDefaultQuality() {}, getFileUrl(f, call) { this.urls.push(f.url); call(false, {}); } };
X._patch(gd); let got2 = 1; gd.getFileUrl({ url: 'http://online3.skaz.tv/x' }, j => { got2 = j; });
t('ссылка: повтор только один раз', gd.urls.length === 2 && got2 === false);

const gr = { w: [], setDefaultQuality() {}, getFileUrl(f, call, w) { this.w.push(w); if (this.w.length === 1) return this.getFileUrl(f, call, true); call({ url: 'v' }, {}); } };
X._patch(gr); let got3; gr.getFileUrl({ url: 'http://online3.skaz.tv/lite/rezka/movie?e=17' }, j => { got3 = j; }, true);
t('ссылка: первый запрос с подключением RCH, внутренний повтор плагина — мимо обёртки', JSON.stringify(gr.w) === '[false,true]' && got3 && got3.url === 'v');

t('ссылка: HDRezka-премиум -> обычная Rezka', X._fallbackUrl('http://online3.skaz.tv/lite/rhsprem/movie?id=14068&t=110&s=12&e=16') === 'http://online3.skaz.tv/lite/rezka/movie?id=14068&t=110&s=12&e=16' && X._fallbackUrl('http://online3.skaz.tv/lite/kinopub/movie?x') === 'http://online4.skaz.tv/lite/kinopub/movie?x');

t('ссылка: для HDRezka — rezka на том же сервере, затем на online3', JSON.stringify(X._fallbacks('http://online4.skaz.tv/lite/rhsprem/movie?e=1')) === JSON.stringify(['http://online4.skaz.tv/lite/rezka/movie?e=1', 'http://online3.skaz.tv/lite/rezka/movie?e=1']));
const gz = { urls: [], setDefaultQuality() {}, getFileUrl(f, call) { this.urls.push(f.url.replace(/^http:\/\/|\?.*$/g, '')); call(/online3\.skaz\.tv\/lite\/rezka/.test(f.url) ? { url: 'v' } : false, {}); } };
X._patch(gz); let got4; gz.getFileUrl({ url: 'http://online4.skaz.tv/lite/rhsprem/movie?e=16' }, j => { got4 = j; }, true);
t('ссылка: HDRezka -> Rezka(online4) -> Rezka(online3)', JSON.stringify(gz.urls) === JSON.stringify(['online4.skaz.tv/lite/rhsprem/movie', 'online4.skaz.tv/lite/rezka/movie', 'online3.skaz.tv/lite/rezka/movie']) && got4 && got4.url === 'v');
gz.urls = []; gz.getFileUrl({ url: 'http://online3.skaz.tv/lite/rhsprem/movie?e=17' }, () => {}, true);
t('ссылка: после отказа HDRezka следующая серия сразу из Rezka', gz.urls[0] === 'online3.skaz.tv/lite/rezka/movie' && gz.urls.length === 1);

const gf = { n: 0, setDefaultQuality() {}, find() { this.n++; null.indexOf('?'); } };
{   // отмена / другая серия: поздний ответ прежнего выбора не запускает старое видео
    const gl = { pend: [], setDefaultQuality() {}, getFileUrl(f, call) { this.pend.push({ f, call }); } };
    X._patch(gl); const ran = [];
    gl.getFileUrl({ url: 'http://x/s1e1' }, j => ran.push('e1:' + j.url));
    gl.getFileUrl({ url: 'http://x/s1e2' }, j => ran.push('e2:' + j.url));
    gl.pend[0].call({ url: 'v1' }, {}); gl.pend[1].call({ url: 'v2' }, {});
    t('выбор: два запроса сразу (Skaz собирает плейлист плеера ТВ) — оба ответа доходят', ran.join() === 'e1:v1,e2:v2');
    gl.getFileUrl({ url: 'http://x/s1e3' }, j => ran.push('e3:' + j.url));
    X._dropSelection();                                     // «Назад» на «Загрузке» или уход с экрана
    gl.pend[2].call({ url: 'v3' }, {});
    gl.getFileUrl({ url: 'http://x/s1e4' }, j => ran.push('e4:' + j.url)); gl.pend[3].call({ url: 'v4' }, {});
    t('выбор: отменили — поздний ответ пропущен, новый выбор работает', ran.join() === 'e1:v1,e2:v2,e4:v4');
}
X._patch(gf); let thrown = false; try { gf.find(); } catch (e) { thrown = true; }
t('поиск: падение плагина не выходит наружу', !thrown && gf.n === 1);

/* ---- bsmenu.js: турецкие сериалы ---- */
const MNL = load('bsmenu.js', 'BSMenu'), MN = MNL.M;
{   // «Турецкие сериалы → Поиск по названию» — основной поиск Lampa (как в главном меню)
    let opened = 0; MNL.ctx.Lampa = { Search: { open: () => opened++ } };
    MN.search();
    t('турецкие: поиск по названию открывает основной поиск Lampa', opened === 1);
    delete MNL.ctx.Lampa;
}
/* ---- bsmenu.js: «Смотреть» ничего не спрашивает (Skaz — по подписке, к CUB не относится; без неё — бесплатный источник) ---- */
t('Смотреть: окна «Источникам Skaz нужен вход в CUB» больше нет', MN._cubChoice === undefined && MN._needCubChoice === undefined);
t('турецкие: по языку или стране', MN._isTurkish({ original_language: 'tr' }) && MN._isTurkish({ original_language: 'en', origin_country: ['TR'] }) && !MN._isTurkish({ original_language: 'ru', origin_country: ['RU'] }));
t('турецкие: название из TMDB экранируется', MN._esc('<b>"x"&') === '&lt;b&gt;&quot;x&quot;&amp;');
t('мультики: пункт меню выключен, пока его не включат', !MN._kidsEnabled() && load('bsmenu.js', 'BSMenu', { bs_menu_kids: 'true' }).M._kidsEnabled());
t('мультики: по умолчанию мультсериалы, «все детские»; выбор запоминается', MN._kidsType() === 'tv' && MN._kidsBand() === 0
    && load('bsmenu.js', 'BSMenu', { bs_kids_band: '2', bs_kids_type: 'movie' }).M._kidsBand() === 2 && load('bsmenu.js', 'BSMenu', { bs_kids_type: 'movie' }).M._kidsType() === 'movie'
    && load('bsmenu.js', 'BSMenu', { bs_kids_band: '9' }).M._kidsBand() === 0);
{
    const once = u => { const ks = u.split('?')[1].split('&').map(p => p.split('=')[0]); return ks.length === new Set(ks).size; };
    const tvAll = MN._kidsQueries('tv', { g: 35, p: { sort_by: 'popularity.desc', 'vote_count.gte': '30' } });
    t('мультики: «все детские» — жанр «Детский» + рейтинги США и России, параметры не повторяются',
        tvAll.length === 3 && tvAll.every(once) && /with_genres=16,10762,35&/.test(tvAll[0]) && /certification=TV-Y%7CTV-Y7/.test(tvAll[1]) && /certification_country=RU/.test(tvAll[2])
        && tvAll.every(u => /vote_count.gte=30/.test(u) && /without_genres=80,18,/.test(u)));
    const movSmall = load('bsmenu.js', 'BSMenu', { bs_kids_band: '1' }).M._kidsQueries('movie', { p: { '{date}.gte': '2010-01-01', '{date}.lte': '2019-12-31' } });
    t('мультики: фильмы малышам — G, 0+ и советские; десятилетие заменяет «до 1991»', movSmall.length === 3 && movSmall.every(once)
        && /certification=G&/.test(movSmall[0]) && /primary_release_date.lte=2019-12-31/.test(movSmall[2]) && /without_genres=27,80,/.test(movSmall[0]));
    const su = MN._kidsQueries('movie', { only: [{ g: [16], lang: 'ru', to: '1991-12-31' }], p: { sort_by: 'vote_count.desc' } });
    t('мультики: советские — один запрос, самые оцениваемые первыми', su.length === 1 && /with_original_language=ru/.test(su[0]) && /primary_release_date.lte=1991-12-31/.test(su[0]) && /sort_by=vote_count.desc/.test(su[0]));
    const seen = {}, r1 = MN._kidsMerge([{ results: [{ id: 1, name: 'А', original_name: 'A', poster_path: '/a', popularity: 5 }, { id: 2, name: 'Bluey', original_name: 'Bluey', poster_path: '/b', overview: '', original_language: 'en' }] },
        { results: [{ id: 1, name: 'А', poster_path: '/a' }, { id: 3, name: 'Б', poster_path: '/c', popularity: 9 }, { id: 4, name: 'В', original_name: 'V' }] }], seen);
    t('мультики: выдача без повторов, без непереведённого и без обложки, популярные первыми', r1.map(r => r.id).join() === '3,1' && r1[0].source === 'tmdb');
    t('мультики: «Царь горы» не детский, турецкие без перевода — можно', MN._kidsJunk({ id: 2122, poster_path: '/x', overview: 'о' })
        && !MN._kidsJunk({ id: 5, name: 'İbi', original_name: 'İbi', poster_path: '/x', original_language: 'tr' }, true) && MN._kidsJunk({ id: 5, name: 'İbi', original_name: 'İbi', poster_path: '/x', original_language: 'tr' }));
    t('мультики: повтор со следующей страницы не показывается', MN._kidsMerge([{ results: [{ id: 3, name: 'Б', poster_path: '/c' }] }], seen).length === 0);
}
t('мультики: в сохранённом порядке меню — после «Турецких сериалов», не в конце', (() => {
    const r = MN._menuSortPlace(['Главная', 'Сериалы', 'Турецкие сериалы', 'Персоны', 'Shots'], 'Мультики', ['Турецкие сериалы', 'Сериалы']);
    const r2 = MN._menuSortPlace(['Главная', 'Сериалы', 'Shots'], 'Мультики', ['Турецкие сериалы', 'Сериалы']);
    const same = ['Мультики', 'Главная'];
    return r.join() === 'Главная,Сериалы,Турецкие сериалы,Мультики,Персоны,Shots' && r2.join() === 'Главная,Сериалы,Мультики,Shots'
        && MN._menuSortPlace(same, 'Мультики', ['Сериалы']) === same && MN._menuSortPlace([], 'Мультики', ['Сериалы']).length === 0;
})());
t('мультики: поиск — мультфильмы и детские, но не взрослая анимация и ужасы', MN._isKids({ genre_ids: [10762] }) && MN._isKids({ genre_ids: [16, 35], name: 'x' })
    && !MN._isKids({ genre_ids: [16, 18], name: 'x' }) && MN._isKids({ genre_ids: [16, 18], title: 'Король Лев' }) && !MN._isKids({ genre_ids: [16, 27], title: 'x' }) && !MN._isKids({ genre_ids: [35] }));


/* ---- быстрый старт: библиотеки из пакета, память дорожек ---- */
function featuresWith(src) {
    const w = { localStorage: { getItem: () => null, setItem() {} } };
    const ctx = { window: w, XMLHttpRequest: Object.assign(function () {}, { prototype: { open() {}, send() {} } }), Node: function () {}, document: {}, console, bsSource: src };
    ctx.XMLHttpRequest.prototype = { open() {} }; ctx.Node.prototype = { appendChild() {} }; w.window = w; vm.createContext(ctx);
    vm.runInContext(fs.readFileSync(path.join(SRC, 'bsfeatures.js'), 'utf8') + ';this.M=BSFeatures;', ctx);
    return ctx.M;
}
const HLS = 'http://lampa.byskaz.ru/lampa-main/vender/hls/hls.js?_bs=1';
t('библиотеки: Lampa из пакета -> hls из пакета', featuresWith('local')._localVender(HLS) === 'vender/hls/hls.js');
t('библиотеки: Lampa с сервера -> hls с сервера', featuresWith('server')._localVender(HLS) === '');
const PT = load('bsplayer.js', 'BSPlayer');
for (let i = 1; i <= 105; i++) { PT.store['bs_track_' + i] = '{}'; PT.M._trimTracks('bs_track_' + i); }
t('дорожки: хранится не больше 100 сериалов', !('bs_track_5' in PT.store) && ('bs_track_6' in PT.store) && JSON.parse(PT.store.bs_track_index).length === 100);
t('метки: другое качество (длина на секунды другая) — заново не спрашиваем; другое видео — спрашиваем', !PT.M._otherVideo(0, 3600) && !PT.M._otherVideo(3600, 3604) && PT.M._otherVideo(3600, 1500));
{   /* bsplayer: метки из открытых баз (TheIntroDB, IntroDB), когда у Skaz их нет */
    // routes: подстрока адреса -> {status, body} | 'timeout' | 'error' | 'hang'
    function skipEnv(routes, store, opt) {
        opt = opt || {};
        const m = load('bsplayer.js', 'BSPlayer', store || {});
        const reqs = [], fed = [], notes = [];
        function XHR() {}
        XHR.prototype = { open(meth, u) { this.url = u; }, setRequestHeader() {}, send() {
            reqs.push(this.url);
            const key = Object.keys(routes).find(k => this.url.indexOf(k) >= 0);
            const r = key ? routes[key] : { status: 404, body: '' };
            if (r === 'timeout') return this.ontimeout && this.ontimeout();
            if (r === 'error') return this.onerror && this.onerror();
            if (r === 'hang') return;
            this.status = r.status; this.responseText = typeof r.body === 'string' ? r.body : JSON.stringify(r.body);
            this.onload();
        } };
        m.ctx.XMLHttpRequest = XHR;
        m.ctx.Lampa = { Storage: { get: (k, d) => (opt.mode && k.indexOf('player_segments_') === 0 ? opt.mode : d) }, Noty: { show: x => notes.push(x) },
            Player: { listener: { _listeners: { start: [function (data) { fed.push(data.segments); }] } } } };
        return { m, M: m.M, reqs, fed, notes, store: m.store };
    }
    const sess = o => Object.assign({ card: { id: 1396, tv: true, source: 'tmdb' }, season: 1, episode: 1, duration: 3482, asked: false, chapters: [] }, o || {});
    const TIDB = { status: 200, body: { tvdb_id: 81189, type: 'tv', season: 1, episode: 1, group_duration_ms: 3500000,
        intro: [{ start_ms: 228632, end_ms: 246528, confidence: 0.85, submission_count: 31 }],
        credits: [{ start_ms: 3432873, end_ms: null, confidence: 0.85, submission_count: 16 }] } };
    const NOTFOUND = { status: 404, body: { error: 'media not found for provided season/episode', code: 'episode_not_found' } };
    const IDB = { status: 200, body: { imdb_id: 'tt0903747', media_type: 'tv', is_movie: false, season: 1, episode: 1, intro: null, recap: null,
        outro: { start_sec: 3431, end_sec: 3500, start_ms: 3431000, end_ms: 3500000, confidence: 1, submission_count: 3 }, post_credits: null, no_intro: true, no_recap: true, no_outro: false } };
    const SKAZ_EMPTY = { status: 200, body: { segments: [], chapters: [] } };
    const ext = u => /theintrodb|introdb\.app/.test(u);
    const BB = { card: { id: 1396, tv: true, source: 'tmdb', imdb: 'tt0903747' } };

    let E = skipEnv({ 'report.php': { status: 200, body: { segments: [{ kind: 'intro', start: 10, end: 70, trusted: true }] } }, 'theintrodb': TIDB });
    E.M._session(sess()); E.M._ask();
    t('метки из баз: у Skaz есть — в TheIntroDB не ходим', E.fed.length === 1 && E.fed[0].skip[0].start === 10 && !E.reqs.some(ext));

    E = skipEnv({ 'report.php': SKAZ_EMPTY, 'theintrodb': TIDB });
    E.M._session(sess()); E.M._ask();
    const tu = E.reqs.find(u => u.indexOf('theintrodb') >= 0) || '';
    t('метки из баз: у Skaz пусто — спросили TheIntroDB по TMDB id, серии и длине файла', /^https:\/\/api\.theintrodb\.org\/v4\/media\?/.test(tu) && /tmdb_id=1396/.test(tu) && /season=1/.test(tu) && /episode=1(&|$)/.test(tu) && /duration_ms=3482000/.test(tu));
    t('метки из баз: TheIntroDB -> заставка и титры до конца файла', E.fed.length === 1 && J(E.fed[0].skip.map(x => [x.kind, Math.round(x.start), Math.round(x.end)])) === J([['intro', 229, 247], ['credits', 3433, 3482]]));
    t('метки из баз: Lampa сама покажет «Следующая серия» (метка титров)', E.M.hasEndMark() === true && /заставка, титры/.test(E.notes[0] || ''));
    t('метки из баз: ответ запомнен для серии', Object.keys(E.store).some(k => /^bs_skip_/.test(k) && k !== 'bs_skip_index'));

    // кеш: та же серия ещё раз — без запросов в базы
    const E2 = skipEnv({ 'report.php': SKAZ_EMPTY, 'theintrodb': TIDB }, E.store);
    E2.M._session(sess()); E2.M._ask();
    t('метки из баз: из кеша — без запроса', !E2.reqs.some(ext) && E2.fed.length === 1 && E2.fed[0].skip.length === 2);

    E = skipEnv({ 'report.php': 'error', 'theintrodb': NOTFOUND, 'introdb.app': IDB });
    E.M._session(sess(BB)); E.M._ask();
    const iu = E.reqs.find(u => u.indexOf('introdb.app') >= 0) || '';
    t('метки из баз: Skaz не ответил, в TheIntroDB нет -> IntroDB по IMDb id', /imdb_id=tt0903747/.test(iu) && /season=1/.test(iu) && E.fed.length === 1 && J(E.fed[0].skip.map(x => [x.kind, x.start, x.end])) === J([['credits', 3431, 3482]]));

    E = skipEnv({ 'report.php': SKAZ_EMPTY, 'theintrodb': 'error', 'introdb.app': IDB });
    E.M._session(sess(BB)); E.M._ask();
    t('метки из баз: TheIntroDB с ошибкой -> IntroDB', E.fed.length === 1 && E.fed[0].skip[0].kind === 'credits');

    E = skipEnv({ 'report.php': SKAZ_EMPTY, 'theintrodb': NOTFOUND });
    E.M._session(sess()); E.M._ask();
    t('метки из баз: нет IMDb id — IntroDB не спрашиваем, меток нет', !E.reqs.some(u => u.indexOf('introdb.app') >= 0) && E.fed.length === 0);
    const E3 = skipEnv({ 'report.php': SKAZ_EMPTY, 'theintrodb': TIDB }, E.store);
    E3.M._session(sess()); E3.M._ask();
    t('метки из баз: «нет меток» тоже запомнено — повторно не спрашиваем', !E3.reqs.some(ext) && E3.fed.length === 0);

    let threw = null;
    E = skipEnv({ 'report.php': 'timeout', 'theintrodb': 'timeout', 'introdb.app': 'timeout' });
    try { E.M._session(sess(BB)); E.M._ask(); } catch (e) { threw = e; }
    t('метки из баз: всё молчит (таймаут) — без ошибок и без меток', threw === null && E.fed.length === 0 && E.notes.length === 0);
    const tx = E.reqs.length; E.M._ask();
    t('метки из баз: после таймаута в той же серии не долбим базы', E.reqs.length === tx);

    E = skipEnv({ 'report.php': SKAZ_EMPTY, 'theintrodb': 'hang' });
    E.M._session(sess()); E.M._ask();
    t('метки из баз: ответа ещё нет — плеер не ждёт (ничего не скормлено)', E.fed.length === 0 && E.reqs.some(ext));

    const MOVIE = { status: 200, body: { tvdb_id: 113, type: 'movie', group_duration_ms: 8887968, intro: [{ start_ms: null, end_ms: 38000, confidence: 0.6, submission_count: 1 }] } };
    const INCEPTION = { card: { id: 27205, tv: false, source: 'tmdb' }, season: 0, episode: 0, duration: 8888 };
    E = skipEnv({ 'report.php': SKAZ_EMPTY, 'theintrodb': MOVIE });
    E.M._session(sess(INCEPTION)); E.M._ask();
    const mu = E.reqs.find(u => u.indexOf('theintrodb') >= 0) || '';
    t('метки из баз: фильм — без сезона и серии; одно подтверждение — при автопропуске не берём', /tmdb_id=27205/.test(mu) && !/season=/.test(mu) && E.fed.length === 0);
    E = skipEnv({ 'report.php': SKAZ_EMPTY, 'theintrodb': MOVIE }, {}, { mode: 'user' });
    E.M._session(sess(INCEPTION)); E.M._ask();
    t('метки из баз: пропуск кнопкой — и неподтверждённую заставку даём (с начала файла)', E.fed.length === 1 && E.fed[0].skip[0].start === 0 && E.fed[0].skip[0].end === 38);

    E = skipEnv({ 'report.php': SKAZ_EMPTY, 'theintrodb': { status: 200, body: { intro: [{ start_ms: 2000000, end_ms: 2100000, submission_count: 9 }], credits: [{ start_ms: 60000, end_ms: null, submission_count: 9 }] } } });
    E.M._session(sess()); E.M._ask();
    t('метки из баз: «заставка» в середине и «титры» в начале — мусор, не берём', E.fed.length === 0);

    E = skipEnv({ 'report.php': SKAZ_EMPTY, 'theintrodb': TIDB }, { bs_segments: 'false' });
    E.M._session(sess()); E.M._ask();
    t('метки из баз: метки выключены в настройках — в базы не ходим', !E.reqs.some(ext));
}


/* ---- bsfix.js: автоподбор источника ---- */
function fixCtx(store) {
    store = store || {};
    const w = { localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } } };
    const notes = [], env = { bal: 'rhsprem', screen: null };
    const ctx = { window: w, XMLHttpRequest: Object.assign(function () {}, { prototype: { open() {}, send() {} } }), console: { log() {} }, setTimeout: fn => fn(), clearTimeout() {}, Date, JSON, Math, Object, String, Array,
        $: () => ({ last: () => ({ text: () => env.bal }) }),
        Lampa: { Storage: { get: k => (k === 'online_balanser' ? env.bal : '') }, Noty: { show: t => notes.push(t) }, Player: { close() {} },
            Activity: { active: () => ({ activity: { component: env.screen } }) } } };
    ctx.XMLHttpRequest.prototype = { open() {}, send() {}, setRequestHeader() {} }; w.window = w; vm.createContext(ctx);
    vm.runInContext(fs.readFileSync(path.join(SRC, 'bsfix.js'), 'utf8') + ';this.M=BSFix;', ctx);
    return { M: ctx.M, notes, env, ctx };
}
function fakeComp(A, nexts) {
    const c = { switched: [], nextSource() { return nexts.shift() || ''; }, switchSource(n) { this.switched.push(n); A.env.bal = n; },
        setDefaultQuality() {}, getFileUrl(f, cb) { cb({ url: 'v' }, {}); }, destroy() {} };
    A.M._patch(c); A.env.screen = c; return c;
}
let A = fixCtx(), ac = fakeComp(A, ['rezka', 'kinopub']);
ac.getFileUrl({ url: 'http://online3.skaz.tv/lite/rhsprem/movie?e=16', season: 12, episode: 16 }, () => {});
t('автоподбор: запомнил, что играет', A.M.current() && A.M.current().episode === 16 && A.M.current().name === 'rhsprem');
t('автоподбор: переключение на следующий источник', A.M.autoNext() === true && ac.switched[0] === 'rezka');
let entered = null;
A.M._autoPick([{ method: 'link', text: '12 сезон' }, { method: 'call', season: 12, episode: 15 }, { method: 'call', season: 12, episode: 16 }], { onEnter: it => { entered = it; } }, ac);
t('автоподбор: в новом источнике выбрана та же серия', entered && entered.episode === 16);

A = fixCtx(); ac = fakeComp(A, ['b']); ac.getFileUrl({ url: 'http://x/movie' }, () => {}); A.M.autoNext(); entered = null;
A.M._autoPick([{ method: 'link' }, { method: 'play', text: '1080p' }], { onEnter: it => { entered = it; } }, ac);
t('автоподбор: фильм — первый запускаемый вариант', entered && entered.method === 'play');

// как на ТВ: источник дал ссылку, видео не пошло → следующий; счётчик не сбрасывается от новых ссылок
A = fixCtx(); ac = fakeComp(A, ['a1', 'a2', 'a3', 'a4', 'a5']);
let n = 0;
ac.getFileUrl({ url: 'http://x', season: 1, episode: 3 }, () => {});
while (A.M.autoNext() && n < 10) { n++; ac.getFileUrl({ url: 'http://x' + n, season: 1, episode: 3 }, () => {}); }
t('автоподбор: не больше 3 источников подряд, хоть каждый и даёт ссылку', n === 3 && ac.switched.length === 3);
A.M.played(); t('автоподбор: видео пошло — подбор закончен', A.M._state().auto === null);

A = fixCtx(); ac = fakeComp(A, ['b']); ac.getFileUrl({ url: 'http://x', episode: 2 }, () => {}); A.M.autoNext(); entered = null;
A.M._autoPick([{ method: 'call', episode: 2 }], { onEnter: it => { entered = it; } }, { other: true });
t('автоподбор: на другом экране серию сам не включает', entered === null);
A.env.bal = 'manual'; A.M._autoPick([{ method: 'call', episode: 2 }], { onEnter: it => { entered = it; } }, ac);
t('автоподбор: человек сам выбрал другой источник — не вмешиваемся', entered === null);

A = fixCtx(); ac = fakeComp(A, ['b']); ac.getFileUrl({ url: 'http://x', episode: 2 }, () => {}); A.env.screen = { other: true };
t('автоподбор: человек ушёл с экрана источников — не переключаем', A.M.autoNext() === false && ac.switched.length === 0);
A.env.screen = ac; ac.destroy();
t('автоподбор: экран закрыт — о прошлом видео забываем', A.M.current() === null);

A = fixCtx({ bs_auto_source: 'false' }); ac = fakeComp(A, ['z']); ac.getFileUrl({ url: 'http://x' }, () => {});
t('автоподбор: выключен в настройках — не трогаем', A.M.autoNext() === false && ac.switched.length === 0);

/* ---- «Загрузка» не зависает: второй Loading.start без stop (как в Lampa: прежний слой теряется) ---- */
{
    const A2 = fixCtx(), body = []; let cur = null, cancels = 0;
    A2.ctx.Lampa.Loading = { start(cb) { cur = { cb }; body.push(cur); }, stop() { if (cur) { body.splice(body.indexOf(cur), 1); cur = null; } } };
    A2.M._hookLoading();
    const L = A2.ctx.Lampa.Loading;
    L.start(() => cancels++); L.start(() => cancels++); L.stop();
    t('загрузка: два start и один stop — на экране ничего не висит', body.length === 0);
    L.start(() => cancels++); cur.cb(); L.stop();
    t('загрузка: «Назад» на загрузке по-прежнему доходит до плагина', cancels === 1 && body.length === 0);
    L.stop(); L.start(() => {}); L.stop();
    t('загрузка: лишний stop ничего не ломает', body.length === 0);
    // M13: «Загрузка» не на экране — stopLoading ничего не зовёт (stop Lampa переключил бы пульт)
    let stops = 0; const sp0 = L.stop; L.stop = function () { stops++; return sp0.apply(this, arguments); };
    t('загрузка: stopLoading без слоя — ничего', A2.M.stopLoading() === false && stops === 0);
    // поздний ответ после отмены выбора, а «Загрузка» того выбора ещё висит (плагин ждал ответ) — убираем
    const gl = { pend: [], setDefaultQuality() {}, getFileUrl(f, call) { this.pend.push(call); } };
    A2.M._patch(gl); const ran = [];
    L.start(); gl.getFileUrl({ url: 'http://x/a' }, j => ran.push(j.url));
    A2.M._dropSelection(); gl.pend[0]({ url: 'v' }, {});
    t('M13: поздний ответ отброшен и его «Загрузка» убрана', ran.length === 0 && body.length === 0 && stops === 1);
    // новый выбор успел поставить свою «Загрузку» — поздний ответ старого её не трогает
    gl.getFileUrl({ url: 'http://x/b' }, () => {}); A2.M._dropSelection(); L.start(); gl.pend[1]({ url: 'v' }, {});
    t('M13: «Загрузку» нового выбора поздний ответ старого не убирает', body.length === 1);
    L.stop();
}

/* ---- гонка источников (bsprobe.js) в автоподборе ---- */
function raceProbe(win, results) {
    return { calls: [], marks: [], enabled: () => true, bad: v => ['dead', 'nolink', 'missing', 'failed'].indexOf(v) >= 0,
        remember(n, v) { this.marks.push(n + '=' + v); }, state: n => (n === 'deadone' ? 'dead' : ''), preferred: () => '', first: () => 'firstok',
        race(c, exclude, want, cb) { this.calls.push({ exclude, want }); cb(win, results); } };
}
A = fixCtx(); A.ctx.Lampa.Player.opened = () => false;
A.ctx.window.BSProbe = raceProbe({ name: 'kinopub', title: 'KinoPub', verdict: 'ok' }, [{ name: 'filmix', verdict: 'missing' }, { name: 'kinopub', verdict: 'ok' }]);
ac = fakeComp(A, ['zzz']); ac.requestParams = u => u; ac.getChoice = () => ({ voice_name: 'Дубляж' });
ac.getFileUrl({ url: 'http://online3.skaz.tv/lite/rhsprem/movie', season: 2, episode: 7 }, () => {});
t('гонка: переключение на источник с проверенным потоком', A.M.autoNext() === true && ac.switched[0] === 'kinopub');
const call0 = A.ctx.window.BSProbe.calls[0];
t('гонка: ищем ту же серию и озвучку, без упавшего источника', call0.want.season === 2 && call0.want.episode === 7 && call0.want.voice === 'Дубляж' && call0.exclude.indexOf('rhsprem') >= 0);
t('гонка: упавший источник помечен', A.ctx.window.BSProbe.marks.indexOf('rhsprem=failed') >= 0);
t('гонка: источник без серии больше не пробуем', A.M._state().auto.tried.indexOf('filmix') >= 0);
t('гонка: в уведомлении понятное имя', A.notes.some(x => /KinoPub/.test(x) && /поток проверен/.test(x)));

A = fixCtx(); A.ctx.Lampa.Player.opened = () => false;
A.ctx.window.BSProbe = raceProbe(null, [{ name: 'a', verdict: 'dead' }]);
ac = fakeComp(A, ['plugin_next']); ac.requestParams = u => u; ac.getChoice = () => ({});
ac.getFileUrl({ url: 'http://x', episode: 1 }, () => {});
t('гонка: никто не подтвердился — как раньше, следующий по плагину', A.M.autoNext() === true && ac.switched[0] === 'plugin_next');

A = fixCtx(); A.ctx.Lampa.Player.opened = () => true;
A.ctx.window.BSProbe = raceProbe({ name: 'kinopub', verdict: 'ok' }, []);
ac = fakeComp(A, ['x']); ac.requestParams = u => u; ac.getChoice = () => ({});
ac.getFileUrl({ url: 'http://x', episode: 1 }, () => {});
A.M.autoNext();
t('гонка: пока проверяли, человек уже включил другое — не переключаем', ac.switched.length === 0);

/* смена источника не выходя из плеера */
A = fixCtx(); A.ctx.Lampa.Player.opened = () => true;
A.ctx.window.BSProbe = raceProbe({ name: 'kinopub', title: 'KinoPub', verdict: 'ok', url: 'http://cdn2/ep7.mp4' }, [{ name: 'filmix', verdict: 'missing' }]);
ac = fakeComp(A, ['zzz']); ac.requestParams = u => u; ac.getChoice = () => ({ voice_name: 'Дубляж' });
ac.getFileUrl({ url: 'http://online3.skaz.tv/lite/rezka/movie', season: 2, episode: 7 }, () => {});
{
    let got = null;
    const started = A.M.findInPlayer(r => { got = r; });
    t('в плеере: нашёл источник — отдаёт проверенную ссылку и имя', started === true && got && got.url === 'http://cdn2/ep7.mp4' && got.title === 'KinoPub');
    t('в плеере: список под плеером не трогаем, пока плеер открыт', ac.switched.length === 0);
    t('в плеере: ищем ту же серию и озвучку, без упавшего', A.ctx.window.BSProbe.calls[0].want.episode === 7 && A.ctx.window.BSProbe.calls[0].want.voice === 'Дубляж'
        && A.ctx.window.BSProbe.calls[0].exclude.indexOf('rhsprem') >= 0);
    t('в плеере: «что играет» — уже новый источник', A.M.current().balanser === 'kinopub');
    A.ctx.Lampa.Player.opened = () => false; A.M._afterPlayer();
    t('в плеере: вышли из плеера — список переключён на рабочий источник', ac.switched[0] === 'kinopub');
    A.M._afterPlayer();
    t('в плеере: второй выход — ничего не переключает', ac.switched.length === 1);
}
A = fixCtx(); A.ctx.Lampa.Player.opened = () => true;
A.ctx.window.BSProbe = raceProbe(null, [{ name: 'a', verdict: 'dead' }]);
ac = fakeComp(A, ['x']); ac.requestParams = u => u; ac.getChoice = () => ({});
ac.getFileUrl({ url: 'http://x', episode: 1 }, () => {});
{ let got = 1; A.M.findInPlayer(r => { got = r; }); t('в плеере: рабочего нет — так и говорит (null)', got === null); }
A = fixCtx({ bs_auto_source: 'false' }); ac = fakeComp(A, ['x']); ac.requestParams = u => u; ac.getFileUrl({ url: 'http://x' }, () => {});
A.ctx.window.BSProbe = raceProbe(null, []);
t('в плеере: автоподбор выключен — не ищем', A.M.findInPlayer(() => {}) === false);
A = fixCtx(); ac = fakeComp(A, ['x']); ac.requestParams = u => u; ac.getFileUrl({ url: 'http://x' }, () => {});
t('в плеере: без проверки источников — по-старому (false)', A.M.findInPlayer(() => {}) === false);
{
    // автопереход на 3-ю серию: ссылка из плейлиста (плеер ТВ) просрочена через 2 ч — источник тот же, берём свежую у него
    A = fixCtx(); A.ctx.Lampa.Player.opened = () => true;
    A.ctx.window.BSProbe = raceProbe({ name: 'rezka', title: 'Rezka', verdict: 'ok', url: 'http://cdn/ep3-fresh.mp4' }, []);
    ac = fakeComp(A, ['x']); ac.requestParams = u => u; ac.getChoice = () => ({});
    A.env.bal = 'rezka';
    ac.getFileUrl({ url: 'http://online3.skaz.tv/lite/rezka', season: 2, episode: 1 }, () => {});
    A.ctx.Lampa.PlayerPlaylist = { listener: { send() {} } };
    A.M._hookPlay();
    const realNow = Date.now;
    try {
        Date.now = () => realNow() + 2 * 3600000;
        A.ctx.Lampa.PlayerPlaylist.listener.send('select', { item: { url: 'http://cdn/ep3-old.mp4', season: 2, episode: 3 } });
        const cur = A.M.current();
        t('следующая серия из плейлиста: «что играет» — она же, тот же источник', !!cur && cur.episode === 3 && cur.balanser === 'rezka');
        let got = null;
        A.M.findInPlayer(r => { got = r; });
        const c0 = A.ctx.window.BSProbe.calls[0];
        t('просроченная ссылка из плейлиста: тот же источник не исключён и не помечен упавшим', c0.exclude.indexOf('rezka') < 0 && A.ctx.window.BSProbe.marks.indexOf('rezka=failed') < 0 && c0.want.episode === 3);
        t('просроченная ссылка: свежая ссылка того же источника', got && got.url === 'http://cdn/ep3-fresh.mp4');
    } finally { Date.now = realNow; }
}
{
    // сторож: источник не пошёл — ищет другой, не закрывая плеер, и подменяет поток
    const fx = { cb: null, current: () => ({ name: 'Rezka', time: 0 }), findInPlayer(cb) { this.cb = cb; return true; }, played() {} };
    const g = guardEnv({ tizen: true, bsfix: fx });
    g.fire('player:start', { url: 'http://cdn/1080.mp4' }); g.clock.run(27000);
    t('сторож: источник не пошёл — «ищу другой, не выходя из плеера», плеер открыт', g.notes.some(n => /Rezka.*ищу другой, не выходя из плеера/.test(n)) && g.events.indexOf('close') < 0 && !!fx.cb);
    g.clock.run(9000);
    t('сторож: пока ищем — не закрывает и не дёргает качество', g.events.indexOf('close') < 0 && !g.events.some(e => /^quality/.test(e)));
    fx.cb({ name: 'kinopub', title: 'KinoPub', url: 'http://cdn2/ep.mp4', verdict: 'ok' });
    t('сторож: нашёл — поток подменён в том же плеере и написано, на какой источник', g.events.indexOf('quality http://cdn2/ep.mp4') >= 0
        && g.notes.some(n => /Переключаю на «KinoPub» — поток проверен/.test(n)) && g.events.indexOf('close') < 0);
    g.fire('video:timeupdate', { current: 1 }); g.clock.run(500); g.fire('video:timeupdate', { current: 2 }); g.clock.run(15000);
    t('сторож: новый поток пошёл — остаёмся в плеере', g.events.indexOf('close') < 0);

    const fx2 = { current: () => ({ name: 'Rezka', time: 0 }), findInPlayer(cb) { cb(null); return true; }, played() {} };
    const g2 = guardEnv({ tizen: true, bsfix: fx2 });
    g2.fire('player:start', { url: 'http://cdn/1080.mp4' }); g2.clock.run(32000);
    t('сторож: рабочего источника нет — подсказка и закрытие плеера', g2.notes.some(n => /Рабочий источник не найден/.test(n)) && g2.events.indexOf('close') >= 0);

    const fx3 = { current: () => ({ name: 'Rezka', time: 0 }), findInPlayer() { return true; }, played() {} };
    const g3 = guardEnv({ tizen: true, bsfix: fx3 });
    g3.fire('player:start', { url: 'http://cdn/1080.mp4' }); g3.clock.run(26000);
    t('сторож: поиск молчит — не ждём вечно', g3.events.indexOf('close') < 0);
    g3.clock.run(26000);
    t('сторож: …через 20 с — закрытие с подсказкой', g3.events.indexOf('close') >= 0 && g3.notes.some(n => /Рабочий источник не найден/.test(n)));

    const fx4 = { current: () => ({ name: 'Rezka', time: 0 }), findInPlayer() { return false; }, played() {}, autoNext() { this.next = true; } };
    const g4 = guardEnv({ tizen: true, bsfix: fx4 });
    g4.fire('player:start', { url: 'http://cdn/1080.mp4' }); g4.clock.run(32000);
    t('сторож: искать в плеере нельзя — по-старому: закрытие и автоподбор', g4.events.indexOf('close') >= 0 && fx4.next === true);
}
A = fixCtx(); A.ctx.window.BSProbe = raceProbe(null, []);
ac = fakeComp(A, ['deadone']);
t('плагин сам переключается: мёртвый по проверке обходим', ac.nextSource() === 'firstok');
A = fixCtx(); A.ctx.window.BSProbe = Object.assign(raceProbe(null, []), { preferred: () => 'verified' });
ac = fakeComp(A, ['plugins_choice']);
t('плагин сам переключается: берёт проверенный рабочий', ac.nextSource() === 'verified');
A = fixCtx({ bs_race: 'false' });
ac = fakeComp(A, ['plugins_choice']);
t('проверка выключена — выбор плагина не трогаем', ac.nextSource() === 'plugins_choice');

const gi = { calls: 0, setDefaultQuality() {}, getFileUrl(f, cb, w) { this.calls++; if (this.calls === 1) return this.getFileUrl(f, cb, true); cb({ url: 'v' }, {}); } };
A = fixCtx(); A.M._patch(gi); let gr2 = 0; gi.getFileUrl({ url: 'http://online3.skaz.tv/lite/x/movie' }, () => gr2++, true); gi.getFileUrl({ url: 'http://online3.skaz.tv/lite/x/movie' }, () => gr2++, true);
t('ссылка: повторный выбор той же серии снова идёт через обёртку', gi.calls === 3 && gr2 === 2);


/* ---- ES5: на старых ТВ одна const/стрелка — и весь файл SyntaxError ---- */
function stripJs(src) {
    let out = '', i = 0, n = src.length, prevSig = '';
    while (i < n) {
        const c = src[i], d = src[i + 1];
        if (c === '/' && d === '/') { while (i < n && src[i] !== '\n') i++; continue; }
        if (c === '/' && d === '*') { i = src.indexOf('*/', i + 2); i = i < 0 ? n : i + 2; out += ' '; continue; }
        if (c === '"' || c === "'" || c === '`') {
            if (c === '`') out += '`';
            const q = c; i++;
            while (i < n && src[i] !== q) { if (src[i] === '\\') i++; i++; }
            i++; out += '""'; prevSig = '"'; continue;
        }
        if (c === '/' && !/[\w$)\]"]/.test(prevSig)) {             // регулярное выражение
            i++; let cls = false;
            while (i < n && (src[i] !== '/' || cls)) { if (src[i] === '\\') i++; else if (src[i] === '[') cls = true; else if (src[i] === ']') cls = false; i++; }
            i++; while (/[a-z]/.test(src[i] || '')) i++; out += '/r/'; prevSig = ')'; continue;
        }
        out += c; if (!/\s/.test(c)) prevSig = c; i++;
    }
    return out;
}
const ES6 = [[/=>/, 'стрелка =>'], [/\blet\s+[\w$[{]/, 'let'], [/\bconst\s+[\w$[{]/, 'const'], [/`/, 'шаблонная строка'],
    [/\?\.[^\d]/, '?.'], [/\?\?/, '??'], [/\bclass\s+[\w$]+\s*[{e]/, 'class'], [/\.\.\.[\w$[(]/, '...']];
fs.readdirSync(SRC).filter(f => /\.js$/.test(f) && f !== 'app.js').forEach(f => {
    const code = stripJs(fs.readFileSync(path.join(SRC, f), 'utf8'));
    const bad = ES6.filter(r => r[0].test(code)).map(r => r[1]);
    t('ES5: ' + f + (bad.length ? ' — ' + bad.join(', ') : ''), !bad.length);
});


/* ---- playerguard.js: подгрузка буфера — не зависание ---- */
function guardEnv(opt) {
    opt = opt || {};
    let now = 0, timers = [], tid = 0;
    const set = (fn, ms, rep) => { timers.push({ id: ++tid, at: now + ms, fn, rep: rep ? ms : 0 }); return tid; };
    const clock = { run(ms) { const end = now + ms; for (;;) { timers.sort((a, b) => a.at - b.at); const x = timers[0]; if (!x || x.at > end) break; now = x.at; if (x.rep) x.at += x.rep; else timers.shift(); x.fn(); } now = end; } };
    const H = {}, follow = name => (ev, fn) => { (H[name + ':' + ev] = H[name + ':' + ev] || []).push(fn); };
    const notes = [], events = [];
    const av = { setListener(l) { this.l = l; }, prepareAsync(ok, fail) { this.fail = fail; },
        play() { if (this.throwPlay) { const e = new Error('PLAYER_ERROR_INVALID_STATE'); e.name = 'InvalidStateError'; throw e; } } };
    const ls = {}, store = { player: 'tizen', player_hls_method: 'application' }, plays = [];
    const w = { localStorage: opt.tizen ? { getItem: k => (k in ls ? ls[k] : null), setItem: (k, v) => { ls[k] = String(v); }, removeItem: k => { delete ls[k]; } } : { getItem: () => null, setItem() {} },
        addEventListener() {}, webapis: { avplay: av } };
    const Lampa = { Noty: { show: t => notes.push(t) }, Player: { listener: { follow: follow('player') }, opened: () => true, playdata: () => (opt.playdata || { url: 'http://cdn/1080.m3u8', quality: { '1080p': 'http://cdn/1080.m3u8', '720p': 'http://cdn/720.m3u8' } }), close() { events.push('close'); } },
        PlayerVideo: { listener: { follow: follow('video') }, video: () => ({}), to: t2 => events.push('to ' + t2) }, PlayerPanel: { listener: { follow: follow('panel'), send: (ev, d) => { if (opt.tizen) events.push(ev + ' ' + d.url); else throw new Error('нет'); } } }, SettingsApi: null };
    if (opt.tizen) {
        Lampa.Platform = { is: n => n === 'tizen' };
        Lampa.Storage = { field: k => store[k], set: (k, v) => { store[k] = v; } };
        Lampa.PlayerPlaylist = { get: () => [{ url: 'next' }] };
        Lampa.Player.play = d => { plays.push(d.url); (H['player:start'] || []).forEach(f => f(d)); };
        Lampa.Player.playlist = () => {};
    }
    const doc = { hidden: false, addEventListener: (ev, fn) => { (H['doc:' + ev] = H['doc:' + ev] || []).push(fn); } };
    const ctx = { window: w, Lampa, document: doc, navigator: { onLine: true }, console: { log() {} },
        setTimeout: (f, ms) => set(f, ms || 0), clearTimeout: id => { timers = timers.filter(x => x.id !== id); }, setInterval: (f, ms) => set(f, ms, true), clearInterval: id => { timers = timers.filter(x => x.id !== id); },
        Date: { now: () => now }, Math, JSON, String, Object, Array, parseFloat, parseInt, isNaN };
    if (opt.bsfix) { w.BSFix = opt.bsfix; ctx.BSFix = opt.bsfix; ctx.$ = () => ({ addClass() {} }); }
    w.window = w; vm.createContext(ctx);
    vm.runInContext(fs.readFileSync(path.join(SRC, 'playerguard.js'), 'utf8') + ';this.M=BSGuard;', ctx);
    ctx.M.start();
    const fire = (k, d) => (H[k] || []).forEach(f => f(d));
    return { M: ctx.M, clock, fire, notes, events, av, store, plays, ls, doc, w, ctx };
}
{
    // Видео шло и встало посреди фильма: сначала подталкиваем на то же место, потом — перезапуск того же потока
    // встроенный плеер: подталкивание помогает (перемотка заново запрашивает кусок)
    const gi = guardEnv({ tizen: true }); gi.store.player = 'inner'; gi.ls.bs_player_auto = 'false';
    gi.fire('player:start', { url: 'http://cdn/film.mp4' });
    for (let k = 1; k <= 30; k++) { gi.clock.run(1000); gi.fire('video:timeupdate', { current: k }); }
    gi.clock.run(9000);
    t('зависание: встроенный плеер — через ~8 с без движения подталкивание на то же место', gi.events.indexOf('to 30.1') >= 0 && !gi.events.some(e => /^quality/.test(e)));
    gi.ctx.Lampa.PlayerVideo.video = () => ({ paused: false });
    gi.fire('video:pause'); gi.fire('video:rewind'); gi.fire('video:play');   // перемотка: «пауза», «перемотал», «играю» — видео стоит
    gi.fire('video:timeupdate', { current: 0 }); gi.clock.run(500); gi.fire('video:timeupdate', { current: 30.1 });   // эхо перемотки
    gi.clock.run(13000);
    t('зависание: эхо перемотки (0, то же место, ложная «пауза») — не «пошло», перезапуск всё равно вовремя', gi.events.filter(e => /^quality/.test(e)).length === 1 && gi.events.filter(e => /^to /.test(e)).length === 1);
    // плеер ТВ: подталкивание ему не помогает (опыт на ТВ) — сразу перезапуск
    const g = guardEnv({ tizen: true });
    g.fire('player:start', { url: 'http://cdn/film.mp4' });
    for (let k = 1; k <= 30; k++) { g.clock.run(1000); g.fire('video:timeupdate', { current: k }); }
    g.clock.run(22000);
    t('зависание: плеер ТВ — без подталкивания, через ~20 с перезапуск того же потока', !g.events.some(e => /^to /.test(e)) && g.events.filter(e => /^quality/.test(e)).length === 1);
    for (let k = 31; k <= 40; k++) { g.clock.run(1000); g.fire('video:timeupdate', { current: k }); }
    for (let k = 41; k <= 700; k++) { g.clock.run(1000); g.fire('video:timeupdate', { current: k }); }   // 11 минут фильм шёл без помех
    g.clock.run(22000);
    const q = g.events.filter(e => /^quality/.test(e));
    t('зависание: снова через 10+ минут — опять перезапуск того же потока, а не сразу хуже качество', q.length === 2 && q[1] === q[0]);
}
{
    // Поток HLS «авто» (общего плейлиста нет в списке качеств): после неудачного перезапуска качество — ВНИЗ, не 2160p
    const g = guardEnv({ tizen: true, playdata: { url: 'http://cdn/master.m3u8', quality: { '2160p': 'http://cdn/2160.m3u8', '1080p': 'http://cdn/1080.m3u8', '720p': 'http://cdn/720.m3u8' } } });
    g.fire('player:start', { url: 'http://cdn/master.m3u8' });
    for (let k = 1; k <= 30; k++) { g.clock.run(1000); g.fire('video:timeupdate', { current: k }); }
    g.clock.run(22000);                                             // встало: подталкивание, перезапуск того же
    g.clock.run(30000);                                             // и после перезапуска не пошло — смена качества
    const q = g.events.filter(e => /^quality/.test(e));
    t('качество: поток «авто» встал — сначала тот же поток, потом ниже (720p), а не 2160p', q.length >= 2 && q[0] === 'quality http://cdn/master.m3u8' && q[1] === 'quality http://cdn/720.m3u8');
}

{
    // Lampa ставит свой слушатель AVPlay; его onerror до сторожа не доходит — сторож берёт ошибку у AVPlay сам
    const g = guardEnv(), lampaSeen = [];
    g.av.setListener({ onerror: t => lampaSeen.push(t) });
    g.fire('player:start', { url: 'http://cdn/1080.m3u8' }); g.clock.run(3000);
    g.av.l.onerror('PLAYER_ERROR_CONNECTION_FAILED'); g.clock.run(8000);
    t('сторож: ошибка AVPlay — вмешивается через ~9 с, а не через 25', g.notes.length > 0 && lampaSeen.length === 1);
    const g2 = guardEnv();
    g2.fire('player:start', { url: 'http://cdn/1080.m3u8' }); g2.clock.run(3000);
    g2.av.prepareAsync(() => {}, () => {}); g2.av.fail({ name: 'PLAYER_ERROR_CONNECTION_FAILED' }); g2.clock.run(8000);
    t('сторож: сбой prepareAsync — тоже', g2.notes.length > 0);
    const g3 = guardEnv();
    g3.fire('player:start', { url: 'http://cdn/1080.m3u8' }); g3.clock.run(11000);
    t('сторож: без ошибки за 11 с не вмешивается', g3.notes.length === 0);
    const g4 = guardEnv(); g4.av.setListener({});
    g4.fire('player:start', { url: 'http://cdn/1080.m3u8' }); g4.av.l.onbufferingstart(); g4.clock.run(1000);
    g4.fire('video:timeupdate', { current: 1 }); g4.clock.run(500); g4.fire('video:timeupdate', { current: 2 });
    g4.av.l.onbufferingstart();
    t('сторож: остановки на подгрузку считаются только после старта видео', g4.M.stalls() === 1);
    // INVALID_STATE из play() бывает и у рабочих каналов (TV Skaz на ТВ: поток пошёл сам через 6,6 с) — не ошибка
    const g5 = guardEnv();
    g5.fire('player:start', { url: 'http://cdn/1080.m3u8' }); g5.clock.run(500);
    g5.av.throwPlay = true;
    try { g5.av.play(); } catch (e) {}
    g5.clock.run(3500);
    t('сторож: исключение из play() не считается ошибкой — рабочий канал не перезапускаем', g5.notes.length === 0);
    const g7 = guardEnv(); g7.av.setListener({});
    g7.fire('player:start', { url: 'http://cdn/1080.m3u8' }); g7.clock.run(500);
    g7.av.l.onerror('PLAYER_ERROR_CONNECTION_FAILED'); g7.clock.run(3500);
    t('сторож: обрыв соединения до картинки — вмешивается за ~3 с', g7.notes.length > 0);
    const g6 = guardEnv(); g6.av.setListener({});
    g6.fire('player:start', { url: 'http://cdn/1080.m3u8' }); g6.clock.run(500);
    g6.fire('video:timeupdate', { current: 1 }); g6.clock.run(500); g6.fire('video:timeupdate', { current: 2 });
    for (let k = 3; k < 6; k++) { g6.clock.run(500); g6.fire('video:timeupdate', { current: k }); }
    g6.av.l.onerror('PLAYER_ERROR_CONNECTION_FAILED');
    for (let k = 6; k < 12; k++) { g6.clock.run(500); g6.fire('video:timeupdate', { current: k }); }
    t('сторож: ошибка во время просмотра — даём плееру 6 с восстановиться (не дёргаем за 3 с)', g6.notes.length === 0);
}
{
    // Плеер ТВ не запустил .m3u8 — та же серия во встроенном плеере (hls.js); сервер запоминается
    const g = guardEnv({ tizen: true });
    g.fire('player:start', { url: 'http://cdn/1080.m3u8' }); g.clock.run(4000);
    t('HLS: через 3 с без картинки — подсказка, что идёт подключение', g.notes.some(n => /Подключаюсь к потоку/.test(n)) && g.store.player === 'tizen');
    g.clock.run(3000);
    t('HLS: AVPlay молчит (ни одного сигнала загрузки) 6 с — встроенный плеер с hls.js, та же серия',
        g.store.player === 'inner' && g.store.player_hls_method === 'hlsjs' && g.events.indexOf('quality http://cdn/1080.m3u8') >= 0);
    t('HLS: плеер не закрывается и серия не перезапускается', g.events.indexOf('close') < 0 && g.plays.length === 0);
    g.clock.run(9000);
    t('HLS: во встроенном второй раз на встроенный не переключает', g.events.filter(e => /^quality/.test(e)).length <= 2 && g.store.player === 'inner');
    g.fire('player:destroy');                                       // закрытие плеера, открытого заново, — уже после повтора
    t('HLS: после просмотра настройки плеера — как были', g.store.player === 'tizen' && g.store.player_hls_method === 'application');
    t('HLS: сервер видео запомнен', g.M._hls.learned('http://cdn/720.m3u8'));
    g.fire('player:start', { url: 'http://cdn/480.m3u8' });
    t('HLS: с запомненного сервера — сразу встроенный плеер', g.store.player === 'inner');
    g.fire('player:destroy');
    g.fire('player:start', { url: 'http://other.net/a/1080.mp4' });
    t('HLS: файл mp4 и другой сервер — плеер ТВ', g.store.player === 'tizen');
    const g4 = guardEnv({ tizen: true });
    g4.fire('player:start', { url: 'http://cdn/1080.m3u8', iptv: true, timeline: {} }); g4.clock.run(11000);
    t('HLS: фильм с пометкой iptv (так делает Skaz) — не канал: запасной плеер срабатывает', g4.store.player === 'inner');
    const g5 = guardEnv({ tizen: true });
    g5.fire('player:start', { url: 'http://cdn/1080.m3u8', iptv: true }); g5.clock.run(26000);
    t('HLS: настоящий ТВ-канал — только переподключение, плеер не меняем', g5.store.player === 'tizen' && g5.notes.some(n => /Канал/.test(n)));
    const g6 = guardEnv({ tizen: true }); g6.av.setListener({});
    g6.fire('player:start', { url: 'http://cdn/1080.m3u8' }); g6.clock.run(2000); g6.av.l.onbufferingstart(); g6.clock.run(6000);
    t('HLS: AVPlay грузит данные — 6 с не переключаем, ждём до 10', g6.store.player === 'tizen');
    g6.clock.run(3000);
    t('HLS: …но и через 10 с без картинки — встроенный', g6.store.player === 'inner');
    t('HLS: сервер-IP запоминается целиком', g6.M._hls.hostKey('http://10.1.2.3:8080/a.m3u8') === '10.1.2.3');
    const g7 = guardEnv({ tizen: true }); g7.store.player = 'inner'; g7.store.player_hls_method = 'hlsjs';
    g7.fire('player:start', { url: 'http://new.net/1080.m3u8' });
    t('автовыбор: вручную стоит «Встроенный» — новый сервер всё равно начинает с плеера ТВ', g7.store.player === 'tizen');
    g7.clock.run(7000);
    t('автовыбор: …и при сбое переходит на встроенный', g7.store.player === 'inner');
    g7.fire('player:destroy');
    t('автовыбор: после просмотра ручная настройка возвращается', g7.store.player === 'inner' && g7.store.player_hls_method === 'hlsjs' && !g7.ls.bs_player_forced);
    const g8 = guardEnv({ tizen: true }); g8.ls.bs_player_auto = 'false'; g8.store.player = 'inner';
    g8.fire('player:start', { url: 'http://new.net/1080.m3u8' });
    t('автовыбор выключен: ручной «Встроенный» не трогаем', g8.store.player === 'inner');
    const g3 = guardEnv({ tizen: true });
    g3.fire('player:start', { url: 'http://slow.net/a.m3u8' }); g3.clock.run(6000); g3.fire('player:destroy');
    t('HLS: закрыли, не дождавшись (6 с), — сервер запомнен', g3.M._hls.learned('http://cdn/b.m3u8'));
    const g2 = guardEnv({ tizen: true });
    g2.fire('player:start', { url: 'http://cdn/film.mp4' }); g2.clock.run(16000);
    t('HLS: mp4 через 15 с не трогаем (ждём обычные 25 с)', g2.store.player === 'tizen' && g2.events.length === 0);
    t('HLS: распознаём поток и сервер', g2.M._hls.isHls('https://a.b/hls/x') && g2.M._hls.isHls('https://a.b/x.m3u8?t=1') && !g2.M._hls.isHls('https://a.b/x.mp4') &&
        g2.M._hls.hostKey('https://4c-2f-63-r505.vkvideo.cloud/0/x.m3u8') === 'vkvideo.cloud');
}
{
    // Канал не отвечает: переподключение → другой адрес того же канала (BSIptv) → закрытие
    const pd = { title: 'Tashkent HD', url: 'http://ch/1.m3u8', tv: true, iptv: true, quality: { auto: 'http://ch/1.m3u8' } };
    let warmed = 0; const seen = [], ev = [], nt = [];
    const bsiptv = {
        warm() { warmed++; },
        alt(name, url, tried) { seen.push(name + '|' + url + '|' + tried.join(','));
            if (name !== 'Tashkent HD' || url !== 'http://ch/1.m3u8') return null;
            for (const u of ['http://ch/2.m3u8', 'http://ch/3.m3u8']) if (tried.indexOf(u) < 0) return u;
            return null; }
    };
    const g = guardEnv({ tizen: true });
    g.w.BSIptv = bsiptv;
    g.ctx.Lampa.Noty = { show: t => nt.push(t) };
    // как в Lampa: send('quality') доходит и до слушателя панели — по нему сторож помнит перебранные адреса
    g.ctx.Lampa.PlayerPanel.listener.send = (e, d) => { ev.push(e + ' ' + d.url); if (e === 'quality') g.fire('panel:quality', d); };
    g.ctx.Lampa.Player.playdata = () => pd;
    g.fire('player:start', { title: 'Tashkent HD', url: 'http://ch/1.m3u8', tv: true, iptv: true }); g.clock.run(500);
    t('канал: при старте строится индекс запасных адресов (BSIptv.warm)', warmed >= 1);
    g.fire('video:error', { fatal: true }); g.clock.run(3500);
    t('канал: первая беда — переподключение к тому же адресу',
        ev.indexOf('quality http://ch/1.m3u8') >= 0 && nt.some(n => /переподключаюсь/.test(n)) && g.events.indexOf('close') < 0);
    g.fire('video:error', { fatal: true }); g.clock.run(7000);
    t('канал: не помогло — другой адрес того же канала (название канала дошло до поиска)',
        ev.indexOf('quality http://ch/2.m3u8') >= 0 && nt.some(n => /другой источник/.test(n)) &&
        seen.length === 1 && seen[0] === 'Tashkent HD|http://ch/1.m3u8|http://ch/1.m3u8' && g.events.indexOf('close') < 0);
    g.fire('video:error', { fatal: true }); g.clock.run(7000);
    t('канал: не помог и второй адрес — пробуем третий', ev.indexOf('quality http://ch/3.m3u8') >= 0 && g.events.indexOf('close') < 0);
    g.fire('video:error', { fatal: true }); g.clock.run(7000);
    t('канал: адреса кончились — закрываем плеер с подсказкой', g.events.indexOf('close') >= 0 && nt.some(n => /Канал не работает/.test(n)));
}
{
    // Запасных адресов нет — как раньше: одно переподключение и закрытие
    const pd = { title: 'Solo', url: 'http://ch/9.m3u8', tv: true, iptv: true };
    const ev = [], nt = [];
    const g = guardEnv({ tizen: true });
    g.w.BSIptv = { warm() {}, alt: () => null };
    g.ctx.Lampa.Noty = { show: t => nt.push(t) };
    g.ctx.Lampa.PlayerPanel.listener.send = (e, d) => { ev.push(e + ' ' + d.url); if (e === 'quality') g.fire('panel:quality', d); };
    g.ctx.Lampa.Player.playdata = () => pd;
    g.fire('player:start', { title: 'Solo', url: 'http://ch/9.m3u8', tv: true, iptv: true }); g.clock.run(500);
    g.fire('video:error', { fatal: true }); g.clock.run(7000);
    t('канал: без запасных адресов — только переподключение к тому же адресу',
        ev.indexOf('quality http://ch/9.m3u8') >= 0 && ev.length === 1);
    g.clock.run(7000); g.clock.run(5000);
    t('канал: без запасных адресов — дальше закрытие', g.events.filter(e => e === 'close').length === 1 && nt.some(n => /Канал не работает/.test(n)));
}
let G = guardEnv();
G.fire('player:start', { url: 'http://cdn/1080.m3u8' }); G.clock.run(1000);
G.fire('video:timeupdate', { current: 1 }); G.clock.run(500); G.fire('video:timeupdate', { current: 2 });   // видео шло
for (let p = 5; p <= 95; p += 5) { G.clock.run(3000); G.fire('video:progress', { down: p + '%' }); }       // 57 с: стоит, но буфер растёт
t('сторож: пока буфер набирается — не трогает поток', G.notes.length === 0 && G.events.length === 0);
G = guardEnv();
G.fire('player:start', { url: 'http://cdn/1080.m3u8' }); G.clock.run(1000);
G.fire('video:timeupdate', { current: 1 }); G.clock.run(500); G.fire('video:timeupdate', { current: 2 });
G.clock.run(25000);
t('сторож: стоит и буфер не растёт — вмешивается (перезапуск/качество)', G.notes.length > 0);

{
    // возврат из Smart Hub: Lampa 3.3.7 сама восстанавливает AVPlay (restoreAsync, до 15 с) — сторож не мешает
    const back = g => { g.doc.hidden = true; g.fire('doc:visibilitychange'); g.clock.run(60000); g.doc.hidden = false; g.fire('doc:visibilitychange'); };
    let g = guardEnv();
    g.fire('player:start', { url: 'http://cdn/1080.m3u8' }); g.clock.run(1000);
    for (let k = 1; k <= 10; k++) { g.fire('video:timeupdate', { current: k }); g.clock.run(500); }
    back(g);
    g.clock.run(22000);
    t('Smart Hub: вернулись — 22 с без картинки (дольше 20 с PLAY_LIMIT) поток не трогаем, Lampa восстанавливает', g.notes.length === 0 && g.events.length === 0);
    g.clock.run(5000);
    t('Smart Hub: не восстановилось и после паузы 25 с — сторож действует как обычно', g.notes.length > 0);
    g = guardEnv();
    g.fire('player:start', { url: 'http://cdn/1080.m3u8' }); g.clock.run(1000);
    for (let k = 1; k <= 10; k++) { g.fire('video:timeupdate', { current: k }); g.clock.run(500); }
    back(g); g.clock.run(12000);
    for (let k = 11; k <= 60; k++) { g.fire('video:timeupdate', { current: k }); g.clock.run(1000); }
    t('Smart Hub: Lampa восстановила за 12 с — видео идёт, сторож молчит', g.notes.length === 0);
    g = guardEnv(); g.av.setListener({}); g.fire('player:start', { url: 'http://cdn/1080.m3u8' }); g.clock.run(1000);
    for (let k = 1; k <= 10; k++) { g.fire('video:timeupdate', { current: k }); g.clock.run(500); }
    back(g); g.av.l.onerror('PLAYER_ERROR_CONNECTION_FAILED'); g.clock.run(10000);
    t('Smart Hub: ошибка посреди восстановления — до конца паузы не перезапускаем', g.notes.length === 0);
    g.clock.run(17000);
    t('Smart Hub: …после паузы — перезапуск того же потока', g.notes.some(n => /перезапускаю/.test(n)));
    t('Smart Hub: пауза — помощник', g.M._inGrace({ graceUntil: 10 }, 5) && !g.M._inGrace({ graceUntil: 10 }, 11) && !g.M._inGrace({ graceUntil: 0 }, 1));
    // слушатель AVPlay не оборачиваем дважды
    const g2 = guardEnv(), seen = [];
    g2.M._hookAvplay(); g2.M._hookAvplay();
    g2.av.setListener({ onerror: x => seen.push(x) }); g2.fire('player:start', { url: 'http://cdn/1080.m3u8' });
    g2.av.l.onerror('E'); g2.av.prepareAsync(() => {}, () => seen.push('p')); g2.av.fail({ name: 'X' });
    t('сторож: повторный hookAvplay — слушатель и prepareAsync обёрнуты один раз', seen.join() === 'E,p' && g2.av.setListener.__bsGuard && g2.av.prepareAsync.__bsGuard);
    // M8: чужой скрипт обернул наш setListener — на 'start' плеера обёртка снова наша, остановка считается один раз
    const g3 = guardEnv(), o3 = g3.av.setListener, op3 = g3.av.prepareAsync;
    g3.av.setListener = function (l) { return o3.call(this, l); }; g3.av.prepareAsync = function (ok, fail) { return op3.call(this, ok, fail); };
    g3.fire('player:start', { url: 'http://cdn/1080.m3u8' }); g3.clock.run(1000);
    for (let k = 1; k <= 10; k++) { g3.fire('video:timeupdate', { current: k }); g3.clock.run(500); }
    const st3 = g3.M.stalls(); g3.av.setListener({ onbufferingstart() {} }); g3.av.l.onbufferingstart();
    t('M8: setListener/prepareAsync заменены — на start плеера снова наши, логика один раз', g3.av.setListener.__bsGuard && g3.av.prepareAsync.__bsGuard && g3.M.stalls() === st3 + 1);
}

/* ---- index.html: плитки Smart Hub не отправляются — первым скриптом, до Lampa (служба превью убрана: её запуск
 *      ТВ превращал значок Lampa в серую заглушку) ---- */
function runGuard() {
    const html = fs.readFileSync(path.join(SRC, 'index.html'), 'utf8');
    const code = html.match(/<script>\s*([\s\S]*?launchAppControl[\s\S]*?)<\/script>/)[1];
    const calls = [];
    const ctx = { window: {}, tizen: { application: { launchAppControl: (c, id) => calls.push(id) } } };
    ctx.window.tizen = ctx.tizen;
    vm.createContext(ctx); vm.runInContext(code, ctx);
    return { app: ctx.tizen.application, calls };
}
const PICK = d => ({ operation: 'http://tizen.org/appcontrol/operation/pick', data: d });
let hg = runGuard();
hg.app.launchAppControl(PICK([{ value: ['ForegroundApp', '{"sections":[]}'] }]), 'x.service');
t('Smart Hub: ряд Lampa не уходит в службу превью', hg.calls.length === 0);
hg.app.launchAppControl({ operation: 'http://tizen.org/appcontrol/operation/view', data: [] }, 'other.app');
t('Smart Hub: остальные запуски приложений проходят', hg.calls.length === 1 && hg.calls[0] === 'other.app');
// служба в пакете одна — наша LampaService (секреты бота, 2.1); служба превью Smart Hub (*.service, use.preview) — нет
t('Smart Hub: в config.xml нет службы превью — только LampaService', (c => !/metadata\/use\.preview/.test(c) && (c.match(/<tizen:service\s/g) || []).length === 1 &&
    /<tizen:service id="0SG81L944p\.LampaService"/.test(c))(fs.readFileSync(path.join(SRC, 'config.xml'), 'utf8')));


/* ---- update.js: новая версия годится, только когда все её файлы уже на CDN ---- */
function updCheck(manifest, head, store, blocked) {
    const ls = Object.assign({}, store || {}), got = [];
    function X() {
        this.open = (m, u) => { this.m = m; this.u = u; };
        this.send = () => {
            if (blocked && blocked(this.u)) return this.onerror();
            if (/version\.json/.test(this.u)) { this.status = manifest ? 200 : 500; this.responseText = manifest ? JSON.stringify(manifest) : 'oops'; }
            else this.status = head(this.u);
            this.onload();
        };
    }
    const w = { localStorage: { getItem: k => (k in ls ? ls[k] : null), setItem: (k, v) => { ls[k] = String(v); }, removeItem: k => { delete ls[k]; } }, location: { reload() {} } };
    const ctx = { window: w, XMLHttpRequest: X, document: { write() {}, createElement: () => ({ style: {} }), body: { appendChild() {} } },
        setInterval: () => 0, clearInterval() {}, setTimeout: () => 0, JSON, Date, Math, String, Number, console: { log() {} } };
    w.window = w; vm.createContext(ctx);
    vm.runInContext(fs.readFileSync(path.join(SRC, 'update.js'), 'utf8'), ctx);
    w.BSUpdate.check((v, m) => { got.push(v, m); });
    return { v: got[0], m: got[1], ls, U: w.BSUpdate };
}
const M46 = { version: '1.7.46', files: ['loader.js', 'bstg.js'], notes: { title: 'Новое', items: ['Пункт 1'] } };
let uc = updCheck(M46, () => 200);
t('обновление: все файлы на CDN — версия готова и запомнена', uc.v === '1.7.46' && JSON.parse(uc.ls.bs_upd).ok === 1 && JSON.parse(uc.ls.bs_upd).m === 0);
uc = updCheck(M46, () => 503);
t('обновление: CDN ещё отвечает 503 — версию не запоминаем (не будет кругов перезагрузок)', uc.v === '' && !uc.ls.bs_upd);
uc = updCheck(M46, u => (/fastly/.test(u) ? 200 : 503));
t('обновление: основной CDN не готов, fastly готов — запоминаем зеркало', uc.v === '1.7.46' && JSON.parse(uc.ls.bs_upd).m === 1);
uc = updCheck(M46, u => (/bstg\.js/.test(u) ? 503 : 200));
t('обновление: хоть один файл не отдаётся — версия не готова', uc.v === '');
uc = updCheck(M46, () => 200, { bs_upd: JSON.stringify({ v: '1.7.46', files: ['loader.js'], ok: 1 }) });
t('обновление: та же версия уже работает — нового нет', uc.v === '');
uc = updCheck(M46, () => 200, { bs_upd_bad: '1.7.46|' + Date.now() });
t('обновление: версия, на которой Lampa не поднялась, — не берём', uc.v === '' && !uc.ls.bs_upd);
uc = updCheck(M46, () => 200, {}, u => /raw\.githubusercontent/.test(u));
t('обновление: GitHub в этой стране закрыт — version.json с jsDelivr, обновление находится', uc.v === '1.7.46');
uc = updCheck(M46, () => 200, {}, u => /version\.json/.test(u));
t('обновление: version.json нигде не отдаётся — тихо ничего', uc.v === '');
uc = updCheck(null, () => 200);
t('обновление: GitHub не ответил — без версии', uc.v === '');
uc = updCheck(M46, () => 200, { bs_upd: JSON.stringify({ v: '1.7.45', files: ['loader.js'], m: 1, ok: 1 }) });
t('обновление: при запуске берём зеркало, где проверка нашла файлы', /fastly\.jsdelivr\.net/.test(uc.U._base));

/* ---- update.js: поэтапная выкатка (next / hold) ---- */
{
    // version — проверенная (её берут и ТВ со старым update.js), next — новая с долей pct
    const R = (pct, extra) => Object.assign({ version: '1.7.45', files: ['loader.js'], next: { version: '1.7.46', files: ['loader.js', 'bstg.js'], pct } }, extra || {});
    let a = updCheck(null, () => 200, { bs_uid: 'aaaaaaaaaaaaaaaa' }).U, b = updCheck(null, () => 200, { bs_uid: 'bbbbbbbbbbbbbbbb' }).U;
    t('выкатка: корзина 0..99, у ТВ одна и та же, у разных ТВ разная', a._bucket('1.7.46') === a._bucket('1.7.46') && a._bucket('1.7.46') >= 0 && a._bucket('1.7.46') < 100 &&
        [...Array(40)].map((_, i) => a._bucket('1.' + i)).join() !== [...Array(40)].map((_, i) => b._bucket('1.' + i)).join());
    let inId = '', outId = '';
    for (let i = 0; i < 400 && (!inId || !outId); i++) {
        const id = ('0000000000000000' + i.toString(16)).slice(-16), U = updCheck(null, () => 200, { bs_uid: id }).U;
        if (U._bucket('1.7.46') < 10) inId = inId || id; else outId = outId || id;
    }
    let u = updCheck(R(10), () => 200, { bs_uid: inId });
    t('выкатка 10%: ТВ в первых 10% — новая версия', u.v === '1.7.46');
    u = updCheck(R(10), () => 200, { bs_uid: outId });
    t('выкатка 10%: остальные — проверенная', u.v === '1.7.45' && JSON.parse(u.ls.bs_upd).v === '1.7.45');
    u = updCheck(R(0), () => 200, { bs_uid: outId, bs_beta: 'true' });
    t('выкатка 0%: ТВ «Получать новые версии первым» (владелец) — новая', u.v === '1.7.46');
    u = updCheck(R(0), () => 200, { bs_uid: inId });
    t('выкатка 0%: никто, кроме владельца', u.v === '1.7.45');
    u = updCheck({ version: '1.7.46', files: ['loader.js'] }, () => 200, { bs_uid: outId });
    t('выкатка: next нет — всем, как раньше', u.v === '1.7.46');
    u = updCheck(R(100, { hold: ['1.7.46'] }), () => 200, { bs_uid: inId, bs_beta: 'true' });
    t('остановка (hold): новую не ставим никому, даже владельцу, — проверенная; список запомнен', u.v === '1.7.45' && JSON.parse(u.ls.bs_upd_hold).join() === '1.7.46');
    u = updCheck(null, () => 200, { bs_upd: JSON.stringify({ v: '1.7.46', files: ['loader.js'], ok: 1 }), bs_upd_hold: JSON.stringify(['1.7.46']) });
    t('остановка: запуск на остановленной версии — сразу пакет, не CDN', u.U._remote === false && u.U._base === '');
    // M4: старая копия version.json с зеркала (без hold) список не сокращает; GitHub — сокращает
    const fromMirror = u2 => /raw\.githubusercontent/.test(u2);
    u = updCheck({ version: '1.7.45', files: ['loader.js'] }, () => 200, { bs_upd_hold: JSON.stringify(['1.7.46']) }, fromMirror);
    t('остановка: старая копия с зеркала без hold — список не стёрт', JSON.parse(u.ls.bs_upd_hold).join() === '1.7.46');
    u = updCheck({ version: '1.7.46', files: ['loader.js'] }, () => 200, { bs_upd_hold: JSON.stringify(['1.7.46']) }, fromMirror);
    t('остановка: старая копия с зеркала предлагает остановленную — не берём', u.v === '' && !u.ls.bs_upd);
    u = updCheck({ version: '1.7.45', files: ['loader.js'] }, () => 200, { bs_upd_hold: JSON.stringify(['1.7.46']) });
    t('остановка: GitHub снял hold — список пуст', JSON.parse(u.ls.bs_upd_hold).length === 0);
    u = updCheck({ version: '1.7.45', files: ['loader.js'] }, () => 200, { bs_upd_hold: JSON.stringify(['1.7.46']), bs_upd_hold_at: JSON.stringify({ '1.7.46': Date.now() - 4 * 86400000 }) }, fromMirror);
    t('остановка: hold, которого нет даже на зеркалах 3 дня, — забыт', JSON.parse(u.ls.bs_upd_hold).length === 0);
    {   // ТВ на остановленной версии, одобренная не новее пакета: запись версии стёрта и версия помечена плохой
        const ls = { bs_upd: JSON.stringify({ v: '1.7.46', files: ['loader.js'], ok: 1 }) }, got = [];
        function X() { this.open = (m2, u2) => { this.u = u2; }; this.send = () => { this.status = 200; this.responseText = JSON.stringify({ version: '1.7.40', files: ['loader.js'], hold: ['1.7.46'] }); this.onload(); }; }
        const w = { localStorage: { getItem: k => (k in ls ? ls[k] : null), setItem: (k, v) => { ls[k] = String(v); }, removeItem: k => { delete ls[k]; } }, location: { reload() {} } };
        const ctx = { window: w, XMLHttpRequest: X, document: { write() {}, createElement: () => ({ style: {} }), body: { appendChild() {} } },
            tizen: { application: { getCurrentApplication: () => ({ appInfo: { version: '1.7.40' } }) } },
            setInterval: () => 0, clearInterval() {}, setTimeout: () => 0, JSON, Date, Math, String, Number, console: { log() {} } };
        w.window = w; vm.createContext(ctx);
        vm.runInContext(fs.readFileSync(path.join(SRC, 'update.js'), 'utf8'), ctx);
        w.BSUpdate.check(v => got.push(v));
        t('остановка: вернуться некуда — bs_upd стёрт, версия плохая (старый ответ зеркала её не вернёт)',
            got[0] === '' && !('bs_upd' in ls) && /^1\.7\.46\|\d+$/.test(ls.bs_upd_bad) && JSON.parse(ls.bs_upd_hold).join() === '1.7.46');
    }
    // старый update.js (из пакета на ТВ) читает только version/files — получает проверенную, а не новую
    const m = R(0);
    t('старые ТВ: в version/files — проверенная, новая только в next', m.version === '1.7.45' && m.files.join() === 'loader.js');
}
/* ---- loader.js: клавиатура — экранная Lampa только на ТВ; в браузере системная, планшет — «Касание» ---- */
function kbStart(o) {
    const src = fs.readFileSync(path.join(SRC, 'loader.js'), 'utf8');
    const fn = src.slice(src.indexOf('function bsIsTv('), src.indexOf('/* Все наши настройки'));
    const ls = Object.assign({}, o.store || {});
    const w = { localStorage: { getItem: k => (k in ls ? ls[k] : null), setItem: (k, x) => { ls[k] = String(x); } } };
    if (o.tizen) w.tizen = {};
    if (o.touch) w.ontouchstart = null;
    const ctx = { window: w, navigator: { userAgent: o.ua || '', maxTouchPoints: o.touch ? 5 : 0 } };
    vm.createContext(ctx); vm.runInContext(fn, ctx);
    return ls;
}
const UA_PC = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140', UA_TAB = 'Mozilla/5.0 (Linux; Android 14; SM-X710) Chrome/140';
let kb = kbStart({ tizen: true, ua: 'Mozilla/5.0 (SMART-TV; Linux; Tizen 6.0)' });
t('клавиатура: ТВ Samsung — экранная Lampa', kb.keyboard_type === 'lampa' && !kb.navigation_type);
kb = kbStart({ ua: 'Mozilla/5.0 (Web0S; Linux/SmartTV) MSX' });
t('клавиатура: другой ТВ (MSX) — экранная Lampa', kb.keyboard_type === 'lampa');
kb = kbStart({ ua: 'Mozilla/5.0 (Linux; Android 11; MiBOX4) Chrome/120' });
t('клавиатура: приставка Android без касаний — экранная Lampa', kb.keyboard_type === 'lampa');
kb = kbStart({ ua: UA_PC, store: { keyboard_type: 'lampa', bs_kb_lampa2: '1' } });
t('клавиатура: компьютер — системная, даже если раньше стояла экранная', kb.keyboard_type === 'integrate' && kb.bs_kb_web === '1' && !kb.navigation_type);
kb = kbStart({ ua: UA_PC, store: { bs_kb_web: '1', keyboard_type: 'lampa' } });
t('клавиатура: в браузере выбрали экранную сами — не трогаем', kb.keyboard_type === 'lampa');
kb = kbStart({ ua: UA_TAB, touch: true });
t('планшет: системная клавиатура и управление «Касание»', kb.keyboard_type === 'integrate' && kb.navigation_type === 'touch' && kb.is_true_mobile === 'true');
kb = kbStart({ ua: UA_TAB, touch: true, store: { navigation_type: 'mouse' } });
t('планшет: выбрали управление сами — не трогаем', kb.navigation_type === 'mouse' && kb.bs_touch_web === '1');
kb = kbStart({ ua: UA_PC, touch: true });
t('компьютер с сенсорным экраном — управление не трогаем', !kb.navigation_type);
kb = kbStart({ ua: UA_PC });
t('браузер: заставка «Природа» вместо «Aerial» (видео Apple браузеры не грузят)', kb.screensaver_type === 'nature' && kb.bs_ss_web === '1');
kb = kbStart({ ua: UA_PC, store: { screensaver_type: 'cub' } });
t('браузер: свою заставку не трогаем', kb.screensaver_type === 'cub');
kb = kbStart({ tizen: true, ua: 'Mozilla/5.0 (SMART-TV; Linux; Tizen 6.0)' });
t('ТВ: заставку не трогаем', !kb.screensaver_type);

/* ---- loader.js: «Проверить и обновить» — «что нового» в окно, согласие даёт «плохой» версии ещё шанс ---- */
function ghCheck(v, m, store) {
    const src = fs.readFileSync(path.join(SRC, 'loader.js'), 'utf8');
    const fn = src.slice(src.indexOf('function bsGhCheck('), src.indexOf('function bsEsc('));
    const ls = Object.assign({}, store || {}), got = [];
    const ctx = { window: { localStorage: { getItem: k => (k in ls ? ls[k] : null), setItem: (k, x) => { ls[k] = String(x); }, removeItem: k => { delete ls[k]; } },
        BSUpdate: { check: cb => cb(v, m) } }, setTimeout: () => 0, Date, JSON, String, Object };
    ctx.BSUpdate = ctx.window.BSUpdate;
    vm.createContext(ctx); vm.runInContext(fn + ';bsGhCheck((v, info) => { got.push(v); got.push(info); });', Object.assign(ctx, { got }));
    return { v: got[0], info: got[1], ls };
}
let ghc = ghCheck('1.7.46', M46);
t('проверить и обновить: «что нового» пришло в окно', ghc.v === '1.7.46' && ghc.info.notes.title === 'Новое' && ghc.info.notes.items.length === 1);
ghc = ghCheck('', null);
t('проверить и обновить: нового нет — без окна', ghc.v === '' && !ghc.info);
ghc = ghCheck('1.7.46', M46, { bs_upd_bad: '1.7.46|1', bs_upd_skip: '999' });
ghc.info.apply();
t('проверить и обновить: согласились — «плохой» версии даём ещё шанс', !ghc.ls.bs_upd_bad && !ghc.ls.bs_upd_skip);

/* ---- loader.js: «Проверить и обновить» — честный ответ, когда обновлять нечего ---- */
{
    const src = fs.readFileSync(path.join(SRC, 'loader.js'), 'utf8');
    const fn = src.slice(src.indexOf('function bsNoUpdateText('), src.indexOf('function bsCheckNow(')) + src.slice(src.indexOf('function bsVerNum('), src.indexOf('/** Новая версия функций уже проверена'));
    const ctx = {}; vm.createContext(ctx); vm.runInContext(fn + ';this.f = bsNoUpdateText;', ctx);
    t('проверка: последняя версия — так и говорим, с номерами', ctx.f('2.2.4', true, '2.2.4', '3.3.7') === 'Обновлений нет — у вас последняя версия: Sunic Apps 2.2.4 · Lampa 3.3.7');
    t('проверка: GitHub не ответил — не «обновлений нет»', /GitHub не ответил/.test(ctx.f('', true, '2.2.4', '3.3.7')));
    t('проверка: ничего не ответило — про интернет', /не ответил — проверьте интернет/.test(ctx.f('', false, '2.2.4', '3.3.7')));
    t('проверка: вышла новее, файлы ещё не готовы — встанет сама', /Вышла новая версия Sunic Apps 2.2.5.*установится сама/.test(ctx.f('2.2.5', true, '2.2.4', '3.3.7')));
    t('проверка: обновление с GitHub выключено — подсказываем, где включить', /включите «Автообновление Sunic Apps»/.test(ctx.f('2.2.5', true, '2.2.4', '3.3.7', true)));
}

/* ---- loader.js: «Проверить и обновить» — последняя версия и с sunic.stream, когда GitHub и jsDelivr закрыты ---- */
{
    const src = fs.readFileSync(path.join(SRC, 'loader.js'), 'utf8');
    const fn = src.slice(src.indexOf('var BS_LATEST_URLS'), src.indexOf('function bsFnRunning('));
    const asked = [], got = [];
    const ctx = { Date, JSON, String, checkConnection: (u, ok, err) => { asked.push(u); if (/sunic\.stream\/gh\//.test(u)) ok({ responseText: '{"version":"2.4.7"}' }); else err(); } };
    vm.createContext(ctx); vm.runInContext(fn + ';bsLatestVersion(function (v) { got.push(v); });', Object.assign(ctx, { got }));
    t('проверка: GitHub и jsDelivr не ответили — версия с sunic.stream/gh', got.join() === '2.4.7' && asked.length === 3);
}

/* ---- loader.js: обновления не ставятся на глазах — одним перезапуском, когда Lampa ушла в фон ---- */
function applyEnv(opt) {
    const src = fs.readFileSync(path.join(SRC, 'loader.js'), 'utf8');
    const fn = src.slice(src.indexOf('function bsApplyUpdate('), src.indexOf('function bsUpdateCheck('));
    const ls = Object.assign({}, opt.store || {}), notes = [], env = { reloads: 0 };
    const ctx = { window: { localStorage: { getItem: k => (k in ls ? ls[k] : null), setItem: (k, x) => { ls[k] = String(x); }, removeItem: k => { delete ls[k]; } } },
        document: { hidden: !!opt.hidden }, location: { reload: () => { env.reloads++; } }, Date, JSON, String, parseInt,
        bsNoty: t => notes.push(t), bsPlayerOpen: () => !!opt.player, bsUpdatePending: null, bsRunningVersion: () => opt.running || '3.3.6', console: { log() {} },
        setTimeout: f => f(), $: () => ({ length: opt.modal ? 1 : 0, hasClass: () => false }), Lampa: { Controller: { enabled: () => ({ name: 'content' }) } },
        bsUpdateDialog: (v, info, lv, yes) => { env.dialogs = (env.dialogs || []).concat(v); env.yes = yes; } };
    vm.createContext(ctx); vm.runInContext(fn + ';this.apply = bsApplyUpdate; this.hide = bsReloadForUpdate; this.fn = bsFnPending; this.offer = bsOfferUpdate; this.later = bsOfferLater;', ctx);
    return { ctx, env, notes, ls };
}
let ae = applyEnv({});
ae.ctx.apply({ hash: 'h2', app_version: '3.3.7' }); ae.ctx.apply({ hash: 'h3', app_version: '3.3.8' });
t('обновления: Lampa на экране — не перезапускаем, говорим один раз', ae.env.reloads === 0 && ae.notes.length === 1);
ae.ctx.document.hidden = true; ae.ctx.hide();
t('обновления: ушли из Lampa — одна перезагрузка на всё готовое', ae.env.reloads === 1);
ae.ctx.hide();
t('обновления: не чаще раза в 10 минут — без кругов', ae.env.reloads === 1);
ae = applyEnv({ hidden: true, player: true }); ae.ctx.apply({ hash: 'h2' });
t('обновления: видео открыто — не перезапускаем даже в фоне', ae.env.reloads === 0);
ae = applyEnv({ hidden: true, store: { bs_upd: JSON.stringify({ v: '9.9.9', files: ['loader.js'], ok: 1 }) } });
t('обновления: версия функций без окна «что нового» молча не ставится', ae.ctx.hide() === false && ae.env.reloads === 0);
ae = applyEnv({ hidden: true, store: { bs_upd: JSON.stringify({ v: '9.9.9', files: ['loader.js'], ok: 1 }), bs_upd_asked: '9.9.9' } });
t('обновления: окно показали («Позже») — ставится при уходе в фон', ae.ctx.hide() === true && ae.env.reloads === 1);
ae = applyEnv({});
ae.ctx.offer('2.2.3', { notes: { title: 'x', items: [] }, apply() { ae.env.applied = 1; } });
t('обновления: нашли новую — окно «что нового» с кнопкой, один раз', ae.env.dialogs.join() === '2.2.3' && ae.ls.bs_upd_asked === '2.2.3');
ae.ctx.offer('2.2.3', null);
t('обновления: второй раз то же окно не показываем', ae.env.dialogs.length === 1);
ae.env.yes();
t('обновления: «Обновить сейчас» — перезапуск с новой версией', ae.env.applied === 1 && ae.env.reloads === 1);
ae = applyEnv({ player: true });
ae.ctx.offer('2.2.3', null);
t('обновления: во время видео окно не показываем', !ae.env.dialogs && !ae.ls.bs_upd_asked);
ae.ctx.bsPlayerOpen = () => false; ae.ctx.later();
t('обновления: …а после выхода из плеера — показываем', (ae.env.dialogs || []).join() === '2.2.3');
ae = applyEnv({ modal: true }); ae.ctx.offer('2.2.3', null);
t('обновления: поверх другого окна не показываем', !ae.env.dialogs);
ae = applyEnv({ hidden: true, store: { bs_upd: JSON.stringify({ v: '9.9.9', files: ['loader.js'] }) } });
t('обновления: непроверенная версия функций (без ok) — не перезапускаем', ae.ctx.hide() === false && ae.env.reloads === 0);


/* ---- bstg.js: шифрование и подпись сообщений через ntfy ---- */
{
    const store = { bs_tg_token: '123456789:' + 'AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw' };
    const ls = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
    const ctx = { console: { log() {} }, Date, Math, JSON, String, Object, Array, parseInt, setTimeout, setInterval, Uint8Array,
        btoa: s => Buffer.from(s, 'binary').toString('base64'), atob: s => Buffer.from(s, 'base64').toString('binary'),
        unescape, escape, encodeURIComponent, decodeURIComponent };
    ctx.window = ctx; ctx.localStorage = ls; ctx.crypto = require('crypto').webcrypto;
    vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(SRC, 'bstg.js'), 'utf8') + ';this.M=BSTelegram;', ctx);
    const T = ctx.M, C = T._crypt;
    t('шифр: SHA-256 и HMAC — эталонные значения', C.hex(C.sha256(C.bytes('abc'))) === 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad' &&
        C.hex(C.hmac(C.bytes('Jefe'), C.bytes('what do ya want for nothing?'))) === '5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843');
    const k = T._busKey(), msg = { t: 'open', from: 'tv2', name: 'Зал', ts: Date.now() };
    const sealed = JSON.stringify(C.seal(k, JSON.stringify(msg)));
    t('канал ТВ: своё зашифрованное сообщение читается', T._busOpen(sealed).name === 'Зал');
    t('канал ТВ: повтор того же сообщения — отброшен', T._busOpen(sealed) === null);
    {   // канал ТВ: служба (Lampa закрыта) и страница — один шифр
        const SVx = require(path.join(SRC, 'service', 'service.js'))._test, kb = Buffer.from(T._busKey());
        const fromSvc = SVx.seal(kb, JSON.stringify({ t: 'hello', from: 'svc1', name: 'Офис', svc: 1, ts: Date.now() }));
        t('канал ТВ: «я здесь» от службы читает страница', (m => !!m && m.svc === 1 && m.name === 'Офис')(T._busOpen(JSON.stringify(fromSvc))));
        t('канал ТВ: команду страницы читает служба', JSON.parse(SVx.unseal(kb, C.seal(T._busKey(), JSON.stringify({ t: 'open', to: 'x' })))).t === 'open');
        t('канал ТВ: служба — чужой ключ не читает', SVx.unseal(Buffer.from(C.key('other')), C.seal(T._busKey(), 'x')) === null);
        T._onBus({ t: 'hello', from: 'lead1', name: 'Зал', leader: true, fg: true });
        t('бот: главный на экране — его не отнимаем', T._leaderOnScreen() === true);
        T._onBus({ t: 'hello', from: 'lead1', name: 'Зал', fg: false, svc: 1, pw: 'standby' });
        t('бот: у главного Lampa закрыта (ответила служба) — бот забирает ТВ на экране', T._leaderOnScreen() === false);
    }
    t('канал ТВ: чужой ключ (без токена) — отброшено', T._busOpen(JSON.stringify(C.seal(C.key('other'), JSON.stringify(msg)))) === null);
    const tampered = C.seal(k, JSON.stringify(msg)); tampered.c = tampered.c.slice(0, -4) + (tampered.c.slice(-4) === 'AAAA' ? 'BBBB' : 'AAAA');
    t('канал ТВ: изменённое сообщение — отброшено', T._busOpen(JSON.stringify(tampered)) === null);
    t('канал ТВ: сообщение суточной давности — отброшено', T._busOpen(JSON.stringify(C.seal(k, JSON.stringify({ t: 'open', ts: Date.now() - 2 * 86400000 })))) === null);
    t('канал ТВ: незашифрованные hello/bye — отброшены (поддельная версия не остановит опрос)', T._busOpen(JSON.stringify({ t: 'hello', from: 'old', name: 'Спальня', v: '99.0.0', leader: true })) === null &&
        T._busOpen(JSON.stringify({ t: 'bye', from: 'old' })) === null);
    t('канал ТВ: незашифрованные команды (люди, открыть, переименовать) — отброшены', ['u', 'open', 'rename'].every(x => T._busOpen(JSON.stringify({ t: x, from: 'evil' })) === null));
    const sec = C.secret(), tk = store.bs_tg_token;
    const pairLine = m => JSON.stringify({ event: 'message', id: 'p1', message: m });
    t('QR с телефона: токен, зашифрованный секретом из QR, — принят', T._tokenFrom(pairLine(JSON.stringify(C.seal(C.key('lampa-pair-v2|' + sec), tk))), sec)[0] === tk);
    t('QR с телефона: открытый токен при секрете — не принят', T._tokenFrom(pairLine(tk), sec)[0] === '');
    const jl = JSON.stringify({ event: 'message', id: 'j1', message: JSON.stringify(C.seal(T._joinKeys('ABCD2345EFGH').key, JSON.stringify({ t: 'join', token: tk, chat: '42' }))) });
    t('второй ТВ по коду: зашифровано кодом — принято, другим кодом — нет', (T._joinMsg(jl, { code: 'ABCD2345EFGH' }) || {}).chat === '42' && T._joinMsg(jl, { code: 'ABCD2345EFGJ' }) === null);
    const jlOld = JSON.stringify({ event: 'message', id: 'j2', message: JSON.stringify(C.seal(C.key('lampa-join-v2|ABCD2345EFGH'), JSON.stringify({ t: 'join', token: tk, chat: '42' }))) });
    t('второй ТВ по коду: ключ — через PBKDF2, а не прежний SHA-256 от кода', T._joinMsg(jlOld, { code: 'ABCD2345EFGH' }) === null);
    // PBKDF2-HMAC-SHA256 страницы — байт в байт как у Node (служба считает тем же)
    t('шифр: PBKDF2-HMAC-SHA256 — как crypto.pbkdf2Sync', C.hex(C.pbkdf('ABCD2345EFGH', 'lampa-join-v3', 2000)) === require('crypto').pbkdf2Sync('ABCD2345EFGH', 'lampa-join-v3', 2000, 32, 'sha256').toString('hex') &&
        C.hex(C.pbkdf('password', 'salt', 1)) === '120fb6cffcf8b32c43e7225256c4f837a86548c92ccc35480805987cb70be17b');
}


/* ---- bstg.js: приглашение, одобрение владельцем, видео от гостей ---- */
{
    const store = { bs_tg_chat: '1', bs_tg_token: '123456789:' + 'AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw' };
    const urls = [];
    function X() { this.open = (m, u) => { this.u = u; }; this.send = b => urls.push(dec(tgReq(this.u, b))); this.setRequestHeader = () => {}; }
    const ctx = { console: { log() {} }, Date, Math, JSON, String, Object, Array, parseInt, setTimeout: () => 0, setInterval: () => 0, XMLHttpRequest: X, Uint8Array,
        btoa: s => Buffer.from(s, 'binary').toString('base64'), atob: s => Buffer.from(s, 'base64').toString('binary'), unescape, escape, encodeURIComponent, decodeURIComponent,
        Lampa: { Noty: { show() {} } } };
    ctx.window = ctx; ctx.crypto = require('crypto').webcrypto;
    ctx.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
    vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(SRC, 'bstg.js'), 'utf8') + ';this.M=BSTelegram;', ctx);
    const T = ctx.M, users = () => JSON.parse(store.bs_tg_users || '{}');
    const start = (c, code) => T._handle({ update_id: 1, message: { chat: { id: +c, type: 'private' }, from: { first_name: 'Аня' }, text: '/start ' + code } });
    const cb = (data, from) => T._handle({ callback_query: { id: 'q', data, from: { id: +from }, message: { message_id: 5, chat: { id: +from } } } });
    const old = T._inviteCode();
    t('приглашение: без смены — прежний код (старые QR работают)', /^[0-9a-z]+$/.test(old) && old.length > 6);
    start('2', old);
    t('новый человек по QR — ждёт разрешения, ещё не подключён', users()['2'].pending === true && !T._active(users()['2']) && urls.some(u => /ok:2/.test(u) && /chat_id=1/.test(u)));
    urls.length = 0; start('2', old);
    t('повторный /start в течение часа — владельцу второй раз не пишем', !urls.some(u => /chat_id=1/.test(u)));
    cb('ok:2', 1);
    t('владелец разрешил — подключён со своими списками', T._active(users()['2']) && Array.isArray(users()['2'].want));
    start('3', old); cb('ku:3', 1);
    t('владелец отклонил — отключён, не ждёт', users()['3'].banned === true && !users()['3'].pending);
    T._inviteReset();
    t('сменить приглашение: новый код, старый не подключает', T._inviteCode() !== old && (start('4', old), !users()['4']));
    store.bs_tg_approve = 'false';
    start('5', T._inviteCode());
    t('без одобрения — подключается сразу', T._active(users()['5']));
    store.bs_tg_guest_play = 'false'; urls.length = 0;
    cb('D:tv1:m:550', 2);
    t('видео гостям запрещено — «Смотреть на ТВ» от гостя не включает', urls.some(u => /answerCallbackQuery/.test(u) && /запретил гостям/.test(u)) && !urls.some(u => /"t":"open"/.test(u)));
}

/* ---- настройки: каждый пункт модулей — в своём разделе (раскладка), а не в «Обновление» ---- */
{
    const L = fs.readFileSync(path.join(SRC, 'loader.js'), 'utf8');
    const lay = L.slice(L.indexOf('var BS_SETTINGS_LAYOUT'), L.indexOf('var BS_SETTINGS_NEEDS'));
    const lost = [];
    fs.readdirSync(SRC).filter(f => /^(bs.*|skazauto|playerguard)\.js$/.test(f)).forEach(f => {
        const s = fs.readFileSync(path.join(SRC, f), 'utf8'), re = /param:\s*\{\s*name:\s*'([a-z_0-9]+)'/g;
        let m;
        // пункт прямо в корне «Sunic Apps» (component: APPS / 'bs_apps', как «Профиль» «Стрима») — вне раскладки разделов по задумке
        while ((m = re.exec(s))) if (lay.indexOf("'" + m[1] + "'") < 0 && !/component:\s*(APPS|'bs_apps'),\s*$/.test(s.slice(Math.max(0, m.index - 80), m.index))) lost.push(f + ':' + m[1]);
    });
    t('настройки: все пункты модулей разложены по разделам' + (lost.length ? ' (вне раскладки: ' + lost.join(', ') + ')' : ''), lost.length === 0);
}

/* ---- bstg.js: «⌨️ Набрать на ТВ» — текст с телефона в поиск Lampa ---- */
{
    let opened = null, closed = 0, playing = false;
    const ctx = { console: { log() {} }, Date, Math, JSON, String, Object, Array, parseInt, setTimeout: () => 0, setInterval: () => 0,
        document: { body: { className: '' } },
        Lampa: { Search: { open: p => { opened = p; }, close: () => { closed++; } }, Player: { opened: () => playing }, Noty: { show() {} } } };
    ctx.window = ctx; ctx.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
    vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(SRC, 'bstg.js'), 'utf8') + ';this.M=BSTelegram;', ctx);
    const T = ctx.M;
    t('набрать на ТВ: разметка и управляющие символы вычищены', T._typedText('  <b>Дюна</b> "2"'+String.fromCharCode(10)) === 'b Дюна /b 2');
    t('набрать на ТВ: длинный текст обрезан до 100 символов', T._typedText('я'.repeat(300)).length === 100);
    t('набрать на ТВ: поиск открывается с текстом', T._typeHere('Дюна') === '' && opened && opened.input === 'Дюна' && closed === 0);
    ctx.document.body.className = 'search--open';
    T._typeHere('Матрица');
    t('набрать на ТВ: открытый поиск сначала закрывается', closed === 1 && opened.input === 'Матрица');
    playing = true; opened = null;
    t('набрать на ТВ: во время видео не прерывает', /видео/.test(T._typeHere('x')) && opened === null);
}

/* ---- bsfeatures.js: клавиатура поиска по кругу ---- */
{
    let pos = 0, focused = null, origCalls = [];
    const N = 5, cur = { length: 1 };
    const row = { length: N, index: () => pos, eq: i => [{ key: i }] };
    cur.closest = () => ({ find: () => row });
    const $ = sel => (/hg-button\.focus/.test(sel) ? (pos < 0 ? { length: 0 } : cur) : { length: 1 });
    const added = {};
    const ctx = { console: { log() {} }, Date, Math, JSON, String, Object, Array, setTimeout: () => 0, setInterval: () => 0, $,
        document: { addEventListener() {} }, XMLHttpRequest: Object.assign(function () {}, { prototype: { open() {}, send() {} } }), Node: function () {},
        Lampa: { Controller: { add: (n, o) => { added[n] = o; }, collectionFocus: el => { focused = el; } } } };
    ctx.window = ctx; ctx.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
    ctx.XMLHttpRequest.prototype = { open() {} }; ctx.Node.prototype = { appendChild() {} };
    vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(SRC, 'bsfeatures.js'), 'utf8') + ';this.M=BSFeatures;', ctx);
    ctx.M._kbWrap();
    ctx.Lampa.Controller.add('keybord', { left: () => origCalls.push('L'), right: () => origCalls.push('R') });
    pos = N - 1; added.keybord.right();
    t('клавиатура: на последней клавише «вправо» — на первую в ряду', focused && focused.key === 0 && origCalls.length === 0);
    pos = 0; focused = null; added.keybord.left();
    t('клавиатура: на первой клавише «влево» — на последнюю в ряду', focused && focused.key === N - 1 && origCalls.length === 0);
    pos = 2; focused = null; added.keybord.right();
    t('клавиатура: в середине ряда — обычный ход Lampa', focused === null && origCalls.join() === 'R');
    pos = -1; added.keybord.left();
    t('клавиатура: не в поиске — поведение Lampa не меняется', origCalls.join() === 'R,L');
}

/* ---- bstg.js: открыть во время видео - в очередь, после закрытия плеера ---- */
{
    let playing = true;
    const ctx = { console: { log() {} }, Date, Math, JSON, String, Object, Array, parseInt, setInterval: () => 0,
        setTimeout: f => { f(); return 0; }, clearTimeout() {},
        Lampa: { Player: { opened: () => playing }, Noty: { show() {} } } };
    ctx.window = ctx; ctx.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
    vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(SRC, 'bstg.js'), 'utf8') + ';this.M=BSTelegram;', ctx);
    const T = ctx.M;
    let ran = 0;
    t('видео: во время просмотра tvPlaying — да', T._tvPlaying() === true);
    T._whenVideoEnds(() => { ran++; });
    t('видео: пока идёт, действие не выполняется', ran === 0);
    playing = false;
    T._onVideoClosed();
    t('видео: после закрытия плеера действие выполняется один раз', ran === 1 && T._tvPlaying() === false);
    T._onVideoClosed();
    t('видео: повторное закрытие ничего не запускает', ran === 1);
}

/* ---- bstg.js: запрос во время видео — на ТВ спросить «открыть сейчас или после» ---- */
{
    let sel = null, closed = 0, toggled = [], timers = [];
    const ctx = { console: { log() {} }, Date, Math, JSON, String, Object, Array, parseInt, setInterval: () => 0,
        setTimeout: f => { timers.push(f); return timers.length; }, clearTimeout() {},
        Lampa: { Player: { opened: () => true, close() { closed++; } }, Noty: { show() {} },
            Select: { show: o => { sel = o; }, close() { if (sel) sel.onBack(); } },
            Controller: { enabled: () => ({ name: 'player' }), toggle: n => toggled.push(n) } } };
    ctx.window = ctx; ctx.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
    vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(SRC, 'bstg.js'), 'utf8') + ';this.M=BSTelegram;', ctx);
    const T = ctx.M;
    let now = 0, later = 0;
    T._askDuringVideo('Аня', 't', 'Тьма', () => now++, () => later++);
    t('во время видео: вопрос с именем и названием', sel && /^Аня отправил\(а\) сериал «Тьма»$/.test(sel.title) && sel.items.length === 2);
    sel.onSelect(sel.items[0]);
    t('во время видео: «Открыть сейчас» — сразу, управление вернулось плееру', now === 1 && later === 0 && toggled.join() === 'player');
    sel.onBack();
    t('во время видео: второй ответ на тот же вопрос ничего не делает', now === 1 && later === 0);
    T._askDuringVideo('Аня', 'm', '', () => now++, () => later++);
    t('во время видео: фильм без названия', sel.title === 'Аня отправил(а) фильм');
    sel.onBack();
    t('во время видео: «Назад» — в очередь', later === 1 && now === 1);
    T._askDuringVideo('Бобур', 'm', 'A', () => now++, () => later++);
    T._askDuringVideo('Вика', 'm', 'B', () => now++, () => later++);
    t('во время видео: новый запрос — прошлый вопрос уходит в очередь', later === 2 && /Вика/.test(sel.title));
    timers.length = 0;
    T._askDuringVideo('Гуля', 'm', 'C', () => now++, () => later++);
    timers.shift()();                                            // минута без ответа
    t('во время видео: никто не ответил — в очередь', later === 4 && now === 1);
    let opened = 0;
    T._whenVideoEnds(() => opened += 10);
    timers.length = 0;
    T._stopVideo(() => opened++);
    timers.shift()();
    t('«Открыть сейчас»: плеер закрыт, открыто сразу, очередь ждёт следующего видео', closed === 1 && opened === 1);
    ctx.Lampa.Player.opened = () => false;
    T._onVideoClosed(); timers.shift()();
    t('«Открыть сейчас»: прежняя очередь сработала после следующего видео', opened === 11);
    let late = 0;
    timers.length = 0;
    T._askDuringVideo('Аня', 'm', 'D', () => {}, () => { late++; T._whenVideoEnds(() => late += 10); });
    T._onVideoClosed(); timers.forEach(f => f());
    t('видео кончилось, пока висел вопрос: открывается сразу, не ждёт следующего видео', late === 11);

    // смена серии внутри плеера: Lampa шлёт destroy и сразу снова открывает плеер — это не конец видео
    ctx.Lampa.Player.opened = () => true;
    let ep = 0, epNow = 0;
    timers.length = 0;
    T._whenVideoEnds(() => ep++);
    T._askDuringVideo('Аня', 't', 'E', () => epNow++, () => {});
    const shown = sel;
    T._onVideoClosed();                                           // destroy при смене серии: меню спрятано
    T._onVideoStarted();                                          // следующая серия
    t('смена серии: вопрос показан снова', sel !== shown && /«E»/.test(sel.title));
    timers.slice(1).forEach(f => f());                            // проверка через 1,5 с: плеер открыт
    t('смена серии: очередь ждёт конца видео, а не открывает поверх сериала', ep === 0);
    sel.onSelect(sel.items[0]);
    t('смена серии: на повторный вопрос можно ответить', epNow === 1);

    // очередь по порядку, до 3 запросов, по одному на каждый конец видео
    const order = [];
    T._onVideoClosed(); ctx.Lampa.Player.opened = () => false; timers.length = 0;
    ['A', 'B', 'C', 'D'].forEach(x => T._whenVideoEnds(() => order.push(x)));
    T._onVideoClosed(); timers.forEach(f => f()); timers.length = 0;
    T._onVideoClosed(); timers.forEach(f => f());
    t('очередь: по одному за конец видео, старше 3 запросов — выпадает первый', order.join() === 'B,C' && ep === 0);
}

/* ---- bsfix.js: качество под скорость канала ---- */
const QP = fixCtx().M._pickQuality, QS = { '2160p': 'u4k', '1080p': 'u1080', '720p': 'u720', '480p': 'u480' };
t('качество: 25 Мбит/с — 4K остаётся', QP(QS, 'u4k', 25e6) === '');
t('качество: 10 Мбит/с — с 4K на 1080p', QP(QS, 'u4k', 10e6) === '1080p');
t('качество: 6 Мбит/с — на 720p', QP(QS, 'u4k', 6e6) === '720p');
t('качество: 1 Мбит/с — самое низкое', QP(QS, 'u4k', 1e6) === '480p');
t('качество: скорость неизвестна — не трогаем', QP(QS, 'u4k', 0) === '');
t('качество: уже выбрано посильное — не трогаем', QP(QS, 'u720', 6e6) === '');
t('качество: метки 4K и объекты {url}', QP({ '4K': { url: 'a' }, '1080p': { url: 'b' } }, 'a', 9e6) === '1080p');
function playWith(store) {
    const A = fixCtx(store), L = A.ctx.Lampa, got = [];
    L.Storage.field = n => (n === 'video_quality_default' ? '2160' : '');
    // как в Lampa 3.3.5: Player.play сам ставит ссылку «качества по умолчанию» поверх data.url
    L.Player = { getUrlQuality(q) { for (const k in q) if (parseInt(k) == L.Storage.field('video_quality_default')) return q[k]; return ''; },
        play(d) { const u = this.getUrlQuality(d.quality); if (u) d.url = u; got.push(d.url); } };
    A.M._hookPlay();
    L.Player.play({ url: 'u4k', quality: Object.assign({}, QS) });
    return { got, L, A };
}
const bw = b => ({ bs_bw: JSON.stringify({ bps: b, n: 3, at: Date.now(), v: 2 }) });
let pw = playWith(bw(8e6));
t('плеер: при 8 Мбит/с стартует 1080p, хотя по умолчанию 2160', pw.got[0] === 'u1080');
t('плеер: настройка качества по умолчанию не тронута', pw.L.Storage.field('video_quality_default') === '2160');
t('плеер: без замеров — как раньше (2160)', playWith({}).got[0] === 'u4k');
t('плеер: замер старше недели не используется', playWith({ bs_bw: JSON.stringify({ bps: 8e6, n: 3, at: Date.now() - 8 * 86400000, v: 2 }) }).got[0] === 'u4k');
t('плеер: выключено в настройках — как раньше', playWith(Object.assign(bw(8e6), { bs_bw_quality: 'false' })).got[0] === 'u4k');
t('плеер: быстрый канал — 4K', playWith(bw(40e6)).got[0] === 'u4k');
t('плеер: старые замеры 1.6.11 (без v:2) не используются', playWith({ bs_bw: JSON.stringify({ bps: 2e6, n: 12, at: Date.now() }) }).got[0] === 'u4k');
t('плеер: меньше 3 замеров — не используем', playWith({ bs_bw: JSON.stringify({ bps: 2e6, n: 2, at: Date.now(), v: 2 }) }).got[0] === 'u4k');
const BU = load('bsplayer.js', 'BSPlayer').M._bwUsable;
t('замер: MP4 720p качает со скоростью видео (2 Мбит/с) без остановок — не берём', !BU(2e6, 3.5e6, 0));
t('замер: тот же замер, но видео вставало — берём', BU(2e6, 3.5e6, 2));
t('замер: явно быстрее видео — берём', BU(231e6, 3.5e6, 0) && BU(6e6, 3.5e6, 0));
t('замер: мусорные значения — нет', !BU(50000, 0, 5) && !BU(3e9, 0, 0));


/* следующая серия: плейлист плеера зовёт внутренний play в обход Player.play */
function playlistWith(store, asFn) {
    const A = fixCtx(store), L = A.ctx.Lampa, got = [];
    L.Storage.field = n => (n === 'video_quality_default' ? '2160' : '');
    const internalPlay = d => { for (const k in d.quality) if (parseInt(k) == L.Storage.field('video_quality_default')) d.url = d.quality[k]; got.push(d.url); };
    L.Player = { getUrlQuality(q) { for (const k in q) if (parseInt(k) == L.Storage.field('video_quality_default')) return q[k]; return ''; }, play: internalPlay };
    let later = null;
    // как в Lampa: обработчик select — адрес строкой → сразу play, функцией → после колбэка (асинхронно)
    L.PlayerPlaylist = { listener: { send(type, e) { if (type !== 'select') return; if (typeof e.item.url === 'string') internalPlay(e.item); else e.item.url(() => internalPlay(e.item)); } } };
    A.M._hookPlay();
    const item = asFn ? { url(cb) { later = () => { item.url = 'u4k'; item.quality = Object.assign({}, QS); cb(); }; } } : { url: 'u4k', quality: Object.assign({}, QS) };
    L.PlayerPlaylist.listener.send('select', { item });
    if (later) later();
    return { got, L };
}
let pl = playlistWith(bw(8e6), false);
t('следующая серия (адрес строкой): 1080p при 8 Мбит/с', pl.got[0] === 'u1080' && pl.L.Storage.field('video_quality_default') === '2160');
pl = playlistWith(bw(8e6), true);
t('следующая серия (адрес добывается позже): 1080p при 8 Мбит/с', pl.got[0] === 'u1080' && pl.L.Storage.field('video_quality_default') === '2160');
{   /* M8: чужой плагин заменил наши перехваты — на 'start' плеера и смене экрана ставим заново, логика один раз, без круга */
    const pw2 = playWith(bw(8e6)), L = pw2.L, M = pw2.A.M, seen = [];
    const old = L.Player.play;
    L.Player.play = function (d) { seen.push('plugin'); return old.apply(this, arguments); };   // плагин сохранил нашу обёртку
    M._recheck();
    t('M8: Player.play заменён плагином — перехват снова сверху', L.Player.play.__bs === true && L.Player.play !== old);
    pw2.got.length = 0; L.Player.play({ url: 'u4k', quality: Object.assign({}, QS) });
    t('M8: после перепроверки — плагин и наша логика по одному разу, без круга', seen.join() === 'plugin' && pw2.got.length === 1 && pw2.got[0] === 'u1080');
    const top = L.Player.play; M._recheck();
    t('M8: повторная перепроверка ничего не меняет', L.Player.play === top);
    // «Загрузка»: двойной прогон нашей логики снял бы слой лишним stop
    const A3 = fixCtx(); let starts = 0, stops = 0;
    A3.ctx.Lampa.Loading = { start() { starts++; }, stop() { stops++; } };
    A3.M._hookLoading();
    const LD = A3.ctx.Lampa.Loading, ost = LD.start, osp = LD.stop;
    LD.start = function () { return ost.apply(this, arguments); }; LD.stop = function () { return osp.apply(this, arguments); };
    A3.M._recheck();
    LD.start(() => {});
    t('M8: Loading.start заменён плагином — снова наш, и лишнего stop нет', LD.start.__bs === true && LD.stop.__bsStop === true && starts === 1 && stops === 0);
    LD.stop(); LD.start(() => {});
    t('M8: после stop следующий start тоже без лишнего stop', starts === 2 && stops === 1 && A3.M.stopLoading() === true && stops === 2);
    // уведомления: плагин поставил свою функцию, нашу не зовёт — длинную ошибку всё равно сокращаем
    const shown = []; A3.ctx.Lampa.Noty.show = (x) => shown.push(x); A3.M._recheck();
    A3.ctx.Lampa.Noty.show('Ошибка сети: ' + '<div>x</div>'.repeat(200));
    t('M8: Noty.show заменён плагином — длинная ошибка снова короткая', A3.ctx.Lampa.Noty.show.__bsShort === true && shown[0] === 'Ошибка сети — источник не ответил');
    // Component.create: плагин обернул нашу — после перепроверки компонент патчится (patch повторно безвреден)
    const comp = { setDefaultQuality() {} }; A3.ctx.Lampa.Component = { create: () => comp };
    A3.M._recheck();
    const oc = A3.ctx.Lampa.Component.create; A3.ctx.Lampa.Component.create = function () { return oc.apply(this, arguments); };
    A3.M._recheck();
    t('M8: Component.create заменён — снова наш, компонент патчится', A3.ctx.Lampa.Component.create.__bs === true && A3.ctx.Lampa.Component.create() === comp && comp.__bsFix === true);
}
t('следующая серия: без замеров — как раньше', playlistWith({}, true).got[0] === 'u4k');


/* HDRezka-премиум молчит: через 6 с параллельно Rezka, берём первый ответ */
function hedgeEnv() {
    const A = fixCtx({}), timers = [];
    A.ctx.setTimeout = (fn, ms) => { timers.push({ fn, ms }); return timers.length; };
    A.ctx.clearTimeout = id => { if (timers[id - 1]) timers[id - 1].fn = null; };
    const pend = {};
    const c = { urls: [], setDefaultQuality() {}, getFileUrl(f, call) { const u = f.url.replace(/^http:\/\/|\?.*$/g, ''); this.urls.push(u); pend[u] = call; } };
    A.M._patch(c);
    const res = [];
    c.getFileUrl({ url: 'http://online4.skaz.tv/lite/rhsprem/movie?e=1' }, j => res.push(j), true);
    const tick = () => timers.forEach(x => { if (x.fn && x.ms === 6000) { const f = x.fn; x.fn = null; f(); } });
    return { c, pend, res, tick, timers };
}
let H1 = hedgeEnv();
t('HDRezka молчит: до 6 с ждём только её', H1.c.urls.length === 1);
H1.tick();
t('HDRezka молчит: через 6 с параллельно Rezka', H1.c.urls[1] === 'online4.skaz.tv/lite/rezka/movie');
H1.pend['online4.skaz.tv/lite/rezka/movie']({ url: 'rz' }, {});
H1.pend['online4.skaz.tv/lite/rhsprem/movie'](false, {});   // таймаут Lampa через 20 с — уже не нужен
t('HDRezka молчит: берём Rezka, поздний отказ HDRezka не мешает', H1.res.length === 1 && H1.res[0].url === 'rz' && H1.c.urls.length === 2);
let H2 = hedgeEnv(); H2.tick();
H2.pend['online4.skaz.tv/lite/rhsprem/movie']({ url: 'prem' }, {});
H2.pend['online4.skaz.tv/lite/rezka/movie']({ url: 'rz' }, {});
t('HDRezka ответила раньше Rezka — берём HDRezka, один ответ', H2.res.length === 1 && H2.res[0].url === 'prem');
let H3 = hedgeEnv();
H3.pend['online4.skaz.tv/lite/rhsprem/movie']({ url: 'fast' }, {}); H3.tick();
t('HDRezka ответила быстро — Rezka не спрашиваем', H3.res.length === 1 && H3.c.urls.length === 1);
let H4 = hedgeEnv(); H4.tick();
H4.pend['online4.skaz.tv/lite/rezka/movie'](false, {});
t('оба молчат: пока HDRezka не ответила — ждём', H4.res.length === 0 || H4.c.urls.includes('online3.skaz.tv/lite/rezka/movie'));
if (H4.pend['online3.skaz.tv/lite/rezka/movie']) H4.pend['online3.skaz.tv/lite/rezka/movie'](false, {});
H4.pend['online4.skaz.tv/lite/rhsprem/movie'](false, {});
t('оба отказали — один отказ плагину', H4.res.length === 1 && H4.res[0] === false);

/* ---- polyfills.js: буфер AVPlay по умолчанию ---- */
function bufferFor(mode) {
    const calls = [], store = mode ? { bs_buffer: mode } : {};
    const av = { open() {}, setBufferingParam: (a, b, v) => calls.push(a + '=' + v), setStreamingProperty() {} };
    const w = { localStorage: { getItem: k => (k in store ? store[k] : null), setItem() {} }, webapis: { avplay: av }, navigator: { userAgent: 'x' } };
    w.window = w;
    const dom = {};
    for (const n of ['Node', 'Element', 'Document', 'DocumentFragment', 'CharacterData', 'DocumentType', 'HTMLCollection', 'NodeList', 'Event', 'CustomEvent', 'IDBFactory', 'URLSearchParams']) dom[n] = w[n] = function () {};
    const ctx = vm.createContext(Object.assign(dom, { window: w, webapis: w.webapis, navigator: w.navigator, document: { addEventListener() {}, createElement: () => ({ style: {} }) }, console: { log() {} },
        setTimeout: () => 0, clearTimeout() {}, Object, Array, String, JSON, Math, Date, parseInt, Promise }, {}));
    try { vm.runInContext(fs.readFileSync(path.join(SRC, 'polyfills.js'), 'utf8'), ctx); } catch (e) {}
    try { w.webapis.avplay.open('http://x/a.m3u8'); } catch (e) {}
    return calls.join(',');
}
t('буфер: по умолчанию 4 с до старта / 8 с после остановки', bufferFor('') === 'PLAYER_BUFFER_FOR_PLAY=4,PLAYER_BUFFER_FOR_RESUME=8');
t('буфер: «как у Samsung» — не трогаем', bufferFor('auto') === '');
t('буфер: «надёжно» 8/15', bufferFor('reliable') === 'PLAYER_BUFFER_FOR_PLAY=8,PLAYER_BUFFER_FOR_RESUME=15');

/* ---- bscontinue.js: фильм и сериал с одним номером TMDB не перетирают друг друга ---- */
{
    const st = { bs_resume: JSON.stringify([{ card: { id: 50, title: 'Старый фильм' }, s: 0, e: 0, pos: 900, dur: 7200, at: 1 }]) };
    const C = load('bscontinue.js', 'BSContinue', st), M = C.M;
    t('продолжить: старая запись без типа читается, как раньше', M._load().length === 1 && !M._load()[0].mt);
    const film = { id: 42, title: 'Фильм', original_title: 'Film', release_date: '2020-01-01' };
    const show = { id: 42, name: 'Сериал', original_name: 'Show', first_air_date: '2021-01-01' };
    M._record(film, 0, 0, 3000, 7200, 1000);
    M._record(show, 1, 3, 600, 2400, 2000);
    let L = M._load().filter(r => r.card.id === 42);
    t('продолжить: фильм и сериал с одним номером — две записи', L.length === 2 && L.some(r => r.mt === 'movie' && r.pos === 3000) && L.some(r => r.mt === 'tv' && r.e === 3));
    M._record(film, 0, 0, 3600, 7200, 3000);
    L = M._load().filter(r => r.card.id === 42);
    t('продолжить: запись фильма обновляется, сериал на месте', L.length === 2 && L.filter(r => r.mt === 'movie')[0].pos === 3600 && L.filter(r => r.mt === 'tv')[0].pos === 600);
    M._record({ id: 50, title: 'Старый фильм' }, 0, 0, 1200, 7200, 4000);
    L = M._load().filter(r => r.card.id === 50);
    t('продолжить: старая запись без типа заменяется записью с типом', L.length === 1 && L[0].mt === 'movie' && L[0].pos === 1200);
}
/* ---- bscontinue.js: продолжить с места ---- */
{
    const C = load('bscontinue.js', 'BSContinue'), M = C.M, st = C.store;
    // Skaz — один из источников: автозапуск на экране любого онлайн-источника из списка bssources.js
    t('источники: Skaz — экран источника, карточка — нет', M._sourceScreen({ component: 'lampacskaz' }) && !M._sourceScreen({ component: 'full' }) && !M._sourceScreen(null));
    C.w.BSSources = { list: [{ id: 'z01', comp: ['lampac_z'] }, { id: 'showy', comp: ['showy_free', 'showy'] }] };
    t('источники: Z01 и Showy — тоже экраны источников (автозапуск и продолжение не только у Skaz)', M._sourceScreen({ component: 'lampac_z' }) && M._sourceScreen({ component: 'showy' }) && !M._sourceScreen({ component: 'category_full' }));
    delete C.w.BSSources;
    const tv = { id: 7, name: 'Сериал', original_name: 'Show', poster_path: '/p.jpg', first_air_date: '2024-01-01' };
    const film = { id: 9, title: 'Фильм', original_title: 'Film', release_date: '2020-01-01' };
    M._record(tv, 2, 5, 600, 2400, 1000);
    let L = M._load();
    t('продолжить: серия записана', L.length === 1 && L[0].s === 2 && L[0].e === 5 && L[0].pos === 600 && !L[0].done);
    t('продолжить: подпись серии с остатком', M._label(L[0]) === 'S2 E5 · осталось 30 мин');
    M._record(film, 0, 0, 3000, 7200, 2000);
    L = M._load();
    t('продолжить: свежие сверху', L[0].card.id === 9 && L[1].card.id === 7);
    t('продолжить: подпись фильма', M._label(L[0]) === 'осталось 1 ч 10 мин');
    M._record(film, 0, 0, 7000, 7200, 3000);
    t('продолжить: досмотренный фильм уходит из ряда', M._load().every(r => r.card.id !== 9));
    M._record(tv, 2, 5, 2300, 2400, 4000);
    L = M._load();
    t('продолжить: досмотренная серия -> следующая', L[0].done && M._label(L[0]) === 'S2 E6 — следующая');
    M._record(tv, 2, 6, 10, 2400, 5000);
    t('продолжить: включили и сразу закрыли — прежняя запись цела', M._load()[0].e === 5 && M._load()[0].done);
    M._record({ id: 0, name: 'x' }, 1, 1, 100, 2400);
    M._record(tv, 1, 1, 100, 60);
    t('продолжить: без id и короткие ролики не пишем', M._load().length === 1);
    for (let i = 1; i <= 25; i++) M._record({ id: 100 + i, title: 'f' + i }, 0, 0, 100, 5000, 6000 + i);
    t('продолжить: не больше 20 записей', M._load().length === 20 && M._load()[0].card.id === 125);
    t('продолжить: в памяти только нужные поля карточки', JSON.stringify(Object.keys(M._load()[0].card)) === '["id","title"]');
    const done = { s: 2, e: 5, done: true }, now = Date.parse('2026-10-11');
    t('новые серии: вышла следующая — новая', JSON.stringify(M._newer(done, { season_number: 2, episode_number: 6, air_date: '2026-10-08' }, now)) === '{"s":2,"e":6}');
    t('новые серии: новый сезон — новая', M._newer(done, { season_number: 3, episode_number: 1, air_date: '2026-10-10' }, now).s === 3);
    t('новые серии: та же серия — нет', M._newer(done, { season_number: 2, episode_number: 5, air_date: '2026-10-08' }, now) === null);
    t('новые серии: вышла давно — не «новая»', M._newer(done, { season_number: 2, episode_number: 6, air_date: '2026-08-01' }, now) === null);
    t('новые серии: серию не досмотрели — не спрашиваем', M._newer({ s: 2, e: 5, done: false }, { season_number: 2, episode_number: 6, air_date: '2026-10-08' }, now) === null);
    t('новые серии: подпись', M._label({ s: 2, e: 5, done: true, pos: 1, dur: 2, news: { s: 2, e: 6 } }) === 'Новая серия S2 E6');
    { const all = M._load(); all[3].news = { s: 9, e: 1 }; st.bs_resume = JSON.stringify(all); }
    t('панель ТВ: сериал с новой серией — первым', M.hubItems()[0].subtitle === 'Новая серия S9 E1');
    t('панель ТВ: записи для ряда с меткой продолжения', M.hubItems().length === 8 && M.hubItems()[0].card.bs_resume === 1 && /осталось|S\d/.test(M.hubItems()[0].subtitle));
    st.bs_continue_row = 'false';
    t('панель ТВ: ряд выключен — записей нет', M.hubItems().length === 0);
    st.bs_continue_row = 'true';
}

/* ---- bscontinue.js: таймлайн Lampa (Lampa.Timeline) — главный источник, наша память — запасная ---- */
{
    const mk = (opt) => {
        opt = opt || {};
        const store = Object.assign({}, opt.store || {}), updates = [], views = [];
        const ls = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
        const T = opt.noTimeline ? undefined : {
            view: (hash, meta) => { views.push([hash, meta]); const r = (opt.tl || {})[hash] || { percent: 0, time: 0, duration: 0, updated: 0 };
                return Object.assign({ hash, handler: () => {} }, r, meta || {}); },
            update: p => updates.push(p)
        };
        if (T && !opt.noLink) T.link = (card, s, e) => card.original_name ? { card: 'tv_' + card.id, season: s, episode: e } : { card: 'movie_' + card.id };
        const ctx = { $: () => ({}), document: { addEventListener() {} }, console: { log() {} }, setTimeout: () => 0, setInterval: () => 0, clearInterval() {}, Date, Math, JSON, String, Object, Array, parseInt, isNaN, isFinite,
            localStorage: ls, BSFix: { current: () => ({}) },
            Lampa: { Noty: { show() {} }, Utils: { hash: x => 'h:' + x }, Timeline: T, Activity: { active: () => ({}) },
                Storage: { get: (k, d) => d, field: () => undefined, cache: () => opt.watched || {} } } };
        ctx.window = ctx; vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(SRC, 'bscontinue.js'), 'utf8') + ';this.M=BSContinue;', ctx);
        return { M: ctx.M, store, updates, views };
    };
    const show = { id: 7, name: 'Шоу', original_name: 'Show', number_of_seasons: 2 };
    const film = { id: 9, title: 'Фильм', original_title: 'Film' };
    let e = mk();
    t('таймлайн: хеш серии как у Lampa (сезон, серия, original_name)', e.M._lampaKey(show, 2, 5).hash === 'h:25Show' && e.M._lampaKey(show, 12, 3).hash === 'h:12:3Show');
    t('таймлайн: хеш фильма — original_title, привязка из Timeline.link', (k => k.hash === 'h:Film' && k.meta.card === 'movie_9')(e.M._lampaKey(film, 0, 0)));
    t('таймлайн: нет Timeline (старая Lampa) — ключа нет', mk({ noTimeline: true }).M._lampaKey(film, 0, 0) === null);
    t('таймлайн: нет Timeline.link — хеш без привязки', (k => k.hash === 'h:Film' && k.meta === null)(mk({ noLink: true }).M._lampaKey(film, 0, 0)));
    const v = mk({ tl: { 'h:Film': { percent: 40, time: 2880, duration: 7200, updated: 5 } } }).M._lampaView(film, 0, 0);
    t('таймлайн: из Timeline.view берём только числа — без handler', v.time === 2880 && v.percent === 40 && v.updated === 5 && !('handler' in v) && Object.keys(v).every(k => typeof v[k] === 'number'));
    const P = e.M._pickLater;
    t('кто свежее: у Lampa штамп новее — Lampa', P({ pos: 900, dur: 2400, at: 1000 }, { time: 300, percent: 12, updated: 2000 }) === 'lampa');
    t('кто свежее: наша запись новее — наша', P({ pos: 300, dur: 2400, at: 3000 }, { time: 900, percent: 37, updated: 2000 }) === 'ours');
    t('кто свежее: у Lampa нет штампа (старая сборка) — где дальше', P({ pos: 900, dur: 2400, at: 3000 }, { time: 300, percent: 12, updated: 0 }) === 'ours' && P({ pos: 100, dur: 2400, at: 3000 }, { time: 300, updated: 0 }) === 'lampa');
    t('кто свежее: у Lampa только процент — считаем по длительности', P({ pos: 900, dur: 2400, at: 1 }, { time: 0, percent: 50, updated: 0 }) === 'lampa');
    t('кто свежее: пусто с обеих сторон', P(null, { time: 0, percent: 0 }) === '' && P({ pos: 10, dur: 100, at: 1 }, null) === 'ours');
    const M2 = e.M._mergeTimeline;
    let tl = { time: 300, percent: 12, duration: 2400, updated: 1000, handler() {} };
    t('место: наша запись свежее и дальше — подсказываем Lampa (time/percent), handler цел', M2(tl, { pos: 1200, dur: 2400, at: 5000 }) && tl.time === 1200 && tl.percent === 50 && typeof tl.handler === 'function');
    tl = { time: 300, percent: 12, duration: 2400, updated: 9000 };
    t('место: у Lampa свежее (например, CUB с телефона) — не трогаем', !M2(tl, { pos: 1200, dur: 2400, at: 5000 }) && tl.time === 300);
    tl = { time: 1190, percent: 49, duration: 2400, updated: 1 };
    t('место: разница меньше 30 с — не трогаем', !M2(tl, { pos: 1200, dur: 2400, at: 5000 }) && tl.time === 1190);
    tl = { time: 0, percent: 0, duration: 0 };
    t('место: почти досмотрено и досмотренное — не подсказываем', !M2(tl, { pos: 2300, dur: 2400, at: 5 }) && !M2(tl, { pos: 1000, dur: 2400, at: 5, done: true }));
    t('место: у Lampa пусто — наше, длительность тоже', M2(tl, { pos: 600, dur: 2400, at: 5 }) && tl.time === 600 && tl.duration === 2400 && tl.percent === 25);
    // плеер с timeline от плагина: на 'start' место поправлено, сами в Lampa не пишем (она пишет сама)
    e = mk({ store: { bs_resume: JSON.stringify([{ card: show, s: 1, e: 3, pos: 1500, dur: 2400, at: Date.now(), done: false }]) } });
    const data = { card: show, season: 1, episode: 3, timeline: { time: 200, percent: 8, duration: 2400, updated: 1, handler() {} } };
    e.M._onStart(data);
    e.M._onTime({ current: 1600, duration: 2400 }); e.M._onStop();
    t('старт: timeline плеера поправлен нашей свежей записью', data.timeline.time === 1500 && data.timeline.percent === 63);
    t('старт: timeline есть — в Lampa сами не пишем', e.updates.length === 0);
    // плеер без timeline: место в Lampa пишем сами — простым объектом, без функций
    e = mk();
    e.M._onStart({ card: film, season: 0, episode: 0 });
    e.M._onTime({ current: 3000, duration: 7200 }); e.M._onStop();
    const u = e.updates[e.updates.length - 1];
    t('без timeline: место ушло в Lampa через Timeline.update', e.updates.length >= 1 && u.hash === 'h:Film' && u.time === 3000 && u.duration === 7200 && u.percent === 42 && u.card === 'movie_9');
    t('без timeline: в Timeline.update — только простые поля (никаких функций для $.param)', Object.keys(u).every(k => typeof u[k] !== 'function' && typeof u[k] !== 'object'));
    e = mk({ noTimeline: true });
    e.M._onStart({ card: film }); e.M._onTime({ current: 3000, duration: 7200 }); e.M._onStop();
    t('без Timeline (старая Lampa) — только наша память', e.updates.length === 0 && e.M._load().length === 1 && e.M._load()[0].pos === 3000);
    // какая серия: у нас S1E3 не досмотрена, в Lampa — досмотрена и свежее → следующая
    const rec = { card: show, s: 1, e: 3, pos: 600, dur: 2400, at: 1000, done: false };
    const w = { 'h:Show': { season: 1, episode: 3 } };
    e = mk({ watched: w, tl: { 'h:13Show': { percent: 97, time: 2330, duration: 2400, updated: 2000 } } });
    t('серия: в Lampa досмотрена позже нашей записи — включаем следующую', e.M._targetEpisode(show, rec).episode === 4);
    e = mk({ watched: w, tl: { 'h:13Show': { percent: 97, time: 2330, duration: 2400, updated: 500 } } });
    t('серия: наша запись свежее — та же серия', e.M._targetEpisode(show, rec).episode === 3);
    e = mk({ watched: w, noTimeline: true });
    t('серия: без Timeline — как раньше', e.M._targetEpisode(show, rec).episode === 3 && e.M._targetEpisode(show, Object.assign({}, rec, { done: true })).episode === 4);
}

/* ---- loader.js: ПИН родительского контроля Lampa перед «Telegram-бот» и «Онлайн-источники» ---- */
{
    const L = fs.readFileSync(path.join(SRC, 'loader.js'), 'utf8');
    const fn = L.slice(L.indexOf('var BS_SECTIONS_PIN'), L.indexOf('/** «Sunic Apps» в главном списке'));
    const env = (pc, store) => {
        const ls = Object.assign({}, store || {}), opened = [], asked = [], added = {};
        const P = pc === 'none' ? undefined : {
            add: (n, d) => { added[n] = d; },
            personal: (n, ok, err, save) => { asked.push([n, save]); if (pc === 'ok') ok(); else if (pc === 'throw') throw new Error('x'); }
        };
        const ctx = { console: { log() {} }, window: { localStorage: { getItem: k => (k in ls ? ls[k] : null), setItem: (k, v) => { ls[k] = String(v); } } } };
        ctx.window.Lampa = ctx.Lampa = { ParentalControl: P, Settings: { create: n => opened.push(n) } };
        vm.createContext(ctx); vm.runInContext(fn + ';this.reg = bsPinRegister; this.open = bsOpenSection;', ctx);
        return { ctx, ls, opened, asked, added };
    };
    let e = env('ok');
    t('ПИН: разделы добавлены в список Lampa «Где спрашивать ПИН», в первый раз — отмечены', e.ctx.reg() === true &&
        e.added.bs_pin_bs_telegram.title === 'Telegram-бот (Sunic Apps)' && e.added.bs_pin_bs_telegram['default'] === true && e.added.bs_pin_bs_online['default'] === true);
    e = env('ok', { bs_pin_init_bs_telegram: '1', bs_pin_init_bs_online: '1' }); e.ctx.reg();
    t('ПИН: при следующих запусках не отмечаем снова — человек мог снять галочку', e.added.bs_pin_bs_telegram['default'] === false);
    e = env('ok'); e.ctx.open('bs_telegram');
    t('ПИН: «Telegram-бот» — через ParentalControl.personal (с возвратом пульта), ПИН верный — раздел открыт', e.asked[0][0] === 'bs_pin_bs_telegram' && e.asked[0][1] === true && e.opened.join() === 'bs_telegram');
    e = env('no'); e.ctx.open('bs_online');
    t('ПИН: неверный или «Назад» — раздел не открыт', e.asked.length === 1 && e.opened.length === 0);
    e = env('no'); e.ctx.open('bs_player');
    t('ПИН: прочие разделы — без ПИН', e.asked.length === 0 && e.opened.join() === 'bs_player');
    e = env('none'); e.ctx.open('bs_telegram');
    t('ПИН: нет ParentalControl (старая Lampa) — открываем как раньше', e.ctx.reg() === false && e.opened.join() === 'bs_telegram');
    e = env('throw'); e.ctx.open('bs_telegram');
    t('ПИН: ошибка API — открываем как раньше', e.opened.join() === 'bs_telegram');
}
/* ---- bswatch.js: перенос детского режима — включён ли контроль, спрашиваем у ParentalControl.enabled() ---- */
{
    const store = { bs_kids: 'true', bs_kids_pin: '4321' }, lampa = {};
    const ls = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
    const ctx = { window: { localStorage: ls }, localStorage: ls, $: () => ({}), document: { addEventListener() {} }, console: { log() {} },
        setTimeout: f => f(), clearTimeout() {}, setInterval() {}, clearInterval() {}, Date, Math, JSON, String, Object, Array, parseInt, parseFloat, isNaN,
        Lampa: { Noty: { show() {} }, ParentalControl: { enabled: () => true }, Storage: { field: k => lampa[k], set: (k, v) => { lampa[k] = v; } } } };
    ctx.window.Lampa = ctx.Lampa;
    vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(SRC, 'bswatch.js'), 'utf8') + ';this.M=BSWatch;', ctx);
    ctx.M._kidsMigrate();
    t('детский режим: ParentalControl.enabled() — контроль уже есть (детский профиль CUB) — ПИН не перезаписываем', !('parental_control_pin' in lampa));
}
/* ---- bstg.js: колокольчик Lampa на ТВ и окна подключения ---- */
{
    const mkT = (lampa, store) => {
        const st = Object.assign({}, store || {});
        const ctx = { console: { log() {} }, Date, Math, JSON, String, Object, Array, parseInt, setTimeout: () => 0, setInterval: () => 0, clearInterval() {}, clearTimeout() {},
            document: { body: { className: '' } }, Lampa: lampa };
        ctx.window = ctx; ctx.localStorage = { getItem: k => (k in st ? st[k] : null), setItem: (k, v) => { st[k] = String(v); }, removeItem: k => { delete st[k]; } };
        vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(SRC, 'bstg.js'), 'utf8') + ';this.M=BSTelegram;', ctx);
        return { T: ctx.M, st, ctx };
    };
    const notices = [], pops = [];
    let x = mkT({ Notice: { pushNotice: (cls, el, ok) => { notices.push([cls, el]); ok(); } }, Bell: { push: p => pops.push(p) } });
    const card = x.T._bellCard(77, 'Шоу <b>', '/p.jpg', true);
    t('колокольчик: новая серия — в список уведомлений Lampa, ОК откроет сериал', x.T._tvBell('ep:77:2:5', 'Шоу <b>', 'Вышла новая серия: сезон 2, серия 5', card) === true &&
        notices.length === 1 && notices[0][0] === 'lampa' && notices[0][1].id === 'bs_ep:77:2:5' && notices[0][1].from === 'Sunic Apps' &&
        notices[0][1].card.number_of_seasons === 1 && notices[0][1].card.source === 'tmdb' && notices[0][1].poster === '/p.jpg' && pops.length === 0);
    t('колокольчик: название экранировано (Lampa вставляет как HTML)', notices[0][1].title === 'Шоу &lt;b&gt;');
    t('колокольчик: то же событие второй раз — не дублируем', x.T._tvBell('ep:77:2:5', 'Шоу', 'x', card) === false && notices.length === 1);
    x.T._tvBell('today:77:2:6', 'Шоу', 'Сегодня выходит: сезон 2, серия 6', card);
    t('колокольчик: другое событие — отдельное уведомление', notices.length === 2 && JSON.parse(x.st.bs_bell_seen).length === 2);
    t('колокольчик: карточка фильма — без number_of_seasons', !('number_of_seasons' in x.T._bellCard(5, 'Фильм', '', false)) && x.T._bellCard(5, 'Фильм', '', false).title === 'Фильм');
    const pops2 = [];
    x = mkT({ Bell: { push: p => pops2.push(p) } });
    x.T._tvBell('q:5', 'Фильм', 'Вышел в хорошем качестве: WEB-DL', null);
    t('колокольчик: нет Notice — короткое всплывающее Bell.push', pops2.length === 1 && /Фильм — Вышел в хорошем качестве: WEB-DL/.test(pops2[0].text));
    x = mkT({});
    t('колокольчик: нет ни Notice, ни Bell (старая Lampa) — только бот, метку не ставим', x.T._tvBell('q:5', 'Фильм', 'x', null) === false && !x.st.bs_bell_seen);
    // окна подключения: закрываем своё окно один раз — таймер после «Готово!» не закрывает чужое и не уводит фокус
    let closes = 0, toggles = [];
    x = mkT({ Modal: { open() {}, close: () => { closes++; } }, Controller: { toggle: n => toggles.push(n) } });
    const h = x.T._modalOpen({ html: null });
    t('окно: закрыть — Modal.close и пульт назад', x.T._modalClose(h, 'settings_component') === true && closes === 1 && toggles.join() === 'settings_component');
    t('окно: второй раз (таймер после «Готово!») — ничего не трогаем', x.T._modalClose(h, 'settings_component') === false && closes === 1 && toggles.length === 1);
    const el = {};
    x.ctx.document.body.contains = n => n !== el;
    const h2 = x.T._modalOpen({ html: [el] });
    t('окно: Lampa уже убрала наше окно (новый экран) — чужое не закрываем', x.T._modalClose(h2, 'settings_component') === false && closes === 1);
    const el3 = {};
    x.ctx.document.body.contains = () => true;
    x.ctx.$ = () => ({ closest: () => ({ length: 1, hasClass: c => c === 'hide' }) });
    const h3 = x.T._modalOpen({ html: [el3] });
    t('окно: наше спрятано под другим окном (стек Lampa) — верхнее не закрываем', x.T._modalClose(h3, 'settings_component') === false && closes === 1);
    x.ctx.$ = () => ({ closest: () => ({ length: 1, hasClass: () => false }) });
    const h4 = x.T._modalOpen({ html: [{}] });
    t('окно: наше сверху — закрываем, «Другой способ» без возврата пульта', x.T._modalClose(h4, 'settings_component', true) === true && closes === 2 && toggles.length === 1);
}

/* ---- bswatch.js: отсчёт, «вы ещё смотрите?», субтитры ---- */
{
    const W = load('bswatch.js', 'BSWatch').M;
    const F = { enabled: true, autonext: true, next: true, cancelled: false, endMark: false, skip: false };
    t('отсчёт: последние 15 с серии', W._wantCountdown(12, 2400, F) && W._wantCountdown(15, 2400, F) && !W._wantCountdown(16, 2400, F));
    t('отсчёт: не в самом конце (переход уже идёт)', !W._wantCountdown(0.5, 2400, F));
    t('отсчёт: нет следующей серии — нет отсчёта', !W._wantCountdown(10, 2400, Object.assign({}, F, { next: false })));
    t('отсчёт: есть метка титров Skaz — свой отсчёт не нужен', !W._wantCountdown(10, 2400, Object.assign({}, F, { endMark: true })));
    t('отсчёт: видна кнопка Lampa «Следующая серия» — не мешаем', !W._wantCountdown(10, 2400, Object.assign({}, F, { skip: true })));
    t('отсчёт: автопереход Lampa выключен или отменён — молчим', !W._wantCountdown(10, 2400, Object.assign({}, F, { autonext: false })) && !W._wantCountdown(10, 2400, Object.assign({}, F, { cancelled: true })));
    t('отсчёт: короткие ролики — нет', !W._wantCountdown(10, 200, F));
    // время без пульта к старту серии: сумма прошлых серий (досмотренная наполовину — целиком)
    const idleBefore = (lens, n) => lens.slice(0, n - 1).reduce((s, m) => s + W._epSeconds(m * 60, m * 60 - 90), 0);   // титры пропущены
    const askAt = (m, lim) => { for (let n = 1; n <= 10; n++) if (W._wantStill(idleBefore(Array(10).fill(m), n), lim)) return n; return 0; };
    t('ещё смотрите: серии по 30 мин — вопрос на 3-й', askAt(30, 60) === 3);
    t('ещё смотрите: серии по 28 мин (титры короче) — тоже на 3-й', askAt(28, 60) === 3);
    t('ещё смотрите: серии от часа — сразу на 2-й', askAt(60, 60) === 2 && askAt(75, 60) === 2);
    t('ещё смотрите: серии по 45 мин — на 3-й, по 20 мин — на 4-й', askAt(45, 60) === 3 && askAt(20, 60) === 4);
    t('ещё смотрите: «через 2 часа» — серии по 30 мин на 5-й', askAt(30, 120) === 5);
    t('ещё смотрите: выключено', !W._wantStill(99999, 0));
    t('ещё смотрите: недосмотренная серия — только то, что шло', W._epSeconds(3600, 600) === 600 && W._epSeconds(3600, 1800) === 3600 && W._epSeconds(0, 0) === 0);
    // целиком, как в плеере: тики timeupdate раз в секунду, автопереход за 90 с до конца
    const sim = () => {
        const S = load('bswatch.js', 'BSWatch').M;
        return {
            S, play(min, from) { const d = min * 60; for (let c = from || 0; c <= d - 90; c++) S._stillTick({ duration: d, current: c }); },
            start() { return S._stillOnStart(Date.now()); }
        };
    };
    { const s = sim(); const asks = []; for (let n = 1; n <= 4; n++) { asks.push(s.start()); s.play(30); }
      t('ещё смотрите (плеер): серии по 30 мин — вопрос на 3-й, не раньше', asks.join() === 'false,false,true,true'); }
    { const s = sim(); s.start(); s.play(62); t('ещё смотрите (плеер): серия 62 мин — вопрос уже на 2-й', s.start() === true); }
    { const s = sim(); s.start(); s.play(30); s.start(); s.play(20); s.S.activity(); s.play(30, 1201);
      t('ещё смотрите (плеер): нажали пульт в середине серии — считаем только время после нажатия', s.start() === false && s.S._idle() < 1000); }
    { const s = sim(); s.start(); s.play(30); s.S._stillTick({ duration: 1800, current: 1700 }); s.S._stillTick({ duration: 1800, current: 100 });
      t('ещё смотрите (плеер): перемотка вперёд и назад — не просмотр', s.S._idle() === 0 && s.start() === false); }
    { const s = sim(); s.start(); s.play(62);
      t('ещё смотрите (плеер): перерыв больше 30 мин (запуск из бота на другой день) — счёт заново', s.S._stillOnStart(Date.now() + 31 * 60000) === false && s.S._idle() === 0); }
}
{
    // свой детский режим убран: включённый переносим в родительский контроль Lampa с тем же ПИН
    const kids = (store, lampa) => {
        const said = [];
        const ls = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
        const ctx = { window: { localStorage: ls }, localStorage: ls, $: () => ({}), document: { addEventListener() {} }, console: { log() {} },
            setTimeout: f => f(), clearTimeout() {}, setInterval() {}, clearInterval() {}, Date, Math, JSON, String, Object, Array, parseInt, parseFloat, isNaN,
            Lampa: { Noty: { show: x => said.push(x) }, Storage: { field: k => lampa[k], set: (k, v) => { lampa[k] = v; } } } };
        ctx.window.Lampa = ctx.Lampa;
        vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(SRC, 'bswatch.js'), 'utf8') + ';this.M=BSWatch;', ctx);
        const moved = ctx.M._kidsMigrate();
        return { moved, said: said.join('|') };
    };
    let st = { bs_kids: 'true', bs_kids_pin: '4321' }, lp = {};
    let r = kids(st, lp);
    t('детский режим: включённый — родительский контроль Lampa с тем же ПИН', r.moved && lp.parental_control === true && lp.parental_control_pin === '4321' && /родительский контроль/.test(r.said));
    t('детский режим: свои ключи убраны', !('bs_kids' in st) && !('bs_kids_pin' in st));
    st = { bs_kids: 'true', bs_kids_pin: '1111' }; lp = { parental_control: true, parental_control_pin: '9999' };
    kids(st, lp);
    t('детский режим: у Lampa контроль уже включён — её ПИН не трогаем', lp.parental_control_pin === '9999');
    st = { bs_kids: 'false' }; lp = {}; r = kids(st, lp);
    t('детский режим: был выключен — ничего не включаем и не пишем', !r.moved && !('parental_control' in lp) && r.said === '' && !('bs_kids' in st));
}


/* ---- bshub.js: панель Smart Hub ---- */
{
    // ряды Lampa для панели не отправляем (служба превью стёрла бы значок Lampa); другие app control — как есть
    const store = { bs_hub_art: '{"tv:1":{"p":"/x.jpg","t":1}}', bs_hub_turk: '{}', bs_hub_sent: '1', bs_hub_mode: 'off', bs_hub_mode_v: '2' };
    const calls = [];
    const app = { launchAppControl(ctrl, id) { calls.push(ctrl.operation); } };
    const ctx = { window: {}, console: { log() {} }, JSON, tizen: { application: app } };
    ctx.window = ctx; ctx.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
    vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(SRC, 'bshub.js'), 'utf8') + ';this.M=BSHub;', ctx);
    const H = ctx.M;
    app.launchAppControl({ operation: 'http://tizen.org/appcontrol/operation/pick', data: [{ key: 'caller', value: ['ForegroundApp', '{"sections":[]}'] }] }, 'x.service');
    app.launchAppControl({ operation: 'http://tizen.org/appcontrol/operation/view', data: [] }, 'x.other');
    t('панель ТВ: ряд Lampa для службы превью не уходит, другие запуски — как есть', calls.join() === 'http://tizen.org/appcontrol/operation/view');
    t('панель ТВ: старые данные рядов стёрты один раз', !('bs_hub_art' in store) && !('bs_hub_turk' in store) && !('bs_hub_sent' in store) && store.bs_hub_mode_v === '3');
    t('панель ТВ: start и push на месте (их зовут loader.js и bscontinue.js)', typeof H.start === 'function' && typeof H.push === 'function' && H.start() === undefined && H.push() === undefined);
    const f1 = app.launchAppControl;
    vm.runInContext(fs.readFileSync(path.join(SRC, 'bshub.js'), 'utf8') + ';this.M=BSHub;', ctx);
    t('панель ТВ: файл загружен второй раз — перехват не двойной', app.launchAppControl === f1);
}

/* ---- bsprobe.js: вердикт потока и поиск серии ---- */
{
    const B = load('bsprobe.js', 'BSProbe').M;
    t('поток: 404/410/500 — мёртвый', B._verdict(404, '', true) === 'dead' && B._verdict(410, '', false) === 'dead' && B._verdict(500, '', true) === 'dead');
    t('поток: 502/503/504 (сервер занят) — не мёртвый, решает плеер', B._verdict(503, '', true) === 'unknown' && B._verdict(502, '', false) === 'unknown' && B._verdict(504, '', true) === 'unknown');
    t('поток: плейлист с #EXTM3U — живой', B._verdict(200, '#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1\nx.m3u8', true) === 'ok');
    t('поток: видеофайл 200/206 — живой', B._verdict(200, '', false) === 'ok' && B._verdict(206, '', false) === 'ok');
    t('поток: 403, нет ответа, странная страница — «не знаем», решает плеер', B._verdict(403, '', true) === 'unknown' && B._verdict(0, '', true) === 'unknown' && B._verdict(200, '<html>captcha', true) === 'unknown');
    const want = { season: 2, episode: 5, voice: 'HDrezka Studio' };
    const seasons = [{ text: '1 сезон', url: 's1', active: true }, { text: '2 сезон', url: 's2' }];
    t('серия: нужный сезон — переходим', B._decide([{ method: 'call', season: 1, episode: 5 }], seasons, want).go === 's2');
    t('серия: такого сезона нет — источник не подходит', B._decide([], [{ text: '1 сезон', url: 's1' }, { text: '3 сезон', url: 's3' }], want).missing === true);
    const s2 = [{ text: '1 сезон', url: 's1' }, { text: '2 сезон', url: 's2', active: true }, { text: 'Дубляж', url: 'v1', active: true }, { text: 'HDrezka Studio', url: 'v2' }];
    const st = {};
    t('серия: та же озвучка — переходим', B._decide([{ method: 'call', season: 2, episode: 5 }], s2, want, st).go === 'v2');
    const hit = B._decide([{ method: 'call', season: 2, episode: 4 }, { method: 'call', season: 2, episode: 5, url: 'e5' }], s2, want, st);
    t('серия: озвучку уже пробовали — берём серию в той, что есть', hit.item && hit.item.url === 'e5');
    t('серия: нет нужной серии', B._decide([{ method: 'call', season: 2, episode: 4 }], [], { season: 2, episode: 9 }).missing === true);
    t('серия: сезоны списком папок', B._decide([{ method: 'link', text: '1 сезон', url: 'a' }, { method: 'link', text: '2 сезон', url: 'b' }], [], want).go === 'b');
    t('серия: единственная папка — внутрь', B._decide([{ method: 'link', text: 'Rezka', url: 'only' }], [], want).go === 'only');
    t('фильм: первый запускаемый', B._decide([{ method: 'play', url: 'm' }], [], { season: 0, episode: 0 }).item.url === 'm');
    t('фильм: только «похожие» — у источника его нет', B._decide([{ method: 'link', similar: true, url: 'x' }, { method: 'link', similar: true, url: 'y' }], [], {}).missing === true);
    t('озвучка: обрезанное имя с «...» совпадает', B._sameVoice('HDrezka Studio (Укр)', 'HDrezka Studio...') && !B._sameVoice('Дубляж', 'LostFilm'));
    t('сезон: распознаём подписи', B._isSeasonLabel('2 сезон') && B._isSeasonLabel('Season 3') && !B._isSeasonLabel('Дубляж'));
    // 3D-раздачи (SBS/OU) сами не выбираем, пока есть обычная версия
    t('3D: распознаём SBS, OU, «3D», стерео', B.is3D({ title: 'Холодное сердце 3D' }) && B.is3D({ text: 'Дубляж [H-SBS]' }) && B.is3D('1080p OU') && B.is3D({ title: 'Стерео' }));
    t('3D: обычные названия — не 3D', !B.is3D({ title: 'Холодное сердце' }) && !B.is3D({ title: 'You' }) && !B.is3D({ title: 'Дубляж 1080p' }) && !B.is3D({ title: 'Toubab' }));
    t('3D: качество только 3D-метками — 3D', B.is3D({ title: 'Дубляж', quality: { '1080p 3D': 'a' } }) && !B.is3D({ title: 'Дубляж', quality: { '1080p': 'a', '1080p 3D': 'b' } }));
    t('фильм: 3D первым в списке — включаем обычный', B._decide([{ method: 'play', title: 'Дубляж 3D', url: '3d' }, { method: 'play', title: 'Дубляж', url: '2d' }], [], { season: 0, episode: 0 }).item.url === '2d');
    t('фильм: есть только 3D — включаем его', B._decide([{ method: 'play', title: 'Дубляж SBS', url: '3d' }], [], { season: 0, episode: 0 }).item.url === '3d');
    t('фильм: папки озвучек — мимо 3D', B._decide([{ method: 'link', text: 'Дубляж 3D', url: 'a' }, { method: 'link', text: 'Дубляж', url: 'b' }], [], {}).go === 'b');
    {   // «нет серии» у сериала — только про эту серию: для других серий источник остаётся в выборе
        const P = load('bsprobe.js', 'BSProbe');
        const list = [{ key: 'rezka', url: 'a' }, { key: 'filmix', url: 'b' }];
        P.ctx.Lampa = { Activity: { active: () => ({ movie: { id: 77 } }) }, Storage: { cache: () => ({ 77: { list } }) } };
        const comp = {}, e5 = { season: 2, episode: 5 }, e6 = { season: 2, episode: 6 };
        P.M._mark(77, 'rezka', 'missing', e5);
        t('пробы: нет 5-й серии — для 5-й источник не берём, для 6-й берём', P.M._candidates(comp, [], e5).join() === 'filmix' && P.M._candidates(comp, [], e6).join() === 'rezka,filmix');
        P.M._mark(77, 'filmix', 'dead', e5);
        t('пробы: мёртвый поток у сериала — как раньше, источник плохой', P.M._candidates(comp, [], e6).join() === 'rezka');
        P.M._mark(77, 'rezka', 'missing', { season: 0, episode: 0 });
        t('пробы: фильм — «нет фильма» исключает источник, как раньше', P.M._candidates(comp, []).join() === '' && P.M.state('rezka') === 'missing');
    }
    t('prefer2D: список без 3D не меняется', B.prefer2D([{ title: 'a' }, { title: 'b' }]).length === 2 && B.prefer2D([]).length === 0);
}

{
    // «Продолжить или сначала»
    const W = (() => { const ctx = { window: {}, Lampa: {}, $: () => ({}), document: { addEventListener() {} }, console: { log() {} }, setTimeout, clearTimeout, setInterval, clearInterval, Date, Math, JSON, String, Object, Array, parseInt, parseFloat, isNaN };
        ctx.window = ctx; vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(SRC, 'bswatch.js'), 'utf8') + ';this.M=BSWatch;', ctx); return ctx.M; })();
    const now = 100 * 86400000, H = 3600000, tl = p => ({ percent: p, time: 2400 });
    t('продолжить/сначала: смотрели 2 дня назад, на 40 % — спросить', W._wantResume(tl(40), { at: now - 48 * H }, now, 'old', 'continue'));
    t('продолжить/сначала: смотрели час назад — не спрашивать', !W._wantResume(tl(40), { at: now - H }, now, 'old', 'continue'));
    t('продолжить/сначала: почти досмотрено (95 %) и первая минута — не спрашивать', !W._wantResume(tl(95), { at: 0 }, now, 'old', 'continue') && !W._wantResume({ percent: 5, time: 30 }, { at: 0 }, now, 'always', 'continue'));
    t('плашка серии: название серии есть', JSON.stringify(W._epLines('Солдаты', 12, 15, 'Новенький')) === JSON.stringify({ show: 'Солдаты', ep: 'Сезон 12 · Серия 15', name: 'Новенький' }));
    t('плашка серии: «Серия 15» / «S12E15» — не повторяем', W._epLines('Солдаты', 12, 15, 'Серия 15').name === '' && W._epLines('X', 1, 2, 'S01E02').name === '');
    t('продолжить/сначала: «всегда» — и без нашей записи', W._wantResume(tl(40), null, now, 'always', 'continue'));
    t('продолжить/сначала: выключено или в Lampa «Тайм-код» не «Продолжить» — не спрашивать', !W._wantResume(tl(40), { at: 0 }, now, 'off', 'continue') && !W._wantResume(tl(40), { at: 0 }, now, 'old', 'ask'));
}
{
    // Telegram: чат из getUpdates, новая ли серия
    const ctx = { window: {}, console: { log() {} }, Date, Math, JSON, String, Object, Array, parseInt, setTimeout, setInterval };
    ctx.window = ctx; vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(SRC, 'bstg.js'), 'utf8') + ';this.M=BSTelegram;', ctx);
    const T = ctx.M, now = Date.parse('2026-10-13');
    t('telegram: чат — из последнего сообщения боту', T._chatFrom([{ message: { chat: { id: 1, type: 'private' } } }, { message: { chat: { id: 42, type: 'private' } } }]) === '42' && T._chatFrom([]) === '');
    t('telegram: владелец — только личный чат, не группа и не канал', T._chatFrom([{ message: { chat: { id: 1, type: 'private' } } }, { message: { chat: { id: -5, type: 'group' } } }, { channel_post: { chat: { id: -7, type: 'channel' } } }]) === '1');
    t('telegram: вышла серия новее — сообщить', T._isNew({ s: 12, e: 15 }, { season_number: 12, episode_number: 16, air_date: '2026-10-12' }, now));
    t('telegram: та же серия или сериал впервые — молчать', !T._isNew({ s: 12, e: 16 }, { season_number: 12, episode_number: 16, air_date: '2026-10-12' }, now) && !T._isNew(null, { season_number: 1, episode_number: 2, air_date: '2026-10-12' }, now));
    const d0 = new Date(2026, 9, 13).getTime();
    t('подписка: «через 3 дня (16 окт)»', T._nextText({ season_number: 12, episode_number: 17, air_date: '2026-10-16' }, d0) === 'Следующая серия: 12×17 — через 3 дня (16 окт)');
    t('подписка: завтра, 21 день, дата неизвестна', /завтра/.test(T._nextText({ season_number: 1, episode_number: 2, air_date: '2026-10-14' }, d0)) &&
        /через 21 день/.test(T._nextText({ season_number: 1, episode_number: 2, air_date: '2026-11-03' }, d0)) && /не объявлена/.test(T._nextText(null, d0)));
    t('подписка: кнопка — только на последней вышедшей серии', T._isLatest(12, 16, { season_number: 12, episode_number: 16 }) && !T._isLatest(12, 15, { season_number: 12, episode_number: 16 }));
    const tk = ('123456789:AA' + 'HdqTcvCH1vGWJxfSeofSAs0K5PALDsaw');
    const fr = T._tokenFrom('{"event":"open"}\n{"event":"message","id":"a1","time":100,"message":" ' + tk + ' "}\n{"event":"message","id":"b2","time":120,"message":"привет"}');
    t('telegram QR: токен из сообщения ntfy, дальше — после последнего (id)', fr[0] === tk && fr[1] === 'b2');
    t('telegram QR: без токена — пусто', T._tokenFrom('{"event":"message","time":5,"message":"abc"}')[0] === '');
    const day = new Date(2026, 9, 13).getTime();   // вт, 13 окт
    const seenW = { 1: { name: 'Солдаты', next: { s: 12, e: 17, d: '2026-10-16' } }, 2: { name: 'Кэрри', next: { s: 1, e: 3, d: '2026-10-14' } }, 3: { name: 'Далеко', next: { s: 1, e: 9, d: '2026-11-01' } } };
    const wl = T._weekLines(seenW, ['1', '2', '3'], day);
    t('сводка: только 7 дней, по дате', wl.length === 2 && /Кэрри 1×3/.test(wl[0]) && /^• пт 16 окт — Солдаты 12×17$/.test(wl[1]));
    t('сводка: неделя считается с понедельника', T._weekKey(new Date(2026, 9, 18, 12).getTime()) === '2026-10-12' && T._weekKey(day) === '2026-10-12' && T._weekKey(new Date(2026, 9, 19).getTime()) === '2026-10-19');
    t('бот поиск: подпись — название, год, тип, рейтинг', /^Солдаты \(2004\)\nСериал · ★ 7\.5/.test(T._caption({ media_type: 'tv', name: 'Солдаты', first_air_date: '2004-01-26', vote_average: 7.46, overview: 'Про армию' })));
    const mr = T._menuRows(), flat = [].concat.apply([], mr).map(b => b.callback_data);
    t('меню бота: разделы кнопками «mn:», как у бота Skaz', ['mn:find', 'mn:pic', 'mn:type', 'mn:want', 'mn:subs', 'mn:week', 'mn:tvs', 'mn:help', 'mn:settings'].every(c => flat.indexOf(c) >= 0) && flat.indexOf('mn:profile') < 0 && mr.every(r => r.length <= 3));
    t('меню бота: без повторов, «Поддержать» — в «Помощи», а не отдельной плиткой', flat.length === new Set(flat).size && flat.indexOf('mn:support') < 0);
    t('меню бота: плитки парами — рядов не больше шести', mr.length <= 6);
    t('бот: AI-ассистент CUB — сериал узнаётся по name, без постера — мимо', (() => {
        const c = T._cubCards([{ id: 1, title: 'Интерстеллар', poster_path: '/a.jpg' }, { id: 2, name: 'Тьма', poster_path: '/b.jpg' }, { id: 3, title: 'Без постера' }]);
        return c.length === 2 && c[0].media_type === 'movie' && c[1].media_type === 'tv';
    })());
    t('меню бота: команды у кнопки «Меню» слева от поля ввода', T._commands.map(c => c.command).join(',') === 'menu,find,type,want,subs,week,tvs,profile,help,settings,lang');
    t('меню бота: «⌨️ Набрать на ТВ»', flat.indexOf('mn:type') >= 0);
    const sl = [{ media_type: 'tv', id: 1 }, { media_type: 'movie', id: 2 }, { media_type: 'movie', id: 3 }];
    const b0 = T._slideButtons(sl, 0), b1 = T._slideButtons(sl, 1);
    t('слайдер: сериал — подписка, стрелки по кругу, счётчик', b0[1].length === 2 && b0[2][0].callback_data === 'p:2' && b0[2][1].text === '1 / 3' && b0[2][2].callback_data === 'p:1');
    const bm = T._slideButtons(sl, 2, true);
    t('слайдер: есть ещё страницы — «3 / 3+», ▶ подгружает (p:3), а не по кругу', bm[2][1].text === '3 / 3+' && bm[2][2].callback_data === 'p:3');
    t('слайдер: фильм — «Смотреть» и «Хочу посмотреть», без подписки', b1[1].length === 1 && b1[0][0].callback_data === 'v:m:2' && b1[0][1].callback_data === 'w:m:2');
    const pq = T._parseQuery;
    t('поиск: «фильмы Марвел компании за 2026» — студия, тип, год', (p => p.studio && p.studio.company === 420 && p.type === 'movie' && p.year === 2026 && p.title === '')(pq('фильмы Марвел компании за 2026')));
    t('поиск: «Доктор Стрендж 2026» — название и год', (p => p.title === 'доктор стрендж' && p.year === 2026 && !p.studio)(pq('Доктор Стрендж 2026')));
    t('поиск: «2026» — только год', (p => p.year === 2026 && p.title === '')(pq('2026')));
    t('поиск: «сериалы Netflix» — сеть, тип', (p => p.type === 'tv' && p.studio.network === 213)(pq('сериалы Netflix')));
    const gm = text => ({ candidates: [{ content: { parts: [{ text }] } }] });
    t('картинка: ответ Gemini -> поиск по оригиналу с годом', (r => r.query === 'Doctor Strange 2016' && r.title === 'Доктор Стрэндж / Doctor Strange (2016)')(T._fromGemini(gm('{"title":"Доктор Стрэндж","original_title":"Doctor Strange","year":2016,"type":"movie","sure":true}'))));
    t('картинка: JSON внутри текста ```', T._fromGemini(gm('```json\n{"title":"Солдаты","original_title":"Солдаты","year":2004}\n```')).query === 'Солдаты 2004');
    t('картинка: не узнал — null', T._fromGemini(gm('{"title":"","original_title":""}')) === null && T._fromGemini({}) === null);
    t('картинка: ключ Gemini узнаётся, обычный текст — нет', T._isGeminiKey(('AI' + 'zaSyA1234567890abcdefghijklmnopqrstu')) && !T._isGeminiKey('Аватар 2009') && T._isGeminiKey(('AQ.' + 'Ab8RN6Jabcdefghij-klmnopqrstuvwxyz0123456789ABCDEF')));
    t('картинка: ключ любого будущего вида — тоже ключ', T._isGeminiKey('gk_live.9f8e7d6c5b4a3f2e1d0c9b8a7f6e5d4c'));
    t('картинка: длинные названия и ссылки — не ключ', !T._isGeminiKey('Guardians of the Galaxy Vol. 3 2023') && !T._isGeminiKey('Pirates_of_the_Caribbean_Dead_Mans_Chest') && !T._isGeminiKey('https://www.kinopoisk.ru/film/12345678901234/'));
    const mk = (n, g = ['generateContent']) => ({ name: 'models/' + n, supportedGenerationMethods: g });
    const rk = T._rankModels([mk('gemini-2.5-pro'), mk('gemini-2.5-flash-lite'), mk('gemini-3.0-flash-preview'), mk('gemini-2.0-flash'), mk('gemini-2.5-flash'),
        mk('gemini-embedding-001', ['embedContent']), mk('gemini-2.5-flash-preview-tts'), mk('gemini-2.5-flash-image'), mk('gemini-flash-latest')]);
    t('модели: Lite первыми (самый большой бесплатный лимит), потом Flash; Pro, tts, embedding, image — нет',
        rk.join() === 'gemini-2.5-flash-lite,gemini-flash-latest,gemini-2.5-flash,gemini-2.0-flash,gemini-3.0-flash-preview');
    const gnow = Date.UTC(2026, 9, 13, 15, 0);
    t('модели: 429 PerDay — лимит на сегодня до 8:00 UTC завтра', (e => e.kind === 'day' && e.until === Date.UTC(2026, 9, 14, 8, 0))(T._geminiError(429, '{"error":{"message":"Quota exceeded","details":[{"violations":[{"quotaId":"GenerateRequestsPerDayPerProjectPerModel-FreeTier"}]}]}}', gnow)));
    t('модели: 429 в минуту — подождать retryDelay', (e => e.kind === 'minute' && e.until === gnow + 37000)(T._geminiError(429, '{"error":{"message":"Quota exceeded per minute","details":[{"retryDelay":"37s"}]}}', gnow)));
    t('модели: 503 high demand — занята', T._geminiError(503, '{"error":{"message":"This model is currently experiencing high demand."}}', gnow).kind === 'busy');
    t('модели: плохой ключ', T._geminiError(400, '{"error":{"message":"API key not valid. Please pass a valid API key."}}', gnow).kind === 'key');
    t('модели: все на сегодня — «лимит закончился» и время', /закончился у всех моделей/.test(T._geminiSummary([{ id: 'a', kind: 'day', until: gnow }, { id: 'b', kind: 'day', until: gnow }], gnow)));
    t('модели: перегружены — «через минуту», по каждой строка', (x => /через минуту/.test(x) && /• a — перегружена/.test(x) && /• b — лимит на сегодня/.test(x))(T._geminiSummary([{ id: 'a', kind: 'busy' }, { id: 'b', kind: 'day', until: gnow }], gnow)));
    const gt = T._guestTracked({ subs: [{ id: 1, tv: true }, { id: 2, tv: true }], want: [{ id: 1, tv: true }, { id: 3, tv: false }, { id: 4, tv: true }], muted: ['2'] });
    t('люди: уведомления — подписки и «Хочу посмотреть» (сериалы), без отписанных и повторов', gt.map(c => c.id).join() === '1,4');
    const na = T._nextAfter, ep = (s, e, d) => ({ season_number: s, episode_number: e, air_date: d });
    t('след. серия: TMDB дал ту же 12-ю, что смотрят, — берём 13-ю из списка сезона', (x => x.episode_number === 13 && x.air_date === '2026-11-17')(na(ep(1, 12, '2026-11-16'), 1, 12, [ep(1, 11, '2026-11-10'), ep(1, 12, '2026-11-16'), ep(1, 14, '2026-11-19'), ep(1, 13, '2026-11-17')])));
    t('след. серия: TMDB дал серию после текущей — как есть', na(ep(1, 13, '2026-11-17'), 1, 12, []).episode_number === 13);
    t('след. серия: в списке дальше ничего — null («дата не объявлена»)', na(ep(1, 12, '2026-11-16'), 1, 12, [ep(1, 12, '2026-11-16'), ep(1, 13, null)]) === null);
    t('уведомления: о 12-й уже писали или её смотрели — не новость, 13-я — новость', T._epKnown(1, 12, { s: 1, e: 12 }, null) && T._epKnown(1, 12, null, { s: 1, e: 12 }) && T._epKnown(1, 3, null, { s: 2, e: 1 }) && !T._epKnown(1, 13, { s: 1, e: 12 }, { s: 1, e: 12 }) && !T._epKnown(1, 1, {}, null));
    t('след. серия: дата уже прошла — «уже вышла», а не «сегодня»', /уже вышла/.test(T._nextText(ep(1, 12, '2026-11-12'), new Date(2026, 10, 16).getTime())) && /сегодня/.test(T._nextText(ep(1, 13, '2026-11-16'), new Date(2026, 10, 16).getTime())));
    const ol = (list, mine, u) => T._ownerList(list, mine, u).map(c => c.id).join();
    const olTv = [{ id: 10 }, { id: 11 }, { id: 12 }], olU = { '555': { name: 'Шахноза', subs: [{ id: 11, tv: true }], want: [{ id: 12, tv: true }] }, '666': { name: 'Бан', banned: true, subs: [{ id: 10, tv: true }] } };
    t('люди: подписка на Шахнозу — владельцу о сериале не пишем (даже если смотрели на ТВ), её «Хочу посмотреть» не мешает', ol(olTv, [], olU) === '10,12');
    t('люди: владелец сам подписан — пишем обоим', ol(olTv, [{ id: 11 }], olU) === '10,11,12');
    t('люди: отписанное у человека и отключённые люди владельца не трогают', ol(olTv, [], { '555': { subs: [{ id: 11, tv: true }], muted: ['11'] }, '666': { banned: true, subs: [{ id: 10, tv: true }] } }) === '10,11,12');
    t('люди: без людей — всё как было', ol(olTv, [], {}) === '10,11,12');
    t('люди: пустой человек — пусто', T._guestTracked(null).length === 0 && T._guestTracked({}).length === 0);
    t('люди: карточка в список — сериал/фильм', T._mini({ id: 7, name: 'X', poster_path: '/p' }, 't').tv === true && T._mini({ id: 8, title: 'Y' }, 'm').name === 'Y');
    t('ИИ в поиске: описание — 5+ слов без года и студии', T._isDescription('фильм где мужик застрял на марсе') && !T._isDescription('Доктор Стрендж 2016') && !T._isDescription('Солдаты') && !T._isDescription('фильмы марвел про космос и героев 2026'));
    const upd = (id, text) => ({ update_id: id, message: { chat: { id: id, type: 'private' }, text } });
    t('владелец при подключении — не гость, писавший последним', T._chatFrom2([upd(111, 'a'), upd(222, 'b')], { '222': {} }) === '111' && T._chatFrom2([upd(111, 'a'), upd(222, 'b')]) === '222');
    t('новый ТВ: код из сообщения — с дефисами, пробелами, слитно, строчными', T._joinFrom('ABCD-2345-EFGH') === 'ABCD2345EFGH' && T._joinFrom('abcd 2345 efgh') === 'ABCD2345EFGH' &&
        T._joinFrom(' ABCD2345EFGH ') === 'ABCD2345EFGH' && T._joinFrom('aBcD-2345 eFgH') === 'ABCD2345EFGH');
    t('новый ТВ: год, телефон, прежний код из 8 цифр и обычный текст — не код', T._joinFrom('2026') === '' && T._joinFrom('Солдаты 2004') === '' && T._joinFrom('1234 5678') === '' &&
        T._joinFrom('12345678') === '' && T._joinFrom('+998 90 123 45 67') === '' && T._joinFrom('998901234567') === '' && T._joinFrom('strengthened') === '' &&
        T._joinFrom('ABCD-2345-EFGO') === '' && T._joinFrom('ABCD-2345-EFG') === '' && T._joinFrom('ABCD-2345-EFGHJ') === '');
    t('новый ТВ: тема зависит от кода', T._joinTopic('ABCD2345EFGH') !== T._joinTopic('ABCD2345EFGJ') && /^lampa-join-[0-9a-f]{24}$/.test(T._joinTopic('ABCD2345EFGH')));
    t('новый ТВ: код на экране — XXXX-XXXX-XXXX', T._joinShow('ABCD2345EFGH') === 'ABCD-2345-EFGH');
    const jline = JSON.stringify({ event: 'message', time: 100, message: JSON.stringify({ t: 'join', token: ('123456789:AA' + 'HdqTcvCH1vGWJxfSeofSAs0K5PALDsaw'), chat: '42' }) });
    t('новый ТВ: токен и чат из темы', (m => m && m.chat === '42' && /^123456789:/.test(m.token))(T._joinMsg('{"event":"open"}\n' + jline + '\n', null)));
    t('новый ТВ: чужое в теме — не подключение', T._joinMsg(JSON.stringify({ event: 'message', message: '{"t":"join","token":"x"}' }), null) === null);
    t('имя ТВ: из настроек телевизора, без «[TV] »', T._cleanDevName({ device: { name: '[TV] Samsung Q60BA 55 TV' } }) === 'Samsung Q60BA 55 TV');
    const lb = T._tvLabels([{ id: 'aaa1', name: 'Samsung TV', model: 'QE55', ip: '1' }, { id: 'bbb2', name: 'Samsung TV', model: 'UE43', ip: '1' }, { id: 'ccc3', name: 'Зал', ip: '1' }]);
    t('имя ТВ: одинаковые различаются моделью', lb[0].text === '📺 Samsung TV · QE55' && lb[1].text === '📺 Samsung TV · UE43' && lb[2].text === '📺 Зал');
    const lb2 = T._tvLabels([{ id: 'aaa1', name: 'Samsung TV', model: 'QE55', ip: '1' }, { id: 'bbb2', name: 'Samsung TV', model: 'QE55', ip: '1' }]);
    t('имя ТВ: за ТВ отвечает служба — «Lampa закрыта» / «экран выключен»', (l => l[0].text === '📺 Офис (экран выключен)' && l[1].text === '📺 Зал (Lampa закрыта)')(
        T._tvLabels([{ id: 'svc1', name: 'Офис', ip: '1', svc: true, pw: 'standby' }, { id: 'svc2', name: 'Зал', ip: '1', svc: true, pw: 'on' }])));
    t('имя ТВ: другой ТВ без адреса — помечен «старая Lampa»', T._tvLabels([{ id: 'zzz9', name: 'ТВ PIW' }])[0].text === '📺 ТВ PIW (старая Lampa)');
    t('имя ТВ: и модель одинаковая — кусочек id', lb2[0].text === '📺 Samsung TV · AAA' && lb2[1].text === '📺 Samsung TV · BBB');
    t('поиск: просто название — без года и студии', (p => p.title === 'солдаты' && !p.year && !p.studio)(pq('Солдаты')));
    t('telegram: новая, но вышла давно — молчать', !T._isNew({ s: 1, e: 1 }, { season_number: 1, episode_number: 5, air_date: '2026-09-01' }, now));
}
{
    // «Фильм — сразу по-русски»: выбор озвучки
    const ctx = { window: {}, Lampa: {}, $: () => ({}), document: { addEventListener() {} }, console: { log() {} }, setTimeout, setInterval, clearInterval, Date, Math, JSON, String, Object, Array, parseInt, isNaN };
    ctx.window = ctx; vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(SRC, 'bscontinue.js'), 'utf8') + ';this.M=BSContinue;', ctx);
    const C = ctx.M;
    const opts = [{ translate: 'Украинский' }, { translate: 'Оригинал (ENG)' }, { translate: 'HDrezka Studio' }, { translate: 'Дубляж' }, { title: 'Субтитры' }];
    t('по-русски: дубляж лучше прочих русских', C._pickRu(opts) === opts[3]);
    t('по-русски: без дубляжа — любая русская, не украинская/оригинал', C._pickRu([opts[0], opts[1], opts[2]]) === opts[2]);
    t('по-русски: русских нет — ничего', C._pickRu([opts[0], opts[1], opts[4]]) === null);
}
{
    // настройки Skaz (onlines.js) не перебиваем: тип перевода и его вопрос «Продолжить?»
    const run = (lampa, local, card) => {
        const said = [], store = Object.assign({}, local);
        const ctx = { $: () => ({}), document: { addEventListener() {} }, console: { log() {} }, setTimeout, setInterval, clearInterval, Date, Math, JSON, String, Object, Array, parseInt, isNaN,
            localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } },
            Lampa: { Noty: { show: x => said.push(x) }, Utils: { hash: s => s },
                Storage: { get: (k, d) => (k in lampa ? lampa[k] : d), field: k => lampa[k], cache: () => ({ 'Show': { season: 1, episode: 3 } }) } } };
        ctx.window = ctx; vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(SRC, 'bscontinue.js'), 'utf8') + ';this.M=BSContinue;', ctx);
        const o = { movie: card }; ctx.M._autoResume(o);
        if (card.next) { said.length = 0; ctx.M._autoResume({ movie: card.next }); }   // следующий фильм сразу после этого
        return { said: said.join(' | '), ep: o.lampac_continue_episode };
    };
    const film = { id: 7, title: 'Фильм', original_title: 'Film' };
    t('skaz: новый фильм — сразу по-русски', /русскую/.test(run({}, {}, film).said));
    t('skaz: экран не забрал задание фильма (Online Mod) — следующий фильм сразу тоже по-русски', /русскую/.test(run({}, {}, Object.assign({ next: { id: 8, title: 'Второй', original_title: 'Second' } }, film)).said));
    t('skaz: в Skaz запомнен оригинал — по-русски не включаем', run({ skaz_voice_pref: 'orig' }, {}, film).said === '');
    t('skaz: «Запоминать тип перевода» выключен — по-русски как обычно', /русскую/.test(run({ skaz_voice_pref: 'sub', skaz_voice_auto: false }, {}, film).said));
    const show = { id: 9, name: 'Шоу', original_name: 'Show', number_of_seasons: 2 };
    const rec = { bs_resume: JSON.stringify([{ card: show, s: 1, e: 3, pos: 100, dur: 1000 }]) };
    t('skaz: новый вид — продолжаем сериал сами', run({}, rec, show).ep > 0);
    t('skaz: классический вид с «Предлагать продолжение» — его ответ не перебиваем', run({ skaz_ui_mode: 'classic', lampac_continue_play: true }, rec, show).ep === undefined);
}
/* ---- bstg.js: записи Shots (свой ключ списка) и разовое «что нового» ---- */
{
    const mk = (store, pkg) => {
        const ctx = { console: { log() {} }, Date, Math, JSON, String, Object, Array, parseInt, setTimeout: () => 0, setInterval: () => 0, XMLHttpRequest: Object.assign(function () {}, { prototype: { open() {}, send() {} } }),
            Uint8Array, unescape, escape, encodeURIComponent, decodeURIComponent,
            Lampa: { Noty: { show() {} }, Storage: { get: () => [] } },
            tizen: { application: { getCurrentApplication: () => ({ appInfo: { version: pkg || '1.7.63' } }) } } };
        ctx.window = ctx;
        ctx.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
        vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(SRC, 'bstg.js'), 'utf8') + ';this.M=BSTelegram;', ctx);
        return ctx.M;
    };
    let st = { bs_tg_shots: '["11","12"]' };
    mk(st)._shotsMigrate();
    t('shots: список переехал в свой ключ, переключатель снова по умолчанию (вкл.)', st.bs_tg_shots_sent === '["11","12"]' && !('bs_tg_shots' in st));
    st = { bs_tg_shots: 'false', bs_tg_shots_sent: '["1"]' }; mk(st)._shotsMigrate();
    t('shots: явное «выкл.» не трогаем', st.bs_tg_shots === 'false' && st.bs_tg_shots_sent === '["1"]');
    st = { bs_tg_token: '123456789:' + 'A'.repeat(35), bs_tg_chat: '5', bs_tg_shots_sent: '["1"]' };
    try { mk(st)._onShot({ id: 77, status: 'ready', file: 'http://x/v.mp4' }); } catch (e) {}
    t('shots: готовая запись запоминается в своём ключе, переключатель не затирается', st.bs_tg_shots_sent === '["77","1"]' && !('bs_tg_shots' in st));
    const T = mk({});
    t('что нового: метка пакета — по версии его кода', T._newsPkgFlag('1.7.50') === '7' && T._newsPkgFlag('1.7.55') === '8' && T._newsPkgFlag('1.7.62') === '9' && T._newsPkgFlag('1.7.40') === '');
    // офисный ТВ: пакет 1.7.50 (ждёт '7'), модули с GitHub уже отправили «9» — ни один из двух кодов больше не пишет
    st = { bs_tg_cmds: '9' }; const P50 = mk(st, '1.7.50');
    t('что нового: уже отправленное не повторяется после отката на пакет', P50._newsDue() === false && st.bs_tg_cmds === '7' && st.bs_tg_news === '9' && P50._newsDue() === false);
    st = { bs_tg_cmds: '7' }; const P50b = mk(st, '1.7.50');
    t('что нового: новое — ровно один раз', P50b._newsDue() === true && P50b._newsDue() === false && st.bs_tg_cmds === '7');
    st = {}; const Fresh = mk(st, '1.7.63');
    t('что нового: новая установка — один раз, метка пакета не нужна', Fresh._newsDue() === true && Fresh._newsDue() === false && st.bs_tg_cmds === '9');
    t('что нового: уже виденное — по большей из меток', mk({ bs_tg_cmds: '7', bs_tg_news: '9' })._newsSeen() === 9 && mk({ bs_tg_cmds: '9' })._newsSeen() === 9 && mk({ bs_tg_cmds: '7' })._newsSeen() === 7);
}
/* ---- bstg.js: failover главного ТВ ---- */
{
    const store = { bs_tv_id: 'ZZZZZZZZ', bs_tg_chat: '1', bs_tg_token: '123456789:' + 'AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw' };
    const ctx = { console: { log() {} }, Date, Math, JSON, String, Object, Array, parseInt, setTimeout: () => 0, setInterval: () => 0, XMLHttpRequest: Object.assign(function () {}, { prototype: { open() {}, send() {} } }),
        Uint8Array, btoa: s => Buffer.from(s, 'binary').toString('base64'), atob: s => Buffer.from(s, 'base64').toString('binary'), unescape, escape,
        encodeURIComponent, decodeURIComponent, Lampa: { Noty: { show() {} } } };
    ctx.window = ctx; ctx.crypto = require('crypto').webcrypto;
    ctx.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
    vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(SRC, 'bstg.js'), 'utf8') + ';this.M=BSTelegram;', ctx);
    const T = ctx.M;
    t('failover: главного пока нет - бота можно брать', T._leaderStale() === true);
    T._onBus({ t: 'hello', from: 'AAAAAAAA', name: 'Гостиная', leader: true, fg: true });
    t('failover: свежий главный - бота не трогаем', T._leaderStale() === false);
    t('failover: ТВ на экране с меньшим id - впереди в очереди', T._takeoverRank() === 1);
    T._onBus({ t: 'hello', from: 'BBBBBBBB', name: 'Спальня', leader: false, fg: false });
    t('failover: ТВ не на экране в очереди не учитывается', T._takeoverRank() === 1);
    T._onBus({ t: 'hello', from: 'CCCCCCCC', name: 'Кухня', leader: false, fg: true });
    t('failover: очередь растёт с каждым ТВ на экране', T._takeoverRank() === 2);
}
/* ---- bstg.js: failover по времени (главный молчит 25 минут: «я здесь» — раз в 20 минут, ntfy даёт 250 сообщений в сутки) ---- */
{
    const store = { bs_tv_id: 'ZZZZZZZZ', bs_tg_chat: '1', bs_tg_token: '123456789:' + 'AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw' };
    let clock = 1700000000000;
    class FakeDate extends Date { constructor(...args) { if (args.length) super(...args); else super(clock); } static now() { return clock; } }
    const ctx = { console: { log() {} }, Date: FakeDate, Math, JSON, String, Object, Array, parseInt, setTimeout: () => 0, setInterval: () => 0, XMLHttpRequest: Object.assign(function () {}, { prototype: { open() {}, send() {} } }),
        Uint8Array, btoa: s => Buffer.from(s, 'binary').toString('base64'), atob: s => Buffer.from(s, 'base64').toString('binary'), unescape, escape,
        encodeURIComponent, decodeURIComponent, Lampa: { Noty: { show() {} } } };
    ctx.window = ctx; ctx.crypto = require('crypto').webcrypto;
    ctx.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
    vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(SRC, 'bstg.js'), 'utf8') + ';this.M=BSTelegram;', ctx);
    const T = ctx.M;
    T._onBus({ t: 'hello', from: 'AAAAAAAA', name: 'Гостиная', leader: true, fg: true });
    clock += 24 * 60000;
    t('failover по времени: через 24 минуты главный ещё жив', T._leaderStale() === false);
    clock += 2 * 60000;
    t('failover по времени: после 25 минут тишины главный считается ушедшим', T._leaderStale() === true);
    t('failover по времени: ушедший главный не занимает очередь - мы первые', T._takeoverRank() === 0);
    T._onBus({ t: 'hello', from: 'AAAAAAAA', name: 'Гостиная', leader: true, fg: true });
    t('failover по времени: новый «я здесь» от главного возвращает его', T._leaderStale() === false);
    clock += 26 * 60000;
    t('failover по времени: главный давно молчит — бота можно брать', T._leaderStale() === true);
    T._onConflict();
    t('split-brain: Telegram ответил «занято» — главный жив, не перехватываем', T._leaderStale() === false && T._takeoverRank() === 0);
    clock += 24 * 60000;
    t('split-brain: и через 24 минуты после «занято» — всё ещё не перехватываем', T._leaderStale() === false);
    clock += 2 * 60000;
    t('split-brain: «занято» больше 25 минут не было — главный пропал, можно брать', T._leaderStale() === true);
}
/* ---- bstg.js: только что запущенный ТВ не знает главного — «занято» от Telegram не даёт ему отбирать сообщения ---- */
{
    const store = { bs_tv_id: 'ZZZZZZZZ', bs_tg_chat: '1', bs_tg_token: '123456789:' + 'AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw' };
    const ctx = { console: { log() {} }, Date, Math, JSON, String, Object, Array, parseInt, setTimeout: () => 0, setInterval: () => 0, XMLHttpRequest: Object.assign(function () {}, { prototype: { open() {}, send() {} } }),
        Uint8Array, btoa: s => Buffer.from(s, 'binary').toString('base64'), atob: s => Buffer.from(s, 'base64').toString('binary'), unescape, escape,
        encodeURIComponent, decodeURIComponent, Lampa: { Noty: { show() {} } } };
    ctx.window = ctx; ctx.crypto = require('crypto').webcrypto;
    ctx.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
    vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(SRC, 'bstg.js'), 'utf8') + ';this.M=BSTelegram;', ctx);
    const T = ctx.M;
    t('split-brain: новый ТВ, главного ещё не слышал — до «занято» бота взять можно (вдруг ТВ один)', T._leaderStale() === true);
    T._onConflict();
    t('split-brain: новый ТВ получил «занято» — не дёргает Telegram каждые 8 с', T._leaderStale() === false);
}
/* ---- bssources.js: запоздалый запуск после «Назад» снимает ОК пульта — все коды ОК ядра (ревью 2.4.19 №3) ---- */
{
    const ls = { getItem: () => null, setItem() {}, removeItem() {} };
    const okFor = code => {
        const lis = { keydown: [], click: [] };
        const w = { localStorage: ls, addEventListener: (n, f) => lis[n].push(f), removeEventListener: (n, f) => { lis[n] = lis[n].filter(x => x !== f); } };
        const Lampa = { Storage: { get: (k, d) => d === undefined ? '' : d, set() {} }, Utils: { protocol: () => 'http://', putScriptAsync() {} }, Noty: { show() {} },
            Listener: { follow() {} }, Plugins: { get: () => [] }, Activity: { active: () => ({ component: 'full' }) } };
        const ctx = { window: w, Lampa, $: { trim: x => String(x).trim() }, console: { log() {} }, JSON, String, Object, Array, Date, setTimeout: () => 0, clearTimeout() {} };
        w.window = w; vm.createContext(ctx);
        vm.runInContext(fs.readFileSync(path.join(SRC, 'bssources.js'), 'utf8') + ';this.M=BSSources;', ctx);
        ctx.M._blockLate();
        const before = ctx.M._lateBlocked();
        lis.keydown.slice().forEach(f => f({ type: 'keydown', keyCode: code }));
        return before && !ctx.M._lateBlocked();
    };
    t('запоздалый запуск: ОК пульта (13, 29443, 117, 65385, 65376) снимает запрет', [13, 29443, 117, 65385, 65376].every(okFor));
    t('запоздалый запуск: другие кнопки (стрелки, Назад) запрет не снимают', ![37, 38, 40, 8, 10009, 461].some(okFor));
}
/* ---- bssources.js: источники на выбор, главная кнопка, ключи Skaz ---- */
{
    const store = { account_email: "u@x" }, mem = {};   // вошёл в Skaz — Skaz главный по умолчанию
    const ls = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
    const Lampa = { Storage: { get: (k, d) => (k in mem ? mem[k] : (d === undefined ? '' : d)), set: (k, v) => { mem[k] = v; } },
        Utils: { protocol: () => 'http://', putScriptAsync() {} }, Noty: { show() {} }, Listener: { follow() {} }, Plugins: { get: () => [] } };
    const ctx = { window: { localStorage: ls }, Lampa, $: { trim: x => String(x).trim() }, console: { log() {} }, JSON, String, Object, Array };
    ctx.window.window = ctx.window; vm.createContext(ctx);
    vm.runInContext(fs.readFileSync(path.join(SRC, 'bssources.js'), 'utf8') + ';this.M=BSSources;', ctx);
    const S = ctx.M;
    const btn = (cls, subtitle, text) => ({ hasClass: c => cls.split(' ').indexOf(c) >= 0, attr: () => subtitle, data: () => subtitle, text: () => text || '' });
    const skaz = btn('full-start__button view--online lampac--button', 'Онлайн by Skaz', 'Онлайн');
    const z01 = btn('full-start__button view--online lampac--button', 'Z01 2.1', 'Онлайн');
    const mod = btn('full-start__button view--online_mod', 'online_mod 3.2', 'Онлайн');
    const showy = btn('full-start__button selector view--online smotret24--button', 'Smotret24 1.0', 'Онлайн');
    const shots = btn('full-start__button view--online', 'Shots', 'Shots');
    t('источники: кнопки узнаются по признакам', S.owner(skaz) === 'skaz' && S.owner(z01) === 'z01' &&
        S.owner(mod) === 'online_mod' && S.owner(showy) === 'showy' && S.owner(shots) === '');
    t('источники: по умолчанию главный — Skaz', S.mainId() === 'skaz' && S.isMain(skaz) && !S.isMain(z01));
    store.bs_src_main = 'z01'; store.bs_src_z01 = 'false';
    t('источники: выбран, но выключен — главный остаётся Skaz', S.mainId() === 'skaz' && S.isMain(skaz));
    delete store.bs_src_z01;
    store.bs_src_z01 = 'true';
    t('источники: выбран и включён — «Смотреть» открывает его, не Skaz', S.mainId() === 'z01' && S.isMain(z01) && !S.isMain(skaz));
    store.bs_src_main = 'vod_llpp'; store.bs_src_vod_llpp = 'true';
    t('источники: вариант Online Mod узнаётся по общей кнопке группы', S.isMain(mod));
    t('источники: экраны плагинов', S._compOwner('lampacskaz') === 'skaz' && S._compOwner('lampac_z') === 'z01' &&
        S._compOwner('online_mod') === 'online_mod' && S._compOwner('vod') === '' && S._compOwner('full') === '' && !S.list.some(s => s.id === 'arkmv'));
    mem.online_balanser = 'rezka'; mem.online_watched_last = '{"skaz":1}';
    S._onActivity({ type: 'init', component: 'lampac_z' });
    t('ключи: Z01 впервые — без выбора Skaz', mem.online_balanser === '' && mem.online_watched_last === '');
    mem.online_balanser = 'filmix';
    S._onActivity({ type: 'archive', component: 'full' });
    t('ключи: вне экрана плагина — снова выбор Skaz', mem.online_balanser === 'rezka' && mem.online_watched_last === '{"skaz":1}');
    S._onActivity({ type: 'init', component: 'lampac_z' });
    t('ключи: Z01 снова — его собственный выбор', mem.online_balanser === 'filmix');
    S._onActivity({ type: 'init', component: 'lampacskaz' });
    t('ключи: экран Skaz — выбор Skaz не потерян', mem.online_balanser === 'rezka');
    {   // память переполнена: снимок не записался — хозяина и ключи не меняем (выбор Skaz не потерян)
        const realSet = ls.setItem;
        ls.setItem = (k, v) => { if (/^bs_src_snap_/.test(k)) throw new Error('QuotaExceededError'); realSet(k, v); };
        const ownerWas = store.bs_src_owner;
        delete store.bs_src_snap_skaz;
        const sw = S._swapTo('z01');
        t('ключи: снимок не записался (память полна) — не переключаемся, ключи прежние', sw === false && store.bs_src_owner === ownerWas && mem.online_balanser === 'rezka');
        ls.setItem = realSet;
    }
}
/* ---- bssources.js: выбор кнопки «Смотреть» и подключение плагинов ---- */
{
    const mk = (store, plugins, httpsFails) => {
        const mem = {}, loaded = []; if (!("account_email" in store)) store.account_email = "u@x";   // пользователь Skaz
        const ls = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
        const Lampa = { Storage: { get: (k, d) => (k in mem ? mem[k] : (d === undefined ? '' : d)), set: (k, v) => { mem[k] = v; } },
            Utils: { protocol: () => 'http://', putScriptAsync: (urls, done, bad, ok) => { loaded.push.apply(loaded, urls); if (httpsFails && /^https:/.test(urls[0])) { if (bad) bad(urls[0]); } else if (ok) ok(urls[0]); if (done) done(); } }, Noty: { show() {} },
            Listener: { follow() {} }, Plugins: { get: () => plugins || [] } };
        const ctx = { window: { localStorage: ls }, Lampa, $: { trim: x => String(x).trim() }, console: { log() {} }, JSON, String, Object, Array };
        ctx.window.window = ctx.window; vm.createContext(ctx);
        vm.runInContext(fs.readFileSync(path.join(SRC, 'bssources.js'), 'utf8') + ';this.M=BSSources;', ctx);
        return { S: ctx.M, loaded, mem };
    };
    const btn = (cls, subtitle, text) => ({ hasClass: c => cls.split(' ').indexOf(c) >= 0, attr: () => subtitle, data: () => subtitle, text: () => text || '' });
    const skaz = btn('view--online lampac--button', 'Онлайн by Skaz', 'Онлайн');
    const other = btn('view--online lampac--button', 'Другой Lampac 1.0', 'Онлайн');      // добавлен вручную, не из списка
    const z01 = btn('view--online lampac--button', 'Z01 2.1', 'Онлайн');
    let r = mk({});
    t('смотреть: чужой Lampac раньше Skaz — берём точную кнопку Skaz', r.S.pick([other, skaz], false) === skaz);
    t('смотреть: подписи Skaz нет — похожая кнопка, как раньше', r.S.pick([other], false) === other);
    r = mk({ bs_src_main: 'z01', bs_src_z01: 'true' });
    t('смотреть: главный Z01 — его кнопка', r.S.pick([skaz, z01], false) === z01);
    t('смотреть: Z01 ещё не добавил кнопку — ждём (не Skaz)', r.S.pick([skaz], false) === null);
    t('смотреть: Z01 так и не загрузился — последняя попытка берёт Skaz', r.S.pick([other, skaz], true) === skaz);
    const om = btn('view--online view--online_mod', 'online_mod 18.10.2026', 'Онлайн');
    t('смотреть: главный Skaz, а его кнопки нет (страница по https) — последняя попытка берёт другой источник', mk({}).S.pick([om], true) === om && mk({}).S.pick([om], false) === null);
    r = mk({ bs_src_online_mod: 'true', bs_src_vod_llpp: 'true', bs_src_showy: 'true' });
    r.S._loadAll();
    t('подключение: из группы Online Mod — только один плагин', r.loaded.filter(u => /online_mod\.js|llpp\.in/.test(u)).length === 1);
    t('заблокированные: ответ без пометки или не список — не трогаем (без разбора HTML)', r.S._dropBlocked('<div class="videos__item">Фильм</div>') === null &&
        r.S._dropBlocked('{"a":"Заблокировано"}') === null && r.S._dropBlocked(null) === null);
    t('подключение: включённые грузятся, мёртвого arkmv больше нет', r.loaded.indexOf('http://smotret24.ru/online.js') >= 0 && !r.loaded.some(u => /arkmv/.test(u)));
    t('подключение: Клубничку сами не грузим — решает переключатель Skaz', !r.loaded.some(u => /sisi\.js/.test(u)));
    r = mk({});
    r.S._loadAll();
    t('подключение: по умолчанию — бесплатные Z01, Online Mod, Lordfilm и Showy без регистрации, сначала по https', r.loaded.join() === 'https://z01.online/live,https://nb557.github.io/plugins/online_mod.js,https://cdn.jsdelivr.net/gh/lenorio/lenorio@79710d2b24b5633265e9905684700e5bd4bf5724/plugins/lordfilm.js,http://smotret24.ru/online.js');
    r = mk({}, null, true);
    r.S._loadAll();
    t('подключение: https не открылся — тот же плагин по http (запасной адрес)', r.loaded.join() === 'https://z01.online/live,http://z01.online/live,https://nb557.github.io/plugins/online_mod.js,http://nb557.github.io/plugins/online_mod.js,https://cdn.jsdelivr.net/gh/lenorio/lenorio@79710d2b24b5633265e9905684700e5bd4bf5724/plugins/lordfilm.js,https://fastly.jsdelivr.net/gh/lenorio/lenorio@79710d2b24b5633265e9905684700e5bd4bf5724/plugins/lordfilm.js,https://gcore.jsdelivr.net/gh/lenorio/lenorio@79710d2b24b5633265e9905684700e5bd4bf5724/plugins/lordfilm.js,http://smotret24.ru/online.js');
    r = mk({ bs_src_showy: 'true' }, null, true);
    r.S._loadAll();
    t('подключение: у кого https нет (Showy без регистрации) — сразу http, как раньше', r.loaded.indexOf('http://smotret24.ru/online.js') >= 0 && !r.loaded.some(u => /^https:\/\/smotret24/.test(u)));
    {   // зеркала: основной хост не открылся совсем — следующий адрес из alt (правило «у каждого адреса запасной»)
        const mk2 = (store, failHosts, https) => {
            store = Object.assign({ bs_src_lordfilm: 'false', bs_src_showy: 'false' }, store);     // Lordfilm включён по умолчанию — здесь меряем другие
            const loaded = [], ls = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem() {} };
            const Lampa = { Storage: { get: (k, d) => d, set() {} }, Noty: { show() {} }, Listener: { follow() {} }, Plugins: { get: () => [] },
                Utils: { putScriptAsync: (urls, done, bad, ok) => { loaded.push(urls[0]); if (failHosts.some(h => urls[0].indexOf(h) >= 0)) bad(urls[0]); else ok(urls[0]); } } };
            const ctx = { window: { localStorage: ls, location: { protocol: https ? 'https:' : 'http:' } }, Lampa, $: { trim: x => String(x).trim() }, console: { log() {} }, JSON, String, Object, Array };
            ctx.window.window = ctx.window; vm.createContext(ctx);
            vm.runInContext(fs.readFileSync(path.join(SRC, 'bssources.js'), 'utf8') + ';this.M=BSSources;', ctx);
            ctx.M._loadAll();
            return loaded;
        };
        let l = mk2({ bs_src_z01: 'false' }, ['github.io']);
        t('зеркала: GitHub закрыт — Online Mod с nb557.surge.sh', l.join() === 'https://nb557.github.io/plugins/online_mod.js,http://nb557.github.io/plugins/online_mod.js,https://nb557.surge.sh/online_mod.js');
        l = mk2({ bs_src_z01: 'false', bs_src_online_mod: 'false', bs_src_showy: 'true' }, ['smotret24.ru']);
        t('зеркала: smotret24.ru не открылся — smotret24.com', l.join() === 'http://smotret24.ru/online.js,http://smotret24.com/online.js');
        l = mk2({ bs_src_z01: 'false', bs_src_online_mod: 'false', bs_src_modss: 'true' }, ['lampa.stream']);
        t('MODS: выключен по умолчанию, включённый — https, затем http и зеркало modss.tv', mk2({ bs_src_z01: 'false', bs_src_online_mod: 'false' }, []).length === 0 &&
            l.join() === 'https://lampa.stream/modss,http://lampa.stream/modss,http://modss.tv');
        l = mk2({ bs_src_z01: 'false', bs_src_online_mod: 'false', bs_src_lordfilm: 'true' }, ['cdn.jsdelivr.net']);
        t('Lordfilm: закреплён на коммите (не @main), cdn не ответил — fastly', l.length === 2 && l.every(u => /lenorio@[0-9a-f]{40}\//.test(u)) &&
            /^https:\/\/cdn\./.test(l[0]) && /^https:\/\/fastly\./.test(l[1]));
        t('Lordfilm: включён по умолчанию (бесплатный выбор людям)', mk({ bs_src_z01: 'false', bs_src_online_mod: 'false' }).S.list.some(s => s.id === 'lordfilm' && s.on === true));
        l = mk2({ bs_src_online_mod: 'false', bs_src_tls_z01: '1' }, ['z01.online']);
        t('плагины: https уже работал на этом ТВ — на http не откатываемся (не подсунуть код по http)', l.join() === 'https://z01.online/live');
        const st0 = { bs_src_online_mod: 'false', bs_src_lordfilm: 'false', bs_src_showy: 'false' };
        mk(st0).S._loadAll();
        t('плагины: удачная загрузка по https запоминается', st0.bs_src_tls_z01 === '1');
        l = mk2({ bs_src_z01: 'false' }, ['github.io'], true);
        t('зеркала: страница по https — http-адреса не пробуем', l.join() === 'https://nb557.github.io/plugins/online_mod.js,https://nb557.surge.sh/online_mod.js');
    }
    r = mk({ bs_src_z01: 'true', bs_src_online_mod: 'false', bs_src_lordfilm: 'false', bs_src_showy: 'false' }, [{ url: 'http://z01.online/live' }]);
    r.S._loadAll();
    t('подключение: плагин уже добавлен вручную — второй раз не грузим', r.loaded.length === 0);
    {   // сеть пропала на минуту: плагин не открылся ни по одному адресу — повтор при следующем запросе, но не чаще раза в 60 с
        let now = 1e12, fail = true, calls = 0;
        const tried = [], store = { bs_src_z01: 'true' };
        const ls = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem() {} };
        const Lampa = { Storage: { get: (k, d) => d, set() {} }, Noty: { show() {} }, Listener: { follow() {} }, Plugins: { get: () => [] },
            Utils: { putScriptAsync: (urls, done, bad, ok) => { tried.push(urls[0]); if (fail) bad(urls[0]); else ok(urls[0]); } } };
        const ctx = { window: { localStorage: ls }, Lampa, $: { trim: x => String(x).trim() }, console: { log() {} }, JSON, String, Object, Array, Date: { now: () => now } };
        ctx.window.window = ctx.window; vm.createContext(ctx);
        vm.runInContext(fs.readFileSync(path.join(SRC, 'bssources.js'), 'utf8') + ';this.M=BSSources;', ctx);
        const z = ctx.M.list.filter(s => s.id === 'z01')[0], cb = () => { calls++; };
        ctx.M._load(z, cb);
        const first = tried.length;
        ctx.M._load(z, cb); now += 30000; ctx.M._load(z, cb);
        t('подключение: не открылся — сразу второй раз не дёргаем (пауза 60 с), cb всё равно зовётся', first === 2 && tried.length === 2 && calls === 3);
        now += 31000; fail = false; ctx.M._load(z, cb);
        t('подключение: через 60 с — повтор при следующем запросе, плагин подключён', tried.length === 3 && calls === 4);
        now += 600000; ctx.M._load(z, cb);
        t('подключение: подключённый плагин второй раз не грузим', tried.length === 3 && calls === 5);
    }
    {   // L1: адрес молчит («чёрная дыра») — свой срок 12 с вместо 60 с Lampa; поздний скрипт уже зарегистрировал плагин — дальше не грузим
        const tried = [], cbs = [], timers = [], comps = {}, store = { bs_src_z01: 'false', bs_src_lordfilm: 'false', bs_src_showy: 'false' };
        const ls = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem() {} };
        const Lampa = { Storage: { get: (k, d) => d, set() {} }, Noty: { show() {} }, Listener: { follow() {} }, Plugins: { get: () => [] },
            Component: { get: n => comps[n] }, Utils: { putScriptAsync: (urls, done, bad, ok) => { tried.push(urls[0]); cbs.push({ bad, ok }); } } };
        const ctx = { window: { localStorage: ls }, Lampa, $: { trim: x => String(x).trim() }, console: { log() {} }, JSON, String, Object, Array,
            setTimeout: (f, ms) => { timers.push({ f, ms }); return timers.length; }, clearTimeout: id => { if (timers[id - 1]) timers[id - 1].f = null; } };
        ctx.window.window = ctx.window; vm.createContext(ctx);
        vm.runInContext(fs.readFileSync(path.join(SRC, 'bssources.js'), 'utf8') + ';this.M=BSSources;', ctx);
        const om = ctx.M.list.filter(s => s.id === 'online_mod')[0]; let calls = 0;
        ctx.M._load(om, () => { calls++; });
        t('L1: свой срок на адрес — 12 с, а не 60 с Lampa', timers.length === 1 && timers[0].ms === 12000 && tried.length === 1);
        timers[0].f();
        t('L1: первый адрес молчит 12 с — пробуем следующий', tried.length === 2 && tried[1] === 'http://nb557.github.io/plugins/online_mod.js' && calls === 0);
        cbs[0].ok();                                                      // брошенный адрес ответил позже — не считаем
        t('L1: поздний ответ брошенного адреса не засчитан', calls === 0);
        comps.online_mod = function () {};                                // его скрипт выполнился и зарегистрировал плагин
        timers[1].f();
        t('L1: плагин уже зарегистрировался — следующий адрес не грузим (без второй кнопки)', tried.length === 2 && calls === 1);
        ctx.M._load(om, () => { calls++; });
        t('L1: дальше считается подключённым', tried.length === 2 && calls === 2);
        cbs[1].bad(); t('L1: поздняя ошибка второго адреса ничего не меняет', calls === 2 && tried.length === 2);
    }
    // поиск по всем источникам: «Смотреть» начинает с главного, сдавшийся источник — следующий включённый
    let s1 = mk({});
    t('поиск: порядок по умолчанию — Skaz, Z01, Online Mod, Lordfilm, Showy без регистрации', s1.S.order().join() === 'skaz,z01,online_mod,lordfilm,showy');
    t('поиск: главный Z01 — с него, потом Skaz', mk({ bs_src_main: 'z01' }).S.order().join() === 'z01,skaz,online_mod,lordfilm,showy');
    t('поиск: без «Смотреть» — сдавшийся источник ничего не переключает', s1.S.giveUp('lampacskaz', 'denied') === false);
    // владелец, 2026-12-01: без входа в Skaz «Смотреть» по умолчанию не через Skaz
    const anon = mk({ account_email: '' });
    t('без входа в Skaz: главный — Z01, Skaz в поиске последним', anon.S.mainId() === 'z01' && anon.S.order().join() === 'z01,online_mod,lordfilm,showy,skaz' && !anon.S._skazUser());
    t('без входа в Skaz: «Смотреть» берёт кнопку Z01, не Skaz', anon.S.pick([skaz, z01], false) === z01);
    t('вошёл в Skaz (account_email, как SkazUI.loggedIn) — Skaz главный', mk({}).S.mainId() === 'skaz');
    t('активировал устройство Skaz (skaz_account_key) — Skaz главный', mk({ account_email: '', skaz_account_key: 'k1' }).S.mainId() === 'skaz');
    t('сам добавил плагин Skaz в «Расширения» — Skaz главный', mk({ account_email: '', plugins: JSON.stringify([{ url: 'http://skaz.tv/onlines.js', status: 1 }]) }).S.mainId() === 'skaz' &&
        mk({ account_email: '', plugins: JSON.stringify(['http://skaztv.online/onlines.js']) }).S.mainId() === 'skaz');
    t('плагин Skaz выключен или чужой плагин (byskaz, Z01) — не пользователь Skaz', mk({ account_email: '', plugins: JSON.stringify([{ url: 'http://skaz.tv/onlines.js', status: 0 },
        { url: 'http://lampa.byskaz.ru/plugins/p.js', status: 1 }, { url: 'http://z01.online/live', status: 1 }]) }).S.mainId() === 'z01');
    t('без входа: Z01 без доступа — следующий бесплатный (Online Mod), не Skaz', mk({ account_email: '', bs_src_denied_z01: String(Date.now()) }).S.mainId() === 'online_mod' &&
        mk({ account_email: '', bs_src_z01: 'false' }).S.mainId() === 'online_mod');
    t('без входа: выбор человека важнее — выбрал Skaz, значит Skaz', mk({ account_email: '', bs_src_main: 'skaz' }).S.mainId() === 'skaz');
    t('вошёл в Skaz, но выбрал Lordfilm — Lordfilm', mk({ bs_src_main: 'lordfilm' }).S.mainId() === 'lordfilm');
}
/* ---- bssources.js: поиск по всем источникам (giveUp) ---- */
{
    const store = { account_email: "u@x" }, notes = [], acts = [];
    const ls = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
    const Lampa = { Storage: { get: (k, d) => (d === undefined ? '' : d), set() {} }, Utils: { putScriptAsync() {} }, Noty: { show: t2 => notes.push(t2) },
        Listener: { follow() {} }, Plugins: { get: () => [] },
        Activity: { active: () => ({ component: 'lampacskaz', movie: { id: 5 } }), backward: () => acts.push('back') } };
    const ctx = { window: { localStorage: ls }, Lampa, $: { trim: x => String(x).trim() }, console: { log() {} }, setTimeout: () => 0, JSON, String, Object, Array, Date };
    ctx.window.window = ctx.window; vm.createContext(ctx);
    vm.runInContext(fs.readFileSync(path.join(SRC, 'bssources.js'), 'utf8') + ';this.M=BSSources;', ctx);
    const S = ctx.M;
    S.startSearch(5, 'skaz');
    t('поиск: Skaz без доступа — назад на карточку, ищем дальше', S.giveUp('lampacskaz', 'denied') === true && acts.join() === 'back' && /Skaz — по подписке, её нет\. Включаю бесплатный источник/.test(notes[0]));
    t('поиск: Skaz записан как пробованный', S._search().tried.join() === 'skaz');
    S.startSearch(7, 'skaz');
    t('поиск: на экране другого фильма — не трогаем', S.giveUp('lampacskaz', 'empty') === false);
    // кнопки карточки: известные — по порядку поиска, свои плагины человека — за ними; не источники — мимо
    const b = (cls, subtitle, text) => ({ hasClass: c => cls.split(' ').indexOf(c) >= 0, attr: () => subtitle, data: () => subtitle, text: () => text || '' });
    const btns = [b('view--torrent', '', 'Торренты'), b('view--online lampac--button', 'Мой Lampac 2.0', 'Онлайн'), b('view--online', 'Смотреть нарезки', 'Shots'),
        b('view--online lampac--button', 'Z01 2.1', 'Онлайн'), b('view--online lampac--button', 'Онлайн by Skaz', 'Онлайн'), b('view--trailer', '', 'Трейлеры'),
        b('view--online view--online_mod', 'Online Mod', 'Онлайн'), b('selector', 'Свой источник', 'Online')];
    t('поиск: Skaz без доступа — последним из известных: Z01, Online Mod, Skaz, потом свои (Мой Lampac, Свой источник); торренты, Shots, трейлеры — мимо',
        S._candidates(btns).map(c => c.key).join() === 'z01,online_mod,skaz,x:Мой Lampac 2.0,x:Свой источник');
    t('без подписки: главный — первый бесплатный, а не Skaz', S.mainId() === 'z01' && S._denied('skaz') && !S._denied('z01'));
    t('без подписки: отметка живёт 7 дней', !S._denied('skaz', Date.now() + 8 * 86400000));
    delete store.bs_src_denied_skaz;
    t('поиск: порядок кнопок — Skaz, Z01, Online Mod, потом свои (Мой Lampac, Свой источник); торренты, Shots, трейлеры — мимо',
        S._candidates(btns).map(c => c.key).join() === 'skaz,z01,online_mod,x:Мой Lampac 2.0,x:Свой источник');
}
/* ---- bssources.js: Skaz без подписки — бесплатный источник сразу и главным ---- */
{
    const store = { account_email: "u@x" }, notes = [], pressed = [];
    const ls = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
    const b = (cls, subtitle, text) => ({ hasClass: c => cls.split(' ').indexOf(c) >= 0, attr: () => subtitle, data: () => subtitle, text: () => text || '',
        trigger: e => pressed.push(subtitle + ':' + e) });
    const card = [b('view--online lampac--button', 'Онлайн by Skaz', 'Онлайн'), b('view--online lampac--button', 'Z01 2.1', 'Онлайн')];
    let comp = 'lampacskaz', backs = 0, stuckBack = 0;
    const Lampa = { Storage: { get: (k, d) => (d === undefined ? '' : d), set() {} }, Utils: { putScriptAsync() {} }, Noty: { show: t2 => notes.push(t2) },
        Listener: { follow() {} }, Plugins: { get: () => [] },
        Activity: { active: () => ({ component: comp, movie: { id: 5 }, card: { id: 5 }, activity: { render: () => 'R' } }), backward: () => { backs++; if (!stuckBack) comp = 'full'; else stuckBack--; } } };
    const $ = () => ({ find: () => ({ each: f => card.forEach(x => f.call(x)) }) });
    $.trim = x => String(x).trim();
    const ctx = { window: { localStorage: ls }, Lampa, $, console: { log() {} }, setTimeout: f => f(), JSON, String, Object, Array, Date };
    ctx.window.window = ctx.window; vm.createContext(ctx);
    vm.runInContext(fs.readFileSync(path.join(SRC, 'bssources.js'), 'utf8').replace(/\$\(this\)/g, 'this') + ';this.M=BSSources;', ctx);
    const S = ctx.M;
    S.startSearch(5, 'skaz');
    S.giveUp('lampacskaz', 'denied');
    t('Skaz без подписки: сразу Z01 и он главный, подсказка где вернуть Skaz', pressed.join() === 'Z01 2.1:hover:enter' && store.bs_src_main === 'z01' &&
        /Главный источник теперь «Z01»\. Вернуть «Skaz»: Sunic Apps → Онлайн-источники/.test(notes[1]));
    // видео не пошло в Z01, свои источники Z01 кончились — сразу следующий плагин, а не «выберите вручную»
    comp = 'lampac_z'; pressed.length = 0; card.push(b('view--online view--online_mod', 'Online Mod', 'Онлайн'));
    t('2.3.94: переход к следующему плагину из плеера выключен (на ТВ шёл по кругу) — ничего не нажимаем', S.fallback('noanswer') === false && pressed.length === 0);
    comp = 'full';
    t('не экран источника — fallback ничего не делает', S.fallback('noanswer') === false);
    // сбой связи (noConnectToServer без accsdb) — не «нет доступа» на 7 дней
    delete store.bs_src_denied_skaz; comp = 'lampacskaz'; S.startSearch(5, 'skaz');
    notes.length = 0; S.giveUp('lampacskaz', 'noconnect');
    t('сбой связи со Skaz — 7 дней не помним, на экране «нет связи», а не «нет доступа»', !S._denied('skaz') && /С «Skaz» нет связи — ищу в других источниках/.test(notes[0]));
    // «назад» Lampa не сделала (плеер закрывался в тот же миг) — повторяем, а не стоим молча
    comp = 'lampac_z'; backs = 0; stuckBack = 1; pressed.length = 0; S.startSearch(5, 'z01');
    S.giveUp('lampac_z', 'noanswer');
    t('поиск: первый «назад» не сработал — повторили и нажали следующий источник', backs === 2 && comp === 'full' && pressed.length === 1);
    // главный z01 без доступа, у Skaz подписка — главным Skaz, а не Online Mod
    store.bs_src_main = 'z01'; store.bs_src_denied_z01 = String(Date.now());
    t('главный без доступа — сначала Skaz (подписка есть), потом бесплатные', S.mainId() === 'skaz');
    // подделки: видео гораздо короче фильма по TMDB
    t('подделка: 3 мин при фильме на 2 ч — да; 1 ч 50 мин — нет', S._fakeVideo({ id: 1, title: 'X', runtime: 120 }, 180) && !S._fakeVideo({ id: 1, title: 'X', runtime: 120 }, 6600));
    t('подделка: длина неизвестна, прямой эфир, короткий фильм, сериал — не судим', !S._fakeVideo({ runtime: 120 }, 0) && !S._fakeVideo({ runtime: 120 }, Infinity) &&
        !S._fakeVideo({ runtime: 30 }, 60) && !S._fakeVideo({ original_name: 'S', runtime: 120 }, 60));
    t('заставка: фильм — да, сериал без «Продолжить» — нет, автоподбор выключен — нет', S.veilWanted({ id: 5, title: 'X' }) && !S.veilWanted({ id: 6, original_name: 'S' }) &&
        (store.bs_auto_source = 'false', !S.veilWanted({ id: 5, title: 'X' })));
    delete store.bs_auto_source;
    t('без заставки — переход из плеера выключен, как в 2.3.94', S._veil() === null && S.fallback('noanswer') === false);
    S.startSearch(5, 'skaz');
    t('заставка: «Источник 1 из N» — номер источника и сколько всего включено', (p => p && p.n === 1 && p.total >= 3 && p.name === 'Skaz')(S._veilProgress()));
    t('подделка: видео почти вдвое длиннее фильма — другой фильм', S._fakeVideo({ id: 1, title: 'X', runtime: 100 }, 12000) && !S._fakeVideo({ id: 1, title: 'X', runtime: 100 }, 7000));
    store.bs_src_fake = JSON.stringify({ '9:online_mod': Date.now() });
    t('подделка у Online Mod — и у VOD той же группы (одна кнопка)', S._isFake(9, 'vod_llpp') && S._isFake(9, 'online_mod') && !S._isFake(9, 'z01') && !S._isFake(10, 'online_mod'));
    delete store.bs_src_fake;
}
/* ---- M3: «подделка» на первой картинке не останавливает поиск на 3 часа ---- */
{
    // bsfix: сторож сказал «пошло» → другой плагин запрещён; подделка (unplayed) снимает запрет
    const F = fixCtx(), calls = [];
    F.ctx.Lampa.Activity.active = () => ({ movie: { id: 77 }, activity: { component: null } });
    F.ctx.window.BSSources = { fallback: why => { calls.push(why); return true; } }; F.ctx.BSSources = F.ctx.window.BSSources;
    F.M.played();
    t('M3: после «видео пошло» другой плагин для этого фильма — нет', F.M.otherPlugin('noanswer') === false && calls.length === 0);
    F.M.unplayed();
    t('M3: подделка сняла отметку — следующий плагин можно', F.M.otherPlugin('noanswer') === true && calls.join() === 'noanswer');
    // bssources: заставка признала подделку — зовёт BSFix.unplayed
    const store = {}, ls = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
    const el = () => { const o = { find: () => o, text: () => o, prepend: () => o, attr: () => o, css: () => o, remove() {}, append: () => o }; return o; };
    const $ = () => el(); $.trim = x => String(x).trim();
    let unplayed = 0, closed = 0;
    const Lampa = { Storage: { get: (k, d) => d, set() {} }, Noty: { show() {} }, Listener: { follow() {} }, Plugins: { get: () => [] },
        Player: { opened: () => false, close: () => { closed++; } }, Activity: { active: () => ({ component: 'lampac_z', movie: { id: 5 } }), backward() {} } };
    const doc = { getElementById: () => ({}), createElement: () => ({}), head: { appendChild() {} } };
    const w = { localStorage: ls, addEventListener() {}, removeEventListener() {}, BSFix: { unplayed: () => { unplayed++; } } };
    const ctx = { window: w, Lampa, $, document: doc, console: { log() {} }, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, JSON, String, Object, Array, Date, BSFix: w.BSFix };
    w.window = w; vm.createContext(ctx);
    vm.runInContext(fs.readFileSync(path.join(SRC, 'bssources.js'), 'utf8') + ';this.M=BSSources;', ctx);
    const S = ctx.M;
    t('M3: заставка поставлена', S.veilOn({ id: 5, title: 'X', runtime: 120 }) === true);
    t('M3: длина ещё не известна — решения нет, отметку не трогаем', S.played(0) === '' && unplayed === 0);
    t('M3: 3 мин при фильме на 2 ч — подделка, отметка bsfix снята, плеер закрыт', S.played(180) === 'fake' && unplayed === 1 && closed === 1);
    S.veilOff();
    t('L6: постер заставки без TMDB.image — прямой адрес', S._posterUrl('/p.jpg') === 'https://image.tmdb.org/t/p/w300/p.jpg');
    Lampa.TMDB = { image: u => 'http://proxy/' + u };
    t('L6: постер заставки через Lampa.TMDB.image (прокси и запасной адрес)', S._posterUrl('/p.jpg') === 'http://proxy/t/p/w300/p.jpg');
}
/* ---- ядро Lampa: имена событий, которые слушают наши модули (lampa-source #411 переименовывает опечатки) ---- */
{
    const core = fs.readFileSync(path.join(SRC, 'app.js'), 'utf8');
    t('ядро Lampa: ответ запроса — request_secuses или request_success (bssources: «Заблокировано»)', /send\('request_(secuses|success)'/.test(core));
    t("ядро Lampa: карточка готова — type 'complite' или 'complete' (кнопка «Смотреть», «Продолжить», бот)", /type: *'(complite|complete)'/.test(core));
}
/* ---- update.js: запасные зеркала CDN ---- */
{
    const mk = store => {
        const ls = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
        let reloaded = 0, written = '';
        const w = { localStorage: ls, location: { reload() { reloaded++; } } };
        const ctx = { window: w, document: { write: h => { written += h; }, createElement: () => ({ style: {} }), body: { appendChild() {} } },
            setInterval: () => 0, clearInterval() {}, setTimeout: () => 0,
            JSON, Date, Math, String, Number, console: { log() {} } };
        w.window = w; vm.createContext(ctx);
        vm.runInContext(fs.readFileSync(path.join(SRC, 'update.js'), 'utf8'), ctx);
        return { w, store, written: () => written, reloaded: () => reloaded };
    };
    const upd = JSON.stringify({ v: '9.9.9', files: ['loader.js'] });
    let r = mk({ bs_upd: upd });
    t('обновление: по умолчанию — основной jsDelivr', /https:\/\/cdn\.jsdelivr\.net\/gh\/sunic007\/lampa-samsung@v9\.9\.9\/src\/loader\.js/.test(r.written()));
    r.w.bsUpdFail();
    t('обновление: файл не пришёл — следующее зеркало, без часа на пакете и без метки «плохая версия»',
        /^1\|\d+$/.test(r.store.bs_upd_mirror) && !r.store.bs_upd_skip && !('bs_upd_try' in r.store) && r.reloaded() === 1);
    r = mk({ bs_upd: upd, bs_upd_mirror: '1|' + Date.now() });
    t('обновление: второе зеркало — fastly', /https:\/\/fastly\.jsdelivr\.net\/gh\/sunic007\/lampa-samsung@v9\.9\.9\/src\//.test(r.written()));
    r = mk({ bs_upd: upd, bs_upd_mirror: '3|' + Date.now() });
    t('обновление: последнее зеркало — свой хостинг sunic.stream (те же адреса, что у jsDelivr)', /https:\/\/sunic\.stream\/gh\/sunic007\/lampa-samsung@v9\.9\.9\/src\/loader\.js/.test(r.written()));
    r.w.bsUpdFail();
    t('обновление: все зеркала не ответили — час на пакете, потом снова с первого', !!r.store.bs_upd_skip && !('bs_upd_mirror' in r.store));
    r = mk({ bs_upd: upd, bs_upd_mirror: '7|' + Date.now() });
    t('обновление: испорченный номер зеркала — основной', /cdn\.jsdelivr\.net/.test(r.written()));
    // L12: запасное зеркало — на 6 часов, потом снова то, где check() нашёл файлы
    r = mk({ bs_upd: upd, bs_upd_mirror: '2|' + (Date.now() - 7 * 3600000) });
    t('обновление: запасное зеркало через 6 часов забывается — снова основной jsDelivr', /cdn\.jsdelivr\.net/.test(r.written()) && !('bs_upd_mirror' in r.store));
    r = mk({ bs_upd: JSON.stringify({ v: '9.9.9', files: ['loader.js'], m: 1 }), bs_upd_mirror: '3' });
    t('обновление: старая запись зеркала без времени — забыта, зеркало проверки (fastly)', /fastly\.jsdelivr\.net/.test(r.written()) && !('bs_upd_mirror' in r.store));
    r = mk({ bs_upd: upd, bs_upd_mirror: '2|' + (Date.now() - 3600000) });
    t('обновление: свежий сбой (час назад) — запасное зеркало держится', /gcore\.jsdelivr\.net/.test(r.written()));
    t('обновление: файл «завис» — 75 с без нового файла, не 30 (медленная сеть)', /STALL_MS = 75000/.test(fs.readFileSync(path.join(SRC, 'update.js'), 'utf8')));
}
/* ---- bstg.js: качество фильма в поиске бота и «Сообщить о качестве» ---- */
{
    const store = { bs_tv_id: 'ZZZZZZZZ', bs_tg_chat: '1', bs_tg_token: '123456789:' + 'AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw' };
    const ctx = { console: { log() {} }, Date, Math, JSON, String, Object, Array, parseInt, setTimeout: () => 0, setInterval: () => 0, XMLHttpRequest: Object.assign(function () {}, { prototype: { open() {}, send() {} } }),
        Uint8Array, btoa: s => Buffer.from(s, 'binary').toString('base64'), atob: s => Buffer.from(s, 'base64').toString('binary'), unescape, escape,
        encodeURIComponent, decodeURIComponent, Lampa: { Noty: { show() {} } } };
    ctx.window = ctx; ctx.crypto = require('crypto').webcrypto;
    ctx.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
    vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(SRC, 'bstg.js'), 'utf8') + ';this.M=BSTelegram;', ctx);
    const T = ctx.M, now = Date.parse('2026-10-15');
    t('качество: названия как у значков Lampa', T._qualityName('bd') === 'Blu-ray' && T._qualityName('webdl') === 'WEB-DL' && T._qualityName('CAMRip') === 'CAMRip' && T._qualityName('') === '');
    t('качество: экранка — TS/CAMRip/TC, а WEB-DL и Blu-ray — нормально', T._qualityLow('ts') && T._qualityLow('camrip') && T._qualityLow('TC') && !T._qualityLow('webdl') && !T._qualityLow('bd'));
    const fresh = { media_type: 'movie', id: 1, title: 'Новинка', release_date: '2026-09-20' };
    const old = { media_type: 'movie', id: 2, title: 'Старый', release_date: '1999-10-15' };
    t('качество: подпись — нормальное качество', T._qualityLine(Object.assign({}, fresh, { _q: 'webdl' }), now) === '📀 Качество: WEB-DL');
    t('качество: подпись — только экранка', T._qualityLine(Object.assign({}, fresh, { _q: 'ts' }), now) === '⚠️ Пока только экранка (TS)');
    t('качество: новинка без качества — «ещё нет», старый без данных — молчим', T._qualityLine(Object.assign({}, fresh, { _q: '' }), now) === '⏳ В хорошем качестве ещё нет' &&
        T._qualityLine(Object.assign({}, old, { _q: '' }), now) === '');
    t('качество: ждать есть смысл — экранка или новинка без качества', T._waitable(Object.assign({}, fresh, { _q: 'camrip' }), now) && T._waitable(Object.assign({}, fresh, { _q: '' }), now) &&
        !T._waitable(Object.assign({}, fresh, { _q: 'bd' }), now) && !T._waitable(Object.assign({}, old, { _q: '' }), now) && !T._waitable({ media_type: 'tv', id: 3, _q: '' }, now));
    t('качество: качество ещё не узнали — ни строки, ни кнопки', T._qualityLine(fresh, now) === '' && !T._waitable(fresh, now));
    const btns = q => [].concat.apply([], T._slideButtons([Object.assign({}, fresh, { _q: q })], 0, false)).map(b => b.callback_data);
    t('качество: экранка — кнопка «Сообщить о качестве» под фильмом', btns('ts').indexOf('q:m:1') >= 0);
    t('качество: нормальное качество — кнопки нет', btns('webdl').indexOf('q:m:1') < 0);
    T._onBus({ t: 'qw', from: 'AAAAAAAA', list: [{ id: 5, name: 'Фильм', at: 1 }] });
    t('качество: список ожидания владельца — общий для всех ТВ', JSON.parse(store.bs_tg_qwait)[0].id === 5);
    const d = T._botDesc();
    t('бот: описание «отвечает, пока Lampa открыта на ТВ» — в пределах Telegram (512 / 120)', d[0].length <= 512 && d[1].length <= 120 && /пока Lampa открыта/.test(d[0]) && /пока Lampa открыта/.test(d[1]));
}
/* ---- bstg.js: «заблокирован по просьбе правообладателя» — сверяем ответ прокси CUB с его же открытым списком ---- */
{
    // blocked:true приходит и от настоящей блокировки, и от сбойного прокси — тогда бот врёт «заблокирован», а ТВ сериал ищет и играет
    const mk = (list, o) => {
        const store = { bs_tv_id: 'ZZZZZZZZ', bs_tg_chat: '1', bs_tg_token: '123456789:' + 'AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw' };
        const urls = [], opt = o || {};
        const ctx = { console: { log() {} }, Date, Math, JSON, String, Object, Array, parseInt, setTimeout: () => 0, setInterval: () => 0,
            XMLHttpRequest: Object.assign(function () {}, { prototype: { open() {}, send() {} } }),
            Uint8Array, btoa: s => Buffer.from(s, 'binary').toString('base64'), atob: s => Buffer.from(s, 'base64').toString('binary'), unescape, escape,
            encodeURIComponent, decodeURIComponent,
            Lampa: { Noty: { show() {} }, Manifest: { cub_domain: 'cub.example' },
                TMDB: { key: () => 'k', api: q => 'https://apitmdb.cub.example/3/' + q },
                Reguest: function () { this.timeout = function () {}; this.silent = function (url, ok, err) {
                    urls.push(url);
                    if (url.indexOf('/blocked') >= 0) { if (opt.listDown) err(); else ok(list); return; }
                    if (url.indexOf('apitmdb') >= 0) return ok(opt.proxyBlocked ? { blocked: true } : { id: 550, title: 'Фильм' });
                    if (opt.directDown) return err();
                    ok({ id: 550, title: 'Фильм' });
                }; } } };
        ctx.window = ctx; ctx.crypto = require('crypto').webcrypto;
        ctx.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
        vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(SRC, 'bstg.js'), 'utf8') + ';this.M=BSTelegram;', ctx);
        return { T: ctx.M, urls, store };
    };
    const ask = (env, p) => { let out = 'нет ответа'; env.T._tmdbGet(p, j => { out = j; }); return out; };

    let env = mk([], { listDown: true, proxyBlocked: true }), r = ask(env, 'movie/123');
    t('блок: список CUB не ответил — в обход не уходим, отвечаем «заблокирован»', r && r.blocked === true && env.urls.join().indexOf('themoviedb') < 0);

    env = mk([{ id: 123, kpid: 7 }], { proxyBlocked: true });
    r = ask(env, 'movie/123');
    t('блок: фильм в списке CUB — карточку в боте показываем, но помечаем закрытой (на ТВ не откроется)', r && r.id === 550 && r.bs_blocked === 1);
    ask(env, 'movie/123');
    t('блок: список CUB берём один раз, повторно не спрашиваем', env.urls.filter(u => u.indexOf('/blocked') >= 0).length === 1);

    env = mk([{ id: 123 }], { proxyBlocked: true, directDown: true });
    t('блок: закрытый фильм, а официальный TMDB молчит — отвечаем «заблокирован», а не пустоту', ask(env, 'movie/123').blocked === true);

    env = mk([{ id: 550 }], { proxyBlocked: true });
    r = ask(env, 'movie/123');
    t('блок: прокси соврал «заблокирован», в списке фильма нет — карточка из официального TMDB без пометки', r && r.id === 550 && !r.bs_blocked && env.urls.join().indexOf('https://api.themoviedb.org/3/movie/123') >= 0);
    const envTv = mk([{ id: 123 }], { proxyBlocked: true });
    t('блок: сериал (tv/…) тоже сверяется со списком', ask(envTv, 'tv/123').bs_blocked === 1);

    t('блок: разбор списка — только записи с tmdb id (imdb/kpid так не проверить)', JSON.stringify(env.T._blockParse([{ id: 5, imdb: 'tt1' }, { imdb: 'tt2' }, { kpid: 3 }, { id: 6 }])) === '{"5":1,"6":1}');
    t('блок: не список — проверять нечем', env.T._blockParse({ blocked: true }) === null && env.T._blockParse([]) === null);
}
/* ---- update.js: карточка загрузки — только при обновлении, обычный запуск — только экран Lampa ---- */
{
    const run = store => {
        const ls = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
        let appended = 0;
        const node = () => ({ style: {}, className: '', textContent: '' });
        const el = () => ({ style: {}, className: '', set innerHTML(v) {}, querySelector: () => node() });
        const w = { localStorage: ls, location: { reload() {} } };
        const ctx = { window: w, document: { write() {}, createElement: el, body: { appendChild: () => { appended++; } } },
            setInterval: () => 0, clearInterval() {}, setTimeout: () => 0, JSON, Date, Math, String, Number, console: { log() {} } };
        w.window = w; vm.createContext(ctx);
        vm.runInContext(fs.readFileSync(path.join(SRC, 'update.js'), 'utf8'), ctx);
        w.bsUpdLoaded();
        return appended;
    };
    const upd = JSON.stringify({ v: '9.9.9', files: ['loader.js', 'bstg.js'] });
    t('загрузка: первый запуск новой версии — карточка «Обновляю Sunic Apps»', run({ bs_upd: upd }) === 1);
    t('загрузка: обычный запуск той же версии — без карточки', run({ bs_upd: upd, bs_upd_ran: '9.9.9' }) === 0);
    t('загрузка: запуск из пакета — без карточки', run({}) === 0);
    const L = fs.readFileSync(path.join(SRC, 'loader.js'), 'utf8');
    t('загрузка: loader.js сам ничего не пишет при обычном запуске', L.indexOf("'Запускаю Lampa'") < 0 && L.indexOf('bsPhase') < 0);
    // все наши настройки — в одном разделе «Sunic Apps»; в разделы самой Lampa ничего не кладём
    const sv = L.slice(L.indexOf('var BS_ROOT'), L.indexOf('var BS_SETTINGS_NEEDS'));
    const c = { console: { log() {} } };
    vm.createContext(c); vm.runInContext(sv.replace(/^var /gm, 'this.'), c);
    const secIds = c.BS_SECTIONS.map(s => s[0]);
    t('настройки: один раздел «Sunic Apps» в главном списке', c.BS_ROOT === 'bs_apps' && (L.match(/addComponent\(/g) || []).length === 1);
    t('настройки: пункты — только в наших подразделах, не в разделах Lampa', c.BS_SETTINGS_LAYOUT.every(x => secIds.indexOf(x[0]) >= 0));
    t('настройки: у каждого подраздела есть название и подсказка', c.BS_SECTIONS.every(s => s[1] && s[2]) && secIds.indexOf('bs_update') >= 0);
    const back = L.match(/function bsSectionBack\([\s\S]*?\n\}/)[0];
    const opened = [];
    const c2 = { BS_ROOT: 'bs_apps', BS_SECTIONS: c.BS_SECTIONS, Lampa: { Settings: { create: (n, p) => opened.push(n + ':' + p.last_index) } } };
    vm.createContext(c2); vm.runInContext(back, c2);
    const e1 = { name: 'bs_telegram', params: {} }; c2.bsSectionBack(e1); e1.params.onBack();
    t('настройки: «Назад» из подраздела — в «Sunic Apps» на его кнопку', opened[0] === 'bs_apps:' + secIds.indexOf('bs_telegram'));
    const own = () => 'own', e2 = { name: 'bs_player', params: { onBack: own } }, e3 = { name: 'interface', params: {} };
    c2.bsSectionBack(e2); c2.bsSectionBack(e3);
    t('настройки: чужой «Назад» и разделы Lampa не трогаем', e2.params.onBack === own && !e3.params.onBack);
}
/* ---- loader.js: вышли из Lampa во время загрузки — версия не «плохая» (не больше двух раз подряд) ---- */
{
    const L = fs.readFileSync(path.join(SRC, 'loader.js'), 'utf8');
    const fn = L.slice(L.indexOf('var BS_UPD_FORGIVE'), L.indexOf("document.addEventListener('visibilitychange', function () { if (document.hidden) bsStartInterrupted(); });"));
    const run = (store, ready) => {
        const ctx = { parseInt, String, window: { BS_REMOTE_VERSION: '1.7.63', appready: !!ready,
            localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } } } };
        vm.createContext(ctx); vm.runInContext(fn + ';bsStartInterrupted();', ctx);
        return store;
    };
    let st = run({ bs_upd_try: '1.7.63' });
    t('запуск прерван: метка попытки снята — версию не пометят плохой', !('bs_upd_try' in st) && st.bs_upd_intr === '1');
    st = run({ bs_upd_try: '1.7.63', bs_upd_intr: '2' });
    t('запуск прерван третий раз подряд: метку оставляем — зависшая версия уйдёт', st.bs_upd_try === '1.7.63');
    st = run({ bs_upd_try: '1.7.63' }, true);
    t('Lampa уже поднялась: ничего не трогаем', st.bs_upd_try === '1.7.63' && !('bs_upd_intr' in st));
}
/* ---- loader.js: «Очистить кеш и данные» в Lampa не откатывает функции на версию пакета ---- */
{
    const L = fs.readFileSync(path.join(SRC, 'loader.js'), 'utf8');
    const fn = L.slice(L.indexOf('var BS_KEEP_ON_CLEAR'), L.indexOf('try { bsKeepUpdatesOnClear('));
    const data = { bs_upd: '{"v":"2.0.0"}', bs_upd_ran: '2.0.0', bs_upd_mirror: '1', bs_tg_token: 'x', bs_tg_chat: '1', bs_tg_users: '{}', bs_subs: '[]', bs_gemini_keys: '{}',
        bs_tv_name: 'Зал', bs_tv_id: 'a1', bs_ai_groq: 'k', bs_tg_svc: '1', bs_ai_svc: '{}', bs_subscribed_x: '1', bs_player_default: '1', menu_always: 'true', online_view: '[]',
        bs_uid: '0123456789abcdef', bs_beta: 'true', bs_uid_x: '1', bs_beta_y: '1' };
    function FakeStorage() {}
    FakeStorage.prototype = {
        get length() { return Object.keys(data).length; }, key: i => Object.keys(data)[i], getItem: k => (k in data ? data[k] : null),
        setItem: (k, v) => { data[k] = String(v); }, clear: () => { Object.keys(data).forEach(k => delete data[k]); }
    };
    const ctx = {}; vm.createContext(ctx); vm.runInContext(fn + ';this.f = bsKeepUpdatesOnClear;', ctx);
    ctx.f(FakeStorage.prototype); ctx.f(FakeStorage.prototype);
    new FakeStorage().clear();
    t('очистка данных: записи обновления остаются, остальное стёрто', data.bs_upd === '{"v":"2.0.0"}' && data.bs_upd_ran === '2.0.0' && data.bs_upd_mirror === '1' &&
        !('bs_player_default' in data) && !('bs_subscribed_x' in data) && !('menu_always' in data) && !('online_view' in data));
    t('очистка данных: Telegram-бот остаётся подключённым (токен, чат, люди, подписки, ключи ИИ, ТВ)',
        ['bs_tg_token', 'bs_tg_chat', 'bs_tg_users', 'bs_subs', 'bs_gemini_keys', 'bs_ai_groq', 'bs_tv_name', 'bs_tv_id', 'bs_tg_svc', 'bs_ai_svc'].every(k => k in data));
    t('очистка данных: номер ТВ (группа выкатки) и «Получать новые версии первым» остаются', data.bs_uid === '0123456789abcdef' && data.bs_beta === 'true' &&
        !('bs_uid_x' in data) && !('bs_beta_y' in data));
    t('очистка данных: перехват ставится один раз', FakeStorage.prototype.clear.__bs === true);
}
{
    // «Очистить кеш» (без данных): Lampa пишет '' в ключи с 'online_' — наши настройки возвращаем
    const L = fs.readFileSync(path.join(SRC, 'loader.js'), 'utf8');
    const fn = L.slice(L.indexOf('function bsKeepOursOnCacheClear'), L.indexOf('\n}', L.indexOf('function bsKeepOursOnCacheClear')) + 2);
    const data = { bs_online_resume: 'false', bs_src_online_mod: 'true', online_view: '[1]', bs_empty: '' };
    const ls = { get length() { return Object.keys(data).length; }, key: i => Object.keys(data)[i], getItem: k => (k in data ? data[k] : null), setItem: (k, v) => { data[k] = String(v); } };
    let handler = null; const later = [];
    const ctx = { window: { localStorage: ls }, setTimeout: f => later.push(f) };
    vm.createContext(ctx); vm.runInContext(fn + ';this.f = bsKeepOursOnCacheClear;', ctx);
    ctx.f({ listener: { follow: (n, h) => { if (n === 'clear') handler = h; } } });
    const lampaClear = full => { handler({ full }); if (!full) Object.keys(data).forEach(k => { if (/online_|file_view_|storage_/.test(k)) data[k] = ''; }); later.splice(0).forEach(f => f()); };
    lampaClear(false);
    t('очистка кеша: наши настройки с online_ в имени не выключаются', data.bs_online_resume === 'false' && data.bs_src_online_mod === 'true' && data.online_view === '');
    t('очистка кеша: пустое значение не выдумываем', data.bs_empty === '');
}
/* ---- loader.js: ошибки плагинов в уведомлениях — коротко и красной точкой ---- */
{
    const src = fs.readFileSync(path.join(SRC, 'loader.js'), 'utf8');
    const fn = src.slice(src.indexOf('var BS_NOTY_ERROR'), src.indexOf('function bsNotyPolish('));
    const ctx = { String, RegExp };
    vm.createContext(ctx); vm.runInContext(fn + ';this.txt = bsNotyText; this.name = bsPluginName;', ctx);
    const r = ctx.txt('При загрузке приложения, часть плагинов не удалось загрузить (http://lampa.byskaz.ru/plugins/kp.js?v=2, https://cub.best/plugin/tsarea)');
    t('ошибки плагинов: длинный список адресов — коротко по именам файлов', r.text === 'Не загрузились плагины: kp, tsarea' && r.params.style === 'error');
    t('ошибки плагинов: адрес без файла — по домену', ctx.name('http://z01.online/') === 'z01.online');
    t('ошибки: текст про сбой — красной точкой, даже без стиля', ctx.txt('Не удалось сменить качество').params.style === 'error' && ctx.txt('Сервер обновлений недоступен').params.style === 'error');
    t('ошибки: обычное уведомление остаётся обычным', !ctx.txt('Переключаю качество на 720p').params.style && !ctx.txt('Lampa 3.3.6 запущена').params.style);
    t('ошибки: стиль, заданный плагином, не трогаем', ctx.txt('Ошибка сети', { style: 'glass' }).params.style === 'glass');
    t('совместимость: новая Lampa передаёт не объект — уведомление как есть', ctx.txt('Ошибка сети', 5000).params === 5000);
    // обёртка Lampa.Noty.show: наша ошибка не ломает уведомления, лишние аргументы новой Lampa доходят
    const pol = src.match(/function bsNotyPolish\([\s\S]*?\n\}/)[0];
    const got = [];
    const c2 = { String, RegExp, window: {}, bsNotyText: () => { throw new Error('x'); } };
    c2.window.Lampa = c2.Lampa = { Noty: { show: function () { got.push([].slice.call(arguments)); } } };
    vm.createContext(c2); vm.runInContext(pol + ';bsNotyPolish();', c2);
    c2.Lampa.Noty.show('Привет', { time: 1 }, 'extra');
    t('совместимость: сбой нашей правки — уведомление Lampa всё равно показано', got.length === 1 && got[0][0] === 'Привет' && got[0][2] === 'extra');
}
/* ---- bsfix.js: Online Mod — пустой балансер, сами пробуем следующий ---- */
{
    const F = fixCtx(), calls = [], gave = [];
    const om = { changeBalanser(n) { calls.push(n); if (n === 'filmix') throw new Error('extendChoice'); }, empty() {} };
    F.ctx.window.BSSources = { giveUp: (c, w) => gave.push(w) };
    F.M._patch(om); F.env.screen = om;
    om.changeBalanser('zetflix');
    om.empty();
    t('Online Mod: в балансере пусто — сам пробует первый из частых (collaps)', calls.join() === 'zetflix,collaps');
    om.empty();
    t('Online Mod: недоступный в сборке (filmix) пропускает — дальше kodik', calls.slice(-2).join() === 'filmix,kodik');
    for (let i = 0; i < 30; i++) om.empty();
    t('Online Mod: пусто во всех балансерах — следующий источник', gave.join() === 'empty' && new Set(calls).size === calls.length);
    const lam = { setDefaultQuality() {}, changeBalanser() { throw new Error('не должен'); }, empty() {} };
    F.M._patch(lam);
    t('Online Mod: Lampac-плагины (Skaz, Z01) не трогаем — у них свой перебор', lam.__bsBal === undefined);
}
/* ---- bsfix.js: сырые ошибки на весь экран — одной строкой (Samsung и Android) ---- */
{
    const F = fixCtx(), S = F.M._shortError;
    t('ошибки: упавший скрипт («Message/In/Stack») — коротко', S('Message: name.toLowerCase is not a function<br><br>In: http://skaz.tv/onlines.js?_=1<br><br>Stack: TypeError: x<br>at a (onlines.js:2274:18)') === 'Сбой в источнике — выберите другой источник');
    t('ошибки: HTML-страница ответа — без страницы', S('Ошибка сети: <!DOCTYPE html><html><head><title>502 Bad Gateway</title></head><body><h1>502 Bad Gateway</h1><hr>nginx</body></html>') === 'Ошибка сети — источник не ответил');
    t('ошибки: очень длинная ошибка — коротко', S('Ошибка: ' + 'x'.repeat(400)).length < 80);
    t('ошибки: длинный обычный текст и короткая ошибка — как есть', S('Сезон 3 выйдет 5 ноября 2026. ' + 'Новые серии каждую неделю. '.repeat(10)) === null && S('Ошибка сети: 404') === null && S('') === null);
    // обёртка Lampa.Noty.show: красная точка, свои параметры и лишние аргументы новой Lampa сохраняются
    const got = [];
    F.ctx.Lampa.Noty = { show: function () { got.push([].slice.call(arguments)); } };
    F.ctx.Lampa.Noty.show.__bs = true;
    F.M.start();
    F.ctx.Lampa.Noty.show('Message: x<br>In: y<br>Stack: z', { time: 8000 }, 'extra');
    F.ctx.Lampa.Noty.show('Привет', 5000);
    t('ошибки: обёртка уведомлений — коротко, красной точкой, время и лишние аргументы на месте', got[0][0] === 'Сбой в источнике — выберите другой источник' && got[0][1].style === 'error' && got[0][1].time === 8000 && got[0][2] === 'extra');
    t('ошибки: обычное уведомление и чужой формат параметров — как есть, метки других обёрток целы', got[1][0] === 'Привет' && got[1][1] === 5000 && F.ctx.Lampa.Noty.show.__bs === true);
    // Skaz отдаёт в проверку источников объекты строк «Сезон» — пропускаем только имена
    const seen = [];
    const comp = { setDefaultQuality: () => {}, probeSources: function (names) { names.forEach(n => seen.push(n.toLowerCase())); } };
    F.M._patch(comp);
    comp.probeSources([{ index: 0, entry: { title: '2 сезон' } }, { index: 1 }]);
    comp.probeSources(['RuDUB', { index: 2 }, 'Filmix']);
    t('Skaz: строки «Сезон» (объекты) в проверку источников не попадают — без ошибки на экране', seen.join() === 'rudub,filmix');
}
/* ---- bstg.js: бот на трёх языках (ru / en / uz) ---- */
{
    const g = { name: 'Аня', at: 1, want: [], subs: [], muted: [], later: [] };
    const store = { bs_tg_chat: '1', bs_tg_token: '123456789:' + 'AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw', bs_tg_lang: JSON.stringify({ 1: 'en', 2: 'uz' }),
        bs_tg_users: JSON.stringify({ 2: g, 3: g }) };
    const urls = [];
    function X() { this.open = (m, u) => { this.u = u; }; this.send = b => urls.push(dec(tgReq(this.u, b))); this.setRequestHeader = () => {}; }
    const ctx = { console: { log() {} }, Date, Math, JSON, String, Object, Array, parseInt, setTimeout: () => 0, setInterval: () => 0, XMLHttpRequest: X, Uint8Array,
        btoa: s => Buffer.from(s, 'binary').toString('base64'), atob: s => Buffer.from(s, 'base64').toString('binary'), unescape, escape, encodeURIComponent, decodeURIComponent,
        Lampa: { Noty: { show() {} } } };
    ctx.window = ctx; ctx.crypto = require('crypto').webcrypto;
    ctx.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
    vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(SRC, 'bstg.js'), 'utf8') + ';this.M=BSTelegram;', ctx);
    const T = ctx.M, say = (c, text, lc) => { urls.length = 0; T._handle({ update_id: 1, message: { chat: { id: +c, type: 'private' }, from: { first_name: 'X', language_code: lc }, text } }); return urls.join('\n'); };
    const inLang = (c, fn) => { let r; T._as(c, () => { r = fn(); }); return r; };
    t('язык: L() — у каждого свой (en / uz), не выбирал — русский', inLang('1', () => T._L('ру', 'en', 'uz')) === 'en' && inLang('2', () => T._L('ру', 'en', 'uz')) === 'uz' && inLang('3', () => T._L('ру', 'en', 'uz')) === 'ру');
    t('язык: подключённый без выбора — русский, даже если Telegram на английском', /Выберите раздел/.test(say('3', '📋 Меню', 'en')));
    t('язык: «📋 Menu» по-английски — меню на английском, есть «⚙️ Settings»', /Choose a section/.test(say('1', '📋 Menu')) && /mn:settings/.test(urls.join('')) && /Settings/.test(urls.join('')));
    t("язык: «📋 Menyu» и «❓ Yordam» по-узбекски — узнаются", /Bo'limni tanlang/.test(say('2', '📋 Menyu')) && /Lampa yordamchingizman/.test(say('2', '❓ Yordam')));
    t('язык: слова кнопок на всех языках — не уходят в поиск', ['меню', 'menu', 'menyu', "ko'rmoqchiman", 'want to watch', 'хочу посмотреть', "tv'da yozish"].every(w => T._kbWords.indexOf(w) >= 0) &&
        T._plainOf('⭐ Koʻrmoqchiman') === "ko'rmoqchiman" && T._isWord(T._plainOf('🔔 Obunalar'), 'subs'));
    t('язык: «🌐 Язык / Language / Til» и /lang — кнопки выбора', /lg:uz/.test(say('3', '🌐 Язык / Language / Til')) && /lg:en/.test(say('1', '/lang')));
    urls.length = 0; T._handle({ callback_query: { id: 'q', data: 'lg:en', from: { id: 3 }, message: { message_id: 5, chat: { id: 3 } } } });
    t('язык: выбрали English — запомнили и ответили по-английски', JSON.parse(store.bs_tg_lang)['3'] === 'en' && /Language: English/.test(urls.join('\n')));
    t('язык: чужому — на языке его Telegram', /This bot is for Lampa/.test(say('9', 'hi', 'en')) && /Bu bot televizordagi Lampa/.test(say('8', 'salom', 'uz')) && /Этот бот — для Lampa/.test(say('7', 'привет', 'ru')));
    t('язык: TMDB — en-US для английского, ru для русского и узбекского', inLang('1', T._tmdbLang) === 'en-US' && inLang('2', T._tmdbLang) === 'ru');
    t('язык: меню команд на каждом языке, есть /lang', T._commandsFor('en')[0].description === '📋 Main menu' && T._commandsFor('uz').some(c => c.command === 'lang') && T._commandsFor('ru')[0].description === '📋 Главное меню');
    { const lc = T._lateCommand, q = tv => ({ _q: { at: 1, tv: tv } });
      const m = (t, tv) => Object.assign(q(tv), { message: { text: t, chat: { id: 1 } } });
      t('очередь: запоздалые «Помощь», /help, «Меню», кнопка меню — молча; поиск, /start, «на ТВ», «Хочу посмотреть», «Подписаться» и свежие — выполняются',
        lc(m('Помощь'), 300) && lc(m('/help'), 300) && lc(m('📋 Меню'), 300) && lc(Object.assign(q(0), { callback_query: { data: 'mn:help' } }), 300) &&
        !lc(m('Синтел'), 300) && !lc(m('/start'), 300) && !lc(m('Помощь'), 60) && !lc(Object.assign(q(1), { callback_query: { data: 'v:m:1' } }), 300) && !lc(m('⌨️ Набрать на ТВ'), 300) &&
        !lc(Object.assign(q(0), { callback_query: { data: 'w:m:1' } }), 300) && !lc(Object.assign(q(0), { callback_query: { data: 's:t:5' } }), 300)); }
    t('описание бота со службой («даже когда Lampa закрыта») — в пределах Telegram на трёх языках', ['ru', 'en', 'uz'].every(l => { const d = T._botDesc(l, true); return d[0].length <= 512 && d[1].length <= 120 && d[1] !== T._botDesc(l)[1]; }));
    t('язык: описание бота en/uz — в пределах Telegram (512 / 120)', ['en', 'uz'].every(l => { const d = T._botDesc(l); return d[0].length <= 512 && d[1].length <= 120 && d[0] !== T._botDesc('ru')[0]; }));
    const seenW = { 1: { name: 'Солдаты', next: { s: 12, e: 17, d: '2026-10-16' } } }, day = new Date(2026, 9, 13).getTime();
    t('язык: сводка недели — дни и месяцы на языке человека', inLang('1', () => T._weekLines(seenW, ['1'], day))[0] === '• Fri 16 Oct — Солдаты 12×17' && /^• пт 16 окт/.test(inLang('3x', () => T._weekLines(seenW, ['1'], day))[0]));
    t('язык: подпись поиска и кнопки — по-английски', /\nSeries/.test(inLang('1', () => T._caption({ media_type: 'tv', name: 'X', first_air_date: '2004-01-26' }))) &&
        /Watch/.test(JSON.stringify(inLang('1', () => T._slideButtons([{ media_type: 'tv', id: 1 }], 0)))) && /Ko'rish/.test(JSON.stringify(inLang('2', () => T._slideButtons([{ media_type: 'tv', id: 1 }], 0)))));
    t('язык: «Следующая серия» в Telegram по-английски, на ТВ (без языка) — по-русски', /^Next episode: 1×3 — tomorrow/.test(T._nextText({ air_date: '2026-10-14', season_number: 1, episode_number: 3 }, day, 'en')) &&
        /^Следующая серия: 1×3 — завтра/.test(T._nextText({ air_date: '2026-10-14', season_number: 1, episode_number: 3 }, day)));
    store.bs_tg_lang = JSON.stringify({ 2: 'uz' });
    ctx.Lampa.Storage = { get: (k, d) => (k === 'language' ? 'en' : d) };
    t('язык: не выбирал — как язык Lampa на ТВ (English)', inLang('3', () => T._L('ру', 'en', 'uz')) === 'en' && inLang('2', () => T._L('ру', 'en', 'uz')) === 'uz');
    ctx.Lampa.Storage = { get: (k, d) => (k === 'language' ? 'uk' : d) };
    t('язык: Lampa на украинском — бот по-русски', inLang('3', () => T._L('ру', 'en', 'uz')) === 'ру');
    delete ctx.Lampa.Storage;
    store.bs_tg_lang = JSON.stringify({ 1: 'en', 2: 'uz', 3: 'en' });
    /* настройки и ключи ИИ */
    const cb = (c, data) => { urls.length = 0; T._handle({ callback_query: { id: 'q', data, from: { id: +c }, message: { message_id: 50, chat: { id: +c } } } }); return urls.join(String.fromCharCode(10)); };
    t('настройки: «⚙️ Настройки» — профиль, язык, ИИ-ключи, у владельца ТВ и люди', /st:ai/.test(say('1', '/settings')) && /st:prof/.test(urls.join('')) && /mn:lang/.test(urls.join('')) && /st:people/.test(urls.join('')));
    t('настройки: у гостя нет «Люди»', !/st:people/.test(say('2', '/settings')) && /st:prof/.test(urls.join('')));
    t('настройки: ИИ-поиск — три сервиса и подсказка без подписки CUB', /st:k:groq/.test(cb('1', 'st:ai')) && /st:k:gemini/.test(urls.join('')) && /st:k:openrouter/.test(urls.join('')) && /No CUB subscription/.test(urls.join('')) && /editMessageText/.test(urls.join('')));
    t('настройки: экран сервиса — ссылка на сайт ключей и как прислать', /console\.groq\.com\/keys/.test(cb('2', 'st:k:groq')) && /gsk_/.test(urls.join('')));
    store.bs_ai_groq = 'gsk_test1234567890abcdefghijklmnopqrstuvwxyz';
    t('настройки: ключ показан только концом, есть «Удалить»', /…wxyz/.test(cb('1', 'st:k:groq')) && !/gsk_test1234/.test(urls.join('').replace('starts with gsk_', '')) && /st:d:groq/.test(urls.join('')));
    cb('1', 'st:d:groq');
    t('настройки: «Удалить ключ» — ключ убран', !store.bs_ai_groq);
    T._noteServerTime({ getResponseHeader: () => new Date(Date.now() - 10 * 60000).toUTCString() });
    t('часы ТВ спешат на 10 мин — время берём у Telegram', Math.abs(T._serverNow() - (Date.now() - 10 * 60000)) < 2000);
    T._noteServerTime({ getResponseHeader: () => new Date().toUTCString() });
    /* чистый чат */
    store.bs_tg_del = '[]';
    urls.length = 0; T._handle({ update_id: 2, message: { message_id: 77, chat: { id: 1, type: 'private' }, from: { first_name: 'X' }, text: '📋 Menu' } });
    t('чистый чат: «📋 Меню» человека ждёт ответа — в очереди, сразу не удаляется', !urls.some(u => /deleteMessage/.test(u) && /message_id=77/.test(u)) && JSON.parse(store.bs_tg_del).some(x => x.id === 77));
    store.bs_tg_del = '[]';
    ctx.Lampa.Reguest = function () { this.silent = function () {}; this.clear = function () {}; }; ctx.Lampa.TMDB = { api: u => u, key: () => 'k' };
    urls.length = 0; T._handle({ update_id: 3, message: { message_id: 78, chat: { id: 1, type: 'private' }, from: { first_name: 'X' }, text: 'Sintel' } });
    t('чистый чат: поиск (название фильма) не удаляется', !urls.some(u => /deleteMessage/.test(u) && /message_id=78/.test(u)));
    T._as('1', () => T._tmp(60000, () => T._sent({ message_id: 90 })));
    T._as('1', () => T._sent({ message_id: 91 }));
    const q = JSON.parse(store.bs_tg_del);
    t('чистый чат: служебный ответ — в очередь на удаление, обычный — нет', q.some(x => x.id === 90 && x.c === '1') && !q.some(x => x.id === 91));
    urls.length = 0; T._as('1', () => T._tmp(60000, () => T._sent({ message_id: 92 })));
    t('чистый чат: новое служебное — прежнее служебное удалено сразу', urls.some(u => /deleteMessage/.test(u) && /message_id=90/.test(u)) &&
        JSON.parse(store.bs_tg_del).map(x => x.id).join() === '92');
    store.bs_tg_del = JSON.stringify([{ c: '1', id: 95, at: Date.now() }]); urls.length = 0;
    T._as('1', () => T._tmp(60000, () => T._sent({ message_id: 94 })));
    t('чистый чат: пришедшее позже, но более раннее сообщение не удаляет новое', !urls.some(u => /deleteMessage/.test(u) && /message_id=95/.test(u)));
    T._onBus({ t: 'lang', from: 'tv2', id: '5', l: 'en', at: 2000 }); T._onBus({ t: 'langs', from: 'tv3', map: { 5: 'uz' }, at: { 5: 1000 } });
    t('язык по каналу: более свежий выбор побеждает старый', JSON.parse(store.bs_tg_lang)['5'] === 'en');
    T._onBus({ t: 'lang', from: 'tv2', id: '5', l: 'uz', at: 3000 });
    t('язык по каналу: новый выбор применяется', JSON.parse(store.bs_tg_lang)['5'] === 'uz');
    const q2 = JSON.parse(store.bs_tg_del); q2.forEach(x => { x.at = 0; }); store.bs_tg_del = JSON.stringify(q2); urls.length = 0; T._delTick();
    t('чистый чат: по времени не удаляется, старше 48 ч — просто забываем', !urls.some(u => /deleteMessage/.test(u)) && JSON.parse(store.bs_tg_del).length === 0);
}

/* ---- bstg.js: Bot API — POST, «слишком часто» (429), уведомления не теряются, чужие не съедают лимит ---- */
{
    const store = { bs_tg_chat: '1', bs_tg_token: '123456789:' + 'AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw', bs_tv_id: 'tvA', bs_tg_lang: JSON.stringify({ 1: 'ru' }) };
    const xs = [], timers = [];
    function X() { const x = this; x.h = {}; x.open = (m, u) => { x.m = m; x.u = u; }; x.setRequestHeader = (k, v) => { x.h[k] = v; }; x.send = b => { x.b = b; xs.push(x); }; x.getResponseHeader = () => ''; }
    const ctx = { console: { log() {} }, Date, Math, JSON, String, Object, Array, parseInt, setInterval: () => 0, XMLHttpRequest: X, Uint8Array,
        setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; }, clearTimeout() {},
        btoa: s => Buffer.from(s, 'binary').toString('base64'), atob: s => Buffer.from(s, 'base64').toString('binary'), unescape, escape, encodeURIComponent, decodeURIComponent,
        Lampa: { Noty: { show() {} } } };
    let rnd = 0;
    const wc = require('crypto').webcrypto;
    ctx.window = ctx; ctx.crypto = { getRandomValues: a => { rnd++; return wc.getRandomValues(a); } };
    ctx.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
    vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(SRC, 'bstg.js'), 'utf8') + ';this.M=BSTelegram;', ctx);
    const T = ctx.M;
    const tg = () => xs.filter(x => /api\.telegram\.org/.test(x.u));
    const answer = (x, status, j) => { x.status = status; x.responseText = JSON.stringify(j); x.onload(); };
    const runTimers = () => { const l = timers.splice(0); l.forEach(t => t.fn()); return l; };
    // POST: всё в теле, адрес короткий — длинный текст не даёт 414
    let okV = null, failV = null;
    xs.length = 0; T._call('sendMessage', { chat_id: 1, text: 'я'.repeat(3000) }, v => { okV = v; }, e => { failV = e; });
    let x0 = tg()[0];
    t('Bot API: POST, параметры в теле, а не в адресе', x0.m === 'POST' && /\/sendMessage$/.test(x0.u) && x0.h['Content-Type'] === 'application/x-www-form-urlencoded' &&
        /^chat_id=1&text=%D1%8F/.test(x0.b) && decodeURIComponent(x0.b).length > 3000);
    // 429: один повтор через retry_after, второй 429 — ошибка
    timers.length = 0;
    answer(x0, 429, { ok: false, error_code: 429, description: 'Too Many Requests: retry after 5', parameters: { retry_after: 5 } });
    t('Bot API: 429 — ошибку не отдаём, повтор через retry_after', failV === null && timers.length === 1 && timers[0].ms === 5000);
    runTimers();
    const x1 = tg()[1];
    t('Bot API: повтор — тот же запрос', x1 && x1 !== x0 && x1.b === x0.b && /\/sendMessage$/.test(x1.u));
    answer(x1, 429, { ok: false, error_code: 429, description: 'Too Many Requests: retry after 5', parameters: { retry_after: 5 } });
    t('Bot API: снова 429 — ошибка, больше не повторяем', /Too Many/.test(failV) && timers.length === 0 && okV === null);
    failV = null; xs.length = 0; T._call('sendMessage', { chat_id: 1, text: 'x' }, v => { okV = v; }, e => { failV = e; });
    answer(tg()[0], 429, { ok: false, error_code: 429, parameters: { retry_after: 3600 } });
    t('Bot API: долгий retry_after — ждём не больше 60 с', timers.length === 1 && timers[0].ms === 60000);
    runTimers(); answer(tg()[1], 200, { ok: true, result: { message_id: 3 } });
    t('Bot API: повтор удался — ответ как обычно', okV && okV.message_id === 3 && failV === null);
    xs.length = 0; T._call('sendMessage', { chat_id: 1, text: 'x' }, null, e => { failV = e; });
    answer(tg()[0], 400, { ok: false, error_code: 400, description: 'Bad Request: chat not found' });
    t('Bot API: другая ошибка — сразу, без повтора', /chat not found/.test(failV) && timers.length === 0);

    // новая серия: не ушло — серия не «увидена», следующая проверка пришлёт снова; ушло — увидена
    const today = new Date().toISOString().slice(0, 10), reqs = [];
    ctx.Lampa.TMDB = { api: u => u, key: () => 'k' };
    ctx.Lampa.Reguest = function () { this.silent = (u, ok) => reqs.push(ok); };
    const bells = []; ctx.Lampa.Notice = { pushNotice: (c, el) => bells.push(el) };
    store.bs_subs = JSON.stringify([{ id: 7, name: 'Сериал', source: 'tmdb' }]);
    store.bs_tg_seen = JSON.stringify({ 7: { s: 1, e: 1, at: 0, name: 'Сериал' } });
    const show = { id: 7, name: 'Сериал', last_episode_to_air: { season_number: 1, episode_number: 2, air_date: today } };
    xs.length = 0; T._check(true); reqs.shift()(show);
    answer(tg().filter(x => /sendMessage$/.test(x.u))[0], 400, { ok: false, description: 'network' });
    runTimers();
    t('новая серия: сообщение не ушло — серия не отмечена увиденной', JSON.parse(store.bs_tg_seen)['7'].e === 1);
    xs.length = 0; T._check(true); reqs.shift()(show);
    const sm = tg().filter(x => /sendMessage$/.test(x.u));
    t('новая серия: следующая проверка присылает её снова', sm.length === 1 && /1%2C%20%D1%81%D0%B5%D1%80%D0%B8%D1%8F%202/.test(sm[0].b));
    answer(sm[0], 200, { ok: true, result: { message_id: 10 } });
    runTimers();
    t('новая серия: ушло — отмечена, больше не пришлём', JSON.parse(store.bs_tg_seen)['7'].e === 2 && JSON.parse(store.bs_tg_seen)['7'].s === 1);
    t('новая серия: и в колокольчик Lampa на ТВ — один раз, хотя бот присылал дважды', bells.length === 1 && bells[0].id === 'bs_ep:7:1:2' && bells[0].text === 'Вышла новая серия: сезон 1, серия 2' && bells[0].title === 'Сериал');
    delete ctx.Lampa.Notice;

    // «Напомнить завтра»: два напоминания одному чату — с паузой; не ушло — возвращается в список
    delete store.bs_subs; store.bs_tg_seen = '{}'; store.bs_tg_week = 'x';
    store.bs_tg_later = JSON.stringify([{ id: 11, name: 'Первый', at: 1 }, { id: 12, name: 'Второй', at: 2 }]);
    xs.length = 0; timers.length = 0; T._remind();
    t('напоминания: сразу уходит только первое, второе — через ≥1,1 с', tg().length === 1 && timers.length === 1 && timers[0].ms >= 1100 && store.bs_tg_later === '[]');
    answer(tg()[0], 429, { ok: false, error_code: 429, parameters: { retry_after: 1 } });
    timers.splice(0).forEach(tm => (tm.ms === 1000 ? (tm.fn(), answer(tg()[1], 429, { ok: false, error_code: 429, parameters: { retry_after: 1 } })) : timers.push(tm)));
    t('напоминания: не ушло (429 дважды) — вернулось в «напомнить завтра»', JSON.parse(store.bs_tg_later).map(x => x.id).join() === '11');
    runTimers();
    t('напоминания: второе ушло после паузы', tg().length === 3 && /%D0%92%D1%82%D0%BE%D1%80%D0%BE%D0%B9/.test(tg()[2].b));

    // чужой чат: подсказка не чаще раза в 10 минут
    const say = (c, text) => { xs.length = 0; T._handle({ update_id: 1, message: { chat: { id: +c, type: 'private' }, from: { first_name: 'X', language_code: 'ru' }, text } }); return tg().length; };
    t('чужой чат: первое сообщение — подсказка про QR', say('66', 'привет') === 1);
    t('чужой чат: следом ещё — молчим (лимит Telegram не тратим)', say('66', 'привет') === 0 && say('66', 'эй') === 0);
    t('чужой чат: другому чужому — отвечаем', say('67', 'привет') === 1);

    // переименование с другого ТВ: имя без разметки, как остальные имена
    T._onBus({ t: 'rename', from: 'tvB', to: 'tvA', title: '<b>Зал</b> "1"' });
    t('переименование: имя ТВ — без символов разметки', store.bs_tv_name === 'bЗал/b 1');
    T._onBus({ t: 'rename', from: 'tvB', to: 'tvA', title: '<>' });
    t('переименование: пустое после чистки — не меняем', store.bs_tv_name === 'bЗал/b 1');

    // код второго ТВ и тема QR — из crypto.getRandomValues
    rnd = 0;
    const code = T._joinCode(), topic = T._randomTopic();
    t('код второго ТВ и тема QR — из crypto.getRandomValues', rnd >= 2 && /^[2-9A-HJKMNP-Z]{12}$/.test(code) && /\d/.test(code) && /[A-Z]/.test(code) && T._joinFrom(T._joinShow(code)) === code && /^lampa-[a-z2-9]{16}$/.test(topic));
    const codes = []; for (let i = 0; i < 300; i++) codes.push(T._joinCode());
    t('код второго ТВ: все знаки алфавита встречаются, без 0, 1, I, L, O', new Set(codes.join('')).size === 31 && !/[01ILO]/.test(codes.join('')) && new Set(codes).size === 300);

    // TMDB: указан источник данных в «Помощи» на всех языках
    const helpIn = c => { let r; T._as(c, () => { r = T._help(); }); return r; };
    store.bs_tg_lang = JSON.stringify({ 1: 'ru', 2: 'en', 3: 'uz' });
    store.bs_tg_users = JSON.stringify({ 2: { name: 'A', want: [], subs: [] }, 3: { name: 'B', want: [], subs: [] } });
    t('помощь: про TMDB — на трёх языках', /не одобрен и не сертифицирован TMDB/.test(helpIn('1')) && /not endorsed or certified by TMDB/.test(helpIn('2')) && /tasdiqlanmagan yoki sertifikatlanmagan/.test(helpIn('3')));
    t('настройки: в «Проект» — строка про TMDB', /не одобрен и не сертифицирован TMDB/.test(fs.readFileSync(path.join(SRC, 'loader.js'), 'utf8')));
}

/* ---- служба Tizen (src/service/service.js) и bstg.js через неё: настоящий HTTP на 127.0.0.1, внешние службы — свои ---- */
async function serviceTests() {
    const http = require('http'), os = require('os'), nodeCrypto = require('crypto');
    const TOKEN = '123456789:' + 'AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw', TG_DATE = 'Wed, 01 Jan 2025 00:00:00 GMT';
    const KEYS = { og: 'gsk_OWNERgroq1234567890abcdefghijklmn', gg: 'gsk_GUESTgroq1234567890abcdefghijklmn', om: 'AIzaOWNERgemini1234567890abcdefghijk', gm: 'AIzaGUESTgemini1234567890abcdefghijk', oo: 'sk-or-OWNERrouter1234567890abcdefghij' };
    const secretsAll = [TOKEN].concat(Object.keys(KEYS).map(k => KEYS[k]));
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const until = async (fn, ms) => { const end = Date.now() + (ms || 5000); while (Date.now() < end) { if (fn()) return true; await sleep(20); } return !!fn(); };
    // внешние службы: Telegram, ntfy, Groq, Gemini, OpenRouter — записываем, что пришло
    const seen = [], ntfy = [];
    let updates = [], tgBody = null;
    const up = http.createServer((req, res) => {
        const parts = []; req.on('data', d => parts.push(d)); req.on('end', () => {
            const body = Buffer.concat(parts), rec = { m: req.method, u: req.url, h: req.headers, b: body.toString() };
            seen.push(rec);
            const send = (code, obj, h) => { res.writeHead(code, Object.assign({ 'Content-Type': 'application/json' }, h || {})); res.end(typeof obj === 'string' ? obj : JSON.stringify(obj)); };
            let m;
            if ((m = /^\/bot([^/]+)\/(\w+)$/.exec(req.url))) {
                if (m[1] !== TOKEN) return send(401, { ok: false, description: 'Unauthorized' });
                if (m[2] === 'getUpdates') { const to = /timeout=(\d+)/.exec(rec.b); return setTimeout(() => send(200, { ok: true, result: updates }, { Date: TG_DATE }), to && +to[1] ? 300 : 0); }
                tgBody = rec.b;
                return send(200, { ok: true, result: { message_id: 7 } }, { Date: TG_DATE });
            }
            if (req.url === '/file/bot' + TOKEN + '/photos/a.jpg') { res.writeHead(200, { 'Content-Type': 'image/jpeg' }); return res.end(Buffer.from([1, 2, 3, 255])); }
            if (/^\/ntfy\/lampa-join-/.test(req.url)) { ntfy.push(rec); return send(200, { id: 'x' }); }
            if (/^\/ntfy\//.test(req.url)) return send(200, '');
            if (/^\/groq\/models/.test(req.url)) return send(200, { data: [{ id: 'llama-3.3-70b-versatile' }] });
            if (/^\/groq\/chat\/completions/.test(req.url) || /^\/or\/chat\/completions/.test(req.url)) return send(200, { choices: [{ message: { content: '{"title":"Марсианин","original_title":"The Martian","year":2015}' } }] });
            if (/^\/or\/key/.test(req.url)) return send(200, { data: {} });
            if (/^\/gemini\/models\/\?pageSize/.test(req.url)) return send(200, { models: [{ name: 'models/gemini-2.5-flash', supportedGenerationMethods: ['generateContent'] }] });
            if (/^\/gemini\/models\/[\w.-]+:generateContent/.test(req.url)) return send(200, { candidates: [{ content: { parts: [{ text: '{"title":"Марсианин"}' }] } }] });
            send(404, {});
        });
    });
    await new Promise(r => up.listen(0, '127.0.0.1', r));
    const UPB = 'http://127.0.0.1:' + up.address().port;
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lampa-svc-'));
    global.tizen = { application: { getCurrentApplication: () => ({ appInfo: { packageId: '0SG81L944p', id: '0SG81L944p.Lampa' } }) } };
    const SV = require(path.join(SRC, 'service', 'service.js'));
    const SVP = 18897 + Math.floor(Math.random() * 500);
    const svcCfg = { port: SVP, dir, log: false, up: { tg: UPB + '/', ntfy: UPB + '/ntfy/', groq: UPB + '/groq/', gemini: UPB + '/gemini/', openrouter: UPB + '/or/' } };
    SV._test.config(svcCfg);
    await new Promise(r => SV._test.start(r));
    // предел по часам на запрос наружу: ответ капает по байту (тишины нет — wait не срабатывает) — оборван по deadline
    {
        const drip = http.createServer((q, w) => { w.writeHead(200, { 'Content-Type': 'text/plain' }); const iv = setInterval(() => { try { w.write('.'); } catch (e) {} }, 50); w.on('close', () => clearInterval(iv)); });
        await new Promise(r => drip.listen(0, '127.0.0.1', r));
        const t0 = Date.now(); let how = '';
        await new Promise(r => SV._test.upstream('GET', 'http://127.0.0.1:' + drip.address().port + '/', {}, null, 5000, (e, x) => {
            if (e) { how = 'err'; return r(); }
            x.on('data', () => {}); x.on('aborted', () => { how = how || 'aborted'; r(); }); x.on('end', () => { how = how || 'end'; r(); });
        }, null, 400));
        const took = Date.now() - t0;
        t('служба: ответ капает по байту — запрос оборван по пределу (deadline), а не висит', how === 'aborted' && took >= 350 && took < 2000);
        // соединение принято, но ответа нет вовсе — тоже по пределу (раньше wait)
        const mute = http.createServer(() => {});
        await new Promise(r => mute.listen(0, '127.0.0.1', r));
        const t1 = Date.now(); let e1 = null;
        await new Promise(r => SV._test.upstream('GET', 'http://127.0.0.1:' + mute.address().port + '/', {}, null, 5000, e => { e1 = e; r(); }, null, 300));
        t('служба: сервер молчит — ошибка timeout по пределу, раньше wait', !!(e1 && e1.timeout) && Date.now() - t1 < 2000);
        drip.close(); mute.close();
    }
    t('служба: в config.xml — tizen:service и web.service, файл службы на месте', (c => /<tizen:service id="0SG81L944p\.LampaService" on-boot="true" auto-restart="true">/.test(c) &&
        /<tizen:content src="service\/service\.js"\/>/.test(c) && /http:\/\/tizen\.org\/feature\/web\.service/.test(c) && /privilege\/application\.launch/.test(c))(fs.readFileSync(path.join(SRC, 'config.xml'), 'utf8')));
    t('служба: в update.js её нет — приходит только с пакетом', !/service\.js/.test(fs.readFileSync(path.join(SRC, 'update.js'), 'utf8')));
    // запрос к службе
    const bodies = [];
    const ask = (method, p, body, headers) => new Promise(res => {
        const b = body === undefined ? null : Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body));
        const kh = SV._test.key() ? { 'X-Lampa-Key': SV._test.key() } : {};       // ключ доступа — как у страницы (null — без него)
        const r = http.request({ host: '127.0.0.1', port: SVP, agent: false, method, path: p, headers: Object.assign(b ? { 'Content-Length': b.length } : {}, kh, headers || {}) }, x => {
            const parts = []; x.on('data', d => parts.push(d)); x.on('end', () => { const raw = Buffer.concat(parts), s = raw.toString(); bodies.push(s); let j = null; try { j = JSON.parse(s); } catch (e) {} res({ st: x.statusCode, h: x.headers, s, j, raw }); });
        });
        r.on('error', e => res({ st: 0, e })); r.end(b || undefined);
    });
    let r = await ask('GET', '/health');
    t('служба /health: ok, версия, Node, секретов нет, файл секретов в порядке', r.st === 200 && r.j.ok && r.j.v === 5 && r.j.auth === true && r.j.store === 'ok' && /^v\d+/.test(r.j.node) && r.j.has.tg === false && r.j.has.ai.length === 0 && r.h['access-control-allow-origin'] === '*');
    // ключ доступа: в svc.key папки данных (страница читает его как wgt-private/svc.key), без ключа — только /health
    const KEY = SV._test.key();
    t('ключ доступа: 32 байта hex, в svc.key папки данных', /^[0-9a-f]{64}$/.test(KEY) && fs.readFileSync(path.join(dir, 'svc.key'), 'utf8') === KEY);
    r = await ask('GET', '/health', undefined, { 'X-Lampa-Key': '' });
    t('ключ доступа: /health без ключа — только ok, версия и store (ни секретов, ни has, ни launched)', r.st === 200 && r.j.ok && r.j.auth === false && r.j.store === 'ok' && !('has' in r.j) && !('launched' in r.j) && !('node' in r.j));
    t('ключ доступа: без ключа или с чужим — 401 на всё, кроме /health', (await ask('POST', '/secret', { name: 'tg', value: 'x' }, { 'X-Lampa-Key': '' })).st === 401 &&
        (await ask('POST', '/forget', {}, { 'X-Lampa-Key': 'a'.repeat(64) })).st === 401 && (await ask('GET', '/pending', undefined, { 'X-Lampa-Key': KEY.slice(0, 63) + (KEY[63] === 'a' ? 'b' : 'a') })).st === 401 &&
        (await ask('POST', '/tg/sendMessage', 'chat_id=1', { 'X-Lampa-Key': '' })).j.error === 'key');
    r = await ask('POST', '/tg/sendMessage', 'chat_id=1&text=x', { 'Content-Type': 'application/x-www-form-urlencoded' });
    t('служба /tg: токена нет — 503', r.st === 503 && r.j.ok === false);
    r = await ask('POST', '/secret', { name: 'tg', value: ' ' + TOKEN + '\n' });
    t('служба /secret: токен сохранён (пробелы убраны), в ответе его нет', r.st === 200 && r.j.ok && r.j.has.tg === true && r.s.indexOf(TOKEN) < 0);
    t('служба: токен в файле папки данных', JSON.parse(fs.readFileSync(path.join(dir, 'secrets.json'), 'utf8')).tg === TOKEN && !fs.existsSync(path.join(dir, 'secrets.json.tmp')));
    t('служба /secret: чужое имя — 400', (await ask('POST', '/secret', { name: 'bs_tg_token', value: 'x' })).st === 400 && (await ask('POST', '/secret', { name: 'aiu.groq.abc', value: 'x' })).st === 400);
    t('служба /secret: тело больше 16 КБ — 413', (await ask('POST', '/secret', { name: 'tg', value: 'x'.repeat(20000) })).st === 413);
    await ask('POST', '/secret', { name: 'ai.groq', value: KEYS.og }); await ask('POST', '/secret', { name: 'aiu.groq.2', value: KEYS.gg });
    await ask('POST', '/secret', { name: 'ai.gemini', value: KEYS.om }); await ask('POST', '/secret', { name: 'aiu.gemini.-100', value: KEYS.gm });
    r = await ask('GET', '/health');
    t('служба /health: какие ключи есть — без самих ключей', r.j.has.tg && r.j.has.ai.join() === 'groq,gemini' && r.j.has.aiu.groq.join() === '2' && r.j.has.aiu.gemini.join() === '-100' && !secretsAll.some(s => r.s.indexOf(s) >= 0));
    // Telegram
    r = await ask('POST', '/tg/sendMessage', 'chat_id=1&text=%D0%9F%D1%80%D0%B8%D0%B2%D0%B5%D1%82', { 'Content-Type': 'application/x-www-form-urlencoded' });
    let last = seen[seen.length - 1];
    t('служба /tg: POST на bot<токен>/метод, тело как есть', last.u === '/bot' + TOKEN + '/sendMessage' && last.m === 'POST' && last.b === 'chat_id=1&text=%D0%9F%D1%80%D0%B8%D0%B2%D0%B5%D1%82' && /x-www-form-urlencoded/.test(last.h['content-type']));
    t('служба /tg: ответ Telegram как есть, Date — его, виден странице', r.st === 200 && r.j.ok && r.j.result.message_id === 7 && r.h.date === TG_DATE && /Date/.test(r.h['access-control-expose-headers']));
    r = await ask('POST', '/tg/sendMessage', 'x=' + 'a'.repeat(1100 * 1024), { 'Content-Type': 'application/x-www-form-urlencoded' });
    t('служба /tg: тело больше 1 МБ — 413, к Telegram не ушло', r.st === 413 && seen[seen.length - 1] === last);
    const ifs = { wlan0: [{ family: 'IPv4', address: '192.168.1.40', internal: false }], p2p0: [{ family: 'IPv4', address: '192.168.49.1', internal: false }],
        lo: [{ family: 'IPv4', address: '127.0.0.1', internal: true }], eth0: [{ family: 'IPv4', address: '169.254.3.3', internal: false }], tun0: [{ family: 4, address: '10.8.0.2', internal: false }] };
    t('lanIp: адрес Wi-Fi/Ethernet — первым; Wi-Fi Direct (192.168.49/24), 169.254/16 и внутренние — мимо', SV._test.lanIp(ifs) === '192.168.1.40' &&
        SV._test.lanIp({ p2p0: ifs.p2p0, tun0: ifs.tun0 }) === '10.8.0.2' && SV._test.lanIp({ tun0: ifs.tun0, eth1: [{ family: 'IPv4', address: '192.168.0.7', internal: false }] }) === '192.168.0.7' &&
        SV._test.lanIp({ p2p0: ifs.p2p0, eth0: ifs.eth0, lo: ifs.lo }) === '');
    t('ответ на кнопку: обрезка до 200 знаков, без половинки эмодзи', SV._test.cut('a'.repeat(300), 200).length === 200 && SV._test.cut('a'.repeat(199) + '😀', 200) === 'a'.repeat(199) && SV._test.cut('ok', 200) === 'ok');
    const nSeen = seen.length, blocked = [];
    for (const bm of ['setWebhook', 'deleteWebhook', 'logOut', 'close', 'sendDocument', 'getMyCommands', 'Close']) blocked.push((await ask('POST', '/tg/' + bm, 'url=https%3A%2F%2Fevil.example', { 'Content-Type': 'application/x-www-form-urlencoded' })).st);
    t('служба /tg: setWebhook, deleteWebhook, logOut, close и другие не из списка — 403, к Telegram не ушло', blocked.every(x => x === 403) && seen.length === nSeen);
    const usedM = new Set(Array.from(fs.readFileSync(path.join(SRC, 'bstg.js'), 'utf8').matchAll(/\bcall\('([A-Za-z]+)'/g), x => x[1]));
    const svcM = new Set(Array.from(fs.readFileSync(path.join(SRC, 'service', 'service.js'), 'utf8').matchAll(/tgSend\('([A-Za-z]+)'/g), x => x[1]));
    t('служба /tg: список разрешённых — все методы, которые зовёт bstg.js (и сама служба), и ни одного опасного', usedM.size >= 15 && [...usedM, ...svcM].every(x => SV._test.TG_METHODS.indexOf(x) >= 0) &&
        !['setWebhook', 'deleteWebhook', 'logOut', 'close'].some(x => SV._test.TG_METHODS.indexOf(x) >= 0));
    updates = [{ update_id: 5, message: { message_id: 3, chat: { id: 1, type: 'private' }, text: 'abcd-2345-efgh', date: 1 } }];
    const t0 = Date.now();
    r = await ask('POST', '/tg/getUpdates', 'offset=1&timeout=50', { 'Content-Type': 'application/x-www-form-urlencoded' });
    last = seen[seen.length - 1];
    t('служба /tg getUpdates: длинный опрос дожидается ответа, ожидание не больше 35 с', r.st === 200 && r.j.result.length === 1 && Date.now() - t0 >= 250 && last.b === 'offset=1&timeout=35');
    t('служба: код второго ТВ из сообщения запомнен (для /join)', SV._test.codes()['ABCD2345EFGH'] && SV._test.codes()['ABCD2345EFGH'].chat === '1' && Object.keys(SV._test.codes()).length === 1);
    updates = [];
    // ИИ: ключ — в заголовок, человека или владельца
    const aiReq = async (p, q, method, body, h) => { const n = seen.length; const x = await ask(method || 'GET', '/ai/' + p + q, body, h); return { r: x, up: seen.slice(n)[0] }; };
    let a = await aiReq('groq', '/models');
    t('служба /ai Groq: ключ владельца — Authorization: Bearer', a.r.st === 200 && a.up.u === '/groq/models' && a.up.h.authorization === 'Bearer ' + KEYS.og && !a.up.h['x-goog-api-key']);
    a = await aiReq('groq', '/models?chat=2');
    t('служба /ai Groq: ?chat — ключ человека, chat наружу не уходит', a.up.h.authorization === 'Bearer ' + KEYS.gg && a.up.u === '/groq/models');
    a = await aiReq('groq', '/models?chat=3');
    t('служба /ai: у человека своего ключа нет — ключ владельца', a.up.h.authorization === 'Bearer ' + KEYS.og);
    a = await aiReq('gemini', '/models/gemini-2.5-flash:generateContent?chat=-100', 'POST', '{"contents":[]}', { 'Content-Type': 'application/json' });
    t('служба /ai Gemini: x-goog-api-key, путь и тело как есть', a.r.st === 200 && a.up.u === '/gemini/models/gemini-2.5-flash:generateContent' && a.up.h['x-goog-api-key'] === KEYS.gm && !a.up.h.authorization && a.up.b === '{"contents":[]}');
    a = await aiReq('gemini', '/models/?pageSize=200&chat=2');
    t('служба /ai Gemini: параметры адреса — дальше (кроме chat)', a.up.u === '/gemini/models/?pageSize=200' && a.up.h['x-goog-api-key'] === KEYS.om);
    a = await aiReq('openrouter', '/key');
    t('служба /ai: ключа нет — 503, наружу не ходим', a.r.st === 503 && !a.up);
    await ask('POST', '/secret', { name: 'ai.openrouter', value: KEYS.oo });
    a = await aiReq('openrouter', '/chat/completions', 'POST', '{}', { 'Content-Type': 'application/json', 'X-Title': 'Lampa TV' });
    t('служба /ai OpenRouter: Bearer и X-Title', a.up.h.authorization === 'Bearer ' + KEYS.oo && a.up.h['x-title'] === 'Lampa TV');
    r = await ask('GET', '/tgfile/photos/a.jpg');
    t('служба /tgfile: картинка из Telegram байт в байт', r.st === 200 && r.raw.length === 4 && r.raw[3] === 255);
    t('служба: путь с .. — нет', (await ask('GET', '/tgfile/../secrets.json')).st === 404);
    // откуда можно
    t('служба: сайт из браузера (чужой Origin) — 403', (await ask('GET', '/health', undefined, { Origin: 'https://evil.example' })).st === 403 &&
        (await ask('POST', '/secret', { name: 'tg', value: 'x' }, { Origin: 'http://192.168.1.5' })).st === 403);
    t('служба: страница пакета (file://, app://, null с ключом) — можно', (await ask('GET', '/health', undefined, { Origin: 'file://' })).st === 200 && (await ask('GET', '/health', undefined, { Origin: 'null' })).st === 200 &&
        (await ask('GET', '/health', undefined, { Origin: 'app://0SG81L944p.Lampa' })).st === 200);
    t('служба: Origin null без ключа (песочница любого сайта) — 403; предзапрос CORS — можно', (await ask('GET', '/health', undefined, { Origin: 'null', 'X-Lampa-Key': '' })).st === 403 &&
        (await ask('POST', '/forget', {}, { Origin: 'null', 'X-Lampa-Key': '' })).st === 403 && (await ask('OPTIONS', '/forget', undefined, { Origin: 'null', 'X-Lampa-Key': '' })).st === 204);
    t('служба: чужое имя в Host (DNS rebinding) — 403', (await ask('GET', '/health', undefined, { Host: 'evil.example:' + SVP })).st === 403);
    r = await ask('OPTIONS', '/ai/groq/models', undefined, { Origin: 'file://', 'Access-Control-Request-Method': 'POST' });
    t('служба: предзапрос CORS — 204 с разрешениями', r.st === 204 && r.h['access-control-allow-origin'] === '*' && /POST/.test(r.h['access-control-allow-methods']) && /Content-Type/.test(r.h['access-control-allow-headers']) && /X-Lampa-Key/.test(r.h['access-control-allow-headers']));
    // выведенное из токена — как у страницы (bstg.js без службы, токен в localStorage)
    const page = (store, XHR, extra, full) => {
        const ctx = Object.assign({ console: { log() {} }, Date, Math, JSON, String, Object, Array, parseInt, setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {}, XMLHttpRequest: XHR || function () { this.open = () => {}; this.send = () => {}; this.setRequestHeader = () => {}; },
            Uint8Array, ArrayBuffer, btoa: s => Buffer.from(s, 'binary').toString('base64'), atob: s => Buffer.from(s, 'base64').toString('binary'), unescape, escape, encodeURIComponent, decodeURIComponent,
            Lampa: { Noty: { show() {} } }, BS_TEST_HOOKS: true }, extra || {});
        ctx.window = ctx; ctx.crypto = nodeCrypto.webcrypto;
        // full — ключи, которые не записываются (localStorage полон: QuotaExceededError)
        ctx.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { if (full && full.indexOf(k) >= 0) throw new Error('QuotaExceededError'); store[k] = String(v); }, removeItem: k => { delete store[k]; } };
        vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(SRC, 'bstg.js'), 'utf8') + ';this.M=BSTelegram;', ctx);
        return ctx.M;
    };
    const legacy = page({ bs_tg_token: TOKEN, bs_tg_chat: '1', bs_tg_invite_salt: 'abc123' });
    const hex = b => Array.prototype.map.call(b, x => ('0' + x.toString(16)).slice(-2)).join('');
    r = await ask('POST', '/derive', { salt: 'abc123' });
    t('служба /derive: тема и ключ канала, код приглашения — байт в байт как у страницы', r.st === 200 && r.j.topic === legacy._busTopic() && r.j.key === hex(legacy._busKey()) && r.j.invite === legacy._inviteCode() && r.s.indexOf(TOKEN) < 0);
    t('служба /derive: соль не та — 400', (await ask('POST', '/derive', { salt: 'A-B' })).st === 400);
    // /join: только код, пришедший боту из этого чата
    t('служба /join: код не приходил — 403', (await ask('POST', '/join', { code: 'K2M3N4P5Q6R7', chat: '1' })).st === 403);
    t('служба /join: прежний код из 8 цифр — 403', (await ask('POST', '/join', { code: '12345678', chat: '1' })).st === 403);
    t('служба /join: код пришёл из другого чата — 403', (await ask('POST', '/join', { code: 'ABCD2345EFGH', chat: '2' })).st === 403 && !ntfy.length);
    t('служба: тема и ключ кода — байт в байт как у страницы (PBKDF2)', SV._test.joinKeys('ABCD2345EFGH').topic === legacy._joinTopic('ABCD2345EFGH') &&
        SV._test.joinKeys('ABCD2345EFGH').key.toString('hex') === hex(legacy._joinKeys('ABCD2345EFGH').key) && SV._test.joinFrom('abcd 2345-efgh') === 'ABCD2345EFGH' && SV._test.joinFrom('1234 5678') === '');
    r = await ask('POST', '/join', { code: 'abcd-2345-efgh', chat: '1', ts: 5 });
    const jm = ntfy[0] && legacy._joinMsg(JSON.stringify({ event: 'message', id: 'n1', message: ntfy[0].b }), { code: 'ABCD2345EFGH' });
    t('служба /join: в тему нового ТВ — токен и чат, зашифровано кодом (страница расшифровывает)', r.st === 200 && r.j.ok && ntfy.length === 1 && ntfy[0].u === '/ntfy/' + legacy._joinTopic('ABCD2345EFGH') &&
        jm && jm.token === TOKEN && jm.chat === '1' && ntfy[0].b.indexOf(TOKEN) < 0 && r.s.indexOf(TOKEN) < 0);
    t('служба /join: код — на одно подключение', (await ask('POST', '/join', { code: 'ABCD2345EFGH', chat: '1' })).st === 403);
    {
        // 6 цифр (v4): X25519 службы = страницы, подключение службы открывает новый ТВ (страница)
        const sk = legacy._crypt.rnd(32), pk = legacy._crypt.x25519(sk, legacy._join4.BASE9), pkB = legacy._crypt.b64(pk);
        t('служба: X25519 и тема 6 цифр — байт в байт как у страницы', hex(SV._test.x25519(Buffer.from(sk), legacy._join4.BASE9)) === hex(pk) && SV._test.join4Topic('481527') === legacy._join4.topic('481527') &&
            SV._test.joinFrom('481 527') === '481527' && legacy._joinFrom('481-527') === '481527' && legacy._joinFrom('48152') === '' && legacy._joinFrom('4815270') === '');
        const hl = [JSON.stringify({ event: 'message', id: 'a', message: JSON.stringify({ t: 'hi4', pk: pkB }) }), JSON.stringify({ event: 'message', id: 'b', message: JSON.stringify({ t: 'hi4', pk: 'bad' }) })].join('\n');
        t('служба: ключи из темы — как у страницы (плохие мимо)', SV._test.join4Hellos([hl]).join() === pkB && legacy._join4.hellos([hl]).join() === pkB);
        const bx = SV._test.join4Box('481527', pkB, JSON.stringify({ t: 'join', token: TOKEN, chat: '1' }));
        t('служба: подключение по 6 цифрам открывает только новый ТВ', JSON.parse(legacy._join4.open({ code: '481527', sk, pk }, bx)).token === TOKEN && JSON.stringify(bx).indexOf(TOKEN) < 0);
        SV._test.codes()['481527'] = { chat: '1', at: 9e15 };               // как будто цифры пришли боту из чата 1
        const n0 = ntfy.length;
        r = await ask('POST', '/join', { code: '481 527', chat: '1' });
        t('служба /join: 6 цифр, а ТВ с таким кодом в теме нет — 404, ничего не опубликовано', r.st === 404 && ntfy.length === n0);
    }
    // Node 4–6 (старые ТВ): url.URL нет — разбор через url.parse, всё то же
    const urlMod = require('url'), URLsaved = urlMod.URL;
    urlMod.URL = undefined; process.noDeprecation = true;           // url.parse в новом Node ругается — здесь так и надо
    try {
        a = await aiReq('groq', '/models?chat=2&x=1');
        t('служба на старом Node (url.parse): ?chat — ключ человека, остальное — дальше', a.up && a.up.h.authorization === 'Bearer ' + KEYS.gg && a.up.u === '/groq/models?x=1');
        r = await ask('POST', '/tg/sendMessage', 'chat_id=1', { 'Content-Type': 'application/x-www-form-urlencoded' });
        t('служба на старом Node (url.parse): /tg работает', r.st === 200 && seen[seen.length - 1].u === '/bot' + TOKEN + '/sendMessage');
    } finally { urlMod.URL = URLsaved; }
    // перезапуск: секреты из файла
    await new Promise(r2 => SV._test.stop(r2)); SV._test.config(svcCfg); await new Promise(r2 => SV._test.start(r2));
    r = await ask('GET', '/health');
    t('служба: после перезапуска секреты на месте (файл)', r.j.has.tg && r.j.has.ai.length === 3);
    t('служба: ни один ответ не содержит секрета', !bodies.some(b => secretsAll.some(s => b.indexOf(s) >= 0)));
    r = await ask('POST', '/forget', {});
    t('служба /forget: всё стёрто, и в файле', r.st === 200 && !r.j.has.tg && !r.j.has.ai.length && Object.keys(r.j.has.aiu).length === 0 && !secretsAll.some(s => fs.readFileSync(path.join(dir, 'secrets.json'), 'utf8').indexOf(s) >= 0));

    /* bstg.js: XMLHttpRequest поверх настоящего HTTP — 127.0.0.1:8897 ведёт в тестовую службу, внешние адреса — в свои */
    const MAP = [['http://127.0.0.1:8897', 'http://127.0.0.1:' + SVP], ['https://api.telegram.org/', UPB + '/'], ['https://ntfy.sh/', UPB + '/ntfy/'],
        ['https://api.groq.com/openai/v1/', UPB + '/groq/'], ['https://generativelanguage.googleapis.com/v1beta/', UPB + '/gemini/'], ['https://openrouter.ai/api/v1/', UPB + '/or/']];
    function mkXHR(opt) {
        opt = opt || {};
        return function X() {
            const x = this; x.h = {};
            x.open = (m, u) => { x.m = m; x.url = u; };
            x.setRequestHeader = (k, v) => { x.h[k] = v; };
            x.getResponseHeader = k => (x.rh && x.rh[String(k).toLowerCase()]) || null;
            x.abort = () => { if (x.req) x.req.destroy(); };
            x.send = b => {
                (opt.log || []).push(x);
                let u = x.url; MAP.forEach(p => { if (u.indexOf(p[0]) === 0) u = p[1] + u.slice(p[0].length); });
                if (opt.svcDown && /^http:\/\/127\.0\.0\.1:8897/.test(x.url)) return setImmediate(() => x.onerror && x.onerror());
                if (/^https?:\/\/127\.0\.0\.1/.test(x.url) === false && u === x.url) return setImmediate(() => x.onerror && x.onerror());   // наружу — нельзя
                const body = b === null || b === undefined ? null : Buffer.from(String(b));
                const q = new URL(u);
                x.req = http.request({ host: q.hostname, port: q.port, agent: false, path: q.pathname + q.search, method: x.m, headers: Object.assign(body ? { 'Content-Length': body.length } : {}, x.h) }, res => {
                    const parts = []; res.on('data', d => parts.push(d)); res.on('end', () => {
                        const raw = Buffer.concat(parts);
                        x.status = res.statusCode; x.rh = res.headers; x.responseText = raw.toString();
                        x.response = x.responseType === 'arraybuffer' ? raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length) : x.responseText;
                        if (x.onload) x.onload();
                    });
                });
                x.req.on('error', () => { if (x.onerror) x.onerror(); });
                x.req.end(body || undefined);
            };
        };
    }
    const launches = [];
    const tizenFake = { application: { getCurrentApplication: () => ({ appInfo: { packageId: '0SG81L944p', version: '2.1.0' } }) },
        launchAppControl: (ac, id, ok) => { launches.push([ac.operation, id]); if (ok) ok(); } };
    tizenFake.ApplicationControl = function (op) { this.operation = op; };
    const lampaMem = { bs_tg_token: TOKEN };   // Lampa.Storage держит прочитанное в памяти (readed)
    // tizen.filesystem: 'wgt-private' — папка данных службы (keyDir); старый API — resolve + readAsText
    let keyDir = dir;
    const fsFake = { resolve: (p, ok, err) => { const f = path.join(keyDir, String(p).replace(/^wgt-private\//, '')); if (!/^wgt-private\//.test(p) || !fs.existsSync(f)) return setImmediate(() => err && err(new Error('NotFoundError')));
        setImmediate(() => ok({ readAsText: (cb, eb) => setImmediate(() => cb(fs.readFileSync(f, 'utf8'))) })); } };
    const tz = { tizen: { application: Object.assign(tizenFake.application, { launchAppControl: tizenFake.launchAppControl }), ApplicationControl: tizenFake.ApplicationControl, filesystem: fsFake },
        Lampa: { Storage: { set: (k, v) => { lampaMem[k] = v; }, get: k => lampaMem[k] || '' } } };
    // перенос: всё из localStorage — в службу, у страницы — только метки
    const store = { bs_tg_token: TOKEN, bs_tg_chat: '1', bs_tg_invite_salt: 'abc123', bs_tg_users: JSON.stringify({ 2: { name: 'Аня', at: 1, want: [], subs: [] } }),
        bs_ai_groq: KEYS.og, bs_ai_groq_u: JSON.stringify({ 2: KEYS.gg }), bs_gemini_key: KEYS.om, bs_gemini_keys: JSON.stringify({ 2: KEYS.gm }), bs_tv_id: 'tvA' };
    const xlog = [];
    const P = page(store, mkXHR({ log: xlog }), tz);
    const before = { topic: P._busTopic(), key: hex(P._busKey()), inv: P._inviteCode() };
    P._svcStart();
    const moved = await until(() => store.bs_tg_svc === '1' && !('bs_tg_token' in store) && !store.bs_ai_groq && !store.bs_gemini_key && store.bs_ai_groq_u === '{}' && store.bs_gemini_keys === '{}');
    t('перенос: служба запущена через launchAppControl (operation/service, 0SG81L944p.LampaService)', launches.length >= 1 && launches[0][0] === 'http://tizen.org/appcontrol/operation/service' && launches[0][1] === '0SG81L944p.LampaService');
    t('перенос: токен и ключи ушли в службу, в localStorage — только метки', moved && !secretsAll.some(s => JSON.stringify(store).indexOf(s) >= 0));
    {   // служба — только когда бот настроен (2.3.74): без токена и ключей её не поднимаем; подключили — поднимаем сразу
        const P0 = page({}, mkXHR({}), tz), PK = page({ bs_ai_groq: KEYS.og }, mkXHR({}), tz), PM = page({ bs_tg_svc: '1' }, mkXHR({}), tz);
        t('служба: без бота не нужна, с ключом ИИ или меткой службы — нужна', P0._svcWanted() === false && PK._svcWanted() === true && PM._svcWanted() === true);
        const n0 = launches.length;
        P0._svc.deferred = true; P0._svcMove();
        t('служба: отложена — первый перенос (подключили бота) её запускает', launches.length === n0 + 1 && P0._svc.deferred === false);
    }
    t('перенос: копия токена в памяти Lampa.Storage тоже стёрта', lampaMem.bs_tg_token === '');
    r = await ask('GET', '/health');
    t('перенос: в службе — токен и все ключи (владельца и человека)', r.j.has.tg && r.j.has.ai.join() === 'groq,gemini' && r.j.has.aiu.groq.join() === '2' && r.j.has.aiu.gemini.join() === '2');
    const marks = JSON.parse(store.bs_ai_svc || '{}');
    t('перенос: метки ключей — FNV и 4 последних знака (кэши моделей не сбрасываются)', marks.groq.h === legacy._fnv(KEYS.og, 2166136261) && marks.groq.l === KEYS.og.slice(-4) && marks['gemini.2'].l === KEYS.gm.slice(-4));
    t('перенос: тема и ключ канала, код приглашения — те же, что от токена', P._busTopic() === before.topic && hex(P._busKey()) === before.key && P._inviteCode() === before.inv);
    // Telegram через службу: тело то же, часы — Telegram
    tgBody = null;
    let okm = null;
    P._call('sendMessage', { chat_id: '1', text: 'Привет' }, m => { okm = m; });
    await until(() => okm);
    t('через службу: sendMessage дошёл до Telegram с токеном службы, ответ разобран', okm && okm.message_id === 7 && tgBody === 'chat_id=1&text=' + encodeURIComponent('Привет') &&
        xlog.some(x => x.url === 'http://127.0.0.1:8897/tg/sendMessage'));
    t('через службу: часы — по Date от Telegram', Math.abs(P._serverNow() - Date.parse(TG_DATE)) < 5000);
    // ИИ через службу: гостю — его ключ, владельцу — свой
    const aiSeen = () => seen.filter(s => /^\/(groq|gemini|or)\//.test(s.u));
    let n0 = aiSeen().length, got = null;
    P._as('2', () => P._aiRun([{ text: 'x' }], (j, who) => { got = who; }, why => { got = 'fail ' + why; }));
    await until(() => got);
    let ai2 = aiSeen().slice(n0);
    t('через службу: ИИ человека — его ключ Groq (служба подставила), ключа в странице нет', /^Groq/.test(got) && ai2.length >= 1 && ai2.every(s => s.h.authorization === 'Bearer ' + KEYS.gg) &&
        xlog.some(x => /^http:\/\/127\.0\.0\.1:8897\/ai\/groq\/chat\/completions\?chat=2$/.test(x.url) && !x.h.Authorization));
    n0 = aiSeen().length; got = null;
    P._as('1', () => P._aiRun([{ text: 'x' }], (j, who) => { got = who; }, why => { got = 'fail ' + why; }));
    await until(() => got);
    t('через службу: ИИ владельца — ключ владельца', /^Groq/.test(got) && aiSeen().slice(n0).every(s => s.h.authorization === 'Bearer ' + KEYS.og));
    n0 = aiSeen().length; got = null;
    P._as('2', () => P._geminiRun([{ text: 'x' }], (j, id) => { got = id; }, why => { got = 'fail ' + why; }));
    await until(() => got);
    ai2 = aiSeen().slice(n0);
    t('через службу: Gemini человека — его ключ во всех запросах (список моделей и ответ)', got === 'gemini-2.5-flash' && ai2.length === 2 && ai2.every(s => s.h['x-goog-api-key'] === KEYS.gm));
    // ещё один ТВ: код пришёл из чата владельца — служба отправила токен в тему нового ТВ
    updates = [{ update_id: 9, message: { message_id: 4, chat: { id: 1, type: 'private' }, text: 'Z9Y8-X7W6-V5U4', date: Math.floor(Date.now() / 1000) } }];
    let ups = null; P._call('getUpdates', { offset: 1, timeout: 0 }, u => { ups = u; }); await until(() => ups); updates = [];
    ntfy.length = 0;
    P._handle(ups[0]);
    await until(() => ntfy.length);
    const jm2 = ntfy[0] && legacy._joinMsg(JSON.stringify({ event: 'message', id: 'n2', message: ntfy[0].b }), { code: 'Z9Y8X7W6V5U4' });
    t('через службу: «ещё один ТВ» — токен в тему нового ТВ отправила служба, страница его не видела', jm2 && jm2.token === TOKEN && jm2.chat === '1' && xlog.some(x => x.url === 'http://127.0.0.1:8897/join'));
    // удалить ключ в боте — и в службе
    P._as('1', () => P._setAiKey('groq', ''));
    await until(() => false, 300);
    r = await ask('GET', '/health');
    t('удалить ключ: метка снята, в службе ключа нет', !JSON.parse(store.bs_ai_svc).groq && r.j.has.ai.join() === 'gemini');
    // новый ключ при работающей службе — сразу в неё
    P._as('2', () => P._setAiKey('openrouter', KEYS.oo));
    await until(() => store.bs_ai_openrouter_u === '{}');
    r = await ask('GET', '/health');
    t('новый ключ: ушёл в службу, в localStorage его нет', store.bs_ai_openrouter_u === '{}' && r.j.has.aiu.openrouter.join() === '2' && JSON.parse(store.bs_ai_svc)['openrouter.2'].l === KEYS.oo.slice(-4));
    // служба потеряла токен (файл пропал) — метка снята, бот честно «не подключён»
    await ask('POST', '/secret', { name: 'tg', value: '' });
    P._svcCheck(); await until(() => !('bs_tg_svc' in store));
    t('служба без токена: метка снята', !('bs_tg_svc' in store) && P._busTopic() === '');
    // ... и на ТВ — понятное сообщение, а не молчаливое «не подключено» (один раз: метки больше нет)
    const notes = []; tz.Lampa.Noty = { show: x => notes.push(x) };
    store.bs_tg_svc = '1'; P._svcCheck(); await until(() => !('bs_tg_svc' in store));
    P._svcCheck(); await sleep(300);
    t('служба потеряла токен: на ТВ — «служба потеряла подключение — подключите бота заново», один раз', notes.filter(x => /служба потеряла подключение — подключите бота заново/.test(x)).length === 1);
    delete tz.Lampa.Noty;
    // ключ ИИ в службе, а у страницы метки нет (localStorage почистили) — служба его не теряет
    await ask('POST', '/secret', { name: 'ai.groq', value: KEYS.og });
    P._svcCheck(); await sleep(400);
    r = await ask('GET', '/health');
    t('svcSync: ключ в службе без метки у страницы — не стёрт (удаляем только по явной пометке)', r.j.has.ai.indexOf('groq') >= 0 && !('bs_ai_forget' in store));
    // удалили ключ, пока служба не отвечала: пометка bs_ai_forget — сотрём в службе, когда ответит
    const optF = { svcDown: true }, stF = { bs_tg_chat: '1', bs_ai_svc: JSON.stringify({ groq: { h: 'aaaabbbb', l: 'mnop' } }) };
    const PF = page(stF, mkXHR(optF), tz);
    PF._svcKey(SV._test.key()); PF._svc.wakeAt = Date.now();
    PF._as('1', () => PF._setAiKey('groq', ''));
    t('удалить ключ ИИ, служба не ответила: метка снята, «стереть в службе» запомнено (bs_ai_forget)', !JSON.parse(stF.bs_ai_svc || '{}').groq && JSON.parse(stF.bs_ai_forget || '[]').join() === 'groq');
    optF.svcDown = false; PF._svcCheck();
    await until(() => !('bs_ai_forget' in stF), 3000);
    r = await ask('GET', '/health');
    t('служба ответила — ключ стёрт и в ней, пометка снята', r.j.has.ai.indexOf('groq') < 0 && !('bs_ai_forget' in stF));
    // задали ключ снова раньше, чем служба ответила, — прежнее «удалить» не применяется
    stF.bs_ai_forget = JSON.stringify(['gemini']); stF.bs_gemini_key = KEYS.om;
    PF._svcSync({ tg: false, ai: ['gemini'], aiu: {} });
    t('svcSync: ключ задан снова — пометка «удалить» снята, в службе не стираем', !('bs_ai_forget' in stF));

    // старый пакет без службы: launchAppControl — NotFoundError — больше не ищем (раньше пробовали вечно)
    const lA = [], tzA = { tizen: { application: { getCurrentApplication: tizenFake.application.getCurrentApplication,
        launchAppControl: (ac, id, ok, err) => { lA.push(id); setImmediate(() => err && err({ name: 'NotFoundError', message: 'app not found' })); } },
        ApplicationControl: tizenFake.ApplicationControl, filesystem: fsFake }, Lampa: tz.Lampa };
    const xA = [], PA0 = page({ bs_tg_token: TOKEN, bs_tg_chat: '1' }, mkXHR({ svcDown: true, log: xA }), tzA);
    PA0._svcStart(); await until(() => PA0._svc.absent && !PA0._svc.probing, 3000);
    const nA = xA.length;
    PA0._svcCheck(); PA0._svcStart(); PA0._svc.wakeAt = 0; PA0._svcSeen(0, null); await sleep(200);
    t('службы в пакете нет (NotFoundError при запуске) — больше не запускаем и не проверяем', PA0._svc.absent && lA.length === 1 && xA.length === nA && !PA0._svc.probing);

    // заглушка «слишком большое» из очереди службы: подключённому — «пришлите ещё раз» (свежее), давнее и чужим — молча
    const bigSent = [];
    function XBig() { this.open = (m, u) => { this.u = u; }; this.setRequestHeader = () => {}; this.send = b => bigSent.push({ u: this.u, b: decodeURIComponent(String(b || '')) }); }
    const PBig = page({ bs_tg_token: TOKEN, bs_tg_chat: '1', bs_tg_offset: '1' }, XBig);
    const nowSec = Math.floor(Date.now() / 1000);
    PBig._takeUpdate({ update_id: 7, _big: { chat: '1', date: nowSec - 60 }, _q: { at: Date.now() - 60000, tv: 0 } }, {});
    PBig._takeUpdate({ update_id: 8, _big: { chat: '1', date: nowSec - 7 * 3600 }, _q: { at: Date.now() - 7 * 3600000, tv: 0 } }, {});
    PBig._takeUpdate({ update_id: 9, _big: { chat: '555', date: nowSec }, _q: { at: Date.now(), tv: 0 } }, {});
    t('заглушка «слишком большое»: подключённому — «пришлите ещё раз», давнее и чужим — молча', bigSent.length === 1 && /\/sendMessage$/.test(bigSent[0].u) && /chat_id=1&/.test(bigSent[0].b) &&
        /слишком большим/.test(bigSent[0].b) && PBig._serverNow() > 0);

    // разбор апдейта упал: номер не уходит за него (следующий опрос отдаст его ещё раз), упал и повтор — пропускаем
    {
        const stT = { bs_tg_token: TOKEN, bs_tg_chat: '1', bs_tg_offset: '20' };
        const PT = page(stT, XBig);
        let throws = 0;
        const bad = n => { const m = { message_id: 1, text: 'x' }; Object.defineProperty(m, 'chat', { get() { throws++; throw new Error('плохой апдейт'); } }); return { update_id: n, message: m }; };
        const r1 = PT._takeUpdate(bad(20), {});
        t('разбор упал: апдейт не подтверждён (номер на нём), остальное из пачки — следующим опросом', r1 === false && stT.bs_tg_offset === '20' && throws === 1);
        const r2 = PT._takeUpdate(bad(20), {});
        t('упал и при повторе — пропущен (номер за ним), бот не застревает на одном апдейте', r2 === true && stT.bs_tg_offset === '21' && throws === 2);
        const r3 = PT._takeUpdate({ update_id: 21, message: { message_id: 2, chat: { id: 555 }, text: 'hi' } }, {});
        t('следующий обычный апдейт разобран, номер за ним', r3 === true && stT.bs_tg_offset === '22');
        t('из очереди, уже разобранный, — молча мимо (true)', PT._takeUpdate({ update_id: 5, _q: { at: Date.now(), tv: 0 } }, {}) === true && stT.bs_tg_offset === '22');
    }

    // без службы (старый пакет, браузер): всё как раньше, в localStorage
    const st2 = { bs_tg_token: TOKEN, bs_tg_chat: '1', bs_ai_groq: KEYS.og };
    const xl2 = [];
    const P2 = page(st2, mkXHR({ log: xl2, svcDown: true }), { setTimeout: (f) => setImmediate(f) });
    P2._svcStart();
    await until(() => !P2._svc.probing);
    t('без службы: не Tizen — запуск молча не удался, /health не ответил — секреты на месте', !P2._svc.up && st2.bs_tg_token === TOKEN && st2.bs_ai_groq === KEYS.og && !st2.bs_tg_svc && xl2.filter(x => /\/health$/.test(x.url)).length === 6);
    okm = null; P2._call('sendMessage', { chat_id: '1', text: 'x' }, m => { okm = m; });
    await until(() => okm);
    t('без службы: Telegram — напрямую с токеном, как раньше', okm && okm.message_id === 7 && xl2.some(x => x.url === 'https://api.telegram.org/bot' + TOKEN + '/sendMessage'));
    // служба была и пропала: метка есть, секрета нет — ничего не стираем, запускаем службу снова
    const st3 = { bs_tg_svc: '1', bs_tg_chat: '1', bs_ai_svc: JSON.stringify({ groq: { h: 'aaaabbbb', l: 'mnop' } }) };
    launches.length = 0;
    let er = null;
    const P3 = page(st3, mkXHR({ svcDown: true }), Object.assign({ setTimeout: (f) => setImmediate(f) }, tz));
    P3._call('sendMessage', { chat_id: '1', text: 'x' }, null, e => { er = e; });
    await until(() => er && !P3._svc.probing);
    t('служба пропала: ошибка честная, служба запускается снова, метки на месте', /служба/.test(er) && launches.length === 1 && st3.bs_tg_svc === '1' && JSON.parse(st3.bs_ai_svc).groq.l === 'mnop');
    t('служба пропала: ключ ИИ по метке — к службе, не наружу и без ключа', (s => s && s.k === '' && s.l === 'mnop')(P3._aiSlot('groq')));

    /* ---- файл секретов не теряем: fsync и копия, не прочитался — не «секретов нет», в /tmp не храним ---- */
    const sf = n => path.join(dir, n);
    const restart = async c => { await new Promise(r2 => SV._test.stop(r2)); SV._test.config(c || svcCfg); await new Promise(r2 => SV._test.start(r2)); };
    const fsyncSaved = fs.fsyncSync, fsyncs = [];
    fs.fsyncSync = fd => { fsyncs.push(fd); return fsyncSaved(fd); };
    try { r = await ask('POST', '/secret', { name: 'tg', value: TOKEN }); } finally { fs.fsyncSync = fsyncSaved; }
    t('секреты: запись — fsync до rename, копия secrets.bak — та же', r.st === 200 && fsyncs.length >= 2 && fs.readFileSync(sf('secrets.bak'), 'utf8') === fs.readFileSync(sf('secrets.json'), 'utf8') &&
        JSON.parse(fs.readFileSync(sf('secrets.bak'), 'utf8')).tg === TOKEN && !fs.existsSync(sf('secrets.json.tmp')) && !fs.existsSync(sf('secrets.bak.tmp')));
    fs.writeFileSync(sf('secrets.json'), '{"tg":"12');
    await restart();
    r = await ask('GET', '/health');
    t('секреты: secrets.json испорчен (оборвалась запись) — служба взяла копию', r.j.store === 'ok' && r.j.has.tg === true);
    fs.writeFileSync(sf('secrets.json'), ''); fs.writeFileSync(sf('secrets.bak'), 'xx');
    await restart();
    r = await ask('GET', '/health');
    const r503 = await ask('POST', '/secret', { name: 'ai.groq', value: KEYS.og });
    t('секреты: файл и копия не прочитались — store «unreadable», а не «секретов нет»', r.j.store === 'unreadable' && r.j.has.tg === false);
    t('секреты: не прочитались — запись запрещена (503), файл с токеном не затёрт', r503.st === 503 && r503.j.error === 'unreadable' && fs.readFileSync(sf('secrets.json'), 'utf8') === '' && fs.readFileSync(sf('secrets.bak'), 'utf8') === 'xx');
    // страница: служба не прочитала файл — метки и ключи у страницы не трогаем (ключ читается новым API — openFile)
    const tzOpen = Object.assign({}, tz, { tizen: Object.assign({}, tz.tizen, { filesystem: {
        openFile: (p2, mode) => { const f = path.join(keyDir, String(p2).replace(/^wgt-private\//, '')); if (mode !== 'r' || !fs.existsSync(f)) throw new Error('NotFoundError'); return { readString: () => fs.readFileSync(f, 'utf8'), close() {} }; },
        resolve: () => { throw new Error('старый API не нужен'); } } }) });
    const st4 = { bs_tg_svc: '1', bs_tg_chat: '', bs_ai_svc: JSON.stringify({ groq: { h: 'aaaabbbb', l: 'mnop' } }), bs_ai_openrouter: KEYS.oo };
    const P4 = page(st4, mkXHR(), tzOpen);
    P4._svcStart();
    await until(() => P4._svc.up);
    await sleep(300);
    t('страница: store «unreadable» — метки на месте, ключ из localStorage не переносится и не стирается', P4._svc.up && P4._svc.store === 'unreadable' && st4.bs_tg_svc === '1' &&
        JSON.parse(st4.bs_ai_svc).groq.l === 'mnop' && st4.bs_ai_openrouter === KEYS.oo);
    t('ключ доступа: страница прочитала его через tizen.filesystem (openFile, wgt-private/svc.key)', P4._svcKey() === SV._test.key());
    t('ключ доступа: в выставленном наружу BSTelegram его нет (_svc без key; _svcKey — только с BS_TEST_HOOKS)', P4._svc.key === undefined && JSON.stringify(P4._svc).indexOf(SV._test.key()) < 0 &&
        page({}, null, { BS_TEST_HOOKS: false })._svcKey() === undefined);
    // ошибка чтения — не «файла нет» (EACCES, EIO; здесь — EISDIR): тоже «unreadable»
    fs.unlinkSync(sf('secrets.json')); fs.mkdirSync(sf('secrets.json')); fs.unlinkSync(sf('secrets.bak'));
    await restart();
    r = await ask('GET', '/health');
    t('секреты: ошибка чтения (не ENOENT) — тоже «unreadable»', r.j.store === 'unreadable');
    fs.rmdirSync(sf('secrets.json'));
    r = await ask('POST', '/forget', {});
    t('/forget при «unreadable»: стёрто поверх, файл снова в порядке', r.st === 200 && r.j.store === 'ok' && JSON.parse(fs.readFileSync(sf('secrets.json'), 'utf8')).tg === '');
    // папки данных нет — в /tmp не храним (и ключ доступа туда не пишем)
    const keyWas = fs.readFileSync(sf('svc.key'), 'utf8');
    await restart(Object.assign({}, svcCfg, { dir: path.join(dir, 'no', 'such'), tmp: dir }));
    r = await ask('GET', '/health');
    let r507 = await ask('POST', '/secret', { name: 'tg', value: TOKEN });
    t('секреты: папки данных нет, писать можно только в /tmp — store «tmp», /secret — 507, в /tmp ничего', r.j.store === 'tmp' && r507.st === 507 && r507.j.error === 'nodir' &&
        fs.readFileSync(sf('secrets.json'), 'utf8').indexOf(TOKEN) < 0 && fs.readFileSync(sf('svc.key'), 'utf8') === keyWas && SV._test.key() !== keyWas);
    await restart(Object.assign({}, svcCfg, { dir: path.join(dir, 'no', 'such'), tmp: path.join(dir, 'nope') }));
    r = await ask('GET', '/health');
    r507 = await ask('POST', '/secret', { name: 'tg', value: TOKEN });
    t('секреты: писать некуда — store «none», /secret — 507', r.j.store === 'none' && r507.st === 507);
    // ключ доступа не прочитался (папки нет — svc.key не записан; старая страница; не тот путь) — служба для страницы «нет»
    const st5 = { bs_tg_token: TOKEN, bs_tg_chat: '1', bs_ai_groq: KEYS.og };
    keyDir = path.join(dir, 'no', 'such');
    const P5 = page(st5, mkXHR(), Object.assign({ setTimeout: (f) => setImmediate(f) }, tz));
    P5._svcStart();
    await until(() => !P5._svc.probing);
    t('ключ доступа не прочитался — служба для страницы «нет»: токен и ключ в localStorage, как раньше', !P5._svc.up && st5.bs_tg_token === TOKEN && st5.bs_ai_groq === KEYS.og && !st5.bs_tg_svc);
    keyDir = dir;
    await restart();
    // localStorage полон: метка не записалась — секрет остаётся у страницы
    const st6 = { bs_tg_token: TOKEN, bs_tg_chat: '', bs_ai_groq: KEYS.og };
    const P6 = page(st6, mkXHR(), tz, ['bs_tg_svc', 'bs_ai_svc']);
    P6._svcStart();
    await until(() => P6._svc.up);
    await sleep(500);
    r = await ask('GET', '/health');
    t('localStorage полон: метка не записалась — токен и ключ остаются у страницы (копия — в службе)', st6.bs_tg_token === TOKEN && st6.bs_ai_groq === KEYS.og && !st6.bs_tg_svc && !st6.bs_ai_svc &&
        r.j.has.tg && r.j.has.ai.indexOf('groq') >= 0);
    // служба стартовала позже проб: первый удачный запрос к ней — она «есть»
    const opt7 = { svcDown: true }, st7 = { bs_tg_svc: '1', bs_tg_chat: '' };
    const P7 = page(st7, mkXHR(opt7), tz);
    P7._svcKey(SV._test.key());                                     // ключ прочитан, а служба ещё не отвечает (6 проб прошли)
    P7._svc.wakeAt = Date.now();                                    // и пробовали только что: снова запускать — не сейчас
    let e7 = null; P7._call('getMe', {}, null, e => { e7 = e; });
    await until(() => e7);
    opt7.svcDown = false;
    let ok7 = null; P7._call('getMe', {}, m => { ok7 = m; });
    await until(() => ok7 && P7._svc.up);
    t('служба ответила позже 6 проб: первый же удачный запрос — служба «есть» (svcOn), store из /health', !!e7 && !!ok7 && P7._svc.up && P7._svc.store === 'ok' && !P7._svc.probing);
    // «Отключить Telegram»: спросить; передумали — ничего; подтвердили — стереть у себя и в службе
    await ask('POST', '/secret', { name: 'ai.groq', value: KEYS.og }); await ask('POST', '/secret', { name: 'aiu.gemini.2', value: KEYS.gm });
    const sel = [], lampa8 = Object.assign({}, tz.Lampa, { Select: { show: o => sel.push(o) }, Controller: { enabled: () => ({ name: 'settings_component' }), toggle() {} }, Noty: { show() {} } });
    const st8 = { bs_tg_svc: '1', bs_tg_chat: '', bs_ai_svc: JSON.stringify({ groq: { h: legacy._fnv(KEYS.og, 2166136261), l: KEYS.og.slice(-4) }, 'gemini.2': { h: legacy._fnv(KEYS.gm, 2166136261), l: KEYS.gm.slice(-4) } }),
        bs_ai_openrouter_u: JSON.stringify({ 3: KEYS.oo }), bs_tg_offset: '5', bs_tg_tvs: '{}', bs_tg_users: JSON.stringify({ 7: { name: 'Гость' } }), bs_tg_owner: 'Владелец',
        bs_tg_bot: 'old_bot', bs_tg_lang: '{"7":"en"}', bs_tg_lang_at: '{"7":1}', bs_tg_invite_salt: 'abc', bs_tg_muted: '[1]', bs_tg_later: '[]', bs_tg_today: '[]', bs_tg_told: '[]' };
    const P8 = page(st8, mkXHR(), Object.assign({}, tz, { Lampa: lampa8 }));
    P8._svcStart();
    await until(() => P8._svc.up && P8._svc.d && st8.bs_ai_openrouter_u === '{}');
    st8.bs_tg_chat = '1';
    P8._tgOffAsk();
    t('«Отключить Telegram»: сначала вопрос — «Отключить» / «Отмена»', sel.length === 1 && sel[0].items.length === 2 && sel[0].items[0].title === 'Отключить' && sel[0].items[1].title === 'Отмена' &&
        /список подключённых людей/.test(sel[0].items[0].subtitle));
    sel[0].onSelect(sel[0].items[1]);
    await sleep(200);
    r = await ask('GET', '/health');
    t('«Отмена» — ничего не стёрто', st8.bs_tg_svc === '1' && st8.bs_tg_chat === '1' && r.j.has.tg);
    P8._tgOffAsk(); sel[1].onSelect(sel[1].items[0]);
    await until(() => !('bs_tg_chat' in st8));
    await sleep(100);
    r = await ask('GET', '/health');
    t('«Отключить»: в службе пусто; у страницы — ни токена, ни чата, ни меток, ни ключей (свои и гостей)', !r.j.has.tg && !r.j.has.ai.length && !Object.keys(r.j.has.aiu).length &&
        ['bs_tg_token', 'bs_tg_chat', 'bs_tg_svc', 'bs_ai_svc', 'bs_ai_openrouter_u', 'bs_tg_offset', 'bs_tg_tvs'].every(k => !(k in st8)) && !st8.bs_tg_forget && !P8._svc.d && P8._busTopic() === '');
    t('«Отключить»: стёрты и люди этого бота (гости, имя владельца, языки, приглашение, отложенное)',
        ['bs_tg_users', 'bs_tg_owner', 'bs_tg_bot', 'bs_tg_lang', 'bs_tg_lang_at', 'bs_tg_invite_salt', 'bs_tg_muted', 'bs_tg_later', 'bs_tg_today', 'bs_tg_told'].every(k => !(k in st8)));
    t('«Отключить»: службе — «главный не я» (/alive), опрашивать бота она не будет', SV._test.state().bot.cfg && SV._test.state().bot.cfg.leader === false);
    // служба не ответила — у себя стёрли, а стереть в службе — когда ответит
    await ask('POST', '/secret', { name: 'tg', value: TOKEN });
    const opt9 = { svcDown: true }, st9 = { bs_tg_svc: '1', bs_tg_chat: '1' };
    const P9 = page(st9, mkXHR(opt9), tz);
    let off9 = null; P9._tgOff(ok => { off9 = ok; });
    await until(() => off9 !== null);
    t('«Отключить», служба не ответила: у страницы стёрто, «стереть в службе» запомнено', off9 === false && st9.bs_tg_forget === '1' && !st9.bs_tg_svc && !st9.bs_tg_chat);
    opt9.svcDown = false; P9._svcCheck();
    await until(() => !st9.bs_tg_forget);
    r = await ask('GET', '/health');
    t('служба снова ответила — стёрто и в ней (проверка на Tizen и без меток)', !st9.bs_tg_forget && !r.j.has.tg);
    // настройки: поле токена — только для ввода (токен в скрытом bs_tg_secret, на экране не показываем); отключить — кнопкой
    const params = [], lampa10 = Object.assign({}, lampa8, { SettingsApi: { addParam: o => params.push(o) } });
    const st10 = { bs_tg_secret: TOKEN, bs_tg_chat: '1' };
    sel.length = 0;
    const P10 = page(st10, mkXHR({ svcDown: true }), Object.assign({}, tz, { Lampa: lampa10 }));
    P10._addSettings();
    const tokP = params.find(x => x.param.name === 'bs_tg_token'), offP = params.find(x => x.param.name === 'bs_tg_off');
    t('настройки: «Отключить Telegram» — в разделе Telegram-бот (раскладка Sunic Apps)', !!offP && offP.field.name === 'Отключить Telegram' && /'bs_tg_off'/.test(fs.readFileSync(path.join(SRC, 'loader.js'), 'utf8')));
    let shown = '';
    if (tokP.onRender) tokP.onRender({ find: () => ({ text(x) { shown = x; } }) });
    t('настройки: сохранённый токен не показываем — «Сохранён»', /Сохранён/.test(shown) && shown.indexOf(TOKEN) < 0 && !('bs_tg_token' in st10));
    st10.bs_tg_token = ''; tokP.onChange('');
    t('настройки: пустое поле — токен и чат на месте, без вопросов', sel.length === 0 && st10.bs_tg_secret === TOKEN && st10.bs_tg_chat === '1');
    st10.bs_tg_offset = '777'; st10.bs_tg_token = '987654321:' + 'B'.repeat(35); tokP.onChange(st10.bs_tg_token);
    t('настройки: вписали другой токен — в скрытый ключ, поле пустое, номер апдейта прежнего бота стёрт', st10.bs_tg_secret === '987654321:' + 'B'.repeat(35) && !st10.bs_tg_token && !('bs_tg_offset' in st10));
    st10.bs_tg_offset = '5'; st10.bs_tg_token = '987654321:' + 'B'.repeat(35); tokP.onChange(st10.bs_tg_token);
    t('настройки: тот же токен ещё раз — номер апдейта на месте', st10.bs_tg_offset === '5');
    st10.bs_tg_chat = '1'; offP.onChange(); sel[0].onSelect(sel[0].items[0]);
    await until(() => !('bs_tg_chat' in st10));
    t('настройки: «Отключить Telegram» — стёрты токен (и скрытый), чат', !('bs_tg_secret' in st10) && !('bs_tg_token' in st10) && !('bs_tg_chat' in st10) && !st10.bs_tg_forget);
    delete st10.bs_tg_offset;
    offP.onChange();
    t('настройки: кнопка «Отключить Telegram», когда не подключено, — без вопроса', sel.length === 1);
    // 409 у страницы: один быстрый повтор (своя служба уступает на первом 409), потом долгая пауза
    const gu = [], delays = [];
    function X409() {
        const x = this; x.setRequestHeader = () => {}; x.getResponseHeader = () => null; x.open = (m, u) => { x.url = u; };
        x.send = () => { if (/getUpdates/.test(x.url)) gu.push(1); setImmediate(() => { x.status = 409; x.responseText = JSON.stringify({ ok: false, error_code: 409, description: 'Conflict: terminated by other getUpdates request' }); x.onload(); }); };
    }
    const P11 = page({ bs_tg_token: TOKEN, bs_tg_chat: '1', bs_tg_offset: '5' }, X409, { setTimeout: (f, ms) => { delays.push(ms); if (ms === 2500) setImmediate(f); return 0; } });
    P11._poll();
    await until(() => gu.length >= 2, 1000); await sleep(50);
    P11._poll(); await sleep(50);
    t('страница, 409: один быстрый повтор через 2,5 с, потом долгая пауза', gu.length === 2 && delays.indexOf(2500) >= 0);

    /* ---- бот, пока Lampa закрыта: служба опрашивает сама, очередь, «на ТВ» открывает Lampa (служба v2) ----
     * Свой Telegram: getUpdates с offset подтверждает, как настоящий (номера меньше offset забыты), новый запрос
     * обрывает висящий старый ответом 409; tg.script — подменить ответ следующего опроса (409, 429, 502). */
    const tg = { q: [], calls: [], sent: [], script: [], held: null, power: 'on', wh: [], deliv: [] };
    const tgSrv = http.createServer((req, res) => {
        const parts = []; req.on('data', d => parts.push(d)); req.on('end', () => {
            const b = Buffer.concat(parts).toString();
            const send = (code, obj) => { try { if (res.writableEnded || res.destroyed) return; res.writeHead(code, { 'Content-Type': 'application/json', Date: new Date().toUTCString() }); res.end(typeof obj === 'string' ? obj : JSON.stringify(obj)); } catch (e) {} };
            if (req.url === '/api/v2/') return send(200, { device: { PowerState: tg.power, name: '[TV] Зал' } });
            if (/^\/ntfy\//.test(req.url)) return send(200, '');
            const m = /^\/bot([^/]+)\/(\w+)$/.exec(req.url);
            if (!m || m[1] !== TOKEN) return send(404, { ok: false });
            const p = Object.fromEntries(new URLSearchParams(b));
            const who = String(req.headers['x-who'] || '');           // какая тестовая страница спрашивает ('' — служба)
            // getWebhookInfo: сколько апдейтов ждёт подтверждения (как у Telegram: отданные, но ещё не подтверждённые — тоже)
            if (m[2] === 'getWebhookInfo') { tg.wh.push({ at: Date.now(), who, n: tg.q.length }); return send(200, { ok: true, result: { url: '', has_custom_certificate: false, pending_update_count: tg.q.length } }); }
            if (m[2] !== 'getUpdates') {
                if (tg.rate && tg.rate[m[2]] > 0) { tg.rate[m[2]]--; tg.rateHits = (tg.rateHits || 0) + 1; return send(429, { ok: false, error_code: 429, description: 'Too Many Requests: retry after 1', parameters: { retry_after: 1 } }); }
                tg.sent.push({ m: m[2], p });
                if (m[2] === 'answerCallbackQuery' && tg.badAnswer) return send(400, { ok: false, error_code: 400, description: 'Bad Request: query is too old and response timeout expired or query ID is invalid' });
                return send(200, { ok: true, result: { message_id: 900 + tg.sent.length } });
            }
            const off = +(p.offset || 0);
            tg.calls.push({ at: Date.now(), offset: p.offset, timeout: p.timeout, limit: p.limit, who });
            if (tg.script.length) { const s = tg.script.shift(); return send(s.code, s.body); }
            if (tg.held) { const h = tg.held; tg.held = null; clearTimeout(h.timer); h.send(409, { ok: false, error_code: 409, description: 'Conflict: terminated by other getUpdates request' }); }
            if (off > 0) tg.q = tg.q.filter(u => u.update_id >= off);
            const give = () => { const list = tg.q.slice(0, 100); if (list.length && !res.writableEnded && !res.destroyed) tg.deliv.push({ who, ids: list.map(u => u.update_id) }); send(200, { ok: true, result: list }); };
            if (tg.q.length || !+p.timeout) return give();
            const h = { send, give };
            h.timer = setTimeout(() => { if (tg.held === h) tg.held = null; give(); }, 200);
            tg.held = h;
        });
    });
    await new Promise(r2 => tgSrv.listen(0, '127.0.0.1', r2));
    const TGB = 'http://127.0.0.1:' + tgSrv.address().port;
    const tgPush = (...us) => { tg.q.push(...us); if (tg.held) { const h = tg.held; tg.held = null; clearTimeout(h.timer); h.give(); } };
    const dir2 = fs.mkdtempSync(path.join(os.tmpdir(), 'lampa-bot-'));
    keyDir = dir2;
    const launched = [];
    global.tizen.application.launch = (id, ok) => { launched.push({ id, at: Date.now() }); if (ok) ok(); };
    const botCfg = { port: SVP, dir: dir2, log: false, up: { tg: TGB + '/', ntfy: TGB + '/ntfy/', groq: UPB + '/groq/', gemini: UPB + '/gemini/', openrouter: UPB + '/or/' },
        tvApi: [TGB + '/api/v2/'], appId: '', bot: { gone: 600, idle: 50, poll: 1, backoff: 100, backoffMax: 400, launchGap: 1500, closedGap: 0, offGap: 60000 } };
    await new Promise(r2 => SV._test.stop(r2)); SV._test.config(botCfg); await new Promise(r2 => SV._test.start(r2));
    await ask('POST', '/secret', { name: 'tg', value: TOKEN });
    const ST = () => SV._test.state(), Q = () => ST().bot.q, qIds = () => Q().map(i => i.u.update_id).join();
    // новый токен: номер страницы — от прежнего бота, пока её опрос не удался с новым (offset=-1 или пришли апдейты)
    await ask('POST', '/alive', { offset: 5000, cfg: { leader: false } });
    let dbg = await ask('GET', '/debug');
    const dbgOpen = await ask('GET', '/debug', undefined, { 'X-Lampa-Key': '' });
    t('новый токен: номер страницы из /alive не берём, пока она не опросила новый бот', dbg.j.pageOff === 0 && dbg.j.trusted === false);
    t('/debug без ключа: флажки есть, номеров апдейтов нет', dbgOpen.st === 200 && dbgOpen.j.ok && dbgOpen.j.offset === undefined && dbgOpen.j.pageOff === undefined && dbgOpen.j.q === 0);
    await ask('POST', '/tg/getUpdates', 'offset=5000&timeout=0', { 'Content-Type': 'application/x-www-form-urlencoded' });
    dbg = await ask('GET', '/debug');
    t('новый токен: опрос со старым номером и без апдейтов — всё ещё не верим', dbg.j.pageOff === 0 && dbg.j.trusted === false);
    await ask('POST', '/tg/getUpdates', 'offset=-1&timeout=0', { 'Content-Type': 'application/x-www-form-urlencoded' });
    dbg = await ask('GET', '/debug');
    t('новый токен: страница начала заново (offset=-1) — номерам снова верим', dbg.j.trusted === true && dbg.j.pageOff === 0);
    const svcPolls = () => tg.calls.filter(c => c.timeout === '1'), pagePolls = () => tg.calls.filter(c => c.timeout === '25');
    const sentM = (m, chat) => tg.sent.filter(s => s.m === m && (chat === undefined || s.p.chat_id === String(chat)));
    const answerOf = id => sentM('answerCallbackQuery').filter(s => s.p.callback_query_id === id);
    const nowS = () => Math.floor(Date.now() / 1000);
    const msg = (id, chat, text, date) => ({ update_id: id, message: { message_id: id, chat: { id: chat, type: 'private' }, from: { id: chat, language_code: 'ru' }, text, date: date || nowS() } });
    const cbq = (id, chat, data) => ({ update_id: id, callback_query: { id: 'cb' + id, from: { id: chat }, data, message: { message_id: 500 + id, chat: { id: chat, type: 'private' }, date: nowS() } } });
    const RULES = { cbp: ['v:m:', 'v:t:', 'o:m:', 'o:t:', 'D:tvA:m:', 'D:tvA:t:', 'd:tvA:m:', 'd:tvA:t:'], cbx: ['mn:type', 'tp:tvA'], cmd: ['type'], words: [], typing: {} };
    const CFG = o => Object.assign({ leader: true, peers: 0, others: 0, allowed: ['1'], known: ['1', '2'], tv: RULES,
        texts: { 1: { closed: 'ЗАКРЫТО', tvOff: 'ВЫКЛ', opening: 'ОТКРЫВАЮ' }, 2: { closed: 'CLOSED', tvOff: 'OFF', opening: 'OPENING' } } }, o || {});
    const FORM = { 'Content-Type': 'application/x-www-form-urlencoded' };

    r = await ask('GET', '/health');
    t('служба v2+: /health — версия не ниже 2 (страница по ней включает передачу бота)', r.j.v >= 2);
    await sleep(700);
    t('бот без Lampa: страница ни разу не прислала правил — служба сама не опрашивает', svcPolls().length === 0);
    r = await ask('POST', '/alive', { offset: 10, cfg: CFG({ leader: false }) });
    t('/alive: ok, очередь пуста, номер службы', r.st === 200 && r.j.ok && r.j.pending === 0 && r.j.next === 0 && r.j.polling === false);
    await sleep(800);
    t('бот без Lampa: этот ТВ не был главным — служба не опрашивает', svcPolls().length === 0);
    await ask('POST', '/alive', { away: true, offset: 10, cfg: CFG({ peers: 1 }) });
    await sleep(300);
    t('бот без Lampa: уходя, на экране был другой ТВ — бота возьмёт он, служба не опрашивает', svcPolls().length === 0);
    await ask('POST', '/alive', { offset: 10, cfg: CFG() });
    await sleep(300);
    t('страница на связи — служба не опрашивает (два опроса — 409)', svcPolls().length === 0);
    await until(() => svcPolls().length > 0, 3000);
    t('страница молчит дольше gone — служба опрашивает сама, с номера страницы', svcPolls().length >= 1 && svcPolls()[0].offset === '10');
    tgPush(msg(10, 1, 'привет'), msg(11, 1, 'ещё'), msg(12, 99, 'чужой'));
    await until(() => Q().length === 3); await sleep(150);
    t('Lampa закрыта: апдейты — в очередь по порядку, номер службы — следующий', qIds() === '10,11,12' && ST().bot.offset === 13 && Q().every(i => i.at > 0));
    await until(() => sentM('deleteMessage', 1).length === 1, 2000);
    t('Lampa закрыта: подключённому — «закрыта» на каждое сообщение, прошлое такое — удалено (в чате одно)', sentM('sendMessage', 1).length === 2 && sentM('sendMessage', 1).every(x => x.p.text === 'ЗАКРЫТО') && sentM('deleteMessage', 1).length === 1);
    t('Lampa закрыта: чужому служба не отвечает (ответит страница)', sentM('sendMessage', 99).length === 0);
    tgPush(cbq(13, 1, 'v:m:550'), cbq(14, 1, 'o:t:2'));
    await until(() => Q().length === 5 && launched.length >= 1, 3000); await sleep(150);
    t('«▶️ Смотреть» при закрытой Lampa: ответ на нажатие и Lampa открывается (tizen.application.launch)', answerOf('cb13').length === 1 && answerOf('cb13')[0].p.text === 'ОТКРЫВАЮ' &&
        launched.length === 1 && launched[0].id === '0SG81L944p.Lampa');
    t('второе нажатие сразу — второй раз Lampa не открываем (launchGap), но на нажатие отвечаем', launched.length === 1 && answerOf('cb14').length === 1 && answerOf('cb14')[0].p.text === 'ОТКРЫВАЮ');
    t('ТВ включён (PowerState on) — «включите ТВ» не пишем', !tg.sent.some(s => s.p.text === 'ВЫКЛ'));
    t('в очереди действия «на ТВ» помечены', Q()[3].tv === 1 && Q()[4].tv === 1 && Q()[0].tv === 0);
    tg.power = 'standby';
    await sleep(1500);
    tgPush(cbq(15, 1, 'D:tvA:m:3'), cbq(16, 1, 'w:m:1'), cbq(17, 2, 'v:m:1'), cbq(18, 1, 'd:tvB:m:3'));
    await until(() => Q().length === 9 && launched.length === 2, 3000); await sleep(200);
    t('ТВ в режиме ожидания: Lampa открыта и человеку — «включите ТВ»', launched.length === 2 && sentM('sendMessage', 1).some(s => s.p.text === 'ВЫКЛ'));
    t('не «на ТВ» («Хочу посмотреть», выбран другой ТВ) — на нажатие «закрыта», Lampa не открываем', answerOf('cb16')[0].p.text === 'ЗАКРЫТО' && answerOf('cb18')[0].p.text === 'ЗАКРЫТО' && launched.length === 2);
    t('гостю, которому нельзя включать видео, — тоже «закрыта», его текстом', answerOf('cb17').length === 1 && answerOf('cb17')[0].p.text === 'CLOSED' && !sentM('sendMessage', 2).some(s => s.p.text === 'OFF'));
    await ask('POST', '/alive', { away: true, offset: 13, cfg: CFG({ tv: Object.assign({}, RULES, { typing: { 1: 60000 } }) }) });
    tgPush(msg(19, 1, 'матрица'), msg(20, 1, '/type'), msg(21, 1, '/menu'));
    await until(() => Q().length === 12);
    t('«⌨️ Набрать на ТВ»: ждём текст — следующее сообщение «на ТВ»; /type — тоже; /menu — нет', Q()[9].tv === 1 && Q()[10].tv === 1 && Q()[11].tv === 0);
    const bjNow = () => { try { return fs.readFileSync(path.join(dir2, 'bot.json'), 'utf8'); } catch (e) { return ''; } };
    const bjQ = () => { try { return JSON.parse(bjNow()).q.length; } catch (e) { return -1; } };
    t('bot.json пишется не на каждый опрос (не чаще раза в 3 с)', bjQ() < 12);
    await until(() => bjQ() === 12, 4000);
    const bj = bjNow();
    t('очередь и номер — в bot.json (атомарно), токена в нём нет', JSON.parse(bj).q.length === 12 && JSON.parse(bj).offset === 22 && bj.indexOf(TOKEN) < 0 && !fs.existsSync(path.join(dir2, 'bot.json.tmp')));
    await new Promise(r2 => SV._test.stop(r2)); SV._test.config(botCfg); await new Promise(r2 => SV._test.start(r2));
    t('служба перезапустилась (ТВ перезагрузили): очередь, номер и правила — из файла', qIds() === '10,11,12,13,14,15,16,17,18,19,20,21' && ST().bot.offset === 22 && ST().bot.cfg.leader === true && ST().bot.cfg.tv.cbp.length === 8 && ST().bot.cfg.tv.cbx.length === 2);
    {
        // битая запись (null) в очереди bot.json — пропускаем её, остальная очередь цела (раньше сбрасывалась вся)
        await new Promise(r2 => SV._test.stop(r2));
        const bf = path.join(dir2, 'bot.json'), bjx = JSON.parse(fs.readFileSync(bf, 'utf8'));
        bjx.q.splice(1, 0, null, 7, { u: null });
        fs.writeFileSync(bf, JSON.stringify(bjx));
        SV._test.config(botCfg); await new Promise(r2 => SV._test.start(r2));
    }
    t('bot.json с битой записью (null) в очереди — пропущена, остальная очередь цела', qIds() === '10,11,12,13,14,15,16,17,18,19,20,21' && ST().bot.offset === 22);
    await until(() => ST().loop.on, 2000);
    r = await ask('GET', '/pending');
    t('/pending: очередь по порядку, со временем получения; служба бросила свой опрос', r.j.ok && r.j.items.map(i => i.u.update_id).join() === qIds() && r.j.items.every(i => i.at > 0) &&
        r.j.next === 22 && r.j.more === false && !ST().loop.on);
    let n1 = svcPolls().length;
    await sleep(250);
    t('страница вернулась — служба больше не опрашивает', svcPolls().length === n1);
    r = await ask('POST', '/pending/ack', { upTo: 14 });
    t('/pending/ack: разобранное убрано', r.j.ok && r.j.pending === 7 && qIds() === '15,16,17,18,19,20,21');
    n1 = tg.calls.length;
    r = await ask('POST', '/tg/getUpdates', 'offset=17&timeout=25', FORM);
    t('getUpdates страницы при непустой очереди: ответ — очередь (с пометкой _q), offset подтвердил разобранное, Telegram не спрашиваем',
        r.j.ok && r.j.result.map(u => u.update_id).join() === '17,18,19,20,21' && r.j.result[0]._q.at > 0 && r.j.result[2]._q.tv === 1 && r.j.result[4]._q.tv === 0 && tg.calls.length === n1);
    r = await ask('POST', '/tg/getUpdates', 'offset=22&timeout=0', FORM);
    t('очередь разобрана — дальше Telegram, с того же номера', r.j.ok && Q().length === 0 && tg.calls.length === n1 + 1 && tg.calls[n1].offset === '22');
    r = await ask('POST', '/tg/getUpdates', 'offset=5&timeout=0', FORM);
    t('страница с номером ниже, чем у службы, — служба поднимает его (без повторов)', tg.calls[tg.calls.length - 1].offset === '22');
    // ушла, не подтвердив отданное: Telegram отдаст это снова — в очередь, но без действий службы (страница уже разобрала)
    tgPush(cbq(22, 1, 'v:m:9'), msg(23, 1, 'x'));
    r = await ask('POST', '/tg/getUpdates', 'offset=22&timeout=0', FORM);
    const L0 = launched.length, A0 = sentM('answerCallbackQuery').length, M0 = sentM('sendMessage').length, P0 = svcPolls().length, tAway = Date.now();
    await ask('POST', '/alive', { away: true, offset: 22, cfg: CFG() });
    await until(() => Q().length === 2, 2000); await sleep(150);
    t('страница ушла (away) — служба берёт бота сразу, с её номера', r.j.result.length === 2 && svcPolls()[P0] && svcPolls()[P0].offset === '22' && svcPolls()[P0].at - tAway < 400);
    t('отданное странице до ухода — в очереди, но служба ничего не делает второй раз (не открывает Lampa, не отвечает)', qIds() === '22,23' &&
        launched.length === L0 && sentM('answerCallbackQuery').length === A0 && sentM('sendMessage').length === M0);
    t('пометка «на ТВ» — у каждого апдейта по правилам, открыли Lampa или нет (правило 15 минут на странице)', Q()[0].tv === 1 && Q()[1].tv === 0);
    // туда и обратно — точно: разобрала, подтвердила, ушла — служба с её номера, в очереди только новое
    await ask('POST', '/pending/ack', { upTo: 23 });
    await ask('POST', '/tg/getUpdates', 'offset=24&timeout=0', FORM);
    const P1 = svcPolls().length;
    await ask('POST', '/alive', { away: true, offset: 24, cfg: CFG() });
    tgPush(msg(24, 1, 'привет'));
    await until(() => Q().length === 1, 2000);
    t('передача бота туда и обратно точная: ни потерь, ни повторов', svcPolls()[P1].offset === '24' && qIds() === '24' && ST().bot.offset === 25);
    // 409: бота взял кто-то ещё — уступить до возвращения страницы
    await ask('POST', '/pending/ack', { upTo: 24 });
    tg.script.push({ code: 409, body: { ok: false, error_code: 409, description: 'Conflict: terminated by other getUpdates request' } });
    await ask('POST', '/alive', { away: true, offset: 25, cfg: CFG({ others: 1 }) });
    await until(() => ST().loop.yielded, 2000);
    n1 = svcPolls().length;
    await sleep(500);
    t('409 (бота опрашивает другой ТВ): служба уступает и больше не опрашивает', ST().loop.yielded && svcPolls().length === n1);
    await ask('POST', '/alive', { offset: 25, cfg: CFG() });
    t('страница вернулась — уступка снята', !ST().loop.yielded);
    // 409 при одном ТВ — это висевший запрос своей же страницы: не уступать насовсем, повтор через минуту
    tg.script.push({ code: 409, body: { ok: false, error_code: 409, description: 'Conflict: terminated by other getUpdates request' } });
    await ask('POST', '/alive', { away: true, offset: 25, cfg: CFG() });
    await until(() => ST().loop.c409 === 1, 2000);
    t('409 при одном ТВ: служба не уступает насовсем, повтор позже', ST().loop.c409 === 1 && !ST().loop.yielded);
    await ask('POST', '/alive', { offset: 25, cfg: CFG() });
    t('страница вернулась — счётчик 409 и пауза сброшены', ST().loop.c409 === 0);
    // 429: ждать, сколько сказал Telegram
    tg.script.push({ code: 429, body: { ok: false, error_code: 429, description: 'Too Many Requests: retry after 1', parameters: { retry_after: 1 } } });
    n1 = svcPolls().length;
    await ask('POST', '/alive', { away: true, offset: 25, cfg: CFG() });
    await until(() => svcPolls().length >= n1 + 2, 4000);
    let c = svcPolls();
    t('429: следующий опрос — не раньше retry_after', c.length >= n1 + 2 && c[n1 + 1].at - c[n1].at >= 950);
    // сеть / 502: пауза растёт
    await ask('POST', '/alive', { offset: 25, cfg: CFG() });
    tg.script.push({ code: 502, body: 'bad gateway' }, { code: 502, body: 'bad gateway' });
    n1 = svcPolls().length;
    await ask('POST', '/alive', { away: true, offset: 25, cfg: CFG() });
    await until(() => svcPolls().length >= n1 + 3, 4000);
    c = svcPolls();
    const g1 = c[n1 + 1].at - c[n1].at, g2 = c[n1 + 2].at - c[n1 + 1].at;
    t('502 и обрывы: повтор с нарастающей паузой', g1 >= 90 && g2 >= 180 && g2 > g1);
    // свой опрос: limit — сколько влезет в очередь (лишнее Telegram отдаст в следующий раз, а не пропадёт за qMax)
    t('свой опрос: limit в каждом запросе — от 1 до 100', svcPolls().length > 0 && svcPolls().every(x => +x.limit >= 1 && +x.limit <= 100));
    botCfg.bot.qMax = Q().length + 3; n1 = svcPolls().length;
    await until(() => svcPolls().length > n1, 3000);
    t('свой опрос: в очереди осталось место на 3 — limit=3', svcPolls()[n1] && svcPolls()[n1].limit === '3');
    delete botCfg.bot.qMax;
    // больше itemMax — заглушка в очереди; «Lampa закрыта» упёрлась в 429 — один повтор через retry_after
    tg.power = 'on'; tg.rate = { sendMessage: 1 }; tg.rateHits = 0;
    const M1 = sentM('sendMessage', 1).length, tBig = Date.now();
    tgPush(msg(25, 1, 'x'.repeat(20000)));
    await until(() => Q().some(i => i.u.update_id === 25), 3000);
    const big = Q().find(i => i.u.update_id === 25);
    t('апдейт больше itemMax (16 КБ) — в очереди заглушка {update_id, _big: {chat, date}}, без содержимого', !!big && !!big.u._big && big.u._big.chat === '1' && big.u._big.date > 0 && !big.u.message && JSON.stringify(big).length < 300);
    await until(() => sentM('sendMessage', 1).length > M1, 4000);
    t('служба: «слишком часто» (429) на своё сообщение — один повтор через retry_after', tg.rateHits === 1 && sentM('sendMessage', 1).length === M1 + 1 && Date.now() - tBig >= 950);
    tg.rate = null;
    await until(() => Date.now() - tBig > 1900, 3000);
    botCfg.bot.closedGap = 800;
    const M2 = sentM('sendMessage', 1).length;
    tgPush(msg(26, 1, 'раз'), msg(27, 1, 'два'));
    await until(() => Q().some(i => i.u.update_id === 27), 3000); await sleep(400);
    t('«Lampa закрыта»: пачка сообщений подряд — один ответ на всю пачку', sentM('sendMessage', 1).length === M2 + 1);
    botCfg.bot.closedGap = 0;
    // ответ на нажатие: у Telegram до 200 знаков — режем, эмодзи пополам не рвём
    await ask('POST', '/alive', { away: true, offset: 28, cfg: CFG({ texts: { 1: { closed: 'а'.repeat(199) + '😀' + 'b'.repeat(50), tvOff: 'ВЫКЛ', opening: 'ОТКРЫВАЮ' } } }) });
    tgPush(cbq(28, 1, 'w:m:1'));
    await until(() => answerOf('cb28').length, 3000);
    t('ответ на нажатие — не длиннее 200 знаков, эмодзи не разрезан', answerOf('cb28').length === 1 && answerOf('cb28')[0].p.text === 'а'.repeat(199));
    await ask('POST', '/pending/ack', { upTo: 29 });
    await ask('POST', '/alive', { away: true, offset: 30, cfg: CFG() });
    t('/pending/ack: заглушки и проверочные апдейты убраны', Q().length === 0);

    // страница: очередь разбирает тем же handle, пролежавшее в очереди — не «старое»
    tg.power = 'on';
    tgPush(msg(30, 1, '/help'), msg(31, 1, 'давно', nowS() - 600), cbq(32, 1, 'mn:type'), msg(33, 2, '/help'));
    await until(() => Q().length === 4, 3000); await sleep(150);
    const shift = (i, ms) => { const it = Q()[i]; it.at -= ms; if (it.u.message) it.u.message.date -= Math.round(ms / 1000); };
    shift(0, 10 * 60000);            // 10 минут в очереди службы: свежее, выполнить
    shift(2, 20 * 60000);            // «на ТВ» 20 минут назад: само не включается
    shift(3, 7 * 3600000);           // 7 часов: старое
    const A1 = answerOf('cb32').length;
    MAP[1][1] = TGB + '/'; MAP[2][1] = TGB + '/ntfy/';
    const pst = { bs_tg_svc: '1', bs_tg_chat: '1', bs_tv_id: 'tvA', bs_tg_offset: '25', bs_tg_lang: JSON.stringify({ 1: 'ru', 2: 'en' }), bs_tg_lang_at: '{}',
        bs_tg_users: JSON.stringify({ 2: { name: 'Аня', at: 1, want: [], subs: [] } }) };
    const docFake = { hidden: false };
    const PB = page(pst, mkXHR(), Object.assign({ document: docFake }, tz));
    PB._svcStart();
    await until(() => pst.bs_tg_offset === '34' && Q().length === 0 && pagePolls().some(x => x.offset === '34'), 6000);
    const helpTo = ch => sentM('sendMessage', ch).filter(s => /помощник Lampa|Lampa assistant/.test(s.p.text));
    t('страница вернулась: очередь разобрана обычным разбором, подтверждена, опрос — с номера службы', pst.bs_tg_offset === '34' && Q().length === 0 && pagePolls().some(x => x.offset === '34'));
    t('пролежавшее в очереди 10 минут /help — запоздалая команда: молча, без помощи и без «⏳»', helpTo(1).length === 0);
    t('дошедшее до службы через 10 минут после отправки — «старое», как раньше (одно объяснение)', sentM('sendMessage', 1).filter(s => /^⏳ Ваше сообщение/.test(s.p.text)).length === 1);
    t('«на ТВ» из очереди старше 15 минут — не выполняем', answerOf('cb32').length === A1);
    t('из очереди старше 6 часов — «старое», на языке человека', helpTo(2).length === 0 && sentM('sendMessage', 2).some(s => /^⏳ Your message/.test(s.p.text)));
    await sleep(400);                                             // первый опрос страницы вернулся — она главная
    PB._svcAlive(false);
    await until(() => ST().bot.cfg && ST().bot.cfg.leader === true, 3000);
    const cf = ST().bot.cfg, cbOk = d => SV._test.tvMatch(d, true), txOk = s => SV._test.tvMatch(s, false);
    t('правила от страницы: главный, кому отвечать и кому можно ТВ, других ТВ на боте нет', cf.leader === true && cf.peers === 0 && cf.others === 0 && cf.known.join() === '1,2' && cf.allowed.join() === '1,2');
    t('правила от страницы: тексты каждому на его языке', cf.texts[1].closed === 'Lampa на ТВ закрыта — отвечу, как только её откроют.' && /^Lampa on the TV is closed/.test(cf.texts[2].closed) &&
        /^📺 Телевизор выключен/.test(cf.texts[1].tvOff) && /Opening Lampa/.test(cf.texts[2].opening));
    t('правила от страницы: «на ТВ» — ▶️, 📺, этот ТВ в выборе, ⌨️; не «на ТВ» — остальное',
        cbOk('v:m:1') && cbOk('o:t:5') && cbOk('D:tvA:m:3') && cbOk('d:tvA:t:3') && cbOk('mn:type') && cbOk('tp:tvA') &&
        !cbOk('d:tvB:m:3') && !cbOk('w:m:1') && !cbOk('v:m:') && !cbOk('v:m:1x') && !cbOk('xv:m:1') && !cbOk('mn:typex') && !cbOk('s:t:1') && !cbOk('x:m:1') && !cbOk('q:m:1') && !cbOk('mn:menu') && !cbOk('mn:find') && !cbOk('st:ai') && !cbOk('u:5') && !cbOk('p:2'));
    t('правила от страницы: тексты «на ТВ» — /type и «⌨️ Набрать на ТВ» на всех языках', txOk('/type') && txOk('⌨️ Набрать на ТВ') && txOk('⌨️ Type on TV') && txOk("⌨️ TV'da yozish") && txOk('⌨️ TVʼda yozish') &&
        !txOk('матрица') && !txOk('/menu') && !txOk('📋 Меню') && txOk('/type@my_bot матрица') && !txOk('/typex') && !txOk('⌨️ Набрать на ТВ!'));
    // Lampa ушла с экрана: бота — службе, с номера страницы; страница сама больше не опрашивает
    const PA = svcPolls().length;
    docFake.hidden = true;
    PB._svcAway(true);
    await until(() => svcPolls().length > PA, 3000);
    const np = pagePolls().length;
    await sleep(600);
    t('Lampa скрыта: бота опрашивает служба, с номера страницы; страница молчит', svcPolls()[PA].offset === '34' && pagePolls().length <= np + 1 && ST().pg.away);
    PB._svcWake();
    await sleep(300);
    t('Lampa скрыта, таймеры идут, но служба её не открывала — бот остаётся у службы', ST().pg.away && pagePolls().length <= np + 1);
    const Lx = launched.length;
    await sleep(Math.max(0, 1600 - (Date.now() - launched[Lx - 1].at)));          // launchGap прошёл
    tgPush(cbq(34, 1, 'v:m:77'));
    await until(() => launched.length > Lx, 3000);
    PB._svcWake();
    await until(() => Q().length === 0 && pst.bs_tg_offset === '35' && !ST().pg.away && pagePolls().some(x => x.offset === '35'), 3000);
    t('«▶️ Смотреть» при скрытой Lampa: служба открыла её (экран может и не включиться) — страница забирает бота и очередь',
        launched.length === Lx + 1 && Q().length === 0 && pst.bs_tg_offset === '35' && !ST().pg.away && !ST().loop.on && pagePolls().some(x => x.offset === '35'));
    docFake.hidden = false;
    pst.bs_tg_chat = '';                                          // страница больше не опрашивает
    await sleep(300);

    /* ---- давнее «▶️ Смотреть» Lampa не открывает; после перезагрузки бота не перехватываем ---- */
    const gapOk = async () => { const l = launched[launched.length - 1]; if (l) await sleep(Math.max(0, 1600 - (Date.now() - l.at))); };
    await ask('POST', '/pending/ack', { upTo: 39 });
    await ask('POST', '/alive', { away: true, offset: 40, cfg: CFG() });
    await until(() => ST().loop.on && ST().bot.okAt > 0, 3000);
    await new Promise(r2 => SV._test.stop(r2));                       // ТВ выключили из розетки
    const okAtFile = JSON.parse(fs.readFileSync(path.join(dir2, 'bot.json'), 'utf8')).okAt;
    tgPush(cbq(40, 1, 'v:m:5'), msg(41, 1, 'привет'));                 // нажали, пока ТВ был выключен
    await gapOk();
    const L1 = launched.length;
    SV._test.config(botCfg); await new Promise(r2 => SV._test.start(r2));
    await until(() => Q().length >= 2, 3000); await sleep(300);
    t('после перезагрузки (ТВ на боте один): служба сама берёт бота, но давнее нажатие Lampa не открывает', ST().pg.seen === false && Q().length === 2 && launched.length === L1 &&
        !answerOf('cb40').some(a => a.p.text === 'ОТКРЫВАЮ'));
    t('догоняющий ответ: at — время последнего удачного опроса (из bot.json), у сообщения — не раньше его даты; «на ТВ» помечено', okAtFile > 0 && Q()[0].at === okAtFile && Q()[0].tv === 1 &&
        Q()[1].at >= Q()[0].at && Q()[1].tv === 0);
    // ТВ на боте не один: после перезагрузки сохранённому «главный» не верим, пока своя страница не пришлёт /alive
    await ask('POST', '/pending/ack', { upTo: 41 });
    await ask('POST', '/alive', { offset: 42, cfg: CFG({ others: 1 }) });
    await new Promise(r2 => SV._test.stop(r2)); SV._test.config(botCfg); await new Promise(r2 => SV._test.start(r2));
    let n3 = svcPolls().length;
    await sleep(1000);
    t('после перезагрузки, ТВ на боте несколько: служба бота не берёт, пока своя страница не пришлёт /alive', svcPolls().length === n3 && !ST().pg.seen && ST().bot.cfg.others === 1);
    await ask('POST', '/alive', { away: true, offset: 42, cfg: CFG({ others: 1 }) });
    await until(() => svcPolls().length > n3, 2000);
    t('своя страница прислала /alive (и ушла) — служба ведёт бота', svcPolls().length > n3 && ST().pg.seen);
    await until(() => ST().bot.okAt > 0 && ST().loop.okM > 0, 2000); await sleep(300);
    // Telegram не принял ответ на нажатие («query is too old») — Lampa не открываем
    await gapOk();
    tg.badAnswer = true;
    const L2 = launched.length;
    tgPush(cbq(42, 1, 'v:m:6'));
    await until(() => answerOf('cb42').length === 1, 2000); await sleep(400);
    tg.badAnswer = false;
    t('ответ на нажатие не принят («query is too old») — Lampa не открываем; в очереди «на ТВ»', launched.length === L2 && answerOf('cb42')[0].p.text === 'ОТКРЫВАЮ' && Q().some(i => i.u.update_id === 42 && i.tv === 1));
    // перерыв дольше catchGap — ответ догоняющий
    await gapOk();
    botCfg.bot.catchGap = -1;
    const L3 = launched.length;
    tgPush(cbq(43, 1, 'v:m:7'));
    await until(() => Q().some(i => i.u.update_id === 43), 2000); await sleep(400);
    delete botCfg.bot.catchGap;
    t('перерыв дольше catchGap (90 с) — ответ догоняющий: Lampa не открываем, «Открываю» не пишем', launched.length === L3 && answerOf('cb43').length === 1 && answerOf('cb43')[0].p.text === '');
    // и обычный ход — по-прежнему открывает
    await gapOk();
    await sleep(300);
    const L4 = launched.length;
    tgPush(cbq(44, 1, 'v:m:8'));
    await until(() => launched.length > L4, 3000);
    t('живое нажатие (ответ принят) — Lampa открывается, как раньше', launched.length === L4 + 1);
    // ключ ИИ, пока Lampa закрыта, — не на диск
    tgPush(msg(45, 1, KEYS.og), msg(46, 2, KEYS.gm));
    await until(() => Q().some(i => i.u.update_id === 46), 2000); await sleep(200);
    const kq = Q().filter(i => i.u.update_id >= 45), bj2 = fs.readFileSync(path.join(dir2, 'bot.json'), 'utf8');
    t('ключ ИИ, пока Lampa закрыта: в очереди вместо текста — заглушка и _k, в bot.json ключа нет', kq.length === 2 && kq.every(i => i.u.message._k === 1 && i.u.message.text === '🔑') &&
        bj2.indexOf(KEYS.og) < 0 && bj2.indexOf(KEYS.gm) < 0 && SV._test.looksKey(KEYS.oo) && SV._test.looksKey('AQ.' + 'Ab1'.repeat(12)) && !SV._test.looksKey('Матрица 1999') && !SV._test.looksKey(TOKEN));
    {
        const it = { u: { update_id: 1, message: { message_id: 3, chat: { id: 1 }, photo: [{}], caption: KEYS.og, caption_entities: [{}] } } };
        SV._test.hideKey(it);
        const it2 = { u: { update_id: 2, message: { message_id: 4, chat: { id: 1 }, photo: [{}], caption: 'Матрица 1999' } } };
        SV._test.hideKey(it2);
        t('ключ ИИ подписью к картинке (caption) — тоже не на диск', it.u.message.caption === '🔑' && it.u.message._k === 1 && !it.u.message.caption_entities &&
            JSON.stringify(it).indexOf(KEYS.og) < 0 && it2.u.message.caption === 'Матрица 1999' && !it2.u.message._k);
        const bs = SV._test.state().bus, h0 = bs.heard;
        bs.heard = SV._test.mono();
        const now1 = SV._test.busHeard();
        bs.heard = SV._test.mono() - SV._test.BUS.heard - 1;
        const old1 = SV._test.busHeard();
        bs.heard = h0;
        t('канал ТВ: «другие ТВ есть» — пока они здороваются; молчат три раза подряд — уже нет', now1 === true && old1 === false);
    }
    // часы ТВ прыгнули: страница «на связи» по монотонным часам, очередь не «стареет» (возраст — по часам Telegram)
    await ask('POST', '/alive', { offset: 42, cfg: CFG() });
    const qn = Q().length, realNow = Date.now;
    Date.now = () => realNow() + 3 * 86400000;
    let jumpPoll = true;
    try {
        SV._test.tick(); jumpPoll = ST().loop.on;
        r = await ask('GET', '/pending');
    } finally { Date.now = realNow; }
    t('часы ТВ ушли на 3 дня вперёд: служба не считает страницу ушедшей и очередь не выбрасывает', !jumpPoll && qn >= 5 && r.j.items.length === qn);
    // чужие правила: в пределах, типы проверены, RegExp из них не собирается
    const evil = { leader: true, peers: 'x', others: { a: 1 }, allowed: Array(3000).fill('1'), known: Array(3000).fill('2').concat([{}, 'abc', -5]),
        tv: { cbp: Array(1000).fill('v:'), cbx: ['(a+)+$'], cmd: [{}], words: ['x'.repeat(5000)], typing: { 1: 'soon', 2: 1e12, abc: 5 } }, texts: { 1: { closed: 'y'.repeat(10000) } } };
    const te = Date.now();
    r = await ask('POST', '/alive', { offset: 42, cfg: evil });
    const ce = ST().bot.cfg;
    t('/alive с чужими правилами: списки урезаны, типы проверены', r.st === 200 && Date.now() - te < 1000 && ce.peers === 0 && ce.others === -1 && ce.allowed.length === 100 && ce.known.length === 100 &&
        ce.tv.cbp.length === 20 && ce.tv.cmd.length === 0 && ce.tv.words.length === 0 && ce.texts[1].closed.length === 500 && !ST().typing[1] && ST().typing[2] - SV._test.mono() <= 600000 && !('abc' in ST().typing));
    t('/alive с чужими правилами: «(a+)+$» — просто строка (RegExp из присланного служба не собирает)', SV._test.tvMatch('(a+)+$', true) && !SV._test.tvMatch('a'.repeat(40) + '!', true));
    await ask('POST', '/alive', { offset: 42, cfg: CFG() });
    // свой опрос «идёт» дольше предела (ответ не пришёл и не оборвался) — страховка в botTick бросает его, опрос не стоит вечно
    {
        const lp = ST().loop, g0 = lp.gen;
        lp.on = true; lp.onAt = SV._test.mono() - SV._test.pollDeadline() - 60000;
        SV._test.tick();
        t('служба: опрос завис дольше предела — брошен (loop.on снят), следующий опрос пойдёт заново', !ST().loop.on && ST().loop.gen > g0 && ST().loop.lost);
    }
    // страница: ключ из очереди — удалить из чата и попросить прислать ещё раз; «на ТВ» без времени — не выполнять
    await ask('POST', '/pending/ack', { upTo: 44 });
    const pkc = { bs_tg_svc: '1', bs_tg_chat: '1', bs_tv_id: 'tvA', bs_tg_offset: '45', bs_tg_lang: JSON.stringify({ 1: 'ru', 2: 'en' }), bs_tg_lang_at: '{}',
        bs_tg_users: JSON.stringify({ 2: { name: 'Аня', at: 1, want: [], subs: [] } }) };
    const D0 = sentM('deleteMessage').length;
    const PC = page(pkc, mkXHR(), Object.assign({ document: { hidden: false } }, tz));
    PC._svcStart();
    await until(() => sentM('deleteMessage').length >= D0 + 2 && sentM('sendMessage', 2).some(s => /^🔑 Looks like/.test(s.p.text)), 6000);
    t('страница: ключ ИИ из очереди — сообщение удалено из чата, человека просят прислать ещё раз (на его языке)', sentM('deleteMessage').slice(D0).map(s => s.p.message_id).sort().join() === '45,46' &&
        sentM('sendMessage', 1).some(s => /^🔑 Похоже, вы прислали ключ ИИ/.test(s.p.text)) && sentM('sendMessage', 2).some(s => /^🔑 Looks like/.test(s.p.text)));
    const A5 = answerOf('cb90').length, A6 = answerOf('cb91').length;
    PC._takeUpdate(Object.assign(cbq(90, 1, 'mn:type'), { _q: { at: 0, tv: 1 } }), {});
    PC._takeUpdate(Object.assign(cbq(91, 1, 'mn:type'), { _q: { at: Date.now(), tv: 1 } }), {});
    await sleep(400);
    t('страница: «на ТВ» из очереди без времени (at = 0) — не выполняем; со свежим временем — да', answerOf('cb90').length === A5 && answerOf('cb91').length === A6 + 1);
    pkc.bs_tg_chat = '';
    await sleep(300);
    /* ---- несколько ТВ: главного выдернули из розетки (без «bye») — failover по самому Telegram (getWebhookInfo) ----
     * Свой Telegram (tgSrv) — с offset и «новый getUpdates обрывает прежний 409». Страницы ТВ «А» и «Б» ходят в него
     * напрямую (без службы), их часы — общие подвижные (skew): 30 с между проверками getWebhookInfo — сдвигом часов. */
    {
        MAP[1][1] = TGB + '/';
        let skew = 0;
        class FD extends Date { constructor(...a) { if (a.length) super(...a); else super(Date.now() + skew); } static now() { return Date.now() + skew; } }
        const dead = {}, base = mkXHR();
        // XHR страницы who: заголовок X-Who (кто спрашивает); dead[who] — ТВ выдернули из розетки: запросы не уходят, ответы не приходят
        const XW = who => function () {
            base.call(this);
            const self = this, s = this.send;
            this.send = b => {
                if (dead[who]) return;
                const ol = self.onload, oe = self.onerror;
                self.onload = () => { if (!dead[who] && ol) ol(); };
                self.onerror = () => { if (!dead[who] && oe) oe(); };
                self.setRequestHeader('X-Who', who);
                s(b);
            };
        };
        const opt = { Date: FD, setTimeout: (f, ms) => setTimeout(f, ms === 2500 ? 60 : ms) };   // быстрый повтор после 409 — сразу
        const hello = (P, from, lead, fg) => P._onBus({ t: 'hello', from, name: from, leader: !!lead, fg: fg !== false });
        const upd = id => ({ update_id: id });
        const gets = who => tg.calls.filter(c => c.who === who).length;
        const whOf = who => tg.wh.filter(w => w.who === who);
        const tick = async P => { skew += 30000; P._watchTick(); await until(() => !P._lead().watch.busy, 2000); };
        // служба (tvA в её правилах) — пока в стороне: не главная, ТВ на боте один — не опрашивает и в Telegram не смотрит
        await ask('POST', '/alive', { offset: 200, cfg: CFG({ leader: false }) });
        await sleep(700);
        tg.q = []; tg.script = []; tg.calls = []; tg.wh = []; tg.deliv = [];
        const wn0 = ST().loop.wN;
        const stA = { bs_tg_token: TOKEN, bs_tg_chat: '1', bs_tv_id: 'tvA', bs_tg_offset: '200' };
        const stB = { bs_tg_token: TOKEN, bs_tg_chat: '1', bs_tv_id: 'tvB', bs_tg_offset: '200' };
        let A = page(stA, XW('A'), opt);
        const Bp = page(stB, XW('B'), opt);
        hello(A, 'tvB', false); hello(Bp, 'tvA', true);
        await sleep(300);
        t('failover по Telegram: служба в стороне — getWebhookInfo не спрашивает (ТВ на боте один)', ST().loop.wN === wn0 && whOf('').length === 0 && !ST().loop.on);
        // Б запустился раньше, А — позже: новый опрос обрывает прежний, у Б — 409, быстрый повтор, 409 — уступил
        Bp._poll(); await sleep(100); A._poll();
        await until(() => A._lead().isLeader && Bp._lead().held, 4000);
        t('два ТВ: опрашивает один (А), второй (Б) уступил после двух 409', A._lead().isLeader && !Bp._lead().isLeader && Bp._lead().held);
        tgPush(upd(201), upd(202));
        await until(() => tg.q.length === 0 && stA.bs_tg_offset === '203', 3000);
        // главный жив: Б раз в 30 с смотрит getWebhookInfo — 0; сам не опрашивает (ни через минуту, ни потом)
        let gb = gets('B');
        for (let i = 0; i < 4; i++) { await tick(Bp); Bp._poll(); await sleep(250); }
        t('главный жив: уступивший не отнимает бота раз в минуту (нет пинг-понга), Telegram показывает 0', gets('B') === gb && A._lead().isLeader && whOf('B').length === 4 && whOf('B').every(w => w.n === 0));
        const wb = whOf('B').length;
        Bp._watchTick(); Bp._watchTick(); await sleep(150);
        t('getWebhookInfo — не чаще 2 раз в минуту', whOf('B').length === wb);
        // А выдернули из розетки: «bye» нет, опрос оборвался. Апдейты копятся — Б берёт бота через 60–90 с
        dead.A = true;
        await sleep(450);                                                   // висевший запрос А истёк — дальше Telegram не опрашивает никто
        tgPush(upd(203), upd(204));
        let took = 0;
        for (let i = 1; i <= 6 && !took; i++) {
            await tick(Bp);
            if (await until(() => Bp._lead().isLeader, i >= 2 ? 2500 : 50)) took = i;
        }
        t('А пропал без «bye»: Б по getWebhookInfo взял бота через 60–90 с (не через 25 минут)', took >= 2 && took <= 3 && Bp._lead().isLeader && !Bp._lead().held);
        await until(() => tg.q.length === 0, 2000);
        t('апдейты, пришедшие без главного, — у Б', tg.deliv.some(d => d.who === 'B' && d.ids.join() === '203,204') && stB.bs_tg_offset === '205');
        // А вернулся (ТВ включили — Lampa запустилась заново): новый опрос обрывает опрос Б — Б уступает, бот у одного
        A = page(stA, XW('A2'), opt);
        hello(A, 'tvB', false);
        A._poll();
        await until(() => A._lead().isLeader && Bp._lead().held, 4000);
        t('вернувшийся главный ведёт бота, Б уступил (опрашивает один)', A._lead().isLeader && !Bp._lead().isLeader && Bp._lead().held);
        tgPush(upd(205));
        await until(() => tg.q.length === 0 && stA.bs_tg_offset === '206', 3000);
        gb = gets('B'); const ga = gets('A2');
        for (let i = 0; i < 5; i++) { await tick(Bp); Bp._poll(); await sleep(250); }
        t('после возвращения — без пинг-понга: несколько циклов Б не опрашивает, А опрашивает, Telegram — 0', gets('B') === gb && gets('A2') > ga && A._lead().isLeader && !Bp._lead().isLeader &&
            whOf('B').slice(-5).every(w => w.n === 0));
        const dl = {};
        tg.deliv.forEach(d => d.ids.forEach(id => { (dl[id] = dl[id] || []).push(d.who); }));
        t('через обе передачи бота апдейты не потерялись и не пришли дважды', [201, 202, 203, 204, 205].every(id => dl[id] && dl[id].length === 1) &&
            dl[201][0] === 'A' && dl[203][0] === 'B' && dl[205][0] === 'A2');
        stB.bs_tg_chat = '';                                                 // Б больше не нужен
        await sleep(300);

        // очередь: ТВ на экране впереди (меньший id, не главный) — ждём дольше: возьмёт он, а не мы
        const stC = { bs_tg_token: TOKEN, bs_tg_chat: '1', bs_tv_id: 'tvC', bs_tg_offset: '200' };
        let cGets = 0;
        function XC() {
            const x = this; x.setRequestHeader = () => {}; x.getResponseHeader = () => null; x.open = (m, u) => { x.url = u; };
            x.send = () => setImmediate(() => {
                if (/getUpdates/.test(x.url)) { cGets++; x.status = 409; x.responseText = JSON.stringify({ ok: false, error_code: 409, description: 'Conflict: terminated by other getUpdates request' }); }
                else { x.status = 200; x.responseText = JSON.stringify({ ok: true, result: { url: '', pending_update_count: 3 } }); }
                x.onload();
            });
        }
        const C = page(stC, XC, opt);
        hello(C, 'tvA', true); hello(C, 'tvB', false, true);
        C._poll(); await until(() => C._lead().held, 1000);
        const c0 = cGets;
        for (let i = 0; i < 4; i++) await tick(C);                           // 90 с: первому в очереди уже пора, нам — нет
        await sleep(2200);
        const cEarly = cGets === c0;
        await tick(C); await sleep(2200);                                    // 120 с ≥ 45 + 60 — наша очередь
        t('очередь на бота: впереди ТВ на экране — ждём на минуту дольше (главный в очереди не считается)', cEarly && cGets > c0);
        stC.bs_tg_chat = '';

        // ТВ на боте один: 409 — от своей службы, как раньше: getWebhookInfo не спрашиваем, через минуту пробуем снова
        const stS = { bs_tg_token: TOKEN, bs_tg_chat: '1', bs_tv_id: 'tvS', bs_tg_offset: '206' };
        const sc = { gu: 0, wh: 0 };
        function XS() {
            const x = this; x.setRequestHeader = () => {}; x.getResponseHeader = () => null; x.open = (m, u) => { x.url = u; };
            x.send = () => { if (/getUpdates/.test(x.url)) sc.gu++; if (/getWebhookInfo/.test(x.url)) sc.wh++; };   // ответа нет — опрос «висит»
        }
        const S1 = page(stS, XS, opt);
        S1._onConflict();
        t('один ТВ: «уступил» не действует', !S1._lead().held);
        await tick(S1); await tick(S1); await sleep(100);
        t('один ТВ: getWebhookInfo не спрашиваем (лишние запросы)', sc.wh === 0);
        S1._poll();
        t('один ТВ: после паузы опрашивает снова, как раньше', sc.gu === 1);
        stS.bs_tg_chat = '';
        await sleep(500);

        /* случай 2: Lampa на ТВ «Б» закрыта — смотрит его служба (раз в watch; в тесте 150 мс, подряд дольше 250 мс; после 409 — 2,5 с) */
        Object.assign(botCfg.bot, { watch: 150, watchSpan: 250, takeCool: 2500 });
        await until(() => A._lead().isLeader && tg.held, 2000);
        const offA = () => +stA.bs_tg_offset;
        await ask('POST', '/alive', { away: true, offset: offA(), cfg: CFG({ leader: false, others: 1 }) });
        const svW = () => whOf('').length, SP0 = gets('');
        const W0 = svW();
        await sleep(1200);
        const gaps = whOf('').slice(-5).map((w, i, a) => i ? w.at - a[i - 1].at : 999);
        t('служба Б (Lampa закрыта), главный жив: смотрит getWebhookInfo, бота не берёт', svW() > W0 && gets('') === SP0 && !ST().loop.takeover && A._lead().isLeader);
        t('служба: getWebhookInfo не чаще раза в watch', gaps.every(g => g >= 140));
        dead.A2 = true;                                                     // главный снова пропал без «bye»
        await sleep(450);
        const tPush = Date.now();
        tgPush(upd(206), upd(207));
        await until(() => ST().loop.takeover && Q().some(i => i.u.update_id === 207), 4000);
        t('главный пропал, Lampa Б закрыта: служба Б ведёт бота сама (не раньше watchSpan)', ST().loop.takeover && Date.now() - tPush >= 250 && gets('') > SP0 &&
            Q().filter(i => i.u.update_id === 206 || i.u.update_id === 207).length === 2);
        await until(() => tg.q.length === 0, 2000);
        // главный вернулся: его опрос обрывает опрос службы (409) — служба уступает и takeCool в Telegram не смотрит
        A = page(stA, XW('A3'), opt);
        hello(A, 'tvB', false, false);
        A._poll();
        await until(() => A._lead().isLeader && !ST().loop.takeover && ST().loop.yielded, 4000);
        t('вернувшийся главный ведёт бота, служба Б уступила (409)', A._lead().isLeader && !ST().loop.takeover && ST().loop.yielded && ST().loop.coolUntil > SV._test.mono());
        tgPush(upd(208));
        await until(() => tg.q.length === 0 && stA.bs_tg_offset === '209', 3000);
        const SP1 = gets(''), W1 = svW(), coolLeft = ST().loop.coolUntil - SV._test.mono();
        await sleep(Math.max(0, coolLeft - 150));
        t('после 409 служба takeCool не смотрит getWebhookInfo', coolLeft > 1000 && svW() === W1);
        await sleep(900);
        t('после takeCool — снова смотрит, главный жив: без пинг-понга, опрашивает один', svW() > W1 && gets('') === SP1 && !ST().loop.takeover && A._lead().isLeader);
        const dl2 = {};
        tg.deliv.forEach(d => d.ids.forEach(id => { (dl2[id] = dl2[id] || []).push(d.who); }));
        t('служба ↔ страница: апдейты не потерялись и не пришли дважды', [206, 207, 208].every(id => dl2[id] && dl2[id].length === 1) && dl2[206][0] === '' && dl2[208][0] === 'A3');
        await ask('POST', '/alive', { offset: offA(), cfg: CFG({ leader: false, others: 1 }) });
        t('своя страница вернулась — служба не ведёт бота за другого', !ST().loop.takeover && !ST().loop.yielded);
        stA.bs_tg_chat = '';
        delete botCfg.bot.watch; delete botCfg.bot.watchSpan; delete botCfg.bot.takeCool;
        MAP[1][1] = UPB + '/';
        await sleep(300);
    }
    tgSrv.close();
    try { fs.rmSync(dir2, { recursive: true, force: true }); } catch (e) {}

    {
    /* ---- подключение с телефона по Wi-Fi (служба v3) и запасные серверы ntfy ---- */
    // свои «серверы ntfy»: /r<номер>/<тема> — mode[номер] — что отвечать на публикацию (200, 429, 500)
    const relay = { mode: [200, 200, 200, 200], posts: [], gets: [], msgs: {}, n: 0 };
    const rsrv = http.createServer((req, res) => {
        const parts = []; req.on('data', d => parts.push(d)); req.on('end', () => {
            const m = /^\/r(\d)\/([\w-]+)(\/json)?/.exec(req.url), b = Buffer.concat(parts).toString();
            if (!m) { res.writeHead(404); return res.end(); }
            const i = +m[1], key = i + '/' + m[2];
            res.setHeader('Access-Control-Allow-Origin', '*');
            if (req.method === 'POST') {
                relay.posts.push({ i, topic: m[2], b });
                // 'abort' — начали отвечать и оборвали соединение (у ответа 'aborted', 'end' не будет)
                if (relay.mode[i] === 'abort') { res.writeHead(200, { 'Content-Length': '100' }); res.write('{'); return setTimeout(() => res.socket.destroy(), 20); }
                if (relay.mode[i] !== 200) { res.writeHead(relay.mode[i], { 'Content-Type': 'application/json' }); return res.end('{"code":42901,"error":"limit reached"}'); }
                (relay.msgs[key] = relay.msgs[key] || []).push({ id: 'm' + (++relay.n), b });
                res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end('{"id":"x"}');
            }
            relay.gets.push({ i, topic: m[2], u: req.url });
            const since = (/since=([^&]+)/.exec(req.url) || [])[1] || '', all = relay.msgs[key] || [], at = all.findIndex(x => x.id === since);
            res.writeHead(200, { 'Content-Type': 'application/x-ndjson' });
            res.end(all.slice(at + 1).map(x => JSON.stringify({ event: 'message', id: x.id, message: x.b })).join('\n') + (all.length ? '\n' : ''));
        });
    });
    await new Promise(r2 => rsrv.listen(0, '127.0.0.1', r2));
    const RB = 'http://127.0.0.1:' + rsrv.address().port;
    const relayPut = (i, topic, b) => { const key = i + '/' + topic; (relay.msgs[key] = relay.msgs[key] || []).push({ id: 'm' + (++relay.n), b }); };
    const resetRelay = () => { relay.mode = [200, 200, 200, 200]; relay.posts.length = 0; relay.gets.length = 0; relay.msgs = {}; };
    // страница: Telegram — снова UPB, ntfy.sh и запасные — в свои /r0/../r3/
    MAP[1][1] = UPB + '/'; MAP[2][1] = RB + '/r0/';
    MAP.push(['https://ntfy.envs.net/', RB + '/r1/'], ['https://ntfy.adminforge.de/', RB + '/r2/'], ['https://ntfy.hostux.net/', RB + '/r3/']);
    t('запасные ntfy: в службе и на странице — один и тот же список, первым ntfy.sh', SV._test.RELAYS.join() === legacy._relays.join() && legacy._relays[0] === 'https://ntfy.sh/' && legacy._relays.length === 4);
    const pairHtml = fs.readFileSync(path.join(__dirname, '..', 'docs', 'pair.html'), 'utf8');
    t('docs/pair.html: вид TV Installer (те же цвета и раскладка, что у страницы с ТВ), без внешних файлов', ['#000000', '#1B1C1F', '#565A62', '#4599FF', '#11374F', '#0E3B2E', '#4A1E22', '#4A3313', '#F2F3F5', '#A6ABB3'].every(c => pairHtml.indexOf(c) >= 0) &&
        /Bahnschrift/.test(pairHtml) && /max-width: 420px/.test(pairHtml) && !/<(script|link|img)[^>]+(src|href)=/i.test(pairHtml) && Buffer.byteLength(pairHtml) < 20480);
    t('запасные ntfy: docs/pair.html — тот же список', legacy._relays.every(u => pairHtml.indexOf("'" + u + "'") >= 0));

    const dir3 = fs.mkdtempSync(path.join(os.tmpdir(), 'lampa-pair-'));
    const PP = 20400 + Math.floor(Math.random() * 3000);
    const pairCfg = { ports: [PP, PP + 1], host: '127.0.0.1', ttl: 60000, tries: 10, after: 200, wait: 5000 };
    const lanCfg = { port: SVP, dir: dir3, log: false, lanIp: '127.0.0.1', pair: pairCfg,
        up: { tg: UPB + '/', ntfy: RB + '/r0/', relays: [RB + '/r0/', RB + '/r1/'], groq: UPB + '/groq/', gemini: UPB + '/gemini/', openrouter: UPB + '/or/' } };
    await new Promise(r2 => SV._test.stop(r2)); SV._test.config(lanCfg); await new Promise(r2 => SV._test.start(r2));
    keyDir = dir3;
    const lanBodies = [];
    const lan = (method, p, body, headers, port) => new Promise(res => {
        const b = body === undefined ? null : Buffer.from(body);
        const rq = http.request({ host: '127.0.0.1', port: port || PP, agent: false, method, path: p, headers: Object.assign(b ? { 'Content-Length': b.length } : {}, headers || {}) }, x => {
            const parts = []; x.on('data', d => parts.push(d)); x.on('end', () => { const s = Buffer.concat(parts).toString(); lanBodies.push(s); res({ st: x.statusCode, h: x.headers, s }); });
        });
        rq.on('error', e => res({ st: 0, e })); rq.end(b || undefined);
    });
    const SEC = 'abcdefghjkmnpqrstuvw23';
    t('по Wi-Fi: по умолчанию — 0.0.0.0, порты 8898..8901, 15 минут, 10 неверных', SV._test.PAIR.host === '0.0.0.0' && SV._test.PAIR.ports.join() === '8898,8899,8900,8901' && SV._test.PAIR.ttl === 15 * 60000 && SV._test.PAIR.tries === 10);
    t('по Wi-Fi: /health — версия 5', (await ask('GET', '/health')).j.v === 5);
    t('по Wi-Fi: /pair/start без ключа — 401', (await ask('POST', '/pair/start', { secret: SEC }, { 'X-Lampa-Key': '' })).st === 401);
    t('по Wi-Fi: /pair/start — секрет короткий или не [a-z0-9] — 400', (await ask('POST', '/pair/start', { secret: 'abc' })).st === 400 && (await ask('POST', '/pair/start', { secret: 'ABCDEFGHIJKLMNOPQRS' })).st === 400);
    t('по Wi-Fi: до /pair/start сервера для телефона нет', (await lan('GET', '/p/' + SEC)).st === 0 && (await ask('GET', '/pair/status')).j.open === false);
    r = await ask('POST', '/pair/start', { secret: SEC });
    t('по Wi-Fi: /pair/start — порт и адрес ТВ в сети', r.st === 200 && r.j.ok && r.j.port === PP && r.j.ip === '127.0.0.1');
    r = await ask('GET', '/pair/status');
    t('по Wi-Fi: /pair/status — открыт, токена ещё нет', r.st === 200 && r.j.open === true && r.j.got === false);
    let LP = await lan('GET', '/p/' + SEC);
    t('по Wi-Fi: страница для телефона — по-русски по умолчанию, поле и «Отправить», без скриптов и внешних файлов', LP.st === 200 && /text\/html/.test(LP.h['content-type']) && /<html lang="ru">/.test(LP.s) &&
        /Токен бота от @BotFather/.test(LP.s) && />Отправить</.test(LP.s) && !/<script|src=|<link/i.test(LP.s) && /default-src 'none'/.test(LP.h['content-security-policy']) && LP.h['referrer-policy'] === 'no-referrer' && !LP.h['access-control-allow-origin']);
    t('по Wi-Fi: страница в цветах TV Installer (Ink, InkElevated, Sky, контур, текст), значок — встроенный SVG, ни одного внешнего адреса, меньше 10 КБ',
        ['#000000', '#1B1C1F', '#26282C', '#565A62', '#4599FF', '#11374F', '#CDE7FF', '#F2F3F5', '#A6ABB3'].every(c => LP.s.indexOf(c) >= 0) && /<svg[^>]*stroke="#4599FF"/.test(LP.s) &&
        /Bahnschrift/.test(LP.s) && !/https?:\/\//.test(LP.s) && /max-width:420px/.test(LP.s) && Buffer.byteLength(LP.s) < 10240 && (LP.s.match(/class="n"/g) || []).length === 3);
    const langOf = async al => { const x = await lan('GET', '/p/' + SEC, undefined, { 'Accept-Language': al }); return (/<html lang="(\w+)">/.exec(x.s) || [])[1] + '|' + (/Yuborish/.test(x.s) ? 'uz' : />Send</.test(x.s) ? 'en' : />Отправить</.test(x.s) ? 'ru' : '?'); };
    t('по Wi-Fi: язык страницы — по Accept-Language (ru / en / uz), остальное — ru', (await langOf('en-US,en;q=0.9')) === 'en|en' && (await langOf('uz-UZ,uz;q=0.9,ru;q=0.8')) === 'uz|uz' &&
        (await langOf('de-DE,de;q=0.9,en;q=0.8')) === 'en|en' && (await langOf('fr-FR')) === 'ru|ru' && (await langOf('ru-RU')) === 'ru|ru');
    t('по Wi-Fi: на сервере для телефона есть только /p/<секрет> — остальное 404', (await lan('GET', '/')).st === 404 && (await lan('GET', '/health')).st === 404 &&
        (await lan('GET', '/pair/status')).st === 404 && (await lan('PUT', '/p/' + SEC, 'x')).st === 404 && (await lan('GET', '/p/' + SEC + '/x')).st === 404);
    t('по Wi-Fi: неверный секрет — 404', (await lan('GET', '/p/' + SEC.slice(0, -1) + 'x')).st === 404 && SV._test.pair().bad === 1);
    const FORMH = { 'Content-Type': 'application/x-www-form-urlencoded' };
    LP = await lan('POST', '/p/' + SEC, 'token=abc', FORMH);
    t('по Wi-Fi: не похоже на токен — 400 и подсказка, к Telegram не ходили', LP.st === 400 && /не похоже на токен/.test(LP.s) && !seen.some(s => /\/botabc\//.test(s.u)));
    t('по Wi-Fi: тело больше 4 КБ — 413', (await lan('POST', '/p/' + SEC, 'token=' + 'a'.repeat(5000), FORMH)).st === 413);
    const BADTOK = '987654321:' + 'B'.repeat(35);
    LP = await lan('POST', '/p/' + SEC, 'token=' + encodeURIComponent(BADTOK), Object.assign({ 'Accept-Language': 'en' }, FORMH));
    t('по Wi-Fi: Telegram не принял токен — «проверьте и вставьте ещё раз» (на языке телефона), токен не сохранён и не показан', LP.st === 400 && /Telegram didn't accept the token/.test(LP.s) &&
        LP.s.indexOf(BADTOK) < 0 && seen.some(s => s.u === '/bot' + BADTOK + '/getMe') && !fs.existsSync(path.join(dir3, 'secrets.json')) && (await ask('GET', '/pair/status')).j.got === false);
    LP = await lan('POST', '/p/' + SEC, ' ' + TOKEN + '\n', { 'Content-Type': 'text/plain' });
    t('по Wi-Fi: токен принят (просто текстом) — «Готово», токена в ответе нет', LP.st === 200 && /✅ Готово\. Теперь напишите своему боту в Telegram любое сообщение/.test(LP.s) && LP.s.indexOf(TOKEN) < 0);
    t('по Wi-Fi: токен проверен у Telegram (getMe) и сохранён секретом tg — в файле службы', seen.some(s => s.u === '/bot' + TOKEN + '/getMe') && JSON.parse(fs.readFileSync(path.join(dir3, 'secrets.json'), 'utf8')).tg === TOKEN);
    r = await ask('GET', '/pair/status');
    t('по Wi-Fi: /pair/status — got, без токена', r.j.got === true && r.s.indexOf(TOKEN) < 0 && (await ask('GET', '/health')).j.has.tg === true);
    t('по Wi-Fi: после токена сервер для телефона закрылся сам', await until(() => !SV._test.pair().open, 2000) && (await lan('GET', '/p/' + SEC)).st === 0 && (await ask('GET', '/pair/status')).j.open === false);
    t('по Wi-Fi: ни один ответ (службы и для телефона) не содержит токена', !lanBodies.some(b => b.indexOf(TOKEN) >= 0) && !bodies.some(b => b.indexOf(TOKEN) >= 0));
    // 10 неверных адресов — сервер закрывается
    await ask('POST', '/pair/start', { secret: SEC });
    for (let i = 0; i < 9; i++) await lan('GET', '/p/wrongsecret' + i);
    const ok9 = (await lan('GET', '/p/' + SEC)).st === 200 && SV._test.pair().open;
    await lan('GET', '/p/wrongsecret9');
    t('по Wi-Fi: после 10 неверных секретов сервер закрывается (и верный уже не открыть)', ok9 && await until(() => !SV._test.pair().open, 2000) && (await lan('GET', '/p/' + SEC)).st === 0);
    // /pair/stop и время жизни
    await ask('POST', '/pair/start', { secret: SEC });
    r = await ask('POST', '/pair/stop', {});
    const r2s = await ask('POST', '/pair/stop', { secret: 'x'.repeat(SEC.length) });
    t('по Wi-Fi: /pair/stop без секрета или с чужим — не закрывает (старый запрос не закроет новое окно)', r.st === 200 && r.j.closed === false && r2s.j.closed === false && SV._test.pair().open);
    r = await ask('POST', '/pair/stop', { secret: SEC });
    t('по Wi-Fi: /pair/stop — закрыт', r.st === 200 && r.j.ok && r.j.closed === true && !SV._test.pair().open && (await lan('GET', '/p/' + SEC)).st === 0);
    pairCfg.ttl = 300;
    await ask('POST', '/pair/start', { secret: SEC });
    const openT = SV._test.pair().open;
    await sleep(500);
    t('по Wi-Fi: через ttl (15 минут) закрывается сам', openT && !SV._test.pair().open && (await lan('GET', '/p/' + SEC)).st === 0);
    pairCfg.ttl = 60000;
    // порт занят — следующий; все заняты — 503
    const busy1 = http.createServer(() => {}); await new Promise(r2 => busy1.listen(PP, '127.0.0.1', r2));
    r = await ask('POST', '/pair/start', { secret: SEC });
    t('по Wi-Fi: порт занят — следующий', r.st === 200 && r.j.port === PP + 1 && (await lan('GET', '/p/' + SEC, undefined, {}, PP + 1)).st === 200);
    await ask('POST', '/pair/stop', { secret: SEC });
    const busy2 = http.createServer(() => {}); await new Promise(r2 => busy2.listen(PP + 1, '127.0.0.1', r2));
    r = await ask('POST', '/pair/start', { secret: SEC });
    t('по Wi-Fi: все порты заняты — 503', r.st === 503 && r.j.error === 'port' && !SV._test.pair().open);
    // страница: все порты заняты — /pair/start не удался — сразу QR через ntfy
    const modals = [], qrs = [], dollars = [];
    const $f = html => { const o = { html: String(html), texts: {}, find: sel => ({ 0: {}, text: x => { o.texts[sel] = x; } }) }; dollars.push(o); return o; };
    const lampaP = Object.assign({}, tz.Lampa, { Modal: { open: o => modals.push(o), close() {} }, Controller: { enabled: () => ({ name: 'settings_component' }), toggle() {} },
        Utils: { qrcode: u => qrs.push(u) }, Noty: { show() {} }, SettingsApi: null });
    const fastTimers = { setInterval: f => setInterval(f, 60), clearInterval: h => clearInterval(h), $: $f, document: { hidden: false } };
    const pageP = (st, log) => page(st, mkXHR({ log }), Object.assign({}, tz, { Lampa: lampaP }, fastTimers));
    const xp = [], stP0 = { bs_tv_id: 'tvP' };
    const P0 = pageP(stP0, xp);
    P0._svcStart(); await until(() => P0._svc.up);
    P0._pairPhone(); await until(() => modals.length === 1);
    t('страница: /pair/start не удался (порты заняты) — сразу QR на pair.html (ntfy), без кнопки «Другой способ»', xp.some(x => /\/pair\/start$/.test(x.url)) && /^https:\/\/sunic007\.github\.io\/lampa-samsung\/pair\.html#lampa-[a-z0-9]+\.[a-z0-9]{22}$/.test(qrs[0]) && !modals[0].buttons);
    P0._pairStop();
    busy1.close(); busy2.close();
    // страница: служба старая (v2) / нет службы — QR через ntfy, /pair/start не спрашиваем
    const xo = [], Pold = pageP({ bs_tv_id: 'tvO' }, xo);
    Pold._svc.up = true; Pold._svc.v = 2; Pold._svc.store = 'ok';
    Pold._pairPhone();
    const Pnone = pageP({ bs_tv_id: 'tvN' }, xo);
    Pnone._pairPhone();
    t('страница: служба старая (v2) или её нет — QR на pair.html, /pair/start не спрашиваем', modals.length === 3 && /pair\.html#/.test(qrs[1]) && /pair\.html#/.test(qrs[2]) && !xo.some(x => /\/pair\//.test(x.url)));
    Pold._pairStop(); Pnone._pairStop();
    // страница: по Wi-Fi от QR до первого сообщения боту
    await ask('POST', '/forget', {});
    const xl = [], stP = { bs_tv_id: 'tvP', bs_tg_offset: '777' };
    const P1 = pageP(stP, xl);
    P1._svcStart(); await until(() => P1._svc.up && P1._svc.v === 5);
    P1._pairPhone(); await until(() => modals.length === 4);
    const lanUrl = qrs[3], lanM = /^http:\/\/127\.0\.0\.1:(\d+)\/p\/([a-z0-9]{22})$/.exec(lanUrl || ''), dl = dollars[dollars.length - 1];
    t('страница: служба v3 — QR на http://<ip ТВ>:<порт>/p/<секрет>, под QR — «Телефон — в той же Wi-Fi, что и телевизор»', !!lanM && +lanM[1] === PP && /Телефон — в той же Wi-Fi, что и телевизор/.test(dl.html) && SV._test.pair().open);
    t('страница: по Wi-Fi — кнопка «Не открывается? Другой способ»', modals[3].buttons && modals[3].buttons[0].name === 'Не открывается? Другой способ');
    await sleep(200);
    t('страница: ждёт токен через /pair/status, ntfy не спрашивает', xl.some(x => /\/pair\/status$/.test(x.url)) && !xl.some(x => /ntfy|\/r\d\//.test(x.url) || x.url.indexOf(RB) === 0 || /^https:\/\/ntfy/.test(x.url)));
    LP = await lan('POST', '/p/' + lanM[2], 'token=' + encodeURIComponent(TOKEN), Object.assign({ 'Accept-Language': 'uz' }, FORMH));
    t('телефон: токен по Wi-Fi — «Tayyor» (по-узбекски)', LP.st === 200 && /✅ Tayyor/.test(LP.s) && LP.s.indexOf(TOKEN) < 0);
    await until(() => P1._pairNow() && P1._pairNow().stage === 'chat');
    t('страница: got — номер апдейта прежнего бота стёрт', !('bs_tg_offset' in stP));
    t('страница: got — токена у страницы нет, метка bs_tg_svc, ждём первое сообщение боту', P1._pairNow() && P1._pairNow().stage === 'chat' && stP.bs_tg_svc === '1' && !('bs_tg_token' in stP) && stP.bs_tg_chat === '' &&
        xl.some(x => x.url === 'http://127.0.0.1:8897/tg/getMe'));
    await until(() => P1._svc.d);
    t('страница: тема канала ТВ — от службы (/derive), как после переноса', P1._svc.d && P1._busTopic() === legacy._busTopic());
    updates = [{ update_id: 40, message: { message_id: 9, chat: { id: 77, type: 'private' }, from: { id: 77 }, text: 'привет', date: Math.floor(Date.now() / 1000) } }];
    await until(() => stP.bs_tg_chat === '77' && !P1._pairNow(), 4000);
    updates = [];
    t('страница: первое сообщение боту — чат запомнен, подключение закончено (getUpdates через службу)', stP.bs_tg_chat === '77' && !P1._pairNow() && xl.some(x => x.url === 'http://127.0.0.1:8897/tg/getUpdates'));
    await until(() => tgBody && /chat_id=77/.test(tgBody), 2000);
    t('страница: «✅ Lampa подключена» — в чат через службу; токена у страницы нет', /chat_id=77/.test(tgBody || '') && !JSON.stringify(stP).includes(TOKEN));
    // «Другой способ»: QR через ntfy, сервер для телефона закрыт
    const P2l = pageP({ bs_tv_id: 'tvQ' }, []);
    P2l._svcStart(); await until(() => P2l._svc.up);
    const mBefore = modals.length;
    P2l._pairPhone(); await until(() => modals.length === mBefore + 1 && SV._test.pair().open);
    modals[modals.length - 1].buttons[0].onSelect();
    t('страница: «Другой способ» — новое окно с QR на pair.html, сервер для телефона закрыт (/pair/stop)', modals.length === mBefore + 2 && /pair\.html#/.test(qrs[qrs.length - 1]) && !modals[modals.length - 1].buttons &&
        await until(() => !SV._test.pair().open, 2000) && P2l._pairNow() && !P2l._pairNow().lan);
    P2l._pairStop();
    // отмена (назад) — сервер закрыт
    P2l._pairPhone(); await until(() => SV._test.pair().open);
    modals[modals.length - 1].onBack();
    t('страница: отмена — /pair/stop, сервер для телефона закрыт', await until(() => !SV._test.pair().open, 2000) && !P2l._pairNow());

    // служба /join: ntfy.sh ответил 429 — запасной
    updates = [{ update_id: 50, message: { message_id: 10, chat: { id: 1, type: 'private' }, text: 'K2M3 N4P5 Q6R7', date: 1 } }];
    await ask('POST', '/secret', { name: 'tg', value: TOKEN });
    await ask('POST', '/tg/getUpdates', 'offset=1&timeout=0', { 'Content-Type': 'application/x-www-form-urlencoded' });
    updates = [];
    resetRelay(); relay.mode[0] = 429;
    r = await ask('POST', '/join', { code: 'K2M3N4P5Q6R7', chat: '1' });
    t('служба /join: ntfy.sh — 429, токен ушёл в запасной сервер (зашифрован)', r.st === 200 && r.j.ok && r.j.relay === 1 && relay.posts.map(x => x.i).join() === '0,1' &&
        relay.posts[1].topic === legacy._joinTopic('K2M3N4P5Q6R7') && relay.posts[1].b.indexOf(TOKEN) < 0);
    // ответы серверов оборвались — /join не висит, а код остаётся: можно повторить; доставлено — код стёрт
    updates = [{ update_id: 51, message: { message_id: 11, chat: { id: 1, type: 'private' }, text: 'M2N3 P4Q5 R6S7', date: 1 } }];
    await ask('POST', '/tg/getUpdates', 'offset=1&timeout=0', { 'Content-Type': 'application/x-www-form-urlencoded' });
    updates = [];
    resetRelay(); relay.mode = ['abort', 'abort', 'abort', 'abort'];
    r = await ask('POST', '/join', { code: 'M2N3P4Q5R6S7', chat: '1' });
    t('служба /join: ответы оборвались — 502, а не тишина; код не стёрт', r.st === 502 && !r.j.ok && !!SV._test.codes()['M2N3P4Q5R6S7'] && !SV._test.codes()['M2N3P4Q5R6S7'].busy);
    resetRelay();
    r = await ask('POST', '/join', { code: 'M2N3P4Q5R6S7', chat: '1' });
    t('служба /join: повтор доставлен — теперь код стёрт', r.st === 200 && r.j.ok && !SV._test.codes()['M2N3P4Q5R6S7']);

    // страница: relayPost — 429 и 5xx — дальше; принявший — в ответе
    resetRelay(); relay.mode = [429, 500, 200, 200];
    const T1 = page({ bs_tg_token: TOKEN, bs_tg_chat: '1', bs_tv_id: 'tvR' }, mkXHR(), fastTimers);
    let rp = null; T1._relayPost('lampa-x', 'hi', 0, (st, i) => { rp = [st, i]; });
    await until(() => rp);
    t('relayPost: 429 и 500 — следующий сервер, ответ — принявший', rp[0] === 200 && rp[1] === 2 && relay.posts.map(x => x.i).join() === '0,1,2');
    resetRelay(); relay.mode = [429, 429, 429, 429]; rp = null;
    T1._relayPost('lampa-x', 'hi', 0, (st, i) => { rp = [st, i]; }); await until(() => rp);
    t('relayPost: все не приняли — -1 и 429', rp[0] === 429 && rp[1] === -1 && relay.posts.length === 4);
    // канал ТВ: ntfy.sh — 429 — запасной, запомнен, слушаем его и ntfy.sh
    resetRelay(); relay.mode[0] = 429;
    const stB = { bs_tg_token: TOKEN, bs_tg_chat: '1', bs_tv_id: 'tvB' };
    const PB = page(stB, mkXHR(), fastTimers);
    PB._busSend({ t: 'who' });
    await until(() => stB.bs_tg_relay === '1');
    await until(() => relay.posts.length >= 3, 2000);
    const busTopic = legacy._busTopic(), openB = b => legacy._crypt.open(legacy._busKey(), JSON.parse(b));
    t('канал ТВ: ntfy.sh ответил 429 — сообщение ушло в запасной, он запомнен (bs_tg_relay)', stB.bs_tg_relay === '1' && relay.posts.slice(0, 2).map(x => x.i).join() === '0,1' && relay.posts.every(x => x.topic === busTopic) && /"t":"who"/.test(openB(relay.posts[1].b)));
    t('канал ТВ: перешёл сам — «мы на сервере 1» и на ntfy.sh (его слушают все)', relay.posts.length === 3 && relay.posts[2].i === 0 && (m => m.t === 'relay' && m.r === 1)(JSON.parse(openB(relay.posts[2].b))));
    await until(() => relay.gets.some(g => g.i === 1 && g.topic === busTopic) && relay.gets.some(g => g.i === 0 && g.topic === busTopic), 2000);
    t('канал ТВ: слушаем запомненный сервер и ntfy.sh', Object.keys(PB._busStreams()).sort().join() === '0,1' && relay.gets.some(g => g.i === 1) && relay.gets.some(g => g.i === 0));
    relay.posts.length = 0;
    PB._busSend({ t: 'who' }); await until(() => relay.posts.length);
    t('канал ТВ: дальше — сразу в запомненный', relay.posts.map(x => x.i).join() === '1');
    // другой ТВ на ntfy.sh (нас не слышит) — говорим ему, где мы; он переходит
    relay.mode[0] = 200; relay.posts.length = 0;
    relayPut(0, busTopic, JSON.stringify(legacy._crypt.seal(legacy._busKey(), JSON.stringify({ t: 'hello', from: 'tvC', name: 'Кухня', ts: Date.now() }))));
    await until(() => relay.posts.some(x => x.i === 0), 8000);
    const tell = relay.posts.filter(x => x.i === 0).map(x => JSON.parse(openB(x.b)));
    t('канал ТВ: сообщение по ntfy.sh от ТВ, который нас не слышит, — ему «мы на сервере 1»', tell.length === 1 && tell[0].t === 'relay' && tell[0].r === 1 && tell[0].from === 'tvB');
    const stC = { bs_tg_token: TOKEN, bs_tg_chat: '1', bs_tv_id: 'tvC' };
    const PC2 = page(stC, mkXHR(), fastTimers);
    PC2._busStart();
    await until(() => stC.bs_tg_relay === '1', 3000);
    t('канал ТВ: ТВ на ntfy.sh получил «relay» — перешёл и слушает тот же запасной', stC.bs_tg_relay === '1' && await until(() => Object.keys(PC2._busStreams()).sort().join() === '0,1', 2000));
    PB._busStop(); PC2._busStop();
    // запасной 1 тоже упёрся в лимит — переходим на 2 и говорим об этом на ntfy.sh и на прежнем (1): ТВ, слушающие 1, услышат
    resetRelay(); relay.mode[1] = 429;
    const stD = { bs_tg_token: TOKEN, bs_tg_chat: '1', bs_tv_id: 'tvD', bs_tg_relay: '1' };
    const PD = page(stD, mkXHR(), fastTimers);
    PD._busSend({ t: 'who' });
    await until(() => stD.bs_tg_relay === '2' && relay.posts.length >= 4, 3000);
    const ann = relay.posts.slice(2).map(x => ({ i: x.i, m: JSON.parse(openB(x.b)) }));
    t('канал ТВ: сменил запасной — «relay» и на ntfy.sh, и на прежнем сервере', stD.bs_tg_relay === '2' && relay.posts.slice(0, 2).map(x => x.i).join() === '1,2' &&
        ann.map(a => a.i).sort().join() === '0,1' && ann.every(a => a.m.t === 'relay' && a.m.r === 2));
    // услышал «relay» от другого ТВ — переходит молча (не пересказывает: иначе два ТВ перекидывали бы друг друга)
    resetRelay();
    const stE = { bs_tg_token: TOKEN, bs_tg_chat: '1', bs_tv_id: 'tvE', bs_tg_relay: '1' };
    const PE = page(stE, mkXHR(), fastTimers);
    PE._onBus({ t: 'relay', r: 2, from: 'tvD' });
    await sleep(300);
    t('канал ТВ: «relay» от другого ТВ — перешёл, сам ничего не публикует', stE.bs_tg_relay === '2' && relay.posts.length === 0);
    PD._busStop(); PE._busStop();

    // QR через ntfy: ТВ слушает тему на всех серверах по очереди; токен пришёл в запасной
    resetRelay();
    const stR = { bs_tv_id: 'tvR2' };
    const PR2 = page(stR, mkXHR({ svcDown: true }), Object.assign({ Lampa: lampaP }, fastTimers));
    PR2._pairPhone();
    const rq = PR2._pairNow(), relayUrl = qrs[qrs.length - 1];
    t('QR через ntfy: без службы — QR на pair.html', /pair\.html#/.test(relayUrl) && rq && !rq.lan);
    // docs/pair.html в песочнице: ntfy.sh — 429, запасной принял
    const runPair = (hash, langs) => {
        const els = {}; ['h', 'sub', 's1', 's2', 's3', 'lbl', 'b', 's', 't'].forEach(id => { els[id] = { id, innerHTML: '', textContent: '', className: '', value: '' }; });
        const ctx = { console, JSON, String, Math, Array, Object, parseInt, encodeURIComponent, decodeURIComponent, unescape, escape, setTimeout, Uint8Array,
            btoa: s => Buffer.from(s, 'binary').toString('base64'), atob: s => Buffer.from(s, 'base64').toString('binary'),
            document: { getElementById: id => els[id], documentElement: {} }, location: { hash }, navigator: { languages: langs || ['ru-RU'], language: (langs || ['ru'])[0] }, XMLHttpRequest: mkXHR() };
        ctx.window = ctx; ctx.crypto = nodeCrypto.webcrypto;
        vm.createContext(ctx); vm.runInContext(/<script>([\s\S]*)<\/script>/.exec(pairHtml)[1], ctx);
        return els;
    };
    await until(() => relay.gets.filter(g => g.topic === rq.topic).length >= 4, 3000);          // ТВ уже опросил все серверы
    relay.mode[0] = 429;
    const ph = runPair('#' + relayUrl.split('#')[1]);
    ph.t.value = ' ' + TOKEN + ' ';
    ph.b.onclick.call(ph.b);
    await until(() => /ok|err/.test(ph.s.className), 3000);
    t('pair.html: ntfy.sh — 429 — молча в запасной; человеку — только «Отправлено»', ph.s.className === 'm ok' && /Отправлено/.test(ph.s.textContent) && relay.posts.map(x => x.i).join() === '0,1' && relay.posts[1].b.indexOf(TOKEN) < 0);
    await until(() => stR.bs_tg_secret === TOKEN, 6000);
    t('QR через ntfy: ТВ нашёл токен на запасном сервере (опрос всех по очереди)', stR.bs_tg_secret === TOKEN && !stR.bs_tg_token && [0, 1, 2, 3].every(i => relay.gets.some(g => g.i === i && g.topic === rq.topic)));
    const g4 = relay.gets.filter(g => g.topic === rq.topic).slice(0, 4).map(g => g.i).join();
    t('QR через ntfy: по одному серверу в такт — 0, 1, 2, 3', g4 === '0,1,2,3');
    PR2._pairStop();
    resetRelay(); relay.mode = [429, 429, 500, 429];
    const ph2 = runPair('#lampa-abcdefghjk.' + SEC, ['en-US']);
    ph2.t.value = TOKEN; ph2.b.onclick.call(ph2.b);
    await until(() => /ok|err/.test(ph2.s.className), 3000);
    t('pair.html: все серверы не приняли — понятный текст про лимит (на языке телефона), только в конце', ph2.s.className === 'm err' && /daily limit/.test(ph2.s.textContent) && relay.posts.filter(x => x.topic === 'lampa-abcdefghjk').map(x => x.i).join() === '0,1,2,3' && ph2.b.textContent === 'Send to TV' && ph2.h.textContent === 'Connect a Telegram bot');
    // второй ТВ по коду: ответ в запасном сервере — найден
    resetRelay();
    const stJ = { bs_tv_id: 'tvJ' };
    const PJ = page(stJ, mkXHR({ svcDown: true }), Object.assign({ Lampa: lampaP }, fastTimers));
    PJ._pairJoin();
    const jq = PJ._pairNow();
    stJ.bs_tg_offset = '777';                                         // номер от прежнего бота
    await until(() => relay.posts.some(x => x.topic === jq.topic), 4000);
    const hi = relay.posts.filter(x => x.topic === jq.topic).map(x => JSON.parse(x.b));
    t('второй ТВ по коду: 6 цифр, в теме кода — только открытый ключ (hi4), без секретов', /^\d{6}$/.test(jq.code) && jq.topic === legacy._join4.topic(jq.code) &&
        hi.length === 1 && hi[0].t === 'hi4' && legacy._crypt.unb64(hi[0].pk).length === 32 && Object.keys(hi[0]).sort().join() === 'pk,t,ts');
    // старый ответ (ключ из кода, v3) новый ТВ не принимает — только join4 своим ключом
    relayPut(1, jq.topic, JSON.stringify(legacy._crypt.seal(legacy._joinKeys(jq.code).key, JSON.stringify({ t: 'join', token: TOKEN, chat: '9', ts: Date.now() }))));
    relayPut(2, jq.topic, JSON.stringify(legacy._join4.box(jq.code, hi[0].pk, JSON.stringify({ t: 'join', token: TOKEN, chat: '1', ts: Date.now() }))));
    await until(() => stJ.bs_tg_secret === TOKEN, 6000);
    t('второй ТВ по коду: ответ лёг в запасной сервер — найден (опрос всех по очереди)', stJ.bs_tg_secret === TOKEN && !stJ.bs_tg_token && stJ.bs_tg_chat === '1' && !PJ._pairNow());
    t('второй ТВ по коду: новый токен — номер апдейта прежнего бота стёрт (опрос начнётся с offset=-1)', !('bs_tg_offset' in stJ));
    // главный ТВ (страница, токен у неё): цифры от человека — ключ нового ТВ на всех серверах, ровно один — подключение
    {
        const code = '481527', top = legacy._join4.topic(code), sk = legacy._crypt.rnd(32), pk = legacy._crypt.x25519(sk, legacy._join4.BASE9);
        relayPut(3, top, JSON.stringify({ t: 'hi4', pk: legacy._crypt.b64(pk), ts: 1 }));
        relayPut(0, top, JSON.stringify({ t: 'hi4', pk: legacy._crypt.b64(pk), ts: 2 }));        // тот же ТВ повторил — не второй
        const PM = page({ bs_tg_token: TOKEN, bs_tg_chat: '1', bs_tv_id: 'tvM' }, mkXHR({ svcDown: true }), Object.assign({ Lampa: lampaP }, fastTimers)), gets0 = relay.gets.length;
        let st = null;
        PM._join4.send(code, x => { st = x; });
        await until(() => st !== null, 4000);
        const posted = relay.posts.filter(x => x.topic === top).map(x => JSON.parse(x.b));
        const opened = posted[0] && legacy._join4.open({ code, sk, pk }, posted[0]);
        t('главный ТВ: 6 цифр — подключение только для ключа из темы, токен зашифрован (X25519)', st === 200 && posted.length === 1 && posted[0].t === 'join4' &&
            JSON.parse(opened).token === TOKEN && posted.every(x => JSON.stringify(x).indexOf(TOKEN) < 0) && [0, 1, 2, 3].every(i => relay.gets.slice(gets0).some(g => g.i === i && g.topic === top)));
        t('главный ТВ: чужой ключ (не тот ТВ) подключение не откроет', legacy._join4.open({ code, sk: legacy._crypt.rnd(32), pk }, posted[0]) === null &&
            legacy._join4.open({ code: '481528', sk, pk }, posted[0]) === null);
        relayPut(2, top, JSON.stringify({ t: 'hi4', pk: legacy._crypt.b64(legacy._crypt.x25519(legacy._crypt.rnd(32), legacy._join4.BASE9)), ts: 3 }));
        const np = relay.posts.filter(x => x.topic === top).length; st = null;
        PM._join4.send(code, x => { st = x; });
        await until(() => st !== null, 4000);
        t('главный ТВ: в теме два разных ключа (кто-то подсунул свой) — 409, токен никуда не ушёл', st === 409 && relay.posts.filter(x => x.topic === top).length === np);
        st = null;
        PM._join4.send('111222', x => { st = x; });
        await until(() => st !== null, 4000);
        t('главный ТВ: ТВ с таким кодом нет — 404', st === 404);
    }
    rsrv.close();
    try { fs.rmSync(dir3, { recursive: true, force: true }); } catch (e) {}
    }

    await new Promise(r2 => SV._test.stop(r2));
    up.close();
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {}
}

/* ---- bsreport.js: отчёт о проблеме с ТВ ---- */
{
    const R = load('bsreport.js', 'BSReport', { bs_tv_model: 'QE55Q60BAU', bs_tg_token: '123456789:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsawQ', bs_guard: 'true', bs_tg_chat: '555' });
    const c = R.M._clean;
    t('отчёт: токен внутри адреса бота и обрезанный токен, 64-hex ключ — под маской; hash сборки (32) — нет',
        !/AAHdqTcv/.test(c('POST https://api.telegram.org/bot123456789:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsawQ/getUpdates')) &&
        !/AAHdqTcvCH1vG/.test(c('x 123456789:AAHdqTcvCH1vGWJxfSeo')) &&
        /\[ключ\]/.test(c('key ' + 'ab'.repeat(32))) && /c95b7a3b4d26094b4b7236bab3da7bb6/.test(c('hash c95b7a3b4d26094b4b7236bab3da7bb6')));
    t('отчёт: токен бота и ключ ИИ убраны', !/AAHdqTcv/.test(c('tok 123456789:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsawQ')) && /\[ключ\]/.test(c('k AIzaSyA1234567890abcdefghijklmnopqrstu')));
    t('отчёт: параметры адресов убраны (ключ аккаунта Skaz)', c('GET http://online3.skaz.tv/lite/rezka?account_email=a%40b.c&uid=77&s=1') === 'GET http://online3.skaz.tv/lite/rezka?…');
    t('отчёт: внешний IP — без последней цифры, домашний — как есть', c('95.214.10.5 192.168.1.7') === '95.214.10.x 192.168.1.7');
    t('отчёт: почта и код подключения убраны', c('a.b@mail.ru 7AWN-CX5K-GTKY') === '[почта] [код]');
    R.M._add('', ['BSGuard', 'зависание', { a: 1 }]); R.M._add('', ['BSGuard', 'зависание', { a: 1 }]); R.M._add('ERROR ', ['boom']);
    t('отчёт: повторы строк сворачиваются', R.M._lines().length === 2 && R.M._lines()[0].n === 2);
    const b = R.M._build('video', 'Видео не запускается');
    t('отчёт: вид, модель ТВ, журнал', b.kind === 'video' && b.meta.tv === 'QE55Q60BAU' && /зависание/.test(b.log) && /×2/.test(b.log));
    t('отчёт: в настройках нет токена и чата', !/tg_token|tg_chat|AAHd/.test(b.meta.settings) && !/AAHd/.test(JSON.stringify(b)));
    t('отчёт: id устройства постоянный, не токен', /^[a-z0-9]{16}$/.test(b.device) && R.M._build('other', 'x').device === b.device);
    {
        // настройки в отчёте: личное (имя бота, языки по id чатов, id ТВ, список ТВ) и непростые значения — мимо
        const st = { bs_guard: 'true', bs_fast_start: 'false', bs_src_main: 'z01', bs_tg_bot: 'my_home_bot', bs_tg_lang: '{"2354412":"en"}', bs_uid: 'a1b2c3d4e5f6a7b8',
            bs_tg_tvs: '{"x":1}', bs_note: 'Иван Петров', bs_volume_max: '80', other: 'x', bs_tg_owner: 'Иван' };
        const R2 = load('bsreport.js', 'BSReport', st), keys = Object.keys(st);
        R2.w.localStorage = { getItem: k => (k in st ? st[k] : null), setItem() {}, key: i => keys[i], length: keys.length };
        const s2 = R2.M._build('other', 'x').meta.settings;
        t('отчёт: в настройках — простые переключатели', s2 === 'fast_start=false, guard=true, src_main=z01, volume_max=80');
        t('отчёт: в настройках нет имени бота, языков по чатам, id ТВ, имён', !/my_home_bot|2354412|a1b2c3|Иван|tvs/.test(JSON.stringify(R2.M._build('other', 'x'))));
    }
    {
        // имена гостей в журнал не пишем (журнал уходит в отчёт о проблеме)
        const src = fs.readFileSync(path.join(SRC, 'bstg.js'), 'utf8');
        t('бот: в журнале нет имён гостей и ТВ', !/log\('(просит подключиться|подключился)', name\)/.test(src) && !/log\([^)]*tvName\(\)/.test(src));
    }
    for (let i = 0; i < 300; i++) R.M._add('', ['строка ' + i + ' ' + 'x'.repeat(400)]);
    t('отчёт: журнал ограничен по строкам и длине', R.M._lines().length === 250 && R.M._lines()[249].text.length <= 301);
}
{
    // отправка: Worker ответил — номер задачи; Worker недоступен — через ntfy; 429 — лимит, ntfy не трогаем
    const mk = (statuses) => {
        const R = load('bsreport.js', 'BSReport'), urls = [];
        const ctxX = function () {};
        ctxX.prototype = { open(m, u) { this.u = u; urls.push(u); }, setRequestHeader() {}, send() { const s = statuses[this.u.indexOf('workers.dev') > 0 ? 'w' : 'n']; this.status = s[0]; this.responseText = s[1]; if (s[0]) this.onload(); else this.onerror(); } };
        return { R, urls, X: ctxX };
    };
    const run = (statuses) => {
        const m = mk(statuses); let got = null;
        const vm2 = require('vm'); const ctx = { window: { localStorage: { getItem: () => null, setItem() {} } }, XMLHttpRequest: m.X, JSON, Math, Date, String, Array, Object, navigator: { onLine: true } };
        ctx.window.window = ctx.window; vm2.createContext(ctx);
        vm2.runInContext(fs.readFileSync(path.join(SRC, 'bsreport.js'), 'utf8') + ';this.M=BSReport;', ctx);
        ctx.M._send({ kind: 'video' }, r => { got = r; });
        return { got, urls: m.urls };
    };
    let r = run({ w: [200, '{"ok":true,"number":12,"url":"https://github.com/sunic007/lampa-samsung/issues/12"}'], n: [200, ''] });
    t('отчёт: Worker ответил — номер задачи', r.got.ok && r.got.number === 12 && r.urls.length === 1);
    r = run({ w: [0, ''], n: [200, ''] });
    t('отчёт: Worker недоступен — ушло через ntfy', r.got.ok && r.got.queued && /ntfy\.sh\/sunicapps-tv-report-v1$/.test(r.urls[1]));
    r = run({ w: [429, '{"ok":false,"error":"limit"}'], n: [200, ''] });
    t('отчёт: лимит — так и говорим, ntfy не трогаем', !r.got.ok && r.got.limit && r.urls.length === 1);
}

{
    // проверка связи перед отчётом: какой сервер отвечает — задаёт тест (dead — адреса, которые «не пускают»)
    const net = (dead, store) => {
        const vm2 = require('vm'), urls = [];
        const X = function () {};
        X.prototype = { open(m, u) { this.u = u; urls.push(m + ' ' + u); }, send() { const d = dead.some(h => this.u.indexOf(h) >= 0); this.status = d ? 0 : 204; if (d) this.onerror(); else this.onload(); } };
        const st = store || {};
        const ctx = { window: { localStorage: { getItem: k => (k in st ? st[k] : null), setItem() {} } }, XMLHttpRequest: X, JSON, Math, Date, String, Array, Object, navigator: { onLine: true }, setTimeout: () => 0 };
        ctx.window.window = ctx.window; vm2.createContext(ctx);
        vm2.runInContext(fs.readFileSync(path.join(SRC, 'bsreport.js'), 'utf8') + ';this.M=BSReport;', ctx);
        ctx.window.BSSources = { list: [{ id: 'z01', key: 'bs_src_z01', name: 'Z01', url: 'http://z01.online/live' }, { id: 'showy', key: 'bs_src_showy', name: 'Showy', url: 'http://showy.online/m.js' }] };
        let got = null;
        ctx.M._netCheck(r => { got = r; });
        return { got, urls, hint: ctx.M._netHint(got) };
    };
    let n = net([]);
    t('связь: всё открывается — подсказки нет', n.got.internet && !n.got.blocked.length && n.hint === '' && /Skaz ✓/.test(n.got.text));
    n = net(['skaz.tv', 'imagetmdb.com', 'themoviedb.org']);
    t('связь: интернет есть, Skaz и TMDB нет — подсказка про DNS', n.got.internet && n.got.blocked.join() === 'TMDB,Skaz' && /1\.1\.1\.1/.test(n.hint) && /Skaz ✗/.test(n.got.text));
    t('связь: TMDB — запасной адрес пробуем, прежде чем считать закрытым', n.urls.filter(u => /themoviedb|imagetmdb/.test(u)).length === 2);
    n = net(['gstatic.com', '1.1.1.1', 'themoviedb.org', 'imagetmdb.com', 'skaz.tv', 'byskaz.ru']);
    t('связь: ничего не открывается — «нет интернета», а не DNS', n.got.offline && /Нет интернета/.test(n.hint));
    n = net(['z01.online'], { bs_src_z01: 'true', bs_src_main: 'z01' });
    t('связь: включённый другой источник (Z01) тоже проверяем', n.urls.some(u => /z01\.online/.test(u)) && !n.urls.some(u => /showy/.test(u)) && n.got.blocked.join() === 'Z01');
}

/* ---- следующий сезон (bswatch.js + bsfix.js nextSeason) ---- */
{
    const W = load('bswatch.js', 'BSWatch').M, NOW = Date.parse('2026-10-17T12:00:00Z');
    const S = (n, cnt, air) => ({ season_number: n, episode_count: cnt, air_date: air });
    const base = { status: 'Returning Series', seasons: [S(0, 3, '2019-01-01'), S(1, 8, '2020-01-01'), S(2, 10, '2022-01-01'), S(3, 10, '2026-09-01')], last_episode_to_air: { season_number: 3, episode_number: 10 } };
    t('сезон: конец 2-го, 3-й вышел — включаем 3-й, серию 1', JSON.stringify(W._seasonAfter(base, 2, 10, NOW)) === '{"state":"next","season":3,"episode":1}');
    t('сезон: в источнике 8 из 10 серий — не прыгаем в следующий сезон, говорим про серию 9', W._seasonAfter(base, 2, 8, NOW).state === 'more' && /Серия 9 уже вышла/.test(W._seasonText(W._seasonAfter(base, 2, 8, NOW))));
    const airing = Object.assign({}, base, { last_episode_to_air: { season_number: 3, episode_number: 4 }, next_episode_to_air: { season_number: 3, episode_number: 5, air_date: '2026-10-24' } });
    t('сезон: идёт сейчас, следующая серия ещё не вышла — с датой', W._seasonAfter(airing, 3, 4, NOW).state === 'wait-ep' && /выйдет 24 октября 2026/.test(W._seasonText(W._seasonAfter(airing, 3, 4, NOW))));
    const soon = Object.assign({}, base, { seasons: base.seasons.concat([S(4, 0, '2027-03-12')]), next_episode_to_air: { season_number: 4, episode_number: 1, air_date: '2027-03-12' } });
    t('сезон: следующий объявлен — «Сезон 4 выйдет 12 марта 2027»', W._seasonText(W._seasonAfter(soon, 3, 10, NOW)) === 'Сезон 4 выйдет 12 марта 2027');
    t('сезон: сериал завершён', W._seasonAfter(Object.assign({}, base, { status: 'Ended' }), 3, 10, NOW).state === 'ended');
    t('сезон: нового сезона нет и не объявлен', W._seasonAfter(base, 3, 10, NOW).state === 'none');
    t('сезон: спецвыпуски (сезон 0) не считаем следующим сезоном', W._seasonAfter({ seasons: [S(0, 2, '2020-01-01'), S(1, 6, '2021-01-01')], last_episode_to_air: { season_number: 1, episode_number: 6 }, status: 'Ended' }, 1, 6, NOW).state === 'ended');
    t('сезон: нет данных TMDB — ничего не делаем', W._seasonAfter(null, 2, 10, NOW) === null);
}
{
    // nextSeason: сезон есть в том же источнике — переключаем сезон как пульт и просим плагин сразу включить серию 1
    const A = fixCtx(), act = { activity: { component: null } };
    A.ctx.Lampa.Activity.active = () => act;
    A.ctx.Lampa.Player.opened = () => false;
    const c = fakeComp(A, ['x']); act.activity.component = c;
    let mem = 2; const seasons = [1, 2, 3], sw = [];
    c.seasonMemory = n => (n === undefined ? mem : (mem = n));
    c.seasonIndexByMemory = () => seasons.indexOf(mem);
    c.uiSwitch = (type, i) => sw.push(type + ':' + i);
    A.env.screen = c;
    c.getFileUrl({ url: 'http://online3.skaz.tv/lite/rezka', season: 2, episode: 10 }, () => {});
    let got = 0;
    const ok = A.M.nextSeason(3, 2, r => { got = r; });
    t('следующий сезон: есть в том же источнике — переключили сезон, серия 1 включится сама', ok === true && sw.join() === 'season:2' && act.lampac_continue_episode === 1 && got && got.same === true && mem === 3);
    // нет в этом источнике — ищем в других; не нашли — память сезона назад
    const B = fixCtx(), act2 = { activity: { component: null } };
    B.ctx.Lampa.Activity.active = () => act2;
    B.ctx.Lampa.Player.opened = () => false;
    B.ctx.window.BSProbe = raceProbe(null, []);
    const c2 = fakeComp(B, ['x']); act2.activity.component = c2; c2.requestParams = u => u; c2.getChoice = () => ({ voice_name: 'Дубляж' });
    let mem2 = 2; c2.seasonMemory = n => (n === undefined ? mem2 : (mem2 = n)); c2.seasonIndexByMemory = () => [1, 2].indexOf(mem2); c2.uiSwitch = () => { throw new Error('не должен'); };
    B.env.screen = c2;
    c2.getFileUrl({ url: 'http://online3.skaz.tv/lite/rezka', season: 2, episode: 10 }, () => {});
    let got2 = 0;
    B.M.nextSeason(3, 2, r => { got2 = r; });
    const call = B.ctx.window.BSProbe.calls[0];
    t('следующий сезон: в источнике нет — гонка за серией 1 нового сезона в других, без текущего', call && call.want.season === 3 && call.want.episode === 1 && call.exclude.join() === 'rhsprem');
    t('следующий сезон: нигде нет — null, память сезона вернули на прежний', got2 === null && mem2 === 2);
    // нашёлся в другом — переключаем источник, серия 1 включится сама
    const C2 = fixCtx(), act3 = { activity: { component: null } };
    C2.ctx.Lampa.Activity.active = () => act3;
    C2.ctx.Lampa.Player.opened = () => false;
    C2.ctx.window.BSProbe = raceProbe({ name: 'collaps', title: 'Collaps', verdict: 'ok' }, []);
    const c3 = fakeComp(C2, ['x']); act3.activity.component = c3; c3.requestParams = u => u; c3.getChoice = () => ({});
    let mem3 = 2; c3.seasonMemory = n => (n === undefined ? mem3 : (mem3 = n)); c3.seasonIndexByMemory = () => -1;
    C2.env.screen = c3;
    c3.getFileUrl({ url: 'http://online3.skaz.tv/lite/rezka', season: 2, episode: 10 }, () => {});
    let got3 = 0;
    C2.M.nextSeason(3, 2, r => { got3 = r; });
    t('следующий сезон: нашёлся в другом источнике — переключаем туда, сезон 3, серия 1', got3 && got3.title === 'Collaps' && got3.same === false && c3.switched[0] === 'collaps' && mem3 === 3 && act3.lampac_continue_episode === 1);
    // следующая серия того же сезона (TMDB отстаёт от озвучки): в этом источнике её нет — сразу другие, серия 11
    const D = fixCtx(), act4 = { activity: { component: null } };
    D.ctx.Lampa.Activity.active = () => act4;
    D.ctx.Lampa.Player.opened = () => false;
    D.ctx.window.BSProbe = raceProbe({ name: 'collaps', title: 'Collaps', verdict: 'ok' }, []);
    const c4 = fakeComp(D, ['x']); act4.activity.component = c4; c4.requestParams = u => u; c4.getChoice = () => ({});
    let mem4 = 2; c4.seasonMemory = n => (n === undefined ? mem4 : (mem4 = n)); c4.seasonIndexByMemory = () => [1, 2].indexOf(mem4); c4.uiSwitch = () => { throw new Error('не должен'); };
    D.env.screen = c4;
    c4.getFileUrl({ url: 'http://online3.skaz.tv/lite/rezka', season: 2, episode: 10 }, () => {});
    let got4 = 0;
    D.M.nextSeason(2, 2, r => { got4 = r; }, 11);
    const call4 = D.ctx.window.BSProbe.calls[0];
    t('следующая серия: тот же сезон — не переключаем сезон в этом источнике, ищем серию 11 в других', call4 && call4.want.season === 2 && call4.want.episode === 11 && call4.exclude.join() === 'rhsprem');
    t('следующая серия: нашлась в другом — переключаем, плагин включит серию 11', got4 && got4.title === 'Collaps' && c4.switched[0] === 'collaps' && act4.lampac_continue_episode === 11);
    // findEpisode: тихая разведка без переключения; «нет серии» не портит источники (peek)
    const E = fixCtx(), act5 = { activity: { component: null } };
    E.ctx.Lampa.Activity.active = () => act5;
    E.ctx.window.BSProbe = raceProbe({ name: 'alloha', title: 'Alloha', verdict: 'ok' }, []);
    const c5 = fakeComp(E, ['x']); act5.activity.component = c5; c5.requestParams = u => u; c5.getChoice = () => ({ voice_name: 'TVShows' });
    E.env.screen = c5;
    c5.getFileUrl({ url: 'http://online3.skaz.tv/lite/rezka', season: 2, episode: 10 }, () => {});
    let got5 = 0;
    const ok5 = E.M.findEpisode(2, 11, r => { got5 = r; });
    const call5 = E.ctx.window.BSProbe.calls[0];
    t('поиск серии: гонка за S2E11 с той же озвучкой, без текущего источника, в режиме разведки', ok5 === true && call5.want.episode === 11 && call5.want.voice === 'TVShows' && call5.want.peek === true && call5.exclude.join() === 'rhsprem');
    t('поиск серии: нашли — {name, title}, источник не переключали', got5 && got5.title === 'Alloha' && !(c5.switched || []).length);
    E.M.findEpisode(3, 1, () => {});
    t('поиск серии: новый сезон — текущий источник тоже проверяем', E.ctx.window.BSProbe.calls[1].exclude.length === 0);
}
/* ---- bsdevice.js: где запущена Lampa (настройки и подсказки — только правда об устройстве) ---- */
{
    const dev = (ua, extra) => {
        const ctx = Object.assign({ navigator: { userAgent: ua, maxTouchPoints: 0 }, Lampa: { Platform: { is: () => false }, Storage: { field: () => '' } } }, extra || {});
        ctx.window = Object.assign({}, (extra && extra.window) || {});
        vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(SRC, 'bsdevice.js'), 'utf8') + ';this.D=BSDevice;', ctx);
        return ctx.D;
    };
    const tizen = { application: {} };
    let d = dev('Mozilla/5.0 (SMART-TV; Linux; Tizen 6.0) AppleWebKit/537.36', { tizen });
    t('устройство: приложение Samsung — всё «ТВ»', d.samsungApp() && d.samsung() && d.tv() && d.kind() === 'samsung-app');
    d = dev('Mozilla/5.0 (SMART-TV; Linux; Tizen 6.0) AppleWebKit/537.36');
    t('устройство: Media Station X на Samsung — Samsung и пульт, но не наше приложение', !d.samsungApp() && d.samsung() && d.tv() && d.kind() === 'tv');
    d = dev('Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36 Chrome/79');
    t('устройство: LG webOS (Media Station X) — пульт, но подсказки Samsung не для него', d.tv() && !d.samsung() && d.kind() === 'tv');
    d = dev('Mozilla/5.0 (Linux; Android 13; Pixel 7) Mobile Safari/537.36', { window: { BS_ANDROID: true, ontouchstart: null } });
    t('устройство: телефон Android — не ТВ', !d.tv() && d.kind() === 'android');
    d = dev('Mozilla/5.0 (Linux; Android 9; MiBOX4) AppleWebKit/537.36', { window: { BS_ANDROID: true } });
    t('устройство: Android-приставка без сенсора — пульт', d.tv() && d.kind() === 'tv');
    d = dev('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/141.0');
    t('устройство: браузер на компьютере — не ТВ', !d.tv() && !d.samsung() && !d.tvPlayer() && d.kind() === 'browser');
    d = dev('x', { tizen, Lampa: { Platform: { is: p => p === 'tizen' }, Storage: { field: () => 'tizen' } } });
    t('устройство: плеер ТВ Samsung — только когда выбран «Tizen»', d.tvPlayer());
    // слабое устройство (меньше эффектов в «Стриме»): старые Tizen / webOS / MSX на старом движке, «Плавный режим»
    t('устройство: Tizen 4 — слабое, Tizen 6.5 — нет', dev('Mozilla/5.0 (SMART-TV; Linux; Tizen 4.0) AppleWebKit/537.36 Chrome/56').weak() &&
        !dev('Mozilla/5.0 (SMART-TV; Linux; Tizen 6.5) AppleWebKit/537.36 Chrome/85').weak());
    t('устройство: webOS на Chrome 53 (MSX) — слабое, на Chrome 79 — нет', dev('Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36 Chrome/53').weak() &&
        !dev('Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36 Chrome/79').weak());
    t('устройство: браузер на компьютере — не слабое; «Плавный режим» — слабое', !dev('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/141.0').weak() &&
        dev('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/141.0', { window: { localStorage: { getItem: k => k === 'bs_smooth' ? 'true' : null } } }).weak());
}
/* ---- loader.js: страница по https — копия из пакета сразу, без 15 с ожидания и «Нет связи с сервером» ---- */
{
    const src = fs.readFileSync(path.join(SRC, 'loader.js'), 'utf8');
    const fn = src.slice(src.indexOf('/** Запуск копии Lampa из пакета.'), src.indexOf('/* ---------- после запуска'));
    const run = proto => {
        const scripts = [], ls = {};
        const ctx = { window: { location: { protocol: proto }, localStorage: { getItem: k => (k in ls ? ls[k] : null), setItem: (k, v) => { ls[k] = String(v); } } },
            BS_SERVER: 'http://lampa.byskaz.ru/lampa-main/', bsStarted: false, bsSource: '', bsRemote: null, Date, Math, console: { log() {} },
            createScript: s => scripts.push(s), XMLHttpRequest: function () { this.open = () => scripts.push('check'); this.send = () => {}; }, bsDropOldCopy() {}, bsStatus() {},
            bsLookGate: () => false, bsCssKeep: (css, done) => { scripts.push('css'); if (done) done(); }, bsCore: null, BS_CORE_NO_SERVER: 3,
            setInterval: () => 1, clearInterval() {}, clearTimeout() {} };
        vm.createContext(ctx); vm.runInContext(fn + ';countdown();this.r = { src: bsSource, started: bsStarted, https: BS_HTTPS_PAGE };', ctx);
        return { r: ctx.r, scripts };
    };
    let x = run('https:');
    t('https: сразу копия из пакета, источник «local» (без «Нет связи с сервером»)', x.r.https && x.r.started && x.r.src === 'local' && x.scripts.join() === 'css,app.js');
    x = run('http:');
    t('http (ТВ, MSX): как раньше — сначала проверка сервера', !x.r.https && !x.r.started && x.scripts.join() === 'check');
}
/* ---- loader.js: своя копия ядра Lampa (IndexedDB) и стили без второй загрузки ---- */
{
    const src = fs.readFileSync(path.join(SRC, 'loader.js'), 'utf8');
    const core = src.slice(src.indexOf('var BS_CORE_DB'), src.indexOf('/* Свою копию читаем сразу'));
    const start = src.slice(src.indexOf('function startAppWithDeepLink(){'), src.indexOf('function bsDropOldCopy(){'));
    const H = 'c95b7a3b4d26094b4b7236bab3da7bb6', H2 = '0123456789abcdef0123456789abcdef';
    const S = 'ab'.repeat(32);
    const big = h => 'window.Lampa={};/*' + h + '*/' + 'x'.repeat(600000);
    const env = (o = {}) => {
        const log = [], body = { appendChild: el => { log.push(el.tag + (el.text ? ':' + el.text.slice(0, 20) : '')); if (el.text && o.runs !== false) ctx.window.Lampa = {}; } };
        const link = { parentNode: { removeChild: () => log.push('rm-link'), insertBefore: () => log.push('new-link') } };
        const ctx = { window: { indexedDB: null, localStorage: { getItem: () => null } }, console: { log() {} }, setTimeout: () => 0,
            document: { createElement: tag => ({ tag, appendChild() {} }), createTextNode: s => s, body, getElementsByTagName: () => [body],
                querySelector: () => (o.noLink ? null : link) },
            BS_SERVER: 'http://lampa.byskaz.ru/lampa-main/', BS_BUNDLED_HASH: H, BS_BUNDLED_VERSION: '3.4.4', BS_HTTPS_PAGE: false, bsVerNum: v => { const m = /(\d+)\.(\d+)\.(\d+)/.exec(String(v || '')); return m ? +m[1] * 1e6 + +m[2] * 1e3 + +m[3] : 0; }, bsRemote: o.remote || null,
            bsSrvReady: true, bsStarted: false, bsSource: '', bsInitWait: () => false,
            createScript: s => log.push('script:' + s), loadFromLocal: () => log.push('bundled'), XMLHttpRequest: function () {} };
        ctx.window.document = ctx.document;
        vm.createContext(ctx);
        vm.runInContext(core + start + ';this.api={ok:bsCoreOk,ready:bsCoreReady,fits:bsCoreFits,start:startAppWithDeepLink,get:function(){return {src:bsSource,core:bsCore,started:bsStarted};},noServer:function(){bsCoreNoServer=true;}};', ctx);
        return { api: ctx.api, log, ctx };
    };
    let e = env();
    t('ядро: копия без sha256 сверки (сохранена 2.3.73–2.3.81) не годится', !e.api.ok({ hash: H2, js: big(H2) }));
    t('ядро: копия годится только с hash в тексте и нужного размера',
        e.api.ok({ hash: H2, js: big(H2), sha: S, version: '3.4.5' }) && !e.api.ok({ hash: H2, js: big('other') }) && !e.api.ok({ hash: H2, js: 'window.Lampa=1;' + H2 }) &&
        !e.api.ok({ hash: '../x', js: big('../x') }) && !e.api.ok(null));
    // сервер отдал ту же сборку, что в пакете, — пакет, стили не качаются
    e = env({ remote: { hash: H } }); e.api.ready({ hash: H2, js: big(H2), sha: S, version: '3.4.5' }); e.api.start();
    t('ядро: hash сервера = пакет — app.js из пакета, ссылка стилей заменена, старая копия стёрта', e.api.get().src === 'local' && e.log.join() === 'new-link' && e.api.get().core === null);
    // сервер: та же сборка, что в своей копии — из копии, без загрузки, со своими стилями
    e = env({ remote: { hash: H2 } }); e.api.ready({ hash: H2, js: big(H2), sha: S, version: '3.4.5', css: 'a{b:c}' }); e.api.start();
    t('ядро: hash сервера = своя копия — запуск из копии без сети', e.api.get().src === 'cache' && e.log[0] === 'style' && e.log.indexOf('rm-link') > 0 &&
        e.log.some(l => l.indexOf('script:') === 0 && l.indexOf('window.Lampa') > 0) && !e.log.some(l => /app\.min\.js/.test(l)));
    // сервер с новой сборкой — как раньше, с сервера
    e = env({ remote: { hash: 'ffffffffffffffffffffffffffffffff' } }); e.api.ready({ hash: H2, js: big(H2), sha: S, version: '3.4.5' }); e.api.start();
    t('ядро: на сервере другая сборка — app.min.js с сервера', e.api.get().src === 'server' && /script:http:\/\/lampa\.byskaz\.ru\/lampa-main\/app\.min\.js/.test(e.log.join()));
    // сервер молчит — копия, а не 15 с ожидания
    e = env(); e.api.ready({ hash: H2, js: big(H2), sha: S, version: '3.4.5' }); e.api.noServer(); e.api.start();
    t('ядро: сервер не ответил — запуск из своей копии (она новее пакета)', e.api.get().src === 'cache');
    e = env(); e.api.ready({ hash: H2, js: big(H2), sha: S, version: '3.4.4' }); e.api.noServer(); e.api.start();
    t('ядро: сервер не ответил, копия не новее пакета — не она (свежий .wgt важнее старой копии)', e.api.get().src !== 'cache');
    // сервер с новой сборкой на ТВ, который умеет сверку: только после сверки sha256 (пентест 2026-11-05)
    const verified = (res) => {
        const v = env({ remote: { hash: 'ffffffffffffffffffffffffffffffff' } });
        v.ctx.window.TextDecoder = function () {}; v.ctx.Uint8Array = Uint8Array; v.ctx.Int32Array = Int32Array;
        v.ctx.bsCoreFetch = (a, cb) => cb.apply(null, res);
        v.ctx.window.localStorage.setItem = (k, val) => v.log.push('ls:' + k);
        v.api.ready(null); v.api.start();
        return v;
    };
    e = verified([{ hash: 'ffffffffffffffffffffffffffffffff', sha: S, version: '3.4.5', js: big('ffffffffffffffffffffffffffffffff') }]);
    t('ядро: сборка с сервера прошла сверку — запуск из неё, без старого <script> по http', e.api.get().src === 'cache' && !e.log.some(l => /script:http/.test(l)));
    e = verified([null, 'sha256 не совпал', true]);
    t('ядро: сборка с сервера не прошла сверку — Lampa из пакета, отметка о подмене', e.log.indexOf('bundled') >= 0 && e.log.indexOf('ls:bs_core_mismatch') >= 0 && !e.log.some(l => /script:http/.test(l)));
    e = verified([null, 'сверка недоступна']);
    t('ядро: сверка недоступна — Lampa из пакета (не непроверенная с сервера)', e.log.indexOf('bundled') >= 0 && !e.log.some(l => /script:http/.test(l)));
    // H1 (2026-12-01): ядро с сервера без сверки — только старый ТВ без TextDecoder
    const modern = (o) => {
        const v = env(o);
        v.ctx.window.TextDecoder = function () {}; v.ctx.Uint8Array = Uint8Array; v.ctx.Int32Array = Int32Array;
        v.ctx.bsCoreFetch = (a, cb) => { v.log.push('fetch:' + a.hash); cb(null, 'сверка недоступна'); };
        return v;
    };
    e = modern({ remote: { app_version: '3.5.0' } }); e.api.ready(null); e.api.start();
    t('ядро: assembly.json без hash — Lampa из пакета, не app.min.js по http', e.log.join() === 'bundled');
    e = modern({ remote: { hash: '<script>' } }); e.api.ready(null); e.api.start();
    t('ядро: hash в assembly.json не похож на hash — пакет', e.log.join() === 'bundled');
    e = modern(); e.api.ready({ hash: H2, js: big(H2), sha: S, version: '3.4.4' }); e.api.noServer(); e.api.start();
    t('ядро: сервер молчит, своя копия не новее пакета — сразу пакет (без нового ожидания сервера)', e.log.join() === 'bundled');
    e = env(); e.api.ready(null); e.api.start();
    t('ядро: старый ТВ, сервер не ответил — пакет, не app.min.js', e.log.join() === 'bundled');
    {   // app.js из пакета не загрузился — серверная сборка тоже только после сверки
        e = modern({ remote: { hash: H }, noLink: true });
        e.ctx.createScript = (s, err) => { e.log.push('script:' + s); if (s === 'app.js' && err) err(); };
        e.api.ready(null); e.api.start();
        t('ядро: app.js пакета не загрузился — сборка с сервера через сверку, не по http', e.log.indexOf('fetch:' + H) >= 0 && !e.log.some(l => /script:http/.test(l)) && e.log.indexOf('bundled') >= 0);
    }
    {   // L13: сверка и загрузка ядра — один общий срок, потом пакет
        const src2 = src.slice(src.indexOf('function bsCoreCan('), src.indexOf('/** Сборка с этим hash'));
        const timers = [], got = [];
        const c2 = { window: { TextDecoder: function () {} }, Uint8Array, Int32Array, setTimeout: (f, ms) => timers.push([f, ms]), BS_VERIFY: 'v?h=', BS_SERVER: 's/',
            bsCoreGet: () => {}, Math, console: { log() {} } };
        vm.createContext(c2); vm.runInContext(src2 + ';bsCoreFetch({hash:"ff"}, function(r,w){ got.push([r,w]); }, 20000, 20000);', Object.assign(c2, { got }));
        timers.forEach(x => x[0]()); timers.forEach(x => x[0]());
        t('ядро: сервер завис — через 20 с один ответ «не уложился», дальше пакет', timers.length === 1 && timers[0][1] === 20000 && got.length === 1 && got[0][0] === null && /20 с/.test(got[0][1]));
        t('ядро: на старте общий срок ~20 с, а не 3 запроса по 30 с', /BS_CORE_DEADLINE = 20000/.test(src) && /BS_CORE_DEADLINE, BS_CORE_DEADLINE\)/.test(src));
    }
    {   // L14: новая сборка на сервере — перезапуск только после сохранённой проверенной копии; подмена — сутки мимо
        const keep = src.slice(src.indexOf('/** Сборка с этим hash'), src.indexOf('/* SHA-256'));
        const chk = src.slice(src.indexOf('function bsUpdateCheck('), src.indexOf('function bsStartAutoUpdate('));
        const run = (res, store, can) => {
            const ls = Object.assign({}, store || {}), log = [];
            const c3 = { window: { localStorage: { getItem: k => (k in ls ? ls[k] : null), setItem: (k, v) => { ls[k] = String(v); } } }, Date, parseInt, String, console: { log() {} },
                BS_HTTPS_PAGE: false, BS_BUNDLED_HASH: H, bsCore: null, bsCoreSaving: '', bsCoreUnsaved: '', bsSource: 'local', bsRunningHash: H,
                bsGhCheck() {}, bsAutoUpdateOn: () => true, bsCheckNow: cb => cb({ hash: 'ffffffffffffffffffffffffffffffff', app_version: '3.5.0' }),
                bsHasUpdate: a => a.hash !== H, bsCoreCan: () => can !== false,
                bsCoreFetch: (a, cb, t1, t2, saved) => { log.push('fetch'); cb.apply(null, res[0]); if (res[1] !== undefined) saved(res[1]); },
                bsApplyUpdate: a => log.push('apply:' + a.hash.slice(0, 2)) };
            vm.createContext(c3); vm.runInContext(keep + chk + ';bsUpdateCheck();', c3);
            return { log, ls };
        };
        const REC = [{ hash: 'ffffffffffffffffffffffffffffffff' }];
        let r = run([REC, true]);
        t('ядро: новая сборка проверена и сохранена — тогда перезапуск', r.log.join() === 'fetch,apply:ff');
        r = run([REC, false]);
        t('ядро: проверена, но не сохранилась — не перезапускаем (иначе снова качать)', r.log.join() === 'fetch');
        r = run([[null, 'сверка недоступна']]);
        t('ядро: сверка недоступна — не перезапускаем ради неё', r.log.join() === 'fetch');
        r = run([[null, 'sha256 не совпал', true]]);
        t('ядро: сверка не сошлась — не перезапускаем, hash запомнен на сутки', r.log.join() === 'fetch' && /^f{32}\|\d+$/.test(r.ls.bs_core_skip));
        r = run([REC, true], { bs_core_skip: 'ffffffffffffffffffffffffffffffff|' + Date.now() });
        t('ядро: несовпавшую сборку сутки не качаем и не ставим', r.log.join() === '');
        r = run([REC, true], { bs_core_skip: 'ffffffffffffffffffffffffffffffff|' + (Date.now() - 90000000) });
        t('ядро: через сутки — снова пробуем', r.log.join() === 'fetch,apply:ff');
        r = run([[null, 'старый ТВ']], {}, false);
        t('ядро: старый ТВ без TextDecoder — как раньше, обновление без своей копии', r.log.join() === 'apply:ff');
    }
    t('возврат в Lampa: одна проверка обновлений (BSUpdate.check зовёт только bsGhCheck), не две разом',
        (src.match(/BSUpdate\.check\(/g) || []).length === 1 && src.indexOf('BSUpdate.check(') > src.indexOf('function bsGhCheck(') &&
        (src.match(/addEventListener\('visibilitychange'/g) || []).length === 2);
    // копия не подняла Lampa — стирается, дальше сервер
    e = env({ remote: { hash: H2 }, runs: false }); e.api.ready({ hash: H2, js: big(H2), sha: S, version: '3.4.5' }); e.api.start();
    t('ядро: копия не запустилась — стёрта, Lampa с сервера', e.api.get().src === 'server' && e.api.get().core === null && /app\.min\.js/.test(e.log.join()));
    // копия ещё читается — запуск ждёт её
    e = env({ remote: { hash: H2 } }); e.api.start();
    t('ядро: копия ещё читается — запуск ждёт', !e.api.get().started);
    e.api.ready({ hash: H2, js: big(H2), sha: S, version: '3.4.5' });
    t('ядро: прочиталась — запуск продолжился из неё', e.api.get().started && e.api.get().src === 'cache');
    // нет своей копии и нет ссылки стилей — всё как раньше
    e = env({ remote: { hash: H }, noLink: true }); e.api.ready(null); e.api.start();
    t('ядро: без ссылки css/app.css — app.js сразу', e.log.join() === 'script:app.js');
    t('ядро: копия и стили — ES5 в loader.js (без let/const/=>)', !/\b(let|const)\s|=>/.test(core));
    const ready = src.slice(src.indexOf('var bsReadyTimer'), src.indexOf('countdown();', src.indexOf('var bsReadyTimer')));
    const order = (ready.match(/(BS[A-Za-z]+)\.start\(\)/g) || []).map(x => x.replace('.start()', ''));
    t('старт модулей: по одному за такт, порядок прежний, настройки сводятся после всех',
        /setTimeout\(function \(\) \{ next\(i \+ 1\); \}, 0\)/.test(ready) && order[0] === 'BSSkaz' && order[order.length - 1] === 'BSLook' && order[order.length - 2] === 'BSTv' && order.length === 19 && order.indexOf('BSStream') === order.indexOf('BSStyle') - 1 && order.indexOf('BSChrono') === order.indexOf('BSStyle') + 1 &&
        ready.indexOf('bsFlushSettings') > ready.indexOf('BSTv.start') && ready.indexOf('bsStartAutoUpdate') > ready.indexOf('bsFlushSettings'));
}
/* ---- loader.js: упал start() важного модуля — версия функций с GitHub не считается хорошей (M9) ---- */
{
    const src = fs.readFileSync(path.join(SRC, 'loader.js'), 'utf8');
    const fn = src.slice(src.indexOf('var BS_START_VITAL'), src.indexOf('var bsReadyTimer'));
    const run = (fails, remote) => {
        const ls = {}, later = [];
        const ctx = { window: { BS_REMOTE_VERSION: remote, localStorage: { setItem: (k, v) => { ls[k] = String(v); } } }, console: { log() {} }, setTimeout: f => later.push(f) };
        vm.createContext(ctx); vm.runInContext(fn + ';this.r = bsStartFailed(' + JSON.stringify(fails) + ');', ctx);
        const first = ls.bs_upd_try; delete ls.bs_upd_try;              // update.js снял метку, когда Lampa поднялась
        later.forEach(f => f());
        return { r: ctx.r, first, ls, fails: ctx.window.BS_START_FAILS };
    };
    let x = run(['BS player'], '2.4.7');
    t('старт: упал bsplayer на версии с GitHub — метка попытки остаётся (версия станет плохой)', x.r === true && x.first === '2.4.7' && x.ls.bs_upd_try === '2.4.7' && x.fails.join() === 'BS player');
    x = run(['BS hub'], '2.4.7');
    t('старт: упал неважный модуль — версия годится, только в журнал', x.r === false && !x.ls.bs_upd_try);
    x = run(['BS sources'], undefined);
    t('старт: модули из пакета — откатываться некуда, метку не ставим', x.r === false && !x.ls.bs_upd_try);
    x = run([], '2.4.7');
    t('старт: всё запустилось — ничего', x.r === false && !x.ls.bs_upd_try && x.fails.length === 0);
    const ready = src.slice(src.indexOf('var bsReadyTimer'), src.indexOf('countdown();', src.indexOf('var bsReadyTimer')));
    t('старт: упавшие шаги считаются и разбираются после всех', /catch \(e\) \{ console\.log\(steps\[i\]\[0\], e\); fails\.push\(steps\[i\]\[0\]\); \}/.test(ready) && /bsStartFailed\(fails\)/.test(ready) &&
        JSON.parse(src.match(/var BS_START_VITAL = (\[[^\]]*\])/)[1].replace(/'/g, '"')).every(n => ready.indexOf("['" + n + "'") >= 0));
}
/* ---- bsfeatures.js: IPTV — зеркало каталогов, подсадка списка, запасные адреса ---- */
{
    let saved = [{ id: 'mine', custom: true, url: 'http://x/my.m3u', name: 'Мой' }];
    const params = {}, plugins = [], lsm = {};
    const ctx = { console: { log() {} }, JSON, Math, Date, String, Object, Array, setTimeout: () => 0, setInterval: () => 0, navigator: { userAgent: 'x' }, XMLHttpRequest: Object.assign(function () {}, { prototype: { open() {}, send() {} } }), Node: Object.assign(function () {}, { prototype: { appendChild() {} } }),
        document: { querySelectorAll: () => [], documentElement: {}, addEventListener() {} },
        Lampa: { Storage: { get: (k, d) => (k === 'iptv_playlist_custom' ? JSON.parse(JSON.stringify(saved)) : k === 'plugins' ? plugins : JSON.parse(d || 'null')), set: (k, v) => { if (k === 'iptv_playlist_custom') saved = v; else params[k] = v; } }, Noty: { show() {} } } };
    ctx.window = ctx;
    ctx.localStorage = { getItem: k => (k in lsm ? lsm[k] : null), setItem: (k, v) => { lsm[k] = String(v); }, removeItem: k => { delete lsm[k]; } };
    vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(SRC, 'bsfeatures.js'), 'utf8') + ';this.M=BSFeatures;', ctx);
    const F = ctx.M;
    t('IPTV: плейлисты — наше зеркало sunic.stream, оригинал (iptv-org, Free-TV) — запасной адрес',
        F._iptvLists.length >= 10 && F._iptvLists.every(x =>
            /^[a-z]+$/.test(x[0]) && x[2] === 'https://sunic.stream/iptv/' + x[0] + '.m3u' &&
            /^https:\/\/(iptv-org\.github\.io|raw\.githubusercontent\.com\/Free-TV)\//.test(x[4])));
    t('IPTV: по умолчанию два списка (Узбекистан и русский) — остальное кнопкой в настройках',
        JSON.stringify(F._iptvDefault) === '["uz","rus"]' && F._iptvDefault.every(k => F._iptvLists.some(x => x[0] === k)));
    t('IPTV: выбрали — добавлен с зеркала, формат расширения на месте, свой плейлист человека сохранён', F._iptvToggle('uz') === true &&
        saved.length === 2 && saved[0].id === 'mine' && saved[1].id === 'sunic-iptv-uz' && saved[1].custom === true &&
        saved[1].url === 'https://sunic.stream/iptv/uz.m3u' && saved[1].name === 'Узбекистан');
    t('IPTV: добавленный обновляется каждый день (параметры расширения)', params['iptv_playlist_params_sunic-iptv-uz'] && params['iptv_playlist_params_sunic-iptv-uz'].update === 'day');
    t('IPTV: «каждый день» ставим один раз — выбор человека потом не перебиваем', F._iptvFix({ update: 'none', update_time: 5 }).update === 'day' && F._iptvFix({ update: 'week', sunic: 1 }) === null);
    {   // время обновления: не ноль и не в будущем — иначе IPTV считает параметры просроченными и качает на глазах
        const t0 = Date.now(), pf = F._iptvFix({ update: 'none' }), t1 = Date.now();
        t('IPTV: время обновления — не нулевое и не из будущего', pf.update_time >= t0 && pf.update_time <= t1);
    }
    t('IPTV: зеркало молчит — только свои плейлисты переписываем на оригиналы',
        F._iptvSource('orig') === undefined && saved[1].url === 'https://iptv-org.github.io/iptv/countries/uz.m3u' && saved[0].url === 'http://x/my.m3u' && lsm.bs_iptv_src === 'orig');
    t('IPTV: решение на сессию — повторно не переписываем', (F._iptvSource('orig'), saved[1].url === 'https://iptv-org.github.io/iptv/countries/uz.m3u'));
    t('IPTV: зеркало оживело — возвращаем свои плейлисты обратно',
        F._iptvSource('mirror') === undefined && saved[1].url === 'https://sunic.stream/iptv/uz.m3u' && saved[0].url === 'http://x/my.m3u' && lsm.bs_iptv_src === 'mirror');
    t('IPTV: при выбранном фолбэке новый плейлист тоже на оригинал', (F._iptvSource('orig'), F._iptvToggle('rus') === true) &&
        saved[2].url === 'https://iptv-org.github.io/iptv/languages/rus.m3u');
    F._iptvToggle('rus'); F._iptvSource('mirror');
    t('IPTV: разделы по-русски, сборные — через точку', F._iptvGroup('Kids') === 'Детские' && F._iptvGroup('Entertainment;Music') === 'Развлечения · Музыка' && F._iptvGroup('Undefined') === 'Разное' && F._iptvGroup('Мои') === 'Мои');
    t('IPTV: названия каналов без служебных пометок', F._iptvChannel('Biz Cinema (1080p) [Not 24/7]') === 'Biz Cinema' && F._iptvChannel('Russia 24 [Geo-blocked]') === 'Russia 24' && F._iptvChannel('Channel 5') === 'Channel 5');
    /* Разбор m3u — как у Parser расширения: подсылаем готовый список в базу расширения (lampa_cub_iptv),
     * чтобы открытие не качало и не разбирало 137–537 КБ на главном потоке ТВ. */
    const m3u = [
        '#EXTM3U x-tvg-url="http://epg.example/g.xml"',
        '#EXTINF:-1 tvg-id="TAS.tv" tvg-logo="https://img.example/l.png" group-title="Uzbekistan",Tashkent HD (1080p) ⓢ',
        'http://host/tash.m3u8?User-Agent=VLC|User-Agent=VLC',
        '#EXTINF:-1 tvg-rec="5" group-title="News",Новости, мир',
        '#EXTGRP:Новости',
        'rtmp://wrong/stream',
        'http://host/news.m3u8',
        '#EXTINF:-1 group-title="Uzbekistan",Без ссылки'
    ].join('\n');
    const p = F._iptvParse(m3u);
    t('IPTV: разбор — формат расширения (name, playlist.menu/channels, secuses)',
        !!p && p.secuses === true && p.name === '' && p.playlist.menu[0].name === '' && p.playlist.menu[0].count === 3);
    t('IPTV: разбор — имя после последней запятой, пометки вычищены, URL без |User-Agent, только http-логотипы',
        p.playlist.channels[0].name === 'Tashkent HD (1080p)' &&
        p.playlist.channels[0].url === 'http://host/tash.m3u8?User-Agent=VLC' &&
        p.playlist.channels[0].logo === 'https://img.example/l.png' && p.playlist.channels[0].id === 'TAS.tv');
    t('IPTV: разбор — tvg-rec стал catchup, #EXTGRP задал раздел, ртмп-строка в raw, а не в ссылку',
        p.playlist.channels[1].catchup.type === 'default' && p.playlist.channels[1].catchup.days === '5' &&
        p.playlist.channels[1].group === 'Новости' && p.playlist.channels[1].name === 'мир' &&
        p.playlist.channels[1].url === 'http://host/news.m3u8');
    let pa = 'нет', pn = 'нет';
    F._iptvParseAsync(m3u, r => { pa = r; });
    F._iptvParseAsync('мусор', r => { pn = r; });
    t('IPTV: разбор кусками (подсадка) — то же, что целиком; не m3u — null', JSON.stringify(pa) === JSON.stringify(p) && pn === null);
    {   // TMDB: основной прокси не отвечает — запасной адрес (2.3.78)
        const U = 'http://apitmdb.cubnotrip.top/3/movie/1?api_key=k&email=', err = (url, status, exc) => F._tmdbNetError({ params: { url }, error: { status }, exception: exc });
        t('TMDB: пока ошибок нет — основной адрес', F._tmdbAltUrl(U) === U);
        err(U, 0); err(U, 404); err(U, 0, 'abort');
        t('TMDB: 404 и отмена — не ошибки связи', F._tmdbAltUrl(U) === U);
        err(U, 0); err(U, 502);
        t('TMDB: 3 ошибки связи за минуту — прокси byskaz', F._tmdbAltUrl(U) === 'http://lampa.byskaz.ru/tmdb/api/3/movie/1?api_key=k&email=');
        for (let i = 0; i < 9; i++) err(U, 0);      // пачка запоздавших ошибок старого адреса (ряды главной)
        t('TMDB: запоздавшие ошибки основного адреса не уводят дальше byskaz', F._tmdbAltUrl(U).indexOf('http://lampa.byskaz.ru/') === 0);
        F._tmdbGrace(0);
        const B = 'http://lampa.byskaz.ru/tmdb/api/3/movie/1'; err(B, 0); err(B, 0); err(B, 0);
        t('TMDB: и он не отвечает — rootu.top', F._tmdbAltUrl(U).indexOf('http://tmdb-api.rootu.top/3/movie/1') === 0);
        const R = 'http://tmdb-api.rootu.top/3/movie/1'; err(R, 0); err(R, 0); err(R, 0);
        t('TMDB: запасные кончились — снова основной', F._tmdbAltUrl(U) === U);
    }
    {   // постеры: адрес ядра не отвечает — запасные адреса (2.3.101)
        const U = 'https://imagetmdb.cubnotrip.top/t/p/w300/a.jpg?email=', err = (u) => F._imgNetError(u);
        F._imgGrace(0);
        t('Постеры: пока ошибок нет — адрес ядра', F._imgAltUrl(U) === U);
        err('https://x/a.png'); err(U); err(U);
        t('Постеры: не-TMDB картинки не считаем', F._imgAltUrl(U) === U);
        err(U);
        t('Постеры: 3 ошибки — оригинал TMDB', F._imgAltUrl(U) === 'https://image.tmdb.org/t/p/w300/a.jpg');
        err(U); err(U); err(U);
        t('Постеры: запоздалые ошибки старого адреса не уводят дальше', F._imgAltUrl(U) === 'https://image.tmdb.org/t/p/w300/a.jpg');
        const O = 'https://image.tmdb.org/t/p/w300/a.jpg'; err(O); err(O); err(O);
        t('Постеры: оригинал не отвечает — nl.imagetmdb.com', F._imgAltUrl(U) === 'https://nl.imagetmdb.com/t/p/w300/a.jpg');
        const N = 'https://nl.imagetmdb.com/t/p/w300/a.jpg'; err(N); err(N); err(N);
        t('Постеры: и он — прокси weserv', F._imgAltUrl(U) === 'https://images.weserv.nl/?url=image.tmdb.org/t/p/w300/a.jpg');
        const W = 'https://images.weserv.nl/?url=image.tmdb.org/t/p/w300/a.jpg'; err(W); err(W); err(W);
        t('Постеры: запасные кончились — снова адрес ядра', F._imgAltUrl(U) === U);
        // ядро уже на оригинале: первый запасной — не он же
        const O2 = 'https://image.tmdb.org/t/p/w300/b.jpg'; err(O2); err(O2); err(O2);
        t('Постеры: ядро на оригинале — переходим сразу на nl', F._imgAltUrl(O2) === 'https://nl.imagetmdb.com/t/p/w300/b.jpg');
        let saved = null; try { saved = JSON.parse(ctx.localStorage.getItem('bs_img_alt')); } catch (e) {}
        t('Постеры: рабочий запасной адрес запомнен на 6 часов', !!saved && saved.i === 1 && saved.u - Date.now() > 5 * 3600000);
        ctx.localStorage.setItem('bs_img_alt', JSON.stringify({ i: 2, u: Date.now() + 60000 })); F._imgLoad();
        t('Постеры: новый запуск сразу идёт через запомненный адрес', F._imgAltUrl(U) === 'https://images.weserv.nl/?url=image.tmdb.org/t/p/w300/a.jpg');
        ctx.localStorage.setItem('bs_img_alt', JSON.stringify({ i: 0, u: Date.now() - 1 })); F._imgLoad();
        t('Постеры: просроченная запись не мешает', F._imgAltUrl(U) === 'https://images.weserv.nl/?url=image.tmdb.org/t/p/w300/a.jpg');
        ctx.localStorage.setItem('bs_img_alt', '{bad'); F._imgLoad();
        t('Постеры: битая запись не ломает', F._imgAltUrl(U).indexOf('https://') === 0);
    }
    {   // плагин Skaz t.js переприсваивает TMDB.image позже нас — наша обёртка остаётся сверху (2.4.5)
        const T = { image: (u) => 'https://core/' + u };
        F._stickyWrap(T, 'image', (u) => u + '#bs');
        T.image = function (u) { return 'https://imagetmdb.cubnotrip.top/' + u; };
        t('Постеры: чужое присваивание TMDB.image не снимает нашу обёртку', T.image('t/p/a.jpg') === 'https://imagetmdb.cubnotrip.top/t/p/a.jpg#bs' && T.image.__bs === true);
        T.image = T.image;
        t('Постеры: присваивание самой обёртки не зацикливает', T.image('x') === 'https://imagetmdb.cubnotrip.top/x#bs');
        const old = T.image;
        T.image = function (u) { return old(u) + '?p2'; };
        t('Постеры: плагин-обёртка над нашей (зовёт старую) — без бесконечного круга', T.image('y') === 'https://imagetmdb.cubnotrip.top/y?p2#bs');
        const T2 = { image: (u) => 'core/' + u };
        F._stickyWrap(T2, 'image', (u) => u + '#bs');
        const o1 = T2.image; T2.image = (u) => o1(u) + '+a';
        const o2 = T2.image; T2.image = (u) => o2(u) + '+b';
        t('Постеры: две плагин-обёртки подряд — вся цепочка, наша поправка один раз', T2.image('z') === 'core/z+a+b#bs');
    }
    {   // первый запуск (2.4.9): ничего не запомнено — одна маленькая проверка адреса ядра, не ждём 3 ошибок карточек
        const U = 'http://imagetmdb.cubnotrip.top/t/p/w300/a.jpg?email=';
        const mk = (ls, imgs) => {
            const probes = [], timers = [];
            const c = { console: { log() {} }, JSON, Math, Date, String, Object, Array, RegExp,
                setTimeout: (f, ms) => { timers.push({ f, ms }); return timers.length; }, clearTimeout: (id) => { if (timers[id - 1]) timers[id - 1].f = null; },
                setInterval: () => 0, navigator: { userAgent: 'x' },
                XMLHttpRequest: Object.assign(function () {}, { prototype: { open() {}, send() {} } }), Node: Object.assign(function () {}, { prototype: { appendChild() {} } }),
                Image: function () { probes.push(this); },
                document: { querySelectorAll: () => [], getElementsByTagName: (n) => (n.toLowerCase() === 'img' ? imgs || [] : []), documentElement: {}, addEventListener() {} },
                Lampa: { Storage: { get: (k, d) => JSON.parse(d || 'null'), set() {} }, Noty: { show() {} } } };
            c.window = c;
            c.localStorage = { getItem: k => (k in ls ? ls[k] : null), setItem: (k, v) => { ls[k] = String(v); }, removeItem: k => { delete ls[k]; } };
            vm.createContext(c); vm.runInContext(fs.readFileSync(path.join(SRC, 'bsfeatures.js'), 'utf8') + ';this.M=BSFeatures;', c);
            c.M._imgLoad();
            return { F: c.M, probes, timers };
        };
        {   // адрес ядра не отвечает
            const ls = {}, img = { tagName: 'IMG', src: U }, other = { tagName: 'IMG', src: 'http://site/logo.png' }, k = mk(ls, [img, other]);
            const first = k.F._imgAltUrl(U);
            t('Постеры, первый запуск: пока проверка идёт — адрес ядра, проверка одна и маленькая',
                first === U && k.probes.length === 1 && /^http:\/\/imagetmdb\.cubnotrip\.top\/t\/p\/w92\/a\.jpg/.test(k.probes[0].src || ''));
            k.F._imgAltUrl(U); k.F._imgAltUrl('http://imagetmdb.cubnotrip.top/t/p/w300/b.jpg');
            t('Постеры, первый запуск: повторные вызовы не плодят проверок', k.probes.length === 1);
            if (k.probes[0] && k.probes[0].onerror) k.probes[0].onerror();
            t('Постеры, первый запуск: проверка не прошла — сразу оригинал TMDB', k.F._imgAltUrl(U) === 'http://image.tmdb.org/t/p/w300/a.jpg');
            let s = null; try { s = JSON.parse(ls.bs_img_alt); } catch (e) {}
            t('Постеры, первый запуск: выбранный адрес запомнен', !!s && s.i === 0 && s.u > Date.now());
            t('Постеры, первый запуск: уже нарисованные карточки с мёртвого адреса — сразу с запасного, чужие картинки не трогаем',
                img.src === 'http://image.tmdb.org/t/p/w300/a.jpg' && other.src === 'http://site/logo.png');
        }
        {   // адрес ядра молчит дольше 2 с — тоже не отвечает
            const ls = {}, k = mk(ls);
            k.F._imgAltUrl(U);
            const tm = k.timers.filter(x => x.f && x.ms > 0 && x.ms <= 2500);
            tm.forEach(x => x.f());
            t('Постеры, первый запуск: адрес ядра молчит — по таймеру тоже на запасной', tm.length === 1 && k.F._imgAltUrl(U) === 'http://image.tmdb.org/t/p/w300/a.jpg');
        }
        {   // адрес ядра работает — ничего не меняем
            const ls = {}, k = mk(ls);
            k.F._imgAltUrl(U);
            if (k.probes[0] && k.probes[0].onload) k.probes[0].onload();
            k.timers.forEach(x => x.f && x.f());
            t('Постеры, первый запуск: адрес ядра отвечает — остаёмся на нём, ничего не запоминаем',
                k.probes.length === 1 && k.F._imgAltUrl(U) === U && !ls.bs_img_alt && k.probes.length === 1);
        }
        {   // запасной уже запомнен — проверок нет
            const ls = { bs_img_alt: JSON.stringify({ i: 1, u: Date.now() + 60000 }) }, k = mk(ls);
            t('Постеры: запомненный адрес — без проверки адреса ядра', k.F._imgAltUrl(U) === 'http://nl.imagetmdb.com/t/p/w300/a.jpg' && k.probes.length === 0);
        }
    }
    t('IPTV: разбор — разделы по каналам, последний #EXTINF без ссылки тоже в списке',
        p.playlist.channels.length === 3 && p.playlist.channels[2].url === undefined &&
        p.playlist.menu.some(m => m.name === 'Uzbekistan' && m.count === 2) && p.playlist.menu.some(m => m.name === 'Новости' && m.count === 1));
    t('IPTV: разбор — не m3u не подсылаем', F._iptvParse('мусор') === null && F._iptvParse('') === null);
    // браузер по https: http-каналы страница не загрузит — их нет в списке, а адрес плейлиста — зеркало без них
    {
        const sec = '#EXTM3U\n#EXTINF:-1,Защищённый\nhttps://a/1.m3u8\n#EXTINF:-1,Открытый\nhttp://b/2.m3u8\n';
        ctx.location = { protocol: 'https:' };
        const ps = F._iptvParse(sec), u = F._iptvUrl(F._iptvLists[0], false);
        ctx.location = { protocol: 'http:' };
        const ph = F._iptvParse(sec);
        t('IPTV: на странице https — только https-каналы и список /iptv/s/, на http и ТВ — все',
            ps.playlist.channels.length === 1 && ps.playlist.channels[0].url === 'https://a/1.m3u8' && /\/iptv\/s\/uz\.m3u$/.test(u) &&
            ph.playlist.channels.length === 2 && !/\/s\//.test(F._iptvUrl(F._iptvLists[0], false)));
        delete ctx.location;
    }
    /* Запасные адреса канала — для сторожа плеера (переподключение → другой адрес → закрытие). */
    F._iptvAltIndex({ 'tashkent hd': ['http://a/1.m3u8', 'http://a/2.m3u8'], 'solo': ['http://b/1.m3u8'] });
    t('IPTV: запасной адрес — другой адрес того же канала (название без учёта регистра и пробелов)',
        F._iptvAlt('Tashkent HD', 'http://a/1.m3u8', []) === 'http://a/2.m3u8' && F._iptvAlt(' TASHKENT   hd ', 'http://a/1.m3u8', []) === 'http://a/2.m3u8');
    t('IPTV: запасной адрес — уже перебранные не возвращаем, один адрес — нечего предлагать',
        F._iptvAlt('Tashkent HD', 'http://a/1.m3u8', ['http://a/2.m3u8']) === null && F._iptvAlt('Solo', 'http://b/1.m3u8', []) === null);
    t('IPTV: расширение не установлено — так и говорим', F._iptvInstalled() === false);
    plugins.push({ url: 'https://cub.red/plugin/iptv', status: 1 });
    t('IPTV: расширение установлено — видим его', F._iptvInstalled() === true);
    {   // по умолчанию: ставим расширение и кладём все открытые плейлисты — один раз
        const ls = {}, added = []; let book = {};
        let list = [{ id: 'mine', custom: true, url: 'http://x/my.m3u', name: 'Мой' }];
        const c2 = { console: { log() {} }, JSON, Math, Date, String, Object, Array, RegExp, setTimeout: () => 0, setInterval: () => 0, navigator: { userAgent: 'x' },
            XMLHttpRequest: Object.assign(function () {}, { prototype: { open() {}, send() {} } }), Node: Object.assign(function () {}, { prototype: { appendChild() {} } }),
            document: { querySelectorAll: () => [], documentElement: {}, addEventListener() {} },
            Lampa: { Manifest: { cub_domain: 'cub.red' }, Plugins: { add: pl => { added.push(pl); } },
                Storage: { get: (k, d) => (k === 'iptv_playlist_custom' ? JSON.parse(JSON.stringify(list)) : k === 'plugins' ? added : k === 'iptv_pilot_book' ? book : JSON.parse(d || 'null')), set: (k, v) => { if (k === 'iptv_playlist_custom') list = v; if (k === 'iptv_pilot_book') book = v; } }, Noty: { show() {} } } };
        c2.window = c2; c2.localStorage = { getItem: k => (k in ls ? ls[k] : null), setItem: (k, v) => { ls[k] = String(v); }, removeItem: k => { delete ls[k]; } };
        vm.createContext(c2); vm.runInContext(fs.readFileSync(path.join(SRC, 'bsfeatures.js'), 'utf8') + ';this.M=BSFeatures;', c2);
        c2.M._iptvAuto();
        t('IPTV по умолчанию: расширение ставится, два списка уже внутри (с зеркала), свой на месте',
            added.length === 1 && added[0].url === 'https://cub.red/plugin/iptv' && added[0].status === 1 &&
            list.length === 1 + c2.M._iptvDefault.length && list[0].id === 'mine' && list[1].id === 'sunic-iptv-uz' &&
            list[1].url === 'https://sunic.stream/iptv/uz.m3u' && list[2].id === 'sunic-iptv-rus');
        list = list.slice(0, 2); added.length = 0; c2.M._iptvAuto();
        t('IPTV по умолчанию: открывается сразу со списком «На русском»', JSON.stringify(book) === '{"playlist":"sunic-iptv-rus"}');
        t('IPTV по умолчанию: только один раз — убранное человеком не возвращаем', added.length === 0 && list.length === 2);
        // где загружены свои «Телеканалы» (window.BSTv) — расширение не ставим, пункт «IPTV» прячем один раз
        delete ls.bs_iptv_auto; list = []; added.length = 0;
        let hide = ['Лента'], sort = ['Главная', 'IPTV', 'Фильмы', 'Телеканалы'];
        const get0 = c2.Lampa.Storage.get, set0 = c2.Lampa.Storage.set;
        c2.Lampa.Storage.get = (k, d) => (k === 'menu_hide' ? hide : k === 'menu_sort' ? sort : get0(k, d));
        c2.Lampa.Storage.set = (k, v) => { if (k === 'menu_hide') hide = v; else if (k === 'menu_sort') sort = v; else set0(k, v); };
        c2.$ = () => ({ each() {} });
        c2.M._iptvMenuOff();
        t('Телеканалов нет (старый пакет без bstv.js): меню IPTV не трогаем', JSON.stringify(hide) === '["Лента"]' && !ls.bs_iptv_menu_off);
        c2.BSTv = {}; c2.M._iptvAuto(); c2.M._iptvMenuOff();
        t('Телеканалы есть: расширение IPTV не ставим, наши списки всё равно кладём', added.length === 0 && list.length === c2.M._iptvDefault.length);
        t('Телеканалы есть: «IPTV» спрятан, «Телеканалы» на его месте', JSON.stringify(hide) === '["Лента","IPTV"]' &&
            JSON.stringify(sort) === '["Главная","Телеканалы","IPTV","Фильмы"]' && ls.bs_iptv_menu_off === '1');
        hide = ['Лента']; c2.M._iptvMenuOff();
        t('Телеканалы есть: вернул «IPTV» в меню сам — снова не прячем', JSON.stringify(hide) === '["Лента"]');
        delete c2.BSTv;
    }
    t('IPTV: выбрали ещё раз — убран только наш', F._iptvToggle('uz') === false && saved.length === 1 && saved[0].id === 'mine');
    t('IPTV: неизвестный — ничего не меняет', F._iptvToggle('xx') === false && saved.length === 1);
}
{
    // «Телеканалы»: разбор m3u и плейлисты по умолчанию
    let list = [];
    const ctx = { console: { log() {} }, JSON, Math, Date, String, Object, Array, RegExp, parseInt, setTimeout, clearTimeout,
        Lampa: { Storage: { get: () => JSON.parse(JSON.stringify(list)) } } };
    ctx.window = ctx; ctx.location = { protocol: 'http:' }; ctx.localStorage = { getItem: () => null, setItem() {} };
    vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(SRC, 'bstv.js'), 'utf8') + ';this.M=BSTv;', ctx);
    const T = ctx.M, m3u = '#EXTM3U\n#EXTINF:-1 tvg-id="a" tvg-logo="http://l/a.png" group-title="News;Kids",Первый\nhttp://x/1.m3u8|User-Agent=1\n' +
        '#EXTINF:-1,Без ссылки\n#EXTVLCOPT:x\n#EXTINF:-1 group-title="Kids",Второй\n#EXTGRP:Детские\nhttps://x/2.m3u8\n';
    let got = null; T._parse(m3u, r => { got = r; });
    t('ТВ: разбор m3u — ссылки, номера, первая группа, #EXTGRP, хвост |… отрезан',
        got && got.length === 2 && got[0].url === 'http://x/1.m3u8' && got[0].group === 'News' && got[0].num === 1 && got[1].group === 'Детские' && got[1].num === 2);
    T._parse('<html>', r => { got = r; });
    t('ТВ: не m3u — null', got === null);
    ctx.location.protocol = 'https:'; T._parse(m3u, r => { got = r; });
    t('ТВ: страница по https — http-каналы в списке (включаются через «открыть по http»)', got.length === 2);
    t('ТВ: нет плейлистов — наши «На русском» и «Узбекистан», полные списки',
        (p => p.length === 2 && p[0].id === 'sunic-iptv-rus' && p[0].url === 'https://sunic.stream/iptv/rus.m3u')(T._playlists()));
    list = [{ id: 'mine', url: 'http://my/list.m3u', name: 'Мой' }, { id: 'bad', url: 'ftp://x' }];
    t('ТВ: плейлисты из IPTV — свои, без битых', (p => p.length === 1 && p[0].name === 'Мой')(T._playlists()));
    // имя для программы — как в tools/epg_build.py norm() (значения оттуда)
    const NORM = { 'Россия 1 (-1)': 'rossya1minus1', 'Россия 1 HD': 'rossya1', 'Первый канал (+4)': 'pervyplus4', "O'zbekiston 24 (1080p)": 'ozbekiston24',
        'Ўзбекистон 24': 'ozbekiston24', 'MTV-Hits': 'mtvhits', 'НТВ HD': 'ntv', 'ТВ-3': 'tv3', '2x2 (576i)': '2h2', 'Кинохит HD orig': 'kinohit', 'Первый канал': 'pervy' };
    t('ТВ: имена каналов сравниваются так же, как у сборщика программы', Object.keys(NORM).every(n => T._norm(n) === NORM[n]));
    const pr = [Math.floor(Date.now() / 60000) - 90, Math.floor(Date.now() / 60000) - 30, 'X', ''], st = pr[0] * 60, dur = 3600;
    t('ТВ: архив shift', T._arcUrl({ url: 'http://a/1.m3u8', arc: { t: 'shift', d: 3 } }, pr).indexOf('http://a/1.m3u8?utc=' + st + '&lutc=') === 0);
    t('ТВ: архив append с шаблоном', T._arcUrl({ url: 'http://a/1.m3u8', arc: { t: 'append', d: 3, s: '?b=${start}&d=${duration}' } }, pr) === 'http://a/1.m3u8?b=' + st + '&d=' + dur);
    t('ТВ: архив flussonic', T._arcUrl({ url: 'http://a/ch/index.m3u8?token=1', arc: { t: 'flussonic', d: 3 } }, pr) === 'http://a/ch/index-' + st + '-' + dur + '.m3u8?token=1');
    t('ТВ: архив xc', /^http:\/\/h:80\/timeshift\/u\/p\/60\/\d{4}-\d\d-\d\d:\d\d-\d\d\/77\.ts$/.test(T._arcUrl({ url: 'http://h:80/u/p/77', arc: { t: 'xc', d: 3 } }, pr)));
    t('ТВ: без catchup — архива нет', T._arcUrl({ url: 'http://a/1.m3u8' }, pr) === '');
    const now = Math.floor(Date.now() / 60000), P = [[now - 60, now - 5, 'A', ''], [now - 5, now + 25, 'B', ''], [now + 25, now + 60, 'C', '']];
    t('ТВ: что идёт сейчас и дальше', (n => n && n.cur[2] === 'B' && n.next[2] === 'C')(T._epgNow(P)));
    T._parse('#EXTM3U catchup="shift" catchup-days="5"\n#EXTINF:-1,A\nhttps://x/a.m3u8\n#EXTINF:-1 catchup-days="0",B\nhttps://x/b.m3u8\n', r => { got = r; });
    t('ТВ: catchup из строки #EXTM3U, catchup-days="0" — без архива', got[0].arc && got[0].arc.t === 'shift' && got[0].arc.d === 5 && !got[1].arc);
    // разделы в своих плейлистах пишут по-разному — все варианты должны дать раздел, а не «всё в одном»
    T._parse('﻿#EXTM3U\n#EXTINF:-1 group-title=\'Кино\',A\nhttps://x/a\n#EXTINF:-1 group-title=Спорт tvg-id=s,B\nhttps://x/b\n' +
        '#EXTINF:-1 tvg-group="Новости" tvg-name="Мир, 24",Мир, 24\nhttps://x/c\n' +
        '#EXTGRP:Детские\n#EXTINF:-1,D\nhttps://x/d\n#EXTINF:-1,E\nhttps://x/e\n#EXTINF:-1 group-title="Музыка",F\nhttps://x/f\n', r => { got = r; });
    t('ТВ: разделы — кавычки одинарные и без кавычек, tvg-group, запятая в имени', got.length === 6 && got[0].group === 'Кино' &&
        got[1].group === 'Спорт' && got[1].tid === 's' && got[2].group === 'Новости' && got[2].name === 'Мир, 24');
    t('ТВ: #EXTGRP до #EXTINF — раздел у всех следующих, свой group-title важнее', got[3].group === 'Детские' && got[4].group === 'Детские' && got[5].group === 'Музыка');
    T._parse('Федеральные,#genre#\nПервый,http://x/1.m3u8\nРоссия 1,https://x/2.m3u8#https://y/2.m3u8\nДетские,#genre#\nКарусель,http://x/3\n', r => { got = r; });
    t('ТВ: TXT-список «Раздел,#genre#» — каналы по разделам', got && got.length === 3 && got[0].group === 'Федеральные' &&
        got[1].url === 'https://x/2.m3u8' && got[2].group === 'Детские' && got[2].name === 'Карусель');
    got = null; T._parse('\n\n#EXTM3U\n#EXTINF:-1,A\nhttps://x/a\n', r => { got = r; });
    t('ТВ: пустые строки до #EXTM3U — каналы не теряются', got && got.length === 1 && got[0].name === 'A');
    got = null; T._parse('#EXTINF:-1,A\nhttps://x/a\n#EXTINF:-1,B\nhttps://x/b\n', r => { got = r; });
    t('ТВ: m3u без строки #EXTM3U — тоже m3u', got && got.length === 2 && got[1].name === 'B');
    got = null; T._parse('#EXTM3U\n#EXTINF:-1 group-title="News",Channel "X", HD\nhttps://x/a\n#EXTINF:-1 tvg-name="A, B" tvg-logo="l",Name "Q"\nhttps://x/b\n', r => { got = r; });
    t('ТВ: кавычки в имени канала — имя целиком', got && got[0].name === 'Channel "X", HD' && got[1].name === 'Name "Q"');
}
{
    // «Телеканалы»: заголовки меню экранированы, ссылка #bstv=… проверяется, поздние ответы не переключают, EPG помнит адрес
    const mk = () => {
        const o = { ls: {}, sel: [], reqs: [], noties: [], played: [], toggles: [], custom: [] };
        const chain = new Proxy(function () {}, { get: (x, k) => (k === 'length' ? 0 : () => chain), apply: () => chain });
        function Reguest() { this.w = 0; }
        Reguest.prototype = { timeout(w) { this.w = w; }, silent(u, ok, fail) { o.reqs.push({ u, ok, fail, w: this.w }); } };
        const Lampa = { Storage: { get: () => JSON.parse(JSON.stringify(o.custom)), set: (k, v) => { o.custom = v; } }, Select: { show: s => o.sel.push(s) },
            Noty: { show: s => o.noties.push(s) }, Controller: { toggle: n => o.toggles.push(n), enabled: () => ({ name: 'bstv' }) }, Reguest,
            PlayerIPTV: { listener: { send: (n, d) => o.played.push(d.channel.url) } }, PlayerVideo: { pause() {} } };
        const ctx = { console: { log() {} }, JSON, Math, Date, String, Object, Array, RegExp, parseInt, isNaN, setTimeout: () => 0, clearTimeout() {},
            Lampa, $: () => chain, decodeURIComponent, encodeURIComponent };
        ctx.window = ctx; ctx.location = { protocol: 'http:', hash: '', pathname: '/lampa/', search: '' }; ctx.history = { replaceState() {} };
        ctx.localStorage = { getItem: k => (k in o.ls ? o.ls[k] : null), setItem: (k, v) => { if (o.full) throw new Error('QuotaExceededError'); o.ls[k] = String(v); }, removeItem: k => { delete o.ls[k]; } };
        vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(SRC, 'bstv.js'), 'utf8') + ';this.M=BSTv;', ctx);
        o.T = ctx.M; o.ctx = ctx; o.chain = chain;
        o.S = extra => Object.assign({ root: chain, panel: '', num: '', zap: -1, info: false, focus: 0, cfocus: 0, playing: true, view: { list: [], type: 'all', title: 'Все каналы' } }, extra || {});
        return o;
    };
    const XSS = '<img src=x onerror=alert(1)>';
    let o = mk(), T = o.T;
    let h = T._t.hashData({ pl: 'x1', name: XSS, url: 'http://a/b.m3u', ch: { name: '<b>K</b>', url: 'http://c/1.m3u8', logo: 'javascript:alert(1)' } });
    t('ТВ #bstv: название плейлиста и канала — без разметки, логотип только http(s)', h && !/[<>]/.test(h.pl.name) && !/[<>]/.test(h.ch.name) && h.ch.logo === '' && h.pl.url === 'http://a/b.m3u');
    t('ТВ #bstv: адрес не http(s) или с кавычкой — не принимаем',
        T._t.hashData({ pl: 'x1', url: 'javascript:alert(1)', ch: { url: 'http://c/1' } }) === null && T._t.hashData({ pl: 'x1', url: 'http://a/', ch: { url: 'http://c/"onerror="1' } }) === null &&
        T._t.hashData({ pl: '<x>', url: 'http://a/', ch: { url: 'http://c/1' } }) === null);
    h = T._t.hashData({ pl: 'sunic-iptv-uz', name: XSS, url: 'http://evil/list.m3u', ch: { name: 'A', url: 'https://c/1' } });
    t('ТВ #bstv: наш список — наш адрес и наше название, что бы ни было в ссылке', h.pl.url === 'https://sunic.stream/iptv/uz.m3u' && h.pl.name === 'Узбекистан' && h.pl.key === 'uz');
    o.ctx.location.hash = '#bstv=' + encodeURIComponent(JSON.stringify({ pl: 'x1', name: XSS, url: 'http://a/b.m3u', ch: { name: 'A', url: 'http://c/1' } }));
    t('ТВ #bstv: ссылка принята — сохранено уже очищенное', T._t.fromHash() === true && !/[<>]/.test(o.ls.bs_tv_extra) && JSON.parse(o.ls.bs_tv_last).pl === 'x1');
    o.ls.bs_tv_extra = JSON.stringify({ id: 'old', name: XSS, url: 'http://a/old.m3u' });
    t('ТВ: старая запись bs_tv_extra с разметкой — в списке без неё', (p => p.some(x => x.id === 'old') && p.every(x => !/[<>]/.test(x.name)))(T._playlists()));
    o.ls.bs_tv_extra = JSON.stringify({ id: 'old', name: 'Old', url: 'javascript:alert(1)' });
    t('ТВ: старая запись bs_tv_extra с плохим адресом — не показываем', !T._playlists().some(x => x.id === 'old'));
    // меню «Плейлист»: названия экранированы; пришедший ссылкой — можно убрать
    o.custom = [{ id: 'm1', url: 'http://m/1.m3u', name: '<i>Мой</i>' }];
    o.ls.bs_tv_extra = JSON.stringify({ id: 'ex', name: 'Из ссылки', url: 'http://e/1.m3u' });
    T._t.set(o.S({ pl: { id: 'ex', name: 'Из ссылки', url: 'http://e/1.m3u', key: '' } }));
    T._t.choosePlaylist('bstv');
    let s1 = o.sel[o.sel.length - 1];
    t('ТВ: меню «Плейлист» — названия экранированы (Lampa.Select вставляет HTML)', s1.items[0].title === '&lt;i&gt;Мой&lt;/i&gt;' && s1.items.every(i => !/<i>/.test(i.title)));
    const del = s1.items.filter(i => i.act === 'del')[0];
    t('ТВ: плейлист из ссылки #bstv=… можно убрать', !!del && del.title === 'Убрать «Из ссылки»');
    s1.onSelect(del);
    t('ТВ: убрали плейлист из ссылки — bs_tv_extra стёрт, свои плейлисты на месте', !('bs_tv_extra' in o.ls) && o.custom.length === 1 && !T._playlists().some(x => x.id === 'ex'));
    // действия с каналом: заголовок экранирован; избранное не записалось — так и говорим
    T._t.set(o.S({ pl: { id: 'm1', name: 'M', url: 'http://m/1.m3u', key: '' }, cur: { name: '<b>X</b>', url: 'http://x/1' } }));
    T._t.actions();
    s1 = o.sel[o.sel.length - 1];
    t('ТВ: меню действий — название канала экранировано', s1.title === '&lt;b&gt;X&lt;/b&gt;');
    o.full = true; s1.onSelect({ act: 'fav' }); o.full = false;
    t('ТВ: избранное не записалось (память полна) — «Добавлено» не говорим', /Не сохранилось/.test(o.noties[o.noties.length - 1]));
    s1.onSelect({ act: 'fav' });
    t('ТВ: избранное записалось — «Добавлено в избранное»', o.noties[o.noties.length - 1] === 'Добавлено в избранное');
    // выбрали A (медленный), потом B: поздний ответ A не переключает обратно
    o = mk(); T = o.T;
    o.custom = [{ id: 'a', url: 'http://a/1.m3u', name: 'A' }, { id: 'b', url: 'http://b/1.m3u', name: 'B' }];
    T._t.set(o.S({ pl: { id: 'a', name: 'A', url: 'http://a/1.m3u', key: '' } }));
    T._t.switchPlaylist('a'); T._t.switchPlaylist('b');
    const ra = o.reqs.find(r => r.u === 'http://a/1.m3u'), rb = o.reqs.find(r => r.u === 'http://b/1.m3u');
    rb.ok('#EXTM3U\n#EXTINF:-1,B1\nhttp://b/ch1\n'); ra.ok('#EXTM3U\n#EXTINF:-1,A1\nhttp://a/ch1\n');
    t('ТВ: поздний ответ прежнего плейлиста не переключает обратно', T._t.get().pl.id === 'b' && o.played.join() === 'http://b/ch1');
    T._t.reload(); const rr = o.reqs[o.reqs.length - 1]; T._t.switchPlaylist('a');      // «A» уже в памяти — сразу
    rr.ok('#EXTM3U\n#EXTINF:-1,B1\nhttp://b/ch1\n#EXTINF:-1,B2\nhttp://b/ch2\n');
    t('ТВ: поздний ответ «Обновить список» после смены плейлиста — не применяется', T._t.get().pl.id === 'a' && T._t.get().data.channels[0].name === 'A1' && !o.noties.some(n => /Каналов: 2/.test(n)));
    // программа передач: первая попытка ~8 с, рабочий адрес запоминается, неудачи — 5 минут не спрашиваем
    o = mk(); T = o.T;
    let got1 = 'none'; T._t.epgGet({ name: 'Первый канал', tid: '' }, p => { got1 = p; });
    t('ТВ EPG: первая попытка — не дольше 8 с', o.reqs.length === 1 && /raw\.githubusercontent/.test(o.reqs[0].u) && o.reqs[0].w === 8000);
    o.reqs[0].fail();
    t('ТВ EPG: не ответил — следующий адрес, ему обычное время', o.reqs.length === 2 && /jsdelivr/.test(o.reqs[1].u) && o.reqs[1].w === 25000);
    o.reqs[1].ok(JSON.stringify({ ids: { x2: 'k2' }, names: { pervy: 'k1' } }));
    t('ТВ EPG: передачи канала — сразу с адреса, который ответил', o.reqs.length === 3 && /jsdelivr.*c\/k1\.json$/.test(o.reqs[2].u) && o.reqs[2].w === 8000);
    o.reqs[2].ok(JSON.stringify({ p: [[1, 2, 'A', '']] }));
    t('ТВ EPG: передачи пришли', got1 && got1[0][2] === 'A');
    let got2 = 'none'; T._t.epgGet({ name: 'zz', tid: 'x2' }, p => { got2 = p; });
    const n2 = o.reqs.length; o.reqs[n2 - 1].fail(); o.reqs[o.reqs.length - 1].fail(); o.reqs[o.reqs.length - 1].fail();
    const n3 = o.reqs.length; let got3 = 'none'; T._t.epgGet({ name: 'zz', tid: 'x2' }, p => { got3 = p; });
    t('ТВ EPG: канал нигде не нашёлся — 5 минут не спрашиваем снова', got2 === null && got3 === null && o.reqs.length === n3 && n3 === n2 + 2);
    o = mk(); T = o.T;
    let gi = 'none'; T._t.epgGet({ name: 'A' }, p => { gi = p; });
    o.reqs[0].fail(); o.reqs[1].fail(); o.reqs[2].fail();
    let gi2 = 'none'; T._t.epgGet({ name: 'A' }, p => { gi2 = p; });
    t('ТВ EPG: список каналов программы нигде не открылся — 5 минут не спрашиваем', gi === null && gi2 === null && o.reqs.length === 3);
    // программа пришла поздно, а человек уже открыл список каналов — пульт не забираем
    o = mk(); T = o.T;
    const ch1 = { name: 'Первый канал', url: 'http://x/1' };
    T._t.set(o.S({ pl: { id: 'a', name: 'A', url: 'http://a/1.m3u', key: '' }, cur: ch1 }));
    T._t.openEpg(); T._t.get().panel = 'list';
    o.reqs[0].ok(JSON.stringify({ ids: {}, names: { pervy: 'k1' } })); o.reqs[1].ok(JSON.stringify({ p: [[1, 2, 'A', '']] }));
    t('ТВ EPG: поздний ответ — список не прячем и пульт не забираем', T._t.get().panel === 'list' && !T._t.get().epg && o.toggles.indexOf('bstv_epg') < 0);
    T._t.get().panel = ''; T._t.openEpg();
    t('ТВ EPG: ответ вовремя — программа открыта', T._t.get().panel === 'epg' && o.toggles.indexOf('bstv_epg') >= 0);
}
/* ---- ряды на главной (Lampa.ContentRows): «Продолжить с места» и «Новые серии ваших сериалов» ---- */
{
    const mk = (opt) => {
        opt = opt || {};
        // ряды включены вручную (по умолчанию выключены — главная как у Lampa, владелец 2026-12-01); opt.fresh — чистый запуск
        const store = Object.assign(opt.fresh ? {} : { bs_home_rows: 'true' }, opt.store || {}), pushes = [], rows = [];
        const ls = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
        const ctx = { $: () => ({}), document: { addEventListener() {} }, console: { log() {}, warn() {} }, setTimeout: () => 0, setInterval: () => 0, clearInterval() {},
            Date, Math, JSON, String, Object, Array, parseInt, isNaN, isFinite, localStorage: ls,
            Lampa: { Noty: { show() {} }, Utils: { hash: x => 'h:' + x }, Activity: { active: () => ({}), push: o => pushes.push(o) },
                Storage: { get: (k, d) => d, field: () => undefined, cache: () => ({}) } } };
        if (!opt.noRows) ctx.Lampa.ContentRows = { add: r => rows.push(r) };
        if (opt.tg) ctx.BSTelegram = opt.tg;
        ctx.window = ctx; vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(SRC, 'bscontinue.js'), 'utf8') + ';this.M=BSContinue;', ctx);
        return { M: ctx.M, store, pushes, rows, ctx };
    };
    // ряд по номеру: 0 — «Продолжить», 1 — новые серии (Lampa ставит их наверх в порядке index и регистрации)
    const byNo = (e, i) => e.rows.filter(r => r.name === (i ? 'bs_home_news' : 'bs_home_continue'))[0];
    const rowOf = (e, i, screen) => { const r = byNo(e, i); if (!r) return null; const f = r.call({}, screen || 'main'); if (typeof f !== 'function') return null; let got = null; f(x => { got = x; }); return got; };
    const tv = { id: 7, name: 'Сериал', original_name: 'Show', poster_path: '/p.jpg', first_air_date: '2024-01-01' };
    const film = { id: 9, title: 'Фильм', original_title: 'Film', poster_path: '/f.jpg', release_date: '2020-01-01' };
    const rec = (card, s, e, pos, dur, extra) => Object.assign({ card, mt: card.name ? 'tv' : 'movie', s, e, pos, dur, at: 1, done: pos / dur >= 0.92 }, extra || {});
    const hr = e => { try { return typeof e.M.homeRows === 'function' ? e.M.homeRows() : 'нет homeRows'; } catch (x) { return 'throw'; } };

    let e = mk();
    const ok = hr(e);
    // как call$1 в app.js: ряды по очереди регистрации, каждый — Arrays.insert(calls, index, ряд)
    const order = e => { const calls = ['tmdb1', 'tmdb2']; e.rows.forEach(r => { const f = r.call({}, 'main'); if (f) calls.splice(r.index || 0, 0, r.name); }); return calls.join(); };
    t('главная: есть Lampa.ContentRows — два ряда наверху главной', ok === true && e.rows.length === 2 && !!byNo(e, 0) && !!byNo(e, 1) &&
        e.rows.every(r => r.name && r.title && typeof r.call === 'function' && (r.screen || []).indexOf('main') >= 0));
    hr(e);
    t('главная: повторная регистрация рядов не удваивает', e.rows.length === 2);
    t('главная: названия рядов', !!byNo(e, 1) && byNo(e, 0).title === 'Продолжить с места' && byNo(e, 1).title === 'Новые серии ваших сериалов');
    t('главная: пусто — рядов нет (call ничего не отдаёт)', !!byNo(e, 1) && rowOf(e, 0) === null && rowOf(e, 1) === null);

    const e2 = mk({ noRows: true });
    t('главная: старая Lampa без ContentRows — ничего не делаем и не падаем', hr(e2) === false);

    e = mk({ store: { bs_resume: JSON.stringify([rec(tv, 2, 5, 600, 2400), rec(film, 0, 0, 3000, 7200)]) } });
    hr(e);
    let c = rowOf(e, 0);
    t('продолжить на главной: карточки из записей bs_resume, свежие первыми', !!c && c.results.length === 2 && c.results[0].id === 7 && c.results[1].id === 9 && c.title === 'Продолжить с места');
    t('продолжить на главной: карточка как у TMDB (постер, имя) и подпись серии', !!c && c.results[0].poster_path === '/p.jpg' && c.results[0].original_name === 'Show' && c.results[0].bs_label === 'S2 E5 · осталось 30 мин' && c.results[1].bs_label === 'осталось 1 ч 10 мин');
    try { c.results[1].params.emit.onlyEnter(); } catch (x) {}
    t('продолжить на главной: ОК — открывает карточку Lampa и продолжает (как плитка панели ТВ)', e.pushes.length === 1 && e.pushes[0].component === 'full' && e.pushes[0].id === 9 && e.pushes[0].method === 'movie');
    t('продолжить на главной: новых серий нет — второго ряда нет', !!byNo(e, 1) && rowOf(e, 1) === null);

    // новая серия у досмотренного сериала (bs_resume.news) — во втором ряду, а не в первом
    e = mk({ store: { bs_resume: JSON.stringify([rec(tv, 2, 5, 2300, 2400, { news: { s: 2, e: 6 } }), rec(film, 0, 0, 3000, 7200)]) } });
    hr(e);
    let n = rowOf(e, 1);
    c = rowOf(e, 0);
    t('новые серии на главной: из записи с вышедшей серией', !!n && n.results.length === 1 && n.results[0].id === 7 && n.results[0].bs_label === 'Новая серия S2 E6' && n.title === 'Новые серии ваших сериалов');
    t('новые серии на главной: этот сериал не повторяется в «Продолжить»', !!c && c.results.length === 1 && c.results[0].id === 9);
    try { n.results[0].params.emit.onlyEnter(); } catch (x) {}
    t('главная: порядок — «Продолжить», новые серии, потом ряды Lampa', order(e) === 'bs_home_continue,bs_home_news,tmdb1,tmdb2');
    t('главная: «Продолжить» пуст — новые серии всё равно первыми', (x => { hr(x); return order(x) === 'bs_home_news,tmdb1,tmdb2'; })(mk({ store: { bs_resume: JSON.stringify([rec(tv, 2, 5, 2300, 2400, { news: { s: 2, e: 6 } })]) } })));
    t('новые серии на главной: ОК — карточка сериала (method tv)', e.pushes.length === 1 && e.pushes[0].component === 'full' && e.pushes[0].id === 7 && e.pushes[0].method === 'tv');

    // новую серию уже начали смотреть — она в «Продолжить», не в новых
    e = mk({ store: { bs_resume: JSON.stringify([rec(tv, 2, 6, 600, 2400, { news: { s: 2, e: 6 } })]) } });
    hr(e);
    t('новые серии на главной: новую серию уже начали — только в «Продолжить»', !!byNo(e, 1) && rowOf(e, 1) === null && (rowOf(e, 0) || { results: [] }).results.length === 1);

    // сериалы из закладок/подписок с новой серией (колокольчик bstg.js) — тоже во втором ряду
    const other = { id: 77, name: 'Другой', original_name: 'Other', poster_path: '/o.jpg', source: 'tmdb' };
    e = mk({ tg: { homeNews: () => [{ card: other, s: 1, e: 3 }, { card: tv, s: 2, e: 6 }] }, store: { bs_resume: JSON.stringify([rec(tv, 2, 5, 2300, 2400, { news: { s: 2, e: 6 } })]) } });
    hr(e);
    n = rowOf(e, 1);
    t('новые серии на главной: и сериалы из закладок/подписок (bstg), без повторов', !!n && n.results.length === 2 && n.results.map(x => x.id).join() === '7,77' && n.results[1].bs_label === 'Новая серия S1 E3');

    // выключено в «Sunic Apps → Интерфейс»
    e = mk({ store: { bs_home_rows: 'false', bs_resume: JSON.stringify([rec(tv, 2, 5, 2300, 2400, { news: { s: 2, e: 6 } }), rec(film, 0, 0, 3000, 7200)]) } });
    hr(e);
    t('главная: «Ряды на главной» выключены — рядов нет', !!byNo(e, 1) && rowOf(e, 0) === null && rowOf(e, 1) === null);

    // владелец 2026-12-01: «главный экран испортил — верни как у оригинальной Lampa»: по умолчанию наших рядов нет
    e = mk({ fresh: true, store: { bs_resume: JSON.stringify([rec(tv, 2, 5, 2300, 2400, { news: { s: 2, e: 6 } }), rec(film, 0, 0, 3000, 7200)]) } });
    hr(e);
    t('главная: чистый запуск — рядов Sunic Apps нет, главная как у Lampa', rowOf(e, 0) === null && rowOf(e, 1) === null && order(e) === 'tmdb1,tmdb2');

    // ревью #16: стиль «Стрим» — у него свой ряд «Продолжить просмотр» (те же записи, с полосой просмотра): второго нет
    e = mk({ store: { bs_resume: JSON.stringify([rec(tv, 2, 5, 600, 2400), rec(film, 0, 0, 3000, 7200)]) } });
    e.ctx.BSStream = { on: () => true };
    hr(e);
    t('ревью #16: «Стрим» включён — ряда «Продолжить с места» нет (не дублирует «Продолжить просмотр» «Стрима»), новые серии остаются',
        rowOf(e, 0) === null && !!byNo(e, 1));
    e.ctx.BSStream = { on: () => false };
    t('ревью #16: «Стрим» выключен — ряд «Продолжить с места» как был', !!rowOf(e, 0));
    // ревью-2 #6 «Эпизоды» «Стрима» выбрали серию этого сериала — bscontinue не включает свою и не пишет «Продолжаю: …»
    {
        const mkA = st => { const x = mk({ store: { bs_resume: JSON.stringify([rec(tv, 2, 5, 600, 2400)]) } }); x.ctx.Lampa.Storage.cache = () => ({ 'h:Show': { season: 2, episode: 5 } }); x.ctx.BSStream = st; return x; };
        const a1 = mkA({ on: () => true, _state: { ep: { id: 7, s: 1, e: 3, until: Date.now() + 60000 } } }), o1 = { component: 'lampacskaz', movie: tv };
        a1.M._autoResume(o1);
        const a2 = mkA(undefined), o2 = { component: 'lampacskaz', movie: tv };
        a2.M._autoResume(o2);
        t('ревью-2 #6: «Стрим» выбрал серию — bscontinue свою не ставит; без «Стрима» — как было', o1.lampac_continue_episode === undefined && o2.lampac_continue_episode === 5);
    }
}
/* ---- bstg.js: сериалы с новой серией для ряда на главной (из колокольчика, без сети) ---- */
{
    const mk = (opt) => {
        const store = Object.assign({}, opt.store || {});
        const ls = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
        const ctx = { console: { log() {} }, Date, Math, JSON, String, Object, Array, parseInt, setTimeout: () => 0, setInterval: () => 0, localStorage: ls,
            BSContinue: { _load: () => opt.resume || [] },
            Lampa: { Favorite: { get: q => q.type === 'book' ? opt.fav || [] : [] },
                Timeline: opt.seen ? { link: (c, s, e) => ({ card: 'tv_' + c.id, season: s, episode: e }), view: (h, m) => (opt.seen[m.card + ':' + m.season + ':' + m.episode] ? { percent: 30 } : { percent: 0 }) } : undefined } };
        ctx.window = ctx; vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(SRC, 'bstg.js'), 'utf8') + ';this.M=BSTelegram;', ctx);
        return ctx.M;
    };
    const hn = T => { try { return typeof T.homeNews === 'function' ? T.homeNews() : null; } catch (x) { return null; } };
    const S = { id: 5, name: 'Сериал', original_name: 'Show', poster_path: '/s.jpg', source: 'tmdb' };
    const bells = JSON.stringify(['ep:5:1:4', 'ep:6:1:1', 'ep:5:1:3', 'q:5']);
    let h = hn(mk({ fav: [S], store: { bs_bell_seen: bells } }));
    t('новые серии (bstg): из колокольчика — только отслеживаемые, последняя серия', !!h && h.length === 1 && h[0].card.id === 5 && h[0].s === 1 && h[0].e === 4);
    h = hn(mk({ fav: [S], store: { bs_bell_seen: bells }, resume: [{ card: { id: 5 }, s: 1, e: 4 }] }));
    t('новые серии (bstg): серию уже смотрели на ТВ — нет', !!h && h.length === 0);
    h = hn(mk({ fav: [S], store: { bs_bell_seen: bells }, seen: { 'tv_5:1:4': 1 } }));
    t('новые серии (bstg): серию начали в Lampa (CUB) — нет', !!h && h.length === 0);
    h = hn(mk({ fav: [S], store: { bs_bell_seen: bells, bs_tg_muted: '["5"]' } }));
    t('новые серии (bstg): отписались — нет', !!h && h.length === 0);
    h = hn(mk({ fav: [], store: {} }));
    t('новые серии (bstg): ничего нет — пусто', !!h && h.length === 0);
}
/* ---- bsstyle.js: «Стиль главной» — по умолчанию как в Lampa, стили включаются целиком или не включаются совсем ---- */
{
    // маленький jQuery для проверок: элементы с className; строковые селекторы — пустой набор (меню и шапки в тестах нет)
    const wrap = (els) => {
        const w = { length: els.length, els };
        els.forEach((e, i) => { w[i] = e; });
        const cls = e => (e.className || '').split(/\s+/).filter(Boolean);
        w.addClass = c => { els.forEach(e => { const l = cls(e); c.split(/\s+/).forEach(x => { if (x && l.indexOf(x) < 0) l.push(x); }); e.className = l.join(' '); }); return w; };
        w.removeClass = c => { els.forEach(e => { const rm = c.split(/\s+/); e.className = cls(e).filter(x => rm.indexOf(x) < 0).join(' '); }); return w; };
        w.hasClass = c => els.some(e => cls(e).indexOf(c) >= 0);
        w.toggleClass = (c, on) => (on ? w.addClass(c) : w.removeClass(c));
        w.on = () => w; w.trigger = () => w; w.remove = () => w; w.first = () => wrap(els.slice(0, 1)); w.attr = () => w; w.insertAfter = () => w;
        w.find = () => wrap([]); w.children = () => wrap([]); w.each = f => { els.forEach((e, i) => f.call(e, i, e)); return w; };
        w.filter = () => wrap([]); w.not = () => w; w.text = () => '';
        return w;
    };
    const $ = s => (typeof s === 'string' ? wrap([]) : Array.isArray(s) ? wrap(s) : wrap(s ? [s] : []));
    $.trim = s => String(s).trim();
    const mkStyle = (opt) => {
        opt = opt || {};
        const store = Object.assign({}, opt.store || {});
        const calls = { follow: [], remove: [], rows: [], rowsRemoved: [], menu: 0, comp: [], push: [], toggles: [], reqs: [], noty: [], select: 0, settings: [], intervals: [] };
        const ls = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
        const headEls = [];
        const addHead = e => { e.parentNode = { removeChild: x => { const i = headEls.indexOf(x); if (i >= 0) headEls.splice(i, 1); } }; headEls.push(e); };
        const document = { hidden: false, body: { className: 'platform--browser' }, head: { appendChild: addHead },
            getElementById: id => headEls.find(e => e.id === id) || null, getElementsByTagName: () => [],
            createElement: () => ({ style: {}, appendChild() {}, setAttribute() {}, parentNode: null }), createTextNode: x => ({ x }),
            addEventListener() {}, removeEventListener() {} };
        const MainMap = { Items: { onUp() {}, onAppend() {} }, Create: { onCreateAndAppend() {} } };
        const snapMain = () => JSON.stringify(Object.keys(MainMap.Items)) + String(MainMap.Items.onUp) + String(MainMap.Items.onAppend);
        const snap0 = snapMain();
        const net = opt.net || (() => null);
        function Reguest() { this.timeout = () => {}; this.silent = (u, ok, err) => { calls.reqs.push(u); const r = net(u); if (r) ok({ results: r }); else err(); }; }
        const Lampa = opt.lampa === null ? undefined : Object.assign({
            Listener: { follow: (n) => calls.follow.push(n), remove: (n) => calls.remove.push(n) },
            Controller: { add() {}, toggle: n => calls.toggles.push(n), collectionSet() {}, collectionFocus() {}, listener: { follow() {}, remove() {} }, enabled: () => ({ name: 'content' }) },
            Activity: { active: () => ({ component: 'main' }), push: o => calls.push.push(o), replace() {} },
            ContentRows: { add: r => calls.rows.push(r), remove: r => calls.rowsRemoved.push(r) },
            Maker: { map: n => (n === 'Main' ? MainMap : {}), make: (n, obj) => { const c = { obj, built: null, emptied: 0, mods: [], use(m) { this.mods.push(m); },
                build(d) { this.built = d; }, empty() { this.emptied++; } }; return c; } },
            Component: { add: (n) => calls.comp.push(n), get: () => undefined },
            Menu: { addButton: () => { calls.menu++; return $([{}]); } },
            SettingsApi: { addParam: p => calls.settings.push(p) },
            TMDB: { api: p => 'https://tmdb/' + p, key: () => 'K' }, Reguest,
            Favorite: { get: q => (opt.fav && opt.fav[q.type]) || [] },
            Api: { img: (p, sz) => 'https://img/' + sz + p },
            Noty: { show: x => calls.noty.push(x) }, Select: { show: () => { calls.select++; } }
        }, opt.lampa || {});
        const ctx = { console: { log() {} }, Date, Math, JSON, String, Object, Array, Number, parseInt, isNaN, Image: function () {},
            setTimeout: () => 0, clearTimeout() {}, setInterval: f => { calls.intervals.push(f); return calls.intervals.length; }, clearInterval() {},
            localStorage: ls, document, $, Navigator: { canmove: () => false, move() {} }, Lampa, BSContinue: opt.cont };
        ctx.window = ctx; ctx.appready = opt.appready !== false;
        vm.createContext(ctx);
        vm.runInContext(fs.readFileSync(path.join(SRC, 'bsstyle.js'), 'utf8') + ';this.M=BSStyle;', ctx);
        const tick = () => { calls.intervals.slice().forEach(f => f()); };
        return { M: ctx.M, ctx, store, calls, document, headEls, snapMain, snap0, tick };
    };
    const card = (id, o) => Object.assign({ id, title: 'Фильм ' + id, poster_path: '/p' + id + '.jpg', backdrop_path: '/b' + id + '.jpg', release_date: '2026-01-01', vote_average: 7 }, o || {});
    const many = (from, n) => Array.from({ length: n }, (_, i) => card(from + i));

    // 1. «Как в Lampa» (по умолчанию, холодный старт): ничего не трогаем
    let s = mkStyle();
    s.tick(); s.M.start();
    t('стиль главной: по умолчанию «Как в Lampa» — без класса, слушателей, рядов, стилей, пункта меню и запросов',
        s.M.current() === 'lampa' && s.calls.intervals.length === 0 && !/bs-style/.test(s.document.body.className) && s.calls.follow.length === 0 &&
        s.calls.rows.length === 0 && s.calls.menu === 0 && s.headEls.length === 0 && s.calls.reqs.length === 0 && !s.M._state.on);
    t('стиль главной: по умолчанию ядро Lampa не тронуто (Maker.map(Main))', s.snapMain() === s.snap0);
    {   // выбор вида до запуска Lampa (bslook.js): стиль записан после загрузки bsstyle.js — arm() перечитывает и ждёт главную
        const a = mkStyle({ appready: false }); const n0 = a.calls.intervals.length;
        a.store.bs_home_style = 'kinozal'; if (a.M.arm) { a.M.arm(); a.M.arm(); } const n1 = a.calls.intervals.length; a.tick();
        t('стиль главной: arm() — стиль выбран до запуска Lampa (экран выбора вида): встаём до первой главной, один таймер', n0 === 0 && n1 === 1 && a.M._state.on && /bs-style-kinozal/.test(a.document.body.className));
        const b = mkStyle(); if (b.M.arm) b.M.arm();
        t('стиль главной: arm() при «Как в Lampa» — ничего', b.calls.intervals.length === 0);
    }
    const prm = s.calls.settings.find(p => p.param && p.param.name === 'bs_home_style');
    // «Стрим» пока в доработке: виден только ТВ с «Получать новые версии первым» (bs_beta), владелец 2026-12-02
    t('стиль главной: пункт «Стиль главной» — 5 вариантов, «Стрим» у всех (без bs_beta), по умолчанию «Как в Lampa»', !!prm && prm.param.type === 'select' && prm.param['default'] === 'lampa' &&
        Object.keys(prm.param.values).join() === 'lampa,kinozal,podborki,vitrina,stream' && prm.param.values.lampa === 'Как в Lampa');
    {
        const sb = mkStyle({ store: { bs_beta: 'true' } }); sb.tick(); sb.M.start();
        const pb = sb.calls.settings.find(p => p.param && p.param.name === 'bs_home_style');
        t('стиль главной: ТВ «новые версии первым» видит и «Стрим»', !!pb && Object.keys(pb.param.values).join() === 'lampa,kinozal,podborki,vitrina,stream' && pb.param.values.stream === 'Стрим (как Netflix)');
    }
    s = mkStyle({ store: { bs_home_style: 'что-то старое' } }); s.tick(); s.M.start();
    t('стиль главной: непонятное значение — как в Lampa', s.M.current() === 'lampa' && s.calls.follow.length === 0);

    // 2. Каждый стиль: класс и слушатели — по одному разу; «Как в Lampa» убирает всё
    ['kinozal', 'podborki', 'vitrina'].forEach(st => {
        const x = mkStyle({ store: { bs_home_style: st } });
        x.tick(); x.M.start(); x.M.start(); x.M.apply(st);
        const acts = x.calls.follow.filter(n => n === 'activity').length;
        t('стиль главной «' + st + '»: класс bs-style-' + st + ', слушатель activity один, ряды по разу, стили один раз',
            new RegExp('\\bbs-style-' + st + '\\b').test(x.document.body.className) && acts === 1 && x.calls.rows.length === 2 &&
            x.headEls.filter(e => e.id === 'bs-style-css').length === 1 && x.M._state.on);
        t('стиль главной «' + st + '»: «Продолжить просмотр» в меню — только у Кинозала', (x.calls.menu > 0) === (st === 'kinozal'));
        t('стиль главной «' + st + '»: ядро не подменено (Maker.map(Main))', x.snapMain() === x.snap0);
        x.M.apply('lampa');
        t('стиль главной «' + st + '» → «Как в Lampa»: класс, стили, слушатель и ряды убраны',
            !/bs-style/.test(x.document.body.className) && x.calls.remove.indexOf('activity') >= 0 && x.calls.rowsRemoved.length === 2 &&
            x.headEls.length === 0 && !x.M._state.on);
    });
    const order = mkStyle({ store: { bs_home_style: 'kinozal' } }); order.tick(); order.M.start();
    t('стиль главной: ряды — «Рекомендуем вам» первым, «Новинки месяца» вторым, только на главной',
        order.calls.rows[0].title === 'Рекомендуем вам' && order.calls.rows[0].index === 0 && order.calls.rows[1].title === 'Новинки месяца' &&
        order.calls.rows[1].index === 1 && order.calls.rows.every(r => r.screen.join() === 'main'));
    const late = mkStyle({ store: { bs_home_style: 'vitrina' }, appready: false }); late.tick();
    t('стиль главной: Lampa ещё не готова — ряды ждут события app ready (после рядов самой Lampa)', late.M._state.on && late.calls.rows.length === 0 && late.calls.follow.indexOf('app') >= 0);

    // 3. Нет API ядра — обычная Lampa без ошибок
    let thrown = false;
    try {
        const a = mkStyle({ store: { bs_home_style: 'kinozal' }, lampa: { Listener: { follow: undefined } } }); a.tick(); a.M.start();
        t('стиль главной: нет Lampa.Listener — вид Lampa, класса нет', !/bs-style/.test(a.document.body.className) && !a.M._state.on && a.M._state.failed);
        const b = mkStyle({ store: { bs_home_style: 'vitrina' }, lampa: { Controller: {} } }); b.tick(); b.M.start();
        t('стиль главной: нет Lampa.Controller — вид Lampa, класса нет', !/bs-style/.test(b.document.body.className) && !b.M._state.on);
        const c = mkStyle({ store: { bs_home_style: 'podborki' }, lampa: { ContentRows: undefined, Maker: undefined, Menu: undefined } }); c.tick(); c.M.start();
        t('стиль главной: нет ContentRows/Maker — стиль без своих рядов, без ошибок', c.M._state.on && c.calls.rows.length === 0);
        const d = mkStyle({ store: { bs_home_style: 'kinozal' } }); d.tick(); d.M.start();
        d.M._onActivity({ type: 'init', component: 'main', object: { activity: { component: { use() {}, html: {} } } } });   // нет scroll.minus
        t('стиль главной: у главной нет нужного API — откат на вид Lampa (класс снят)', !/bs-style/.test(d.document.body.className) && !d.M._state.on);
        const e = mkStyle({ store: { bs_home_style: 'kinozal' }, lampa: null }); e.tick();
        t('стиль главной: Lampa ещё нет — ждём, ничего не ломаем', !e.M._state.on && !e.M._state.failed);
    } catch (x) { thrown = x; }
    t('стиль главной: без API ядра — без исключений' + (thrown ? ' (' + thrown.message + ')' : ''), !thrown);

    // 4. Главная: наш модуль ставится один раз; стрелка вверх — как у Lampa, если панели нет
    const g = mkStyle({ store: { bs_home_style: 'kinozal' } }); g.tick(); g.M.start();
    const comp = { mods: [], use(m) { this.mods.push(m); }, html: {}, scroll: { minus() {} } };
    g.M._onActivity({ type: 'init', component: 'main', object: { activity: { component: comp } } });
    g.M._onActivity({ type: 'init', component: 'main', object: { activity: { component: comp } } });
    g.M._onActivity({ type: 'init', component: 'category', object: { activity: { component: { use() { throw new Error('не наша'); } } } } });
    t('главная (стиль): модуль добавлен один раз, другие экраны не трогаем', comp.mods.length === 1 && comp.__bsStyle === 'kinozal' && g.M._state.on);
    const mod = comp.mods[0];
    const toggled = [];
    const c2 = { active: 2, items: [0, 1, 2].map(i => ({ toggle: () => toggled.push(i) })) };
    mod.onlyUp.call(c2);
    t('главная (стиль): вверх с третьего ряда — на второй, как в Lampa', c2.active === 1 && toggled.join() === '1');
    mod.onDestroy();
    c2.active = 0; mod.onlyUp.call(c2);
    t('главная (стиль): вверх с первого ряда без панели — в шапку, как в Lampa', c2.active === 0 && g.calls.toggles.slice(-1)[0] === 'head');

    // 5. Широкие карточки: копии, кеш Lampa не меняется; ряды людей и особые — как есть
    const row = { title: 'Ряд', results: many(1, 5) };
    const orig = row.results;
    t('широкие карточки: обычный ряд с кадрами — стиль wide на копиях', g.M._widen(row) === true && row.results[0].params.style.name === 'wide' &&
        row.results[0] !== orig[0] && !orig[0].params && row.results[0].title === 'Фильм 1');
    t('широкие карточки: ряд людей, особых карточек или без кадров — не трогаем',
        g.M._widen({ results: [{ id: 1, name: 'Актёр', profile_path: '/a.jpg' }] }) === false &&
        g.M._widen({ results: many(1, 3).map(c => Object.assign(c, { params: { createInstance() {} } })) }) === false &&
        g.M._widen({ results: many(1, 4).map(c => Object.assign(c, { backdrop_path: '' })) }) === false);
    const inf = g.M._info(card(7, { genre_ids: [878], overview: 'Описание' }));
    t('афиша: тип, год, жанр, рейтинг и кадр w780', inf.meta.join(' · ') === 'Фильм · 2026 · Фантастика · ★ 7.0' && inf.img === 'https://img/w780/b7.jpg' && inf.descr === 'Описание');

    // 6. Ряды: новый человек (истории нет) — популярное; пустых рядов нет; второй запуск — из кеша без сети
    const pop = many(100, 20), rec = many(200, 12), fresh = many(300, 15);
    const answers = u => (/movie\/popular/.test(u) ? pop : /recommendations/.test(u) ? rec : /discover\/movie/.test(u) ? fresh : /now_playing/.test(u) ? many(400, 10) : /trending/.test(u) ? many(500, 10) : null);
    const n = mkStyle({ store: { bs_home_style: 'kinozal' }, net: answers }); n.tick(); n.M.start();
    let got = null;
    n.M._recRow(r => { got = r; });
    t('ряды: новый человек — «Рекомендуем вам» из популярного TMDB', !!got && got.length === 20 && got[0].id === 100 && n.calls.reqs.some(u => /movie\/popular\?api_key=K&language=ru/.test(u)));
    t('ряды: карточки маленькие (для кеша), с постером, источник tmdb', got.every(c => c.poster_path && c.title && c.source === 'tmdb' && !('popularity' in c)));
    const before = n.calls.reqs.length;
    n.M._recRow(r => { got = r; });
    t('ряды: второй запуск — из кеша (6 ч), без запросов', n.calls.reqs.length === before && got.length === 20);
    let nw = null; n.M._newRow(r => { nw = r; });
    t('ряды: «Новинки месяца» — фильмы за 30 дней по популярности', !!nw && nw.length === 15 &&
        n.calls.reqs.some(u => /discover\/movie\?sort_by=popularity\.desc.*primary_release_date\.gte=\d{4}-\d\d-\d\d&primary_release_date\.lte=/.test(u)));
    const few = mkStyle({ store: { bs_home_style: 'kinozal' }, net: u => (/discover/.test(u) ? many(1, 2) : /now_playing/.test(u) ? many(50, 9) : null) });
    few.tick(); few.M.start(); few.M._newRow(r => { nw = r; });
    t('ряды: новинок мало — «сейчас в кино»', nw.length === 9 && nw[0].id === 50);
    let hs = mkStyle({ store: { bs_home_style: 'podborki' }, net: answers, fav: { history: [card(9), card(900, { name: 'Сериал', title: undefined })] } }); hs.tick(); hs.M.start();
    hs.M._recRow(r => { got = r; });
    t('ряды: есть история — рекомендации TMDB по последним (фильм и сериал), без них самих',
        hs.calls.reqs.some(u => /movie\/9\/recommendations/.test(u)) && hs.calls.reqs.some(u => /tv\/900\/recommendations/.test(u)) &&
        got[0].id === 200 && !got.some(c => c.id === 9) && got.length >= 8);
    hs = mkStyle({ store: { bs_home_style: 'podborki' }, net: u => (/recommendations/.test(u) ? many(200, 3) : answers(u)), fav: { book: [card(9)] } }); hs.tick(); hs.M.start();
    hs.M._recRow(r => { got = r; });
    t('ряды: рекомендаций мало (по закладкам) — добор популярным, ряд полный', got.length === 20 && got[0].id === 200 && got[3].id === 100);
    const dead = mkStyle({ store: { bs_home_style: 'vitrina' }, net: () => null }); dead.tick(); dead.M.start();
    const rc = dead.M._rowCall(dead.M._recRow, 'Рекомендуем вам')({}, 'main');
    let sent = null; rc(j => { sent = j; });
    t('ряды: сети и кеша нет — пустой список (Lampa такой ряд не рисует), без ошибок', !!sent && Array.isArray(sent.results) && sent.results.length === 0);
    t('ряды: на других экранах и в «Как в Lampa» — ряда нет', dead.M._rowCall(dead.M._recRow, 'x')({}, 'category') === undefined &&
        (dead.M.apply('lampa'), dead.M._rowCall(dead.M._recRow, 'x')({}, 'main') === undefined));
    const old = JSON.stringify({ popular: { t: Date.now() - 2 * 86400000, r: many(700, 5) } });
    const st2 = mkStyle({ store: { bs_home_style: 'kinozal', bs_style_cache: old }, net: () => null }); st2.tick(); st2.M.start();
    st2.M._recRow(r => { got = r; });
    t('ряды: сети нет — прошлый список из кеша (до 7 дней)', got.length === 5 && got[0].id === 700);
    const big = mkStyle({ store: { bs_home_style: 'kinozal' }, net: u => many(1, 20).map(c => Object.assign(c, { overview: 'x'.repeat(3000) })) }); big.tick(); big.M.start();
    ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'].forEach(k => big.M._recRow(() => {}));
    big.M._trending(() => {}); big.M._newRow(() => {});
    t('ряды: кеш маленький (описания обрезаны, не больше 12 списков)', (big.store.bs_style_cache || '').length < 120000 && Object.keys(JSON.parse(big.store.bs_style_cache)).length <= 12);

    // 7. «Продолжить просмотр» — отдельный экран; пусто — подсказка
    const cont = (list) => ({ _homeContinue: () => list });
    const o = mkStyle({ store: { bs_home_style: 'kinozal' }, cont: cont([]) }); o.tick(); o.M.start();
    o.M.openContinue();
    t('продолжить: кнопка открывает свой экран (компонент bs_continue)', o.calls.comp.indexOf('bs_continue') >= 0 && o.calls.push.slice(-1)[0].component === 'bs_continue');
    let cc = o.M._continueComponent({});
    cc.mods.forEach(m => m.onCreate && m.onCreate.call(cc));
    t('продолжить: записей нет — понятная подсказка, а не пустой экран', cc.emptied === 1 && cc.obj.params.empty.descr === 'Здесь появятся фильмы, которые вы начали смотреть');
    const o2 = mkStyle({ store: { bs_home_style: 'podborki' }, cont: cont([card(1), card(2)]) }); o2.tick(); o2.M.start();
    cc = o2.M._continueComponent({});
    cc.mods.forEach(m => m.onCreate && m.onCreate.call(cc));
    t('продолжить: записи bscontinue — сеткой карточек', cc.emptied === 0 && !!cc.built && cc.built.results.length === 2);
    // тестировщик 2.4.19 C: экран «Продолжить просмотр» — и записи bscontinue, и история Lampa (как ряд ядра на главной):
    // без повторов, без досмотренных/брошенных, свежие первыми; записей bscontinue нет — всё равно история
    const tv = (id) => card(id, { name: 'Сериал ' + id, title: undefined, first_air_date: '2025-01-01' });
    const hist = { history: [tv(11), card(12), tv(13), card(14)], viewed: [card(14)], thrown: [tv(13)] };
    const oh = mkStyle({ store: { bs_home_style: 'stream' }, cont: cont([card(12, { bs_label: 'с 10:00' })]), fav: hist }); oh.tick(); oh.M.start();
    cc = oh.M._continueComponent({});
    cc.mods.forEach(m => m.onCreate && m.onCreate.call(cc));
    const ids = cc.built ? cc.built.results.map(c => c.id).join() : '';
    t('тестировщик C: «Продолжить» — записи bscontinue, потом история Lampa; без повторов, досмотренных и брошенных (' + ids + ')', ids === '12,11');
    const oh2 = mkStyle({ store: { bs_home_style: 'stream' }, cont: cont([]), fav: hist }); oh2.tick(); oh2.M.start();
    cc = oh2.M._continueComponent({});
    cc.mods.forEach(m => m.onCreate && m.onCreate.call(cc));
    t('тестировщик C: своих записей нет — экран не пустой, история Lampa (свежие первыми)', cc.emptied === 0 && !!cc.built && cc.built.results.map(c => c.id).join() === '11,12' &&
        hist.history[0].bs_label === undefined);
    const o3 = mkStyle({ store: { bs_home_style: 'vitrina' }, cont: cont([]), lampa: { Maker: undefined } }); o3.tick(); o3.M.start();
    t('продолжить: нет класса ядра и записей — подсказка уведомлением', o3.M.openContinue() === 'empty' && o3.calls.noty[0] === 'Здесь появятся фильмы, которые вы начали смотреть');

    // 8. Афиша и пульт (владелец, ТВ, 2.4.12): Кинозал — с карточки вверх на «Смотреть» афиша остаётся на карточке
    //    (раньше возвращалась на «Рекомендуем»: «Смотреть» запускал не то); Витрина и Подборки — снова «Рекомендуем»
    const heroAfterUp = (style) => {
        const x = mkStyle({ store: { bs_home_style: style }, net: answers }); x.tick(); x.M.start();
        const q = [], els = [];
        x.ctx.setTimeout = (f, ms) => { q.push({ f, ms }); return q.length; };
        const flush = () => q.splice(0).forEach(tm => { if (tm.ms === 300) tm.f(); });   // только задержка афиши, не смена раз в 15 с
        x.document.createElement = () => { const e = { style: {}, appendChild() {}, setAttribute() {}, parentNode: null, className: '' }; els.push(e); return e; };
        let ctrl = null;
        x.ctx.Lampa.Controller.add = (n, c) => { ctrl = c; };
        const base$ = x.ctx.$;
        x.ctx.$ = sel => { const w = base$(sel), f = w.find; w.find = s2 => (s2 === '.selector' ? base$([{ className: 'selector bs-hero__btn' }]) : f(s2)); return w; };
        const cmp = { mods: [], use(m) { this.mods.push(m); }, html: { insertBefore() {}, firstChild: null, className: '' }, scroll: { minus() {} }, items: [] };
        x.M._onActivity({ type: 'init', component: 'main', object: { activity: { component: cmp } } });
        const m = cmp.mods[0];
        m.onCreate();
        const title = () => (els.find(e => e.className === 'bs-hero__title') || {}).textContent;
        const first = title();
        const line = { params: { items: {} }, use(u) { this.u = u; } };
        m.onInstance(line, { title: 'Рекомендуем вам', results: many(600, 5) });
        line.u.onActive({ render: () => null }, card(42, { title: 'Слово пацана', name: 'Слово пацана' }));
        flush();
        const onCard = title();
        m.onlyUp.call({ active: 0, items: [] });
        if (ctrl) ctrl.toggle();
        flush();
        return { first, onCard, up: title(), panel: !!ctrl };
    };
    const hk = heroAfterUp('kinozal'), hv = heroAfterUp('vitrina');
    t('афиша: «Рекомендуем» при запуске, карточка в фокусе — в афише', hk.first === 'Фильм 500' && hk.onCard === 'Слово пацана' && hv.onCard === 'Слово пацана');
    t('афиша (Кинозал): вверх с карточки на кнопки — афиша остаётся на карточке', hk.panel && hk.up === 'Слово пацана');
    t('афиша (Витрина): вверх на разделы — снова «Рекомендуем»', hv.panel && hv.up === 'Фильм 500');

    // 9. Раскладка (владелец, ТВ, 2.4.12): нет пустой полосы между афишей и рядом; карточка в фокусе (её может
    //    увеличить тема или плагин) не наезжает на название ряда
    const css = o.M._css();
    t('раскладка: у прокрутки главной сверху нет отступа (он у панели) и нет затухания сверху (было 2,5em и маска — пустая полоса)',
        /\.bs-home>\.scroll>\.scroll__content\{padding-top:0\}/.test(css) && /\.bs-home>\.scroll\.scroll--mask\{-webkit-mask-image:-webkit-linear-gradient\(top,#fff 0%/.test(css));
    t('раскладка (Кинозал): текст афиши прижат к низу, а не к верху', /\.bs-home--kinozal \.bs-hero__info\{[^}]*bottom:1\.2em/.test(css) && !/\.bs-home--kinozal \.bs-hero__info\{[^}]*top:/.test(css));
    t('раскладка: карточка в фокусе растёт вниз (transform-origin сверху), не на название ряда',
        /\.bs-home \.card\.focus,[^{]*\.bs-home \.card\.focus \.card__view[^{]*\{-webkit-transform-origin:50% 0 !important;transform-origin:50% 0 !important\}/.test(css));
    t('раскладка (Витрина): над подъёмом карточки место — отступ под названием ряда не меньше 1em', /\.bs-home--vitrina \.items-line__head\{margin-bottom:1\.1em\}/.test(css));
    t('раскладка: без blur и backdrop-filter (слабые ТВ)', !/blur|backdrop-filter/.test(css));

    // 10. Независимая проверка стилей (2026-12-02). Главная со всем, что нужно пульту: кнопки и разделы с обработчиками,
    //     контроллеры, Lampa.Utils.trigger (родное событие, как у пульта), картинки афиши.
    const mkHome = (style, extra) => {
        const x = mkStyle({ store: { bs_home_style: style }, net: answers }); x.tick(); x.M.start();
        const q = [], els = [], ctrls = {}, fired = [], jq = [], follows = [], imgs = [];
        x.ctx.setTimeout = (f, ms) => { q.push({ f, ms }); return q.length; };
        const flush = () => q.splice(0).forEach(tm => { if (tm.ms === 300) tm.f(); });
        x.document.createElement = () => { const e = { style: {}, appendChild() {}, setAttribute(k, v) { this[k] = v; }, getAttribute(k) { return this[k]; }, parentNode: null, className: '' }; els.push(e); return e; };
        x.document.body.contains = () => true;
        x.ctx.Lampa.Controller.add = (n, c) => { ctrls[n] = c; };
        x.ctx.Lampa.Controller.listener = { follow: (n, f) => follows.push(f), remove() {} };
        x.ctx.Lampa.Utils = { trigger: (el, name) => fired.push({ el, name }) };
        x.ctx.Image = function () { imgs.push(this); };
        const base$ = x.ctx.$;
        x.ctx.$ = sel => {
            const w = base$(sel), f = w.find;
            w.on = (ev, fn2) => { w.els.forEach(e => { (e.__on = e.__on || {})[ev] = fn2; }); return w; };
            w.trigger = n => { jq.push(n); return w; };
            w.find = s2 => (s2 === '.selector' ? base$(els.filter(e => /\bselector\b/.test(e.className))) : s2 === '.bs-hero__btn' ? base$(els.filter(e => /\bbs-hero__btn\b/.test(e.className))) : f(s2));
            return w;
        };
        x.ctx.$.trim = base$.trim;
        const cmp = Object.assign({ mods: [], use(m) { this.mods.push(m); }, html: { insertBefore() {}, firstChild: null, className: '', addEventListener() {} },
            scroll: { minus() {}, restorePosition() {} }, items: [] }, extra || {});
        x.M._onActivity({ type: 'init', component: 'main', object: { activity: { component: cmp } } });
        const m = cmp.mods[0];
        m.onCreate();
        const byText = s => els.find(e => e.textContent === s);
        const press = s => byText(s).__on['hover:enter']();
        // карточка в ряду: элемент с размерами (getBoundingClientRect — с увеличением темы) внутри .items-line
        const mkLine = () => ({ className: 'items-line', style: {}, parentNode: { children: [] } });
        const mkCard = (line, o) => Object.assign({ className: 'card selector', parentNode: line, offsetHeight: 100, getBoundingClientRect: () => ({ height: 100 }) }, o || {});
        const focus = (cardEl, data, rowTitle) => {
            const line = { params: { items: {} }, use(u) { this.u = u; } };
            m.onInstance(line, { title: rowTitle || 'Ряд', results: many(600, 5) });
            line.u.onActive({ render: () => cardEl }, data);
            flush();
        };
        return { x, m, cmp, els, ctrls, fired, jq, follows, imgs, flush, byText, press, mkLine, mkCard, focus, toggles: x.calls.toggles };
    };

    // (1) БЛОКЕР 2.4.12: Кинозал — «Подробнее»/«Смотреть» для карточки из ряда открывали ничего: $(el).trigger('hover:enter')
    //     не доходит до обработчика ядра (addEventListener) — нужно родное событие, как у пульта (Lampa.Utils.trigger)
    {
        const k = mkHome('kinozal');
        const ln = k.mkLine(), el = k.mkCard(ln);
        k.focus(el, card(42, { title: 'Слово пацана' }));
        k.press('Подробнее');
        t('Кинозал: «Подробнее» для карточки из ряда — родное событие hover:enter на карточке (Lampa.Utils.trigger), не jQuery',
            k.fired.length === 1 && k.fired[0].el === el && k.fired[0].name === 'hover:enter' && k.jq.indexOf('hover:enter') < 0);
        k.press('Смотреть');
        t('Кинозал: «Смотреть» для карточки из ряда — тоже открывает карточку (родное событие)', k.fired.length === 2 && k.fired[1].el === el);
    }
    // (5)(6)(11) Пульт: был на панели (раздел, кнопка афиши) — Назад с другого экрана, вниз из шапки, вправо из меню — снова
    //     на панель; был в рядах — в ряды, как в Lampa
    ['kinozal', 'podborki', 'vitrina'].forEach(st => {
        const k = mkHome(st);
        let orig = 0;
        const content = { toggle() { orig++; } };
        t('«' + st + '»: главная получает контроллер рядов ядра (onController)', typeof k.m.onController === 'function');
        if (typeof k.m.onController !== 'function') return;
        k.m.onController(content);
        k.m.onlyUp.call({ active: 0, items: [] });             // с первого ряда вверх — на панель
        k.ctrls.bs_home_panel.toggle();
        k.follows.forEach(f => f({ name: 'bs_home_panel' }));
        const before = k.toggles.length;
        content.toggle();                                       // Назад с экрана раздела / «Подробнее»
        t('«' + st + '»: Назад на главную, когда был на панели, — снова панель, не первый ряд',
            orig === 0 && k.toggles.slice(before).indexOf('bs_home_panel') >= 0);
        k.follows.forEach(f => f({ name: 'menu' }));
        content.toggle();                                       // вправо из меню
        t('«' + st + '»: вправо из меню (ушли туда с панели) — снова панель', orig === 0);
        const ln = k.mkLine();
        k.focus(k.mkCard(ln), card(7));
        k.follows.forEach(f => f({ name: 'items_line' }));
        content.toggle();
        t('«' + st + '»: был в рядах — Назад в ряды, как в Lampa', orig === 1);
        k.follows.forEach(f => f({ name: 'head' }));
        content.toggle();                                       // вниз из шапки — панель прямо под ней
        t('«' + st + '»: вниз из шапки — на панель (она под шапкой), а не мимо неё в ряды', orig === 1);
    });
    // (2) ряд постеров в фокусе — афиша низкая (Кинозал, Витрина), иначе постер с названием уходит за нижний край
    ['kinozal', 'vitrina', 'podborki'].forEach(st => {
        const k = mkHome(st);
        const ln = k.mkLine();
        k.focus(k.mkCard(ln, { className: 'card selector' }), card(1));
        const poster = /bs-home--compact/.test(k.cmp.html.className);
        k.focus(k.mkCard(ln, { className: 'card selector card--wide' }), card(2));
        const wide = /bs-home--compact/.test(k.cmp.html.className);
        k.m.onlyUp.call({ active: 0, items: [] }); k.ctrls.bs_home_panel && k.ctrls.bs_home_panel.toggle();
        const panel = /bs-home--compact/.test(k.cmp.html.className);
        t('«' + st + '»: ряд постеров — низкая афиша' + (st === 'podborki' ? ' не нужна (ряды мельче)' : '') + ', широкий ряд и панель — обычная',
            poster === (st !== 'podborki') && !wide && !panel);
    });
    // (4) карточку увеличивает тема (scale 1.2, растёт вниз) — под рядом в фокусе место на рост, название следующего ряда видно
    {
        const k = mkHome('podborki');
        const ln = k.mkLine(), ln2 = k.mkLine();
        k.focus(k.mkCard(ln, { offsetHeight: 100, getBoundingClientRect: () => ({ height: 120 }) }), card(1));
        const pad = parseInt(ln.style.paddingBottom, 10);
        k.focus(k.mkCard(ln2, { offsetHeight: 100, getBoundingClientRect: () => ({ height: 120 }) }), card(2));
        t('рост карточки темой: под рядом в фокусе — место на рост (20 px из 100), у прошлого ряда — снято', pad >= 20 && ln.style.paddingBottom === '' && parseInt(ln2.style.paddingBottom, 10) >= 20);
        const n = mkHome('kinozal'), l3 = n.mkLine();
        n.focus(n.mkCard(l3), card(3));
        t('без увеличения темой — лишнего места под рядом нет', !l3.style.paddingBottom);
    }
    // (3) ряды выше ряда в фокусе спрятаны (их хвост не виднеется под афишей)
    {
        const k = mkHome('kinozal');
        const rows = [k.mkLine(), k.mkLine(), k.mkLine()], parent = { children: rows };
        rows.forEach(r => { r.parentNode = parent; });
        k.focus(k.mkCard(rows[1]), card(1));
        t('ряды выше ряда в фокусе — спрятаны, ниже — нет', /bs-line--above/.test(rows[0].className) && !/bs-line--above/.test(rows[1].className) && !/bs-line--above/.test(rows[2].className));
        k.focus(k.mkCard(rows[0]), card(2));
        t('вернулись вверх — ряд снова виден', !/bs-line--above/.test(rows[0].className));
    }
    // (10) нет кадра — постер; нет и его — заставка (класс bs-home--noimg), не чёрные две трети афиши
    {
        const k = mkHome('kinozal');
        k.focus(k.mkCard(k.mkLine()), card(5));
        const first = k.imgs[k.imgs.length - 1];
        t('афиша: сначала кадр w780', !!first && first.src === 'https://img/w780/b5.jpg');
        first.onerror();
        const second = k.imgs[k.imgs.length - 1];
        t('афиша: кадр не загрузился — постер w500', second !== first && second.src === 'https://img/w500/p5.jpg');
        second.onerror();
        t('афиша: нет ни кадра, ни постера — заставка (bs-home--noimg)', /bs-home--noimg/.test(k.cmp.html.className));
        let cap = null;
        const k2 = mkHome('vitrina', { html: { insertBefore() {}, firstChild: null, className: '', addEventListener(n, f, c) { if (n === 'error' && c) cap = f; } } });
        const view = { className: 'card__view' }, img = { tagName: 'IMG', className: 'card__img', parentNode: view, src: 'https://img/w780/x.jpg' };
        if (cap) cap({ type: 'error', target: img });
        t('карточка: постер не загрузился — заставка (bs-img-fail) вместо значка битой картинки', !!cap && /bs-img-fail/.test(view.className));
    }
    // (12) «Поиск» — и в Подборках
    {
        const k = mkHome('podborki');
        t('Подборки: есть раздел «Поиск» (открывает поиск Lampa)', !!k.byText('Поиск') && k.byText('Поиск')['data-bs-target'] === 'search');
    }
    // (7)(8)(9)(2)(3) раскладка: шрифт не меньше 20 px на 1920 (.9em от 22,8), точки вне 5% зоны, запас справа у ряда,
    //     отступ над рядом — у панели, не в прокрутке; запас снизу у прокрутки (ряд у конца списка — тоже вверху)
    t('шрифт: подпись и строка о фильме в афише — не меньше .9em (20 px на 1920)',
        /\.bs-hero__label\{font-size:\.9em/.test(css) && /\.bs-hero__meta\{[^}]*font-size:\.9em/.test(css) && !/\.bs-hero__(label|meta)\{[^}]*font-size:\.[0-8]\d*em/.test(css));
    t('точки афиши — вне 5% безопасной зоны справа', /\.bs-hero__dots\{[^}]*right:6%/.test(css));
    t('ряд: запас справа (последняя карточка в фокусе не обрезана краем)', /\.bs-home \.items-line \.scroll--horizontal \.scroll__body:after\{content:"";[^}]*flex:0 0 2\.5em/.test(css));
    t('над рядом в фокусе: отступ у панели, у прокрутки — 0 (в нём виднелся хвост прошлого ряда)',
        /\.bs-home>\.scroll>\.scroll__content\{padding-top:0\}/.test(css) && /\.bs-home__panel\{padding-bottom:\.8em\}/.test(css) && /\.bs-line--above\{visibility:hidden\}/.test(css));
    t('прокрутка: запас снизу 8em (ряд у конца списка — вверху; догрузка рядов ядром не ломается)', /\.bs-home>\.scroll>\.scroll__content>\.scroll__body\{padding-bottom:8em\}/.test(css));
    t('низкая афиша: Кинозал и Витрина, без кнопок и описания', /\.bs-home--kinozal\.bs-home--compact \.bs-hero\{height:8em\}/.test(css) &&
        /\.bs-home--vitrina\.bs-home--compact \.bs-hero\{height:6\.5em\}/.test(css) && /\.bs-home--compact [^{]*\.bs-hero__btns[^{]*\{display:none\}/.test(css));
    t('раскладка (после правок): без blur и backdrop-filter', !/blur|backdrop-filter/.test(o.M._css()));

    // Проверка кода (2026-12-02)
    const mkL = () => { const fns = {}; return { fns, follow: (n, f) => { (fns[n] = fns[n] || []).push(f); }, remove: (n, f) => { fns[n] = (fns[n] || []).filter(x => x !== f); },
        send: (n, e) => (fns[n] || []).slice().forEach(f => f(e)) }; };
    // #3 «Смотреть» с главной: карточку открыли и сразу ушли назад — плеер не открывается поверх главной; тот же фильм,
    //    открытый вручную в ту же минуту, сам не включается
    {
        const mkW = () => {
            const L = mkL(), fired = [], q = [];
            const x = mkStyle({ store: { bs_home_style: 'kinozal' }, lampa: { Listener: L, Utils: { trigger: (el, n) => fired.push(el) } } }); x.tick(); x.M.start();
            x.ctx.setTimeout = f => { q.push(f); return q.length; };
            const flush = () => { for (let i = 0; i < 30 && q.length; i++) q.splice(0).forEach(f => f()); };
            let active = null; const attached = new Set();
            x.ctx.Lampa.Activity.active = () => active;
            x.document.body.contains = el => attached.has(el);
            const btn = { className: 'bs-watch' };
            const body = has => ({ 0: { body: 1 }, length: 1, find: s => (s === '.bs-watch' && has() ? x.ctx.$([btn]) : x.ctx.$([])) });
            return { x, L, fired, flush, btn, body, attached, setActive: a => { active = a; } };
        };
        // карточка загрузилась, кнопки ещё нет; человек нажал Назад; кнопка появилась (поздно) — не нажимаем
        let w = mkW(), btnNow = false;
        w.x.M._watchFor(42);
        const fo = { component: 'full', card: { id: 42 } }, mainO = { component: 'main' };
        w.setActive(fo); w.L.send('activity', { type: 'start', component: 'full', object: fo });
        const bd = w.body(() => btnNow); w.attached.add(bd[0]);
        w.L.send('full', { type: 'complite', body: bd, object: fo, data: { movie: { id: 42 } } });
        w.setActive(mainO); w.attached.delete(bd[0]); w.L.send('activity', { type: 'start', component: 'main', object: mainO });
        btnNow = true; w.attached.add(w.btn); w.flush();
        t('ревью #3: «Смотреть» → карточка → сразу Назад — плеер поверх главной не открывается', w.fired.length === 0);
        // ушли раньше, чем карточка загрузилась; потом открыли тот же фильм сами — автозапуска нет
        w = mkW();
        w.x.M._watchFor(42);
        w.setActive(mainO); w.L.send('activity', { type: 'start', component: 'main', object: mainO });
        const fo2 = { component: 'full', card: { id: 42 } }, bd2 = w.body(() => true);
        w.setActive(fo2); w.attached.add(bd2[0]); w.attached.add(w.btn); w.L.send('activity', { type: 'start', component: 'full', object: fo2 });
        w.L.send('full', { type: 'complite', body: bd2, object: fo2, data: { movie: { id: 42 } } }); w.flush();
        t('ревью #3: ушли до загрузки, потом сами открыли тот же фильм — сам не включается', w.fired.length === 0);
        // обычный путь — нажимает
        w = mkW();
        w.x.M._watchFor(42);
        const fo3 = { component: 'full', card: { id: 42 } }, bd3 = w.body(() => true);
        w.setActive(fo3); w.attached.add(bd3[0]); w.attached.add(w.btn); w.L.send('activity', { type: 'start', component: 'full', object: fo3 });
        w.L.send('full', { type: 'complite', body: bd3, object: fo3, data: { movie: { id: 42 } } }); w.flush();
        t('ревью #3: обычный путь — «Смотреть» на открывшейся карточке нажата один раз', w.fired.length === 1 && w.fired[0] === w.btn);
    }
    // #4 стиль сменили, а в истории две главные — перестраивается и та, что глубже, когда на неё вернулись
    {
        const L = mkL(), tf = [], q = [];
        const x = mkStyle({ store: { bs_home_style: 'kinozal' }, lampa: { Listener: L } }); x.tick(); x.M.start();
        x.ctx.Lampa.Controller.listener = { follow: (n, f) => tf.push(f), remove: (n, f) => { const i = tf.indexOf(f); if (i >= 0) tf.splice(i, 1); } };
        x.ctx.setTimeout = f => { q.push(f); return q.length; };
        let rep = 0;
        const m1 = { component: 'main', activity: { component: { __bsStyle: 'kinozal' } } }, cat = { component: 'category', activity: { component: {} } },
            m2 = { component: 'main', activity: { component: { __bsStyle: 'kinozal' } } }, st = [m1, cat, m2];
        x.ctx.Lampa.Activity.active = () => st[st.length - 1];
        x.ctx.Lampa.Activity.all = () => st;
        x.ctx.Lampa.Activity.replace = () => { rep++; const a = st[st.length - 1]; a.activity = { component: { __bsStyle: 'vitrina' } }; };
        x.M.apply('vitrina');
        tf.slice().forEach(f => f({ name: 'content' })); q.splice(0).forEach(f => f());
        const r1 = rep;
        st.pop(); st.pop();
        L.send('activity', { type: 'start', component: 'main', object: m1 }); q.splice(0).forEach(f => f());
        t('ревью #4: вторая главная в истории — перестроена, когда на неё вернулись', r1 === 1 && rep === 2 && m1.activity.component.__bsStyle === 'vitrina');
        L.send('activity', { type: 'start', component: 'main', object: m1 }); q.splice(0).forEach(f => f());
        t('ревью #4: перестроенная — второй раз не трогаем', rep === 2);
    }
    // #7 фокус по карточкам ряда: размеры (раскладка) — один раз на главную, а не на каждое движение
    {
        const k = mkHome('kinozal');
        const ln = k.mkLine();
        let n = 0;
        const card1 = k.mkCard(ln, { getBoundingClientRect: () => { n++; return { height: 100 }; } });
        k.focus(card1, card(1));
        const n1 = n;
        const card2 = k.mkCard(ln, { getBoundingClientRect: () => { n++; return { height: 100 }; } });
        k.focus(card2, card(2));
        k.focus(card1, card(1));
        t('ревью #7: по ряду вправо-влево — без новых замеров раскладки', n1 >= 1 && n === n1);
    }
    // ревью-2 #1 рост карточки замерен до того, как ядро её увеличило (1,0), и сразу вниз — замер на следующем ряду, а не «нет роста»
    {
        const k = mkHome('podborki');
        const l1 = k.mkLine(), l2 = k.mkLine();
        k.focus(k.mkCard(l1, { offsetHeight: 100, getBoundingClientRect: () => ({ height: 100 }) }), card(1));
        k.focus(k.mkCard(l2, { offsetHeight: 100, getBoundingClientRect: () => ({ height: 120 }) }), card(2));
        t('ревью-2 #1: первый замер 1,0 — на следующем ряду замер снова, место под увеличенной карточкой есть', parseInt(l2.style.paddingBottom, 10) >= 20);
    }
    // ревью-2 #3 карточка без разметки (render() — null) — без ошибки в журнале
    {
        const k = mkHome('kinozal'), logs = [];
        k.x.ctx.console = { log: (...a) => logs.push(a.join(' ')) };
        k.focus(null, card(3));
        t('ревью-2 #3: фокус на карточке без разметки — без ошибки', !logs.some(x => /ряд в фокусе/.test(x)));
    }
    // #8 кеш TMDB: разобран один раз и держит все ~10 списков «Стрима» (было 8 — вытеснение по кругу)
    {
        const x = mkStyle({ store: { bs_home_style: 'kinozal' }, net: answers }); x.tick(); x.M.start();
        for (let i = 0; i < 12; i++) x.M._list('k' + i, 'movie/popular', () => {});
        const keys = Object.keys(JSON.parse(x.store.bs_style_cache || '{}'));
        const cp = { n: 0 }; x.ctx.JSON = { parse: v => { cp.n++; return JSON.parse(v); }, stringify: JSON.stringify };
        const r0 = x.calls.reqs.length;
        for (let i = 0; i < 12; i++) x.M._list('k' + i, 'movie/popular', () => {});
        t('ревью #8: 12 списков в кеше, все свежие — без запросов', keys.length === 12 && x.calls.reqs.length === r0);
        t('ревью #8: кеш разобран один раз (не на каждый список)', cp.n === 0);
        // ревью-2 #2 ядро дописывает карточкам params (Utils.createInstance) — в кеш это не попадает, следующий ряд получает чистые
        let got1 = null, got2 = null;
        x.M._list('k0', 'movie/popular', r => { got1 = r; });
        got1[0].params = { createInstance: 1 };
        x.M._list('k0', 'movie/popular', r => { got2 = r; });
        x.M._list('z9', 'discover/movie?x=1', () => {});
        t('ревью-2 #2: карточки из кеша — копии (params ядра не в кеше и не в следующем ряду)', got2[0] !== got1[0] && !got2[0].params && !/createInstance/.test(x.store.bs_style_cache));
        x.ctx.JSON = { parse: JSON.parse, stringify: () => { throw new Error('переполнение'); } };
        let thrown2 = false;
        try { x.M._list('z10', 'discover/movie?x=2', () => {}); } catch (e) { thrown2 = true; }
        t('ревью-2 #2: запись кеша упала (JSON.stringify) — ряд всё равно приходит, без исключения', !thrown2);
    }
    // #13 главная закрыта, её контроллер панели остался у ядра — toggle без ошибки, фокус на экран
    {
        const k = mkHome('kinozal');
        k.m.onlyUp.call({ active: 0, items: [] });
        const ctl = k.ctrls.bs_home_panel;
        k.m.onDestroy();
        const tb = k.toggles.length; let err = null;
        try { ctl.toggle(); } catch (e) { err = e; }
        t('ревью #13: контроллер панели закрытой главной — без ошибки, фокус на content', !!ctl && !err && k.toggles.slice(tb).join() === 'content');
    }
}
/* ---- bsstream.js: «Стрим (как Netflix)» — по умолчанию ничего; выбран — класс и слушатели по разу, ряды, полоса, афиша ---- */
{
    // маленький DOM и jQuery: классы, потомки, атрибуты, события; селекторы — «.a.b», «tag», «[attr="v"]», «[attr^="v"]» через пробел
    function El(tag) { this.tagName = String(tag || 'div').toUpperCase(); this.className = ''; this.children = []; this.style = {}; this.attrs = {}; this.parentNode = null; this._t = ''; this.h = {}; }
    Object.defineProperty(El.prototype, 'firstChild', { get() { return this.children[0] || null; } });
    Object.defineProperty(El.prototype, 'lastChild', { get() { return this.children[this.children.length - 1] || null; } });
    Object.defineProperty(El.prototype, 'nextSibling', { get() { const p = this.parentNode; return p ? p.children[p.children.indexOf(this) + 1] || null : null; } });
    Object.defineProperty(El.prototype, 'textContent', { get() { return this._t + this.children.map(c => c.textContent).join(''); }, set(v) { this.children = []; this._t = String(v); } });
    Object.defineProperty(El.prototype, 'innerHTML', { get() { return this._html || ''; }, set(v) { this.children = []; this._t = ''; this._html = String(v); } });
    El.prototype.appendChild = function (c) { if (c.parentNode) c.parentNode.removeChild(c); c.parentNode = this; this.children.push(c); return c; };
    El.prototype.insertBefore = function (c, ref) { if (c.parentNode) c.parentNode.removeChild(c); c.parentNode = this; const i = ref ? this.children.indexOf(ref) : -1; if (i < 0) this.children.push(c); else this.children.splice(i, 0, c); return c; };
    El.prototype.removeChild = function (c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); c.parentNode = null; return c; };
    El.prototype.setAttribute = function (k, v) { this.attrs[k] = String(v); };
    El.prototype.getAttribute = function (k) { return k in this.attrs ? this.attrs[k] : null; };
    El.prototype.all = function () { const out = []; const walk = e => e.children.forEach(c => { if (c instanceof El) { out.push(c); walk(c); } }); walk(this); return out; };
    El.prototype.contains = function (x) { for (let p = x; p; p = p.parentNode) if (p === this) return true; return false; };
    const cls = e => (e.className || '').split(/\s+/).filter(Boolean);
    const one = (e, part) => {
        const nt = part.match(/^(.*):not\(\.([\w-]+)\)$/);                    // «img:not(.x)»
        if (nt) return one(e, nt[1]) && cls(e).indexOf(nt[2]) < 0;
        const m = part.match(/^([a-z]+)?((?:\.[\w-]+)*)((?:\[[\w-]+\^?="[^"]*"\])*)$/i);
        if (!m) return false;
        if (m[1] && e.tagName !== m[1].toUpperCase()) return false;
        if (m[2] && m[2].split('.').filter(Boolean).some(c => cls(e).indexOf(c) < 0)) return false;
        const at = [...m[3].matchAll(/\[([\w-]+)(\^?)="([^"]*)"\]/g)];
        return at.every(a => { const v = e.getAttribute(a[1]); return v !== null && (a[2] ? v.indexOf(a[3]) === 0 : v === a[3]); });
    };
    const matches = (e, sel) => sel.split(',').some(s => {
        const parts = s.trim().split(/\s+/);
        if (!one(e, parts[parts.length - 1])) return false;
        let p = e.parentNode, i = parts.length - 2;
        while (i >= 0 && p) { if (p instanceof El && one(p, parts[i])) i--; p = p.parentNode; }
        return i < 0;
    });
    El.prototype.querySelectorAll = function (sel) { return this.all().filter(e => matches(e, sel)); };
    El.prototype.querySelector = function (sel) { return this.querySelectorAll(sel)[0] || null; };
    const mkJq = (document) => {
        const wrap = (els) => {
            els = els.filter(Boolean);
            const w = { length: els.length, els };
            els.forEach((e, i) => { w[i] = e; });
            w.addClass = c => { els.forEach(e => { const l = cls(e); c.split(/\s+/).forEach(x => { if (x && l.indexOf(x) < 0) l.push(x); }); e.className = l.join(' '); }); return w; };
            w.removeClass = c => { els.forEach(e => { const rm = c.split(/\s+/); e.className = cls(e).filter(x => rm.indexOf(x) < 0).join(' '); }); return w; };
            w.hasClass = c => els.some(e => cls(e).indexOf(c) >= 0);
            w.toggleClass = (c, on) => (on === undefined ? (w.hasClass(c) ? w.removeClass(c) : w.addClass(c)) : on ? w.addClass(c) : w.removeClass(c));
            w.on = (n, f) => { els.forEach(e => { n.split(/\s+/).forEach(k => { (e.h[k] = e.h[k] || []).push(f); }); }); return w; };
            w.trigger = n => { els.forEach(e => (e.h[n] || []).forEach(f => f.call(e))); return w; };
            w.find = s => wrap([].concat(...els.map(e => e.querySelectorAll(s))));
            w.children = s => wrap([].concat(...els.map(e => e.children.filter(c => !s || matches(c, s)))));
            w.first = () => wrap(els.slice(0, 1)); w.eq = i => wrap(els.slice(i, i + 1));
            w.remove = () => { els.forEach(e => e.parentNode && e.parentNode.removeChild(e)); return w; };
            w.attr = (k, v) => { if (v === undefined) return els[0] ? els[0].getAttribute(k) : undefined; els.forEach(e => e.setAttribute(k, v)); return w; };
            w.text = v => { if (v === undefined) return els.map(e => e.textContent).join(''); els.forEach(e => { e.textContent = String(v); }); return w; };   // как jQuery: с аргументом — записать
            w.each = f => { els.forEach((e, i) => f.call(e, i, e)); return w; };
            w.not = () => w; w.filter = f => wrap(els.filter((e, i) => (typeof f === 'function' ? f.call(e, i, e) : true)));
            return w;
        };
        const $ = s => (typeof s === 'string' ? (s === 'body' ? wrap([document.body]) : wrap(document.documentElement.querySelectorAll(s))) :
            Array.isArray(s) ? wrap(s) : s && s.els ? s : wrap(s ? [s] : []));
        $.trim = s => String(s).trim(); $.contains = (a, b) => { for (let p = b && b.parentNode; p; p = p.parentNode) if (p === a) return true; return false; };
        return $;
    };
    const mkStream = (opt) => {
        opt = opt || {};
        const store = Object.assign({ bs_stream_topnav: 'false' }, opt.store || {});   // проверки полосы; меню сверху (задача 19) — opt.store.bs_stream_topnav = 'true'
        const calls = { follow: [], remove: [], rows: [], rowsRemoved: [], comp: [], push: [], toggles: [], adds: [], reqs: [], settings: [], intervals: [], ctrlFollow: 0, ctrlFns: [], ctrlRemove: 0, back: 0, fav: [], addButton: [], layer: 0 };
        const timers = [];
        const ls = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
        const root = new El('html'), body = new El('body'), head = new El('head');
        root.appendChild(head); root.appendChild(body);
        body.className = 'platform--browser';
        const menu = new El('div'); menu.className = 'menu'; body.appendChild(menu);
        const list = new El('ul'); list.className = 'menu__list'; menu.appendChild(list);
        ['main', 'movie', 'tv', 'favorite', 'settings'].forEach(a => { const li = new El('li'); li.className = 'menu__item selector'; li.setAttribute('data-action', a); list.appendChild(li); });
        const hd = new El('div'); hd.className = 'head'; body.appendChild(hd);
        const prof = new El('div'); prof.className = 'head__action open--profile'; hd.appendChild(prof);
        const document = { hidden: false, body, head, documentElement: root,
            getElementById: id => root.all().find(e => e.id === id) || null, getElementsByTagName: () => [head],
            createElement: t => new El(t), createTextNode: x => { const t = new El('#text'); t._t = String(x); return t; },
            addEventListener() {}, removeEventListener() {} };
        if (opt.qs) { document.querySelector = sel => root.querySelector(sel); document.querySelectorAll = sel => root.querySelectorAll(sel); }
        const $ = mkJq(document);
        const net = opt.net || (() => null);
        function Reguest() { this.timeout = () => {}; this.silent = (u, ok, err) => { calls.reqs.push(u); const r = net(u); if (r) ok(Array.isArray(r) ? { results: r } : r); else err(); }; }
        const Lampa = opt.lampa === null ? undefined : Object.assign({
            Listener: { follow: (n) => calls.follow.push(n), remove: (n) => calls.remove.push(n) },
            Controller: { add: (n, c) => calls.adds.push([n, c]), toggle: n => calls.toggles.push(n), collectionSet() {}, collectionFocus() {}, collectionAppend() {},
                listener: { follow: (n, f) => { calls.ctrlFollow++; calls.ctrlFns.push(f); }, remove: () => calls.ctrlRemove++ }, enabled: () => ({ name: 'content' }) },
            Activity: { active: () => ({ component: 'main' }), push: o => calls.push.push(o), replace() {}, backward: () => calls.back++ },
            ContentRows: { add: r => calls.rows.push(r), remove: r => calls.rowsRemoved.push(r) },
            Maker: { map: () => ({}), make: () => ({ use() {} }) },
            Component: { add: (n, f) => calls.comp.push(n), get: n => (calls.comp.indexOf(n) >= 0 ? function () {} : undefined) },
            Menu: { addButton: (ic, title, act) => { const li = new El('li'); li.className = 'menu__item selector'; li.h['hover:enter'] = [act]; list.appendChild(li); calls.addButton.push(title); return $(li); } },
            SettingsApi: { addParam: p => calls.settings.push(p) },
            Storage: { listener: { follow() {}, remove() {} }, field: k => (k === 'menu_always' ? !!opt.always : null) },
            Platform: { screen: () => true },
            Layer: { update: () => calls.layer++ },
            TMDB: { api: p => 'https://tmdb/' + p, key: () => 'K' }, Reguest,
            Favorite: { get: q => (opt.fav && opt.fav[q.type]) || [], toggle: (t, c) => calls.fav.push(t), check: () => ({}) },
            Api: { img: (p, sz) => 'https://img/' + sz + p, sources: {} },
            Noty: { show() {} }, Select: { show() {} }
        }, opt.lampa || {});
        const ctx = { console: process.env.DBG ? console : { log() {} }, Date, Math, JSON, String, Object, Array, Number, parseInt, isNaN, Image: function () { this.src = ''; },
            setTimeout: (f, ms) => { timers.push(f); return timers.length; }, clearTimeout() {}, setInterval: f => { calls.intervals.push(f); return calls.intervals.length; }, clearInterval() {},
            localStorage: ls, document, $, Navigator: { canmove: () => false, move() {} }, Lampa, BSContinue: opt.cont };
        ctx.window = ctx; ctx.appready = opt.appready !== false;
        vm.createContext(ctx);
        vm.runInContext(fs.readFileSync(path.join(SRC, 'bsstream.js'), 'utf8') + ';' + fs.readFileSync(path.join(SRC, 'bsstyle.js'), 'utf8') + ';this.M=BSStream;this.Y=BSStyle;', ctx);
        const tick = () => { calls.intervals.slice().forEach(f => f()); };
        const flush = () => { for (let i = 0; i < 20 && timers.length; i++) timers.splice(0).forEach(f => f()); };
        // один круг таймеров (отложенный поиск), без таймеров ожидания источников (SRC_MS)
        const flush1 = () => timers.splice(0).forEach(f => f());
        return { M: ctx.M, Y: ctx.Y, ctx, store, calls, document, body, menu, list, $, tick, flush, flush1 };
    };
    const card = (id, o) => Object.assign({ id, title: 'Фильм ' + id, poster_path: '/p' + id + '.jpg', backdrop_path: '/b' + id + '.jpg', release_date: '2026-01-01', vote_average: 7.4, overview: 'О фильме ' + id }, o || {});
    const many = (from, n, o) => Array.from({ length: n }, (_, i) => card(from + i, o));
    const net = u => (/trending\/movie\/day/.test(u) ? many(100, 12) : /trending\/tv\/day/.test(u) ? many(200, 12).map(c => Object.assign(c, { name: 'Сериал ' + c.id, title: undefined })) :
        /\/images/.test(u) ? { logos: [{ iso_639_1: 'en', file_path: '/en.png' }, { iso_639_1: 'ru', file_path: '/ru.svg' }, { iso_639_1: 'ru', file_path: '/ru.png' }] } :
        /trending\/all\/week/.test(u) ? many(300, 10) : /popular|discover|now_playing|recommendations|upcoming/.test(u) ? many(400, 12) : null);
    const has = (el, c) => !!el && (el.className || '').split(/\s+/).indexOf(c) >= 0;
    const li = (s, a) => s.list.children.find(x => x.getAttribute('data-action') === a);
    const cssEl = s => s.document.head.children.filter(e => e.id === 'bs-stream-css');

    // 1. По умолчанию («Как в Lampa», холодный старт): модуль ничего не ставит
    let s = mkStream({ net });
    s.tick(); s.M.start(); s.Y.start();
    t('стрим: по умолчанию — ни класса, ни стилей, ни слушателей, ни рядов, ни пунктов меню, ни запросов',
        !s.M.on() && !/bs-stream/.test(s.body.className) && s.calls.follow.length === 0 && s.calls.ctrlFollow === 0 && s.calls.rows.length === 0 &&
        s.calls.addButton.length === 0 && s.calls.reqs.length === 0 && cssEl(s).length === 0 && !/menu--always/.test(s.body.className));
    // «Цвет акцента» — только у ТВ, которым «Стрим» предлагают (bs_beta), см. ревью #14
    const accS = mkStream({ net, store: { bs_beta: 'true' } }); accS.tick(); accS.M.start();
    const acc = accS.calls.settings.find(p => p.param && p.param.name === 'bs_stream_accent');
    t('стрим: пункт «Цвет акцента» — красный по умолчанию (#D93A3A), не красный Netflix и без его названия', !!acc && acc.param['default'] === 'red' &&
        /#D93A3A/.test(s.M._css()) && !/#E50914/i.test(s.M._css()) && !/netflix/i.test(s.M._css()));

    // 2. «Стрим» выбран: класс, стили и слушатели — по одному разу; стили bsstyle выключены; «Как в Lampa» убирает всё
    s = mkStream({ net, store: { bs_home_style: 'stream' } });
    s.tick(); s.Y.start(); s.M.start(); s.Y.start(); s.Y.apply('stream');
    const fol = n => s.calls.follow.filter(x => x === n).length;
    t('стрим: класс bs-stream, слушатели activity/full/toggle по одному, 5 рядов, стили один раз',
        s.M.on() && has(s.body, 'bs-stream') && fol('activity') === 1 && fol('full') === 1 && s.calls.ctrlFns.filter(f => f === s.M._state.toggleFollow).length === 1 && s.calls.rows.length === 5 && cssEl(s).length === 1);
    t('стрим: свои стили bsstyle выключены (нет bs-style-*, bsstyle не включён)', !/bs-style-/.test(s.body.className) && !s.Y._state.on);
    t('стрим: ряды — «Продолжить», «Топ 10 фильмов», «Рекомендуем вам», «Топ 10 сериалов», «Новинки» (с конца, index 0, только главная)',
        s.calls.rows.map(r => r.title).reverse().join('|') === 'Продолжить просмотр|Топ 10 фильмов сегодня|Рекомендуем вам|Топ 10 сериалов сегодня|Новинки' &&
        s.calls.rows.every(r => r.index === 0 && r.screen.join() === 'main'));
    t('стрим: полоса — menu--always только классом (настройку Lampa не трогаем)', has(s.body, 'menu--always') && has(s.body, 'bs-stream-rail') && !('menu_always' in s.store));
    const acts = s.list.children.map(x => x.getAttribute('data-action'));
    t('стрим: полоса — свои пункты (Sunic Apps, Поиск, Новое и популярное, Мой список, Продолжить, Ещё) + пункты Lampa, по порядку',
        ['bs_stream_apps', 'bs_stream_search', 'bs_stream_np', 'bs_stream_list', 'bs_stream_cont', 'bs_stream_more'].every(a => acts.indexOf(a) >= 0) &&
        has(li(s, 'main'), 'bs-sn-2') && has(li(s, 'settings'), 'bs-sn-9') && has(li(s, 'bs_stream_apps'), 'bs-sn-0') && !has(li(s, 'favorite'), 'bs-sn'));
    s.M.start(); s.Y.apply('stream'); s.flush();
    t('стрим: повторный запуск — пункты полосы не дублируются', s.calls.addButton.length === 6);
    s.Y.apply('lampa');
    t('стрим → «Как в Lampa»: класс, стили, слушатели, ряды, свои пункты и menu--always убраны',
        !s.M.on() && !/bs-stream/.test(s.body.className) && !/menu--always/.test(s.body.className) && s.calls.remove.indexOf('activity') >= 0 &&
        s.calls.remove.indexOf('full') >= 0 && s.calls.ctrlRemove >= 1 && !s.M._state.toggleFollow && s.calls.rowsRemoved.length === 5 && cssEl(s).length === 0 &&
        !s.list.children.some(x => /^bs_stream_/.test(x.getAttribute('data-action') || '') || has(x, 'bs-sn')));
    let a2 = mkStream({ net, store: { bs_home_style: 'stream' }, always: true }); a2.tick(); a2.Y.start(); a2.Y.apply('lampa');
    t('стрим: у человека «Всегда показывать левое меню» — menu--always остаётся', has(a2.body, 'menu--always'));
    // 2026-12-03 (владелец): «Турецкие сериалы» на полосе «Стрима» больше нет — это подборка в «Мои сервисы»; пункт меню
    // bsmenu.js остаётся (в «Как в Lampa» виден, его настройка — «Sunic Apps → Интерфейс»), в «Стриме» спрятан как не-полосный
    {
        const x = mkStream({ net, store: { bs_home_style: 'stream' } });
        const tli = new El('li'); tli.className = 'menu__item selector'; tli.setAttribute('data-action', 'bs_turk');
        x.list.insertBefore(tli, x.list.children[3]);
        x.tick(); x.Y.start(); x.M.start();
        t('полоса: «Турецких сериалов» нет (без класса полосы — CSS прячет), «Фильмы» сразу после «Сериалов», «Настройки» — bs-sn-9',
            !has(tli, 'bs-sn') && has(li(x, 'tv'), 'bs-sn-3') && has(li(x, 'movie'), 'bs-sn-4') && has(li(x, 'settings'), 'bs-sn-9') &&
            x.calls.addButton.indexOf('Турецкие сериалы') < 0 && x.M.RAIL.every(r => r[0] !== 'bs_turk'));
        x.M._onActivity({ type: 'start', component: 'bs_turk', object: { component: 'bs_turk' } });
        t('полоса: на экране «Турецких сериалов» отмечена «Главная» (раздел открыт с её вкладки)', has(li(x, 'main'), 'bs-sn--on') && !has(tli, 'bs-sn--on'));
        x.Y.apply('lampa');
        t('«Стрим» выключили — пункт «Турецкие сериалы» в меню на месте', !!li(x, 'bs_turk') && !has(tli, 'bs-sn'));
    }
    // Задача 19 (владелец 2026-12-04, «да, делай»): в «Стриме» одно меню сверху вместо полосы слева, как в Google TV.
    // [S] · поиск · Для вас · Фильмы · Сериалы · Мультики · Турецкие · Моё … настройки · часы. Пульт: вверх с верхнего ряда —
    // в меню, вниз — обратно, «Назад» с экрана — в меню, «Назад» в меню — как в Lampa; «влево» с края — не в спрятанную полосу.
    {
        const TNS = { bs_home_style: 'stream', bs_stream_topnav: 'true' };
        const bar = x => x.body.children.find(e => e.id === 'bs-tn') || null;
        const items = x => (bar(x) ? bar(x).querySelectorAll('.bs-tn__i') : []);
        const item = (x, k) => items(x).find(i => i.getAttribute('data-top') === k) || null;
        const plain = mkStream({ net, store: { bs_stream_topnav: 'true' } }); plain.tick(); plain.M.start(); plain.Y.start();
        t('меню сверху: «Как в Lampa» — строки нет, классов нет (классический вид не меняется)', !bar(plain) && !/bs-stream-top|bs-tn-/.test(plain.body.className));
        const x = mkStream({ net, store: TNS }); x.tick(); x.Y.start(); x.M.start();
        const T = x.M._top;
        t('меню сверху: в «Стриме» — строка меню, пункты по порядку: S, поиск, Для вас, Фильмы, Сериалы, Мультики, Турецкие, Моё, настройки',
            !!bar(x) && items(x).map(e => e.getAttribute('data-top')).join() === 'apps,search,home,movie,tv,kids,turk,mine,set' &&
            ['home', 'movie', 'tv', 'kids', 'turk', 'mine'].map(k => item(x, k).textContent).join() === 'Для вас,Фильмы,Сериалы,Мультики,Турецкие,Моё' &&
            item(x, 'apps').textContent === 'S');
        const css = T.css('#D93A3A');
        t('меню сверху: полосы нет — класс bs-stream-top, меню Lampa — невидимое поле 1,8em (видно только открытым через S), «Ещё» спрятан, шапки Lampa нет',
            has(x.body, 'bs-stream-top') && has(x.body, 'bs-stream-rail') && /\.wrap__left\{width:1\.8em\}/.test(css) &&
            /:not\(\.menu--open\) \.wrap__left[^{]*\{visibility:hidden\}/.test(css) && /bs_stream_more"\]\{display:none\}/.test(css) &&
            /bs-tn-on \.head\{display:none\}/.test(css) && cssEl(x).length === 1 && /bs-tn__row/.test(cssEl(x)[0].textContent));
        t('меню сверху: вид — шрифт 1.35em (≥ 30 px при 1920), выбранный — светлый с полоской, в фокусе — белая «таблетка» 1.08, градиент сверху; анимация только transform / opacity; слабый ТВ — без переходов',
            /bs-tn__row\{[^}]*font-size:1\.35em/.test(css) && /bs-tn__i--on:after\{[^}]*height:\.14em/.test(css) && /\.bs-tn__i\.focus\{[^}]*scale\(1\.08\)/.test(css) &&
            /\.bs-tn__i\.focus:before\{opacity:1\}/.test(css) && /rgba\(11,19,38,\.92\) 0%/.test(css) && /bs-tn-hide \.bs-tn\{opacity:0;[^}]*translate3d\(0,-100%,0\)/.test(css) &&
            !/transition:[^;}]*(top|height|left|background|margin)[ ,;]/.test(css) && /body\.bs-stream-lite \.bs-tn,body\.no--animation \.bs-tn\{-webkit-transition:none!important/.test(css));
        x.M._onActivity({ type: 'start', component: 'main', object: { component: 'main', source: 'tmdb' } });
        t('меню сверху: на главной — видно, выбрано «Для вас»', has(x.body, 'bs-tn-on') && T.state.cur === 'home' && has(item(x, 'home'), 'bs-tn__i--on') && !has(item(x, 'movie'), 'bs-tn__i--on'));
        t('меню сверху: разделы экранов — Фильмы / Сериалы / Мультики (жанр 16) / Турецкие / Моё; «Новое и популярное» — без раздела',
            T.section({ component: 'category', url: 'movie' }) === 'movie' && T.section({ component: 'category', url: 'tv' }) === 'tv' &&
            T.section({ component: 'category', url: 'movie', genres: 16 }) === 'kids' && T.section({ component: 'bs_turk' }) === 'turk' && T.section({ component: 'bs_turk_grid' }) === 'turk' &&
            T.section({ component: 'main', source: 'bs_stream_mine' }) === 'mine' && T.section({ component: 'favorite', type: 'book' }) === 'mine' &&
            T.section({ component: 'main', source: 'bs_stream_np' }) === '' && T.section({ component: 'main', source: 'cub' }) === 'home');
        const topAdd = () => { const a = x.calls.adds.filter(z => z[0] === 'bs_stream_top'); return a.length ? a[a.length - 1][1] : null; };
        // вверх с верхнего ряда: ядро уходит в шапку (её нет) — в меню, на выбранный раздел
        T.take('items_line'); x.flush(); x.calls.toggles.length = 0;
        const tookHead = T.take('head'); x.flush();
        t('меню сверху: вверх с верхнего ряда (ядро — в шапку) — фокус в меню, на «Для вас»', tookHead === true && x.calls.toggles.slice(-1)[0] === 'bs_stream_top' && T.state.want === 'home' && !!topAdd());
        // вверх, а фокус не сдвинулся (своя афиша, ряды «Турецких») — тоже в меню
        x.calls.toggles.length = 0;
        T.key({ keyCode: 38 }); x.flush();
        t('меню сверху: вверх, а фокус на экране не сдвинулся (верхний ряд) — в меню', x.calls.toggles.slice(-1)[0] === 'bs_stream_top');
        x.calls.toggles.length = 0;
        x.M._state.keyRep = true; T.key({ keyCode: 38 }); x.flush(); x.M._state.keyRep = false;
        t('меню сверху: зажатое «вверх» меню не открывает', x.calls.toggles.indexOf('bs_stream_top') < 0);
        // в меню: вправо / влево — по пунктам, вниз — на экран (туда, где был фокус), «Назад» — как в Lampa
        T.focus('home'); T.take('bs_stream_top');
        const ctl = topAdd();
        ctl.right(); ctl.right();
        t('меню сверху: вправо — по пунктам (Для вас → Фильмы → Сериалы)', T.state.want === 'tv');
        ctl.left();
        t('меню сверху: влево — обратно (Фильмы)', T.state.want === 'movie');
        x.M._state.live = 'items_line'; x.calls.toggles.length = 0;
        ctl.down();
        t('меню сверху: вниз — на экран, к рядам, где был фокус', x.calls.toggles.slice(-1)[0] === 'items_line');
        const backs = x.calls.back; ctl.back();
        t('меню сверху: «Назад» в меню — как в Lampa (Activity.backward: назад / выход)', x.calls.back === backs + 1);
        // «влево» с края экрана — Lampa открывает меню (полосу), его нет: остаёмся на экране
        T.take('items_line'); x.flush(); x.calls.toggles.length = 0;
        const tookMenu = T.take('menu'); x.flush();
        t('меню сверху: «влево» с края экрана — не в спрятанную полосу, фокус остаётся на рядах', tookMenu === true && x.calls.toggles.join() === 'items_line');
        // «Назад» с экрана раздела — в меню, ядру не доходит
        let xcAct = { component: 'category', url: 'movie', bs_top: 1 };
        const xc = mkStream({ net, qs: true, store: TNS, lampa: { Activity: { active: () => xcAct, push: o => xc.calls.push.push(o), replace() {}, backward: () => xc.calls.back++, all: () => [] } } });
        xc.tick(); xc.Y.start(); xc.M.start();
        xc.M._onActivity({ type: 'start', component: 'category', object: { component: 'category', url: 'movie' } });
        let stopped = 0; xc.calls.toggles.length = 0;
        xc.M._top.key({ keyCode: 8, preventDefault() {}, stopImmediatePropagation() { stopped++; } });
        t('меню сверху: «Назад» с экрана «Фильмы» — в меню (на «Фильмы»), ядру не доходит', stopped === 1 && xc.calls.toggles.slice(-1)[0] === 'bs_stream_top' &&
            xc.M._top.state.want === 'movie' && xc.calls.back === 0 && has(xc.body, 'bs-tn-sec'));
        // «Мой список», «Ещё» ряда, раздел из всего меню (S) — экраны без bs_top: «Назад» как в Lampa (на прошлый экран)
        xcAct = { component: 'category_full', url: 'movie' }; stopped = 0; xc.calls.toggles.length = 0;
        xc.M._onActivity({ type: 'start', component: 'category_full', object: xcAct });
        xc.M._top.key({ keyCode: 8, preventDefault() {}, stopImmediatePropagation() { stopped++; } });
        t('меню сверху: «Назад» с экрана глубже (не из меню сверху) — как в Lampa, ядру', stopped === 0 && xc.calls.toggles.indexOf('bs_stream_top') < 0);
        // ОК на пункте: раздел с главной — новым экраном; следующий раздел заменяет прежний (не копится в истории)
        x.calls.push.length = 0;
        T.go('movie');
        const pm = x.calls.push[0] || {};
        t('меню сверху: «Фильмы» с главной — экран category (movie)', pm.component === 'category' && pm.url === 'movie' && pm.bs_top === 1);
        let repl = null;
        const xr = mkStream({ net, store: TNS, lampa: { Activity: { active: () => ({ component: 'category', url: 'movie', bs_top: 1 }), push: o => xr.calls.push.push(o), replace: (o, c) => { repl = [o, c]; }, backward: () => xr.calls.back++, all: () => [] } } });
        xr.tick(); xr.Y.start(); xr.M.start();
        xr.M._top.go('kids');
        t('меню сверху: «Мультики» с раздела «Фильмы» — заменяет его (Activity.replace), жанр 16', !!repl && repl[0].component === 'category' && repl[0].genres === 16 && repl[1] === true && xr.calls.push.length === 0);
        xr.M._top.go('mine');
        t('меню сверху: «Моё» — главная со своим источником bs_stream_mine и bs_all (вкладка сервиса не подставится)', repl[0].component === 'main' && repl[0].source === 'bs_stream_mine' && repl[0].bs_all === true);
        t('меню сверху: «Турецкие» — экран bs_turk', T.obj('turk').component === 'bs_turk');
        x.calls.push.length = 0; T.go('search');
        t('меню сверху: значок поиска — экран поиска «Стрима»', (x.calls.push[0] || {}).component === 'bs_stream_search');
        x.calls.toggles.length = 0; T.go('set');
        t('меню сверху: значок настроек — настройки Lampa', x.calls.toggles.slice(-1)[0] === 'settings');
        T.take('settings'); T.take('settings_component'); x.calls.toggles.length = 0; T.take('head'); x.flush();
        t('меню сверху: настройки закрыли — фокус снова на значке настроек', x.calls.toggles.slice(-1)[0] === 'bs_stream_top' && T.state.want === 'set');
        x.calls.toggles.length = 0; T.go('apps');
        t('меню сверху: S — всё меню Lampa поверх экрана (в нём «Sunic Apps» и все пункты)', has(x.body, 'bs-stream-all') && x.calls.toggles.slice(-1)[0] === 'menu');
        T.take('menu'); x.calls.toggles.length = 0; T.take('content'); x.flush();
        t('меню сверху: из всего меню вправо — снова в меню сверху, на S', x.calls.toggles.slice(-1)[0] === 'bs_stream_top' && T.state.want === 'apps');
        // «Моё»: мой список, история (и «Продолжить», если есть)
        const xm = mkStream({ net, store: TNS, fav: { book: [card(7), card(8)], history: [card(9)] } }); xm.tick(); xm.Y.start(); xm.M.start();
        let rows = null;
        xm.M._top.mine().main({}, r => { rows = r; }, () => {});
        t('меню сверху: «Моё» — ряды «Мой список» и «История» из закладок Lampa', !!rows && rows.map(r => r.title).join('|') === 'Мой список|История' && rows[0].results.length === 2);
        const xe = mkStream({ net, store: TNS }); xe.tick(); xe.Y.start(); xe.M.start();
        let e2 = 0; xe.M._top.mine().main({}, () => {}, () => e2++);
        t('меню сверху: «Моё» у нового человека — пусто (onerror: свой текст «Здесь пока пусто»), источник зарегистрирован', e2 === 1 && !!xe.ctx.Lampa.Api.sources.bs_stream_mine);
        // «Турецкие» (restyle-tk): их фон — NIGHT, как у страницы: своего фона поля слева не нужно; вкладка сервиса — вкладки второй
        // строкой под меню, тень меню — только за его строкой; пустое «Моё» — надпись по центру под меню на чистом фоне
        t('меню сверху: без чёрного поля у «Турецких» (их фон NIGHT); вкладки сервиса и главной «Всё» — под меню (4.9em, владелец 2026-12-04: «нет вкладки Netflix»), тень меню — 4.9em, логотип 5em (крупнее, владелец 2026-12-04)',
            !/bs-tn-turk/.test(css) && /\.bs-sh--svc \.bs-tabs,[^{]*\.bs-sh--home \.bs-tabs\{top:4\.9em\}/.test(css) && !/\.bs-sh--home \.bs-tabs\{display:none\}/.test(css) && /bs-tn-short \.bs-tn\{height:4\.9em\}/.test(css) && /bs-tn-on \.bs-tk--grid \.bs-tk__ghead\{top:5\.5em\}/.test(css) && /\.bs-sh--svc \.bs-sh__logo,[^{]*\.bs-sh--home \.bs-sh__logo\{height:5em\}/.test(css));
        t('меню сверху: пустое «Моё» — без афиши, надпись на весь экран с полями под меню, фон NIGHT, пояснение 1.25em (≥ 28 px при 1920)',
            /\.bs-sh--empty>\.bs-sh__ground,\.bs-sh--empty>\.bs-sh__panel\{display:none\}/.test(css) && /\.bs-sh--empty \.empty\{position:absolute;left:0;top:0;right:0;bottom:0;[^}]*padding:7em 5% 5%;background:#0B1326/.test(css) &&
            /\.bs-sh--empty \.empty \.empty__descr\{font-size:1\.25em!important/.test(css));
        // запасной вид — полоса: bs_stream_topnav = 'false'; выключили «Стрим» — строки нет, источник «Моё» убран
        const xf = mkStream({ net, store: { bs_home_style: 'stream', bs_stream_topnav: 'false' } }); xf.tick(); xf.Y.start(); xf.M.start();
        t('меню сверху: выключатель bs_stream_topnav = false — прежняя полоса (menu--always, без строки меню)', !bar(xf) && has(xf.body, 'menu--always') && has(xf.body, 'bs-stream-rail') && !has(xf.body, 'bs-stream-top'));
        x.Y.apply('lampa');
        t('меню сверху: «Стрим» выключили — строки и классов меню нет, источника «Моё» нет', !bar(x) && !/bs-stream-top|bs-tn-/.test(x.body.className) && !x.ctx.Lampa.Api.sources.bs_stream_mine);
    }
    // 2.4.19 (владелец 2026-12-02): главная «Стрима» без рядов ядра, которые повторяют наши: «Огонь!», «Топ 100 — Фильмы»,
    // «Топ 100 — Сериалы», «В высоком качестве», «Трейлеры — Новинки». Узнаём по адресу запроса ядра (json.url) и у трейлеров —
    // по названию из переводов ядра, а не по русскому тексту. Остальные виды главной не трогаем.
    {
        const LANG = { title_trailers: 'Трейлеры', title_new: 'Новинки' };
        const R = (url, title) => Object.assign({ title, results: [{ id: 1 }], source: 'cub' }, url === null ? {} : { url });
        const B1 = [R('?sort=now_playing', 'Сейчас смотрят'), R('?sort=latest', 'Последние поступления'), R('top/fire/movie', 'Огонь!'),
            R('?cat=&sort=latest&uhd=true', 'В высоком качестве'), R('top/hundred/movie', 'Топ 100 - Фильмы'), R('top/hundred/tv', 'Топ 100 - Сериалы')];
        const B2 = [R(null, 'Трейлеры - Новинки')], B3 = [R('?sort=top&genre=28', 'Боевики'), R(null, 'Своя подборка'), R('collections/5', 'Подборка')];
        const mkA = (style) => {
            const log = { main: 0, errs: 0 };
            const main = function (params, ok, err) {
                log.main++;
                const q = [B2, B3]; ok(B1.slice());
                return function (ok2, err2) { const b = q.shift(); if (b) ok2(b.slice()); else err2(); };
            };
            const x = mkStream({ net, store: { bs_home_style: style }, lampa: { Api: { img: (p, sz) => 'https://img/' + sz + p, sources: {}, main }, Lang: { translate: k => LANG[k] || k } } });
            x.tick(); x.Y.start(); x.M.start();
            const run = (obj) => {
                const got = [];
                const nx = x.ctx.Lampa.Api.main(obj, d => got.push(d.map(j => j.title)), () => log.errs++);
                if (typeof nx === 'function') { nx(d => got.push(d.map(j => j.title)), () => log.errs++); nx(d => got.push(d.map(j => j.title)), () => log.errs++); }
                return got;
            };
            return { x, main, log, run };
        };
        const A1 = mkA('stream'), g1 = A1.run({ component: 'main', source: 'cub', url: '' });
        t('«Стрим», главная: ряды ядра «Огонь!», «Топ 100», «В высоком качестве» убраны, остальные на месте; ряда «Ваши сервисы» нет (владелец 2026-12-04)',
            JSON.stringify(g1[0]) === JSON.stringify(['Сейчас смотрят', 'Последние поступления']));
        t('«Стрим», главная: «Трейлеры — Новинки» убраны; пачка из одних повторов — сразу следующая (подгрузка не встаёт)',
            JSON.stringify(g1[1]) === JSON.stringify(['Боевики', 'Своя подборка', 'Подборка']) && A1.log.errs === 1);
        const gn = A1.run({ component: 'main', source: 'bs_stream_np', url: '' });
        t('«Новое и популярное» не трогаем', gn[0].length === 6 && gn[1].length === 1);
        A1.x.Y.apply('lampa');
        t('«Стрим» выключили — Lampa.Api.main снова ядра', A1.x.ctx.Lampa.Api.main === A1.main);
        {   // тестер 2.4.22 (B4): второй ряд «Продолжить просмотр» (ряд ядра continue_watch) на главной «Стрима» — убираем, если свой есть
            const LANG4 = { title_continue: 'Продолжить просмотр' }, own = { title: 'Продолжить просмотр', results: [{ id: 7 }], bs_mark: 'cont' };
            const mk4 = cont => {
                const main = function (params, ok) { ok([own, R('?sort=now_playing', 'Сейчас смотрят'), R(null, 'Продолжить просмотр'), R(null, 'Своя подборка')].filter(j => cont || j !== own)); return function (o2, e2) { e2(); }; };
                const x = mkStream({ net, store: { bs_home_style: 'stream' }, cont: cont ? { _homeContinue: () => [{ id: 7, name: 'Сериал' }], _load: () => [] } : undefined,
                    lampa: { Api: { img: (p, sz) => 'https://img/' + sz + p, sources: {}, main }, Lang: { translate: k => LANG4[k] || k } } });
                x.tick(); x.Y.start(); x.M.start();
                let got = null; x.ctx.Lampa.Api.main({ component: 'main', source: 'cub', url: '' }, d => { got = d; }, () => {});
                return got || [];
            };
            const w4 = mk4(true), n4 = mk4(false);
            {   // тестер 2.4.22 (C): у начатого на афише пустая полоса — описания в памяти bscontinue нет; берём из истории Lampa
                const mkO = hist => mkStream({ net, store: { bs_home_style: 'stream' }, cont: { _homeContinue: () => [{ id: 7, name: 'Сериал' }, { id: 8, title: 'Фильм', overview: 'Своё' }, { id: 9, title: 'Фильм без истории' }], _load: () => [] },
                    lampa: { Favorite: { get: () => { if (hist === null) throw new Error('x'); return hist; }, check: () => ({}) } } });
                const xo = mkO([{ id: 7, name: 'Сериал', overview: 'Описание сериала' }, { id: 7, title: 'Фильм с тем же номером', overview: 'Не то' }, { id: 8, title: 'Фильм', overview: 'Из истории' }, null, { id: 9 }]);
                xo.tick(); xo.Y.start(); xo.M.start();
                const co = xo.M._contCards();
                t('афиша C: описание начатого — из истории Lampa (своё не трогаем, фильм и сериал с одним номером не путаем, нет в истории — пусто)',
                    co.length === 3 && co[0].overview === 'Описание сериала' && co[1].overview === 'Своё' && !co[2].overview);
                const xe = mkO(null); xe.tick(); xe.Y.start(); xe.M.start();
                t('афиша C: история Lampa недоступна — карточки начатого как были', xe.M._contCards().length === 3 && !xe.M._contCards()[0].overview);
            }
            t('«Стрим», главная B4: ряд ядра «Продолжить просмотр» убран, свой (bs_mark cont) — на месте', w4.filter(j => j.title === 'Продолжить просмотр').length === 1 && w4.some(j => j === own) && w4.some(j => j.title === 'Своя подборка'));
            t('«Стрим», главная B4: своего ряда нет (нечего продолжать у Sunic Apps) — ряд ядра остаётся', n4.filter(j => j.title === 'Продолжить просмотр').length === 1);
            {   // тестер 2.4.22: ~15 запросов TMDB tv/-1 (404) при запуске — плитки «Ваши сервисы» выглядели сериалом (name) для чужих плагинов
                const tiles = A1.x.M._svc.tiles().results.concat((A1.x.M._svc.turkTools() || { results: [] }).results);
                t('плитки «Ваши сервисы»: не похожи на сериал (нет name, original_name, first_air_date, media_type) — плагины не просят у TMDB tv/-1',
                    tiles.length > 1 && tiles.every(c => c.title && !c.name && !c.original_name && !c.first_air_date && !c.number_of_seasons && c.media_type !== 'tv' && c.type !== 'tv'));
            }
            t('«Стрим» B5: плашка ядра «card-watched» («Эп…» поверх кадра в фокусе) спрятана', /body\.bs-stream[^{}]*\.card-watched\{display:none/.test(A1.x.M._css()));
        }
        const A2 = mkA('lampa'), g2 = A2.run({ component: 'main', source: 'cub', url: '' });
        t('«Как в Lampa» — главная ядра целиком (все ряды, и «Огонь!», и «Топ 100»)', A2.x.ctx.Lampa.Api.main === A2.main && g2[0].length === 6 && g2[1].length === 1);
    }
    // «Мои сервисы» (задача 16): список, порядок отметок, запросы TMDB, память на запуск, ряд «Ваши сервисы», запомненная вкладка
    {
        const x = mkStream({ net, store: { bs_home_style: 'stream' } });
        x.tick(); x.Y.start(); x.M.start();
        const V = x.M._svc;
        t('сервисы: по умолчанию Netflix, Кинопоиск, Okko; испорченное — тоже по умолчанию',
            V.mine().join() === 'netflix,kinopoisk,okko' && (x.store.bs_svc_mine = '{bad', V.mine().join() === 'netflix,kinopoisk,okko'));
        const sel = V.toggle(V.toggle(V.toggle(['netflix'], 'hulu'), 'netflix'), 'apple');
        t('сервисы: отметка — в конец, снятие — убирает (порядок отметок); пустой список не сохраняется',
            sel.join() === 'hulu,apple' && V.save(sel) && V.mine().join() === 'hulu,apple' && V.save([]) === false && V.mine().join() === 'hulu,apple');
        const svc = id => V.list.find(s => s.id === id);
        t('сервисы: сериалы — with_networks, фильмы — with_watch_providers + watch_region (RU для русских)',
            /^discover\/tv\?.*with_networks=213&sort_by=popularity\.desc$/.test(V.path(svc('netflix'), 'tv', 'top')) &&
            /with_watch_providers=117&watch_region=RU/.test(V.path(svc('kinopoisk'), 'movie', 'pop')) &&
            /with_watch_providers=8&watch_region=US/.test(V.path(svc('netflix'), 'movie', 'new')));
        t('сервисы: у Wink только сериалы (нет провайдера фильмов) — «Фильмы» не выбрать', V.kindOf(svc('wink'), 'movie') === 'tv' && V.kindOf(svc('okko'), 'movie') === 'movie');
        const before = x.calls.reqs.length;
        let a1 = null, a2 = null;
        V.row(svc('okko'), 'tv', 'top', r => { a1 = r; });
        V.row(svc('okko'), 'tv', 'top', r => { a2 = r; });
        t('сервисы: ряд грузится один раз за запуск (второй раз — из памяти), топ — 10 карточек, копии',
            x.calls.reqs.length - before === 1 && a1.length === 10 && a2.length === 10 && a1[0] !== a2[0] && /language=ru/.test(x.calls.reqs[before]));
        const src = V.source();
        let rows = null;
        src.main({ bs_svc: 'okko', bs_svc_kind: 'movie' }, d => { rows = d; }, () => { rows = 'err'; });
        t('сервисы: вкладка сервиса — ряды «Топ-10 фильмов Okko сегодня», «Популярное», «Новое», «Высокий рейтинг»',
            Array.isArray(rows) && rows.map(r => r.title).join('|') === 'Топ-10 фильмов Okko сегодня|Популярное на Okko|Новое на Okko|Высокий рейтинг на Okko' && rows[0].bs_mark === 'top');
        const tl = V.tiles();
        t('сервисы: ряд «Ваши сервисы» — мои сервисы + «＋ Добавить», ОК — своё', tl.title === 'Ваши сервисы' && tl.bs_mark === 'svc' &&
            tl.results.map(r => r.bs_svc_tile).join() === 'hulu,apple,+' && tl.results.every(r => typeof r.params.emit.onlyEnter === 'function'));
        x.store.bs_svc_tab = 'apple';
        const o1 = { component: 'main', source: 'cub' }, o2 = { component: 'main', source: 'cub', bs_all: true }, o3 = { component: 'main', source: 'bs_stream_np' };
        V.start(o1); V.start(o2); V.start(o3);
        t('сервисы: запомнена вкладка — главная сразу открывает её источник; «Всё» и «Новое и популярное» — нет',
            o1.source === 'bs_stream_svc' && o1.bs_svc === 'apple' && o1.bs_home_src === 'cub' && o2.source === 'cub' && o3.source === 'bs_stream_np');
        x.store.bs_svc_tab = 'netflix';                                     // не в моих — «Всё»
        const o4 = { component: 'main', source: 'cub' }; V.start(o4);
        t('сервисы: запомненный сервис убрали из моих — открывается «Всё»', o4.source === 'cub' && V.tab() === 'all');
        t('сервисы: в стилях нет цвета и названия Netflix (цвета сервисов — только в плитках)', !/netflix/i.test(x.M._css()) && !/#E50914/i.test(x.M._css()));
        // «Подборки» (владелец 2026-12-03): Турецкие сериалы, Дорамы, Аниме — отмечаются как сервисы и становятся вкладкой
        const tr = V.colls.find(c => c.id === 'tr'), dor = V.colls.find(c => c.id === 'dorama'), an = V.colls.find(c => c.id === 'anime');
        t('подборки: Турецкие сериалы, Дорамы, Аниме; отмечаются и сохраняются как сервисы',
            V.colls.map(c => c.name).join() === 'Турецкие сериалы,Дорамы,Аниме' && V.save(['tr', 'dorama', 'netflix']) && V.mine().join() === 'tr,dorama,netflix');
        t('подборки: турецкие — только сериалы, аниме — сериалы и фильмы', V.kindOf(tr, 'movie') === 'tv' && V.kindOf(dor, 'movie') === 'tv' && V.kindOf(an, 'movie') === 'movie');
        t('подборки: запросы — турецкие язык tr без шоу и мультфильмов; дорамы ko|zh|ja|th без мультфильмов; аниме жанр 16 + ja',
            /^discover\/tv\?with_original_language=tr&without_genres=16,10763,10764,10767&sort_by=popularity\.desc&vote_count\.gte=5$/.test(V.path(tr, 'tv', 'pop')) &&
            /air_date\.gte=.*air_date\.lte=/.test(V.path(tr, 'tv', 'new')) && /sort_by=vote_average\.desc&vote_count\.gte=50/.test(V.path(tr, 'tv', 'rated')) &&
            /^discover\/tv\?include_adult=false&with_original_language=ko%7Czh%7Cja%7Cth&without_genres=16/.test(V.path(dor, 'tv', 'pop')) &&
            /^discover\/movie\?.*with_genres=16&with_original_language=ja/.test(V.path(an, 'movie', 'new')) && /first_air_date\.gte=\d{4}-\d\d-\d\d&first_air_date\.lte=/.test(V.path(dor, 'tv', 'new')));
        let trRows = null;
        V.source().main({ bs_svc: 'tr', bs_svc_kind: 'movie' }, d => { trRows = d; }, () => { trRows = 'err'; });
        t('подборки: вкладка «Турецкие сериалы» — свои ряды (без «Топ-10»), без bsturk.js — без ряда «Фильтры и поиск»',
            Array.isArray(trRows) && trRows.map(r => r.title).join('|') === 'Популярные|Новые серии на этой неделе|Сейчас выходят|Высокий рейтинг' && V.turkTools() === null);
        x.ctx.BSTurk = { ready: () => true, open() { x.ctx.__turk = 'open'; }, openGrid() { x.ctx.__turk = 'grid'; } };
        const tools = V.turkTools();
        t('подборки: «Фильтры и поиск» — сетка bsturk.js, поиск «Стрима» на вкладке «Турецкие», весь раздел',
            tools && tools.title === 'Фильтры и поиск' && tools.results.length === 3 && (tools.results[0].params.emit.onlyEnter(), x.ctx.__turk === 'grid') &&
            (tools.results[2].params.emit.onlyEnter(), x.ctx.__turk === 'open'));
        delete x.ctx.BSTurk;
        // перенос: один раз; у кого пункт «Турецкие сериалы» выключен или кто ими не пользовался — нет
        const mig = (store) => { const y = mkStream({ net, store: Object.assign({ bs_home_style: 'stream' }, store) }); y.tick(); y.Y.start(); y.M.start(); return y; };
        const m1 = mig({ bs_turk_filter: '{}' }), m2 = mig({}), m3 = mig({ bs_menu_turk: 'false', bs_turk_filter: '{}' }),
            m4 = mig({ bs_menu_turk: 'true', bs_svc_mine: '["hulu"]' }), m5 = mig({ bs_turk_filter: '{}', bs_svc_mig1: '1' });
        t('перенос: пользовался «Турецкими» — они в моих сервисах (после Netflix, Кинопоиска, Okko), флаг bs_svc_mig1',
            m1.M._svc.mine().join() === 'netflix,kinopoisk,okko,tr' && m1.store.bs_svc_mig1 === '1' && m4.M._svc.mine().join() === 'hulu,tr');
        t('перенос: новый человек — по умолчанию Netflix, Кинопоиск, Okko; пункт выключен — нет; уже переносили — нет',
            m2.M._svc.mine().join() === 'netflix,kinopoisk,okko' && !('bs_svc_mine' in m2.store) && m2.store.bs_svc_mig1 === '1' &&
            m3.M._svc.mine().join() === 'netflix,kinopoisk,okko' && m5.M._svc.mine().join() === 'netflix,kinopoisk,okko');
        m1.store.bs_svc_mine = '["netflix"]'; m1.M._svc.migrate();
        t('перенос: второй раз не делается (человек убрал «Турецкие» — не возвращаем)', m1.M._svc.mine().join() === 'netflix');
    }
    // «Мои сервисы», вариант A (владелец 2026-12-05): три раздела окна, логотипы TMDB через ядро, название пока логотипа нет,
    // «Разделы Lampa» — только те, что есть на ТВ; отмеченный раздел — вкладка главной, ОК на ней открывает раздел (не ряды)
    {
        const mkSvp = (store, extra) => {
            const y = mkStream({ net, qs: true, store: Object.assign({ bs_home_style: 'stream', bs_svc_mig1: '1' }, store || {}) });
            // пункты меню: «Релизы» ядра и «Спорт» плагина (без data-action, по подписи); «Мультфильмов», «Торрентов», «Радио» нет
            const add = (act, text) => { const li = y.ctx.document.createElement('li'); li.className = 'menu__item selector'; if (act) li.setAttribute('data-action', act);
                const tx = y.ctx.document.createElement('div'); tx.className = 'menu__text'; tx.textContent = text; li.appendChild(tx); y.list.appendChild(li); return li; };
            const rel = add('relise', 'Релизы'), sport = add('', 'Спорт');
            y.opened = [];
            rel.h['hover:enter'] = [() => y.opened.push('relise')];
            sport.h['hover:enter'] = [() => y.opened.push('sport')];
            y.ctx.BSTv = Object.assign({ open: () => y.opened.push('tv'), openOur: k => y.opened.push('our:' + k), hasOur: k => k === 'music' }, extra || {});
            y.tick(); y.Y.start(); y.M.start();
            return y;
        };
        const p = mkSvp({ bs_svc_mine: '["netflix","sec_tv","sec_radio","tr"]' }), V = p.M._svc;
        V.pick();
        const win = p.body.querySelector('.bs-svp'), secs = win ? win.querySelectorAll('.bs-svp__sec').map(e => e.textContent) : [];
        const ids = cls => (win ? win.querySelectorAll('.' + cls).map(e => e.getAttribute('data-svc')) : []).join();
        t('мои сервисы A: окно — «Сервисы 14», «Подборки», «Разделы Lampa»; 14 сервисов, 3 подборки',
            secs.join('|') === 'Сервисы14|Подборки|Разделы Lampa' && win.querySelectorAll('.bs-svp__t--svc').length === 14 && ids('bs-svp__t--coll') === 'tr,dorama,anime');
        t('мои сервисы A: «Разделы Lampa» — только те, что есть на ТВ (Телеканалы и Музыка — bstv.js, Спорт — пункт плагина по подписи, Релизы — пункт ядра)',
            ids('bs-svp__t--sec') === 'sec_tv,sec_music,sec_sport,sec_relise');
        const nf = win && win.querySelector('[data-svc="netflix"]'), lg = nf && nf.querySelector('img');
        t('мои сервисы A: логотип — logo_path сети TMDB через Lampa.Api.img (w300: прокси TMDB человека), не из репозитория',
            !!lg && lg.src === 'https://img/w300/wwemzKWzjKYJFfCeiB57q3r4Bcm.png' && V.logoUrl(V.list.find(s => s.id === 'okko')) === 'https://img/w300/pMy0zJmwHTsmR2mxLd4ifkOSq6h.png' &&
            V.list.every(s => /^\/\w+\.png$/.test(s.logo)) && /bs-svp__lg--plate/.test(win.querySelector('[data-svc="ivi"] img').className));
        t('мои сервисы A: пока логотип грузится — на плитке название текстом', !!nf && nf.querySelector('.bs-svp__n').textContent === 'Netflix' && !/bs-svp__t--lg/.test(nf.className));
        lg.naturalWidth = 300; lg.onload();
        const ok1 = /bs-svp__t--lg/.test(nf.className);
        const hb = win.querySelector('[data-svc="hbo"]'), lh = hb.querySelector('img'); lh.onerror();
        t('мои сервисы A: логотип загрузился — класс --lg (название прячет CSS); не загрузился — картинки нет, название осталось',
            ok1 && !hb.querySelector('img') && !/bs-svp__t--lg/.test(hb.className) && hb.querySelector('.bs-svp__n').textContent === 'HBO');
        const cnt = () => win.querySelector('.bs-svp__cnt').textContent;
        t('мои сервисы A: «Выбрано: N» — отмеченные из показанных (Радио на этом ТВ нет — не считается); подсказка «OK отметить · Назад без изменений»',
            cnt() === 'Выбрано: 3' && /OK.*отметить.*Назад.*без изменений/.test(win.querySelector('.bs-svp__hint').innerHTML));
        p.$(win.querySelector('[data-svc="sec_relise"]')).trigger('hover:enter');
        p.$(win.querySelector('[data-svc="netflix"]')).trigger('hover:enter');
        t('мои сервисы A: ОК — отметка (белый кружок), счёт меняется; подборка отмеченная — в своём цвете',
            cnt() === 'Выбрано: 3' && /bs-svp__t--on/.test(win.querySelector('[data-svc="sec_relise"]').className) && !/bs-svp__t--on/.test(nf.className) &&
            /linear-gradient/.test(win.querySelector('[data-svc="tr"]').style.backgroundImage || '') && !(win.querySelector('[data-svc="dorama"]').style.backgroundImage));
        p.$(win.querySelector('.bs-svp__done')).trigger('hover:enter');
        t('мои сервисы A: «Готово» — сохранено; отмеченный раздел, которого на ТВ нет (Радио), не удалён',
            !p.body.querySelector('.bs-svp') && JSON.parse(p.store.bs_svc_mine).join() === 'sec_tv,sec_radio,tr,sec_relise');
        V.pick();
        p.$(p.body.querySelector('.bs-svp [data-svc="dorama"]')).trigger('hover:enter');
        const back = p.calls.adds.filter(a => a[0] === 'bs_stream_pick').pop();
        back[1].back();
        t('мои сервисы A: «Назад» — без изменений', !p.body.querySelector('.bs-svp') && JSON.parse(p.store.bs_svc_mine).join() === 'sec_tv,sec_radio,tr,sec_relise');
        t('мои сервисы A: разделы — в моих, но не на вкладке «Всё» и не в ряду «Ваши сервисы»; запомненной вкладкой раздел не бывает',
            V.mine().join() === 'sec_tv,sec_radio,tr,sec_relise' && V.tiles().results.map(r => r.bs_svc_tile).join() === 'tr,+' && (p.store.bs_svc_tab = 'sec_tv', V.tab() === 'all'));
        // строка вкладок главной: разделы после сервисов, только доступные; ОК на вкладке раздела — раздел, фокус на ней — ничего
        const html = p.document.createElement('div'), sc = p.document.createElement('div'); sc.className = 'scroll'; html.appendChild(sc);
        const cp = { html, object: { source: 'tmdb' }, scroll: { minus() {}, render: () => sc }, mods: [], use(m) { this.mods.push(m); }, items: [], active: 0 };
        let replaced = 0; p.ctx.Lampa.Activity.replace = () => { replaced++; };
        p.ctx.Lampa.Activity.active = () => ({ component: 'main', source: 'tmdb', activity: { component: cp } });
        p.M._onActivity({ type: 'init', component: 'main', object: { source: 'tmdb', activity: { component: cp } } });
        const md = cp.mods[0];
        if (md) { md.onCreate.call(cp); p.flush(); if (md.onBuild) md.onBuild.call(cp, [{ title: 'Топ', results: [card(1)] }]); p.flush(); }
        const tabs = html.querySelectorAll('.bs-tab');
        t('мои сервисы A: вкладки главной — «Всё · Турецкие · Телеканалы · Релизы · ＋ Мои сервисы» (Радио на этом ТВ нет — вкладки нет)',
            tabs.map(e => e.textContent).join('|') === 'Всё|Турецкие|Телеканалы|Релизы|＋ Мои сервисы' && /bs-tab--sec/.test(tabs[2].className));
        const tabEl = key => tabs.find(e => e.getAttribute('data-tab') === key);
        p.opened.length = 0; delete p.store.bs_svc_tab; const reqs0 = p.calls.reqs.length;
        p.$(tabEl('tab:sec_relise')).trigger('hover:focus'); p.flush();
        t('мои сервисы A: фокус простоял на вкладке раздела — раздел не открывается, заранее ничего не грузится', p.opened.length === 0 && replaced === 0 && p.calls.reqs.length === reqs0);
        p.$(tabEl('tab:sec_relise')).trigger('hover:enter'); p.flush();
        p.$(tabEl('tab:sec_tv')).trigger('hover:enter'); p.flush();
        t('мои сервисы A: ОК на вкладке раздела — открыт раздел (пункт меню Lampa «Релизы», «Телеканалы» bstv.js), главная не перестраивается в ряды',
            p.opened.join() === 'relise,tv' && replaced === 0 && !/^sec_/.test(p.store.bs_svc_tab || '') && p.M._state.tabsFocus === 'tab:sec_tv');
        V.secOpen('sec_music'); V.secOpen('sec_sport');
        t('мои сервисы A: «Музыка» — список IPTV music сразу в «Телеканалах»; «Спорт» — ОК на пункте плагина', p.opened.slice(2).join() === 'our:music,sport');
        const q = mkSvp({}, { hasOur: () => false }); delete q.ctx.BSTv.openOur;
        t('мои сервисы A: нет bstv.js с openOur — «Музыки» нет; нет ни одного раздела — нет и заголовка «Разделы Lampa»',
            q.M._svc.secList().map(c => c.id).join() === 'sec_tv,sec_sport,sec_relise' && (delete q.ctx.BSTv, q.list.children.forEach(li => li.setAttribute('data-action', 'x')),
                q.list.children.forEach(li => { const tx = li.querySelector('.menu__text'); if (tx) tx.textContent = 'x'; }), q.M._svc.secList().length === 0) &&
            (q.M._svc.pick(), q.body.querySelectorAll('.bs-svp__sec').map(e => e.textContent).join('|') === 'Сервисы14|Подборки'));
    }
    a2 = mkStream({ net, store: { bs_home_style: 'stream' } }); a2.tick(); a2.Y.start(); a2.Y.apply('kinozal');
    t('стрим → «Кинозал»: стрим выключен, Кинозал включён', !a2.M.on() && a2.Y._state.on && has(a2.body, 'bs-style-kinozal') && !has(a2.body, 'bs-stream'));
    const late = mkStream({ net, store: { bs_home_style: 'stream' }, appready: false }); late.tick();
    t('стрим: Lampa ещё не готова — ряды ждут app ready', late.M.on() && late.calls.rows.length === 0 && late.calls.follow.indexOf('app') >= 0);

    // 3. Нет API ядра — обычная Lampa без ошибок
    let thrown = false;
    try {
        const f1 = mkStream({ net, store: { bs_home_style: 'stream' }, lampa: { Controller: { add() {}, toggle() {}, collectionSet() {}, collectionFocus() {} } } }); f1.tick(); f1.Y.start();
        t('стрим: нет Controller.listener — вид Lampa (класса нет)', !f1.M.on() && !has(f1.body, 'bs-stream') && f1.M._state.failed);
        const f2 = mkStream({ net, store: { bs_home_style: 'stream' }, lampa: { Listener: { follow: undefined } } }); f2.tick(); f2.Y.start();
        t('стрим: нет Lampa.Listener — вид Lampa', !f2.M.on() && !has(f2.body, 'bs-stream'));
        const f3 = mkStream({ net, store: { bs_home_style: 'stream' } }); f3.tick(); f3.Y.start();
        f3.M._onActivity({ type: 'init', component: 'main', object: { activity: { component: { use() {}, html: {} } } } });
        t('стрим: у главной нет нужного API — откат на вид Lampa', !f3.M.on() && !has(f3.body, 'bs-stream'));
        const f4 = mkStream({ net, store: { bs_home_style: 'stream' }, lampa: { ContentRows: undefined, Menu: undefined } }); f4.tick(); f4.Y.start();
        t('стрим: нет ContentRows/Menu.addButton — без своих рядов и пунктов, без ошибок', f4.M.on() && f4.calls.rows.length === 0);
    } catch (x) { thrown = x; }
    t('стрим: без API ядра — без исключений' + (thrown ? ' (' + thrown.message + ')' : ''), !thrown);

    // ревью 2.4.19 №5: отзыв CUB — текст без разметки; разметку не разбираем браузером (<img onerror> выполнился бы)
    {
        const P = mkStream({ net }).M._plainText, SRCS = fs.readFileSync(path.join(SRC, 'bsstream.js'), 'utf8');
        t('отзывы: разметка убрана, сущности раскрыты, onerror не попадает в текст',
            typeof P === 'function' && P('<img src=x onerror="alert(1)">Хорошо&nbsp;&amp; <b>ок</b> &lt;3 &quot;да&quot; &#39;x&#39; &#1092;') === 'Хорошо & ок <3 "да" \'x\' ф' &&
            P(null) === '' && P('<p>a</p><p>b</p>') === 'a b');
        t('отзывы: без $(…).html(текст) — чужой HTML в DOM не разбираем', !/\$\('<div>'\)\.html\(/.test(SRCS));
    }
    // 4. Полоса: «Ещё», раскрытие по Controller, шапки на главной нет
    // Пульт на заглушке ядра (ActivitySlide.start: невидимый 'content', работает только «влево»): окно, закрывшееся после
    // «Назад» (загрузка, реклама перед видео), вернуло пульт туда — экран снова берёт пульт через activity.toggle() ядра
    {
        const mk = (comp, o) => {
            o = o || {};
            const st = mkStream({ net, store: { bs_home_style: 'stream' } }); st.tick(); st.Y.start(); st.flush();
            const slide = new El('div'); slide.className = 'activity' + (o.load ? ' activity--load' : '');
            const ph = { invisible: true }, act = { is_started: o.started !== false, n: 0, toggle() { this.n++; }, render: () => st.$(slide) };
            let en = ph;
            st.ctx.Lampa.Controller.enabled = () => ({ name: 'content', controller: en });
            st.ctx.Lampa.Activity.active = () => ({ component: comp, activity: act });
            st.ctx.Lampa.Player = { opened: () => !!o.player };
            return { st, act, set: c => { en = c; } };
        };
        let r = mk('full'); r.st.M._onToggle({ name: 'content' }); r.st.flush();
        t('стрим: карточка — пульт остался на заглушке ядра → activity.toggle() (экран снова берёт пульт)', r.act.n === 1);
        r.st.M._onToggle({ name: 'content' }); r.st.flush();
        t('стрим: заглушка снова сразу — не чаще раза в 3 с (без круга)', r.act.n === 1);
        r = mk('bs_stream_search'); r.st.M._onToggle({ name: 'content' }); r.set({ invisible: false }); r.st.flush();
        t('стрим: экран сам взял пульт за 0,6 с — не трогаем', r.act.n === 0);
        const no = [mk('lampac_z'), mk('full', { load: true }), mk('main', { started: false }), mk('full', { player: true })];
        no.forEach(x => { x.st.M._onToggle({ name: 'content' }); x.st.flush(); });
        t('стрим: заглушка у чужого экрана, при загрузке, у остановленного экрана, при открытом плеере — не трогаем', no.every(x => x.act.n === 0));
        // ревью 2.4.19 №1: настоящий контроллер Base ядра (category_full, favorite) тоже invisible — но со ссылкой и down
        const real = ['category_full', 'favorite'].map(c => { const x = mk(c); x.set({ invisible: true, link: { toggle() {} }, down() {} }); return x; });
        real.forEach(x => { x.st.M._onToggle({ name: 'content' }); x.st.flush(); });
        const realL = mk('category_full'); realL.set({ invisible: true, link: { toggle() {} } }); realL.st.M._onToggle({ name: 'content' }); realL.st.flush();
        t('стрим: сетка ядра (Base: invisible, но есть link/down) — это не заглушка, экран не перезапускаем', real.every(x => x.act.n === 0) && realL.act.n === 0);
    }
    // тестировщик 2.4.19 B: экран, открытый с полосы, — Назад возвращает фокус на тот пункт полосы (не на «Смотреть» афиши)
    {
        const z = mkStream({ net, store: { bs_home_style: 'stream' } }); z.tick(); z.Y.start(); z.flush();
        const home = { component: 'main' }; let act = home, focused = null;
        z.ctx.Lampa.Activity.active = () => act;
        z.ctx.Lampa.Controller.collectionFocus = t => { focused = t; };
        const trip = a => {
            const el = li(z, a); focused = null; act = home;
            z.M._onEnter({ target: el });
            const scr = { component: a === 'tv' || a === 'movie' ? 'category' : 'bs_x_' + a, url: a };
            act = scr; z.M._onActivity({ type: 'start', component: scr.component, object: scr }); z.flush();
            act = home; z.M._onActivity({ type: 'start', component: 'main', object: home }); z.M._onToggle({ name: 'bs_stream_bill' });
            z.M._onActivity({ type: 'archive', component: 'main', object: home }); z.flush();
            return z.calls.toggles.slice(-1)[0] === 'menu' && focused === el;
        };
        const acts = ['bs_stream_search', 'main', 'tv', 'movie', 'bs_stream_np', 'bs_stream_list', 'bs_stream_cont'];
        const okAll = acts.map(trip);
        t('тестировщик B: Назад с экрана, открытого с полосы, — фокус на том же пункте полосы (' + acts.filter((a, i) => !okAll[i]).join() + ')', okAll.every(Boolean));
        // «Настройки» с полосы — не экран, а панель: закрыли — фокус на «Настройки» полосы
        const set = li(z, 'settings'); focused = null; act = home;
        z.M._onEnter({ target: set });
        z.M._onToggle({ name: 'settings' }); z.M._onToggle({ name: 'settings_component' }); z.M._onToggle({ name: 'content' }); z.flush();
        t('тестировщик B: «Настройки» с полосы закрыли — фокус на «Настройки» полосы', z.calls.toggles.slice(-1)[0] === 'menu' && focused === set);
        // открыли не с полосы (карточка с афиши) — Назад как раньше, полосу не трогаем
        const n0 = z.calls.toggles.length;
        const card = { component: 'full' }; act = card; z.M._onActivity({ type: 'start', component: 'full', object: card });
        act = home; z.M._onActivity({ type: 'start', component: 'main', object: home }); z.M._onActivity({ type: 'archive', component: 'main', object: home }); z.flush();
        t('тестировщик B: экран открыт не с полосы — Назад полосу не трогает', z.calls.toggles.slice(n0).indexOf('menu') < 0);
    }
    s = mkStream({ net, store: { bs_home_style: 'stream' } }); s.tick(); s.Y.start(); s.flush();
    s.$(li(s, 'bs_stream_more')).trigger('hover:enter');
    t('полоса: «Ещё» — всё меню Lampa (класс bs-stream-all) и фокус в меню', has(s.body, 'bs-stream-all') && s.calls.toggles.slice(-1)[0] === 'menu');
    s.M._onToggle({ name: 'menu' });
    t('полоса: пока фокус в меню — «Ещё» открыто', has(s.body, 'bs-stream-all'));
    s.M._onToggle({ name: 'items_line' });
    t('полоса: ушли из меню вправо — снова узкая полоса', !has(s.body, 'bs-stream-all'));
    const cssText = s.M._css();
    t('полоса: раскрывается в фокусе (menu--open — подписи и градиент), в узкой — только значки и свои пункты',
        /body\.bs-stream\.menu--open \.wrap__left:before\{[^}]*linear-gradient/.test(cssText) && /:not\(\.bs-stream-all\) \.menu \.menu__item:not\(\.bs-sn\)[^{]*\{display:none\}/.test(cssText) &&
        /\.bs-sn-2\{[^}]*order:2\}/.test(cssText));
    t('оформление: переходы только transform/opacity, без blur и backdrop-filter', !/backdrop-filter|blur\(/.test(cssText) &&
        (cssText.match(/[{;]transition:[^;}]*/g) || []).every(x => /^.transition:((transform|opacity) [^,]*(,(transform|opacity) [^,]*)*|none)$/.test(x.replace(/!important/, '').replace(/cubic-bezier\([\d.,]+\)/g, 'ease').replace(/,color 0s linear \.0\d\ds$/, '').replace(/^(.)transition:color 0s linear \.0\d\ds$/, '$1transition:none'))) &&
        !/\.bs-sh>\.scroll[^{]*\{[^}]*mask-image:(?!none)/.test(cssText));
    s.M._onActivity({ type: 'start', component: 'main', object: { component: 'main' } });
    s.M._onToggle({ name: 'items_line' });
    const before = s.calls.toggles.length;
    s.M._onToggle({ name: 'head' }); s.flush();
    t('главная без шапки Lampa: вверх с края в шапку — фокус остаётся, где был', has(s.body, 'bs-stream-nohead') && s.calls.toggles.slice(before).join() === 'items_line');
    s.M._onActivity({ type: 'start', component: 'actor', object: { component: 'actor' } });
    t('актёр (2.4.19) — без шапки Lampa, вид «Стрима» как у «Фильмов»', has(s.body, 'bs-stream-nohead') && has(s.body, 'bs-stream-cat'));
    s.M._onActivity({ type: 'start', component: 'bs_unknown_plugin', object: { component: 'bs_unknown_plugin' } });
    t('незнакомый экран плагина — шапка Lampa на месте', !has(s.body, 'bs-stream-nohead') && !has(s.body, 'bs-stream-page') && !has(s.body, 'bs-stream-src'));
    s.M._onActivity({ type: 'start', component: 'online_mod', object: { component: 'online_mod', title: 'Онлайн' } });
    t('источник после «Смотреть» (online_mod, 2.4.19) — без шапки, класс bs-stream-src', has(s.body, 'bs-stream-nohead') && has(s.body, 'bs-stream-src') && !has(s.body, 'bs-stream-page'));
    s.M._onActivity({ type: 'start', component: 'tvskaz', object: { component: 'tvskaz' } });
    t('экран стороннего плагина (tvskaz) — только без шапки и фона: bs-stream-bare, без других классов', has(s.body, 'bs-stream-nohead') && has(s.body, 'bs-stream-bare') && !has(s.body, 'bs-stream-src'));
    s.M._onActivity({ type: 'start', component: 'category', object: { component: 'category', url: 'movie' } });
    t('«Фильмы» с полосы — без шапки (вид «Стрима»), в полосе отмечены «Фильмы»', has(s.body, 'bs-stream-nohead') && has(li(s, 'movie'), 'bs-sn--on') && !has(li(s, 'main'), 'bs-sn--on'));

    // 5. Главная: модуль один раз, афиша — № 1 топа, ряды, фокус → афиша, вверх/назад
    s = mkStream({ net, store: { bs_home_style: 'stream' } }); s.tick(); s.Y.start(); s.flush();
    const El0 = s.document.createElement;
    const mkComp = () => { const html = El0('div'), sc = El0('div'); sc.className = 'scroll'; html.appendChild(sc); return { html, scroll: { minus() {}, render: () => sc }, mods: [], use(m) { this.mods.push(m); }, items: [], active: 0 }; };
    const comp = mkComp();
    s.M._onActivity({ type: 'init', component: 'main', object: { activity: { component: comp } } });
    s.M._onActivity({ type: 'init', component: 'main', object: { activity: { component: comp } } });
    t('главная (стрим): модуль добавлен один раз', comp.mods.length === 1 && comp.__bsStyle === 'stream');
    const mod = comp.mods[0];
    mod.onCreate.call(comp); s.flush();
    const q = c => comp.html.querySelector(c);
    t('афиша: № 1 топа фильмов дня, «ТОП 10 · № 1 среди фильмов сегодня», кнопки: «Смотреть» и значки «Подробнее», «В список», «Трейлер» (владелец 2026-12-04)',
        q('.bs-sh__logo').getAttribute('data-title') === 'Фильм 100' && /№ 1 среди фильмов сегодня/.test(q('.bs-sh__badge').textContent) &&
        !has(q('.bs-sh__badge'), 'hide') && /^ТОП ?10$/.test(q('.bs-sh__top').textContent) && comp.html.querySelectorAll('.bs-sh__btn').map(b => b.textContent).join('|') === 'Смотреть|||' && comp.html.querySelectorAll('.bs-sh__ibl').map(b => b.textContent).join('|') === 'Подробнее|В список|Трейлер' &&
        has(q('.bs-sh__panel'), 'bs-sh--bill'));
    t('афиша: логотип названия из TMDB (русский png лучше svg и английского)', s.M._pickLogo([{ iso_639_1: 'en', file_path: '/en.png' }, { iso_639_1: 'ru', file_path: '/ru.svg' }, { iso_639_1: 'ru', file_path: '/ru.png' }]) === '/ru.png' &&
        s.calls.reqs.some(u => /movie\/100\/images\?include_image_language=ru,en,null/.test(u)) && /ru\.png/.test(s.store.bs_stream_logos || ''));
    // ревью 2.4.19 №4: картинки логотипов в памяти (до 40 w500) освобождаются — главная закрыта, «Стрим» выключен
    {
        const mkHome = () => {
            const z = mkStream({ net, store: { bs_home_style: 'stream' } }); z.tick(); z.Y.start(); z.flush();
            const html = z.document.createElement('div'), sc = z.document.createElement('div'); sc.className = 'scroll'; html.appendChild(sc);
            const cp = { html, scroll: { minus() {}, render: () => sc }, mods: [], use(m) { this.mods.push(m); }, items: [], active: 0 };
            z.M._onActivity({ type: 'init', component: 'main', object: { activity: { component: cp } } });
            cp.mods[0].onCreate.call(cp); z.flush();
            return { z, cp };
        };
        const H1 = mkHome(), c1 = H1.z.M._state.logoImg, imgs = c1 ? c1.keys.map(k => c1.map[k]) : [];
        const loose = imgs.filter(i => !i.parentNode);
        H1.cp.mods[0].onDestroy.call(H1.cp);
        t('логотипы: главная закрыта — память картинок очищена, у неприкреплённых src пустой, обработчиков нет',
            imgs.length > 0 && loose.length > 0 && !H1.z.M._state.logoImg && loose.every(i => i.src === '' && !i.onload && !i.onerror));
        const H2 = mkHome(), n2 = H2.z.M._state.logoImg ? H2.z.M._state.logoImg.keys.length : 0;
        H2.z.Y.apply('lampa');
        t('логотипы: «Стрим» выключили — память картинок очищена', n2 > 0 && !H2.z.M._state.logoImg);
    }
    const mkLine = () => ({ params: { items: { view: 7 } }, mods: [], use(m) { this.mods.push(m); } });
    const mkCard = () => { const r = El0('div'), v = El0('div'); r.className = 'card selector'; v.className = 'card__view'; r.appendChild(v); return { render: () => r, r, v }; };
    const line = mkLine(), rowData = { title: 'Рекомендуем вам', results: many(500, 6) };
    mod.onInstance(line, rowData);
    t('ряды: обычный ряд — кадры 16:9 (родной стиль wide)', rowData.results[0].params.style.name === 'wide');
    const c1 = mkCard();
    line.mods[0].onActive(c1, rowData.results[2]);
    t('афиша следует за фокусом: название = карточка в фокусе, панель сжата (ряды)', q('.bs-sh__logo').getAttribute('data-title') === 'Фильм 502' && has(q('.bs-sh__panel'), 'bs-sh--rows') && !has(q('.bs-sh__panel'), 'bs-sh--bill'));
    t('афиша: строка — название (видно только при логотипе), рейтинг, год, тип', q('.bs-sh__meta').firstChild.className === 'bs-sh__mname' && q('.bs-sh__meta').textContent.indexOf('Фильм 50274% рейтинг') === 0 && /2026Фильм/.test(q('.bs-sh__meta').textContent));
    t('плавность: название текстом — сразу при фокусе (не ждёт кадр и логотип), блок названия тот же', q('.bs-sh__name').textContent === 'Фильм 502' &&
        q('.bs-sh__logo').querySelectorAll('.bs-sh__name').length === 1);
    {
        // фон Lampa (скрыт на главной «Стрима») не пересчитывается на каждой карточке: свой onlyFocus без onFocus фона ядра
        const calls = [], bgMod = { onEnter() {}, onFocus() { calls.push('bg'); } }, other = { onCreate() {}, onFocus() { calls.push('card'); } };
        const cardObj = { components: [other, bgMod], use(m) { this.components.push(m); } };
        line.mods[0].onInstance(cardObj, rowData.results[0]);
        const only = cardObj.components.find(c => typeof c.onlyFocus === 'function');
        const b0 = s.body.className; s.body.className = (b0 || '') + ' bs-stream-home';
        if (only) only.onlyFocus.call(cardObj);
        const hiddenCalls = calls.join();
        s.body.className = b0; calls.length = 0;
        if (only) only.onlyFocus.call(cardObj);
        t('плавность: на главной «Стрима» фокус карточки не будит фон Lampa, остальные onFocus работают; вне главной — как в Lampa',
            !!only && hiddenCalls === 'card' && calls.join() === 'card,bg');
        const own = { components: [{ onlyFocus() {} }, bgMod], use(m) { this.components.push(m); } };
        line.mods[0].onInstance(own, rowData.results[0]);
        t('плавность: у карточки уже есть чей-то onlyFocus — не трогаем', own.components.length === 2);
    }
    const topLine = mkLine(), topData = { title: 'Топ 10 фильмов сегодня', results: [], bs_mark: 'top' };
    s.M._top10('movie', r => { topData.results = r; });
    mod.onInstance(topLine, topData);
    const tops = topData.results.map(() => mkCard());
    topData.results.forEach((el, i) => topLine.mods[0].onAppend(tops[i], el));
    t('топ 10: ровно 10 карточек, цифры 1…10 слева от постера, постеры не широкие', topData.results.length === 10 &&
        tops.map(x => x.r.firstChild.textContent).join() === '1,2,3,4,5,6,7,8,9,10' && tops.every(x => has(x.r, 'bs-st-card') && has(x.r.firstChild, 'bs-st-num')) &&
        has(tops[9].r.firstChild, 'bs-st-num--10') && !topData.results[0].params);
    topLine.mods[0].onActive(tops[2], topData.results[2]);
    t('топ 10: в афише «№ 3 среди фильмов сегодня»', /№ 3 среди фильмов сегодня/.test(q('.bs-sh__badge').textContent));
    const tg = [];
    const c3 = { active: 0, items: [{ toggle: () => tg.push(0) }, { toggle: () => tg.push(1) }] };
    mod.onlyUp.call(c3);
    t('пульт: вверх с первого ряда — на афишу (свой контроллер), панель большая', s.calls.toggles.slice(-1)[0] === 'bs_stream_bill' && has(q('.bs-sh__panel'), 'bs-sh--bill') && tg.length === 0);
    {   // ревью движения 2.4.20 (_docs/review-2.4.20/3-motion.md, пп. 4, 6, 7, 8)
        const cssM = s.M._css(), rule = sel => { const k = cssM.indexOf('\n' + sel + '{'); return k < 0 ? '' : cssM.slice(k + 1, cssM.indexOf('}', k) + 1); };
        t('движение 8: классы режима — на панели афиши и на прокрутке, не на корне главной (не пересчитывать стили всех рядов)',
            !has(comp.html, 'bs-sh--bill') && !has(comp.html, 'bs-sh--rows') && has(q('.bs-sh__panel'), 'bs-sh--bill') && has(q('.scroll'), 'bs-sc--bill') &&
            /\.bs-sh>\.scroll\.bs-sc--bill\{/.test(cssM) && !/\.bs-sh--bill>\.scroll/.test(cssM));
        t('движение 6: слой кадра афиши — переход только на появление (.bs-on), пустой слой не гаснет 400 мс',
            rule('.bs-sh__img') !== '' && !/transition/.test(rule('.bs-sh__img')) && /transition:opacity \.4s/.test(rule('.bs-sh__img.bs-on')));
        t('движение 7: в рядах блок текста афиши постоянной высоты — название не прыгает', /min-height:\d/.test(rule('.bs-sh--rows .bs-sh__info')));
        {   // тестер 2.4.22 (C): текст не мельче 28 px на 1920 (1 em = 22.8 px → не меньше 1.25 em с учётом родителя)
            const fs = sel => { const m = /font-size:([\d.]+)em/.exec(rule(sel)); return m ? +m[1] : 0; };
            const any = re => { const m = re.exec(cssM); return m ? +m[1] : 0; };
            t('шрифты C: плашка «ТОП 10» афиши — не мельче 28 px (1 em в строке 1.25 em)', fs('.bs-sh__top') * fs('.bs-sh__badge') >= 1.25);
            t('шрифты C: название серии крупнее описания (не меньше 1.15×) и не мельче 28 px', fs('.bs-se__name') >= 1.25 && fs('.bs-se__name') >= fs('.bs-se__text') * 1.15);
            // вариант A (владелец 2026-12-05): шрифт окна — от экрана (svcPick: 1em = ширина / 120 = 16 px при 1920), текст — от 1.78em
            t('шрифты C: «Мои сервисы» — размеры в em (без rem), всякий текст окна не мельче 1.78em (28 px при 1920, 19 px при 1280)',
                !/font-size:0/.test(rule('.bs-svp__grid')) && !/rem/.test(cssM.split('\n').filter(l => /bs-svp/.test(l)).join('\n')) &&
                ['.bs-svp__t--svc .bs-svp__n', '.bs-svp__t--coll .bs-svp__n', '.bs-svp__t--sec .bs-svp__n', '.bs-svp__cnt,.bs-svp__hint', '.bs-svp__sub', '.bs-svp__sec', '.bs-svp__done', '.bs-svp__title'].every(s => fs(s) >= 1.78) &&
                fs('.bs-svp__secn') * fs('.bs-svp__sec') >= 1.78);
            t('шрифты C: поиск — «Пробел / Стереть / Очистить / EN / 123» не мельче 28 px, в одну строку', fs('.bs-ss__key--wide') >= 1.25 && /white-space:nowrap/.test(rule('.bs-ss__key--wide')));
            t('шрифты C: поиск — стрелка кнопки выбора не мельче 28 px', fs('.bs-ss__arr') * fs('.bs-ss__tab') >= 1.25);
            t('шрифты C: пустой экран — подсказка не мельче 28 px', any(/\.empty__descr\{font-size:([\d.]+)em/) >= 1.25);
            t('шрифты C: поиск — год на плитке (серым, после названия)', /\.bs-ss__yr\{[^}]*color:#A9B3CB/.test(cssM));
            {
                const sc = +(/transform:scale\(([\d.]+)\)/.exec(rule('.bs-sh--rows .bs-sh__logo.bs-sh__logo--img')) || [0, 0])[1], sc0 = +(/transform:scale\(([\d.]+)\)/.exec(rule('.bs-sh--rows .bs-sh__logo')) || [0, 0])[1];
                const off = +(/bottom:([\d.]+)em/.exec(rule('.bs-sh--rows .bs-sh__logo--img .bs-sh__logoimg')) || [0, 9])[1], hh = +(/height:([\d.]+)em/.exec(rule('.bs-sh__logo')) || [0, 0])[1];
                // владелец 2026-12-04 (вариант 1): логотип один в блоке, название — первым в строке сведений (видно только при логотипе)
                t('афиша C: в рядах логотип-картинка не меньше 85 px из 1080; название при логотипе — первым в строке сведений, а не рядом с логотипом',
                    sc > sc0 && hh * sc * 22.81 >= 85 && /\.bs-sh__logo--img \.bs-sh__name\{display:none\}/.test(cssM) &&
                    /\.bs-sh__meta \.bs-sh__mname\{display:none/.test(cssM) && /\.bs-sh__logo--img~\.bs-sh__meta \.bs-sh__mname\{display:inline-block;[^}]*border:\.1em solid/.test(cssM) &&
                    /insertBefore\(mn, h\.meta\.firstChild\)/.test(require('fs').readFileSync(path.join(SRC, 'bsstream.js'), 'utf8')));
            }
            {   // карточка: под логотипом-картинкой — название текстом (как на афише)
                const par = k0 => { const p = s.document.createElement('div'), ti = s.document.createElement('div'), nx = s.document.createElement('div'); ti.className = 'full-start-new__title'; nx.className = 'bs-sf__info'; p.appendChild(ti); p.appendChild(nx); ti.bsName = k0; return { p, ti, nx }; };
                const a = par('Дюна: Часть вторая'); s.M._logoOn(a.ti); s.M._logoOn(a.ti);
                const un = a.p.querySelectorAll('.bs-sf__under');
                t('карточка C: логотип-картинка — под ним название текстом (одна строка, сразу за названием, не дважды)',
                    /bs-sf__logo/.test(a.ti.className) && un.length === 1 && un[0].textContent === 'Дюна: Часть вторая' && a.ti.nextSibling === un[0] && un[0].nextSibling === a.nx);
                s.M._logoOff(a.ti);
                t('карточка C: логотип убран (мелкий, название текстом) — строка под ним убрана', !/bs-sf__logo/.test(a.ti.className) && a.p.querySelectorAll('.bs-sf__under').length === 0 && a.ti.nextSibling === a.nx);
                const b = par(''); s.M._logoOn(b.ti);
                t('карточка C: названия нет — пустую строку не ставим', b.p.querySelectorAll('.bs-sf__under').length === 0);
                t('карточка C: строка названия под логотипом не мельче 28 px, в одну строку', fs('.bs-sf__under') >= 1.25 && /white-space:nowrap/.test(rule('.bs-sf__under')));
                t('карточка C: со строкой названия описание — две строки (ряд «Похожее» остаётся на первом экране)', /line-clamp:2/.test(rule('.bs-sf__under~.bs-sf__info .bs-sf__descr')));
            }
            t('серии C: строка в фокусе — в безопасной зоне (снизу не меньше 5% высоты и место рамке, справа отступ ≥ 5.2 em)',
                s.M._seBottomPad(1080) >= 54 + 8 && s.M._seBottomPad(720) >= 36 + 8 && s.M._seBottomPad(0) >= 20 && +(/padding:3em ([\d.]+)em/.exec(rule('.bs-se__right')) || [0, 0])[1] >= 5.2);
            t('источник C: строка источника в фокусе (рост 1.05) не вылезает за край левой панели — справа отступ ≥ 4 em', +(/padding-right:([\d.]+)em/.exec(rule('.bs-sx .bs-sx__left')) || [0, 0])[1] >= 4);
            t('безопасная зона C: последняя карточка ряда в фокусе не у края экрана — в конце ряда пустой блок ≥ 3.5 em', +(/width:([\d.]+)em/.exec(rule('.bs-sh .items-line__body>.scroll>.scroll__content>.scroll__body:after')) || [0, 0])[1] >= 3.5);
            t('безопасная зона C: под афишей постеры первого ряда кончаются в безопасной зоне (высота панели + сдвиг рядов — от 29 до 30.4 em)', (v => v > 29 && v <= 30.4)(+(/height:([\d.]+)em/.exec(rule('.bs-sh__panel')) || [0, 0])[1] + +(/translateY\(([\d.]+)em\)/.exec(rule('.bs-sh>.scroll.bs-sc--bill')) || [0, 99])[1]));
            t('шрифты C: плашки «TV» и «4K» на карточке (главная, разделы, списки) — не мельче 28 px',
                any(/\.bs-sh \.card__type,\.bs-sh \.card__quality,body\.bs-stream-list \.activity--active \.card__type,[^{]*\{font-size:([\d.]+)em/) >= 1.25);
            t('шрифты C: «Еще» ряда в разделах — не мельче 28 px и в безопасной зоне справа (отступ шапки ряда ≥ 4.2 em)',
                any(/body\.bs-stream-cat \.activity--active \.items-line__more\{font-size:([\d.]+)em/) >= 1.25 && any(/body\.bs-stream-cat \.activity--active \.items-line__head\{padding-right:([\d.]+)em/) >= 4.2);
            t('шрифты C: недавние запросы поиска — не мельче 28 px', fs('.bs-ss__rq') >= 1.25);
            t('шрифты C: «Продолжить просмотр» / «Мой список» — подпись под названием не мельче 28 px', any(/body\.bs-stream-list \.activity--active \.card__age\{font-size:([\d.]+)em/) >= 1.25);
            t('списки C: сетка — от линии заголовка и до безопасной зоны, между карточками место для рамки фокуса',
                any(/body\.bs-stream-list \.activity--active \.mapping--grid\{padding-left:([\d.]+)em/) >= 1.5 && any(/body\.bs-stream-list \.activity--active \.mapping--grid\{[^}]*padding-right:([\d.]+)em/) >= 3.4 &&
                any(/body\.bs-stream-list \.activity--active \.mapping--grid>\.card\{padding-left:([\d.]+)em/) >= .7);
            t('разделы C: под заголовком «Фильмы» / «Сериалы» — отступ и затухание (название уехавшего ряда не липнет)',
                any(/body\.bs-stream-rail\.bs-stream-cat \.activity--active \.activity__body:before\{[^}]*padding:1\.1em 0 ([\d.]+)em/) >= .4 && /body\.bs-stream-rail\.bs-stream-cat \.activity--active \.activity__body:after\{[^}]*linear-gradient/.test(cssM));
            t('поиск C: год плитки — из даты выхода фильма или сериала, без даты — пусто',
                s.M._ssYear({ release_date: '2021-09-15' }) === '2021' && s.M._ssYear({ first_air_date: '2008-01-20' }) === '2008' && s.M._ssYear({ release_date: '' }) === '' && s.M._ssYear({ release_date: 'скоро' }) === '' && s.M._ssYear(null) === '');
        }
        const ctl = {}, C0 = s.ctx.Lampa.Controller, add0 = C0.add, N0 = s.ctx.Navigator, can0 = N0.canmove, mv0 = N0.move;
        let moved = 0;
        C0.add = function (n, c) { ctl[n] = c; return add0.apply(this, arguments); };
        mod.onlyUp.call({ active: 0, items: [{ toggle() {} }] });
        N0.canmove = () => true; N0.move = () => { moved++; };
        try { ctl.bs_stream_bill.up(); } catch (e) { moved = -1; }
        t('движение 4: вверх с афиши — на вкладки через их контроллер (ОК и загрузка заранее работают сразу)',
            moved === 0 && s.calls.toggles.slice(-1)[0] === 'bs_stream_tabs' && has(q('.bs-sh__panel'), 'bs-sh--tabs') && !has(comp.html, 'bs-sh--tabs'));
        N0.canmove = can0; N0.move = mv0;
        try { ctl.bs_stream_tabs.down(); } catch (e) {}
        C0.add = add0;
        t('движение 4: вниз с вкладок — снова афиша', s.calls.toggles.slice(-1)[0] === 'bs_stream_bill' && !has(q('.bs-sh__panel'), 'bs-sh--tabs'));
    }
    line.mods[0].onActive(c1, rowData.results[1]);
    const back0 = s.calls.back, tg0 = s.calls.toggles.length;
    comp.active = 3; comp.items = [0, 1, 2, 3].map(() => ({ render: () => null, toggle() {} }));
    mod.onlyBack.call(comp);
    t('пульт: Назад с рядов — на афишу, не выход; ряды снова с первого', s.calls.back === back0 && has(q('.bs-sh__panel'), 'bs-sh--bill') && s.calls.toggles.slice(tg0).join() === 'bs_stream_bill' && comp.active === 0);
    mod.onlyBack.call(comp);
    t('пульт: Назад с афиши — как в Lampa (Activity.backward → выход)', s.calls.back === back0 + 1);
    c3.active = 1; mod.onlyUp.call(c3);
    t('пульт: вверх со второго ряда — на первый, как в Lampa', c3.active === 0 && tg.join() === '0');
    const ctl = { toggle: () => 'rows' };
    mod.onController(ctl);
    t('старт главной — на афише (как у Netflix)', ctl.toggle() === undefined && s.calls.toggles.slice(-1)[0] === 'bs_stream_bill');
    mod.onDestroy();

    // 6. «Продолжить просмотр»: только если есть, с полосой просмотра
    const contOf = l => ({ _homeContinue: () => l.map(c => Object.assign({}, c, { bs_label: 'S1 E2 · осталось 20 мин', params: { emit: { onlyEnter() {} } } })), _load: () => l.map(c => ({ card: c, pos: 600, dur: 2400 })) });
    let cs = mkStream({ net, store: { bs_home_style: 'stream' }, cont: contOf([]) }); cs.tick(); cs.Y.start();
    t('продолжить: пусто — ряда нет совсем', cs.M._rowCall(null, 'Продолжить просмотр', 'cont')({}, 'main') === undefined);
    cs = mkStream({ net, store: { bs_home_style: 'stream' }, cont: contOf([card(7), card(8)]) }); cs.tick(); cs.Y.start();
    let sent = null; cs.M._rowCall(null, 'Продолжить просмотр', 'cont')({}, 'main')(j => { sent = j; });
    t('продолжить: есть начатое — ряд с картами bscontinue (ОК продолжает), доля просмотра 25%', !!sent && sent.results.length === 2 && sent.results[0].bs_progress === 0.25 &&
        typeof sent.results[0].params.emit.onlyEnter === 'function' && sent.bs_mark === 'cont');
    const ccEl = cs.document.createElement;
    const cc = (() => { const html = ccEl('div'), sc = ccEl('div'); html.appendChild(sc); return { html, scroll: { minus() {}, render: () => sc }, mods: [], use(m) { this.mods.push(m); }, items: [], active: 0 }; })();
    cs.M._onActivity({ type: 'init', component: 'main', object: { activity: { component: cc } } }); cc.mods[0].onCreate.call(cc);
    const cl = mkLine(), cr = ccEl('div'), cv = ccEl('div'); cv.className = 'card__view'; cr.appendChild(cv);
    cc.mods[0].onInstance(cl, sent); cl.mods[0].onAppend({ render: () => cr }, sent.results[0]);
    t('продолжить: на карточке полоса просмотра 25%', !!cv.querySelector('.bs-sp') && cv.querySelector('.bs-sp').firstChild.style.width === '25%');
    cl.mods[0].onActive({ render: () => cr }, sent.results[0]);
    t('продолжить: в афише подпись «S1 E2 · осталось 20 мин»', cc.html.querySelector('.bs-sh__label').textContent === 'S1 E2 · осталось 20 мин');
    t('ряды: на других экранах — нет', cs.M._rowCall(null, 'x', 'cont')({}, 'category') === undefined);

    // 7. Карточка фильма: родная «Смотреть» остаётся тем же элементом; свои кнопки рядом
    const mkFull = (S0) => {
        const E = S0.document.createElement, body = E('div'), st = E('div'), right = E('div'), title = E('div'), btns = E('div'), hidden = E('div');
        st.className = 'full-start-new'; right.className = 'full-start-new__right'; title.className = 'full-start-new__title'; btns.className = 'full-start-new__buttons';
        hidden.className = 'buttons--container hide';
        body.appendChild(st); st.appendChild(right); right.appendChild(title); right.appendChild(btns); body.appendChild(hidden);
        const watchB = E('div'); watchB.className = 'full-start__button selector view--online lampac--button button--priority bs-watch focus'; btns.appendChild(watchB);
        ['button--play', 'button--book', 'button--reaction', 'button--options'].forEach(c => { const b = E('div'); b.className = 'full-start__button selector ' + c; btns.appendChild(b); });
        const tr = E('div'); tr.className = 'full-start__button selector view--trailer'; hidden.appendChild(tr);
        return { body, btns, watchB, tr };
    };
    s = mkStream({ net, store: { bs_home_style: 'stream' } }); s.tick(); s.Y.start(); s.flush();
    let fp = mkFull(s);
    s.M._onFull({ type: 'complite', body: s.$(fp.body), data: { movie: card(550, { runtime: 139, genres: [{ name: 'драма' }, { name: 'триллер' }], vote_average: 8.4 }), persons: { cast: [{ name: 'Эдвард Нортон' }, { name: 'Брэд Питт' }] } } });
    t('карточка: родная «Смотреть» — тот же элемент, первой в ряду кнопок; родные кнопки на месте', fp.btns.children[0] === fp.watchB &&
        ['button--play', 'button--book', 'button--reaction', 'button--options'].every(c => fp.btns.querySelector('.' + c)));
    // design2 (задача 17), тестер 2026-12-03: «Трейлер» и у фильма — в меню «⋯», не кнопкой (как у сериала)
    t('карточка: у фильма «Трейлер» не кнопкой, а пунктом «⋯»; своя кнопка «Нравится» (без «Эпизодов» у фильма)', !fp.btns.querySelector('.bs-sf-trailer') && typeof fp.btns.bsTrailer === 'function' && !!fp.btns.querySelector('.bs-sf-like') && !fp.btns.querySelector('.bs-sf-eps'));
    t('карточка: строка «84% рейтинг · 2026 · 2 ч 19 мин»; «В ролях» и «Жанр» — не на первом экране (они в ⓘ, 2.4.19)', has(fp.body, 'bs-sf') && /^84% рейтинг2026.*2 ч 19 мин/.test(fp.body.querySelector('.bs-sf__meta').textContent) &&
        !fp.body.querySelector('.bs-sf__more') && !/Эдвард Нортон/.test(fp.body.textContent));
    let trig = 0; fp.tr.h['hover:enter'] = [() => trig++];
    if (typeof fp.btns.bsTrailer === 'function') fp.btns.bsTrailer();
    s.$(fp.btns.querySelector('.bs-sf-like')).trigger('hover:enter');
    t('карточка: «Трейлер» нажимает родную кнопку трейлеров, «Нравится» — закладка Lampa like', trig === 1 && s.calls.fav.join() === 'like');
    {   // тестер 2.4.22 №15: несколько трейлеров — сразу лучший: русский, официальный «Trailer», новее
        const it = (id, code, time) => ({ id, code, time, url: 'https://www.youtube.com/watch?v=' + id, title: id });
        const vids = { results: [{ key: 'a', type: 'Teaser', official: true }, { key: 'b', type: 'Trailer', official: false }, { key: 'c', type: 'Trailer', official: true }, { key: 'd', type: 'Trailer', official: true }, { key: 'e', type: 'Trailer', official: true }] };
        const items = [it('a', 'ru', 500), it('b', 'ru', 400), it('c', 'ru', 100), it('d', 'ru', 300), { title: 'Ещё', separator: true }, it('e', 'en', 900)];
        const pk = s.M._trailerPick(items, vids), pe = s.M._trailerPick([it('e', 'en', 900), it('x', 'de', 999)], vids);
        t('тестер 2.4.22 №15: трейлер — русский официальный «Trailer» новее (d), без русских — английский', !!pk && pk.id === 'd' && !!pe && pe.id === 'e' && s.M._trailerPick([], vids) === null);
    }
    // тестер 2.4.23 E: метка «Смотреть с афиши» (S.heroWatch) — на одну заставку этого нажатия; снимается запуском плеера
    // и закрытием той карточки. Activity — свой стек (all/active/backward), заставка — как bssources.js (watchVeil, затем отмена).
    {
        const mkAct = () => {
            const A = { stack: [], back: 0 };
            A.api = { all: () => A.stack.slice(), active: () => A.stack[A.stack.length - 1], push() {}, replace() {}, backward: () => { A.back++; A.stack.pop(); } };
            return A;
        };
        const setup = () => {
            const A = mkAct(), r = mkStream({ lampa: { Activity: A.api } }), M = r.M, S = M._state;
            const home = { component: 'main' }, full = { component: 'full', card: { id: 77 } };
            A.stack.push(home);
            // «Смотреть» на афише: метка нажатия (как watch()), карточка открылась
            const press = () => { S.heroWatch = { id: 77, at: Date.now(), home: home }; A.stack.push(full); };
            const veil = () => { if (typeof M.watchVeil === 'function') M.watchVeil(77); };     // bssources.js veilOn
            return { A, M, S, home, full, press, veil };
        };
        // положительный: первая заставка этого нажатия, «Назад» — карточка закрыта, главная
        {
            const s = setup(); s.press(); s.veil();
            const ok = s.M.watchCancelled(77);
            t('тестер 2.4.23 E: «Смотреть» с афиши → заставка → «Назад» — карточка закрыта (backward), метка снята', ok === true && s.A.back === 1 && !s.S.heroWatch);
        }
        // id другой карточки — ничего не закрываем
        {
            const s = setup(); s.press(); s.veil();
            t('тестер 2.4.23 E: отмена заставки другой карточки — карточку не закрывает', s.M.watchCancelled(78) === false && s.A.back === 0);
        }
        // наверху не карточка (например, экран источника не закрылся) — не закрываем
        {
            const s = setup(); s.press(); s.veil(); s.A.stack.push({ component: 'bs_stream_source' });
            t('тестер 2.4.23 E: наверху не карточка — ничего не закрывает', s.M.watchCancelled(77) === false && s.A.back === 0);
        }
        // под карточкой не та главная (ушли и открыли карточку из другого места)
        {
            const s = setup(); s.press(); s.A.stack.splice(0, s.A.stack.length, { component: 'main', other: 1 }, s.full); s.veil();
            t('тестер 2.4.23 E: под карточкой не та главная — карточку не закрывает', s.M.watchCancelled(77) === false && s.A.back === 0);
        }
        // метка устарела (больше 2 минут)
        {
            const s = setup(); s.press(); s.S.heroWatch.at = Date.now() - 130000; s.veil();
            t('тестер 2.4.23 E: метка старше 2 минут — карточку не закрывает', s.M.watchCancelled(77) === false && s.A.back === 0);
        }
        // плеер запустился (bssources.js onPlayer 'start'), потом человек снова нажал «Смотреть» на карточке — вторая заставка, «Назад»:
        // остаётся на карточке (раньше метка жила и закрывала карточку)
        {
            const s = setup(); s.press(); s.veil();
            if (typeof s.M.watchDone === 'function') s.M.watchDone();
            s.veil();
            t('тестер 2.4.23 E: после запуска плеера вторая заставка + «Назад» — карточка остаётся', s.M.watchCancelled(77) === false && s.A.back === 0 && s.A.stack.length === 2);
        }
        // плеер не запускался: две заставки подряд (первая сама закрылась, «Смотреть» на карточке ещё раз) — вторая не берёт метку
        {
            const s = setup(); s.press(); s.veil(); s.veil();
            t('тестер 2.4.23 E: вторая заставка того же нажатия + «Назад» — карточка остаётся', s.M.watchCancelled(77) === false && s.A.back === 0);
        }
        // карточку, открытую с афиши, закрыли «Назад» до заставки; потом её же открыли снова (с главной) и «Смотреть» → «Назад»:
        // не закрываем — это не нажатие на афише
        {
            const lst = {};
            const A = mkAct(), r = mkStream({ store: { bs_home_style: 'stream' }, lampa: { Activity: A.api, Listener: { follow: (n, f) => { (lst[n] = lst[n] || []).push(f); }, remove() {} } } }), M = r.M, S = M._state;
            A.stack.push({ component: 'main' }); r.tick(); r.Y.start(); r.flush(); A.stack.length = 0;
            const home = { component: 'main' }, full = { component: 'full', card: { id: 77 } };
            A.stack.push(home);
            S.heroWatch = { id: 77, at: Date.now(), home: home }; A.stack.push(full);
            A.stack.pop(); (lst.activity || []).forEach(f => f({ type: 'destroy', component: 'full', object: full }));
            const again = { component: 'full', card: { id: 77 } };
            A.stack.push(again);
            if (typeof M.watchVeil === 'function') M.watchVeil(77);
            t('тестер 2.4.23 E: карточку с афиши закрыли — метка снята (событие activity destroy)', !S.heroWatch);
            t('тестер 2.4.23 E: та же карточка открыта снова не с афиши, «Смотреть» → «Назад» — карточка остаётся', M.watchCancelled(77) === false && A.back === 0);
        }
    }
    {   // тестер 2.4.23 F: язык — из настройки TMDB (tmdb_lang), потом английский; тизер с «Trailer» в названии — не трейлер
        const it = (id, code, time) => ({ id, code, time, url: 'https://www.youtube.com/watch?v=' + id, title: id });
        const sU = mkStream({ lampa: { Storage: { listener: { follow() {}, remove() {} }, field: k => (k === 'tmdb_lang' ? 'uk' : null) } } });
        const v0 = { results: [{ key: 'r', type: 'Trailer', official: true }, { key: 'u', type: 'Trailer', official: false }, { key: 'e', type: 'Trailer', official: true }] };
        const pu = sU.M._trailerPick([it('r', 'ru', 900), it('e', 'en', 800), it('u', 'uk', 100)], v0), pe = sU.M._trailerPick([it('r', 'ru', 900), it('e', 'en', 100)], v0);
        t('тестер 2.4.23 F: язык TMDB «uk» — украинский трейлер первым, без него — английский (не русский)', !!pu && pu.id === 'u' && !!pe && pe.id === 'e');
        const v1 = { results: [{ key: 'x', type: 'Teaser', official: true, name: 'Official Trailer' }, { key: 'y', type: 'Trailer', official: false, name: 'Трейлер' }, { key: 'z', name: 'Trailer' }] };
        const py = s.M._trailerPick([it('x', 'ru', 900), it('y', 'ru', 100)], v1), pz = s.M._trailerPick([it('x', 'ru', 900), it('z', 'ru', 100)], v1);
        t('тестер 2.4.23 F: тизер «Official Trailer» уступает трейлеру; без типа у видео — по названию', !!py && py.id === 'y' && !!pz && pz.id === 'z');
    }
    s.M._onFull({ type: 'complite', body: s.$(fp.body), data: { movie: card(550) } }); s.flush();
    t('карточка: повторное событие и поздняя проверка — кнопки не дублируются', fp.btns.querySelectorAll('.bs-sf-like').length === 1 && fp.body.querySelectorAll('.bs-sf__info').length === 1);
    {   // тестер 2.4.22 №17: закладка в карточке — своя «В список» (сразу, с сообщением), родная закладка ядра спрятана
        const fav = {}, notes = [];
        s.ctx.Lampa.Favorite = { toggle: (t, c) => { s.calls.fav.push(t); fav[t + c.id] = !fav[t + c.id]; }, check: c => ({ book: !!fav['book' + c.id], like: !!fav['like' + c.id] }), get: () => [] };
        s.ctx.Lampa.Noty = { show: x => notes.push(x) };
        const ob = fp.btns.querySelector('.bs-sf-book'), core = fp.btns.querySelector('.button--book');
        if (ob) s.$(ob).trigger('hover:enter');
        const on1 = !!fav.book550 && has(ob, 'bs-sf-btn--on') && /Добавлено в «Мой список»/.test(notes.join());
        if (ob) s.$(ob).trigger('hover:enter');
        t('тестер 2.4.22 №17: своя «В список» на карточке ставит и снимает закладку сразу, с сообщением; родная закладка ядра спрятана (класс и CSS)',
            !!ob && on1 && !fav.book550 && !has(ob, 'bs-sf-btn--on') && /Убрано из «Моего списка»/.test(notes.join()) && has(core, 'bs-book--own') &&
            /\.button--book\.bs-book--own\{display:none!important\}/.test(s.M._css()));
    }
    // 7б. Лёгкая карточка (2.4.19): ряды ядра ниже первого экрана не строятся — всё «подробно» в окне ⓘ, которое строится при открытии
    {
        const modal = { opened: null, closes: 0 }, mEl = new El('div');
        const sl = mkStream({ net, store: { bs_home_style: 'stream' }, lampa: { Lang: { translate: k => (k === 'country_us' ? 'США' : k) },
            Modal: { open: o => { modal.opened = o; mEl.children = []; mEl.appendChild(o.html[0]); }, close: () => { modal.closes++; mEl.children = []; }, render: () => sl.$(mEl) } } });
        sl.tick(); sl.Y.start(); sl.flush();
        const link = { rows: ['start', 'description'], view: 3, items: [], build(data) { this.built = data; } };
        sl.M._onFull({ type: 'start', link });
        link.rows.push(['metadata_chart', {}], ['episodes', {}], ['persons', {}], ['persons', {}], ['cards', {}], ['cards', {}], ['plugin_row', {}]);
        link.rows.splice(2, 0, ['discuss', {}]);
        const rowsRef = link.rows;
        link.build(link.rows.slice(0, 3));
        // тестер 2.4.22 (B3): и ряд ядра «Сезон N» (старый вид, белая плитка «Еще», открывал старые «Серии») — у «Стрима» свои «Все серии»
        t('лёгкая карточка: ядро строит только «start» (тот же массив рядов) — без ряда «Сезон N» ядра, «Подробно», отзывов, людей, рядов «Рекомендации»',
            link.rows === rowsRef && link.rows.map(r => (Array.isArray(r) ? r[0] : r)).join() === 'start' && link.built.length === 1);
        sl.M._onFull({ type: 'start', link }); link.build(link.rows.slice(0, 3));
        t('лёгкая карточка: повторное событие — не оборачивает build дважды', link.built.length === 1);
        // «вниз» с последнего блока (у фильма ниже рядов нет) — на месте, а не прыжок на первую кнопку
        const mods = [], item = { use: m => mods.push(m), render: () => new El('div') };
        let downs = 0; const ctrl = { down: () => downs++ };
        const fl = { rows: ['start'], items: [item] };
        sl.M._onFull({ type: 'build', name: 'start', item, link: fl });
        mods.forEach(m => m.onController && m.onController(ctrl)); ctrl.down();
        const d1 = downs; fl.items.push({}); fl.rows.push(['episodes', {}]); ctrl.down();
        t('лёгкая карточка: «вниз» с последнего блока — на месте; есть ряд ниже — как в ядре', d1 === 0 && downs === 1);
        {   // тестер 2.4.22 (C): «вниз» с «⋯» шло мимо строки источника (она у левого края) — сразу в «Похожее»
            const Rc = { focus: [] }; Rc.C = { add() {}, toggle() {}, enabled: () => ({ name: 'full_start' }), collectionSet() {}, collectionFocus: el => Rc.focus.push(el), collectionAppend() {}, listener: { follow() {}, remove() {} } };
            const kc = mkStream({ net, store: { bs_home_style: 'stream' }, lampa: { Controller: Rc.C } }); kc.tick(); kc.Y.start(); kc.flush();
            const mkc = (c, p) => { const e = kc.document.createElement('div'); e.className = c; if (p) p.appendChild(e); return e; };
            const st = mkc('full-start-new'), btns = mkc('full-start-new__buttons', st), b1 = mkc('bs-sf-btn selector', btns), dots = mkc('full-start__button selector button--options focus', btns);
            const chip = mkc('bs-sf__chip selector', mkc('bs-sf__play', st)); chip.offsetWidth = 400;
            const modsC = [], itemC = { use: m => modsC.push(m), render: () => st };
            let coreDown = 0; const ctrlC = { down: () => coreDown++ };
            kc.M._onFull({ type: 'build', name: 'start', item: itemC, link: { rows: ['start'], items: [itemC, {}] } });
            modsC.forEach(m => m.onController && m.onController(ctrlC)); ctrlC.down();
            {   // тестер 2.4.22 (C): «Нравится» закрашивал и закладку (ядро: любая отметка) — закладка только по 'book'
                const marks = { like: true, book: false };
                const kf = mkStream({ net, store: { bs_home_style: 'stream' }, lampa: { Controller: Rc.C, Favorite: { check: () => Object.assign({ any: marks.like || marks.book }, marks), toggle: (w) => { marks[w] = !marks[w]; } } } }); kf.tick(); kf.Y.start(); kf.flush();
                const ff = mkFull(kf); kf.body.appendChild(ff.body);
                kf.M._onFull({ type: 'complite', body: kf.$(ff.body), data: { movie: { id: 693134, title: 'Дюна: Часть вторая', release_date: '2024-02-27' } } });
                const bk = ff.btns.querySelector('.button--book'), has = c => (' ' + bk.className + ' ').indexOf(' ' + c + ' ') >= 0;
                const a1 = has('bs-book') && !has('bs-book-on');
                marks.book = true; kf.M._bookMark(ff.btns); const a2 = has('bs-book-on');
                marks.book = false; kf.M._state.favFollow({ target: 'favorite' }); const a3 = !has('bs-book-on');
                t('карточка C: закладка закрашена только у карточки из «Моего списка» — «Нравится» её не красит; отметки поменялись — значок заново', a1 && a2 && a3 &&
                    /\.button--book\.bs-book path\{fill:transparent\}/.test(kf.M._css()) && /\.button--book\.bs-book-on path\{fill:currentColor\}/.test(kf.M._css()));
                t('меню «⋯» C: пункты не ближе 5% к правому краю (отступ справа ≥ 5 em)', +(/\.selectbox-item\{margin:\.3em ([\d.]+)em/.exec(kf.M._css()) || [0, 0])[1] >= 5);
            }
            t('карточка C: «вниз» с «⋯» (любой кнопки ряда) — на строку источника под кнопками, не мимо неё', Rc.focus.length === 1 && Rc.focus[0] === chip && coreDown === 0);
            {   // владелец 2026-12-04: фильм с сохранённым местом — «Продолжить» и на карточке (как у сериала), строка источника под кнопкой
                const film = { id: 693134, title: 'Дюна: Часть вторая', release_date: '2024-02-27', runtime: 166 };
                const recF = (o) => Object.assign({ card: { id: 693134, title: 'Дюна: Часть вторая', release_date: '2024-02-27' }, s: 0, e: 0, pos: 3000, dur: 9000, at: 1000, done: false, src: 'z01', voice: 'Дубляж', q: '1080p' }, o || {});
                const mkF = (recs, tl, later) => {
                    const plays = [], pressed = [];
                    const x = mkStream({ net, store: { bs_home_style: 'stream' }, lampa: { Controller: Rc.C }, cont: { _load: () => recs, _lampaView: () => tl || null, _pickLater: (r, v) => later || (r && r.pos > 0 ? 'ours' : v ? 'lampa' : ''), plan: () => { throw new Error('plan — только сериалам'); } } });
                    x.ctx.BSSources = { playOn: (b, m, key) => { plays.push([m.id, key]); return x.playOk !== false; }, nameOf: k => (k === 'z01' ? 'Z01' : k), sourcesInfo: () => [{ key: 'z01', name: 'Z01', on: true, loaded: true }, { key: 'showy', name: 'Showy', on: true, loaded: true }] };
                    x.tick(); x.Y.start(); x.flush();
                    const f = mkFull(x); x.body.appendChild(f.body);
                    f.watchB.h = f.watchB.h || {}; x.$(f.watchB).on('hover:enter', () => pressed.push('bs-watch'));
                    x.ctx.Lampa.Activity.active = () => ({ component: 'full', activity: { render: () => x.$(f.body) } });
                    x.M._onFull({ type: 'complite', body: x.$(f.body), data: { movie: film } });
                    return { x, f, plays, pressed, btn: f.btns.querySelector('.bs-sf-play'), box: f.body.querySelector('.bs-sf__play') };
                };
                const P = (recs, tl, later) => mkF(recs, tl, later).x.M._planOf(film);
                const p1 = P([recF()]), p2 = P([recF({ done: true })]), p3 = P([]), p4 = P([recF({ card: { id: 693134, name: 'Сериал с тем же номером', first_air_date: '2020-01-01' } })]);
                const p5 = P([recF()], { time: 8800, percent: 97, duration: 9000, updated: 5000 }, 'lampa'), p6 = P([], { time: 1200, percent: 20, duration: 6000, updated: 5 }), p7 = P([recF({ pos: 8900 })]);
                t('фильм: начат и не досмотрен — план «продолжить» (доля, остаток, источник из памяти)', p1.mode === 'cont' && p1.pct === 33 && p1.left === 6000 && p1.src === 'z01' && p1.voice === 'Дубляж');
                t('фильм: досмотрен, не начат, запись сериала с тем же номером, почти до конца — «смотреть»', p2.mode === 'new' && p3.mode === 'new' && p4.mode === 'new' && p7.mode === 'new');
                t('фильм: таймлайн Lampa свежее — досмотрен там: «смотреть»; записи нет, а таймлайн есть — «продолжить» с его места', p5.mode === 'new' && p6.mode === 'cont' && p6.pct === 20 && p6.left === 4800);
                const a = mkF([recF()]), txt = e => (e ? e.textContent.replace(/\s+/g, ' ').trim() : '');
                const bar = a.box && a.box.querySelector('.bs-sf__bar'), chipF = a.box && a.box.querySelector('.bs-sf__chip');
                t('фильм, карточка: главная кнопка «Продолжить» с остатком («осталось 1 ч 40 мин»), полоса просмотра 33%', !!a.btn && /^Продолжить\s*осталось 1 ч 40 мин$/.test(txt(a.btn)) && !!bar && !/(^| )hide( |$)/.test(bar.className) && /33%/.test(bar.firstChild.style.width || ''));
                t('фильм, карточка: под кнопкой строка источника (как у сериала) — «Z01 · Дубляж · 1080p ▾»; «Смотреть» Sunic Apps и «Источник и озвучка» спрятаны (класс bs-sf--play)',
                    !!chipF && /^Z01 · Дубляж · 1080p ▾$/.test(txt(chipF)) && /(^| )bs-sf--play( |$)/.test(a.f.body.className) &&
                    /body\.bs-stream \.bs-sf\.bs-sf--play \.full-start-new__buttons>\.bs-watch,[^{]*\.bs-sf--play \.full-start-new__buttons>\.button--play\{display:none!important\}/.test(a.x.M._css()));
                t('фильм, карточка: «Хронология» — после главной кнопки, не перед ней', /\.bs-sf--play \.full-start-new__buttons>\.bs-chrono-btn\{[^}]*order:1\}/.test(a.x.M._css()));
                a.x.$(a.btn).trigger('hover:enter'); a.x.flush();
                t('фильм, карточка: ОК на «Продолжить» — включаем через источник, где смотрели (тот же путь, что у сериала: BSSources.playOn)', a.plays.length === 1 && a.plays[0][0] === 693134 && a.plays[0][1] === 'z01' && a.pressed.length === 0);
                const n = mkF([]);
                t('фильм, карточка: не начат — «Смотреть», без полосы, строка источника «Источник: автоматически»', !!n.btn && txt(n.btn) === 'Смотреть' && /(^| )hide( |$)/.test(n.box.querySelector('.bs-sf__bar').className) && /автоматически/.test(txt(n.box.querySelector('.bs-sf__chip'))));
                n.x.playOk = false; n.x.$(n.btn).trigger('hover:enter'); n.x.flush();
                t('фильм, карточка: источники не включились — прежняя «Смотреть» Sunic Apps (как было до своей кнопки), а не экран серий', n.plays.length >= 1 && n.pressed.length === 1);
                // экран «Источник» для фильма: без «сезон, серия», выбор помнится для фильма
                const pushes = []; a.x.ctx.Lampa.Activity.push = o => pushes.push(o);
                a.x.$(chipF).trigger('hover:enter');
                const so = pushes.slice(-1)[0] || {}, scr = so.component ? new a.x.M._Source(so) : null;
                if (scr) scr.create();
                const subF = scr ? txt(scr.render(true).querySelector('.bs-se__sub')) : '';
                t('фильм, «Источник»: строка источника открывает экран «Источник»; в подзаголовке нет сезона и серии, «для этого фильма»', so.component === 'bs_stream_source' && so.card === film && /Дюна: Часть вторая/.test(subF) && !/сезон|серия|сериала/.test(subF) && /для этого фильма/.test(subF));
            }
            {   // владелец 2026-12-04: вкладки сервисов — «логотип сливается с фоном, кнопки пересмотри»
                const lum = h => { const c = [1, 3, 5].map(k => parseInt(h.substr(k, 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4))); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
                const cr = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
                const z = mkStream({ net, store: { bs_home_style: 'stream', bs_svc_mine: '["netflix","amazon"]' } }); z.tick(); z.Y.start(); z.flush();
                const cssS = z.M._css(), ruleS = sel => { const k = cssS.indexOf('\n' + sel + '{'); return k < 0 ? '' : cssS.slice(k + 1, cssS.indexOf('}', k) + 1); };
                const shade = ruleS('.bs-sh__shade'), stops = (/linear-gradient\(90deg,([^;]+)\)\}?$/.exec(shade.replace(/;?\}$/, '')) || ['', ''])[1].match(/rgba\(11,19,38,[\d.]+\) \d+%/g) || [];
                const at = pc => { let a = 1, p0 = 0; for (const st of stops) { const m = /,([\d.]+)\) (\d+)%/.exec(st), a1 = +m[1], p1 = +m[2]; if (pc <= p1) return a + (a1 - a) * (pc - p0) / (p1 - p0 || 1); a = a1; p0 = p1; } return a; };
                t('сервисы: тень слева под текстом афиши — «ночь» не слабее .9 до 30% ширины кадра (логотип и строки не сливаются с кадром), к 70% — прозрачно',
                    stops.length >= 3 && at(15) >= .9 && at(30) >= .9 && at(34) >= .8 && at(70) === 0);
                t('сервисы: логотип названия (афиша и карточка) — тёмный контур (drop-shadow, без перехода); на слабом ТВ — без фильтра',
                    /\n\.bs-sh__logoimg,body\.bs-stream \.bs-sf \.full-start-new__title img\{-webkit-filter:drop-shadow\(0 0 \.25em rgba\(11,19,38,\.9\)\);filter:drop-shadow\(0 0 \.25em rgba\(11,19,38,\.9\)\)\}/.test(cssS) &&
                    /\nbody\.bs-stream-lite \.bs-sh__logoimg,body\.bs-stream-lite \.bs-sf \.full-start-new__title img\{-webkit-filter:none;filter:none\}/.test(cssS) && !/transition:[^;}]*filter/.test(cssS));
                t('сервисы: тень сверху под вкладками — «ночь» не слабее .8 на высоту двух рядов вкладок; в «Новое и популярное» (вкладок нет) её нет',
                    /\n\.bs-sh__shade:before\{content:"";position:absolute;left:0;right:0;top:0;height:3\d%;[^}]*linear-gradient\(180deg,rgba\(11,19,38,\.8[0-9]*\) 0%,rgba\(11,19,38,\.8[0-9]*\) 5\d%,rgba\(11,19,38,0\) 100%\)/.test(cssS) &&
                    /\n\.bs-sh--np \.bs-sh__shade:before\{display:none\}/.test(cssS));
                const btn = ruleS('.bs-sh__btn'), tab = ruleS('.bs-tab'), on = ruleS('.bs-tab--on'), add = ruleS('.bs-tab--add');
                const edge = /box-shadow:inset 0 0 0 \.(0[6-9]|1)em rgba\(243,245,250,\.(3[5-9]|[4-6]\d?)\)/;
                t('сервисы: кнопки афиши без фокуса — сплошной «вечер» без обводки (владелец 2026-12-04); «Смотреть» — синяя (у сервиса — его плитка), значки круглые с подписью ≥ 1.2em',
                    /background:#26345A[;}]/.test(btn) && !edge.test(btn) && /background:#2B4A8F/.test(ruleS('.bs-sh__btn--main')) && /width:2\.95em;padding:0/.test(ruleS('.bs-sh__btn.bs-sh__btn--ic')) && /font-size:1\.22em/.test(ruleS('.bs-sh__ibl')));
                t('сервисы: «сегменты» (владелец 2026-12-04) — вкладки без фокуса прозрачные, подпись светлая; сервисы и «Сериалы · Фильмы» — тёмные капсулы без обводки; «Сериалы · Фильмы» — строкой ниже (владелец 2026-12-05)',
                    /background:transparent[;}]/.test(tab) && !edge.test(tab) && /color:#A9B3CB/.test(tab) && !/background:/.test(add) &&
                    /\.bs-tabs__row,\.bs-tabs__sub\{display:inline-block;[^}]*background:#17213D\}/.test(cssS) && !/\.bs-tabs__row,\.bs-tabs__sub\{[^}]*box-shadow/.test(cssS) && /\.bs-tabs__sub\{margin-top:\.35em\}/.test(cssS) && !/\.bs-tabs__sub\{margin-left/.test(cssS));
                const onBg = (/background:(#[0-9A-F]{6})/.exec(on) || [])[1] || '#000000';
                t('сервисы: выбранная вкладка без фокуса — закрашена (прочие прозрачные), белый жирный текст, без черты снизу (владелец 2026-12-04); в фокусе — белая заливка',
                    onBg !== '#26345A' && cr('#F3F5FA', onBg) >= 4.5 && /color:#F3F5FA/.test(on) && /font-weight:800/.test(on) &&
                    !/\n\.bs-tab--on:after\{/.test(cssS) &&
                    !/\.bs-tab--sub\.bs-tab--on\{background:rgba/.test(cssS));
                const V = z.M._svc, all = V.list.concat(V.colls), pills = all.map(v => [v.id, z.M._svcPill(v)]);
                t('сервисы: плашка сервиса в афише — цвет плитки сервиса, белый текст читается (контраст ≥ 4.5 у всех ' + all.length + ')',
                    all.length >= 15 && pills.every(x => /^#[0-9A-F]{6}$/i.test(x[1]) && cr('#F3F5FA', x[1]) >= 4.5) && z.M._svcPill(V.list[0]).toUpperCase() === V.list[0].tile.toUpperCase());
                t('сервисы: плашка — в строке сведений (отдельной цветной строки над логотипом нет), не мельче 28 px, строка сведений — одна (хвост в «…»); со значком «ТОП 10» описание — 2 строки (текст не наезжает на «Сериалы · Фильмы»)',
                    /\n\.bs-sh__svc\{display:inline-block;[^}]*color:#F3F5FA;[^}]*text-shadow:none/.test(cssS) && !/\.bs-sh__tag\{/.test(cssS) && /\n\.bs-sh__meta\{[^}]*font-size:1\.25em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis\}/.test(cssS) &&
                    /\n\.bs-sh--svc \.bs-sh__badge:not\(\.hide\)~\.bs-sh__descr\{-webkit-line-clamp:2\}/.test(cssS));
                const html = z.document.createElement('div'), sc = z.document.createElement('div'); sc.className = 'scroll'; html.appendChild(sc);
                const cp = { html, object: { source: 'bs_stream_svc', bs_svc: 'amazon', bs_svc_kind: 'tv' }, scroll: { minus() {}, render: () => sc }, mods: [], use(m) { this.mods.push(m); }, items: [], active: 0 };
                z.M._onActivity({ type: 'init', component: 'main', object: { source: 'bs_stream_svc', bs_svc: 'amazon', bs_svc_kind: 'tv', activity: { component: cp } } });
                const md = cp.mods[0];
                if (md) { md.onCreate.call(cp); z.flush(); if (md.onBuild) md.onBuild.call(cp, [{ title: 'Топ', results: [{ id: 84773, name: 'Кольца власти', first_air_date: '2022-09-01', vote_average: 7.2, backdrop_path: '/b.jpg', overview: 'Описание' }] }]); z.flush(); }
                const meta = html.querySelector('.bs-sh__meta'), pill = meta && meta.querySelector('.bs-sh__svc');
                t('сервисы: афиша Prime Video — плашка «Prime Video» первой в строке сведений (после названия при логотипе, его рамка — цвет сервиса), фон — цвет плитки, кромка — цвет сервиса; «Сериал» / «Фильм» — в сведениях один раз',
                    !!html.querySelector('.bs-sh--svc, .bs-sh.bs-sh--svc') || /bs-sh--svc/.test(html.className) ? (!!pill && meta.firstChild.className === 'bs-sh__mname' && /2BB2F0/i.test(meta.firstChild.style.borderColor || '') && meta.children[1] === pill && pill.textContent === 'Prime Video' && /0B4566/i.test(pill.style.backgroundColor || '') && /2BB2F0/i.test(pill.style.borderColor || '') &&
                    !html.querySelector('.bs-sh__tag') && (meta.children.slice(1).map(e => e.textContent).join(' ').match(/Сериал|Фильм/g) || []).length === 1) : false);
                const tabsS = html.querySelectorAll('.bs-tab').map(e => e.textContent + (/(^| )bs-tab--on( |$)/.test(e.className) ? '*' : ''));
                t('сервисы: вкладки — «Всё · Netflix · Prime Video* · ＋ Мои сервисы», ниже «Сериалы* · Фильмы»', tabsS.join('|') === 'Всё|Netflix|Prime Video*|＋ Мои сервисы|Сериалы*|Фильмы');
            }
            dots.className = dots.className.replace(' focus', ''); chip.className += ' focus'; ctrlC.down();
            t('карточка C: «вниз» со строки источника — как в ядре (в «Похожее»)', Rc.focus.length === 1 && coreDown === 1);
            chip.className = 'bs-sf__chip selector'; chip.offsetWidth = 0; b1.className += ' focus'; ctrlC.down();
            t('карточка C: строки источника нет (спрятана) — «вниз» с кнопок как в ядре', Rc.focus.length === 1 && coreDown === 2);
        }
        {   // тестер 2.4.22 (B1): «Продолжить просмотр» → ОК на сериале → источник → Назад: ядро ставит фокус на свою спрятанную кнопку
            const Rb = { focus: [] }; Rb.C = { add() {}, toggle() {}, enabled: () => ({ name: 'full_start' }), collectionSet() {}, collectionFocus: el => Rb.focus.push(el), collectionAppend() {}, listener: { follow() {}, remove() {} } };
            const kb = mkStream({ net, store: { bs_home_style: 'stream' }, lampa: { Controller: Rb.C } }); kb.tick(); kb.Y.start(); kb.flush();
            const fb = mkFull(kb), off = el => { el.className = el.className.replace(/(^| )focus( |$)/, ' ').trim(); };
            kb.ctx.Lampa.Activity.active = () => ({ component: 'full', activity: { render: () => kb.$(fb.body) } });
            kb.M._onFull({ type: 'complite', body: kb.$(fb.body), data: { movie: { id: 1396, name: 'Во все тяжкие', first_air_date: '2008-01-20', number_of_seasons: 5 } } });
            const playB = fb.btns.querySelector('.bs-sf-play'), coreB = fb.btns.querySelector('.button--play'), epsB = fb.btns.querySelector('.bs-sf-eps');
            fb.body.querySelectorAll('.focus').forEach(off);
            coreB.className += ' focus'; coreB.offsetWidth = 0; playB.offsetWidth = 300; epsB.offsetWidth = 200;
            let nb = Rb.focus.length; kb.M._onToggle({ name: 'full_start' });
            t('карточка B1: вернулись на карточку, фокус ядра — на спрятанной кнопке: ставим на главную («Продолжить»)', Rb.focus.length === nb + 1 && Rb.focus.slice(-1)[0] === playB);
            off(coreB); epsB.className += ' focus'; nb = Rb.focus.length; kb.M._onToggle({ name: 'full_start' });
            t('карточка B1: фокус ядра на видимой кнопке — не трогаем', Rb.focus.length === nb);
        }
        {   // тестер 2.4.22 (B2): ряд CUB «Shots» на главной ломал афишу («Серия undefined», «Фильм», без кадра)
            const shot = { id: 4420, screen: 'https://video.example/o/4420/s.jpg', season: 1, episode: 4, voice_name: 'Novamedia', card_id: '259909', card_title: 'Декстер: Воскрешение', card_year: '2025', card_type: 'tv',
                card_poster: '/p.jpg', name: 'Серия undefined', img: 'https://video.example/o/4420/s.jpg', card: { id: '259909', type: 'tv', title: 'Декстер: Воскрешение', release_date: '2025', poster_path: '/p.jpg' } };
            const ab = sl.M._about(shot) || {}, am = (ab.meta || []).map(x => x.t).join('|');
            t('афиша B2: карточка «Shots» — название и тип её сериала, год, кадр шота, «1 сезон, 4 серия»', ab.title === 'Декстер: Воскрешение' && ab.tv === true && /2025/.test(am) && /Сериал/.test(am) && !/Фильм/.test(am) &&
                ab.img === shot.screen && /1 сезон, 4 серия/.test(ab.label || '') && !!ab.card && ab.card.id === '259909' && ab.card.name === 'Декстер: Воскрешение');
            const abm = sl.M._about(Object.assign({}, shot, { card_type: 'movie', season: 0, episode: 0 })) || {};
            t('афиша B2: «Shots» фильма — «Фильм», без подписи серии', abm.tv === false && (abm.meta || []).some(x => x.t === 'Фильм') && !/сезон/.test(abm.label || '') && abm.card.title === 'Декстер: Воскрешение');
        }
        {   // тестер 2.4.22 №16: рейтинг на афише 60 %, в карточке 59 % — список TMDB дал 6.007, карточка (свежие данные) 5.94;
            // за один запуск у фильма одно число: то, что человек уже видел
            const rk = mkStream({ net, store: { bs_home_style: 'stream' } }); rk.tick(); rk.Y.start(); rk.flush();
            const el = { id: 1137888, title: 'Человек с мешком', release_date: '2026-11-20', vote_average: 6.007, backdrop_path: '/b.jpg', poster_path: '/p.jpg', overview: 'о' };
            const ab = rk.M._about(el) || {}, hero = (ab.meta || []).map(x => x.t).filter(x => /рейтинг/.test(x))[0];
            const fr = mkFull(rk);
            rk.M._onFull({ type: 'complite', body: rk.$(fr.body), data: { movie: Object.assign({}, el, { vote_average: 5.94, runtime: 111 }) } });
            const m1 = fr.body.querySelector('.bs-sf__match'), inCard = m1 && m1.textContent;
            t('тестер 2.4.22 №16: рейтинг на афише и в карточке одного фильма — одно число (' + hero + ' / ' + inCard + ')', hero === '60% рейтинг' && inCard === hero);
            const fr2 = mkFull(rk);
            rk.M._onFull({ type: 'complite', body: rk.$(fr2.body), data: { movie: { id: 77, title: 'Другой', release_date: '2020-01-01', vote_average: 7.45 } } });
            const m2 = fr2.body.querySelector('.bs-sf__match');
            t('тестер 2.4.22 №16: карточка без афиши — своё число, округление как везде (7.45 → 75 %)', !!m2 && m2.textContent === '75% рейтинг');
        }
        // первый экран и ⓘ
        const fm = mkFull(sl), crew = [{ name: 'Кристофер Нолан', job: 'Director' }, { name: 'Джонатан Нолан', job: 'Writer' }];
        const pers = { cast: [{ id: 1, name: 'Мэттью Макконахи', character: 'Купер', profile_path: '/mm.jpg' }, { id: 2, name: 'Энн Хэтэуэй', profile_path: '/ah.jpg' }], crew };
        const plug = new El('div'); plug.className = 'plugin-row'; fm.body.appendChild(plug);
        sl.M._onFull({ type: 'complite', body: sl.$(fm.body), link: { items: [] }, data: { movie: card(157336, { runtime: 169, budget: 165000000, genres: [{ name: 'фантастика' }], production_countries: [{ iso_3166_1: 'US', name: 'United States of America' }] }), persons: pers } });
        // владелец 2026-12-03: на карточке только «Избранное», «Нравится», «⋯»; «Подробнее» — первым пунктом меню «⋯» (ядро шлёт 'options')
        const opts = [{ title: 'Посоветовать' }];
        sl.M._onFull({ type: 'options', link: { html: sl.$(fm.body) }, options: opts });
        const about = { trigger: () => opts[0].onSelect() };
        // тестер 2.4.22 №17: меню «Избранное» ядра (его кнопка спрятана, на карточке своя «В список») — пунктом «⋯»
        t('лёгкая карточка: нет «В ролях» / «Жанр» и кнопки ⓘ; «Подробнее», «Трейлер», «Избранное» и «Реакции» — первыми в «⋯», пункты ядра после; чужой ряд плагина спрятан',
            !fm.body.querySelector('.bs-sf__more') && !fm.btns.querySelector('.bs-sf-about') && opts.map(o => o.title).join('|') === 'Подробнее|Трейлер|Избранное|Реакции|Посоветовать' &&
            has(plug, 'bs-sf-x') && !!fm.btns.querySelector('.bs-watch'));
        t('лёгкая карточка: до ⓘ окна и фото актёров нет', !modal.opened && !sl.document.body.all().some(e => /bs-sfm/.test(e.className)));
        about.trigger();
        const box = modal.opened && modal.opened.html[0], txt = box ? box.all().map(e => e._t || e.textContent || '').join(' ') : '';
        const ph = box ? box.all().filter(e => has(e, 'bs-sfm__ph')) : [];
        t('лёгкая карточка: ⓘ — окно: описание, сведения (жанр, страна, бюджет, режиссёр, сценарий), актёры с фото', !!box && has(mEl, 'bs-sfm') &&
            /О фильме 157336/.test(txt) && /фантастика/.test(txt) && /США/.test(txt) && /165 000 000/.test(txt) && /Кристофер Нолан/.test(txt) && /Джонатан Нолан/.test(txt) &&
            ph.length === 2 && /w185\/mm\.jpg/.test(ph[0].style.backgroundImage));
        modal.opened.onBack();
        t('лёгкая карточка: Назад — окно закрыто, фото сброшены, пульт на кнопки карточки (фокус вернёт restoreFull на ⓘ)',
            modal.closes === 1 && ph.every(p => !p.style.backgroundImage) && sl.calls.toggles[sl.calls.toggles.length - 1] === 'full_start');
        about.trigger();
        const actor = modal.opened.html[0].all().find(e => has(e, 'bs-sfm__p')), pushes = sl.calls.push.length;
        sl.$(actor).trigger('hover:enter');
        const ap = sl.calls.push[pushes];
        t('лёгкая карточка: ОК на актёре — окно закрыто, страница актёра (как ряд «Актеры» ядра)', modal.closes === 2 && !!ap && ap.component === 'actor' && ap.id === 1);
    }
    fp = mkFull(s);
    s.M._onFull({ type: 'complite', body: s.$(fp.body), data: { movie: { id: 1399, name: 'Игра престолов', first_air_date: '2011-04-17', number_of_seasons: 8, seasons: [] } } });
    t('сериал: «Эпизоды» и «8 сезонов» в строке', !!fp.btns.querySelector('.bs-sf-eps') && /8 сезонов/.test(fp.body.querySelector('.bs-sf__meta').textContent));
    s.$(fp.btns.querySelector('.bs-sf-eps')).trigger('hover:enter');
    t('сериал: «Эпизоды» открывают свой экран с карточкой', s.calls.push.slice(-1)[0].component === 'bs_stream_episodes' && s.calls.push.slice(-1)[0].card.id === 1399);
    t('сериал: длительность — сезоны по-русски', s.M._runtime({ name: 'x', number_of_seasons: 1 }) === '1 сезон' && s.M._runtime({ name: 'x', number_of_seasons: 3 }) === '3 сезона' &&
        s.M._runtime({ name: 'x', number_of_seasons: 11 }) === '11 сезонов' && s.M._runtime({ title: 'x', runtime: 95 }) === '1 ч 35 мин');
    const off = mkStream({ net }); off.tick(); off.Y.start(); const fo = mkFull(off);
    off.M._onFull({ type: 'complite', body: off.$(fo.body), data: { movie: card(1) } });
    t('карточка: «Стрим» выключен — карточка не тронута', !has(fo.body, 'bs-sf') && !fo.btns.querySelector('.bs-sf-btn'));

    // 8. «Новое и популярное» — главная со своим источником; «Мой список» — закладки Lampa
    s = mkStream({ net, store: { bs_home_style: 'stream' } }); s.tick(); s.Y.start(); s.flush();
    let np = null; s.ctx.Lampa.Api.sources.bs_stream_np.main({}, r => { np = r; }, () => { np = 'err'; });
    t('новое и популярное: «Скоро», «Все смотрят», топ 10 сериалов и фильмов', Array.isArray(np) && np.map(x => x.title).join('|') === 'Скоро|Все смотрят|Топ 10 сериалов сегодня|Топ 10 фильмов сегодня');
    s.M.openList(); s.M.openNp(); s.M.openSearch();
    const pu = s.calls.push.slice(-3);
    t('полоса: «Мой список» — закладки Lampa (favorite/book), «Новое и популярное» — main со своим источником, «Поиск» — свой экран',
        pu[0].component === 'favorite' && pu[0].type === 'book' && pu[1].component === 'main' && pu[1].source === 'bs_stream_np' && pu[2].component === 'bs_stream_search');

    // 9. После проверки тестировщика (2026-12-02): пульт, фокус, заглушки, ряды Lampa 16:9, оформление
    //    Контроллер-«запись»: collectionSet — что было в наборе, collectionFocus — куда фокус (и hover:focus, как Navigator.focus).
    const rec = () => {
        const r = { sets: [], focus: [], toggles: [], adds: {} };
        r.C = { add: (n, c) => { r.adds[n] = c; }, toggle: n => r.toggles.push(n), enabled: () => ({ name: 'content' }),
            collectionSet: html => r.sets.push(html.querySelectorAll('.selector')),
            collectionFocus: (el) => { r.focus.push(el); if (el && el.h) (el.h['hover:focus'] || []).forEach(f => f.call(el)); }, collectionAppend() {},
            listener: { follow() {}, remove() {} } };
        return r;
    };
    // #1 Настройки с полосы → Назад: ядро уходит в шапку (её нет) — закрыть настройки, а не вернуться в них
    s = mkStream({ net, store: { bs_home_style: 'stream' } }); s.tick(); s.Y.start(); s.flush();
    s.M._onActivity({ type: 'start', component: 'main', object: { component: 'main' } });
    s.M._onToggle({ name: 'menu' }); s.M._onToggle({ name: 'settings' });
    let tb = s.calls.toggles.length;
    s.M._onToggle({ name: 'head' }); s.flush();
    t('стрим #1: Назад из настроек (без шапки) — настройки закрыты, фокус на экране, а не снова в настройках', s.calls.toggles.slice(tb).join() === 'content');
    s.M._onToggle({ name: 'settings_component' }); tb = s.calls.toggles.length; s.M._onToggle({ name: 'head' }); s.flush();
    t('стрим #1: Назад из раздела настроек — тоже на экран', s.calls.toggles.slice(tb).join() === 'content');

    // #2, #13, #3 «Эпизоды»: сменили сезон — вправо доходит до его серий; полоса → вправо — тот же сезон без перезагрузки
    const R = rec(), loads = [];
    const epsOf = n => ({ episodes: [1, 2, 3].map(i => ({ episode_number: i, name: 'С' + n + 'Е' + i, overview: '', still_path: i === 2 ? '' : '/s' + n + i + '.jpg', air_date: '2011-01-01' })) });
    let es = mkStream({ net, store: { bs_home_style: 'stream' }, lampa: { Controller: R.C, Api: { img: (p, sz) => 'https://img/' + sz + p, sources: {}, seasons: (c, ns, cb) => { loads.push(ns[0]); cb({ [ns[0]]: epsOf(ns[0]) }); } } } });
    es.tick(); es.Y.start(); es.flush();
    const scr = new es.M._Episodes({ card: { id: 1399, name: 'Игра престолов', seasons: [1, 2, 3].map(n => ({ season_number: n, name: 'Сезон ' + n, episode_count: 3 })) } });
    es.ctx.Lampa.Activity.active = () => ({ component: 'bs_stream_episodes', activity: { component: scr } });
    scr.create(); es.body.appendChild(scr.render(true)); scr.start(); es.flush();
    const seasonsEl = () => scr.render(true).querySelectorAll('.bs-se__season'), epsEl = () => scr.render(true).querySelectorAll('.bs-se__ep');
    R.adds.content.toggle();
    es.$(seasonsEl()[1]).trigger('hover:focus'); es.flush();
    const lastSet = R.sets[R.sets.length - 1].map(x => x.textContent).join('|');
    t('эпизоды #2: сезон 2 загрузился — его серии в наборе пульта (вправо до них доходит)', /С2Е1/.test(lastSet) && !/С1Е1/.test(lastSet) && R.focus.slice(-1)[0] === seasonsEl()[1]);
    // на серию сезона 2, назад на сезоны, вниз на сезон 3 (серии сезона 2 ушли из DOM), в полосу и обратно
    es.$(epsEl()[0]).trigger('hover:focus');
    es.$(seasonsEl()[2]).trigger('hover:focus'); es.flush();
    const l0 = loads.length;
    R.adds.content.toggle();
    t('эпизоды #13: полоса → вправо — фокус на «Сезон 3», сезон не перезагружен', R.focus.slice(-1)[0] === seasonsEl()[2] && loads.length === l0 &&
        has(seasonsEl()[2], 'bs-se__season--on'));
    t('эпизоды #14: серия без кадра — заглушка (класс bs-se__thumb--none), с кадром — без неё',
        has(epsEl()[1].querySelector('.bs-se__thumb'), 'bs-se__thumb--none') && !has(epsEl()[0].querySelector('.bs-se__thumb'), 'bs-se__thumb--none'));
    {   // ревью пульта 2.4.20 (_docs/review-2.4.20/2-remote.md, пп. 2, 3, 4, 5, 7)
        const mkEps = (plan, seasonsApi, nums) => {
            const Rr = rec();
            const x = mkStream({ net, store: { bs_home_style: 'stream' }, lampa: { Controller: Rr.C, Api: { img: (p, sz) => 'https://img/' + sz + p, sources: {}, seasons: seasonsApi || ((c, ns, cb) => cb({ [ns[0]]: epsOf(ns[0]) })) } } });
            x.tick(); x.Y.start(); x.flush();
            if (plan) x.ctx.BSContinue = { plan: () => plan };
            const sc = new x.M._Episodes({ card: { id: 1399, name: 'Игра престолов', seasons: (nums || [1, 2, 3]).map(n => ({ season_number: n, name: n ? 'Сезон ' + n : 'Спецматериалы', episode_count: 3 })) } });
            x.ctx.Lampa.Activity.active = () => ({ component: 'bs_stream_episodes', activity: { component: sc } });
            sc.create(); x.body.appendChild(sc.render(true)); sc.start(); x.flush();
            return { x, sc, R: Rr, se: () => sc.render(true).querySelectorAll('.bs-se__season'), ep: () => sc.render(true).querySelectorAll('.bs-se__ep') };
        };
        const p4 = mkEps({ mode: 'resume', s: 2, e: 3 }); p4.R.adds.content.toggle();
        t('пульт 4: «Все серии» открываются на сезоне и серии плана (2 сезон, 3 серия), фокус на серии',
            has(p4.se()[1], 'bs-se__season--on') && /С2Е3/.test((p4.R.focus.slice(-1)[0] || {}).textContent || '') && p4.ep().length === 3);
        const p4n = mkEps({ mode: 'new', s: 1, e: 1 }); p4n.R.adds.content.toggle();
        t('пульт 4: сериал не начат — 1-й сезон, фокус на сезоне', has(p4n.se()[0], 'bs-se__season--on') && p4n.R.focus.slice(-1)[0] === p4n.se()[0]);
        // 5: ↓ на «Сезон 2» и сразу → (сезон ещё не открыт: ждёт IMG_DELAY; серии придут позже)
        const wait5 = [];
        const p5 = mkEps(null, (c, ns, cb) => { if (ns[0] === 1) cb({ 1: epsOf(1) }); else wait5.push(() => cb({ [ns[0]]: epsOf(ns[0]) })); });
        p5.R.adds.content.toggle();
        p5.R.C.collectionFocus(p5.se()[1]); p5.se()[0].className = p5.se()[0].className.replace(/ ?focus/, ''); p5.se()[1].className += ' focus';
        const f5 = p5.R.focus.length;
        p5.R.adds.content.right();
        const old5 = p5.R.focus.slice(f5).some(el => el && /С1Е/.test(el.textContent || ''));
        wait5.forEach(f => f());                                 // без flush: таймеры в этом стенде не отменяются
        t('пульт 5: ↓ и сразу → — фокус не ставим на серию старого списка; сезон 2 открыт сразу, фокус — на его первую серию',
            !old5 && wait5.length === 1 && has(p5.se()[1], 'bs-se__season--on') && /С2Е1/.test((p5.R.focus.slice(-1)[0] || {}).textContent || ''));
        // 3: двойной ОК
        const St = s.M._state, stopEv = () => { const e = { n: 0, target: s.document.createElement('div'), preventDefault() {}, stopImmediatePropagation() { e.n++; }, stopPropagation() { e.n++; } }; return e; };
        // ревью 2.4.22 (A1, A2): ядро жмёт ОК на отпускании клавиши — «с пульта» = сразу после keyup (метка до setTimeout 0);
        // окно 600 мс — от создания карточки (init), 'start' его не сдвигает; нажатие программой не гасим и внутри окна
        const full3 = type => s.M._onActivity({ type, component: 'full', object: { component: 'full' } });
        const hit = () => { const e = stopEv(); St.headFollow(e); return e.n; };
        s.flush(); full3('init');
        const prog = hit() === 0;                                   // «Смотреть» программой (bsstyle fire) сразу после открытия — проходит
        St.keyUp({ keyCode: 13 });
        const dbl = hit() === 1;                                    // второй ОК с пульта сразу после открытия — гасим
        s.flush();
        const progAfter = hit() === 0;                              // метка снята (setTimeout 0): следующее нажатие программой проходит
        t('пульт 3: второй ОК с пульта в первые 600 мс после открытия карточки не срабатывает; нажатие программой — работает и в эти 600 мс', prog && dbl && progAfter);
        // гонка: ОК нажат до 'start', отпущен после — раньше 'start' сдвигал окно, и такой ОК проходил
        St.fullAt = Date.now() - 300; const at3 = St.fullAt;
        St.keyDown({ keyCode: 13 }); full3('start'); St.keyUp({ keyCode: 13 });
        t('пульт 3: ОК нажат до start карточки, отпущен после — тоже гасим; окно считается от init (start его не сдвигает)', hit() === 1 && St.fullAt === at3);
        s.flush();
        St.fullAt = Date.now() - 700; St.keyUp({ keyCode: 13 });
        t('пульт 3: ОК с пульта позже 600 мс — работает', hit() === 0);
        s.flush();
        St.keyUp({ keyCode: 13 }); full3('init');                   // ОК открыл карточку: он уже сработал — метка снята на init
        t('пульт 3: ОК, открывший карточку, не гасит нажатие программой в том же вызове', hit() === 0);
        St.keyUp({ keyCode: 38 });
        t('пульт 3: отпускание не-ОК (стрелка) меткой не считается', hit() === 0);
        s.flush(); St.fullAt = 0;
        {   // ревью 2.4.22 (A3): цель «на какую серию фокус» привязана к сезону
            const hold = () => { const q = []; return { q, api: (c, ns, cb) => q.push({ n: ns[0], go: eps => cb({ [ns[0]]: eps || epsOf(ns[0]) }) }) }; };
            const txt = el => (el && el.textContent) || '';
            // А: план — сезон 1, серия 3; пока он грузится, человек ушёл на «Сезон 2»
            let w = hold(), a = mkEps({ mode: 'resume', s: 1, e: 3 }, w.api); a.R.adds.content.toggle();
            a.R.C.collectionFocus(a.se()[1]); a.x.flush();
            w.q.filter(r => r.n === 1).forEach(r => r.go()); w.q.filter(r => r.n === 2).forEach(r => r.go());
            t('серии А: ушёл на другой сезон во время загрузки — фокус остаётся на «Сезон 2», не прыгает на серию 3 чужого сезона',
                has(a.se()[1], 'bs-se__season--on') && a.ep().length === 3 && a.R.focus.slice(-1)[0] === a.se()[1] && !a.R.focus.some(el => /С2Е3/.test(txt(el))));
            // Б: «вправо» на пустом сезоне не оставляет цель «первая серия» следующему сезону
            a = mkEps(null, (c, ns, cb) => cb({ [ns[0]]: ns[0] === 2 ? { episodes: [] } : epsOf(ns[0]) })); a.R.adds.content.toggle();
            a.R.C.collectionFocus(a.se()[1]); a.x.flush();
            a.se()[0].className = a.se()[0].className.replace(/ ?focus/, ''); a.se()[1].className += ' focus';
            a.R.adds.content.right();
            a.se()[1].className = a.se()[1].className.replace(/ ?focus/, '');
            a.R.C.collectionFocus(a.se()[2]); a.x.flush();
            t('серии Б: «вправо» на пустом сезоне, потом вниз на «Сезон 3» — фокус на «Сезон 3», а не на его первой серии',
                has(a.se()[2], 'bs-se__season--on') && a.ep().length === 3 && a.R.focus.slice(-1)[0] === a.se()[2] && !a.R.focus.some(el => /С3Е1/.test(txt(el))));
            // В: во время первой загрузки ушёл на «Источник ▾»
            w = hold(); a = mkEps({ mode: 'resume', s: 1, e: 2 }, w.api); a.R.adds.content.toggle();
            const srcB = a.sc.render(true).querySelector('.bs-se__src');
            a.R.C.collectionFocus(srcB);
            w.q.forEach(r => r.go());
            t('серии В: ушёл на «Источник ▾» во время загрузки — фокус остаётся на нём', a.ep().length === 3 && a.R.focus.slice(-1)[0] === srcB && !a.R.focus.some(el => /С1Е2/.test(txt(el))));
            // «вправо» во время загрузки сезона — по-прежнему на первую серию, когда придут
            w = hold(); a = mkEps(null, w.api); a.R.adds.content.toggle();
            a.R.C.collectionFocus(a.se()[0]); a.se()[0].className += ' focus';
            a.R.adds.content.right(); w.q.forEach(r => r.go());
            t('серии: «вправо» на сезоне, пока его серии грузятся, — фокус на первую серию, когда пришли', /С1Е1/.test(txt(a.R.focus.slice(-1)[0])));
            // тестер 2.4.22 №19: «Все серии» → «Сезон 2» → «Источник ▾» — экран «Источник» писал «1 сезон, 1 серия» (план)
            const srcPush = b => { const n = b.x.calls.push.length; const sb = b.sc.render(true).querySelector('.bs-se__src'); (sb.h['hover:enter'] || []).forEach(f => f()); return b.x.calls.push.slice(n).filter(o => o.component === 'bs_stream_source')[0] || {}; };
            a = mkEps({ mode: 'resume', s: 1, e: 3 }); a.R.adds.content.toggle();
            const o0 = srcPush(a);
            a.R.C.collectionFocus(a.se()[1]); (a.se()[1].h['hover:enter'] || []).forEach(f => f()); a.x.flush();
            const o1 = srcPush(a);
            const e3 = [...a.ep()].find(el => el.getAttribute('data-e') === '3'); a.R.C.collectionFocus(e3); a.x.flush();
            const o2 = srcPush(a);
            // тестер 2.4.23 №3: ОК на «Сезон 2», вниз к «Источник ▾» через сезоны 3, 4, 5 (они открываются по фокусу) — 2 сезон, а не 5
            {
                const b = mkEps({ mode: 'new', s: 1, e: 1 }, null, [1, 2, 3, 4, 5]); b.R.adds.content.toggle();
                b.R.C.collectionFocus(b.se()[1]); b.x.flush(); (b.se()[1].h['hover:enter'] || []).forEach(f => f()); b.x.flush();
                [2, 3, 4].forEach(i => { b.R.C.collectionFocus(b.se()[i]); b.x.flush(); });
                const sb = b.sc.render(true).querySelector('.bs-se__src'); b.R.C.collectionFocus(sb); b.x.flush();
                const q = srcPush(b);
                // только прошёл фокусом «Сезон 4» — план (1/1), а не 4
                const c = mkEps({ mode: 'new', s: 1, e: 1 }, null, [1, 2, 3, 4, 5]); c.R.adds.content.toggle();
                c.R.C.collectionFocus(c.se()[3]); c.x.flush();
                const q2 = srcPush(c);
                // «Спецматериалы» (сезон 0): ОК на нём — 0 сезон, 1 серия; фокус на его 2-й серии — 0/2
                const d = mkEps({ mode: 'new', s: 1, e: 1 }, null, [0]); d.R.adds.content.toggle();
                (d.se()[0].h['hover:enter'] || []).forEach(f => f()); d.x.flush();
                const q3 = srcPush(d);
                const e2 = [...d.ep()].find(el => el.getAttribute('data-e') === '2'); d.R.C.collectionFocus(e2); d.x.flush();
                const q4 = srcPush(d);
                t('тестер 2.4.23 №3: «Источник ▾» — сезон, выбранный ОК (2), а не тот, через который прошёл фокус (5); только фокус — план; «Спецматериалы» — 0 (' +
                    [q, q2, q3, q4].map(o => o.bs_s + '/' + o.bs_e).join(' ') + ')', q.bs_s === 2 && q.bs_e === 1 && q2.bs_s === 1 && q2.bs_e === 1 && q3.bs_s === 0 && q3.bs_e === 1 && q4.bs_s === 0 && q4.bs_e === 2);
            }
            t('тестер 2.4.22 №19: «Источник ▾» — сезон плана, пока его не меняли (1/3); ОК на «Сезон 2» — 2 сезон, 1 серия; фокус был на 3-й серии 2 сезона — 2/3 (' +
                [o0, o1, o2].map(o => o.bs_s + '/' + o.bs_e).join(' ') + ')', o0.bs_s === 1 && o0.bs_e === 3 && o1.bs_s === 2 && o1.bs_e === 1 && o2.bs_s === 2 && o2.bs_e === 3);
        }
        {   // ревью 2.4.22 (A4): снимок прежней главной при смене вкладки не висит над пустой вкладкой
            const g = s.M._ghostReady || (() => null), src4 = fs.readFileSync(path.join(SRC, 'bsstream.js'), 'utf8');
            t('снимок вкладки: есть карточки и кадр — убираем; кадра нет — ждём до 1,5 с', g({ home: true, cards: true, art: true }, 200) && !g({ home: true, cards: true }, 200) && g({ home: true, cards: true }, 1500));
            t('снимок вкладки: вкладка пуста или не загрузилась (панель с текстом, крутилки нет) — убираем сразу, не через 3 с', g({ home: true, told: true }, 200) === true);
            t('снимок вкладки: ещё грузится или ряды уже строятся — ждём', g({ home: true, told: true, loading: true }, 200) === false && g({ home: true, told: true, rows: true }, 200) === false && g({ home: true }, 200) === false);
            t('снимок вкладки: главная в виде Lampa (не оформилась), крутилки нет — убираем', g({ home: false }, 200) === true && g({ home: false, loading: true }, 200) === false);
            t('снимок вкладки: «Стрим» выключили — снимок убирается сразу (disable → tabGhostDrop(true))', /function disable\(\) \{[\s\S]{0,2600}tabGhostDrop\(true\)/.test(src4));
            t('главная закрыта — узлы отпущены (h.root, h.scrollEl)', /h\.root = h\.scrollEl = null/.test(src4));
            t('поиск: выбранная вкладка — с плашкой «вечер», прочие — без плашки', /\.bs-ss__tab\{[^}]*background:transparent\}/.test(s.M._css()) && /\.bs-ss__tab--on\{[^}]*background:#26345A\}/.test(s.M._css()));
        }
        // 2: «вниз» у последнего построенного ряда — достроить ряд / попросить порцию
        const em = [], hm = s.M._homeModule({ html: s.document.createElement('div'), scroll: { minus() {}, render: () => s.document.createElement('div') }, object: {} }, 'np');
        const row = () => ({ render: () => ({}), toggle() {} });
        const c2 = { items: [row(), row(), row()], active: 2, loaded: [[1]], scroll: { update(r) { em.push('update'); } }, emit(n) { em.push(n); if (n === 'pushLoaded') { this.loaded.shift(); this.items.push(row()); } } };
        t('пульт 2: у главной «Стрима» есть свой onDown', typeof hm.onDown === 'function');
        if (hm.onDown) hm.onDown.call(c2);
        t('пульт 2: «вниз» на последнем построенном ряду — готовый ряд строится сразу, прокрутка — по ряду в фокусе', em.join() === 'pushLoaded,update' && c2.items.length === 4);
        em.length = 0; c2.active = 3; if (hm.onDown) hm.onDown.call(c2);
        t('пульт 2: готовых рядов нет — просим у ядра следующую порцию (loadNext)', em.join() === 'loadNext');
        em.length = 0; c2.active = 0; if (hm.onDown) hm.onDown.call(c2);
        t('пульт 2: ниже фокуса есть два ряда — ничего лишнего не строим', em.length === 0);
        // ревью 2.4.22 (A5): кнопка зажата — ряд строится не внутри нажатия, а в следующем кадре, один на кадр
        s.flush(); em.length = 0; c2.loaded = [[1], [1]]; c2.active = c2.items.length - 1; St.keyRep = true;
        if (hm.onDown) { hm.onDown.call(c2); hm.onDown.call(c2); }
        const inKey = em.length;
        s.flush1();
        t('пульт 2: «вниз» зажат — внутри нажатия ряд не строится; в следующем кадре — один ряд (не по ряду на каждый повтор)', inKey === 0 && em.join() === 'pushLoaded,update');
        St.keyRep = false; em.length = 0;
        // 7: зажатое «влево» не открывает полосу
        const css7 = fs.readFileSync(path.join(SRC, 'bsstream.js'), 'utf8');
        t('пульт 7: «влево» у афиши и вкладок не открывает полосу, пока кнопка зажата (S.keyRep)', (css7.match(/!S\.keyRep\) C\.toggle\('menu'\)/g) || []).length === 2 && /firstInRow\(\) && e\)/.test(css7));
        {   // ревью 2.4.22 (A7): зажатое «влево» гасим у первой карточки ряда, только когда пульт у рядов
            let ctl = 'items_line';
            const R7 = rec(); R7.C.enabled = () => ({ name: ctl });
            const k = mkStream({ net, store: { bs_home_style: 'stream' }, qs: true, lampa: { Controller: R7.C } }); k.tick(); k.Y.start(); k.flush();
            const mk = (c, p) => { const e = k.document.createElement('div'); e.className = c; p.appendChild(e); return e; };
            mk('card selector focus', mk('items-line', mk('bs-sh', mk('activity--active', k.body))));
            const left = () => { let n = 0; k.M._state.keyDown({ keyCode: 37, repeat: true, preventDefault() { n++; }, stopImmediatePropagation() {} }); return n; };
            const atRow = left(); ctl = 'content'; const atContent = left(); ctl = 'menu'; const atMenu = left(); ctl = 'settings_component'; const atSet = left();
            t('пульт 7: зажатое «влево» у первой карточки ряда гасим (пульт у ряда или экрана); в полосе и настройках — не трогаем', atRow === 1 && atContent === 1 && atMenu === 0 && atSet === 0);
        }
        {   // тестер 2.4.22 (C): полоса — прокрутка всего меню не остаётся после «Ещё» → раздел → Назад; «Назад» в полосе закрывает её
            let ctl = 'menu', coreBack = 0;
            const menuCtl = { back() { coreBack++; } };
            const R8 = rec(); R8.C.enabled = () => ({ name: ctl, controller: ctl === 'menu' ? menuCtl : {} });
            const k = mkStream({ net, store: { bs_home_style: 'stream' }, qs: true, lampa: { Controller: R8.C } }); k.tick(); k.Y.start(); k.flush();
            const mk = (c, p) => { const e = k.document.createElement('div'); e.className = c; p.appendChild(e); return e; };
            const sb = mk('scroll__body', mk('scroll', mk('wrap__left', k.body)));
            sb.style.transform = 'translate3d(0px, -315px, 0px)'; sb.style.webkitTransform = 'translate3d(0px, -315px, 0px)';
            k.body.className += ' bs-stream-rail bs-stream-all';
            k.M._onToggle({ name: 'menu' });
            const kept = sb.style.transform;
            ctl = 'content'; k.M._onToggle({ name: 'content' });
            t('полоса C: всё меню («Ещё») свернули — прокрутка полосы сброшена (значки не уезжают за верх экрана); пока открыто — не трогаем',
                /-315px/.test(kept) && !/bs-stream-all/.test(k.body.className) && !/-315/.test(sb.style.transform) && !/-315/.test(sb.style.webkitTransform));
            ctl = 'menu'; k.M._onToggle({ name: 'menu' });
            const n8 = R8.toggles.length; menuCtl.back();
            t('полоса C: «Назад» в открытой полосе — закрыть полосу (пульт на экран), а не шаг назад по истории', coreBack === 0 && R8.toggles.length === n8 + 1 && R8.toggles.slice(-1)[0] === 'content');
            k.$(k.body).removeClass('bs-stream-rail'); menuCtl.back();
            t('полоса C: без полосы «Стрима» (телефон) «Назад» в меню — как в ядре', coreBack === 1);
            const cssR = k.M._css(), gr = /body\.bs-stream\.menu--open \.wrap__left:before\{[^}]*\}/.exec(cssR);
            t('полоса C: под подписями открытой полосы — плотный фон (не меньше .97 до 40% ширины слоя): текст афиши не просвечивает', !!gr && /rgba\(11,19,38,\.9[789]\) 4\d%/.test(gr[0]));
        }
    }

    // #11, #12 Карточка: «Трейлер» / «Эпизоды» → Назад — фокус на ту же кнопку (ядро помнит только свои кнопки)
    const R2 = rec();
    s = mkStream({ net, store: { bs_home_style: 'stream' }, lampa: { Controller: R2.C } }); s.tick(); s.Y.start(); s.flush();
    fp = mkFull(s);
    s.ctx.Lampa.Activity.active = () => ({ component: 'full', activity: { render: () => s.$(fp.body) } });
    s.M._onFull({ type: 'complite', body: s.$(fp.body), data: { movie: { id: 1399, name: 'Игра престолов', first_air_date: '2011-04-17', number_of_seasons: 8 } } });
    const epsBtn = fp.btns.querySelector('.bs-sf-eps'), trBtn = fp.btns.querySelector('.bs-sf-trailer');
    s.$(epsBtn).trigger('hover:enter');
    s.M._onToggle({ name: 'full_start' });
    t('карточка #12: «Эпизоды» → Назад — фокус на «Эпизоды»', R2.focus.slice(-1)[0] === epsBtn);
    // тестер 2026-12-03: чип источника («Z01 · LostFilm · 1080p ▾») → «Источник» → Назад — фокус возвращался на «Продолжить»
    {
        const chipEl = fp.body.querySelector('.bs-sf__chip');
        if (chipEl) { s.$(chipEl).trigger('hover:enter'); s.M._onToggle({ name: 'full_start' }); }
        t('карточка: чип источника → «Источник» → Назад — фокус на чипе (как у «Все серии»)', !!chipEl && R2.focus.slice(-1)[0] === chipEl);
    }
    // задача 17: у сериала «Трейлер» — в меню «⋯», не кнопкой (ряд выходил шире ~60% экрана); у фильма — кнопкой (тест ниже)
    t('карточка #11: у сериала «Трейлер» не кнопкой, а пунктом меню «⋯»', !trBtn && typeof fp.btns.bsTrailer === 'function');
    const nf = R2.focus.length; s.M._onToggle({ name: 'full_start' });
    t('карточка: возврат один раз — следующий раз фокус ведёт ядро', R2.focus.length === nf);
    s.$(fp.btns.querySelector('.bs-sf-like')).trigger('hover:enter'); s.M._onToggle({ name: 'menu' }); s.M._onToggle({ name: 'full_start' });
    t('карточка: «Нравится» экрана не открывает — из полосы обратно фокус ведёт ядро (не на «Нравится»)', R2.focus.length === nf);

    // #7, #9, #17 Главная: заглушка с названием; «10» на своей карточке; ряды Lampa (module ряда) — кадры 16:9
    s = mkStream({ net, store: { bs_home_style: 'stream' } }); s.tick(); s.Y.start(); s.flush();
    const comp9 = mkComp(); s.M._onActivity({ type: 'init', component: 'main', object: { activity: { component: comp9 } } }); comp9.mods[0].onCreate.call(comp9); s.flush();
    const tl = mkLine(), td = { title: 'Топ 10 фильмов сегодня', results: [], bs_mark: 'top' };
    s.M._top10('movie', r => { td.results = r; }); comp9.mods[0].onInstance(tl, td);
    const tc = td.results.map(() => mkCard()); td.results.forEach((el, i) => tl.mods[0].onAppend(tc[i], el));
    t('топ 10 #7: в карточке заглушка с названием (видна, если постер не загрузился)', tc.every((x, i) => { const p = x.v.querySelector('.bs-ph'); return p && p.textContent === td.results[i].title; }));
    t('топ 10 #9: у десятой карточки свой класс — место под «10»', has(tc[9].r, 'bs-st-card--10') && !has(tc[8].r, 'bs-st-card--10'));
    const ml = mkLine(), md = { title: 'Огонь!', params: { module: 5 }, results: many(600, 6) };
    comp9.mods[0].onInstance(ml, md);
    t('ряды #17: ряд Lampa со своим module («Огонь!», «Топ 100», подборки) — тоже кадры 16:9', ((md.results[0].params || {}).style || {}).name === 'wide');
    t('ряды #17: для стилей bsstyle такой ряд по-прежнему не трогаем', s.Y._widen({ params: { module: 5 }, results: many(700, 6) }) === false);
    const sh = mkLine(), sd = { title: 'Shots', params: { module: 5 }, results: many(800, 6).map(c => Object.assign(c, { params: { createInstance() {} } })) };
    comp9.mods[0].onInstance(sh, sd);
    t('ряды #17: ряд со своими карточками (createInstance, Shots) — как в Lampa', !sd.results[0].params.style);

    // #4, #16, #15 Поиск: клавиатура и результаты — пульт без мёртвых мест
    const R3 = rec();
    s = mkStream({ net, store: { bs_home_style: 'stream' }, lampa: { Controller: R3.C, Search: { open() {} }, Api: { img: (p, sz) => 'https://img/' + sz + p, sources: {}, search: (q, cb) => cb(/щ/.test(q.query) ? {} : { movie: { results: many(900, 6) } }) } } });
    s.tick(); s.Y.start(); s.flush();
    s.ctx.BSDevice = { voice: () => true };
    const ss = new s.M._Search({});
    s.ctx.Lampa.Activity.active = () => ({ component: 'bs_stream_search', activity: { component: ss } });
    ss.create(); s.body.appendChild(ss.render(true)); ss.start(); s.flush();
    const SR = ss.render(true), keysEl = () => SR.querySelectorAll('.bs-ss__keys .bs-ss__key'), wide = () => SR.querySelectorAll('.bs-ss__row .bs-ss__key');
    const at = () => R3.focus.slice(-1)[0], go = (el, k) => { R3.C.collectionFocus(el); R3.adds.content[k](); return at(); };
    const isRes = el => !!el && (has(el, 'bs-ss__tile') || has(el, 'bs-ss__tab'));
    ss._type('щщщъъъ'); s.flush();
    const chip = () => SR.querySelector('.bs-ss__chip');
    // ряды ЙЦУКЕН (12, 11, 11): последние клавиши рядов
    const ends = () => SR.querySelectorAll('.bs-ss__krow').map(r => { const k = r.querySelectorAll('.bs-ss__key'); return k[k.length - 1]; });
    t('клавиатура: ЙЦУКЕН — три ряда как на обычной клавиатуре, «Ё» в нижнем',
        SR.querySelectorAll('.bs-ss__krow').map(r => r.textContent).join('|') === 'йцукенгшщзхъ|фывапролджэ|ячсмитьбюё-');
    // задача 10: чипа «Во всех источниках Lampa» (старый поиск Lampa) больше нет — все источники в самом поиске
    t('поиск #4: ничего не нашли — чипа старого поиска нет, вправо с конца каждого ряда — на выбранную вкладку («Везде»)',
        !chip() && ends().length === 3 && ends().every(k => has(go(k, 'right'), 'bs-ss__tab') && at().getAttribute('data-tab') === 'all'));
    ss._type('\b'); while (ss._query()) { R3.C.collectionFocus(wide()[1]); s.$(wide()[1]).trigger('hover:enter'); }
    ss._type('аркейн'); s.flush();
    t('поиск #16: с результатами — вправо с конца каждого ряда клавиш (и с нижнего ряда, и с голоса) — в результаты',
        ends().every(k => isRes(go(k, 'right'))) && isRes(go(wide()[wide().length - 1], 'right')) && isRes(go(SR.querySelector('.bs-ss__voice'), 'right')));
    const keyOf = c => keysEl().find(k => k.textContent === c);
    t('поиск #16: «ы» вниз — в нижний ряд букв, вверх — в верхний (ближайший столбец)', has(go(keyOf('ы'), 'down').parentNode, 'bs-ss__krow') &&
        go(keyOf('ы'), 'down').parentNode === SR.querySelectorAll('.bs-ss__krow')[2] && go(keyOf('ы'), 'up').parentNode === SR.querySelectorAll('.bs-ss__krow')[0]);
    t('поиск #16: нижний ряд букв вниз — «Пробел/Стереть/Очистить/EN/123», оттуда вниз — голос, с голоса вверх — обратно',
        has(go(keyOf('я'), 'down').parentNode, 'bs-ss__row') && has(go(wide()[0], 'down'), 'bs-ss__voice') && has(go(SR.querySelector('.bs-ss__voice'), 'up').parentNode, 'bs-ss__row'));
    const tiles = SR.querySelectorAll('.bs-ss__tile');
    t('поиск #16: из результатов влево — на клавиатуру, вниз с последнего ряда — никуда, вверх с первого — на вкладку',
        !isRes(go(tiles[0], 'left')) && go(tiles[tiles.length - 1], 'down') === tiles[tiles.length - 1] && has(go(tiles[1], 'up'), 'bs-ss__tab') && !chip());
    const qEl = SR.querySelector('.bs-ss__qt'); qEl.scrollWidth = 959; ss._type('а');
    t('поиск #15: длинный запрос — поле прокручено к концу', qEl.scrollLeft === 959);

    // Оформление (#5, #6, #8, #10, #14, #18–#21): правила в стилях
    const css9 = s.M._css();
    t('карточка #5: кадр на весь экран — под полосой слева и до низа', /\.bs-sf \.full-start__background\{[^}]*left:-5em[^}]*top:0[^}]*height:100%/.test(css9));
    t('карточка #6: затемнение слева и снизу под текстом; «В ролях» светлее (#BCBCBC)', /\.bs-sf:after\{[^}]*linear-gradient\(0deg[^}]*linear-gradient\(90deg/.test(css9) && /\.bs-sf__more\{[^}]*color:#BCBCBC/.test(css9));
    t('карточка #18: кнопки в один ряд (колонка без max-width 54em), описание Lampa «Подробно» не повторяется',
        !/full-start-new__right\{max-width:54em/.test(css9) && /\.bs-sf \.full-descr__text\{display:none\}/.test(css9));
    t('ряды #10 (design2): название широкой карточки — под кадром, не на картинке и не под рейтингом', /\.bs-sh \.card--wide \.card__promo\{top:100%;bottom:auto/.test(css9) && /\.bs-sh \.card--wide \.card__view\{margin-bottom:/.test(css9) && /\.card--wide \.card__promo-title\{[^}]*text-overflow:ellipsis/.test(css9));
    t('ряды #21: ряд обрезан по краю содержимого, а не под значками полосы (прямоугольником overflow, не clip-path — плавность)',
        /\.items-line__body>\.scroll\{[^}]*overflow:hidden[^}]*margin:[^;}]*\.6em/.test(css9) && !/clip-path/.test(css9));
    // QA 2.4.17 C: правило Lampa «body.menu--always.menu--open:not(.light--version) .wrap__left > .scroll{width:15em}» той же силы,
    // что и наше без :not — наше не действовало (полоса 15 em: «Продолжить просмотр» жирным — 116 + 363 px на 1920 — обрезан)
    t('полоса #8: подписи не обрезаны (правило сильнее Lampa, ширина ≥ 22 em), градиент плотный',
        +((css9.match(/body\.bs-stream\.menu--always\.menu--open:not\(\.light--version\) \.wrap__left>\.scroll\{width:([\d.]+)em\}/) || [])[1] || 0) >= 22 &&
        /\.wrap__left:before\{[^}]*rgba\(11,19,38,\.9[0-9]*\) 4\d%/.test(css9));
    t('#19: на экранах без шапки фон Lampa не просвечивает в полосе', /body\.bs-stream-nohead \.background\{opacity:0\}/.test(css9));
    t('#7: адрес битой картинки Lampa не показываем — заглушка', /\.bs-sh \.card__img-broken\{display:none\}/.test(css9) && /\.bs-img-fail \.bs-ph\{display:block\}/.test(css9));
    t('эпизоды #14 (вид D): текущий сезон — плашка; серия в фокусе — вечерний фон, светлая рамка слоем и рост 1.03', /\.bs-se__season--on\{[^}]*background:rgba\(38,52,90,\.8\)/.test(css9) && /\.bs-se__ep\.focus\{background:#26345A\}/.test(css9) &&
        /\.bs-se__ep:before\{[^}]*border:0?\.22em solid #F3F5FA[^}]*opacity:0/.test(css9) && /\.bs-se__ep\.focus\{[^}]*scale\(1\.03\)/.test(css9));
    {   // вид D (владелец 2026-12-03): кнопки — «таблетки», в фокусе белая заливка слоем + рост 1.1, без рамки; карточки — рост 1.1 и
        // светлая рамка; солнце — только прогресс; подпись читается весь переход (цвет — шагом на 30 мс, _docs/review-2.4.20/3-motion.md п. 5)
        const rule = sel => { const i = css9.indexOf('\n' + sel + '{'); return i < 0 ? '' : css9.slice(i + 1, css9.indexOf('}', i) + 1); };
        const btn = rule('body.bs-stream .bs-sf .full-start__button,.bs-sf-btn');
        t('вид D: кнопка карточки — «таблетка», вечер .8 и текст .8, без рамки и тени', /border-radius:1\.5em/.test(btn) && /background:rgba\(38,52,90,\.8\)/.test(btn) && /color:rgba\(243,245,250,\.8\)/.test(btn) && /border:0/.test(btn) && /box-shadow:none/.test(btn));
        t('вид D: кнопка в фокусе — тёмный текст и рост 1.1; белая заливка — слой ::before без тени, проявляется прозрачностью',
            /\.bs-sf-btn\.focus,\.bs-sf__chip\.focus\{color:#0B1326;[^}]*;-webkit-transform:scale\(1\.1\);transform:scale\(1\.1\)\}/.test(css9) &&
            /\.bs-sf-btn:before,\.bs-sf__chip:before\{[^}]*background:#F3F5FA;box-shadow:none;opacity:0;[^}]*transition:opacity \.16s cubic-bezier\(\.2,\.8,\.2,1\)\}/.test(css9));
        t('вид D: подпись читается весь переход — цвет меняется шагом (0 с, без промежуточных кадров): в фокус через 12 мс, из фокуса через 34 мс; рост — transform .16 с',
            /\.bs-sf-btn,\.bs-sf__chip\{position:relative;z-index:0;-webkit-transition:-webkit-transform \.16s cubic-bezier\(\.2,\.8,\.2,1\),color 0s linear \.034s;transition:transform \.16s cubic-bezier\(\.2,\.8,\.2,1\),color 0s linear \.034s\}/.test(css9) &&
            /\.bs-sf-btn\.focus,\.bs-sf__chip\.focus\{color:#0B1326;-webkit-transition:-webkit-transform \.16s cubic-bezier\(\.2,\.8,\.2,1\),color 0s linear \.012s;transition:transform \.16s cubic-bezier\(\.2,\.8,\.2,1\),color 0s linear \.012s;/.test(css9) &&
            ['.bs-sh__btn', '.bs-tab', '.bs-se__season', '.bs-ss__key', '.bs-ss__tab', '.bs-ss__rq'].every(s => css9.indexOf('\n' + s + '{position:relative;z-index:0;-webkit-transition:-webkit-transform .16s cubic-bezier(.2,.8,.2,1),color 0s linear .034s;') >= 0 &&
                css9.indexOf('\n' + s + '.focus{color:#0B1326;-webkit-transition:-webkit-transform .16s cubic-bezier(.2,.8,.2,1),color 0s linear .012s;') >= 0));
        t('вид D: анимация фокуса ядра (прыжок advanced--animation) у кнопок и карточек «Стрима» отключена — не спорит с ростом',
            /body\.bs-stream \.bs-sf \.full-start__button,body\.bs-stream \.menu \.menu__item,\.bs-sh \.card \.card__view,[^{]*\{-webkit-animation:none!important;animation:none!important\}/.test(css9));
        t('вид D: слабый ТВ — без переходов у кнопок, заливок, карточек и рамок', /body\.bs-stream-lite \.bs-sf-btn,[^{]*body\.bs-stream-lite \.bs-sf-btn:before[^{]*\{-webkit-transition:none;transition:none\}/.test(css9) &&
            /body\.bs-stream-lite \.bs-sh \.card \.card__view:after\{-webkit-transition:none;transition:none\}/.test(css9) && /body\.bs-stream-lite \.bs-ss__tile,body\.bs-stream-lite \.bs-ss__tile:before\{/.test(css9));
        t('вид D: круглые кнопки — круг; строка источника, кнопки афиши, вкладки, клавиши, недавние запросы — «таблетки»', /\.bs-sf-btn--round\{[^}]*border-radius:50%/.test(css9) &&
            ['.bs-sf__chip', '.bs-sh__btn', '.bs-tab', '.bs-ss__tab', '.bs-ss__rq'].every(s => /border-radius:1\.5em/.test(rule(s))) && /border-radius:1\.1em/.test(rule('.bs-ss__key')));
        // «Мои сервисы», вариант A (владелец 2026-12-05): «Готово» — белая «таблетка» и без фокуса; в фокусе рост 1.1 и белое кольцо через тёмный зазор
        t('вид D / вариант A: «Готово» в «Мои сервисы» — белая таблетка (скругление = половина высоты), в фокусе рост 1.1 и кольцо .18em (≥ 4 px и при 1280)',
            /border-radius:1\.03em;[^}]*height:|height:2\.059em;[^}]*border-radius:1\.03em;/.test(rule('.bs-svp__done')) && /linear-gradient\(180deg,#FFFFFF,#DCE2EE\)/.test(rule('.bs-svp__done')) &&
            /scale\(1\.1\)/.test(rule('.bs-svp__done.focus')) && /box-shadow:0 0 0 .1em #0B1326,0 0 0 .28em #F3F5FA/.test(rule('.bs-svp__done.focus')));
        t('вид D: карточка главной — скругление 8dp (.7em), рост 1.1, светлая рамка .22em слоем ::after, без свечения',
            /\.bs-sh \.card\.focus \.card__view\{-webkit-transform:scale\(1\.1\);transform:scale\(1\.1\)\}/.test(css9) && /\.bs-sh \.card \.card__view,\.bs-sh \.card \.card__img\{border-radius:\.7em\}/.test(css9) &&
            /\.bs-sh \.card\.hover \.card__view:after\{z-index:2;content:"";position:absolute;left:-0?\.22em;top:-0?\.22em;right:-0?\.22em;bottom:-0?\.22em;border:0?\.22em solid #F3F5FA;[^}]*box-shadow:0 0 0 \.14em rgba\(11,19,38,\.9\);[^}]*opacity:0/.test(css9));
        t('вид D: остатки вида ядра в «Стриме» — карточки, серии на карточке, «Ещё»: светлая рамка с тёмным ободком / белая плашка', /body\.bs-stream \.card\.focus \.card__view:after,body\.bs-stream \.full-episode\.focus:after,body\.bs-stream \.card-episode\.focus \.full-episode:after\{border-color:#F3F5FA;box-shadow:0 0 0 \.14em rgba\(11,19,38,\.9\)\}/.test(css9) &&
            /body\.bs-stream \.card-more\.focus \.card-more__box\{background:#F3F5FA;color:#0B1326\}/.test(css9));
        t('вид D: цвета вне палитры убраны — зелёный «готов», старые рамки #3A4870 (цвет акцента — настройка человека — остаётся)', !/#5BD68A|#1E7A45|#3A4870/i.test(css9));
        t('вид D: плитки («Похожее», поиск) — рост 1.1 и светлая рамка', ['.bs-sf__tile', '.bs-ss__tile'].every(s => /scale\(1\.1\)/.test(rule(s + '.focus')) && /border:0?\.22em solid #F3F5FA/.test(rule(s + ':before'))));
        t('вид D / вариант A: плитки «Мои сервисы» — рост 1.08 и светлая рамка .38em (4 px при 1280, 6 px при 1920)', /scale\(1\.08\)/.test(rule('.bs-svp__t.focus')) && /border:0?\.38em solid #F3F5FA/.test(rule('.bs-svp__t:before')));
        t('вид D: первая карточка / кнопка ряда растёт от левого края', /\.bs-sh \.card:first-child \.card__view\{-webkit-transform-origin:0 0/.test(css9) && /\.bs-sh__btn:first-child\{-webkit-transform-origin:0 50%/.test(css9) && /\.bs-sf__tile:first-child\{-webkit-transform-origin:0 50%/.test(css9));
        const sun = css9.split('\n').filter(l => /#FFB547/i.test(l));
        t('вид D: солнце (#FFB547) — только полосы прогресса', sun.length === 2 && sun.every(l => /^\.bs-sp>div\{|^\.bs-sf__bar>div\{/.test(l)));
        t('вид D: в стилях «Стрима» нет чёрного и серого фона (#000, #111, #141414, #181818, #1A1A1A, #1F1F1F, #222, #262626, #2A2A2A, #333)',
            !/(background(-color)?:|,)\s*#(000|111|141414|181818|1A1A1A|1F1F1F|222|262626|2A2A2A|333|0A0A0A|303030|3A3A3A)\b/i.test(css9) && /body\.bs-stream-cat \.activity--active \.activity__body\{background:#0B1326\}/.test(css9));
        t('вид D: без flex gap, inset и var() (Chromium 47)', !/[{;]gap:|[{;]inset:|var\(/.test(css9));
    }

    // #20 «Мой список» — вид «Стрима»: без шапки Lampa, свой заголовок
    s = mkStream({ net, store: { bs_home_style: 'stream' } }); s.tick(); s.Y.start(); s.flush();
    s.M.openList();
    const lo = s.calls.push.slice(-1)[0];
    s.M._onActivity({ type: 'start', component: 'favorite', object: lo });
    t('«Мой список» #20: без шапки Lampa, класс bs-stream-list, в полосе отмечен', has(s.body, 'bs-stream-nohead') && has(s.body, 'bs-stream-list') && has(li(s, 'bs_stream_list'), 'bs-sn--on'));
    s.M._onActivity({ type: 'start', component: 'favorite', object: { component: 'favorite', type: 'history' } });
    t('«История» из меню Lampa (2.4.19) — без шапки, вид «Стрима» (bs-stream-page), но не «Мой список»', has(s.body, 'bs-stream-nohead') && has(s.body, 'bs-stream-page') && !has(s.body, 'bs-stream-list'));
    s.M._onActivity({ type: 'start', component: 'favorite', object: lo });
    t('снова «Мой список» — класс прочих экранов снят', has(s.body, 'bs-stream-list') && !has(s.body, 'bs-stream-page'));
    // тестировщик 2.4.19 D: пустой «Мой список» в «Стриме» — свой понятный текст вместо «Ваше избранное / Добавляйте в избранное…»
    {
        const mkFav = (o) => { const comp = { mods: [], params: { empty: { router: 'favorites', type: o.type } }, use(m, pos) { if (pos == null) this.mods.push(m); else this.mods.splice(pos, 0, m); } };
            comp.mods.push({ onEmpty() { this.params.empty.title = 'Ваше избранное'; this.params.empty.descr = 'Добавляйте в избранное…'; } });   // Router ядра — первым
            o.activity = { component: comp }; return comp; };
        const runEmpty = comp => comp.mods.forEach(m => m.onEmpty && m.onEmpty.call(comp));
        const lo2 = Object.assign({}, lo), fc = mkFav(lo2);
        s.M._onActivity({ type: 'init', component: 'favorite', object: lo2 }); runEmpty(fc);
        t('тестировщик D: пустой «Мой список» — «Мой список пуст» и подсказка про кнопку «Избранное»',
            fc.params.empty.title === 'Мой список пуст' && fc.params.empty.descr === 'Добавляйте фильмы и сериалы значком закладки на карточке');   // кнопки «Избранное» в «Стриме» нет — есть значок закладки (тестер 2.4.22)
        const ho = { component: 'favorite', type: 'history' }, hc = mkFav(ho);
        s.M._onActivity({ type: 'init', component: 'favorite', object: ho }); runEmpty(hc);
        t('тестировщик D: «История» и прочее ядра — текст ядра не трогаем', hc.params.empty.title === 'Ваше избранное');
    }
    // тестировщик 2.4.19 A: «Расписание» (timetable) и «Мои торренты» (mytorrents) — тоже вид «Стрима», без шапки и серого фона
    const pg = ['timetable', 'mytorrents'].map(c => { s.M._onActivity({ type: 'start', component: c, object: { component: c } }); return has(s.body, 'bs-stream-nohead') && has(s.body, 'bs-stream-page'); });
    t('тестировщик A: timetable и mytorrents — без шапки, класс bs-stream-page', pg.every(Boolean));

    // Проверка тестировщика №2 (2026-12-02)
    // N1 «Продолжить просмотр» с полосы — вид «Стрима»: без шапки, тёмный фон, свой заголовок, заглушка вместо битого постера
    s = mkStream({ net, store: { bs_home_style: 'stream' } });
    const capt = {}; s.document.addEventListener = (n, f, c) => { if (c) capt[n] = f; };
    s.tick(); s.Y.start(); s.flush();
    s.M._onActivity({ type: 'start', component: 'bs_continue', object: { component: 'bs_continue', url: '' } });
    t('N1 «Продолжить просмотр»: без шапки Lampa, вид списка «Стрима», в полосе отмечен',
        has(s.body, 'bs-stream-nohead') && has(s.body, 'bs-stream-list') && has(s.body, 'bs-stream-cont') && has(li(s, 'bs_stream_cont'), 'bs-sn--on'));
    const cssN = s.M._css();
    t('N1 «Продолжить просмотр»: свой заголовок, битый постер Lampa спрятан, заглушка без повтора названия',
        /body\.bs-stream-list\.bs-stream-cont [^{]*:before\{content:"Продолжить просмотр"/.test(cssN) && /body\.bs-stream-list \.card__img-broken\{display:none\}/.test(cssN) &&
        /body\.bs-stream-list \.bs-ph__t\{display:none\}/.test(cssN));
    const nCard = s.document.createElement('div'), nView = s.document.createElement('div'), nImg = s.document.createElement('img'), nTitle = s.document.createElement('div');
    nCard.className = 'card selector'; nView.className = 'card__view'; nImg.className = 'card__img'; nTitle.className = 'card__title'; nTitle.textContent = 'Длинное';
    nCard.appendChild(nView); nView.appendChild(nImg); nCard.appendChild(nTitle); s.body.appendChild(nCard);
    if (capt.error) capt.error({ type: 'error', target: nImg });
    t('N1 постер не загрузился (любой экран «Стрима») — заглушка, а не значок битой картинки', !!capt.error && has(nView, 'bs-img-fail') && !!nView.querySelector('.bs-ph'));
    s.M._onActivity({ type: 'start', component: 'favorite', object: { component: 'favorite', type: 'history' } });
    t('N1 ушли с «Продолжить» — класс снят', !has(s.body, 'bs-stream-cont') && !has(s.body, 'bs-stream-list'));
    s.M.disable();
    t('N1 выключили «Стрим» — слушатель картинок снят', !!s.calls && s.M._state.imgFollow === null);

    // N2, N3 подписи Lampa/Skaz на карточках: «Через 4 дн.» не на рейтинге и названии, «4K» не за краем и не на названии
    t('N2 «Через N дн.» / «Завтра»: у постера — над рейтингом, у кадра 16:9 — вверху справа (не на названии)',
        /\.bs-sh \.card__badge--next-episode\{[^}]*bottom:3\.4em[^}]*left:\.4em[^}]*transform:none/.test(cssN) &&
        /\.bs-sh \.card--wide \.card__badge--next-episode\{[^}]*top:\.45em[^}]*right:\.45em[^}]*bottom:auto/.test(cssN));
    t('N3 «4K» и «TV» — внутри карточки вверху слева, у сериала «4K» правее «TV»',
        /\.bs-sh \.card__quality\{[^}]*left:\.4em[^}]*top:\.45em[^}]*bottom:auto/.test(cssN) && /\.bs-sh \.card__type[^{}]*\{[^}]*left:\.4em[^}]*top:\.45em/.test(cssN) &&
        /\.bs-sh \.card--tv \.card__quality\{[^}]*left:2\.6em/.test(cssN));   // плашки 28 px (тестер 2.4.22): «TV» шире — «4K» от 2.6 своих em
    t('N8 «Мой список»: под карточкой место для рамки фокуса — название не закрыто', /body\.bs-stream-list \.activity--active \.card__title\{[^}]*margin-top:/.test(cssN));

    // N4–N7 Поиск: фокус в результатах при их смене, голос, раскладка цифр, длинный запрос
    const R4 = rec(); let pend = [], noty = [], recog = null;
    s = mkStream({ net, store: { bs_home_style: 'stream' }, lampa: { Controller: R4.C, Search: { open() {} }, Noty: { show: m => noty.push(m) },
        Api: { img: (p, sz) => 'https://img/' + sz + p, sources: {}, search: (q, cb) => pend.push(() => cb({ movie: { results: many(950, 6) } })) } } });
    s.tick(); s.Y.start(); s.flush();
    s.ctx.BSDevice = { voice: () => true };
    s.ctx.SpeechRecognition = function () { recog = this; this.start = () => { this.started = true; }; };
    const s4 = new s.M._Search({});
    s.ctx.Lampa.Activity.active = () => ({ component: 'bs_stream_search', activity: { component: s4 } });
    s4.create(); s.body.appendChild(s4.render(true)); s4.start(); s.flush();
    const S4 = s4.render(true), at4 = () => R4.focus.slice(-1)[0];
    const t4 = S4.querySelectorAll('.bs-ss__tile');
    R4.C.collectionFocus(t4[2]);
    s4._type('дюна'); s.flush1(); pend.splice(0).forEach(f => f()); s.flush();
    t('N4 поиск: перешли в плитки до результатов — после результатов фокус на плитке (не на клавише «а»)', has(at4(), 'bs-ss__tile') && at4() === S4.querySelectorAll('.bs-ss__tile')[2]);
    // задача 10: фокус на вкладке — новый запрос не уводит его с вкладки; пока ищем — прежние плитки на месте
    const tabEl = S4.querySelector('.bs-ss__tab[data-tab="all"]');
    R4.C.collectionFocus(tabEl); s4._type('2'); s.flush1();
    const kept = S4.querySelectorAll('.bs-ss__tile').length;
    pend.splice(0).forEach(f => f()); s.flush();
    t('N4 поиск: фокус на вкладке — остаётся на ней после новых результатов; пока ищем, прежние плитки не пропадают', at4() === tabEl && kept === 6 && !S4.querySelector('.bs-ss__chip'));
    const voiceB = S4.querySelector('.bs-ss__voice'), vText = () => voiceB.querySelector('span').textContent;
    s.$(voiceB).trigger('hover:enter');
    t('N5 голос: слушаем — на кнопке «Говорите…»', !!recog && recog.started && vText() === 'Говорите…');
    recog.onerror({ error: 'no-speech' }); recog.onend();
    t('N5 голос: ничего не услышали — кнопка снова «Сказать голосом» и короткая подсказка', vText() === 'Сказать голосом' && /не расслышали/i.test(noty.slice(-1)[0] || ''));
    s.$(voiceB).trigger('hover:enter'); recog.onerror({ error: 'not-allowed' }); recog.onend();
    t('N5 голос: нет доступа к микрофону — так и сказали', /микрофон/i.test(noty.slice(-1)[0] || '') && vText() === 'Сказать голосом');
    s.$(voiceB).trigger('hover:enter'); recog.stop = () => { recog.stopped = true; }; s.flush(); s.flush();
    t('N5 голос: движок так и не прислал onend — кнопка не застревает на «Говорите…»', recog.stopped === true && vText() === 'Сказать голосом');
    const wide4 = [...S4.querySelectorAll('.bs-ss__row .bs-ss__key')], act4 = n => wide4.find(k => k.getAttribute('data-act') === n), numKey = act4('num'), abcKey = act4('lang');
    const first4 = () => S4.querySelector('.bs-ss__keys .bs-ss__key').textContent;
    s.$(numKey).trigger('hover:enter');
    t('N6 цифры: на клавише раскладки — путь обратно «АБВ», «EN» — на английские', numKey.textContent === 'АБВ' && abcKey.textContent === 'EN' && first4() === '1');
    s.$(numKey).trigger('hover:enter');
    t('N6 цифры → «АБВ»: снова русские буквы (ЙЦУКЕН), клавиша снова «123»', numKey.textContent === '123' && first4() === 'й');
    s.$(abcKey).trigger('hover:enter');
    t('клавиатура «EN»: QWERTY, на клавише — «RU», раскладка запомнилась (bs_stream_kb)', first4() === 'q' && abcKey.textContent === 'RU' && s.store.bs_stream_kb === 'en');
    s.$(numKey).trigger('hover:enter');
    t('N6 с английских в цифры — обратно на английские («ABC»)', numKey.textContent === 'ABC' && abcKey.textContent === 'RU');
    s.$(numKey).trigger('hover:enter');
    t('N6 … и назад — английские буквы', first4() === 'q');
    s4._type('abc'); s.$(act4('clear')).trigger('hover:enter');
    t('клавиатура: «Очистить» стирает весь запрос', s4._query() === '');
    const s5 = new s.M._Search({}); s5.create();
    t('клавиатура: новый поиск открывается в последней раскладке (EN)', s5.render(true).querySelector('.bs-ss__keys .bs-ss__key').textContent === 'q');
    // «Недавние запросы» (как история поиска Lampa — 'search_history', новые в конце): без повторов без учёта регистра, ≤ 10
    {
        const r = mkStream({ net, store: { bs_home_style: 'stream' } }); r.tick(); r.Y.start(); r.flush();
        r.M._recentAdd('Гарри'); r.M._recentAdd('дюна'); r.M._recentAdd('  гарри '); r.M._recentAdd('я');
        t('недавние: новые первыми, «гарри» один раз (регистр не важен), одна буква не запоминается', JSON.stringify(r.M._recentList()) === '["гарри","дюна"]');
        t('недавние: хранятся как история поиска Lampa (search_history, новые в конце)', JSON.parse(r.store.search_history).slice(-1)[0] === 'гарри');
        for (let k = 0; k < 14; k++) r.M._recentAdd('запрос ' + k);
        t('недавние: показываем не больше 10', r.M._recentList().length === 10 && r.M._recentList()[0] === 'запрос 13');
        const sc = new r.M._Search({}); r.ctx.Lampa.Activity.active = () => ({ component: 'bs_stream_search', activity: { component: sc } }); sc.create();
        const shown = sc._recent();
        t('недавние: пустой запрос — список «Недавние запросы» и в конце «Очистить историю»', shown.length === 11 && shown[0] === 'запрос 13' && shown[10] === 'Очистить историю' &&
            /Недавние запросы/.test(sc.render(true).querySelector('.bs-ss__recent').textContent));
        sc._type('ма');
        t('недавние: набираем — список убран', sc._recent().length === 0);
        r.M._recentClear();
        t('недавние: «Очистить историю» — пусто', r.M._recentList().length === 0);
        r.M._recentAdd('гарри');
        r.ctx.Lampa.ParentalControl = { enabled: () => true };
        const sp = new r.M._Search({}); sp.create();
        t('недавние: родительский контроль Lampa включён — не показываем', sp._recent().length === 0);
    }
    // Задача 10: поиск по всем источникам ядра, вкладки «Везде · Фильмы · Сериалы · Турецкие», память вкладки
    {
        const r = mkStream({ net, store: { bs_home_style: 'stream' } }); r.tick(); r.Y.start(); r.flush();
        const M = r.M, mv = (id, o) => Object.assign({ id, title: 'Фильм ' + id, release_date: '2020-01-01', popularity: 10 }, o || {});
        const tv = (id, o) => Object.assign({ id, name: 'Сериал ' + id, first_air_date: '2018-01-01', popularity: 10, poster_path: '/p.jpg' }, o || {});
        const st = M._ssStore();
        M._ssAdd(st, [{ type: 'movie', results: [mv(1, { popularity: 5 }), mv(2, { popularity: 50 })] }, { type: 'tv', results: [tv(3)] },
            { type: 'person', results: [{ id: 9, name: 'Актёр', gender: 2, profile_path: '/a.jpg', known_for_department: 'Acting' }] }], 'TMDB');
        t('поиск/слияние: один ответ — по популярности, актёры (ряд person) — мимо', st.list.map(e => e.c.id).join() === '2,3,1' && st.answered.join() === 'TMDB');
        M._ssAdd(st, [{ type: 'movie', results: [Object.assign(mv(1), { source: 'cub' }), mv(4, { source: 'cub' })] }, { type: 'anime', results: [tv(5, { source: 'cub' })] }], 'CUB');
        t('поиск/слияние: CUB — те же id TMDB не повторяются, новые — в конец; аниме — сериал по карточке',
            st.list.map(e => e.c.id).join() === '2,3,1,4,5' && st.list[4].k === 'tv' && st.answered.join() === 'TMDB,CUB');
        const kp = { title: 'Кинопоиск', onSelect() {} };
        M._ssAdd(st, [{ type: 'movie', results: [{ id: 777, title: 'фильм  2!', release_date: '2020-05-05', source: 'kp' }, { id: 778, title: 'Фильм 2', release_date: '2011-01-01', source: 'kp' },
            { id: 1, title: 'Другое', release_date: '1999-01-01', source: 'kp' }, { id: 779, title: 'Своё', source: 'kp' }, { id: 780, Title: 'Торрент', params: { createInstance() {} } }] }], 'Кинопоиск', kp);
        t('поиск/слияние: другой источник — тот же фильм по названию и году (без регистра и знаков) не повторяется; другой год, свой id 1 и без года — новые',
            st.list.slice(5).map(e => e.c.id).join() === '778,1,779' && st.list[5].s === kp && st.list[5].g === 'kp' && st.answered.join() === 'TMDB,CUB,Кинопоиск');
        // ревью 1: группа — по источнику, а не по полю source карточки; карточки источника не меняем
        const g1 = M._ssStore(), ai1 = { title: 'AI-ассистент', onSelect() {} }, bare = { id: 2, title: 'Без source', release_date: '2001-01-01' }, tm = { id: 5, title: 'TMDB без source', release_date: '2002-01-01' };
        M._ssAdd(g1, [{ type: 'movie', results: [tm] }], 'TMDB', { title: 'TMDB' });
        M._ssAdd(g1, [{ type: 'movie', results: [bare, { id: 5, title: 'Другой 5', release_date: '1990-01-01' }] }], 'AI-ассистент', ai1);
        t('ревью 1: карточка без source от плагина/AI — своя группа «x:источник», а не TMDB (id 5 у AI — не повтор TMDB 5)',
            g1.list.length === 3 && g1.list[1].g === 'x:AI-ассистент' && g1.list[1].sup === 'x' && g1.list[2].c.id === 5 && g1.list[0].g === 'tmdb' && g1.list[0].sup === 'tmdb');
        t('ревью 1: карточки источника не меняются (source не дописан)', !('source' in tm) && !('source' in bare));
        // ревью 3: победитель повтора не зависит от того, кто ответил первым — карточка TMDB встаёт на место чужой
        const d3 = M._ssStore(), kp3 = { title: 'Кинопоиск', onSelect() {} };
        M._ssAdd(d3, [{ type: 'movie', results: [{ id: 901, title: 'Дюна', release_date: '2021-09-01', source: 'kp' }, { id: 902, title: 'Своё КП', release_date: '2020-01-01', source: 'kp' }] }], 'Кинопоиск', kp3);
        const was3 = d3.list[0];
        M._ssAdd(d3, [{ type: 'movie', results: [{ id: 438631, title: 'Дюна', release_date: '2021-09-15' }, mv(3001)] }], 'TMDB', { title: 'TMDB' });
        t('ревью 3: TMDB пришёл позже — его «Дюна» на месте «Дюны» Кинопоиска (та же позиция), без повтора',
            d3.list.map(e => e.c.id).join() === '438631,902,3001' && d3.list[0].g === 'tmdb' && d3.list[0].prev === was3);
        M._ssAdd(d3, [{ type: 'movie', results: [{ id: 903, title: 'Дюна', release_date: '2021-01-01', source: 'kp' }] }], 'Кинопоиск', kp3);
        t('ревью 3: и снова от Кинопоиска — повтор, не добавлен', d3.list.length === 3);
        // тестер 2.4.22 №11: «дюна» → «Сериалы» — «Долгая дорога в дюнах» трижды (ответы TMDB, CUB, KP 2026-12-04, как есть):
        // TMDB tv 96185 без русского названия, CUB tv 285411 с русским (то же оригинальное название и та же дата выхода),
        // KP — свой id, год 1980, но тот же id Кинопоиска, что у карточки CUB
        {
            const q = M._ssStore();
            M._ssAdd(q, [{ type: 'tv', results: [{ id: 96185, name: 'Ilgais ceļš kāpās', original_name: 'Ilgais ceļš kāpās', first_air_date: '1982-06-02', popularity: 1, poster_path: '/a.jpg', source: 'tmdb' }] }], 'TMDB', { title: 'TMDB' });
            M._ssAdd(q, [{ type: 'tv', results: [{ id: 285411, name: 'Долгая дорога в дюнах', original_name: 'Ilgais ceļš kāpās', first_air_date: '1982-06-02', popularity: 1, poster_path: '/b.jpg', source: 'cub', imdb_id: 'tt0174599', kinopoisk_id: '95191' },
                { id: 219558, name: 'Смерть в дюнах', original_name: 'Dünentod', first_air_date: '2023-01-31', popularity: 1, poster_path: '/c.jpg', source: 'cub', kinopoisk_id: '6256634' }] }], 'CUB', { title: 'CUB' });
            M._ssAdd(q, [{ type: 'tv', results: [{ id: 'KP_95191', name: 'Долгая дорога в дюнах', original_name: 'Долгая дорога в дюнах', first_air_date: '1980', poster_path: '/d.jpg', source: 'KP', kinopoisk_id: 95191 },
                { id: 'KP_6256634', name: 'Смерть в дюнах. Преступления на северном море', original_name: 'Dünentod - Ein Nordsee-Krimi', first_air_date: '2023', source: 'KP', kinopoisk_id: 6256634 }] }], 'KP', { title: 'KP', onSelect() {} });
            const names = q.list.map(e => e.c.name);
            t('тестер 2.4.22 №11: «Долгая дорога в дюнах» из TMDB, CUB и KP — одна плитка, с русским названием, на месте первой',
                names.filter(n => /дюнах|Ilgais/.test(n) && !/Смерть/.test(n)).length === 1 && names[0] === 'Долгая дорога в дюнах' && q.list[0].c.id === 285411);
            t('тестер 2.4.22 №11: «Смерть в дюнах» из CUB и KP (тот же id Кинопоиска, разные названия) — одна плитка', names.filter(n => /Смерть/.test(n)).length === 1 && q.list.length === 2);
            const o = M._ssStore();
            M._ssAdd(o, [{ type: 'movie', results: [{ id: 1, title: 'Дом', original_title: 'Home', release_date: '2015-03-20' }, { id: 2, title: 'Дом', original_title: 'Home', release_date: '2015-11-02' }] }], 'TMDB', { title: 'TMDB' });
            t('тестер 2.4.22 №11: два фильма TMDB с одним названием и годом, но разной датой — оба остаются', o.list.length === 2);
        }
        // тестер 2.4.23 B: порядок ответов TMDB / CUB / KP не важен — все 6 порядков дают одну плитку
        // (было: TMDB→KP→CUB и KP→TMDB→CUB — две, карточка CUB совпадала и с TMDB (дата), и с KP (id Кинопоиска))
        {
            const perms = a => a.length < 2 ? [a] : a.flatMap((x, i) => perms(a.filter((_, j) => j !== i)).map(p => [x].concat(p)));
            const R1 = {
                TMDB: () => [[{ type: 'tv', results: [{ id: 96185, name: 'Ilgais ceļš kāpās', original_name: 'Ilgais ceļš kāpās', first_air_date: '1982-06-02', popularity: 1, poster_path: '/a.jpg', source: 'tmdb' }] }], 'TMDB', { title: 'TMDB' }],
                CUB: () => [[{ type: 'tv', results: [{ id: 285411, name: 'Долгая дорога в дюнах', original_name: 'Ilgais ceļš kāpās', first_air_date: '1982-06-02', popularity: 1, poster_path: '/b.jpg', source: 'cub', imdb_id: 'tt0174599', kinopoisk_id: '95191' }] }], 'CUB', { title: 'CUB' }],
                KP: () => [[{ type: 'tv', results: [{ id: 'KP_95191', name: 'Долгая дорога в дюнах', original_name: 'Долгая дорога в дюнах', first_air_date: '1980', poster_path: '/d.jpg', source: 'KP', kinopoisk_id: 95191 }] }], 'KP', { title: 'KP', onSelect() {} }]
            };
            const bad1 = [];
            perms(['TMDB', 'CUB', 'KP']).forEach(p => {
                const q = M._ssStore();
                p.forEach(s => M._ssAdd.apply(null, [q].concat(R1[s]())));
                if (q.list.length !== 1 || q.list[0].c.id !== 285411) bad1.push(p.join('→') + ' = ' + q.list.map(e => e.g + ':' + e.c.id).join(','));
            });
            t('тестер 2.4.23 B: «Долгая дорога в дюнах» TMDB/CUB/KP — в любом из 6 порядков одна плитка (CUB, с русским названием)' + (bad1.length ? ' — ' + bad1.join('; ') : ''), bad1.length === 0);
            // ответы как есть 2026-12-05 («дюна»): TMDB — фильм 285411 и сериал 96185; CUB отдаёт фильм 285411 в ряду 'tv'
            // (у карточки только поля фильма: title, release_date) — тестер видел две «Долгая дорога в дюнах 1982», tv и movie
            const R2 = {
                TMDB: () => [[{ type: 'movie', results: [{ id: 285411, title: 'Долгая дорога в дюнах', original_title: 'Ilgais ceļš kāpās', release_date: '1982-06-02', popularity: 2, source: 'tmdb', original_language: 'lv' }] },
                    { type: 'tv', results: [{ id: 96185, name: 'Ilgais ceļš kāpās', original_name: 'Ilgais ceļš kāpās', first_air_date: '1982-06-02', popularity: 1, source: 'tmdb', original_language: 'lv' }] }], 'TMDB', { title: 'TMDB' }],
                CUB: () => [[{ type: 'tv', results: [{ id: 285411, title: 'Долгая дорога в дюнах', original_title: 'Ilgais ceļš kāpās', release_date: '1982-06-02', source: 'cub', imdb_id: 'tt0174599', kinopoisk_id: '95191', original_language: 'lv' }] }], 'CUB', { title: 'CUB' }],
                KP: () => [[{ type: 'tv', results: [{ id: 'KP_95191', title: 'Долгая дорога в дюнах', name: 'Долгая дорога в дюнах', original_title: 'Долгая дорога в дюнах', original_name: 'Долгая дорога в дюнах', first_air_date: '1980', source: 'KP', kinopoisk_id: 95191, imdb_id: '' }] }], 'KP', { title: 'KP', onSelect() {} }]
            };
            const bad2 = [];
            perms(['TMDB', 'CUB', 'KP']).forEach(p => {
                const q = M._ssStore();
                p.forEach(s => M._ssAdd.apply(null, [q].concat(R2[s]())));
                const ru = q.list.filter(e => /Долгая/.test(e.c.title || e.c.name));
                if (ru.length !== 1 || ru[0].k !== 'movie' || ru[0].c.id !== 285411 || ru[0].g !== 'tmdb') bad2.push(p.join('→') + ' = ' + q.list.map(e => e.g + ':' + e.k + ':' + e.c.id).join(','));
            });
            t('тестер 2.4.23 C: «Долгая дорога в дюнах 1982» (TMDB-фильм, CUB-фильм в ряду tv, KP) — одна плитка-фильм в любом порядке' + (bad2.length ? ' — ' + bad2.join('; ') : ''), bad2.length === 0);
            const k2 = M._ssStore();
            M._ssAdd(k2, [{ type: 'tv', results: [{ id: 7, title: 'Фильм', release_date: '2001-01-01' }, { id: 8, name: 'Сериал', first_air_date: '2002-01-01' }, { id: 9, title: 'Оба поля', name: 'Оба поля', release_date: '2003-01-01' }] },
                { type: 'movie', results: [{ id: 10, name: 'Сериал в ряду фильмов', first_air_date: '2004-01-01' }] }], 'CUB', { title: 'CUB' });
            const kk = {}; k2.list.forEach(e => { kk[e.c.id] = e.k; });
            t('тестер 2.4.23 C: тип карточки — по её полям, если ряд им противоречит (только поля фильма в ряду tv → фильм), иначе по ряду',
                kk[7] === 'movie' && kk[8] === 'tv' && kk[9] === 'tv' && kk[10] === 'tv');
            // разные сущности не сливаются: фильм и сериал с одним названием и датой, без общего id
            const k3 = M._ssStore();
            M._ssAdd(k3, [{ type: 'movie', results: [{ id: 11, title: 'Шерлок', original_title: 'Sherlock', release_date: '2010-07-25' }] }, { type: 'tv', results: [{ id: 12, name: 'Шерлок', original_name: 'Sherlock', first_air_date: '2010-07-25' }] }], 'TMDB', { title: 'TMDB' });
            t('тестер 2.4.23 C: фильм и сериал TMDB с одним названием и датой, без общего id Кинопоиска/IMDb — оба остаются', k3.list.length === 2);
            // слияние трёх: победитель — на месте первой из слитых, остальные убраны, ключи убранных ведут к победителю
            const m4 = M._ssStore();
            M._ssAdd(m4, [{ type: 'movie', results: [{ id: 'KP_1', title: 'Альфа', release_date: '2000', source: 'KP', kinopoisk_id: 1 }, { id: 'KP_2', title: 'Бета', release_date: '2001', source: 'KP', kinopoisk_id: 2 }] }], 'KP', { title: 'KP', onSelect() {} });
            M._ssAdd(m4, [{ type: 'movie', results: [{ id: 'X1', title: 'Alpha', release_date: '2000-05-05', imdb_id: 'tt1' }] }], 'AI', { title: 'AI', onSelect() {} });
            const was4 = m4.list[0];
            M._ssAdd(m4, [{ type: 'movie', results: [{ id: 500, title: 'Альфа', original_title: 'Alpha', release_date: '2000-05-05', imdb_id: 'tt1', kinopoisk_id: 1 }] }], 'CUB', { title: 'CUB' });
            t('тестер 2.4.23 B: карточка CUB совпала с двумя чужими (KP по id Кинопоиска, AI по IMDb) — одна плитка на месте первой, prev — прежняя',
                m4.list.map(e => e.c.id).join() === '500,KP_2' && m4.list[0].prev === was4);
            M._ssAdd(m4, [{ type: 'movie', results: [{ id: 'X9', title: 'Alpha', release_date: '2000-02-02' }] }], 'AI', { title: 'AI', onSelect() {} });
            t('тестер 2.4.23 B: после слияния ключи убранных ведут к победителю (повтор по названию от AI — не новая плитка)', m4.list.length === 2);
        }
        const nothing = M._ssStore(); M._ssAdd(nothing, [], 'Пустой');
        t('поиск/слияние: источник без результатов — не в строке «ответили»', nothing.answered.length === 0);
        // вкладки
        const tr = M._ssStore();
        M._ssAdd(tr, [{ type: 'movie', results: [mv(10, { original_language: 'tr' })] }, { type: 'tv', results: [tv(11, { original_language: 'tr' }), tv(12, { origin_country: ['TR'] }), tv(13, { original_language: 'en' }), tv(14, { original_language: 'tr', poster_path: null }), tv(15, { original_language: 'tr', genre_ids: [10767] })] }], 'TMDB');
        const ids = tab => M._ssFilter(tr.list, tab).map(e => e.c.id).join();
        t('вкладки: «Везде» — всё, «Фильмы» — фильмы, «Сериалы» — сериалы', ids('all') === '10,11,12,13,14,15' && ids('movie') === '10' && ids('tv') === '11,12,13,14,15');
        t('вкладки: «Турецкие» без модуля «Турецких сериалов» — турецкие сериалы (язык tr или страна TR), не фильмы', ids('tr') === '11,12,14,15');
        r.ctx.BSTurk = { _keep: c => !!c.poster_path && (c.genre_ids || []).indexOf(10767) < 0 };
        t('вкладки: «Турецкие» — с отбором «Турецких сериалов» (с обложкой, без ток-шоу)', ids('tr') === '11,12');
        delete r.ctx.BSTurk;
        const cat = M._ssStore();
        M._ssAdd(cat, [{ type: 'movie', results: [mv(20, { genre_ids: [16], original_language: 'en' }), mv(21, { genre_ids: [16], original_language: 'ja' }), mv(22, { genres: [{ id: 16 }], original_language: 'ru' })] },
            { type: 'tv', results: [tv(23, { original_language: 'ko' }), tv(24, { origin_country: ['CN'] }), tv(25, { original_language: 'ja', genre_ids: [16] }), tv(26, { original_language: 'th', genre_ids: [16, 18] }), tv(27, { original_language: 'en' })] }], 'TMDB');
        M._ssAdd(cat, [{ type: 'movie', results: [mv(28, { source: 'kp' })] }], 'Кинопоиск', { title: 'Кинопоиск' });
        const cids = tab => M._ssFilter(cat.list, tab).map(e => e.c.id).join();
        t('выбор: «Мультфильмы» — жанр 16 (и объектом), не аниме', cids('cartoon') === '20,22,26');
        t('выбор: «Аниме» — жанр 16 и Япония', cids('anime') === '21,25');
        t('выбор: «Дорамы» — азиатские сериалы, без мультфильмов', cids('dorama') === '23,24');
        t('выбор: источник — только его карточки', cids('src:Кинопоиск') === '28' && cids('src:TMDB').split(',').length === 8);
        // память вкладки: последняя и у запроса (≤ 50, старые уходят)
        t('вкладки: по умолчанию — «Везде»; мусор в памяти — тоже', M._tabLast() === 'all' && (r.store.bs_ss_tab = 'xx', M._tabLast() === 'all') && (r.store.bs_ss_tab = 'src:', M._tabLast() === 'all'));
        t('выбор: новые id в памяти — раздел и источник', (r.store.bs_ss_tab = 'dorama', M._tabLast() === 'dorama') && (r.store.bs_ss_tab = 'src:Кинопоиск', M._tabLast() === 'src:Кинопоиск'));
        r.store.bs_ss_tab = '';
        r.store.bs_ss_tabs = JSON.stringify({ 'старое': 'tv' });
        t('вкладки (ревью 8): старый вид памяти (объект) — не читаем, не падаем', M._tabFor('старое') === '');
        M._tabRemember('  Гарри  Поттер ', 'movie'); M._tabRemember('дюна', 'tr'); M._tabRemember('я', 'tv');
        t('вкладки: у запроса (без регистра и лишних пробелов), одна буква — не запоминается', M._tabFor('гарри поттер') === 'movie' && M._tabFor('Дюна') === 'tr' && M._tabFor('я') === '');
        for (let k = 0; k < 60; k++) M._tabRemember('запрос ' + k, 'tv');
        const map = JSON.parse(r.store.bs_ss_tabs);
        t('вкладки: у запросов — не больше 50, старые уходят (массив пар, новые в конце)', Array.isArray(map) && map.length === 50 && !map.some(p => p[0] === 'гарри поттер') && map[49][0] === 'запрос 59' && map[49][1] === 'tv');
        M._tabRemember('1917', 'movie'); M._tabRemember('дюна 2', 'tv');
        t('вкладки (ревью 8): запрос из цифр («1917») не вытесняется раньше времени', M._tabFor('1917') === 'movie' && M._tabFor('дюна 2') === 'tv' && JSON.parse(r.store.bs_ss_tabs).length === 50);
        r.ctx.Lampa.ParentalControl = { enabled: () => true };
        M._tabRemember('секрет', 'movie');
        t('вкладки (ревью 8): родительский контроль — вкладку запроса не запоминаем', M._tabFor('секрет') === '');
        delete r.ctx.Lampa.ParentalControl;
        // источники: discovery ядра + добавленные через Lampa.Search.addSource; торрент-парсер — мимо
        const L = r.ctx.Lampa, added = [];
        L.Search = { addSource: s => added.push(s), removeSource: s => added.splice(added.indexOf(s), 1) };
        L.Api.availableDiscovery = () => [{ title: 'TMDB', search() {} }, { title: 'CUB', search() {} }];
        const ai = { title: 'AI-ассистент', params: { lazy: true }, search() {} }, par = { title: 'Парсер', params: { lazy: true }, search() {} };
        t('источники: обёртка Lampa.Search.addSource — родная функция зовётся', M._wrapSearch(L) === true && (L.Search.addSource(ai), L.Search.addSource(par), added.length === 2) && M._wrapSearch(L) === true);
        t('источники: discovery ядра, потом добавленные; торрент-парсер — не фильмы, мимо', M._searchSources().map(s => s.title).join() === 'TMDB,CUB,AI-ассистент');
        L.Search.removeSource(ai);
        t('источники: removeSource — убран и у нас', M._searchSources().map(s => s.title).join() === 'TMDB,CUB' && added.length === 1);
        // ревью 9: список добавленных — на самом Lampa.Search (второй запуск модуля видит те же источники)
        L.Search.addSource(ai);
        t('источники (ревью 9): список добавленных — на Lampa.Search.bsSources', Array.isArray(L.Search.bsSources) && L.Search.bsSources.indexOf(ai) >= 0);
        const other = { title: 'Из прошлого запуска', search() {} };
        (L.Search.bsSources || []).push(other);
        t('источники (ревью 9): читаем с Lampa.Search, а не из замыкания модуля', M._searchSources().map(s => s.title).indexOf('Из прошлого запуска') >= 0);
        // ревью 6: детский профиль — только CUB (как ядро: permit.child)
        L.Api.sources = { cub: { discovery: () => ({ title: 'CUB', search() {} }) } };
        L.Account = { Permit: { child: true } };
        t('источники (ревью 6): детский профиль — только CUB', M._searchSources().map(s => s.title).join() === 'CUB');
        delete L.Account;
    }
    // Задача 10: экран — источники по мере ответа (новое в конец, фокус на месте), молчащий не держит, вкладки, onSelect
    {
        const R7 = rec(), calls7 = [], late = [];
        let disc7 = 0, cancel7 = 0, throw7 = false;
        const x = mkStream({ net, store: { bs_home_style: 'stream' }, lampa: { Controller: R7.C, Search: {}, Api: { img: (p, sz) => 'https://img/' + sz + p, sources: {},
            availableDiscovery: () => (disc7++, [
                { title: 'TMDB', search: (p, cb) => { calls7.push('tmdb:' + p.query); cb([{ type: 'movie', results: many(1000, 5) }, { type: 'tv', results: many(1100, 4).map(c => Object.assign(c, { title: undefined, name: 'Сериал ' + c.id, original_language: c.id % 2 ? 'tr' : 'en' })) }]); } },
                { title: 'Медленный', search: (p, cb) => { late.push(() => cb([{ type: 'movie', results: [card(1200, { source: 'slow' }), card(1201, { source: 'slow' })] }])); } },
                { title: 'Молчун', search: () => {}, onCancel: () => cancel7++ },
                { title: 'Плагин', search: (p, cb) => late.push(() => cb([{ type: 'movie', results: [card(1300, { source: 'plug', title: 'Плагин 1' })] }])), onSelect: (pr, close) => { if (throw7) throw new Error('x'); calls7.push('line:' + (pr.line && typeof pr.line.toggle === 'function' && pr.line.render(true) && !pr.line.render(true).parentNode ? 'L' : '-')); calls7.push('sel:' + pr.element.id + ':' + pr.query); close(); } },
                { title: 'AI', params: { lazy: true }, search: (p, cb) => { calls7.push('ai:' + p.query); cb([]); } }]) } } });
        x.tick(); x.Y.start(); x.flush();
        const obj = {}, sc = new x.M._Search(obj);
        x.ctx.Lampa.Activity.active = () => ({ component: 'bs_stream_search', activity: { component: sc } });
        sc.create(); x.body.appendChild(sc.render(true)); sc.start(); x.flush();
        const SC = sc.render(true), tl = () => SC.querySelectorAll('.bs-ss__tile'), at7 = () => R7.focus.slice(-1)[0];
        const selS = []; x.ctx.Lampa.Select = { show: o => selS.push(o) };
        t('выбор: над результатами — одна кнопка «Везде ▾» (не ряд вкладок)',
            SC.querySelectorAll('.bs-ss__tab').length === 1 && SC.querySelector('.bs-ss__tab--on').getAttribute('data-tab') === 'all' && /^Везде\s*▾$/.test(SC.querySelector('.bs-ss__tab').textContent) && !SC.querySelector('.bs-ss__chip'));
        sc._type('дюна'); x.flush1();
        t('поиск: запрос — каждому источнику (encodeURIComponent, как ядро), «ленивый» AI — пока нет', calls7.slice(-1)[0] === 'tmdb:' + encodeURIComponent('дюна') && !calls7.some(c => /^ai:/.test(c)));
        const first = tl().slice(), srcTxt = SC.querySelector('.bs-ss__src').textContent;
        t('поиск: ответил TMDB — его 9 плиток сразу, под заголовком «TMDB · ищем ещё…»', first.length === 9 && /^TMDB · ищем ещё/.test(srcTxt));
        R7.C.collectionFocus(first[4]);
        const nf7 = R7.focus.length, ns7 = R7.sets.length;
        late.splice(0).forEach(f => f());
        t('поиск: ответили медленные — дописаны в конец, прежние плитки те же, фокус на месте', tl().length === 12 && first.every((e, i) => tl()[i] === e) && at7() === first[4] &&
            SC.querySelector('.bs-ss__src').textContent === 'TMDB · Медленный · Плагин · ищем ещё…');
        t('поиск (ревью 12): ответ источника при той же плитке в фокусе — без collectionSet/collectionFocus (hover:focus не стреляет)', R7.focus.length === nf7 && R7.sets.length === ns7);
        x.flush();
        t('поиск: молчун не ответил за срок — больше не ждём («Лучшие результаты», без «ищем ещё»)', SC.querySelector('.bs-ss__src').textContent === 'TMDB · Медленный · Плагин' && /Лучшие/.test(SC.querySelector('.bs-ss__title').textContent));
        t('поиск (ревью 2): 2 с на результатах — запрос в недавних, но «ленивый» AI сам не спрошен', !calls7.some(c => /^ai:/.test(c)) && x.M._recentList()[0] === 'дюна' && x.M._tabFor('дюна') === 'all');
        t('поиск (ревью 5): источники собраны раз на экран (availableDiscovery пишет в консоль)', disc7 === 1);
        const ai7 = sc._ai();
        t('поиск (ревью 2): в конце результатов — «Спросить AI-ассистента»', !!ai7 && /Спросить AI-ассистента/.test(ai7.textContent) && SC.querySelector('.bs-ss__grid').lastChild === ai7);
        R7.C.collectionFocus(ai7); x.$(ai7).trigger('hover:enter'); x.flush();
        t('поиск (ревью 2): ОК на «Спросить AI-ассистента» — AI спрошен, пункт убран, фокус на последней плитке', calls7.filter(c => c === 'ai:' + encodeURIComponent('дюна')).length === 1 && !sc._ai() && at7() === tl()[tl().length - 1]);
        const pb = SC.querySelector('.bs-ss__tab');
        t('выбор: на кнопке — выбранное и сколько найдено («Везде · 12 ▾»)', pb.textContent.replace(/\s+/g, ' ') === 'Везде· 12▾' || /^Везде\s*· 12\s*▾$/.test(pb.textContent));
        R7.C.collectionFocus(pb); x.$(pb).trigger('hover:enter');
        const L1 = selS.slice(-1)[0], ti = L1 ? L1.items.map(i => i.separator ? '|' + i.title : i.title) : [];
        t('выбор: ОК — список: разделы с числом, потом «Источники» — кто ответил, с числом; выбрано «Везде»', !!L1 &&
            ti.join() === 'Везде · 12,Фильмы · 8,Сериалы · 4,Турецкие · 2,|Источники,TMDB · 9,Медленный · 2,Плагин · 1' &&   // пустые разделы («· 0») не предлагаем (тестер 2.4.22)
            L1.items[0].selected && L1.items.filter(i => i.selected).length === 1);
        L1.onBack();
        t('выбор: Назад — список закрыт, фокус на кнопке', R7.toggles.slice(-1)[0] === 'content' && at7() === pb && sc._tab() === 'all');
        x.$(pb).trigger('hover:enter');
        const L2 = selS.slice(-1)[0];
        L2.onSelect(L2.items[2]); x.flush();
        t('выбор: «Сериалы» — только сериалы, запрос тот же, фокус на кнопке', tl().length === 4 && tl().every(e => e.getAttribute('data-kind') === 'tv') && sc._query() === 'дюна' && at7() === pb && /^Сериалы\s*· 4\s*▾$/.test(pb.textContent));
        t('выбор: запомнился последний и у принятого запроса', x.store.bs_ss_tab === 'tv' && x.M._tabFor('дюна') === 'tv');
        R7.adds.content.down();
        t('выбор: вниз — первая плитка; вверх с первого ряда — снова кнопка', at7() === tl()[0] && (R7.adds.content.up(), at7() === pb));
        const nf = R7.focus.length; R7.adds.content.right();
        t('выбор: вправо с кнопки — ничего', R7.focus.length === nf && at7() === pb);
        x.$(pb).trigger('hover:enter');
        const L3 = selS.slice(-1)[0];
        L3.onSelect(L3.items.find(i => i.v === 'src:Медленный')); x.flush();
        t('выбор: источник «Медленный» — только его карточки; память — src:Медленный', tl().length === 2 && /Медленный/.test(pb.textContent) && x.M._tabFor('дюна') === 'src:Медленный');
        x.$(pb).trigger('hover:enter');
        const L4 = selS.slice(-1)[0];
        L4.onSelect(L4.items.find(i => i.v === 'tr')); x.flush();
        t('выбор: «Турецкие» — только турецкие сериалы', sc._tab() === 'tr' && tl().length === 2 && tl().every(e => e.getAttribute('data-kind') === 'tv'));
        R7.adds.content.left();
        t('выбор: влево с кнопки — на клавиатуру', has(at7(), 'bs-ss__key'));
        x.$(pb).trigger('hover:enter');
        const L5 = selS.slice(-1)[0];
        L5.onSelect(L5.items[0]); x.flush();
        // ОК: плитка плагина — его onSelect (close ничего не делает), TMDB — карточка; запрос, вкладка и плитка — в object
        const plug = tl().find(e => /Плагин 1/.test(e.textContent));
        let line7 = null;
        x.$(plug).trigger('hover:enter');
        t('ОК на плитке плагина — его onSelect (с запросом), не карточка TMDB', calls7.slice(-1)[0] === 'sel:1300:дюна' && !x.calls.push.some(o => o.component === 'full') && obj.bs_q === 'дюна' && obj.bs_tab === 'all' && obj.bs_idx === 11 && obj.bs_key === 'plug:movie:1300');
        const tm7 = tl()[1], tmE = sc._shown()[1];
        x.$(tm7).trigger('hover:enter');
        const full7 = x.calls.push.slice(-1)[0];
        t('ОК на плитке TMDB — карточка, как раньше', full7.component === 'full' && obj.bs_idx === 1);
        t('ревью 1: карточке TMDB source дописан у копии, карточка источника не тронута', full7.card.source === 'tmdb' && full7.card !== tmE.c && !('source' in tmE.c) && full7.card.id === tmE.c.id);
        t('ревью 7: onSelect получил заглушку line (toggle, render — отдельный элемент), а не null', calls7.indexOf('line:L') >= 0);
        const noty7 = [], pushes7 = x.calls.push.length;
        x.ctx.Lampa.Noty = { show: m => noty7.push(m) };
        throw7 = true;
        x.$(plug).trigger('hover:enter');
        throw7 = false;
        t('ревью 7: onSelect источника упал — короткая подсказка, карточку TMDB не открываем', noty7.length === 1 && x.calls.push.length === pushes7);
        // ядро создало экран заново (после карточки) — тот же запрос, вкладка и плитка
        delete obj.bs_key; obj.bs_tab = 'movie'; obj.bs_idx = 3;
        const again = new x.M._Search(obj);
        x.ctx.Lampa.Activity.active = () => ({ component: 'bs_stream_search', activity: { component: again } });
        again.create(); x.body.appendChild(again.render(true)); again.start(); R7.adds.content.toggle(); x.flush1(); late.splice(0).forEach(f => f()); x.flush();
        t('Назад: экран создан заново — тот же запрос, вкладка «Фильмы» и 4-я плитка в фокусе', again._query() === 'дюна' && again._tab() === 'movie' &&
            R7.focus.slice(-1)[0] === again.render(true).querySelectorAll('.bs-ss__tile')[3]);
        // ревью 4: по ключу плитки — медленные ответили в другом порядке, фокус всё равно на «Плагин 1»
        const ob4 = { bs_q: 'дюна', bs_tab: 'all', bs_key: 'plug:movie:1300', bs_idx: 11 }, b4 = new x.M._Search(ob4);
        x.ctx.Lampa.Activity.active = () => ({ component: 'bs_stream_search', activity: { component: b4 } });
        b4.create(); x.body.appendChild(b4.render(true)); b4.start(); R7.adds.content.toggle(); late.splice(0).reverse().forEach(f => f());
        const f4 = R7.focus.slice(-1)[0];
        t('Назад (ревью 4): плитка — по ключу, а не по номеру (источники ответили в другом порядке)', !!f4 && /Плагин 1/.test(f4.textContent || ''));
        x.flush();
        // ревью 4: первое нажатие человека — восстановление отменено (фокус не прыгает, когда придёт ответ)
        const ob5 = { bs_q: 'дюна', bs_tab: 'all', bs_key: 'plug:movie:1300', bs_idx: 11 }, b5 = new x.M._Search(ob5);
        x.ctx.Lampa.Activity.active = () => ({ component: 'bs_stream_search', activity: { component: b5 } });
        b5.create(); x.body.appendChild(b5.render(true)); b5.start(); R7.adds.content.toggle();
        R7.adds.content.down();
        const f5 = R7.focus.slice(-1)[0];
        late.splice(0).forEach(f => f()); x.flush();
        t('Назад (ревью 4): человек нажал кнопку — плитка из памяти больше не перехватывает фокус', R7.focus.slice(-1)[0] === f5 && !/Плагин 1/.test(f5.textContent || ''));
        // ревью 4: и для пустого запроса («Популярное сегодня»)
        const ob6 = {}, b6 = new x.M._Search(ob6);
        x.ctx.Lampa.Activity.active = () => ({ component: 'bs_stream_search', activity: { component: b6 } });
        b6.create(); x.body.appendChild(b6.render(true)); b6.start(); R7.adds.content.toggle(); x.flush();
        const pt6 = b6.render(true).querySelectorAll('.bs-ss__tile');
        if (pt6.length >= 3) x.$(pt6[2]).trigger('hover:enter');
        const b7 = new x.M._Search(ob6);
        x.ctx.Lampa.Activity.active = () => ({ component: 'bs_stream_search', activity: { component: b7 } });
        b7.create(); x.body.appendChild(b7.render(true)); b7.start(); R7.adds.content.toggle(); x.flush();
        t('Назад (ревью 4): пустой запрос — тоже на ту же плитку «Популярного»', pt6.length >= 3 && !!ob6.bs_key && R7.focus.slice(-1)[0] === b7.render(true).querySelectorAll('.bs-ss__tile')[2]);
        // ревью 5 + 11: новый запрос — прежние плитки не нажимаются до ответа; прежним источникам — onCancel; уход — тоже
        const sc8 = new x.M._Search({});
        x.ctx.Lampa.Activity.active = () => ({ component: 'bs_stream_search', activity: { component: sc8 } });
        sc8.create(); x.body.appendChild(sc8.render(true)); sc8.start(); x.flush();
        sc8._type('дюна'); x.flush1(); late.splice(0);
        const c8 = cancel7, t8 = sc8.render(true).querySelectorAll('.bs-ss__tile')[0], pushes8 = x.calls.push.length;
        R7.C.collectionFocus(sc8._ai());          // был на «Спросить AI-ассистента» прежнего запроса, потом — на клавиатуре
        R7.C.collectionFocus(sc8.render(true).querySelector('.bs-ss__keys .bs-ss__key'));
        sc8._type('м');
        t('ревью 11: набран новый запрос — прежние плитки тусклые', sc8._stale() && /bs-ss--stale/.test(sc8.render(true).className));
        x.$(t8).trigger('hover:enter');
        t('ревью 11: ОК на прежней плитке до ответа нового запроса — ничего не открыто', x.calls.push.length === pushes8);
        x.flush1();
        t('ревью 5: новый запрос — молчащему источнику прежнего onCancel', cancel7 === c8 + 1);
        t('ревью 11: пришёл ответ — плитки снова обычные', !sc8._stale());
        const k8 = sc8.render(true).querySelector('.bs-ss__krow').querySelectorAll('.bs-ss__key').slice(-1)[0];
        R7.C.collectionFocus(k8); R7.adds.content.right();
        t('поиск: новый запрос — вправо с клавиатуры на первую плитку, а не на «Спросить AI» прежнего', R7.focus.slice(-1)[0] === sc8.render(true).querySelectorAll('.bs-ss__tile')[0]);
        const c9 = cancel7;
        sc8.destroy();
        t('ревью 5: ушли с экрана — молчащему источнику onCancel', cancel7 === c9 + 1);
        // «Турецкие сериалы» → «Поиск»: открыт с bs_tab 'tr'
        const trS = new x.M._Search({ bs_tab: 'tr' }); trS.create();
        t('вкладки: открыт с bs_tab: tr — выбрана «Турецкие»', trS._tab() === 'tr' && trS.render(true).querySelector('.bs-ss__tab--on').getAttribute('data-tab') === 'tr');
        // недавний запрос — со своей вкладкой
        x.M._tabRemember('матрица', 'movie'); x.M._recentAdd('матрица');
        const rs = new x.M._Search({ bs_tab: 'all' });
        x.ctx.Lampa.Activity.active = () => ({ component: 'bs_stream_search', activity: { component: rs } });
        rs.create(); x.body.appendChild(rs.render(true)); rs.start(); x.flush();
        const rq = rs.render(true).querySelectorAll('.bs-ss__rq').find(b => b.textContent === 'матрица');
        x.$(rq).trigger('hover:enter');
        t('недавние: ОК на запросе — его вкладка («Фильмы») и поиск', rs._query() === 'матрица' && rs._tab() === 'movie');
        t('недавние (тестировщик T6): пришли результаты — фокус на первой плитке, а не на «й»', R7.focus.slice(-1)[0] === rs.render(true).querySelectorAll('.bs-ss__tile')[0]);
        t('недавние (ревью 2): недавний запрос — «ленивый» AI спрошен сразу', calls7.indexOf('ai:' + encodeURIComponent('матрица')) >= 0);
        // ревью 8: «Очистить историю» — и вкладки запросов
        x.store.bs_ss_tabs = JSON.stringify([['матрица', 'movie']]);
        rs._type('');
        const rc = new x.M._Search({});
        x.ctx.Lampa.Activity.active = () => ({ component: 'bs_stream_search', activity: { component: rc } });
        rc.create(); x.body.appendChild(rc.render(true)); rc.start(); x.flush();
        const clr = rc.render(true).querySelectorAll('.bs-ss__rq').find(b => /Очистить историю/.test(b.textContent));
        x.$(clr).trigger('hover:enter');
        t('недавние (ревью 8): «Очистить историю» очищает и вкладки запросов', x.M._tabFor('матрица') === '' && x.M._recentList().length === 0);
    }
    while (s4._query()) s.$(wide4[1]).trigger('hover:enter');
    const qIn = S4.querySelector('.bs-ss__qt');
    t('N7 поле: текст в своей коробке (отступы поля не уезжают при прокрутке)', !!qIn && /\.bs-ss__qt\{[^}]*overflow:hidden/.test(cssN) && /\.bs-ss__q\{[^}]*padding:0 \.8em/.test(cssN));
    if (qIn) { qIn.scrollWidth = 777; s4._type('б'); }
    t('N7 длинный запрос — прокручена коробка текста', !!qIn && qIn.scrollLeft === 777);
    noty.length = 0; s4._type('x'.repeat(130));
    t('N7 лимит: 100 букв, дальше — подсказка, а не молча', s4._query().length === 100 && noty.length === 1 && /100/.test(noty[0]));

    // K1 стиль сменили в настройках: главная открылась раньше афиши — афиша пришла, а человек не двигался — фокус на афишу
    let held = [];
    function SlowReq() { this.timeout = () => {}; this.silent = (u, ok, err) => { held.push(() => { const r = net(u); if (r) ok(Array.isArray(r) ? { results: r } : r); else err(); }); }; }
    s = mkStream({ net, store: { bs_home_style: 'stream' }, lampa: { Reguest: SlowReq } }); s.tick(); s.Y.start(); s.flush();
    const kc = mkComp(), kRow = s.document.createElement('div'), kCard = s.document.createElement('div');
    kCard.className = 'card selector focus'; kRow.appendChild(kCard);
    kc.items = [{ render: () => kRow, toggle() {} }];
    s.ctx.Lampa.Activity.active = () => ({ component: 'main', activity: { component: kc } });
    s.ctx.Lampa.Controller.enabled = () => ({ name: 'items_line' });
    s.M._onActivity({ type: 'init', component: 'main', object: { activity: { component: kc } } }); kc.mods[0].onCreate.call(kc);
    const kl = mkLine(), kd = { title: 'Топ 10 фильмов сегодня', results: many(100, 3) };
    kc.mods[0].onInstance(kl, kd);
    const kctl = { toggle: () => { kl.mods[0].onActive({ render: () => kCard }, kd.results[0]); return 'rows'; } };
    kc.mods[0].onController(kctl); kctl.toggle();
    const kt0 = s.calls.toggles.length;
    held.splice(0).forEach(f => f()); s.flush(); held.splice(0).forEach(f => f()); s.flush();
    t('K1 афиша пришла позже старта главной, человек не двигался — фокус на афише «Смотреть»', s.calls.toggles.slice(kt0).indexOf('bs_stream_bill') >= 0 && has(kc.html.querySelector('.bs-sh__panel'), 'bs-sh--bill'));
    s = mkStream({ net, store: { bs_home_style: 'stream' }, lampa: { Reguest: SlowReq } }); held = []; s.tick(); s.Y.start(); s.flush();
    const kc2 = mkComp(), kRow2 = s.document.createElement('div'), kA = s.document.createElement('div'), kB = s.document.createElement('div');
    kA.className = 'card selector'; kB.className = 'card selector focus'; kRow2.appendChild(kA); kRow2.appendChild(kB);
    kc2.items = [{ render: () => kRow2, toggle() {} }];
    s.ctx.Lampa.Activity.active = () => ({ component: 'main', activity: { component: kc2 } });
    s.ctx.Lampa.Controller.enabled = () => ({ name: 'items_line' });
    s.M._onActivity({ type: 'init', component: 'main', object: { activity: { component: kc2 } } }); kc2.mods[0].onCreate.call(kc2);
    const kl2 = mkLine(), kd2 = { title: 'Топ 10', results: many(100, 3) };
    kc2.mods[0].onInstance(kl2, kd2);
    const kctl2 = { toggle: () => 'rows' }; kc2.mods[0].onController(kctl2); kctl2.toggle();
    const kt2 = s.calls.toggles.length;
    held.splice(0).forEach(f => f()); s.flush(); held.splice(0).forEach(f => f()); s.flush();
    t('K1 человек уже ушёл со своей первой карточки — фокус не дёргаем', s.calls.toggles.slice(kt2).indexOf('bs_stream_bill') < 0);

    // Проверка кода (2026-12-02): находки 1–17 по bsstream.js / bsstyle.js
    const mkL = () => { const fns = {}; return { fns, follow: (n, f) => { (fns[n] = fns[n] || []).push(f); }, remove: (n, f) => { fns[n] = (fns[n] || []).filter(x => x !== f); },
        send: (n, e) => (fns[n] || []).slice().forEach(f => f(e)) }; };
    const trigU = { trigger: (el, n) => ((el && el.h && el.h[n]) || []).slice().forEach(f => f.call(el, { target: el })) };
    const countParse = x => { const o = { n: 0 }; x.ctx.JSON = { parse: v => { o.n++; return JSON.parse(v); }, stringify: JSON.stringify }; return o; };

    // #1 окно поверх экрана без шапки (выбор профиля с полосы, Select ядра): его «Назад» уходит в шапку — фокус на живой
    //    экран, а не обратно в закрытое окно (пульт застревал, ОК вслепую переключал профиль)
    s = mkStream({ net, store: { bs_home_style: 'stream' } }); s.tick(); s.Y.start(); s.flush();
    s.M._onActivity({ type: 'start', component: 'main', object: { component: 'main' } });
    s.M._onToggle({ name: 'items_line' }); s.M._onToggle({ name: 'menu' }); s.M._onToggle({ name: 'select' });
    let rb = s.calls.toggles.length; s.M._onToggle({ name: 'head' }); s.flush();
    t('ревью #1: «Профиль» с полосы → окно → Назад (ядро уходит в шапку) — на ряды, а не снова в закрытое окно', s.calls.toggles.slice(rb).join() === 'items_line');
    s.M._onToggle({ name: 'menu' }); rb = s.calls.toggles.length; s.M._onToggle({ name: 'head' }); s.flush();
    t('ревью #1: вверх с края полосы — остаёмся в полосе', s.calls.toggles.slice(rb).join() === 'menu');
    {
        // «Sunic Apps» на полосе (вместо «Профиль»): настройки Lampa сразу на нашем разделе, Назад — на полосу;
        // «Профиль» — первым в разделе, делает то же, что делал пункт полосы (значок профиля шапки Lampa)
        const created = [], setL = mkL(), mixed = [];
        const sa = mkStream({ net, store: { bs_home_style: 'stream' }, lampa: { Settings: { create: (n, p) => created.push([n, p]), listener: setL }, Activity: { active: () => ({ component: 'main' }), push() {}, replace() {}, backward() {}, mixState: () => mixed.push(1) } } });
        sa.tick(); sa.M.start(); sa.Y.start(); sa.flush();
        const appsLi = li(sa, 'bs_stream_apps');
        let r0 = sa.calls.toggles.length;
        sa.$(appsLi).trigger('hover:enter');
        t('полоса: «Sunic Apps» — настройки Lampa сразу на разделе «Sunic Apps» (bs_apps)', !!appsLi && sa.calls.toggles.slice(r0).join() === 'settings' &&
            created.length === 1 && created[0][0] === 'bs_apps' && typeof created[0][1].onBack === 'function');
        // подраздел → Назад → снова «Sunic Apps» (loader создаёт его без onBack) — Назад всё равно на полосу
        const again = {}; setL.send('open', { name: 'bs_apps', params: again, body: null });
        t('полоса: «Sunic Apps» после подраздела — Назад тоже на полосу', again.onBack === created[0][1].onBack);
        r0 = sa.calls.toggles.length; created[0][1].onBack();
        t('полоса: Назад из «Sunic Apps» — настройки закрыты, как их закрывает Lampa, фокус на полосе', sa.calls.toggles.slice(r0).join() === 'settings,menu' && mixed.length === 1);
        const other = {}; setL.send('open', { name: 'bs_apps', params: other, body: null });
        t('полоса: «Sunic Apps» из обычных настроек Lampa — Назад как в Lampa', other.onBack === undefined);
        const pr = sa.calls.settings.find(x => x.param && x.param.name === 'bs_stream_profile');
        t('настройки: «Профиль» в корне «Sunic Apps»', !!pr && pr.component === 'bs_apps' && pr.param.type === 'button');
        const pressed = []; sa.document.body.all().find(e => /open--profile/.test(e.className || '')).h['hover:enter'] = [() => pressed.push(1)];
        sa.M._onToggle({ name: 'items_line' }); r0 = sa.calls.toggles.length;
        if (pr) pr.onChange();
        t('настройки: «Профиль» — закрыть настройки и то же, что значок профиля шапки (выбор профиля)', sa.calls.toggles.slice(r0).join() === 'settings,items_line' && pressed.length === 1);
    }
    s.M._onActivity({ type: 'init', component: 'full', object: { component: 'full' } }); s.M._onActivity({ type: 'start', component: 'full', object: { component: 'full' } });
    s.M._onToggle({ name: 'select' }); rb = s.calls.toggles.length; s.M._onToggle({ name: 'head' }); s.flush();
    t('ревью #1: окно на новом экране, его контроллер ещё не известен — content (не окно)', s.calls.toggles.slice(rb).join() === 'content');

    // #2 «Эпизоды»: ОК на серии — та самая серия (сезон — в память сезона плагина, серия — lampac_continue_episode),
    //    без угадывания 400 мс; карточки под экраном нет / она в архиве — своя дорога, без выхода из Lampa
    {
        const epsData = n => ({ episodes: [1, 2, 3].map(i => ({ episode_number: i, name: 'С' + n + 'Е' + i, overview: '', still_path: '', air_date: '2011-01-01' })) });
        let pressed = 0;
        const fullBody = (x) => { const b = new El('div'), w = new El('div'); w.className = 'full-start__button selector bs-watch'; w.h['hover:enter'] = [() => pressed++]; b.appendChild(w); x.body.appendChild(b); return b; };
        const mkEnv = (stack) => {
            const L = mkL();
            const x = mkStream({ net, store: { bs_home_style: 'stream' }, lampa: { Listener: L, Utils: trigU, Controller: rec().C,
                Api: { img: (p, sz) => 'https://img/' + sz + p, sources: {}, seasons: (c, ns, cb) => cb({ [ns[0]]: epsData(ns[0]) }) } } });
            x.tick(); x.Y.start(); x.flush();
            const st0 = x.ctx.setTimeout; x.ctx.setTimeout = (f, ms) => (ms >= 60000 ? 0 : st0(f, ms));   // минутный предел слушателя — не «прошёл» за flush
            const A = x.ctx.Lampa.Activity, st = stack.slice();
            A.all = () => st; A.active = () => st[st.length - 1];
            A.backward = () => { x.calls.back++; if (st.length > 1) st.pop(); };
            const scr = new x.M._Episodes({ card: { id: 1399, name: 'Игра престолов', seasons: [1, 2, 3].map(n => ({ season_number: n, name: 'Сезон ' + n, episode_count: 3 })) } });
            st.push({ component: 'bs_stream_episodes', activity: { component: scr } });
            scr.create(); x.body.appendChild(scr.render(true)); scr.start(); x.flush();
            const pick = (si, ei) => { const R = scr.render(true), se = R.querySelectorAll('.bs-se__season')[si]; x.$(se).trigger('hover:focus'); x.$(se).trigger('hover:enter'); x.flush(); const ep = R.querySelectorAll('.bs-se__ep')[ei]; x.$(ep).trigger('hover:focus'); x.$(ep).trigger('hover:enter'); x.flush(); };
            const source = () => { const mem = [], o = { component: 'lampacskaz', movie: { id: 1399, name: 'Игра престолов' }, activity: { component: { seasonMemory: n => mem.push(n) } } };
                L.send('activity', { type: 'init', component: 'lampacskaz', object: o }); return { o, mem }; };
            return { x, L, st, pick, source };
        };
        // A. карточка сериала под «Эпизодами»
        let env = mkEnv([{ component: 'main' }]);
        const fb = fullBody(env.x), fo = { component: 'full', id: 1399, card: { id: 1399 }, activity: { render: () => env.x.$(fb) } };
        env.st.splice(1, 0, fo);
        pressed = 0; env.pick(1, 2);
        let src = env.source();
        t('ревью #2: серия 3 сезона 2 — назад на карточку и «Смотреть» нажата', env.x.calls.back === 1 && pressed === 1);
        t('ревью #2: источник открывается на сезоне 2 и сам включает серию 3 (память сезона плагина + lampac_continue_episode)',
            src.o.lampac_continue_episode === 3 && src.mem.join() === '2');
        env.L.send('activity', { type: 'start', component: 'main', object: env.st[0] });
        src = env.source();
        t('ревью #2: ушли на главную — следующий источник этой серии не навязываем', src.o.lampac_continue_episode === undefined && !src.mem.length);
        // B. под «Эпизодами» карточки нет (стартовая страница из истории) — карточка открывается сама, назад не выходим
        env = mkEnv([]);
        pressed = 0; env.pick(0, 1);
        const pu2 = env.x.calls.push.slice(-1)[0] || {};
        t('ревью #2: карточки под экраном нет — не «назад» (выход), а карточка сериала', env.x.calls.back === 0 && pu2.component === 'full' && (pu2.id === 1399 || (pu2.card || {}).id === 1399));
        const fb2 = fullBody(env.x), fo2 = { component: 'full', id: 1399, card: { id: 1399 }, activity: { render: () => env.x.$(fb2) } };
        env.st.push(fo2); env.L.send('activity', { type: 'start', component: 'full', object: fo2 });
        env.L.send('full', { type: 'complite', body: env.x.$(fb2), object: fo2, data: { movie: { id: 1399 } } }); env.x.flush();
        src = env.source();
        t('ревью #2: … карточка загрузилась — «Смотреть» нажата, серия 2 сезона 1', pressed === 1 && src.o.lampac_continue_episode === 2 && src.mem.join() === '1');
        // C. карточка в архиве (ядро пересоздаёт её при «назад») — ждём её загрузку, а не 400 мс
        env = mkEnv([{ component: 'main' }]);
        const fo3 = { component: 'full', id: 1399, card: { id: 1399 } };
        env.st.splice(1, 0, fo3);
        pressed = 0; env.pick(2, 0);
        const p0 = pressed;
        const fb3 = fullBody(env.x); fo3.activity = { render: () => env.x.$(fb3) };
        env.L.send('activity', { type: 'start', component: 'full', object: fo3 });
        env.L.send('full', { type: 'complite', body: env.x.$(fb3), object: fo3, data: { movie: { id: 1399 } } }); env.x.flush();
        t('ревью #2: карточка в архиве — «Смотреть» после её загрузки (не раньше)', env.x.calls.back === 1 && p0 === 0 && pressed === 1);
        // ревью-2 #5 поиск источника дольше 90 с (заставка, окна), человек всё на карточке — серия та же
        {
            const e5 = mkEnv([{ component: 'main' }]);
            const fb5 = fullBody(e5.x), fo5 = { component: 'full', id: 1399, card: { id: 1399 }, activity: { render: () => e5.x.$(fb5) } };
            e5.st.splice(1, 0, fo5);
            e5.pick(1, 0);
            let shift = 0; class D extends Date { static now() { return Date.now() + shift; } } e5.x.ctx.Date = D;
            shift = 150000;
            const s5 = e5.source();
            t('ревью-2 #5: источник открылся через 150 с, человек всё на карточке — сезон 2, серия 1', s5.o.lampac_continue_episode === 1 && s5.mem.join() === '2');
        }
    }

    // #5, #6 выключили «Стрим»: открытая карточка — без нашей раскладки и кнопок; источник «Новое и популярное» — с clear() и убран
    s = mkStream({ net, store: { bs_home_style: 'stream' } }); s.tick(); s.Y.start(); s.flush();
    fp = mkFull(s); s.body.appendChild(fp.body);
    s.M._onFull({ type: 'complite', body: s.$(fp.body), data: { movie: { id: 1399, name: 'Игра престолов', first_air_date: '2011-04-17', number_of_seasons: 8 } } });
    const npSrc = s.ctx.Lampa.Api.sources.bs_stream_np;
    let clr = 'нет';
    try { if (npSrc && typeof npSrc.clear === 'function') { npSrc.clear(); clr = 'ok'; } } catch (x) { clr = 'throw'; }
    t('ревью #6: источник «Новое и популярное» переживает Api.clear() ядра (есть clear)', clr === 'ok');
    s.Y.apply('lampa');
    t('ревью #5: выключили «Стрим» — у открытой карточки нет bs-sf, нашей строки и наших кнопок',
        !has(fp.body, 'bs-sf') && !has(fp.body, 'bs-sf--tv') && !fp.body.querySelector('.bs-sf__info') && !fp.btns.querySelector('.bs-sf-btn'));
    t('ревью #6: выключили «Стрим» — источника bs_stream_np нет', !s.ctx.Lampa.Api.sources.bs_stream_np);
    // ревью-2 #4 снова включили «Стрим» в том же сеансе — карточка, с которой сняли раскладку, при показе снова в виде «Стрима»
    s.Y.apply('stream');
    s.M._onActivity({ type: 'start', component: 'full', object: { component: 'full', id: 1399, card: { id: 1399 }, activity: { render: () => s.$(fp.body) } } });
    t('ревью-2 #4: снова «Стрим» — открытая карточка снова с нашей строкой и кнопками', has(fp.body, 'bs-sf') && !!fp.body.querySelector('.bs-sf__info') && !!fp.btns.querySelector('.bs-sf-btn'));

    // #9 логотипы: кеш из localStorage — один разбор, не на каждое движение фокуса
    s = mkStream({ net: () => null, store: { bs_home_style: 'stream', bs_stream_logos: JSON.stringify({ m1: { p: '/l.png', t: Date.now() } }) } }); s.tick(); s.Y.start(); s.flush();
    let cp = countParse(s);
    for (let i = 1; i <= 6; i++) s.M._logo(card(i), () => {});
    t('ревью #9: логотипы — bs_stream_logos разбирается один раз (было — на каждую карточку)', cp.n <= 1);

    // ревью 2.4.19 №2: TMDB медленный/мёртвый — логотипы: не больше 2 запросов сразу, один на id, неудача помнится 5 мин,
    // соседи заранее — только когда очередь свободна
    {
        const pend = [], per = {}; let run = 0, maxRun = 0, shift = 0;
        function LogoReq() { this.timeout = () => {}; this.silent = (u, ok, err) => { run++; maxRun = Math.max(maxRun, run); const id = (u.match(/\/(\d+)\/images/) || [])[1]; per[id] = (per[id] || 0) + 1; pend.push(() => { run--; err(); }); }; }
        const z = mkStream({ net: () => null, store: { bs_home_style: 'stream' }, lampa: { Reguest: LogoReq } }); z.tick(); z.Y.start(); z.flush();
        class D extends Date { static now() { return Date.now() + shift; } }
        z.ctx.Date = D;
        const cards = Array.from({ length: 8 }, (_, i) => card(900 + i));
        const press = i => { const c = cards[i % cards.length]; z.M._logo(c, () => {}); [cards[(i + 1) % 8], cards[(i + 2) % 8]].forEach(n => z.M._logo(n, () => {}, true)); };
        for (let i = 0; i < 20; i++) { press(i); if (i % 3 === 2 && pend.length) pend.shift()(); }   // ответы (ошибки) приходят медленно
        while (pend.length) pend.shift()();
        for (let i = 0; i < 20; i++) { press(i); while (pend.length) pend.shift()(); }
        t('логотипы: мёртвый TMDB, 20 нажатий — не больше 2 запросов сразу', maxRun <= 2 && maxRun > 0);
        t('логотипы: мёртвый TMDB — каждый id не больше раза за 5 мин', Object.keys(per).length > 0 && Object.keys(per).every(k => per[k] === 1));
        shift = 6 * 60000;
        z.M._logo(cards[0], () => {}); while (pend.length) pend.shift()();
        t('логотипы: через 5 мин неудачный id запрашиваем снова', per[900] === 2);
        // один и тот же id, пока запрос идёт, — один запрос, ответ всем
        const z2 = mkStream({ net: () => null, store: { bs_home_style: 'stream' }, lampa: { Reguest: LogoReq } }); z2.tick(); z2.Y.start(); z2.flush();
        const got = []; for (let i = 0; i < 5; i++) z2.M._logo(card(950), u => got.push(u));
        t('логотипы: один id в пути — один запрос, ответ всем ждущим', per[950] === 1 && (pend.shift()(), got.length === 5));
    }
    // ревью 2.4.19 №6: «Турецкие сериалы», TMDB не отвечает — афиша не висит «Загрузка…», ряды спрашивают снова позже
    {
        const timers = [], fails = [];
        let shift = 0, alive = false;
        const root = new El('html'), body = new El('body'), head = new El('head'); root.appendChild(head); root.appendChild(body);
        const document = { hidden: false, body, head, documentElement: root, getElementById: id => root.all().find(e => e.id === id) || null, getElementsByTagName: () => [head],
            createElement: t => new El(t), createTextNode: x => { const e = new El('#text'); e._t = String(x); return e; }, addEventListener() {}, removeEventListener() {} };
        const $ = mkJq(document), pushes = [];
        const ctl = {};
        const Lampa = { Controller: { add: (n, c) => { ctl[n] = c; }, toggle: n => { if (ctl[n] && ctl[n].toggle) ctl[n].toggle(); }, enabled: () => ({ name: 'content' }), collectionSet() {}, collectionFocus() {} },
            Activity: { active: () => ({ component: 'bs_turk' }), push: o => pushes.push(o), backward() {} }, Router: { call: (n, c) => pushes.push(c) },
            TMDB: { api: p => 'https://tmdb/' + p, key: () => 'K' }, Api: { img: (p, sz) => 'https://img/' + sz + p }, Favorite: { get: () => [] },
            Listener: { follow() {} }, Component: { add() {} }, Storage: { field: () => null, get: (k, d) => d } };
        class D extends Date { static now() { return Date.now() + shift; } }
        const ctx = { console: { log() {} }, Date: D, Math, JSON, String, Object, Array, Number, parseInt, parseFloat, isNaN, Image: function () { this.src = ''; },
            setTimeout: f => { timers.push(f); return timers.length; }, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
            localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, document, $, Lampa, innerHeight: 720 };
        ctx.window = ctx; vm.createContext(ctx);
        vm.runInContext(fs.readFileSync(path.join(SRC, 'bsturk.js'), 'utf8') + ';this.M=BSTurk;', ctx);
        const TK = ctx.M;
        TK._reset();
        TK._setNet((p, okf, failf) => { if (alive) okf(tkOk(p)); else { fails.push(p); failf(); } });
        const tkOk = () => ({ page: 1, total_pages: 1, results: Array.from({ length: 14 }, (_, i) => ({ id: 81000 + i, name: 'Сериал ' + i, original_language: 'tr', origin_country: ['TR'],
            poster_path: '/p' + i + '.jpg', backdrop_path: '/b' + i + '.jpg', overview: 'Описание ' + i, first_air_date: '2026-01-0' + (1 + i % 9), genre_ids: [18] })) });
        const flush = () => { for (let i = 0; i < 20 && timers.length; i++) timers.splice(0).forEach(f => f()); };
        let scr, thrown = null;
        try { scr = new TK._Screen({}); scr.create(); flush(); } catch (e) { thrown = e; }
        const h = scr && scr.render(true), q = c => h && h.querySelector(c);
        const meta1 = q('.bs-tk__meta') ? q('.bs-tk__meta').textContent : '';
        t('турецкие: TMDB не ответил — на афише «Не удалось загрузить», не «Загрузка…»' + (thrown ? ' (' + thrown.message + ')' : ''), !thrown && /Не удалось загрузить/.test(meta1) && !/Загрузка/.test(meta1));
        const n1 = fails.length, main = h ? h.querySelector('.bs-tk__btn--main') : null;
        try { $(main).trigger('hover:enter'); $(h.querySelectorAll('.bs-tk__btn')[1]).trigger('hover:enter'); } catch (e) { thrown = e; }
        t('турецкие: без данных «Смотреть» и «Подробнее» ничего не открывают и не падают', !thrown && pushes.length === 0);
        try { scr.start(); flush(); } catch (e) { thrown = e; }
        t('турецкие: неудача — сразу снова не спрашиваем (без круга запросов)', !thrown && fails.length === n1 && n1 > 0);
        shift = 60000; alive = true;
        try { scr.start(); flush(); } catch (e) { thrown = e; }
        const meta2 = q('.bs-tk__meta') ? q('.bs-tk__meta').textContent : '';
        t('турецкие: TMDB ожил — при следующем фокусе ряды загружены, на афише сериал' + (thrown ? ' (' + thrown.message + ')' : ''),
            !thrown && /Сериал/.test(q('.bs-tk__name').textContent) && !/Не удалось/.test(meta2));
    }
    // сетка «Год: 2026» + «Исторические»: сначала премьеры 2026-го (все страницы), потом начатые раньше, но шедшие в 2026-м —
    // без повторов, у них на плитке «2021–2026» (год плитки совпадает с фильтром); «1990-е и раньше» — одна фаза
    {
        const timers = [];
        const root = new El('html'), body = new El('body'), head = new El('head'); root.appendChild(head); root.appendChild(body);
        const document = { hidden: false, body, head, documentElement: root, getElementById: id => root.all().find(e => e.id === id) || null, getElementsByTagName: () => [head],
            createElement: t => new El(t), createTextNode: x => { const e = new El('#text'); e._t = String(x); return e; }, addEventListener() {}, removeEventListener() {} };
        const $ = mkJq(document), ctl = {};
        let grid = null;
        const Lampa = { Controller: { add: (n, c) => { ctl[n] = c; }, toggle: n => { if (ctl[n] && ctl[n].toggle) ctl[n].toggle(); }, enabled: () => ({ name: 'content' }), collectionSet() {}, collectionAppend() {}, collectionFocus() {} },
            Activity: { active: () => ({ component: 'bs_turk_grid', activity: { component: grid } }), push() {}, backward() {} }, Router: { call() {} },
            TMDB: { api: p => 'https://tmdb/' + p, key: () => 'K' }, Api: { img: (p, sz) => 'https://img/' + sz + p }, Favorite: { get: () => [] },
            Listener: { follow() {} }, Component: { add() {} }, Storage: { field: () => null, get: (k, d) => d }, Select: { show() {} } };
        const ctx = { console: { log() {} }, Date, Math, JSON, String, Object, Array, Number, parseInt, parseFloat, isNaN, Image: function () { this.src = ''; },
            setTimeout: f => { timers.push(f); return timers.length; }, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
            localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, document, $, Lampa, innerHeight: 720 };
        ctx.window = ctx; vm.createContext(ctx);
        vm.runInContext(fs.readFileSync(path.join(SRC, 'bsturk.js'), 'utf8') + ';this.M=BSTurk;', ctx);
        const TK = ctx.M, reqs = [];
        const sh = (id, fy) => ({ id, name: 'S' + id, original_language: 'tr', origin_country: ['TR'], poster_path: '/p' + id + '.jpg', first_air_date: fy + '-03-01', genre_ids: [10768] });
        const rng = (a, b, fy) => { const o = []; for (let i = a; i <= b; i++) o.push(sh(i, typeof fy === 'function' ? fy(i) : fy)); return o; };
        TK._reset();
        TK._setNet((p, okf) => {
            reqs.push(p);
            const u = new URLSearchParams(p.split('?')[1]), pg = +(u.get('page') || 1);
            if (u.get('first_air_date.gte') === '2026-01-01') return okf({ total_pages: 2, results: pg === 1 ? rng(1, 8, '2026') : rng(9, 10, '2026').concat([sh(3, '2026')]) });
            if (u.get('air_date.gte') === '2026-01-01') return okf({ total_pages: 1, results: [sh(10, '2026')].concat(rng(20, 25, i => String(2000 + i))) });
            if (u.get('first_air_date.lte') === '1999-12-31') return okf({ total_pages: 1, results: rng(40, 43, '1995') });
            okf({ total_pages: 1, results: [] });
        });
        const flush = () => { for (let i = 0; i < 20 && timers.length; i++) timers.splice(0).forEach(f => f()); };
        const seenCells = {};
        const look = () => grid.render(true).querySelectorAll('.bs-tk__pcard').forEach(c => { seenCells[c.getAttribute('data-i')] = c.textContent; });
        let thrown = null;
        try {
            grid = new TK._Grid({ bs_f: { year: '2026', genre: 10768, status: '', sort: 'pop' } });
            grid.create(); grid.start(); flush(); look();
            for (let i = 0; i < 12; i++) { ctl.content.down(); flush(); look(); }
        } catch (e) { thrown = e; }
        const order = Object.keys(seenCells).sort((a, b) => a - b).map(i => seenCells[i]);
        const ids = order.map(s => +(/^S(\d+)/.exec(s) || [0, 0])[1]);
        const r2 = reqs.filter(p => /air_date\.gte=2026/.test(p) && !/first_air_date\.gte/.test(p));
        t('турецкие: сетка «Год: 2026» — сначала премьеры 2026-го (все страницы), потом шедшие в 2026-м, без повторов' + (thrown ? ' (' + thrown.message + ')' : ''),
            !thrown && ids.join() === '1,2,3,4,5,6,7,8,9,10,20,21,22,23,24,25' && reqs.filter(p => /first_air_date\.gte=2026-01-01/.test(p)).length === 2 &&
            r2.length === 1 && /first_air_date\.lte=2025-12-31/.test(r2[0]) && /with_genres=10768/.test(r2[0]));
        t('турецкие: плитки премьер — «2026», начатых раньше — «2020–2026» (год плитки совпадает с фильтром)',
            order.length === 16 && order.slice(0, 10).every(s => /2026/.test(s) && !/–/.test(s)) && /2020–2026/.test(order[10]) && /2025–2026/.test(order[15]));
        // «1990-е и раньше»: одна фаза, плитки — просто год
        reqs.length = 0; Object.keys(seenCells).forEach(k => delete seenCells[k]);
        try {
            grid.destroy();
            grid = new TK._Grid({ bs_f: { year: 'old', genre: 0, status: '', sort: 'pop' } });
            grid.create(); grid.start(); flush(); look();
            for (let i = 0; i < 3; i++) { ctl.content.down(); flush(); look(); }
        } catch (e) { thrown = e; }
        const old = Object.keys(seenCells).map(i => seenCells[i]);
        t('турецкие: сетка «1990-е и раньше» — один запрос премьер до 2000-го, плитки без диапазона' + (thrown ? ' (' + thrown.message + ')' : ''),
            !thrown && reqs.length === 1 && old.length === 4 && old.every(s => /1995/.test(s) && !/–/.test(s)));
    }
    // #10 топ 10 обновился (кеш 6 ч) — старые номера уходят
    {
        let list = many(100, 12), shift = 0;
        const x = mkStream({ net: u => (/trending\/movie\/day/.test(u) ? list : net(u)), store: { bs_home_style: 'stream' } }); x.tick(); x.Y.start(); x.flush();
        class D extends Date { static now() { return Date.now() + shift; } }
        x.ctx.Date = D;
        x.M._top10('movie', () => {});
        list = many(500, 12); shift = 7 * 3600000;
        x.M._top10('movie', () => {});
        const rk = x.M._state.ranks;
        t('ревью #10: новый топ 10 — номера только новых фильмов (старого «№ 1» нет)', !rk.m100 && rk.m500 && rk.m500.n === 1 && Object.keys(rk).filter(k => /^m/.test(k)).length === 10);
    }

    // #11 голос: ушли с экрана поиска — распознавание остановлено, таймер снят
    {
        const R6 = rec(); let rc = null;
        const x = mkStream({ net, store: { bs_home_style: 'stream' }, lampa: { Controller: R6.C, Search: { open() {} }, Api: { img: (p, sz) => 'https://img/' + sz + p, sources: {}, search: () => {} } } });
        x.tick(); x.Y.start(); x.flush();
        x.ctx.BSDevice = { voice: () => true };
        x.ctx.SpeechRecognition = function () { rc = this; this.start = () => {}; this.stop = () => { this.stopped = true; }; this.abort = () => { this.aborted = true; }; };
        const sv = new x.M._Search({});
        sv.create(); x.body.appendChild(sv.render(true)); sv.start(); x.flush();
        x.$(sv.render(true).querySelector('.bs-ss__voice')).trigger('hover:enter');
        sv.destroy(); x.flush();
        t('ревью #11: ушли из поиска, пока слушаем, — распознавание прервано (abort), запасной таймер его не трогает', !!rc && rc.aborted === true && !rc.stopped);
    }

    // #12 не ТВ-экран (телефон): полосы нет — шапка Lampa и всё меню на месте
    {
        const x = mkStream({ net, store: { bs_home_style: 'stream' }, lampa: { Platform: { screen: () => false } } }); x.tick(); x.Y.start(); x.flush();
        x.M._onActivity({ type: 'start', component: 'main', object: { component: 'main' } });
        x.M._onToggle({ name: 'items_line' });
        const tb2 = x.calls.toggles.length; x.M._onToggle({ name: 'head' }); x.flush();
        const cs = x.M._css();
        t('ревью #12: телефон — без полосы, шапку не прячем и вверх в неё пускаем', !has(x.body, 'bs-stream-rail') && x.calls.toggles.length === tb2 &&
            !/(^|\n)body\.bs-stream-nohead \.head\{display:none\}/.test(cs) && /body\.bs-stream-rail\.bs-stream-nohead \.head\{display:none\}/.test(cs));
        t('ревью #12: телефон — меню Lampa не урезано (фильтр пунктов только с полосой)', !/body\.bs-stream:not\(\.bs-stream-all\) \.menu \.menu__item:not\(\.bs-sn\)/.test(cs) &&
            /body\.bs-stream-rail:not\(\.bs-stream-all\) \.menu \.menu__item:not\(\.bs-sn\)/.test(cs));
    }

    // #13 главная закрыта, а её контроллер афиши остался у ядра — toggle не падает, фокус на экран
    {
        const x = mkStream({ net, store: { bs_home_style: 'stream' } }); x.tick(); x.Y.start(); x.flush();
        const cm = mkComp();
        x.M._onActivity({ type: 'init', component: 'main', object: { activity: { component: cm } } }); cm.mods[0].onCreate.call(cm); x.flush();
        cm.mods[0].onlyUp.call({ active: 0, items: [{ toggle() {} }] });
        const bill = (x.calls.adds.filter(a => a[0] === 'bs_stream_bill').slice(-1)[0] || [])[1];
        cm.mods[0].onDestroy();
        let err = null; const tb3 = x.calls.toggles.length;
        try { bill.toggle(); } catch (e) { err = e; }
        t('ревью #13: контроллер афиши закрытой главной — без ошибки, фокус на content', !!bill && !err && x.calls.toggles.slice(tb3).join() === 'content');
    }

    // #14 «Цвет акцента» — только там, где «Стрим» предлагают (bs_beta) или он уже выбран
    {
        const accOf = st => { const x = mkStream({ net, store: st }); x.tick(); x.M.start(); x.Y.start();
            return { acc: !!x.calls.settings.find(p => p.param && p.param.name === 'bs_stream_accent'), styles: Object.keys((x.calls.settings.find(p => p.param && p.param.name === 'bs_home_style') || { param: { values: {} } }).param.values).join() }; };
        const a1 = accOf({}), a2 = accOf({ bs_beta: 'true' }), a3 = accOf({ bs_home_style: 'stream' });
        t('выбор вида: обычный ТВ (без bs_beta) — «Стрим» в списке стилей и «Цвет акцента «Стрима»» есть', a1.acc && a1.styles === 'lampa,kinozal,podborki,vitrina,stream');
        t('ревью #14: ТВ «новые версии первым» — есть', a2.acc);
        t('ревью #14: «Стрим» выбран, а bs_beta уже выключен — стиль остаётся в списке (не сбрасываем), акцент есть', a3.acc && a3.styles === 'lampa,kinozal,podborki,vitrina,stream');
    }

    // #15 поздняя проверка кнопок (1,5 с) — только если карточка ещё на экране
    {
        const x = mkStream({ net, store: { bs_home_style: 'stream' } }); x.tick(); x.Y.start(); x.flush();
        const f1 = mkFull(x); x.body.appendChild(f1.body);
        x.ctx.Lampa.Activity.active = () => ({ component: 'main', activity: { render: () => x.$(x.document.createElement('div')) } });
        x.M._onFull({ type: 'complite', body: x.$(f1.body), data: { movie: card(551) } });
        f1.btns.removeChild(f1.btns.querySelector('.bs-sf-like'));
        x.flush();
        t('ревью #15: ушли с карточки до поздней проверки — кнопки на ней не трогаем', !f1.btns.querySelector('.bs-sf-like'));
        const f2 = mkFull(x); x.body.appendChild(f2.body);
        x.ctx.Lampa.Activity.active = () => ({ component: 'full', activity: { render: () => x.$(f2.body) } });
        x.M._onFull({ type: 'complite', body: x.$(f2.body), data: { movie: card(552) } });
        f2.btns.removeChild(f2.btns.querySelector('.bs-sf-like'));
        x.flush();
        t('ревью #15: карточка на экране — поздняя проверка дорисовывает кнопки', !!f2.btns.querySelector('.bs-sf-like'));
    }

    // #16 «Ряды на главной» (bscontinue) включены — сериал с новой серией не повторяется в «Продолжить просмотр» «Стрима»
    {
        const stub = { _homeContinue: skip => [card(7), card(8)].filter(c => !(skip || {})[c.id]), _homeNews: () => [card(7)], _load: () => [] };
        const ids = st => { const x = mkStream({ net, store: Object.assign({ bs_home_style: 'stream' }, st), cont: stub }); x.tick(); x.Y.start(); return x.M._contCards().map(c => c.id).join(); };
        t('ревью #16: с рядами bscontinue сериал с новой серией — только в «Новых сериях»', ids({ bs_home_rows: 'true' }) === '8' && ids({}) === '7,8');
    }

    // Владелец 2026-12-02 (Tizen 6.5): главная — «Стрим», а карточка, поиск и другие экраны — как в Lampa. Любая ошибка в
    // обработчике экранов выключала «Стрим» целиком до перезапуска. Теперь упавший шаг — только журнал «BS stream <шаг>: …».
    {
        const x = mkStream({ net, store: { bs_home_style: 'stream' } }); x.tick(); x.Y.start(); x.flush();
        const logs = []; x.ctx.console = { log: (...a) => logs.push(a.join(' ')) };
        const home = mkComp();
        x.M._onActivity({ type: 'init', component: 'main', object: { activity: { component: home } } });
        x.M._onActivity({ type: 'start', component: 'main', object: { component: 'main' } });
        // «Новое и популярное»: у главной ядра нет scroll.minus (оформить не выйдет)
        const np = mkComp(); np.scroll = { render: np.scroll.render };
        x.M._onActivity({ type: 'init', component: 'main', object: { source: 'bs_stream_np', activity: { component: np } } });
        // шаг экрана падает: Layer.update ядра бросает
        x.ctx.Lampa.Layer.update = () => { throw new Error('qa layer'); };
        x.M._onActivity({ type: 'start', component: 'full', object: { component: 'full' } });
        const fp1 = mkFull(x);
        x.M._onFull({ type: 'complite', body: x.$(fp1.body), data: { movie: card(560) } });
        t('устойчивость: «Новое и популярное» не оформилось и Layer.update падает — «Стрим» включён, карточка в его виде',
            x.M.on() && !x.M._state.failed && has(fp1.body, 'bs-sf') && has(x.body, 'bs-stream') && has(x.body, 'bs-stream-rail') && has(x.body, 'bs-stream-nohead'));
        t('устойчивость: упавший шаг — в журнале «BS stream <шаг>: …» (видно в «Сообщить о проблеме»)',
            logs.some(l => /^BS stream главная: /.test(l)) && logs.some(l => /^BS stream слой: qa layer/.test(l)) && !logs.some(l => /вид Lampa/.test(l)));
        x.M._onActivity({ type: 'start', component: 'favorite', object: { component: 'favorite', type: 'book', bs_stream: 1 } });
        t('устойчивость: после ошибки следующие экраны тоже в виде «Стрима» (полоса отмечена)', has(x.body, 'bs-stream-list') && has(li(x, 'bs_stream_list'), 'bs-sn--on'));
        let thrown = null;
        try { x.M._state.toggleFollow({ name: 'full_start' }); x.ctx.Lampa.Activity.active = () => { throw new Error('qa active'); }; x.M._state.toggleFollow({ name: 'full_start' }); } catch (e) { thrown = e; }
        t('устойчивость: ошибка в слушателе пульта не уходит в Controller ядра', !thrown && x.M.on());
        // домашняя главная не оформилась — по-прежнему весь вид Lampa (и это в журнале)
        const y = mkStream({ net, store: { bs_home_style: 'stream' } }); y.tick(); y.Y.start(); y.flush();
        const ylog = []; y.ctx.console = { log: (...a) => ylog.push(a.join(' ')) };
        y.M._onActivity({ type: 'init', component: 'main', object: { activity: { component: { html: {} } } } });
        t('устойчивость: домашняя главная не оформилась — вид Lampa, журнал «BS stream вид Lampa: главная: …»', !y.M.on() && ylog.some(l => /^BS stream вид Lampa: главная: /.test(l)));
    }

    // Карточка по макету (Stream-Movie): «Похожее» внизу первого экрана, качество, строка сериала, «Смотреть» всегда с подписью
    {
        const x = mkStream({ net, store: { bs_home_style: 'stream' } }); x.tick(); x.Y.start(); x.flush();
        const fp2 = mkFull(x); x.body.appendChild(fp2.body);
        const rec = { results: many(800, 15) }, sim = { results: many(900, 4) };
        x.M._onFull({ type: 'complite', body: x.$(fp2.body), data: { movie: card(570, { release_quality: 'WEB-DL 2160p' }), recomend: rec, simular: sim } });
        const tiles = fp2.body.querySelectorAll('.bs-sf__tile'), simBox = fp2.body.querySelector('.bs-sf__sim');
        t('карточка: «Похожее» — до 12 кадров 16:9 из рекомендаций, внутри .full-start-new (в наборе пульта кнопок)',
            !!simBox && simBox.parentNode === fp2.body.querySelector('.full-start-new') && tiles.length === 12 && /Похожее/.test(simBox.querySelector('.bs-sf__simtitle').textContent) &&
            /w300\/b800\.jpg/.test(tiles[0].style.backgroundImage) && has(tiles[0], 'selector') && tiles[0].querySelector('.bs-sf__tilename').textContent === 'Фильм 800');
        x.$(tiles[1]).trigger('hover:enter');
        const op = x.calls.push.slice(-1)[0] || {};
        t('карточка: ОК на «Похожем» — открывает ту карточку', op.component === 'full' && op.id === 801);
        t('карточка: качество с карточки Lampa — «4K» плашкой над названием (design2)', /4K/.test(fp2.body.querySelector('.bs-sf__tags').textContent) && !/WEB-DL/.test(fp2.body.querySelector('.bs-sf__tags').textContent) && !/4K/.test(fp2.body.querySelector('.bs-sf__meta').textContent));
        // QA7 #1: ряды Lampa ниже первого экрана в кадрах 16:9 вышли огромными (939×526 при 1920) — оставляем постеры Lampa:
        // те же фильмы уже в «Похожем» первого экрана
        t('QA7 #1: ряды Lampa ниже («Рекомендации», «Похожие») — постеры Lampa, не кадры', !rec.bs_wide && !sim.bs_wide && rec.results.every(c => !(c.params && c.params.style)));
        const fp3 = mkFull(x);
        x.M._onFull({ type: 'complite', body: x.$(fp3.body), data: { movie: { id: 1400, name: 'Сериал', first_air_date: '2019-05-01', number_of_seasons: 3, vote_average: 8 } } });
        t('сериал: строка «N сезонов · год · возраст»; без данных «Похожего» его нет', /^80% рейтинг3 сезона2019/.test(fp3.body.querySelector('.bs-sf__meta').textContent) && !fp3.body.querySelector('.bs-sf__sim'));
        const cssF = x.M._css();
        t('карточка: «Смотреть» Sunic Apps всегда с подписью (Lampa прячет подписи без фокуса — был один значок Z)',
            /\.full-start__button\.bs-watch:after\{content:"Смотреть"/.test(cssF) && /\.full-start__button\.bs-watch>span\{display:none\}/.test(cssF));
        // ревью 2026-12-02 #1: закреплённая человеком кнопка ядра (button--priority без bs-watch, например «Торренты») — своя подпись
        t('ревью карточки #1: чужая главная кнопка (button--priority) — своя подпись видна, не «Смотреть»',
            !/button--priority:after\{content:"Смотреть"/.test(cssF) && !/button--priority>span\{display:none\}/.test(cssF) &&
            /\.full-start__button\.button--priority:not\(\.bs-watch\)>span\{display:inline/.test(cssF));
        // владелец 2026-12-03 (фото с ТВ): пустая полоса между кнопками и «Похожим» — блок прижат к низу целиком, «Похожее» в потоке
        t('карточка: кнопки 84 px при 1920 / 56 при 1280 (2,95em × 1,25em, design2), первый экран на всю высоту, сведения+кнопки+«Похожее» одним блоком у низа',
            /\.bs-sf \.full-start__button,\.bs-sf-btn\{[^}]*height:2\.95em[^}]*font-size:1\.25em/.test(cssF) && /\.bs-sf \.full-start-new\{[^}]*min-height:44em;min-height:-webkit-calc\(100vh/.test(cssF) &&
            /\.bs-sf \.full-start-new\{[^}]*justify-content:flex-end/.test(cssF) && /\.bs-sf__sim\{position:relative;/.test(cssF) && !/\.bs-sf__sim\{[^}]*bottom:/.test(cssF));
        t('карточка: затемнение слева плотное (ночь #0B1326 → .92 на 35%), снизу — ночь под «Похожим»', /\.bs-sf:after\{[^}]*linear-gradient\(90deg,#0B1326 0%,rgba\(11,19,38,\.92\) 35%/.test(cssF) &&
            /\.bs-sf:after\{[^}]*linear-gradient\(0deg,#0B1326 0%,rgba\(11,19,38,\.92\) 22%/.test(cssF));
        // ревью #2: высокий первый экран (длинное название, кнопки в два ряда при 1280×720) — «Похожее» ниже края экрана:
        // фокус на плитке прокручивает карточку ядра ровно настолько, чтобы ряд был виден
        {
            const fp4 = mkFull(x), shifts = [];
            x.ctx.innerHeight = 720;
            x.M._onFull({ type: 'complite', body: x.$(fp4.body), link: { scroll: { shift: v => shifts.push(v), update() {} } }, data: { movie: card(571), recomend: { results: many(820, 5) } } });
            const box4 = fp4.body.querySelector('.bs-sf__sim'), t4 = fp4.body.querySelectorAll('.bs-sf__tile')[0];
            box4.getBoundingClientRect = () => ({ top: 700, bottom: 900 });
            x.$(t4).trigger('hover:focus');
            t('ревью карточки #2: «Похожее» ниже края экрана — фокус на плитке прокручивает карточку (Scroll.shift)', shifts.length === 1 && Math.round(shifts[0]) === 216);
            // тестер 2026-12-03: при 1920 кольцо фокуса на y=1057 — ниже безопасной зоны 95% (1026): ряд поднимается до неё
            x.ctx.innerHeight = 1080; shifts.length = 0;
            box4.getBoundingClientRect = () => ({ top: 860, bottom: 1066 });
            x.$(fp4.body.querySelectorAll('.bs-sf__tile')[1]).trigger('hover:focus');
            t('карточка: «Похожее» у нижнего края (1920) — ряд целиком в безопасной зоне 95% (сдвиг до 1026 px)', shifts.length === 1 && Math.round(shifts[0]) === 40);
        }
        x.M.disable();
        t('карточка: выключили «Стрим» — «Похожего» нет', !fp2.body.querySelector('.bs-sf__sim') && !has(fp2.body, 'bs-sf'));

    }

    // QA7 #2: «Подробно» Lampa (описание спрятано — оно на первом экране) — пульт его не ловит: вниз с «Похожего» сразу дальше
    {
        const x = mkStream({ net, store: { bs_home_style: 'stream' } }); x.tick(); x.Y.start(); x.flush();
        const E = x.document.createElement, mk = (c, p) => { const e = E('div'); e.className = c; if (p) p.appendChild(e); return e; };
        const mkDescr = (tags) => {
            const html = mk('items-line'), txt = mk('full-descr__text selector', html); txt.offsetWidth = 0;
            const tg = tags ? mk('tag-count selector', html) : null; if (tg) tg.offsetWidth = 120;
            const item = { mods: [], use(m) { this.mods.push(m); }, emitted: [], emit(n) { this.emitted.push(n); }, render: js => (js ? html : x.$(html)) };
            return { item, html, txt, tg };
        };
        const run = (dsc, from) => {
            x.M._onFull({ type: 'build', name: 'description', item: dsc.item, body: x.$(E('div')) });
            const ctrl = { toggle() { this.done = 1; } };
            dsc.item.mods.forEach(m => m.onController && m.onController(ctrl));
            x.M._onToggle({ name: from });
            ctrl.toggle(); x.flush();
            return ctrl;
        };
        const d1 = mkDescr(false), c1 = run(d1, 'full_start');
        t('QA7 #2: «Подробно» без видимых пунктов — вниз с «Похожего» проходит дальше (без невидимого фокуса)',
            c1.done === 1 && !has(d1.txt, 'selector') && d1.item.emitted.join() === 'down');
        const d2 = mkDescr(false); run(d2, 'items_line');
        t('QA7 #2: и вверх снизу — тоже мимо (на кнопки)', d2.item.emitted.join() === 'up');
        // ревью 2.4.17 #9: «Подробно» — последний блок карточки: вниз некуда, пульт остался у него — обратно вверх
        const ctl0 = x.ctx.Lampa.Controller.enabled;
        x.ctx.Lampa.Controller.enabled = () => ({ name: 'full_descr' });
        const d5 = mkDescr(false); run(d5, 'full_start');
        x.ctx.Lampa.Controller.enabled = ctl0;
        t('ревью 2.4.17 #9: «Подробно» последний и без пунктов — вниз некуда, фокус не теряется: обратно вверх', d5.item.emitted.join() === 'down,up');
        const d3 = mkDescr(true); run(d3, 'full_start');
        t('QA7 #2: есть «Жанр / Теги» — фокус на них, спрятанное описание не в наборе пульта', !has(d3.txt, 'selector') && has(d3.tg, 'selector') && d3.item.emitted.length === 0);
        x.body.appendChild(d3.html); x.M.disable();
        t('QA7 #2: выключили «Стрим» — описание снова выбирается', has(d3.txt, 'selector'));
        const cssQ = mkStream({ net, store: { bs_home_style: 'stream' } }).M._css();
        // 2026-12-04 (владелец, вкладки сервисов): к ореолу добавлен тёмный контур drop-shadow — постоянный, не на слабом ТВ; blur — по-прежнему нет
        t('QA7 #3: тёмный логотип названия читается — светлый ореол за ним (radial-gradient, без blur; контур drop-shadow — не на слабом ТВ)',
            /\.full-start-new__title img\{[^}]*radial-gradient/.test(cssQ) && !/blur\(/.test(cssQ) && /body\.bs-stream-lite \.bs-sf \.full-start-new__title img\{-webkit-filter:none;filter:none\}/.test(cssQ));
        // логотип в названии ставит плагин позже нас — название не режется по строке (onImg, загрузка картинки на погружении)
        {
            const y = mkStream({ net, store: { bs_home_style: 'stream' } });
            const cap = {}; y.document.addEventListener = (n, f, c) => { if (c) cap[n] = f; };
            y.tick(); y.Y.start(); y.flush();
            const ti = E('div'); ti.className = 'full-start-new__title'; const im = y.document.createElement('img'); ti.appendChild(im); im.naturalWidth = 600; im.naturalHeight = 160;
            if (cap.load) cap.load({ type: 'load', target: im });
            t('QA7 #3: логотип плагина в названии — класс bs-sf__logo (без обрезки), правило с ореолом есть', !!cap.load && has(ti, 'bs-sf__logo') &&
                /\.full-start-new__title\.bs-sf__logo\{overflow:visible/.test(cssQ));
        }
        // QA8: логотип плагина мелкий (300×28: растянут, мутный, тёмный не читается) — название текстом, свой логотип TMDB,
        // если он крупный; крупный логотип плагина — как есть. Логотип не растягиваем и не сдвигаем левее текста.
        {
            const y = mkStream({ net, store: { bs_home_style: 'stream' } });
            const cap = {}; y.document.addEventListener = (n, f, c) => { if (c) cap[n] = f; };
            const imgs = []; y.ctx.Image = function () { this.src = ''; imgs.push(this); };
            y.tick(); y.Y.start(); y.flush();
            const f8 = mkFull(y); y.body.appendChild(f8.body);
            y.M._onFull({ type: 'complite', body: y.$(f8.body), data: { movie: card(880, { title: 'Тринити' }) } });
            const ti8 = f8.body.querySelector('.full-start-new__title');
            const small = y.document.createElement('img'); small.naturalWidth = 300; small.naturalHeight = 28; ti8.appendChild(small);
            if (cap.load) cap.load({ type: 'load', target: small });
            const nm = ti8.querySelector('.bs-sf__tname');
            t('QA8: мелкий логотип плагина — спрятан, название текстом «Тринити»', has(small, 'bs-sf__logo-off') && !!nm && nm.textContent === 'Тринити' && !has(ti8, 'bs-sf__logo'));
            const own = imgs.filter(i => /w500\/ru\.png/.test(i.src)).slice(-1)[0];
            if (own) { own.naturalWidth = 500; own.naturalHeight = 140; own.onload(); }
            t('QA8: вместо мелкого — свой логотип TMDB 500×140 (текст убран)', !!own && own.parentNode === ti8 && !ti8.querySelector('.bs-sf__tname') && has(ti8, 'bs-sf__logo'));
            const f9 = mkFull(y); y.body.appendChild(f9.body);
            y.M._onFull({ type: 'complite', body: y.$(f9.body), data: { movie: card(881) } });
            const ti9 = f9.body.querySelector('.full-start-new__title'), big = y.document.createElement('img'); big.naturalWidth = 600; big.naturalHeight = 160; ti9.appendChild(big);
            cap.load({ type: 'load', target: big });
            t('QA8: крупный логотип плагина — как есть', has(ti9, 'bs-sf__logo') && !has(big, 'bs-sf__logo-off'));
            // ревью 2.4.17 #8: через 1,5 с (кнопки плагинов) спрятанный мелкий логотип не делает название «логотипом» снова
            const fa = mkFull(y); y.body.appendChild(fa.body);
            const act0 = y.ctx.Lampa.Activity.active;
            y.ctx.Lampa.Activity.active = () => ({ activity: { render: () => fa.body } });
            y.M._onFull({ type: 'complite', body: y.$(fa.body), data: { movie: card(882, { title: 'Мелкий' }) } });
            const tia = fa.body.querySelector('.full-start-new__title'), sm = y.document.createElement('img'); sm.naturalWidth = 300; sm.naturalHeight = 28; tia.appendChild(sm);
            cap.load({ type: 'load', target: sm });
            y.flush();
            y.ctx.Lampa.Activity.active = act0;
            t('ревью 2.4.17 #8: мелкий логотип спрятан — через 1,5 с название так и остаётся текстом (без bs-sf__logo)',
                has(sm, 'bs-sf__logo-off') && !has(tia, 'bs-sf__logo') && !!tia.querySelector('.bs-sf__tname'));
            t('QA8: TMDB — из логотипов одного языка берём самый широкий', y.M._pickLogo([{ iso_639_1: 'ru', file_path: '/a.png', width: 300 }, { iso_639_1: 'ru', file_path: '/b.png', width: 1200 }, { iso_639_1: 'en', file_path: '/c.png', width: 2000 }]) === '/b.png');
            const c8 = y.M._css();
            t('QA8: логотип не растягивается и не левее текста', /\.full-start-new__title img,\.bs-sf__logo img\{[^}]*width:auto;height:auto/.test(c8) &&
                !/\.full-start-new__title img\{[^}]*margin-left:-/.test(c8));
        }
        t('QA7 #4: «Еще» (category_full) — отступ слева, подпись «4K» карточки в фокусе не обрезана', /bs-stream-cat [^{]*\.mapping--grid\{[^}]*padding-left:/.test(cssQ));
    }

    // «Фильмы» / «Сериалы» с полосы (экран Lampa 'category') — вид «Стрима»: кадры 16:9, без шапки, свой заголовок
    {
        const x = mkStream({ net, store: { bs_home_style: 'stream' } }); x.tick(); x.Y.start(); x.flush();
        const cat = mkComp(), body0 = x.document.createElement('div'), act0 = x.document.createElement('div');
        act0.className = 'activity'; body0.className = 'activity__body'; act0.appendChild(body0);
        const o = { component: 'category', url: 'movie', title: 'Фильмы - CUB', activity: { component: cat, render: () => x.$(act0) } };
        x.M._onActivity({ type: 'init', component: 'category', object: o });
        x.M._onActivity({ type: 'init', component: 'category', object: o });
        const line = { results: many(700, 8) }, item = { params: { items: { view: 9 } } };
        cat.mods[0].onInstance(item, line);
        x.M._onActivity({ type: 'start', component: 'category', object: o });
        t('категория: один модуль, ряды — кадры 16:9 (стиль wide), не больше 7 в ряд', cat.mods.length === 1 && line.bs_wide === true &&
            line.results.every(c => c.params.style.name === 'wide') && item.params.items.view === 7 && has(cat.html, 'bs-sh'));
        t('категория: без шапки Lampa, заголовок «Фильмы» (без « - CUB»), в полосе отмечены «Фильмы»', has(x.body, 'bs-stream-cat') && has(x.body, 'bs-stream-nohead') &&
            body0.getAttribute('data-bs-title') === 'Фильмы' && has(li(x, 'movie'), 'bs-sn--on'));
        const cssC = x.M._css();
        t('категория: тёмный фон и заголовок из data-bs-title', /body\.bs-stream-rail\.bs-stream-cat [^{]*\.activity__body:before\{content:attr\(data-bs-title\)/.test(cssC));
        x.M._onActivity({ type: 'start', component: 'main', object: { component: 'main' } });
        t('категория: ушли — класс снят', !has(x.body, 'bs-stream-cat'));
        x.ctx.Lampa.Activity.all = () => [o];
        x.M.disable();
        const line2 = { results: many(750, 8) };
        cat.mods[0].onInstance({ params: { items: { view: 9 } } }, line2);
        t('ревью карточки #4: выключили «Стрим» — экраны категорий в истории без вида «Стрима», ряды снова постерами',
            !has(cat.html, 'bs-sh') && !has(cat.html, 'bs-sh--cat') && !cat.__bsStyle && !line.bs_wide && line.results.every(c => !(c.params && c.params.style)) && !line2.bs_wide);
    }

    // Поиск Lampa из всего меню («Ещё» → «Поиск») — экран поиска «Стрима»; на телефоне — как в Lampa
    {
        const x = mkStream({ net, store: { bs_home_style: 'stream' } }); x.tick(); x.Y.start(); x.flush();
        const menuFn = () => x.calls.follow.indexOf('menu') >= 0;
        let ab = 0;
        x.M._state.menuFollow({ type: 'action', action: 'search', abort: () => ab++ });
        const pushed = x.calls.push.slice(-1)[0] || {};
        t('поиск из меню Lampa: пункт отменён (abort), открыт свой экран поиска', menuFn() && ab === 1 && pushed.component === 'bs_stream_search');
        x.M._state.menuFollow({ type: 'action', action: 'movie', abort: () => ab++ });
        t('поиск из меню Lampa: другие пункты — как были', ab === 1);
        const ph = mkStream({ net, store: { bs_home_style: 'stream' }, lampa: { Platform: { screen: () => false } } }); ph.tick(); ph.Y.start(); ph.flush();
        let ab2 = 0; ph.M._state.menuFollow({ type: 'action', action: 'search', abort: () => ab2++ });
        t('поиск из меню Lampa: телефон (без полосы) — поиск Lampa', ab2 === 0);
        // ревью #5: поиск «Стрима» уже открыт — второй такой экран не открываем
        const n0 = x.calls.push.length;
        x.ctx.Lampa.Activity.active = () => ({ component: 'bs_stream_search' });
        x.M._state.menuFollow({ type: 'action', action: 'search', abort: () => ab++ });
        x.M.openSearch();
        t('ревью карточки #5: поиск «Стрима» уже на экране — второй не открывается', x.calls.push.length === n0 && ab === 2);
    }

    // ревью #3: «Новое и популярное» / вторая главная не оформились — помечены, bsstyle не перестраивает их по кругу
    {
        const x = mkStream({ net, store: { bs_home_style: 'stream' } }); x.tick(); x.Y.start(); x.flush();
        x.M._onActivity({ type: 'init', component: 'main', object: { activity: { component: mkComp() } } });
        const np = { html: x.document.createElement('div'), mods: [] };
        const o = { component: 'main', source: 'bs_stream_np', activity: { component: np } };
        x.M._onActivity({ type: 'init', component: 'main', object: o });
        t('ревью карточки #3: не оформилась вторая главная — помечена «stream» (bsstyle не зовёт Activity.replace по кругу)', np.__bsStyle === 'stream' && x.M.on());
    }
    // 9. задача 21 (владелец 2026-12-04): плавная смена вкладок сервисов — память рядов между запусками, загрузка заранее
    //    по остановке фокуса (и её отмена), один кадр афиши заранее, «Плавный режим» — только ряды
    {
        const cardsOf = (from, n, o) => Array.from({ length: n }, (_, i) => Object.assign({ id: from + i, name: 'Сериал ' + (from + i), original_name: 'Show', poster_path: '/p' + (from + i) + '.jpg', backdrop_path: '/b' + (from + i) + '.jpg',
            first_air_date: '2026-01-01', vote_average: 7.1, genre_ids: [18], overview: 'О'.repeat(600), popularity: 5, vote_count: 9, junk: { big: 'x'.repeat(500) } }, o || {}));
        const NOW = Date.now();
        {   // память между запусками: срок, «показать и обновить», обрезка карточек, предел рядов и размера, полное хранилище
            const st = {}, X = load('bsstream.js', 'BSStream', st), V = X.M._svc, T = V.store, p = V.path(V.list[0], 'tv', 'top');
            T.put(p, cardsOf(1, 25), NOW); T.save();
            const saved = JSON.parse(st.bs_svc_rows || '{}'), c0 = saved[p] && saved[p].r[0];
            t('память рядов: ряд записан в localStorage (bs_svc_rows), не больше 20 карточек, только нужные поля, описание до 220 знаков',
                !!c0 && saved[p].r.length === 20 && c0.id === 1 && c0.backdrop_path === '/b1.jpg' && c0.overview.length === 220 && !('junk' in c0) && !('popularity' in c0) && !('vote_count' in c0));
            const Y = load('bsstream.js', 'BSStream', st).M._svc.store;
            t('память рядов: свежий ряд (10 мин) — есть и обновлять не надо; старше 30 мин — есть, но пора обновить',
                !!Y.get(p, NOW + 600000) && Y.get(p, NOW + 600000).old === false && Y.get(p, NOW + 600000).r.length === 20 && Y.get(p, NOW + 3600000).old === true);
            t('память рядов: старше 6 ч — нет; часы ушли назад — нет; чужой ключ — нет', Y.get(p, NOW + T.TTL + 1) === null && Y.get(p, NOW - 60000) === null && Y.get('нет', NOW) === null && T.TTL === 6 * 3600000);
            const all = {};
            for (let i = 0; i < 40; i++) all['k' + i] = { t: NOW - i * 1000, r: cardsOf(i * 100, 3).map(T.slim) };
            all.old = { t: NOW - T.TTL - 5, r: [] };
            const packed = JSON.parse(T.pack(all, NOW)), keys = Object.keys(packed);
            t('память рядов: не больше ' + T.KEEP + ' рядов — остаются самые свежие, просроченные уходят', keys.length === T.KEEP && keys.indexOf('k0') >= 0 && keys.indexOf('k' + (T.KEEP - 1)) >= 0 && keys.indexOf('k' + T.KEEP) < 0 && keys.indexOf('old') < 0 && Object.keys(all).length === T.KEEP);
            const big = {};
            for (let i = 0; i < 16; i++) big['b' + i] = { t: NOW - i * 1000, r: cardsOf(i * 100, 20, { name: 'Н'.repeat(300) }).map(T.slim) };
            const bp = T.pack(big, NOW);
            t('память рядов: строка не длиннее ' + T.BYTES + ' знаков — лишние (самые старые) ряды уходят', bp.length <= T.BYTES && Object.keys(JSON.parse(bp)).length < 16 && !!JSON.parse(bp).b0);
            const full = { getItem: () => '{bad json', setItem() { throw new Error('QuotaExceededError'); }, removeItem() {} };
            const Z = load('bsstream.js', 'BSStream', {}); Z.w.localStorage = full;
            let threw = false;
            try { Z.M._svc.store.put(p, cardsOf(1, 3), NOW); Z.M._svc.store.save(); Z.M._svc.store.get(p, NOW); } catch (e) { threw = true; }
            t('память рядов: хранилище полно или испорчено — без ошибок (живём без памяти между запусками)', !threw);
        }
        // свои часы и сеть с отложенными ответами
        const clock = x => {
            const q = []; let now = 0, id = 0;
            const t0 = Date.now();                               // часы плагина идут вместе с таймерами
            x.ctx.Date = Object.assign(function (v) { return v === undefined ? new Date(t0 + now) : new Date(v); }, { now: () => t0 + now, parse: Date.parse });
            x.ctx.setTimeout = (f, ms) => { q.push({ f, at: now + (ms || 0), id: ++id }); return id; };
            x.ctx.clearTimeout = i => { const k = q.findIndex(e => e.id === i); if (k >= 0) q.splice(k, 1); };
            return { go(ms) { const end = now + ms; for (;;) { q.sort((a, b) => a.at - b.at || a.id - b.id); if (!q.length || q[0].at > end) break; const e = q.shift(); now = e.at; e.f(); } now = end; } };
        };
        const mk = (store, lite) => {
            const reqs = [], clears = [], imgs = [], rep = [];
            function Reguest() { this.timeout = () => {}; this.clear = () => clears.push(this); this.silent = (u, ok, err) => reqs.push({ u, ok, err, net: this }); }
            const x = mkStream({ net, qs: true, store: Object.assign({ bs_home_style: 'stream', bs_svc_mine: JSON.stringify(['netflix', 'amazon']), bs_svc_mig1: '1' }, lite ? { bs_smooth: 'true' } : {}, store || {}), lampa: { Reguest } });
            x.tick(); x.Y.start(); x.flush();
            const ck = clock(x);
            x.ctx.Image = function () { imgs.push(this); this.src = ''; this.complete = false; this.naturalWidth = 0; this.decode = () => ({ then: (ok, no) => { this.ok = ok; this.no = no; } }); };
                        return { x, V: x.M._svc, reqs, clears, imgs, rep, ck };
        };
        const answer = (rq, from) => rq.ok({ results: cardsOf(from || 1, 12) });
        {   // ряд из памяти между запусками — без сети; постарше — сразу и тихое обновление
            const p0 = load('bsstream.js', 'BSStream').M._svc, nf = p0.list[0], path = p0.path(nf, 'tv', 'top');
            const fresh = {}; fresh[path] = { t: NOW - 60000, r: cardsOf(50, 12) };
            const a = mk({ bs_svc_rows: JSON.stringify(fresh) });
            let got = null; a.V.row(a.V.list[0], 'tv', 'top', r => { got = r; });
            t('память рядов: после запуска ряд есть сразу и без запроса (топ — 10 карточек)', !!got && got.length === 10 && got[0].id === 50 && a.reqs.length === 0);
            const old = {}; old[path] = { t: NOW - 45 * 60000, r: cardsOf(50, 12) };
            const b = mk({ bs_svc_rows: JSON.stringify(old) });
            let g1 = null, g2 = null; b.V.row(b.V.list[0], 'tv', 'top', r => { g1 = r; }); b.V.row(b.V.list[0], 'tv', 'top', r => { g2 = r; });
            t('память рядов: ряду 45 мин — показываем сразу, а из сети обновляем один раз', !!g1 && g1[0].id === 50 && !!g2 && b.reqs.length === 1);
            answer(b.reqs[0], 900);
            let g3 = null; b.V.row(b.V.list[0], 'tv', 'top', r => { g3 = r; });
            t('память рядов: обновление пришло — следующий показ уже свежий, новых запросов нет', !!g3 && g3[0].id === 900 && b.reqs.length === 1);
        }
        {   // один запрос на ряд; отмена запроса «заранее»
            const a = mk(), nf = a.V.list[0], path = a.V.path(nf, 'tv', 'top');
            a.V.row(nf, 'tv', 'top', null, true);
            t('заранее: ряд запрошен', a.reqs.length === 1);
            t('заранее: фокус ушёл — запрос забыт (Reguest.clear), ответ не разбирается и в память не попадает',
                a.V.flyDrop(path) === true && a.clears.length === 1 && (answer(a.reqs[0]), !(a.x.M._state.svcCache || {})[path]) && a.V.flyDrop(path) === false);
            let n = 0, last = null;
            a.V.row(nf, 'tv', 'top', null, true);
            a.V.row(nf, 'tv', 'top', r => { n++; last = r; });
            t('заранее: тот же ряд понадобился главной, пока он в пути, — второй запрос не шлём, а отменить его уже нельзя', a.reqs.length === 2 && a.V.flyDrop(path) === false && a.clears.length === 1);
            answer(a.reqs[1], 7);
            t('заранее: ответ пришёл — главная получила ряд один раз', n === 1 && last.length === 10 && last[0].id === 7);
        }
        {   // что грузить заранее
            const P = mk().V.prePlan;
            t('заранее: кнопка зажата, вкладка уже выбрана или «＋ Мои сервисы» — ничего', P({ rep: true }) === 'none' && P({ on: true }) === 'none' && P({ mine: true }) === 'none' && P(null) === 'none');
            t('заранее: обычный ТВ — ряды и кадр афиши; «Плавный режим» и «без анимации» — только ряды', P({}) === 'all' && P({ lite: true }) === 'data' && P({ noAnim: true }) === 'data');
        }
        {   // svcPre: ряды и ОДИН кадр афиши; отмена; срок хранения
            const a = mk();
            a.V.pre('netflix', '', 'all');
            t('заранее: вкладка Netflix — запросы всех её рядов (4), картинки пока нет', a.reqs.length === 4 && a.imgs.length === 0 && a.V.preState.key === 'netflix|tv');
            answer(a.reqs[0]);
            const im1 = a.imgs[0];
            t('заранее: первый ряд пришёл — грузится один кадр афиши (первая карточка с кадром)', a.imgs.length === 1 && /\/b1\.jpg$/.test(im1.src) && a.V.preState.url === im1.src);
            a.V.pre('netflix', '', 'all');
            t('заранее: повторно для той же вкладки — ничего нового', a.reqs.length === 4 && a.imgs.length === 1);
            a.V.pre('amazon', '', 'all');
            t('заранее: фокус на другой вкладке — запросы прежней забыты (3 в пути), её картинка оборвана (src = ""), новых кадров пока нет',
                a.clears.length === 3 && im1.src === '' && a.V.preState.key === 'amazon|tv' && a.V.preState.img === null && a.reqs.length === 8);
            answer(a.reqs[4], 300);
            const im2 = a.imgs[1];
            t('заранее: больше одного кадра не держим', a.imgs.length === 2 && a.imgs.filter(i => i.src).length === 1 && /\/b300\.jpg$/.test(im2.src));
            t('заранее: главной нужен этот кадр — отдаём его (он больше не «заранее»); другой адрес — нет', a.V.preTake('https://other/x.jpg') === null && a.V.preTake(im2.src) === im2 && a.V.preState.img === null);
            a.V.preDrop(true);
            a.V.pre('netflix', 'movie', 'all');
            answer(a.reqs[a.reqs.length - 4], 500);
            const im3 = a.imgs[2];
            a.V.preState.hold = true;
            a.V.preDrop(false);
            t('заранее: на вкладку уже переходим (hold) — уход фокуса её загрузку не отменяет', !!im3 && im3.src !== '' && a.V.preState.key === 'netflix|movie');
            a.ck.go(10001);
            t('заранее: не понадобилось за 10 с — освобождаем (картинка оборвана, ссылок нет)', im3.src === '' && a.V.preState.key === '' && a.V.preState.img === null && a.V.preState.paths.length === 0);
            const b = mk();
            b.V.pre('netflix', '', 'data');
            answer(b.reqs[0]);
            t('заранее, «Плавный режим»: только первые два ряда, без картинки', b.reqs.length === 2 && b.imgs.length === 0);
            const c = mk();
            c.V.pre('netflix', '', 'none'); c.V.pre('нет такого', '', 'all');
            t('заранее: «ничего» и неизвестная вкладка — ни запросов, ни картинок', c.reqs.length === 0 && c.imgs.length === 0 && c.V.preState.key === '');
        }
        {   // кадр готов только после decode(); без decode — onload и следующий кадр
            const a = mk(), im = new a.x.ctx.Image(), res = [];
            a.V.heroLoad(im, 'https://img/a.jpg', ok => res.push(ok));
            t('кадр афиши: загрузка начата, до decode() не готов', im.src === 'https://img/a.jpg' && res.length === 0 && typeof im.ok === 'function');
            im.ok();
            t('кадр афиши: decode() выполнен — готов (один раз)', res.join() === 'true' && (im.ok(), res.length === 1) && im.bsReady === true);
            const r2 = []; a.V.heroLoad(im, 'https://img/a.jpg', ok => r2.push(ok));
            t('кадр афиши: уже декодированный — готов сразу', r2.join() === 'true');
            const old = { src: '' }, r3 = [];
            a.V.heroLoad(old, 'https://img/b.jpg', ok => r3.push(ok));
            old.onload();
            t('кадр афиши: движок без decode() — после onload и следующего кадра', r3.length === 0 && (a.ck.go(20), r3.join() === 'true'));
            const bad = { src: '' }, r4 = [];
            a.V.heroLoad(bad, 'https://img/c.jpg', ok => r4.push(ok)); bad.onerror();
            t('кадр афиши: не загрузился — отказ', r4.join() === 'false');
            const im5 = new a.x.ctx.Image(), r5 = [];
            a.V.heroLoad(im5, 'https://img/d.jpg', ok => r5.push(ok));
            a.V.heroFree(im5); im5.no(new Error('abort'));
            t('кадр афиши: загрузку оборвали (src = "") — картинка отпущена', im5.src === '' && im5.onload === null && !im5.bsReady);
        }
        // главная вкладки Prime Video: фокус на «Netflix»
        const home = (lite) => {
            const a = mk(null, lite), x = a.x, R = { adds: {}, toggles: [] };
            x.ctx.Lampa.Controller.add = (n, c) => { R.adds[n] = c; };
            x.ctx.Lampa.Controller.toggle = n => R.toggles.push(n);
            const html = x.document.createElement('div'), sc = x.document.createElement('div'); sc.className = 'scroll'; html.appendChild(sc);
            const obj = { component: 'main', source: 'bs_stream_svc', bs_svc: 'amazon', bs_svc_kind: 'tv' };
            const cp = { html, object: obj, scroll: { minus() {}, render: () => sc }, mods: [], use(m) { this.mods.push(m); }, items: [], active: 0 };
            obj.activity = { component: cp };
            x.ctx.Lampa.Activity.active = () => obj;
            x.ctx.Lampa.Activity.replace = o => a.rep.push(o);
            x.M._onActivity({ type: 'init', component: 'main', object: obj });
            const md = cp.mods[0]; md.onCreate.call(cp);
            a.reqs.length = 0;                                   // запрос афиши самой вкладки Prime Video — не про загрузку заранее
            const ctrl = { toggle() {} }; md.onController.call(cp, ctrl);
            x.M._state.tabsFocus = 'tab:amazon'; ctrl.toggle();     // пульт на вкладках
            const tabEl = k => html.querySelectorAll('.bs-tab').find(e => e.getAttribute('data-tab') === k);
            return Object.assign(a, { md, cp, R, focus: k => x.$(tabEl(k)).trigger('hover:focus'), ok: k => x.$(tabEl(k)).trigger('hover:enter'), S: x.M._state });
        };
        {
            const a = home();
            t('вкладки: пульт на вкладках (свой контроллер)', a.R.toggles.slice(-1)[0] === 'bs_stream_tabs' && !!a.R.adds.bs_stream_tabs);
            a.focus('tab:netflix'); a.ck.go(149);
            t('остановка фокуса: до 150 мс ничего не грузим', a.reqs.length === 0 && a.imgs.length === 0);
            a.ck.go(1);
            t('остановка фокуса: 150 мс — ряды Netflix грузятся заранее', a.reqs.length === 4 && a.reqs.every(r => /with_networks=213/.test(r.u)) && a.rep.length === 0);
            a.focus('tab:all');
            t('остановка фокуса: фокус ушёл на другую вкладку — запросы забыты', a.clears.length === 4 && a.V.preState.key === '');
            a.ck.go(100); a.focus('tab:netflix'); a.ck.go(100); a.focus('tab:all'); a.ck.go(100); a.focus('tab:mine'); a.ck.go(2000);
            t('остановка фокуса: проходим вкладки быстрее 150 мс — ни одного запроса; «＋ Мои сервисы» и выбранная вкладка — ничего', a.reqs.length === 4 && a.rep.length === 0);
            a.S.keyRep = true; a.focus('tab:netflix'); a.ck.go(160);
            t('остановка фокуса: кнопка зажата — ничего не грузим', a.reqs.length === 4);
            a.S.keyRep = false; a.ck.go(140);
            t('остановка фокуса: кнопку отпустили — грузим', a.reqs.length === 8);
            a.reqs.slice(4).forEach((r, i) => answer(r, 100 + i * 20));
            t('остановка фокуса: первый ряд пришёл — один кадр афиши заранее', a.imgs.filter(i => i.src).length === 1);
            a.imgs.filter(i => i.src)[0].ok();                   // кадр декодирован
            a.ck.go(150);
            // 2.4.25 (владелец 2026-12-05): экран меняет только ОК; фокус на вкладке — только загрузка заранее
            t('2.4.25: фокус простоял на вкладке 400 мс — экран не сменился (только загрузка заранее, не придержана)',
                a.rep.length === 0 && !a.V.ghost.go && /^netflix/.test(a.V.preState.key) && a.V.preState.hold === false && a.imgs.filter(i => i.src).length === 1);
            a.ck.go(1100);
            const tabOn = k => /(^| )bs-tab--on( |$)/.test(a.cp.html.querySelectorAll('.bs-tab').find(e => e.getAttribute('data-tab') === k).className);
            t('2.4.25: фокус простоял на вкладке 1,5 с — экран не сменился; выбранной остаётся Prime Video',
                a.rep.length === 0 && !a.V.ghost.go && a.x.store.bs_svc_tab !== 'netflix' && tabOn('tab:amazon') && !tabOn('tab:netflix'));
            const n0 = a.reqs.length;
            a.ok('tab:netflix'); a.ck.go(300);
            t('2.4.25: ОК на вкладке — смена на Netflix из загруженного заранее (новых запросов нет)',
                a.rep.length === 1 && a.rep[0].bs_svc === 'netflix' && a.rep[0].source === 'bs_stream_svc' && a.reqs.length === n0 && a.imgs.filter(i => i.src).length === 1 && a.x.store.bs_svc_tab === 'netflix');
        }
        {
            const a = home();
            a.focus('tab:netflix'); a.ok('tab:netflix');
            t('ОК на вкладке: в самом нажатии главную не перестраиваем (только после кадра)', a.rep.length === 0 && !!a.V.ghost.go);
            a.ok('tab:all');
            a.ck.go(700);
            t('ОК на вкладке: два ОК подряд — одна перестройка, на последнюю вкладку', a.rep.length === 1 && a.rep[0].bs_svc === '' && a.rep[0].bs_all === true && a.V.ghost.go === null);
            {   // сначала афиша, потом перестройка: ждём ряд афиши (до 500 мс) и её кадр (до 350 мс), не дольше
                const w = home();
                w.ok('tab:netflix'); w.ck.go(100);
                t('смена вкладки: рядов новой вкладки ещё нет — запрошены (4), перестройку придерживаем', w.reqs.length === 4 && w.rep.length === 0 && w.V.preState.hold === true);
                w.ck.go(450);
                t('смена вкладки: ряд афиши не пришёл за 500 мс — перестраиваем, не ждём дальше', w.rep.length === 1 && w.rep[0].bs_svc === 'netflix');
                const v = home();
                v.ok('tab:netflix'); v.ck.go(100);
                v.reqs.forEach((r, i) => answer(r, 100 + i * 20));
                v.ck.go(200);
                t('смена вкладки: ряды пришли, кадр афиши грузится — ждём кадр', v.rep.length === 0 && v.imgs.filter(i => i.src).length === 1);
                v.imgs.filter(i => i.src)[0].ok(); v.ck.go(40);
                t('смена вкладки: кадр декодирован — через кадр экрана перестраиваем; кадр остаётся один (его заберёт новая главная)', v.rep.length === 1 && v.imgs.filter(i => i.src).length === 1 && v.V.preState.ready === true);
                const u = home();
                u.ok('tab:netflix'); u.ck.go(100);
                u.reqs.forEach((r, i) => answer(r, 100 + i * 20));
                u.ck.go(340);
                const before = u.rep.length; u.ck.go(30);
                t('смена вкладки: кадр афиши не успел за 350 мс — перестраиваем без него', before === 0 && u.rep.length === 1);
                const l = home(true);
                l.ok('tab:netflix'); l.ck.go(40);
                t('смена вкладки, «Плавный режим»: не ждём ни рядов, ни кадра (кадр заранее не грузим)', l.rep.length === 1 && l.imgs.filter(i => i.src).length === 0 && l.reqs.length === 2);
            }
            const b = home();
            b.ok('tab:netflix');
            b.x.ctx.Lampa.Activity.active = () => ({ component: 'full' });
            b.ck.go(200);
            t('ОК на вкладке: экран успели сменить (Назад, карточка) — перестройки нет', b.rep.length === 0 && b.V.ghost.go === null);
            const c = home();
            c.ok('tab:netflix'); c.V.go('amazon', 'tv', ''); c.ck.go(200);
            t('смена вкладки: передумали (снова текущая вкладка) — назначенная смена отменена', c.rep.length === 0 && c.V.ghost.go === null);
        }
        {   // тестер 2.4.22 №5: нажатия, пока главная перестраивается, не теряются
            const a = home();
            a.focus('tab:netflix'); a.ok('tab:netflix');         // ОК на Netflix — смена назначена, ряды ещё идут
            a.ck.go(450); a.focus('tab:all'); a.ck.go(100);      // «влево» пришло, пока ждали ряды
            t('тестер 2.4.22 №5: фокус ушёл дальше, пока смена вкладки ждала ряды — новая главная ставит фокус туда, где он сейчас',
                a.rep.length === 1 && a.rep[0].bs_svc === 'netflix' && a.S.tabsFocus === 'tab:all');
            const b = home();
            b.focus('tab:netflix'); b.ok('tab:netflix'); b.ck.go(700);
            const was = b.S.tabsFocus;
            b.md.onDestroy.call(b.cp);                            // Activity.replace: прежняя главная закрыта, пульт ещё у её строки
            b.R.adds.bs_stream_tabs.right(); b.R.adds.bs_stream_tabs.right();
            t('тестер 2.4.22 №5: «вправо» ×2 в перестройку главной — новая главная поставит фокус на две вкладки правее',
                b.rep.length === 1 && was === 'tab:netflix' && b.S.tabsFocus === 'tab:mine');
            b.R.adds.bs_stream_tabs.left();
            t('тестер 2.4.22 №5: и «влево» в перестройку — тоже', b.S.tabsFocus === 'tab:amazon');
            // 2.4.25: ОК в перестройку главной — на ту вкладку, куда ушёл фокус (не теряем: смена только по ОК)
            const nm = { component: 'main', source: 'bs_stream_svc', bs_svc: 'netflix', bs_svc_kind: 'tv' }; b.x.ctx.Lampa.Activity.active = () => nm;   // уже новая главная (Netflix)
            b.ok('tab:netflix');                                 // ОК приходит на прежнюю вкладку в фокусе (визуально фокус не двигали)
            b.ck.go(700);
            t('2.4.25: ОК в перестройку главной — смена на вкладку, куда ушёл фокус (Prime Video)', b.rep.length === 2 && b.rep[1].bs_svc === 'amazon');
        }
        {   // 2.4.24 (владелец 2026-12-05): капсула «Сериалы · Фильмы» — второй строкой; пульт по двум строкам
            const a = home();
            a.x.ctx.Lampa.Controller.collectionFocus = el => { if (el) a.x.$(el).trigger('hover:focus'); };
            const T = () => a.R.adds.bs_stream_tabs, now = () => a.S.tabNow;
            const sub = a.cp.html.querySelector('.bs-tabs__sub');
            t('2.4.24: у Prime Video капсула — в .bs-tabs строкой под окном ленты (bs-tabs--sub), не в ленте',
                !!sub && /bs-tabs--sub/.test(sub.parentNode.className) && !a.cp.html.querySelector('.bs-tabs__in .bs-tabs__sub'));
            T().down();
            t('2.4.24: «вниз» со строки вкладок — на выбранный вид капсулы', now() === 'sub:tv');
            T().right(); const r1 = now(); T().right(); const r2 = now(); T().left();
            t('2.4.24: «вправо» / «влево» — только по капсуле (со второго вида «вправо» никуда)', r1 === 'sub:movie' && r2 === 'sub:movie' && now() === 'sub:tv');
            T().right(); a.ck.go(1500);
            t('2.4.25: фокус простоял на «Фильмы» в капсуле 1,5 с — вид не сменился', now() === 'sub:movie' && a.rep.length === 0 && !a.V.ghost.go);
            T().left();
            T().up();
            t('2.4.24: «вверх» с капсулы — на выбранную вкладку (фокуса на строке ещё не было)', now() === 'tab:amazon');
            a.focus('tab:netflix'); a.ck.go(1500);
            t('2.4.25: фокус простоял на чужой вкладке (Netflix) 1,5 с — экран не сменился', a.rep.length === 0 && !a.V.ghost.go);
            T().down();
            t('2.4.25: «вниз» с невыбранной вкладки — на капсулу ПОКАЗАННОГО сервиса (Prime Video · Сериалы), смены нет', now() === 'sub:tv' && a.rep.length === 0);
            T().up();
            t('2.4.24: «вверх» с капсулы — на вкладку, где был фокус', now() === 'tab:netflix');
            T().right(); const rr = now(); T().down(); T().down();
            t('2.4.24: «вправо» со строки вкладок — по строке (не на капсулу); «вниз» с капсулы — с вкладок уходим (на афишу / ряды)', rr !== 'tab:netflix' && /^tab:/.test(rr) && now() === '');   // leaveTabs: S.tabNow снят (в макете афиши и рядов нет — снова строка)
            a.cp.bsTabs(); T().toggle();
            t('2.4.24: «вниз» из меню сверху (toTabs(\'\', top)) — на строку вкладок, даже если фокус был на капсуле', /^tab:/.test(now()) && a.R.toggles.slice(-1)[0] === 'bs_stream_tabs');
            T().down(); a.cp.bsTabs(); T().toggle();
            t('2.4.24: фокус на капсуле, «вниз» из меню — на вкладку строки, где был фокус', now() === rr);
            const was = now();
            a.md.onDestroy.call(a.cp);
            let threw = false; try { T().down(); T().up(); } catch (e) { threw = true; }
            t('2.4.24: главную закрыли (перестройка) — «вверх» / «вниз» на её строке ничего не делают', !threw && now() === was);
        }
        {   // ревью 2.4.24: «вниз» на капсулу прежней главной, пока идёт смена вкладки, — вид новой вкладки не меняется
            const a = home();
            a.focus('tab:netflix'); a.ok('tab:netflix');         // ОК: смена на Netflix назначена, ряды ещё идут
            a.S.tabNow = 'sub:movie';                            // «вниз»: фокус на капсуле прежней главной (там выбран вид «Фильмы»)
            a.ck.go(700);
            t('ревью 2.4.24: фокус на капсуле прежней главной — новая главная (Netflix · Сериалы) ставит фокус на свою капсулу с выбранным видом, не на «Фильмы»',
                a.rep.length === 1 && a.rep[0].bs_svc === 'netflix' && a.rep[0].bs_svc_kind === 'tv' && a.S.tabsFocus === 'sub:tv');
            const b = home();
            b.focus('tab:all'); b.ok('tab:all');
            b.S.tabNow = 'sub:movie';
            b.ck.go(700);
            t('ревью 2.4.24: у новой вкладки капсулы нет («Всё») — фокус на назначенную вкладку', b.rep.length === 1 && b.S.tabsFocus === 'tab:all');
        }
        {   // тестер 2.4.22 №4: «вниз» из меню сверху на главной со строкой вкладок — на вкладки (не на «Смотреть»)
            const a = home();
            a.R.toggles.length = 0;
            a.x.ctx.Lampa.Activity.active = () => ({ component: 'main', source: 'tmdb', activity: { component: a.cp } });
            a.x.M._state.live = 'bs_stream_bill';
            a.x.M._top.go('home');                               // «Для вас» уже открыт — ОК на нём = «вниз» (topDown)
            t('тестер 2.4.22 №4: «вниз» из меню — на строку вкладок сервисов', typeof a.cp.bsTabs === 'function' && a.R.toggles.slice(-1)[0] === 'bs_stream_tabs');
            const css5 = a.x.M._css();
            // (владелец 2026-12-05, 2.4.24: капсула «Сериалы · Фильмы» — не в ленте, а своей строкой под окном ленты)
            const sub5 = a.cp.html.querySelectorAll('.bs-tabs__sub')[0];
            t('тестер 2.4.22 №2 / 2.4.24: строка вкладок — до безопасной зоны справа, лента едет за фокусом (transform) в окне .bs-tabs__vp; «Сериалы · Фильмы» — вне ленты, строкой ниже; край с вкладками за ним — в тени (только opacity)',
                /(^|\n|\})\.bs-tabs\{position:absolute;left:2\.4em;right:4\.3em;[^}]*white-space:nowrap;/.test(css5) && /(^|\n|\})\.bs-tabs__vp\{position:relative;overflow:hidden;white-space:nowrap\}/.test(css5) &&
                /(^|\n|\})\.bs-tabs__in\{position:relative;display:inline-block;[^}]*white-space:nowrap;-webkit-transition:-webkit-transform \.2s/.test(css5) &&
                /\.bs-tabs--more-l:before,\.bs-tabs--more-r:after\{opacity:1\}/.test(css5) &&
                a.cp.html.querySelectorAll('.bs-tabs__in').length === 1 && !!sub5 && /(^| )bs-tabs( |$)/.test(sub5.parentNode.className) && /bs-tabs--sub/.test(sub5.parentNode.className) &&
                /bs-tabs__vp/.test(a.cp.html.querySelector('.bs-tabs__in').parentNode.className));
            // тестер 2.4.25: выбранная вкладка без фокуса (плашка) к фону строки вкладок — не меньше 3 : 1 (не-текст, WCAG 1.4.11)
            const lum5 = h => { const c = [1, 3, 5].map(k => parseInt(h.substr(k, 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4))); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
            const on5 = (/\.bs-tab--on\{[^}]*background:(#[0-9A-Fa-f]{6})/.exec(css5) || [])[1], row5 = (/\.bs-tabs__row,\.bs-tabs__sub\{[^}]*background:(#[0-9A-Fa-f]{6})/.exec(css5) || [])[1];
            const cr5 = on5 && row5 ? (Math.max(lum5(on5), lum5(row5)) + 0.05) / (Math.min(lum5(on5), lum5(row5)) + 0.05) : 0;
            t('тестер 2.4.25: выбранная вкладка (' + on5 + ') к фону строки (' + row5 + ') — ' + cr5.toFixed(2) + ' : 1, не меньше 3 : 1', cr5 >= 3);
        }
        {
            const a = home(true);
            a.focus('tab:netflix'); a.ck.go(150);
            a.reqs.forEach((r, i) => answer(r, 100 + i * 20));
            t('«Плавный режим»: по остановке фокуса — только два ряда, без картинки', a.reqs.length === 2 && a.imgs.filter(i => i.src).length === 0);
            const src6 = fs.readFileSync(path.join(SRC, 'bsstream.js'), 'utf8');
            const drop6 = (/function tabGhostDrop\(now\) \{[\s\S]*?\n    \}/.exec(src6) || [''])[0];
            t('заготовку вкладки убираем сразу, без растворения (двух слоёв текста со сдвигом не бывает ни в одном кадре)', /\n        gone\(\);\n/.test(drop6) && !/opacity:0|setTimeout\(gone/.test(drop6));
            const fill6 = (/function tabGhostFill\(sh, s, kind\) \{[\s\S]*?\n    \}/.exec(src6) || [''])[0];
            t('в заготовке вкладки нет текста афиши и кнопок (только вкладки, пустые места и кадр); текст новой главной проявляется после снятия заготовки',
                !!fill6 && !/Смотреть|Подробнее|bs-sh__name/.test(fill6) && !/function tabGhostHero/.test(src6) && /addClass\('bs-sh__info--in'\)/.test(drop6) &&
                /\.bs-sh__info--in\{-webkit-animation:bs-gh-in \.2s linear both;animation:bs-gh-in \.2s linear both\}/.test(a.x.M._css()) && /body\.bs-stream-lite \.bs-sh__info--in,body\.no--animation \.bs-sh__info--in\{-webkit-animation:none;animation:none\}/.test(a.x.M._css()));
            t('новая главная под заготовкой встаёт сразу на место: без «въезда» ядра и без проявления экрана; переход экрана возвращаем',
                /function tabGhostCalm\(el\) \{[\s\S]{0,400}transition:none[\s\S]{0,300}\.activity__body[\s\S]{0,200}animation:none/.test(src6) && /G\.act\.style\.transition = ''/.test(drop6) &&
                /function tabGhostWatch\(\) \{[\s\S]{0,600}tabGhostCalm\(/.test(src6) && /tabGhostStill\(act\)/.test(src6));
            t('заготовка вкладки: слой убирается из DOM, его картинки отпускаются; «Стрим» выключили — загруженное заранее отпущено',
                /im\[i\]\.style\.backgroundImage = 'none';\s+if \(el\.parentNode\) el\.parentNode\.removeChild\(el\);\s+el = null;/.test(src6) && /function disable\(\) \{[\s\S]{0,3000}svcPreDrop\(true\)/.test(src6));
            const css6 = a.x.M._css();
            t('заготовка вкладки: переходы — только opacity; кадр новой главной под заготовкой встаёт без своего перехода',
                /#bs-tab-ghost\.bs-gh--wait \.bs-sh__img\.bs-on:not\(\.bs-gh__new\){opacity:\.35;-webkit-transition:opacity \.25s linear \.3s;transition:opacity \.25s linear \.3s\}/.test(css6) && /body \.bs-sh__img\.bs-on\.bs-now,body\.bs-stream-lite \.bs-sh__img\.bs-on\.bs-now\{-webkit-transition:none;transition:none\}/.test(css6));
        }
    }
}
/* ---- loader.js / update.js: модуль «Стиль главной» на месте ---- */
{
    const L = fs.readFileSync(path.join(SRC, 'loader.js'), 'utf8'), U = fs.readFileSync(path.join(SRC, 'update.js'), 'utf8');
    const lay = L.slice(L.indexOf('var BS_SETTINGS_LAYOUT'), L.indexOf('var BS_SETTINGS_HIDDEN'));
    t('стиль главной: пункт в «Sunic Apps → Интерфейс»', /\['bs_iface', \[[^\]]*'bs_home_style'/.test(lay));
    const local = (U.match(/var LOCAL = \[([^\]]*)\]/) || [])[1] || '';
    t('стиль главной: bsstyle.js в списке модулей update.js — после bscontinue.js, до loader.js',
        local.indexOf("'bsstyle.js'") > local.indexOf("'bscontinue.js'") && local.indexOf("'bsstyle.js'") < local.indexOf("'loader.js'"));
    t('стиль главной: loader.js запускает BSStyle после BSContinue', L.indexOf('BSStyle.start()') > L.indexOf('BSContinue.start()'));
    t('стрим: bsstream.js в update.js — до bsstyle.js; loader.js запускает BSStream перед BSStyle (простой вид строки для Android)',
        local.indexOf("'bsstream.js'") > 0 && local.indexOf("'bsstream.js'") < local.indexOf("'bsstyle.js'") &&
        /\['BS stream', function \(\) \{ BSStream\.start\(\); \}\]/.test(L) && L.indexOf('BSStream.start()') < L.indexOf('BSStyle.start()'));
    t('стрим: «Цвет акцента» в «Sunic Apps → Интерфейс» после «Стиля главной»', /'bs_home_style', 'bs_stream_accent'/.test(lay));
}
/* ---- bschrono.js: «Хронология» — схема серии (TMDB + Wikidata), раскладка, пульт, кнопка на карточке, кеш, сбои сети ---- */
{
    // маленький DOM и jQuery — только то, чем пользуется кнопка: классы, потомки, «> .a, > .b», after/prepend/prev
    function CEl(tag) { this.tagName = String(tag || 'div').toUpperCase(); this.className = ''; this.children = []; this.style = {}; this.attrs = {}; this.parentNode = null; this._t = ''; this.h = {}; this.innerHTML = ''; }
    Object.defineProperty(CEl.prototype, 'textContent', { get() { return this._t + this.children.map(c => c.textContent).join(''); }, set(v) { this.children = []; this._t = String(v); } });
    CEl.prototype.appendChild = function (c) { if (c.parentNode) c.parentNode.removeChild(c); c.parentNode = this; this.children.push(c); return c; };
    CEl.prototype.removeChild = function (c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); c.parentNode = null; return c; };
    CEl.prototype.insertBefore = function (c, ref) { if (c.parentNode) c.parentNode.removeChild(c); c.parentNode = this; const i = ref ? this.children.indexOf(ref) : -1; if (i < 0) this.children.push(c); else this.children.splice(i, 0, c); return c; };
    Object.defineProperty(CEl.prototype, 'firstChild', { get() { return this.children[0] || null; } });
    CEl.prototype.offsetLeft = 0; CEl.prototype.offsetWidth = 0; CEl.prototype.offsetHeight = 0;
    CEl.prototype.setAttribute = function (k, v) { this.attrs[k] = String(v); };
    CEl.prototype.getAttribute = function (k) { return k in this.attrs ? this.attrs[k] : null; };
    const ccls = e => (e.className || '').split(/\s+/).filter(Boolean);
    const callEls = e => { const o = []; const w = x => x.children.forEach(c => { o.push(c); w(c); }); w(e); return o; };
    const cmatch = (e, s) => s.split('.').filter(Boolean).every(c => ccls(e).indexOf(c) >= 0);
    const cq = (els, sel) => {
        const out = [];
        sel.split(',').map(x => x.trim()).forEach(s => els.forEach(e => {
            const kids = /^>\s*/.test(s) ? e.children : callEls(e), part = s.replace(/^>\s*/, '');
            kids.forEach(k => { if (cmatch(k, part) && out.indexOf(k) < 0) out.push(k); });
        }));
        return out;
    };
    const cwrap = els => {
        els = els.filter(Boolean);
        const w = { length: els.length, els };
        els.forEach((e, i) => { w[i] = e; });
        w.find = s => cwrap(cq(els, s));
        w.first = () => cwrap(els.slice(0, 1)); w.last = () => cwrap(els.slice(-1));
        w.on = (n, f) => { els.forEach(e => n.split(/\s+/).forEach(k => { (e.h[k] = e.h[k] || []).push(f); })); return w; };
        w.trigger = n => { els.forEach(e => (e.h[n] || []).forEach(f => f.call(e))); return w; };
        w.after = x => { const e = els[0], p = e.parentNode, n = x.els ? x.els[0] : x; if (n.parentNode) n.parentNode.removeChild(n); n.parentNode = p; p.children.splice(p.children.indexOf(e) + 1, 0, n); return w; };
        w.prepend = x => { const n = x.els ? x.els[0] : x, e = els[0]; if (n.parentNode) n.parentNode.removeChild(n); n.parentNode = e; e.children.unshift(n); return w; };
        w.prev = () => { const e = els[0], p = e && e.parentNode; return cwrap(p ? [p.children[p.children.indexOf(e) - 1]] : []); };
        w.is = s => els.some(e => s.split(',').some(x => cmatch(e, x.trim())));
        w.addClass = k => { els.forEach(e => { if (ccls(e).indexOf(k) < 0) e.className = (e.className ? e.className + ' ' : '') + k; }); return w; };
        w.removeClass = k => { els.forEach(e => { e.className = ccls(e).filter(x => x !== k).join(' '); }); return w; };
        return w;
    };
    const c$ = s => (s && s.els ? s : cwrap(Array.isArray(s) ? s : s ? [s] : []));
    const mkChrono = (opt) => {
        opt = opt || {};
        const store = Object.assign({}, opt.store || {}), reqs = [], timers = [], calls = { comp: [], follow: [], settings: [], push: [], append: 0 };
        const ls = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
        const body = new CEl('body'), head = new CEl('head');
        const document = { body, head, getElementById: id => [head].concat(callEls(head)).find(e => e.id === id) || null, getElementsByTagName: () => [head],
            createElement: t => new CEl(t), createTextNode: x => { const n = new CEl('#text'); n._t = String(x); return n; } };
        body.contains = x => { for (let p = x; p; p = p.parentNode) if (p === body) return true; return false; };
        const Lampa = Object.assign({
            TMDB: { api: p => 'https://apitmdb.cub.red/3/' + p, key: () => 'K' },
            Listener: { follow: (n, f) => calls.follow.push([n, f]) },
            Component: { add: (n, f) => { calls.comp.push(n); calls.Screen = f; } },
            SettingsApi: { addParam: p => calls.settings.push(p) },
            Controller: { collectionAppend: () => calls.append++, collectionSet() {}, collectionFocus() {}, add: (n, c) => { calls.ctrl = c; }, toggle: () => { if (calls.ctrl) calls.ctrl.toggle(); } },
            Activity: { push: o => calls.push.push(o) },
            Favorite: { check: c => ((opt.fav || {})[c.id] || {}) },
            Timeline: { watched: c => ((opt.tl || {})[c.id] || 0) },
            Api: { img: (p, s) => 'https://img/' + s + p }
        }, opt.lampa || {});
        const ctx = { console: { log() {} }, Date, Math, JSON, String, Object, Array, Number, parseInt, isNaN, encodeURIComponent,
            setTimeout: f => { timers.push(f); return timers.length; }, clearTimeout() {}, localStorage: ls, document, $: c$, Lampa,
            XMLHttpRequest: function () { throw new Error('сеть в тесте — только через _setNet'); } };
        ctx.window = ctx; ctx.location = { protocol: opt.https ? 'https:' : 'http:' };
        vm.createContext(ctx);
        vm.runInContext(fs.readFileSync(path.join(SRC, 'bschrono.js'), 'utf8') + ';this.M=BSChrono;', ctx);
        const route = opt.net || (() => null);
        ctx.M._setNet((u, hdr, ok, fail) => { reqs.push(u); let r = null; try { r = route(u, hdr); } catch (e) { r = null; } if (r) ok(r); else fail(); });
        const flush = () => { for (let i = 0; i < 10 && timers.length; i++) timers.splice(0).forEach(f => f()); };
        return { M: ctx.M, ctx, store, reqs, calls, body, document, flush };
    };
    // данные: TMDB-коллекции и сведения о фильмах, ответы Wikidata (SPARQL JSON)
    const part = (id, title, d, o) => Object.assign({ id, title, original_title: title + ' EN', release_date: d, backdrop_path: '/b' + id + '.jpg', poster_path: '/p' + id + '.jpg' }, o || {});
    const row = (tt, s, o, d, l) => { const r = { t: { value: String(tt) } }; if (s) r.s = { value: 'http://www.wikidata.org/entity/' + s }; if (o !== undefined && o !== '') r.o = { value: String(o) };
        if (d) r.d = { value: d + 'T00:00:00Z' }; if (l) r.l = { value: l }; return r; };
    const sparqlJson = rows => ({ results: { bindings: rows } });
    const kw = (...names) => ({ keywords: { keywords: names.map((n, i) => ({ id: i, name: n })) } });
    const mkNet = (d) => (u) => {
        if (d.down && d.down.test(u)) return null;
        let m = /collection\/(\d+)/.exec(u);
        if (m) return (d.coll && d.coll[m[1]]) || null;
        m = /movie\/(\d+)\?append_to_response=keywords/.exec(u);
        if (m) return (d.movie && d.movie[m[1]]) || null;
        if (/sparql|qlever/.test(u)) { m = /P4947%20%22(\d+)%22/.exec(u); return d.wd && m && d.wd[m[1]] ? sparqlJson(d.wd[m[1]]) : (d.wd ? sparqlJson([]) : null); }
        return null;
    };
    const names = (M, list) => list.map(i => M.nodes[i].t).join(' > ');
    const SRC_CHR = fs.readFileSync(path.join(SRC, 'bschrono.js'), 'utf8');
    const slim = p => ({ id: p.id, t: p.title, o: p.original_title, d: p.release_date, b: p.backdrop_path, p: p.poster_path, k: p.k || '', r: p.runtime || 0 });
    const today = '2026-12-02';

    // 1. Wikidata: запрос без UNION (иначе обе базы не укладываются в 30 с), списки студий отброшены, id подставлен числом
    let c = mkChrono();
    const q = c.M._sparql('51497" } DROP');
    t('хронология: SPARQL — фильм по P4947, серия P179 и франшиза P8345, без списков студий (Q13406463) и без UNION',
        /wdt:P4947 "51497"/.test(q) && /wdt:P179\|wdt:P8345\|wdt:P179\/wdt:P8345/.test(q) && /Q13406463/.test(q) && !/UNION/.test(q) && !/DROP/.test(q) && /pq:P1545/.test(q));
    const pw = c.M._parseWd(sparqlJson([row(11, 'Q1', 4, '1977-05-25', 'Эпизод IV'), row(11, 'Q1', '', '1977-10-19'), row(11, 'Q2', 1), row('12x', 'Q1', 5), row(1891, 'Q1', 5, '1980-05-21')]), 11);
    t('хронология: ответ Wikidata — номера в серии, самая ранняя дата, русское название; мусорный id пропущен',
        pw.self && pw.films[11].s.Q1 === 4 && pw.films[11].s.Q2 === 1 && pw.films[11].d === '1977-05-25' && pw.films[11].l === 'Эпизод IV' && !pw.films['12'] && pw.films[1891].s.Q1 === 5);
    t('хронология: ответ Wikidata не того вида — null (без ошибки)', c.M._parseWd({ foo: 1 }, 1) === null && c.M._parseWd(null, 1) === null);
    t('хронология: название коллекции без «(Коллекция)»', c.M._collName('Форсаж (Коллекция)') === 'Форсаж' && c.M._collName('Star Wars Collection') === 'Star Wars');
    t('хронология: ключевые слова TMDB — prequel / spin off', JSON.stringify(c.M._kwFlags(kw('prequel', 'spin off', 'car race'))) === '{"pre":true,"spin":true}' &&
        JSON.stringify(c.M._kwFlags({})) === '{"pre":false,"spin":false}');

    // 2. Схема: «Форсаж» — коллекция + серия Wikidata; «Хоббс и Шоу» в коллекции, но не в серии — ответвление к «Форсажу 8»
    const fastParts = [part(9799, 'Форсаж', '2001-06-18'), part(584, 'Двойной форсаж', '2003-06-05'), part(51497, 'Форсаж 5', '2011-04-20'),
        part(337339, 'Форсаж 8', '2017-04-12'), part(384018, 'Хоббс и Шоу', '2019-07-31'), part(385687, 'Форсаж 10', '2023-05-17'), part(999001, 'Форсаж 11', '2027-04-01')];
    const fastWd = { self: true, films: { 9799: { s: { Q1: 1 }, d: '', l: '' }, 584: { s: { Q1: 2 }, d: '', l: '' }, 51497: { s: { Q1: 5 }, d: '', l: '' },
        337339: { s: { Q1: 8 }, d: '', l: '' }, 385687: { s: { Q1: 10 }, d: '', l: '' }, 384018: { s: {}, d: '2019-07-31', l: '' } } };
    let m = c.M._merge({ cur: slim(fastParts[2]), coll: { n: 'Форсаж', parts: fastParts.map(slim) }, wd: fastWd, det: {}, today });
    t('хронология: «Форсаж» — линия по выходу, «Хоббс и Шоу» — ответвление к «Форсажу 8», «Вы здесь» — «Форсаж 5»',
        names(m, m.main) === 'Форсаж > Двойной форсаж > Форсаж 5 > Форсаж 8 > Форсаж 10 > Форсаж 11' && m.nodes[384018].kind === 'spin' && m.nodes[384018].at === 337339 &&
        !!m.nodes[51497] && m.nodes[51497].here === undefined && m.title === 'Форсаж');
    t('хронология: не вышедший фильм — «скоро», вышедший — нет', c.M._soon(m.nodes[999001], today) && !c.M._soon(m.nodes[385687], today));
    t('хронология: номера серии идут по выходу — переключателя нет (story null)', m.story === null);
    m = c.M._merge({ cur: slim(fastParts[2]), coll: { n: 'Форсаж', parts: fastParts.map(slim) }, wd: null, today,
        det: { 384018: slim(part(384018, 'Хоббс и Шоу', '2019-07-31', { k: 's' })), 777: slim(part(777, 'Пролог', '2012-01-01', { runtime: 9 })) } });
    t('хронология: без Wikidata — «spin off» TMDB уводит «Хоббса и Шоу» под линию; короткометражка (9 мин) не показывается',
        m.nodes[384018].kind === 'spin' && m.main.indexOf(384018) < 0 && !m.nodes[777]);
    m = c.M._merge({ cur: slim(fastParts[2]), coll: { n: 'Форсаж', parts: fastParts.map(slim) }, today, miss: { 1752245: 1 },
        wd: { self: true, films: Object.assign({}, fastWd.films, { 1752245: { s: {}, d: '2017-01-01', l: 'Пролог' }, 1783155: { s: {}, d: '2018-01-01', l: '' } }) }, det: {} });
    t('хронология: id из Wikidata, которого нет в TMDB, и фильм без названия — не показываются', !m.nodes[1752245] && !m.nodes[1783155] && m.main.length === 6);

    // 3. «Звёздные войны»: номера эпизодов ≠ порядок выхода — есть «По сюжету»; «Изгой-один» (prequel + spin off) — приквел
    const sw = [[11, 'Эпизод IV', '1977-05-25', 4], [1891, 'Эпизод V', '1980-05-21', 5], [1892, 'Эпизод VI', '1983-05-25', 6], [1893, 'Эпизод I', '1999-05-19', 1],
        [1894, 'Эпизод II', '2002-05-16', 2], [1895, 'Эпизод III', '2005-05-17', 3]];
    const swWd = { self: true, films: {} };
    sw.forEach(x => { swWd.films[x[0]] = { s: { Q22092344: x[3], Q2: x[3] <= 3 ? x[3] : x[3] - 3 }, d: x[2], l: x[1] }; });
    swWd.films[330459] = { s: { Q51964873: 1 }, d: '2016-12-14', l: 'Изгой-один' };
    swWd.films[348350] = { s: { Q51964873: 2 }, d: '2018-05-15', l: 'Хан Соло' };
    const swDet = { 330459: slim(part(330459, 'Изгой-один', '2016-12-14', { k: 'ps' })), 348350: slim(part(348350, 'Хан Соло', '2018-05-15', { k: 's' })) };
    m = c.M._merge({ cur: slim(part(11, 'Эпизод IV', '1977-05-25')), coll: { n: 'Звёздные войны', parts: sw.map(x => slim(part(x[0], x[1], x[2]))) }, wd: swWd, today, det: swDet });
    t('хронология: «Звёздные войны» — по сюжету I→VI, по выходу IV→III',
        !!m.story && names(m, m.story) === 'Эпизод I > Эпизод II > Эпизод III > Эпизод IV > Эпизод V > Эпизод VI' && names(m, m.main) === 'Эпизод IV > Эпизод V > Эпизод VI > Эпизод I > Эпизод II > Эпизод III');
    t('хронология: «Изгой-один» (prequel) — над линией у первого вышедшего; «Хан Соло» (spin off) — под линией у последнего вышедшего до него',
        m.nodes[330459].kind === 'pre' && m.nodes[330459].at === 11 && m.nodes[348350].kind === 'spin' && m.nodes[348350].at === 1895);
    const m2 = c.M._merge({ cur: slim(part(330459, 'Изгой-один', '2016-12-14', { k: 'ps' })), coll: null, wd: swWd, today, det: swDet });
    t('хронология: открыли «Изгой-один» (ответвление) — линия та же сага I–VI, он сам — приквел «Вы здесь»',
        m2.main.length === 6 && m2.nodes[330459].kind === 'pre' && !!m2.nodes[330459] && !!m2.story);

    // 4. Вселенная больше коллекции (MCU): серия Wikidata добавляет фильмы на линию; коллекции нет — линия из серии
    const mcu = { self: true, films: {} };
    [[1726, '2008-04-30', 1], [1724, '2008-06-12', 2], [10138, '2010-04-28', 3], [10195, '2011-04-21', 4], [1771, '2011-07-22', 5], [24428, '2012-04-25', 6]].forEach(x => { mcu.films[x[0]] = { s: { Q642878: x[2] }, d: x[1], l: 'Фильм ' + x[0] }; });
    m = c.M._merge({ cur: slim(part(1726, 'Железный человек', '2008-04-30')), coll: { n: 'Железный человек', parts: [part(1726, 'Железный человек', '2008-04-30'), part(10138, 'Железный человек 2', '2010-04-28')].map(slim) }, wd: mcu, det: {}, today });
    t('хронология: MCU — на линии вся серия (6), а не только коллекция «Железного человека» (2)', m.main.length === 6 && m.main[0] === 1726 && m.nodes[24428].t === 'Фильм 24428');
    mcu.names = { Q642878: 'Кинематографическая вселенная Marvel' };
    m = c.M._merge({ cur: slim(part(1726, 'Железный человек', '2008-04-30')), coll: { n: 'Железный человек', parts: [part(1726, 'Железный человек', '2008-04-30'), part(10138, 'Железный человек 2', '2010-04-28')].map(slim) }, wd: mcu, det: {}, today });
    const pn = c.M._parseWd(sparqlJson([Object.assign(row(1726, 'Q642878', 1), { n: { value: 'Кинематографическая вселенная Marvel' } })]), 1726);
    t('хронология: линия шире коллекции — заголовок по серии Wikidata («Кинематографическая вселенная Marvel»), а не «Железный человек»',
        m.title === 'Кинематографическая вселенная Marvel' && pn.names.Q642878 === 'Кинематографическая вселенная Marvel');
    m = c.M._merge({ cur: slim(part(1724, 'Невероятный Халк', '2008-06-12')), coll: null, wd: mcu, det: {}, today });
    t('хронология: без коллекции — линия из серии Wikidata', !!m && m.main.length === 6 && !!m.nodes[1724]);
    // «Балерина»: нет коллекции и нет серии — только франшиза «Джон Уик»; spin off → под линией у «Джона Уика 4», не у невышедшего 5
    const jw = { self: true, films: { 245891: { s: { Q106544377: 1 }, d: '2014-10-22', l: 'Джон Уик' }, 324552: { s: { Q106544377: 2 }, d: '2017-01-30', l: 'Джон Уик 2' },
        603692: { s: { Q106544377: 4 }, d: '2023-03-22', l: 'Джон Уик 4' }, 1000: { s: { Q106544377: 5 }, d: '', l: 'Джон Уик 5' }, 541671: { s: {}, d: '2025-06-04', l: 'Балерина' } } };
    m = c.M._merge({ cur: slim(part(541671, 'Балерина', '2025-06-04', { k: 's' })), coll: null, wd: jw, det: {}, today });
    t('хронология: «Балерина» — ответвление к «Джону Уику 4» (не к невышедшему 5), линия — «Джон Уик», «Вы здесь» на ответвлении',
        names(m, m.main) === 'Джон Уик > Джон Уик 2 > Джон Уик 4 > Джон Уик 5' && m.nodes[541671].kind === 'spin' && m.nodes[541671].at === 603692 && !!m.nodes[541671] && c.M._soon(m.nodes[1000], today));
    // связей нет — схемы нет (кнопки нет)
    t('хронология: у фильма нет связанных фильмов — схемы нет', c.M._merge({ cur: slim(part(5, 'Один', '2020-01-01')), coll: { n: 'X', parts: [slim(part(5, 'Один', '2020-01-01'))] }, wd: { self: true, films: { 5: { s: {}, d: '', l: '' } } }, det: {}, today }) === null);
    t('хронология: фильм без даты — «скоро» (выйдет)', c.M._merge({ cur: slim(part(5, 'А', '2020-01-01')), coll: { n: 'X', parts: [slim(part(5, 'А', '2020-01-01')), slim(part(6, 'Б', ''))] }, wd: null, det: {}, today }).nodes[6] && c.M._soon({ d: '' }, today) && !c.M._soon({ d: '2020-01-01' }, today) && c.M._soon({ d: '2027-01-01' }, today));

    // 5. Раскладка и пульт: две ветки у одного фильма — в соседних колонках; ←→ по линии, ↑↓ на ветки и обратно
    const lm = { title: 'X', main: [1, 2, 3], story: [3, 1, 2], nodes: {
        1: { id: 1, kind: 'main', at: 1 }, 2: { id: 2, kind: 'main', at: 2 }, 3: { id: 3, kind: 'main', at: 3 },
        10: { id: 10, kind: 'pre', at: 1, d: '2001' }, 11: { id: 11, kind: 'pre', at: 1, d: '2002' }, 20: { id: 20, kind: 'spin', at: 2, d: '2003' } } };
    const L1 = c.M._layout(lm, 'release'), cell = id => L1.cells.find(x => x.id === id);
    t('хронология: раскладка — ветки не занимают колонок линии: линия 0,1,2 без пропусков; второй приквел — правее первого, ответвление — под своим',
        L1.cols === 3 && cell(1).col === 0 && cell(2).col === 1 && cell(3).col === 2 && cell(10).col === 0 && cell(10).row === -1 && cell(11).col === 1 && cell(11).at === 0 &&
        cell(20).col === 1 && cell(20).row === 1);
    const L2 = c.M._layout(lm, 'story');
    t('хронология: «По сюжету» — другой порядок линии, ветки едут со своим фильмом', L2.order.join() === '3,1,2' && L2.cells.find(x => x.id === 3).col === 0 && L2.cells.find(x => x.id === 10).col === 1);
    const st = (from, dir) => { const r = c.M._step(L1, cell(from), dir); return r ? r.id : null; };
    t('хронология: пульт — → по линии, ← назад, ↑ на приквел, ↓ с ветки — к своему фильму, ↓ на ответвление, ↓ дальше некуда',
        st(1, 'right') === 2 && st(2, 'right') === 3 && st(3, 'right') === null && st(2, 'left') === 1 && st(1, 'up') === 10 && st(10, 'down') === 1 &&
        st(11, 'down') === 1 && st(10, 'right') === 11 && st(2, 'down') === 20 && st(20, 'up') === 2 && st(20, 'down') === null && st(10, 'up') === null);
    t('хронология: общее начало названий линии снимается на узлах («Звёздные войны:»), «Гарри Поттер и» — нет',
        c.M._commonPrefix(['Звёздные войны: Эпизод 4 - Новая надежда', 'Звёздные войны: Эпизод 5 - Империя', 'Звёздные войны: Эпизод 1 - Скрытая угроза']) === 'Звёздные войны:' &&
        c.M._commonPrefix(['Гарри Поттер и философский камень', 'Гарри Поттер и тайная комната']) === '' && c.M._commonPrefix(['Матрица']) === '' &&
        c.M._commonPrefix(['Форсаж', 'Форсаж: Хоббс']) === '');
    const far = { title: 'F', main: [1, 2, 3, 4, 5, 6], story: null, nodes: { 1: { id: 1, kind: 'main', at: 1 }, 2: { id: 2, kind: 'main', at: 2 }, 3: { id: 3, kind: 'main', at: 3 },
        4: { id: 4, kind: 'main', at: 4 }, 5: { id: 5, kind: 'main', at: 5 }, 6: { id: 6, kind: 'main', at: 6 }, 9: { id: 9, kind: 'spin', at: 6, d: '2001' } } };
    const LF = c.M._layout(far, 'release'), fc = id => LF.cells.find(x => x.id === id);
    t('хронология: ↓ с линии — только на ответвление в пределах 2 колонок (далеко — фокус стоит)',
        c.M._step(LF, fc(1), 'down') === null && c.M._step(LF, fc(4), 'down').id === 9 && c.M._step(LF, fc(9), 'up').id === 6);
    const big = { title: 'B', main: [], story: null, nodes: {} };
    for (let i = 1; i <= 25; i++) { big.main.push(i); big.nodes[i] = { id: i, kind: 'main', at: i }; }
    const LB = c.M._layout(big, 'release');
    let cur = LB.cells[0], hops = 0;
    for (let nx; (nx = c.M._step(LB, cur, 'right')); hops++) cur = nx;
    t('хронология: длинная франшиза (25 фильмов) — вправо проходит до последнего', LB.cols === 25 && hops === 24 && cur.id === 25);

    // 6. Просмотрено: «Просмотрено» в Lampa или таймлайн ≥ 85 % — ✓; начат — процент; нет — 0
    c = mkChrono({ fav: { 1: { viewed: true } }, tl: { 2: 92, 3: 40 } });
    t('хронология: ✓ — из «Просмотрено» и таймлайна Lampa; начатый — процент',
        c.M._watched({ id: 1, t: 'A', o: 'A' }) === 'done' && c.M._watched({ id: 2, t: 'B', o: 'B' }) === 'done' && c.M._watched({ id: 3, t: 'C', o: 'C' }) === 40 && c.M._watched({ id: 4, t: 'D', o: 'D' }) === 0);
    c = mkChrono({ lampa: { Favorite: { check() { throw new Error('x'); } }, Timeline: undefined } });
    t('хронология: нет API просмотров (старая Lampa) — без ✓ и без ошибки', c.M._watched({ id: 1, t: 'A' }) === 0);

    // 7. Открытие карточки — только свои данные: готовый индекс (раз в неделю с зеркал) или коллекция из карточки.
    //    Ни TMDB, ни Wikidata при открытии не спрашиваем.
    const fastNet = mkNet({ coll: { 9485: { name: 'Форсаж (Коллекция)', parts: fastParts } }, wd: {} });
    const fast5 = () => Object.assign(part(51497, 'Форсаж 5', '2011-04-20'), { belongs_to_collection: { id: 9485 } }, kw('car race'));
    // индекс: франшиза 0 — «Звёздные войны» (11, 1891, 1893, 330459), франшиза 1 — «Матрица» (603, 604); частей файлов — 4
    // номер франшизы — наименьший id её фильмов (постоянный между сборками), файл — номер % s: 11 % 4 = 3, 603 % 4 = 3
    const SW_FR = { n: 'Звёздные войны', m: [11, 1891, 1893], o: [1893, 11, 1891],
        x: { 11: ['Эпизод IV', '1977-05-25', '/b11.jpg', '', 'm', 11], 1891: ['Эпизод V', '1980-05-21', '', '/p1891.jpg', 'm', 1891],
            1893: ['Эпизод I', '1999-05-19', '', '', 'm', 1893], 330459: ['Изгой-один', '2016-12-14', '', '', 'p', 11] } };
    const MX_FR = { n: 'Матрица', m: [603, 604], o: 0, x: { 603: ['Матрица', '1999-03-30', '', '', 'm', 603], 604: ['Матрица: Перезагрузка', '2003-05-15', '', '', 'm', 604] } };
    const IDX = { v: 2, b: 'B1', t: '2026-12-01', s: 4, g: { 11: [11, 330459, 1891, 1893], 603: [603, 604] } };
    const SH3 = { b: 'B1', f: { 11: SW_FR, 603: MX_FR } };
    const dataNet = (extra, down, files) => (u, hdr) => {
        if (down && down.test(u)) return null;
        const f = (u.match(/chrono-data\/([\w.]+)$/) || [])[1];
        if (f && files && f in files) return typeof files[f] === 'function' ? files[f]() : files[f];
        if (f === 'index.json') return IDX;
        if (f === 'f3.json') return SH3;
        return extra ? extra(u, hdr) : null;
    };
    const full0 = () => mkNet({ wd: {} });
    const isData = u => /chrono-data/.test(u), isApi = u => /themoviedb|apitmdb|byskaz|wikidata|qlever/.test(u);
    c = mkChrono({ net: dataNet(null, /raw\.githubusercontent/) });
    let has = null;
    c.M.probe(part(11, 'Звёздные войны', '1977-05-25'), v => { has = v; });
    t('хронология: фильм в индексе — кнопка есть; индекс с зеркала jsDelivr (raw.githubusercontent лежит), ни TMDB, ни Wikidata',
        has === true && c.reqs.length === 2 && /raw\.githubusercontent/.test(c.reqs[0]) && /cdn\.jsdelivr\.net\/gh\/sunic007\/lampa-samsung@chrono-data\/index\.json/.test(c.reqs[1]) && !c.reqs.some(isApi));
    const n0 = c.reqs.length;
    has = null; c.M.probe(part(604, 'Матрица 2', '2003-05-15'), v => { has = v; });
    t('хронология: следующая карточка — индекс уже в памяти, запросов нет', has === true && c.reqs.length === n0);
    c.M._mem(); has = null;
    c.M.probe(part(603, 'Матрица', '1999-03-30'), v => { has = v; });
    t('хронология: перезапуск — индекс из localStorage (7 дней), запросов нет', has === true && c.reqs.length === n0 && !!c.store.bs_chrono_idx);
    has = null; c.M.probe(part(42, 'Одиночка', '2001-01-01'), v => { has = v; });
    t('хронология: фильма нет в индексе и нет коллекции — кнопки нет, Wikidata не спрашиваем', has === false && c.reqs.length === n0);
    has = null; c.M.probe(fast5(), v => { has = v; }, { name: 'Форсаж', parts: fastParts });
    t('хронология: фильма нет в индексе, но коллекция Lampa (data.collection) из 2+ фильмов — кнопка есть без запросов', has === true && c.reqs.length === n0);
    has = null; c.M.probe(fast5(), v => { has = v; });
    t('хронология: коллекция есть, но частей Lampa не дала и фильма нет в индексе — кнопки нет', has === false && c.reqs.length === n0);
    c = mkChrono({ net: dataNet(full0()) });
    has = null; c.M.probe(Object.assign(part(5, 'Один', '2020-01-01'), { belongs_to_collection: { id: 77 } }), v => { has = v; }, { name: 'Одиночка', parts: [part(5, 'Один', '2020-01-01')] });
    t('хронология: коллекция Lampa из одного фильма (data.collection) и фильма нет в индексе — кнопки нет', has === false && !c.reqs.some(isApi));
    has = null; c.M.probe(fast5(), v => { has = v; }, { name: 'Форсаж (Коллекция)', parts: fastParts });
    let seededModel = null; c.M.load(fast5(), v => { seededModel = v; });
    t('хронология: коллекцию уже загрузила Lampa (data.collection) — по нажатию свой запрос коллекции не нужен',
        has === true && !!seededModel && !c.reqs.some(u => /collection\//.test(u)));
    c = mkChrono({ net: () => null });
    let threw = false; has = null;
    try { c.M.probe(part(603, 'Матрица', '1999-03-30'), v => { has = v; }); } catch (e) { threw = true; }
    const nDown = c.reqs.length;
    t('хронология: все зеркала индекса лежат (5 адресов) — кнопки нет, ошибки нет', !threw && has === false && nDown === 5 && c.reqs.every(isData));
    has = null; c.M.probe(part(604, 'Матрица 2', '2003-05-15'), v => { has = v; });
    t('хронология: после сбоя индекса — полчаса не спрашиваем снова', has === false && c.reqs.length === nDown);
    c.M._mem(); has = null;
    c.M.start();
    c.M.probe(part(604, 'Матрица 2', '2003-05-15'), v => { has = v; });
    t('хронология: сбой индекса помним и после перезапуска (localStorage) — старт не дёргает 5 зеркал', has === false && c.reqs.length === nDown && !!c.store.bs_chrono_idxfail);
    c = mkChrono({ net: dataNet() }); has = null;
    c.M.probe({ id: 1399, name: 'Игра престолов', first_air_date: '2011-04-17' }, v => { has = v; });
    const hasTv = has; has = null;
    c.M.probe(Object.assign(fast5(), { source: 'kp' }), v => { has = v; });
    t('хронология: сериал и карточка не из TMDB — кнопки нет, запросов нет', hasTv === false && has === false && c.reqs.length === 0);
    t('хронология: адреса TMDB — ядро, оригинал, на http ещё прокси byskaz; на https byskaz не берём',
        mkChrono().M._tmdbUrls('collection/1').length === 3 && mkChrono({ https: true }).M._tmdbUrls('collection/1').every(u => !/byskaz/.test(u)));
    t('хронология: зеркала индекса — GitHub, три jsDelivr и sunic.stream/gh (rule 16)',
        c.M.DATA.length === 5 && /raw\.githubusercontent/.test(c.M.DATA[0]) && c.M.DATA.filter(u => /jsdelivr/.test(u)).length === 3 && /sunic\.stream\/gh\//.test(c.M.DATA[4]));
    t('хронология: битый или старый (v1) индекс — как нет', c.M._idxBuild({ v: 2, b: 'x', s: 4, g: [] }) === null && c.M._idxBuild({ v: 1, s: 4, g: [[1, 2]] }) === null &&
        c.M._idxBuild({ v: 2, s: 4, g: {} }) === null && c.M._idxBuild(null) === null && c.M._idxBuild(IDX).map[330459] === 11);
    t('хронология: индекс в localStorage — не больше 150 000 символов', /IDX_LS_MAX = 150000/.test(fs.readFileSync(path.join(SRC, 'bschrono.js'), 'utf8')));

    // 8. По нажатию: фильм из индекса — схема сразу из файла франшизы (общий кеш для всех её фильмов);
    //    не из индекса, с коллекцией — коллекция + Wikidata (с остыванием) + сведения, всё не дольше 8 с
    c = mkChrono({ net: dataNet() });
    let model = 'none', err = 'x';
    c.M.load(part(11, 'Звёздные войны', '1977-05-25'), (v, e) => { model = v; err = e; });
    t('хронология: по нажатию (в индексе) — один файл франшизы f3.json (номер 11 % 4), ни TMDB, ни Wikidata; линия, «по сюжету», приквел',
        !!model && err === '' && model.title === 'Звёздные войны' && model.main.join() === '11,1891,1893' && model.story.join() === '1893,11,1891' &&
        model.nodes[330459].kind === 'pre' && model.nodes[330459].at === 11 && model.nodes[11].b === '/b11.jpg' && c.reqs.filter(u => /f3\.json$/.test(u)).length === 1 && !c.reqs.some(isApi));
    const n2 = c.reqs.length;
    model = null; c.M.load(part(1891, 'Эпизод V', '1980-05-21'), v => { model = v; });
    t('хронология: другой фильм той же франшизы — та же схема из кеша, запросов нет («Вы здесь» считает экран)', !!model && model.main.length === 3 && c.reqs.length === n2 && model.nodes[1891].here === undefined);
    c.M._mem(); model = null;
    c.M.load(part(1893, 'Эпизод I', '1999-05-19'), v => { model = v; });
    t('хронология: перезапуск — схема франшизы из localStorage, запросов нет', !!model && c.reqs.length === n2);
    t('хронология: запись индекса без линии или с мусором — null', c.M._fromIndex({ n: 'X', m: [], x: {} }) === null && c.M._fromIndex(null) === null &&
        c.M._fromIndex({ n: 'X', m: [1, 2], o: [2], x: { 1: ['A', '2001', '', '', 'm', 1], 2: ['B', '2002', '', '', 'm', 2] } }).story === null);
    // файл франшизы из другой сборки: индекс в памяти устарел — один раз свежий индекс, совпало — схема
    let idxNow = IDX;
    const IDX2 = Object.assign({}, IDX, { b: 'B2' }), SH3b = { b: 'B2', f: SH3.f };
    c = mkChrono({ net: dataNet(null, null, { 'index.json': () => idxNow, 'f3.json': SH3b }) });
    c.M.probe(part(11, 'Звёздные войны', '1977-05-25'), () => {});
    idxNow = IDX2;
    model = 'none'; c.M.load(part(11, 'Звёздные войны', '1977-05-25'), v => { model = v; });
    t('хронология: файл франшизы новее индекса — свежий индекс один раз, схема из новой сборки',
        !!model && model.main.length === 3 && c.reqs.filter(u => /index\.json$/.test(u)).length === 2 && c.M._idx().b === 'B2');
    c = mkChrono({ net: dataNet(null, null, { 'f3.json': { b: 'B0', f: SH3.f } }) });
    model = 'none'; err = 'x';
    c.M.load(part(11, 'Звёздные войны', '1977-05-25'), (v, e) => { model = v; err = e; });
    t('хронология: сборки так и не совпали — не та схема не рисуется (живой путь; без коллекции — «не нашли»)',
        model === null && err === '' && c.reqs.filter(u => /index\.json$/.test(u)).length === 2 && c.reqs.filter(u => /f3\.json$/.test(u)).length === 5);
    c = mkChrono({ net: dataNet(null, null, { 'index.json': Object.assign({}, IDX, { g: { 11: [11, 1891, 1893, 330459, 777] } }) }) });
    model = 'none';
    c.M.load(part(777, 'Чужой фильм', '2001-01-01'), (v, e) => { model = v; err = e; });
    t('хронология: франшиза без текущего фильма — не рисуем её (живой путь)', model === null);
    const full = mkNet({ coll: { 9485: { name: 'Форсаж (Коллекция)', parts: fastParts } }, wd: {},
        movie: { 384018: Object.assign(part(384018, 'Хоббс и Шоу', '2019-07-31'), kw('spin off')) } });
    c = mkChrono({ net: dataNet(full) });
    model = 'none';
    c.M.load(Object.assign(fast5(), { keywords: undefined }), (v, e) => { model = v; err = e; });
    const n1 = c.reqs.length;
    t('хронология: не в индексе, есть коллекция — коллекция TMDB и Wikidata по нажатию; линия по коллекции',
        !!model && err === '' && model.main.length >= 6 && c.reqs.some(u => /collection\/9485/.test(u)) && c.reqs.some(u => /qlever|wikidata/.test(u)));
    c.M._mem(); model = 'none';
    c.M.load(fast5(), v => { model = v; });
    t('хронология: схема не из индекса — в кеше, второй раз без запросов к TMDB и Wikidata', !!model && model.main.length >= 6 && c.reqs.slice(n1).every(isData));
    c = mkChrono({ net: dataNet(mkNet({ coll: { 9485: { name: 'Форсаж', parts: fastParts } }, down: /wikidata|qlever/ })) });
    model = null; c.M.load(fast5(), v => { model = v; });
    const wdTries = c.reqs.filter(u => /wikidata|qlever/.test(u)).length;
    t('хронология: Wikidata недоступна — линия по коллекции, такую схему не кешируем', !!model && model.main.length >= 6 && !/"m51497"/.test(c.store.bs_chrono_cache || '') && wdTries === 2);
    c.M._mem(); model = null;
    c.M.load(fast5(), v => { model = v; });
    t('хронология: после ошибки Wikidata — полчаса её не спрашиваем (остывание общее)', !!model && c.reqs.filter(u => /wikidata|qlever/.test(u)).length === wdTries && !!c.store.bs_chrono_wdcool);
    c = mkChrono({ net: () => null });
    model = 'none'; err = 'x'; threw = false;
    try { c.M.load(fast5(), (v, e) => { model = v; err = e; }); } catch (e) { threw = true; }
    t('хронология: сеть не отвечает — «не удалось» (net), без ошибки и без кеша', !threw && model === null && err === 'net' && !c.store.bs_chrono_cache);
    c = mkChrono({ net: dataNet(mkNet({ coll: { 77: { name: 'Одиночка', parts: [part(5, 'Один', '2020-01-01')] } }, wd: {} })) });
    model = 'none'; err = 'x';
    c.M.load(Object.assign(part(5, 'Один', '2020-01-01'), { belongs_to_collection: { id: 77 } }), (v, e) => { model = v; err = e; });
    t('хронология: связей нет — «Связанных фильмов не нашли» (не ошибка сети)', model === null && err === '');
    c = mkChrono();
    c.M._setNet((u, h, ok, fail) => { if (/chrono-data/.test(u)) fail(); });   // индекса нет, TMDB и Wikidata молчат вовсе
    model = 'none'; err = 'x';
    c.M.load(fast5(), (v, e) => { model = v; err = e; });
    const pending = model === 'none';
    c.flush();
    t('хронология: ответов нет совсем — через 8 с экран всё равно пишет «не удалось»', pending && model === null && err === 'net');
    c = mkChrono();
    c.M._setNet((u, h, ok, fail) => { if (/chrono-data/.test(u)) return fail(); if (/wikidata|qlever/.test(u)) return;   /* Wikidata молчит */ if (/collection\/9485/.test(u)) return ok({ name: 'Форсаж', parts: fastParts }); });
    model = 'none';
    c.M.load(fast5(), v => { model = v; });
    c.flush();
    t('хронология: к сроку (8 с) успела только часть — рисуем, но в кеш не кладём', !!model && model.main.length >= 6 && !/"m51497"/.test(c.store.bs_chrono_cache || ''));
    c = mkChrono({ net: dataNet((u) => (/api\.themoviedb\.org/.test(u) ? (/collection/.test(u) ? { name: 'Ф', parts: fastParts } : null) : null)) });
    c.M.load(fast5(), () => {});
    const firstTmdb = c.reqs.filter(u => /themoviedb|apitmdb/.test(u));
    c.M._mem();
    c.reqs.length = 0;
    c.M.load(Object.assign(fast5(), { id: 51498, belongs_to_collection: { id: 9486 } }), () => {});
    const nextTmdb = c.reqs.filter(u => /themoviedb|apitmdb/.test(u));
    t('хронология: прокси TMDB ядра лежит — дальше сразу api.themoviedb.org (рабочий адрес помним)',
        /apitmdb/.test(firstTmdb[0]) && /api\.themoviedb\.org/.test(firstTmdb[1]) && /api\.themoviedb\.org/.test(nextTmdb[0]));

    // 9. Кеш: не больше 40 записей и 150 000 символов, срок 7 дней, битая запись не ломает
    c = mkChrono();
    for (let i = 0; i < 60; i++) c.M._cachePut('k' + i, { a: 'x'.repeat(100) }, 100000 + i * 1000);
    const cache = JSON.parse(c.store.bs_chrono_cache);
    t('хронология: кеш — не больше 40 записей, свежие остаются', Object.keys(cache).length === 40 && !!cache.k59 && !cache.k0);
    c.M._cachePut('big', { a: 'y'.repeat(200000) });
    t('хронология: запись больше предела — только в памяти, localStorage не раздувается', (c.store.bs_chrono_cache || '').length <= 150000 && c.M._cacheGet('big').a.length === 200000);
    c = mkChrono({ store: { bs_chrono_cache: '{"m1":{"x":1,"v":{"a":1}},"m2":"мусор"}' } });
    t('хронология: просроченная и битая записи — как нет', c.M._cacheGet('m1') === undefined && c.M._cacheGet('m2') === undefined);
    c = mkChrono({ store: { bs_chrono_cache: JSON.stringify({ a1: { x: Date.now() + 1e6, v: 1 }, a2: { x: Date.now() + 1e6, v: 2 } }) } });
    let reads = 0; const gi = c.ctx.localStorage.getItem; c.ctx.localStorage.getItem = k => { if (k === 'bs_chrono_cache') reads++; return gi(k); };
    const okRead = c.M._cacheGet('a1') === 1 && c.M._cacheGet('a2') === 2 && c.M._cacheGet('a3') === undefined;
    c.M._cachePut('a4', 4);
    t('хронология: кеш читается из localStorage один раз за запуск', okRead && reads === 1);
    c = mkChrono({ store: { bs_chrono_cache: '{не json' } });
    t('хронология: битый JSON кеша — без ошибки', c.M._cacheGet('m1') === undefined);

    // 10. Кнопка на карточке: после «Смотреть»; нет связей / выключена / сеть — кнопки нет
    const fullEv = (cc, kids) => {
        const root = new CEl('div'), cont = new CEl('div');
        cont.className = 'full-start-new__buttons';
        (kids || ['bs-watch full-start__button selector', 'button--play full-start__button selector', 'button--book full-start__button selector']).forEach(k => { const e = new CEl('div'); e.className = k; cont.appendChild(e); });
        root.appendChild(cont); cc.body.appendChild(root);
        const link = { items: [{ last: null }] };
        return { ev: { type: 'complite', body: c$(root), link, data: { movie: fast5(), collection: { name: 'Форсаж', parts: fastParts } } }, cont, link };
    };
    c = mkChrono({ net: fastNet });
    c.M.start(); c.M.start();
    t('хронология: запуск — экран, слушатель карточки и пункт настроек по одному разу; пункт включён по умолчанию',
        c.calls.comp.join() === 'bs_chrono' && c.calls.follow.length === 2 && c.calls.follow[0][0] === 'full' && c.calls.follow[1][0] === 'bs_watch' && c.calls.settings.length === 1 &&
        c.calls.settings[0].param.name === 'bs_chrono_btn' && c.calls.settings[0].param['default'] === true && c.calls.settings[0].component === 'bs_update');
    let f = fullEv(c);
    c.calls.follow[0][1](f.ev);
    const kidsCls = () => f.cont.children.map(e => e.className.split(' ')[0]).join();
    const btn = f.cont.children.find(e => /bs-chrono-btn/.test(e.className));
    t('хронология: кнопка «Хронология» — сразу за «Смотреть», надпись текстом, выбирается пультом',
        !!btn && kidsCls() === 'bs-watch,full-start__button,button--play,button--book' && btn.textContent === 'Хронология' && /selector/.test(btn.className));
    c$(btn).trigger('hover:enter');
    t('хронология: ОК — открывает экран «Хронология», фокус при возврате — на кнопке', c.calls.push.length === 1 && c.calls.push[0].component === 'bs_chrono' &&
        c.calls.push[0].card.id === 51497 && f.link.items[0].last === btn);
    c.calls.follow[0][1](f.ev);
    t('хронология: повторное событие карточки — вторая кнопка не появляется', f.cont.children.filter(e => /bs-chrono-btn/.test(e.className)).length === 1);
    c = mkChrono({ net: fastNet }); c.M.start();
    f = fullEv(c, ['button--play full-start__button selector', 'button--book full-start__button selector']);
    c.calls.follow[0][1](f.ev);
    const late = new CEl('div'); late.className = 'bs-watch full-start__button selector'; c$(f.cont).prepend(late);
    c.calls.follow[1][1]({ type: 'add', body: f.ev.body, button: c$(late) });
    t('хронология: «Смотреть» Sunic Apps появилась позже (событие bs_watch из bsmenu.js) — кнопка переезжает сразу за неё', kidsCls() === 'bs-watch,full-start__button,button--play,button--book');
    c = mkChrono({ net: () => null }); c.M.start();
    f = fullEv(c); threw = false;
    f.ev.data.movie = part(42, 'Одиночка', '2001-01-01');
    try { c.calls.follow[0][1](f.ev); } catch (e) { threw = true; }
    t('хронология: индекс не пришёл, коллекции нет — кнопки нет, ошибки нет', !threw && kidsCls() === 'bs-watch,button--play,button--book');
    const BM = fs.readFileSync(path.join(SRC, 'bsmenu.js'), 'utf8');
    t('хронология: в «Стриме» экран без шапки Lampa (bs_chrono в NOHEAD bsstream.js)', /var NOHEAD = \{[^}]*bs_chrono: 1/.test(require('fs').readFileSync(path.join(SRC, 'bsstream.js'), 'utf8')));
    t('хронология: bsmenu.js сообщает о своей «Смотреть» событием bs_watch', /Lampa\.Listener\.send\('bs_watch'/.test(BM));
    c = mkChrono({ net: fastNet, store: { bs_chrono_btn: 'false' } }); c.M.start();
    f = fullEv(c); c.calls.follow[0][1](f.ev);
    t('хронология: кнопка выключена в настройках — ни кнопки, ни запросов', kidsCls() === 'bs-watch,button--play,button--book' && c.reqs.length === 0);
    c.calls.follow[0][1]({ type: 'start', body: f.ev.body, data: f.ev.data });
    t('хронология: событие не «complite» — ничего', c.reqs.length === 0);

    // 12. Ревью 2.4.17 (схема из кеша, ✓ у фильмов с иностранным названием, зеркала, сборки, проверки данных) и QA 2.4.17
    // #2 оригинальное название — 7-е поле записи (по нему Lampa хранит просмотр); старые 6 полей — как раньше
    const SW7 = JSON.parse(JSON.stringify(SW_FR));
    SW7.x[11].push('Star Wars'); SW7.x[1891].push('');
    let fi = c.M._fromIndex(SW7);
    t('ревью 2.4.17 #2: 7-е поле — оригинальное название (o); пустое и старые 6 полей — o пустое',
        fi.nodes[11].o === 'Star Wars' && fi.nodes[1891].o === '' && fi.nodes[1893].o === '' && c.M._fromIndex(SW_FR).nodes[11].o === '');
    c = mkChrono({ lampa: { Timeline: { watched: cd => (cd.original_title === 'Star Wars' ? 90 : cd.original_title === 'Эпизод V' ? 30 : 0) } } });
    fi = c.M._fromIndex(SW7);
    t('ревью 2.4.17 #2: ✓ по оригинальному названию (хеш Lampa — original_title); без него — по русскому, как раньше',
        c.M._watched(fi.nodes[11]) === 'done' && c.M._watched(fi.nodes[1891]) === 30);
    // #3 рабочее зеркало помним и между запусками; raw.githubusercontent ждём не дольше 3 с
    c = mkChrono({ net: dataNet(null, /raw\.githubusercontent/) });
    c.M.probe(part(11, 'Звёздные войны', '1977-05-25'), () => {});
    const mir = c.store.bs_chrono_mirror;
    c = mkChrono({ net: dataNet(null, /raw\.githubusercontent/), store: { bs_chrono_mirror: mir } });
    has = null; c.M.probe(part(11, 'Звёздные войны', '1977-05-25'), v => { has = v; });
    t('ревью 2.4.17 #3: рабочее зеркало (jsDelivr) помним в localStorage — после перезапуска первым идёт оно, лежащий raw не ждём',
        mir === '1' && has === true && c.reqs.length === 1 && /cdn\.jsdelivr\.net/.test(c.reqs[0]));
    c = mkChrono({ net: dataNet(), store: { bs_chrono_mirror: '9' } });
    c.M.probe(part(11, 'Звёздные войны', '1977-05-25'), () => {});
    const c2 = mkChrono({ net: dataNet(), store: { bs_chrono_mirror: 'x' } });
    c2.M.probe(part(11, 'Звёздные войны', '1977-05-25'), () => {});
    t('ревью 2.4.17 #3: мусор в bs_chrono_mirror — с первого зеркала', /raw\.githubusercontent/.test(c.reqs[0]) && /raw\.githubusercontent/.test(c2.reqs[0]));
    t('ревью 2.4.17 #3: raw.githubusercontent — тайм-аут 3 с (остальные — 8 с)', /RAW_MS = 3000/.test(SRC_CHR) && /raw\\\.githubusercontent\\\.com\\\/\/\.test\(url\) \? RAW_MS : NET_MS/.test(SRC_CHR));
    // #4 на одном зеркале файл франшизы другой сборки (jsDelivr отстал или raw уже новее) — берём с другого зеркала
    c = mkChrono({ net: (u) => { const f = (u.match(/chrono-data\/([\w.]+)$/) || [])[1]; if (f === 'index.json') return IDX; if (f === 'f3.json') return /raw\.githubusercontent/.test(u) ? { b: 'B2', f: SH3.f } : SH3; return null; } });
    model = 'none'; c.M.load(part(11, 'Звёздные войны', '1977-05-25'), v => { model = v; });
    t('ревью 2.4.17 #4: файл франшизы не той сборки на одном зеркале — со следующего зеркала, без нового индекса',
        !!model && model.main.length === 3 && c.reqs.filter(u => /index\.json$/.test(u)).length === 1 && c.reqs.filter(u => /f3\.json$/.test(u)).length === 2);
    // #6 фильм в нескольких франшизах — ведёт в ту, где фильмов больше (порядок ключей не важен)
    t('ревью 2.4.17 #6: фильм в двух франшизах — в большей, а не в последней по порядку',
        c.M._idxBuild({ v: 2, b: 'x', s: 4, g: { 5: [5, 11, 12, 13], 11: [11, 20] } }).map[11] === 5 &&
        c.M._idxBuild({ v: 2, b: 'x', s: 4, g: { 11: [11, 1, 2, 3], 50: [50, 11] } }).map[11] === 11 &&
        c.M._idxBuild({ v: 2, b: 'x', s: 4, g: { 5: [5, 11, 12, 13], 11: [11, 20] } }).map[20] === 11);
    // #7 «по сюжету» — только из фильмов линии; битая запись кеша — как нет (не падаем, берём файл)
    const two = { 1: ['A', '2001', '', '', 'm', 1], 2: ['B', '2002', '', '', 'm', 2], 3: ['C', '2003', '', '', 's', 1] };
    t('ревью 2.4.17 #7: «по сюжету» с чужим id или повтором — переключателя нет; правильный — есть',
        c.M._fromIndex({ n: 'X', m: [1, 2], o: [2, 3], x: two }).story === null && c.M._fromIndex({ n: 'X', m: [1, 2], o: [1, 1], x: two }).story === null &&
        c.M._fromIndex({ n: 'X', m: [1, 2], o: [2, 1], x: two }).story.join() === '2,1');
    const fut = Date.now() + 1e7;
    c = mkChrono({ net: dataNet(), store: { bs_chrono_cache: JSON.stringify({ 'FB1:11': { x: fut, v: { title: 'X', main: [11, 999], story: null, nodes: { 11: { id: 11, kind: 'main' } } } },
        'FB1:603': { x: fut, v: { title: 'M', main: [603] } } }) } });
    model = 'none'; threw = false;
    try { c.M.load(part(11, 'Звёздные войны', '1977-05-25'), v => { model = v; }); } catch (e) { threw = true; }
    let model2 = 'none';
    try { c.M.load(part(603, 'Матрица', '1999-03-30'), v => { model2 = v; }); } catch (e) { threw = true; }
    t('ревью 2.4.17 #7: битая схема в кеше (линия без узла, нет узлов) — без ошибки, схема заново из файла',
        !threw && !!model && model.main.length === 3 && !!model2 && model2.main.length === 2 && c.reqs.filter(u => /f3\.json$/.test(u)).length >= 1);

    // экран: helper — схема из индекса (в тесте отвечает сразу, как из кеша)
    const scr = (cc, card) => {
        cc.M.start();
        const S = new cc.calls.Screen({ card });
        S.create();
        const html = S.render(true), q = k => callEls(html).filter(e => ccls(e).indexOf(k) >= 0);
        return { S, html, q };
    };
    // #1 схема из кеша рисуется до показа экрана (высота 0): размер и середину считаем, когда экран на экране
    c = mkChrono({ net: dataNet() });
    let sc = scr(c, { id: 11, title: 'Звёздные войны', source: 'tmdb' });
    const map0 = sc.q('bs-chr__map')[0], track0 = sc.q('bs-chr__track')[0];
    const top0 = track0.style.top;
    map0.offsetHeight = 600; track0.offsetHeight = 300; map0.offsetWidth = 1800;
    sc.S.start();
    t('ревью 2.4.17 #1: схема пришла до показа экрана — при показе (start / toggle) она посередине по высоте',
        top0 === '0px' && track0.style.top === '150px');
    // D: в шапке Lampa уже «Хронология» — над названием только «как связаны фильмы»; слово — только в «Стриме» (без шапки)
    const kw0 = sc.q('bs-chr__kw')[0];
    t('QA 2.4.17 D: «Хронология ·» над названием — отдельным словом, видно только в «Стриме»',
        !!kw0 && kw0.textContent === 'Хронология · ' && sc.q('bs-chr__kick')[0].textContent === 'Хронология · как связаны фильмы' &&
        /'\.bs-chr__kw\{display:none\}'/.test(SRC_CHR) && /'body\.bs-stream \.bs-chr__kw\{display:inline\}'/.test(SRC_CHR));
    // A: кадр — под ✓ и полоской просмотра; загрузился — заглушка с названием прячется
    c = mkChrono({ net: dataNet(), fav: { 11: { viewed: true } }, tl: { 1891: 40 } });
    sc = scr(c, { id: 11, title: 'Звёздные войны', source: 'tmdb' });
    const nodeOf = id => sc.q('bs-chr__node').find(e => e.getAttribute('data-id') === String(id));
    c$(nodeOf(11)).trigger('hover:focus');
    const th11 = nodeOf(11).children[0], th1891 = nodeOf(1891).children[0];
    const kids = th => th.children.map(e => ccls(e)[0]).join();
    const im11 = th11.children[0];
    if (im11 && im11.onload) im11.onload();
    t('QA 2.4.17 A: кадр — первым в рамке (под ✓ и полоской), загрузился — заглушка-название прячется',
        kids(th11) === 'bs-chr__img,bs-chr__ph,bs-chr__check' && kids(th1891) === 'bs-chr__img,bs-chr__ph,bs-chr__bar' &&
        ccls(th11).indexOf('bs-chr__thumb--pic') >= 0 && ccls(th1891).indexOf('bs-chr__thumb--pic') < 0);
    t('QA 2.4.17 A: ✓ и полоска — поверх кадра (z-index), заглушка под загруженным кадром скрыта, притушен только кадр',
        /'\.bs-chr__check\{position:absolute;z-index:1/.test(SRC_CHR) && /'\.bs-chr__bar\{position:absolute;z-index:1/.test(SRC_CHR) &&
        /'\.bs-chr__thumb--pic \.bs-chr__ph\{display:none\}'/.test(SRC_CHR) && /'\.bs-chr__node--done \.bs-chr__img--on\{opacity:\.65\}'/.test(SRC_CHR));
    // B: кадры у всех видимых колонок (на 1920 их ~7), а не только ±4 от фокуса
    const BIG = { n: 'Большая', m: [], o: 0, x: {} };
    for (let i = 1; i <= 25; i++) { BIG.m.push(100 + i); BIG.x[100 + i] = ['Фильм ' + i, (1990 + i) + '-01-01', '/b' + i + '.jpg', '', 'm', 100 + i]; }
    c = mkChrono({ net: dataNet(null, null, { 'index.json': { v: 2, b: 'B1', t: '', s: 4, g: { 101: BIG.m } }, 'f1.json': { b: 'B1', f: { 101: BIG } } }) });
    sc = scr(c, { id: 101, title: 'Фильм 1', source: 'tmdb' });
    sc.q('bs-chr__map')[0].offsetWidth = 1800;
    c$(sc.q('bs-chr__node')[0]).trigger('hover:focus');
    const withImg = sc.q('bs-chr__node').filter(e => e.children[0].children.some(k => ccls(k).indexOf('bs-chr__img') >= 0)).map(e => +e.getAttribute('data-id') - 101);
    t('QA 2.4.17 B: кадры у всех видимых колонок (1800 px — 10 колонок по 16 px·11.8) и ещё двух, дальних — нет',
        [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].every(i => withImg.indexOf(i) >= 0) && withImg.indexOf(20) < 0 && Math.max.apply(null, withImg) <= 12);
    // сборщик индекса (tools/chrono_build.py): 7-е поле и один фильм — в одной франшизе (self-test, если есть python)
    {
        const cp = require('child_process');
        let r = null;
        for (const py of ['python3', 'python']) { r = cp.spawnSync(py, [path.join(SRC, '..', 'tools', 'chrono_build.py'), '--self-test'], { encoding: 'utf8' }); if (!r.error && r.status !== 9009) break; }
        if (r && !r.error && r.status !== 9009) t('ревью 2.4.17 #2/#6: chrono_build.py --self-test (оригинальное название, фильм — в одной франшизе)', r.status === 0 && /self-test ok/.test(r.stdout));
        else console.log('  (python нет — self-test chrono_build.py пропущен)');
    }

    // 11. Тексты TMDB / Wikidata — только textContent: innerHTML только для своего значка и очистки; без blur
    const SRCC = fs.readFileSync(path.join(SRC, 'bschrono.js'), 'utf8');
    const inner = SRCC.match(/\.innerHTML\s*=\s*[^;]+;/g) || [];
    t('хронология: innerHTML — только свой значок и очистка (данные — textContent)', inner.length > 0 && inner.every(s => /=\s*(ICON|'')\s*;/.test(s)));
    t('хронология: без blur и backdrop-filter; анимации — только transform и opacity',
        !/filter\s*:\s*blur|backdrop-filter/.test(SRCC) && (SRCC.match(/tr\('transition', '[^']+'\)/g) || []).every(s => /'(transform|opacity) /.test(s)));
    // вид «Стрима» (правило 25, вид D): только внутри .bs-chr--s, фон — ночь, без чёрного, текст ≥ 1.3em и без уменьшения схемы
    const SCC = SRCC.slice(SRCC.indexOf('function streamCss(tr)'), SRCC.indexOf('function addCss()'));
    t('хронология: вид «Стрима» — фон ночь, без чёрного, текст ≥ 1.3em, фокус — светлая рамка у узлов и белая заливка у переключателя',
        /'\.bs-chr\.bs-chr--s\{background:' \+ NIGHT/.test(SCC) && /NIGHT = '#0B1326'/.test(SCC) && !/#000\b|rgba\(0,0,0/.test(SCC) &&
        (SCC.match(/font-size:[\d.]+em/g) || []).every(x => parseFloat(x.slice(10)) >= 1.3) && /\.bs-chr__node\.focus:after\{opacity:1\}/.test(SCC) &&
        /\.bs-chr__mode\.focus:before\{opacity:1\}/.test(SCC) && /s: \{ min: 1,/.test(SRCC));
}
/* ---- loader.js / update.js: «Хронология» зарегистрирована ---- */
{
    const L = fs.readFileSync(path.join(SRC, 'loader.js'), 'utf8'), U = fs.readFileSync(path.join(SRC, 'update.js'), 'utf8');
    const lay = L.slice(L.indexOf('var BS_SETTINGS_LAYOUT'), L.indexOf('var BS_SETTINGS_HIDDEN'));
    const local = (U.match(/var LOCAL = \[([^\]]*)\]/) || [])[1] || '';
    t('хронология: bschrono.js в update.js — после bsstyle.js, до loader.js', local.indexOf("'bschrono.js'") > local.indexOf("'bsstyle.js'") && local.indexOf("'bschrono.js'") < local.indexOf("'loader.js'"));
    t('хронология: loader.js запускает BSChrono (вид строки — для Android) после BSStyle', /\['BS chrono', function \(\) \{ BSChrono\.start\(\); \}\]/.test(L) && L.indexOf('BSChrono.start()') > L.indexOf('BSStyle.start()'));
    t('хронология: пункт «Кнопка «Хронология»» в «Sunic Apps → Интерфейс» после «Смотреть»', /'bs_watch_btn', 'bs_chrono_btn'/.test(lay) && /\['bs_iface', \[[^\]]*'bs_chrono_btn'/.test(lay));
}
/* ---- уведомления «обновлена / обновится / запущена»: несколько запусков подряд с тем же localStorage (2.4.19) ----
 * Владелец: «внизу пишет, что версия обновлена до X; выключаю и включаю — опять то же, и так каждый раз».
 * Здесь выполняется весь loader.js: запуск за запуском, общие localStorage и IndexedDB, сеть и часы — поддельные. */
{
    const crypto = require('crypto');
    const L = fs.readFileSync(path.join(SRC, 'loader.js'), 'utf8');
    const HB = /BS_BUNDLED_HASH = '([0-9a-f]+)'/.exec(L)[1], VB = /BS_BUNDLED_VERSION = '([\d.]+)'/.exec(L)[1];
    const build = (v, h) => { const js = 'window.__core(' + JSON.stringify(v) + ');/*' + h + '*/' + ' '.repeat(600000), bytes = Buffer.from(js, 'utf8');
        return { a: { app_version: v, hash: h }, bytes, sha: crypto.createHash('sha256').update(bytes).digest('hex') }; };
    let clock = 1.8e12;
    // P — то, что переживает запуск: { store (localStorage), idb (своя копия ядра) }.
    // o: server — сборка на сервере (или функция от времени с запуска), netUpAt — сеть поднялась через столько мс после
    // запуска (ТВ только что включили), noIdb / idbPutFails — свою копию хранить негде, oldTv — нет TextDecoder (без
    // сверки), lsFull — localStorage не принимает новые ключи, run — сколько работает Lampa.
    function launch(P, o) {
        const t0 = clock, timers = [], notes = [], log = []; let tid = 0, ctx = null;
        const at = (f, ms, rep) => { const x = { id: ++tid, f, at: clock + (ms || 0), rep: rep ? (ms || 1) : 0 }; timers.push(x); return x.id; };
        const clear = id => { const i = timers.findIndex(x => x.id === id); if (i >= 0) timers.splice(i, 1); };
        const advance = ms => { const end = clock + ms; for (;;) { timers.sort((a, b) => a.at - b.at || a.id - b.id); const x = timers[0]; if (!x || x.at > end) break;
            clock = Math.max(clock, x.at); if (x.rep) x.at = clock + x.rep; else timers.shift(); x.f(); } clock = end; };
        class D extends Date { static now() { return clock; } }
        const srv = () => (typeof o.server === 'function' ? o.server(clock - t0) : o.server);
        const ls = { getItem: k => (k in P.store ? P.store[k] : null), setItem: (k, v) => { if (o.lsFull && !(k in P.store)) throw new Error('QuotaExceededError'); P.store[k] = String(v); },
            removeItem: k => { delete P.store[k]; }, key: i => Object.keys(P.store)[i], get length() { return Object.keys(P.store).length; } };
        const w = { localStorage: ls, appready: false, addEventListener() {}, location: { protocol: 'http:', reload() { log.push('reload'); } } };
        if (!o.oldTv) w.TextDecoder = TextDecoder;
        w.__core = v => { log.push('core:' + v);
            w.Lampa = { Manifest: { app_version: v }, Noty: { show: x => notes.push(x) }, Storage: { listener: { follow() {} } }, Player: { listener: { follow() {} }, opened: () => false } };
            ctx.Lampa = w.Lampa; at(() => { w.appready = true; }, 4000); };
        const clone = x => (x ? JSON.parse(JSON.stringify(x)) : undefined);
        if (!o.noIdb) w.indexedDB = { open() { const rq = {}; at(() => { rq.result = { close() {}, transaction() { const tx = {}; tx.objectStore = () => ({
            get() { const r = {}; at(() => { r.result = clone(P.idb.app); if (r.onsuccess) r.onsuccess(); if (tx.oncomplete) tx.oncomplete(); }, 50); return r; },
            put(val) { const r = {}; at(() => { if (o.idbPutFails) { if (tx.onerror) tx.onerror(); return; } P.idb.app = clone(val); if (r.onsuccess) r.onsuccess(); if (tx.oncomplete) tx.oncomplete(); }, 100); return r; },
            'delete'() { at(() => { delete P.idb.app; if (tx.oncomplete) tx.oncomplete(); }, 10); return {}; } }); return tx; } }; if (rq.onsuccess) rq.onsuccess(); }, 20); return rq; } };
        function XHR() { this.status = 0; }
        XHR.prototype = { open(m, u) { this.u = u; }, setRequestHeader() {}, send() {
            const x = this, u = x.u, s = srv(); let r = null, d = 300;
            if (/assembly\.json/.test(u)) { if (s) r = { text: JSON.stringify(s.a) }; }
            else if (/verify\.php/.test(u)) { if (s) r = { text: JSON.stringify({ ok: true, hash: s.a.hash, sha256: s.sha, size: s.bytes.length }) }; }
            else if (/app\.min\.js/.test(u)) { d = 2000; if (s) r = { bytes: s.bytes }; }
            else if (/css\/app\.css/.test(u)) r = { text: 'a{b:c}'.repeat(3000) };
            if (o.netUpAt && clock - t0 < o.netUpAt) { r = null; d = 3000; }
            log.push('xhr:' + u.replace(/\?.*/, '').split('/').pop());
            at(() => { if (!r) { if (x.onerror) x.onerror(); return; } x.status = 200;
                if (r.bytes) x.response = r.bytes.buffer.slice(r.bytes.byteOffset, r.bytes.byteOffset + r.bytes.length); else x.responseText = r.text;
                if (x.onload) x.onload(); }, d);
        } };
        const body = { appendChild(e) {
            if (e.tag !== 'script') return;
            if (e.text) { vm.runInContext(e.text, ctx); return; }                                    // своя копия ядра
            if (e.src === 'app.js') at(() => { w.__core(VB); if (e.onload) e.onload(); }, 500);       // ядро из пакета
            else at(() => { const s = srv(); if (s && !(o.netUpAt && clock - t0 < o.netUpAt)) { w.__core(s.a.app_version); if (e.onload) e.onload(); } else if (e.onerror) e.onerror(); }, 3000);
        } };
        const document = { hidden: false, body, addEventListener() {}, getElementById: () => null, createElement: tag => ({ tag, style: {}, appendChild() {}, parentNode: null }),
            createTextNode: s => s, getElementsByTagName: () => [body], querySelector: () => null };
        w.document = document;
        ctx = { window: w, document, location: w.location, XMLHttpRequest: XHR, console: { log() {} }, Date: D, JSON, Math, String, Array, Object, Number, parseInt, parseFloat, isNaN, RegExp,
            Uint8Array, Int32Array, setTimeout: (f, ms) => at(f, ms), setInterval: (f, ms) => at(f, ms, true), clearTimeout: clear, clearInterval: clear, navigator: { userAgent: 'test', onLine: true } };
        w.window = w; vm.createContext(ctx);
        vm.runInContext(L, ctx);
        advance(o.run || 2 * 3600000);
        const r = { notes, log, src: vm.runInContext('bsSource', ctx), ver: w.Lampa && w.Lampa.Manifest.app_version, saved: P.store.bs_version };
        clock += 3600000;                                                                              // ТВ выключен час
        return r;
    }
    const seq = (list, P) => { P = P || { store: {}, idb: {} }; return { P, runs: list.map(o => launch(P, o)) }; };
    const count = (runs, re) => runs.reduce((n, r) => n + r.notes.filter(x => re.test(x)).length, 0);
    const WILL = /обновится при следующем запуске/, DONE = /Lampa обновлена/, HELLO = /запущена/;
    // «новее пакета» — от версии пакета (VB), с выдуманными hash: настоящая следующая сборка Lampa не совпадёт с ними
    // (PR #15, 2026-12-03: тут было зашито 3.5.0 с hash настоящей 3.5.0 — когда она вошла в пакет, 4 теста упали)
    const VP = String(VB).split('.'), NA = VP[0] + '.' + ((+VP[1] || 0) + 1) + '.0', NB = VP[0] + '.' + ((+VP[1] || 0) + 1) + '.1';
    const SB = { a: { app_version: VB, hash: HB } }, S350 = build(NA, 'f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0'), S350b = build(NA, 'f1f1f1f1f1f1f1f1f1f1f1f1f1f1f1f1'),
        S351 = build(NB, 'f2f2f2f2f2f2f2f2f2f2f2f2f2f2f2f2');
    const LATE = 25000;                                         // сеть поднялась через 25 с после включения ТВ

    // обычная жизнь: сервер = пакет → на сервере 3.5.0 → своя копия → без сети → снова сеть
    let q = seq([{ server: SB }, { server: S350 }, { server: S350 }, { server: null }, { server: S350 }, { server: S350, netUpAt: LATE }]);
    t('запуски: «запущена» — один раз, «обновлена» — один раз на пакет → новее, дальше тихо (копия, нет сети, поздняя сеть)',
        count(q.runs, HELLO) === 1 && count(q.runs, DONE) === 1 && q.runs[1].notes.join() === 'Lampa обновлена: ' + VB + ' → ' + NA &&
        q.runs.slice(2).every(r => r.ver === NA && r.src === 'cache' && r.notes.length === 0) && count(q.runs, WILL) === 0);
    q = seq([{ server: S350 }, { server: S351 }, { server: S351 }, { server: S351, netUpAt: LATE }]);
    t('запуски: ещё новая сборка — «обновлена: новая → ещё новая» один раз', count(q.runs, DONE) === 1 && q.runs[1].notes.join() === 'Lampa обновлена: ' + NA + ' → ' + NB && q.runs[3].notes.length === 0);
    // ТВ включили, сети ещё нет → пакет; копия скачалась фоном → обещание один раз → следующий запуск из копии
    q = seq([{ server: SB }, { server: S350, netUpAt: LATE }, { server: S350, netUpAt: LATE }, { server: S350, netUpAt: LATE }]);
    t('запуски: поздняя сеть, копия сохраняется — «обновится» один раз, потом «обновлена» один раз, потом тихо',
        q.runs[1].src === 'bundled' && count(q.runs, WILL) === 1 && count(q.runs, DONE) === 1 && q.runs[2].src === 'cache' && q.runs[3].src === 'cache' && q.runs[3].notes.length === 0);

    // === сама ошибка: ТВ не может хранить свою копию ядра и после включения стартует из пакета ===
    q = seq([{ server: SB }].concat([1, 2, 3].map(() => ({ server: S350, netUpAt: LATE, noIdb: true }))));
    t('запуски: нет IndexedDB, сеть поздняя — «обновится при следующем запуске» не на каждом запуске', count(q.runs, WILL) <= 1);
    t('запуски: нет IndexedDB — копии нет, значит и перезапуска ради неё нет', q.runs.every(r => r.log.indexOf('reload') < 0));
    q = seq([{ server: SB }].concat([1, 2, 3].map(() => ({ server: S350, netUpAt: LATE, idbPutFails: true }))));
    t('запуски: копия не сохранилась (нет места) — «обновится» не обещаем вовсе', count(q.runs, WILL) === 0);
    t('запуски: копия не сохранилась — ядро за запуск качается один раз, а не каждые 30 минут', q.runs.slice(1).every(r => r.log.filter(x => x === 'xhr:app.min.js').length <= 1));
    q = seq([{ server: SB, oldTv: true }].concat([1, 2, 3].map(() => ({ server: S350, netUpAt: LATE, oldTv: true }))));
    t('запуски: старый ТВ без сверки, сеть поздняя — «обновится» один раз на сборку, а не на каждом запуске', count(q.runs, WILL) === 1);
    q = seq([{ server: S350, oldTv: true }, { server: S350, netUpAt: LATE, oldTv: true }, { server: S350, netUpAt: LATE, oldTv: true }]);
    t('запуски: старый ТВ уже был на новой сборке, старт из пакета — про неё сказали один раз, bs_version не трогаем',
        count(q.runs, WILL) === 1 && count(q.runs, DONE) === 0 && q.runs[2].saved === NA);
    // byskaz пересобрал ту же версию (другой hash): «3.5.0 обновится», когда 3.5.0 и работает, — не говорим
    q = seq([{ server: S350 }, { server: ms => (ms < 600000 ? S350 : S350b) }, { server: S350b }, { server: S350b }]);
    t('запуски: та же версия, новый hash — без «обновится» и без «обновлена», сборка встаёт молча',
        count(q.runs, WILL) === 0 && count(q.runs, DONE) === 0 && !!q.P.idb.app && q.P.idb.app.hash === S350b.a.hash && q.runs[3].src === 'cache');
    // localStorage полон — запомнить версию нельзя: не повторяем «запущена» / «обновлена» на каждом запуске
    q = seq([{ server: S350, lsFull: true }, { server: S350, lsFull: true }, { server: S350, lsFull: true }]);
    t('запуски: bs_version не записалась — «запущена» не на каждом запуске', count(q.runs, HELLO) <= 1);
    // сервер вернулся на сборку пакета (версия меньше) — это не «обновлена»
    q = seq([{ server: S350 }, { server: SB }, { server: SB }]);
    t('запуски: версия стала меньше (новая → пакет) — без «обновлена», версия запомнена', count(q.runs, DONE) === 0 && q.runs[2].saved === VB && q.runs[1].ver === VB);

    // версия неизвестна ('?') — не запоминаем и не показываем
    {
        const fn = L.slice(L.indexOf('function bsRunningVersion()'), L.indexOf('/** Запрос assembly.json.'));
        const verNum = v => { const m = /(\d+)\.(\d+)\.(\d+)/.exec(String(v || '')); return m ? +m[1] * 1e6 + +m[2] * 1e3 + +m[3] : 0; };
        const run = (store, lampa, remote) => { const notes = [];
            const c = { window: { localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } } }, Lampa: lampa, bsSource: 'server', bsCore: null, bsRemote: remote,
                BS_BUNDLED_VERSION: VB, bsNoty: x => notes.push(x), bsVerNum: verNum, console: { log() {} }, Date, String };
            vm.createContext(c); vm.runInContext(fn + ';bsAnnounce();', c); return { notes, store }; };
        let a = run({ bs_version: '3.5.0' }, {}, { hash: 'ff' });
        t('версия Lampa неизвестна: «?» не запоминаем и не пишем «обновлена: 3.5.0 → ?»', a.notes.length === 0 && a.store.bs_version === '3.5.0');
        a = run({ bs_version: '?' }, { Manifest: { app_version: '3.5.0' } }, null);
        t('в bs_version осталось «?» от старой версии — это «запущена», а не «обновлена: ? → 3.5.0»', a.notes.join() === 'Lampa 3.5.0 запущена' && a.store.bs_version === '3.5.0');
        a = run({ bs_version: '3.5.0' }, { Manifest: { app_version: ' 3.5.0 ' } }, null);
        t('та же версия с пробелами — не «обновлена»', a.notes.length === 0);
    }
}
/* ---- update.js: «Обновление Sunic Apps X готово» — один раз; поставилось — следующие запуски молчат ---- */
{
    const U = fs.readFileSync(path.join(SRC, 'update.js'), 'utf8');
    const M = { version: '9.9.9', files: ['loader.js'] }, store = {};
    const launch = () => {
        const notes = [], iv = [], to = [];
        function X() { this.open = (m, u) => { this.u = u; }; this.send = () => { if (/version\.json/.test(this.u)) { this.status = 200; this.responseText = JSON.stringify(M); } else this.status = 200; this.onload(); }; }
        const w = { localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } }, location: { reload() {} } };
        const ctx = { window: w, XMLHttpRequest: X, document: { write() {}, createElement: () => ({ style: {} }), body: { appendChild() {} } }, Lampa: { Noty: { show: x => notes.push(x) } },
            tizen: { application: { getCurrentApplication: () => ({ appInfo: { version: '2.4.18' } }) } },
            setInterval: f => { iv.push(f); return 1; }, clearInterval() {}, setTimeout: f => { to.push(f); return 1; }, JSON, Date, Math, String, Number, console: { log() {} } };
        w.window = w; vm.createContext(ctx);
        vm.runInContext(U, ctx);
        w.appready = true; iv.forEach(f => f()); to.slice().forEach(f => { try { f(); } catch (e) {} });   // Lampa поднялась → проверка version.json
        return { notes, remote: w.BSUpdate._remote, ran: w.BS_REMOTE_VERSION };
    };
    const a = launch(), b = launch(), c = launch();
    t('обновление функций: нашли 9.9.9 — «готово» один раз, запуск ещё на пакете', !a.remote && a.notes.length === 1 && /9\.9\.9 готово/.test(a.notes[0]));
    t('обновление функций: следующий запуск — на 9.9.9, без уведомлений, метка попытки снята', b.remote && b.ran === '9.9.9' && b.notes.length === 0 && !('bs_upd_try' in store));
    t('обновление функций: и третий запуск молчит (bs_upd — запись о версии, не «ждёт обновления»)', c.remote && c.notes.length === 0 && store.bs_upd_ran === '9.9.9');
}
/* ---- bsturk.js: «Турецкие сериалы» — запросы TMDB, фильтр, кеш и очередь, начатое, регистрация ---- */
{
    const TK = load('bsturk.js', 'BSTurk', {}), K = TK.M, D = '2026-12-02';
    const qs = u => { const o = {}; u.split('?')[1].split('&').forEach(p => { const [k, v] = p.split('='); o[k] = (k in o) ? o[k] + '|DUP' : v; }); return o; };
    const once = u => !/\|DUP/.test(JSON.stringify(qs(u)));
    let q = qs(K._query({}, D));
    t('турецкие: по умолчанию — язык tr, без мультфильмов/новостей/реалити/ток-шоу, популярные, ≥5 оценок',
        K._query({}, D).indexOf('discover/tv?') === 0 && q.with_original_language === 'tr' && q.without_genres === '16,10763,10764,10767' &&
        q.sort_by === 'popularity.desc' && q['vote_count.gte'] === '5' && !q.page && !q.with_status && !q['first_air_date.gte']);
    // год сетки — как в каталогах (Кинопоиск, IMDb, Plex: год сериала — год начала): сначала премьеры года (фаза 1),
    // потом начатые раньше, но шедшие в этом году (фаза 2; по одной премьере «2026 + Исторические» было пусто, владелец 2026-12-03)
    q = qs(K._query({ year: '2019', genre: 18, status: 'on', sort: 'pop' }, D));
    t('турецкие: год 2019 + драма + выходят — сначала премьеры 2019-го (first_air_date), без дат серий', q['first_air_date.gte'] === '2019-01-01' && q['first_air_date.lte'] === '2019-12-31' &&
        !q['air_date.gte'] && !q['air_date.lte'] && !q.first_air_date_year && q.with_genres === '18' && q.with_status === '0');
    q = qs(K._query({ year: '2019', genre: 18, status: 'on', sort: 'pop', phase: 2, page: 2 }, D));
    t('турецкие: год 2019, фаза 2 — шли в 2019-м (air_date), а начались раньше; жанр, статус, страница — те же',
        q['air_date.gte'] === '2019-01-01' && q['air_date.lte'] === '2019-12-31' && !q['first_air_date.gte'] && q['first_air_date.lte'] === '2018-12-31' &&
        q.with_genres === '18' && q.with_status === '0' && q.page === '2' && q.sort_by === 'popularity.desc');
    // владелец, 2026-12-03: «Год: 2026» + «Исторические» — «Ничего не нашлось»; потом — плитки «2006» под «Год: 2026»
    q = qs(K._query({ year: '2026', genre: 10768, sort: 'pop' }, D));
    const q2 = qs(K._query({ year: '2026', genre: 10768, sort: 'pop', phase: 2 }, D));
    t('турецкие: «Год: 2026» + «Исторические» — премьеры 2026-го, потом идущие с прошлых лет',
        q['first_air_date.gte'] === '2026-01-01' && q['first_air_date.lte'] === '2026-12-31' && !q['air_date.gte'] && q.with_genres === '10768' &&
        q2['air_date.gte'] === '2026-01-01' && q2['air_date.lte'] === '2026-12-31' && q2['first_air_date.lte'] === '2025-12-31' && !q2['first_air_date.gte'] && q2.with_genres === '10768');
    q = qs(K._query({ year: '2019', airFrom: '2026-11-25', airTo: D, from: '2026-01-01', to: D, status: 'on' }, D));
    t('турецкие: год поверх ряда с датами — границы года, каждый параметр один раз (обе фазы)',
        once(K._query({ year: '2019', airFrom: '2026-11-25', airTo: D, from: '2026-01-01', to: D }, D)) && once(K._query({ year: '2019', airFrom: '2026-11-25', airTo: D, from: '2026-01-01', to: D, phase: 2 }, D)) &&
        q['first_air_date.gte'] === '2019-01-01' && q['first_air_date.lte'] === '2019-12-31' && !q['air_date.gte'] && !q['air_date.lte'] &&
        qs(K._query({ year: '2019', airFrom: '2026-11-25', airTo: D, phase: 2 }, D))['air_date.gte'] === '2019-01-01');
    q = qs(K._query({ year: 'old', airFrom: '2026-11-25' }, D));
    t('турецкие: «1990-е и раньше» поверх ряда с датами серий — премьера до 2000-го, границы ряда не остаются', !('air_date.gte' in q) && !('air_date.lte' in q) && q['first_air_date.lte'] === '1999-12-31' && !q['first_air_date.gte']);
    q = qs(K._query({ year: '2000s', status: 'ended', sort: 'top', page: 3 }, D));
    t('турецкие: «2000-е», завершённые, по оценке (≥50 оценок), страница 3 — премьеры 2000-х', q['first_air_date.gte'] === '2000-01-01' && q['first_air_date.lte'] === '2009-12-31' && !q['air_date.gte'] &&
        q.with_status === '3%7C4' && q.sort_by === 'vote_average.desc' && q['vote_count.gte'] === '50' && q.page === '3');
    q = qs(K._query({ year: '2000s', phase: 2 }, D));
    t('турецкие: «2000-е», фаза 2 — шли в 2000-х, начались до 2000-го', q['air_date.gte'] === '2000-01-01' && q['air_date.lte'] === '2009-12-31' && q['first_air_date.lte'] === '1999-12-31' && !q['first_air_date.gte']);
    q = qs(K._query({ year: 'old' }, D));
    t('турецкие: «1990-е и раньше» — только верхняя граница премьеры', !q['first_air_date.gte'] && q['first_air_date.lte'] === '1999-12-31' && !q['air_date.lte']);
    t('турецкие: фазы — у года и десятилетия две, у «1990-е и раньше» и без года одна',
        K._phases('2026') === 2 && K._phases('2000s') === 2 && K._phases('old') === 1 && K._phases('') === 1 && K._phases('<b>') === 1);
    q = qs(K._query({ sort: 'new' }, D));
    t('турецкие: «Новые» — только уже вышедшие (до сегодня)', q.sort_by === 'first_air_date.desc' && q['first_air_date.lte'] === D);
    q = qs(K._query({ sort: 'new', year: '2030' }, D));
    t('турецкие: «Новые» в будущем году — премьеры не позже сегодня (пусто), фаза 2 — серии в том году', q['first_air_date.lte'] === D && q['first_air_date.gte'] === '2030-01-01' &&
        qs(K._query({ sort: 'new', year: '2030', phase: 2 }, D))['air_date.gte'] === '2030-01-01' && qs(K._query({ sort: 'new', year: '2030', phase: 2 }, D))['first_air_date.lte'] === D);
    q = qs(K._query({ sort: 'new', year: '2026' }, D));
    t('турецкие: «Новые» + год — премьеры года, не позже сегодня (анонсов нет)', q.sort_by === 'first_air_date.desc' && q['first_air_date.gte'] === '2026-01-01' && q['first_air_date.lte'] === D);
    t('турецкие: год на плитке фазы 2 — «премьера–год фильтра», чтобы совпадал с «Год: 2026»',
        K._span('2006', '2026') === '2006–2026' && K._span('2026', '2026') === '2026' && K._span('1998', '2000s') === 'с 1998' && K._span('2003', '2000s') === '2003' &&
        K._span('2006', '') === '2006' && K._span('', '2026') === '' && K._span('1995', 'old') === '1995');
    const ps = K._turn({ phase: 1, page: 0, pages: 1 }, 1, 3, '2026');
    const ps2 = K._turn({ phase: 1, page: 2, pages: 3 }, 3, 3, '2026'), ps3 = K._turn({ phase: 2, page: 0, pages: 1 }, 1, 1, '2026'), ps4 = K._turn({ phase: 1, page: 0, pages: 1 }, 1, 1, '');
    t('турецкие: листание — премьеры до конца, потом фаза 2 с первой страницы; конец фазы 2 и сетка без года — конец',
        ps.phase === 1 && ps.page === 1 && ps.pages === 3 && ps2.phase === 2 && ps2.page === 0 && ps2.pages === 1 &&
        ps3.phase === 2 && ps3.page >= ps3.pages && ps4.phase === 1 && ps4.page >= ps4.pages && K._turn({ phase: 1, page: 0, pages: 1 }, 1, 1, 'old').phase === 1);
    q = qs(K._query({ genre: 16, sort: 'bogus', status: 'x', vc: 0 }, D));
    t('турецкие: мультфильмы жанром не включить; неизвестные сортировка и статус — по умолчанию; vc 0 — без оценок',
        !q.with_genres && q.sort_by === 'popularity.desc' && !q.with_status && !('vote_count.gte' in q));
    const rows = K._rows(D), R = {};
    rows.forEach(r => { R[r.id] = r; });
    t('турецкие: ряды экрана — неделя, выходят, новинки года, премьеры, популярные, лучшие, завершённые, жанры',
        ['week', 'air', 'new', 'soon', 'pop', 'top', 'ended', 'g18', 'g35', 'g80', 'g10766'].every(k => R[k]) && R.new.t === 'Новинки 2026');
    q = qs(K._query(R.week.q, D));
    t('турецкие: «Новые серии на этой неделе» — серии за 7 дней по сегодня, популярные', q['air_date.gte'] === '2026-11-25' && q['air_date.lte'] === D && q.sort_by === 'popularity.desc');
    q = qs(K._query(R.soon.q, D));
    t('турецкие: «Премьеры скоро» — с завтрашнего дня, без минимума оценок', q['first_air_date.gte'] === '2026-12-03' && !('vote_count.gte' in q) && !q['first_air_date.lte']);
    q = qs(K._query(R.air.q, D));
    t('турецкие: «Сейчас выходят» — статус «выходит», серии за 45 дней', q.with_status === '0' && q['air_date.gte'] === '2026-10-18');
    t('турецкие: «Новинки года» — с 1 января по сегодня', qs(K._query(R['new'].q, D))['first_air_date.gte'] === '2026-01-01' && qs(K._query(R['new'].q, D))['first_air_date.lte'] === D);
    t('турецкие: ни в одном запросе параметр не повторяется', rows.every(r => once(K._query(r.q, D))) && once(K._query({ year: '2019', genre: 18, status: 'ended', sort: 'new', page: 2, airFrom: D }, D)));
    t('турецкие: даты — через границу месяца и года', K._addDays('2026-01-01', -1) === '2025-12-31' && K._addDays('2024-02-28', 1) === '2024-02-29' && K._addDays('x', 1) === '');
    const ch = K._yearChips(2026);
    t('турецкие: «По годам» — 2026…2010, «2000-е», «1990-е и раньше»', ch[0].y === '2026' && ch[16].y === '2010' && ch.length === 19 && ch[17].y === '2000s' && ch[18].t === '1990-е и раньше'
        && !ch.some(c => c.y === '2009'));
    t('турецкие: границы годов', K._yearRange('2015').join() === '2015-01-01,2015-12-31' && K._yearRange('').join() === ',' && K._yearRange('20x5').join() === ',');
    // отбор карточек
    const ok = { id: 1, poster_path: '/a.jpg', original_language: 'tr', genre_ids: [18] };
    t('турецкие: без обложки, не турецкое, ток-шоу/реалити/новости/мультфильм — не показываем', K._keep(ok) && !K._keep({ id: 2, original_language: 'tr' }) &&
        !K._keep({ id: 3, poster_path: '/b', original_language: 'en' }) && K._keep({ id: 4, poster_path: '/b', original_language: 'en', origin_country: ['TR'] }) &&
        [16, 10763, 10764, 10767].every(g => !K._keep({ id: 5, poster_path: '/b', original_language: 'tr', genre_ids: [18, g] })));
    const seen = {};
    const m1 = K._merge([{ results: [ok, { id: 6, poster_path: '/c', original_language: 'tr' }, ok] }], seen), m2 = K._merge([{ results: [ok, { id: 7, poster_path: '/d', original_language: 'tr' }] }, null], seen);
    t('турецкие: без повторов на всех страницах сетки, пустой ответ не ломает', m1.map(c => c.id).join() === '1,6' && m2.map(c => c.id).join() === '7');
    // кеш и очередь
    const calls = [];
    K._reset();
    K._setNet((p, okf, failf) => calls.push({ p, ok: okf, fail: failf }));
    const got = [], A = {}, B = {};
    K._get('discover/tv?a', j => got.push(['a1', j && j.results.length]), A);
    K._get('discover/tv?a', j => got.push(['a2', j && j.results.length]), B);
    K._get('discover/tv?b', j => got.push(['b', j]), A);
    K._get('discover/tv?c', j => got.push(['c', j]), A);
    K._get('discover/tv?d', j => got.push(['d', j]), B, true);
    t('турецкие: одинаковые запросы склеиваются; одновременно не больше 2; ряд на экране — вперёд очереди',
        calls.length === 2 && calls[0].p === 'discover/tv?a' && calls[1].p === 'discover/tv?b' && K._queue().q.join() === 'discover/tv?d,discover/tv?c');
    calls[0].ok({ results: [Object.assign({ extra: 'x'.repeat(10), overview: 'y'.repeat(900) }, ok)], total_pages: 900, total_results: 3 });
    t('турецкие: ответ — всем ждущим, следующий из очереди ушёл; лишние поля и длинное описание отрезаны, страниц не больше 500',
        got.join() === 'a1,1,a2,1' && calls.length === 3 && calls[2].p === 'discover/tv?d' && K._cacheGet('discover/tv?a').results[0].extra === undefined &&
        K._cacheGet('discover/tv?a').results[0].overview.length === 500 && K._cacheGet('discover/tv?a').total_pages === 500);
    K._drop(A);
    t('турецкие: экран ушёл — его запросы из очереди убраны, чужие остались', K._queue().q.length === 0);
    calls[1].fail();
    t('турецкие: ошибка — null и не в кеш', got[2][0] === 'b' && got[2][1] === null && K._cacheGet('discover/tv?b') === null);
    let sync = null;
    K._get('discover/tv?a', j => { sync = j; }, A);
    t('турецкие: повтор из кеша — сразу, без сети', sync && sync.results.length === 1 && calls.length === 3);
    const now0 = Date.now, T0 = now0();
    try { Date.now = () => T0 + 31 * 60000; t('турецкие: кеш — 30 минут', K._cacheGet('discover/tv?a') === null); } finally { Date.now = now0; }
    K._reset();
    for (let i = 0; i < 90; i++) K._cachePut('k' + i, { results: [] });
    t('турецкие: кеш не больше 80 ответов, старые уходят', K._cacheGet('k89') && K._cacheGet('k85') && K._queue().running === 0);
    // фильтр сетки
    const F = load('bsturk.js', 'BSTurk', { bs_turk_filter: '{"year":"2019","genre":18,"status":"on","sort":"top"}' }).M._loadFilter();
    const Fbad = load('bsturk.js', 'BSTurk', { bs_turk_filter: '{"year":"<b>","genre":999,"status":"x","sort":"y"}' }).M._loadFilter();
    const Fnone = load('bsturk.js', 'BSTurk', { bs_turk_filter: 'oops' }).M._loadFilter();
    t('турецкие: последний фильтр помнится; мусор — по умолчанию', F.year === '2019' && F.genre === 18 && F.status === 'on' && F.sort === 'top' &&
        Fbad.year === '' && Fbad.genre === 0 && Fbad.status === '' && Fbad.sort === 'pop' && Fnone.sort === 'pop');
    const st = {}, TS = load('bsturk.js', 'BSTurk', st).M;
    TS._saveFilter({ year: 'old', genre: 35, status: 'ended', sort: 'new', airFrom: 'x' });
    t('турецкие: фильтр сохраняется без полей ряда', st.bs_turk_filter === '{"year":"old","genre":35,"status":"ended","sort":"new"}' && TS._loadFilter().year === 'old');
    t('турецкие: заголовок сетки', K._filterTitle({ year: '2019', genre: 18, status: 'on' }) === '2019 · Драма · Выходят' && K._filterTitle({}) === 'Все сериалы' &&
        K._filterTitle({ year: '2000s', status: 'ended' }) === '2000-е · Завершённые');
    // начатое: память «Продолжить с места», потом история Lampa; только турецкие сериалы
    const TC = load('bsturk.js', 'BSTurk', {});
    const rec = (id, lang, extra) => ({ card: Object.assign({ id, name: 'S' + id, original_language: lang, first_air_date: '2020-01-01' }, extra || {}), pos: 300, dur: 600, s: 1, e: 2 });
    TC.w.BSContinue = TC.ctx.BSContinue = { _load: () => [rec(1, 'tr'), rec(2, 'en'), rec(3, 'tr', { name: '', first_air_date: '', title: 'Фильм', original_title: 'Film' }), Object.assign(rec(4, 'tr'), { done: true })], _label: r => 'S' + r.s + ' E' + r.e };
    TC.w.Lampa = TC.ctx.Lampa = { Favorite: { get: () => [{ id: 1, name: 'S1', original_language: 'tr' }, { id: 9, name: 'H', origin_country: ['TR'], original_language: 'tr' }, { id: 10, name: 'X', original_language: 'tr', source: 'ivi' }, { id: 11, name: 'E', original_language: 'en' }] } };
    const cc = TC.M._contCards();
    t('турецкие: «Продолжить просмотр» — начатые турецкие сериалы (с места и из истории), без повторов, фильмов и чужих источников',
        cc.map(c => c.card.id).join() === '1,4,9' && cc[0].rec && cc[0].label === 'S1 E2' && Math.abs(cc[0].prog - 0.5) < 1e-9 && cc[1].prog === 1 && cc[2].rec === null);
    TC.w.BSContinue = TC.ctx.BSContinue = { _load: () => { throw new Error('x'); } };
    TC.w.Lampa = TC.ctx.Lampa = {};
    t('турецкие: без памяти и истории — пусто, без ошибок', TC.M._contCards().length === 0);
    // код: тексты TMDB — textContent; анимации — transform и opacity; без blur
    const SRCT = fs.readFileSync(path.join(SRC, 'bsturk.js'), 'utf8');
    const inner = SRCT.match(/\.innerHTML\s*=\s*[^;]+;/g) || [];
    t('турецкие: innerHTML — только свой значок и очистка (данные — textContent)', inner.length > 0 && inner.every(x => /=\s*(icon|'')\s*;/.test(x)));
    const css = K._css('#D93A3A');
    t('турецкие: без blur и backdrop-filter; анимации — только transform и opacity', !/blur|backdrop-filter/.test(css) &&
        (SRCT.match(/tr\('transition', '[^']+'\)/g) || []).every(x => /'(transform|opacity) [^,]+'\)$/.test(x)));
    t('турецкие: в «Стриме» на экранах раздела шапки Lampa нет', /body\.bs-stream-rail\.bs-turk-on \.head\{display:none\}/.test(css));
    // вид «Стрима» (правило 25, вид D): только внутри .bs-tk--s («Как в Lampa» не меняется), фон — ночь, нет чёрного, текст ≥ 1.3em,
    // фокус — белая заливка / светлая рамка; шаг рядов и сетки: карточка ×1.1 с рамкой (.22em) и ободком (.14em) не касается соседей
    const scss = css.slice(css.indexOf('.bs-tk.bs-tk--s{')).split('\n');
    t('турецкие: вид «Стрима» — только внутри .bs-tk--s, фон ночь, без чёрного, текст ≥ 1.3em', scss.length > 40 &&
        scss.every(r => /^(\.bs-tk\.bs-tk--s|\.bs-tk--s |body \.bs-tk--s\.bs-tk--grid |body\.bs-stream-lite \.bs-tk--s )/.test(r)) && /\.bs-tk\.bs-tk--s\{background:#0B1326/.test(css) &&
        !scss.some(r => /#000\b|rgba\(0,0,0/.test(r)) && scss.join('').match(/font-size:[\d.]+em/g).every(x => parseFloat(x.slice(10)) >= 1.3));
    t('турецкие: вид «Стрима» — фокус: белая заливка у кнопок и полосок, светлая рамка у карточек, без кольца; выбранная полоска — вечер',
        /\.bs-tk--s \.bs-tk__btn\.focus:before\{opacity:1\}/.test(css) && /\.bs-tk--s \.bs-tk__chip\.focus:before\{opacity:1\}/.test(css) &&
        /\.bs-tk--s \.bs-tk__card\.focus:after\{opacity:1\}/.test(css) && /\.bs-tk--s \.bs-tk__pth\.focus:after|\.bs-tk--s \.bs-tk__pcard\.focus \.bs-tk__pth:after\{opacity:1\}/.test(css) &&
        /\.bs-tk--s \.bs-tk__chip--on\{background:#26345A/.test(css) && /body\.bs-stream-lite \.bs-tk--s \.bs-tk__card[^{]*\{-webkit-transition:none;transition:none\}/.test(css));
    {
        const m = /s: \{ cp: ([\d.]+), rh: [\d.]+, kh: [\d.]+, gpx: ([\d.]+), gpy: ([\d.]+), gtop: ([\d.]+) \}/.exec(SRCT), ext = w => w * 0.05 + (0.22 + 0.14) * 1.1;
        t('турецкие: вид «Стрима» — карточка ряда и постер ×1.1 с рамкой не ближе .3em к соседу (шаг рядов и сетки)', !!m &&
            +m[1] - 13 - ext(13) >= 0.3 && +m[2] - 8.4 - ext(8.4) >= 0.3 && +m[4] >= ext(12.6) + 0.2);
    }
    t('турецкие: картинки маленькие — кадры и постеры w300, афиша w780', !/'(w1280|original|w500)'/.test(SRCT) && /'w780'/.test(SRCT) && /'w300'/.test(SRCT));
    t('турецкие: нет setInterval и MutationObserver', !/setInterval|MutationObserver/.test(SRCT.replace(/\/\*[\s\S]*?\*\//g, '')));
    // регистрация
    const L = fs.readFileSync(path.join(SRC, 'loader.js'), 'utf8'), U = fs.readFileSync(path.join(SRC, 'update.js'), 'utf8');
    const local = (U.match(/var LOCAL = \[([^\]]*)\]/) || [])[1] || '';
    t('турецкие: bsturk.js в update.js — после bschrono.js, до loader.js', local.indexOf("'bsturk.js'") > local.indexOf("'bschrono.js'") && local.indexOf("'bsturk.js'") < local.indexOf("'loader.js'"));
    t('турецкие: loader.js запускает BSTurk (вид строки — для Android) после BSChrono', /\['BS turk', function \(\) \{ BSTurk\.start\(\); \}\]/.test(L) && L.indexOf('BSTurk.start()') > L.indexOf('BSChrono.start()'));
    // пункт меню: свой экран; нет bsturk.js — прежнее короткое меню
    const MT = load('bsmenu.js', 'BSMenu');
    let opened = 0, sel = 0;
    MT.w.BSTurk = MT.ctx.BSTurk = { ready: () => true, open: () => opened++ };
    MT.ctx.Lampa = { Select: { show: () => sel++ }, Controller: { enabled: () => ({ name: 'menu' }) } };
    MT.M.open();
    t('турецкие: пункт меню открывает свой экран раздела сразу, без меню', opened === 1 && sel === 0);
    MT.w.BSTurk.ready = () => false;
    MT.M.open();
    t('турецкие: экрана нет (старый пакет / нет API) — прежнее короткое меню', opened === 1 && sel === 1);
    // старт: компоненты и слушатель — по разу; нет API — тихо
    const TSt = load('bsturk.js', 'BSTurk', {}), comps = [], follows = [];
    TSt.ctx.document.getElementById = () => null; TSt.ctx.document.createElement = () => ({ setAttribute() {}, appendChild() {} }); TSt.ctx.document.createTextNode = () => ({});
    TSt.ctx.document.head = { appendChild() {} };
    TSt.w.Lampa = TSt.ctx.Lampa = { Component: { add: (n) => comps.push(n) }, Listener: { follow: (n) => follows.push(n) } };
    TSt.M.start(); TSt.M.start();
    t('турецкие: старт — экран и сетка, слушатель экранов, по разу', comps.join() === 'bs_turk,bs_turk_grid' && follows.join() === 'activity' && TSt.M.ready());
    const TN = load('bsturk.js', 'BSTurk', {});
    TN.w.Lampa = TN.ctx.Lampa = {};
    TN.M.start();
    t('турецкие: нет API ядра — не готов, меню откроет прежний список', !TN.M.ready());
}
/* ---- задача 12: главная кнопка сериала «Стрима» — план (BSContinue.plan) и откуда играло ---- */
{
    const C = load('bscontinue.js', 'BSContinue'), M = C.M;
    const tv = { id: 77, name: 'Разведка', original_name: 'Scout', first_air_date: '2019-01-01',
        seasons: [{ season_number: 0, episode_count: 3 }, { season_number: 1, episode_count: 8 }, { season_number: 2, episode_count: 10 }] };
    t('план: не сериал — null', M.plan({ id: 5, title: 'Фильм', original_title: 'F' }) === null);
    t('план: не смотрели — 1 сезон, 1 серия', JSON.stringify(M.plan(tv)) === '{"mode":"new","s":1,"e":1}');
    M._record(tv, 1, 3, 600, 2820, 1000, { src: 'z01', voice: 'LostFilm', q: '1080p' });
    let p = M.plan(tv);
    t('план: начатая серия — продолжить с места, остаток и доля', p.mode === 'cont' && p.s === 1 && p.e === 3 && p.left === 2220 && p.pct === 21);
    t('план: откуда играло — источник, озвучка, качество', p.src === 'z01' && p.voice === 'LostFilm' && p.q === '1080p');
    M._record(tv, 1, 3, 1200, 2820, 2000);
    t('план: новая запись без сведений об источнике — прежние остаются', M.plan(tv).src === 'z01' && M.plan(tv).pos === 1200);
    M._record(tv, 1, 3, 2800, 2820, 3000);
    p = M.plan(tv);
    t('план: серия досмотрена — следующая', p.mode === 'next' && p.s === 1 && p.e === 4);
    M._record(tv, 1, 8, 2800, 2820, 4000);
    p = M.plan(tv);
    t('план: последняя серия сезона — 1-я следующего сезона', p.mode === 'next' && p.s === 2 && p.e === 1);
    t('план: сезонов в карточке нет — просто следующая серия', JSON.stringify(M._nextEp({ id: 1 }, 3, 9)) === '{"s":3,"e":10}');
    t('план: последний сезон досмотрен — серия +1 (источник скажет, есть ли она)', JSON.stringify(M._nextEp(tv, 2, 10)) === '{"s":2,"e":11}');
    // Lampa (CUB, другое устройство) свежее и досмотрела — следующая
    M._record(tv, 2, 4, 600, 2400, 5000);
    C.ctx.Lampa = C.w.Lampa = { Timeline: { view: () => ({ time: 2350, percent: 98, duration: 2400, updated: 9000 }) }, Utils: { hash: s => String(s) } };
    p = M.plan(tv);
    t('план: в Lampa серия досмотрена позже нашей записи — следующая', p.mode === 'next' && p.s === 2 && p.e === 5);
    C.ctx.Lampa.Timeline.view = () => ({ time: 1800, percent: 75, duration: 2400, updated: 9000 });
    p = M.plan(tv);
    t('план: в Lampa место свежее — продолжить с него', p.mode === 'cont' && p.pos === 1800 && p.left === 600);
    const meta = M._playMeta({ url: 'u2', quality: { '720p': 'u1', '1080p': { url: 'u2' }, 'Авто': 'u2' } }, { comp: { getChoice: () => ({ voice_name: 'HDRezka Studio' }) } });
    t('откуда играет: качество — метка играющего адреса, озвучка — выбор плагина', meta.q === '1080p' && meta.voice === 'HDRezka Studio');
}
/* ---- задача 12: bssources.js — серию выбрал «Стрим»: заставка и «не вышло» — в «Все серии» ---- */
{
    const X = load('bssources.js', 'BSSources'), M = X.M;
    const tv = { id: 31, name: 'Сериал', original_name: 'S', first_air_date: '2020-01-01' };
    t('источники: сериал без просмотра — без заставки (как раньше)', !M.veilWanted(tv));
    X.w.BSStream = X.ctx.BSStream = { wantsEpisode: id => id === 31 };
    t('источники: серию выбрал «Стрим» — заставка (экран плагина не виден)', M.veilWanted(tv) && M._streamEp(tv) && !M._streamEp({ id: 32 }));
    t('источники: «не вышло» без заставки «Стрима» — не наше', M._streamFail('x') === false);
    const info = M.sourcesInfo([]);
    t('источники для экрана «Источник»: Z01 первым, Skaz — нужен вход', info[0].key === 'z01' && info.some(s => s.key === 'skaz' && s.skazLogin) && info.every(s => !s.loaded));
}
/* ---- задача 12: экран «Источник» — строки только из известного (без выдумок) ---- */
{
    const X = load('bsstream.js', 'BSStream'), R = X.M._sourceRows;
    const info = [{ key: 'z01', name: 'Z01', on: true, loaded: true, denied: false }, { key: 'online_mod', name: 'Online Mod', on: true, loaded: true, denied: true },
        { key: 'lordfilm', name: 'Lordfilm', on: true, loaded: false }, { key: 'showy', name: 'Showy', on: false, loaded: false }, { key: 'skaz', name: 'Skaz', on: true, loaded: true, skazLogin: true }];
    let r = R(info, { mode: 'cont', src: 'z01', voice: 'LostFilm' }, '');
    t('источник: где смотрели — отмечен и «здесь смотрели»', r[0].cur && r[0].here && r[0].ok && r.filter(x => x.cur).length === 1);
    t('источник: недоступные — причина словами', r[1].why === 'нет доступа' && r[2].why === 'не загрузился' && r[3].why === 'выключен в настройках' && r[4].why === 'нужен вход в Skaz TV' && !r[4].ok);
    r = R(info, { mode: 'cont', src: 'z01' }, 'lordfilm');
    t('источник: выбранный человеком — отмечен он', r[2].cur && !r[0].cur);
    r = R(info, { mode: 'new', s: 1, e: 1 }, '');
    t('источник: ничего не знаем — ничего не отмечено (источник — автоматически)', r.every(x => !x.cur && !x.here));
    t('источник: в строках нет качества и числа озвучек (их не знаем)', r.every(x => !('q' in x) && !('voices' in x)));
}
/* ---- ревью stream-card-compact (2026-12-03): план сериала, источник, перебор источников, вкладки сервисов ---- */
{
    const tv = (id, o) => Object.assign({ id, name: 'Разведка', original_name: 'Scout', first_air_date: '2019-01-01',
        seasons: [{ season_number: 0, episode_count: 3 }, { season_number: 1, episode_count: 8 }, { season_number: 2, episode_count: 10 }] }, o || {});
    // 1. план несёт время записи (at): источник, куда просмотр перешёл позже выбора на экране «Источник», главнее выбора
    {
        const C = load('bscontinue.js', 'BSContinue'), X = load('bsstream.js', 'BSStream'), m = tv(77), now = Date.now();
        C.M._record(m, 1, 3, 600, 2820, now - 60000, { src: 'lordfilm' });
        t('ревью 1: план несёт время записи bs_resume (at)', C.M.plan(m).at === now - 60000);
        X.M._srcRemember(m, 'lordfilm');
        t('ревью 1: источник выбран позже просмотра — он', X.M._titleSrc(m, C.M.plan(m)) === 'lordfilm');
        C.M._record(m, 1, 3, 900, 2820, now + 60000, { src: 'z01' });
        t('ревью 1: просмотр перешёл на другой источник позже выбора — «Продолжить» идёт через него', X.M._titleSrc(m, C.M.plan(m)) === 'z01');
    }
    // 2. испорченная память bs_stream_src (null, строка, запись без k) не ломает запоминание источника
    {
        const X = load('bsstream.js', 'BSStream', { bs_stream_src: '{"a":null,"b":"x","c":{"k":"z01","at":5},"d":{"at":1},"e":7}' });
        let ok = true;
        try { X.M._srcRemember(tv(77), 'lordfilm'); } catch (e) { ok = false; }
        const map = X.M._srcMap(), keys = Object.keys(map);
        t('ревью 2: испорченные записи bs_stream_src не роняют запоминание и уходят из памяти', ok && keys.length === 2 && map.c.k === 'z01' &&
            keys.every(k => map[k] && typeof map[k].k === 'string') && Object.keys(JSON.parse(X.store.bs_stream_src)).length === 2);
        t('ревью 2: bs_stream_src — не объект: пустая память', Object.keys(load('bsstream.js', 'BSStream', { bs_stream_src: '[1,2]' }).M._srcMap()).length === 0);
    }
    // 3. серию выбрал «Стрим», а источники ждут выбора ('manual'): не «Все серии» по кругу, а экран источника без заставки
    {
        const mkSrc = () => {
            const store = { account_email: '', bs_src_z01: 'false', bs_src_showy: 'false' }, notes = [], pressed = [], failed = [], dropped = [], timers = [];
            const ls = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
            const st = { comp: 'full' };
            const b = (cls, subtitle, comp) => ({ hasClass: c => cls.split(' ').indexOf(c) >= 0, attr: () => subtitle, data: () => subtitle, text: () => 'Онлайн',
                trigger: () => { pressed.push(subtitle); st.comp = comp; } });
            const card = [b('view--online view--online_mod', 'Online Mod', 'online_mod'), b('view--online view--lordfilm', 'Lordfilm', 'lordfilm')];
            const Lampa = { Storage: { get: (k, d) => (d === undefined ? '' : d), set() {} }, Utils: { putScriptAsync() {} }, Noty: { show: x => notes.push(x) },
                Listener: { follow() {} }, Plugins: { get: () => [] }, Player: { opened: () => false, close() {} },
                Activity: { active: () => ({ component: st.comp, movie: { id: 5 }, card: { id: 5 }, activity: { render: () => 'R' } }), backward: () => { st.comp = 'full'; } } };
            const ch = { find: sel => (/buttons--container/.test(sel) ? { each: f => card.forEach(x => f.call(x)) } : ch), text: () => ch, prepend: () => ch, attr: () => ch,
                append: () => ch, css: () => ch, remove: () => ch };
            const $ = () => ch;
            $.trim = x => String(x).trim();
            const win = { localStorage: ls, addEventListener() {}, removeEventListener() {},
                BSStream: { wantsEpisode: () => true, playFailed: (c, x) => failed.push(x), episodeDrop: c => dropped.push(c.id) } };
            const ctx = { window: win, Lampa, $, document: { getElementById: () => ({}) }, console: { log() {} }, JSON, String, Object, Array, Date, Math,
                setTimeout: (f, ms) => { timers.push({ f, ms }); return timers.length; }, clearTimeout: id => { if (timers[id - 1]) timers[id - 1].f = null; },
                setInterval: () => 0, clearInterval() {} };
            win.window = win; vm.createContext(ctx);
            vm.runInContext(fs.readFileSync(path.join(SRC, 'bssources.js'), 'utf8').replace(/\$\(this\)/g, 'this') + ';this.M=BSSources;', ctx);
            // сработал последний живой таймер с этим сроком (8000 — «источник ждёт выбора», 300 — шаг перебора, 75000 — срок заставки)
            const fire = ms => { for (let i = timers.length - 1; i >= 0; i--) if (timers[i].ms === ms && timers[i].f) { const f = timers[i].f; timers[i].f = null; f(); return true; } return false; };
            return { S: ctx.M, st, notes, pressed, failed, dropped, fire, body: ch };
        };
        const show = { id: 5, name: 'Сериал', original_name: 'S', first_air_date: '2020-01-01' };
        let r = mkSrc();
        t('ревью 3: «Стрим» включает серию — заставка, первый источник', r.S.playOn(r.body, show, '') === true && !!r.S._veil() && r.S._veil().stream && r.pressed.join() === 'Online Mod');
        r.fire(8000); r.fire(300);
        t('ревью 3: источник ждёт выбора — под заставкой следующий', r.pressed.join() === 'Online Mod,Lordfilm' && !!r.S._veil() && r.failed.length === 0);
        r.fire(8000); r.fire(300);
        t('ревью 3: все источники ждут выбора — не «Все серии» (круг), а экран последнего источника без заставки и подсказка',
            r.failed.length === 0 && r.S._veil() === null && r.pressed.join() === 'Online Mod,Lordfilm,Lordfilm' && r.st.comp === 'lordfilm' &&
            r.notes.some(x => /Выберите серию в «Lordfilm»/.test(x)) && r.dropped.join() === '5' && r.S._search() === null);
        // настоящие отказы (серии нет нигде) — как раньше: «Все серии» с уведомлением
        r = mkSrc();
        r.S.playOn(r.body, show, '');
        r.S.giveUp('online_mod', 'empty'); r.fire(300);
        r.S.giveUp('lordfilm', 'empty'); r.fire(300);
        t('ревью 3: серии нет ни в одном источнике — как раньше, «Все серии»', r.failed.length === 1 && /Серии нет ни в одном источнике/.test(r.failed[0]) &&
            r.S._veil() === null && r.pressed.join() === 'Online Mod,Lordfilm' && r.dropped.length === 0);
        // срок заставки вышел на экране источника, а до него источник уже ждал выбора — остаёмся на этом экране
        r = mkSrc();
        r.S.playOn(r.body, show, '');
        r.fire(8000); r.fire(300);
        r.fire(75000);
        t('ревью 3: срок заставки вышел на экране источника после ждавших выбора — остаёмся в нём, не «Все серии»',
            r.failed.length === 0 && r.S._veil() === null && r.st.comp === 'lordfilm' && r.notes.some(x => /Выберите серию в «Lordfilm»/.test(x)));
    }
    // 4. нашей записи нет (вытеснена, другой источник карточки, плагин не передал сезон и серию) — место из памяти Lampa
    {
        const mkC = (seen, last) => {
            const C = load('bscontinue.js', 'BSContinue');
            C.views = 0;
            C.ctx.Lampa = C.w.Lampa = { Utils: { hash: s => 'h:' + s }, Storage: { cache: () => last || {} },
                Timeline: { view: h => { C.views++; return seen[h] || { percent: 0, time: 0, duration: 0, updated: 0 }; } } };
            return C;
        };
        let C = mkC({ 'h:18Scout': { percent: 100, time: 2400, duration: 2400, updated: 5 }, 'h:24Scout': { percent: 50, time: 1200, duration: 2400, updated: 9 } });
        let p = C.M.plan(tv(81));
        t('ревью 4: записи нет, в Lampa начата S2 E4 — «Продолжить» её с места, а не 1-я серия', !!p && p.mode === 'cont' && p.s === 2 && p.e === 4 && p.pos === 1200 && p.left === 1200 && p.pct === 50);
        const first = C.views;
        C.M.plan(tv(81)); C.M.plan(tv(81));
        t('ревью 4: дёшево — не больше 120 чтений таймлайна, повторный вопрос подряд не читает снова', first > 0 && first <= 120 && C.views === first);
        C = mkC({ 'h:24Scout': { percent: 98, time: 2350, duration: 2400, updated: 9 } });
        p = C.M.plan(tv(82));
        t('ревью 4: последняя серия в Lampa досмотрена — следующая', p.mode === 'next' && p.s === 2 && p.e === 5);
        C = mkC({ 'h:13Scout': { percent: 30, time: 700, duration: 2400, updated: 9 } });
        C.M._record(tv(83), 0, 0, 600, 2820, 1000);                    // плагин не передал сезон и серию
        p = C.M.plan(tv(83));
        t('ревью 4: запись без сезона и серии — место из Lampa', p.mode === 'cont' && p.s === 1 && p.e === 3 && p.pos === 700);
        C = mkC({ 'h:13Scout': { percent: 30, time: 700, duration: 2400, updated: 9 }, 'h:29Scout': { percent: 10, time: 240, duration: 2400, updated: 3 } }, { 'h:Scout': { season: 1, episode: 3 } });
        p = C.M.plan(tv(84));
        t('ревью 4: серия из памяти источников (online_watched_last) — одно чтение', p.mode === 'cont' && p.s === 1 && p.e === 3 && C.views === 1);
        C = mkC({});
        p = C.M.plan(tv(85, { seasons: Array.from({ length: 30 }, (_, i) => ({ season_number: i + 1, episode_count: 24 })) }));
        t('ревью 4: в Lampa ничего нет — 1 сезон, 1 серия; длинный сериал — чтений не больше 120', JSON.stringify(p) === '{"mode":"new","s":1,"e":1}' && C.views <= 120);
        t('ревью 4: старая Lampa без таймлайна — как раньше', JSON.stringify(load('bscontinue.js', 'BSContinue').M.plan(tv(86))) === '{"mode":"new","s":1,"e":1}');
    }
    // 5. после последней вышедшей серии (last_episode_to_air) следующей нет
    {
        const C = load('bscontinue.js', 'BSContinue'), M = C.M, ended = tv(91, { last_episode_to_air: { season_number: 2, episode_number: 10 } });
        t('ревью 5: после последней вышедшей серии следующей нет', M._nextEp(ended, 2, 10) === null && JSON.stringify(M._nextEp(ended, 2, 9)) === '{"s":2,"e":10}' &&
            M._nextEp(tv(92, { last_episode_to_air: { season_number: 1, episode_number: 8 } }), 1, 8) === null && JSON.stringify(M._nextEp(ended, 1, 8)) === '{"s":2,"e":1}');
        M._record(ended, 2, 10, 2800, 2820, 4000, { src: 'z01' });
        const p = M.plan(ended);
        t('ревью 5: всё вышедшее досмотрено — не несуществующая серия, а последняя с начала (end)', p.mode === 'cont' && p.s === 2 && p.e === 10 && p.pos === 0 && p.pct === 0 && p.end === true && p.src === 'z01');
    }
    // 6. второй ОК на главной кнопке, пока ждём кнопки плагинов, второй круг не начинает
    {
        const X = load('bsstream.js', 'BSStream'), el = {}, body = { 0: el }, timers = [];
        let n = 0, found = false;
        X.w.BSSources = X.ctx.BSSources = { playOn: () => { n++; return found; } };
        X.ctx.Lampa = X.w.Lampa = { Activity: { active: () => ({ activity: { render: () => el } }) }, Noty: { show() {} } };
        X.ctx.$ = x => [x];
        X.ctx.document = { body: { contains: () => true } };
        X.ctx.setTimeout = f => { timers.push(f); return timers.length; };
        const go = X.M._seriesGo || (() => {});
        go(body, tv(77), 1, 2, '');
        go(body, tv(77), 1, 2, '');
        t('ревью 6: второй ОК за время ожидания — второго круга нет', n === 1 && timers.length === 1);
        found = true; timers.splice(0).forEach(f => f());
        go(body, tv(77), 1, 2, '');
        t('ревью 6: серия включилась — метка снята, следующий ОК работает', n === 3 && timers.length === 0);
        t('ревью 3: episodeDrop — серию плагину больше не навязываем', !!X.M._state.ep && typeof X.M.episodeDrop === 'function' && (X.M.episodeDrop({ id: 78 }), !!X.M._state.ep) && (X.M.episodeDrop({ id: 77 }), X.M._state.ep === null));
    }
    // 7. источник вкладки сервиса (bs_stream_svc) не остаётся в объекте экрана и в сохранённом экране Lampa
    {
        const X = load('bsstream.js', 'BSStream', { bs_svc_tab: 'netflix' }), V = X.M._svc, o = { component: 'main', source: 'cub' };
        V.start(o);
        t('ревью 7: запомнена вкладка сервиса — главная открывается с её источником', o.source === 'bs_stream_svc' && o.bs_svc === 'netflix' && o.bs_home_src === 'cub');
        if (V.stop) V.stop(o);
        t('ревью 7: экран главной ушёл — в его объекте снова источник человека', o.source === 'cub' && !('bs_svc' in o) && !('bs_home_src' in o));
        const byHand = { component: 'main', source: 'bs_stream_svc', bs_svc: 'okko', bs_svc_kind: 'movie', bs_home_src: 'cub', bs_svc_auto: 0 };
        if (V.stop) V.stop(byHand);
        t('ревью 7: вкладку выбрал человек (svcGo) — её экран не трогаем', byHand.source === 'bs_stream_svc' && byHand.bs_svc_kind === 'movie');
        const saved = { component: 'main', source: 'bs_stream_svc', bs_svc: 'netflix' }, act = { component: 'main', source: 'bs_stream_svc', bs_svc: 'netflix', bs_home_src: 'tmdb' }, sets = [];
        const sources = {};
        X.ctx.Lampa = X.w.Lampa = { Api: { sources }, Activity: { active: () => act }, Storage: { get: () => saved, set: (k, v) => sets.push([k, v]), field: () => 'cub' } };
        sources.bs_stream_svc = {};
        if (V.forget) V.forget();
        t('ревью 7: источник сервиса зарегистрирован — сохранённый экран не трогаем', saved.source === 'bs_stream_svc' && sets.length === 0);
        delete sources.bs_stream_svc;
        if (V.forget) V.forget();
        t('ревью 7: источника нет («Стрим» выключен, запуск) — сохранённый экран: bs_home_src или источник по умолчанию',
            saved.source === 'cub' && !('bs_svc' in saved) && sets.length === 1 && sets[0][0] === 'activity' && act.source === 'tmdb');
    }
    // 8. ряд сервиса: запасной таймер снимается с ответом, память рядов не растёт без конца
    {
        const X = load('bsstream.js', 'BSStream'), V = X.M._svc, reqs = [], cleared = [], set = [];
        X.ctx.Lampa = X.w.Lampa = { TMDB: { api: p => p, key: () => 'K' }, Reguest: function () { this.timeout = () => {}; this.silent = (u, ok, err) => reqs.push({ u, ok, err }); } };
        X.ctx.setTimeout = f => { set.push(f); return 100 + set.length; };
        X.ctx.clearTimeout = id => cleared.push(id);
        let got = 0;
        const s0 = V.list[0], row0 = V.rowsOf(s0)[0], res = id => ({ results: [{ id, name: 'A' + id, poster_path: '/p.jpg', origin_country: ['TR'], original_language: 'tr', genre_ids: [18] }] });
        V.row(s0, 'tv', row0, () => got++);
        reqs[0].ok(res(1));
        t('ревью 8: ответ пришёл — запасной таймер ряда снят (второй таймер — запись памяти рядов через секунду)', got === 1 && set.length === 2 && cleared.indexOf(101) >= 0 && cleared.indexOf(102) < 0);
        const paths = {};
        paths[V.path(s0, 'tv', row0)] = 1;
        V.list.concat(V.colls).forEach(s => ['tv', 'movie'].forEach(kind => V.rowsOf(s).forEach(row => {
            const p = V.path(s, kind, row);
            if (paths[p]) return;
            paths[p] = 1;
            const before = reqs.length;
            V.row(s, kind, row, () => {});
            if (reqs.length > before) reqs[reqs.length - 1].ok(res(Object.keys(paths).length));
        })));
        const mem = Object.keys(X.M._state.svcCache || {});
        t('ревью 8: в памяти рядов сервисов не больше 30, старые уходят (разных рядов было ' + Object.keys(paths).length + ')',
            Object.keys(paths).length > 30 && mem.length === 30 && mem.indexOf(V.path(s0, 'tv', row0)) < 0);
    }
}
/* ---- «Стрим», окно «Мои сервисы»: вверх / вниз — в соседний ряд, на ближайшую плитку (тестер 2026-12-03) ---- */
{
    const X = load('bsstream.js', 'BSStream'), step = X.M._svc.gridStep;
    // раскладка как на экране тестера: 5 · 5 · 4 по центру, подборки 3, «Готово»; 1920 и 1280 (× 2/3)
    const lay = k => {
        const b = [], row = (n, y, w, h) => { const x0 = (1920 - n * w - (n - 1) * 13) / 2; for (let i = 0; i < n; i++) b.push({ l: (x0 + i * (w + 13)) * k, t: y * k, w: w * k, h: h * k }); };
        row(5, 342, 186, 73); row(5, 428, 186, 73); row(4, 515, 186, 73); row(3, 662, 186, 73); row(1, 782, 236, 62);
        return b;
    };
    [1, 2 / 3].forEach(k => {
        const B = lay(k), W = k === 1 ? 1920 : 1280, rowOf = i => i < 5 ? 0 : i < 10 ? 1 : i < 14 ? 2 : i < 17 ? 3 : 4;
        const ok = typeof step === 'function';
        t('мои сервисы ' + W + ': вниз с каждой плитки — в следующий ряд, не через ряд (Wink, Иви, Start, KION достижимы)', ok && B.every((b, i) => rowOf(i) === 4 || rowOf(step(B, i, 'down')) === rowOf(i) + 1));
        t('мои сервисы ' + W + ': вверх — в предыдущий ряд; с первого ряда вверх и с «Готово» вниз — никуда', ok && B.every((b, i) => rowOf(i) === 0 ? step(B, i, 'up') === -1 : rowOf(step(B, i, 'up')) === rowOf(i) - 1) && step(B, 17, 'down') === -1);
        t('мои сервисы ' + W + ': Prime Video → Wink, Premier → KION, «Турецкие» → «Готово», «Готово» → «Дорамы»', ok && step(B, 5, 'down') === 10 && step(B, 9, 'down') === 13 && step(B, 14, 'down') === 17 && step(B, 17, 'up') === 15);
        t('мои сервисы ' + W + ': вниз — ближайшая по горизонтали (Okko → Hulu, Wink → «Турецкие»)', ok && step(B, 2, 'down') === 7 && step(B, 10, 'down') === 14);
    });
}
/* ---- bslook.js: «Как показывать Lampa?» — выбор вида при первом запуске (один раз) ---- */
{
    const mkLook = (opt) => {
        opt = opt || {};
        const store = Object.assign({}, opt.store || {}), timers = [], follows = [], calls = { toggles: [], applied: [], ctrl: null };
        const ls = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
        function El(tag) { this.tag = tag; this.children = []; this.className = ''; this.id = ''; this.parentNode = null; }
        El.prototype.appendChild = function (c) { c.parentNode = this; this.children.push(c); return c; };
        El.prototype.removeChild = function (c) { this.children = this.children.filter(x => x !== c); c.parentNode = null; return c; };
        El.prototype.all = function () { return this.children.reduce((a, c) => a.concat(c, c.all()), []); };
        El.prototype.text = function () { return this.tag === '#text' ? this._t : this.children.map(c => c.text()).join(''); };
        const body = new El('body'), head = new El('head');
        body.className = opt.bodyClass || '';
        const document = { body, head, getElementById: id => body.all().concat(head.all()).find(e => e.id === id) || null, getElementsByTagName: () => [head],
            createElement: t => new El(t), createTextNode: x => { const t = new El('#text'); t._t = String(x); return t; } };
        const state = { active: 'active' in opt ? opt.active : { component: 'main' }, enabled: opt.enabled || 'content' };
        const Lampa = Object.assign({
            Controller: { add: (n, c) => { calls.ctrl = c; calls.ctrlName = n; }, toggle: n => { calls.toggles.push(n); state.enabled = n; follows.slice().forEach(f => f({ name: n })); }, enabled: () => ({ name: state.enabled }), clear() {},
                listener: { follow: (n, f) => { if (n === 'toggle') follows.push(f); }, remove: (n, f) => { const i = follows.indexOf(f); if (i >= 0) follows.splice(i, 1); } } },
            Activity: { active: () => state.active },
            Player: { opened: () => !!opt.player }
        }, opt.lampa || {});
        const listeners = [];
        calls.armed = 0; calls.order = [];
        const lsSet0 = ls.setItem; ls.setItem = (k, v) => { calls.order.push('ls:' + k); lsSet0(k, v); };
        const ctx = { console: { log() {} }, Date, Math, JSON, String, Object, Array, Number, RegExp, localStorage: ls, document, Lampa,
            setTimeout: (f, ms) => { f.ms = ms; timers.push(f); return timers.length; }, clearTimeout() {},
            addEventListener: (n, f, c) => listeners.push([n, f, c]), removeEventListener: (n, f) => { const i = listeners.findIndex(x => x[0] === n && x[1] === f); if (i >= 0) listeners.splice(i, 1); },
            location: { search: opt.search || '' },
            BSDevice: { weak: () => !!opt.weak, samsungApp: () => !!opt.wgt },
            BSStyle: { apply: v => calls.applied.push(v), arm: () => { calls.armed++; calls.order.push('arm'); } } };
        if (opt.deep) ctx.start_deep_link = { component: 'full', id: '1' };
        if (opt.boot) delete ctx.Lampa;                          // холодный старт на ТВ: модули загружены, Lampa ещё не запущена
        if (opt.payload) ctx.tizen = { application: { getCurrentApplication: () => ({ getRequestedAppControl: () => ({ appControl: { data: [{ key: 'PAYLOAD', value: ['{}'] }] } }) }) } };
        if (opt.noListen) delete ctx.addEventListener;
        ctx.window = ctx;
        vm.createContext(ctx);
        vm.runInContext(fs.readFileSync(path.join(SRC, 'bslook.js'), 'utf8') + ';this.M=BSLook;', ctx);
        const quick = f => !(f.ms >= 30000);                    // страховку по времени (90 с без нажатий) flush не запускает
        const flush = () => { for (let i = 0; i < 60 && timers.some(quick); i++) { const run = timers.filter(quick); run.forEach(f => timers.splice(timers.indexOf(f), 1)); run.forEach(f => f()); } };
        const root = () => document.getElementById('bs-look');
        const focused = () => { const r = root(); if (!r) return ''; const c = r.all().filter(e => /bs-look__card/.test(e.className) && /(^| )focus( |$)/.test(e.className)); return c.length === 1 ? c[0].text() : '?' + c.length; };
        const api = { M: ctx.M, ctx, store, calls, state, timers, flush, root, focused, document, listeners, follows };
        // нажатие = keydown + keyup (Lampa выполняет ОК по отпусканию); e.up — событие отпускания
        const ev = code => { const e = { keyCode: code, stopped: 0, preventDefault() { e.stopped++; }, stopImmediatePropagation() { e.stopped++; } }; return e; };
        api.down = code => { const e = ev(code); listeners.filter(x => x[0] === 'keydown').forEach(x => x[1](e)); return e; };
        api.up = code => { const e = ev(code); listeners.filter(x => x[0] === 'keyup').forEach(x => x[1](e)); return e; };
        api.key = code => { const e = api.down(code); e.up = api.up(code); return e; };
        api.boot = () => { ctx.Lampa = Lampa; ctx.appready = true; return api; };      // loader.js запустил Lampa
        api.go = () => { ctx.M.start(); flush(); return api; };
        return api;
    };
    // 1. первый запуск: экран показан один раз, фокус — «Стрим», пульт у экрана
    let k = mkLook().go();
    t('выбор вида: первый запуск (пустая память) — экран показан, пульт у него', !!k.root() && k.calls.ctrlName === 'bs_look' && k.calls.toggles.join() === 'bs_look' && k.M._state.open);
    t('выбор вида: заголовок, подсказка про настройки, обе карточки с описанием, метка «новый», строка про пульт',
        !!k.root() && /Как показывать Lampa\?/.test(k.root().text()) && /Sunic Apps → Интерфейс/.test(k.root().text()) && /Стримновый/.test(k.root().text()) &&
        /Как в онлайн-кинотеатрах/.test(k.root().text()) && /Классический/.test(k.root().text()) && /Привычная Lampa/.test(k.root().text()) && /← → выбрать · ОК — готово/.test(k.root().text()));
    t('выбор вида: новый человек, обычное устройство — фокус на «Стриме», подсказки про слабый ТВ нет', /^Стрим/.test(k.focused()) && !/легче классический/.test(k.root().text()));
    t('выбор вида: до выбора ничего не записано', !('bs_look_asked' in k.store) && !('bs_home_style' in k.store));
    k.M.start(); k.flush();
    t('выбор вида: повторный start() второй экран не рисует', k.document.body.children.filter(e => e.id === 'bs-look').length === 1);
    // 2. ← → двигают фокус (ровно одна карточка), ОК на «Стриме» — записал, применил как настройка, закрыл
    k.calls.ctrl.right(); const fR = k.focused(); k.calls.ctrl.right(); k.calls.ctrl.left(); const fL = k.focused();
    t('выбор вида: → — «Классический», ← — «Стрим» (без перескока по кругу)', /^Классический/.test(fR) && /^Стрим/.test(fL));
    k.calls.ctrl.enter();
    t('выбор вида: ОК на «Стриме» — bs_home_style = stream, bs_look_asked записан', k.store.bs_home_style === 'stream' && !!k.store.bs_look_asked);
    t('выбор вида: применяем тем же путём, что пункт настроек (BSStyle.apply), экран и стили убраны, пульт — главной',
        k.calls.applied.join() === 'stream' && !k.root() && !k.document.getElementById('bs-look-css') && k.calls.toggles.join() === 'bs_look,content' && !k.M._state.open);
    // 3. спросили один раз
    k = mkLook({ store: { bs_look_asked: '1' } }).go();
    t('выбор вида: уже спрашивали — экрана нет, таймеров нет', !k.root() && k.calls.toggles.length === 0);
    // 4. «Назад» — вид прежний, больше не спрашиваем
    k = mkLook({ enabled: 'menu' }).go(); k.calls.ctrl.back();
    t('выбор вида: «Назад» — вид не меняем, BSStyle не трогаем, вопрос закрыт, пульт — где был', !('bs_home_style' in k.store) && k.calls.applied.length === 0 && !!k.store.bs_look_asked && !k.root() && k.calls.toggles.join() === 'bs_look,menu');
    k = mkLook({ store: { bs_home_style: 'stream', bs_version: '2.4.19' } }).go(); k.calls.ctrl.back();
    t('выбор вида: «Назад» при «Стриме» — «Стрим» остаётся', k.store.bs_home_style === 'stream' && k.calls.applied.length === 0 && !!k.store.bs_look_asked);
    // 5. слабое устройство
    k = mkLook({ weak: true }).go();
    t('выбор вида: слабое устройство — фокус на «Классическом» и подсказка «Для этого ТВ легче классический»', /^Классический/.test(k.focused()) && /Для этого ТВ легче классический/.test(k.root().text()));
    k.calls.ctrl.enter();
    t('выбор вида: ОК на «Классическом» у нового — вид Lampa (ничего не включаем), вопрос закрыт', (k.store.bs_home_style || 'lampa') === 'lampa' && k.calls.applied.length === 0 && !!k.store.bs_look_asked);
    // 6. уже пользуются: один раз после обновления, фокус — на их виде
    k = mkLook({ store: { bs_version: '2.4.19' } }).go();
    t('выбор вида: пользуется давно, вид Lampa — спрашиваем один раз, фокус на «Классическом»', !!k.root() && /^Классический/.test(k.focused()));
    k = mkLook({ store: { bs_version: '2.4.19', bs_home_style: '"stream"' }, weak: true }).go();
    t('выбор вида: пользуется давно, «Стрим» (в кавычках Lampa.Storage) — фокус на «Стриме» даже на слабом ТВ', /^Стрим/.test(k.focused()));
    k.calls.ctrl.right(); k.calls.ctrl.enter();
    t('выбор вида: со «Стрима» на «Классический» — bs_home_style = lampa, BSStyle.apply("lampa")', k.store.bs_home_style === 'lampa' && k.calls.applied.join() === 'lampa');
    k = mkLook({ store: { bs_version: '2.4.19', bs_home_style: 'kinozal' } }).go(); const fK = k.focused(); k.calls.ctrl.enter();
    t('выбор вида: «Кинозал» + «Классический» — «Кинозал» не сбрасываем', /^Классический/.test(fK) && k.store.bs_home_style === 'kinozal' && k.calls.applied.length === 0 && !!k.store.bs_look_asked);
    // 7. когда не показываем: ссылка на карточку, не главная, плеер — и вопрос остаётся на следующий запуск
    k = mkLook({ deep: true }).go();
    t('выбор вида: Lampa открыта ссылкой на карточку (start_deep_link) — не показываем, спросим в другой раз', !k.root() && !('bs_look_asked' in k.store) && k.calls.toggles.length === 0);
    k = mkLook({ active: { component: 'full' } }).go();
    t('выбор вида: открыта не главная (карточка, «последнее место») — не показываем', !k.root() && !('bs_look_asked' in k.store));
    k = mkLook({ player: true }).go();
    const k2 = mkLook({ bodyClass: 'player--viewing', lampa: { Player: {} } }).go();
    t('выбор вида: открыт плеер — не показываем', !k.root() && !k2.root() && !('bs_look_asked' in k.store));
    // 8. главная ещё строится / поверх окно — ждём, но не вечно
    k = mkLook({ active: null }); k.M.start(); k.timers.splice(0).forEach(f => f());
    const early = !k.root() && k.timers.length === 1; k.state.active = { component: 'main' }; k.flush();
    t('выбор вида: главной ещё нет — ждём её и показываем', early && !!k.root());
    k = mkLook({ enabled: 'modal' }); k.M.start(); k.timers.splice(0).forEach(f => f());
    const held = !k.root(); k.state.enabled = 'content'; k.flush();
    t('выбор вида: поверх главной окно — ждём, пока закроют', held && !!k.root());
    k = mkLook({ enabled: 'modal' }).go();
    t('выбор вида: окно не закрыли — попытки кончаются (без вечного таймера), вопрос — на следующий запуск', !k.root() && k.timers.length === 0 && !('bs_look_asked' in k.store) && k.M._state.tries <= 30);
    // 9. нет нужного API ядра / BSStyle — без исключений
    {
        let ok = true;
        try {
            const a = mkLook({ lampa: { Controller: undefined } }).go(); ok = ok && !a.root();
            const b = mkLook(); delete b.ctx.BSStyle; b.go(); b.calls.ctrl.enter(); ok = ok && b.store.bs_home_style === 'stream' && !b.root();
            const c = mkLook(); delete c.ctx.BSDevice; c.go(); ok = ok && /^Стрим/.test(c.focused());
        } catch (e) { ok = false; }
        t('выбор вида: нет Controller / BSStyle / BSDevice — без исключений', ok);
    }
    // 10. картинки: пакет Samsung → jsDelivr ×3 → sunic.stream (правило 16); в браузере и на Android — без локального пути
    const srcW = mkLook({ wgt: true }).M._sources('look-stream.jpg'), srcB = mkLook().M._sources('look-stream.jpg');
    t('выбор вида: картинка — из пакета, затем jsDelivr (3 зеркала) и sunic.stream/gh', srcW[0] === 'img/look-stream.jpg' && srcW.length === 5 && /cdn\.jsdelivr/.test(srcW[1]) && /sunic\.stream\/gh\//.test(srcW[4]) &&
        srcB.length === 4 && /^https:\/\/cdn\.jsdelivr\.net\/gh\/sunic007\/lampa-samsung@main\/src\/img\/look-stream\.jpg$/.test(srcB[0]));
    t('выбор вида: картинки лежат в пакете (src/img), каждая ≤ 60 КБ', ['look-stream.jpg', 'look-classic.jpg'].every(f => { try { const n = fs.statSync(path.join(SRC, 'img', f)).size; return n > 2000 && n <= 60 * 1024; } catch (e) { return false; } }));
    // 11. стили: Chromium 47, рамка фокуса, только opacity
    const lcss = mkLook().M._css();
    t('выбор вида: стили без flex gap, inset и var(); меняются только opacity и transform (160 мс)', !/\bgap:|inset:|var\(/.test(lcss) && (lcss.match(/[^-]transition:[^;}]*/g) || []).every(x => /transition:(opacity \.16s(,transform \.16s cubic-bezier\(\.2,\.8,\.2,1\))?|none)$/.test(x)));
    t('выбор вида (вид D): фон #0B1326, карточка в фокусе — рост 1.1 и светлая рамка .26vw слоем (не солнце, без галочки), вторая — opacity .72', /\.bs-look\{[^}]*background:#0B1326/.test(lcss) &&
        /\.bs-look__card:after\{[^}]*border:\.26vw solid #F3F5FA[^}]*opacity:0/.test(lcss) && /\.bs-look__card\.focus\{opacity:1;-webkit-transform:scale\(1\.1\);transform:scale\(1\.1\)\}/.test(lcss) &&
        /\.bs-look__card\{[^}]*opacity:\.72/.test(lcss) && !/bs-look__check/.test(lcss) && (lcss.match(/#FFB547/g) || []).length === 1 && /\.bs-look__tag\{[^}]*background:#FFB547/.test(lcss));
    t('выбор вида: текст не мельче 1.5vw (28 px на 1920, 19 px на 1280)', (lcss.split('@media')[0].match(/font-size:([\d.]+)vw/g) || []).every(x => parseFloat(x.slice(10)) >= 1.5));
    // 12. регистрация: update.js, loader.js
    const lsrc = fs.readFileSync(path.join(SRC, 'loader.js'), 'utf8'), usrc = fs.readFileSync(path.join(SRC, 'update.js'), 'utf8');
    t('выбор вида: bslook.js в update.js — после bsstyle.js, до loader.js', usrc.indexOf("'bslook.js'") > usrc.indexOf("'bsstyle.js'") && usrc.indexOf("'bslook.js'") < usrc.indexOf("'loader.js'];"));
    t('выбор вида: loader.js запускает BSLook после BSStyle (простой вид строки для Android)', /\['BS look', function \(\) \{ BSLook\.start\(\); \}\]/.test(lsrc) && lsrc.indexOf('BSLook.start()') > lsrc.indexOf('BSStyle.start()'));
    /* 13. Экран — ПЕРВЫМ (2.4.21). Было на ТВ: Lampa запустилась, показалась главная «Стрима», а через ~2 с поверх неё
     * выскочил выбор вида. Холодный старт: модули загружены, Lampa ещё не запущена — экран уже есть, запуск Lampa ждёт. */
    k = mkLook({ boot: true });
    t('выбор первым: холодный старт, пустая память — экран нарисован сразу при загрузке модуля, до запуска Lampa (без таймера и start())',
        !!k.root() && k.M._state.open && k.M._early && k.M._early() && /Как показывать Lampa\?/.test(k.root().text()) && /^Стрим/.test(k.focused()) && !k.ctx.Lampa && !/bs-stream/.test(k.document.body.className));
    {
        let went = 0; const go = () => { went++; k.calls.order.push('go'); };
        const held = !!k.M.hold && k.M.hold(go) === true;
        t('выбор первым: loader.js спрашивает hold() — запуск Lampa ждёт выбора', held && went === 0);
        const e1 = k.key ? k.key(39) : {}; const fR2 = k.focused(); if (k.key) k.key(37); const fL2 = k.focused();
        t('выбор первым: пульт до запуска Lampa — свой keydown: → «Классический», ← «Стрим», клавиша дальше не идёт', /^Классический/.test(fR2) && /^Стрим/.test(fL2) && e1.stopped === 2 && went === 0);
        if (k.key) k.key(13);
        t('выбор первым: ОК на «Стриме» — вид записан ДО запуска Lampa, BSStyle перечитал выбор (arm), потом пошёл запуск; без перестройки (apply)',
            k.store.bs_home_style === 'stream' && !!k.store.bs_look_asked && went === 1 && k.calls.armed === 1 && k.calls.applied.length === 0 &&
            k.calls.order.indexOf('ls:bs_home_style') >= 0 && k.calls.order.indexOf('ls:bs_home_style') < k.calls.order.indexOf('arm') && k.calls.order.indexOf('arm') < k.calls.order.indexOf('go'));
        t('выбор первым: после выбора экран и стили убраны, слушатель клавиш снят, hold() больше не держит', !k.root() && !k.document.getElementById('bs-look-css') && k.listeners.length === 0 && !!k.M.hold && k.M.hold(go) === false);
        k.boot(); k.M.start(); k.flush();
        t('выбор первым: Lampa поднялась — второй раз (поверх главной) не спрашиваем, пульт у Lampa не забираем', !k.root() && k.calls.toggles.length === 0 && went === 1);
    }
    k = mkLook({ boot: true, store: { bs_version: '2.4.20', bs_home_style: 'stream' }, weak: true });
    {
        let went = 0; const fE = k.focused(); if (k.M.hold) k.M.hold(() => went++);
        if (k.key) { k.key(39); k.key(13); }
        t('выбор первым: пользуется давно, «Стрим» (один раз после обновления) — экран до запуска, фокус на его виде; выбрал «Классический» — Lampa стартует уже с ним',
            /^Стрим/.test(fE) && k.store.bs_home_style === 'lampa' && !!k.store.bs_look_asked && went === 1 && k.calls.applied.length === 0);
    }
    k = mkLook({ boot: true, store: { bs_version: '2.4.20' } });
    {
        let went = 0; const fE = k.focused(); if (k.M.hold) k.M.hold(() => went++);
        if (k.key) k.key(10009);
        t('выбор первым: «Назад» — вид прежний, вопрос закрыт, Lampa стартует', /^Классический/.test(fE) && !('bs_home_style' in k.store) && !!k.store.bs_look_asked && went === 1 && !k.root() && k.calls.armed === 0);
    }
    k = mkLook({ boot: true, weak: true });
    t('выбор первым: слабое устройство — фокус на «Классическом» и подсказка, как раньше', /^Классический/.test(k.focused()) && !!k.root() && /Для этого ТВ легче классический/.test(k.root().text()));
    // обычный запуск (уже спрашивали) не задерживается ни на такт
    k = mkLook({ boot: true, store: { bs_look_asked: '1', bs_home_style: 'stream' } });
    t('выбор первым: уже спрашивали — ни экрана, ни слушателей, ни таймеров; hold() сразу false (запуск не ждёт)', !k.root() && k.listeners.length === 0 && k.timers.length === 0 && !!k.M.hold && k.M.hold(() => {}) === false);
    // исключения — как у позднего пути: не главная → в этот запуск раньше Lampa не спрашиваем
    {
        const a = mkLook({ boot: true, deep: true }), b = mkLook({ boot: true, search: '?card=123&media=tv' }), c = mkLook({ boot: true, payload: true }),
            d = mkLook({ boot: true, store: { start_page: 'last' } }), e = mkLook({ boot: true, store: { start_page: 'main' } }), f = mkLook({ boot: true, noListen: true });
        t('выбор первым: ссылка на карточку (start_deep_link, ?card=, плитка ТВ PAYLOAD) — запуск не держим, ничего не записано',
            [a, b, c].every(x => !x.root() && x.M.hold && x.M.hold(() => {}) === false && !('bs_look_asked' in x.store)));
        t('выбор первым: «Стартовая страница» не главная — не держим; «Главная» — спрашиваем', !d.root() && !!e.root());
        t('выбор первым: нет addEventListener (пульт не поймать) — раньше Lampa не спрашиваем, поздний путь остаётся', !f.root() && !f.M._state.done);
        a.boot(); a.M.start(); a.flush();
        t('выбор первым: открыто ссылкой — и после запуска не спрашиваем, вопрос остаётся на следующий запуск', !a.root() && !('bs_look_asked' in a.store));
    }
    // страховка: человек не отвечает — Lampa стартует с прежним видом, спросим в следующий раз
    k = mkLook({ boot: true });
    {
        let went = 0; if (k.M.hold) k.M.hold(() => went++);
        const idle = k.timers.filter(f => f.ms >= 30000 && f.ms <= 180000);
        idle.forEach(f => f());
        t('выбор первым: страховка — нет ответа 0,5–3 мин: экран убран, Lampa стартует, вид и bs_look_asked не тронуты (спросим в следующий раз)',
            idle.length === 1 && went === 1 && !k.root() && !('bs_look_asked' in k.store) && !('bs_home_style' in k.store) && k.listeners.length === 0);
        k.boot(); k.M.start(); k.flush();
        t('выбор первым: после страховки в этот запуск поверх главной не спрашиваем', !k.root());
    }
    // экран пропал со страницы (чужой код очистил body) — запуск не держим
    k = mkLook({ boot: true });
    { const r = k.root(); if (r) k.document.body.removeChild(r); t('выбор первым: экрана на странице нет — hold() не держит запуск', !!k.M.hold && k.M.hold(() => {}) === false && !('bs_look_asked' in k.store)); }
    // пока выбирают, версия функций с GitHub не «проваливает» запуск (bs_upd_try): снимаем на время выбора, возвращаем к запуску Lampa
    k = mkLook({ boot: true, store: { bs_upd_try: '2.4.21' } });
    { const during = !('bs_upd_try' in k.store); if (k.M.hold) k.M.hold(() => {}); if (k.key) k.key(13);
      t('выбор первым: bs_upd_try на время выбора снят (выключили ТВ на экране — версия не виновата), к запуску Lampa возвращён', during && k.store.bs_upd_try === '2.4.21'); }
    // там, где Lampa уже запущена, когда приходят модули (плагин Android, MSX), — прежний путь
    k = mkLook();
    t('выбор первым: Lampa уже запущена (Android, MSX) — при загрузке модуля экрана нет, hold() false, дальше прежний путь через start()', !k.root() && !!k.M.hold && k.M.hold(() => {}) === false && !!k.go().root() && k.calls.ctrlName === 'bs_look');
    /* 14. Экран не теряет пульт (2.4.21). Было на 2.4.20 у тех, у кого «Стрим» уже включён: через ~100 мс после показа
     * главная забирала Lampa.Controller, и ни стрелки, ни ОК, ни «Назад» экран не закрывали. Теперь клавиши на любом пути
     * ловит свой keydown на window (capture), пульт Lampa у главной забираем обратно, без нажатий 90 с — экран убираем. */
    k = mkLook({ store: { bs_version: '2.4.19', bs_home_style: 'stream' } }).go();
    {
        const kd = k.listeners.filter(x => x[0] === 'keydown');
        {   // ОК в Lampa срабатывает по отпусканию: отпускание закрывшей клавиши под экран не идёт, следующие — идут
            const x = mkLook({ store: { bs_version: '2.4.19', bs_home_style: 'stream' } }).go(); x.ctx.Lampa.Controller.toggle('bs_stream_bill');
            const u0 = x.key(39).up, d = x.down(13), closed = !x.root(), u1 = x.up(13), u2 = x.up(13), n = x.listeners.length;
            const y = mkLook().go(); y.down(10009); const lateT = y.timers.filter(f => f.ms === 1500); lateT.forEach(f => f());
            t('пульт экрана: отпускание клавиш при открытом экране и отпускание закрывшей ОК под экран не идут (Lampa жмёт ОК по keyup); дальше — идут, слушатель снят (и сам через 1,5 с)',
                u0.stopped >= 2 && d.stopped >= 2 && closed && u1.stopped >= 2 && u2.stopped === 0 && n === 0 && lateT.length === 1 && y.listeners.length === 0);
        }
        t('пульт экрана: поздний путь (Android, MSX, без hold) — свой keydown на window в capture, пока экран открыт', !!k.root() && kd.length === 1 && kd[0][2] === true && k.listeners.filter(x => x[0] === 'keyup' && x[2] === true).length === 1);
        k.ctx.Lampa.Controller.toggle('content'); k.ctx.Lampa.Controller.toggle('bs_stream_bill');      // гонка 2.4.20: афиша «Стрима» берёт пульт
        const e1 = k.key(39), f1 = k.focused(), e2 = k.key(40), e3 = k.key(38), f2 = k.focused(); k.key(37); const f3 = k.focused(); k.key(39);
        t('пульт экрана: главная забрала пульт Lampa — → ← всё равно двигают рамку, ↑ ↓ ничего не делают, клавиши под экран не идут',
            /^Стрим/.test(f3) && /^Классический/.test(f1) && /^Классический/.test(f2) && [e1, e2, e3].every(e => e.stopped >= 2));
        k.flush();
        t('пульт экрана: пульт Lampa у главной забираем обратно (один раз на оба её переключения)', k.state.enabled === 'bs_look' && k.calls.toggles.join() === 'bs_look,content,bs_stream_bill,bs_look' && !!k.root());
        k.ctx.Lampa.Controller.toggle('content');                                                       // и снова забрала — ОК до возврата
        const e4 = k.key(13);
        t('пульт экрана: ОК, пока пульт Lampa у главной, — выбор записан и применён, экран убран, слушатели сняты, пульт — главной',
            e4.stopped >= 2 && k.store.bs_home_style === 'lampa' && !!k.store.bs_look_asked && k.calls.applied.join() === 'lampa' && !k.root() && k.listeners.length === 0 && k.follows.length === 0 && k.state.enabled === 'content');
        const n = k.calls.toggles.length; k.flush();
        t('пульт экрана: после закрытия пульт себе больше не возвращаем', k.calls.toggles.length === n && k.state.enabled === 'content');
    }
    t('пульт экрана: «Назад» всеми кодами (10009 Samsung, 461 LG, 8, 27) закрывает экран при украденном пульте, вид прежний, пульт — тому, кто его взял',
        [10009, 461, 8, 27].every(code => { const x = mkLook({ store: { bs_version: '2.4.19', bs_home_style: 'stream' } }).go(); x.ctx.Lampa.Controller.toggle('bs_stream_bill'); const e = x.key(code);
            return e.stopped >= 2 && !x.root() && x.store.bs_home_style === 'stream' && !!x.store.bs_look_asked && x.calls.applied.length === 0 && x.state.enabled === 'bs_stream_bill' && x.listeners.length === 0; }));
    k = mkLook().go();
    {
        k.ctx.Lampa.Controller.toggle('select'); k.flush();                                             // поверх открылось меню/окно Lampa
        const kept = k.state.enabled === 'select' && !!k.root();
        k.key(39); k.key(13);
        t('пульт экрана: пульт взяло окно/меню Lampa — не отбираем; ОК закрывает экран, пульт остаётся у окна (не окно без пульта)',
            kept && !k.root() && !!k.store.bs_look_asked && k.state.enabled === 'select' && k.calls.toggles.join() === 'bs_look,select');
    }
    k = mkLook().go();
    {
        for (let i = 0; i < 30; i++) { k.ctx.Lampa.Controller.toggle('content'); k.flush(); }
        const back = k.calls.toggles.filter(x => x === 'bs_look').length;
        k.key(39); k.key(13);
        t('пульт экрана: главная отбирает пульт снова и снова — возвращаем не бесконечно (≤ 9 раз), клавиши всё равно у экрана', back >= 2 && back <= 9 && !k.root() && !!k.store.bs_look_asked);
    }
    k = mkLook({ store: { bs_version: '2.4.19', bs_home_style: 'stream' }, enabled: 'bs_stream_bill' }).go();
    {
        const idle = k.timers.filter(f => f.ms >= 30000 && f.ms <= 180000);
        k.timers.splice(0); idle.forEach(f => f());
        t('пульт экрана: страховка позднего пути — 90 с без нажатий: экран убран, вид прежний, пульт — где был, bs_look_asked не записан (спросим в следующий запуск)',
            idle.length === 1 && idle[0].ms === 90000 && !k.root() && k.store.bs_home_style === 'stream' && !('bs_look_asked' in k.store) && k.state.enabled === 'bs_stream_bill' && k.listeners.length === 0 && k.calls.applied.length === 0);
        k.M.start(); k.flush();
        t('пульт экрана: после страховки в этот запуск больше не спрашиваем', !k.root());
    }
    k = mkLook().go();
    { const r = k.root(); k.document.body.removeChild(r); const e = k.key(13);
      t('пульт экрана: экран убрал чужой код — клавиши не держим (не «невидимая ловушка»), слушатель снят, пульт возвращён', e.stopped === 0 && k.listeners.length === 0 && !k.M._state.open && k.state.enabled === 'content' && !('bs_look_asked' in k.store)); }
    {
        const bad = () => ({ add() { throw new Error('x'); }, toggle() {}, enabled: () => ({ name: 'content' }), clear() {} });
        const a = mkLook({ lampa: { Controller: bad() } }).go(); const shownA = !!a.root(); a.key(39); a.key(13);
        const b = mkLook({ lampa: { Controller: bad() }, noListen: true }).go();
        t('пульт экрана: Lampa.Controller сломан — экран работает от своих клавиш; нет и их — экран над главной не оставляем', shownA && !a.root() && !!a.store.bs_look_asked && !b.root() && !b.M._state.open);
    }
    {
        const src = fs.readFileSync(path.join(SRC, 'bslook.js'), 'utf8');
        t('пульт экрана: слушатель клавиш один на оба пути — window, capture; onKey не пропускает поздний путь', /window\.addEventListener\('keydown', S\.key, true\)/.test(src) && !/!S\.early \|\| !e\) return/.test(src) && /var IDLE = 90000;/.test(src));
    }
    // loader.js + bslook.js вместе: Lampa (её <script>) не запускается, пока экран открыт
    {
        const lstart = lsrc.slice(lsrc.indexOf('var BS_CORE_DB'), lsrc.indexOf('/* Свою копию читаем сразу')) + lsrc.slice(lsrc.indexOf('function startAppWithDeepLink(){'), lsrc.indexOf('function bsDropOldCopy(){'));
        const boot = (look) => {
            const log = [], body = { appendChild: el => { log.push(el.tag || 'el'); } };
            const c = { window: { indexedDB: null, localStorage: { getItem: () => null } }, console: { log() {} }, setTimeout: () => 0, Date,
                document: { createElement: tag => ({ tag, appendChild() {} }), createTextNode: x => x, body, getElementsByTagName: () => [body], querySelector: () => null },
                BS_SERVER: 'http://lampa.byskaz.ru/lampa-main/', BS_BUNDLED_HASH: 'c95b7a3b4d26094b4b7236bab3da7bb6', BS_BUNDLED_VERSION: '3.4.4', BS_HTTPS_PAGE: false, bsVerNum: () => 0,
                bsRemote: { hash: 'c95b7a3b4d26094b4b7236bab3da7bb6' }, bsSrvReady: true, bsStarted: false, bsSource: '', bsInitWait: () => false,
                createScript: x => log.push('script:' + x), loadFromLocal: () => log.push('bundled'), XMLHttpRequest: function () {} };
            if (look) { c.BSLook = look; c.window.BSLook = look; }
            vm.createContext(c);
            vm.runInContext(lstart + ';bsCoreReady(null);startAppWithDeepLink();this.get=function(){return bsStarted;};', c);
            return { log, started: () => c.get() };
        };
        k = mkLook({ boot: true });
        const L1 = boot(k.M), before = L1.started(), logBefore = L1.log.join(), seen = !!k.root();
        if (k.key) k.key(13);
        t('выбор первым: loader.js — пока экран выбора открыт, Lampa не запускается (нет <script> ядра), экран при этом виден', seen && before === false && logBefore === '');
        t('выбор первым: loader.js — выбрали: Lampa запускается сразу, вид уже записан', L1.started() === true && L1.log.join() === 'script:app.js' && k.store.bs_home_style === 'stream');
        const L2 = boot(mkLook({ boot: true, store: { bs_look_asked: '1' } }).M), L3 = boot(null), L4 = boot({ hold: () => { throw new Error('x'); } });
        t('выбор первым: loader.js — обычный запуск (уже спрашивали), нет BSLook, BSLook.hold падает — Lampa стартует сразу', [L2, L3, L4].every(x => x.started() === true && x.log.join() === 'script:app.js'));
        t('выбор первым: loader.js — все три места запуска Lampa идут через bsLookGate; «не запустилась за 2,5 минуты» не считает время выбора',
            (lsrc.match(/bsLookGate\(/g) || []).length === 4 && /if \(bsStarted\) return;\s+if \(bsLookGate\(startAppWithDeepLink\)\) return;/.test(lsrc) && /function bsStallCheck\(\) \{[^}]*bsLookSince/.test(lsrc));
    }
}
/* ---- src/bsstream.js собирается из частей parts/bsstream/*.js (tools/join.py): собранный файл == склейка частей ---- */
{
    const dir = path.join(__dirname, '..', 'parts', 'bsstream');
    const names = fs.readdirSync(dir).filter(f => /\.js$/.test(f)).sort();
    const body = b => { let pos = 0; const H = Buffer.from('//!part'); while (b.indexOf(H, pos) === pos) { const nl = b.indexOf(10, pos); if (nl < 0) return Buffer.alloc(0); pos = nl + 1; } return b.subarray(pos); };
    const raws = names.map(f => fs.readFileSync(path.join(dir, f)));
    const glued = Buffer.concat(raws.map(body)), have = fs.readFileSync(path.join(SRC, 'bsstream.js'));
    t('склейка: части parts/bsstream есть (' + names.length + ')', names.length >= 2);
    t('склейка: части без BOM и CRLF', raws.every(b => b[0] !== 0xef && b.indexOf(13) < 0));
    const same = glued.equals(have);
    if (!same) {
        const a = have.toString('utf8').split('\n'), g = glued.toString('utf8').split('\n'); let i = 0;
        while (i < a.length && i < g.length && a[i] === g[i]) i++;
        console.log('  src/bsstream.js отличается от частей с строки ' + (i + 1) + ' — правьте parts/bsstream/, затем python tools/join.py (где: --where ' + (i + 1) + ')');
    }
    t('склейка: src/bsstream.js == parts/bsstream/*.js (python tools/join.py --check)', same);
}
/* ---- скорость поиска источника (владелец 2026-12-05: «ускорить поиск по источникам») ----
 * Замер в браузере (tests/browser-smoke.mjs --src-speed-only): от ОК на «Смотреть» до запуска плеера. Здесь — то же на
 * заглушках и своих часах: где раньше стояли впустую (600 мс перед включением найденного варианта, 6 с отсчёта плагина
 * под заставкой, 16 с после последнего источника плагина, 8 с у списка, который ждёт выбора, 12 с на мёртвый адрес
 * плагина при каждом запуске). */
{
    let clock = null;
    const mkClock = () => {
        let now = 0, list = [], id = 0;
        const c = { iv: {},
            set: (f, ms) => { list.push({ id: ++id, at: now + (ms || 0), f }); return id; },
            clear: x => { list = list.filter(q => q.id !== x); },
            run: ms => { const end = now + ms; for (;;) { list.sort((a, b) => a.at - b.at || a.id - b.id); const x = list[0]; if (!x || x.at > end) break; list.shift(); now = x.at; x.f(); } now = end; },
            every: (f, ms) => { const o = { f }, me = ++id; const loop = () => { list.push({ id: me, at: now + ms, f: () => { if (o.f) { o.f(); if (o.f) loop(); } } }); }; o.stop = () => { o.f = null; list = list.filter(q => q.id !== me); }; c.iv[me] = o; loop(); return me; },
            stop: x => { if (c.iv[x]) c.iv[x].stop(); }, activeIntervals: () => Object.keys(c.iv).filter(x => !!c.iv[x].f).length,
            now: () => now };
        return c;
    };
    {   /* 1. bscontinue.js: фильм — найденный вариант включаем сразу, как экран источника готов (было: всегда через 600 мс) */
        const mk = () => {
            clock = mkClock();
            const film = { id: 7, title: 'Фильм', original_title: 'Film' }, entered = [], comp = { pre: [], prefetchFileUrl(x) { this.pre.push(x); } }, st = { screen: comp };
            const ctx = { $: () => ({}), document: { addEventListener() {} }, console: { log() {} }, setTimeout: clock.set, clearTimeout: clock.clear, setInterval: () => 0, clearInterval() {}, Date, Math, JSON, String, Object, Array, parseInt, isNaN,
                localStorage: { getItem: () => null, setItem() {} },
                Lampa: { Noty: { show() {} }, Utils: { hash: s => s }, Storage: { get: (k, d) => d, field: () => undefined, cache: () => ({}) },
                    Activity: { active: () => ({ movie: film, activity: { component: st.screen } }) } } };
            ctx.window = ctx; vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(SRC, 'bscontinue.js'), 'utf8') + ';this.M=BSContinue;', ctx);
            ctx.M._autoResume({ movie: film });                                   // «Смотреть» на новом фильме — сразу по-русски
            return { C: ctx.M, entered, comp, st, params: { onEnter: it => entered.push(it) }, items: [{ method: 'call', translate: 'Оригинал (ENG)', url: 'a' }, { method: 'call', translate: 'Дубляж', url: 'b' }] };
        };
        let r = mk();
        r.C.onDraw(r.items, r.params, r.comp); clock.run(100);
        t('скорость: фильм — вариант включается сразу после списка (не через 600 мс)', r.entered.length === 1 && r.entered[0] === r.items[1]);
        t('скорость: фоновый запрос ссылки плагина отменён — второго такого же запроса не будет', r.comp.pre.length === 1 && !r.comp.pre[0]);
        clock.run(2000);
        t('скорость: вариант включается один раз', r.entered.length === 1);
        r = mk(); r.st.screen = {};                                                // экран источника ещё не на экране (список из памяти плагина)
        r.C.onDraw(r.items, r.params, r.comp); clock.run(100);
        const early = r.entered.length;
        r.st.screen = r.comp; clock.run(100);
        t('скорость: экран источника ещё не активен — ждём его, потом включаем', early === 0 && r.entered.length === 1);
        r = mk(); r.st.screen = {};
        r.C.onDraw(r.items, r.params, r.comp); clock.run(500);
        const before = r.entered.length; clock.run(200);
        t('скорость: экран так и не стал активным — включаем не позже прежних 600 мс', before === 0 && r.entered.length === 1);
        r = mk();
        r.C.onDraw(r.items, r.params); clock.run(100);
        t('скорость: экран не передан (старый вызов) — тоже без задержки', r.entered.length === 1);
    }
    {   /* 2. bsfix.js: под заставкой отсчёт плагина «через 6 с — следующий источник» не ждём; источники плагина кончились — 2,5 с, не 16 */
        const mk = (o) => {
            clock = mkClock();
            const env = Object.assign({ veil: true, timer: 1, classic: 0, nexts: ['b', 'c'], player: false }, o || {}), gave = [];
            const w = { localStorage: { getItem: () => null, setItem() {} }, BSSources: { here: () => env.veil, giveUp: (c, why) => gave.push(why) } };
            const ctx = { window: w, XMLHttpRequest: Object.assign(function () {}, { prototype: { open() {}, send() {} } }), console: { log() {} }, setTimeout: clock.set, clearTimeout: clock.clear, Date, JSON, Math, Object, String, Array,
                $: () => ({ length: 0, last: () => ({ text: () => '' }), find: sel => ({ length: /__timer/.test(String(sel)) ? env.timer : /timeout/.test(String(sel)) ? env.classic : 0 }) }),
                Lampa: { Storage: { get: () => '' }, Noty: { show() {} }, Player: { close() {}, opened: () => env.player }, Activity: { active: () => ({ component: 'lampac_z', activity: { component: env.screen } }) } } };
            ctx.XMLHttpRequest.prototype = { open() {}, send() {}, setRequestHeader() {} }; w.window = w; ctx.BSSources = w.BSSources; vm.createContext(ctx);
            vm.runInContext(fs.readFileSync(path.join(SRC, 'bsfix.js'), 'utf8') + ';this.M=BSFix;', ctx);
            const c = { switched: [], asked: 0, nextSource() { return env.nexts[0] || ''; }, switchSource(n) { this.switched.push(n); env.nexts.shift(); }, setDefaultQuality() {}, doesNotAnswer() { this.asked++; }, empty() {}, noConnectToServer() {} };
            ctx.M._patch(c); env.screen = c;
            return { c, env, gave };
        };
        let r = mk();
        r.c.doesNotAnswer({}); clock.run(500);
        t('скорость: под заставкой отсчёт плагина до следующего источника не ждём — переключаем сразу', r.c.switched.join() === 'b' && r.gave.length === 0);
        r = mk({ veil: false });
        r.c.doesNotAnswer({}); clock.run(7000);
        t('скорость: без заставки отсчёт плагина не трогаем (человек его видит и может отменить)', r.c.switched.length === 0 && r.gave.length === 0);
        r = mk({ classic: 1, timer: 0 });
        r.c.doesNotAnswer({}); clock.run(7000);
        t('скорость: классический вид плагина (свой отсчёт .timeout) — как раньше, сами не переключаем и ждём 16 с', r.c.switched.length === 0 && r.gave.length === 0);
        r = mk({ timer: 0, nexts: [] });
        r.c.doesNotAnswer({}); clock.run(2000);
        const g0 = r.gave.length; clock.run(1000);
        t('скорость: источники плагина кончились (отсчёта нет) — под заставкой следующий плагин через 2,5 с, не через 16', g0 === 0 && r.gave.join() === 'noanswer');
        r = mk({ timer: 0, nexts: [], veil: false });
        r.c.doesNotAnswer({}); clock.run(15000);
        const g1 = r.gave.length; clock.run(1500);
        t('скорость: без заставки — прежние 16 с', g1 === 0 && r.gave.join() === 'noanswer');
        r = mk({ player: true });
        r.c.doesNotAnswer({}); clock.run(500);
        t('скорость: плеер уже открыт — источник не переключаем', r.c.switched.length === 0);
        r = mk();
        r.c.doesNotAnswer({ accsdb: true, msg: 'нет доступа' }); clock.run(500);
        const sw = r.c.switched.length; clock.run(2100);
        t('скорость: «нет доступа» — источники плагина не перебираем, к следующему плагину через 2,5 с (как раньше)', sw === 0 && r.c.switched.length === 0 && r.gave.join() === 'denied');
        {   // Online Mod: пустой балансер — под заставкой следующий через 0,3 с (было 1,2 с), без заставки — как было
            const om = (veil) => {
                clock = mkClock();
                const calls = [], w = { localStorage: { getItem: () => null, setItem() {} }, BSSources: { here: () => veil, step() {}, giveUp() {} } };
                let c = null;
                const ctx = { window: w, XMLHttpRequest: Object.assign(function () {}, { prototype: { open() {}, send() {} } }), console: { log() {} }, setTimeout: clock.set, clearTimeout: clock.clear, Date, JSON, Math, Object, String, Array,
                    $: () => ({ length: 0, last: () => ({ text: () => '' }) }),
                    Lampa: { Storage: { get: () => '' }, Noty: { show() {} }, Player: { close() {}, opened: () => false }, Activity: { active: () => ({ component: 'online_mod', activity: { component: c } }) } } };
                ctx.XMLHttpRequest.prototype = { open() {}, send() {}, setRequestHeader() {} }; w.window = w; ctx.BSSources = w.BSSources; vm.createContext(ctx);
                vm.runInContext(fs.readFileSync(path.join(SRC, 'bsfix.js'), 'utf8') + ';this.M=BSFix;', ctx);
                c = { changeBalanser(n) { calls.push(n); }, empty() {} };
                ctx.M._patch(c); c.changeBalanser('zetflix'); c.empty();
                return calls;
            };
            let calls = om(true); clock.run(400);
            t('скорость: Online Mod под заставкой — следующий балансер через 0,3 с', calls.join() === 'zetflix,collaps');
            calls = om(false); clock.run(1000);
            const n0 = calls.length; clock.run(300);
            t('скорость: Online Mod без заставки — как раньше, через 1,2 с', n0 === 1 && calls.join() === 'zetflix,collaps');
        }
    }
    {   /* 3. bssources.js: источник, что сам не включает (Online Mod, Lordfilm, Showy), показал список — не стоим 8 с */
        const mk = (o) => {
            clock = mkClock();
            const store = Object.assign({ account_email: '', bs_src_z01: 'false', bs_src_showy: 'false' }, (o && o.store) || {}), notes = [], pressed = [], failed = [];
            const ls = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
            const st = { comp: 'full', items: {}, loading: 0, player: false };
            const b = (cls, subtitle, comp) => ({ hasClass: c => cls.split(' ').indexOf(c) >= 0, attr: () => subtitle, data: () => subtitle, text: () => 'Онлайн', trigger: () => { pressed.push(subtitle); st.comp = comp; } });
            const card = [b('view--online view--online_mod', 'Online Mod', 'online_mod'), b('view--online view--lordfilm', 'Lordfilm', 'lordfilm'), b('view--online view--modss', "MODS's", 'modss')];
            const playerEvents = {}, Lampa = { Storage: { get: (k, d) => (d === undefined ? '' : d), set() {} }, Utils: { putScriptAsync() {} }, Noty: { show: x => notes.push(x) },
                Listener: { follow() {} }, Plugins: { get: () => [] }, Player: { opened: () => st.player, close() {}, listener: { follow: (n, f) => { playerEvents[n] = f; } } },
                Activity: { active: () => ({ component: st.comp, movie: { id: 5 }, card: { id: 5 }, activity: { render: () => 'R' } }), backward: () => { st.comp = 'full'; } } };
            const ch = { find: sel => (/buttons--container/.test(sel) ? { each: f => card.forEach(x => f.call(x)) } : sel in st.items ? { length: st.items[sel] } : ch), text: () => ch, prepend: () => ch, attr: () => ch, append: () => ch, css: () => ch, remove: () => ch, length: 0 };
            const $ = x => (x === '.loading-layer' ? { length: st.loading } : ch);
            $.trim = x => String(x).trim();
            const win = { localStorage: ls, addEventListener() {}, removeEventListener() {}, BSStream: { wantsEpisode: () => !!(o && o.stream), playFailed: (c, x) => failed.push(x), episodeDrop() {} } };
            const ctx = { window: win, Lampa, $, document: { getElementById: () => ({}) }, console: { log() {} }, JSON, String, Object, Array, Date, Math,
                setTimeout: clock.set, clearTimeout: clock.clear, setInterval: clock.every, clearInterval: clock.stop };
            win.window = win; vm.createContext(ctx);
            vm.runInContext(fs.readFileSync(path.join(SRC, 'bssources.js'), 'utf8').replace(/\$\(this\)/g, 'this') + ';this.M=BSSources;', ctx);
            return { S: ctx.M, st, notes, pressed, failed, body: ch, playerEvents, activeIntervals: clock.activeIntervals };
        };
        const film = { id: 5, title: 'Фильм' }, show = { id: 5, name: 'Сериал', original_name: 'S', first_air_date: '2020-01-01' };
        let r = mk();
        r.S.playOn(r.body, film, ''); clock.run(1500);
        t('скорость: список ещё не показан — заставка на месте', !!r.S._veil() && r.pressed.join() === 'Online Mod');
        r.st.items['.online.selector'] = 4; clock.run(1500);
        t('скорость: Online Mod показал список и ждёт выбора — заставку снимаем сразу (не через 8 с)', r.S._veil() === null && r.notes.some(x => /Выберите, что включить в «Online Mod»/.test(x)));
        r = mk(); r.st.items['.online.selector'] = 4; r.st.loading = 1;
        r.S.playOn(r.body, film, ''); clock.run(3000);
        const held = !!r.S._veil(); clock.run(6000);
        t('скорость: источник грузит ссылку (слой «Загрузка») — не торопим; прежний срок 8 с остаётся запасным', held && r.S._veil() === null);
        r = mk(); r.st.items['.online.selector'] = 4; r.st.player = true;
        r.S.playOn(r.body, film, ''); clock.run(3000);
        t('скорость: плеер открыт — список за ним не считаем ожиданием выбора', !!r.S._veil());
        r = mk(); r.st.items['.online.selector'] = 4; r.S.playOn(r.body, film, '');
        r.S._onPlayer('start');
        t('скорость: старт плеера — опрос готовности списка снят', r.activeIntervals() === 1);
        r = mk(); r.st.items['.online.selector'] = 4; r.S.playOn(r.body, film, ''); r.st.comp = 'full'; clock.run(3000);
        t('скорость: на экране не источник (карточка) — его список за ожидание выбора не считаем', !!r.S._veil());
        r.S.veilOff();
        t('скорость: заставку сняли — все её интервалы очищены', r.activeIntervals() === 0);
        // замер 2026-12-05: Z01 не ответил, поиск открыл Online Mod, тот сразу показал список — заставка висела ещё 30 с:
        // срок шага считался до открытия следующего источника, по прежнему
        r = mk(); r.S.playOn(r.body, film, ''); clock.run(1000);
        r.st.items['.lordfilm-item.selector'] = 9; r.S.giveUp('online_mod', 'empty'); clock.run(300 + 1900);
        t('скорость: следующий источник поиска показал список — заставку снимаем сразу', r.pressed.join() === 'Online Mod,Lordfilm' && r.S._veil() === null && r.notes.some(x => /Выберите, что включить в «Lordfilm»/.test(x)));
        r = mk({ stream: true }); r.st.items['.online.selector'] = 4; r.st.items['.lordfilm-item.selector'] = 9;
        r.S.playOn(r.body, show, ''); clock.run(1800);
        t('скорость: серия из «Стрима», источник ждёт выбора — следующий источник сразу (не через 8 с)', r.pressed.slice(0, 2).join() === 'Online Mod,Lordfilm' && r.failed.length === 0);
        r = mk({ store: { bs_src_online_mod: 'false', bs_src_lordfilm: 'false', bs_src_modss: 'true' } }); r.st.items['.online.selector'] = 4;
        r.S.playOn(r.body, film, ''); clock.run(4000);
        const kept = !!r.S._veil(); clock.run(4500);
        t('скорость: у плагина без известного списка (MODS) — как раньше, срок 8 с', r.pressed.join() === "MODS's" && kept && r.S._veil() === null);
        t('скорость: признак списка описан у Online Mod, VOD, Lordfilm, Showy', ['online_mod', 'vod_llpp', 'lordfilm', 'showy'].every(id => typeof r.S.list.filter(s => s.id === id)[0].ready === 'string'));
    }
    {   /* 4. bssources.js: адрес плагина — помним, какой открылся; молчащий адрес не ждём 12 с, если зеркало отвечает */
        const mk = (o) => {
            o = o || {};
            clock = mkClock();
            const myClock = clock, store = o.store || {}, tried = [], probes = [], comps = {};
            const ls = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
            const Lampa = { Storage: { get: (k, d) => d, set() {} }, Noty: { show() {} }, Listener: { follow() {} }, Plugins: { get: () => [] }, Component: { get: n => comps[n] },
                Utils: { putScriptAsync: (urls, done, bad, ok) => { tried.push(urls[0]); const dead = (o.dead || []).some(h => urls[0].indexOf(h) >= 0), hang = (o.hang || []).some(h => urls[0].indexOf(h) >= 0); if (hang) return; if (dead) bad(urls[0]); else ok(urls[0]); } } };
            const win = { localStorage: ls, location: { protocol: o.https ? 'https:' : 'http:' } };
            if (o.fetch !== false) win.fetch = (url, opt) => ({ then: (ok, bad) => { probes.push({ url, opt, ok, bad }); } });
            const ctx = { window: win, Lampa, $: { trim: x => String(x).trim() }, console: { log() {} }, JSON, String, Object, Array, Date: { now: () => (o.t0 || 1e12) + myClock.now() }, parseInt, Math,
                setTimeout: clock.set, clearTimeout: clock.clear };
            win.window = win; vm.createContext(ctx);
            vm.runInContext(fs.readFileSync(path.join(SRC, 'bssources.js'), 'utf8') + ';this.M=BSSources;', ctx);
            const src = id => ctx.M.list.filter(s => s.id === id)[0];
            return { S: ctx.M, store, tried, probes, comps, src };
        };
        const GH = 'https://nb557.github.io/plugins/online_mod.js', GH_HTTP = 'http://nb557.github.io/plugins/online_mod.js', SURGE = 'https://nb557.surge.sh/online_mod.js';
        let r = mk({ dead: ['github.io'] }), n = 0;
        r.S._load(r.src('online_mod'), () => { n++; });
        t('зеркало: первый запуск — по порядку, до рабочего', r.tried.join() === [GH, GH_HTTP, SURGE].join() && n === 1);
        const store = r.store;
        r = mk({ dead: ['github.io'], store, t0: 1e12 + 3600000 });
        r.S._load(r.src('online_mod'), () => {});
        t('зеркало: следующий запуск — сразу с адреса, что открылся в прошлый раз (не ждём мёртвый основной)', r.tried.join() === SURGE);
        r = mk({ dead: ['github.io'], store, t0: 1e12 + 4 * 86400000 });
        r.S._load(r.src('online_mod'), () => {});
        t('зеркало: через 3 дня основной адрес пробуем снова (зеркало не навсегда)', r.tried[0] === GH && r.tried[r.tried.length - 1] === SURGE);
        r = mk({ dead: ['surge.sh'], store: { bs_src_url_online_mod: (1e12 - 1000) + '|' + SURGE } });
        r.S._load(r.src('online_mod'), () => {});
        t('зеркало: запомненный адрес не открылся — идём по обычному порядку и помним уже новый рабочий', r.tried.join() === [SURGE, GH].join() && String(r.store.bs_src_url_online_mod).indexOf(GH) > 0);
        r = mk({ store: { bs_src_url_z01: (1e12 - 1000) + '|http://z01.online/live' } });
        r.S._load(r.src('z01'), () => {});
        t('зеркало: запомнен http, а у плагина есть https — https всё равно первым (http-код не подсунуть)', r.tried.join() === 'https://z01.online/live');
        r = mk({ store: { bs_src_url_showy: (1e12 - 1000) + '|http://smotret24.com/online.js' } });
        r.S._load(r.src('showy'), () => {});
        t('зеркало: у плагина только http — запомненное зеркало первым', r.tried.join() === 'http://smotret24.com/online.js');
        r = mk({ store: { bs_src_url_online_mod: (1e12 - 1000) + '|https://evil.example/online_mod.js' } });
        r.S._load(r.src('online_mod'), () => {});
        t('зеркало: запомненный адрес не из списка плагина — не грузим его', r.tried.join() === GH);
        r = mk({ store: { bs_src_url_z01: (1e12 - 1000) + '|http://z01.online/live', bs_src_tls_z01: '1' }, dead: ['z01.online'] });
        r.S._load(r.src('z01'), () => {});
        t('зеркало: https уже работал — запомненный http не пробуем вовсе (как раньше)', r.tried.join() === 'https://z01.online/live');
        // «чёрная дыра»: основной адрес молчит
        r = mk({ hang: ['github.io'] }); n = 0;
        r.S._load(r.src('online_mod'), () => { n++; });
        clock.run(2900);
        t('молчит: первые 3 с просто ждём — ни запросов-проверок, ни второго адреса', r.tried.length === 1 && r.probes.length === 0);
        clock.run(200);
        t('молчит: через 3 с — короткая проверка (HEAD, без чтения ответа) этого адреса и всех запасных разом', r.probes.length === 4 && r.probes.every(p => p.opt && p.opt.method === 'HEAD' && p.opt.mode === 'no-cors') &&
            r.probes.map(p => p.url).sort().join() === [GH, GH_HTTP, SURGE, 'http://nb557.surge.sh/online_mod.js'].sort().join() && r.tried.length === 1);
        if (r.probes.length === 4) r.probes.filter(p => p.url === SURGE)[0].ok({});
        clock.run(2400);
        t('молчит: зеркало ответило — основному даём ещё 2,5 с', r.tried.length === 1);
        clock.run(200);
        t('молчит: основной так и молчит, зеркало живо — грузим с него через ~5,5 с (не через 12 и не через 24)', r.tried.join() === [GH, SURGE].join() && n === 1 && clock.now() < 6000);
        t('молчит: рабочее зеркало запомнено на следующий запуск', /\|https:\/\/nb557\.surge\.sh\/online_mod\.js$/.test(r.store.bs_src_url_online_mod || ''));
        r = mk({ hang: ['github.io'] });
        r.S._load(r.src('online_mod'), () => {});
        clock.run(3100);
        r.probes.filter(p => p.url === GH || p.url === SURGE).forEach(p => p.ok({}));
        clock.run(8000);
        const slow = r.tried.length; clock.run(1000);
        t('молчит: сам адрес на проверку ответил (просто медленный) — ждём его прежние 12 с, потом следующий по порядку', slow === 1 && r.tried.length === 2 && r.tried[1] === GH_HTTP);
        r = mk({ hang: ['github.io'] });
        r.S._load(r.src('online_mod'), () => {});
        clock.run(3100);
        r.probes.filter(p => p.url === SURGE).forEach(p => p.ok({}));
        r.comps.online_mod = function () {};                                      // скрипт основного адреса всё же выполнился
        clock.run(3000);
        t('молчит: плагин успел зарегистрироваться — зеркало не грузим (без второй кнопки)', r.tried.length === 1 && r.probes.length === 4);
        r = mk({ hang: ['github.io'] });
        r.S._load(r.src('online_mod'), () => {});
        clock.run(3100);
        r.probes.filter(p => p.url !== GH).forEach(p => p.bad(new Error('x')));
        clock.run(8000);
        t('молчит: запасные на проверку не ответили — основной не бросаем раньше 12 с', r.tried.length === 1 && r.probes.length === 4);
        r = mk({ hang: ['github.io'], fetch: false });
        r.S._load(r.src('online_mod'), () => {});
        clock.run(11900);
        const old = r.tried.length; clock.run(200);
        t('молчит: нет fetch (старый Tizen) — как раньше, 12 с на адрес', old === 1 && r.tried.length === 2 && r.tried[1] === GH_HTTP);
        r = mk({ hang: ['smotret24.ru'] });
        r.S._load(r.src('showy'), () => {});
        clock.run(3100);
        r.probes.filter(p => /smotret24\.com/.test(p.url)).forEach(p => p.ok({}));
        clock.run(2600);
        t('молчит: Showy — smotret24.ru молчит, smotret24.com жив: через ~5,5 с с него', r.tried.join() === 'http://smotret24.ru/online.js,http://smotret24.com/online.js');
    }
}
serviceTests().catch(e => { fail++; console.log('FAIL служба: исключение', e && e.stack); }).then(() => {
    console.log(pass + ' passed, ' + fail + ' failed');
    process.exit(fail ? 1 : 0);
});
