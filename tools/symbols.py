#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Карта кода: где определена функция / метод / переменная-функция в наших модулях.

Зачем: src/bsstream.js (~560 КБ), src/bstg.js (~400 КБ) и ядро src/app.js (2,6 МБ) огромные — поиск текстом даёт
сотни совпадений. Карта отвечает «где определено X» одной строкой: файл:строка и вид.

    python tools/symbols.py                 построить .symbols.tsv (в .git/info/exclude, в репозиторий не идёт)
    python tools/symbols.py svcPick         найти определение (подстрока, без учёта регистра)
    python tools/symbols.py -x svcPick      точное имя
    python tools/symbols.py --file bsfix    все определения в файлах, где путь содержит «bsfix»

Чего нет в карте: src/app.js и src/vender/ (ядро Lampa и библиотеки — чужой код) и src/bsstream.js (он склеен из
parts/bsstream/*.js — карта показывает часть, которую и надо править). Карта сама перестраивается, если какой-то
файл новее неё.
"""
import os, re, sys, io

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, '.symbols.tsv')
SKIP = ('src/app.js', 'src/bsstream.js')
SKIP_DIRS = ('src/vender', 'node_modules', '.git', 'dist', '.claude')

PATTERNS = [
    ('function', re.compile(r'^\s*(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(')),
    ('var=fn', re.compile(r'^\s*(?:var|let|const)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s+)?function\b')),
    ('var=arrow', re.compile(r'^\s*(?:var|let|const)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?\([^)]*\)\s*=>')),
    ('prop=fn', re.compile(r'^\s*([A-Za-z_$][\w$.]*\.[A-Za-z_$][\w$]*)\s*=\s*(?:async\s+)?function\b')),
    ('key:fn', re.compile(r'^\s*([A-Za-z_$][\w$]*)\s*:\s*(?:async\s+)?function\b')),
    ('method', re.compile(r'^\s*(?:static\s+|async\s+)*([A-Za-z_$][\w$]*)\s*\([^)]*\)\s*\{\s*$')),
    ('var', re.compile(r'^(?:var|let|const)\s+([A-Z_$][A-Z0-9_$]{2,})\s*=')),          # верхний уровень: КОНСТАНТЫ
    ('module', re.compile(r'^\s*(?:var|window\.)\s*([A-Z][\w$]*)\s*=\s*\(function\b')),  # var BSFix = (function () {
]
KEYWORDS = {'if', 'for', 'while', 'switch', 'catch', 'function', 'return', 'else', 'with'}


def sources():
    for base in ('src', 'parts', 'tools', 'tests', '.github'):
        top = os.path.join(ROOT, base)
        for d, dirs, files in os.walk(top):
            rel_d = os.path.relpath(d, ROOT).replace('\\', '/')
            if any(rel_d == s or rel_d.startswith(s + '/') for s in SKIP_DIRS):
                dirs[:] = []
                continue
            for f in files:
                if not f.endswith(('.js', '.mjs', '.cjs', '.py', '.php')):
                    continue
                rel = rel_d + '/' + f
                if rel in SKIP:
                    continue
                yield rel


PY = re.compile(r'^\s*(?:def|class)\s+([A-Za-z_]\w*)')
PHP = re.compile(r'^\s*(?:public\s+|private\s+|static\s+)*function\s+([A-Za-z_]\w*)\s*\(')


def scan(rel):
    out = []
    try:
        with io.open(os.path.join(ROOT, rel), encoding='utf-8', errors='replace') as fh:
            lines = fh.read().split('\n')
    except Exception:
        return out
    if len(lines) > 60000:                      # минифицированное / сгенерированное — не карта
        return out
    for n, line in enumerate(lines, 1):
        if len(line) > 400:
            continue
        if rel.endswith('.py'):
            m = PY.match(line)
            if m:
                out.append((m.group(1), rel, n, 'def'))
            continue
        if rel.endswith('.php'):
            m = PHP.match(line)
            if m:
                out.append((m.group(1), rel, n, 'function'))
            continue
        for kind, rx in PATTERNS:
            m = rx.match(line)
            if m and m.group(1) not in KEYWORDS:
                out.append((m.group(1), rel, n, kind))
                break
    return out


def stale():
    if not os.path.exists(OUT):
        return True
    t = os.path.getmtime(OUT)
    return any(os.path.getmtime(os.path.join(ROOT, r)) > t for r in sources())


def ctags():
    """Заодно файл tags (Universal Ctags, если установлен: winget UniversalCtags.Ctags) — те же исключения."""
    import shutil, subprocess
    exe = shutil.which('ctags') or os.path.expandvars(r'%LOCALAPPDATA%\Microsoft\WinGet\Links\ctags.exe')
    if not exe or not os.path.exists(exe):
        return
    ex = ['--exclude=' + s for s in SKIP + SKIP_DIRS]
    try:
        subprocess.run([exe, '-R', '--languages=JavaScript,Python,PHP', '--fields=+n', '-f', 'tags'] + ex +
                       ['src', 'parts', 'tools', 'tests', '.github'], cwd=ROOT, stdout=subprocess.DEVNULL,
                       stderr=subprocess.DEVNULL, timeout=60)
    except Exception:
        pass


def build():
    rows = []
    for rel in sources():
        rows.extend(scan(rel))
    rows.sort(key=lambda r: (r[0].lower(), r[1], r[2]))
    ctags()
    with io.open(OUT, 'w', encoding='utf-8', newline='\n') as fh:
        fh.write('name\tfile\tline\tkind\n')
        for r in rows:
            fh.write('%s\t%s\t%d\t%s\n' % r)
    return rows


def load():
    rows = []
    with io.open(OUT, encoding='utf-8') as fh:
        next(fh)
        for line in fh:
            p = line.rstrip('\n').split('\t')
            if len(p) == 4:
                rows.append((p[0], p[1], int(p[2]), p[3]))
    return rows


def main(argv):
    exact = '-x' in argv
    by_file = '--file' in argv
    args = [a for a in argv if a not in ('-x', '--file')]
    rows = build() if (stale() or not args) else load()
    if not args:
        print('.symbols.tsv: %d определений' % len(rows))
        return 0
    q = args[0].lower()
    hit = [r for r in rows if (q in r[1].lower() if by_file else (r[0].lower() == q if exact else q in r[0].lower()))]
    for name, rel, n, kind in hit[:200]:
        print('%s:%d\t%s\t%s' % (rel, n, kind, name))
    if len(hit) > 200:
        print('… ещё %d, уточните запрос' % (len(hit) - 200))
    if not hit:
        print('не найдено (ядро src/app.js в карте нет — ищите там текстом)')
        return 1
    return 0


if __name__ == '__main__':
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf-8')
    sys.exit(main(sys.argv[1:]))
