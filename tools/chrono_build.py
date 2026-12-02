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
  4. Фильтры: документальные (99) и ТВ-фильмы (10770); P31/P136 — короткометражка, ТВ-фильм, ТВ-спецвыпуск, фанатский
     фильм, пародия, концерт, документальный, «как снимали»; ключевые слова lego / fan film / making of / short
     film; короче RUNTIME_MIN минут; вышедший с голосами меньше VOTE_MIN; неверный P4947 (год в Wikidata и TMDB
     расходится больше чем на год).
  5. Франшиза — связная группа: части одной коллекции и фильмы одной серии / франшизы Wikidata (группы больше GROUP_MAX
     фильмов связями не считаются; франшиза не растёт больше FR_MAX). Основная линия — самая большая серия (с частями
     коллекции, которые Wikidata знает в этой серии), иначе самая большая коллекция; «spin off» в ключевых словах TMDB —
     ответвление, «prequel» — приквел (над линией). Порядок по сюжету — номера P1545, если они есть у всей линии.
  6. Запись (JSON без пробелов): index.json — { v: 2, b: номер сборки, t, s: число частей, g: { номер франшизы: [id TMDB…] } },
     номер франшизы — наименьший id TMDB её фильмов (постоянный между сборками); f{k}.json (k = номер % s) — { b, f: { номер:
     { n: название, m: [линия по выходу], o: [по сюжету] | 0, x: { id: [название, дата, кадр, постер, вид, к какому фильму
     линии] } } } }, вид: m — линия, p — приквел, s — ответвление. ТВ сверяет b индекса и файла.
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
BAD_TYPES = {'Q24862', 'Q17517379', 'Q506240', 'Q98701476', 'Q1261214', 'Q2301591', 'Q622548', 'Q430525', 'Q93204', 'Q1464369', 'Q21191270'}
# «parody» у TMDB стоит и у «Шрека» — пародии отсекаем по P31 Wikidata и длительности, а не по этому слову
BAD_KW = re.compile(r'^(lego|fan film|making of|short film|behind the scenes|concert film)$', re.I)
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


def wd_query(q):
    for u in WD_URLS:
        try:
            j = http_json(u + '?' + urllib.parse.urlencode({'query': PFX + q}), 'application/sparql-results+json', timeout=180, tries=2)
            if j and 'results' in j:
                return j['results']['bindings']
        except RuntimeError as e:
            log('Wikidata:', str(e)[:160])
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


def build(out, limit=0):
    today = date.today().isoformat()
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
        colls[cid] = {'n': re.sub(r'\s*\((Коллекция|коллекция|Collection)\)\s*$', '', j.get('name') or '').strip(),
                      'parts': [p['id'] for p in parts]}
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
        m = meta.setdefault(int(t), {'bad': False, 'y': set()})
        if qid(r.get('ty', {}).get('value')) in BAD_TYPES:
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

    # 3. сведения о кандидатах: части коллекций и фильмы групп, связанных с коллекциями или из двух и больше фильмов
    cand = set()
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

    in_coll = set()
    for c in colls.values():
        in_coll.update(c['parts'])

    def ok(i):
        f = films.get(i)
        if not f or not f['t'] or f['junk'] or f['g'] & BAD_GENRES:
            return False
        if meta.get(i, {}).get('bad'):
            return False
        rel = released(f['d'], today)
        if rel and f['v'] < (VOTE_MIN_PART if i in in_coll else VOTE_MIN):
            return False
        if f['r'] and f['r'] < RUNTIME_MIN:
            return False
        return True

    def wd_ok(i):
        """P4947 верный: год в Wikidata совпадает с TMDB (±1) или его нет."""
        ys, d = meta.get(i, {}).get('y'), films.get(i, {}).get('d', '')
        return not ys or not d[:4].isdigit() or any(abs(y - int(d[:4])) <= 1 for y in ys)

    good = {i for i in films if ok(i)}
    # название не переведено («Fast Forever»): перевод TMDB уже в сведениях (language=ru); нет его — русское
    # альтернативное название (страна RU); нет и его — остаётся оригинальное
    need_ru = [i for i in good if films[i]['t'] == films[i]['o'] and films[i]['ol'] != 'ru']

    def ru_title(i):
        j = T.get('movie/%d/alternative_titles?country=RU' % i) or {}
        for a in j.get('titles') or []:
            t = (a.get('title') or '').strip()
            if t and re.search('[а-яА-ЯёЁ]', t):
                return i, t
        return i, ''
    for i, t in pool.map(ru_title, need_ru):
        if t:
            films[i]['t'] = t
    log('без русского названия:', len(need_ru), 'переведено:', sum(1 for i in need_ru if films[i]['t'] != films[i]['o']))
    for c in colls.values():
        c['parts'] = [i for i in c['parts'] if i in good]
    colls = {k: c for k, c in colls.items() if len(c['parts']) >= 2}
    for x in list(groups):
        groups[x] = {i for i in groups[x] if i in good and wd_ok(i)}
        if len(groups[x]) < 2:
            del groups[x]

    # 5. франшизы — связные группы (union-find); серии раньше франшиз, большие связи не растят франшизу сверх FR_MAX
    par, size = {}, {}

    def find(a):
        while par[a] != a:
            par[a] = par[par[a]]
            a = par[a]
        return a

    def union(ids):
        ids = [i for i in ids]
        for i in ids:
            if i not in par:
                par[i], size[i] = i, 1
        roots = {find(i) for i in ids}
        if sum(size[r] for r in roots) > FR_MAX:
            return False
        roots = list(roots)
        for r in roots[1:]:
            par[r] = roots[0]
            size[roots[0]] += size[r]
        return True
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
            whole = sum(1 for i in par if find(i) == r)
            if len(members) == 1 or len(ins) * 2 > whole:
                take.extend(ins)
        if len(take) >= 2:
            union(take)
    comps = {}
    for i in par:
        comps.setdefault(find(i), set()).add(i)

    OV = overrides()
    fr, own = [], {}
    for comp in comps.values():
        if len(comp) < 2:
            continue
        m = model(comp, colls, groups, ords, names, films, today, OV)
        if m:
            fr.append(m)
            own[id(m)] = comp
    fr.sort(key=lambda m: -sum(films[int(i)]['v'] for i in m['x']))
    # проверки перед записью: доля ошибок TMDB и сравнение с опубликованным индексом
    nfilms = sum(len(m['x']) for m in fr)
    if T.n and T.err > ERR_MAX * T.n:
        sys.exit('ошибок TMDB %d из %d (больше %d %%) — индекс неполный, не публикуем' % (T.err, T.n, ERR_MAX * 100))
    if not limit and os.environ.get('CHRONO_NO_COMPARE') != '1':
        old = published()
        if old:
            of, on = old
            if len(fr) < (1 - DROP_MAX) * of or nfilms < (1 - DROP_MAX) * on:
                sys.exit('франшиз %d (было %d), фильмов %d (было %d) — меньше на 15 %%+, не публикуем' % (len(fr), of, nfilms, on))
    # 6. запись. Номер франшизы — постоянный: наименьший id TMDB её собственных фильмов (fid_of) (не место в списке — оно меняется от
    #    сборки к сборке); файл — номер % SHARDS. Номер сборки b — в индексе и в каждом файле: ТВ сверяет их.
    build_id = today + '-' + str(int(time.time()))
    os.makedirs(out, exist_ok=True)
    shards = [{} for _ in range(SHARDS)]
    for m in fr:
        fid = fid_of(m, own[id(m)])
        shards[fid % SHARDS][str(fid)] = m
    index = index_of([(m, own[id(m)]) for m in fr])
    dump = lambda o: json.dumps(o, ensure_ascii=False, separators=(',', ':'))
    with open(os.path.join(out, 'index.json'), 'w', encoding='utf-8', newline='\n') as f:
        f.write(dump({'v': 2, 'b': build_id, 't': today, 's': SHARDS, 'g': index}))
    for k, sh in enumerate(shards):
        with open(os.path.join(out, 'f%d.json' % k), 'w', encoding='utf-8', newline='\n') as f:
            f.write(dump({'b': build_id, 'f': sh}))
    total = sum(os.path.getsize(os.path.join(out, x)) for x in os.listdir(out) if x.endswith('.json'))
    log('франшиз:', len(fr), 'фильмов:', nfilms, 'index.json:', os.path.getsize(os.path.join(out, 'index.json')),
        'байт, всего:', total, 'байт, запросов TMDB:', T.n, 'ошибок:', T.err, 'через прокси:', T.proxy)
    with open(os.path.join(out, 'report.txt'), 'w', encoding='utf-8', newline='\n') as f:
        f.write('%s\nсборка %s, франшиз %d, фильмов %d, байт %d, запросов TMDB %d, ошибок %d, через прокси %d\n' % (today, build_id, len(fr), nfilms, total, T.n, T.err, T.proxy))
        for m in fr[:60]:
            f.write('%s: линия %d, приквелов %d, ответвлений %d%s\n' % (m['n'], len(m['m']), sum(1 for v in m['x'].values() if v[4] == 'p'),
                    sum(1 for v in m['x'].values() if v[4] == 's'), ', по сюжету' if m['o'] else ''))
    return fr


def fid_of(m, comp):
    """Номер франшизы — наименьший id её собственных фильмов (компоненты не пересекаются — номера не совпадут, даже если
    линия берёт фильмы чужой франшизы); нет таких в схеме — наименьший id схемы."""
    ids = [int(i) for i in m['x']]
    mine = [i for i in ids if i in comp]
    return min(mine or ids)


def index_of(frs):
    """Индекс { номер франшизы: [id…] } из [(схема, её фильмы-компонента)]. Фильм, что есть в схемах нескольких
    франшиз (линия — вся серия: «Дэдпул и Росомаха» и в MCU, и у «Людей Икс»), ведёт в одну: свою (он в её компоненте),
    иначе — где фильмов больше; поровну — в первую (популярнее)."""
    best = {}
    for m, comp in frs:
        fid = fid_of(m, comp)
        for s in m['x']:
            i = int(s)
            rank = (i in comp, len(m['x']))
            if i not in best or rank > best[i][0]:
                best[i] = (rank, fid)
    index = {}
    for i, (_, fid) in best.items():
        index.setdefault(str(fid), []).append(i)
    return {k: sorted(v) for k, v in index.items()}


def published():
    """(франшиз, фильмов) в опубликованном индексе; None — его нет (первая сборка) или не прочитался."""
    try:
        j = _http_json(PUBLISHED, 'application/json', 60, 2)
    except RuntimeError:
        return None
    g = j.get('g') if isinstance(j, dict) else None
    if isinstance(g, dict):
        return len(g), sum(len(v) for v in g.values())
    if isinstance(g, list):
        return len(g), sum(len(v) for v in g)
    return None


def overrides():
    """Ручные поправки для больших франшиз (tools/chrono_overrides.json): pre — приквел (события раньше линии),
    spin — ответвление (не часть основной истории). Ключи — id TMDB, значения — пояснение."""
    try:
        j = json.load(open(OVERRIDES, encoding='utf-8'))
    except (OSError, ValueError):
        return {'pre': set(), 'spin': set()}
    return {k: {int(i) for i in (j.get(k) or {}) if str(i).isdigit()} for k in ('pre', 'spin')}


def stem(t):
    """Начало названия до «:», « - », « – » или номера части: «Звёздные войны: Эпизод 4» → «Звёздные войны»."""
    t = re.split(r':| [-\u2013\u2014] ', t or '')[0]
    return re.sub(r'\s+(\d+|[IVX]+)$', '', t).strip()


def norm(t):
    return re.sub(r'\s+', ' ', (t or '').lower().replace('ё', 'е').replace('э', 'е')).strip()


def model(comp, colls, groups, ords, names, films, today, ov=None):
    """Схема франшизы: основная линия, порядок по сюжету, ответвления (как merge() в bschrono.js)."""
    ov = ov or {'pre': set(), 'spin': set()}
    comp = set(comp)
    sers = [(x, g & comp) for x, g in groups.items() if len(g & comp) >= 2]
    cl = [c for c in colls.values() if len(set(c['parts']) & comp) >= 2]
    main, ser = set(), ''
    # серия: самая большая, в которой есть номера P1545 (это серия, а не франшиза); иначе — самая большая группа
    numbered = [(x, g) for x, g in sers if len(ords.get(x, {})) >= 2]
    pick = max(numbered or sers, key=lambda s: (len(s[1]), s[0]), default=None)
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
    spin = {i for i in main if films[i]['spin'] or i in ov['spin'] or i in ov['pre']}
    if len(main - spin) >= 2:
        main -= spin
    if len(main) < 2:
        main = set(comp)
    key = lambda i: (films[i]['d'] or '9999', i)
    line = sorted(main, key=key)
    story = 0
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
        pre = (f['pre'] or i in ov['pre']) and i not in ov['spin']
        at = line[0]
        if not pre and f['d']:
            for j in line:
                if films[j]['d'] and films[j]['d'] <= f['d']:
                    at = j
        x[str(i)] = [f['t'], f['d'], f['b'], f['p'], 'p' if pre else 's', at, orig(f)]
        if len(x) >= 60:
            break
    # название: коллекция, если линия — её части; иначе серия Wikidata; иначе первая коллекция или первый фильм
    name = ''
    for c in cl:
        if set(line) <= set(c['parts']):
            name = c['n']
    name = name or names.get(ser, '') or (cl[0]['n'] if cl else '') or films[line[0]]['t']
    # написание — как у первого фильма линии, если это то же слово («Шрэк» → «Шрек», «Звёздные Войны» → «Звёздные войны»)
    first = stem(films[line[0]]['t'])
    if first and norm(first) == norm(name):
        name = first
    return {'n': name, 'm': line, 'o': story, 'x': x}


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
