#!/usr/bin/env python3
"""Таблица «номер TMDB → номер сериала у плеера» для своего источника турецких сериалов (src/bsturkru.js).

У плеера (militorys.net и зеркала) поиска нет: сериал открывается только по своему номеру. Номер стоит на странице сериала
сайтов turserial.ru и turkru-tv91.com (тот же плеер и те же номера). Берём оба: у части известных сериалов turserial.ru
плеер на странице не показывает, а turkru-tv91.com показывает — и наоборот; один сайт закрылся — остаётся второй. Сборка:

  1. Карты сайтов → страницы сериалов (адреса вида /serials/123-nazvanie.html и /123-nazvanie.html).
  2. Страница сериала → номер у плеера: свой номер плеера (…/tag/1610, …/abc/1610 — в таблице число) или номер Кинопоиска
     (…/van/4504852 — в таблице строка "v4504852"); оригинальное название, год, русское название, страна.
     Разобранные страницы помним (cache.json в ветке данных): заново читаем только новые и те, что старше PAGE_DAYS —
     сайт не нагружаем (в обычный день — десятки запросов, а не тысяча).
  3. TMDB: поиск сериала по оригинальному названию и году. Берём только однозначное: название совпало буква в букву
     (без регистра и турецких точек), год ±1, язык оригинала — турецкий. Не нашли по оригинальному — так же по русскому.
     Двое подходят, у одного сериала два разных номера плеера или один номер у двух сериалов — не берём никого: лучше
     без сериала, чем чужой сериал.
  4. Запись: map.json — { v: 1, b: дата сборки, n: сериалов, h: [адреса плеера], m: { "id TMDB": номер у плеера } },
     cache.json — разобранные страницы, report.txt — итог и что не сопоставилось.

Не публикуем (код выхода 1), если сериалов меньше MIN_SERIES или стало меньше опубликованного больше чем на DROP_MAX —
старая таблица лучше пустой. Правки руками: tools/turkru_overrides.json — { "add": { "id TMDB": номер или "v<номер Кинопоиска>" }, "skip": [id TMDB] }.

Запуск: python3 tools/turkru_build.py out [--limit N] [--no-cache]; проверка разбора без сети: --self-test.
Ключ TMDB — как у chrono_build.py: переменная TMDB_KEY или публичный ключ ядра Lampa из src/app.js; в журнал не печатается.
"""
import gzip
import json
import os
import re
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import date

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from chrono_build import Tmdb, Fatal, log, tmdb_key   # noqa: E402 — общий доступ к TMDB (ключ, запасной адрес, счёт ошибок)

UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'
SITES = [
    {'name': 'turserial.ru', 'sitemap': 'https://turserial.ru/sitemap.xml',
     'page': re.compile(r'^https://turserial\.ru/(?:serials/)?\d+-[a-z0-9-]+\.html$')},
    {'name': 'turkru-tv91.com', 'sitemap': 'https://www.turkru-tv91.com/sitemap.xml',
     'page': re.compile(r'^https://www\.turkru-tv91\.com/\d+-[a-z0-9-]+\.html$')},
]
HOSTS = ['militorys.net', 'tuser.online', 'faversary.top']     # адреса плеера по умолчанию (как в src/bsturkru.js)
PUBLISHED = ['https://raw.githubusercontent.com/sunic007/lampa-samsung/turkru-data/'] + [
    base + 'sunic007/lampa-samsung@turkru-data/' for base in
    ('https://cdn.jsdelivr.net/gh/', 'https://fastly.jsdelivr.net/gh/', 'https://gcore.jsdelivr.net/gh/', 'https://sunic.stream/gh/')]
OVERRIDES = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'turkru_overrides.json')
WORKERS = 4              # к сайту — не больше четырёх запросов сразу
PAGE_DAYS = 30           # разобранную страницу перечитываем раз в месяц (номер у плеера не меняется)
MIN_SERIES = 200         # меньше — сборка сломалась (сайт закрылся от нас, разметка сменилась)
MIN_PAGES = 400          # страниц сериалов в картах сайтов меньше — оба сайта не ответили как надо
DROP_MAX = 0.15
ERR_MAX = 0.05


def http_text(url, timeout=40, tries=3):
    last = None
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept': 'text/html,application/xml,*/*', 'Accept-Encoding': 'gzip', 'Accept-Language': 'ru'})
            with urllib.request.urlopen(req, timeout=timeout) as r:
                data = r.read()
                if r.headers.get('Content-Encoding') == 'gzip':
                    data = gzip.decompress(data)
                return data.decode('utf-8', 'replace')
        except urllib.error.HTTPError as e:
            last = e
            if e.code in (404, 410):
                return None
            time.sleep(2 * (i + 1))
        except Exception as e:            # noqa: BLE001 — сеть: повтор
            last = e
            time.sleep(1 + i)
    raise RuntimeError('нет ответа: ' + url + ' — ' + str(last)[:120])


def sitemap_urls(site):
    """Адреса страниц сериалов из карты сайта (индекс карт или одна карта)."""
    xml = http_text(site['sitemap']) or ''
    locs = re.findall(r'<loc>\s*([^<\s]+)\s*</loc>', xml)
    if '<sitemapindex' in xml:
        urls = []
        for sm in locs:
            if 'actor' in sm:
                continue
            try:
                urls += re.findall(r'<loc>\s*([^<\s]+)\s*</loc>', http_text(sm) or '')
            except RuntimeError as e:
                log('карта сайта:', str(e)[:160])
        locs = urls
    return sorted(set(u for u in locs if site['page'].match(u)))


def clean(t):
    t = re.sub(r'<[^>]+>', ' ', t or '')
    for a, b in (('&amp;', '&'), ('&quot;', '"'), ('&#039;', "'"), ('&#39;', "'"), ('&laquo;', '«'), ('&raquo;', '»'), ('&nbsp;', ' '), ('&ndash;', '–'), ('&mdash;', '—')):
        t = t.replace(a, b)
    return re.sub(r'\s+', ' ', t).strip()


def field(html, name):
    m = re.search(r'<span>\s*' + name + r'[^<]*:\s*</span>(.*?)</li>', html, re.S)
    return clean(m.group(1)) if m else ''


def parse_page(html):
    """Страница сериала → {tag, host, orig, year, ru, country} или None (плеера на странице нет)."""
    hits = [(h, 'v' + n if k == 'van' else int(n)) for h, k, n in re.findall(r'//([a-z0-9.-]+\.[a-z]{2,})/(tag|abc|van)/(\d{1,9})\b', html or '')]
    if not hits:
        return None
    tag = Counter(n for _, n in hits).most_common(1)[0][0]
    host = Counter(h for h, n in hits if n == tag).most_common(1)[0][0]
    h1 = re.search(r'<h1[^>]*>(.*?)</h1>', html, re.S)
    ru = clean(h1.group(1)) if h1 else ''
    ru = re.sub(r'\s+(турецкий сериал|сериал)\b.*$', '', ru, flags=re.I).strip()
    year = re.search(r'(\d{4})', field(html, 'Год выхода'))
    orig = field(html, 'Оригинальное')
    orig = re.sub(r'\s+[İIi]lk$', '', orig).strip()            # turkru-tv91 дописывает «İlk» (первая серия) к названию
    return {'tag': tag, 'host': host, 'orig': orig, 'year': int(year.group(1)) if year else 0, 'ru': ru, 'country': field(html, 'Страна')}


_TR = str.maketrans({'ı': 'i', 'İ': 'i', 'ş': 's', 'Ş': 's', 'ğ': 'g', 'Ğ': 'g', 'ç': 'c', 'Ç': 'c', 'ö': 'o', 'Ö': 'o', 'ü': 'u', 'Ü': 'u',
                     'â': 'a', 'Â': 'a', 'î': 'i', 'Î': 'i', 'û': 'u', 'Û': 'u', 'ё': 'е', 'Ё': 'е'})


def norm(t):
    t = (t or '').translate(_TR).lower().replace('i̇', 'i')
    return re.sub(r'[^a-z0-9а-я]+', '', t)


def year_of(r):
    m = re.match(r'(\d{4})', r.get('first_air_date') or '')
    return int(m.group(1)) if m else 0


def pick(results, title, year, by_ru=False):
    """Единственный сериал TMDB с тем же названием, годом ±1 и турецким языком оригинала; иначе None."""
    want = norm(title)
    if not want:
        return None
    ok = []
    for r in results or []:
        if r.get('original_language') != 'tr' and 'TR' not in (r.get('origin_country') or []):
            continue
        name = norm(r.get('name') if by_ru else r.get('original_name'))
        if name != want:
            continue
        y = year_of(r)
        if year and y and abs(y - year) > 1:
            continue
        if not year and not y:
            continue
        ok.append(r)
    if len(ok) > 1 and year:
        exact = [r for r in ok if year_of(r) == year]
        if len(exact) == 1:
            ok = exact
    return ok[0] if len(ok) == 1 else None


def match(T, p):
    """Страница сериала → id TMDB или 0."""
    if 'сезон' in (p.get('ru') or '').lower():
        return 0                                                  # страница одного сезона — счёт серий не подряд с начала
    country = (p.get('country') or '').lower()
    if country and 'турц' not in country:
        return 0
    for title, by_ru in ((p.get('orig'), False), (p.get('ru'), True)):
        if not title:
            continue
        q = 'search/tv?include_adult=false&query=' + urllib.parse.quote(title)
        tries = [q + '&first_air_date_year=%d' % p['year'], q] if p.get('year') else [q]
        for path in tries:
            j = T.get(path)
            r = pick((j or {}).get('results'), title, p.get('year') or 0, by_ru)
            if r:
                return int(r['id'])
    return 0


def published(name):
    missing = False
    for base in PUBLISHED:
        try:
            text = http_text(base + name, 15, 1)
            if text is None:
                if base == PUBLISHED[0]:
                    missing = True  # GitHub подтвердил, что файла ещё нет
                continue
            data = json.loads(text)
            if isinstance(data, dict) and (name != 'map.json' or isinstance(data.get('m'), dict) and data['m']):
                return data
        except (RuntimeError, ValueError):
            continue
    if name == 'map.json' and not missing:
        raise RuntimeError('прежняя таблица недоступна для сравнения — не публикуем')
    return None


def overrides():
    try:
        j = json.load(open(OVERRIDES, encoding='utf-8'))
    except (OSError, ValueError):
        return {}, set()
    return {int(k): v for k, v in (j.get('add') or {}).items() if isinstance(v, int) or re.match(r'^v\d{1,9}$', str(v))}, set(int(x) for x in (j.get('skip') or []))


def assemble(pages, ids):
    """pages: {адрес: разбор}, ids: {адрес: id TMDB} → ({id TMDB: номер у плеера}, [спорные id])."""
    by_id = {}
    for url, tid in ids.items():
        if tid:
            by_id.setdefault(tid, set()).add(pages[url]['tag'])
    pick_ref, bad = {}, []
    for tid, tags in by_id.items():
        # один сайт называет сериал своим номером плеера (число), другой — номером Кинопоиска ('v…'): это один и тот же
        # сериал, берём номер плеера. Два разных номера одного вида — спор.
        nums, vans = [t for t in tags if isinstance(t, int)], [t for t in tags if not isinstance(t, int)]
        if len(nums) == 1:
            pick_ref[tid] = nums[0]
        elif not nums and len(vans) == 1:
            pick_ref[tid] = vans[0]
        else:
            bad.append(tid)
    by_tag = Counter(pick_ref.values())
    out = {}
    for tid, tag in pick_ref.items():
        if by_tag[tag] != 1:                                      # один номер — у двух сериалов
            bad.append(tid)
            continue
        out[tid] = tag
    return out, sorted(bad)


def build(out, limit=0, use_cache=True):
    today = date.today()
    cache = (published('cache.json') or {}) if use_cache else {}
    local = os.environ.get('TURKRU_CACHE', '')                    # отладка на компьютере: разбор страниц из файла прошлой сборки
    if local and os.path.exists(local):
        cache = json.load(open(local, encoding='utf-8'))
    cache = cache if isinstance(cache, dict) else {}
    urls, names = [], []
    for site in SITES:
        try:
            got = sitemap_urls(site)
        except RuntimeError as e:
            log('сайт', site['name'], 'не ответил:', str(e)[:160])
            got = []
        log('сайт', site['name'], '— страниц сериалов:', len(got))
        if got:
            names.append(site['name'])
        urls += got[:limit] if limit else got
    site_name = ' + '.join(names)
    if not urls or (not limit and len(urls) < MIN_PAGES):
        sys.exit('сайты не отдали карты со страницами сериалов (%d) — не публикуем' % len(urls))

    pages, err, lock, fetched = {}, [0], threading.Lock(), [0]

    def fresh(c):
        try:
            return (today - date.fromisoformat(c.get('d', ''))).days < PAGE_DAYS + (len(c.get('ru', '')) % 7)   # не все в один день
        except ValueError:
            return False

    def load(url):
        c = cache.get(url)
        if isinstance(c, dict) and c.get('tag') and fresh(c):
            return url, c
        try:
            html = http_text(url)
        except RuntimeError as e:
            log('страница:', str(e)[:160])
            with lock:
                err[0] += 1
            return url, c if isinstance(c, dict) and c.get('tag') else None    # не ответила — прежний разбор
        with lock:
            fetched[0] += 1
        p = parse_page(html) if html else None
        if p:
            p['d'] = today.isoformat()
        time.sleep(0.2)
        return url, p

    with ThreadPoolExecutor(WORKERS) as ex:
        for url, p in ex.map(load, urls):
            if p:
                pages[url] = p
    log('страниц с плеером:', len(pages), 'из', len(urls), '— прочитано заново:', fetched[0], 'ошибок:', err[0])
    if urls and err[0] > len(urls) * ERR_MAX:
        sys.exit('ошибок сайта %d из %d — таблица неполная, не публикуем' % (err[0], len(urls)))

    T = Tmdb(tmdb_key())
    try:
        with ThreadPoolExecutor(8) as ex:
            ids = dict(zip(pages.keys(), ex.map(lambda u: match(T, pages[u]), list(pages.keys()))))
    except Fatal as e:
        sys.exit(str(e))
    if T.n and T.err > T.n * ERR_MAX:
        sys.exit('ошибок TMDB %d из %d — таблица неполная, не публикуем' % (T.err, T.n))
    table, bad = assemble(pages, ids)
    add, skip = overrides()
    for tid in skip:
        table.pop(tid, None)
    table.update(add)

    old = published('map.json') if use_cache else None
    old_n = len(old['m']) if isinstance(old, dict) and isinstance(old.get('m'), dict) else 0
    if not limit:
        if len(table) < MIN_SERIES:
            sys.exit('сериалов %d (меньше %d) — не публикуем' % (len(table), MIN_SERIES))
        if old_n and len(table) < old_n * (1 - DROP_MAX):
            sys.exit('сериалов %d, было %d — не публикуем' % (len(table), old_n))

    # Один голос с каждой страницы. После встроенных адресов — до трёх подтверждённых зеркал.
    counts = Counter(p['host'] for p in pages.values() if p['host'] not in HOSTS and re.fullmatch(r'[a-z0-9-]+(\.[a-z0-9-]+)+', p['host']))
    hosts = HOSTS + [h for h, n in counts.most_common(3) if n >= 3]
    os.makedirs(out, exist_ok=True)
    data = {'v': 1, 'b': today.isoformat(), 't': int(time.time()), 'n': len(table), 'h': hosts, 'm': {str(k): table[k] for k in sorted(table)}}
    with open(os.path.join(out, 'map.json'), 'w', encoding='utf-8', newline='\n') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
    with open(os.path.join(out, 'cache.json'), 'w', encoding='utf-8', newline='\n') as f:
        json.dump({u: pages[u] for u in sorted(pages)}, f, ensure_ascii=False, separators=(',', ':'))
    miss = sorted((pages[u]['ru'] or u, pages[u]['orig'], pages[u]['year']) for u in pages if not ids.get(u))
    with open(os.path.join(out, 'report.txt'), 'w', encoding='utf-8', newline='\n') as f:
        f.write('%s: сайт %s, страниц %d, с плеером %d, сериалов в таблице %d (было %d), спорных %d, без пары в TMDB %d, запросов TMDB %d, ошибок %d, адреса плеера: %s\n'
                % (today.isoformat(), site_name, len(urls), len(pages), len(table), old_n, len(bad), len(miss), T.n, T.err, ', '.join(hosts)))
        f.write('\nСпорные (один номер TMDB у двух страниц или наоборот): ' + ', '.join(map(str, bad)) + '\n')
        f.write('\nБез пары в TMDB:\n' + '\n'.join('  %s | %s | %s' % m for m in miss[:400]) + '\n')
    log(open(os.path.join(out, 'report.txt'), encoding='utf-8').readline().strip())


def self_test():
    from tempfile import TemporaryDirectory
    from unittest.mock import patch
    def mirror(url, *args):
        if 'sunic.stream/gh/' in url:
            return '{"m":{"306215":1610}}'
        if 'raw.githubusercontent' in url:
            raise RuntimeError('offline')
        return '<html>404</html>'

    with patch(__name__ + '.http_text', side_effect=mirror):
        assert published('map.json') == {'m': {'306215': 1610}}, 'не сработал запасной адрес таблицы'
    with patch(__name__ + '.http_text', side_effect=RuntimeError('offline')):
        try:
            published('map.json')
        except RuntimeError:
            pass
        else:
            raise AssertionError('нет сравнения с прежней таблицей при сбое сети')
    with patch(__name__ + '.http_text', return_value=None):
        assert published('map.json') is None  # первый выпуск
    html = ('<h1 class="short-title fx-1">Ты тот, кого я люблю турецкий сериал</h1><ul class="short-list"><li><span>Оригинальное:</span><span>Sevdiğim Sensin</span></li>'
            '<li><span>Год выхода:</span> 2026</li><li><span>Страна:</span> Турция</li></ul>'
            '<iframe data-src="https://militorys.net/tag/1610?season=1&amp;ser=27"></iframe><a href="https://militorys.net/tag/1610?trailers">x</a><a href="//x.example/tag/7">y</a>')
    p = parse_page(html)
    assert p == {'tag': 1610, 'host': 'militorys.net', 'orig': 'Sevdiğim Sensin', 'year': 2026, 'ru': 'Ты тот, кого я люблю', 'country': 'Турция'}, p
    p2 = parse_page('<h1>Далекий город турецкий сериал все серии на русском</h1><li><span>Оригинальное:</span> Uzak Şehir İlk</li><li><span>Год выхода:</span> 2024</li>'
                    '<iframe src="https://tuser.online/abc/1285?ser=1"></iframe>')
    assert p2['tag'] == 1285 and p2['orig'] == 'Uzak Şehir' and p2['ru'] == 'Далекий город' and p2['year'] == 2024, p2
    assert parse_page('<h1>Новости</h1>') is None
    assert parse_page('<iframe src="https://militorys.net/van/4504852" width="640">')['tag'] == 'v4504852'
    assert norm('Sevdiğim Sensin') == norm('SEVDIGIM  sensin!') == 'sevdigimsensin' and norm('Uzak Şehir') == 'uzaksehir'
    res = [{'id': 1, 'original_name': 'Uzak Şehir', 'name': 'Далёкий город', 'first_air_date': '2024-11-11', 'original_language': 'tr', 'origin_country': ['TR']},
           {'id': 2, 'original_name': 'Uzak Şehir', 'name': 'Далёкий город', 'first_air_date': '1999-01-01', 'original_language': 'tr', 'origin_country': ['TR']},
           {'id': 3, 'original_name': 'Uzak Sehir', 'name': 'Far City', 'first_air_date': '2024-05-01', 'original_language': 'en', 'origin_country': ['US']}]
    assert pick(res, 'Uzak Şehir', 2024)['id'] == 1                       # год и язык отсекают тёзок
    assert pick(res, 'Uzak Şehir', 0) is None                             # без года двое подходят — не берём никого
    assert pick(res, 'Далекий город', 2024, True)['id'] == 1              # по русскому названию: ё = е
    assert pick(res, 'Uzak', 2024) is None                                # часть названия — не совпадение
    assert pick(res + [dict(res[0], id=9)], 'Uzak Şehir', 2024) is None   # двое с тем же названием и годом — не берём
    pages = {'a': {'tag': 10}, 'b': {'tag': 11}, 'c': {'tag': 12}, 'd': {'tag': 12}, 'e': {'tag': 13}, 'f': {'tag': 'v77'}, 'g': {'tag': 14}, 'h': {'tag': 'v88'}, 'i': {'tag': 'v99'}, 'j': {'tag': 13}}
    table, bad = assemble(pages, {'a': 100, 'b': 100, 'c': 200, 'd': 300, 'e': 400, 'f': 500, 'g': 500, 'h': 600, 'i': 600, 'j': 400})
    # два номера у сериала, один номер у двух — мимо; номер плеера и номер Кинопоиска у одного сериала — берём номер плеера
    assert table == {400: 13, 500: 14} and bad == [100, 200, 300, 600], (table, bad)

    class Fake:
        n = err = 0

        def get(self, path):
            return {'results': res}
    assert match(Fake(), {'orig': 'Uzak Şehir', 'ru': 'Далекий город', 'year': 2024, 'country': 'Турция'}) == 1
    assert match(Fake(), {'orig': 'Uzak Şehir', 'ru': 'Далекий город 2 сезон', 'year': 2024, 'country': 'Турция'}) == 0
    assert match(Fake(), {'orig': 'Uzak Şehir', 'ru': 'Далекий город', 'year': 2024, 'country': 'Индия'}) == 0
    # Две ссылки на зеркало на одной странице — один голос. Проверяем итоговую таблицу сборщика.
    observed = ['common.example'] * 4 + ['third.example'] * 3 + ['rare.example'] * 2 + [HOSTS[1]] * 5
    cached = {}
    for n, host in enumerate(observed, 1):
        page = parse_page(('<iframe src="https://%s/tag/%d"></iframe>' % (host, n)) * 2)
        cached[str(n)] = dict(page, d=date.today().isoformat())
    with TemporaryDirectory() as out, patch.dict(os.environ, TURKRU_CACHE=''), \
            patch(__name__ + '.published', side_effect=lambda name: cached if name == 'cache.json' else None), \
            patch(__name__ + '.sitemap_urls', return_value=list(cached)), patch(__name__ + '.tmdb_key', return_value=''), \
            patch(__name__ + '.match', side_effect=lambda _, page: page['tag']):
        build(out, limit=len(cached))
        with open(os.path.join(out, 'map.json'), encoding='utf-8') as f:
            hosts = json.load(f)['h']
        assert hosts == HOSTS + ['common.example', 'third.example'], hosts
    print('turkru_build: self-test ok')


if __name__ == '__main__':
    if '--self-test' in sys.argv:
        self_test()
        sys.exit(0)
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    lim = 0
    if '--limit' in sys.argv:
        lim = int(sys.argv[sys.argv.index('--limit') + 1])
        args = [a for a in args if a != str(lim)]
    build(args[0] if args else 'out', lim, '--no-cache' not in sys.argv)
