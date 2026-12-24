<?php
/*
 * Запасное зеркало обновлений: sunic.stream/gh/sunic007/<репо>@<v1.2.3|main>/<путь> — те же адреса, что у jsDelivr.
 * ТВ и Android-плагин идут сюда последними, когда у человека закрыты GitHub и jsDelivr (сервер в Узбекистане их видит).
 * Выпуск Lampa для Samsung, уже скачанный на хостинг (lampa/v/X.Y.Z/), отдаём с диска; остальное — с jsDelivr
 * Ветка epg — программа передач «Телеканалов»: index.json в кеше на час, c/<канал>.json — насквозь, без диска
 * (в ветке ~4000 файлов, ~48 МБ — это вся квота хостинга; ревью 2026-12-01, H2).
 * Ветка chrono-data — индекс франшиз «Хронологии»: index.json (~80 КБ) в кеше на час, f<N>.json — насквозь, без диска.
 * Ветка turkru-data — map.json для ТВ в кеше на час, cache.json для сборщика — насквозь, без диска.
 * Ветка tops-data — netflix.json («Топ-10 Netflix за неделю» вкладки Netflix, ~12 КБ) в кеше на час.
 * или GitHub (ветку main — в кеше на 10 минут). Только наши два репозитория, только version.json, src/ и docs/sunic.js.
 */
ini_set('display_errors', '0');      // ошибки PHP — в журнал хостинга, не посетителю (пути сервера)
const REPOS = ['lampa-samsung' => 1, 'lampa-android' => 1];
const LIFE_MAIN = 600;              // @main меняется — 10 минут; @vX.Y.Z не меняется никогда
const LIFE_EPG = 3600;              // @epg — раз в день, час в кеше хватает
const LIFE_DATA = 3600;             // индекс chrono-data, таблица turkru-data и топ tops-data — час
const MAX = 3 * 1024 * 1024;
const FAIL_LIFE = 600;              // неудачный адрес не спрашиваем снова 10 минут
const FAIL_MAX = 300;               // ...и помним не больше 300 таких адресов (один маленький файл)

$repo = $_GET['repo'] ?? ''; $ref = $_GET['ref'] ?? ''; $path = $_GET['path'] ?? '';
if (!is_string($repo) || !is_string($ref) || !is_string($path)) { http_response_code(404); exit; }
// @main меняется и кешируется на диске — разрешаем только то, что берут ТВ и Android (version.json, docs/sunic.js):
// иначе перебором файлов ветки main можно забить диск хостинга (~50 МБ)
if ($ref === 'main' && $path !== 'version.json' && $path !== 'docs/sunic.js') { http_response_code(404); exit; }
$epg = $ref === 'epg';
$chrono = $ref === 'chrono-data';
$turkru = $ref === 'turkru-data';
$tops = $ref === 'tops-data';
if ($tops) {
    $allowed = $repo === 'lampa-samsung' && $path === 'netflix.json';
} elseif ($turkru) {
    $allowed = $repo === 'lampa-samsung' && in_array($path, ['map.json', 'cache.json'], true);
} elseif ($chrono) {
    $allowed = $repo === 'lampa-samsung' && preg_match('#^(index|f\d{1,2})\.json$#', $path);
} elseif ($epg) {
    $allowed = $repo === 'lampa-samsung' && preg_match('#^(index\.json|c/[A-Za-z0-9_-]{1,70}\.json)$#', $path);
} else {
    $allowed = preg_match('#^(version\.json|docs/sunic\.js|src/[A-Za-z0-9_./-]{1,200})$#', $path);
}
if (!isset(REPOS[$repo]) || !preg_match('/^(v\d+\.\d+\.\d+|main|epg|chrono-data|turkru-data|tops-data)$/', $ref)
    || !$allowed || strpos($path, '..') !== false) {
    http_response_code(404); exit;
}
$types = ['js' => 'application/javascript', 'json' => 'application/json', 'css' => 'text/css', 'html' => 'text/html',
    'png' => 'image/png', 'svg' => 'image/svg+xml', 'woff2' => 'font/woff2', 'woff' => 'font/woff', 'mp3' => 'audio/mpeg', 'lampa' => 'text/plain'];
$ext = strtolower(pathinfo($path, PATHINFO_EXTENSION));
$type = $types[$ext] ?? 'application/octet-stream';

function send($body, $type, $ref) {
    header('Content-Type: ' . $type . (strpos($type, 'image/') === 0 || strpos($type, 'font/') === 0 ? '' : '; charset=utf-8'));
    // CORS ставит .htaccess для всего сайта; второй Access-Control-Allow-Origin браузер отвергает (curl 2026-12-01: было два)
    header($ref[0] === 'v' ? 'Cache-Control: public, max-age=31536000, immutable' : 'Cache-Control: no-cache');
    header('Content-Length: ' . strlen($body));
    echo $body;
    exit;
}

// 1. выпуск Samsung уже на хостинге
if ($repo === 'lampa-samsung' && $ref !== 'main' && strpos($path, 'src/') === 0) {
    $local = __DIR__ . '/lampa/v/' . substr($ref, 1);
    $f = $local . '/' . substr($path, 4);
    if (is_file("$local/.complete") && is_file($f)) send(file_get_contents($f), $type, $ref);
}

// 2. с jsDelivr или GitHub. На диск — только @main (два файла, 10 минут) и @epg/index.json (час): выпуски @vX.Y.Z и
//    программы каналов @epg/c/* не кешируем, иначе перебором тегов и файлов можно забить диск хостинга
function fetch_from($repo, $ref, $path) {
    // Ветки — сначала GitHub: jsDelivr держит их в кеше днями (зеркало отдавало sunic.js 2.3.13)
    $from = ["https://cdn.jsdelivr.net/gh/sunic007/$repo@$ref/$path", "https://raw.githubusercontent.com/sunic007/$repo/$ref/$path"];
    if ($ref[0] !== 'v') $from = array_reverse($from);
    foreach ($from as $u) {
        $h = curl_init($u);
        // 2 × 12 с — укладываемся в 30 с PHP вместе с остальным
        curl_setopt_array($h, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 12, CURLOPT_CONNECTTIMEOUT => 5,
            CURLOPT_FOLLOWLOCATION => true, CURLOPT_USERAGENT => 'sunic.stream mirror']);
        $b = curl_exec($h);
        $ok = curl_getinfo($h, CURLINFO_HTTP_CODE) === 200 && is_string($b) && strlen($b) <= MAX;
        curl_close($h);
        if ($ok) return $b;
    }
    return null;
}

/* Неудачи помним 10 минут в одном файле (не больше FAIL_MAX записей): несуществующий тег или файл не гоняет хостинг
 * в GitHub и jsDelivr на каждый запрос (ревью 2026-12-01, L23). */
function fail_file() { return __DIR__ . '/lampa/.cache/gh-fail.json'; }
function failed_recently($key) {
    $j = is_file(fail_file()) ? json_decode((string) @file_get_contents(fail_file()), true) : null;
    return is_array($j) && isset($j[$key]) && time() - (int) $j[$key] < FAIL_LIFE;
}
function remember_fail($key) {
    @mkdir(dirname(fail_file()), 0755, true);
    $h = @fopen(fail_file(), 'c+');
    if (!$h) return;
    if (flock($h, LOCK_EX)) {
        $j = json_decode((string) stream_get_contents($h), true);
        if (!is_array($j)) $j = [];
        $now = time();
        foreach ($j as $k => $t) if ($now - (int) $t >= FAIL_LIFE) unset($j[$k]);
        $j[$key] = $now;
        if (count($j) > FAIL_MAX) { asort($j); $j = array_slice($j, -FAIL_MAX, null, true); }
        ftruncate($h, 0); rewind($h); fwrite($h, json_encode($j)); fflush($h);
        flock($h, LOCK_UN);
    }
    fclose($h);
}
function fetch_once($repo, $ref, $path) {
    $key = "$repo@$ref/$path";
    if (failed_recently($key)) return null;
    $b = fetch_from($repo, $ref, $path);
    if ($b === null) remember_fail($key);
    return $b;
}

/** Файл ветки из кеша на диске (обновляется раз в $life); null — нет ни свежего, ни старого. */
function branch_file($repo, $ref, $path, $life) {
    $cache = __DIR__ . '/lampa/.cache/gh/' . $repo . '@' . $ref . '/' . $path;
    if (!is_file($cache) || time() - filemtime($cache) >= $life) {
        $b = fetch_from($repo, $ref, $path);
        if ($b !== null) {
            @mkdir(dirname($cache), 0755, true);
            if (@file_put_contents($cache . '.tmp', $b) === strlen($b)) @rename($cache . '.tmp', $cache);
            else { @unlink($cache . '.tmp'); return $b; }  // диск полон — свежий ответ без записи
        } elseif (is_file($cache)) {
            @touch($cache);                                  // GitHub не ответил — старая копия ещё на срок
        }
    }
    return is_file($cache) ? file_get_contents($cache) : null;
}

if ($chrono || $turkru || $tops) {
    $b = ($path === 'index.json' || $path === 'map.json' || $tops) ? branch_file($repo, $ref, $path, LIFE_DATA) : fetch_once($repo, $ref, $path);
    if ($b === null) { http_response_code(404); exit; }
    send($b, $type, $ref);
}

if ($epg) {
    // старые копии c/*.json (до 2026-12-01 они кешировались навсегда) — убираем понемногу
    $old = __DIR__ . '/lampa/.cache/gh/lampa-samsung@epg/c';
    if (is_dir($old)) {
        $files = glob($old . '/*') ?: [];
        foreach (array_slice($files, 0, 300) as $f) @unlink($f);
        if (count($files) <= 300) @rmdir($old);
    }
    $b = $path === 'index.json' ? branch_file($repo, $ref, $path, LIFE_EPG) : fetch_once($repo, $ref, $path);
    if ($b === null) { http_response_code(404); exit; }
    send($b, $type, $ref);
}

if ($ref !== 'main') {
    // выпуски: только текущий (version в version.json ветки main) и новее — старые теги никому не нужны, а каждый
    // запрос — до 3 МБ с GitHub. Если version.json не прочитался — не мешаем (зеркало — последний запасной путь)
    $vj = branch_file($repo, 'main', 'version.json', LIFE_MAIN);
    $cur = $vj !== null ? json_decode($vj, true) : null;
    $cur = is_array($cur) && isset($cur['version']) && is_string($cur['version']) && preg_match('/^\d+\.\d+\.\d+$/', $cur['version']) ? $cur['version'] : null;
    if ($cur !== null && version_compare(substr($ref, 1), $cur, '<')) { http_response_code(404); exit; }
    $b = fetch_once($repo, $ref, $path);
    if ($b === null) { http_response_code(404); exit; }
    send($b, $type, $ref);
}

$b = branch_file($repo, $ref, $path, LIFE_MAIN);
if ($b !== null) send($b, $type, $ref);
http_response_code(404);
