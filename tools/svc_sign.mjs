#!/usr/bin/env node
/*
 * Подпись модуля службы Lampa (src/service/svcmod.js и страницы телефонов) — чтобы ТВ обновляли его без переустановки
 * пакета. Что и зачем подписывается — src/service/service.js, раздел «модуль службы».
 *
 *   node tools/svc_sign.mjs --desc 2.5.0     описание набора без подписи: {ver, api, files: {имя: sha256}} (ключ не нужен)
 *   node tools/svc_sign.mjs --sign 2.5.0     то же с подписью "sig" — это и кладётся в version.json ("svc"); зовёт pack.py
 *   node tools/svc_sign.mjs --pub            открытый ключ (base64) — вписать в MOD_PUBKEY в src/service/service.js
 *   node tools/svc_sign.mjs --verify         проверить записи "svc" в version.json: подпись ключом MOD_PUBKEY и sha256
 *                                            файлов по тегу версии набора (тега ещё нет — по рабочей папке)
 *
 * Закрытый ключ читается ТОЛЬКО из Диспетчера учётных данных Windows, запись «SunicApps/svc-sign» (Generic credential;
 * значение — 32 случайных байта в base64, это «seed» Ed25519). Его нет в файлах, он не печатается и не пишется никуда.
 * Записи нет — --sign и --pub останавливаются с понятной ошибкой (код 2). Сам ключ этот скрипт НЕ создаёт.
 *
 * Как создать ключ (делает владелец, один раз; до этого обновления модуля на ТВ просто выключены — работает модуль из
 * пакета):
 *   1. В PowerShell (значение ключа на экран не выводится):
 *        $b = New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b)
 *        cmdkey /generic:SunicApps/svc-sign /user:svc-sign /pass:$([Convert]::ToBase64String($b)) | Out-Null; $b = $null
 *   2. node tools/svc_sign.mjs --pub — вывести открытый ключ и вписать его в MOD_PUBKEY (src/service/service.js).
 *   3. Собрать и поставить .wgt с этим ядром. Копию закрытого ключа хранить отдельно (менеджер паролей): потеряется —
 *      новый ключ дойдёт до ТВ только с новым .wgt, то есть ещё одной переустановкой.
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { spawnSync, execFileSync } from 'node:child_process';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const SVC = path.join(ROOT, 'src', 'service');
const TARGET = 'SunicApps/svc-sign';

function die(msg, code) { process.stderr.write('ОШИБКА: ' + msg + '\n'); process.exit(code || 1); }
function okVer(v) { return /^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(String(v || '')); }
const sha = b => crypto.createHash('sha256').update(b).digest('hex');

/** Файлы набора: модуль и все страницы телефонов из src/service. */
function setNames() {
    return ['svcmod.js'].concat(fs.readdirSync(SVC).filter(n => /^[a-z0-9_-]{1,32}\.html$/.test(n))).sort();
}
function apiLevel(code) {
    const m = /^exports\.api = (\d+);$/m.exec(code);
    if (!m) die('в src/service/svcmod.js нет строки «exports.api = N;»');
    return +m[1];
}
/** Описание набора версии ver. read(имя) -> Buffer. */
function describe(ver, read) {
    const files = {};
    for (const n of setNames()) {
        const b = read(n);
        if (b.includes(13)) die('в ' + n + ' есть CR (\\r): на GitHub файл будет другим — sha256 не сойдётся');
        files[n] = sha(b);
    }
    return { ver, api: apiLevel(read('svcmod.js').toString('utf8')), files };
}
/** Подписываемый текст — тот же, что descMsg в service.js. */
function descMsg(d) {
    let s = 'sunic-svc-mod 1\nver ' + d.ver + '\napi ' + d.api + '\n';
    for (const n of Object.keys(d.files).sort()) s += n + ' ' + d.files[n] + '\n';
    return s;
}
function corePub() {
    const m = /^var MOD_PUBKEY = '([^']*)';$/m.exec(fs.readFileSync(path.join(SVC, 'service.js'), 'utf8'));
    if (!m) die('в src/service/service.js нет строки «var MOD_PUBKEY = \'…\';»');
    return m[1];
}
/** Проверка подписи тем же кодом, что на ТВ (src/service/ed25519.js). */
function tvVerify(msg, sigB64, pubB64) {
    const f = vm.runInNewContext(fs.readFileSync(path.join(SVC, 'ed25519.js'), 'utf8'), {}, { filename: 'ed25519.js' });
    return f(Buffer.from(msg, 'utf8'), Buffer.from(sigB64, 'base64'), Buffer.from(pubB64, 'base64')) === true;
}
/** Закрытый ключ из Диспетчера учётных данных Windows. Нет записи — ошибка с кодом 2. Значение никуда не выводится. */
function privateKey() {
    if (process.platform !== 'win32') die('закрытый ключ лежит в Диспетчере учётных данных Windows («' + TARGET + '») — подпись делается только на ПК владельца', 2);
    const ps = `
$ErrorActionPreference = 'Stop'
Add-Type -Namespace SunicSvc -Name Cred -MemberDefinition @'
[StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
public struct CREDENTIAL {
    public int Flags; public int Type; public string TargetName; public string Comment;
    public System.Runtime.InteropServices.ComTypes.FILETIME LastWritten;
    public int CredentialBlobSize; public IntPtr CredentialBlob; public int Persist;
    public int AttributeCount; public IntPtr Attributes; public string TargetAlias; public string UserName;
}
[DllImport("advapi32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
public static extern bool CredRead(string target, int type, int flags, out IntPtr c);
[DllImport("advapi32.dll")]
public static extern void CredFree(IntPtr c);
'@
$p = [IntPtr]::Zero
if (-not [SunicSvc.Cred]::CredRead('${TARGET}', 1, 0, [ref]$p)) { exit 2 }
try {
    $c = [Runtime.InteropServices.Marshal]::PtrToStructure($p, [type][SunicSvc.Cred+CREDENTIAL])
    [Console]::Out.Write([Runtime.InteropServices.Marshal]::PtrToStringUni($c.CredentialBlob, $c.CredentialBlobSize / 2))
} finally { [SunicSvc.Cred]::CredFree($p) }
`;
    const r = spawnSync('powershell', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(ps, 'utf16le').toString('base64')],
        { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true });
    if (r.error) die('не удалось запустить PowerShell: ' + r.error.message, 2);
    if (r.status === 2 || !r.stdout) die('в Диспетчере учётных данных Windows нет записи «' + TARGET + '» — модуль службы подписать нечем. ' +
        'Ключ создаёт владелец (см. начало tools/svc_sign.mjs, «Как создать ключ»).', 2);
    if (r.status !== 0) die('Диспетчер учётных данных не ответил (код ' + r.status + ')', 2);
    const seed = Buffer.from(r.stdout.trim(), 'base64');
    if (seed.length !== 32 || !/^[A-Za-z0-9+/]{43}=$/.test(r.stdout.trim())) die('запись «' + TARGET + '» — не 32 байта в base64 (длина или вид не тот)', 2);
    // PKCS#8 для Ed25519: заголовок + 32 байта seed
    return crypto.createPrivateKey({ key: Buffer.concat([Buffer.from('302e020100300506032b657004220420', 'hex'), seed]), format: 'der', type: 'pkcs8' });
}
const pubOf = key => crypto.createPublicKey(key).export({ type: 'spki', format: 'der' }).subarray(-32).toString('base64');

function gitShow(ref, file) {
    try { return execFileSync('git', ['show', ref + ':' + file], { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 16 * 1024 * 1024 }); } catch (e) { return null; }
}

const args = process.argv.slice(2), cmd = args[0], ver = args[1];
const fromTree = n => fs.readFileSync(path.join(SVC, n));

if (cmd === '--desc' || cmd === '--sign') {
    if (!okVer(ver)) die('укажите версию: node tools/svc_sign.mjs ' + cmd + ' 2.5.0');
    const d = describe(ver, fromTree);
    if (cmd === '--sign') {
        const want = corePub();
        if (!want) die('MOD_PUBKEY в src/service/service.js пуст — ТВ не примут ни одной подписи. Сначала: node tools/svc_sign.mjs --pub и вписать ключ');
        const key = privateKey();
        if (pubOf(key) !== want) die('ключ в «' + TARGET + '» не тот, что MOD_PUBKEY в src/service/service.js: ТВ такую подпись отвергнут');
        d.sig = crypto.sign(null, Buffer.from(descMsg(d), 'utf8'), key).toString('base64');
        if (!tvVerify(descMsg(d), d.sig, want)) die('подпись не прошла проверку кодом ТВ (src/service/ed25519.js)');
    }
    process.stdout.write(JSON.stringify(d) + '\n');
} else if (cmd === '--pub') {
    process.stdout.write(pubOf(privateKey()) + '\n');
} else if (cmd === '--verify') {
    const m = JSON.parse(fs.readFileSync(path.join(ROOT, 'version.json'), 'utf8')), pub = corePub();
    const list = [['version ' + m.version, m.svc], ['next ' + (m.next && m.next.version), m.next && m.next.svc]].filter(x => x[1]);
    if (!list.length) { console.log('в version.json записей "svc" нет — модуль службы не обновляется (работает модуль из пакета)'); process.exit(0); }
    if (!pub) die('в version.json есть "svc", а MOD_PUBKEY в service.js пуст');
    let bad = 0;
    for (const [what, d] of list) {
        const sigOk = okVer(d.ver) && typeof d.sig === 'string' && tvVerify(descMsg(d), d.sig, pub);
        const tag = 'v' + d.ver, tagged = !!gitShow(tag, 'version.json');
        const diff = Object.keys(d.files || {}).filter(n => { const b = tagged ? gitShow(tag, 'src/service/' + n) : (fs.existsSync(path.join(SVC, n)) ? fromTree(n) : null); return !b || sha(b) !== d.files[n]; });
        const ok = sigOk && !diff.length;
        if (!ok) bad++;
        console.log((ok ? 'OK  ' : 'НЕТ ') + what + ': набор ' + d.ver + ' — подпись ' + (sigOk ? 'верна' : 'НЕ сошлась') + ', файлы (' + (tagged ? 'тег ' + tag : 'рабочая папка') + ') ' +
            (diff.length ? 'НЕ совпали: ' + diff.join(', ') : 'совпали'));
    }
    process.exit(bad ? 1 : 0);
} else {
    die('укажите --desc <версия>, --sign <версия>, --pub или --verify (подробно — в начале файла)');
}
