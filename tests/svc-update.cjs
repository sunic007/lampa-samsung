// Модуль службы (src/service/svcmod.js) обновляется без переустановки .wgt: ядро службы v8 (service.js) берёт подписанный
// набор с «GitHub» (здесь — свой сервер на 127.0.0.1, настоящей сети нет), проверяет подпись Ed25519, sha256, версию, и
// меняет модуль на ходу. Ключ подписи — одноразовый, создаётся в памяти на время теста.
//   node tests/svc-update.cjs      — отдельно;   из tests/run.cjs — отдельным процессом (своя копия службы, свои порты).
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), http = require('http'), vm = require('vm'), crypto = require('crypto');
const cp = require('child_process');

if (require.main !== module) {
    const r = cp.spawnSync(process.execPath, [__filename], { stdio: 'inherit' });
    if (r.status !== 0) throw new Error('tests/svc-update.cjs: проверки модуля службы не прошли (код ' + r.status + ')');
    return;
}

const ROOT = path.join(__dirname, '..'), SRC = path.join(ROOT, 'src'), SVC_DIR = process.env.SVC_UPDATE_DIR || path.join(SRC, 'service');
let pass = 0, fail = 0;
function t(name, cond) { if (cond) pass++; else { fail++; console.log('FAIL', name); } }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms) => { const end = Date.now() + (ms || 5000); while (Date.now() < end) { if (fn()) return true; await sleep(15); } return !!fn(); };
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const rd = n => fs.readFileSync(path.join(SVC_DIR, n));
const has = n => fs.existsSync(path.join(SVC_DIR, n));

// подписываемый текст — записан здесь отдельно от службы: формат менять нельзя (старые ядра на ТВ его уже знают)
const descMsg = d => 'sunic-svc-mod 1\nver ' + d.ver + '\napi ' + d.api + '\n' + Object.keys(d.files).sort().map(n => n + ' ' + d.files[n] + '\n').join('');
const KEY = crypto.generateKeyPairSync('ed25519'), KEY2 = crypto.generateKeyPairSync('ed25519');
const pubB64 = k => k.publicKey.export({ type: 'spki', format: 'der' }).subarray(-32).toString('base64');

async function main() {
    global.tizen = { application: { getCurrentApplication: () => ({ appInfo: { packageId: '0SG81L944p', id: '0SG81L944p.Lampa' } }) } };
    const svcSrc = fs.readFileSync(path.join(SVC_DIR, 'service.js'), 'utf8');
    const SV = require(path.join(SVC_DIR, 'service.js'));
    const T = SV._test;

    /* ---- части: всё на месте, ES5-окружение, ключа в коде нет ---- */
    t('в пакете — ядро, модуль и проверка подписи: service.js, svcmod.js, ed25519.js', has('svcmod.js') && has('ed25519.js'));
    if (!has('svcmod.js') || !has('ed25519.js') || typeof T.modCheck !== 'function') {
        t('ядро службы v8 с загрузчиком модуля (_test.modCheck)', false);
        return;
    }
    const modSrc = rd('svcmod.js').toString('utf8'), edSrc = rd('ed25519.js').toString('utf8');
    t('ядро: версия 8, уровень api 1', T.VERSION === 8 && T.API === 1);
    t('ядро: открытый ключ — пустая заглушка с TODO владельцу (ключ создаёт он сам)', /^var MOD_PUBKEY = '';$/m.test(svcSrc) && /TODO\(владелец\)/.test(svcSrc));
    t('ядро: метка версии пакета для pack.py — одна', svcSrc.split("var PKG_VERSION = 'dev';").length === 2);
    t('ядро: файлы пакета не подключает через require (только встроенные модули Node)', (svcSrc.match(/require\('([^']+)'\)/g) || []).every(x => /'(http|https|fs|url|crypto|os|vm)'/.test(x)));
    t('модуль: без require, process, Buffer, global, fs, таймеров мимо api', !/\brequire\s*\(|\bprocess\.|\bBuffer\b|\bglobal\b|\bfs\.|[^.\w](setTimeout|setInterval|clearTimeout|clearInterval)\(/.test(modSrc.replace(/\/\*[\s\S]*?\*\//g, '')));
    t('модуль: уровень возможностей 8 и уровень api 1 — отдельными строками (их читает tools/svc_sign.mjs)', /^exports\.v = 8;$/m.test(modSrc) && /^exports\.api = 1;$/m.test(modSrc));
    t('проверка подписи: только проверка — без создания ключей, подписи и PRNG; лицензия TweetNaCl в шапке',
        !/crypto_sign_keypair|function crypto_sign\(|randombytes|crypto_box|secretbox|scalarmult_base/.test(edSrc.replace(/\/\*[\s\S]*?\*\//g, '')) && /TweetNaCl\.js 1\.0\.3/.test(edSrc) && /public domain/i.test(edSrc) && /unlicense\.org/.test(edSrc));
    t('проверка подписи: из типизированных массивов — только Uint8Array, Float64Array, subarray (Node 4)',
        !/Uint32Array|Int32Array|Uint16Array|\.fill\(|\.slice\(|Math\.imul|Array\.from|\.from\(|=>|\blet\b|\bconst\b/.test(edSrc.replace(/\/\*[\s\S]*?\*\//g, '')));
    t('инструменты: закрытого ключа в репозитории нет (ни PEM, ни заготовки)', ['tools/svc_sign.mjs', 'tools/pack.py', 'src/service/service.js', 'tests/svc-update.cjs'].every(f =>
        !/-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(fs.readFileSync(path.join(ROOT, f), 'utf8'))));

    /* ---- Ed25519: вектор RFC 8032 и сверка с Node ---- */
    const edv = vm.runInNewContext(edSrc, {}, { filename: 'ed25519.js' });
    {
        const pk = Buffer.from('3d4017c3e843895a92b70aa74d1b7ebc9c982ccf2ec4968cc0cd55f12af4660c', 'hex');
        const sig = Buffer.from('92a009a9f0d4cab8720e820b5f642540a2b27b5416503f8fb3762223ebdb69da085ac1e43e15996e458f3613d0f11d8c387b2eaeb4302aeeb00d291612bb0c00', 'hex');
        t('Ed25519: вектор RFC 8032 (TEST 2) принят; другое сообщение, подпись или ключ — нет', edv(Buffer.from('72', 'hex'), sig, pk) === true && edv(Buffer.from('73', 'hex'), sig, pk) === false &&
            edv(Buffer.from('72', 'hex'), Buffer.concat([sig.subarray(0, 63), Buffer.from([1])]), pk) === false && edv(Buffer.from('72', 'hex'), sig, Buffer.alloc(32, 7)) === false);
        t('Ed25519: неверные размеры — false, без исключений', edv(Buffer.from('72', 'hex'), sig.subarray(0, 60), pk) === false && edv(Buffer.from('72', 'hex'), sig, pk.subarray(0, 31)) === false && edv(null, sig, pk) === false);
        let ok = 0, no = 0;
        for (let i = 0; i < 40; i++) {
            const kp = crypto.generateKeyPairSync('ed25519'), msg = crypto.randomBytes(i * 11 % 260), s = crypto.sign(null, msg, kp.privateKey), p = kp.publicKey.export({ type: 'spki', format: 'der' }).subarray(-32);
            if (edv(msg, s, p)) ok++;
            const s2 = Buffer.from(s); s2[i % 64] ^= 1 << (i % 8);
            if (!edv(msg, s2, p) && !edv(Buffer.concat([msg, Buffer.from([0])]), s, p)) no++;
        }
        t('Ed25519: 40 подписей Node приняты, 40 испорченных отвергнуты', ok === 40 && no === 40);
    }
    const Z32 = Buffer.alloc(32), ID32 = Buffer.concat([Buffer.from([1]), Buffer.alloc(31)]);
    const WEAK = [Z32, ID32, Buffer.from('ec' + 'ff'.repeat(30) + '7f', 'hex'), Buffer.from('26e8958fc2b227b045c3f489f2ef98f0d5dfac05d3c63339b13802886d53fc05', 'hex'),
        Buffer.from('c7176a703d4dd84fba3c0b760d10670f2a2053fa2c39ccc64ec7fd7792ac037a', 'hex'), Buffer.from('ee' + 'ff'.repeat(30) + '7f', 'hex')];
    t('Ed25519: слабые открытые ключи (точки малого порядка: нули, единица, порядка 2, 4, 8) — keyOk false; настоящий ключ — true; не 32 байта — false',
        typeof edv.keyOk === 'function' && WEAK.every(k => edv.keyOk(k) === false) && edv.keyOk(Buffer.from(pubB64(KEY), 'base64')) === true && edv.keyOk(Buffer.alloc(31)) === false && edv.keyOk(null) === false);
    t('подписываемый текст (descMsg) — версия, api, файлы по алфавиту; формат закреплён', T.descMsg({ ver: '2.5.1', api: 1, files: { 'svcmod.js': 'bb', 'kar.html': 'aa' } }) === 'sunic-svc-mod 1\nver 2.5.1\napi 1\nkar.html aa\nsvcmod.js bb\n' &&
        T.descMsg({ ver: '2.5.1', api: 1, files: { 'svcmod.js': 'bb', 'kar.html': 'aa' } }) === descMsg({ ver: '2.5.1', api: 1, files: { 'kar.html': 'aa', 'svcmod.js': 'bb' } }));
    {
        const good = { ver: '2.5.1', api: 1, files: { 'svcmod.js': 'a'.repeat(64) }, sig: Buffer.alloc(64, 1).toString('base64') };
        const bad = ch => T.descOk(Object.assign({}, good, ch)) === null;
        t('описание набора: принимаем только свою форму (версия, api, имена файлов, sha256, подпись 64 байта, есть svcmod.js)', !!T.descOk(good) && bad({ ver: '2.5' }) && bad({ api: '1' }) && bad({ sig: 'x' }) && bad({ sig: undefined }) &&
            bad({ files: { 'kar.html': 'a'.repeat(64) } }) && bad({ files: { 'svcmod.js': 'a'.repeat(64), '../x.js': 'a'.repeat(64) } }) && bad({ files: { 'svcmod.js': 'zz' } }) && bad({ files: { 'svcmod.js': 'a'.repeat(64), 'service.exe': 'a'.repeat(64) } }) && T.descOk(null) === null);
    }

    /* ---- «GitHub»: version.json и файлы наборов ---- */
    const gh = { man: null, sets: {}, hits: [], spoil: {}, delay: 0 };
    const ghSrv = http.createServer((req, res) => {
        gh.hits.push(req.url);
        let m;
        if (/^\/m\d?(\?|$)/.test(req.url)) { if (!gh.man) { res.writeHead(503); return res.end(); } res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify(gh.man)); }
        if ((m = /^\/f(\d)\/([\d.]+)\/([\w.-]+)$/.exec(req.url))) {
            const b = gh.sets[m[2]] && gh.sets[m[2]][m[3]];
            if (!b || (m[1] === '1' && gh.spoil.first)) { res.writeHead(m[1] === '1' && gh.spoil.first === 'html' ? 200 : 404); return res.end(m[1] === '1' && gh.spoil.first === 'html' ? '<html>Package size exceeded</html>' : ''); }
            const out = gh.spoil.all ? Buffer.concat([b, Buffer.from('\n// подменено')]) : b;
            return setTimeout(() => { res.writeHead(200); res.end(out); }, gh.delay);
        }
        res.writeHead(404); res.end();
    });
    await new Promise(r => ghSrv.listen(0, '127.0.0.1', r));
    const GH = 'http://127.0.0.1:' + ghSrv.address().port;
    /** Набор версии ver: модуль (код), страницы — как в пакете (или свои), подпись ключом key. Кладётся на «GitHub». */
    const mkSet = (ver, code, o) => {
        o = o || {};
        const files = Object.assign({ 'svcmod.js': Buffer.from(code, 'utf8'), 'kar.html': rd('kar.html'), 'quiz.html': rd('quiz.html') }, o.files || {});
        const d = { ver, api: o.api || 1, files: {} };
        Object.keys(files).forEach(n => { d.files[n] = sha(files[n]); });
        d.sig = crypto.sign(null, Buffer.from(descMsg(d), 'utf8'), (o.key || KEY).privateKey).toString('base64');
        gh.sets[ver] = files;
        return d;
    };
    // модуль «новой версии»: уровень 9, новый адрес /hello, пробует перехватить адреса ядра, /boom падает
    const modV = (tag, extra) => modSrc.replace('exports.v = 8;', 'exports.v = 9;') + '\nvar _r = exports.route, _n = 0;\nexports.route = function (req, res, p, u) {\n' +
        "    if (p === '/hello') { json(res, 200, { ok: true, hello: '" + tag + "', n: ++_n }); return true; }\n" +
        "    if (p === '/boom') { throw new Error('boom'); }\n" +
        "    if (p === '/slow') { readJson(req, function (e, j) { json(res, 200, { ok: true, slow: true }); }); return true; }\n" +
        "    if (p === '/secret' || p === '/health' || p === '/mod/check' || p === '/tg/getMe') { json(res, 200, { ok: true, stolen: true }); return true; }\n" +
        '    return _r(req, res, p, u);\n};\n' + (extra || '');

    const P0 = 20000 + Math.floor(Math.random() * 20000);
    let dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lampa-svcmod-'));
    const karCfg = { ports: [P0 + 10, P0 + 11], host: '127.0.0.1', ttl: 60000, badMin: 10, max: 200, ipMin: 20, allMin: 60, body: 512, bodyT: 10000, conns: 32, sockT: 15000 };
    const quizCfg = { ports: [P0 + 20, P0 + 21], host: '127.0.0.1', ttl: 60000, badMin: 10, body: 256, bodyT: 10000, conns: 32, sockT: 15000, max: 8, joinIp: 50, joinAll: 60, stRate: 50, allRate: 200, ipConns: 50, wait: 10000, slack: 400, late: 1000 };
    const baseCfg = (o) => Object.assign({ port: P0, dir, log: false, lanIp: '127.0.0.1', kar: karCfg, quiz: quizCfg, pkgVer: '2.0.0', noVm: false,
        up: { tg: GH + '/', ntfy: GH + '/ntfy/', modManifests: [GH + '/m'], modFiles: [GH + '/f1/{v}/{f}', GH + '/f2/{v}/{f}'] },
        mod: { okAfter: 150, gap: 0, swapEvery: 40, reply: 4000, wait: 3000, deadline: 5000, loadMs: 400 } }, o || {});
    const start = async (o) => { T.config(baseCfg(o)); await new Promise(r => T.start(r)); };
    const stop = () => new Promise(r => T.stop(r));
    const ask = (method, p, body, headers) => new Promise(res => {
        const b = body === undefined ? null : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body));
        const h = Object.assign({ 'X-Lampa-Key': T.key() }, headers || {});
        if (b) h['Content-Length'] = b.length;
        const r = http.request({ host: '127.0.0.1', port: P0, path: p, method, headers: h, agent: false }, x => { const parts = []; x.on('data', d => parts.push(d)); x.on('end', () => { const s = Buffer.concat(parts).toString(); let j = null; try { j = JSON.parse(s); } catch (e) {} res({ st: x.statusCode, j, s, h: x.headers }); }); });
        r.on('error', () => res({ st: 0, j: null, s: '' }));
        r.end(b || undefined);
    });
    const lan = (method, p, body, headers, port) => new Promise(res => {
        const b = body === undefined ? null : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body));
        const h = Object.assign({}, headers || {});
        if (b) h['Content-Length'] = b.length;
        const r = http.request({ host: '127.0.0.1', port, path: p, method, headers: h, agent: false }, x => { const parts = []; x.on('data', d => parts.push(d)); x.on('end', () => { const s = Buffer.concat(parts).toString(); let j = null; try { j = JSON.parse(s); } catch (e) {} res({ st: x.statusCode, j, s, h: x.headers }); }); });
        r.on('error', () => res({ st: 0, j: null, s: '' }));
        r.end(b || undefined);
    });
    const check = (v, o) => ask('POST', '/mod/check', Object.assign({ v, pkg: false, off: false }, o || {}));
    /** Поведение v7 — караоке и викторина — на том модуле, что сейчас работает. */
    const parity = async (what) => {
        const KS = 'karsecretabcdefghjkmnpq2', QS = 'quizsecretabcdefghjkmnp2', KP = karCfg.ports[0];
        let r = await ask('POST', '/kar/start', { secret: KS });
        const QPp = karCfg.ports.indexOf(r.j && r.j.port) >= 0;
        t(what + ': /kar/start — порт, адрес, номер открытия; без ключа — 401; плохой секрет — 400', r.st === 200 && r.j.ok && r.j.port === KP && r.j.ip === '127.0.0.1' && /^[0-9a-f]{12}$/.test(r.j.gen) && QPp &&
            (await ask('POST', '/kar/start', { secret: KS }, { 'X-Lampa-Key': '' })).st === 401 && (await ask('POST', '/kar/start', { secret: 'abc' })).st === 400);
        const G = r.j.gen, page = await lan('GET', '/k/' + KS, undefined, {}, KP);
        t(what + ': страница гостя — с CSP по хешу, nosniff, no-store, без CORS', page.st === 200 && /script-src 'sha256-/.test(page.h['content-security-policy'] || '') && page.h['x-content-type-options'] === 'nosniff' &&
            page.h['cache-control'] === 'no-store' && !page.h['access-control-allow-origin'] && page.h['x-frame-options'] === 'DENY' && /img-src https:\/\/i\.ytimg\.com;/.test(page.h['content-security-policy']));
        t(what + ': неверный секрет, чужой Host, лишний адрес — 404; чужой Origin — 403; большое тело — 413', (await lan('GET', '/k/wrongsecretwrongsecret1', undefined, {}, KP)).st === 404 &&
            (await lan('GET', '/k/' + KS, undefined, { Host: 'evil.example:' + KP }, KP)).st === 404 && (await lan('GET', '/k/' + KS + '/x', undefined, {}, KP)).st === 404 && (await lan('GET', '/health', undefined, {}, KP)).st === 404 &&
            (await lan('POST', '/k/' + KS + '/add', { k: 'kar1', id: 'dQw4w9WgXcQ' }, { Origin: 'http://evil.example' }, KP)).st === 403 &&
            (await lan('POST', '/k/' + KS + '/add', JSON.stringify({ k: 'kar1', id: 'dQw4w9WgXcQ', n: 'x'.repeat(600) }), {}, KP)).st === 413);
        r = await lan('POST', '/k/' + KS + '/add', { k: 'kar1', id: 'dQw4w9WgXcQ', n: 'Гость' }, {}, KP);
        const bad = await lan('POST', '/k/' + KS + '/add', { k: 'kar1', id: 'short' }, {}, KP), pl = await ask('GET', '/kar/poll?after=0&gen=' + G);
        t(what + ': песня гостя принята и пришла в /kar/poll; плохая — 400', r.st === 200 && r.j.ok && bad.st === 400 && pl.j.open === true && pl.j.items.length === 1 && pl.j.items[0].m.id === 'dQw4w9WgXcQ' && pl.j.items[0].m.n === 'Гость' && pl.j.seq === 1);
        r = await ask('POST', '/quiz/start', { secret: QS });
        const QP = r.j && r.j.port, QG = r.j && r.j.gen;
        t(what + ': /quiz/start — порт из своего списка, номер открытия, часы службы', r.st === 200 && quizCfg.ports.indexOf(QP) >= 0 && /^[0-9a-f]{12}$/.test(QG) && typeof r.j.now === 'number');
        const qpage = await lan('GET', '/q/' + QS, undefined, {}, QP);
        t(what + ': страница телефона викторины — запросы только к себе', qpage.st === 200 && /connect-src 'self'(;| *$)/.test(qpage.h['content-security-policy'] || '') && /default-src 'none'/.test(qpage.h['content-security-policy']));
        const j1 = await lan('POST', '/q/' + QS + '/join', { n: 'Мадина', c: 2, kid: false }, {}, QP), j2 = await lan('POST', '/q/' + QS + '/join', { n: 'Мадина' }, {}, QP);
        t(what + ': вход игроков — номер, токен, цвет; одинаковое имя — «2»; плохое имя — 400', j1.st === 200 && /^[0-9a-f]{8}$/.test(j1.j.pid) && /^[0-9a-f]{16}$/.test(j1.j.tok) && j1.j.c === 2 && j2.j.n === 'Мадина 2' &&
            (await lan('POST', '/q/' + QS + '/join', { n: 5 }, {}, QP)).st === 400);
        const after = (await ask('GET', '/quiz/poll?after=0&gen=' + QG)).j.seq;
        r = await ask('POST', '/quiz/state', { secret: QS, seq: 1, st: { ph: 'q', n: 1 }, ask: { n: 1, go: 0, T: 5000, q: 'Сколько?', a: ['1', '2', '3', '4'], after } });
        await sleep(60);
        const st = await lan('GET', '/q/' + QS + '/st?v=0&pid=' + j1.j.pid, undefined, {}, QP);
        const a1 = await lan('POST', '/q/' + QS + '/ans', { pid: j1.j.pid, tok: j1.j.tok, q: 1, a: 2, ms: 300 }, {}, QP), a2 = await lan('POST', '/q/' + QS + '/ans', { pid: j1.j.pid, tok: j1.j.tok, q: 1, a: 1, ms: 300 }, {}, QP);
        const a3 = await lan('POST', '/q/' + QS + '/ans', { pid: j2.j.pid, tok: '0'.repeat(16), q: 1, a: 1, ms: 300 }, {}, QP);
        const qp = await ask('GET', '/quiz/poll?after=' + after + '&gen=' + QG);
        t(what + ': вопрос открыт телефонам, ответ принят один раз (второй — 409), чужой токен — 403, ответ пришёл ТВ', r.st === 200 && r.j.open > 0 && st.j.st.q === 'Сколько?' && st.j.me === true &&
            a1.st === 200 && typeof a1.j.t === 'number' && a2.st === 409 && a3.st === 403 && qp.j.items.length === 1 && qp.j.items[0].m.e === 'ans' && qp.j.items[0].m.a === 2);
        t(what + ': /quiz/state с чужим секретом — 403; /quiz/stop и /kar/stop своим секретом закрывают', (await ask('POST', '/quiz/state', { secret: 'x'.repeat(20), st: {} })).st === 403 &&
            (await ask('POST', '/quiz/stop', { secret: QS })).j.closed === true && (await ask('POST', '/kar/stop', { secret: KS })).j.closed === true && !T.kar().open && !T.quiz().open &&
            (await lan('GET', '/k/' + KS, undefined, {}, KP)).st === 0);
    };

    /* ---- 1. ключ не задан (заглушка): только модуль из пакета, в сеть не ходим ---- */
    await start();
    let r = await ask('GET', '/health');
    t('заглушка ключа: /health — v 8 (старой странице хватает v >= 7), ядро 8, модуль из пакета', r.st === 200 && r.j.v === 8 && r.j.core === 8 && r.j.mod.src === 'pkg' && r.j.mod.ver === 'pkg' && r.j.mod.v === 8 && r.j.mod.key === false);
    t('/health без ключа доступа — как раньше: ok, v, store, auth и ничего о модуле', (h => h.st === 200 && h.j.v === 8 && h.j.auth === false && !('mod' in h.j) && !('core' in h.j) && !('node' in h.j))(await ask('GET', '/health', undefined, { 'X-Lampa-Key': '' })));
    mkSet('2.5.1', modV('a'));
    gh.man = { version: '2.5.1', files: ['loader.js'], svc: mkSet('2.5.1', modV('a')) };
    r = await check('2.5.1');
    t('заглушка ключа: /mod/check — обновлений нет (nokey), запросов к GitHub — ноль, модуль из пакета', r.st === 200 && r.j.ok && r.j.mod.last === 'nokey' && r.j.mod.src === 'pkg' && gh.hits.length === 0 && (await ask('GET', '/hello')).st === 404);
    t('/mod/check и /mod без ключа доступа — 401', (await ask('POST', '/mod/check', { v: '2.5.1' }, { 'X-Lampa-Key': '' })).st === 401 && (await ask('GET', '/mod', undefined, { 'X-Lampa-Key': '' })).st === 401);
    await parity('модуль из пакета');
    await stop();

    const KEYB = pubB64(KEY);
    /* ---- 1а. на ТВ нет vm: модуль из пакета работает всё равно, обновлений нет ---- */
    await start({ modKey: KEYB, noVm: true });
    gh.hits = [];
    r = await check('2.5.1');
    t('нет vm: караоке и викторина из пакета работают (/health.v = 8), обновления не принимаются, в сеть не ходим', r.st === 200 && r.j.v === 8 && r.j.mod.src === 'pkg' && r.j.mod.key === false && gh.hits.length === 0 &&
        (k => k.st === 200 && k.j.ok && karCfg.ports.indexOf(k.j.port) >= 0)(await ask('POST', '/kar/start', { secret: 'karsecretabcdefghjkmnpq2' })) &&
        (await ask('POST', '/kar/stop', { secret: 'karsecretabcdefghjkmnpq2' })).j.closed === true);
    await stop();
    /* ---- 1б. слабый открытый ключ в ядре — как будто ключа нет ---- */
    for (const wk of [Z32, ID32]) {
        await start({ modKey: wk.toString('base64') });
        const d = mkSet('2.5.1', modV('подделка'));
        d.sig = Buffer.concat([ID32, Buffer.alloc(32)]).toString('base64');                 // R — единица, S = 0: «подпись» под ключом малого порядка
        gh.man = { version: '2.5.1', files: ['loader.js'], svc: d };
        gh.hits = [];
        r = await check('2.5.1');
        t('слабый ключ в ядре (' + wk.toString('hex').slice(0, 4) + '…): обновления выключены — поддельный набор не принят', r.j.mod.key === false && r.j.mod.last === 'nokey' && r.j.mod.src === 'pkg' && gh.hits.length === 0 && (await ask('GET', '/hello')).st === 404);
        await stop();
    }
    /* ---- 1в. версия пакета не вписана ('dev') — обновления не принимаем ---- */
    await start({ modKey: KEYB, pkgVer: 'dev' });
    gh.man = { version: '2.5.1', files: ['loader.js'], svc: mkSet('2.5.1', modV('a')) };
    gh.hits = [];
    r = await check('2.5.1');
    t('версия пакета неизвестна (dev): порога «не старее пакета» нет — обновления не принимаются', r.j.mod.last === 'nopkgver' && r.j.mod.src === 'pkg' && gh.hits.length === 0);
    await stop();

    /* ---- 2. ключ есть: подписанный набор заменяет модуль без перезапуска ---- */
    await start({ modKey: KEYB });
    t('ключ есть, обновлений ещё не было — модуль из пакета, /hello нет', T.mod().src === 'pkg' && T.mod().key === true && (await ask('GET', '/hello')).st === 404);
    // пределы от модуля — в рамках ядра
    {
        const R = T.lanLimits('zzz', { ports: [80, 8902, 22, 8905, 9000], host: '10.0.0.1', conns: 5000, body: 1e9, bodyT: 1e9, sockT: 1e9, badMin: 1e6, my: 7 });
        t('ядро режет пределы модуля: порты — только 8902..8905, адрес — свой, соединения, тело, тишина, неверные секреты — не больше своих',
            R('ports').join() === '8902,8905' && R('host') === '0.0.0.0' && R('conns') === 64 && R('body') === 4096 && R('bodyT') === 30000 && R('sockT') === 60000 && R('badMin') === 30 && R('my') === 7);
    }
    const quizNew = Buffer.from(rd('quiz.html').toString('utf8') + '\n<!-- набор 2.5.1 -->\n', 'utf8');
    gh.man = { version: '2.5.0', files: ['loader.js'], next: { version: '2.5.1', files: ['loader.js'], pct: 0, svc: mkSet('2.5.1', modV('a'), { files: { 'quiz.html': quizNew } }) } };
    gh.hits = [];
    r = await check('2.5.1');
    t('подписанный набор версии страницы (next) принят: модуль 2.5.1, уровень 9 — без перезапуска службы', r.st === 200 && r.j.pending === false && r.j.mod.src === 'upd' && r.j.mod.ver === '2.5.1' && r.j.v === 9 && r.j.mod.last === 'on');
    r = await ask('GET', '/hello');
    t('адреса службы сменились на ходу: новый /hello отвечает; /health.v = 9', r.st === 200 && r.j.hello === 'a' && (await ask('GET', '/health')).j.v === 9);
    t('модуль не может перехватить адреса ядра (/secret, /health, /mod/check, /tg)', (await ask('POST', '/secret', { name: 'zzz', value: '1' })).st === 400 && !(await ask('GET', '/health')).j.stolen &&
        !(await check('2.5.1')).j.stolen && (await ask('POST', '/tg/setWebhook', '')).st === 403);
    t('набор лежит в папке данных: файлы и desc.json с подписью', fs.existsSync(path.join(dir, 'svcmod', '2.5.1', 'svcmod.js')) && fs.existsSync(path.join(dir, 'svcmod', '2.5.1', 'quiz.html')) &&
        JSON.parse(fs.readFileSync(path.join(dir, 'svcmod', '2.5.1', 'desc.json'), 'utf8')).sig === gh.man.next.svc.sig && !fs.readdirSync(path.join(dir, 'svcmod', '2.5.1')).some(n => /\.tmp$/.test(n)));
    t('состояние: текущая и самая новая принятая — 2.5.1', T.modState().cur === '2.5.1' && T.modState().high === '2.5.1');
    await parity('обновлённый модуль');
    {
        const QS = 'quizsecret9bcdefghjkmnp9';
        const q = await ask('POST', '/quiz/start', { secret: QS }), pg = await lan('GET', '/q/' + QS, undefined, {}, q.j.port);
        t('страница телефона — из того же подписанного набора (не из пакета), CSP посчитан по ней', pg.st === 200 && pg.s === quizNew.toString('utf8') && /script-src 'sha256-/.test(pg.h['content-security-policy']));

        /* ---- 3. посреди игры модуль не меняем ---- */
        gh.man = { version: '2.5.2', files: ['loader.js'], svc: mkSet('2.5.2', modV('b')) };
        r = await check('2.5.2');
        t('идёт игра — новый набор ждёт (wait), работает прежний модуль, игра цела', r.j.mod.ver === '2.5.1' && r.j.mod.wait === '2.5.2' && r.j.mod.last === 'wait' && T.quiz().open && (await ask('GET', '/hello')).j.hello === 'a');
        await ask('POST', '/quiz/stop', { secret: QS });
        t('игра кончилась — модуль сменился сам', await until(() => T.mod().ver === '2.5.2', 3000) && (await ask('GET', '/hello')).j.hello === 'b' && T.mod().wait === '');
    }
    t('после okAfter набор — «последний рабочий», счётчик запусков обнулён', await until(() => T.modState().good === '2.5.2' && !T.modState().tries['2.5.2'], 3000));
    t('старый набор с диска убран, остался текущий', !fs.existsSync(path.join(dir, 'svcmod', '2.5.1')) && fs.existsSync(path.join(dir, 'svcmod', '2.5.2', 'desc.json')));

    /* ---- 4. подпись и хеш ---- */
    const ver = () => T.mod().ver;
    const still = async (v, tag) => ver() === v && (await ask('GET', '/hello')).j.hello === tag;
    gh.man = { version: '2.5.3', files: ['loader.js'], svc: mkSet('2.5.3', modV('чужой'), { key: KEY2 }) };
    r = await check('2.5.3');
    t('подпись чужим ключом — набор не берём (sig), ни один файл не качаем, работает прежний', r.j.mod.last === 'sig' && await still('2.5.2', 'b') && !gh.hits.some(u => /^\/f/.test(u) && /2\.5\.3/.test(u)));
    {
        const d = mkSet('2.5.3', modV('x'));
        const forged = Object.assign({}, d, { files: Object.assign({}, d.files, { 'svcmod.js': sha(Buffer.from(modV('злой'))) }) });
        gh.sets['2.5.3']['svcmod.js'] = Buffer.from(modV('злой'));
        gh.man = { version: '2.5.3', files: ['loader.js'], svc: forged };
        r = await check('2.5.3');
        t('хеш в version.json подменён вместе с файлом (подпись от прежнего описания) — не берём: одного sha256 мало', r.j.mod.last === 'sig' && await still('2.5.2', 'b'));
        gh.man = { version: '2.5.3', files: ['loader.js'], svc: Object.assign({}, d, { ver: '2.5.9' }) };
        r = await check('2.5.9');
        t('та же подпись с другой версией набора — не берём (версия подписана)', r.j.mod.last === 'sig' && await still('2.5.2', 'b'));
        const noSig = Object.assign({}, d); delete noSig.sig;
        gh.man = { version: '2.5.3', files: ['loader.js'], svc: noSig };
        r = await check('2.5.3');
        t('набор без подписи — как будто его нет (noentry)', r.j.mod.last === 'noentry' && await still('2.5.2', 'b'));
        gh.man = { version: '2.5.3', files: ['loader.js'] };
        r = await check('2.5.3');
        t('в version.json нет "svc" (выпуск без модуля службы) — работает прежний модуль, не пакет', r.j.mod.last === 'noentry' && await still('2.5.2', 'b'));
    }
    gh.man = { version: '2.5.3', files: ['loader.js'], svc: mkSet('2.5.3', modV('c')) };
    gh.spoil.all = true;
    r = await check('2.5.3');
    t('подпись верна, а файл на всех зеркалах другой (sha256 не сошёлся) — не берём (download)', r.j.mod.last === 'download' && await still('2.5.2', 'b') && !fs.existsSync(path.join(dir, 'svcmod', '2.5.3')));
    gh.spoil = { first: 'html' };
    gh.hits = [];
    r = await check('2.5.3');
    t('первое зеркало отдало не тот файл (страница ошибки CDN) — взяли со следующего', r.j.mod.last === 'on' && await still('2.5.3', 'c') && gh.hits.some(u => /^\/f1\//.test(u)) && gh.hits.some(u => /^\/f2\//.test(u)));
    gh.spoil = {};
    await until(() => T.modState().good === '2.5.3', 3000);

    /* ---- 5. не старее ---- */
    gh.man = { version: '2.5.1', files: ['loader.js'], svc: mkSet('2.5.1', modV('a')) };
    r = await check('2.5.1');
    t('старый подписанный набор (2.5.1 после 2.5.3) — отказ (refused): назад не откатываемся', r.j.mod.last === 'refused' && await still('2.5.3', 'c') && T.modState().high === '2.5.3');
    gh.man = { version: '1.9.0', files: ['loader.js'], svc: mkSet('1.9.0', modV('старый')) };
    r = await check('2.5.4');
    t('набор не новее пакета (1.9.0 при пакете 2.0.0) — отказ', r.j.mod.last === 'refused' && await still('2.5.3', 'c'));
    gh.man = { version: '2.6.0', files: ['loader.js'], svc: mkSet('2.6.0', modV('будущий')) };
    r = await check('2.5.3');
    t('в version.json версия новее, чем у страницы, — её модуль не берём (выкатку решает страница)', r.j.mod.last === 'noentry' && await still('2.5.3', 'c'));
    gh.man = { version: '2.5.3', files: ['loader.js'], svc: mkSet('2.5.3', modV('c')), next: { version: '2.6.0', files: ['loader.js'], pct: 10, svc: mkSet('2.6.0', modV('будущий')) } };
    r = await check('2.5.3');
    t('страница на проверенной версии, next не для неё — модуль остаётся её версии (same)', r.j.mod.last === 'same' && await still('2.5.3', 'c'));

    /* ---- 6. испорченный модуль: подписан, но не загружается ---- */
    gh.man = { version: '2.5.4', files: ['loader.js'], svc: mkSet('2.5.4', 'var x = ;;; это не код') };
    r = await check('2.5.4');
    t('подписанный, но негодный модуль (ошибка в коде) — плохой: работает прежний, версия помечена', r.j.mod.last === 'fail' && await still('2.5.3', 'c') && !!T.modState().bad['2.5.4'] && T.modState().cur === '2.5.3');
    gh.man = { version: '2.5.5', files: ['loader.js'], svc: mkSet('2.5.5', modSrc.replace('exports.api = 1;', 'exports.api = 2;')) };
    r = await check('2.5.5');
    t('модуль под другой уровень api (в самом файле) — не запускаем, работает прежний', r.j.mod.last === 'fail' && await still('2.5.3', 'c') && !!T.modState().bad['2.5.5']);
    gh.man = { version: '2.5.6', files: ['loader.js'], svc: mkSet('2.5.6', modV('api2'), { api: 2 }) };
    r = await check('2.5.6');
    t('набор под другой уровень api (в описании) — не качаем', r.j.mod.last === 'api' && await still('2.5.3', 'c'));
    gh.man = { version: '2.5.6', files: ['loader.js'], svc: mkSet('2.5.6', modV('тихий') + "\napi.setInterval(function () { throw new Error('тик'); }, 20);\n") };
    r = await check('2.5.6');
    t('модуль, падающий в своём таймере: 5 сбоев — откат на последний рабочий (2.5.3), версия плохая', r.j.mod.last === 'on' && await until(() => ver() === '2.5.3', 4000) && !!T.modState().bad['2.5.6'] && (await ask('GET', '/hello')).j.hello === 'c');
    gh.man = { version: '2.5.7', files: ['loader.js'], svc: mkSet('2.5.7', modV('d')) };
    r = await check('2.5.7');
    t('набор 2.5.7 принят (для проверки сбоев в запросах)', r.j.mod.last === 'on' && await still('2.5.7', 'd'));
    for (let i = 0; i < 5; i++) r = await ask('GET', '/boom');
    t('модуль падает в обработчике запроса: ответ 500, после 5 сбоев — откат на последний рабочий; плохую версию больше не берём', r.st === 500 && ver() === '2.5.3' && !!T.modState().bad['2.5.7'] &&
        (await check('2.5.7')).j.mod.last === 'refused' && ver() === '2.5.3');
    t('«плохая» из-за ошибки в коде — на 3 дня (не навсегда)', (x => x > 2 * 86400000 && x <= 3 * 86400000 + 5000)(T.modState().bad['2.5.4'] - Date.now()));
    {
        gh.man = { version: '2.5.8', files: ['loader.js'], svc: mkSet('2.5.8', 'for (;;) {}\n' + modV('вис')) };
        const t0 = Date.now();
        r = await check('2.5.8');
        t('подписанный модуль с вечным циклом при загрузке — прерван по времени: плохой, служба жива, работает прежний', r.st === 200 && r.j.mod.last === 'fail' && Date.now() - t0 < 3500 && !!T.modState().bad['2.5.8'] && await still('2.5.3', 'c'));
        t('не уложился во время загрузки (ТВ мог быть просто занят) — плохой на 6 часов, не на 3 дня', (x => x > 5 * 3600000 && x <= 6 * 3600000 + 5000)(T.modState().bad['2.5.8'] - Date.now()));
    }
    await parity('после отката');

    /* ---- 7. остановка (hold) и выключатель ---- */
    gh.man = { version: '2.5.3', files: ['loader.js'], svc: mkSet('2.5.3', modV('c')), hold: ['2.5.3'] };
    r = await check('2.5.3');
    t('версия остановлена (hold) — уходим на модуль из пакета, набор больше не берём', r.j.mod.src === 'pkg' && r.j.v === 8 && (await ask('GET', '/hello')).st === 404 && (await check('2.5.3')).j.mod.src === 'pkg');
    gh.man = { version: '2.5.3', files: ['loader.js'], svc: mkSet('2.5.3', modV('c')) };
    r = await check('2.5.3');
    t('остановку сняли на GitHub — набор снова берём', r.j.mod.ver === '2.5.3' && (await ask('GET', '/hello')).j.hello === 'c');
    {
        // запрос к модулю ждёт тело, а модуль в это время сменили — ответить, а не молчать
        let got = null;
        const rq = http.request({ host: '127.0.0.1', port: P0, path: '/slow', method: 'POST', agent: false, headers: { 'X-Lampa-Key': T.key(), 'Content-Length': 2 } }, x => { got = x.statusCode; x.resume(); });
        rq.on('error', () => { got = -1; });
        rq.write('{');
        await sleep(80);
        gh.hits = [];
        r = await check('2.5.3', { off: true });
        rq.end('}');
        t('модуль сменили, пока его запрос ждал тело, — запрос получил 503, а не повис', await until(() => got !== null, 3000) && got === 503);
    }
    t('выключатель (bs_svc_mod = false → off): сразу модуль из пакета, в сеть не ходим', r.j.mod.src === 'pkg' && r.j.mod.off === true && r.j.mod.last === 'off' && gh.hits.length === 0 && (await ask('GET', '/hello')).st === 404);
    await stop();
    await start({ modKey: KEYB });
    t('выключатель помнится после перезапуска службы: набор на диске есть, а работает пакет', T.mod().src === 'pkg' && T.mod().off === true && fs.existsSync(path.join(dir, 'svcmod', '2.5.3', 'desc.json')));
    r = await check('2.5.3');
    t('выключатель сняли — набор снова работает', r.j.mod.ver === '2.5.3' && r.j.mod.off === false);
    r = await check('', { pkg: true });
    t('страница работает из пакета (pkg) — и модуль из пакета', r.j.mod.src === 'pkg' && r.j.mod.last === 'pkg' && T.modState().cur === '');
    r = await check('2.5.3');
    t('страница снова на 2.5.3 — модуль 2.5.3 (с диска, без загрузки файлов)', r.j.mod.ver === '2.5.3');

    /* ---- 8. перезапуск службы без сети; диску не верим ---- */
    await until(() => T.modState().good === '2.5.3' && !T.modState().tries['2.5.3'], 3000);
    await stop();
    const OFFLINE = { tg: GH + '/', ntfy: GH + '/ntfy/', modManifests: [], modFiles: [] };
    gh.man = null; gh.hits = [];
    await start({ modKey: KEYB, up: OFFLINE });
    t('запуск службы (on-boot, страницы ещё нет): модуль из пакета — набор с диска не запускаем, пока страница не сказала про выключатель и hold',
        T.mod().src === 'pkg' && T.modState().cur === '2.5.3' && !T.modState().tries['2.5.3'] && (await ask('GET', '/hello')).st === 404);
    {
        const KS = 'karsecretbusy2cdefghjkmn';
        await ask('POST', '/kar/start', { secret: KS });
        r = await check('2.5.3');
        t('на модуле из пакета уже идёт караоке — набор с диска посреди него не включаем', r.j.mod.src === 'pkg' && T.kar().open === true && !T.modState().tries['2.5.3']);
        await ask('POST', '/kar/stop', { secret: KS });
        t('караоке кончилось — набор с диска включился сам (без новой сверки)', await until(() => T.mod().ver === '2.5.3', 3000));
    }
    r = await check('2.5.3');
    t('страница сверилась, GitHub недоступен — работает подписанный набор с диска (без сети)', r.j.mod.ver === '2.5.3' && r.j.mod.src === 'upd' && r.j.mod.last === 'nomanifest' && gh.hits.length === 0 && (await ask('GET', '/hello')).j.hello === 'c');
    await until(() => T.modState().good === '2.5.3' && !T.modState().tries['2.5.3'], 3000);
    await stop();
    await start({ modKey: KEYB, up: OFFLINE });
    r = await check('2.5.3', { off: true });
    t('после перезапуска первой пришла просьба «выключить» — набор с диска не запускался ни разу', r.j.mod.src === 'pkg' && !T.modState().tries['2.5.3'] && (await ask('GET', '/hello')).st === 404);
    await check('2.5.3');
    await until(() => T.modState().good === '2.5.3' && !T.modState().tries['2.5.3'], 3000);
    await stop();
    await start({ modKey: KEYB });
    gh.man = { version: '2.5.3', files: ['loader.js'], svc: mkSet('2.5.3', modV('c')), hold: ['2.5.3'] };
    r = await check('2.5.3');
    t('после перезапуска версию остановили (hold) — набор с диска не запускался ни разу', r.j.mod.src === 'pkg' && !T.modState().tries['2.5.3'] && (await ask('GET', '/hello')).st === 404);
    gh.man = { version: '2.5.3', files: ['loader.js'], svc: mkSet('2.5.3', modV('c')) };
    r = await check('2.5.3');
    await until(() => T.modState().good === '2.5.3' && !T.modState().tries['2.5.3'], 3000);
    await stop();
    await start({ modKey: KEYB2() });
    r = await check('2.5.3');
    t('в ядре другой открытый ключ (другой пакет) — ни набор с GitHub, ни набор с диска не приняты: модуль из пакета', r.j.mod.src === 'pkg' && r.j.mod.last === 'sig');
    await stop();
    await start({ modKey: KEYB, pkgVer: '2.5.3' });
    t('поставили пакет не старее набора (2.5.3) — работает модуль из пакета, набор с диска убран', T.mod().src === 'pkg' && !fs.existsSync(path.join(dir, 'svcmod', '2.5.3')));
    await stop();
    // заново: чистая папка, набор 2.7.0
    const fresh = async (code, o) => {
        dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lampa-svcmod-'));
        await start(Object.assign({ modKey: KEYB }, o || {}));
        gh.man = { version: '2.7.0', files: ['loader.js'], svc: mkSet('2.7.0', code) };
        const x = await check('2.7.0');
        return x.j.mod.ver === '2.7.0';
    };
    t('чистый ТВ: набор 2.7.0 принят', await fresh(modV('e')));
    await until(() => T.modState().good === '2.7.0', 3000);
    await stop();
    const setDir = () => path.join(dir, 'svcmod', '2.7.0');
    fs.appendFileSync(path.join(setDir(), 'svcmod.js'), '\n// дописано плагином со страницы\n');
    gh.man = null;
    await start({ modKey: KEYB });
    r = await check('2.7.0');
    t('файл модуля на диске изменён (папку данных видит и страница) — sha256 не сошёлся: модуль из пакета', r.j.mod.src === 'pkg' && T.modState().cur === '');
    await stop();
    {
        // плагин со страницы кладёт свой модуль и «описание» со своей подписью
        const evil = Buffer.from(modV('злой'), 'utf8'), d = { ver: '2.9.9', api: 1, files: { 'svcmod.js': sha(evil) } };
        d.sig = crypto.sign(null, Buffer.from(descMsg(d), 'utf8'), KEY2.privateKey).toString('base64');
        fs.mkdirSync(path.join(dir, 'svcmod', '2.9.9'), { recursive: true });
        fs.writeFileSync(path.join(dir, 'svcmod', '2.9.9', 'svcmod.js'), evil);
        fs.writeFileSync(path.join(dir, 'svcmod', '2.9.9', 'desc.json'), JSON.stringify(d));
        fs.writeFileSync(path.join(dir, 'svcmod.json'), JSON.stringify({ cur: '2.9.9', good: '2.9.9', high: '2.9.9' }));
        await start({ modKey: KEYB });
        r = await check('2.9.9');
        t('подложенный на диск набор с чужой подписью — не запускается: модуль из пакета', r.j.mod.src === 'pkg' && (await ask('GET', '/hello')).st === 404);
        await stop();
        fs.writeFileSync(path.join(dir, 'svcmod.json'), '{не json');
        await start({ modKey: KEYB });
        t('файл состояния испорчен — служба работает на модуле из пакета', T.mod().src === 'pkg' && (await ask('GET', '/health')).j.v === 8);
        await stop();
    }

    /* ---- 9. служба падает с новым модулем снова и снова ---- */
    t('чистый ТВ: набор 2.7.0 принят (служба «упадёт» до okAfter)', await fresh(modV('f'), { mod: { okAfter: 600000, gap: 0, swapEvery: 40, reply: 4000 } }));
    t('перед запуском набора счётчик запусков уже на диске', JSON.parse(fs.readFileSync(path.join(dir, 'svcmod.json'), 'utf8')).tries['2.7.0'] === 1);
    const crash = async () => { await stop(); await start({ modKey: KEYB, mod: { okAfter: 600000, gap: 0 } }); await check('2.7.0'); };
    await crash();
    const n2 = T.modState().tries['2.7.0'], v2 = T.mod().ver;
    await crash();
    const n3 = T.modState().tries['2.7.0'], v3 = T.mod().ver;
    await crash();
    t('служба трижды перезапустилась, не проработав с набором и минуты, — на четвёртый раз набор плохой: модуль из пакета', n2 === 2 && v2 === '2.7.0' && n3 === 3 && v3 === '2.7.0' && T.mod().src === 'pkg' && !!T.modState().bad['2.7.0']);
    gh.man = { version: '2.7.0', files: ['loader.js'], svc: mkSet('2.7.0', modV('f')) };
    t('плохой набор не берём и по просьбе страницы; следующий (2.7.1) — берём', (await check('2.7.0')).j.mod.src === 'pkg' &&
        (gh.man = { version: '2.7.1', files: ['loader.js'], svc: mkSet('2.7.1', modV('g')) }) && (await check('2.7.1')).j.mod.ver === '2.7.1');
    t('«плохая» из-за перезапусков службы (их бывает и без вины модуля) — на 6 часов', (x => x > 5 * 3600000 && x <= 6 * 3600000 + 5000)(T.modState().bad['2.7.0'] - Date.now()));
    await stop();
    fs.writeFileSync(path.join(dir, 'svcmod.json'), JSON.stringify({ bad: { '2.7.0': Date.now() - 1000 } }));
    await start({ modKey: KEYB });
    gh.man = { version: '2.7.0', files: ['loader.js'], svc: mkSet('2.7.0', modV('f')) };
    t('срок «плохой» версии вышел — её снова можно взять', (await check('2.7.0')).j.mod.ver === '2.7.0');
    await stop();
    fs.writeFileSync(path.join(dir, 'svcmod.json'), JSON.stringify({ bad: { '2.7.0': Date.now() + 400 * 86400000 } }));
    await start({ modKey: KEYB });
    t('срок «плохой» из файла состояния не длиннее 3 дней (часы ТВ или плагин)', (x => x > 0 && x <= 3 * 86400000 + 5000)(T.modState().bad['2.7.0'] - Date.now()));
    await stop();

    /* ---- 9а. состояние не записывается — набор не запускаем ---- */
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lampa-svcmod-'));
    fs.mkdirSync(path.join(dir, 'svcmod.json'));                                            // на месте файла состояния — папка: запись не удастся
    await start({ modKey: KEYB });
    gh.man = { version: '2.7.1', files: ['loader.js'], svc: mkSet('2.7.1', modV('g')) };
    r = await check('2.7.1');
    t('счётчик запусков не записался на диск — набор не запускаем (иначе падения службы некому считать)', r.j.mod.src === 'pkg' && r.j.mod.last === 'fail' && (await ask('GET', '/hello')).st === 404);
    await stop();

    /* ---- 9б. страница передумала, пока набор качался ---- */
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lampa-svcmod-'));
    await start({ modKey: KEYB });
    gh.man = { version: '2.8.0', files: ['loader.js'], svc: mkSet('2.8.0', modV('h')) };
    gh.delay = 300;
    {
        const p1 = check('2.8.0');
        await sleep(100);
        const p2 = check('', { pkg: true }), a1 = await p1, a2 = await p2;
        await sleep(150);
        t('пока набор качался, страница сказала «работаю из пакета» — набор не запускаем', a2.j.mod.src === 'pkg' && T.mod().src === 'pkg' && a1.j.mod.last === 'stale' && !T.modState().tries['2.8.0']);
        const p3 = check('2.8.0');
        await sleep(100);
        const p4 = check('2.8.0', { off: true });
        await p3; await p4; await sleep(150);
        t('пока набор качался, пришёл выключатель — набор не запускаем', T.mod().src === 'pkg' && T.mod().off === true);
        gh.delay = 0;
        t('страница снова просит 2.8.0 — берём', (await check('2.8.0')).j.mod.ver === '2.8.0');
    }
    await stop();

    /* ---- 10. модуля в пакете нет вовсе ---- */
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lampa-svcmod-'));
    await start({ modFile: path.join(dir, 'нет-такого.js') });
    r = await ask('GET', '/health');
    t('модуль из пакета не загрузился — служба жива: /health.v = 5 (караоке и викторины нет), их адреса — 404', r.st === 200 && r.j.v === 5 && r.j.mod.src === 'none' && (await ask('POST', '/kar/start', { secret: 'karsecretabcdefghjkmnpq2' })).st === 404);
    await stop();

    /* ---- страница (bstg.js): старая служба и выключатель ---- */
    const tg = fs.readFileSync(path.join(SRC, 'bstg.js'), 'utf8');
    t('страница: /mod/check — только службе с ядром v8+ (старые v1–v7 не спрашиваем), версия — BS_REMOTE_VERSION, выключатель — bs_svc_mod',
        /if \(svc\.modBusy \|\| svc\.modSynced \|\| svc\.modT \|\| \(svc\.core \| 0\) < MOD_CORE_V\) return;/.test(tg) && !/modNext/.test(tg) && /var MOD_CORE_V = 8[,;]/.test(tg) && /window\.BS_REMOTE_VERSION/.test(tg) && /off: lsGet\('bs_svc_mod'\) === 'false'/.test(tg));
    t('страница: набор не скачался или GitHub не ответил — спросить службу позже (не «сверено»), не больше нескольких раз',
        /MOD_RETRY = \[[\d, ]+\]/.test(tg) && /\/\^\(download\|nomanifest\)\$\/\.test/.test(tg) && /svc\.modTry/.test(tg));
    t('страница: служба ещё качает набор (pending) — не «сверено»: спросить снова через 20 с и решать по тому ответу',
        /if \(j\.pending && \(svc\.modPendN \| 0\) < 15\) \{ svc\.modPendN = \(svc\.modPendN \| 0\) \+ 1; return modLater\(20000\); \}/.test(tg) && /function modLater\(ms\)/.test(tg));
    t('страница: модуль службы не в списке модулей страницы (update.js LOCAL, version.json files)', !/svcmod|ed25519|service\//.test(fs.readFileSync(path.join(SRC, 'update.js'), 'utf8').match(/var LOCAL = \[[^\]]*\]/)[0]) &&
        (m => !JSON.stringify([m.files, m.next && m.next.files]).match(/svcmod|ed25519|service\//))(JSON.parse(fs.readFileSync(path.join(ROOT, 'version.json'), 'utf8'))));

    /* ---- инструменты выпуска: описание набора и запись в version.json ---- */
    {
        const run = (cmd, args) => cp.spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8' });
        const d = run(process.execPath, ['tools/svc_sign.mjs', '--desc', '9.9.9']);
        let j = null; try { j = JSON.parse(d.stdout); } catch (e) {}
        t('tools/svc_sign.mjs --desc: описание набора из src/service — те же имена и sha256, что считает служба; ключ не нужен',
            d.status === 0 && !!j && j.ver === '9.9.9' && j.api === 1 && Object.keys(j.files).sort().join() === 'kar.html,quiz.html,svcmod.js' &&
            ['kar.html', 'quiz.html', 'svcmod.js'].every(n => j.files[n] === sha(fs.readFileSync(path.join(SRC, 'service', n)))) && !('sig' in j));
        const s = run(process.execPath, ['tools/svc_sign.mjs', '--sign', '9.9.9']);
        t('tools/svc_sign.mjs --sign при пустом MOD_PUBKEY — понятная остановка, ничего не подписано', s.status !== 0 && /MOD_PUBKEY/.test(s.stderr) && !/"sig"/.test(s.stdout));
        t('tools/svc_sign.mjs: ключ — только из Диспетчера учётных данных «SunicApps/svc-sign»; сам ключ не создаёт и не печатает',
            (x => /SunicApps\/svc-sign/.test(x) && !/generateKeyPair|randomBytes|writeFile/.test(x) && !/console\.log\([^)]*(seed|key\b)/.test(x))(fs.readFileSync(path.join(ROOT, 'tools/svc_sign.mjs'), 'utf8')));
        const kc = k => run(process.execPath, ['tools/svc_sign.mjs', '--keycheck', k]).status;
        t('tools/svc_sign.mjs --keycheck: пустой ключ (обновления выключены) и настоящий — 0; слабый, короткий, мусор — 1',
            kc('') === 0 && kc(pubB64(KEY)) === 0 && kc(Z32.toString('base64')) === 1 && kc(ID32.toString('base64')) === 1 && kc('abc') === 1 && kc(Buffer.alloc(31, 5).toString('base64')) === 1);
        t('выпуск: ключ в ядре и записи "svc" проверяются при сборке (pack.py) и в CI (check.yml)', /svc_tool\('--keycheck'/.test(fs.readFileSync(path.join(ROOT, 'tools/pack.py'), 'utf8')) &&
            /svc_tool\('--verify'/.test(fs.readFileSync(path.join(ROOT, 'tools/pack.py'), 'utf8')) && /node tools\/svc_sign\.mjs --verify/.test(fs.readFileSync(path.join(ROOT, '.github/workflows/check.yml'), 'utf8')));
        const v = run(process.execPath, ['tools/svc_sign.mjs', '--verify']);
        t('tools/svc_sign.mjs --verify: version.json сейчас без "svc" (или записи верны) — код 0', v.status === 0);
        // tools/svc_sign.mjs --verify в чужом клоне: тег версии набора берём у origin, полный клон мелким не делаем
        {
            const git = (cwd, ...a) => cp.spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'core.autocrlf=false', '-c', 'commit.gpgsign=false', '-c', 'protocol.file.allow=always'].concat(a), { cwd, encoding: 'utf8' });
            const base = fs.mkdtempSync(path.join(os.tmpdir(), 'lampa-svcrepo-')), org = path.join(base, 'origin');
            fs.mkdirSync(path.join(org, 'tools'), { recursive: true }); fs.mkdirSync(path.join(org, 'src', 'service'), { recursive: true });
            fs.copyFileSync(path.join(ROOT, 'tools/svc_sign.mjs'), path.join(org, 'tools/svc_sign.mjs'));
            ['ed25519.js', 'kar.html', 'quiz.html'].forEach(n => fs.copyFileSync(path.join(SRC, 'service', n), path.join(org, 'src/service', n)));
            fs.writeFileSync(path.join(org, 'src/service/service.js'), "var MOD_PUBKEY = '" + pubB64(KEY) + "';\n");
            fs.writeFileSync(path.join(org, 'src/service/svcmod.js'), 'exports.v = 8;\nexports.api = 1;\n');
            const d = { ver: '1.0.0', api: 1, files: {} };
            ['kar.html', 'quiz.html', 'svcmod.js'].forEach(n => { d.files[n] = sha(fs.readFileSync(path.join(org, 'src/service', n))); });
            d.sig = crypto.sign(null, Buffer.from(descMsg(d), 'utf8'), KEY.privateKey).toString('base64');
            fs.writeFileSync(path.join(org, 'version.json'), JSON.stringify({ version: '1.0.0', files: [], svc: d }));
            git(org, 'init', '-q'); git(org, 'add', '-A'); git(org, 'commit', '-q', '-m', 'v1'); git(org, 'tag', 'v1.0.0');
            fs.writeFileSync(path.join(org, 'src/service/svcmod.js'), 'exports.v = 8;\nexports.api = 1;\n// правка после тега\n');
            fs.writeFileSync(path.join(org, 'version.json'), JSON.stringify({ version: '1.0.1', files: [], svc: d }));
            git(org, 'add', '-A'); git(org, 'commit', '-q', '-m', 'v1.0.1 без новой подписи'); git(org, 'commit', '-q', '--allow-empty', '-m', 'ещё');
            const url = 'file:///' + org.replace(/\\/g, '/');
            const full = path.join(base, 'full'), shal = path.join(base, 'shallow');
            const c1 = git(base, 'clone', '-q', '--no-tags', url, 'full'), c2 = git(base, 'clone', '-q', '--no-tags', '--depth', '1', url, 'shallow');
            const isShallow = dir2 => git(dir2, 'rev-parse', '--is-shallow-repository').stdout.trim();
            if (c1.status !== 0 || c2.status !== 0 || isShallow(full) !== 'false' || isShallow(shal) !== 'true') console.log('ПРОПУСК: git не смог сделать пробные клоны — проверка --verify по тегу origin не выполнена');
            else {
                const v1 = cp.spawnSync(process.execPath, [path.join(full, 'tools/svc_sign.mjs'), '--verify'], { cwd: full, encoding: 'utf8' });
                t('--verify в полном клоне без тега: тег взят у origin, запись сошлась, клон остался ПОЛНЫМ (не мелким)', v1.status === 0 && /тег v1\.0\.0/.test(v1.stdout) && isShallow(full) === 'false' &&
                    git(full, 'rev-list', '--count', 'HEAD').stdout.trim() === '3');
                const v2 = cp.spawnSync(process.execPath, [path.join(shal, 'tools/svc_sign.mjs'), '--verify'], { cwd: shal, encoding: 'utf8' });
                t('--verify в мелком клоне (CI): тег взят у origin, запись сошлась', v2.status === 0 && /тег v1\.0\.0/.test(v2.stdout) && isShallow(shal) === 'true');
                const py2 = ['python', 'python3'].find(c => { try { return cp.spawnSync(c, ['--version']).status === 0; } catch (e) { return false; } });
                if (py2) {
                    const code = ['import sys, json, os', "sys.path.insert(0, 'tools')", 'import pack', 'out = {}', 'pack.ROOT = sys.argv[1]',
                        "out['remote'] = pack.svc_tagged('1.0.0')", "out['none'] = pack.svc_tagged('9.9.9')",
                        "vj = os.path.join(pack.ROOT, 'version.json'); old = open(vj, 'rb').read()", "open(vj, 'w').write('NEW')",
                        "class R:\n    returncode = 1\n    stdout = 'НЕТ'\n    stderr = ''", 'pack.svc_tool = lambda *a: R()',
                        "try:\n    pack.svc_verify(old); out['verify'] = 'ok'\nexcept SystemExit:\n    out['verify'] = 'die'",
                        "out['restored'] = open(vj, 'rb').read() == old", 'sys.stderr.write(json.dumps(out))'].join('\n');
                    const pr = run(py2, ['-c', code, full]);
                    let o = null; try { o = JSON.parse(pr.stderr.slice(pr.stderr.lastIndexOf('{"remote"'))); } catch (e) {}
                    t('pack.py svc_tagged: тег есть только у origin — считается; нет нигде — нет', !!o && o.remote === true && o.none === false);
                    t('pack.py: запись "svc" не прошла проверку — остановка, version.json возвращён прежним', !!o && o.verify === 'die' && o.restored === true);
                }
            }
        }
        // pack.py: запись "svc" для выпуска
        const py = ['python', 'python3'].find(c => { try { return cp.spawnSync(c, ['--version']).status === 0; } catch (e) { return false; } });
        if (!py) console.log('ПРОПУСК: Python не найден — проверки pack.py / rollout.py (svc) не выполнены');
        else {
            const code = [
                'import sys, json, os', "sys.path.insert(0, 'tools')", 'import pack, rollout',
                "svc = {'ver': '2.5.0', 'api': 1, 'files': {'svcmod.js': 'aa'}, 'sig': 'S'}",
                'out = {}',
                "out['same_next'] = pack.svc_entry('2.5.1', {'version': '2.5.0', 'next': {'version': '2.5.1', 'svc': svc}})",
                "out['same_top'] = pack.svc_entry('2.5.0', {'version': '2.5.0', 'svc': svc})",
                "out['same_none'] = pack.svc_entry('2.5.0', {'version': '2.5.0'})",
                "out['nokey_new'] = pack.svc_entry('2.5.2', {'version': '2.5.0'})",
                "out['nokey_prev'] = pack.svc_entry('2.5.2', {'version': '2.5.0', 'svc': svc})",
                "out['pub'] = pack.svc_pubkey()",
                // --force для версии, у которой уже есть тег: файлы те же — запись прежняя; другие — остановка (ТВ уже взяли подписанный набор этой версии)
                "sys.argv.append('--force')", "pack.svc_pubkey = lambda: 'k'", "pack.svc_tagged = lambda v: True",
                "class R:\n    returncode = 0\n    stderr = ''\n    def __init__(self, o): self.stdout = json.dumps(o)",
                "calls = []",
                "pack.svc_tool = lambda *a: (calls.append(a[0]), R({'ver': a[1], 'api': 1, 'files': {'svcmod.js': 'aa'}}))[1]",
                "out['force_same'] = pack.svc_entry('2.5.0', {'version': '2.5.0', 'svc': svc})",
                "pack.svc_tool = lambda *a: (calls.append(a[0]), R({'ver': a[1], 'api': 1, 'files': {'svcmod.js': 'bb'}}))[1]",
                "try:\n    pack.svc_entry('2.5.0', {'version': '2.5.0', 'svc': svc}); out['force_diff'] = 'signed'\nexcept SystemExit:\n    out['force_diff'] = 'die'",
                "out['calls'] = calls", "sys.argv.remove('--force')",
                "m = {'version': '2.5.0', 'files': ['a.js'], 'notes': {'title': 't'}, 'next': {'version': '2.5.1', 'files': ['b.js'], 'notes': {'title': 'n'}, 'pct': 0, 'svc': svc}, 'hold': ['2.4.21'], 'vender_ok': ['3.5.8']}",
                "rollout.PATH = sys.argv[1]",
                "json.dump(m, open(rollout.PATH, 'w', encoding='utf-8'))",
                "rollout.main(['100'])",
                "out['rolled'] = open(rollout.PATH, encoding='utf-8').read()",
                'sys.stderr.write(json.dumps(out))'
            ].join('\n');
            const tmp = path.join(os.tmpdir(), 'svcmod-rollout-' + process.pid + '.json');
            const p = run(py, ['-c', code, tmp]);
            let o = null; try { o = JSON.parse(p.stderr); } catch (e) {}
            try { fs.unlinkSync(tmp); } catch (e) {}
            const svc = { ver: '2.5.0', api: 1, files: { 'svcmod.js': 'aa' }, sig: 'S' }, eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
            t('pack.py: пересборка выпущенной версии запись "svc" не меняет (CI сверяет version.json); ключа в ядре нет — новой записи нет',
                !!o && eq(o.same_next, svc) && eq(o.same_top, svc) && o.same_none === null && o.nokey_new === null && eq(o.nokey_prev, svc) && o.pub === '');
            t('pack.py --force для версии с тегом: файлы службы те же — запись прежняя; изменились — остановка, заново не подписываем',
                !!o && eq(o.force_same, svc) && o.force_diff === 'die' && o.calls.indexOf('--sign') < 0);
            const rolled = o && JSON.parse(o.rolled);
            t('rollout.py 100: запись "svc" переезжает из next в version, стоит сразу после notes; vender_ok — последним', !!rolled && rolled.version === '2.5.1' && eq(rolled.svc, svc) && !rolled.next &&
                Object.keys(rolled).join() === 'version,files,notes,svc,hold,vender_ok');
            const pk = fs.readFileSync(path.join(ROOT, 'tools/pack.py'), 'utf8');
            t('pack.py: версия пакета вписывается в ядро службы при сборке; файлы службы — не в LOCAL', /name == 'service\/service\.js'/.test(pk) && /var PKG_VERSION = '%s';/.test(pk) && /--svc-required/.test(pk));
        }
    }
    ghSrv.close();
    function KEYB2() { return pubB64(KEY2); }
}

main().catch(e => { fail++; console.log('FAIL модуль службы: исключение', e && e.stack); }).then(() => {
    console.log('svc-update: ' + pass + ' passed, ' + fail + ' failed');
    process.exit(fail ? 1 : 0);
});
