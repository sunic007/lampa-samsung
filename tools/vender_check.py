#!/usr/bin/env python3
# Сторож видеобиблиотек: hls.js, dash.js, qrcode.js на сервере Skaz должны быть теми же файлами, что в src/vender.
# Телевизоры берут их из пакета, а не с сервера (src/bsfeatures.js, localVender), пока версия Lampa не новее сверенной
# выпуском — или её номер есть в version.json "vender_ok". Сервер поменял библиотеку, а пакет нет (например, сборка с
# тем же номером версии) — ТВ работали бы со старой библиотекой молча. Тогда: python tools/update_bundled.py (обновит
# src/vender), тест «библиотеки: … (md5)» в tests/run.cjs подскажет остальное; до выпуска — выключатель bs_vender_local.
#
# --record version.json (lampa-watch): номер ядра на сервере (assembly.json) при совпадении всех трёх файлов
# добавляется в "vender_ok", при расхождении — убирается. Сервер не ответил — файл не трогаем. Изменился ли файл —
# смотрит workflow (git diff).
# Код выхода: 0 — совпадают (или сервер не ответил: это не поломка, только предупреждение), 1 — отличаются.
import hashlib, json, os, re, sys, urllib.request

BASE = 'http://lampa.byskaz.ru/lampa-main/'
SERVER = BASE + 'vender/'
LIBS = ['hls/hls.js', 'dash/dash.js', 'qrcode/qrcode.js']
ROOT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'src', 'vender')
KEEP = 30          # столько последних номеров держим в списке (ТВ читает до 40)
VER = re.compile(r'\d{1,3}\.\d{1,3}\.\d{1,3}')


def md5(data):
    return hashlib.md5(data).hexdigest()


def fetch(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
    return urllib.request.urlopen(req, timeout=60).read()


def server_core():
    """Номер ядра на сервере Skaz или '' (не ответил / неожиданный формат: http, данным не доверяем)."""
    try:
        v = json.loads(fetch(BASE + 'assembly.json?t=vc').decode('utf-8')).get('app_version')
    except Exception as e:
        print('::warning::assembly.json не прочитан: %s' % e)
        return ''
    return v if isinstance(v, str) and VER.fullmatch(v) else ''


def vkey(v):
    return tuple(int(x) for x in v.split('.'))


def record(path, core, ok):
    """Добавить (ok) или убрать номер core в "vender_ok" файла path. True — файл изменён."""
    with open(path, encoding='utf-8') as f:
        data = json.load(f)
    old = [v for v in data.get('vender_ok') or [] if isinstance(v, str) and VER.fullmatch(v)]
    new = sorted(set(old) | {core}, key=vkey)[-KEEP:] if ok else [v for v in old if v != core]
    if new == (data.get('vender_ok') or []):
        return False
    if new:
        data['vender_ok'] = new
    else:
        data.pop('vender_ok', None)
    with open(path, 'w', encoding='utf-8', newline='\n') as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
        f.write('\n')
    print('%s: vender_ok = %s' % (os.path.basename(path), new))
    return True


def main(argv):
    rec = argv[argv.index('--record') + 1] if '--record' in argv else ''
    core = server_core() if rec else ''
    bad, down = [], []
    for lib in LIBS:
        with open(os.path.join(ROOT, *lib.split('/')), 'rb') as f:
            mine = md5(f.read())
        try:
            data = fetch(SERVER + lib + '?t=' + mine[:8])
        except Exception as e:
            down.append('%s (%s)' % (lib, e))
            continue
        theirs = md5(data)
        print('%-18s пакет %s | сервер %s | %s' % (lib, mine, theirs, 'те же' if mine == theirs else 'ОТЛИЧАЮТСЯ'))
        if mine != theirs:
            bad.append(lib)
    for d in down:
        print('::warning::библиотека не скачалась с сервера Skaz, сверка пропущена: ' + d)
    if rec and core and server_core() != core:      # сборка сменилась посреди сверки — до следующего часа
        core = ''
    if rec and core:
        if bad:
            record(rec, core, False)
        elif not down:
            record(rec, core, True)
    if bad:
        print('::error::библиотеки на сервере Skaz отличаются от src/vender: %s — телевизоры берут их из пакета '
              '(src/bsfeatures.js, localVender). Нужны tools/update_bundled.py и новый выпуск.' % ', '.join(bad))
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
