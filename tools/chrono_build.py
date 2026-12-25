#!/usr/bin/env python3
"""«Хронология» (src/bschrono.js): готовый индекс франшиз, чтобы ТВ ничего не спрашивал у Wikidata при открытии карточки.

Раз в неделю (workflow chrono-build.yml) или вручную:  python3 tools/chrono_build.py out [--limit N]

Что делает:
  1. Коллекции TMDB — все id из ежедневной выгрузки files.tmdb.org (collection_ids_*.json.gz), каждая —
     /collection/{id}: части с датами. Берём коллекции, где вышло хотя бы два фильма с VOTE_MIN голосов.
  2. Wikidata — одним запросом все фильмы с id TMDB (P4947), у которых есть серия (P179, кроме списков студий
     Q13406463) или франшиза (P8345): номер в серии (P1545 — порядок по сюжету), тип (P31/P136), дата (P577).
  3. Сведения TMDB о каждом фильме-кандидате (/movie/{id}?append_to_response=keywords): название по-русски, дата,
     кадр, постер, длительность, голоса, жанры, ключевые слова.
  4. Фильтры: документальные (99) и ТВ-фильмы (10770; кроме русских/советских с TV_VOTES голосами — «Ирония судьбы»);
     P31 — короткометражка, ТВ-фильм (то же исключение), ТВ-спецвыпуск, фанатский фильм, пародия, концерт, документальный,
     «как снимали»; ключевые слова lego / fan film / making of / short film / запись спектакля / stand-up / machinima;
     записи шоу (WWE, UFC… в названии); короче RUNTIME_MIN минут; вышедший с голосами меньше VOTE_MIN; анонс без даты без
     постера или с названием-заглушкой («Untitled…», «Бонд 26»); неверный P4947 (год в Wikidata и TMDB расходится больше
     чем на год); ручной drop. Нет русского названия — альтернативное название TMDB (RU), потом подпись ru в Wikidata.
  5. Франшиза — связная группа: ручные линии (chrono_overrides.json lines — «запечатаны»: чужие истории к ним не
     прилипают), части одной коллекции и фильмы одной серии / франшизы Wikidata (группы больше GROUP_MAX фильмов связями
     не считаются; франшиза не растёт больше FR_MAX). Основная линия — ручная, иначе серия из покрывающих франшизу хотя бы
     наполовину от лучшей (серия раньше франшизы, с номерами раньше, потом бо́льшая, потом более узкая) с частями
     коллекции, иначе самая большая коллекция; фильмы чужих ручных линий на неё не встают; «spin off» в ключевых словах
     TMDB — ответвление, «prequel» — приквел (над линией). Порядок по сюжету — ручной (у линии с story) или номера P1545,
     если они есть у всей линии. Схема, все фильмы которой стоят на линии другой, не пишется.
  6. Запись (JSON без пробелов): index.json — { v: 2, b: номер сборки, t, s: число частей, g: { номер франшизы: [id TMDB…] } },
     номер франшизы — наименьший id TMDB её фильмов (постоянный между сборками); фильм — в одной франшизе: своей, иначе где
     он на линии, иначе где фильмов больше; f{k}.json (k = номер % s) — { b, f: { номер:
     { n: название, m: [линия по выходу], o: [по сюжету] | 0, u: 1 (только у вселенных и линий длиннее 12 — не «Часть N»;
     старый ТВ поле не читает), x: { id: [название, дата, кадр, постер, вид, к какому фильму линии, оригинальное название] } } } },
     вид: m — линия, p — приквел, s — ответвление. ТВ сверяет b индекса и файла. Предупреждения — в report.txt.
  Не публикуем: ошибок TMDB (не 404) больше ERR_MAX, ключ не принят (401/403), франшиз или фильмов меньше опубликованного
  на DROP_MAX.

Ключ TMDB: переменная TMDB_KEY (в Actions — секрет TMDB_KEY; рекомендуется свой ключ, владелец добавляет его сам) или
публичный ключ из src/app.js (тот, что у ядра Lampa на ТВ); ключ не печатается.
Адреса: api.themoviedb.org, запасной — прокси Lampa apitmdb.cub.red. Wikidata: query.wikidata.org, запасной — QLever.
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
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta

UA = 'SunicApps-chrono/1.0 (https://sunic.stream)'
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TMDB_BASES = ['https://api.themoviedb.org/3/', 'https://apitmdb.cub.red/3/']
WD_URLS = ['https://query.wikidata.org/sparql', 'https://qlever.dev/api/wikidata']
SHARDS = 64
VOTE_MIN = 15            # вышедший фильм с меньшим числом голосов — не часть франшизы для людей (у русских фильмов голосов мало)
VOTE_MIN_PART = 3        # часть коллекции, которая уже прошла отбор («Ёлки 9–12»: 4–13 голосов) — хватает и такого
OVERRIDES = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'chrono_overrides.json')
COLL_VOTES = 60          # коллекция: сумма голосов вышедших частей не меньше («Холоп» 1–2 — 283)
RUNTIME_MIN = 60
GROUP_MAX = 120          # серия / франшиза Wikidata больше — слишком общая, связями не считаем
FR_MAX = 90              # франшиза не растёт больше (MCU ~ 40–50)
WORKERS = 16
ERR_MAX = 0.02           # ошибок TMDB (не 404) больше 2 % — индекс неполный, не публикуем
DROP_MAX = 0.15          # франшиз или фильмов меньше опубликованного на 15 % — что-то сломалось, не публикуем
PUBLISHED = 'https://raw.githubusercontent.com/sunic007/lampa-samsung/chrono-data/index.json'
BAD_GENRES = {99, 10770}
# P31 (что это): короткометражка, анимационная короткометражка, ТВ-фильм (и в двух частях), ТВ-спецвыпуск, фанатский фильм,
# пародия, концерт, документальный, «как снимали», серия телесериала. Жанр (P136) не смотрим: у «Шрека» жанр «пародия»
BAD_TYPES = {'Q24862', 'Q17517379', 'Q1261214', 'Q2301591', 'Q622548', 'Q430525', 'Q93204', 'Q1464369', 'Q21191270'}
TV_TYPES = {'Q506240', 'Q98701476'}         # ТВ-фильм: отсекаем, кроме русских / советских с голосами (TV_OK_LANG, TV_VOTES)
TV_OK_LANG = {'ru'}
TV_VOTES = 100                              # «Ирония судьбы» (1975) — сотни голосов, ТВ-спецвыпуски — единицы
CYR = re.compile('[а-яА-ЯёЁ]')
# заглушки анонсов: «Untitled Jurassic World Rebirth Sequel», «Бонд 26»
# записи шоу, а не фильмы: «WWE SummerSlam 1988» (ключевое слово wrestling есть и у настоящих фильмов про Санто — по нему нельзя)
SHOW_T = re.compile(r'^(WWE|WWF|WCW|ECW|AEW|TNA|NXT|UFC|ROH|NJPW)\b')
PLACEHOLDER = re.compile(r'^untitled\b|без названия|^(bond|бонд|james bond) \d+$', re.I)
# «parody» у TMDB стоит и у «Шрека» — пародии отсекаем по P31 Wikidata и длительности, а не по этому слову
BAD_KW = re.compile(r'^(lego|fan film|making of|short film|behind the scenes|concert film|'
                    r'pay-per-view|pay per view|machinima|filmed theater|filmed theatre|stage recording|'
                    r'recorded stage production|stand-up comedy)$', re.I)
BAD_GROUP_TYPES = {'Q13406463', 'Q4167410', 'Q138337574'}    # список, неоднозначность, «образ персонажа в кино»
BAD_GROUP_RU = re.compile(r'^(фильмы|полнометражные|список|мультфильмы студии)|студи[ия] |в кино$', re.I)
BAD_GROUP_EN = re.compile(r'^(list of|films? (of|by|produced|released))|(feature|animated) films$|\bfilmography\b|in film$|renaissance|\bera\b', re.I)
PFX = ('PREFIX wd: <http://www.wikidata.org/entity/> PREFIX wdt: <http://www.wikidata.org/prop/direct/> '
       'PREFIX p: <http://www.wikidata.org/prop/> PREFIX ps: <http://www.wikidata.org/prop/statement/> '
       'PREFIX pq: <http://www.wikidata.org/prop/qualifier/> PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#> ')
LIST = 'FILTER NOT EXISTS { ?x wdt:P31 wd:Q13406463 } '


def log(*a):
    print(*a, file=sys.stderr, flush=True)


def tmdb_key():
    k = os.environ.get('TMDB_KEY', '').strip()
    if k:
        return k
    src = open(os.path.join(ROOT, 'src', 'app.js'), encoding='utf-8').read()
    m = re.search(r"function key\(\) \{\s*return '([0-9a-f]{32})'", src)
    if not m:
        sys.exit('нет ключа TMDB: ни TMDB_KEY, ни ключа ядра в src/app.js')
    return m.group(1)


CACHE = os.environ.get('CHRONO_CACHE', '')     # для отладки на компьютере: ответы сохраняются в папку и берутся из неё


def http_json(url, accept='application/json', timeout=60, tries=4):
    if CACHE:
        import hashlib
        fn = os.path.join(CACHE, hashlib.sha1(url.encode('utf-8')).hexdigest() + '.json')
        if os.path.exists(fn):
            return json.load(open(fn, encoding='utf-8'))
        j = _http_json(url, accept, timeout, tries)
        os.makedirs(CACHE, exist_ok=True)
        json.dump(j, open(fn, 'w', encoding='utf-8'))
        return j
    return _http_json(url, accept, timeout, tries)


class Fatal(Exception):
    """Ключ TMDB не принят (401/403) — собирать дальше бессмысленно."""


def _http_json(url, accept, timeout, tries):
    last = None
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept': accept, 'Accept-Encoding': 'gzip'})
            with urllib.request.urlopen(req, timeout=timeout) as r:
                data = r.read()
                if r.headers.get('Content-Encoding') == 'gzip':
                    data = gzip.decompress(data)
                return json.loads(data.decode('utf-8'))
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
    """Всегда сначала api.themoviedb.org; прокси — только на этот запрос, если оригинал не ответил (не «прилипаем»).
    Ошибки (не 404) считаем: их доля решает, можно ли публиковать сборку."""
    def __init__(self, key):
        self.key, self.lock, self.n, self.err, self.proxy = key, threading.Lock(), 0, 0, 0

    def get(self, path):
        q = path + ('&' if '?' in path else '?') + 'api_key=' + self.key + '&language=ru'
        for i, base in enumerate(TMDB_BASES):
            try:
                j = http_json(base + q)
                with self.lock:
                    self.n += 1
                    if i:
                        self.proxy += 1
                return j
            except RuntimeError as e:
                log('TMDB:', str(e)[:160])
        with self.lock:
            self.n += 1
            self.err += 1
        return None


def wd_query(q, fatal=True):
    """Строки ответа SPARQL; ни один адрес не ответил — выход (fatal) или None (необязательный шаг)."""
    for u in WD_URLS:
        try:
            j = http_json(u + '?' + urllib.parse.urlencode({'query': PFX + q}), 'application/sparql-results+json', timeout=180, tries=2)
            if j and 'results' in j:
                return j['results']['bindings']
        except RuntimeError as e:
            log('Wikidata:', str(e)[:160])
    if not fatal:
        return None
    sys.exit('Wikidata не ответила ни по одному адресу')


def qid(v):
    m = re.search(r'(Q\d+)$', v or '')
    return m.group(1) if m else ''


def collection_ids(limit):
    for back in range(0, 6):
        d = date.today() - timedelta(days=back)
        url = 'https://files.tmdb.org/p/exports/collection_ids_%02d_%02d_%d.json.gz' % (d.month, d.day, d.year)
        try:
            req = urllib.request.Request(url, headers={'User-Agent': UA})
            with urllib.request.urlopen(req, timeout=120) as r:
                lines = gzip.decompress(r.read()).decode('utf-8').splitlines()
            ids = [json.loads(x)['id'] for x in lines if x.strip()]
            log('коллекций в выгрузке TMDB:', len(ids), d.isoformat())
            return ids[:limit] if limit else ids
        except Exception:                 # noqa: BLE001 — выгрузки за этот день нет
            continue
    sys.exit('нет выгрузки коллекций TMDB за 6 дней')


def released(d, today):
    return bool(d) and d <= today


def fetch(limit, today):
    """Всё из сети: коллекции TMDB, серии и франшизы Wikidata, сведения о фильмах, русские названия.
    Возвращает словарь для assemble() — дальше сеть не нужна (с CHRONO_CACHE сборку можно повторять без сети)."""
    T = Tmdb(tmdb_key())
    pool = ThreadPoolExecutor(WORKERS)

    # 1. коллекции
    colls = {}
    ids = collection_ids(limit)
    for cid, j in zip(ids, pool.map(lambda c: T.get('collection/%d' % c), ids)):
        if not j or not isinstance(j.get('parts'), list):
            continue
        parts = [p for p in j['parts'] if p.get('id') and p.get('media_type', 'movie') == 'movie' and not p.get('adult')]
        rel = [p for p in parts if released(p.get('release_date'), today) and (p.get('vote_count') or 0) >= VOTE_MIN]
        if len(rel) < 2 or sum(p.get('vote_count') or 0 for p in rel) < COLL_VOTES:
            continue
        colls[cid] = {'n': (j.get('name') or '').strip(), 'parts': [p['id'] for p in parts]}
    log('коллекций с двумя и больше вышедшими фильмами:', len(colls))

    # 2. Wikidata: серии и франшизы
    rows = wd_query('SELECT ?t ?x ?o ?k WHERE { ?f wdt:P4947 ?t . ?f p:P179|p:P8345 ?st . ?st ps:P179|ps:P8345 ?x . ' + LIST +
                    'OPTIONAL { ?st pq:P1545 ?o } BIND(IF(EXISTS { ?f p:P179 ?st }, "s", "f") AS ?k) }')
    groups, ords, kinds = {}, {}, {}
    for r in rows:
        t = r['t']['value']
        if not t.isdigit():
            continue
        x = qid(r['x']['value'])
        groups.setdefault(x, set()).add(int(t))
        kinds[x] = r.get('k', {}).get('value', 's') if kinds.get(x) != 's' else 's'
        o = r.get('o', {}).get('value', '')
        if o.isdigit():
            ords.setdefault(x, {})[int(t)] = int(o)
    meta = {}
    for r in wd_query('SELECT ?t ?ty ?d WHERE { ?f wdt:P4947 ?t . ?f wdt:P179|wdt:P8345 ?x . ' + LIST +
                      'OPTIONAL { ?f wdt:P31 ?ty } OPTIONAL { ?f wdt:P577 ?d } }'):
        t = r['t']['value']
        if not t.isdigit():
            continue
        m = meta.setdefault(int(t), {'bad': False, 'tv': False, 'y': set()})
        ty = qid(r.get('ty', {}).get('value'))
        if ty in TV_TYPES:
            m['tv'] = True
        elif ty in BAD_TYPES:
            m['bad'] = True
        d = r.get('d', {}).get('value', '')[:4]
        if d.isdigit():
            m['y'].add(int(d))
    names, umbrella = {}, set()
    for r in wd_query('SELECT DISTINCT ?x ?n ?e ?ty WHERE { ?f wdt:P4947 ?t . ?f wdt:P179|wdt:P8345 ?x . ' + LIST +
                      'OPTIONAL { ?x rdfs:label ?n . FILTER(LANG(?n) = "ru") } OPTIONAL { ?x rdfs:label ?e . FILTER(LANG(?e) = "en") } '
                      'OPTIONAL { ?x wdt:P31 ?ty } }'):
        x = qid(r['x']['value'])
        n, e = r.get('n', {}).get('value', ''), r.get('e', {}).get('value', '')
        if n:
            names[x] = n
        # «фильмы студии…», «полнометражные фильмы DreamWorks», «Супермен в кино» — подборки, а не история
        if qid(r.get('ty', {}).get('value')) in BAD_GROUP_TYPES or BAD_GROUP_RU.search(n) or BAD_GROUP_EN.search(e):
            umbrella.add(x)
    groups = {x: g for x, g in groups.items() if 2 <= len(g) <= GROUP_MAX and x not in umbrella}
    log('подборок студий и «в кино» отброшено:', len(umbrella))
    log('групп Wikidata:', len(groups))

    # 3. сведения о кандидатах: части коллекций и фильмы групп
    cand = set(overrides()['line_ids'])            # фильмы ручных линий — даже без коллекции и серии («Чебурашка 2»)
    for c in colls.values():
        cand.update(c['parts'])
    for g in groups.values():
        cand.update(g)
    cand = sorted(cand)
    if limit:
        inside = set()
        for c in colls.values():
            inside.update(c['parts'])
        cand = [i for i in cand if i in inside or any(i in g and g & inside for g in groups.values())]
    log('фильмов-кандидатов:', len(cand))
    films = {}

    def detail(i):
        return i, T.get('movie/%d?append_to_response=keywords' % i)
    for i, j in pool.map(detail, cand):
        if not j or j.get('adult'):
            continue
        kw = [k.get('name', '') for k in (j.get('keywords') or {}).get('keywords', [])]
        d = (j.get('release_date') or '')[:10]
        f = {'id': i, 't': (j.get('title') or j.get('original_title') or '').strip(), 'o': (j.get('original_title') or '').strip(),
             'ol': j.get('original_language') or '', 'd': d, 'b': j.get('backdrop_path') or '',
             'p': j.get('poster_path') or '', 'r': j.get('runtime') or 0, 'v': j.get('vote_count') or 0,
             'g': {g.get('id') for g in j.get('genres') or []}, 'pre': 'prequel' in kw, 'spin': 'spin off' in kw or 'spin-off' in kw,
             'junk': any(BAD_KW.match(k) for k in kw)}
        films[i] = f
    log('сведений TMDB:', len(films), 'запросов TMDB:', T.n)
    D = {'colls': colls, 'groups': groups, 'ords': ords, 'kinds': kinds, 'meta': meta, 'names': names, 'films': films, 'T': T}

    # 4. название не переведено («Fast Forever»): перевод TMDB уже в сведениях (language=ru); нет его — русское
    #    альтернативное название TMDB (страна RU); нет и его — русская подпись фильма в Wikidata; нет — остаётся как есть
    in_coll = set()
    for c in colls.values():
        in_coll.update(c['parts'])
    need_ru = [i for i in films if not CYR.search(films[i]['t']) and film_ok(i, D, today, in_coll, None)]

    def ru_title(i):
        j = T.get('movie/%d/alternative_titles?country=RU' % i) or {}
        for a in j.get('titles') or []:
            t = (a.get('title') or '').strip()
            if t and CYR.search(t):
                return i, t
        return i, ''
    for i, t in pool.map(ru_title, need_ru):
        if t:
            films[i]['t'] = t
    rest = [i for i in need_ru if not CYR.search(films[i]['t'])]
    D['warn'] = []
    for k in range(0, len(rest), 150):
        vals = ' '.join('"%d"' % i for i in rest[k:k + 150])
        rows = wd_query('SELECT ?t ?l WHERE { VALUES ?t { ' + vals + ' } ?f wdt:P4947 ?t ; rdfs:label ?l . FILTER(LANG(?l) = "ru") }', fatal=False)
        if rows is None:                       # шаг необязательный: остаются оригинальные названия
            D['warn'].append('Wikidata не ответила на русские названия (пачка %d) — остались оригинальные' % (k // 150 + 1))
            continue
        for r in rows:
            t, lab = r['t']['value'], r['l']['value'].strip()
            if t.isdigit() and int(t) in films and CYR.search(lab) and not CYR.search(films[int(t)]['t']):
                films[int(t)]['t'] = lab
    log('без русского названия:', len(need_ru), 'переведено:', sum(1 for i in need_ru if CYR.search(films[i]['t'])))
    return D


def film_ok(i, D, today, in_coll, ov):
    """Фильм годится в «Хронологию» (фильтры из шапки)."""
    f = D['films'].get(i)
    if not f or not f['t'] or f['junk']:
        return False
    if ov and i in ov['drop']:
        return False
    m = D['meta'].get(i, {})
    # ТВ-фильм русский / советский с голосами — фильм для людей («Ирония судьбы» в TMDB и Wikidata — ТВ-фильм)
    tv_ok = f['ol'] in TV_OK_LANG and f['v'] >= TV_VOTES
    bad_g = f['g'] & BAD_GENRES
    if bad_g and not (bad_g == {10770} and tv_ok):
        return False
    if m.get('bad') or (m.get('tv') and not tv_ok):
        return False
    rel = released(f['d'], today)
    if rel and f['v'] < (VOTE_MIN_PART if i in in_coll else VOTE_MIN) and not (ov and i in ov['line_ids']):
        return False
    if f['r'] and f['r'] < RUNTIME_MIN:
        return False
    # анонс без даты: заглушка («Untitled …», «Бонд 26») или без постера — нечего показать и неизвестно когда
    if SHOW_T.search(f['o'] or f['t']):
        return False
    if not f['d'] and (not f['p'] or PLACEHOLDER.search(f['t']) or PLACEHOLDER.search(f['o'])):
        return False
    return True


def assemble(D, today, ov):
    """Франшизы из собранных данных: [(схема, её фильмы-компонента)] и предупреждения для отчёта."""
    films, meta, kinds, ords, names = D['films'], D['meta'], D['kinds'], D['ords'], D['names']
    in_coll = set()
    for c in D['colls'].values():
        in_coll.update(c['parts'])
    good = {i for i in films if film_ok(i, D, today, in_coll, ov)}

    def wd_ok(i):
        """P4947 верный: год в Wikidata совпадает с TMDB (±1) или его нет."""
        ys, d = meta.get(i, {}).get('y'), films.get(i, {}).get('d', '')
        return not ys or not d[:4].isdigit() or any(abs(y - int(d[:4])) <= 1 for y in ys)

    colls = {}
    for k, c in D['colls'].items():
        ps = [i for i in c['parts'] if i in good]
        if len(ps) >= 2:
            colls[k] = {'n': c['n'], 'parts': ps}
    groups = {}
    for x, g in D['groups'].items():
        g = {i for i in g if i in good and wd_ok(i)}
        if len(g) >= 2:
            groups[x] = g
    ov = dict(ov)
    ov['lines'] = [dict(e, ids=[i for i in e['ids'] if i in good]) for e in ov['lines']]
    ov['lines'] = [e for e in ov['lines'] if len(e['ids']) >= 2]

    # 5. франшизы — связные группы (union-find); сначала ручные линии (их франшиза «запечатана»: чужие истории к ней не
    #    прилипают, только новые фильмы её же коллекции/серии), потом коллекции, потом серии раньше франшиз; большие
    #    связи не растят франшизу сверх FR_MAX
    par, size, sealed = {}, {}, set()

    def find(a):
        while par[a] != a:
            par[a] = par[par[a]]
            a = par[a]
        return a

    def join(ids):
        for i in ids:
            if i not in par:
                par[i], size[i] = i, 1
        roots = sorted({find(i) for i in ids}, key=lambda r: (-size[r], r))
        if len(roots) < 2 or sum(size[r] for r in roots) > FR_MAX:
            return
        if sum(1 for r in roots if r in sealed) > 1:
            return
        seal = any(r in sealed for r in roots)
        for r in roots[1:]:
            par[r] = roots[0]
            size[roots[0]] += size[r]
            sealed.discard(r)
        if seal:
            sealed.add(roots[0])

    def union(ids):
        ids = list(ids)
        if not any(i in par and find(i) in sealed for i in ids):
            return join(ids)
        rest = [i for i in ids if not (i in par and find(i) in sealed)]
        cnt = {}
        for i in ids:
            if i in par and find(i) in sealed:
                cnt[find(i)] = cnt.get(find(i), 0) + 1
        top = max(cnt, key=lambda r: (cnt[r], -r))
        if cnt[top] * 2 > cnt[top] + len(rest):
            # больше всего — одна запечатанная франшиза: остальные (новые фильмы, «Росомаха» у «Людей Икс») — к ней
            # ветками; фильмы других запечатанных остаются в своих
            join([top] + rest)
        elif len(rest) >= 2:
            join(rest)                                 # остальные — своей франшизой, без запечатанной
        elif rest and rest[0] not in par:
            join([top] + rest)                         # одинокий новый фильм не теряется — веткой запечатанной

    for e in ov['lines']:
        free = [i for i in e['ids'] if i not in par]   # фильм двух ручных линий («Дэдпул и Росомаха») — в первой
        if len(free) >= 2:
            join(free)
            sealed.add(find(free[0]))
    for c in sorted(colls.values(), key=lambda c: -len(c['parts'])):
        union(c['parts'])
    for x in sorted(groups, key=lambda x: (kinds.get(x) != 's', len(groups[x]))):
        g = groups[x]
        if not any(i in par for i in g) and kinds.get(x) != 's':
            continue                                   # франшиза без своей коллекции или серии — не история
        # серия или франшиза присоединяет уже собранную историю, только если покрывает её больше чем наполовину
        # (Wizarding World: «Гарри Поттер» + «Фантастические твари»). Мостик через один-два фильма («Дэдпул и Росомаха»:
        # MCU и «Люди Икс») не склеивает две вселенные — такие фильмы остаются в своей
        members = {}
        for i in g:
            if i in par:
                members.setdefault(find(i), []).append(i)
        take = [i for i in g if i not in par]
        for r, ins in members.items():
            whole = size[r]
            if len(members) == 1 or len(ins) * 2 > whole:
                take.extend(ins)
        if len(take) >= 2:
            union(take)
    comps = {}
    for i in par:
        comps.setdefault(find(i), set()).add(i)

    # фильмы ручных франшиз (вся компонента, вместе с вышедшими позже частями) — для чужих автоматических линий
    ov['line_ids'] = set(ov.get('line_ids', set()))
    for r, comp in comps.items():
        if r in sealed:
            ov['line_ids'] |= comp
    out, warn = [], []
    for comp in comps.values():
        if len(comp) < 2:
            continue
        m = model(comp, colls, groups, ords, names, films, today, ov, kinds)
        if m:
            out.append((m, comp))
    # схема, все фильмы которой уже стоят на линии другой схемы (перемонтажи, кусок чужой серии), — лишняя: её фильмы
    # ведут в ту, где они на линии
    lines = [(set(m['m']), len(comp), id(m)) for m, comp in out]
    keep = []
    for m, comp in out:
        if any(comp <= ln and k != id(m) and n > len(comp) for ln, n, k in lines):
            warn.append('лишняя схема «%s» (%d): её фильмы на линии другой' % (m['n'], len(comp)))
            continue
        keep.append((m, comp))
    for m, comp in keep:
        br = len(m['x']) - len(m['m'])
        if len(m['m']) <= 3 and br >= 10:
            warn.append('«%s»: линия %d, ответвлений %d — проверить' % (m['n'], len(m['m']), br))
    for e in ov['lines']:
        if not any(set(e['ids']) <= set(m['m']) for m, _ in keep):
            warn.append('ручная линия «%s» не собралась целиком' % e['n'])
    keep.sort(key=lambda mc: -sum(films[int(i)]['v'] for i in mc[0]['x']))
    return keep, warn


def build(out, limit=0):
    today = date.today().isoformat()
    D = fetch(limit, today)
    T = D['T']
    pairs, warn = assemble(D, today, overrides())
    warn = D.get('warn', []) + warn
    fr = [m for m, _ in pairs]
    # проверки перед записью: доля ошибок TMDB и сравнение с опубликованным индексом (уникальные фильмы — фильм может
    # стоять в схемах двух франшиз, а в индексе он один)
    nfilms = len({int(i) for m in fr for i in m['x']})
    if T.n and T.err > ERR_MAX * T.n:
        sys.exit('ошибок TMDB %d из %d (больше %d %%) — индекс неполный, не публикуем' % (T.err, T.n, ERR_MAX * 100))
    if not limit and os.environ.get('CHRONO_NO_COMPARE') != '1':
        old = published()
        if not old:
            # не прочитали опубликованный индекс — не с чем сравнить: не публикуем (первая сборка или сознательно —
            # CHRONO_NO_COMPARE=1)
            sys.exit('опубликованный индекс не прочитан — сравнение невозможно, не публикуем (CHRONO_NO_COMPARE=1 — без сравнения)')
        else:
            of, on = old
            if len(fr) < (1 - DROP_MAX) * of or nfilms < (1 - DROP_MAX) * on:
                sys.exit('франшиз %d (было %d), фильмов %d (было %d) — меньше на 15 %%+, не публикуем' % (len(fr), of, nfilms, on))
    write(out, today, pairs, warn, T)
    return fr


def write(out, today, pairs, warn, T=None):
    """6. запись. Номер франшизы — постоянный: наименьший id TMDB её собственных фильмов (fid_of) (не место в списке — оно
    меняется от сборки к сборке); файл — номер % SHARDS. Номер сборки b — в индексе и в каждом файле: ТВ сверяет их."""
    fr = [m for m, _ in pairs]
    nfilms = sum(len(m['x']) for m in fr)
    build_id = today + '-' + str(int(time.time()))
    os.makedirs(out, exist_ok=True)
    shards = [{} for _ in range(SHARDS)]
    for m, comp in pairs:
        fid = fid_of(m, comp)
        shards[fid % SHARDS][str(fid)] = m
    index = index_of(pairs)
    dump = lambda o: json.dumps(o, ensure_ascii=False, separators=(',', ':'))
    with open(os.path.join(out, 'index.json'), 'w', encoding='utf-8', newline='\n') as f:
        f.write(dump({'v': 2, 'b': build_id, 't': today, 's': SHARDS, 'g': index}))
    for k, sh in enumerate(shards):
        with open(os.path.join(out, 'f%d.json' % k), 'w', encoding='utf-8', newline='\n') as f:
            f.write(dump({'b': build_id, 'f': sh}))
    total = sum(os.path.getsize(os.path.join(out, x)) for x in os.listdir(out) if x.endswith('.json'))
    tn, te, tp = (T.n, T.err, T.proxy) if T else (0, 0, 0)
    log('франшиз:', len(fr), 'фильмов:', nfilms, 'index.json:', os.path.getsize(os.path.join(out, 'index.json')),
        'байт, всего:', total, 'байт, запросов TMDB:', tn, 'ошибок:', te, 'через прокси:', tp, 'предупреждений:', len(warn))
    with open(os.path.join(out, 'report.txt'), 'w', encoding='utf-8', newline='\n') as f:
        f.write('%s\nсборка %s, франшиз %d, фильмов %d, байт %d, запросов TMDB %d, ошибок %d, через прокси %d\n' % (today, build_id, len(fr), nfilms, total, tn, te, tp))
        f.write('по сюжету: %d франшиз\n' % sum(1 for m in fr if m['o']))
        for m in fr[:60]:
            f.write('%s: линия %d, приквелов %d, ответвлений %d%s\n' % (m['n'], len(m['m']), sum(1 for v in m['x'].values() if v[4] == 'p'),
                    sum(1 for v in m['x'].values() if v[4] == 's'), ', по сюжету' if m['o'] else ''))
        if warn:
            f.write('\nпредупреждения (%d):\n' % len(warn))
            for w in warn[:200]:
                f.write('- %s\n' % w)


def fid_of(m, comp):
    """Номер франшизы — наименьший id её собственных фильмов (компоненты не пересекаются — номера не совпадут, даже если
    линия берёт фильмы чужой франшизы); нет таких в схеме — наименьший id схемы."""
    ids = [int(i) for i in m['x']]
    mine = [i for i in ids if i in comp]
    return min(mine or ids)


def index_of(frs):
    """Индекс { номер франшизы: [id…] } из [(схема, её фильмы-компонента)]. Фильм, что есть в схемах нескольких
    франшиз (линия — вся серия: «Дэдпул и Росомаха» и в MCU, и у «Людей Икс»), ведёт в одну: свою (он в её компоненте),
    иначе — где он на основной линии, иначе — где фильмов больше; поровну — в первую (популярнее)."""
    best = {}
    for m, comp in frs:
        fid = fid_of(m, comp)
        for s in m['x']:
            i = int(s)
            v = m['x'][s]
            rank = (i in comp, isinstance(v, list) and v[4] == 'm', len(m['x']))
            if i not in best or rank > best[i][0]:
                best[i] = (rank, fid)
    index = {}
    for i, (_, fid) in best.items():
        index.setdefault(str(fid), []).append(i)
    return {k: sorted(v) for k, v in index.items()}


def published():
    """(франшиз, уникальных фильмов) в опубликованном индексе; None — его нет (первая сборка) или не прочитался."""
    try:
        j = _http_json(PUBLISHED, 'application/json', 60, 2)
    except RuntimeError:
        return None
    g = j.get('g') if isinstance(j, dict) else None
    if isinstance(g, dict):
        return len(g), len({i for v in g.values() for i in v})
    if isinstance(g, list):
        return len(g), len({i for v in g for i in v})
    return None


def overrides(path=None):
    """Ручные поправки (tools/chrono_overrides.json). Ключи фильмов — id TMDB.
    pre — приквел (события раньше линии), spin — ответвление (не часть основной истории), drop — не показывать вовсе
    (перемонтажи, записи спектаклей, machinima, шоу); lines — ручные основные линии: { n: название, ids: [id по сюжету,
    если story, иначе в любом порядке], story: порядок ids — порядок по сюжету, asof: дата, на которую список полный
    (вышедшие позже фильмы той же серии встают в конец), u: 1 — вселенная/сборник (не «Часть N»), src: [источники] }.
    Фильмы франшизы не из ids — ответвления."""
    empty = {'pre': set(), 'spin': set(), 'drop': set(), 'lines': [], 'line_ids': set()}
    try:
        j = json.load(open(path or OVERRIDES, encoding='utf-8'))
    except (OSError, ValueError):
        return empty
    ov = {k: {int(i) for i in (j.get(k) or {}) if str(i).isdigit()} for k in ('pre', 'spin', 'drop')}
    ov['lines'] = []
    for e in j.get('lines') or []:
        ids = [int(i) for i in e.get('ids') or [] if str(i).isdigit()]
        if len(ids) >= 2 and e.get('n'):
            ov['lines'].append({'n': e['n'], 'ids': ids, 'story': bool(e.get('story')), 'asof': e.get('asof') or '',
                                'u': 1 if e.get('u') else 0})
    ov['line_ids'] = {i for e in ov['lines'] for i in e['ids']}
    return ov


def stem(t):
    """Начало названия до «:», « - », « – » или номера части: «Звёздные войны: Эпизод 4» → «Звёздные войны»."""
    t = re.split(r':| [-\u2013\u2014] ', t or '')[0]
    return re.sub(r'\s+(\d+|[IVX]+)$', '', t).strip()


def norm(t):
    return re.sub(r'\s+', ' ', (t or '').lower().replace('ё', 'е').replace('э', 'е')).strip()


GENERIC_RU = re.compile(r'^(серия|цикл|киносерия|кинофраншиза|медиафраншиза|франшиза|вселенная фильмов)\b', re.I)
COLL_TAIL = re.compile(r'\s*[\(\[]?\b(коллекция|collection|colección|collezione|sammlung|coleção)\b[\)\]]?\s*$', re.I)


def nice_name(name, cl, line, films):
    """Название франшизы для людей: без «(Коллекция)» / « Collection», с заглавной буквы; английское или описательное
    («серия фильмов Питера Джексона о Средиземье», «MonsterVerse») — русское имя коллекции TMDB, иначе начало русского
    названия первого фильма линии."""
    n = COLL_TAIL.sub('', name or '').strip(' -–:')
    if not CYR.search(n) or GENERIC_RU.search(n):
        alts = []
        for c in cl:
            cn = COLL_TAIL.sub('', c['n'] or '').strip(' -–:')
            if CYR.search(cn) and not GENERIC_RU.search(cn):
                alts.append((len(set(c['parts']) & set(line)), cn))
        # начало названия первого фильма — только если с него начинаются хотя бы два фильма линии («Годзилла»), а не
        # «Санто против злого гения» для «El Santo»
        first = stem(films[line[0]]['t']) if line else ''
        shared = first and sum(1 for i in line if norm(films[i]['t']).startswith(norm(first))) >= 2
        alt = max(alts)[1] if alts else (first if shared and CYR.search(first) else '')
        if alt:
            n = alt
    return n[:1].upper() + n[1:] if n else n


def model(comp, colls, groups, ords, names, films, today, ov=None, kinds=None):
    """Схема франшизы: основная линия, порядок по сюжету, ответвления (как merge() в bschrono.js)."""
    ov = ov or {}
    pre_ov, spin_ov, kinds = ov.get('pre', set()), ov.get('spin', set()), kinds or {}
    comp = set(comp)
    sers = [(x, g & comp) for x, g in groups.items() if len(g & comp) >= 2]
    cl = [c for c in colls.values() if len(set(c['parts']) & comp) >= 2]
    main, ser = set(), ''
    # серия: из тех, что покрывают франшизу хотя бы наполовину от лучшей (иначе аниме-трилогия «Годзиллы» из 3 фильмов
    # с номерами P1545 забирает линию у серии Тохо из 35), — серия (P179) раньше франшизы (P8345), с номерами раньше
    # без номеров, потом бо́льшая, потом более узкая (у «Дэдпула» — своя серия, а не все «Люди Икс»)
    best = max((len(g) for _, g in sers), default=0)
    elig = [s for s in sers if len(s[1]) * 2 >= best]
    pick = max(elig, key=lambda s: (kinds.get(s[0], 's') == 's', len(ords.get(s[0], {})) >= 2, len(s[1]), -len(groups[s[0]]), s[0]),
               default=None)
    known = set()
    for _, g in sers:
        known |= g
    if pick:
        # вся серия, а не только её фильмы в этой франшизе: «Дэдпул и Росомаха» — часть MCU, хотя по коллекции он
        # в «Дэдпуле» (у «Людей Икс»); в индексе фильм ведёт в свою франшизу, а на линии MCU он тоже есть
        ser, main = pick[0], set(groups[pick[0]]) & set(films)
        for c in cl:
            ps = set(c['parts'])
            if len(ps & main) >= 2:
                main |= {i for i in ps if i not in known}
    elif cl:
        main = set(max(cl, key=lambda c: len(c['parts']))['parts']) & comp
    key = lambda i: (films[i]['d'] or '9999', i)
    # ручная линия (overrides lines): она и есть основная линия; вышедшие после asof фильмы той же серии — в конец
    entry = None
    for e in ov.get('lines', []):
        have = set(e['ids']) & comp
        if len(have) >= 2 and len(have) * 2 >= len(e['ids']):
            entry = e
            break
    story = 0
    if entry:
        ids = [i for i in entry['ids'] if i in films]
        # фильмы других ручных франшиз (вся серия Wikidata может их включать) в «вышедшие позже» не берём
        other = ov.get('line_ids', set()) - comp
        extra = sorted((i for i in main if i not in ids and i not in other and entry['asof'] and
                        (not films[i]['d'] or films[i]['d'] > entry['asof'])), key=key)
        main = set(ids) | set(extra)
        line = sorted(main, key=key)
        if entry['story']:
            st = ids + extra
            if st != line:
                story = st
    else:
        # фильмы ручных линий из других франшиз не встают на чужую автоматическую линию (трилогия Нолана — не в
        # «Бэтмене» с мультфильмами, MonsterVerse — не в «Годзилле» Тохо)
        main -= ov.get('line_ids', set()) - comp
        spin = {i for i in main if films[i]['spin'] or i in spin_ov or i in pre_ov}
        if len(main - spin) >= 2:
            main -= spin
        if len(main) < 2:
            main = set(comp)
        line = sorted(main, key=key)
        o = ords.get(ser, {})
        if ser and all(i in o for i in line) and len({o[i] for i in line}) == len(line):
            st = sorted(line, key=lambda i: o[i])
            if st != line:
                story = st
    x = {}
    # 7-е поле — оригинальное название ('' — то же, что русское): по нему Lampa хранит просмотр (✓ на экране)
    orig = lambda f: f.get('o') if f.get('o') and f.get('o') != f['t'] else ''
    for i in line:
        f = films[i]
        x[str(i)] = [f['t'], f['d'], f['b'], f['p'], 'm', i, orig(f)]
    for i in sorted(comp - main, key=key):
        f = films[i]
        pre = (f['pre'] or i in pre_ov) and i not in spin_ov
        at = line[0]
        if not pre and f['d']:
            for j in line:
                if films[j]['d'] and films[j]['d'] <= f['d']:
                    at = j
        x[str(i)] = [f['t'], f['d'], f['b'], f['p'], 'p' if pre else 's', at, orig(f)]
        if len(x) >= 60:
            break
    # название: ручное; иначе коллекция, если линия — её части; иначе серия Wikidata; иначе первая коллекция или первый фильм
    name = entry['n'] if entry else ''
    if not name:
        for c in cl:
            if set(line) <= set(c['parts']):
                name = c['n']
        name = name or names.get(ser, '') or (cl[0]['n'] if cl else '') or films[line[0]]['t']
        name = nice_name(name, cl, line, films)
        # написание — как у первого фильма линии, если это то же слово («Шрэк» → «Шрек», «Звёздные Войны» → «Звёздные войны»)
        first = stem(films[line[0]]['t'])
        if first and norm(first) == norm(name):
            name = first
    m = {'n': name, 'm': line, 'o': story, 'x': x}
    # u: 1 — вселенная или длинный сборник (MCU, Бонд): на ТВ не «Часть 42»; старый ТВ поле не читает
    if (entry and entry['u']) or len(line) > 12 or re.search(r'вселенн|universe', name, re.I):
        m['u'] = 1
    return m


def self_test():
    """Проверка схемы франшизы на выдуманных данных (workflow запускает её перед сборкой)."""
    F = lambda i, d, spin=False, pre=False: {'id': i, 't': 'F%d' % i, 'd': d, 'b': '', 'p': '', 'r': 100, 'v': 100, 'g': set(), 'pre': pre, 'spin': spin, 'junk': False}
    films = {1: F(1, '1977-05-25'), 2: F(2, '1980-05-21'), 3: F(3, '1999-05-19'), 4: F(4, '2016-12-14', spin=True, pre=True), 5: F(5, '2019-07-31', spin=True), 6: F(6, '')}
    colls = {10: {'n': 'Сага', 'parts': [1, 2, 3, 5]}}
    groups = {'Q1': {1, 2, 3}, 'Q2': {1, 2, 3, 4, 5, 6}}
    ords = {'Q1': {1: 4, 2: 5, 3: 1}}
    m = model({1, 2, 3, 4, 5, 6}, colls, groups, ords, {'Q1': 'Сага Q1'}, films, '2026-12-02')
    assert m['m'] == [1, 2, 3], m['m']                       # линия — серия с номерами, по выходу
    assert m['o'] == [3, 1, 2], m['o']                       # по сюжету — по номерам P1545
    assert m['x']['4'][4] == 'p' and m['x']['4'][5] == 1     # приквел — к первому вышедшему
    assert m['x']['5'][4] == 's' and m['x']['5'][5] == 3     # ответвление — к последнему вышедшему до него
    assert m['x']['6'][4] == 's'                             # без даты — ответвление, к первому
    assert m['n'] == 'Сага'                                  # линия — части коллекции: её название
    m = model({1, 2}, {10: {'n': 'Пара', 'parts': [1, 2]}}, {}, {}, {}, films, '2026-12-02')
    assert m['m'] == [1, 2] and m['o'] == 0 and m['n'] == 'Пара'
    films[1]['t'], films[2]['t'], films[3]['t'] = 'Шрек', 'Шрек 2', 'Шрэк Третий'
    m = model({1, 2, 3}, {10: {'n': 'Шрэк', 'parts': [1, 2, 3]}}, {}, {}, {}, films, '2026-12-02', {'pre': {3}, 'spin': set()})
    assert m['n'] == 'Шрек', m['n']                          # название — как у первого фильма
    assert m['m'] == [1, 2] and m['x']['3'][4] == 'p'         # поправка: 3 — приквел, не на линии
    m = model({1, 2, 3}, {10: {'n': 'Шрэк', 'parts': [1, 2, 3]}}, {}, {}, {}, films, '2026-12-02', {'pre': set(), 'spin': {2}})
    assert m['m'] == [1, 3] and m['x']['2'][4] == 's'
    big = {'Q9': {1, 2, 3, 6}}
    m = model({1, 2}, {}, big, {'Q9': {1: 1, 2: 2, 3: 3, 6: 4}}, {}, films, '2026-12-02')
    assert set(m['m']) == {1, 2, 3, 6}, m['m']               # линия — вся серия, и фильмы из чужой франшизы
    assert stem('Звёздные войны: Эпизод 4') == 'Звёздные войны' and stem('Шрек 2') == 'Шрек'
    films[1]['o'], films[2]['o'] = 'Shrek', 'Шрек 2'
    m = model({1, 2}, {10: {'n': 'Пара', 'parts': [1, 2]}}, {}, {}, {}, films, '2026-12-02')
    assert m['x']['1'][6] == 'Shrek' and m['x']['2'][6] == '', m['x']   # оригинальное название; то же — пусто
    a = {'x': {'1': 0, '2': 0, '3': 0, '9': 0}}                           # линия — вся серия, 9 — из чужой франшизы
    b = {'x': {'9': 0, '8': 0}}
    c = {'x': {'5': 0, '6': 0, '7': 0, '9': 0, '1': 0}}                   # больше фильмов, но 1 и 9 не её
    ix = index_of([(a, {1, 2, 3}), (b, {8, 9}), (c, {5, 6, 7})])
    assert ix['1'] == [1, 2, 3] and ix['8'] == [8, 9] and ix['5'] == [5, 6, 7], ix   # 1 — своя у a, 9 — своя у b
    assert all(sum(v.count(i) for v in ix.values()) <= 1 for i in range(10)), ix   # фильм — в одной франшизе
    ix = index_of([(a, {1, 2, 3}), (c, {5, 6, 7})])
    assert ix['1'] == [1, 2, 3] and 9 in ix['5'], ix                   # не своя ни там, ни там — где фильмов больше
    # Годзилла: маленькая серия с номерами (аниме 2017–18) не забирает линию у большой серии Тохо
    G = lambda i, d, **k: dict(F(i, d), **k)
    films = {i: G(i, '%d-01-01' % (1950 + i)) for i in range(1, 9)}
    m = model(set(range(1, 9)), {}, {'Qbig': set(range(1, 9)), 'Qanime': {6, 7, 8}}, {'Qanime': {6: 1, 7: 2, 8: 3}}, {},
              films, '2026-12-02', None, {'Qbig': 'f', 'Qanime': 's'})
    assert m['m'] == list(range(1, 9)), m['m']
    # индекс: фильм ведёт туда, где он на линии, а не в схему, где он ветка
    a = {'x': {'1': [0, 0, 0, 0, 's', 1], '2': [0, 0, 0, 0, 'm', 2], '3': [0, 0, 0, 0, 'm', 3]}}
    b = {'x': {'1': [0, 0, 0, 0, 'm', 1], '4': [0, 0, 0, 0, 'm', 4], '5': [0, 0, 0, 0, 'm', 5], '6': [0, 0, 0, 0, 'm', 6]}}
    ix = index_of([(a, {1, 2, 3}), (b, {1, 4, 5, 6})])
    assert 1 in ix['1'], ix                                  # оба «свои» (тест рангов): b больше, и там он на линии
    ix = index_of([(b, {4, 5, 6}), (a, {1, 2, 3})])
    assert 1 in ix['1'], ix                                  # своя компонента важнее
    # фильтры: записи шоу, анонсы-заглушки без даты, русский ТВ-фильм с голосами, ручной drop
    fl = {1: G(1, '2001-01-01', o='WWE SummerSlam 2001', ol='en'), 2: G(2, '', o='Untitled Sequel', ol='en', p='/x.jpg'),
          3: G(3, '', o='Sequel 3', ol='en'), 4: G(4, '1976-01-01', o='Ирония', ol='ru', g={10770, 35}),
          5: G(5, '1990-01-01', o='TV', ol='en', g={10770}), 6: G(6, '2030-05-01', o='Untitled X', ol='en', p='/x.jpg'),
          7: G(7, '2000-01-01', o='Re-edit', ol='en')}
    for f in fl.values():
        f.setdefault('o', '')
        f.setdefault('ol', 'en')
    DD = {'films': fl, 'meta': {}}
    ovd = {'drop': {7}, 'line_ids': set()}
    okk = {i: film_ok(i, DD, '2026-12-02', set(), ovd) for i in fl}
    assert okk == {1: False, 2: False, 3: False, 4: True, 5: False, 6: True, 7: False}, okk
    # ручные линии: запечатанная франшиза, порядок по сюжету, вышедшее после asof — в конец, чужое — ветки,
    # фильм двух ручных линий; фильмы ручных линий не встают на чужую автоматическую линию
    fl = {i: G(i, '%d-01-01' % (2000 + i), o='', ol='en') for i in range(1, 15)}
    fl[13]['d'] = '2030-01-01'
    D2 = {'films': fl, 'meta': {}, 'kinds': {'Qu': 's', 'Qx': 's', 'Qb': 's'}, 'ords': {}, 'names': {},
          'colls': {100: {'n': 'X Collection', 'parts': [5, 6, 7]}, 101: {'n': 'Big', 'parts': [10, 11]}},
          'groups': {'Qu': {1, 2, 3, 4, 13}, 'Qx': {5, 6, 7, 8, 4}, 'Qb': {10, 11, 3}}}
    ovl = {'pre': set(), 'spin': set(), 'drop': set(), 'lines': [
        {'n': 'Вселенная', 'ids': [3, 1, 2, 4], 'story': True, 'asof': '2026-01-01', 'u': 1},
        {'n': 'Иксы', 'ids': [5, 6, 7], 'story': False, 'asof': '', 'u': 0},
        {'n': 'Пул', 'ids': [9, 12, 4], 'story': False, 'asof': '', 'u': 0}]}
    ovl['line_ids'] = {i for e in ovl['lines'] for i in e['ids']}
    pairs, warn = assemble(D2, '2026-12-02', ovl)
    by = {m['n']: (m, comp) for m, comp in pairs}
    u = by['Вселенная'][0]
    assert u['m'] == [1, 2, 3, 4, 13] and u['o'] == [3, 1, 2, 4, 13] and u.get('u') == 1, u   # 13 — после asof, в конец
    xm, xc = by['Иксы']
    assert xm['m'] == [5, 6, 7] and xm['x']['8'][4] == 's' and 8 in xc and 4 not in xc, (xm, xc)  # 8 — ветка, 4 — во «Вселенной»
    assert by['Пул'][0]['m'] == [4, 9, 12] and 4 not in by['Пул'][1], by['Пул']   # 4 — на линии, но ведёт во «Вселенную»
    big = [m for m, c in pairs if 10 in c][0]
    assert not set(big['m']) & ovl['line_ids'], big['m']      # авто-линия «Big» без фильмов ручных линий
    ix = index_of(pairs)
    assert sum(1 for v in ix.values() if 4 in v) == 1 and 4 in ix[str(fid_of(u, by['Вселенная'][1]))], ix
    # ревью Codex 1: ручная линия [1, 2] + коллекция [2, 3] — фильм 3 не теряется (ветка запечатанной франшизы)
    fl = {i: G(i, '%d-01-01' % (2000 + i), o='', ol='en') for i in range(1, 6)}
    D3 = {'films': fl, 'meta': {}, 'kinds': {}, 'ords': {}, 'names': {}, 'colls': {1: {'n': 'C', 'parts': [2, 3]}}, 'groups': {}}
    ov3 = {'pre': set(), 'spin': set(), 'drop': set(), 'lines': [{'n': 'L', 'ids': [1, 2], 'story': False, 'asof': '', 'u': 0}]}
    ov3['line_ids'] = {1, 2}
    pairs, _ = assemble(D3, '2026-12-02', ov3)
    ix = index_of(pairs)
    assert any(3 in v for v in ix.values()), ix
    # ревью Codex 2: линия с asof не забирает фильмы другой ручной линии из общей серии Wikidata
    fl[3]['d'], fl[4]['d'] = '2025-01-01', '2026-01-01'
    D3 = {'films': fl, 'meta': {}, 'kinds': {'Qa': 's'}, 'ords': {}, 'names': {}, 'colls': {}, 'groups': {'Qa': {1, 2, 3, 4, 5}}}
    ov3 = {'pre': set(), 'spin': set(), 'drop': set(), 'lines': [
        {'n': 'A', 'ids': [1, 2], 'story': True, 'asof': '2003-01-01', 'u': 0},
        {'n': 'B', 'ids': [3, 4], 'story': False, 'asof': '', 'u': 0}]}
    ov3['line_ids'] = {1, 2, 3, 4}
    pairs, _ = assemble(D3, '2026-12-02', ov3)
    am = [m for m, c in pairs if m['n'] == 'A'][0]
    assert not {3, 4} & set(am['m']) and 5 in am['m'], am['m']   # 5 — новый фильм серии после asof, 3 и 4 — у «B»
    # ревью Codex 3–5: необязательный запрос Wikidata без ответа — None, а не выход; опубликованный индекс — уникальные
    # фильмы; не прочитался — None (build() тогда не публикует без CHRONO_NO_COMPARE=1)
    g = globals()
    keep = g['http_json'], g['_http_json']

    def boom(*a, **k):
        raise RuntimeError('нет сети')
    g['http_json'] = g['_http_json'] = boom
    try:
        assert wd_query('SELECT 1', fatal=False) is None
        assert published() is None
        g['_http_json'] = lambda *a, **k: {'g': {'1': [1, 2], '5': [5, 1]}}
        assert published() == (2, 3), published()
    finally:
        g['http_json'], g['_http_json'] = keep
    # названия: без «Collection», с заглавной; английское — по русским названиям фильмов, если с него начинаются два
    films = {1: G(1, '2014-01-01', t='Годзилла'), 2: G(2, '2019-01-01', t='Годзилла 2: Король монстров'), 3: G(3, '1961-01-01', t='Санто против всех')}
    assert nice_name('MonsterVerse', [], [1, 2], films) == 'Годзилла'
    assert nice_name('El Santo Collection', [], [3, 1], films) == 'El Santo'
    assert nice_name('расширенная вселенная DC', [], [1], films) == 'Расширенная вселенная DC'
    assert nice_name('Джеймс Бонд (Коллекция)', [], [1], films) == 'Джеймс Бонд'
    assert nice_name('серия фильмов Питера Джексона о Средиземье', [{'n': 'Властелин колец (Коллекция)', 'parts': [1, 2]}], [1, 2], films) == 'Властелин колец'
    # настоящий файл поправок: у каждой ручной линии есть источник, фильм — не больше чем в двух линиях, нет повторов
    raw = json.load(open(OVERRIDES, encoding='utf-8'))
    seen = {}
    for e in raw.get('lines') or []:
        assert e.get('n') and re.match(r'https?://', e.get('src') or ''), e.get('n')
        assert len(e['ids']) == len(set(e['ids'])), e['n']
        for i in e['ids']:
            seen[i] = seen.get(i, 0) + 1
    assert all(v <= 2 for v in seen.values()), [i for i, v in seen.items() if v > 2]
    assert not set(raw.get('drop') or {}) & {str(i) for i in seen}, 'фильм и в drop, и в линии'
    print('chrono_build: self-test ok')


if __name__ == '__main__':
    if '--self-test' in sys.argv:
        self_test()
        sys.exit(0)
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    lim = 0
    if '--limit' in sys.argv:
        lim = int(sys.argv[sys.argv.index('--limit') + 1])
        args = [a for a in args if a != str(lim)]
    build(args[0] if args else 'out', lim)
