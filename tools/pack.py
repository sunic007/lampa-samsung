# Сборка пакета Lampa для Samsung Tizen из src/.
#
#   python tools/pack.py                    собрать текущую версию (из src/config.xml)
#   python tools/pack.py --bump             поднять patch (1.4.5 -> 1.4.6) и собрать
#   python tools/pack.py --bump minor       поднять minor (1.4.5 -> 1.5.0) и собрать
#   python tools/pack.py --bump --rollout 0 новая версия сначала только на ТВ «первым» (владелец); дальше tools/rollout.py
#   python tools/pack.py --debug <IP>       отладочная сборка: журнал уходит на ПК с этим IP (tools/debug/logserver.py)
#   python tools/pack.py --force            пересобрать уже выпущенную версию (перезаписать dist/)
#   python tools/pack.py --selftest         проверить саму проверку CHANGELOG (ничего не собирает)
#
# Перед сборкой версии в .github/CHANGELOG.md должен быть раздел «## X.Y.Z» этой версии (для --bump — НОВОЙ):
# сначала пишем, что изменилось, потом собираем. Без раздела сборка останавливается, config.xml не трогается.
#
# Результат:
#   dist/samsung-<версия>.wgt   — архив выпуска (не перезаписывается без --force)
#   samsung.wgt                 — копия последней сборки, её ставят на ТВ
#   samsung-debug.wgt           — отладочная (с --debug)
#
# Проверки перед упаковкой: автотесты (tests/run.cjs), XML манифеста, файлы из index.html, встроенная копия
# Lampa совпадает с BS_BUNDLED_HASH, в архиве пути через '/', без старых подписей.
import os, re, sys, shutil, zipfile, hashlib, subprocess, xml.dom.minidom
for _s in (sys.stdout, sys.stderr):
    try: _s.reconfigure(encoding='utf-8')
    except Exception: pass

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))  # скрипт лежит в tools/
SRC = os.path.join(ROOT, 'src')
DIST = os.path.join(ROOT, 'dist')
CONFIG = os.path.join(SRC, 'config.xml')


def die(msg):
    print('ОШИБКА:', msg)
    sys.exit(1)


def arg(name, default=None):
    if name not in sys.argv:
        return None
    i = sys.argv.index(name)
    return sys.argv[i + 1] if i + 1 < len(sys.argv) and not sys.argv[i + 1].startswith('--') else default


def rollout_arg():
    """--rollout N: 0..100. Без значения или не число — ошибка (раньше «--rollout» без числа значило «всем сразу»,
    а «--rollout abc» падал уже после bump config.xml). None — флага нет."""
    if '--rollout' not in sys.argv:
        return None
    v = arg('--rollout', None)
    if v is None or not re.fullmatch(r'\d{1,3}', v) or int(v) > 100:
        die('--rollout ждёт число 0..100 (например --rollout 0), а получил: %r' % v)
    return int(v)


def read_version():
    cfg = open(CONFIG, encoding='utf-8').read()
    m = re.search(r'<widget[^>]*\sversion="(\d+)\.(\d+)\.(\d+)"', cfg)
    if not m:
        die('в config.xml нет version="X.Y.Z" у <widget>')
    return cfg, [int(x) for x in m.groups()]


def next_version(kind):
    _, v = read_version()
    if kind == 'minor':
        v = [v[0], v[1] + 1, 0]
    elif kind == 'major':
        v = [v[0] + 1, 0, 0]
    else:
        v = [v[0], v[1], v[2] + 1]
    return '.'.join(map(str, v))


def bump(kind):
    cfg, _ = read_version()
    new = next_version(kind)
    cfg = re.sub(r'(<widget[^>]*\sversion=")\d+\.\d+\.\d+(")', r'\g<1>' + new + r'\g<2>', cfg, count=1)
    open(CONFIG, 'w', encoding='utf-8').write(cfg)
    print('Версия поднята до', new)
    return new


def check_sources():
    xml.dom.minidom.parse(CONFIG)
    html = open(os.path.join(SRC, 'index.html'), encoding='utf-8').read()
    refs = [r for r in re.findall(r'(?:src|href)="([^"]+)"', html) if not r.startswith(('http', '//', '$WEBAPIS'))]   # '//host' — dns-prefetch, не файл пакета
    missing = [r for r in refs if not os.path.exists(os.path.join(SRC, r.lstrip('./')))]
    if missing:
        die('index.html ссылается на отсутствующие файлы: %s' % missing)
    # Плитка приложения на главном экране ТВ 2016+ (фон и логотип 1920x1080): без них ТВ 2022 после запуска Lampa
    # ставит серую заглушку вместо значка (1.6.9 удалил их как «картинки для магазина» — ошибка, вернули в 1.7.6).
    need = ['icon.png', 'logo_appname_bg.png', 'logo_appname_fg.png']
    lost = [f for f in need if not os.path.exists(os.path.join(SRC, f))]
    if lost:
        die('нет обязательных файлов пакета: %s' % lost)
    # update.js: модули по порядку — все должны быть в src/ (их же скачивают ТВ с GitHub)
    mods = update_modules()
    gone = [f for f in mods if not os.path.exists(os.path.join(SRC, f))]
    if not mods or gone:
        die('update.js: нет модулей %s' % (gone or 'LOCAL'))
    # служба Tizen (tizen:service в config.xml): её файл должен лежать в пакете (os.walk ниже берёт всю src/, и
    # service/ тоже). В update.js его нет и быть не должно: код службы приходит на ТВ только с новым .wgt
    cfg = open(CONFIG, encoding='utf-8').read()
    for svc in re.findall(r'<tizen:content\s+src="([^"]+)"', cfg):
        if not os.path.exists(os.path.join(SRC, svc)):
            die('config.xml: нет файла службы %s' % svc)
        if svc in mods:
            die('update.js: служба %s не может обновляться с GitHub — только с пакетом' % svc)
    loader =open(os.path.join(SRC, 'loader.js'), encoding='utf-8').read()
    m = re.search(r"var BS_BUNDLED_HASH = '([0-9a-f]+)'", loader)
    app = open(os.path.join(SRC, 'app.js'), encoding='utf-8', errors='ignore').read()
    if not m or m.group(1) not in app:
        die('встроенная копия app.js не совпадает с BS_BUNDLED_HASH в loader.js — запустите tools/update_bundled.py')
    # src/bsstream.js собирается из parts/bsstream/*.js (tools/join.py): в пакет идёт только собранный файл,
    # и он обязан совпадать с частями байт в байт
    r = subprocess.run([sys.executable, os.path.join(ROOT, 'tools', 'join.py'), '--check'],
                       capture_output=True, text=True, encoding='utf-8', errors='replace')
    if r.returncode != 0:
        print(r.stdout + r.stderr)
        die('src/bsstream.js не совпадает с частями parts/bsstream/ — правьте части и запустите python tools/join.py')
    tests = os.path.join(ROOT, 'tests', 'run.cjs')
    if os.path.exists(tests):
        try:
            r = subprocess.run(['node', tests], capture_output=True, text=True, encoding='utf-8', errors='replace', timeout=600)   # зависший тест не вешает сборку
            print('Автотесты:', (r.stdout.strip().splitlines() or ['?'])[-1])
            if r.returncode != 0:
                print(r.stdout)
                die('автотесты не прошли — сборка остановлена')
        except subprocess.TimeoutExpired:
            die('автотесты не закончились за 10 минут — сборка остановлена')
        except FileNotFoundError:
            print('ВНИМАНИЕ: Node.js не найден — автотесты пропущены')
    for sig in ('author-signature.xml', 'signature1.xml'):
        if os.path.exists(os.path.join(SRC, sig)):
            die('в src/ лежит старая подпись %s — удалите (установщик подпишет заново)' % sig)


def update_modules():
    js = open(os.path.join(SRC, 'update.js'), encoding='utf-8').read()
    m = re.search(r'var LOCAL = \[([^\]]*)\]', js)
    return re.findall(r"'([^']+)'", m.group(1)) if m else []


def write_manifest(version):
    """version.json в корне репозитория: ТВ сверяют с ним свою версию (update.js), модули берут с jsDelivr по тегу v<версия>."""
    import json
    # выпуск только для сайта (браузер, MSX): "site" = версия пакета, "version" — прежняя для ТВ. Такой version.json
    # оставляем как есть: ТВ и Android обновляются по "version", сайт — по большей из двух (site/lampa/index.php)
    path = os.path.join(ROOT, 'version.json')
    try:
        old = json.load(open(path, encoding='utf-8'))
    except Exception:
        old = {}
    if old.get('site') == version and old.get('version') and old['version'] != version:
        print('version.json: выпуск только для сайта', version, '— для ТВ остаётся', old['version'])
        return
    data = {'version': version, 'files': update_modules()}
    notes = changelog_notes(version)
    if notes:
        data['notes'] = notes
    # поэтапная выкатка (src/update.js): "version" — проверенная (её берут и ТВ со старым update.js, Android, сайт),
    # новая — в "next" с долей pct. --rollout N (N < 100) кладёт выпуск в next, не трогая version; без флага — всем
    # сразу, как раньше. Пересборка той же версии поля не меняет (CI сверяет version.json).
    nx = old.get('next') if isinstance(old.get('next'), dict) else None
    pct = rollout_arg()
    # пока в next недопроверенная версия — и любой следующий выпуск (в том числе автоматический lampa-watch) идёт в next:
    # иначе её код ушёл бы всем; всем сразу — только --rollout 100 или tools/rollout.py 100
    staged = (pct is not None and pct < 100) or (pct is None and bool(nx))
    if staged and old.get('version') and old.get('files') and old.get('version') != version:
        data = {k: old[k] for k in ('version', 'files', 'notes', 'site') if k in old}
        keep = nx.get('pct', 0) if nx and nx.get('version') == version else (pct or 0)
        data['next'] = {'version': version, 'files': update_modules(), 'pct': keep}
        if notes:
            data['next']['notes'] = notes
    if old.get('hold'):
        data['hold'] = old['hold']
        if not data.get('next') and data['version'] in old['hold']:
            die('версия %s остановлена (hold) — всем её не выпускаем; снять: tools/rollout.py unhold %s' % (version, version))
    # ядра Skaz со сверенными hls/dash/qrcode (tools/vender_check.py --record, bsfeatures.js) — всегда последним ключом,
    # как пишет vender_check.py: иначе check.yml (pack.py && git diff --exit-code version.json) красный
    if old.get('vender_ok'):
        data['vender_ok'] = old['vender_ok']
    with open(os.path.join(ROOT, 'version.json'), 'w', encoding='utf-8', newline='\n') as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
        f.write('\n')


def has_changelog_section(text, version):
    """Есть ли в тексте CHANGELOG раздел «## X.Y.Z» (с заголовком после тире или без). 2.4.1 не совпадает с 2.4.10."""
    return bool(re.search(r'^##\s+' + re.escape(version) + r'(?![\w.])', text.replace('\r\n', '\n'), re.M))


def require_changelog(version):
    """Сборка версии без раздела в CHANGELOG — остановка до bump и сборки: из раздела берутся заметки для окна
    «Что нового» на ТВ (version.json notes) и текст релиза; без него ТВ показали бы пустое окно."""
    path = os.path.join(ROOT, '.github', 'CHANGELOG.md')
    text = open(path, encoding='utf-8').read() if os.path.exists(path) else ''
    if not has_changelog_section(text, version):
        die('в .github/CHANGELOG.md нет раздела «## %s» — сначала напишите, что изменилось в этой версии '
            '(«## %s — коротко о главном» и пункты «- …»), потом запускайте сборку. config.xml не тронут.' % (version, version))


def selftest():
    t = '# История\n\n## 2.4.10 — что-то\n- пункт\n\n## 2.4.8\n- x\n'
    cases = [('2.4.10', True), ('2.4.8', True), ('2.4.1', False), ('2.4.9', False), ('2.4', False), ('4.10', False)]
    bad = [(v, want) for v, want in cases if has_changelog_section(t, v) != want]
    if not has_changelog_section(t.replace('\n', '\r\n'), '2.4.8'):
        bad.append(('CRLF', True))
    if has_changelog_section('### 2.4.8\n', '2.4.8') or has_changelog_section('текст ## 2.4.8\n', '2.4.8'):
        bad.append(('не заголовок', False))
    if bad:
        die('selftest: неверно для %s' % bad)
    print('selftest: проверка CHANGELOG — OK (%d случаев)' % (len(cases) + 3))


def changelog_notes(version):
    """«Что нового» для окна обновления на ТВ: заголовок и пункты раздела этой версии из CHANGELOG.md.
    Без разметки Markdown, коротко: окно на телевизоре, а не страница релиза."""
    import re
    path = os.path.join(ROOT, '.github', 'CHANGELOG.md')
    if not os.path.exists(path):
        return None
    lines = open(path, encoding='utf-8').read().splitlines()
    title, items, inside = '', [], False
    for line in lines:
        if line.startswith('## '):
            if inside:
                break
            m = re.match(r'##\s+' + re.escape(version) + r'\b\s*(?:[—-]\s*(.*))?$', line)
            if m:
                inside, title = True, (m.group(1) or '').strip()
            continue
        if not inside:
            continue
        if line.startswith('- '):
            items.append(line[2:].strip())
        elif line.startswith('  ') and items:
            items[-1] += ' ' + line.strip()
    if not inside:
        return None
    clean = lambda t: re.sub(r'\*\*|`', '', t).strip()
    short = lambda t: t if len(t) <= 220 else t[:217].rstrip() + '…'
    return {'title': clean(title)[:120], 'items': [short(clean(i)) for i in items[:6]]}


def unused_font(path):
    """Шрифт Lampa в формате, до которого ТВ не доходит: в @font-face у каждого файла указан format(), Chromium ТВ
    берёт .woff, а .eot (для Internet Explorer) и запасной .ttf не скачивает. Есть .woff рядом — их в пакет не кладём
    (около 2,5 МБ из 6,5)."""
    base, ext = os.path.splitext(path)
    return ext.lower() in ('.eot', '.ttf') and os.sep + 'fonts' + os.sep in path and os.path.exists(base + '.woff')


def build(out, version, debug_host=None):
    tmp = out + '.tmp'
    with zipfile.ZipFile(tmp, 'w', zipfile.ZIP_DEFLATED) as z:
        for root, _, files in os.walk(SRC):
            for f in sorted(files):
                full = os.path.join(root, f)
                name = os.path.relpath(full, SRC).replace(os.sep, '/')
                if unused_font(full):
                    continue
                if name == 'loader.js':
                    js = open(full, encoding='utf-8').read()
                    mark = "var BS_PACKAGE_VERSION = 'dev';"
                    if js.count(mark) != 1:
                        die('loader.js: нет строки %s — версия пакета не подставится' % mark)
                    js = js.replace(mark, "var BS_PACKAGE_VERSION = '%s%s';" % (version, '-debug' if debug_host else ''), 1)
                    z.writestr(name, js)
                elif name == 'update.js':
                    # какая Lampa (app.js) лежит в ЭТОМ пакете: loader.js с GitHub может быть новее пакета
                    js = open(full, encoding='utf-8').read()
                    mark = "var BS_PKG_APP = null;"
                    if js.count(mark) != 1:
                        die('update.js: нет строки %s' % mark)
                    lj = open(os.path.join(SRC, 'loader.js'), encoding='utf-8').read()
                    h = re.search(r"var BS_BUNDLED_HASH = '([0-9a-f]+)'", lj).group(1)
                    v = re.search(r"var BS_BUNDLED_VERSION = '([^']+)'", lj).group(1)
                    js = js.replace(mark, "var BS_PKG_APP = { hash: '%s', version: '%s' };" % (h, v), 1)
                    z.writestr(name, js)
                elif debug_host and name == 'index.html':
                    html = open(full, encoding='utf-8').read()
                    z.writestr(name, html.replace('<head>', '<head>\n    <script src="debug.js"></script>', 1))
                else:
                    z.write(full, name)
        if debug_host:
            js = open(os.path.join(ROOT, 'tools', 'debug', 'debug.js'), encoding='utf-8').read().replace('__BS_LOG_HOST__', debug_host)
            z.writestr('debug.js', js)
    names = zipfile.ZipFile(tmp).namelist()
    if any('\\' in n for n in names):
        os.remove(tmp)
        die('в архиве пути с обратным слэшем')
    os.replace(tmp, out)
    return len(names)


def digest(path):
    h = hashlib.md5()
    with zipfile.ZipFile(path) as z:
        for n in sorted(z.namelist()):
            h.update(n.encode()); h.update(z.read(n))
    return h.hexdigest()


if __name__ == '__main__':
    os.chdir(ROOT)
    debug_host = arg('--debug')
    if '--debug' in sys.argv and not debug_host:
        die('укажите IP компьютера: python tools/pack.py --debug 192.168.1.10')
    # сначала проверки, потом версия: иначе упавшие тесты «съедают» номер (1.6.6 поднята, но не выпущена)
    if '--selftest' in sys.argv:
        selftest()
        sys.exit(0)
    rollout_arg()                                    # неверный --rollout — до bump, пока config.xml не тронут
    # раздел CHANGELOG собираемой версии (для --bump — новой) — до тестов и bump; отладочной сборке он не нужен
    if '--bump' in sys.argv:
        require_changelog(next_version(arg('--bump', 'patch')))
    elif not debug_host:
        require_changelog('.'.join(map(str, read_version()[1])))
    check_sources()
    if '--bump' in sys.argv:
        bump(arg('--bump', 'patch'))
    _, v = read_version()
    version = '.'.join(map(str, v))

    if debug_host:
        n = build(os.path.join(ROOT, 'samsung-debug.wgt'), version, debug_host)
        print('samsung-debug.wgt', version, n, 'файлов, журнал ->', debug_host)
        sys.exit(0)

    os.makedirs(DIST, exist_ok=True)
    release = os.path.join(DIST, 'samsung-%s.wgt' % version)
    fresh = os.path.join(DIST, '.candidate.wgt')
    n = build(fresh, version)
    if os.path.exists(release) and '--force' not in sys.argv:
        if digest(release) != digest(fresh):
            os.remove(fresh)
            die('версия %s уже выпущена с другим содержимым. Поднимите версию: python tools/pack.py --bump' % version)
        os.remove(fresh)
        print('Версия', version, 'уже собрана, изменений нет')
    else:
        os.replace(fresh, release)
        print('Выпуск', os.path.relpath(release, ROOT), n, 'файлов', round(os.path.getsize(release) / 1e6, 2), 'МБ')
    shutil.copyfile(release, os.path.join(ROOT, 'samsung.wgt'))
    write_manifest(version)
    print('samsung.wgt = версия', version, '· version.json для GitHub')
