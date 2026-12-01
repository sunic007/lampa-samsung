<?php
/*
 * Сколько людей пользуется Sunic Apps — цифры для главной sunic.stream (владелец, 2026-10-22).
 *
 * Lampa (ТВ, Android, браузер, MSX) при запуске и раз в 10 минут, пока открыта, присылает анонимный сигнал:
 *   /stat.php?d=<16 hex — случайный номер устройства, создаётся в самой Lampa>&p=<samsung|tv|android|web>
 * Сам номер не храним: только «отпечаток» HyperLogLog — 4096 байт на тип устройства в день, по нему считается,
 * сколько было разных номеров (точность ~2%). Ни IP, ни имён, ни того, что смотрят. Ответ — 204, ничего не кешируется.
 * Без d — цифры для главной (JSON, кеш на сервере 60 с):
 *   {"now": устройств за последние 15 минут, "month": разных устройств за 30 дней, "by": {тип: за 30 дней}, "at": unix}
 *
 * Файлы в .cache/stat (наружу не отдаются), размер постоянный при любом числе сигналов (ревью 2026-12-01, M14: раньше
 * списки номеров росли до ~8 МБ, а поток выдуманных номеров переставал считать настоящие ТВ):
 *   n-<10-минутка>.bin — кто был в эту 10-минутку (удаляем через час),
 *   h-<ГГГГММДД>-<тип>.bin — кто был за день (старше 31 дня — удаляем). Всего ≤ 31 × 4 × 4 КБ ≈ 0,5 МБ.
 * Старые d-<ГГГГММДД>.txt (списки номеров до 2026-12-01) переводятся в отпечатки и удаляются по одному.
 */
ini_set('display_errors', '0');      // ошибки PHP — в журнал хостинга, не посетителю (пути сервера)
const DAYS = 30;
const SLOT = 600;                    // 10 минут: «сейчас» = эта и прошлая 10-минутка
const REGS = 4096;                   // регистров HyperLogLog (2^12): 4 КБ на файл, ошибка ~1,6%
const TYPES = ['samsung', 'tv', 'android', 'web'];

$dir = __DIR__ . '/.cache/stat';
if (!is_dir($dir)) @mkdir($dir, 0755, true);
$d = $_GET['d'] ?? '';
$p = $_GET['p'] ?? '';
if (!is_string($d) || !is_string($p)) { http_response_code(400); exit; }

/** Регистр и ранг номера: 12 бит md5 — регистр, позиция первой единицы в следующих 52 битах — ранг (1..53). */
function hll_pos($id) {
    $x = unpack('N2', substr(md5($id, true), 0, 8));
    $hi = $x[1] & 0xFFFFFFFF; $lo = $x[2] & 0xFFFFFFFF;
    $idx = $hi >> 20;
    $rank = 1;
    $bits = [[$hi & 0xFFFFF, 20], [$lo, 32]];
    foreach ($bits as $part) {
        for ($b = $part[1] - 1; $b >= 0; $b--) {
            if (($part[0] >> $b) & 1) return [$idx, $rank];
            $rank++;
        }
    }
    return [$idx, $rank];
}

/** Записать номер в отпечаток: один байт, только если ранг больше (замок — чтобы два сигнала разом не мешали). */
function hll_add($file, $id) {
    list($idx, $rank) = hll_pos($id);
    $h = @fopen($file, 'c+');
    if (!$h) return;
    if (flock($h, LOCK_EX)) {
        $st = fstat($h);
        if ($st['size'] !== REGS) { ftruncate($h, REGS); }      // новый (или битый) файл — нули
        fseek($h, $idx);
        $cur = fread($h, 1);
        if ($cur === false || $cur === '' || ord($cur) < $rank) { fseek($h, $idx); fwrite($h, chr($rank)); fflush($h); }
        flock($h, LOCK_UN);
    }
    fclose($h);
}

/** Объединить отпечатки (строки по REGS байт): по каждому регистру максимум. */
function hll_merge_str(&$acc, $s) {
    if ($acc === null) { $acc = $s; return; }
    for ($i = 0; $i < REGS; $i++) if (ord($s[$i]) > ord($acc[$i])) $acc[$i] = $s[$i];
}
function hll_merge(&$acc, $file) {
    if (!is_file($file)) return;
    $s = @file_get_contents($file);
    if (is_string($s) && strlen($s) === REGS) hll_merge_str($acc, $s);
}

/** Влить готовые регистры в файл (под замком) и поставить ему время $mtime. */
function hll_store($file, $regs, $mtime) {
    $h = @fopen($file, 'c+');
    if (!$h) return;
    if (flock($h, LOCK_EX)) {
        $s = stream_get_contents($h);
        if (is_string($s) && strlen($s) === REGS) hll_merge_str($regs, $s);
        ftruncate($h, 0); rewind($h); fwrite($h, $regs); fflush($h);
        flock($h, LOCK_UN);
    }
    fclose($h);
    @touch($file, $mtime);
}

/** Оценка числа разных номеров (HyperLogLog, для малых чисел — линейный счёт). */
function hll_count($regs) {
    if ($regs === null) return 0;
    $sum = 0.0; $zeros = 0;
    for ($i = 0; $i < REGS; $i++) {
        $r = ord($regs[$i]);
        $sum += 1.0 / (1 << $r);
        if ($r === 0) $zeros++;
    }
    $e = (0.7213 / (1 + 1.079 / REGS)) * REGS * REGS / $sum;
    if ($e <= 2.5 * REGS && $zeros > 0) $e = REGS * log(REGS / $zeros);
    return (int) round($e);
}

function clean($dir, $now) {
    foreach (glob($dir . '/h-*.bin') ?: [] as $f) if ($now - filemtime($f) > (DAYS + 1) * 86400) @unlink($f);
    foreach (glob($dir . '/n-*.bin') ?: [] as $f) if ($now - filemtime($f) > 3600) @unlink($f);
    foreach (glob($dir . '/s-*.txt') ?: [] as $f) @unlink($f);   // старые 10-минутки списком — больше не нужны
}

/** Один старый список d-<день>.txt («номер тип» на строку) — в отпечатки этого дня, сам список удалить. */
function migrate_one($dir, $now) {
    $old = glob($dir . '/d-*.txt') ?: [];
    if (!$old) return;
    $f = $old[0];
    if (preg_match('/d-(\d{8})\.txt$/', $f, $m) && $now - filemtime($f) <= (DAYS + 1) * 86400) {
        $regs = [];                                      // тип => регистры в памяти, файл пишем один раз
        foreach (file($f, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) ?: [] as $row) {
            $x = explode(' ', $row);
            if (!preg_match('/^[a-f0-9]{16}$/', $x[0])) continue;
            $k = in_array($x[1] ?? '', TYPES, true) ? $x[1] : 'web';
            if (!isset($regs[$k])) $regs[$k] = str_repeat("\0", REGS);
            list($idx, $rank) = hll_pos($x[0]);
            if (ord($regs[$k][$idx]) < $rank) $regs[$k][$idx] = chr($rank);
        }
        foreach ($regs as $k => $r) hll_store($dir . '/h-' . $m[1] . '-' . $k . '.bin', $r, filemtime($f));
    }
    @unlink($f);
}

if ($d !== '') {
    header('Cache-Control: no-store');
    if (!preg_match('/^[a-f0-9]{16}$/', $d) || !in_array($p, TYPES, true)) { http_response_code(400); exit; }
    $now = time();
    hll_add($dir . '/n-' . intdiv($now, SLOT) . '.bin', $d);
    hll_add($dir . '/h-' . gmdate('Ymd', $now) . '-' . $p . '.bin', $d);
    if (mt_rand(1, 500) === 1) clean($dir, $now);
    http_response_code(204);
    exit;
}

// цифры для главной
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: public, max-age=60');
$cache = $dir . '/summary.json';
if (is_file($cache) && time() - filemtime($cache) < 60) { readfile($cache); exit; }
$now = time();
migrate_one($dir, $now);
if (mt_rand(1, 20) === 1) clean($dir, $now);
$on = null;
foreach ([0, 1] as $back) hll_merge($on, $dir . '/n-' . (intdiv($now, SLOT) - $back) . '.bin');
$month = null; $by = [];
foreach (TYPES as $k) {
    $one = null;
    for ($i = 0; $i < DAYS; $i++) hll_merge($one, $dir . '/h-' . gmdate('Ymd', $now - $i * 86400) . '-' . $k . '.bin');
    if ($one === null) continue;
    $by[$k] = hll_count($one);
    hll_merge_str($month, $one);
}
$out = json_encode(['now' => hll_count($on), 'month' => hll_count($month), 'by' => (object) $by, 'at' => $now]);
@file_put_contents($cache, $out);
echo $out;
