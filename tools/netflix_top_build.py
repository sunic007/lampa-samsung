#!/usr/bin/env python3
"""Настоящий «Топ-10 Netflix за неделю» для вкладки Netflix «Стрима» (parts/bsstream/20-data-services.js, ряд chart).

Раз в день (workflow tops-build.yml) или вручную:  python3 tools/netflix_top_build.py out
Проверка разбора и сопоставления без сети:          python3 tools/netflix_top_build.py --self-test

Что делает:
  1. Скачивает открытую таблицу Netflix all-weeks-global.tsv (netflix.com/tudum/top10; обновляется по вторникам).
     Netflix нет в России и Узбекистане — берём мировой (global) топ. Колонки: week (воскресенье — конец недели),
     category (Films (English) | Films (Non-English) | TV (English) | TV (Non-English)), weekly_rank, show_title,
     season_title, weekly_hours_viewed, runtime, weekly_views, cumulative_weeks_in_top_10.
  2. Последняя неделя: фильмы на английском и не на английском — в один список по просмотрам (weekly_views; нет —
     по часам), так же сериалы (сезоны одного сериала — одна строка, больший счёт). Первые 10 каждого вида.
  3. Каждое название — в id TMDB: search/movie или search/tv (en-US). Кандидат должен совпасть названием (без регистра,
     знаков и хвоста «(International Cut)»); из совпавших — тот, что на Netflix (сеть 213 или провайдер 8 в любой
     стране), потом — вышедший ближе к неделе, потом — популярнее. Нет совпадения — название в miss (в ряд не попадает).
  4. Карточки — по-русски (movie/{id} или tv/{id}, language=ru): только поля, нужные ряду ТВ (как svcSlim), описание
     до 220 знаков. ТВ не делает ни одного запроса TMDB ради ряда: постеры берёт через свой прокси картинок, полную
     карточку — как всегда при открытии.
  5. Запись: <out>/netflix.json { v: 1, src: 'netflix-global', week, t: время сборки (мс), movie: [...], tv: [...],
     miss: [...] }; у карточки nf: { r: место, w: просмотров за неделю }.
  Не публикуем (выход 1 — ветка остаётся прежней): неделя старше WEEK_MAX дней, в виде меньше MIN_CARDS карточек,
  ключ TMDB не принят.

Ключ TMDB — как у chrono_build.py: переменная TMDB_KEY или публичный ключ ядра Lampa из src/app.js; ключ не печатается.
"""
import csv
import gzip
import io
import json
import os
import re
import sys
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from datetime import date, datetime, timedelta, timezone

UA = 'SunicApps-tops/1.0 (https://sunic.stream)'
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TSV_URL = 'https://www.netflix.com/tudum/top10/data/all-weeks-global.tsv'
TMDB_BASES = ['https://api.themoviedb.org/3/', 'https://apitmdb.cub.red/3/']
TOP = 10
MIN_CARDS = 8            # в виде меньше карточек — что-то сломалось (TMDB не ответил), старый топ лучше
WEEK_MAX = 14            # неделя старше двух недель — Netflix перестал обновлять таблицу; ТВ и так не покажет
OVER = 220
FIELDS = ['id', 'title', 'name', 'original_title', 'original_name', 'poster_path', 'backdrop_path', 'release_date', 'first_air_date',
          'vote_average', 'original_language', 'origin_country']
NETFLIX_NET = 213
NETFLIX_PROV = 8
KIND = {'Films (English)': 'movie', 'Films (Non-English)': 'movie', 'TV (English)': 'tv', 'TV (Non-English)': 'tv'}


def log(*a):
    print(*a, file=sys.stderr, flush=True)


class Fatal(Exception):
    """Ключ TMDB не принят (401/403) — собирать дальше бессмысленно."""


def tmdb_key():
    k = os.environ.get('TMDB_KEY', '').strip()
    if k:
        return k
    src = open(os.path.join(ROOT, 'src', 'app.js'), encoding='utf-8').read()
    m = re.search(r"function key\(\) \{\s*return '([0-9a-f]{32})'", src)
    if not m:
        sys.exit('нет ключа TMDB: ни TMDB_KEY, ни ключа ядра в src/app.js')
    return m.group(1)


def http_get(url, timeout=60, tries=4):
    last = None
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept-Encoding': 'gzip'})
            with urllib.request.urlopen(req, timeout=timeout) as r:
                data = r.read()
                if r.headers.get('Content-Encoding') == 'gzip':
                    data = gzip.decompress(data)
                return data
        except urllib.error.HTTPError as e:
            last = e
            if e.code == 404:
                return None
            if e.code in (401, 403) and ('themoviedb' in url or 'apitmdb' in url):
                raise Fatal('TMDB ответил %d — ключ не принят' % e.code)
            if e.code == 429 or e.code >= 500:
                time.sleep(float(e.headers.get('Retry-After') or 0) or 2 * (i + 1))
                continue
            break
        except Exception as e:            # noqa: BLE001 — сеть: повтор
            last = e
            time.sleep(1 + i)
    raise RuntimeError('нет ответа: ' + re.sub(r'api_key=[0-9a-f]+', 'api_key=***', url) + ' — ' + str(last)[:120])


class Tmdb:
    """Сначала api.themoviedb.org; прокси Lampa — только если оригинал не ответил."""
    def __init__(self, key, get=None):
        self.key, self.get_raw, self.n, self.err = key, get or http_get, 0, 0

    def get(self, path, lang='ru'):
        q = path + ('&' if '?' in path else '?') + 'api_key=' + self.key + '&language=' + lang
        for base in TMDB_BASES:
            try:
                b = self.get_raw(base + q)
                self.n += 1
                return json.loads(b.decode('utf-8')) if b else None
            except RuntimeError as e:
                log('TMDB:', str(e)[:160])
        self.err += 1
        return None


def parse_tsv(text):
    """Строки таблицы Netflix: [{week, kind, rank, title, season, views, hours, weeks}]. Чужие категории — мимо."""
    rows = []
    for x in csv.DictReader(io.StringIO(text), delimiter='\t'):
        kind = KIND.get((x.get('category') or '').strip())
        title = (x.get('show_title') or '').strip()
        if not kind or not title or not re.match(r'^\d{4}-\d\d-\d\d$', x.get('week') or ''):
            continue
        num = lambda k: float(x.get(k) or 0) if re.match(r'^\d+(\.\d+)?$', (x.get(k) or '').strip()) else 0.0
        season = (x.get('season_title') or '').strip()
        rows.append({'week': x['week'], 'kind': kind, 'rank': int(num('weekly_rank')), 'title': title,
                     'season': '' if season in ('', 'N/A') else season, 'views': num('weekly_views'),
                     'hours': num('weekly_hours_viewed'), 'weeks': int(num('cumulative_weeks_in_top_10'))})
    return rows


def latest(rows):
    """Последняя неделя: { 'week': ..., 'movie': [10 строк], 'tv': [10 строк] } — английские и прочие вместе, по просмотрам."""
    if not rows:
        return None
    week = max(r['week'] for r in rows)
    out = {'week': week}
    for kind in ('movie', 'tv'):
        best = {}
        for r in rows:
            if r['week'] != week or r['kind'] != kind:
                continue
            k = norm(r['title'])
            score = (r['views'], r['hours'])            # просмотры — главное (так считает и сам Netflix с 2023), часы — если просмотров нет
            if k not in best or score > best[k][0]:
                best[k] = (score, r)
        out[kind] = [v[1] for v in sorted(best.values(), key=lambda v: v[0], reverse=True)][:TOP]
    return out


def norm(t):
    """Название для сравнения: без регистра, диакритики, хвоста в скобках, знаков и «the»."""
    t = unicodedata.normalize('NFKD', str(t or '')).encode('ascii', 'ignore').decode('ascii') or str(t or '')
    t = re.sub(r'\s*\((international cut|[^)]*version|[^)]*cut)\)\s*$', '', t, flags=re.I)
    t = t.lower().replace('&', ' and ')
    t = re.sub(r"[’'`]", '', t)
    t = re.sub(r'[^\w]+', ' ', t).strip()
    t = re.sub(r'^the ', '', t)
    return t


def date_of(c):
    d = c.get('release_date') or c.get('first_air_date') or ''
    return d[:10] if re.match(r'^\d{4}-\d\d-\d\d', d) else ''


def week_end(week):
    """Последний день недели чарта (+1 день на часовые пояса дат TMDB): вышедшее позже — не то, что смотрели в эту неделю."""
    return (date.fromisoformat(week) + timedelta(days=1)).isoformat()


def on_netflix(det):
    """Сеть Netflix (сериал) или Netflix среди провайдеров подписки в любой стране."""
    if not det:
        return False
    if any((n or {}).get('id') == NETFLIX_NET for n in det.get('networks') or []):
        return True
    prov = ((det.get('watch/providers') or {}).get('results')) or {}
    for reg in prov.values():
        for p in (reg or {}).get('flatrate') or []:
            if (p or {}).get('provider_id') == NETFLIX_PROV:
                return True
    return False


def match(api, kind, title, week):
    """id TMDB для названия из топа Netflix: (id, качество 'exact' | 'exact-nf' | '' ) или (None, причина)."""
    q = urllib.parse.quote(re.sub(r'\s*\((international cut)\)\s*$', '', title, flags=re.I))
    j = api.get('search/' + kind + '?query=' + q + '&include_adult=false', lang='en-US')
    res = (j or {}).get('results') or []
    want, last = norm(title), week_end(week)
    same = [c for c in res[:10] if want and want in (norm(c.get('title') or c.get('name')), norm(c.get('original_title') or c.get('original_name')))]
    # тёзка, который выходит после недели чарта (ревью Codex: «до года + 1» пропускал ещё не вышедший 2027-й), — не он
    same = [c for c in same if not date_of(c) or date_of(c) <= last]
    if not same:
        # «Dr. Seuss' The Grinch» у Netflix — «The Grinch» у TMDB: одно название — хвост другого (от двух слов) и он на Netflix
        for c in res[:5]:
            got = norm(c.get('title') or c.get('name'))
            if not got or len(got.split()) < 2 and len(want.split()) < 2 or got == want:
                continue
            if (want.endswith(' ' + got) or got.endswith(' ' + want)) and (not date_of(c) or date_of(c) <= last):
                det = api.get(kind + '/' + str(c['id']) + '?append_to_response=watch/providers', lang='en-US')
                if on_netflix(det):
                    return c['id'], 'part-nf'
        return None, 'нет совпадения названия (кандидатов %d)' % len(res)
    if len(same) == 1:
        det = api.get(kind + '/' + str(same[0]['id']) + '?append_to_response=watch/providers', lang='en-US')
        return same[0]['id'], 'exact-nf' if on_netflix(det) else 'exact'
    scored = []
    for c in same[:5]:
        det = api.get(kind + '/' + str(c['id']) + '?append_to_response=watch/providers', lang='en-US')
        # на Netflix → с известной датой выхода (уже вышел) → вышедший ближе к неделе → популярнее
        scored.append((1 if on_netflix(det) else 0, 1 if date_of(c) else 0, date_of(c), c.get('popularity') or 0, c))
    scored.sort(key=lambda s: s[:4], reverse=True)
    return scored[0][4]['id'], 'exact-nf' if scored[0][0] else 'exact'


def card(api, kind, tid, row):
    """Карточка ряда по-русски (как svcSlim ТВ) + место и просмотры Netflix."""
    d = api.get(kind + '/' + str(tid))
    if not d or not d.get('id'):
        return None
    o = {k: d[k] for k in FIELDS if d.get(k) not in (None, '', [])}
    tk = 'name' if kind == 'tv' else 'title'
    if not re.search(u'[A-Za-zА-Яа-яЁё]', o.get(tk) or ''):
        # русского названия нет, а своё — хинди, корейское…: человеку понятнее английское, как у Netflix в топе
        en = api.get(kind + '/' + str(tid), lang='en-US') or {}
        o[tk] = en.get(tk) if re.search('[A-Za-z]', en.get(tk) or '') else row['title']
    o['genre_ids'] = [g['id'] for g in d.get('genres') or [] if isinstance(g, dict) and g.get('id')]
    if d.get('overview'):
        o['overview'] = str(d['overview'])[:OVER]
    if kind == 'tv':
        o['media_type'] = 'tv'
    o['nf'] = {'r': row['_rank'], 'w': int(row['views'] or 0)}
    if not o.get('poster_path'):
        return None                                     # без обложки ряд с номерами выглядит сломанным
    return o


def build(text, api, today=None):
    """Из текста таблицы — данные netflix.json и отчёт; (None, причина) — не публиковать."""
    today = today or date.today()
    top = latest(parse_tsv(text))
    if not top:
        return None, 'таблица Netflix пуста или не та'
    age = (today - date.fromisoformat(top['week'])).days
    if age > WEEK_MAX:
        return None, 'неделя %s старше %d дней' % (top['week'], WEEK_MAX)
    out = {'v': 1, 'src': 'netflix-global', 'week': top['week'], 't': int(time.time() * 1000), 'movie': [], 'tv': [], 'miss': []}
    report = []
    for kind in ('movie', 'tv'):
        seen = set()
        for i, row in enumerate(top[kind]):
            row['_rank'] = i + 1
            tid, why = match(api, kind, row['title'], top['week'])
            c = card(api, kind, tid, row) if tid and tid not in seen else None
            if c:
                seen.add(tid)
                out[kind].append(c)
            else:
                out['miss'].append({'k': kind, 'r': i + 1, 'n': row['title']})
            report.append('%s %2d %-40s %s %s' % (kind, i + 1, row['title'][:40], tid or '-', why if c else (why if not tid else 'нет карточки/обложки или повтор')))
        # места не перенумеровываем (ревью Codex): не нашёлся № 1 — первая карточка остаётся № 2, ТВ так и покажет
        if len(out[kind]) < MIN_CARDS:
            return None, '%s: карточек %d < %d\n%s' % (kind, len(out[kind]), MIN_CARDS, '\n'.join(report))
    out['report'] = report
    return out, ''


def get_tsv():
    """Таблица Netflix. urllib на части компьютеров (проверка TLS антивирусом) обрывает ответ на середине (IncompleteRead),
    докачки Netflix не умеет — тогда тот же адрес через curl (есть и в Actions, и в Windows 10+)."""
    try:
        return http_get(TSV_URL, tries=2)
    except RuntimeError as e:
        log('urllib:', str(e)[:160], '— пробуем curl')
    import subprocess
    r = subprocess.run(['curl', '-sSLf', '--max-time', '180', '-A', UA, TSV_URL], capture_output=True)
    return r.stdout if r.returncode == 0 and r.stdout else None


def main(dst):
    raw = get_tsv()
    if not raw:
        sys.exit('таблица Netflix не скачалась')
    api = Tmdb(tmdb_key())
    try:
        data, why = build(raw.decode('utf-8-sig'), api)
    except Fatal as e:
        sys.exit(str(e))
    if not data:
        sys.exit('не публикуем: ' + why)
    report = data.pop('report')
    os.makedirs(dst, exist_ok=True)
    with open(os.path.join(dst, 'netflix.json'), 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
    with open(os.path.join(dst, 'report.txt'), 'w', encoding='utf-8') as f:
        f.write('Netflix, неделя %s (сборка %s UTC), запросов TMDB %d, ошибок %d\n\n' % (
            data['week'], datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M'), api.n, api.err))
        f.write('\n'.join(report) + '\n')
    log('неделя', data['week'], 'фильмов', len(data['movie']), 'сериалов', len(data['tv']), 'мимо', len(data['miss']))


def self_test():
    tsv = ('week\tcategory\tweekly_rank\tshow_title\tseason_title\tweekly_hours_viewed\truntime\tweekly_views\tcumulative_weeks_in_top_10\n'
           '2026-12-13\tFilms (English)\t1\tOld Film\tN/A\t9\t1\t900000000\t3\n')
    for i in range(1, 11):
        tsv += '2026-12-20\tFilms (English)\t%d\tFilm E%d\tN/A\t%d\t1.5\t%d\t1\n' % (i, i, 100 - i, (100 - i) * 1000)
        tsv += '2026-12-20\tFilms (Non-English)\t%d\tFilm N%d (International Cut)\tN/A\t%d\t1.5\t%d\t1\n' % (i, i, 100 - i, (95 - i) * 1000 + 500)
        tsv += '2026-12-20\tTV (English)\t%d\tShow E%d\tShow E%d: Season 2\t%d\t8\t%d\t1\n' % (i, i, i, 100 - i, (100 - i) * 1000)
        tsv += '2026-12-20\tTV (Non-English)\t%d\tShow N%d\tN/A\t%d\t8\t\t1\n' % (i, i, 100 - i)   # без просмотров
    tsv += '2026-12-20\tTV (English)\t11\tShow E1\tShow E1: Season 1\t1\t8\t5\t9\n'      # другой сезон того же — одна строка
    tsv += '2026-12-20\tKids\t1\tJunk\tN/A\t1\t1\t1\t1\n'
    rows = parse_tsv(tsv)
    top = latest(rows)
    assert top['week'] == '2026-12-20', top['week']
    assert [r['title'] for r in top['movie'][:6]] == ['Film E1', 'Film E2', 'Film E3', 'Film E4', 'Film E5', 'Film N1 (International Cut)'], [r['title'] for r in top['movie']]
    assert len(top['movie']) == 10 and len(top['tv']) == 10
    assert sum(1 for r in top['tv'] if r['title'] == 'Show E1') == 1 and top['tv'][0]['season'] == 'Show E1: Season 2'
    assert norm('Film N1 (International Cut)') == norm('film n1') and norm("Dr. Seuss' The Grinch") == 'dr seuss the grinch'
    assert norm('Amélie') == 'amelie' and norm('The Crown') == 'crown'

    # TMDB понарошку: у «Film E3» два тёзки — берём тот, что на Netflix; «Film E5» не находится; у «Film E2» тёзка из будущего
    def fake(url):
        u = urllib.parse.urlparse(url)
        p = u.path.split('/3/', 1)[1]
        qs = urllib.parse.parse_qs(u.query)
        assert qs['api_key'] == ['K']
        m = re.match(r'search/(movie|tv)$', p)
        if m:
            q = qs['query'][0]
            base = 1000 if m.group(1) == 'movie' else 5000
            n = int(re.sub(r'\D', '', q) or 0) + (0 if ' E' in q else 50)
            if q == 'Film E5':
                return json.dumps({'results': [{'id': 1, 'title': 'Something Else'}]}).encode()
            res = [{'id': base + n, 'title' if m.group(1) == 'movie' else 'name': q, 'release_date': '2026-12-01', 'popularity': 5}]
            if q == 'Film E3':
                res.insert(0, {'id': 777, 'title': 'Film E3', 'release_date': '2026-01-01', 'popularity': 50})
            if q == 'Film E2':
                res.insert(0, {'id': 778, 'title': 'Film E2', 'release_date': '2029-01-01', 'popularity': 90})
            if q == 'Film E4':           # тёзка того же года, но выходит после недели чарта (ревью Codex P2-5)
                res.insert(0, {'id': 779, 'title': 'Film E4', 'release_date': '2026-12-25', 'popularity': 99})
            return json.dumps({'results': res}).encode()
        m = re.match(r'(movie|tv)/(\d+)$', p)
        if m:
            i = int(m.group(2))
            prov = {'results': {'BR': {'flatrate': [{'provider_id': 8}]}}} if i != 777 else {'results': {'US': {'flatrate': [{'provider_id': 9}]}}}
            return json.dumps({'id': i, 'title': 'Фильм %d' % i, 'poster_path': '/p%d.jpg' % i, 'genres': [{'id': 18}],
                               'overview': 'о' * 500, 'watch/providers': prov}).encode()
        raise AssertionError(p)

    api = Tmdb('K', get=fake)
    data, why = build(tsv, api, today=date(2026, 12, 24))
    assert data, why
    ids = [c['id'] for c in data['movie']]
    assert 777 not in ids and 1003 in ids and 1002 in ids and 778 not in ids and 779 not in ids and 1004 in ids, ids
    assert len(data['movie']) == 9 and data['miss'] and data['miss'][0]['n'] == 'Film E5', data['miss']
    # № 5 (Film E5) не нашёлся — места не перенумерованы (ревью Codex P2-4): после № 4 идёт № 6
    assert [c['nf']['r'] for c in data['movie']] == [1, 2, 3, 4, 6, 7, 8, 9, 10], [c['nf']['r'] for c in data['movie']]
    assert 1051 in ids     # «(International Cut)» найден без хвоста
    assert all(len(c['overview']) == OVER for c in data['movie']) and data['tv'][0]['media_type'] == 'tv'
    assert data['week'] == '2026-12-20' and data['src'] == 'netflix-global'
    old, why = build(tsv, api, today=date(2027, 1, 10))
    assert old is None and 'старше' in why
    empty, why = build('week\tcategory\n', api)
    assert empty is None

    # хвост названия: «Dr. Seuss' The Grinch» → «The Grinch» (на Netflix); не на Netflix — мимо
    class Api:
        def __init__(self, nf):
            self.nf = nf

        def get(self, path, lang='ru'):
            if path.startswith('search/'):
                return {'results': [{'id': 9, 'title': 'The Grinch', 'release_date': '2018-11-08'}]}
            return {'id': 9, 'watch/providers': {'results': {'US': {'flatrate': [{'provider_id': 8 if self.nf else 9}]}}}}
    assert match(Api(True), 'movie', "Dr. Seuss' The Grinch", '2026-12-20') == (9, 'part-nf')
    assert match(Api(False), 'movie', "Dr. Seuss' The Grinch", '2026-12-20')[0] is None
    print('netflix_top_build: self-test ok')


if __name__ == '__main__':
    if '--self-test' in sys.argv:
        self_test()
        sys.exit(0)
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    if not args:
        sys.exit('python3 tools/netflix_top_build.py <папка>')
    main(args[0])
