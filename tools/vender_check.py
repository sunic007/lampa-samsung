#!/usr/bin/env python3
# Сторож видеобиблиотек: hls.js, dash.js, qrcode.js на сервере Skaz должны быть теми же файлами, что в src/vender.
# Телевизоры берут их из пакета, а не с сервера (src/bsfeatures.js, localVender), пока версия Lampa не новее сверенной
# выпуском. Сервер поменял библиотеку, а пакет нет (например, сборка с тем же номером версии) — ТВ работали бы со
# старой библиотекой молча. Тогда: python tools/update_bundled.py (обновит src/vender), тест «библиотеки: … (md5)»
# в tests/run.cjs подскажет остальное; до выпуска — выключатель bs_vender_local.
# Код выхода: 0 — совпадают (или сервер не ответил: это не поломка, только предупреждение), 1 — отличаются.
import hashlib, os, sys, urllib.request

SERVER = 'http://lampa.byskaz.ru/lampa-main/vender/'
LIBS = ['hls/hls.js', 'dash/dash.js', 'qrcode/qrcode.js']
ROOT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'src', 'vender')


def md5(data):
    return hashlib.md5(data).hexdigest()


def main():
    bad, down = [], []
    for lib in LIBS:
        with open(os.path.join(ROOT, *lib.split('/')), 'rb') as f:
            mine = md5(f.read())
        try:
            req = urllib.request.Request(SERVER + lib + '?t=' + mine[:8], headers={'User-Agent': 'Mozilla/5.0'})
            data = urllib.request.urlopen(req, timeout=60).read()
        except Exception as e:
            down.append('%s (%s)' % (lib, e))
            continue
        theirs = md5(data)
        print('%-18s пакет %s | сервер %s | %s' % (lib, mine, theirs, 'те же' if mine == theirs else 'ОТЛИЧАЮТСЯ'))
        if mine != theirs:
            bad.append(lib)
    for d in down:
        print('::warning::библиотека не скачалась с сервера Skaz, сверка пропущена: ' + d)
    if bad:
        print('::error::библиотеки на сервере Skaz отличаются от src/vender: %s — телевизоры берут их из пакета '
              '(src/bsfeatures.js, localVender). Нужны tools/update_bundled.py и новый выпуск.' % ', '.join(bad))
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
