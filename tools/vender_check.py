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
REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ROOT = os.path.join(REPO, 'src', 'vender')
TESTS = os.path.join(REPO, 'tests', 'run.cjs')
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


def pinned():
    """Закреплённые md5 из tests/run.cjs (const VENDER_MD5 = {...}) — один источник правды; не нашли — {}."""
    try:
        m = re.search(r'const VENDER_MD5 = \{([^}]*)\}', open(TESTS, encoding='utf-8').read())
        return dict(re.findall(r"'([a-z]+/[a-z]+\.js)': '([0-9a-f]{32})'", m.group(1))) if m else {}
    except OSError:
        return {}


def put_last(data):
    """vender_ok — всегда последний ключ version.json: так пишут record(), pack.py и rollout.py (check.yml сверяет
    version.json после pack.py побайтно)."""
    if 'vender_ok' in data:
        data['vender_ok'] = data.pop('vender_ok')
    return data


def vkey(v):
    return tuple(int(x) for x in v.split('.'))


def record(path, core, ok):
    """Добавить (ok) или убрать номер core в "vender_ok" файла path. True — файл изменён."""
    with open(path, encoding='utf-8') as f:
        data = json.load(f)
    old = [v for v in data.get('vender_ok') or [] if isinstance(v, str) and VER.fullmatch(v)]
    new = sorted(set(old) | {core}, key=vkey)[-KEEP:] if ok else [v for v in old if v != core]
    if new == (data.get('vender_ok') or []) and (not new or list(data)[-1] == 'vender_ok'):
        return False
    data.pop('vender_ok', None)
    if new:
        data['vender_ok'] = new
    with open(path, 'w', encoding='utf-8', newline='\n') as f:
        json.dump(put_last(data), f, ensure_ascii=False, indent=1)
        f.write('\n')
    print('%s: vender_ok = %s' % (os.path.basename(path), new))
    return True


def selftest():
    import tempfile
    fails = []

    def check(name, ok):
        if not ok:
            fails.append(name)
    d = tempfile.mkdtemp()
    p = os.path.join(d, 'version.json')

    def put(obj):
        with open(p, 'w', encoding='utf-8') as f:
            json.dump(obj, f)

    def get():
        with open(p, encoding='utf-8') as f:
            return json.load(f)
    put({'version': '1.0.0', 'files': ['a.js'], 'hold': ['0.9.0']})
    check('добавляет номер, ключ последним', record(p, '3.5.7', True) and get()['vender_ok'] == ['3.5.7']
          and list(get())[-1] == 'vender_ok')
    check('повтор — без изменений', not record(p, '3.5.7', True))
    check('по возрастанию номеров', record(p, '3.5.10', True) and record(p, '3.5.8', True)
          and get()['vender_ok'] == ['3.5.7', '3.5.8', '3.5.10'])
    check('убирает при расхождении', record(p, '3.5.8', False) and get()['vender_ok'] == ['3.5.7', '3.5.10'])
    check('убрать отсутствующий — без изменений', not record(p, '9.9.9', False))
    record(p, '3.5.7', False)
    check('пустой список — поля нет', record(p, '3.5.10', False) and 'vender_ok' not in get())
    put({'version': '1.0.0', 'vender_ok': ['3.5.1', 'x', 5, '1.2'], 'hold': ['0.9.0']})
    check('мусор выброшен, порядок исправлен', record(p, '3.5.2', True) and get()['vender_ok'] == ['3.5.1', '3.5.2']
          and list(get()) == ['version', 'hold', 'vender_ok'])
    put({'version': '1.0.0', 'vender_ok': ['1.0.%d' % i for i in range(40)]})
    record(p, '2.0.0', True)
    v = get()['vender_ok']
    check('держим последние KEEP', len(v) == KEEP and v[-1] == '2.0.0' and v[0] == '1.0.11')
    check('закреплённые md5 из tests/run.cjs найдены', sorted(pinned()) == sorted(LIBS))
    for f in fails:
        print('FAIL', f)
    print('vender_check self-test:', 'ok' if not fails else '%d failed' % len(fails))
    return 1 if fails else 0


def main(argv):
    if '--self-test' in argv:
        return selftest()
    rec = argv[argv.index('--record') + 1] if '--record' in argv else ''
    core = server_core() if rec else ''
    bad, down, pin = [], [], pinned()
    if not pin:
        print('::warning::закреплённые md5 (tests/run.cjs VENDER_MD5) не найдены — сверка только с src/vender')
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
        if mine != theirs or (pin and pin.get(lib) != theirs):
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
