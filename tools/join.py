# Склейка больших модулей из частей: parts/bsstream/*.js -> src/bsstream.js.
#   python tools/join.py               собрать src/bsstream.js из частей
#   python tools/join.py --check       сверить: src/bsstream.js == склейка частей (код выхода 1, если нет)
#   python tools/join.py --where 1234  строка 1234 собранного src/bsstream.js -> часть и строка в ней
#
# Части лежат вне src/: pack.py кладёт в .wgt всё из src/, browser-smoke раздаёт src/ как сайт.
# Собранный src/bsstream.js остаётся в git: его берут ТВ (update.js), jsDelivr по тегу, Android, lampa-watch.
# Каждая часть начинается строками '//!part ...' (что это за часть, где править) — в склейку они не попадают,
# поэтому собранный файл байт в байт тот же, что был до разделения. Байты не меняются: без смены переводов
# строк, без BOM.
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HEAD = b'//!part'
# цель (относительно корня) -> папка с частями; части берутся по порядку имён
TARGETS = [('src/bsstream.js', 'parts/bsstream')]


def parts_of(folder):
    d = os.path.join(ROOT, folder)
    return sorted(f for f in os.listdir(d) if f.endswith('.js'))


def body(data):
    """Часть без строк-заголовков '//!part' в начале: (тело, сколько строк снято)."""
    skip = 0
    pos = 0
    while data.startswith(HEAD, pos):
        nl = data.find(b'\n', pos)
        if nl < 0:
            raise ValueError('часть состоит только из заголовка')
        pos = nl + 1
        skip += 1
    return data[pos:], skip


def load(folder):
    """[(имя части, тело, снято строк заголовка)]"""
    out = []
    for name in parts_of(folder):
        raw = open(os.path.join(ROOT, folder, name), 'rb').read()
        if raw.startswith(b'\xef\xbb\xbf'):
            raise ValueError('%s/%s: BOM в начале — сохраните без BOM' % (folder, name))
        if b'\r' in raw:
            raise ValueError('%s/%s: переводы строк CRLF — нужны LF' % (folder, name))
        b, skip = body(raw)
        if b and not b.endswith(b'\n'):
            raise ValueError('%s/%s: нет перевода строки в конце' % (folder, name))
        out.append((name, b, skip))
    return out


def joined(folder):
    return b''.join(b for _, b, _ in load(folder))


def where(folder, line):
    """Строка собранного файла (с 1) -> (часть, строка в файле части)."""
    start = 1
    for name, b, skip in load(folder):
        n = b.count(b'\n')
        if start <= line < start + n:
            return name, line - start + 1 + skip
        start += n
    return None, None


def check():
    bad = 0
    for target, folder in TARGETS:
        want = joined(folder)
        path = os.path.join(ROOT, target)
        have = open(path, 'rb').read() if os.path.exists(path) else b''
        if have == want:
            print('OK: %s == склейка %s (%d частей)' % (target, folder, len(parts_of(folder))))
            continue
        bad += 1
        a, b = have.split(b'\n'), want.split(b'\n')
        i = 0
        while i < len(a) and i < len(b) and a[i] == b[i]:
            i += 1
        name, pl = where(folder, i + 1)
        print('ОШИБКА: %s отличается от склейки частей %s.' % (target, folder))
        print('  первое отличие: строка %d в %s%s' % (
            i + 1, target, (' = %s/%s:%d' % (folder, name, pl)) if name else ' (за концом частей)'))
        print('  в %s:  %s' % (target, a[i].decode('utf-8', 'replace')[:160] if i < len(a) else '<конец файла>'))
        print('  в частях: %s' % (b[i].decode('utf-8', 'replace')[:160] if i < len(b) else '<конец частей>'))
        print('  Правки делаются в %s/, затем: python tools/join.py' % folder)
    return 1 if bad else 0


def build():
    for target, folder in TARGETS:
        want = joined(folder)
        path = os.path.join(ROOT, target)
        have = open(path, 'rb').read() if os.path.exists(path) else None
        if have == want:
            print('без изменений: %s' % target)
            continue
        with open(path, 'wb') as f:
            f.write(want)
        print('собран: %s (%d строк)' % (target, want.count(b'\n')))
    return 0


def main(argv):
    try:
        sys.stdout.reconfigure(encoding='utf-8', errors='replace')   # русский текст в консоли Windows
    except (AttributeError, ValueError):
        pass
    try:
        if not argv:
            return build()
        if argv == ['--check']:
            return check()
        if len(argv) == 2 and argv[0] == '--where' and argv[1].isdigit():
            target, folder = TARGETS[0]
            name, pl = where(folder, int(argv[1]))
            if not name:
                print('строки %s нет в %s' % (argv[1], target))
                return 1
            print('%s:%s -> %s/%s:%d' % (target, argv[1], folder, name, pl))
            return 0
    except ValueError as e:
        print('ОШИБКА: %s' % e)
        return 1
    print(__doc__ if __doc__ else 'python tools/join.py [--check | --where <строка>]')
    return 2


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
